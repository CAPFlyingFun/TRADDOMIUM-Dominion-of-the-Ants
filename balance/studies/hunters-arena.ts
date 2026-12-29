/**
 * A FIGHT WITH ONE OF THE ANIMALS THAT FIGHT BACK, PLAYED OUT: the game's own minds (`src/game/hunters/mind/`) against ants who walk, run and hop on the game's own legs (`stepAnt`), get out of breath by its rules and bite as hard, as far and as
 * often as in it. Nothing here is reckoned out: whoever stands where it strikes is hit. `hunters.ts` asks the questions.
 *
 * WHO PLAYS THEM is what is guessed (`Plays`). Somebody at a phone sees the sign, needs a moment, 0.3 to 0.5 s, and then does the right thing so many times out of a hundred (`skill`). Else she goes on with what she was at.
 *
 *   stands    she stays where she is and bites whatever comes within reach. She never minds a sign
 *   goes      she goes straight at it and bites, and never minds a sign either
 *   circles   she keeps running round it, close by, and bites all the while. No sign for her either: is it enough never to stand still?
 *   dodges    she goes at it and bites whatever is nearest. At the sign she steps aside, and when it has missed, or can't do anything for a while, she goes for its weak spot. With less than half of her breath left (a good one from the
 *             beginning, `saves`) she bites only then, and with next to none she keeps well away until some of it is back
 *             `holds`: as soon as she is near enough she holds on to it with her jaws, and bites from there until it shakes itself. At that sign she lets go, if she sees it in time, or she is thrown
 *   runs      she runs at the first sign, and doesn't look back
 *   guards    she stands between it and whoever she goes with, who is the first in the list that is no guardian, and bites it from there as guardians do. It can't walk through her (`mind/bars.ts`)
 *   waits     she stands there and does nothing
 *
 * EVERY FIGHT IS WITH ONE THAT HAS DECIDED TO FIGHT (`DECIDED`). In the game a spider goes for three of ten she meets and a beetle for one of twenty who stand before it, and they let the others be (`aggression` in `data/habits.json`).
 *
 * WHAT THE HOST DOES is done here in a few lines (`Fight`): a bite takes 12 points, times her jaws, times what it counts for on that part of it (`zones` in `data/hunters.json`). The `armor` in `data/creatures.json` is not counted: the zones are
 * its shell.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { mulberry32 } from '../../src/engine/world/random';
import { ABILITIES, reachOf } from '../../src/game/abilities/table';
import { newBody, STILL, type AntBody } from '../../src/game/ants/body';
import { bodyLength, type AntKindId } from '../../src/game/ants/kinds';
import { stepAnt } from '../../src/game/ants/motion';
import { notesOf, sign } from '../../src/game/ants/notes';
import { levelOf, MARCH, RUSH } from '../../src/game/ants/paces';
import { spend } from '../../src/game/ants/stamina';
import { biteOf, HELP } from '../../src/game/fight/prey';
import { newHit, type SurfaceWorld } from '../../src/game/ground/surface';
import { HUNTERS } from '../../src/game/hunters/acts';
import type { HunterKey, Zone } from '../../src/game/hunters/contract';
import { Floor } from '../../src/game/hunters/feet';
import { KINDS } from '../../src/game/hunters/kinds';
import type { Around, Bar, Blow, HunterStats, Somebody } from '../../src/game/hunters/mind/contract';
import type { Mind } from '../../src/game/hunters/mind/Mind';
import { mindOf } from '../../src/game/hunters/mind/make';
import { attackOf, countsFor, MINDS, type AttackId } from '../../src/game/hunters/mind/numbers';
import { Moves } from '../../src/game/hunters/moves';
import { layPlaces, roomFor, zoneOf } from '../../src/game/hunters/places';
import { startOf, type StageId } from '../../src/game/life/growth';
import type { Points } from '../../src/game/life/points';
import { mostOf, numberOf } from '../../src/game/life/stats';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { set, v3 } from '../../src/game/vec';
import { statsOf } from '../../src/game/wild/numbers';
import { CREATURES } from '../../src/game/wild/species';

export type Plays = 'stands' | 'goes' | 'circles' | 'dodges' | 'runs' | 'guards' | 'waits';

export interface Role {
  readonly kind: AntKindId;
  readonly stage?: StageId;
  readonly plays: Plays;
  /** How often she does the right thing at a sign, 0..1. Left out: never, but for one who runs, and she always. */
  readonly skill?: number;
  /** She saves her breath: she bites only while it is open, or at its weak spot. */
  readonly saves?: boolean;
  /** She holds on to it with her jaws whenever she can (Grip), and bites from there. */
  readonly holds?: boolean;
  /** How far off she begins, cm. */
  readonly from?: number;
  /** What she has put into her stats (`life/points.ts`). Left out: she is of level 1. */
  readonly points?: Points;
}

