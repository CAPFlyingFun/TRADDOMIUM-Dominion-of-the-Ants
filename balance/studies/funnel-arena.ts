/**
 * SOMEBODY ON A GRASS SPIDER'S SHEET, PLAYED OUT: real funnel webs (`src/game/webs/funnel.ts`), the sheet as something to walk on and what it does to small feet (`webs/sheet.ts`), the snare that tells the spider of every step
 * (`webs/snare.ts`), and the very mind that waits in the funnel (`hunters/mind/FunnelMind.ts`), against ants who have the game's own health, pace, breath and bites. Nothing is reckoned out: whoever is before her fangs when they go in is
 * bitten. `webs-funnel.ts` asks the questions.
 *
 * HOW SOMEBODY GETS ONTO IT: she has climbed a stem that it hangs on and steps onto its rim, and walks across it, as one who hasn't seen what it is. A Flyer comes over it on her wings and flies into the threads over it.
 *
 * WHO PLAYS THEM is what is guessed (`Walks`). Somebody at a phone needs a moment, 0.4 to 0.9 s, until she has understood a sign.
 *
 *   crosses    she walks straight on across it, whatever the spider does
 *   runs       at the spider's first sign she turns for the nearest rim, and runs
 *   sidesteps  at the sign she goes on, and the moment the spider is off she steps out of her line, and then makes for the rim
 *   creeps     she goes across it at a third of her pace: so softly that the spider hardly feels it
 *   freezes    she keeps her eyes on the funnel, keeps still as soon as the spider turns to her, and goes on when that one sits as before
 *   punishes   she sidesteps, and while the spider stands there after her miss she bites her end. Then she makes for the rim
 *   fights     she wants the spider: she stays on the sheet and bites her whenever she is within reach
 *   lands      a Flyer who has flown into the threads over it: she has come down on it, makes for the rim on foot, and is off on her wings the moment they open again
 *   waits      the same, but she keeps still where she has come down until her wings open
 *
 * IN HER JAWS she goes where the spider goes. Let go of in the mouth of the funnel she climbs out of it and makes for the rim, as fast as what the venom has left her of her pace.
 *
 * IT IS OVER when she is off the sheet, on the ground or in the air, or dead. A Flyer who has come over it without touching a thread isn't counted: another one flies there instead.
 *
 * THOSE WHO COME FOR THE SPIDER stay on the sheet. Nobody here goes down the funnel after her, or round to its back door.
 *
 * Pure.
 */
import { world } from '../../src/engine/world/coords';
import { mulberry32 } from '../../src/engine/world/random';
import { ABILITIES, reachOf } from '../../src/game/abilities/table';
import { newBody, type AntBody } from '../../src/game/ants/body';
import { bodyLength, sprintSpeedOf, type AntKindId } from '../../src/game/ants/kinds';
import { MARCH, speedAt } from '../../src/game/ants/paces';
import { spend } from '../../src/game/ants/stamina';
import { biteOf } from '../../src/game/fight/prey';
import { CombinedSurface } from '../../src/game/ground/surface';
import { HUNTERS, SIGNS } from '../../src/game/hunters/acts';
import type { HunterKey, Zone } from '../../src/game/hunters/contract';
import type { Blow, HunterStats, Somebody } from '../../src/game/hunters/mind/contract';
import type { FunnelMind } from '../../src/game/hunters/mind/FunnelMind';
import { mindOf } from '../../src/game/hunters/mind/make';
import { attackOf, countsFor } from '../../src/game/hunters/mind/numbers';
import { startOf, type StageId } from '../../src/game/life/growth';
import { mostOf, numberOf } from '../../src/game/life/stats';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { cross, v3, type Vec3 } from '../../src/game/vec';
import { antBody, type Body } from '../../src/game/webs/bodies';
import type { Web } from '../../src/game/webs/contract';
import { paceOn, SHEET, sheetOf, type Sheet } from '../../src/game/webs/sheet';
import { Snare, type Touch } from '../../src/game/webs/snare';
import { touching } from '../../src/game/webs/touching';
import { statsOf } from '../../src/game/wild/numbers';
import { AT, FLOORS } from '../../tests/game/websSites';
import { placesOf, webFor } from './webs-arena';

export type Walks = 'crosses' | 'runs' | 'sidesteps' | 'creeps' | 'freezes' | 'punishes' | 'fights' | 'lands' | 'waits';

