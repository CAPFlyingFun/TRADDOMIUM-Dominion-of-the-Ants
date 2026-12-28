/**
 * ONE BATTLE ON PAPER, a tenth of a second at a time: two sides, any number on each, on a line. No island, no page and no clock, and all the chance in it comes from one seed.
 *
 * WHO DOES WHAT: each goes for the nearest foe there is room at, runs until it is in reach, and then does the first of its attacks that is ready and that it has the breath
 * for. Whoever has little left may turn and run (`leaves`). What happens in one step happens at once for everybody, so two can bring each other down.
 *
 * WHAT IS THE GAME'S: the numbers in the sheets, that standing gives back breath, that the earthworm throws off, then digs, and that guardians leave when they are hurt.
 * WHAT IS HYPOTHETICAL, because the game has no fight between two ants: everything else. See `balance/README.md`.
 *
 * Pure.
 */
import { breathAt } from '../../src/game/ants/stamina';
import { PREY } from '../../src/game/fight/prey';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { GUESS, WORKBOOK, type EffectKey, type Zone } from './master';
import type { Rng } from './rng';
import type { Attack, Sheet } from './sheet';

export interface Rules {
  /** Do attacks count for more on some parts (`multipliers`), and do parts get hurt themselves (`injuries`)? */
  readonly multipliers: boolean;
  readonly injuries: boolean;
  /** Bleeding, venom, fire and the like. */
  readonly effects: boolean;
  readonly torpor: boolean;
  /** Whoever is knocked out is out of it (`ends`), or wakes and fights on (`wakes`): a player after `playerAsleepMost` s at the latest, and then nothing makes her drowsy for `playerImmune` s. */
  readonly asleep: 'ends' | 'wakes';
  readonly asleepMost: number;
  readonly immune: number;
  /** Each time she is knocked out within one battle her sleep is this many times as long as the last, and her torpor takes this many times as much. 1: as the first time. */
  readonly again: number;
  /** Does torpor go through armor and weight as health does? Is somebody without breath easier to knock out: how many times as much at none left. */
  readonly torporArmored: boolean;
  readonly torporTired: number;
  /** Does it fade while more is still coming on? */
  readonly fadesUnder: boolean;
  /** Drowsy (from `drowsy` of the workbook's rules on) she waits so many times as long between attacks. The workbook has the mark and doesn't say what it does. */
  readonly drowsySlows: number;
  /** A sleeper wakes once she has lost this share of all her health since she fell asleep. 1: nothing wakes her. */
  readonly wakesBy: number;
  /** How many stacks of slow torpor and of an effect count: for all who attack her together, as the workbook has it, or for each of them. */
  readonly stacksPer: 'victim' | 'attacker';
  /** So many attackers at one player do all they can, and each one more this share of the one before. 1: no such rule. */
  readonly crowdFrom: number;
  readonly crowdTimes: number;
  /** Share of attacks in reach that land. */
  readonly hits: number;
  readonly most: number;
}

export const RULES: Rules = Object.freeze({
  multipliers: true, injuries: false, effects: true, torpor: true, asleep: 'ends', asleepMost: WORKBOOK.rules.playerAsleepMost, immune: WORKBOOK.rules.playerImmune, again: 1, torporArmored: false, torporTired: 1, fadesUnder: true, drowsySlows: 1, wakesBy: 1, stacksPer: 'victim',
  crowdFrom: 99, crowdTimes: 1, hits: GUESS.hits.base, most: 300,
} satisfies Rules);

/** One who fights. `leaves`: at so much of her health she turns and runs. `aims`: at that part. `late`: she comes so many seconds later. `spares`: she stops when a foe lies senseless, and is out to knock out. */
export interface Fighter {
  readonly sheet: Sheet;
  readonly leaves?: number;
  readonly aims?: Zone;
  readonly late?: number;
  readonly spares?: boolean;
  /** What she has as it begins, 0..1. */
  readonly health?: number;
  readonly stamina?: number;
  /** One who only stands by: she counts for neither side's end. */
  readonly guards?: boolean;
  /** She goes past those who guard for the one they guard. */
  readonly hunts?: boolean;
}