export interface FightOptions {
  readonly ground?: SurfaceWorld;
  /** Where it lives. */
  readonly at?: WorldPoint;
  readonly size?: number;
  readonly stats?: HunterStats;
  /** What if some of its numbers were others: minutes until all of its health is back, what of its mind (`mind` in `data/hunters.json`), and how many times its bite an attack of its hurts. Left out: as it is in the data. */
  readonly mends?: number;
  readonly mind?: Readonly<Record<string, number | readonly [number, number]>>;
  readonly times?: Readonly<Partial<Record<AttackId, number>>>;
  /** What if no blow took more than this share of all the health she can have. */
  readonly mostOfHers?: number;
  readonly light?: number;
  /** Frames a second. */
  readonly fps?: number;
  /** Seconds, and then it is over, whatever has come of it. And so long nobody has touched anybody and it is after nobody, and it is over as well (`PEACE`). */
  readonly most?: number;
  readonly peace?: number;
  /** Looked at after every frame. */
  readonly each?: (fight: Fight) => void;
}

/** `won`: it is dead. `lost`: whoever counts is dead. `got away`: it is after nobody any more, and nobody after it. `time`: it went on too long. */
export type Ending = 'won' | 'lost' | 'got away' | 'time';

export interface Result {
  readonly by: Ending;
  readonly seconds: number;
  /** What each of them has left, 0..1, and what the animal has. */
  readonly left: readonly number[];
  readonly foeLeft: number;
  readonly foeBreath: number;
  /** Attacks it began (its signs), and how many of them hit somebody; bites of theirs, and how many were at its weak spot. */
  readonly signs: number;
  readonly hits: number;
  readonly bites: number;
  readonly weak: number;
  /** Who took them, by their places in the list. */
  readonly taken: readonly number[];
}

/** For `Around.temper`: so many times as likely as in the data, which is always, but for one that never begins. And it is hungry (0 full .. 1 starving), or it would only mind who comes too near. */
export const DECIDED = 100, HUNGRY = 0.6;
const SCOUT = levelOf('scout');
const S = DEFAULT_SETTINGS, BITE = ABILITIES.bite, GRIP = ABILITIES.grip, { every: EVERY, share: SHARE } = HELP;
/** Out in the world, far from its middle. */
export const HERE = world(2_551_167, -914_672);

export const FLAT: SurfaceWorld = {
  groundAt: () => 0,
  waterAt: () => null,
  nearest: (_at, height, out) => {
    out.distance = height;
    set(out.normal, 0, 1, 0);
    out.kind = 'soil';
    return out;
  },
};

/** Where on one of them there is something to bite, as it stands: x to its left, y up, z ahead, how thick, and which part. */
interface Places { readonly laid: Float64Array; readonly zones: readonly Zone[] }
const PLACES = new Map<HunterKey, Places>();
function placesOf(species: HunterKey): Places {
  let known = PLACES.get(species);
  if (known !== undefined) return known;
  const moves = new Moves(KINDS[species], `i:${species}:1.2.0`, 1), floor = new Floor(FLAT);
  for (let i = 1; i <= 60; i += 1) moves.step({ name: '', species, size: 1, at: world(0, 0), height: 0, up: v3(0, 1, 0), forward: v3(0, 0, 1), speed: 0, act: 'stands', since: i / 60, along: 0, looks: null, weary: 0 }, floor, 1 / 60);
  const laid = roomFor(species);
  layPlaces(moves, laid);
  PLACES.set(species, known = { laid, zones: Array.from({ length: laid.length / 4 }, (_, i) => zoneOf(species, i + 1)) });
  return known;
}

