/**
 * WHICH LESSON IS ON, and which she has learned, kept on this phone. A new life begins with the first again. She can leave
 * the rest out, and start over from the settings.
 *
 * Pure, but for where it is kept.
 */
import { LESSONS, type Doing, type Lesson } from './list';

const KEY = 'dominion.lessons';
/** Seconds one that was done goes on being shown, and the pause until the next. */
export const PRAISE = 1.3, PAUSE = 0.9;
/** One that makes no sense any more stays so long, or it would come and go with every step beside a drop. */
const LINGERS = 1.2;

/** What the screen knows of her at every frame. The rest is worked out from how it changes. */
export interface Sight extends Omit<Doing, 'seconds' | 'turned' | 'walked' | 'drank' | 'ate' | 'fromFlask'> {
  /** Which way the camera looks, degrees, and how far she has walked in this life, cm. */
  readonly bearing: number;
  readonly travelled: number;
  /** 0..1, and points in her second stomach. */
  readonly food: number;
  readonly water: number;
  readonly held: number;
}

interface Kept {
  readonly learned: readonly string[];
  /** She doesn't want to be taught. */
  readonly off: boolean;
}

function load(): Kept {
  try {
    const { learned, off } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    return { learned: Array.isArray(learned) ? learned.filter((id): id is string => typeof id === 'string').slice(0, 200) : [], off: off === true };
  } catch {
    // Storage can be off or holding rubbish.
    return { learned: [], off: false };
  }
}

/** Less than this isn't a mouthful: she may have grown. */
const MOUTHFUL = 0.004;

export class Lessons {
  private kept = load();
  /** The one that is on, or null, and whether she has just done it. */
  now: Lesson | null = null;
  praised = false;
  /** Seconds: until the next may come, since the one that is on was done, and since it last made sense. */
  private wait = PAUSE;
  private since = 0;
  private idle = 0;
  private last: Sight | null = null;
  private readonly did = { seconds: 0, turned: 0, walked: 0, drank: false, ate: false, fromFlask: false };

  constructor(private readonly list: readonly Lesson[] = LESSONS) {}

  get off(): boolean {
    return this.kept.off;
  }

  /** Once a frame, while she can read. */
  pass(sight: Sight, dt: number): void {
    this.count(sight, dt);
    if (this.kept.off) return;
    const doing: Doing = { ...sight, ...this.did };
    if (this.now === null) {
      this.wait -= dt;
      if (this.wait > 0) return;
      const { learned } = this.kept, next = this.list.find((l) => !learned.includes(l.id) && l.after.every((id) => learned.includes(id)) && l.when(doing));
      if (next !== undefined) this.begin(next);
      return;
    }
    if (this.praised) {
      this.since += dt;
      if (this.since >= PRAISE) this.end();
      return;
    }
    if (this.now.done?.(doing) === true) {
      this.learn();
      return;
    }
    this.idle = this.now.when(doing) ? 0 : this.idle + dt;
    if (this.idle > LINGERS) this.end();
  }

  /** She has read it. */
  read(): void {
    if (this.now?.done === null && !this.praised) {
      this.learn();
      this.end();
    }
  }

  /** No more of it. */
  skip(): void {
    this.end();
    this.keep({ ...this.kept, off: true });
  }

  /** From the first one on: a new life, or she asked for it. */
  startAfresh(): void {
    this.end();
    this.keep({ learned: [], off: false });
  }

  /** What she has done since the last frame. */
  private count(sight: Sight, dt: number): void {
    const { did, last } = this;
    this.last = sight;
    did.seconds += dt;
    if (last === null) return;
    const turn = Math.abs(((sight.bearing - last.bearing + 540) % 360) - 180), step = sight.travelled - last.travelled;
    // Put somewhere else she hasn't turned or walked there.
    if (turn < 60) did.turned += (turn * Math.PI) / 180;
    if (step > 0 && step < 20) did.walked += step;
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
    Object.assign(this.did, { seconds: 0, turned: 0, walked: 0, drank: false, ate: false, fromFlask: false });
  }

  private learn(): void {
    const { learned } = this.kept, { id } = this.now as Lesson;
    this.praised = true;
    this.since = 0;
    if (!learned.includes(id)) this.keep({ ...this.kept, learned: [...learned, id] });
  }

  private end(): void {
    this.now = null;
    this.praised = false;
    this.wait = PAUSE;
  }

  private keep(kept: Kept): void {
    this.kept = kept;
    try {
      localStorage.setItem(KEY, JSON.stringify(kept));
    } catch {
      // It holds until the game is closed.
    }
  }
}
