/**
 * WHERE SHE IS WITH WHAT SHE CAN DO: which of it is being pressed and how far that is, what she has to wait for, what goes on, and what she
 * hasn't the breath for. There is one of these, in the `cockpit`, and nobody keeps any of it beside: not a button, not a key, not the fight.
 *
 *   A CONTROL says `press` and `letGo` of an ability by its name, and shows what `now` says of it. So two controls for the same ability always
 *   say the same, and neither has to know what the ability does.
 *   WHOEVER CARRIES IT OUT says whether there is a use for it (`offer`), asks once a frame what she wants (`wish`), and says what came of it (`did`, `fails`, `ends`).
 *
 * A press that was let go of too soon, or that the phone took away, comes to nothing. One that was held to the end has to be pressed anew to be done again.
 *
 * Pure.
 */
import type { WorldSettings } from '../settings';
import { isEquipped, type Equipped } from './loadout';
import { ABILITIES, ABILITY_IDS, isAllowed, isHers, type Ability, type AbilityId } from './table';

/**
 * `ready`: a press does it. `far`: nothing is in reach. `holding`: it is being held, and `held` says how far that is. `active`: it goes on. `cooling`: not again
 * yet. `tired`: she hasn't the stamina. `busy`: not while she holds on to something. `unequipped`: she has put it away. `locked`: it isn't hers.
 */
export type AbilityState = 'ready' | 'far' | 'holding' | 'active' | 'cooling' | 'tired' | 'busy' | 'unequipped' | 'locked';

export interface AbilityNow {
  readonly state: AbilityState;
  /** There is a use for it here, so its button belongs on the screen. */
  readonly shown: boolean;
  /** What it is for is in reach. */
  readonly near: boolean;
  /** It is being pressed. */
  readonly down: boolean;
  /** How much of a press that has to be held is done, 0..1. */
  readonly held: number;
  /** Until she can do it again: seconds, and as a share of the whole wait. */
  readonly left: number;
  readonly cooling: number;
  /** How much is left of one that goes on, 0..1. */
  readonly lasts: number;
  /** How often it has come off in this game, and how often it hasn't. Whoever shows either goes by the change. */
  readonly landed: number;
  readonly failed: number;
}

/** Why it came to nothing. `gone`: what she wanted it for has got out of reach meanwhile. `taken`: somebody else is there already. */
export type Why = 'locked' | 'unequipped' | 'busy' | 'tired' | 'far' | 'gone' | 'taken';

/** What she wants of an ability in this frame. `begins`: a press that has to be held has begun. `ends`: she wants it to stop. `fails`: she can't, and `why` says why not. */
export type Wish = 'begins' | 'does' | 'ends' | 'fails';

export interface User extends Equipped {
  readonly stamina: number;
  readonly spent: boolean;
}

/** What the world has a say in: how long Grip has to be held, and whether there is anything out of a story. */
type World = Pick<WorldSettings, 'gripTime' | 'fantasyAbilities'>;

/** A tap no more than so long before she can do it again counts for then, s. */
const EARLY = 0.3;
/** What she has begun to hold a press for may be out of reach for so long, s. */
const SLIPS = 0.35;

interface One {
  readonly spec: Ability;
  shown: boolean;
  near: boolean;
  /** Pressed, and not yet answered; and still down. */
  pressed: boolean;
  down: boolean;
  /** Seconds it has been held, or null: it isn't being held for anything. And how long what it is for has been out of reach. */
  held: number | null;
  slips: number;
  /** Seconds until she can do it again. */
  wait: number;
  active: boolean;
  lasts: number;
  landed: number;
  failed: number;
  why: Why;
}

const NOBODY: User = Object.freeze({ kind: 'worker', growth: 0, stamina: 1, spent: false });

export class Abilities {
  private readonly all = Object.fromEntries(ABILITY_IDS.map((id): [AbilityId, One] => [id, {
    spec: ABILITIES[id], shown: false, near: false, pressed: false, down: false, held: null, slips: 0, wait: 0, active: false, lasts: 1, landed: 0, failed: 0, why: 'far',
  }])) as Readonly<Record<AbilityId, One>>;
  private who: User = NOBODY;
  /** What she has put away (`loadout.ts`). */
  private away: Pick<Equipped, 'unequipped'> = NOBODY;
  private world: World = { gripTime: ABILITIES.grip.hold, fantasyAbilities: 1 };

  // ---- A control ----------------------------------------------------------------------

  press(id: AbilityId): void {
    const one = this.all[id];
    one.pressed = one.down = true;
  }

  /** Lifted, slid away, or taken by the phone: all the same. */
  letGo(id: AbilityId): void {
    this.all[id].down = false;
  }

  now(id: AbilityId): AbilityNow {
    const { spec: { cooldown }, shown, near, down, held, wait, lasts, landed, failed } = this.all[id];
    return { state: this.stateOf(id), shown, near, down, held: held === null ? 0 : Math.min(1, held / this.holds(id)), left: wait, cooling: cooldown === null || cooldown <= 0 ? 0 : wait / cooldown, lasts, landed, failed };
  }

