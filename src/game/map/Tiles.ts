/**
 * THE GROUND IN PIECES, for both maps. Each is a small canvas with a square of the island on it, at one of a dozen sizes, each
 * twice as coarse as the one before, and is drawn once and kept. So a map that moves only lays the same pieces down
 * somewhere else, and she can walk for a minute on what was drawn in the first second of it.
 *
 * What is missing is made a little at a time (`work`), what lies nearest the middle first. Until a piece is there the
 * coarser one it is a part of stands in for it, or the finer ones that are a part of it, or the picture of the whole island; and on the
 * big map it comes in gently over that, for a square that is suddenly there is what one sees of a map.
 *
 * NO CANVAS HERE EVER HOLDS TWO PICTURES. All of the ground used to go through one that was painted over for each piece and copied from
 * there. An iPhone makes such a copy later than it is told to, and by then the next piece was on it: the sea lay in the forest and the beach in the
 * sea, while bushes and trunks, which are drawn straight onto their own piece, were where they belong (Joshua, 2026-12-27; no other
 * browser does it). So each piece is painted right where it stays, and its canvas isn't used again for another one.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { cellKey, distanceToCell, type ObjectCellId } from '../../engine/world/objects/cells';
import { populateCell, type CellPopulation, type FamilyBatch } from '../../engine/world/objects/populate';
import { WORLD_SEED } from '../../engine/world/objects/seed';
import { MAPS } from '../settings';
import { offMap, onMap, type MapView } from './contract';
import { GroundPainter, type Land, type Piece } from './ground';
import { cellsOf, CROWNS, drawFamily, farthest, MAJORS, MINORS, type Square } from './plants';

export interface TileLand extends Land {
  /** What has grown in a square for the picture of the world, or null: it isn't there. */
  readonly populationOf: (id: ObjectCellId) => CellPopulation | null;
  readonly cleared: (wx: number, wz: number) => boolean;
  /** Counts up when a finer piece of the survey comes for ground within so many cm of a place. */
  readonly changedNear: (at: WorldPoint, reach: number) => number;
}

/** Dots along a side of a piece. */
const SIDE = 128;
/** The coarsest: past it the picture of the whole island is as fine. */
const LAST = 12;
/** Up to so many cm a dot trees, bushes and rocks are drawn one by one, and up to so many everything. */
const MAJORS_TO = 40, MINORS_TO = 5;
/** Finer pieces stand in for a coarser one if they are no more than so many sizes finer. */
const FINER = 2;
/** A piece comes in over so many ms. */
const COMES = 180;
/** Its dots are given back once it hasn't been laid down for so many times: the last picture it is on may still be on its way to the screen. */
const RESTS = 3;
/** All that grows has come in a square no farther from her than this, cm (`families.ts`: grass comes last). */
const GROWN = 1_100;
/** The coarse pictures that come first are so many sizes coarser, the coarsest before the other: one or two pieces are all of the screen, and then a dozen. */
const SOON = [4, 2] as const;
/** What was worked out of trees and rocks is kept for so many squares. */
const SQUARES = 2_400;

/** A copy that holds on to nothing else. */
const thinned = (b: FamilyBatch): FamilyBatch => ({
  ...b, wx: b.wx.slice(), wz: b.wz.slice(), size: b.size.slice(), girth: b.girth.slice(), spin: b.spin.slice(), lean: b.lean.slice(), leanDir: b.leanDir.slice(), tint: b.tint.slice(), rank: b.rank.slice(), variant: b.variant.slice(), site: b.site.slice(), ids: null,
});
const NOTHING = {} as Square['batches'];

export const dotOf = (level: number): number => MAPS.finest * 2 ** level;

/** The pieces for a map of this scale: two dots to a point, or a little fewer, but never less than one, where it isn't one of the sizes there are. */
export const levelFor = (scale: number): number => Math.max(0, Math.min(LAST, Math.ceil(Math.log2(scale / MAPS.finest) - 1.1)));

