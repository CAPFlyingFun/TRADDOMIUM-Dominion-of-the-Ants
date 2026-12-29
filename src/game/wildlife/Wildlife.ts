/**
 * WHO LIVES THERE: the one place that is asked. For a square of 16 m, which every wild animal's name goes by (`life/names.ts`), it puts together what the land is, which regions it belongs to, which kinds are about in that patch and how
 * many of each live there. Whoever makes animals asks how many are meant (`expected`), and where exactly each one sits is for them to say: the engine for aphids, worms and flies, `homes.ts` for all others.
 *
 * IT IS THE SAME ON EVERY PHONE AND ON THE SERVER, and in whichever order anybody asks: all of it follows from the seed, the place and the world's settings. What has been worked out is kept for a while, and forgotten when a setting changes.
 *
 * Pure. The server runs this file.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { Habitat, HabitatKind } from '../../engine/world/habitat';
import { CELL_SPAN, cellCentre, cellOrigin, type ObjectCellId } from '../../engine/world/objects/cells';
import { castOf, patchOf } from './cast';
import { timesIn } from './density';
import { CAST, LIVE, manyOf, type HowMany, type Kind } from './kinds';
import { regionShares, type RegionShare } from './shares';

export interface WildlifeOptions {
  readonly seed: number;
  readonly habitatAt: (at: WorldPoint) => Habitat;
  /** The world's settings: the same object until one of them changes. */
  readonly settings: () => HowMany;
  /** The kinds that are switched on. Left out: those the game has. */
  readonly kinds?: readonly Kind[];
  /** No more kinds than so many in one patch (`cast.ts`). Left out: as in the data. */
  readonly most?: number;
}

/** What there is to say of a square. */
export interface Square {
  /** What its land is in its middle and in its four quarters. */
  readonly lands: readonly HabitatKind[];
  readonly shares: readonly RegionShare[];
  readonly cast: readonly Kind[];
  /** How many of each of its cast live on a hectare of it. Of whoever isn't in here none does. */
  readonly perHectare: ReadonlyMap<Kind, number>;
}

/** Where a square is looked at, as the engine does it: the middle first, and then the four quarters. */
const LOOKS = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]] as const;
/** What a square of 16 m has of a hectare. */
export const HECTARES = (CELL_SPAN / 10_000) * (CELL_SPAN / 10_000);
/** So many squares and patches are remembered. */
const SQUARES = 256, PATCHES = 64;
/** One number for two, for the maps. The island has 3,500 squares to a side. */
const keyOf = (x: number, z: number): number => (x + 4096) * 8192 + z + 4096;

export class Wildlife {
  private readonly squares = new Map<number, Square>();
  private readonly casts = new Map<number, readonly Kind[]>();
  /** The settings all that was worked out by, and the kinds there are in a world that is set like that. */
  private by: HowMany | null = null;
  private there: readonly Kind[] = [];

  constructor(private readonly options: WildlifeOptions) {}

  /** The world's settings. When one of them has changed nothing of what was known counts any more. */
  private fresh(): HowMany {
    const now = this.options.settings();
    if (now === this.by) return now;
    this.by = now;
    this.there = (this.options.kinds ?? LIVE).filter((k) => manyOf(k, now) > 0);
    this.squares.clear();
    this.casts.clear();
    return now;
  }

  /** The kinds there are in this world at all. */
  get kinds(): readonly Kind[] {
    this.fresh();
    return this.there;
  }

  square(cell: ObjectCellId): Square {
    const settings = this.fresh(), { squares, options: { habitatAt } } = this, key = keyOf(cell.cx, cell.cz), known = squares.get(key);
    if (known !== undefined) return known;
    const { wx, wz } = cellOrigin(cell), lands = LOOKS.map(([x, z]) => habitatAt(world(wx + x * CELL_SPAN, wz + z * CELL_SPAN)).kind);
    // A region is some kilometres wide and a square 16 m: what holds for its middle holds for all of it.
    const shares = regionShares(cellCentre(cell)), cast = this.castIn(cell), perHectare = new Map<Kind, number>();
    for (const kind of cast) {
      let dense = 0;
      for (const land of lands) dense += kind.perHectare[land];
      dense = (dense / lands.length) * timesIn(kind, shares) * manyOf(kind, settings);
      if (dense > 0) perHectare.set(kind, dense);
    }
    const square = { lands, shares, cast, perHectare };
    if (squares.size >= SQUARES) squares.clear();
    squares.set(key, square);
    return square;
  }

  /** The kinds that are about there. */
  private castIn(cell: ObjectCellId): readonly Kind[] {
    const { casts, there, options: { seed, habitatAt, most = CAST.most } } = this;
    if (most <= 0 || there.length <= most) return there;
    const patch = patchOf(cell, seed), key = keyOf(patch.px, patch.pz);
    let cast = casts.get(key);
    if (cast === undefined) {
      if (casts.size >= PATCHES) casts.clear();
      casts.set(key, cast = castOf(patch, there, most, seed, habitatAt));
    }
    return cast;
  }

  /** So many of a kind are to live in this square. It is no whole number: whoever makes them makes one more in so many squares out of a hundred. */
  expected(kind: Kind, cell: ObjectCellId): number {
    return (this.square(cell).perHectare.get(kind) ?? 0) * HECTARES;
  }
}
