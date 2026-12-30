/**
 * SOMEBODY IN A SPIDER'S WEB, PLAYED OUT: real webs (`src/game/webs/`), what they hold and how one gets out again (`Snare`), and the very mind that comes for whoever hangs there (`WebMind`), against ants who have the game's own health, bites,
 * breath and reach. Nothing is reckoned out: whoever hangs where she bites is bitten. `webs.ts` asks the questions.
 *
 * HOW SOMEBODY GETS INTO IT: she walks straight on across the ground under the web, as one who hasn't seen it, and touches what she touches. Into a wheel she comes from before it, somewhere between its hub and its rim: on her wings, or, if she
 * has none, with a leap off a stem. Through a loose web she goes the same way, right across it at the height where its spider hangs: off the stone it is fastened to.
 *
 * WHO PLAYS THEM is what is guessed (`Plays`). Somebody at a phone needs a moment, 0.4 to 0.9 s, until she knows that she is stuck.
 *
 *   calm       she bites through one thread after another and keeps still otherwise
 *   struggles  she holds the big button, and that is a pull every so often (`SNARE.pull.holds`)
 *   wild       she hammers on it, three or four times a second
 *   panics     she is calm, until the spider is near. Then she hammers on it
 *   learns     she struggles, until there is silk round her. From then on she keeps still and bites
 *   fights     she wants the spider: she walks into a thread on purpose, shakes the web now and then to call her, and bites her whenever she is within reach. She never bites a thread. If one of them is stuck already the others come to her and hold on to her
 *   helps      she isn't stuck herself, comes when somebody is, takes hold of her, and bites through what holds her from there. As a guardian does, if she is one (`guard`): less often and less hard
 *   heeds      she pulls now and then, no more, until the spider gives her first sign. A moment later she is at it in earnest, until there is silk round her, and then she bites
 *   brave      she struggles, until the spider is within reach. Then she bites her, and goes on struggling when she isn't
 *   hovers     she wants the spider as well, but keeps out of the web: she hovers before her and bites her where she sits, lands when she is out of breath, and comes again
 *
 * A HELPER IS WHERE THE ONE IS WHOM SHE HELPS, on the ground beside her or holding on to her where she hangs, and has what is in reach there in reach as well. On her way she can get stuck herself.
 *
 * WHEN SHE IS OUT she turns round and goes back the way she came, for that way she knows, or falls to the ground out of a wheel. It is over when she is out from under the web, or dead.
 *
 * Pure.
 */
import { mulberry32 } from '../../src/engine/world/random';
import { world } from '../../src/engine/world/coords';
import { ABILITIES, reachOf } from '../../src/game/abilities/table';
import { newBody, type AntBody } from '../../src/game/ants/body';
import { FLY_SECONDS } from '../../src/game/ants/feel';
import { bodyLength, type AntKindId } from '../../src/game/ants/kinds';
import { MARCH, speedAt } from '../../src/game/ants/paces';
import { spend } from '../../src/game/ants/stamina';
import { biteOf, HELP } from '../../src/game/fight/prey';
import { CombinedSurface } from '../../src/game/ground/surface';
import { HUNTERS, SIGNS } from '../../src/game/hunters/acts';
import type { Act, HunterKey, Zone } from '../../src/game/hunters/contract';
import { Floor } from '../../src/game/hunters/feet';
import { KINDS } from '../../src/game/hunters/kinds';
import type { Blow, HunterStats, Somebody } from '../../src/game/hunters/mind/contract';
import { mindOf } from '../../src/game/hunters/mind/make';
import { attackOf, countsFor } from '../../src/game/hunters/mind/numbers';
import type { WebMind } from '../../src/game/hunters/mind/WebMind';
import { Moves } from '../../src/game/hunters/moves';
import { layPlaces, roomFor, zoneOf } from '../../src/game/hunters/places';
import { startOf, type StageId } from '../../src/game/life/growth';
import type { Points } from '../../src/game/life/points';
import { mostOf, numberOf } from '../../src/game/life/stats';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { cross, normalize, set, v3, type Vec3 } from '../../src/game/vec';
import { antBody, type Body } from '../../src/game/webs/bodies';
import { knotAt, sortOf, type Pattern, type Web } from '../../src/game/webs/contract';
import { planWeb } from '../../src/game/webs/plan';
import { SNARE, Snare, type Touch } from '../../src/game/webs/snare';
import { waysOf } from '../../src/game/webs/ways';
import { acrossOf } from '../../src/game/webs/wheel';
import { statsOf } from '../../src/game/wild/numbers';
import { AT, FLOORS, siteFor } from '../../tests/game/websSites';