/** Where to be to bite its weak spot, at its mean size: x aside, z ahead, cm; how wide to go round it; and how near to go to bite whatever is nearest. */
const SPOTS: Readonly<Record<HunterKey, { readonly at: readonly (readonly [number, number])[]; readonly round: number; readonly near: number }>> = {
  'jumping-spider': { at: [[0, -0.95]], round: 0.75, near: 1.05 },
  'stag-beetle': { at: [[0.82, 0], [-0.82, 0]], round: 0.85, near: 1.2 },
};
/** What it is at when it has missed, or is out of breath, or was bitten: now one can get at it. */
const OPEN = new Set(['lands', 'stands', 'staggers', 'flinches']);
/** The acts that say what comes, and those that belong to what then comes. */
const SIGNS = new Set(['crouches', 'rears', 'shakes']), COMES = new Set(['crouches', 'leaps', 'rears', 'charges', 'shakes']);
/** She sees it coming when it is no farther off than this, cm. Seconds she needs for that, between so long and so long. */
const MINDS_IT = 9, REACTS = [0.3, 0.5] as const;
/** How far she steps aside, cm. */
const ASIDE = 2;
/** With less breath than the first she bites only while it is open. With less than the second she keeps so far off, cm, until she has the third, 0..1. */
const SAVES = 0.5, TIRED = 0.1, AWAY = 8, FRESH = 0.22;
/** cm: how near to the one they guard they stand, and how far round, radians. */
const RING = 1.4, ROUND = 0.9;
/** s: it is after nobody, and nobody has touched anybody for so long: that is the end of it. Whoever is out of breath is back before that. */
const PEACE = 45;

export class Ant {
  readonly body: AntBody;
  readonly most: number;
  readonly length: number;
  readonly jaws: number;
  health: number;
  /** s until she can bite again, and until she has seen the sign and does something about it. Infinity: she doesn't. */
  private waits = 0;
  private reacts = Infinity;
  private sign = '';
  private aside: 1 | -1 = 1;
  private readonly round: 1 | -1;
  private keepsOff = false;
  /** Where on it she hangs, as it stands and at its mean size: which part, x to its left, y up, z ahead, cm. And for how long she has held the button for that, s. */
  private hold: { readonly zone: Zone; readonly x: number; readonly y: number; readonly z: number } | null = null;
  private pressed = 0;
  /** s she runs, once she does. */
  ran = 0;
  private runs = false;
  /** Venom and the like: points a second for so long; and how much slower she is, for so long. */
  private burn = 0;
  private burns = 0;
  private slow = 0;
  private slows = 0;
  taken = 0;
  readonly seen: { -readonly [K in keyof Somebody]: Somebody[K] };
  private readonly way = v3();
  private readonly mouth = v3();

  constructor(readonly role: Role, readonly name: string, at: WorldPoint, height: number, private readonly roll: () => number) {
    const { kind, stage = 'adult', points } = role;
    this.body = newBody(kind, at, height);
    this.body.growth = startOf(stage);
    if (points !== undefined) this.body.points = points;
    this.length = bodyLength(this.body, S);
    this.round = roll() < 0.5 ? 1 : -1;
    this.most = this.health = mostOf(this.body, 'health');
    this.jaws = biteOf(this.body);
    this.seen = { name, what: 'ant', at, height, going: v3(), faces: this.body.forward, length: this.length, counts: countsFor(this.body), flies: false, hangsOn: null, standsOn: null };
  }

  get alive(): boolean { return this.health > 0; }
  get got(): number { return Math.max(0, this.health / this.most); }

