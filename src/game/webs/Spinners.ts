/**
 * WHOSE WEB HANGS WHERE, of all who live near her and spin (`docs/WEBS.md`). Each lives in a seat for good (`wildlife/homes.ts`), and her web follows from that: its place is looked for about her home (`seeks`) and its seed is the seat's name.
 * So it is the same web on every phone and every day, and nothing of it is written down but what is torn (`state.ts`). Whoever finds no place for one has none, and nobody sits there.
 *
 *   SQUARES   are looked through one after the other, the nearest first, and in each of them one home after the other: where one has her web nobody hangs another beside it
 *   WEBS      are built once she comes nearer
 *   NEAR      are those she could walk into. By that list webs wake up (`Snares`), and with them their spiders
 *
 * A LITTLE IN EVERY FRAME. A square takes some fifty milliseconds for each home and a web twenty, so all of it goes in small steps for as long as there is time (`update`). An ant is slow: it is long done before she is there.
 *
 * THE GROUND HAS TO BE THE ONE THAT STAYS. No square is looked through before the finest piece of the survey is there, and if the ground under a web turns out to be another one all the same, that square is looked through anew.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { cellKey, cellsWithin, distanceToCell, type ObjectCellId } from '../../engine/world/objects/cells';
import data from '../data/webs.json';
import { insectName, insectParts } from '../life/names';
import type { Vec3 } from '../vec';
import { wordOf } from '../wildlife/cast';
import { homesIn, type Land } from '../wildlife/homes';
import { LIVE } from '../wildlife/kinds';
import type { Wildlife } from '../wildlife/Wildlife';
import type { Pattern, Site, Web } from './contract';
import { seeks, type Outside, type Place } from './places';
import { plansWeb } from './plan';
import type { Hung } from './Snares';
import type { Steps } from './steps';
import { waysOf } from './ways';

/** Somebody who lives in a web: the name of her seat, what sort of web she makes, and where she is at home. */
export interface Spinner {
  readonly name: string;
  readonly pattern: Pattern;
  readonly at: WorldPoint;
}

const SPINNERS = data.spinners.all as unknown as readonly (readonly [species: string, pattern: Pattern])[];

/** Everybody who spins and lives in a square, as `SpinnersOptions.livesIn` wants it. */
export const spinnersIn = (cell: ObjectCellId, seed: number, wildlife: Pick<Wildlife, 'expected'>, land: Land): readonly Spinner[] => SPINNERS.flatMap(([species, pattern]) => {
  const kind = LIVE.find(({ game }) => game === species);
  return kind === undefined ? [] : homesIn(kind, cell, wildlife.expected(kind, cell), seed, land).map(({ n, at }) => ({ name: insectName(species, cell.cx, cell.cz, n), pattern, at }));
});

export interface SpinnersOptions {
  readonly ground: Outside & { forgets(at: WorldPoint, also?: WorldPoint | null): void; clear(): void };
  /** Everybody who spins and lives in that square, in the order of their seats. */
  readonly livesIn: (cell: ObjectCellId) => readonly Spinner[];
  /** What says how many there are: another object once any of that has changed (the world's settings). */
  readonly settings: () => unknown;
  /** Is the ground so far round a place as fine as it will ever be? */
  readonly isFine: (at: WorldPoint, within: number) => boolean;
  /** ms. Left out: the real ones. */
  readonly clock?: () => number;
}

/** cm. Squares so near to her are looked through, webs so near to her are built, and so near they are awake and stay so until they are that far off: as far as any animal lives (`Minds`). */
const LOOKS = 1250, BUILDS = 950, WAKES = 650, SLEEPS = 760;
/** cm she has gone, and s, until it is asked again who is near. And cm: from so far off a square is forgotten. */
const GOES = 60, ASKS = 1, FORGETS = 4000;
/** cm: the ground under a web is another one if it is that much higher or lower. */
const OTHER = 0.15;

interface One extends Spinner {
  readonly seed: number;
  /** Null: there is none for her. */
  readonly place: Place | null;
  /** How high the ground was there. */
  readonly high: number;
  /** Null: not built yet, or there is none to be built. */
  hung: Hung | null;
  built: boolean;
}
interface Square {
  readonly cell: ObjectCellId;
  lives: readonly Spinner[];
  /** Null: not looked through yet. */
  all: One[] | null;
}

const flat = (at: WorldPoint, { x, z }: Pick<Vec3, 'x' | 'z'>): number => Math.hypot(at.wx - x, at.wz - z);
const isSame = (a: readonly Spinner[], b: readonly Spinner[]): boolean => a.length === b.length && a.every(({ name, at }, i) => name === b[i].name && at.wx === b[i].at.wx && at.wz === b[i].at.wz);

export class Spinners {
  /** Those she could walk into. The same list always, and a web in it is the same object for as long as it is there. */
  readonly near: Hung[] = [];
  private readonly squares = new Map<string, Square>();
  private job: Steps<void> | null = null;
  private asked: WorldPoint | null = null;
  /** Somewhere else there are to be webs as well: round her own ant, while the player goes about as an animal (`control/both.ts`). Null: nowhere. */
  private also: WorldPoint | null = null;
  private since = 0;
  private by: unknown = undefined;

  constructor(private readonly options: SpinnersOptions) {}

  /** Once a frame while she is outside: for so many ms something is done for the webs about her, and about that other place. */
  update(at: WorldPoint, ms: number, dt: number, also: WorldPoint | null = null): void {
    const { clock = () => performance.now() } = this.options, end = clock() + ms;
    this.since += dt;
    this.also = also;
    if (this.asked === null || this.since > ASKS || Math.hypot(at.wx - this.asked.wx, at.wz - this.asked.wz) > GOES) this.asks(at);
    do {
      this.job ??= this.nextJob(at);
      if (this.job === null) break;
      if (this.job.next().done === true) this.job = null;
    } while (clock() < end);
    this.wakes(at);
  }