export type Plays = 'calm' | 'struggles' | 'wild' | 'panics' | 'learns' | 'fights' | 'helps' | 'heeds' | 'brave' | 'hovers';

export interface Role {
  readonly kind: AntKindId;
  readonly stage?: StageId;
  readonly plays: Plays;
  /** She is a guardian: she bites as often and as hard as those do. */
  readonly guard?: boolean;
  /** She doesn't walk into it, but waits beside it until somebody is stuck. */
  readonly beside?: boolean;
  readonly points?: Points;
}

export interface CaughtOptions {
  readonly species?: HunterKey;
  readonly pattern?: Pattern;
  /** 0 full .. 1 starving. Left out: anything from full to 0.9, as with whoever is met in the game. */
  readonly hunger?: number;
  /** 0 the darkest night .. 1 broad day. */
  readonly light?: number;
  readonly stats?: HunterStats;
  readonly size?: number;
  /** What if some of the numbers of her mind were others. */
  readonly mind?: Readonly<Record<string, number | readonly [number, number]>>;
  readonly times?: number;
  readonly fps?: number;
  /** s, and then it is over whatever has come of it. */
  readonly most?: number;
  /** Looked at after every frame. */
  readonly each?: (caught: Caught) => void;
}

/**
 * `out`: the first of them is out from under the web. `dead`: she isn't. `won`: the spider is dead, or so badly hurt that she won't come again. `kept`: she keeps to her tent, for they are too many for her or too strong. `time`: she hangs there still.
 * `free`: she never got stuck.
 */
export type Ending = 'out' | 'dead' | 'won' | 'kept' | 'time' | 'free';

export interface Result {
  readonly by: Ending;
  /** s from when she was stuck first until it was over, and until she hung in nothing any more for the first time. */
  readonly seconds: number;
  readonly out: number;
  /** She was out for the first time before the spider had thrown any silk. The spider set out for her at all. */
  readonly clean: boolean;
  readonly came: boolean;
  /** s from when she was stuck until the first silk and the first bite. Infinity: there was none. */
  readonly silk: number;
  readonly bite: number;
  /** The most threads that held her at once, silk not counted; and bites she took. */
  readonly threads: number;
  readonly bites: number;
  /** What each of them has left, 0..1, what the spider has, and how often all of them have bitten her. */
  readonly left: readonly number[];
  readonly foeLeft: number;
  readonly struck: number;
}

const S = DEFAULT_SETTINGS, BITE = ABILITIES.bite;
/** Webs there are to walk into, all different. */
const MANY = 12;
/** How high over the ground the middle of somebody on her feet is, cm. */
const MIDDLE = 0.12;
/** cm/s: so fast she comes at a wheel, on her wings or with a leap. cm: she is out of it when she is so far off, and so far off she waits for her breath, and so far off until the spider keeps still. */
const FLIES = 18, LEAPS = 14, OFF = 4, RESTS = 12, AWAY = 2;
/** s until she knows that she is stuck, from and to. And between two pulls of one who throws herself about. */
const KNOWS = [0.4, 0.9] as const, HAMMERS = [0.25, 0.3] as const;
/** s: a spider who has kept away in her tent for so long, though somebody shakes her web, has given up on them. */
const GIVES_UP = 20;
/** s between two pulls of one who wants the spider to come. */
const CALLS = 1.4;
/** And between those of one who doesn't know yet that there is any hurry. */
const IDLY = 5;
/** With less breath than the first she has to rest until she has the second. */
const SPENT = 0.06, FRESH = 0.25;
/** cm: the spider is near. */
const NEAR = 4;
/** s until a helper sets out. */
const HEARS = 1;