export interface Walker {
  readonly kind: AntKindId;
  readonly stage?: StageId;
  readonly plays: Walks;
}

export interface SheetOptions {
  readonly species?: HunterKey;
  /** 0 full .. 1 starving. Left out: anything from full to 0.9, as with whoever is met in the game. */
  readonly hunger?: number;
  readonly light?: number;
  readonly stats?: HunterStats;
  readonly size?: number;
  /** What if some of the numbers of her mind were others. */
  readonly mind?: Readonly<Record<string, number | readonly [number, number]>>;
  readonly fps?: number;
  /** s, and then it is over whatever has come of it. */
  readonly most?: number;
  /** So many times as likely as in the data she begins with somebody (`Around.temper`). */
  readonly temper?: number;
  readonly each?: (sheet: OnSheet) => void;
}

/** `off`: the first of them is off the sheet, alive. `dead`: she isn't. `won`: the spider is dead. `kept`: she keeps to her funnel and comes for none of them any more. `time`: she is on it still. `free`: she never touched it. */
export type Ending = 'off' | 'dead' | 'won' | 'kept' | 'time' | 'free';

export interface Result {
  readonly by: Ending;
  /** s from when she stepped onto it until it was over. */
  readonly seconds: number;
  /** The spider went for her at all. s until her first sign for her, and until her first bite. Infinity: there was none. */
  readonly came: boolean;
  readonly sign: number;
  readonly bite: number;
  /** Bites she took, and how often she was dragged into the funnel. */
  readonly bites: number;
  readonly dragged: number;
  /** What each of them has left, 0..1, what the spider has, and how often all of them have bitten her. */
  readonly left: readonly number[];
  readonly foeLeft: number;
  readonly struck: number;
}

const S = DEFAULT_SETTINGS, BITE = ABILITIES.bite;
/** How high over her feet the middle of somebody is, of her length (`MIDDLE` in `webs/Dangling.ts`). */
const MIDDLE = 0.2;
/** s until she has understood a sign, from and to. */
const KNOWS = [0.4, 0.9] as const;
/** Of her pace: so softly one creeps. And so much of it is left up the steep way out of the mouth. */
const CREEPS = 0.3, STEEP = 0.6;
/** cm: a Flyer comes over it so high, and so fast, cm/s. */
const OVER = 2.5, FLIES = 18;
/** s: so long the spider has kept away for good. */
const GIVES_UP = 20;

class Ant {
  readonly body: AntBody;
  readonly web: Body;
  readonly most: number;
  readonly length: number;
  readonly jaws: number;
  health: number;
  /** Her feet: x = wx, y = height, z = wz. The way she set out, and whether she is on the sheet, in the mouth of the funnel, in the air or off it. */
  readonly at: Vec3;
  readonly way: Vec3;
  where: 'sheet' | 'mouth' | 'air' | 'off' = 'sheet';
  readonly seen: { -readonly [K in keyof Somebody]: Somebody[K] };
  taken = 0;
  dragged = 0;
  /** s until she can bite again, until she has understood the sign (Infinity: there was none yet), and what the venom does to her. */
  private waits = 0;
  private knows = Infinity;
  private burn = 0;
  private burns = 0;
  private slow = 0;
  private slows = 0;
  /** She has stepped aside once. And how far up out of the mouth she has got, cm. */
  private stepped = false;
  private climbed = 0;
  private wasHeld = false;
  /** s from when her wings open again until she is off on them. */
  private lifts = 0.3;

  constructor(readonly role: Walker, readonly name: string, at: Vec3, way: Vec3, private readonly roll: () => number) {
    const { kind, stage = 'adult', plays } = role;
    this.body = newBody(kind, world(at.x, at.z), at.y);
    this.body.growth = startOf(stage);
    this.length = bodyLength(this.body, S);
    this.web = antBody(this.body, S);
    this.most = this.health = mostOf(this.body, 'health');
    this.jaws = biteOf(this.body);
    this.at = at;
    this.way = way;
    if (plays === 'lands' || plays === 'waits') this.where = 'air';
    this.seen = { name, what: this.where === 'air' ? 'ant-winged' : 'ant', at: world(at.x, at.z), height: at.y, going: v3(), faces: way, length: this.length, counts: countsFor(this.body), flies: this.where === 'air', hangsOn: null, standsOn: null };
  }