  /** There is nothing left to do for a place: all webs she could walk into there are built. Nobody has been told of it yet, or ground is missing: false. */
  isReady(at: WorldPoint): boolean {
    return this.job === null && this.asked !== null && this.nextJob(at) === null && cellsWithin(at, LOOKS).every((cell) => this.squares.get(cellKey(cell))?.all != null);
  }

  /** The web of whoever lives in that seat. Null: there is no place for one, and nobody sits there. Undefined: nobody has looked for it, or it isn't built yet. */
  webOf(name: string): Web | null | undefined {
    for (const { all } of this.squares.values()) for (const one of all ?? []) if (one.name === name) return one.built ? one.hung?.web ?? null : one.place === null ? null : undefined;
    return undefined;
  }

  /** Where the nearest web of somebody of that kind is, of all places that are known by now, whether it is built already or not. Null: there is none round here. */
  nearestTo(at: WorldPoint, species: string): Site | null {
    let site: Site | null = null;
    for (const { all } of this.squares.values()) for (const { name, place } of all ?? []) if (place !== null && insectParts(name)?.species === species && (site === null || flat(at, place.site.at) < flat(at, site.at))) site = place.site;
    return site;
  }

  // ------------------------------------------------------------------------------------------

  /** cm to the nearer of the two places. */
  private farOff(at: WorldPoint, p: Pick<Vec3, 'x' | 'z'>): number {
    return this.also === null ? flat(at, p) : Math.min(flat(at, p), flat(this.also, p));
  }

  private toCell(at: WorldPoint, cell: ObjectCellId): number {
    return this.also === null ? distanceToCell(at, cell) : Math.min(distanceToCell(at, cell), distanceToCell(this.also, cell));
  }

  private asks(at: WorldPoint): void {
    const { also, squares, options: { livesIn, settings, ground } } = this, now = settings(), isNew = this.by !== now;
    this.asked = { ...at };
    this.since = 0;
    this.by = now;
    for (const [key, square] of squares) {
      if (this.toCell(at, square.cell) > FORGETS) {
        squares.delete(key);
        continue;
      }
      if (isNew) {
        const lives = livesIn(square.cell);
        if (!isSame(lives, square.lives)) squares.set(key, { cell: square.cell, lives, all: null });
      }
    }
    for (const cell of also === null ? cellsWithin(at, LOOKS) : [...cellsWithin(at, LOOKS), ...cellsWithin(also, LOOKS)]) if (!squares.has(cellKey(cell))) squares.set(cellKey(cell), { cell, lives: livesIn(cell), all: null });
    // Has the ground come to be another one under any of them?
    let isOther = false;
    for (const square of squares.values()) if (square.all?.some(({ place, high }) => place !== null && Math.abs(ground.surface.groundAt(world(place.site.at.x, place.site.at.z)) - high) > OTHER) === true) {
      square.all = null;
      isOther = true;
    }
    if (isOther) {
      ground.clear();
      this.job = null;
    } else ground.forgets(at, also);
  }

  /** What is to be done next, or null: nothing. */
  private nextJob(at: WorldPoint): Steps<void> | null {
    let one: One | null = null, least = BUILDS;
    for (const { all } of this.squares.values()) for (const o of all ?? []) {
      if (o.built || o.place === null || this.farOff(at, o.place.site.at) >= least) continue;
      least = this.farOff(at, o.place.site.at);
      one = o;
    }
    if (one !== null) return this.builds(one);
    let square: Square | null = null;
    least = LOOKS;
    for (const s of this.squares.values()) {
      const far = s.all === null ? this.toCell(at, s.cell) : Infinity;
      if (far > least || (square !== null && far === least)) continue;
      least = far;
      square = s;
    }
    if (square === null) return null;
    if (square.lives.length === 0) {
      square.all = [];
      return this.nextJob(at);
    }
    return this.options.isFine(at, LOOKS) && (this.also === null || this.options.isFine(this.also, LOOKS)) ? this.looksThrough(square) : null;
  }

  /** One home after the other: two webs don't hang in the same place. */
  private *looksThrough(square: Square): Steps<void> {
    const { ground } = this.options, all: One[] = [], taken: Vec3[] = [];
    for (const { name, pattern, at } of square.lives) {
      const seed = wordOf(name), place = yield* seeks(pattern, ground, at, seed, taken);
      if (place !== null) taken.push(place.site.at);
      all.push({ name, pattern, at, seed, place, high: place === null ? 0 : ground.surface.groundAt(world(place.site.at.x, place.site.at.z)), hung: null, built: place === null });
    }
    square.all = all;
  }

  private *builds(one: One): Steps<void> {
    const { place, seed, name } = one;
    if (place === null) return;
    const web = yield* plansWeb(place.site, seed);
    // The ways in it as well: its spider asks for them as soon as she is there.
    if (web !== null) yield* waysOf(web).readies();
    one.built = true;
    one.hung = web === null ? null : { name, web };
  }

  private wakes(at: WorldPoint): void {
    const { near } = this, was = new Set(near);
    let isOther = false;
    const now: Hung[] = [];
    for (const { all } of this.squares.values()) for (const { hung } of all ?? []) {
      if (hung === null || this.farOff(at, hung.web.at) > (was.has(hung) ? SLEEPS : WAKES)) continue;
      now.push(hung);
      isOther ||= !was.has(hung);
    }
    if (isOther || now.length !== near.length) near.splice(0, Infinity, ...now);
  }
}