const WEBS = new Map<string, Web>();
export function webFor(pattern: Pattern, n: number): Web {
  const key = `${pattern} ${n % MANY}`;
  let web = WEBS.get(key);
  if (web === undefined) {
    for (let k = 0; web === undefined; k += 1) web = planWeb(siteFor(pattern, (n % MANY) + 1 + 100 * k), (n % MANY) + 1 + 100 * k) ?? undefined;
    WEBS.set(key, web);
  }
  return web;
}

/** Where on one of them there is something to bite as she hangs: x to her left, y out of the web, z ahead, how thick, and which part. */
export interface Places { readonly laid: Float64Array; readonly zones: readonly Zone[] }
const PLACES = new Map<HunterKey, Places>();
export function placesOf(species: HunterKey): Places {
  let known = PLACES.get(species);
  if (known !== undefined) return known;
  const flat = new CombinedSurface({ heightAt: () => 0 }, { solidsNear: () => [] }), moves = new Moves(KINDS[species], `i:${species}:1.2.0`, 1), floor = new Floor(flat);
  for (let i = 1; i <= 90; i += 1) moves.step({ name: '', species, size: 1, at: world(0, 0), height: 0, up: v3(0, 1, 0), forward: v3(0, 0, 1), speed: 0, act: 'watches', since: i / 60, along: 0, looks: null, weary: 0 }, floor, 1 / 60);
  const laid = roomFor(species);
  layPlaces(moves, laid);
  PLACES.set(species, known = { laid, zones: Array.from({ length: laid.length / 4 }, (_, i) => zoneOf(species, i + 1)) });
  return known;
}

/** She is a blur at that (`Moves.isBlurred`). */
const BLURS: ReadonlySet<Act> = new Set<Act>(['rocks', 'whirls']);

/** What she is at once she has felt somebody. */
const STIRRED: ReadonlySet<Act> = new Set<Act>([...BLURS, 'runs', 'combs', 'throws', 'wraps', 'charges', 'darts']);

class Ant {
  readonly body: AntBody;
  readonly web: Body;
  readonly most: number;
  readonly length: number;
  readonly jaws: number;
  health: number;
  /** The middle of her, x = wx, y = height, z = wz. And the way she goes over the ground. */
  readonly at: Vec3;
  readonly way: Vec3;
  readonly seen: { -readonly [K in keyof Somebody]: Somebody[K] };
  /** s until she can bite or pull again, and until she knows that she is stuck. */
  private waits = 0;
  private knows: number;
  private rests = false;
  private back = false;
  private burn = 0;
  private burns = 0;
  taken = 0;
  private heeded = false;

  constructor(readonly role: Role, readonly name: string, at: Vec3, way: Vec3, private readonly roll: () => number) {
    const { kind, stage = 'adult', points } = role;
    this.body = newBody(kind, world(at.x, at.z), at.y);
    this.body.growth = startOf(stage);
    if (points !== undefined) this.body.points = points;
    this.length = bodyLength(this.body, S);
    this.web = antBody(this.body, S);
    this.most = this.health = mostOf(this.body, 'health');
    this.jaws = biteOf(this.body);
    this.at = at;
    this.way = way;
    this.knows = this.between(KNOWS);
    this.seen = { name, what: 'ant', at: world(at.x, at.z), height: at.y - MIDDLE, going: v3(), faces: way, length: this.length, counts: countsFor(this.body), flies: false, hangsOn: null, standsOn: null };
  }

  private between([from, to]: readonly [number, number]): number {
    return from + (to - from) * this.roll();
  }

  get alive(): boolean { return this.health > 0; }

  isHit({ effects }: Blow, points: number, bite: number): void {
    this.health -= points;
    if (points > 0) this.taken += 1;
    for (const { id, strong, lasts } of effects) if (id === 'venom') { this.burn = strong * bite; this.burns = lasts; }
  }

