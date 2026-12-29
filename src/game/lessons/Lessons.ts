/**
 * WHICH LINE OF THE TUTORIAL IS ON, and which she has learned, kept on this phone. A new life begins with the first again.
 * She can leave the rest out, and start over from the settings. Steps of a quest aren't kept: how far she is with it says
 * enough.
 *
 * Pure, but for where it is kept.
 */
import { phoneShelf, type Shelf } from '../app/shelf';
import { LESSONS, type Doing, type Lesson } from './list';
import { sounds } from '../sound/calls';

const KEPT_AS = 'lessons';
/** Seconds one that was done goes on being shown, and the pause until the next. */
export const PRAISE = 0.8, PAUSE = 0.5;
/** Things have to stand otherwise for so long, or it would come and go with every step beside a drop. */
export const LINGERS = 0.45;
/** Farther than this in one frame, cm, she hasn't walked: she is led somewhere else now. */
const LEAP = 5;

/** What the screen knows of her at every frame. The rest is worked out from how it changes. */
export interface Sight extends Omit<Doing, 'seconds' | 'turned' | 'walked' | 'came' | 'drank' | 'ate' | 'fromFlask' | 'bitten' | 'gripped' | 'paced' | 'least'> {
  /** Which way the camera looks, degrees, and how far she has walked in this life, cm. */
  readonly bearing: number;
  readonly travelled: number;
  /** 0..1, and points in her second stomach. */
  readonly food: number;
  readonly water: number;
  readonly held: number;
  /** How often she has bitten something in this game, and how often she has taken hold of something to hang on to. */
  readonly bites: number;
  readonly grips: number;
  /** The speed she has picked. */
  readonly pace: string;
}

interface Kept {
  readonly learned: readonly string[];
  /** She doesn't want to be taught. */
  readonly off: boolean;
}

function load(shelf: Shelf): Kept {
  // It may hold rubbish.
  const { learned, off } = (shelf.read(KEPT_AS) ?? {}) as Record<string, unknown>;
  return { learned: Array.isArray(learned) ? learned.filter((id): id is string => typeof id === 'string').slice(0, 200) : [], off: off === true };
}

/** Less than this isn't a mouthful: she may have grown. */
const MOUTHFUL = 0.004;
const NONE = { seconds: 0, turned: 0, walked: 0, came: 0, drank: false, ate: false, fromFlask: false, bitten: 0, gripped: 0, paced: false } as const;

export class Lessons {
  private kept: Kept;
  /** Steps of quests that come only once, and have. */
  private readonly passed = new Set<string>();
  /** The one that is on, or null, and whether she has just done it. */
  now: Lesson | null = null;
  praised = false;
  /** She has opened it to read more: it stays until she closes it or has done it. Written by the screen. */
  reading = false;
  /** Seconds: until the next may come, since the one that is on was done, and since it last made sense. */
  private wait: number = PAUSE;
  private since = 0;
  private idle = 0;
  private last: Sight | null = null;
  private readonly did: { -readonly [K in keyof typeof NONE]: (typeof NONE)[K] extends boolean ? boolean : number } = { ...NONE };

  constructor(private readonly shelf: Shelf = phoneShelf, private readonly list: readonly Lesson[] = LESSONS) {
    this.kept = load(shelf);
  }

  get off(): boolean {
    return this.kept.off;
  }

  /** Once a frame, while she can read. */
  pass(sight: Sight, dt: number): void {
    this.count(sight, dt);
    if (this.kept.off) return;
    const doing: Doing = { ...sight, ...this.did, least: Math.min(sight.food, sight.water) };
    if (this.now === null) {
      this.wait -= dt;
      if (this.wait > 0) return;
      const next = this.list.find((l) => this.isNew(l, doing) && l.when(doing));
      if (next !== undefined) this.begin(next);
      return;
    }
    if (this.praised) {
      this.since += dt;
      if (this.since >= PRAISE) this.end();
      return;
    }
    if (this.now.done(doing)) {
      this.learn();
      return;
    }
    // On to the one that fits now, or comes before it, and without a pause: it is the same piece of work.
    // A step of a quest that is behind her is of no more use to her.
    const { now } = this, before = this.list.find((l) => l === now || (this.isNew(l, doing) && l.when(doing))), fits = now.when(doing) && (now.quest === undefined || now.quest === doing.quest);
    this.idle = before === now && fits ? 0 : this.idle + dt;
    if (this.idle > LINGERS) this.end(0);
  }

  /** No more of it, or on with it where she was. */
  set(on: boolean): void {
    this.end();
    this.keep({ ...this.kept, off: !on });
  }

  /** From the first one on: a new life, or she asked for it. */
  startAfresh(): void {
    this.end();
    this.passed.clear();
    this.keep({ learned: [], off: false });
  }

  /** Has it still to be taught? */
  private isNew({ id, quest, again, upTo = 1 }: Lesson, { quest: at, count, school }: Doing): boolean {
    if (quest === undefined && school) return false;
    if (quest !== undefined) return quest === at && count < upTo && (again === true || !this.passed.has(id));
    return !this.kept.learned.includes(id);
  }

  /** What she has done since the last frame. */
  private count(sight: Sight, dt: number): void {
    const { did, last } = this;
    this.last = sight;
    if (!this.reading) did.seconds += dt;
    if (last === null) return;
    const turn = Math.abs(((sight.bearing - last.bearing + 540) % 360) - 180), step = sight.travelled - last.travelled, nearer = last.away - sight.away;
    // Put somewhere else she hasn't turned or walked there.
    if (turn < 60) did.turned += (turn * Math.PI) / 180;
    if (step > 0 && step < 20) did.walked += step;
    if (Math.abs(nearer) < LEAP) did.came = Math.max(0, did.came + nearer);
    did.bitten += Math.max(0, sight.bites - last.bites);
    did.gripped += Math.max(0, sight.grips - last.grips);
    did.paced ||= sight.pace !== last.pace;
    const ate = sight.food - last.food > MOUTHFUL, drank = sight.water - last.water > MOUTHFUL, less = sight.held < last.held - 1e-6;
    if (less) did.fromFlask ||= ate || drank;
    else {
      did.ate ||= ate || (sight.held > last.held + 1e-6 && sight.mouth === 'eat');
      did.drank ||= drank || (sight.held > last.held + 1e-6 && sight.mouth === 'drink');
    }
  }

  private begin(lesson: Lesson): void {
    this.now = lesson;
    this.praised = false;
    this.since = this.idle = 0;
    Object.assign(this.did, NONE);
  }

  private learn(): void {
    sounds('lesson');
    const { learned } = this.kept, { id, quest, teaches = [] } = this.now as Lesson;
    this.praised = true;
    this.since = 0;
    if (quest !== undefined) this.passed.add(id);
    const fresh = [...(quest === undefined ? [id] : []), ...teaches].filter((what) => !learned.includes(what));
    if (fresh.length > 0) this.keep({ ...this.kept, learned: [...learned, ...fresh] });
  }

  private end(pause: number = PAUSE): void {
    this.now = null;
    this.praised = this.reading = false;
    this.wait = pause;
  }

  private keep(kept: Kept): void {
    this.kept = kept;
    this.shelf.write(KEPT_AS, kept);
  }
}
