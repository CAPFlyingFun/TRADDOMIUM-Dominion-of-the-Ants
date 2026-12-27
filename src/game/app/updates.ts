/**
 * WHAT SHE IS TOLD ABOUT A NEWER VERSION that came out while the game was open, for the main menu and the game's own (as TOTL's "Update now", "Later" and
 * "Check for updates"). When the game starts it isn't asked for: then the newest is simply loaded (`boot.ts`). `updateCheck.ts` finds out, `main.ts` puts the
 * two together.
 */
import type { LiveStamp, UpdatePlan } from './updateCheck';

/** `newest`: she has it. `silent`: nobody answered. `ready`: there is a newer one. */
export type UpdateState = 'none' | 'asking' | 'newest' | 'silent' | 'ready';

export interface UpdateHands {
  readonly ask: () => Promise<UpdatePlan | null>;
  /** Puts the game away and loads the newer one. */
  readonly install: () => void;
}

export class Updates {
  state: UpdateState = 'none';
  /** Of the newer one, like `3.0.61`, or ''. */
  version = '';
  /** She was asked about this one and said later. */
  later = false;
  private hands: UpdateHands | null = null;
  private readonly listeners = new Set<() => void>();

  /** Without them there is nothing to ask: in a build that isn't the finished one. */
  get can(): boolean {
    return this.hands !== null;
  }

  serve(hands: UpdateHands): void {
    this.hands = hands;
    this.turn(this.state);
  }

  onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  /** There is a newer one, and she is in the middle of something. */
  found({ version }: LiveStamp): void {
    if (this.state === 'ready' && this.version === version) return;
    this.version = version;
    this.later = false;
    this.turn('ready');
  }

  putOff(): void {
    this.later = true;
    this.turn(this.state);
  }

  /** She wants to know. What was found says so itself (`found`). */
  async ask(): Promise<void> {
    if (this.hands === null || this.state === 'asking' || this.state === 'ready') return;
    this.turn('asking');
    const plan = await this.hands.ask();
    // It may have been found meanwhile.
    if ((this.state as UpdateState) === 'asking') this.turn(plan === null || plan.kind === 'stuck' ? 'silent' : 'newest');
  }

  install(): void {
    this.hands?.install();
  }

  private turn(state: UpdateState): void {
    this.state = state;
    for (const cb of [...this.listeners]) cb();
  }
}

/** What stands beside the version on the main menu. */
export const updateWords = ({ state, version }: Pick<Updates, 'state' | 'version'>): string =>
  ({ none: 'Check for updates', asking: 'Checking…', newest: 'You have the newest', silent: 'No answer. Try again', ready: `Update to v${version}` })[state];