  /** How she is seen by whatever is after her. */
  shows(from: { readonly wx: number; readonly wz: number; readonly y: number }, dt: number): void {
    const { body, seen } = this;
    set(seen.going, (body.at.wx - from.wx) / dt, (body.height - from.y) / dt, (body.at.wz - from.wz) / dt);
    seen.at = body.at;
    seen.height = body.height;
  }

  isHit(blow: Blow, points: number, bite: number): void {
    this.health -= points;
    this.taken += 1;
    for (const { id, strong, lasts } of blow.effects) {
      if (id === 'venom' || id === 'bleeding') { this.burn = strong * bite; this.burns = lasts; }
      if (id === 'slowed') { this.slow = strong; this.slows = lasts; }
      if (id === 'winded') this.body.stamina = Math.max(0, this.body.stamina - strong);
    }
    this.letsGo();
    if (blow.flung !== null) this.falls(blow.flung.x, blow.flung.y, blow.flung.z);
  }

  /** She is off her feet, so fast, and falls. One with wings doesn't use them. */
  private falls(x: number, y: number, z: number): void {
    const { body } = this;
    set(body.velocity, x, y, z);
    body.mode = 'air';
    const notes = notesOf(body);
    notes.flying = false;
    // Or they would be made anew in her next step, and anybody in the air who has wings is taken to be using them.
    sign(body, notes);
  }

  /** One frame of hers. Returns the part of it she has bitten, or null. */
  plays(fight: Fight, dt: number): Zone | null {
    const { body } = this, was = { wx: body.at.wx, wz: body.at.wz, y: body.height };
    if (this.burns > 0) { this.health -= this.burn * Math.min(dt, this.burns); this.burns -= dt; }
    this.slows -= dt;
    this.health = Math.min(this.most, this.health + numberOf(body.kind, 'heals', body.growth) * dt);
    this.waits -= dt;
    const isHeld = fight.mind.holds === this.name;
    this.looks(fight, dt);
    if (this.hold !== null) return this.hangs(fight, this.hold, was, dt);
    set(this.way, 0, 0, 0);
    const pace = isHeld || body.mode === 'air' ? 0 : this.goes(fight, dt), { way } = this, far = Math.hypot(way.x, way.z);
    if (isHeld) body.speed = 0;
    else stepAnt(body, far < 1e-6 || pace <= 0 ? STILL : { ...STILL, moveY: 1, look: v3(way.x / far, 0, way.z / far), right: v3(-way.z / far, 0, way.x / far), pace, ...(this.slows > 0 ? { slowed: 1 - this.slow } : {}) }, fight.ground, this.slows > 0 ? slower(this.slow) : S, dt);
    this.shows(was, dt);
    if (this.role.holds === true && !isHeld) this.takesHold(fight, dt);
    return this.bites(fight);
  }

  /** She goes where it goes, bites, and that costs her breath besides. At the sign she lets go, and when she has none left. */
  private hangs({ mind: { moved } }: Fight, { zone, x, y, z }: NonNullable<Ant['hold']>, was: { readonly wx: number; readonly wz: number; readonly y: number }, dt: number): Zone | null {
    const { body } = this, { at, height, size, forward: f } = moved;
    body.at = world(at.wx + (x * f.z + z * f.x) * size, at.wz + (z * f.z - x * f.x) * size);
    body.height = height + y * size;
    this.shows(was, dt);
    spend(body, GRIP.drain * dt);
    if ((moved.act === 'shakes' && this.reacts <= 0) || body.stamina < TIRED) this.letsGo();
    if (this.waits > 0 || body.stamina < (BITE.needs ?? 0)) return null;
    this.waits = BITE.cooldown ?? 0;
    spend(body, BITE.stamina ?? 0);
    return zone;
  }

  private letsGo(): void {
    if (this.hold === null) return;
    this.hold = this.seen.hangsOn = null;
    this.pressed = 0;
    this.falls(0, 0, 0);
  }

