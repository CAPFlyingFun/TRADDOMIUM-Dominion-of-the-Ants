/**
 * WHAT SHE MEETS AND DOES FOR THE FIRST TIME, on her own phone (Joshua, 2026-12-29: “All of them for a beginner”). Some lessons wait until she meets what they are about, out in the world (`Meets` in `quest/quests.ts`): a web,
 * a hunter that has noticed her, an animal that can be won over. And some ask for a small thing that only this phone knows she has done (`TOLD`): lowering her feelers, setting a waypoint, getting away.
 *
 * The world says once a frame how things stand (`Around`). This remembers how they stood a moment ago, tells the host of what she has just done if that would count for anything (`ask: 'did'`), and says for
 * `guide/Near.ts` whether she is with something just now. It keeps nothing: which lessons are behind her is the host's to know (`quest/QuestKeeper.ts`).
 *
 * Pure.
 */
import type { WorldLink } from '../net/link';
import { learns, type Meets, type Told } from '../quest/quests';

export interface Around {
  /** What of it is there just now: something too heavy for her alone with somebody near who would help, those who listen to her, a point to spend, half her health gone, a hunter that is after her, an animal that could be won over, a place to travel from, a web. */
  readonly meets: Readonly<Record<Exclude<Meets, 'out'>, boolean>>;
  /** She is at it just now: her feelers are down, she stands before an animal that hasn't taken fright, a web's card is open. And how many waypoints she has set on places and on somebody, and how often she has looked at where she could travel to. */
  readonly does: Readonly<Record<Exclude<Told, 'heed'>, boolean | number>>;
  /** She is alive and awake. */
  readonly up: boolean;
}

/** A hunter has to have been after her for so long, s, for it to count as something she got away from. */
const CHASED = 1;
const DOES: readonly Exclude<Told, 'heed'>[] = ['sense', 'mark', 'track', 'tend', 'ways', 'web', 'likes'];

export class Firsts {
  private now: Around | null = null;
  /** Seconds something has been after her without a break. */
  private chased = 0;

  constructor(private readonly link: Pick<WorldLink, 'profile' | 'ask'>) {}

  /** Once a frame. */
  update(around: Around, dt: number): void {
    const was = this.now;
    this.now = around;
    if (was === null) return;
    for (const what of DOES) if (Number(around.does[what]) > Number(was.does[what])) this.tell(what);
    // It has let her be, or is dead, and she is still on her feet.
    if (around.meets.hunter) this.chased += dt;
    else {
      if (this.chased >= CHASED && around.up) this.tell('heed');
      this.chased = 0;
    }
  }

  /** Is she with this just now? */
  meets(what: Meets): boolean {
    return this.now !== null && this.now.up && (what === 'out' || this.now.meets[what]);
  }

  /** The host hears of it only if there is a lesson it would count for. */
  private tell(what: Told): void {
    if (learns(this.link.profile, what)) this.link.ask({ ask: 'did', what });
  }
}
