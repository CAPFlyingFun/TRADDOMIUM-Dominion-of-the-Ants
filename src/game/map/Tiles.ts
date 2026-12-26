/**
 * THE GROUND IN PIECES, for both maps. Each is a small canvas with a square of the island on it, at one of a dozen sizes, each
 * twice as coarse as the one before, and is drawn once and kept. So a map that moves only lays the same pieces down
 * somewhere else, and she can walk for a minute on what was drawn in the first second of it.
 *
 * What is missing is made a little at a time (`work`), what lies nearest the middle first. Until a piece is there the
 * coarser one it is a part of stands in for it, or the picture of the whole island.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { cellKey, distanceToCell, type ObjectCellId } from '../../engine/world/objects/cells';
import { populateCell, type CellPopulation, type FamilyBatch } from '../../engine/world/objects/populate';
import { WORLD_SEED } from '../../engine/world/objects/seed';
import { MAPS } from '../settings';
import { offMap, type MapView } from './contract';
import { GroundPainter, type Land, type Piece } from './ground';
import { cellsOf, CROWNS, drawFamily, farthest, MAJORS, MINORS, type Square } from './plants';

export interface TileLand extends Land {
  /** What has grown in a square for the picture of the world, or null: it isn't there. */
  readonly populationOf: (id: ObjectCellId) => CellPopulation | null;
  readonly cleared: (wx: number, wz: number) => boolean;
  /** Counts up when a finer piece of the survey comes for ground within so many cm of a place. */
  readonly changedNear: (at: WorldPoint, reach: number) => number;
}

/** Dots of ground along a side of a piece. Its canvas has twice as many, for the edges of what stands on it. */
const SIDE = 64, SHARP = 2;
/** The coarsest: past it the picture of the whole island is as fine. */
const LAST = 11;
/** Up to so many cm a dot trees, bushes and rocks are drawn one by one, and up to so many everything. */
const MAJORS_TO = 40, MINORS_TO = 10;
/** All that grows has come in a square no farther from her than this, cm (`families.ts`: grass comes last). */
const GROWN = 1_100;
/** The coarse picture that comes first is so many sizes coarser: a sixteenth as many pieces. */
const SOON = 2;
/** What was worked out of trees and rocks is kept for so many squares. */
const SQUARES = 900;

/** A copy that holds on to nothing else. */
const thinned = (b: FamilyBatch): FamilyBatch => ({
  ...b, wx: b.wx.slice(), wz: b.wz.slice(), size: b.size.slice(), girth: b.girth.slice(), spin: b.spin.slice(), lean: b.lean.slice(), leanDir: b.leanDir.slice(), tint: b.tint.slice(), rank: b.rank.slice(), variant: b.variant.slice(), site: b.site.slice(), ids: null,
});
const NOTHING = {} as Square['batches'];

export const dotOf = (level: number): number => MAPS.finest * 2 ** level;

/** The pieces for a map of this scale: a dot of ground to a point, or up to two where it isn't one of the sizes there are. */
export const levelFor = (scale: number): number => Math.max(0, Math.min(LAST, Math.ceil(Math.log2(scale / MAPS.finest) - 0.1)));

/** How trees are drawn: by their trunks and shade, as crowns, or not one by one. */
type Trees = 'trunks' | 'crowns' | 'none';
const LOOKS: readonly Trees[] = ['trunks', 'crowns', 'none'];
const treesAt = (level: number): Trees => (dotOf(level) < CROWNS ? 'trunks' : dotOf(level) <= MAJORS_TO ? 'crowns' : 'none');

interface Tile {
  readonly level: number;
  readonly x: number;
  readonly z: number;
  /** As in the pieces it is laid down beside, and not as its own size would have it: a crown would end where the next piece begins. */
  readonly trees: Trees;
  readonly canvas: HTMLCanvasElement;
  /** The ground it was drawn from, and whether something that grows there hadn't come yet. */
  ground: number;
  thin: boolean;
  used: number;
}

type Wanted = Pick<Tile, 'level' | 'x' | 'z' | 'trees'>;

const keyOf = ({ level, x, z, trees }: Wanted): string => `${level}:${x},${z}:${trees}`;
const pieceOf = ({ level, x, z }: Omit<Wanted, 'trees'>): Piece => {
  const dot = dotOf(level), long = SIDE * dot;
  return { wx: x * long, wz: z * long, side: SIDE, dot };
};