  get alive(): boolean { return this.health > 0; }

  isHit({ effects }: Blow, points: number, bite: number): void {
    this.health -= points;
    if (points > 0) this.taken += 1;
    for (const { id, strong, lasts } of effects) {
      if (id === 'venom') { this.burn = strong * bite; this.burns = lasts; }
      if (id === 'slowed') { this.slow = strong; this.slows = lasts; }
    }
  }

  /** Where she goes in this frame. */
  goes(fight: OnSheet, dt: number): void {
    const { sheet, snare, mind } = fight, { at, way, role: { plays }, name } = this, was = v3(at.x, at.y, at.z);
    if (this.burns > 0) { this.health -= this.burn * Math.min(dt, this.burns); this.burns -= dt; }
    this.slows -= dt;
    this.health = Math.min(this.most, this.health + numberOf(this.body.kind, 'heals', this.body.growth) * dt);
    this.waits -= dt;
    this.body.stamina = Math.min(1, this.body.stamina + 0.05 * dt);
    const held = mind.holds === name, signs = mind.after === name && (mind.moved.act === SIGNS[mind.seat.species] || mind.moved.act === 'darts');
    // What she minds: the sign, or, if she keeps her eyes on the funnel, the spider coming up into its mouth for her.
    const turned = mind.after === name || fight.listens;
    if ((plays === 'freezes' ? turned : signs) && this.knows === Infinity) this.knows = KNOWS[0] + (KNOWS[1] - KNOWS[0]) * this.roll();
    else if (plays === 'freezes' && !turned) this.knows = Infinity;
    else if (this.knows !== Infinity && this.knows > 0) this.knows -= dt;
    let wants = 0, x = way.x, z = way.z;
    if (held) {
      // In her jaws she goes where they go.
      const { at: { wx, wz }, height, forward, size } = mind.moved, off = fight.jaws * size;
      at.x = wx + forward.x * off;
      at.y = height + forward.y * off;
      at.z = wz + forward.z * off;
      if (!this.wasHeld) this.dragged += 1;
      this.where = sheet.topAt(at.x, at.z) === null ? 'mouth' : 'sheet';
      this.climbed = 0;
    } else if (this.where === 'air') {
      // On her wings over it, until its threads fold them. Then down.
      if (snare.trips(name)) at.y = Math.max((sheet.topAt(at.x, at.z) ?? fight.low), at.y - 60 * dt);
      else { at.x += way.x * FLIES * dt; at.z += way.z * FLIES * dt; }
      const top = sheet.topAt(at.x, at.z);
      if (snare.trips(name) && top !== null && at.y <= top + 1e-6) { this.where = 'sheet'; this.seen.flies = false; this.seen.what = 'ant'; this.knows = 0; }
      else if (top === null && Math.hypot(at.x - AT.x, at.z - AT.z) > sheet.web.across) this.where = 'off';
    } else if (this.where === 'mouth') {
      // Up and out of it, toward where the sheet begins.
      const pace = this.pace(1) * STEEP * dt, { lip } = sheet, far = Math.hypot(lip.x - at.x, lip.y - at.y, lip.z - at.z);
      wants = 1;
      this.climbed += pace;
      if (far <= pace) { at.x = lip.x; at.y = lip.y; at.z = lip.z; this.where = 'sheet'; }
      else { at.x += ((lip.x - at.x) / far) * pace; at.y += ((lip.y - at.y) / far) * pace; at.z += ((lip.z - at.z) / far) * pace; }
    } else if (this.where === 'sheet') {
      const knows = this.knows <= 0, bitten = this.taken > 0;
      wants = plays === 'creeps' && !bitten ? CREEPS : 1;
      let runs = false;
      if (plays === 'lands' || plays === 'waits') {
        // Off on her wings the moment they open, once she has seen that they do.
        if (!snare.trips(name) && !bitten && (this.lifts -= dt) <= 0) { this.where = 'off'; return; }
        [x, z] = fight.toRim(at);
        runs = true;
        if (plays === 'waits' && !bitten) wants = 0;
      } else if (plays === 'fights') {
        const { at: { wx, wz } } = mind.moved, far = Math.hypot(wx - at.x, wz - at.z) || 1;
        x = (wx - at.x) / far;
        z = (wz - at.z) / far;
        wants = far > 0.5 * this.length + 0.6 * mind.long ? 1 : 0;
        // Never into the hole.
        if (sheet.topAt(at.x + x * 0.3, at.z + z * 0.3) === null) wants = 0;
      } else if (bitten || (knows && plays === 'runs')) {
        [x, z] = fight.toRim(at);
        runs = true;
      } else if (knows && (plays === 'sidesteps' || plays === 'punishes')) {
        const rushes = mind.moved.act === 'darts', { forward: f, at: { wx, wz } } = mind.moved;
        if (rushes && !this.stepped) {
          // Square to her line, to whichever side she is on already.
          const side = (at.x - wx) * f.z - (at.z - wz) * f.x >= 0 ? 1 : -1;
          x = f.z * side;
          z = -f.x * side;
          runs = true;
          if (mind.moved.since > 0.3) this.stepped = true;
        } else if (this.stepped || mind.after !== name) {
          const open = mind.moved.act === 'stands' && mind.after === null && plays === 'punishes';
          if (open && this.bitesHer(fight)) return;
          if (open && this.health > 0.4 * this.most) {
            // Round to her end.
            const end = v3(wx - f.x * 0.5 * mind.long, 0, wz - f.z * 0.5 * mind.long), far = Math.hypot(end.x - at.x, end.z - at.z) || 1;
            x = (end.x - at.x) / far;
            z = (end.z - at.z) / far;
            wants = far > 0.3 ? 1 : 0;
          } else [x, z] = fight.toRim(at);
          runs = true;
        }
      } else if (plays === 'freezes' && !bitten && knows) wants = 0;
      const pace = wants * this.pace(runs ? 2 : 1) * dt, nx = at.x + x * pace, nz = at.z + z * pace, top = sheet.topAt(nx, nz);
      if (top !== null) { at.x = nx; at.y = top; at.z = nz; }
      else if (Math.hypot(nx - sheet.mouth.x, nz - sheet.mouth.z) < 2.4 * sheet.wide[0]) {
        // Round the mouth of the funnel, not into it.
        const side = (nx - sheet.mouth.x) * z - (nz - sheet.mouth.z) * x >= 0 ? 1 : -1, sx = at.x + z * side * pace, sz = at.z - x * side * pace, round = sheet.topAt(sx, sz);
        if (round !== null) { at.x = sx; at.y = round; at.z = sz; }
      } else if (wants > 0) {
        // Over its rim, and down.
        at.x = nx;
        at.z = nz;
        this.where = 'off';
      }
    }
    this.wasHeld = held;
    const { seen, length } = this;
    seen.going.x = (at.x - was.x) / dt;
    seen.going.y = (at.y - was.y) / dt;
    seen.going.z = (at.z - was.z) / dt;
    seen.at = world(at.x, at.z);
    seen.height = at.y;
    if (this.where === 'off' || held) return;
    const middle = v3(at.x, at.y + MIDDLE * length, at.z);
    snare.meets(name, this.web, { at: middle, touching: fight.touches(middle, this.web.round), wants, stands: this.where !== 'air', flies: this.where === 'air' }, dt);
  }

