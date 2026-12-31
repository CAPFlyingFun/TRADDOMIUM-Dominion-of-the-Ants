/**
 * ANIMALS THAT STRAY INTO A WEB. A fly that is on its wings, or an aphid, is caught like anybody else and pulls until nothing holds it any more, or until its spider is there. It stays about for everybody else: whoever hunts sees it, and
 * for whoever draws it (`insects/Insects.ts`) here is where it is and how. The big ones, a beetle or another spider, go through and tear what is in their way.
 *
 * In a room only the phone that thinks for one of them says how a web has it (`isLed`): on all others it is where that phone has it, and is held as it is there.
 *
 * Whose web it is walks there as she likes (`hunters/mind/Climb.ts`): of her nothing is said here.
 *
 * Pure.
 */
import { unitsOfMm, type WildCreatureId } from '../../engine/creatures/species';
import type { CreatureState } from '../../engine/creatures/state';
import { world } from '../../engine/world/coords';
import { stableHash } from '../../engine/world/random';
import type { Moved } from '../hunters/contract';
import { nameOf, SITTING, WILD_IDS, type InJaws } from '../insects/wild';
import type { WorldLink } from '../net/link';
import { copy, normalize, set, tangent, v3, type Vec3 } from '../vec';
import { animalBody, type Body, type Lies } from './bodies';
import { SNARE, type Held } from './snare';
import type { Snares } from './Snares';

interface One {
  readonly own: Body;
  /** s until it pulls again, how often it has, and how long it has been in there. */
  wait: number;
  did: number;
  seconds: number;
  /** It was held just now, and hasn't taken wing by itself since: it is in the air all the same. */
  isLoose: boolean;
  seen: boolean;
}

/** How high over its feet the middle of one is, of its length. */
const MIDDLE: Readonly<Record<WildCreatureId, number>> = { aphid: 0.35, housefly: 0.24, earthworm: 0 };
/** Those that a web is anything to. A worm is so much longer and stronger than one is wide that it never notices. */
const LIGHT: ReadonlySet<string> = new Set(WILD_IDS.filter((id) => id !== 'earthworm'));
/** cm: farther than that none of the big ones reaches. And the middle of one is so high over its feet, of what it reaches round it. */
const BIG = 4, HIGH = 0.45;
/** Hanging in it one is tilted so far, rad, and with every pull it shakes so far, cm and rad, for so long, s. */
const TILTS = 0.9, SHAKES = 0.07, TWISTS = 0.35, FOR = 0.22;
const LOT = 0x5_a132;

const middle = v3();

export class Strays {
  /** Those a web holds, by the number they have among the insects. The same map every time. */
  readonly held = new Map<string, InJaws>();
  private readonly all = new Map<string, One>();

  constructor(private readonly snares: Snares, private readonly link: Pick<WorldLink, 'wild' | 'settings'> & Partial<Pick<WorldLink, 'beasts'>>) {}

  /** Another phone thinks for this one. If it was held here until now that one says from now on how. */
  private isLed(name: string): boolean {
    if (this.link.beasts?.isShared !== true || this.link.beasts.isMine(name)) return false;
    if (this.all.delete(name)) this.snares.handsOver(name);
    return true;
  }

  /** Once a frame, before anybody hunts and before they are drawn. `small`: as the engine has them. `big`: those that fight back, as they were in the last frame. */
  update(small: readonly CreatureState[], big: readonly Moved[], dt: number): void {
    const { all, held, snares } = this;
    held.clear();
    if (snares.isQuiet && all.size === 0) return;
    for (const one of all.values()) one.seen = false;
    for (const c of small) if (LIGHT.has(c.species)) this.flies(c, dt);
    for (const m of big) this.goes(m, dt);
    for (const [who, { seen }] of all) if (!seen) all.delete(who);
  }

  /** How one of those lies there, as it is drawn, by its name. Null: a web holds none that is called so. */
  lies(who: string): Lies | null {
    for (const { id, species, lengthMm, at, height, heading, up } of this.held.values()) {
      if (nameOf(id) !== who) continue;
      const long = unitsOfMm(lengthMm), high = MIDDLE[species] * long;
      return { at: v3(at.wx + up.x * high, height + up.y * high, at.wz + up.z * high), up, ahead: normalize(tangent(v3(), v3(Math.sin(heading), 0, Math.cos(heading)), up), v3(1, 0, 0)), long };
    }
    return null;
  }

