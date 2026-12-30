/**
 * WHAT ONE PHONE HAS BEEN TOLD of what lies about out of its place and of what was eaten from. It hears only of what is
 * near her ant: the rest would be a flood for her phone, and would say where others are.
 *
 * A THING IS NEAR her in three ways: she is near where it lies, or near the place it is missing from, or she sees somebody who
 * has it. When that is over it is of no concern to her, and her phone takes it to be at home again. While she stays about the same
 * place she hears of what changes near her. Each time she has gone on for `MOVES_ON`, or was put somewhere, all there is round
 * her is held against what she has been told, and the difference is told a little at a time, the nearest first: her phone has to work
 * out every one of them. So what is within 100 m of her is always as she has it, and that is twenty times as far as she sees a pebble.
 *
 * Pure. The server runs this file.
 */
import { squareMiddle, addressOf } from '../ground/thingName';
import { SOURCES_AT_ONCE, type SourceState } from '../forage/Stock';
import { STEPS_PER_CM } from './pose';
import type { HostMessage } from './protocol';
import { THINGS_AT_ONCE, type ThingState } from './things';

/** How far off she still hears of it, cm. As far as ants are shown (`Host.ts`). */
export const HEARD_WITHIN = 30_000;
/** After so many cm she is told of what she has come near to. */
export const MOVES_ON = 10_000;
/** The most that is told at once to somebody who has just come in, and is still loading. */
const AT_FIRST = 400;
/** Things told in one step of the host: to somebody at play, whose phone has a picture to draw, and to somebody on her way, who sees none. */
const A_STEP = 8, A_STEP_WAITING = THINGS_AT_ONCE;

export interface Place {
  readonly x: number;
  readonly z: number;
}

/** What the host knows, for one phone. */
export interface Island {
  /** Everything out of its place, and one of them. */
  readonly things: ReadonlyMap<string, ThingState>;
  /** All that has been eaten from, how it is with one of them, and about where that is. */
  sources(): readonly SourceState[];
  source(name: string): SourceState;
  sourceAt(name: string): Place | null;
  /** Is the ant of this id shown to her, or is it she herself? */
  sees(id: string): boolean;
  send(message: HostMessage): void;
}

/** Where a thing is missing from while it isn't there: as near as anyone knows who doesn't know the ground. */
export function missingFrom(name: string): Place | null {
  const address = addressOf(name);
  if (address === null) return null;
  const { wx, wz } = squareMiddle(address);
  return { x: wx, z: wz };
}

const isOut = ({ by, at, off }: ThingState): boolean => by !== undefined || at !== undefined || off === true;

export class Surroundings {
  /** Where she was when she was last told of everything round her. */
  private x = NaN;
  private z = NaN;
  /** By name, the change of it she has heard of last. What isn't in here is at home, as far as she knows. */
  private readonly known = new Map<string, number>();
  private readonly tasted = new Set<string>();
  /** What may have to be told, the most urgent last. */
  private readonly things: string[] = [];
  private readonly sources: string[] = [];
  /** She has been let in, and not all has been told her yet; and none of it. */
  private opening = false;
  private first = false;

  constructor(private readonly island: Island) {}

  /** She comes in here. Returns how many things she will be told of. */
  open(x: number, z: number): number {
    this.known.clear();
    this.tasted.clear();
    this.look(x, z);
    this.first = this.opening = this.things.length > 0;
    return this.things.length;
  }

  /** And is told of what is nearest. */
  greet(): void {
    for (let left = AT_FIRST; left > 0 && this.things.length > 0; left -= THINGS_AT_ONCE) this.sayThings(THINGS_AT_ONCE);
    while (this.sources.length > 0) this.saySources();
  }

  /** Once a step: she is here now. `waiting`: she is on her way, or her phone is still loading. */
  step(x: number, z: number, waiting: boolean): void {
    // Not a number as long as she was never told anything.
    if (Math.hypot(x - this.x, z - this.z) >= MOVES_ON) this.look(x, z);
    if (this.opening || this.things.length > 0) this.sayThings(waiting ? A_STEP_WAITING : A_STEP);
    else if (this.sources.length > 0) this.saySources();
  }