export interface SideResult {
  /** Those left who can still fight, shares of all the health and stamina its living have left (0 for the dead), and points. */
  readonly standing: number;
  readonly dead: number;
  readonly asleep: number;
  readonly fled: number;
  readonly health: number;
  readonly stamina: number;
  readonly dealt: number;
  readonly byEffects: number;
  readonly attacks: number;
  readonly hits: number;
  readonly torporMost: number;
  /** When the first of them was knocked out, s, and what she had left of her health then. Null: nobody was. */
  readonly firstAsleep: number | null;
  readonly healthAsleep: number | null;
  /** All the seconds any of them lay senseless, and how often. */
  readonly secondsAsleep: number;
  readonly timesAsleep: number;
  /** How many of them died while they lay senseless. */
  readonly diedAsleep: number;
  readonly hurt: number;
  readonly crippled: number;
}
export interface Result {
  /** 0 or 1: that side. Null: nobody, both fell at once or it went on too long. */
  readonly won: 0 | 1 | null;
  readonly by: 'death' | 'knockout' | 'flight' | 'time' | 'both';
  readonly seconds: number;
  readonly sides: readonly [SideResult, SideResult];
}

const DT = 0.1, NEUTRAL = DEFAULT_SETTINGS.staminaNeutral / 100, SECOND_WIND = 0.25;
const ZONES: readonly Zone[] = ['body', 'head', 'abdomen', 'limbs', 'wings', 'tail'];
const PER_SECOND = new Set<EffectKey>(['bleed', 'venom', 'poison', 'burn']);
const CAPS = WORKBOOK.effects as unknown as Readonly<Record<string, { readonly stacks: number }>>;
const HURT = GUESS.injuries;

interface Stack { until: number; readonly potency: number; readonly by: One }
interface Drowse { until: number; readonly rate: number; readonly by: One; readonly cap: number }

class One {
  readonly s: Sheet;
  x = 0;
  hp: number;
  breath: number;
  spent = false;
  dead = false;
  fled = false;
  leaving = false;
  leftAt = -1;
  asleep = false;
  sleptAt = 0;
  sleptWith = 0;
  immuneUntil = -1;
  naps = 0;
  torpor = 0;
  dazedUntil = -1;
  next: number[];
  free = 0;
  readonly effects = new Map<EffectKey, Stack[]>();
  drowses: Drowse[] = [];
  readonly wounds: Record<Zone, number> = { body: 0, head: 0, abdomen: 0, limbs: 0, wings: 0, tail: 0 };
  readonly zones: readonly Zone[];
  readonly shares: readonly number[];
  target: One | null = null;
  // Told at the end.
  dealt = 0; byEffects = 0; attacks = 0; landed = 0; torporMost = 0; firstAsleep = -1; healthAsleep = 0; secondsAsleep = 0; timesAsleep = 0;
  /** What this step does to her. */
  hurts = 0; dazes = 0;
  // A worm.
  until = 0; digs = 0; unhurt = 99;

  constructor(readonly f: Fighter, readonly side: 0 | 1, rng: Rng) {
    this.s = f.sheet;
    this.hp = this.s.health * (f.health ?? 1);
    this.breath = this.s.stamina * (f.stamina ?? 1);
    this.next = this.s.attacks.map(() => (f.late ?? 0) + rng() * GUESS.reaction.most);
    this.zones = ZONES.filter((z) => this.s.zones[z] !== undefined);
    const all = this.zones.reduce((sum, z) => sum + (GUESS.parts[z] as number), 0);
    this.shares = this.zones.map((z) => (GUESS.parts[z] as number) / all);
    if (this.s.nature === 'worm') {
      const { thrashes } = PREY.earthworm;
      this.until = thrashes[0] + (thrashes[1] - thrashes[0]) * rng();
    }
  }
  get up(): boolean { return !this.dead && !this.fled && !this.asleep; }
  get here(): boolean { return !this.dead && !this.fled; }
  /** 0 whole, 1 hurt, 2 crippled. */
  state(z: Zone): 0 | 1 | 2 {
    const holds = HURT.holds[z] * this.s.health, w = this.wounds[z];
    return w >= holds ? 2 : w >= holds / 2 ? 1 : 0;
  }
}

const worse = (state: 0 | 1 | 2, by: readonly number[]): number => (state === 0 ? 1 : by[state - 1]);