  /** She has held the button for long enough, and something of it is within reach: the soft spot, if she can get that. */
  private takesHold({ mind: { moved } }: Fight, dt: number): void {
    const { body, mouth } = this, { size, at, height, forward: f } = moved, reach = reachOf('grip', this.length), { laid, zones } = placesOf(moved.species);
    if (this.keepsOff || body.mode === 'air' || body.stamina < SAVES / 2) { this.pressed = 0; return; }
    if ((this.pressed += dt) < GRIP.hold) return;
    const x = body.at.wx - at.wx, z = body.at.wz - at.wz;
    set(mouth, (x * f.z - z * f.x) / size, (body.height + this.length * 0.15 - height) / size, (x * f.x + z * f.z) / size);
    let best = -1, least = reach;
    for (let i = 0, o = 0; i < zones.length; i += 1, o += 4) {
      const gap = (Math.hypot(laid[o] - mouth.x, laid[o + 1] - mouth.y, laid[o + 2] - mouth.z) - laid[o + 3]) * size, counts = zones[i] === 'weak' && gap < reach ? gap - reach : gap;
      if (counts < least) { least = counts; best = i; }
    }
    if (best < 0) return;
    this.hold = { zone: zones[best], x: laid[best * 4], y: laid[best * 4 + 1], z: laid[best * 4 + 2] };
    this.seen.hangsOn = moved.name;
  }

  /** Does she see that something is coming? */
  private looks({ mind }: Fight, dt: number): void {
    const { act, since } = mind.moved, { role: { plays, skill = plays === 'runs' ? 1 : 0 }, roll } = this;
    this.reacts -= dt;
    if (!SIGNS.has(act)) {
      if (!COMES.has(act)) this.sign = '';
      return;
    }
    if (this.sign === act && since > dt * 1.5) return;
    this.sign = act;
    this.reacts = Infinity;
    if (plays !== 'dodges' && plays !== 'runs') return;
    if (roll() < skill) this.reacts = REACTS[0] + (REACTS[1] - REACTS[0]) * roll() - since;
    // To whichever side of it she is already.
    const x = this.body.at.wx - mind.moved.at.wx, z = this.body.at.wz - mind.moved.at.wz, side = x * mind.moved.forward.z - z * mind.moved.forward.x;
    this.aside = Math.abs(side) < 0.05 ? (roll() < 0.5 ? 1 : -1) : side > 0 ? 1 : -1;
  }

  /** Which way she goes, into `way`, and at what pace. 0: she stands. */
  private goes(fight: Fight, dt: number): number {
    const { role: { plays }, body, way } = this, { mind, ward } = fight, { moved } = mind, x = body.at.wx - moved.at.wx, z = body.at.wz - moved.at.wz, far = Math.hypot(x, z), fx = moved.forward.x, fz = moved.forward.z;
    if (plays === 'stands' || plays === 'waits') return 0;
    if (plays === 'guards') return ward === null ? 0 : this.wards(fight, ward);
    if (this.runs || (plays === 'runs' && this.reacts <= 0)) {
      this.runs = true;
      this.ran += dt;
      set(way, x, 0, z);
      return RUSH;
    }
    if (plays === 'runs') {
      set(way, -x, 0, -z);
      return far > 3 ? MARCH : 0;
    }
    if (plays === 'dodges' && this.reacts <= 0 && COMES.has(moved.act) && far < MINDS_IT) {
      if (moved.act === 'shakes') {
        set(way, x, 0, z);
        return far < 2.2 * moved.size ? RUSH : 0;
      }
      // Out of its line, square to that, until she is well beside it.
      const off = x * fz - z * fx, along = x * fx + z * fz;
      if (along > -0.5 && Math.abs(off) < ASIDE) {
        set(way, fz * this.aside, 0, -fx * this.aside);
        return RUSH;
      }
      return 0;
    }
    if (body.stamina < TIRED || body.spent) this.keepsOff = true;
    else if (body.stamina > FRESH) this.keepsOff = false;
    if (this.keepsOff) {
      set(way, x, 0, z);
      return far < AWAY ? SCOUT : 0;
    }
    return this.closes(fight, x, z, far);
  }