  /** Who one is to a web, worked out once for as long as it is near. */
  private one(name: string, mm?: number): One | null {
    const known = this.all.get(name);
    if (known !== undefined) return known;
    const { link: { wild, settings } } = this, who = wild.who(name, settings.now);
    if (who === null) return null;
    const one: One = { own: animalBody(who, mm), wait: SNARE.folk.fly[0], did: 0, seconds: 0, isLoose: false, seen: true };
    this.all.set(name, one);
    return one;
  }

  private flies(c: CreatureState, dt: number): void {
    const { snares, held: poses } = this, species = c.species as WildCreatureId, long = unitsOfMm(c.lengthMm), high = MIDDLE[species] * long;
    set(middle, c.at.wx + c.up.x * high, c.height + c.up.y * high, c.at.wz + c.up.z * high);
    if (!snares.isBy(middle, long)) return;
    const name = nameOf(c.id) ?? '';
    if (this.isLed(name)) return;
    const one = this.one(name, c.lengthMm);
    if (one === null) return;
    one.seen = true;
    if (!SITTING.has(c.behaviour)) one.isLoose = false;
    const was = snares.heldBy(name), isUp = species === 'housefly' && (one.isLoose || !SITTING.has(c.behaviour));
    // Held, it wants to be off, whatever it was at.
    const held = snares.meets(name, one.own, middle, { wants: was !== null || isUp ? 1 : 0, stands: !isUp && was?.hangs == null, flies: species === 'housefly' && (was !== null || isUp), clumsy: true }, dt);
    if (held === null) return;
    one.seconds += dt;
    one.isLoose = true;
    // It is kept where it is, so it pulls at the very last one as well.
    this.pulls(name, one, dt);
    copy(middle, snares.drawnAt(held) ?? middle);
    poses.set(c.id, this.poseOf(c, species, long, high, held, one));
  }

  private pulls(name: string, one: One, dt: number): void {
    const { snares } = this, [from, to] = SNARE.folk.fly;
    if ((one.wait -= dt) > 0) return;
    one.did += 1;
    one.wait = from + (to - from) * stableHash(one.did, Math.round(one.own.weighs * 1000), LOT);
    snares.webOf(name)?.pulls(name, snares.round(name, SNARE.pull.swings));
  }

  private poseOf(c: CreatureState, species: WildCreatureId, long: number, high: number, { hangs }: Held, one: One): InJaws {
    const lot = (n: number): number => stableHash(Math.round(c.phase * 1e6), n, LOT), since = one.did === 0 ? FOR : Math.max(0, FOR - one.wait), t = one.seconds, k = 1 - Math.min(1, since / FOR);
    const shake = (n: number): number => Math.sin(t * (41 + 7 * n)) * (0.25 + k), turn = lot(1) * 2 * Math.PI, tilt = hangs === null ? 0 : TILTS * (0.4 + 0.6 * lot(2)) + TWISTS * 0.4 * shake(1);
    const up: Vec3 = { x: Math.sin(tilt) * Math.cos(turn), y: Math.cos(tilt), z: Math.sin(tilt) * Math.sin(turn) };
    return {
      id: c.id, species, lengthMm: c.lengthMm, heading: c.heading + TWISTS * shake(2), up,
      at: world(middle.x - up.x * high + SHAKES * long * shake(3), middle.z - up.z * high + SHAKES * long * shake(4)), height: middle.y - up.y * high + SHAKES * long * shake(5),
    };
  }

  /** One that goes where it likes. */
  private goes({ name, act, at, height, up, speed }: Moved, dt: number): void {
    const { snares } = this;
    if (act === 'dies' || act === 'lies' || snares.of(name) !== null || !snares.isBy(set(middle, at.wx, height, at.wz), BIG) || this.isLed(name)) return;
    const one = this.one(name);
    if (one === null) return;
    const high = HIGH * one.own.round;
    set(middle, at.wx + up.x * high, height + up.y * high, at.wz + up.z * high);
    one.seen = true;
    snares.meets(name, one.own, middle, { wants: speed > 0.1 ? 1 : 0, stands: true, flies: false }, dt);
  }
}