  /** cm/s over the sheet: her own pace, what the sheet leaves her of it, and what the venom does. `gear`: 1 as she walks, 2 as fast as she can. */
  private pace(gear: 1 | 2): number {
    return (gear === 2 ? sprintSpeedOf(this.body, S) : speedAt(this.body, MARCH, S)) * paceOn(this.web) * (this.slows > 0 ? 1 - this.slow : 1);
  }

  /** What she does besides. */
  does(fight: OnSheet): void {
    if (this.where !== 'sheet' && this.where !== 'mouth') return;
    if (this.role.plays === 'fights' && fight.mind.holds !== this.name) this.bitesHer(fight);
  }

  /** Her jaws shut on whatever of the spider is nearest, if that is within reach. */
  private bitesHer(fight: OnSheet): boolean {
    const { mind } = fight, { at: { wx, wz }, height, up, forward, size, species } = mind.moved, { at, body, length } = this;
    if (mind.isDead || this.waits > 0 || body.stamina < (BITE.needs ?? 0)) return false;
    const reach = reachOf('bite', length) + 0.4 * length, dx = at.x - wx, dy = at.y + MIDDLE * length - height, dz = at.z - wz, left = cross(v3(), up, forward), { laid, zones } = placesOf(species);
    const x = (dx * left.x + dy * left.y + dz * left.z) / size, y = (dx * up.x + dy * up.y + dz * up.z) / size, z = (dx * forward.x + dy * forward.y + dz * forward.z) / size;
    let best = -1, least = reach;
    for (let i = 0, o = 0; i < zones.length; i += 1, o += 4) {
      const gap = (Math.hypot(laid[o] - x, laid[o + 1] - y, laid[o + 2] - z) - laid[o + 3]) * size, counts = zones[i] === 'weak' && gap < reach ? gap - reach : gap;
      if (counts < least) { least = counts; best = i; }
    }
    if (best < 0) return false;
    this.waits = BITE.cooldown ?? 0;
    spend(body, BITE.stamina ?? 0);
    fight.isBitten(this, zones[best], this.jaws);
    return true;
  }
}