  /** What becomes of her by itself, and where she goes. */
  goes(fight: Caught, dt: number): void {
    const { snare } = fight, { at, way, role: { plays, beside = false } } = this, held = snare.of(this.name), first = fight.ants[0];
    if (this.burns > 0) { this.health -= this.burn * Math.min(dt, this.burns); this.burns -= dt; }
    this.health = Math.min(this.most, this.health + numberOf(this.body.kind, 'heals', this.body.growth) * dt);
    this.waits -= dt;
    // Whoever does nothing gets some breath back.
    if (this.waits < -0.2) this.body.stamina = Math.min(1, this.body.stamina + 0.05 * dt);
    if (plays === 'hovers') {
      this.hovers(fight, dt);
      return;
    }
    if (fight.isUp) {
      this.isAt(fight, dt);
      return;
    }
    let x = way.x, z = way.z, goes = held?.caught === true ? 0 : 1;
    const GROUND = fight.low;
    // Nothing holds her up: she falls, and is on her feet.
    if ((held === null || held.hangs === null) && at.y > GROUND + MIDDLE) at.y = Math.max(GROUND + MIDDLE, at.y - 60 * dt);
    if (held === null) {
      // Once she is out she has seen enough of it.
      if (fight.since > 0 && this === first && plays !== 'fights') this.back = true;
      if (this.back) { x = -x; z = -z; }
      else if (plays === 'fights' && (this === first || snare.of(first.name) === null)) {
        // Into the next thread that is there.
        const foot = fight.nextFoot(at), far = foot === null ? 0 : Math.hypot(foot.x - at.x, foot.z - at.z);
        goes = far > 1e-6 ? 1 : 0;
        if (foot !== null && far > 1e-6) { x = (foot.x - at.x) / far; z = (foot.z - at.z) / far; }
      }
      else if (beside || (this !== first && (plays === 'helps' || plays === 'fights') && fight.since > 0)) {
        // To the one who is stuck, as soon as she has heard of it, and takes hold of her, however high that one hangs.
        const isHers = fight.since > HEARS && snare.of(first.name) !== null, dx = first.at.x - at.x, dz = first.at.z - at.z, far = Math.hypot(dx, dz);
        goes = isHers && far > 0.35 ? 1 : 0;
        x = dx / Math.max(1e-6, far);
        z = dz / Math.max(1e-6, far);
        if (isHers && far < 0.6) at.y = Math.max(at.y, first.at.y - 0.2);
      }
    }
    const pace = goes * speedAt(this.body, MARCH, S) * (held?.pace ?? 1) * dt;
    set(at, at.x + x * pace, at.y, at.z + z * pace);
    snare.meets(this.name, this.web, { at, touching: fight.touches(at, this.web.round), wants: pace > 0 ? 1 : 0, stands: at.y <= GROUND + MIDDLE + 0.05, flies: false }, dt);
    snare.keeps(this.name, at);
  }

  /** At a wheel, and off again the way she came, or down to the ground, once nothing holds her any more. */
  private isAt(fight: Caught, dt: number): void {
    const { snare, ants: [first], low } = fight, { at, way, name, web: { wings }, role: { plays } } = this, held = snare.of(name), wants = held?.caught === true ? 0 : wings ? FLIES : LEAPS;
    if (held === null && fight.since > 0 && this === first && plays !== 'fights') this.back = true;
    let s = this.back ? -1 : 1;
    // Whoever fights comes to the one who is stuck, and stays right beside her.
    const isWith = plays === 'fights' && this !== first && fight.since > 0 && snare.of(first.name) !== null;
    if (isWith && held === null) {
      const far = Math.hypot(first.at.x - at.x, first.at.y - at.y, first.at.z - at.z) || 1, goes = Math.min(1, (FLIES * dt) / far) * (far > 0.5 ? 1 : 0);
      set(at, at.x + (first.at.x - at.x) * goes, at.y + (first.at.y - at.y) * goes, at.z + (first.at.z - at.z) * goes);
      s = 0;
    }
    // One who wants the spider flies at it again when she has come loose.
    if (plays === 'fights' && this === first && held === null && fight.offIt(at) < -fight.deep) set(at, fight.spot.x - way.x * OFF, fight.spot.y - way.y * OFF, fight.spot.z - way.z * OFF);
    const pace = s * wants * (held?.pace ?? 1) * dt;
    if (held === null && !wings && (this.back || fight.offIt(at) < 1 - fight.deep)) at.y = Math.max(low + MIDDLE, at.y - 60 * dt);
    else set(at, at.x + way.x * pace, at.y + way.y * pace, at.z + way.z * pace);
    snare.meets(name, this.web, { at, touching: fight.touches(at, this.web.round), wants: held === null ? fight.deep > OFF && pace !== 0 ? 1 : 0 : held.caught ? 0 : 1, stands: at.y <= low + MIDDLE + 0.05, flies: wings }, dt);
    snare.keeps(name, at);
  }

