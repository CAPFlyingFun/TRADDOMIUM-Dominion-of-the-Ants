/**
 * GETTING SOMEBODY OUT OF A WEB, for those who come to help her: guardians who go with her, and nestmates who were called. For them there is something to bite, as in a fight (`Hunt` in `fight/contract.ts`), and here it is what holds her.
 *
 * They bite the threads through one after another, and the silk round her before those: slowly, and so that it hardly shakes. Whoever hangs over the ground they hop up to, and hold on to her until she comes down. Under a black widow's web that is
 * no safer for them than it was for her: on their way there they may be caught as well.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { AntBody } from '../ants/body';
import { tossed } from '../ants/notes';
import type { Cause, Hunt } from '../fight/contract';
import { biteOf, HELP } from '../fight/prey';
import { copy, set, v3, type Vec3 } from '../vec';
import type { Snare } from './snare';
import { SNARE } from './snare';
import type { Snares } from './Snares';

export interface RescueOptions {
  readonly snares: Snares;
  readonly groundAt: (at: WorldPoint) => number;
}

/** One who helps: which of them she is, s until she bites again, and s since she set out from there to hold on to somebody who hangs. */
interface Helper {
  readonly n: number;
  wait: number;
  climbs: number;
  readonly from: Vec3;
}

/** How high she hops on her way up, cm. */
const HOPS = 0.4;
/** So far from the middle of her they hold on to her, body lengths, and that low. */
const ASIDE = 0.45, LOW = 0.35;
/** Round her on the ground they stand so far off, of what they may. */
const STANDS = 0.6;
/** Turn of one place round her to the next, rad: no two stand on one side. */
const ROUND = 2.399963;

export class Rescue implements Hunt {
  why: Cause = 'attacked';
  readonly most = SNARE.help.most;
  private whom: string | null = null;
  private readonly helpers = new Map<string, Helper>();
  private readonly spot = v3();

  constructor(private readonly options: RescueOptions) {}

  /** Whom they come for, and why, or null: nobody needs them. Once a frame, before any of them is moved. */
  aims(whom: string | null, why: Cause = 'attacked'): void {
    this.why = why;
    if (whom === this.whom) return;
    this.whom = whom;
    this.helpers.clear();
  }

  /** What there is to do for whoever comes, or null: nothing holds anybody. */
  get hunt(): Hunt | null {
    return this.snare === null ? null : this;
  }

  private get snare(): Snare | null {
    return this.whom === null ? null : this.options.snares.webOf(this.whom);
  }

  /** Whose web it is that holds her: that is what whoever listens to orders goes for. */
  get prey(): string {
    return this.snare?.name ?? '';
  }

  /** She has hold of somebody up in a web, and no web has hold of her there. */
  holds(who: string): boolean {
    return (this.helpers.get(who)?.climbs ?? 0) > 0;
  }

  // ---- For one of them (`Hunt`) ------------------------------------------------------------

  cling(body: AntBody, who: string, length: number, dt: number): boolean {
    const { whom, snare, spot } = this, { near, high, climbs } = SNARE.help;
    // Whoever is caught herself has enough to do.
    if (whom === null || snare === null || who === whom || snare.of(who) !== null) return false;
    const held = snare.of(whom), at = snare.placed(whom);
    if (held === null || at === null) return false;
    const h = this.helper(who), flat = Math.hypot(at.x - body.at.wx, at.z - body.at.wz), up = at.y - body.height;
    if (h.climbs === 0 && (flat > near || up > high || up < -near || body.mode === 'air')) return false;
    const turn = h.n * ROUND, x = Math.cos(turn), z = Math.sin(turn);
    if (held.hangs === null) {
      h.climbs = 0;
      // On the ground she stands where she has come to, and looks at her.
      body.speed = 0;
      const far = flat || 1;
      set(body.forward, (at.x - body.at.wx) / far, 0, (at.z - body.at.wz) / far);
      const along = body.forward.x * body.up.x + body.forward.y * body.up.y + body.forward.z * body.up.z, l = Math.hypot(body.forward.x - body.up.x * along, body.forward.y - body.up.y * along, body.forward.z - body.up.z * along) || 1;
      set(body.forward, (body.forward.x - body.up.x * along) / l, (body.forward.y - body.up.y * along) / l, (body.forward.z - body.up.z * along) / l);
    } else {
      if (h.climbs === 0) set(h.from, body.at.wx, body.height, body.at.wz);
      h.climbs = Math.min(climbs, h.climbs + dt);
      const t = h.climbs / climbs, k = t * t * (3 - 2 * t), { from } = h;
      set(spot, at.x + x * ASIDE * length, at.y - LOW * length, at.z + z * ASIDE * length);
      body.at = world(from.x + (spot.x - from.x) * k, from.z + (spot.z - from.z) * k);
      body.height = from.y + (spot.y - from.y) * k + 4 * HOPS * t * (1 - t);
      body.speed = 0;
      set(body.velocity, 0, 0, 0);
      // Up along her, her back to the outside.
      if (t > 0.5) {
        set(body.up, x, 0, z);
        set(body.forward, 0, 1, 0);
      }
      tossed(body);
      if (t < 1) return true;
    }
    h.wait -= dt;
    if (h.wait > 0) return true;
    h.wait = HELP.every;
    const what = snare.nearestTo(whom, at), points = biteOf(body) * HELP.share;
    if (what === 'silk') snare.bitesSilk(whom, points, who);
    else if (what !== null) snare.bites(what, points, who);
    return true;
  }

  toward(_body: AntBody, who: string): Vec3 | null {
    const { whom, snare, options: { groundAt } } = this, at = whom === null || snare === null || who === whom ? null : snare.placed(whom);
    if (at === null) return null;
    const { n } = this.helper(who), turn = n * ROUND, far = STANDS * SNARE.help.near, x = at.x + Math.cos(turn) * far, z = at.z + Math.sin(turn) * far;
    return v3(x, groundAt(world(x, z)), z);
  }

  leave(who: string): void {
    this.helpers.delete(who);
  }

  private helper(who: string): Helper {
    const was = this.helpers.get(who);
    if (was !== undefined) return was;
    const taken = new Set([...this.helpers.values()].map((h) => h.n));
    let n = 0;
    while (taken.has(n)) n += 1;
    const h: Helper = { n, wait: HELP.every * 0.5, climbs: 0, from: copy(v3(), this.spot) };
    this.helpers.set(who, h);
    return h;
  }
}
