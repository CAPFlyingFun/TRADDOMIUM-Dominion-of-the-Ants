/**
 * GUARDIANS AND NESTMATES IN A SPIDER'S WEB. They walk into one as she does, are held by the same rules (`snare.ts`), and see to themselves: a few pulls, then a few bites, and so on until nothing holds them any more. What they were at waits
 * for so long. Those who come to help somebody out are `Rescue.ts`.
 *
 * Whoever isn't seen is moved along by the clock and touches nothing (`colony/Walker.ts`, `close`).
 *
 * Pure.
 */
import { stableHash } from '../../engine/world/random';
import type { AntBody } from '../ants/body';
import { spend } from '../ants/stamina';
import { biteOf } from '../fight/prey';
import type { SurfaceWorld } from '../ground/surface';
import type { WorldSettings } from '../settings';
import { copy, set, v3 } from '../vec';
import { antBody, type Body } from './bodies';
import { Dangling, middleOf, shift } from './Dangling';
import { paceOn } from './sheet';
import { SNARE } from './snare';
import type { Snares } from './Snares';

/** One whom this phone walks (`colony/Walker.ts`). */
export interface Walking {
  readonly name: string;
  readonly n: number;
  readonly body: AntBody;
  /** cm */
  readonly length: number;
  /** She is seen, and takes every step. */
  readonly close: boolean;
  /** What she has in her jaws, mg. */
  readonly weighs: number;
  /** The share of her pace that is left to her. 0: she goes nowhere, and does nothing. */
  free: number;
}

interface One {
  readonly w: Walking;
  readonly own: Body;
  readonly dangling: Dangling;
  /** s until she does something about it again, and how often she has. */
  wait: number;
  did: number;
  seen: boolean;
}

/** What a pull takes, as a share of the 100 points of stamina everybody has. */
const COSTS = SNARE.pull.costs / 100;
/** cm/s: from this on she is really on her way. */
const GOES = 0.5;
const LOT = 0x5_a131, NOWHERE = v3();

const middle = v3(), was = v3(), by = v3();

export class Folk {
  private readonly all = new Map<string, One>();

  constructor(private readonly snares: Snares, private readonly surface: SurfaceWorld, private readonly settings: () => WorldSettings) {}

  /** Is she caught? */
  isCaught(who: string): boolean {
    return this.snares.heldBy(who)?.caught === true;
  }

  /** Once a frame, when they have walked. `isElse`: somebody or something else has her just now, and no web does: an animal's jaws, or she hangs on to one. */
  update(walkers: Iterable<Walking>, isElse: (who: string) => boolean, dt: number): void {
    const { all, snares } = this;
    if (snares.isQuiet && all.size === 0) return;
    for (const one of all.values()) one.seen = false;
    for (const w of walkers) if (w.close && !isElse(w.name)) this.goes(w, dt);
    for (const [who, one] of all) if (!one.seen) {
      this.over(one);
      all.delete(who);
    }
  }

  private over({ w, dangling }: One): void {
    w.free = 1;
    dangling.over(w.body);
  }

  private goes(w: Walking, dt: number): void {
    const { all, snares, surface } = this, { name, body, length } = w, known = all.get(name), hung = snares.heldBy(name)?.hangs != null;
    middleOf(body, length, middle);
    if (known === undefined && !snares.isBy(middle, length)) return;
    copy(was, middle);
    const own = known?.own ?? antBody(body, this.settings()), held = snares.meets(name, w.weighs > 0 ? { ...own, weighs: own.weighs + w.weighs } : own, middle, { wants: hung ? 0 : Math.min(1, body.speed / GOES), stands: !hung && body.mode !== 'air', flies: false }, dt);
    if (held === null) {
      // A sheet holds nobody, but her feet go through it.
      if (known === undefined) w.free = snares.walksOn(name) === null ? 1 : paceOn(own);
      return;
    }
    let one = known;
    if (one === undefined) all.set(name, one = { w, own, dangling: new Dangling(), wait: SNARE.folk.every[0], did: 0, seen: true });
    one.seen = true;
    w.free = held.caught ? 0 : held.pace;
    const at = snares.drawnAt(held);
    if (at !== null) one.dangling.hangs(body, at, length, dt, held.threads[0] ?? 0);
    else {
      shift(body, set(by, middle.x - was.x, middle.y - was.y, middle.z - was.z), length, surface);
      one.dangling.stands(body, length, surface, dt);
    }
    if (held.caught) this.sees(one, hung, dt);
  }

  /** She sees to herself. */
  private sees(one: One, hangs: boolean, dt: number): void {
    const { snares } = this, { w: { name, n, body }, dangling } = one, { pulls, bites, every, least } = SNARE.folk, snare = snares.webOf(name);
    if ((one.wait -= dt) > 0 || snare === null) return;
    one.wait = every[0] + (every[1] - every[0]) * stableHash(n, one.did, LOT);
    const turn = one.did % (pulls + bites);
    one.did += 1;
    if (turn < pulls && !body.spent && body.stamina > least) {
      if (!snare.pulls(name, snares.round(name, SNARE.pull.swings))) return;
      spend(body, COSTS);
      dangling.pulls(NOWHERE, hangs);
      return;
    }
    const what = snare.nearestTo(name, snare.placed(name) ?? middle);
    if (what === 'silk') snare.bitesSilk(name, biteOf(body), name);
    else if (what !== null) snare.bites(what, biteOf(body), name);
  }
}