  /** In to where she can bite: straight at it, or, while it is open, to its weak spot, round it and not over it. */
  private closes({ mind: { moved } }: Fight, x: number, z: number, far: number): number {
    const { way, body, role: { plays } } = this, { size, forward: { x: fx, z: fz } } = moved;
    if (plays === 'circles' && far < 2.2 * size) {
      const out = (1.05 * size - far) * 4;
      set(way, -z * this.round + (x / far) * out, 0, x * this.round + (z / far) * out);
      return body.stamina > 0.3 ? MARCH : SCOUT;
    }
    // The beetle turns so slowly that its side is always open. The spider's end is only while she can't turn.
    if (plays !== 'dodges' || (moved.species === 'jumping-spider' && !OPEN.has(moved.act))) {
      const { near } = SPOTS[moved.species];
      set(way, -x, 0, -z);
      return far > near * size ? (far > 4 && body.stamina > 0.4 ? RUSH : MARCH) : 0;
    }
    const { at, round } = SPOTS[moved.species];
    let bx = 0, bz = 0, least = Infinity;
    for (const [a, c] of at) {
      const px = (a * fz + c * fx) * size, pz = (-a * fx + c * fz) * size, off = Math.hypot(px - x, pz - z);
      if (off < least) { least = off; bx = px; bz = pz; }
    }
    if (least < 0.15) return 0;
    set(way, bx - x, 0, bz - z);
    const wide = round * size + 0.15, wayX = way.x / least, wayZ = way.z / least, on = Math.min(least, Math.max(0, -(x * wayX + z * wayZ))), nearest = Math.hypot(x + wayX * on, z + wayZ * on);
    if (nearest < wide && on > 0.05) {
      // It is in her way: round it, to the side the spot is on. From farther off she makes for beside it.
      const turn = x * bz - z * bx > 0 ? 1 : -1, out = Math.max(0, wide + 0.1 - far) * 3, k = (wide + 0.1) / far;
      if (far > wide * 1.4) set(way, -z * turn * k - x, 0, x * turn * k - z);
      else set(way, -z * turn + (x / far) * out, 0, x * turn + (z / far) * out);
    }
    return least > 2.5 && body.stamina > 0.4 ? RUSH : MARCH;
  }

  /** Between it and the one she guards: the first straight in its way, the others to the left and right of that. */
  private wards({ mind: { moved }, guards }: Fight, ward: Ant): number {
    const n = guards.indexOf(this), x = moved.at.wx - ward.body.at.wx, z = moved.at.wz - ward.body.at.wz, a = Math.atan2(x, z) + (n === 0 ? 0 : n % 2 === 1 ? ROUND : -ROUND), { way, body } = this;
    set(way, ward.body.at.wx + Math.sin(a) * RING - body.at.wx, 0, ward.body.at.wz + Math.cos(a) * RING - body.at.wz);
    const far = Math.hypot(way.x, way.z);
    return far < 0.12 ? 0 : far > 1 ? RUSH : MARCH;
  }

  /** Her jaws shut on whatever of it is nearest, if that is within reach. */
  private bites({ mind: { moved } }: Fight): Zone | null {
    const { body, role: { plays, saves = false }, mouth } = this;
    if (this.waits > 0 || plays === 'waits' || plays === 'runs' || (body.mode === 'air' && body.velocity.y !== 0) || body.stamina < (BITE.needs ?? 0)) return null;
    const { size, at, height, forward: f } = moved, reach = reachOf('bite', this.length), { laid, zones } = placesOf(moved.species), long = this.length * 0.4;
    if (Math.hypot(body.at.wx - at.wx, body.at.wz - at.wz) > 1.6 * size + reach + long) return null;
    let best: Zone | null = null, least = reach;
    // Out of her jaws, or else out of her middle, as the game has it.
    for (const ahead of [long, 0]) {
      const x = body.at.wx + body.forward.x * ahead - at.wx, z = body.at.wz + body.forward.z * ahead - at.wz;
      set(mouth, (x * f.z - z * f.x) / size, (body.height + this.length * 0.15 - height) / size, (x * f.x + z * f.z) / size);
      for (let i = 0, o = 0; i < zones.length; i += 1, o += 4) {
        const gap = (Math.hypot(laid[o] - mouth.x, laid[o + 1] - mouth.y, laid[o + 2] - mouth.z) - laid[o + 3]) * size;
        // What is in reach of her at all she can choose from: the weak spot, if she knows of it.
        const counts = plays === 'dodges' && zones[i] === 'weak' && gap < reach ? gap - reach : gap;
        if (counts < least) { least = counts; best = zones[i]; }
      }
      if (best !== null) break;
    }
    if (best === null || (plays === 'dodges' && (saves || body.stamina < SAVES) && !OPEN.has(moved.act) && best !== 'weak')) return null;
    const helps = plays === 'guards';
    this.waits = helps ? EVERY : BITE.cooldown ?? 0;
    if (!helps) spend(body, BITE.stamina ?? 0);
    return best;
  }