  /** Something has happened to a thing: she hears of it if it concerns her, or did until now. */
  changed(thing: ThingState, home: Place | null, x: number, z: number): void {
    const { name, n } = thing;
    if (isOut(thing) && this.concerns(thing, home, x, z)) {
      if (this.known.get(name) !== n) this.putRight(thing);
    } else if (this.known.has(name)) this.putRight({ name, n });
  }

  /** Somebody who has this in her jaws has come into sight, or is gone from it. */
  carried(name: string, x: number, z: number): void {
    const thing = this.island.things.get(name);
    if (thing !== undefined) this.changed(thing, missingFrom(name), x, z);
  }

  /** How it is with a thing, whether she is near it or not: it was she who did that, or she got it wrong. */
  putRight(thing: ThingState): void {
    if (isOut(thing)) this.known.set(thing.name, thing.n);
    else this.known.delete(thing.name);
    this.island.send({ kind: 'thing', thing });
  }

  /** Somebody has eaten from this, there. */
  eaten(source: SourceState, at: Place | null, x: number, z: number): void {
    if (at !== null && this.within(at.x, at.z, x, z)) this.taste(source);
  }

  /** How it is with a source, whether she is near it or not. */
  taste(source: SourceState): void {
    this.tasted.add(source.name);
    this.island.send({ kind: 'source', source });
  }

  private within(px: number, pz: number, x: number, z: number): boolean {
    return (px - x) ** 2 + (pz - z) ** 2 < HEARD_WITHIN * HEARD_WITHIN;
  }

  private concerns({ at, by }: ThingState, home: Place | null, x: number, z: number): boolean {
    return (home !== null && this.within(home.x, home.z, x, z)) || (at !== undefined && this.within(at[0] / STEPS_PER_CM, at[2] / STEPS_PER_CM, x, z)) || (by !== undefined && by.some((h) => this.island.sees(h.id)));
  }

  /** Hold all there is round her against what she has been told. */
  private look(x: number, z: number): void {
    const { island, known, things, sources } = this, far = new Map<string, number>();
    this.x = x;
    this.z = z;
    // What is no longer of any concern comes last.
    for (const name of known.keys()) far.set(name, Infinity);
    for (const [name, thing] of island.things) {
      const home = missingFrom(name);
      if (!this.concerns(thing, home, x, z)) continue;
      if (known.get(name) === thing.n) far.delete(name);
      else far.set(name, Math.min(home === null ? Infinity : Math.hypot(home.x - x, home.z - z), thing.at === undefined ? Infinity : Math.hypot(thing.at[0] / STEPS_PER_CM - x, thing.at[2] / STEPS_PER_CM - z)));
    }
    things.length = 0;
    // Backwards: they are taken from the end.
    for (const [name] of [...far].sort((a, b) => (a[1] === b[1] ? 0 : b[1] - a[1]))) things.push(name);
    sources.length = 0;
    for (const name of new Set([...island.sources().map((s) => s.name), ...this.tasted])) {
      const at = island.sourceAt(name);
      if (at !== null && this.within(at.x, at.z, x, z)) sources.push(name);
    }
  }

  private sayThings(most: number): void {
    const { island, known, things } = this, said: ThingState[] = [];
    while (said.length < most && things.length > 0) {
      const name = things.pop() as string, thing = island.things.get(name), had = known.get(name);
      if (thing !== undefined && this.concerns(thing, missingFrom(name), this.x, this.z)) {
        if (had === thing.n) continue;
        known.set(name, thing.n);
        said.push(thing);
      } else if (had !== undefined) {
        known.delete(name);
        said.push({ name, n: thing?.n ?? had });
      }
    }
    const last = this.opening && things.length === 0;
    if (said.length > 0 || last) island.send({ kind: 'things', first: this.first, last, things: said });
    this.first = false;
    if (last) this.opening = false;
  }

  private saySources(): void {
    const { island, sources } = this, said = sources.splice(Math.max(0, sources.length - SOURCES_AT_ONCE)).map((name) => island.source(name));
    for (const { name } of said) this.tasted.add(name);
    island.send({ kind: 'sources', sources: said });
  }
}