export function battle(a: readonly Fighter[], b: readonly Fighter[], rng: Rng, over: Partial<Rules> = {}): Result {
  const rules: Rules = { ...RULES, ...over }, gap = GUESS.start.gap + (rng() - 0.5) * GUESS.start.chance;
  const place = (fs: readonly Fighter[], side: 0 | 1): One[] => fs.map((f, i) => {
    const one = new One(f, side, rng);
    one.x = (side === 0 ? -1 : 1) * (gap / 2 + i * f.sheet.length * 0.4);
    return one;
  });
  // Whoever moves first has a hair's breadth less breath left when they meet, so that goes by lot.
  const sides = [place(a, 0), place(b, 1)] as const, all = rng() < 0.5 ? [...sides[0], ...sides[1]] : [...sides[1], ...sides[0]];
  let t = 0, end: Pick<Result, 'won' | 'by'> | null = null;

  const slowed = (o: One): number => {
    let times = 1;
    if (rules.effects) for (const kind of ['injury', 'web', 'fear'] as const) {
      const on = o.effects.get(kind);
      if (on !== undefined && on.length > 0) times *= 1 - Math.min(0.8, Math.max(...on.map((e) => e.potency)));
    }
    return rules.injuries ? times * worse(o.state('limbs'), HURT.limbs.speed) : times;
  };
  const armorOf = (o: One): number => o.s.armor * (rules.injuries ? worse(o.state('body'), HURT.body.armor) : 1);
  const flies = (o: One): boolean => o.s.flight > 0 && o.breath > 0.1 * o.s.stamina && !(rules.injuries && o.state('wings') === 2);

  const put = (list: Stack[], stack: Stack, cap: number): void => {
    const mine = rules.stacksPer === 'victim' ? list : list.filter((e) => e.by === stack.by);
    if (mine.length < cap) { list.push(stack); return; }
    // The one that would be over soonest begins again.
    let first = mine[0];
    for (const e of mine) if (e.until < first.until) first = e;
    list[list.indexOf(first)] = stack;
  };

  const strike = (o: One, at: One, attack: Attack, crowd: number): void => {
    o.attacks += 1;
    const { hits } = rules, quicker = (o.s.speed - at.s.speed) / Math.max(o.s.speed, at.s.speed, 0.01);
    const chance = at.asleep ? 1 : hits >= 1 ? 1 : Math.min(1, Math.max(0.1, hits + GUESS.hits.speed * quicker - (rules.injuries && o.state('head') > 0 ? HURT.head.hits[o.state('head') - 1] : 0)));
    if (rng() >= chance) return;
    o.landed += 1;
    let zone: Zone = 'body';
    const { aims } = o.f;
    if (aims !== undefined && at.s.zones[aims] !== undefined && rng() < GUESS.parts.aimed) zone = aims;
    else {
      let r = rng();
      for (let i = 0; i < at.zones.length; i++) { zone = at.zones[i]; r -= at.shares[i]; if (r < 0) break; }
    }
    const weight = o.s.weight === null || at.s.weight === null ? 1 : Math.min(WORKBOOK.weight.most, Math.max(WORKBOOK.weight.least, Math.sqrt(o.s.weight / at.s.weight)));
    const jaws = rules.injuries && !attack.sting ? worse(o.state('head'), HURT.head.attack) : 1, sting = rules.injuries && attack.sting ? worse(o.state('abdomen'), HURT.abdomen.sting) : 1;
    const points = attack.hit * weight * (1 - armorOf(at)) * (rules.multipliers ? (at.s.zones[zone] ?? 1) : 1) * at.s.taken.damage * jaws * sting * crowd;
    at.hurts += points;
    at.unhurt = 0;
    o.dealt += points;
    if (rules.injuries) at.wounds[zone] += points;
    at.breath = Math.max(0, at.breath - attack.saps * at.s.stamina * crowd);
    if (rules.effects) for (const { effect, potency, seconds } of attack.effects) {
      const list = at.effects.get(effect) ?? [];
      at.effects.set(effect, list);
      const taken = effect === 'fatigue' || effect === 'fear' ? 1 : at.s.taken[effect];
      if (taken > 0) put(list, { until: t + seconds, potency: potency * taken * (PER_SECOND.has(effect) ? sting * crowd : 1), by: o }, CAPS[effect].stacks);
    }
    if (!rules.torpor || at.s.torpor === null || t < at.immuneUntil) return;
    const { atOnce, slowly, seconds, stacks } = attack.torpor;
    if (atOnce <= 0 && slowly <= 0) return;
    const tired = 1 + (rules.torporTired - 1) * (1 - at.breath / at.s.stamina), through = rules.torporArmored ? weight * (1 - armorOf(at)) : 1, much = at.s.taken.torpor * tired * through * sting * crowd * rules.again ** at.naps;
    at.dazes += atOnce * much;
    if (slowly > 0) {
      const mine = rules.stacksPer === 'victim' ? at.drowses : at.drowses.filter((d) => d.by === o), stack = { until: t + seconds, rate: (slowly * much) / seconds, by: o, cap: stacks };
      if (mine.length < stacks) at.drowses.push(stack);
      else {
        let first = mine[0];
        for (const d of mine) if (d.until < first.until) first = d;
        at.drowses[at.drowses.indexOf(first)] = stack;
      }
    }
  };

  const touch = (o: One, at: One): number => Math.abs(o.x - at.x) - (o.s.length + at.s.length) / 2;

  while (end === null) {
    t += DT;
    // ---- What goes on by itself
    for (const o of all) {
      if (!o.here) continue;
      let drains = 0;
      if (rules.effects) for (const [kind, list] of o.effects) {
        if (list.length === 0) continue;
        let n = 0;
        for (const e of list) if (e.until > t) list[n++] = e;
        list.length = n;
        for (const e of list) {
          if (PER_SECOND.has(kind)) { o.hurts += e.potency * DT; e.by.dealt += e.potency * DT; e.by.byEffects += e.potency * DT; o.unhurt = 0; }
          else if (kind === 'fatigue' || kind === 'shock') drains += e.potency * o.s.stamina * DT;
        }
      }
      o.breath = Math.max(0, o.breath - drains);
      if (rules.torpor && o.s.torpor !== null) {
        const { most, fadesAwake, fadesAsleep } = o.s.torpor;
        let up = 0, n = 0;
        for (const d of o.drowses) if (d.until > t) o.drowses[n++] = d;
        o.drowses.length = n;
        for (const d of o.drowses) up += d.rate * DT;
        // First what comes and goes, and then no more than there can be: the other way about, what only comes on slowly would never get there.
        const fades = rules.fadesUnder || o.drowses.length === 0 ? most * (o.asleep ? fadesAsleep : fadesAwake) * DT : 0;
        o.torpor = Math.min(most, Math.max(0, o.torpor + (t >= o.immuneUntil ? up : 0) - fades));
      }
      o.unhurt += DT;
      o.hp = Math.min(o.s.health, o.hp + (o.s.nature === 'worm' && o.unhurt < 3 ? 0 : o.s.heals * DT));
      if (o.asleep) {
        o.secondsAsleep += DT;
        const nap = rules.asleepMost * rules.again ** (o.naps - 1);
        if (o.torpor <= 0 || (o.s.rank === 'player' && t - o.sleptAt >= nap) || (rules.wakesBy < 1 && o.sleptWith - o.hp >= rules.wakesBy * o.s.health)) { o.asleep = false; o.torpor = 0; o.drowses = []; o.immuneUntil = o.s.rank === 'player' ? t + rules.immune : -1; }
      }
    }
    // ---- Whom each goes for
    const crowds = new Map<One, number>();
    for (const o of all) {
      o.target = null;
      if (!o.up || (o.f.late ?? 0) > t) continue;
      let best: One | null = null, near = Infinity;
      for (const foe of sides[1 - o.side]) {
        if (!foe.here || (foe.asleep && (o.f.spares === true || rules.asleep === 'ends'))) continue;
        const room = Math.max(2, Math.floor((2 * foe.s.length + Math.PI * o.s.length) / (0.6 * o.s.length)));
        if ((crowds.get(foe) ?? 0) >= room) continue;
        const far = touch(o, foe) + (foe.leaving ? 20 : 0) + (o.f.hunts === true && foe.f.guards === true ? 1000 : 0);
        if (far < near) { near = far; best = foe; }
      }
      o.target = best;
      if (best !== null) crowds.set(best, (crowds.get(best) ?? 0) + 1);
    }
    // ---- What each does
    const nth = new Map<One, number>();
    for (const o of all) {
      if (!o.up) continue;
      const { s, target, f } = o, share = o.hp / s.health;
      if (s.nature === 'worm') { worm(o); continue; }
      if (!o.leaving && (s.nature === 'flees' ? target !== null || o.unhurt < 1 : f.leaves !== undefined && share <= f.leaves)) { o.leaving = true; o.leftAt = t; }
      let going = 0;
      if (o.leaving) {
        const chased = sides[1 - o.side].filter((foe) => foe.up && !foe.leaving), wings = flies(o) && t - o.leftAt >= GUESS.escape.takeOff;
        going = 1;
        const top = wings ? s.flight : s.speed * slowed(o) * (o.spent ? NEUTRAL * 0.75 : 1);
        o.x += (o.side === 0 ? -1 : 1) * top * DT;
        if (chased.every((foe) => touch(o, foe) > GUESS.escape.far)) o.fled = true;
      } else if (target !== null && t >= o.dazedUntil) {
        // She goes first and bites then, or she would never catch what runs. Whoever can only bite goes right up to it; one with something for afar stands off no farther than her jaws reach.
        const reach = s.attacks.reduce((most, x) => Math.max(most, x.reach), 0), jaws = Math.max(GUESS.reach.least, GUESS.reach.lengths * s.length), wants = Math.min(reach, jaws) * 0.6, gone = touch(o, target);
        if (gone > wants) {
          const top = s.speed * slowed(o) * (o.spent ? NEUTRAL * 0.75 : 1), step = Math.min(top * DT, gone - wants);
          o.x += Math.sign(target.x - o.x) * step;
          going = Math.min(1, step / (s.speed * DT));
        }
        const far = touch(o, target);
        // Which of those at her she is, whether she strikes just now or not.
        const n = far <= reach ? (nth.get(target) ?? 0) : 0;
        if (far <= reach) nth.set(target, n + 1);
        const ready = s.attacks.findIndex((x, i) => o.next[i] <= t && far <= x.reach && o.breath >= x.needs && !(s.winded && o.spent));
        if (ready >= 0 && o.free <= t) {
          const x = s.attacks[ready], slow = o.s.torpor !== null && o.torpor >= WORKBOOK.rules.drowsy * o.s.torpor.most ? rules.drowsySlows : 1;
          const crowd = target.s.rank === 'player' && n >= rules.crowdFrom ? rules.crowdTimes ** (n - rules.crowdFrom + 1) : 1;
          strike(o, target, x, crowd);
          o.next[ready] = t + x.cooldown * slow + rng() * GUESS.reaction.most;
          o.free = t + (s.attacks.length > 1 ? GUESS.between.seconds : 0);
          o.breath = Math.max(0, o.breath - x.costs);
        }
      }
      const breath = breathAt(going, NEUTRAL), weary = rules.injuries ? worse(o.state('abdomen'), HURT.abdomen.recovers) : 1;
      o.breath = Math.min(s.stamina, Math.max(0, o.breath + (breath > 0 ? breath * s.recovers * weary : breath * s.runs) * DT));
      if (o.breath <= 0) o.spent = true;
      else if (o.breath >= SECOND_WIND * s.stamina) o.spent = false;
    }
    // ---- What came of it
    for (const o of all) {
      if (!o.here) continue;
      o.hp -= o.hurts;
      if (o.dazes > 0 && o.s.torpor !== null) o.torpor = Math.min(o.s.torpor.most, o.torpor + o.dazes);
      if (o.s.nature === 'worm' && o.hurts > 0 && o.digs === 0) o.until = Math.min(PREY.earthworm.most, o.until + PREY.earthworm.more);
      o.hurts = 0;
      o.dazes = 0;
      o.torporMost = Math.max(o.torporMost, o.torpor);
      if (o.hp <= 1e-9) { o.hp = 0; o.dead = true; continue; }
      if (rules.torpor && o.s.torpor !== null && !o.asleep && o.torpor >= o.s.torpor.most - 1e-9) {
        o.asleep = true; o.sleptAt = t; o.sleptWith = o.hp; o.naps += 1; o.timesAsleep += 1;
        if (o.firstAsleep < 0) { o.firstAsleep = t; o.healthAsleep = o.hp / o.s.health; }
      }
    }
    end = over_();
  }

  function worm(o: One): void {
    const foes = sides[1 - o.side].filter((foe) => foe.up);
    if (o.digs === 0) {
      const near = foes.filter((foe) => touch(o, foe) < 0.6 + foe.s.length);
      if (near.length === 0 && o.unhurt > 60) return;
      if (o.unhurt < 90) o.until -= DT;
      // The game's worm throws off whoever stands on it; the workbook's hurts them as well.
      const x = o.s.attacks[0];
      if (x !== undefined && near.length > 0 && o.next[0] <= t && o.breath >= x.needs) {
        for (const foe of near) if (rng() < 0.5) { strike(o, foe, x, 1); foe.dazedUntil = t + 0.8; }
        o.next[0] = t + x.cooldown;
        o.breath -= x.costs;
      } else if (x === undefined && rng() < 0.35 * DT) for (const foe of near) if (rng() < 0.5) { foe.dazedUntil = t + 0.8; foe.x += Math.sign(foe.x - o.x || 1) * 1.5; }
      if (o.until <= 0 && o.unhurt < 90) o.digs = t;
      return;
    }
    o.x += (o.side === 0 ? -1 : 1) * o.s.speed * DT;
    // At the end of its tunnel, and nobody at it any more.
    if (o.unhurt > PREY.earthworm.calms && foes.every((foe) => touch(o, foe) > 5)) o.fled = true;
  }

  function over_(): Pick<Result, 'won' | 'by'> | null {
    const out = ([0, 1] as const).map((i) => sides[i].filter((o) => !(o.f.guards === true)).every((o) => o.dead || o.fled || (o.asleep && rules.asleep === 'ends')));
    if (out[0] && out[1]) return { won: null, by: 'both' };
    for (const i of [0, 1] as const) if (out[i]) {
      const main = sides[i].filter((o) => o.f.guards !== true);
      return { won: (1 - i) as 0 | 1, by: main.some((o) => o.asleep) && !main.every((o) => o.dead) ? 'knockout' : main.every((o) => o.dead) ? 'death' : 'flight' };
    }
    return t >= rules.most ? { won: null, by: 'time' } : null;
  }

  const told = (side: readonly One[]): SideResult => {
    const sum = (of: (o: One) => number): number => side.reduce((n, o) => n + of(o), 0), slept = side.filter((o) => o.firstAsleep >= 0).sort((p, q) => p.firstAsleep - q.firstAsleep)[0];
    return {
      standing: sum((o) => (o.up ? 1 : 0)), dead: sum((o) => (o.dead ? 1 : 0)), asleep: sum((o) => (o.asleep && !o.dead ? 1 : 0)), fled: sum((o) => (o.fled ? 1 : 0)),
      health: sum((o) => o.hp) / sum((o) => o.s.health), stamina: sum((o) => (o.dead ? 0 : o.breath)) / sum((o) => o.s.stamina), dealt: sum((o) => o.dealt), byEffects: sum((o) => o.byEffects), attacks: sum((o) => o.attacks), hits: sum((o) => o.landed),
      torporMost: Math.max(...side.map((o) => (o.s.torpor === null ? 0 : o.torporMost / o.s.torpor.most))), firstAsleep: slept?.firstAsleep ?? null, healthAsleep: slept?.healthAsleep ?? null, secondsAsleep: sum((o) => o.secondsAsleep), timesAsleep: sum((o) => o.timesAsleep), diedAsleep: sum((o) => (o.dead && o.asleep ? 1 : 0)),
      hurt: rules.injuries ? sum((o) => o.zones.filter((z) => o.state(z) === 1).length) : 0, crippled: rules.injuries ? sum((o) => o.zones.filter((z) => o.state(z) === 2).length) : 0,
    };
  };
  return { ...(end as Pick<Result, 'won' | 'by'>), seconds: t, sides: [told(sides[0]), told(sides[1])] };
}