  /** What a bite of hers does before it is told where. */
  get points(): number {
    return this.jaws * (this.role.plays === 'guards' ? SHARE : 1);
  }
}

const SLOWER = new Map<number, typeof S>();
/** The same world for somebody who is that much slower. */
function slower(by: number): typeof S {
  let s = SLOWER.get(by);
  if (s === undefined) SLOWER.set(by, s = { ...S, sprintSpeed: S.sprintSpeed * (1 - by), soldierSpeed: S.soldierSpeed * (1 - by), flyerSpeed: S.flyerSpeed * (1 - by), marchSpeed: S.marchSpeed * (1 - by), scoutSpeed: S.scoutSpeed * (1 - by) });
  return s;
}

export class Fight {
  readonly mind: Mind;
  readonly ants: readonly Ant[];
  /** The one they guard, and those who do. */
  readonly ward: Ant | null;
  readonly guards: readonly Ant[];
  readonly ground: SurfaceWorld;
  readonly stats: HunterStats;
  health: number;
  t = 0;
  signs = 0;
  hits = 0;
  bites = 0;
  weak = 0;
  /** Seconds since anybody has bitten or struck anybody. */
  quiet = 0;
  readonly zones: Readonly<Record<Zone, number>>;
  readonly blows: Blow[] = [];
  private hasHit = false;
  private was = '';
  private frames = 0;
  private readonly dt: number;
  private readonly around: Around;
  private readonly here: Somebody[] = [];
  private readonly bars: Bar[] = [];

  constructor(readonly species: HunterKey, roles: readonly Role[], seed: number, readonly options: FightOptions = {}) {
    const { ground = FLAT, at = HERE, size = 1, light = 1, fps = 30 } = options, roll = mulberry32(seed), has = statsOf({ species, level: 1, size, wild: {} });
    this.ground = ground;
    this.dt = 1 / fps;
    this.stats = options.stats ?? { health: has.health ?? 1, stamina: has.stamina ?? 1, bite: has.bite ?? 1 };
    this.health = this.stats.health;
    this.zones = HUNTERS[species].zones;
    this.mind = mindOf({ name: `i:${species}:${seed % 100_000}.${Math.floor(seed / 100_000) % 1000}.0`, species, size, at, stats: this.stats, now: { at, hunger: HUNGRY } });
    this.mind.minds(true);
    if (options.mind !== undefined) Object.assign(this.mind, { n: { ...MINDS[species].mind, ...options.mind } });
    const hit = newHit(), turn = roll() * Math.PI * 2;
    this.ants = roles.map((role, i) => {
      // Those who guard are behind the one they guard, a little scattered.
      const a = turn + (role.plays === 'guards' ? (i - 2) * 0.25 : i * 0.5), far = role.from ?? 9 + 3 * roll(), wx = at.wx + Math.sin(a) * far, wz = at.wz + Math.cos(a) * far, p = world(wx, wz);
      let height = ground.groundAt(p) + 3.2;
      for (let k = 0; k < 24; k += 1) { const { distance } = ground.nearest(p, height, hit); if (distance < 0.002) break; height -= distance; }
      return new Ant(role, `a${i + 1}`, p, height, roll);
    });
    this.guards = this.ants.filter((a) => a.role.plays === 'guards');
    this.ward = this.guards.length === 0 ? null : this.ants.find((a) => a.role.plays !== 'guards') ?? null;
    this.around = { all: this.here, light, ground, bars: this.bars, temper: DECIDED };
  }