export class Tiles {
  /** Another number whenever a piece has come that wasn't there. */
  version = 0;
  /** How many are kept. */
  most: number = MAPS.kept.small;
  private readonly tiles = new Map<string, Tile>();
  private readonly spare: HTMLCanvasElement[] = [];
  private wanted: Wanted[] = [];
  private making: { readonly key: string; readonly work: Generator<void, Tile | null> } | null = null;
  private readonly painter: GroundPainter;
  private readonly squares = new Map<string, Square>();
  private readonly scratch = document.createElement('canvas');
  private readonly dots: ImageData | null;
  private turn = 0;
  /** Something that grows on what was laid down last hadn't come yet. */
  unripe = false;
  /** Where she is: what is small grows only round her. */
  her: WorldPoint = world(0, 0);

  constructor(private readonly land: TileLand) {
    this.painter = new GroundPainter(land);
    this.scratch.width = this.scratch.height = SIDE;
    this.dots = this.scratch.getContext('2d')?.createImageData(SIDE, SIDE) ?? null;
  }

  /** Is there nothing left to make of what was asked for last? */
  get settled(): boolean {
    return this.making === null && this.wanted.length === 0;
  }

  /**
   * Lays down what there is of the ground in a view, and remembers what is missing. The canvas has `sharp` dots to a point, and every edge comes to lie on
   * one of them, or the island would show between two pieces. Not for a view that is turned: that is done with the whole of it. `soon`: a coarse picture of
   * all of it is made first, for a view as large as the screen.
   */
  lay(ink: CanvasRenderingContext2D, view: MapView, sharp: number, soon: boolean): void {
    const level = levelFor(view.scale), trees = treesAt(level), nw = offMap(view, 0, 0), se = offMap(view, view.wide, view.high), long = SIDE * dotOf(level);
    const x0 = Math.floor(nw.wx / long), x1 = Math.floor(se.wx / long), z0 = Math.floor(nw.wz / long), z1 = Math.floor(se.wz / long);
    const missing: (Wanted & { far: number })[] = [], first = new Map<string, Wanted & { far: number }>(), here: Tile[] = [], over = new Set<Tile>();
    this.turn += 1;
    this.unripe = false;
    for (let z = z0; z <= z1; z += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const want = { level, x, z, trees }, tile = this.tiles.get(keyOf(want)), old = tile !== undefined && this.isOld(tile), far = Math.hypot((x + 0.5) * long - view.at.wx, (z + 0.5) * long - view.at.wz);
        if (tile === undefined || old) missing.push({ ...want, far });
        if (tile?.thin === true) this.unripe = true;
        if (tile !== undefined) here.push(tile);
        else {
          const stand = this.above(want);
          if (stand !== null) over.add(stand);
          if (soon && level + SOON <= LAST && (stand === null || stand.level > level + SOON || stand.trees !== trees)) {
            const rough = { level: level + SOON, x: x >> SOON, z: z >> SOON, trees };
            if (!first.has(keyOf(rough))) first.set(keyOf(rough), { ...rough, far: far - 1e9 });
          }
        }
      }
    }
    this.wanted = [...first.values(), ...missing].sort((a, b) => a.far - b.far);
    const edge = (v: number, middle: number, half: number): number => Math.round(((v - middle) / view.scale + half) * sharp) / sharp;
    for (const tile of [...[...over].sort((a, b) => b.level - a.level), ...here]) {
      const { wx, wz, dot } = pieceOf(tile), wide = SIDE * dot;
      const left = edge(wx, view.at.wx, view.wide / 2), top = edge(wz, view.at.wz, view.high / 2), right = edge(wx + wide, view.at.wx, view.wide / 2), bottom = edge(wz + wide, view.at.wz, view.high / 2);
      tile.used = this.turn;
      ink.drawImage(tile.canvas, left, top, right - left, bottom - top);
    }
  }

  /** Makes some of what is missing, until then, ms. True when another piece is there. */
  work(until: number): boolean {
    const was = this.version;
    while (!this.settled && performance.now() < until) {
      if (this.making === null) {
        const next = this.wanted.shift() as Wanted;
        this.making = { key: keyOf(next), work: this.make(next) };
      }
      const { done, value } = this.making.work.next();
      if (done !== true) continue;
      const { key } = this.making;
      this.making = null;
      if (value === null || value === undefined) continue;
      this.letGo(this.tiles.get(key));
      this.tiles.set(key, value);
      this.version += 1;
      this.tidy();
    }
    return this.version !== was;
  }

  /** The big map is put away: what only it needed goes. */
  tidy(): void {
    if (this.tiles.size <= this.most) return;
    const out = [...this.tiles].sort(([, a], [, b]) => a.used - b.used).slice(0, this.tiles.size - this.most);
    for (const [key, tile] of out) {
      this.tiles.delete(key);
      this.letGo(tile);
    }
    if (this.tiles.size <= MAPS.kept.small) this.spare.length = Math.min(this.spare.length, 8);
  }

  private letGo(tile: Tile | undefined): void {
    if (tile !== undefined && this.spare.length < 24) this.spare.push(tile.canvas);
  }

  /** The nearest coarser piece that this one is a part of, and rather one with the same trees. */
  private above({ level, x, z, trees }: Wanted): Tile | null {
    for (const as of [trees, ...LOOKS.filter((t) => t !== trees)]) {
      for (let up = 1; level + up <= LAST; up += 1) {
        const tile = this.tiles.get(keyOf({ level: level + up, x: x >> up, z: z >> up, trees: as }));
        if (tile !== undefined) return tile;
      }
    }
    return null;
  }

  private isOld(tile: Tile): boolean {
    const { wx, wz, dot } = pieceOf(tile), half = (SIDE * dot) / 2;
    if (this.land.changedNear(world(wx + half, wz + half), half + dot) > tile.ground) return true;
    return tile.thin && this.isGrown(pieceOf(tile));
  }

  /** Has all that is small come where this piece is? */
  private isGrown(piece: Piece): boolean {
    return cellsOf(piece, 0).every((id) => distanceToCell(this.her, id) < GROWN && this.land.populationOf(id) !== null);
  }

  private *make(want: Wanted): Generator<void, Tile | null> {
    const { land, scratch, dots } = this, piece = pieceOf(want), { wx, wz, dot } = piece, half = (SIDE * dot) / 2, canvas = this.spare.pop() ?? document.createElement('canvas'), ink = canvas.getContext('2d');
    if (ink === null || dots === null) return null;
    const ground = land.changedNear(world(wx + half, wz + half), half + dot);
    yield* this.painter.paint(piece, dots.data);
    canvas.width = canvas.height = SIDE * SHARP;
    (scratch.getContext('2d') as CanvasRenderingContext2D).putImageData(dots, 0, 0);
    ink.imageSmoothingEnabled = true;
    ink.drawImage(scratch, 0, 0, SIDE * SHARP, SIDE * SHARP);
    yield;
    const sharp = SHARP / dot;
    let thin = false;
    if (dot <= MINORS_TO) {
      thin = !this.isGrown(piece);
      const near = cellsOf(piece, farthest(MINORS)).flatMap((id) => land.populationOf(id) ?? []);
      for (const family of MINORS) {
        for (const square of near) drawFamily(ink, square, family, piece, sharp, false);
        yield;
      }
    }
    if (want.trees !== 'none') {
      const near: Square[] = [];
      for (const id of cellsOf(piece, farthest(MAJORS))) {
        near.push(this.majorsIn(id));
        yield;
      }
      for (const family of MAJORS) {
        for (const square of near) drawFamily(ink, square, family, piece, sharp, want.trees === 'crowns');
        yield;
      }
    }
    return { ...want, canvas, ground, thin, used: this.turn };
  }

  /**
   * Trees, bushes and rocks are the same for everybody and can be worked out for any square there is. Only what there is of them is kept: what comes
   * back has room in it for a whole meadow, nearly a megabyte.
   */
  private majorsIn(id: ObjectCellId): Square {
    const key = cellKey(id);
    let square = this.squares.get(key);
    if (square === undefined) {
      if (this.squares.size > SQUARES) this.squares.clear();
      const near = distanceToCell(this.her, id) < GROWN ? this.land.populationOf(id) : null;
      if (near !== null) return near;
      const all = populateCell(id, { seed: WORLD_SEED, habitatAt: this.land.habitatAt, families: MAJORS, cleared: this.land.cleared });
      square = { batches: { ...NOTHING, ...Object.fromEntries(MAJORS.map((f) => [f, thinned(all.batches[f])])) } };
      this.squares.set(key, square);
    }
    return square;
  }
}
