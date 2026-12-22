/**
 * WHICH GRID SQUARES OF THE SURVEY ARE IN MEMORY RIGHT NOW.
 *
 * The whole-island grid (2 MB, a point every 55 m) is always there. The detailed
 * one (a point every 14 m) comes in 875 m squares of 8 KB around wherever the
 * camera is, nearest first, far enough ahead that nobody on foot or on the wing
 * reaches a square before it has arrived. That is why there is never a loading
 * screen between places.
 *
 * WANTED out to `WANT_REACH`, KEPT out to `KEEP_REACH`. The gap stops a camera
 * on a border from dropping and fetching the same squares over and over.
 *
 * A square that hasn't arrived is not a hole: the whole-island grid answers
 * there, only softer. A square that failed is left alone for `RETRY_AFTER_MS`
 * and then asked for once more, so a phone that lost its signal gets its ground
 * back, and standing still never becomes a storm of requests. Squares of deep
 * sea floor have no file and are never asked for.
 *
 * A FRAME COSTS NOTHING. The list of what to fetch is made when the camera
 * enters another square or a failed one is due, and only walked along otherwise.
 */
import { decodeHdTile, hdTileAt, hdTileKey, hdTileName, hdTileOrigin, hdTilesNear, HD_TILE_SPAN, type HdTileId } from '../world/dem';
import { hasHdSquare } from '../world/hdSquares';
import { repairGrid } from '../world/demRepair';
import { fetchHdTile } from '../assets/demSource';
import type { Heightfield } from '../world/heightfield';
import { world, type WorldPoint } from '../world/coords';

/** How far around the camera squares are wanted: 5 squares, 4.4 km. At most 11 x 11 of them, 1 MB. */
export const WANT_REACH = 5 * HD_TILE_SPAN;

/** How far out a square is kept once it's here. */
export const KEEP_REACH = 7 * HD_TILE_SPAN;

/** The most squares that can be resident at once: 15 x 15, 1.9 MB. */
export const MAX_RESIDENT = 225;

/** Squares fetched at once. They are 8 KB each, so waiting for one at a time would be all waiting. */
export const MAX_IN_FLIGHT = 8;

/** How long a square that failed is left alone. A fetch has already tried four times by then. */
export const RETRY_AFTER_MS = 20_000;

export interface TerrainStreamerOptions {
  readonly field: Heightfield;
  readonly wantReach?: number;
  readonly keepReach?: number;
  readonly maxInFlight?: number;
  /** Is there a file for this square? Injected for tests. */
  readonly exists?: (id: HdTileId) => boolean;
  /** Injected for tests, and so a probe can stream from disk. */
  readonly fetchTile?: (id: HdTileId) => Promise<ArrayBuffer>;
  readonly onError?: (name: string, error: unknown) => void;
  /** Milliseconds, any start. Only spaces out retries. Injected for tests. */
  readonly now?: () => number;
}

export interface StreamerStatus {
  readonly resident: number;
  readonly inFlight: number;
  readonly wanted: number;
  readonly failed: number;
}

interface Square {
  readonly id: HdTileId;
  readonly key: string;
}

export class TerrainStreamer {
  private readonly field: Heightfield;
  private readonly wantReach: number;
  private readonly keepReach: number;
  private readonly maxInFlight: number;
  private readonly exists: (id: HdTileId) => boolean;
  private readonly fetchTile: (id: HdTileId) => Promise<ArrayBuffer>;
  private readonly onError?: (name: string, error: unknown) => void;
  private readonly now: () => number;

  private readonly resident = new Map<string, HdTileId>();
  private readonly inFlight = new Set<string>();
  /** Aborts every download still in the air when the world goes away. */
  private readonly aborter = new AbortController();
  /** When each failed square may be asked for again. */
  private readonly failed = new Map<string, number>();
  private keep: ReadonlySet<string> = new Set();
  /** What to ask for next, nearest first, and how far along the list we are. */
  private queue: Square[] = [];
  private next = 0;
  /** The square the list was made for. */
  private plannedCol = -1;
  private plannedRow = -1;
  private retryAt = Infinity;
  private wanted = 0;
  private disposed = false;

  constructor(options: TerrainStreamerOptions) {
    this.field = options.field;
    this.wantReach = options.wantReach ?? WANT_REACH;
    this.keepReach = options.keepReach ?? KEEP_REACH;
    this.maxInFlight = Math.max(1, options.maxInFlight ?? MAX_IN_FLIGHT);
    this.exists = options.exists ?? ((id) => hasHdSquare(id.col, id.row));
    this.fetchTile = options.fetchTile ?? ((id) => fetchHdTile(id, { signal: this.aborter.signal }));
    this.onError = options.onError;
    this.now = options.now ?? (() => performance.now());
  }