export class OnSheet {
  readonly web: Web;
  readonly sheet: Sheet;
  readonly snare: Snare;
  readonly mind: FunnelMind;
  readonly ants: readonly Ant[];
  readonly stats: HunterStats;
  /** How far ahead of her middle her fangs are, cm at her mean size. */
  readonly jaws: number;
  readonly low = FLOORS.funnel;
  health: number;
  t = 0;
  sign = Infinity;
  bite = Infinity;
  struck = 0;
  came = false;
  /** She has come up into the mouth and listens. */
  listens = false;
  private fled = 0;
  private touched = false;
  private readonly dt: number;
  private readonly here: Somebody[] = [];
  private readonly found: Touch[] = [];
  private readonly ground = new CombinedSurface({ heightAt: () => this.low }, { solidsNear: () => [] });

  constructor(roles: readonly Walker[], seed: number, private readonly options: SheetOptions = {}) {
    const { species = 'grass-spider', size = 1, fps = 30 } = options, roll = mulberry32(seed * 2_654_435 + 23), has = statsOf({ species, level: 1, size, wild: {} });
    this.web = webFor('funnel', seed);
    this.sheet = sheetOf(this.web) as Sheet;
    this.dt = 1 / fps;
    this.stats = options.stats ?? { health: has.health ?? 1, stamina: has.stamina ?? 1, bite: has.bite ?? 1 };
    this.health = this.stats.health;
    const name = `i:${species}:${seed}.0.0`, at = world(AT.x, AT.z);
    this.snare = new Snare(name, this.web);
    this.mind = mindOf({ name, species, size, at, stats: this.stats, lodge: this.snare, now: { at, hunger: options.hunger ?? 0.9 * roll() } }) as unknown as FunnelMind;
    if (options.mind !== undefined) Object.assign(this.mind, { n: { ...(this.mind as unknown as { n: object }).n, ...options.mind } });
    this.jaws = (this.mind as unknown as { n: { jaws: number } }).n.jaws;
    // Onto its rim somewhere, and across it, past its middle on one side or the other: but not from right behind the funnel, where no stem stands that she could have come up.
    const { sheet } = this, wide = this.web.across / 2;
    this.ants = roles.map((role, i) => {
      for (let n = 0; ; n += 1) {
        const a = roll() * Math.PI * 2, aside = (roll() - 0.5) * 0.6 * wide, way = v3(-Math.cos(a), 0, -Math.sin(a));
        let r = wide * 1.3;
        while (r > 0 && sheet.topAt(AT.x + Math.cos(a) * r - way.z * aside, AT.z + Math.sin(a) * r + way.x * aside) === null) r -= 0.2;
        const x = AT.x + Math.cos(a) * (r - 0.3 - 0.8 * i) - way.z * aside, z = AT.z + Math.sin(a) * (r - 0.3 - 0.8 * i) + way.x * aside, top = sheet.topAt(x, z);
        if (top === null || (Math.hypot(x - sheet.mouth.x, z - sheet.mouth.z) < 5 && n < 40)) continue;
        return new Ant(role, `a${i + 1}`, role.plays === 'lands' || role.plays === 'waits' ? v3(x - way.x * 4, this.overAt(x, z) + OVER, z - way.z * 4) : v3(x, top, z), way, roll);
      }
    });
    // She has been sitting there for a while.
    for (let i = 0; i < 20; i += 1) this.mind.step(0.1, 1, { all: [], light: options.light ?? 1, ground: this.ground, temper: options.temper ?? 1 });
  }

