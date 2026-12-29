/**
 * HOW MANY ARE AWAKE ROUND SOMEBODY AT ONCE. More animals may live near her than a phone can think for. So no more than `awake` of them (`data/wildlife-ours.json`) are awake, whatever kinds they are, and those are THE NEAREST OF THEM ALL.
 * The others are there as well: they have their seat, their level and their wounds, and only wait until they are among the nearest or until somebody farther off lies down.
 *
 * NOBODY HAS TO KNOW OF ANYBODY ELSE. The engine keeps aphids, worms and flies, the minds keep spiders and beetles, and whatever is still to come will be kept by somebody else again. Each of them says now and then of a kind how far off the
 * nearest are, and is told how many of those may be awake (`room`). As within a kind it is always the nearest who are, one number to a kind is all there is to say. And where there is more room than anybody has use for, everybody is awake.
 *
 * NEVER MORE, NOT EVEN FOR A MOMENT. Whoever has become one of the nearest has to wait until those who no longer are have lain down, half a second at the most. Whoever is awake counts as a little nearer than it is (that is for the one who keeps
 * it to see to), or two on the border would lie down and get up by turns.
 *
 * AND WHAT THEY DO IN ONE FRAME. Most of those who are awake can't be seen: they go on in simple steps, a few times a second and without their legs, and cost next to nothing. Dear is only who is in the picture, and of those that fight back
 * there is room for so many in it (`roomInFrame`). Aphids and flies are cheap by themselves: beyond half a metre one drawing does for all of them.
 *
 * Pure.
 */
import { AWAKE, FRAME, type Kind } from './kinds';

/** For how many of those that fight back there is room in one frame. */
export interface FrameRoom {
  /** So many move their legs in every frame, those that come out biggest on the screen. Any others that are seen take turns. */
  readonly full: number;
  /** And no more than so many are drawn, the biggest again. */
  readonly drawn: number;
}
/** That room, by how much of everything she lets the game draw (Settings, "Plants and pebbles"): `low` is for a phone that has less to spare than Joshua's iPhone 15 Plus, the other two are for his. */
export const roomInFrame = (level: keyof typeof FRAME): FrameRoom => FRAME[level];

interface Line {
  /** cm, nearest first. */
  far: readonly number[];
  awake: number;
}

/** How many of each kind are among the nearest so many of all. `far`: cm, nearest first. */
export function nearestOf<K>(near: ReadonlyMap<K, readonly number[]>, most: number): Map<K, number> {
  const taken = new Map<K, number>();
  for (let i = 0; i < most; i += 1) {
    let next: K | undefined, least = Infinity;
    for (const [kind, far] of near) {
      const n = taken.get(kind) ?? 0;
      if (n >= far.length || (next !== undefined && far[n] >= least)) continue;
      next = kind;
      least = far[n];
    }
    if (next === undefined) break;
    taken.set(next, (taken.get(next) ?? 0) + 1);
  }
  return taken;
}

export class Budget {
  private readonly book = new Map<Kind, Line>();

  constructor(readonly most: number = AWAKE) {}

  /** So far off are the nearest of a kind, cm, the nearest first. How many of them may be awake? From then on they count as awake. */
  room(kind: Kind, far: readonly number[]): number {
    const { book, most } = this;
    let line = book.get(kind), others = 0;
    if (line === undefined) book.set(kind, line = { far, awake: 0 });
    line.far = [...far];
    for (const [k, { awake }] of book) if (k !== kind) others += awake;
    const mine = nearestOf(new Map([...book].map(([k, l]) => [k, l.far])), most).get(kind) ?? 0;
    return (line.awake = Math.min(mine, Math.max(0, most - others)));
  }

  /** How many of a kind are awake, and how many of all of them. */
  awake(kind: Kind): number {
    return this.book.get(kind)?.awake ?? 0;
  }
  get all(): number {
    let all = 0;
    for (const { awake } of this.book.values()) all += awake;
    return all;
  }
}