  // ---- Whoever carries it out -----------------------------------------------------------

  /** Is it going on, or being held for? What a frame asks about most often, without a new object for it. */
  is(id: AbilityId, state: 'active' | 'holding'): boolean {
    const { active, held } = this.all[id];
    return state === 'active' ? active : held !== null;
  }

  /** Once a frame, before anybody asks. `away`: where it says what she has put away, if `who` doesn't. */
  step(dt: number, who: User, world = this.world, away: Pick<Equipped, 'unequipped'> = who): void {
    this.who = who;
    this.away = away;
    this.world = world;
    for (const id of ABILITY_IDS) {
      const one = this.all[id];
      // Of one that goes on the wait begins when it is over.
      if (!one.active) one.wait = Math.max(0, one.wait - dt);
      if (one.held === null) continue;
      if (one.near) one.held += dt;
      one.slips = one.near ? 0 : one.slips + dt;
    }
  }

  /** Is there a use for it here, and is what it is for in reach? */
  offer(id: AbilityId, shown: boolean, near: boolean): void {
    const one = this.all[id];
    one.shown = shown;
    one.near = near;
  }

  /** She can do nothing just now: what is pressed counts for nothing, and has to be pressed anew. */
  still(id: AbilityId): void {
    const one = this.all[id];
    one.pressed = one.down = false;
    one.held = null;
  }

  /** What she wants of it now. Everything is said once. */
  wish(id: AbilityId): Wish | null {
    const one = this.all[id], { spec: { press, repeats } } = one, fresh = one.pressed;
    one.pressed = false;
    if (one.active) return fresh ? 'ends' : null;
    if (one.held !== null && !fresh) return this.goesOn(id, one, one.held);
    one.held = null;
    // Held on, a tap is done again only to something.
    if (!fresh && !(repeats && one.down && one.near)) return null;
    const no = this.keeps(id);
    if (no !== null) return fresh ? this.fails(id, no) : null;
    if (one.wait > 0) {
      one.pressed = fresh && one.wait <= EARLY;
      return null;
    }
    if (press !== 'hold') return 'does';
    if (!one.near) return this.fails(id, 'far');
    one.held = one.slips = 0;
    return 'begins';
  }

  /** A press that is being held. */
  private goesOn(id: AbilityId, one: One, held: number): Wish | null {
    if (!one.down) {
      one.held = null;
      return null;
    }
    const no = this.keeps(id) ?? (one.slips > SLIPS ? 'gone' : null);
    if (no !== null) return this.fails(id, no);
    if (held < this.holds(id) || !one.near) return null;
    one.held = null;
    return 'does';
  }

  /** She has done it. `landed`: and it came to something. One that goes on from here is `active` until it `ends`. */
  did(id: AbilityId, { landed = true, goesOn = false }: { readonly landed?: boolean; readonly goesOn?: boolean } = {}): void {
    const one = this.all[id];
    one.held = null;
    one.wait = one.spec.cooldown ?? 0;
    one.active = goesOn;
    one.lasts = 1;
    if (landed) one.landed += 1;
  }

  /** It came to nothing. */
  fails(id: AbilityId, why: Why): 'fails' {
    const one = this.all[id];
    one.held = null;
    one.failed += 1;
    one.why = why;
    return 'fails';
  }

  why(id: AbilityId): Why {
    return this.all[id].why;
  }

  /** One that went on is over. `forced`: that wasn't her wish. */
  ends(id: AbilityId, forced = false): void {
    const one = this.all[id];
    if (one.active && forced) one.failed += 1;
    one.active = false;
  }

  /** How much is left of one that goes on, 0..1. */
  lasts(id: AbilityId, share: number): void {
    this.all[id].lasts = share;
  }

  // ---------------------------------------------------------------------------------------

  private holds(id: AbilityId): number {
    return Math.max(1e-3, id === 'grip' ? this.world.gripTime : ABILITIES[id].hold);
  }

  /** What about her keeps her from it, whatever is in reach. */
  private keeps(id: AbilityId): 'locked' | 'unequipped' | 'busy' | 'tired' | null {
    const { spec: { gripping, needs } } = this.all[id], { who } = this;
    if (!isHers(who, id) || !isAllowed(id, this.world)) return 'locked';
    if (!isEquipped(this.away, id)) return 'unequipped';
    if (!gripping && this.all.grip.active) return 'busy';
    return needs !== null && needs > 0 && (who.spent || who.stamina < needs) ? 'tired' : null;
  }

  private stateOf(id: AbilityId): AbilityState {
    const { active, held, wait, near } = this.all[id];
    if (active) return 'active';
    if (held !== null) return 'holding';
    return this.keeps(id) ?? (wait > 0 ? 'cooling' : near ? 'ready' : 'far');
  }
}