  /** Before the spider, just out of the web, as long as her breath lasts, and out of reach while that one shakes herself. */
  private hovers({ mind: { moved: { at: { wx, wz }, height, up, size, act } }, low }: Caught, dt: number): void {
    const { at, body } = this, off = this.rests ? RESTS : BLURS.has(act) ? AWAY * size : 0.45 * this.length + 0.5 * size, x = wx + up.x * off, y = Math.max(low + 1, height + up.y * off), z = wz + up.z * off, far = Math.hypot(x - at.x, y - at.y, z - at.z) || 1, goes = Math.min(1, (3 * FLIES * dt) / far);
    set(at, at.x + (x - at.x) * goes, at.y + (y - at.y) * goes, at.z + (z - at.z) * goes);
    if (!this.rests) body.stamina = Math.max(0, body.stamina - dt / FLY_SECONDS);
  }

  /** What she does about it. */
  does(fight: Caught, dt: number): void {
    const { snare, mind } = fight, { at, role: { plays, guard = false }, body } = this, held = snare.of(this.name), first = fight.ants[0];
    if (held !== null) this.knows -= dt;
    // A moment until she has understood that sign.
    if (plays === 'heeds' && fight.warned && !this.heeded) { this.heeded = true; this.knows = this.between(KNOWS); this.waits = 0; }
    if (body.stamina < SPENT) this.rests = true;
    else if (body.stamina > FRESH) this.rests = false;
    if (this.waits > 0 || this.rests) return;
    const near = Math.hypot(mind.moved.at.wx - at.x, mind.moved.height - at.y, mind.moved.at.wz - at.z) < NEAR, stuck = held !== null && this.knows <= 0;
    if ((plays === 'fights' || plays === 'hovers' || (plays === 'brave' && stuck) || (plays === 'helps' && held === null)) && this.bitesHer(fight, guard)) return;
    if (plays === 'hovers') return;
    if (plays === 'fights') {
      if (!stuck || near || !snare.pulls(this.name)) return;
      this.waits = CALLS;
      spend(body, SNARE.pull.costs / 100);
      return;
    }
    if (stuck && (plays === 'struggles' || plays === 'brave' || plays === 'wild' || (plays === 'panics' && near) || ((plays === 'learns' || plays === 'heeds') && fight.silk === Infinity))) {
      if (!snare.pulls(this.name, fight.touches(at, SNARE.pull.swings).sort((a, b) => a.near - b.near))) return;
      this.waits = plays === 'heeds' && !this.heeded ? IDLY : plays === 'struggles' || plays === 'learns' || plays === 'heeds' || plays === 'brave' ? SNARE.pull.holds : this.between(HAMMERS);
      spend(body, SNARE.pull.costs / 100);
      return;
    }
    // Her own threads first, and then those of whoever she has come for.
    const helps = held === null && this !== first && plays === 'helps' && fight.since > HEARS && Math.hypot(first.at.x - at.x, first.at.z - at.z) < 0.8;
    const whose = stuck ? this.name : helps ? first.name : null, what = whose === null ? null : snare.nearestTo(whose, at);
    if (whose === null || what === null) return;
    const points = this.jaws * (guard ? HELP.share : 1);
    if (what === 'silk') snare.bitesSilk(whose, points, this.name);
    else snare.bites(what, points, this.name);
    this.waits = guard ? HELP.every : BITE.cooldown ?? 0;
    if (!guard) spend(body, BITE.stamina ?? 0);
  }