  /** One frame. */
  step(): void {
    const { mind, dt, ants, here, stats } = this;
    this.t += dt;
    this.quiet += dt;
    here.length = this.bars.length = 0;
    for (const a of ants) if (a.alive) here.push(a.seen);
    // Whoever stands between it and somebody is in its way for real, and so is that somebody.
    if (this.ward?.alive === true) for (const a of [this.ward, ...this.guards]) if (a.alive) this.bars.push({ at: a.body.at, height: a.body.height, length: a.length, to: a === this.ward ? null : this.ward.body });
    // It mends all the time, as the host has it (`wild/Wilds.ts`).
    if (this.health > 0) this.health = Math.min(stats.health, this.health + (stats.health / ((this.options.mends ?? CREATURES[this.species].mends) * 60)) * dt);
    mind.step(dt, this.health / stats.health, this.around);
    // It knows of them: the fight has begun. But for those who only come by.
    if (this.frames++ === 0) for (const { name, role: { plays } } of ants) if (plays !== 'runs' && plays !== 'waits' && plays !== 'guards') mind.bitten(name, 'legs', 0);
    const { act } = mind.moved;
    if (act !== this.was && SIGNS.has(act)) { this.signs += 1; this.hasHit = false; }
    this.was = act;
    this.blows.length = 0;
    for (const blow of mind.blows) {
      const a = ants.find((o) => o.name === blow.on);
      if (a === undefined || !a.alive) continue;
      this.blows.push(blow);
      this.quiet = 0;
      if (!this.hasHit) { this.hasHit = true; this.hits += 1; }
      const { times, mostOfHers = Infinity } = this.options;
      a.isHit(blow, Math.min(mostOfHers * a.most, (times?.[blow.attack] ?? attackOf(this.species, blow.attack).times) * stats.bite), stats.bite);
    }
    for (const a of ants) {
      if (!a.alive) continue;
      const zone = a.plays(this, dt);
      if (zone === null || this.health <= 0) continue;
      const points = a.points * this.zones[zone];
      this.health -= points;
      this.bites += 1;
      if (zone === 'weak') this.weak += 1;
      this.quiet = 0;
      mind.bitten(a.name, zone, points / stats.health);
      if (this.health <= 0) mind.dies();
    }
  }

  /** What has come of it, or null: it goes on. */
  get over(): Ending | null {
    const { ants, ward, mind } = this, count = ward === null ? ants : [ward];
    if (this.health <= 0) return 'won';
    if (count.every((a) => !a.alive)) return 'lost';
    if (ants.every((a) => a.role.plays === 'runs') && ants.some((a) => a.ran > 0)) {
      const a = ants[0], far = Math.hypot(a.body.at.wx - mind.moved.at.wx, a.body.at.wz - mind.moved.at.wz);
      return far > 30 && mind.after !== a.name ? 'got away' : null;
    }
    return mind.after === null && this.quiet > (this.options.peace ?? PEACE) ? 'got away' : null;
  }

  play(): Result {
    const { options: { most = 600, each }, mind } = this;
    let by: Ending | null = null;
    while (by === null) {
      this.step();
      each?.(this);
      by = this.over ?? (this.t >= most ? 'time' : null);
    }
    return { by, seconds: this.t, left: this.ants.map((a) => a.got), foeLeft: Math.max(0, this.health / this.stats.health), foeBreath: mind.breath, signs: this.signs, hits: this.hits, bites: this.bites, weak: this.weak, taken: this.ants.map((a) => a.taken) };
  }
}

/** So many of these fights, each from a seed of its own. */
export function fights(species: HunterKey, roles: readonly Role[], many: number, options: FightOptions = {}, from = 1): Result[] {
  return Array.from({ length: many }, (_, i) => new Fight(species, roles, (from * 7919 + i * 104_729) >>> 0, options).play());
}