/** From this scale on, cm to a point, the picture of the whole island is as fine as any piece of it. */
export const COARSEST = 2 * dotOf(LAST);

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
  /** When it was there first, ms, or 0: it is all there. */
  born: number;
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
  /** Pieces that are gone, but for their dots. */
  private readonly gone: Tile[] = [];
  private wanted: Wanted[] = [];
  private making: { readonly key: string; readonly work: Generator<void, Tile | null> } | null = null;
  private readonly painter: GroundPainter;
  private readonly squares = new Map<string, Square>();
  private turn = 0;
  /** Something that grows on what was laid down last hadn't come yet. */
  unripe = false;
  /** Something that was laid down last is still coming in. */
  coming = false;
  /** Somewhere on what was laid down last there was nothing at all yet. */
  bare = false;
  /** Where she is: what is small grows only round her. */
  her: WorldPoint = world(0, 0);

  constructor(private readonly land: TileLand) {
    this.painter = new GroundPainter(land);
  }

  /** Is there nothing left to make of what was asked for last? */
  get settled(): boolean {
    return this.making === null && this.wanted.length === 0;
  }

  /**
   * Lays down what there is of the ground in a view, and remembers what is missing. The canvas has `sharp` dots to a point, and every edge comes to lie on
   * one of them, or the island would show between two pieces. The view has north up. `turned`: the one it is for, if that has another way up: then they lie a little over
   * one another, for on a slant no edge comes to lie on a dot, and what is outside of it is left out. A coarse picture of
   * all of it is made first. `gently`: what is new comes in bit by bit, where that can be drawn in every frame.
   */
  lay(ink: CanvasRenderingContext2D, view: MapView, sharp: number, gently: boolean, turned: MapView | null = null): void {
    const level = levelFor(view.scale), trees = treesAt(level), nw = offMap(view, 0, 0), se = offMap(view, view.wide, view.high), long = SIDE * dotOf(level), now = performance.now();
    const x0 = Math.floor(nw.wx / long), x1 = Math.floor(se.wx / long), z0 = Math.floor(nw.wz / long), z1 = Math.floor(se.wz / long);
    const missing: (Wanted & { far: number })[] = [], first = new Map<string, Wanted & { far: number }>(), here: Tile[] = [], under = new Set<Tile>(), holes = new Set<string>();
    this.turn += 1;
    this.unripe = this.coming = this.bare = false;
    const over = turned === null ? 0 : 1.4 / sharp, reach = (long / view.scale) * Math.SQRT1_2;
    const isOut = (wx: number, wz: number): boolean => {
      if (turned === null) return false;
      const p = onMap(turned, wx, wz);
      return p.x < -reach || p.y < -reach || p.x > turned.wide + reach || p.y > turned.high + reach;
    };
    const shareOf = ({ born }: Tile): number => (born === 0 || !gently ? 1 : Math.min(1, (now - born) / COMES));
    for (let z = z0; z <= z1; z += 1) {
      for (let x = x0; x <= x1; x += 1) {
        if (isOut((x + 0.5) * long, (z + 0.5) * long)) continue;
        const want = { level, x, z, trees }, tile = this.tiles.get(keyOf(want)), old = tile !== undefined && this.isOld(tile), far = Math.hypot((x + 0.5) * long - view.at.wx, (z + 0.5) * long - view.at.wz);
        if (tile === undefined || old) missing.push({ ...want, far });
        if (tile?.thin === true) this.unripe = true;
        if (tile !== undefined) here.push(tile);
        if (tile !== undefined && shareOf(tile) === 1) continue;
        // Nothing is there yet, or one still sees through it.
        const stand = this.above(want);
        if (stand !== null) under.add(stand);
        holes.add(`${x},${z}`);
        if (tile !== undefined) {
          // There is nothing it could come in over.
          if (stand === null) tile.born = 0;
          continue;
        }
        if (stand === null) this.bare = true;
        for (const up of SOON) {
          // Trees one by one for a whole wood would take longer than all the rest.
          const rough = { level: level + up, x: x >> up, z: z >> up, trees: dotOf(level + up) <= MAJORS_TO ? trees : 'none' as Trees };
          if (rough.level <= LAST && (stand === null || stand.level > rough.level) && !first.has(keyOf(rough))) first.set(keyOf(rough), { ...rough, far: far - 1e9 * up });
        }
      }
    }
    // What is finer is there after she has gone farther out, and is a better picture than anything coarser.
    if (holes.size > 0) {
      for (const tile of this.tiles.values()) {
        const up = level - tile.level;
        if (up > 0 && up <= FINER && shareOf(tile) === 1 && holes.has(`${tile.x >> up},${tile.z >> up}`)) under.add(tile);
      }
    }
    for (const tile of under) if (this.above(tile) === null) tile.born = 0;
    this.wanted = [...first.values(), ...missing].sort((a, b) => a.far - b.far);
    const edge = (v: number, middle: number, half: number): number => Math.round(((v - middle) / view.scale + half) * sharp) / sharp;
    for (const tile of [...[...under].sort((a, b) => b.level - a.level), ...here]) {
      const { wx, wz, dot } = pieceOf(tile), wide = SIDE * dot, share = shareOf(tile);
      const left = edge(wx, view.at.wx, view.wide / 2), top = edge(wz, view.at.wz, view.high / 2), right = edge(wx + wide, view.at.wx, view.wide / 2), bottom = edge(wz + wide, view.at.wz, view.high / 2);
      tile.used = this.turn;
      if (share === 1) tile.born = 0;
      else this.coming = true;
      ink.globalAlpha = share;
      ink.drawImage(tile.canvas, left, top, right - left + over, bottom - top + over);
    }
    ink.globalAlpha = 1;
    this.giveBack();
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
      const was = this.tiles.get(key);
      if (was !== undefined) {
        // The same place with something new on it: it is simply there.
        value.born = 0;
        this.gone.push(was);
      }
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
      this.gone.push(tile);
    }
  }

  /** Phones have little room for canvases, and are slow to notice that nobody needs one any more. `all`: nothing of it is on the screen. */
  giveBack(all = false): void {
    while (this.gone.length > 0 && (all || this.turn - this.gone[0].used > RESTS)) {
      const { canvas } = this.gone.shift() as Tile;
      canvas.width = canvas.height = 0;
    }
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
    const { land } = this, piece = pieceOf(want), { wx, wz, dot } = piece, half = (SIDE * dot) / 2, canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIDE;
    const ink = canvas.getContext('2d'), dots = ink?.createImageData(SIDE, SIDE);
    if (ink === null || dots === undefined) return null;
    const ground = land.changedNear(world(wx + half, wz + half), half + dot);
    yield* this.painter.paint(piece, dots.data);
    ink.putImageData(dots, 0, 0);
    yield;
    const sharp = 1 / dot;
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
    return { ...want, canvas, ground, thin, used: this.turn, born: performance.now() };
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