  /** Her jaws shut on whatever of the spider is nearest, if that is within reach. */
  private bitesHer(fight: Caught, guard: boolean): boolean {
    const { mind } = fight, { at: { wx, wz }, height, up, forward, size, species } = mind.moved, { at, body } = this;
    // While she throws herself about there is nothing of her that anybody could bite.
    if (mind.isDead || body.stamina < (BITE.needs ?? 0) || BLURS.has(mind.moved.act)) return false;
    const reach = reachOf('bite', this.length) + 0.4 * this.length, dx = at.x - wx, dy = at.y - height, dz = at.z - wz, left = cross(v3(), up, forward), { laid, zones } = placesOf(species);
    const x = (dx * left.x + dy * left.y + dz * left.z) / size, y = (dx * up.x + dy * up.y + dz * up.z) / size, z = (dx * forward.x + dy * forward.y + dz * forward.z) / size;
    let best = -1, least = reach;
    for (let i = 0, o = 0; i < zones.length; i += 1, o += 4) {
      const gap = (Math.hypot(laid[o] - x, laid[o + 1] - y, laid[o + 2] - z) - laid[o + 3]) * size, counts = zones[i] === 'weak' && gap < reach ? gap - reach : gap;
      if (counts < least) { least = counts; best = i; }
    }
    if (best < 0) return false;
    this.waits = guard ? HELP.every : BITE.cooldown ?? 0;
    if (!guard) spend(body, BITE.stamina ?? 0);
    fight.isBitten(this, zones[best], this.jaws * (guard ? HELP.share : 1));
    return true;
  }
}

export class Caught {
  readonly web: Web;
  readonly snare: Snare;
  readonly mind: WebMind;
  readonly ants: readonly Ant[];
  readonly stats: HunterStats;
  health: number;
  t = 0;
  /** s since the first of them has been stuck for the first time. */
  since = 0;
  silk = Infinity;
  bite = Infinity;
  out = Infinity;
  threads = 0;
  struck = 0;
  came = false;
  /** Whoever keeps her eyes open sees by now that the spider is about to come. */
  warned = false;
  /** s since she got away into her tent, without having gone for anybody again. */
  private fled = 0;
  readonly blows: Blow[] = [];
  private readonly dt: number;
  private readonly here: Somebody[] = [];
  /** How high the ground is under it, and whether it hangs so high that nobody gets there on her feet. */
  readonly low: number;
  readonly isUp: boolean;
  /** cm: so far past where she came into it she is through it, or out of it again. */
  readonly deep: number;
  /** Where the first of them comes into it. */
  readonly spot = v3();
  private readonly ground = new CombinedSurface({ heightAt: () => this.low }, { solidsNear: () => [] });
  private readonly light: number;

  constructor(roles: readonly Role[], seed: number, private readonly options: CaughtOptions = {}) {
    const { species = 'black-widow', pattern = 'tangle', size = 1, fps = 30, light = 0 } = options, roll = mulberry32(seed * 2_654_435 + 17), has = statsOf({ species, level: 1, size, wild: {} });
    this.web = webFor(pattern, seed);
    this.low = FLOORS[pattern];
    this.isUp = pattern === 'wheel' || pattern === 'loose';
    this.deep = pattern === 'loose' ? this.web.across / 2 + 2 : OFF;
    this.dt = 1 / fps;
    this.light = light;
    this.stats = options.stats ?? { health: has.health ?? 1, stamina: has.stamina ?? 1, bite: has.bite ?? 1 };
    this.health = this.stats.health;
    const name = `i:${species}:${seed}.0.0`, at = world(AT.x, AT.z);
    this.snare = new Snare(name, this.web);
    this.mind = mindOf({ name, species, size, at, stats: this.stats, lodge: this.snare, now: { at, hunger: options.hunger ?? 0.9 * roll() } }) as unknown as WebMind;
    if (options.mind !== undefined) Object.assign(this.mind, { n: { ...(this.mind as unknown as { n: object }).n, ...options.mind } });
    // Across under it, not too far from its middle.
    const a = roll() * Math.PI * 2, wide = this.web.across / 2 + 1.5, aside = (roll() - 0.5) * 0.7 * this.web.across, way = v3(Math.cos(a), 0, Math.sin(a)), GROUND = this.low;
    if (pattern === 'loose') {
      const heart = knotAt(this.web, this.web.heart), off = (roll() - 0.5) * 0.5 * this.web.across;
      set(this.spot, AT.x - way.z * off, heart.y + (roll() - 0.5) * 3, AT.z + way.x * off);
    } else if (this.isUp) {
      // Straight at it from its open side, or from behind, and not into the hub: there sits its spider.
      const { faces, across } = this.web, { u, v } = acrossOf(faces), far = across * (0.18 + 0.28 * Math.sqrt(roll())), c = Math.cos(a) * far, s = Math.sin(a) * far, side = roll() < 0.5 ? 1 : -1;
      set(this.spot, AT.x + u.x * c + v.x * s, AT.y + u.y * c + v.y * s, AT.z + u.z * c + v.z * s);
      set(way, faces.x * side, faces.y * side, faces.z * side);
      normalize(way);
    }
    this.ants = this.isUp ? roles.map((role, i) => {
      const back = (pattern === 'loose' ? this.web.across / 2 : 0) + 3 + 2 * i, off = 0.6 * i, { u } = acrossOf(this.web.faces);
      return new Ant(role, `a${i + 1}`, v3(this.spot.x - way.x * back + u.x * off, this.spot.y - way.y * back, this.spot.z - way.z * back + u.z * off), way, roll);
    }) : roles.map((role, i) => {
      const back = role.beside === true ? wide + 3 + i : wide + i * 1.2, off = aside + (role.beside === true ? 2 * (i - 1) : i * 0.7);
      return new Ant(role, `a${i + 1}`, v3(AT.x - way.x * back - way.z * off, GROUND + MIDDLE, AT.z - way.z * back + way.x * off), way, roll);
    });
    // She has been sitting there for a while.
    for (let i = 0; i < 20; i += 1) this.mind.step(0.1, 1, { all: [], light, ground: this.ground, temper: 1 });
  }

