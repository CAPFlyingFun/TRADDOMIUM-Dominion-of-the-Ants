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
 * there, only softer. A square that failed is remembered as failed until the
 * camera has gone away and come back, so standing still never becomes a storm of
 * requests. Squares of deep sea floor have no file and are never asked for.
 */
import { decodeHdTile, hdTileAt, hdTileFromName, hdTileKey, hdTileName, hdTilesNear, HD_TILE_SPAN, type HdTileId } from '../world/dem';
import { hasHdSquare } from '../world/hdSquares';
import { repairGrid } from '../world/demRepair';
import { fetchHdTile } from '../assets/demSource';
import type { Heightfield } from '../world/heightfield';
import type { WorldPoint } from '../world/coords';

/** How far around the camera squares are wanted: 5 squares, 4.4 km. At most 11 x 11 of them, 1 MB. */
export const WANT_REACH = 5 * HD_TILE_SPAN;

/** How far out a square is kept once it's here. */
export const KEEP_REACH = 7 * HD_TILE_SPAN;

/** The most squares that can be resident at once: 15 x 15, 1.9 MB. */
export const MAX_RESIDENT = 225;

/** Squares fetched at once. They are 8 KB each, so waiting for one at a time would be all waiting. */
export const MAX_IN_FLIGHT = 8;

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
}

export interface StreamerStatus {
  readonly resident: number;
  readonly inFlight: number;
  readonly wanted: number;
  readonly failed: number;
}

export class TerrainStreamer {
  private readonly field: Heightfield;
  private readonly wantReach: number;
  private readonly keepReach: number;
  private readonly maxInFlight: number;
  private readonly exists: (id: HdTileId) => boolean;
  private readonly fetchTile: (id: HdTileId) => Promise<ArrayBuffer>;
  private readonly onError?: (name: string, error: unknown) => void;

  private readonly resident = new Set<string>();
  private readonly inFlight = new Set<string>();
  /** Aborts every download still in the air when the world goes away. */
  private readonly aborter = new AbortController();
  private readonly failed = new Set<string>();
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
  }

  status(): StreamerStatus {
    return {
      resident: this.resident.size,
      inFlight: this.inFlight.size,
      wanted: this.wanted,
      failed: this.failed.size,
    };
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
    const far = (id: HdTileId): number => Math.max(Math.abs(id.col - here.col), Math.abs(id.row - here.row));
    const want = hdTilesNear(at, this.wantReach).filter(this.exists).sort((a, b) => far(a) - far(b));
    this.wanted = want.length;

    const keep = new Set(hdTilesNear(at, this.keepReach).map(hdTileKey));
    for (const key of [...this.resident]) {
      if (keep.has(key)) continue;
      const id = hdTileFromName(key);
      if (id) this.field.dropTile(id);
      this.resident.delete(key);
    }
    // A tile that failed far away is worth trying again if we come back.
    for (const key of [...this.failed]) if (!keep.has(key)) this.failed.delete(key);

    for (const id of want) {
      if (this.inFlight.size >= this.maxInFlight) break;
      const key = hdTileKey(id);
      if (this.resident.has(key) || this.inFlight.has(key) || this.failed.has(key)) continue;
      this.begin(id, key);
    }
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
    this.aborter.abort();
  }

  private begin(id: HdTileId, key: string): void {
    this.inFlight.add(key);
    void this.fetchTile(id)
      .then((buffer) => {
        // Dropped, evicted or disposed while it was in the air: the bytes
        // are simply let go rather than added to a field that moved on.
        if (this.disposed || !this.inFlight.has(key)) return;
        this.field.addTile(id, repairGrid(decodeHdTile(buffer)).grid);
        this.resident.add(key);
      })
      .catch((error: unknown) => {
        if (this.disposed) return;
        this.failed.add(key);
        const name = hdTileName(id);
        if (this.onError) this.onError(name, error);
        else console.warn(`[terrain] tile ${name} did not load; the coarse lattice covers it`, error);
      })
      .finally(() => {
        this.inFlight.delete(key);
      });
  }
}