  status(): StreamerStatus {
    return {
      resident: this.resident.size,
      inFlight: this.inFlight.size,
      wanted: this.wanted,
      failed: this.failed.size,
    };
  }

  /** Is anything on its way or waiting its turn? */
  get busy(): boolean {
    return this.inFlight.size > 0 || this.next < this.queue.length;
  }

  /** Is every square within `reach` of here in memory (or known not to be coming)? */
  readyAround(at: WorldPoint, reach: number): boolean {
    return hdTilesNear(at, reach).every((id) => !this.exists(id) || this.resident.has(hdTileKey(id)) || this.failed.has(hdTileKey(id)));
  }

  /**
   * Ask for the tiles around a position and let go of the ones far
   * behind. Safe to call every frame: it starts no fetch it has already
   * started, and re-requests nothing it holds.
   */
  update(at: WorldPoint): void {
    if (this.disposed) return;
    const here = hdTileAt(at);
    if (here.col !== this.plannedCol || here.row !== this.plannedRow || this.now() >= this.retryAt) {
      this.plannedCol = here.col;
      this.plannedRow = here.row;
      this.plan(at, hdTileOrigin(here));
    }
    while (this.next < this.queue.length && this.inFlight.size < this.maxInFlight) {
      const { id, key } = this.queue[this.next];
      this.next += 1;
      this.begin(id, key);
    }
  }

  /** Decide what to hold and what to fetch from here. Runs when the camera enters a square, not every frame. */
  private plan(at: WorldPoint, corner: WorldPoint): void {
    // Reaches are measured from the middle of the camera's square, so the
    // answer is the same wherever in it she is.
    const middle = world(corner.wx + HD_TILE_SPAN / 2, corner.wz + HD_TILE_SPAN / 2);
    const now = this.now();
    this.keep = new Set(hdTilesNear(middle, this.keepReach).map(hdTileKey));
    for (const [key, id] of this.resident) {
      if (this.keep.has(key)) continue;
      this.field.dropTile(id);
      this.resident.delete(key);
    }
    // A square that failed is worth trying again after a while, or if we left and came back.
    this.retryAt = Infinity;
    for (const [key, when] of this.failed) {
      if (when <= now || !this.keep.has(key)) this.failed.delete(key);
      else this.retryAt = Math.min(this.retryAt, when);
    }

    const want = hdTilesNear(middle, this.wantReach).filter(this.exists);
    this.wanted = want.length;
    this.queue = want
      .map((id) => ({ id, key: hdTileKey(id), away: distanceTo(id, at) }))
      .filter(({ key }) => !this.resident.has(key) && !this.inFlight.has(key) && !this.failed.has(key))
      .sort((a, b) => a.away - b.away);
    this.next = 0;
  }

  /**
   * Stop, and actually stop.
   *
   * Ignoring an in-flight download is not the same as cancelling it: a
   * scene that is torn down mid-stream would otherwise leave up to
   * `maxInFlight` transfers running to completion on a phone's radio, for a world nobody is looking at. The signal is passed
   * to the fetch, so the socket closes with the scene.
   */
  dispose(): void {
    this.disposed = true;
    this.inFlight.clear();
    this.queue = [];
    this.next = 0;
    this.aborter.abort();
  }

  private begin(id: HdTileId, key: string): void {
    this.inFlight.add(key);
    void this.fetchTile(id)
      .then((buffer) => {
        // Disposed while it was in the air, or the camera has gone far away
        // since: the bytes are simply let go.
        if (this.disposed || !this.keep.has(key)) return;
        this.field.addTile(id, repairGrid(decodeHdTile(buffer)).grid);
        this.resident.set(key, id);
      })
      .catch((error: unknown) => {
        if (this.disposed) return;
        const when = this.now() + RETRY_AFTER_MS;
        this.failed.set(key, when);
        this.retryAt = Math.min(this.retryAt, when);
        const name = hdTileName(id);
        if (this.onError) this.onError(name, error);
        else console.warn(`[terrain] tile ${name} did not load; the coarse lattice covers it`, error);
      })
      .finally(() => {
        this.inFlight.delete(key);
      });
  }
}

/** From a point to the nearest edge of a square, world units. 0 inside it. */
function distanceTo(id: HdTileId, at: WorldPoint): number {
  const corner = hdTileOrigin(id);
  const dx = Math.max(corner.wx - at.wx, 0, at.wx - corner.wx - HD_TILE_SPAN);
  const dz = Math.max(corner.wz - at.wz, 0, at.wz - corner.wz - HD_TILE_SPAN);
  return Math.hypot(dx, dz);
}