  /** All threads that near to a place, as the game will say it. */
  touches(at: Vec3, round: number): Touch[] {
    const { web, snare } = this, ways = waysOf(web), { x, y, z } = web.at, out: Touch[] = [];
    for (const { thread, t, off } of ways.around(v3(at.x - x, at.y - y, at.z - z), round)) {
      if (snare.isTorn(thread)) continue;
      const p = ways.at({ thread, t }, v3()), from = web.glue[2 * thread], to = web.glue[2 * thread + 1];
      out.push({ thread, along: t, sticky: to > from && t >= from && t <= to, at: v3(x + p.x, y + p.y, z + p.z), near: off });
    }
    return out;
  }

  /** How far that is from the plane of a wheel, cm: on the side the first of them comes from, or, less than nothing, behind it. */
  offIt({ x, y, z }: Vec3): number {
    const { way } = this.ants[0];
    return -((x - this.spot.x) * way.x + (y - this.spot.y) * way.y + (z - this.spot.z) * way.z);
  }

  /** The lower end of the nearest thread to the ground that is still there, or null: there is none. */
  nextFoot({ x, z }: Vec3): Vec3 | null {
    const { web, snare } = this;
    let best: Vec3 | null = null, least = Infinity;
    for (let i = 0; i < web.from.length; i += 1) {
      if (sortOf(web, i) !== 'foot' || snare.isTorn(i)) continue;
      const p = knotAt(web, web.to[i]), far = Math.hypot(p.x - x, p.z - z);
      if (far >= least) continue;
      least = far;
      best = p;
    }
    return best;
  }

  isBitten({ name }: Ant, zone: Zone, points: number): void {
    const { species, stats } = this.mind.seat, does = points * HUNTERS[species].zones[zone];
    this.health -= does;
    this.struck += 1;
    this.mind.bitten(name, zone, does / stats.health);
    if (this.health <= 0) this.mind.dies();
  }

