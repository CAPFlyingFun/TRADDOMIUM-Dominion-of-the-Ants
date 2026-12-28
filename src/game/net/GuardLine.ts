/**
 * GUARDIANS, FROM THE PHONE'S SIDE of the wire (`guard/`): who goes with this player and how it is with them, as the host says it, and
 * where they are, as this phone does. And, of those who go with others, where they are to be drawn.
 *
 * Pure.
 */
import { calledBy, guardName, type GuardReport, type GuardSeen, type GuardState } from '../guard/contract';
import type { RemoteAnt } from './link';
import { MATE_COLOUR, type MateLineOptions } from './MateLine';
import { Others } from './Others';
import { copyWirePose, newWirePose, sameWirePose, type WirePose } from './pose';
import { writeGuards } from './protocol';

/** Where they are is told this often, ms, when others may be looking, and in a world of one's own, where it is only written down. */
const TOLD_MS = 100, ALONE_MS = 1_000;

export class GuardLine {
  /** All who go with her, as the host last had it. Another list whenever it has said something, and null as long as it hasn't since she came in. */
  now: readonly GuardState[] | null = null;
  private readonly told = new Map<number, { readonly pose: WirePose; doing: string }>();
  private toldAt = -Infinity;
  private readonly crowd = new Others();
  /** Those who go with others, by the player. */
  private readonly about = new Map<string, readonly GuardSeen[]>();

  constructor(private readonly options: MateLineOptions) {}

  hear(guards: readonly GuardState[]): void {
    this.now = guards;
  }

  /** One of them has done what she was told (`orders/`). */
  done(who: string, no: number, strays = false): void {
    this.options.send({ kind: 'done', who, no, ...(strays ? { strays: true as const } : {}) });
  }

  /** Let in, for the first time or again: the host is about to say who goes with her, and has to be told anew where they are. */
  welcomed(hostNow: number): void {
    this.now = null;
    this.told.clear();
    this.toldAt = -Infinity;
    this.crowd.restart(hostNow);
  }

  /** Where they are and what they are at. Called every frame; it is sent only when somebody has moved, all of them then, and only now and then. `atOnce`: something has changed that the host is waiting for. */
  tell(reports: readonly GuardReport[], atOnce = false): void {
    const { alone, send } = this.options, now = this.options.now();
    if (reports.length === 0 || (!atOnce && now - this.toldAt < (alone ? ALONE_MS : TOLD_MS))) return;
    if (!reports.some(({ n, doing, pose }) => {
      const last = this.told.get(n);
      return last === undefined || last.doing !== doing || !sameWirePose(last.pose, pose);
    })) return;
    this.toldAt = now;
    for (const { n, doing, pose } of reports) {
      const last = this.told.get(n) ?? { pose: newWirePose(), doing };
      copyWirePose(last.pose, pose);
      last.doing = doing;
      this.told.set(n, last);
    }
    send(writeGuards(null, now, reports));
  }

  /** All who go with this player, and none if they are gone or too far off. */
  seen(owner: string, stampMs: number, guards: readonly GuardSeen[], hostNow: number): void {
    const was = this.about.get(owner) ?? [];
    if (guards.length === 0) this.about.delete(owner);
    else this.about.set(owner, guards);
    if (was.length !== guards.length || was.some((g, i) => g.n !== guards[i].n)) {
      this.crowd.setPeople([...this.about].flatMap(([by, all]) => all.map(({ n, ant }) => ({ id: guardName(by, n), name: calledBy(by, n), ant, color: MATE_COLOUR }))));
    }
    for (const { n, pose } of guards) this.crowd.hear(guardName(owner, n), stampMs, pose, hostNow);
  }

  others(hostNow: number): readonly RemoteAnt[] {
    return this.about.size === 0 ? NOBODY : this.crowd.draw(hostNow);
  }
}

const NOBODY: readonly RemoteAnt[] = Object.freeze([]);
