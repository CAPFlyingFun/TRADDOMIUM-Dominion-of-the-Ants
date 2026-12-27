/**
 * SOMEBODY CALLS FOR HELP, and those who heard it come: from where they really are, on their own feet, running while it is far and
 * slower as they come near (`gaits.ts`).
 * There they stand by her, and as soon as there is something to bite they are at it (`Hunt` in `fight/contract.ts`). When it is
 * over, or nothing has come of it for a while, they go back to what they were at.
 *
 * Pure.
 */
import { world } from '../../engine/world/coords';
import type { AntBody } from '../ants/body';
import type { Hunt } from '../fight/contract';
import type { Place } from '../trail/path';
import { v3, type Vec3 } from '../vec';
import { QUIET, type Call, type CallNow } from './contract';
import { ALERT, DAILY } from './gaits';
import { COLONY_NUMBERS } from './mind';
import type { Body, Walker } from './Walker';

const { call: numbers } = COLONY_NUMBERS;

/** What those who come have to know. */
export interface Scene {
  /** Whoever called, or null: gone. */
  caller(by: string): Body | null;
  /** What there is to bite, once somebody has, or once somebody has called about it. */
  readonly hunt: Hunt | null;
  /** Out of the tunnel it was in, from where she is. None: she isn't down there. */
  wayOut(body: AntBody): readonly Vec3[];
}

/** One tick at something there is to bite, for whoever helps: she holds on to it, or is on her way to it, or (null) there is no getting at it. `there`: she has been at it already. */
export function goesFor(w: Walker, hunt: Hunt, there: boolean): 'holds' | 'comes' | null {
  if (w.close && hunt.cling(w.body, w.name, w.length, w.dt)) {
    w.clings();
    w.doing = 'fights';
    return 'holds';
  }
  const to = hunt.toward(w.body, w.name);
  if (to === null) return null;
  const goal: Place = { at: world(to.x, to.z), height: to.y };
  w.doing = there ? 'fights' : 'answers';
  const far = w.farFrom(goal), pace = w.hastens(far);
  if (far < numbers.there * 2 && w.close) {
    w.forget();
    w.straightTo(goal, pace);
  } else w.chase(goal, pace, 7);
  return 'comes';
}

/** One call, from when it was heard until everybody has gone back. */
export class CallState {
  readonly team: Walker[] = [];
  /** Those who have got there. */
  readonly there = new Set<Walker>();
  now: CallNow = QUIET;
  /** Seconds: since it came, since the first was there, and since there was anything to bite. */
  private age = 0;
  private stood = 0;
  private calm = 0;
  private fought = false;
  over = false;

  constructor(readonly call: Call, private readonly scene: Scene) {}

  /** Once a frame. */
  pass(dt: number): void {
    const { team, there, scene, call } = this, { hunt } = scene;
    this.age += dt;
    if (there.size > 0) this.stood += dt;
    if (hunt !== null) {
      this.fought = true;
      this.calm = 0;
    } else this.calm += dt;
    if (team.length === 0) this.over = this.age > numbers.tells;
    else if (scene.caller(call.by) === null) this.over = true;
    else if (this.fought) this.over = this.calm > numbers.stays;
    else this.over = this.stood > numbers.waits || this.age > numbers.within + numbers.waits;
    if (this.over) {
      if (hunt !== null) for (const w of team) hunt.leave(w.name);
      this.now = QUIET;
      return;
    }
    if (team.length === 0) {
      this.now = { state: 'none', coming: 0, there: 0, seconds: 0 };
      return;
    }
    const coming = team.filter((w) => !there.has(w)), seconds = coming.length === 0 ? 0 : Math.max(1, Math.round(Math.min(...coming.map((w) => this.secondsOf(w)))));
    this.now = { state: there.size > 0 ? 'there' : 'coming', coming: coming.length, there: there.size, seconds };
  }

  /** Seconds until she is there, by how far it still is. */
  readonly secondsOf = (w: Walker): number => {
    const caller = this.scene.caller(this.call.by), left = w.toGo > 0 ? w.toGo : caller === null ? 0 : w.farFrom(caller);
    return w.hurries(left);
  };

  /** What one of those who come does. */
  *answer(w: Walker): Generator<undefined, void> {
    const { call, scene, there, team } = this, place = team.indexOf(w);
    if (w.body.repose !== 'up') {
      w.lies('up');
      yield* w.stays(0.7);
    }
    w.forget();
    w.doing = 'answers';
    while (!this.over) {
      const { hunt } = scene, her = scene.caller(call.by);
      if (her === null) return;
      const far = w.farFrom(her);
      if (far < numbers.there) there.add(w);
      const at = hunt !== null && place < hunt.most ? goesFor(w, hunt, there.has(w)) : null;
      if (at !== null) {
        if (at === 'holds') there.add(w);
        yield;
        continue;
      }
      const out = scene.wayOut(w.body);
      if (hunt === null && out.length > 0) {
        yield* w.passes(out, ALERT);
        yield;
        continue;
      }
      // By her side, in a ring round her, and out of her way.
      const turn = 0.9 + place * 1.9, ring = 2.4 + 0.5 * (place % 2), side: Place = { at: world(her.at.wx + Math.cos(turn) * ring, her.at.wz + Math.sin(turn) * ring), height: her.height };
      w.doing = 'answers';
      if (far > numbers.there * 2) w.chase({ at: her.at, height: her.height }, w.hastens(far), 7);
      else if (w.flatTo(side) > (w.body.speed > 0.3 ? 0.5 : 1.8)) {
        w.forget();
        w.straightTo(side, w.flatTo(side) > 4 ? ALERT : DAILY, Math.min(1, w.flatTo(side) / 1.2));
      } else {
        yield* w.turns(v3(her.at.wx - w.body.at.wx, 0, her.at.wz - w.body.at.wz));
        yield* w.rests();
        continue;
      }
      yield;
    }
  }
}