  step(): void {
    const { snare, mind, ants, here, dt, stats, options: { times } } = this, first = ants[0];
    this.t += dt;
    if (this.since > 0) this.since += dt;
    snare.begins(dt);
    for (const a of ants) if (a.alive) a.goes(this, dt);
    const held = snare.of(first.name);
    if (held !== null) {
      if (this.since === 0) this.since = dt;
      this.threads = Math.max(this.threads, held.threads.length);
    }
    for (const a of ants) if (a.alive) a.does(this, dt);
    snare.ends();
    if (this.since > 0 && this.out === Infinity && first.alive && snare.of(first.name) === null) this.out = this.since;
    here.length = 0;
    for (const { alive, at, seen } of ants) if (alive) {
      seen.at = world(at.x, at.z);
      seen.height = at.y - MIDDLE;
      here.push(seen);
    }
    mind.step(dt, Math.max(0, this.health) / stats.health, { all: here, light: this.light, ground: this.ground, temper: 1 });
    if (mind.after === first.name) this.came = true;
    if (this.since > 0 && (mind.warns !== null || SIGNS[mind.seat.species] === mind.moved.act || STIRRED.has(mind.moved.act))) this.warned = true;
    this.fled = mind.tells.doing === 'flees' || (mind.after === null && this.fled > 0) ? this.fled + dt : 0;
    this.blows.length = 0;
    for (const blow of mind.blows) {
      const a = ants.find(({ name }) => name === blow.on);
      if (a === undefined || !a.alive) continue;
      this.blows.push(blow);
      const attack = attackOf(mind.seat.species, blow.attack);
      if (attack.winds !== undefined) {
        snare.winds(a.name, a.web, attack.winds);
        if (a === first) this.silk = Math.min(this.silk, this.since);
        continue;
      }
      if (a === first && blow.attack === 'bite') this.bite = Math.min(this.bite, this.since);
      a.isHit(blow, (blow.attack === 'bite' ? times ?? attack.times : attack.times) * stats.bite, stats.bite);
      // Knocked away she is out of reach for the moment.
      if (blow.flung !== null && this.isUp) set(a.at, a.at.x + blow.flung.x * 0.2, a.at.y + 2, a.at.z + blow.flung.z * 0.2);
    }
    for (const a of ants) if (!a.alive) snare.frees(a.name);
  }

  /** What has come of it, or null: it goes on. */
  get over(): Ending | null {
    const { ants, mind, web, stats, low, isUp } = this, first = ants[0], far = Math.hypot(first.at.x - AT.x, first.at.z - AT.z), isFight = ants.some(({ role: { plays } }) => plays === 'fights' || plays === 'hovers'), { hurt } = (mind as unknown as { n: { hurt: number } }).n;
    if (this.health <= 0 || (isFight && this.health <= hurt * stats.health && mind.after === null)) return 'won';
    // They are too many for her, or too strong: she has got into her tent and stays there, though they shake her web.
    if (isFight && this.fled > GIVES_UP) return 'kept';
    if (isFight ? ants.every((a) => !a.alive) : !first.alive) return 'dead';
    if (this.since === 0 && (!isFight || !isUp)) return (isUp ? this.offIt(first.at) < -this.deep || first.at.y <= low + MIDDLE + 0.05 : far > web.across / 2 + 2 && this.t > 3) ? 'free' : null;
    if (isUp) return !isFight && this.snare.of(first.name) === null && (Math.abs(this.offIt(first.at)) > this.deep || first.at.y <= low + MIDDLE + 0.05) ? 'out' : null;
    return this.snare.of(first.name) === null && far > web.across / 2 + 1 && !isFight ? 'out' : null;
  }

  play(): Result {
    const { options: { most = 90, each }, ants } = this;
    let by: Ending | null = null;
    while (by === null) {
      this.step();
      each?.(this);
      by = this.over ?? (this.t >= most ? 'time' : null);
    }
    return { by, seconds: this.since > 0 ? this.since : this.t, out: this.out, clean: this.out < this.silk, came: this.came, silk: this.silk, bite: this.bite, threads: this.threads, bites: ants[0].taken, left: ants.map(({ health, most: all }) => Math.max(0, health / all)), foeLeft: Math.max(0, this.health / this.stats.health), struck: this.struck };
  }
}

/** So many of these, each in a web and with a spider of its own. Those who never got stuck are left out: another walks into it instead. */
export function caught(roles: readonly Role[], many: number, options: CaughtOptions | ((i: number) => CaughtOptions) = {}): Result[] {
  const out: Result[] = [];
  for (let i = 0; out.length < many && i < many * 8; i += 1) {
    const r = new Caught(roles, i, typeof options === 'function' ? options(i) : options).play();
    if (r.by !== 'free') out.push(r);
  }
  return out;
}