  /** As high as the middle of the sheet is, for one who comes over it. */
  private overAt(_x: number, _z: number): number {
    return this.sheet.web.at.y;
  }

  touches(at: Vec3, round: number): Touch[] {
    return touching(this.web, this.snare.isTorn, { at, round }, this.found);
  }

  /** The way to the nearest rim from there, one long: the nearest spot past which there is no sheet, and not the mouth of the funnel. */
  toRim({ x, z }: Vec3): [number, number] {
    const { sheet } = this;
    let best: [number, number] = [x - AT.x, z - AT.z], least = Infinity;
    for (let k = 0; k < 24; k += 1) {
      const a = (k / 24) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      for (let far = 0.4; far < least; far += 0.4) {
        if (sheet.topAt(x + c * far, z + s * far) !== null) continue;
        if (Math.hypot(x + c * far - sheet.mouth.x, z + s * far - sheet.mouth.z) > 2.6 * sheet.wide[0]) { least = far; best = [c, s]; }
        break;
      }
    }
    const long = Math.hypot(best[0], best[1]) || 1;
    return [best[0] / long, best[1] / long];
  }

  isBitten({ name }: Ant, zone: Zone, points: number): void {
    const { species, stats } = this.mind.seat, does = points * HUNTERS[species].zones[zone];
    this.health -= does;
    this.struck += 1;
    this.mind.bitten(name, zone, does / stats.health);
    if (this.health <= 0) this.mind.dies();
  }

  step(): void {
    const { snare, mind, ants, here, dt, stats, options } = this, first = ants[0];
    this.t += dt;
    snare.begins(dt);
    for (const a of ants) if (a.alive && a.where !== 'off') a.goes(this, dt);
    for (const a of ants) if (a.alive) a.does(this);
    snare.ends();
    here.length = 0;
    for (const { alive, seen, where } of ants) if (alive && where !== 'off') here.push(seen);
    mind.step(dt, Math.max(0, this.health) / stats.health, { all: here, light: options.light ?? 1, ground: this.ground, temper: options.temper ?? 1 });
    if (mind.after === first.name) {
      this.came = true;
      if (mind.moved.act === SIGNS[mind.seat.species]) this.sign = Math.min(this.sign, this.t);
    }
    this.listens = mind.tells.doing === 'about' || mind.after !== null;
    this.fled = mind.after === null ? this.fled + dt : 0;
    if (first.where === 'sheet' || first.where === 'mouth') this.touched = true;
    for (const blow of mind.blows) {
      const a = ants.find(({ name }) => name === blow.on);
      if (a === undefined || !a.alive) continue;
      if (a === first && blow.attack === 'bite') this.bite = Math.min(this.bite, this.t);
      a.isHit(blow, attackOf(mind.seat.species, blow.attack).times * stats.bite, stats.bite);
    }
  }

  /** What has come of it, or null: it goes on. */
  get over(): Ending | null {
    const { ants, mind } = this, first = ants[0], isFight = ants.some(({ role: { plays } }) => plays === 'fights');
    if (this.health <= 0) return 'won';
    if (isFight && this.fled > GIVES_UP) return 'kept';
    if (isFight ? ants.every((a) => !a.alive) : !first.alive) return 'dead';
    if (isFight) return mind.isDead ? 'won' : null;
    return first.where === 'off' ? (this.touched ? 'off' : 'free') : null;
  }

  play(): Result {
    const { options: { most = 60, each }, ants } = this;
    let by: Ending | null = null;
    while (by === null) {
      this.step();
      each?.(this);
      by = this.over ?? (this.t >= most ? 'time' : null);
    }
    return { by, seconds: this.t, came: this.came, sign: this.sign, bite: this.bite, bites: ants[0].taken, dragged: ants[0].dragged, left: ants.map(({ health, most: all }) => Math.max(0, health / all)), foeLeft: Math.max(0, this.health / this.stats.health), struck: this.struck };
  }
}

/** So many of these, each on a sheet and with a spider of its own. */
export function onSheet(roles: readonly Walker[], many: number, options: SheetOptions | ((i: number) => SheetOptions) = {}): Result[] {
  const out: Result[] = [];
  for (let i = 0; out.length < many && i < many * 12; i += 1) {
    const r = new OnSheet(roles, i, typeof options === 'function' ? options(i) : options).play();
    if (r.by !== 'free') out.push(r);
  }
  return out;
}

export { SHEET };
