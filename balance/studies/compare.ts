/**
 * THE FOUR SOURCES SIDE BY SIDE: the game as it is, Joshua's workbook of 2022, his "AI Ant Stats" and the Global Creature Stats v0.2. What they agree on, what they don't, and
 * what would go wrong if the numbers of one were poured into another.
 *
 * NOTHING IS TYPED BY HAND: the game's numbers come out of its own functions, the workbook's out of `balance/master/`, the plan's out of `docs/BUILD-PLAN.md`, and those of the
 * two older sheets out of the text they were dumped to (`IN`, not in the repository). Without that folder their tables are left out, and so is the check against the cells.
 * Points of one source are never compared with points of another: `Share` is always against the same source's own adult Worker of no particular species.
 *
 * No battles here: these are sums. Whoever fights whom is `combat.ts`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { world } from '../../src/engine/world/coords';
import { Referee, type Claimant } from '../../src/game/abilities/Referee';
import { ABILITIES, reachOf } from '../../src/game/abilities/table';
import { newBody } from '../../src/game/ants/body';
import { ANT_KINDS, bodyLength, canFly, flightSpeedOf, sprintSpeedOf } from '../../src/game/ants/kinds';
import { SPECIES, timesOf } from '../../src/game/ants/species';
import { mostFor } from '../../src/game/carry/weight';
import { drainOf, holdsFor } from '../../src/game/fight/grip';
import { biteOf, jawsOf, PREY } from '../../src/game/fight/prey';
import { shareAt, startOf } from '../../src/game/life/growth';
import { readAsk } from '../../src/game/life/happenings';
import { Keeper, type Kept } from '../../src/game/life/Keeper';
import { grownLife, HIGHEST_LEVEL, pointsLeft, STAT_IDS, statsOf, xpFor, type StatId } from '../../src/game/life/life';
import { mostOf, numberOf, STAMINA, trained } from '../../src/game/life/stats';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { abilityRow, ANT_CASTES, FIRE_ANTS, IDS, inGame, SHORT, speciesRow, STAGE_KEYS, WORKBOOK, type AbilityKey, type AntCaste, type FireAnt, type GroupKey, type PointKey, type SpeciesKey, type StageKey, type StatKey, type Times } from '../sim/master';
import { workbookSheet } from '../sim/sheet';
import { write, type Row } from './write';

const IN = '.scratch/balance/in', SET = DEFAULT_SETTINGS;
const round = (v: number, n = 4): number => Number(v.toFixed(n)), keysOf = <K extends string>(o: Readonly<Record<K, unknown>>): readonly K[] => Object.keys(o) as K[];
const NEUTRAL = FIRE_ANTS[0];

// ---- What one ant has, in the game and in the workbook --------------------------------

type Stat = StatKey | 'foodMinutes' | 'waterMinutes' | 'healedIn' | 'freshIn' | 'winded' | 'length' | 'reach' | 'holds';
const STATS: Readonly<Record<Stat, string>> = {
  health: 'points', armor: 'share taken away', combatWeight: 'rating', stamina: 'points', attack: 'points a bite', speed: 'cm/s', flight: 'cm/s', carry: 'mg | load units', food: 'points', water: 'points',
  torpor: 'points', air: 's', heals: 'points/s', recovers: '% of all/s', moveDrain: '% of all/s', foodDrain: 'points/min', waterDrain: 'points/min', gripDrain: '% of all/s', bleedTaken: '×', venomTaken: '×', poisonTaken: '×',
  burnTaken: '×', shockTaken: '×', injuryTaken: '×', webTaken: '×', torporFadesAwake: '% of all/s', torporFadesAsleep: '% of all/s', torporTaken: '×',
  foodMinutes: 'min from full to empty', waterMinutes: 'min from full to empty', healedIn: 's from nothing to full', freshIn: 's from nothing to full', winded: 's flat out', length: 'cm', reach: 'cm', holds: 's, a full-grown worm at its wildest',
};
const SHARES = new Set<Stat>(['recovers', 'moveDrain', 'gripDrain', 'torporFadesAwake', 'torporFadesAsleep']);

interface Who { readonly species: FireAnt; readonly caste: AntCaste; readonly stage: StageKey }

/** The game's own answer. Null: it knows no such thing. */
function live({ species, caste, stage }: Who, stat: Stat): number | null {
  const growth = startOf(stage), speciesId = inGame(species), her = { ...grownLife('p:sim', caste), speciesId, growth }, body = { kind: caste, growth, speciesId };
  const minutes = numberOf(caste, 'lasts', growth);
  switch (stat) {
    case 'health': case 'food': case 'water': return mostOf(her, stat);
    case 'stamina': return STAMINA * timesOf(speciesId, 'stamina');
    case 'attack': return biteOf(body);
    case 'speed': return sprintSpeedOf(body, SET);
    case 'flight': return canFly(body) ? flightSpeedOf(body, SET) : 0;
    case 'carry': return mostFor(body, SET);
    case 'heals': return numberOf(caste, 'heals', growth);
    case 'recovers': return (100 * numberOf(caste, 'recovers', growth)) / STAMINA;
    case 'moveDrain': return (100 * numberOf(caste, 'rush', growth)) / STAMINA;
    case 'gripDrain': return 100 * drainOf(SET);
    case 'foodDrain': case 'waterDrain': return mostOf(her, 'food') / minutes;
    case 'foodMinutes': case 'waterMinutes': return minutes;
    case 'healedIn': return mostOf(her, 'health') / numberOf(caste, 'heals', growth);
    case 'freshIn': return STAMINA / numberOf(caste, 'recovers', growth);
    case 'winded': return STAMINA / numberOf(caste, 'rush', growth);
    case 'length': return bodyLength(body, SET);
    case 'reach': return reachOf('bite', bodyLength(body, SET));
    case 'holds': return holdsFor(body, 1, 1, SET);
    default: return null;
  }
}

/** group × species × caste × stage, each once. `neutral`: of no particular species. */
function chain({ species, caste, stage }: Who, stat: StatKey, neutral = false): number {
  const by = (times: Times): number => times[stat] ?? 1, v = WORKBOOK.groups.ant.stats[stat] * (neutral ? 1 : by(speciesRow(species).times)) * by(WORKBOOK.castes[caste].times as Times) * by(WORKBOOK.growth[stage].times as Times);
  return stat === 'armor' ? Math.min(WORKBOOK.armorMost, v) : v;
}
function book(who: Who, stat: Stat, neutral = false): number | null {
  const of = (s: StatKey): number => chain(who, s, neutral);
  switch (stat) {
    case 'foodMinutes': return of('food') / of('foodDrain');
    case 'waterMinutes': return of('water') / of('waterDrain');
    case 'healedIn': return of('health') / of('heals');
    case 'freshIn': return 1 / of('recovers');
    case 'winded': return 1 / of('moveDrain');
    case 'length': case 'reach': case 'holds': return null;
    default: return of(stat) * (SHARES.has(stat) ? 100 : 1);
  }
}
const ADULT: Who = { species: NEUTRAL, caste: 'worker', stage: 'adult' };
const liveOne = (stat: Stat): number | null => live(ADULT, stat), bookOne = (stat: Stat): number | null => book(ADULT, stat, true);
/** Against the source's own adult Worker. One that has none of it (a Worker's flight) can't be the measure. */
const against = (v: number | null, one: number | null): number | null => (v === null || one === null || one === 0 ? null : round(v / one, 3));

const stats: Row[] = [], stages: Row[] = [], castes: Row[] = [], casteByStage: Row[] = [], tidy = (v: number | null): number | null => (v === null ? null : round(v));
for (const species of FIRE_ANTS) for (const caste of ANT_CASTES) for (const stage of STAGE_KEYS) for (const stat of keysOf(STATS)) {
  const who = { species, caste, stage }, l = live(who, stat), b = book(who, stat), ls = against(l, liveOne(stat)), bs = against(b, bookOne(stat));
  stats.push({ species: SHORT[species], caste, stage, stat, unit: STATS[stat], live: l === null ? null : round(l), workbook: b === null ? null : round(b), liveShare: ls, workbookShare: bs, workbookToLive: ls === null || bs === null || ls === 0 ? null : round(bs / ls, 3) });
}
for (const stat of keysOf(STATS)) {
  const of = (caste: AntCaste, stage: StageKey): readonly [number | null, number | null] => { const who = { species: NEUTRAL, caste, stage }; return [live(who, stat), book(who, stat, true)]; };
  const cell = (caste: AntCaste, i: 0 | 1): number | null => (i === 0 ? against(of(caste, 'adult')[0], liveOne(stat)) : against(of(caste, 'adult')[1], bookOne(stat)));
  castes.push({ stat, liveWorker: tidy(of('worker', 'adult')[0]), liveSoldier: cell('soldier', 0), liveFlyer: cell('flyer', 0), workbookWorker: tidy(of('worker', 'adult')[1]), workbookSoldier: cell('soldier', 1), workbookFlyer: cell('flyer', 1) });
  // Growth against her own caste's adult: that is where the shape is.
  for (const stage of STAGE_KEYS) {
    const own = (caste: AntCaste, i: 0 | 1): number | null => against(of(caste, stage)[i], of(caste, 'adult')[i]);
    stages.push({ stat, stage, liveWorker: own('worker', 0), liveSoldier: own('soldier', 0), liveFlyer: own('flyer', 0), workbook: own('worker', 1) ?? own('flyer', 1) });
  }
  // And caste against caste at each stage: in the workbook that is always the same, in the game each caste grows up in its own way.
  const beside = (stage: StageKey, caste: AntCaste, i: 0 | 1): number | null => against(of(caste, stage)[i], of('worker', stage)[i]), rows = STAGE_KEYS.map((stage) => ({ stat, stage, liveSoldier: beside(stage, 'soldier', 0), liveFlyer: beside(stage, 'flyer', 0), workbookSoldier: beside(stage, 'soldier', 1), workbookFlyer: beside(stage, 'flyer', 1) }));
  if (rows.some((r) => r.liveSoldier !== rows[0].liveSoldier || r.liveFlyer !== rows[0].liveFlyer)) casteByStage.push(...rows);
}

/** From one stage to the next: her health comes in a jump, all the rest little by little, and what is shown of her bite (`statsOf`) isn't what lands (`biteOf`). */
const between: Row[] = [0, 0.125, 0.2499, 0.25, 0.375, 0.4999, 0.5, 0.625, 0.7499, 0.75, 0.875, 0.9999, 1].map((growth) => {
  const her = { ...grownLife('p:sim', 'worker'), growth };
  return { growth, health: mostOf(her, 'health'), heals: round(numberOf('worker', 'heals', growth), 2), speed: round(sprintSpeedOf({ kind: 'worker', growth }, SET), 2), biteLands: round(jawsOf({ kind: 'worker', growth }), 3), biteInStats: round(statsOf(her, ANT_KINDS.worker).bite, 3), strength: round(shareAt(growth, 'strength'), 3) };
});

// ---- How often growth and caste count in one fight ------------------------------------

/** How many plain bites it takes, and with what. */
function bites(book_: boolean, a: Who, b: Who): number {
  if (!book_) return (live(b, 'health') as number) / (live(a, 'attack') as number);
  const { least, most } = WORKBOOK.weight, weight = Math.min(most, Math.max(least, Math.sqrt(chain(a, 'combatWeight', true) / chain(b, 'combatWeight', true))));
  return chain(b, 'health', true) / (chain(a, 'attack', true) * weight * (1 - chain(b, 'armor', true)));
}
const W = (caste: AntCaste, stage: StageKey = 'adult'): Who => ({ species: NEUTRAL, caste, stage });
const duels: Row[] = ([[W('worker'), W('worker')], [W('worker', 'hatchling'), W('worker')], [W('worker', 'juvenile'), W('worker')], [W('worker', 'adolescent'), W('worker')], [W('worker', 'subadult'), W('worker')], [W('soldier'), W('worker')], [W('flyer'), W('worker')], [W('worker', 'hatchling'), W('worker', 'hatchling')]] as const).map(([a, b]) => {
  const each = (book_: boolean) => { const mine = bites(book_, a, b), theirs = bites(book_, b, a); return { mine: round(mine, 1), theirs: round(theirs, 1), odds: round(theirs / mine, 3) }; }, l = each(false), w = each(true);
  return { she: `${a.stage} ${a.caste}`, against: `${b.stage} ${b.caste}`, liveSheNeeds: l.mine, liveTheyNeed: l.theirs, liveOdds: l.odds, workbookSheNeeds: w.mine, workbookTheyNeed: w.theirs, workbookOdds: w.odds };
});

// ---- The workbook, field by field -----------------------------------------------------

type Means = 'same' | 'other' | 'none';
/** Where the game has it, whether the word means the same there, and what to mind. */
const PLACE: Readonly<Record<StatKey, readonly [string, Means, string]>> = {
  health: ['life/stats.ts:57', 'same', 'The game’s table has caste and stage in it already'],
  armor: ['registry only', 'other', 'Registry: a multiplier of nothing yet. Build plan: what a hit is divided by. Workbook: the share of a hit taken away'],
  combatWeight: ['none', 'none', 'Not the mass the game falls by (settings.ts:149), which is real and in mg'],
  stamina: ['life/stats.ts:36', 'same', 'The game has 100 for everybody. Caste and stage are in how fast it goes and comes back'],
  attack: ['fight/prey.ts:57', 'same', 'Registry: `bite`. The game’s has caste and growth in it already'],
  speed: ['ants/kinds.ts:103', 'same', 'Each caste has a setting of its own, and growth has a line for it'],
  flight: ['ants/kinds.ts:107', 'same', 'No modifier of its own: the registry’s `speed` counts for the air as well'],
  carry: ['carry/weight.ts:15', 'other', 'Milligrams against load units. Caste and growth are in it already'],
  food: ['life/stats.ts:57', 'same', 'One stomach for food and water, by caste and stage'],
  water: ['life/stats.ts:57', 'same', 'As food'],
  torpor: ['fight/torpor.ts:23', 'same', 'There, but null'],
  air: ['none', 'none', 'She floats. Nothing in the game drowns'],
  heals: ['life/stats.ts:43', 'same', 'By caste and stage, and no modifier for it'],
  recovers: ['ants/stamina.ts:41', 'same', 'By caste and stage, and no modifier for it'],
  moveDrain: ['ants/stamina.ts:41', 'same', 'By caste and stage (`rush`), and no modifier for it'],
  foodDrain: ['life/needs.ts:37', 'same', 'Registry: `foodUse`. The game has minutes from full to empty instead'],
  waterDrain: ['life/needs.ts:37', 'same', 'Registry: `waterUse`'],
  gripDrain: ['data/abilities.json grip.drain', 'same', 'The same 2 % a second for everybody'],
  bleedTaken: ['none', 'none', ''], venomTaken: ['registry has `venom`', 'other', 'Registry: how strong HER venom is. Workbook: how much of somebody else’s she feels'], poisonTaken: ['none', 'none', ''], burnTaken: ['none', 'none', ''],
  shockTaken: ['none', 'none', ''], injuryTaken: ['none', 'none', ''], webTaken: ['none', 'none', ''],
  torporFadesAwake: ['fight/torpor.ts:24', 'other', 'The game’s place for it is points a second, the workbook’s a share of all a second'],
  torporFadesAsleep: ['none', 'none', 'The game has one number for both'], torporTaken: ['none', 'none', ''],
};
const registry = IDS.modifiers as Readonly<Record<string, string>>, GROUPS = keysOf(WORKBOOK.groups), SPECIES_KEYS = keysOf(WORKBOOK.species);
const fields: Row[] = keysOf(PLACE).map((stat) => {
  const [where, means, says] = PLACE[stat], not1 = (all: readonly Times[]): number => all.filter((t) => (t[stat] ?? 1) !== 1).length;
  return {
    field: stat, registry: registry[stat] ?? null, game: where, meaning: means, inIdsJson: registry[stat] !== undefined || IDS.noPlaceInTheGameYet.includes(stat), groupValues: new Set(GROUPS.map((g) => WORKBOOK.groups[g].stats[stat])).size,
    speciesNot1: not1(SPECIES_KEYS.map((id) => speciesRow(id).times)), castesNot1: not1(keysOf(WORKBOOK.castes).map((c) => WORKBOOK.castes[c].times as Times)), stagesNot1: not1(keysOf(WORKBOOK.growth).map((s) => WORKBOOK.growth[s].times as Times)), says,
  };
});

/** Points of torpor a second that so many stacks of a natural ant sting bring to one of that group. */
const NATURAL = abilityRow('sting').torpor, ALONE = Math.min(NATURAL.stacks, NATURAL.seconds / abilityRow('sting').cooldown);
const drowse = (group: GroupKey, stacks: number): number => ((stacks * NATURAL.slowly) / NATURAL.seconds) * WORKBOOK.groups[group].stats.torporTaken;

// ---- And ID by ID ----------------------------------------------------------------------

const animals = IDS.animals as Readonly<Record<string, string>>, registered = IDS.species as Readonly<Record<string, string>>, abilities = IDS.abilities as Readonly<Record<string, string>>;
/** `Ant (Fire Ant) / Bee`: groups, and of one of them only this lineage. */
const fits = (id: SpeciesKey, ability: AbilityKey): boolean => {
  const { group, lineage } = speciesRow(id);
  return abilityRow(ability).for.split(' / ').some((one) => one === 'Any' || (one.split(' (')[0].toLowerCase() === group && (!one.includes('(') || one.includes(`(${lineage})`))));
};
const ids: Row[] = SPECIES_KEYS.map((id) => {
  const row = speciesRow(id), group = row.group as GroupKey, g = WORKBOOK.groups[group].stats, times = row.times, fades = g.torpor * (times.torpor ?? 1) * g.torporFadesAwake * (times.torporFadesAwake ?? 1), most = drowse(group, NATURAL.stacks), never = (brings: number): number => (brings <= fades ? 1 : Math.ceil(1 + (brings / fades - 1) / WORKBOOK.rules.wildTorporPerLevel));
  const game = registered[id] ?? animals[id] ?? null, ability = abilities[row.ability] ?? null;
  return {
    id, group, inGame: game, asWhat: registered[id] !== undefined ? 'species you can be' : animals[id] !== undefined ? 'wild animal' : null, workbookSays: (WORKBOOK.species[id] as { readonly status: string }).status, itsOwnNumbers: Object.keys(times).length,
    ability: row.ability, abilityFitsGroup: fits(id, row.ability as AbilityKey), abilityInGame: ability !== null && ABILITIES[ability as keyof typeof ABILITIES].ready, levelRatesAll1: Object.values(row.levelRates).every((v) => v === 1),
    torporFadesPerSecond: round(fades, 2), antStingsBringAtMost: round(most, 2), oneAntCantFromWildLevel: never(drowse(group, ALONE)), noNumberCanFromWildLevel: never(most),
  };
});
const USED = new Set(SPECIES_KEYS.map((id) => speciesRow(id).ability));
/** What each attack does to a neutral adult Worker by one of the same, a second, again and again, stacks and all. */
const attacks: Row[] = keysOf(WORKBOOK.abilities).map((id) => {
  const a = abilityRow(id), hit = chain(ADULT, 'attack', true) * a.times + a.flat, effects = WORKBOOK.effects as Readonly<Record<string, { readonly unit: string; readonly stacks: number }>>, every = Math.max(a.cooldown, 0.01);
  const slow = a.effects.reduce((sum, e) => sum + (effects[e.effect].unit === 'HP/s' ? e.potency * Math.min(effects[e.effect].stacks, e.seconds / every) : 0), 0), direct = (hit * (1 - chain(ADULT, 'armor', true))) / every, all = direct + slow, costs = (100 * a.stamina) / every;
  const game = abilities[id] === undefined ? null : ABILITIES[abilities[id] as keyof typeof ABILITIES];
  return {
    id, for: a.for, nature: a.nature, someoneHasItFirst: USED.has(id), inGame: game === null ? null : abilities[id], ready: game?.ready ?? false, cooldown: a.cooldown, gameCooldown: game?.cooldown ?? null, costsPercent: round(100 * a.stamina, 1), gameCostsPercent: game === null || game.stamina === null ? null : round(100 * game.stamina, 1),
    directPerSecond: round(direct, 1), effectsPerSecond: round(slow, 1), healthPerSecond: round(all, 1), staminaPercentPerSecond: round(costs, 2), healthPerStaminaPercent: costs === 0 ? null : round(all / costs, 1), theirStaminaPercentPerSecond: round((100 * a.theirStamina) / every, 2),
  };
});
/** The strength of venom, bleeding and torpor doesn't come from who stings: a hatchling's is an adult's. */
const flat: Row[] = STAGE_KEYS.map((stage) => {
  const a = abilityRow('sting'), her = W('worker', stage), direct = chain(her, 'attack', true) * a.times * (1 - chain(her, 'armor', true)), venom = a.effects.filter((e) => e.effect === 'venom').reduce((sum, e) => sum + e.potency * e.seconds, 0), health = chain(her, 'health', true);
  return { stage, directHit: round(direct, 1), venom, venomShare: round(venom / (venom + direct), 3), torporPerSting: a.torpor.slowly, herHealth: round(health, 1), stingsUntilDead: round(health / (direct + venom), 1), herTorpor: round(chain(her, 'torpor', true), 1), torporShareOfHers: round(a.torpor.slowly / chain(her, 'torpor', true), 3) };
});

// ---- What counts twice ------------------------------------------------------------------

/** If the workbook's result went where the game multiplies again. `right`: once. All against the game's adult Worker. */
const doubled: Row[] = (() => {
  const out: Row[] = [], add = (what: string, right: number, wrong: number, how: string): void => void out.push({ what, right: round(right, 3), twice: round(wrong, 3), times: round(wrong / right, 3), how });
  const black: Who = { species: 'ant.fire.black', caste: 'soldier', stage: 'hatchling' }, caste = WORKBOOK.castes.soldier.times as Times, stage = WORKBOOK.growth.hatchling.times as Times, own = speciesRow(black.species).times, bodyOf = { kind: black.caste, growth: 0 } as const;
  const health = live(black, 'health') as number, jaws = jawsOf(bodyOf);
  add('Health of a hatchling Soldier, Black Imported', health * own.health!, health * own.health! * caste.health! * stage.health!, 'Castes and Growth on top of `stats.json`, whose five values are by caste and stage already');
  add('Health of an adult Soldier, Black Imported', (live({ ...black, stage: 'adult' }, 'health') as number) * own.health!, (live({ ...black, stage: 'adult' }, 'health') as number) * own.health! ** 2, 'The Adult Roster has the species in it. Into `stats.json` with that and the modifier into `species.json` as well');
  add('Bite of a hatchling Soldier, × a grown Worker’s', jaws, jaws * caste.attack! * stage.attack!, 'Castes and Growth on top of `jawsOf`');
  add('Lift of a hatchling Soldier, mg', live(black, 'carry') as number, (live(black, 'carry') as number) * caste.carry! * stage.carry!, 'Castes and Growth on top of `carry` and `strength`');
  add('Top speed of a hatchling Soldier, cm/s', live(black, 'speed') as number, (live(black, 'speed') as number) * caste.speed! * stage.speed!, 'Castes and Growth on top of `soldierSpeed` and growth’s own line');
  const learnt = trained({ points: { health: 149 } }, 'health'), linear = Math.min(WORKBOOK.points.health.player[1], 1 + 149 * WORKBOOK.points.health.player[0]);
  add('Health with 149 points in it, × what she had', learnt, learnt * linear, 'The workbook’s player points on top of `trained`');
  // More torpor from levels is more recovery too, for that is a share of it: a level counts in how much it takes, and again in how fast it goes.
  const threshold = chain(ADULT, 'torpor', true), fades = threshold * chain(ADULT, 'torporFadesAwake', true), most = drowse('ant', NATURAL.stacks), at = (level: number): number => 1 + (level - 1) * WORKBOOK.rules.wildTorporPerLevel, seconds = (level: number): number => (threshold * at(level)) / (most - fades * at(level));
  add('Seconds of stings to knock out a wild ant of level 50, × level 1', at(50), seconds(50) / seconds(1), 'A level raises the threshold, and with it the recovery, which is a share of it. Right: the threshold alone')
  const strong = duels.find((d) => d.she === 'hatchling worker')!;
  add('Odds of a hatchling against an adult Worker, bites only', strong.liveOdds as number, strong.workbookOdds as number, 'Not a mistake in pouring but in the workbook itself: growth is in attack, in health, in armor and in weight, which multiplies the hit once more');
  return out;
})();

// ---- The claims about the workbook, by numbers ------------------------------------------

/** (i) How many bites a full bar gives, standing in place and biting as soon as she can. `by`: of what the cost is a share. */
const breath: Row[] = ([['neutral Worker', 1, 0], ['Southern Worker', speciesRow('ant.fire.southern').times.stamina!, 0], ['Soldier', WORKBOOK.castes.soldier.times.stamina, 0], ['Worker, 100 points in Stamina', 1, 100]] as const).map(([who, times, points]) => {
  const { cooldown, stamina: share } = abilityRow('bite'), [each, most] = WORKBOOK.points.stamina.player, base = WORKBOOK.groups.ant.stats.stamina, pool = base * times * Math.min(most, 1 + points * each);
  const until = (cost: number, back: number): number => { let left = pool, n = 0; while (left >= cost && n < 1000) { left = Math.min(pool, left - cost + back * cooldown); n += 1; } return n; };
  // Without recovery, as in a chase; and while somebody bites back and takes 5 % of all of hers each time.
  const theirs = abilityRow('bite').theirStamina, bite = ABILITIES.bite.stamina!;
  return { who, points: round(pool, 1), bitesByShareOfMost: until(share * pool, 0), bitesByShareOfBase: until(share * base, 0), bittenBackByShareOfMost: until((share + theirs) * pool, WORKBOOK.groups.ant.stats.recovers * pool), liveBitesSpecies: points === 0 ? Math.floor(1 / (bite / times) + 1e-9) : Math.floor(1 / bite + 1e-9) };
});

interface Hits { readonly direct: number; readonly every: number; readonly slow: number; readonly slowFor: number; readonly slowCap: number; readonly atOnce: number; readonly drowses: number; readonly drowseFor: number; readonly drowseCap: number }
/** The workbook's KO Lab over again, half a second at a time, with any number of attackers, all beginning together. */
function lab(health: number, torpor: number, fades: number, h: Hits, attackers = 1, each = false, most = 240): { readonly state: string; readonly seconds: number; readonly hits: number; readonly health: number; readonly torpor: number } {
  const DT = 0.5, times: number[] = [0];
  let hp = Math.max(0, health - h.direct * attackers), t = 0, next = Math.max(DT, h.every), sleepy = Math.min(torpor, h.atOnce * attackers), state = hp <= 0 ? 'Defeated' : sleepy >= torpor ? 'Knocked out' : 'Fighting';
  for (let i = 0; i < most && state === 'Fighting'; i += 1) {
    const was = t, stacks = (seconds: number, cap: number): number => { const n = times.filter((x) => x > was - seconds).length; return seconds <= 0 ? 0 : each ? attackers * Math.min(cap, n) : Math.min(cap, attackers * n); };
    t += DT;
    const slow = stacks(h.slowFor, h.slowCap), drowsy = stacks(h.drowseFor, h.drowseCap), hit = t >= next ? 1 : 0;
    if (hit === 1) { times.push(t); next = t + Math.max(DT, h.every); }
    hp = Math.max(0, hp - hit * attackers * h.direct - DT * slow * h.slow);
    sleepy = Math.min(torpor, Math.max(0, sleepy + hit * attackers * h.atOnce + DT * ((h.drowseFor > 0 ? (drowsy * h.drowses) / h.drowseFor : 0) - fades)));
    state = hp <= 0 ? 'Defeated' : sleepy >= torpor ? 'Knocked out' : 'Fighting';
  }
  return { state, seconds: t, hits: times.length * attackers, health: hp, torpor: sleepy };
}
const stingBy = (a: Who, b: Who, neutral: boolean): Hits => {
  const row = abilityRow('sting'), venom = row.effects.find((e) => e.effect === 'venom')!, { least, most } = WORKBOOK.weight, weight = Math.min(most, Math.max(least, Math.sqrt(chain(a, 'combatWeight', neutral) / chain(b, 'combatWeight', neutral))));
  return { direct: chain(a, 'attack', neutral) * row.times * weight * (1 - chain(b, 'armor', neutral)), every: row.cooldown, slow: venom.potency * chain(b, 'venomTaken', neutral), slowFor: venom.seconds, slowCap: WORKBOOK.effects.venom.stacks, atOnce: row.torpor.atOnce, drowses: row.torpor.slowly * chain(b, 'torporTaken', neutral), drowseFor: row.torpor.seconds, drowseCap: row.torpor.stacks };
};
/** (ii), (iii) Stung by so many at once: how fast she loses health and gets drowsy, and which comes first. No misses, no healing, nobody out of breath, as in the lab. */
const crowd: Row[] = [1, 2, 3, 5, 8, 12].map((n) => {
  const h = stingBy(ADULT, ADULT, true), health = chain(ADULT, 'health', true), torpor = chain(ADULT, 'torpor', true), fades = torpor * chain(ADULT, 'torporFadesAwake', true), one = h.drowseFor / h.every;
  const rate = (cap: number, each: boolean, of: number): number => (each ? n * Math.min(cap, one) : Math.min(cap, n * one)) * of, end = (each: boolean, hp: number) => lab(hp, torpor, fades, h, n, each, 20_000), victim = end(false, health), never = end(false, Infinity), each = end(true, health);
  const bite = abilityRow('bite');
  return {
    attackers: n, directPerSecond: round((n * h.direct) / h.every, 1), venomPerSecond: round(rate(h.slowCap, false, h.slow), 1), torporInPerSecond: round(rate(h.drowseCap, false, h.drowses / h.drowseFor), 1), torporOutPerSecond: round(fades, 1),
    ends: victim.state, after: victim.seconds, drowsyByThenPercent: round((100 * victim.torpor) / torpor, 1), asleepIfSheCouldntDie: never.state === 'Knocked out' ? never.seconds : null, capPerAttackerEnds: each.state, capPerAttackerAfter: each.seconds, capPerAttackerDrowsyPercent: round((100 * each.torpor) / torpor, 1),
    // And bites, which take 5 % of all her breath each, with no cap at all: standing still she gets 3.5 % a second back.
    biteTakesStaminaPercentPerSecond: round((100 * n * bite.theirStamina) / bite.cooldown, 1), comesBackPercentPerSecond: round(100 * chain(ADULT, 'recovers', true), 1),
  };
});
/** (iv) How long each group lies senseless, whatever its level, its stage and its size: the threshold cancels out. */
const asleep: Row[] = GROUPS.map((g) => ({ group: g, threshold: WORKBOOK.groups[g].stats.torpor, secondsAsleep: round(1 / WORKBOOK.groups[g].stats.torporFadesAsleep, 0), playerAtMost: WORKBOOK.rules.playerAsleepMost, timesAsLong: round(1 / WORKBOOK.groups[g].stats.torporFadesAsleep / WORKBOOK.rules.playerAsleepMost, 1) }));

// ---- Points ----------------------------------------------------------------------------

const PAIRS: readonly (readonly [StatId, PointKey])[] = [['health', 'health'], ['stamina', 'stamina'], ['food', 'food'], ['water', 'water'], ['carry', 'carry'], ['bite', 'attack']];
const bookPoints = (what: PointKey, rank: 'wild' | 'player' | 'recruited', n: number): number => Math.min(WORKBOOK.points[what][rank][1], 1 + n * WORKBOOK.points[what][rank][0]);
/** (v) What so many points make of it. */
const points: Row[] = [0, 10, 25, 50, 75, 100, 125, 149].flatMap((n) => PAIRS.map(([id, key]) => ({ points: n, stat: id, live: round(trained({ points: { [id]: n } }, id), 3), workbookPlayer: round(bookPoints(key, 'player', n), 3), workbookWild: round(bookPoints(key, 'wild', n), 3) })));
const caps: Row[] = PAIRS.map(([id, key]) => {
  const until = (of: (n: number) => number, enough: number): number | null => { for (let n = 0; n <= 2000; n += 1) if (of(n) >= enough - 1e-9) return n; return null; }, at = (n: number): number => trained({ points: { [id]: n } }, id), most = at(1e9), to = (rank: 'wild' | 'player' | 'recruited'): number | null => until((n) => bookPoints(key, rank, n), WORKBOOK.points[key][rank][1]);
  return { stat: id, liveMost: round(most, 2), liveHalfwayAt: until(at, 1 + (most - 1) / 2), live90PercentAt: until(at, 1 + (most - 1) * 0.9), playerMost: WORKBOOK.points[key].player[1], playerFullAt: to('player'), wildMost: WORKBOOK.points[key].wild[1], wildFullAt: to('wild'), recruitedMost: WORKBOOK.points[key].recruited[1], recruitedFullAt: to('recruited') };
});
/** The best fighter points can make: health times bite, with as many as there are, the best way to share them out. */
const strongest: Row[] = (() => {
  const best = (n: number, health: (n: number) => number, bite: (n: number) => number): { readonly odds: number; readonly inHealth: number } => { let odds = 0, inHealth = 0; for (let i = 0; i <= n; i += 1) { const v = health(i) * bite(n - i); if (v > odds + 1e-9) { odds = v; inHealth = i; } } return { odds, inHealth }; };
  const all = HIGHEST_LEVEL - 1, l = best(all, (n) => trained({ points: { health: n } }, 'health'), (n) => trained({ points: { bite: n } }, 'bite')), of = (rank: 'wild' | 'player' | 'recruited', n: number) => best(n, (i) => bookPoints('health', rank, i), (i) => bookPoints('attack', rank, i)), p = of('player', all), w = of('wild', all), r = of('recruited', WORKBOOK.rules.recruitedPoints);
  return [{ who: 'live, level 150', points: all, inHealth: l.inHealth, timesLevel1: round(l.odds, 2) }, { who: 'workbook player, level 150', points: all, inHealth: p.inHealth, timesLevel1: round(p.odds, 2) }, { who: 'workbook wild, level 150', points: all, inHealth: w.inHealth, timesLevel1: round(w.odds, 2) },
    { who: 'the same, recruited, 50 points more', points: all + WORKBOOK.rules.recruitedPoints, inHealth: w.inHealth + r.inHealth, timesLevel1: round(w.odds * r.odds, 2) }];
})();

// ---- The game ---------------------------------------------------------------------------

/** 50 points in each: what her numbers say, and what comes of it. Bite, lift and breath are asked of her BODY, and a body knows no points. */
const spent: Row[] = STAT_IDS.map((id) => {
  const plain = { ...grownLife('p:sim', 'worker'), level: 51 }, her = { ...plain, points: { [id]: 50 } }, says = statsOf(her, ANT_KINDS.worker)[id] / statsOf(plain, ANT_KINDS.worker)[id], counts = id === 'health' || id === 'food' || id === 'water';
  return { stat: id, inHerNumbers: round(says, 3), inPlay: counts ? round(mostOf(her, id) / mostOf(plain, id), 3) : 1, askedOf: counts ? 'her life (life/stats.ts:57)' : id === 'bite' ? 'her body (fight/prey.ts:57)' : id === 'carry' ? 'her body (carry/weight.ts:15)' : 'her body (ants/stamina.ts:35)' };
});
/** A phone asks for a point to be spent: `readAsk` lets it through, the host hands it on to the keeper, and that only knows eating and drinking. */
const asked: Row[] = STAT_IDS.map((on) => {
  const ask = readAsk({ ask: 'spend', on }), heard: string[] = [], keeper = new Keeper({ happened: () => heard.push('happened'), tell: () => heard.push('told'), source: () => heard.push('source') }), her: Kept = { id: 'a1', life: { ...grownLife('a1', 'worker', 'p-anna'), level: 10 }, resting: false, wakeAt: null, ateAt: -1e9 }, before = pointsLeft(her.life);
  if (ask !== null) keeper.serve(her, ask, 0, 0, () => true);
  return { asks: `spend on ${on}`, understood: ask !== null, pointsBefore: before, pointsAfter: pointsLeft(her.life), answers: heard.length };
});
const heals: Row[] = ANT_CASTES.flatMap((caste) => STAGE_KEYS.map((stage) => {
  const g = startOf(stage), heal = numberOf(caste, 'heals', g), most = numberOf(caste, 'health', g), who = W(caste, stage);
  return { caste, stage, health: most, heals: heal, againstWorker: round(heal / numberOf('worker', 'heals', g), 2), secondsToFull: round(most / heal, 0), percentPerSecond: round((100 * heal) / most, 2), workbookHeals: round(chain(who, 'heals', true), 2), workbookSecondsToFull: round(book(who, 'healedIn', true) as number, 0) };
}));
/** What the game has and the workbook doesn't, by caste, adult. */
const lacks: Row[] = (() => {
  const row = (what: string, unit: string, of: (caste: AntCaste) => number, theirs: (caste: AntCaste) => number | null): Row => ({ what, unit, worker: round(of('worker'), 3), soldier: round(of('soldier'), 3), flyer: round(of('flyer'), 3), workbook: ANT_CASTES.map((c) => { const v = theirs(c); return v === null ? '-' : round(v, 3); }).join(' / ') });
  const rows = (['length', 'reach', 'holds', 'heals', 'recovers', 'moveDrain', 'foodMinutes', 'food'] as const).map((stat) => row(stat, STATS[stat], (c) => live(W(c), stat) as number, (c) => book(W(c), stat, true)));
  return [...rows, row('mass', 'mg', (c) => ({ worker: SET.massWorker, soldier: SET.massSoldier, flyer: SET.massFlyer })[c], () => null), row('needs', '% of stamina, the least a bite wants', () => 100 * ABILITIES.bite.needs!, () => 100 * abilityRow('bite').stamina)];
})();
/** The host keeps a book of her breath while she holds on. Her species isn't in it. Nothing to see as long as all modifiers are 1. */
const holding: Row[] = [NEUTRAL, 'ant.fire.southern' as const].map((id) => {
  const referee = new Referee(), her: Claimant = { id: 'a1', kind: 'worker', growth: 1, speciesId: inGame(id), at: world(0, 0), height: 0, down: false, mate: false }, on = 'i:earthworm:0:0:0', times = speciesRow(id).times.stamina ?? 1;
  const body = newBody('worker', world(0, 0), 0);
  referee.judge(her, 'grip', 'begins', null, 1, 0, SET);
  // The place is not what is looked at here, so the book is opened by hand and the seconds are counted as `step` counts them.
  let seconds = 0;
  const books = (referee as unknown as { readonly books: Map<string, { held: object | null }> }).books;
  books.get('a1')!.held = { on, place: 0 };
  while (referee.step(0.1, SET).length === 0 && seconds < 200) seconds += 0.1;
  return { species: SHORT[id as FireAnt], staminaTimes: times, phoneLetsGoAfter: round((body.stamina * times) / drainOf(SET), 1), hostLetsGoAfter: round(seconds, 1) };
});

// ---- The two older sheets ----------------------------------------------------------------

/** `A1=value` or `A1=formula -> value`, as they were dumped. */
function cellsOf(path: string): ReadonlyMap<string, string> {
  const out = new Map<string, string>();
  for (const line of readFileSync(path, 'utf8').split('\n')) for (const one of line.split(' | ')) {
    const at = /^([A-Z]+\d+)=/.exec(one);
    if (at !== null) out.set(at[1], one.slice(at[0].length).split(' -> ').at(-1)!);
  }
  return out;
}
const older: Record<string, readonly Row[]> = {}, checks: Row[] = [];
/** What the last table says of them, cell by cell. `?`: the folder isn't there. */
let was = (_cell: string): string => '?', ai = (_cell: string): string => '?', xp2022 = '?', waits = '?';
/** XP from level 1 to each. */
const toLevel = (level: number, bonus = 0): number => { let sum = 0; for (let l = 1; l < level; l += 1) sum += xpFor(l) / (1 + bonus * l); return Math.round(sum); };

if (existsSync(IN)) {
  // Is the chain here the workbook's own? Every number of its roster of adults, and its lab, against the cells.
  const roster = cellsOf(`${IN}/v02/Adult_Roster.txt`), COLUMNS: Readonly<Record<string, StatKey>> = { G: 'health', H: 'armor', I: 'combatWeight', J: 'stamina', K: 'attack', L: 'speed', M: 'flight', N: 'carry', O: 'food', P: 'water', Q: 'torpor', R: 'air', S: 'heals', T: 'recovers', U: 'moveDrain', V: 'foodDrain', W: 'waterDrain', X: 'gripDrain', Y: 'bleedTaken', Z: 'venomTaken', AA: 'poisonTaken', AB: 'burnTaken', AC: 'shockTaken', AD: 'injuryTaken', AE: 'webTaken', AF: 'torporFadesAwake', AG: 'torporFadesAsleep', AH: 'torporTaken' };
  let same = 0, off = 0;
  SPECIES_KEYS.forEach((id, i) => {
    for (const [column, stat] of Object.entries(COLUMNS)) {
      const cell = Number(roster.get(`${column}${8 + i}`)), mine = Math.min(stat === 'armor' ? WORKBOOK.armorMost : Infinity, WORKBOOK.groups[speciesRow(id).group as GroupKey].stats[stat] * (speciesRow(id).times[stat] ?? 1));
      if (Math.abs(cell - mine) <= 1e-4 * Math.max(1, Math.abs(mine))) same += 1; else off += 1;
    }
  });
  checks.push({ what: 'Adult Roster, cells that are what group × species gives', workbook: same + off, here: same, same: off === 0 });
  const duel = cellsOf(`${IN}/v02/Combat_Lab.txt`), ko = cellsOf(`${IN}/v02/KO_Lab.txt`), red: Who = ADULT, black: Who = { species: 'ant.fire.black', caste: 'soldier', stage: 'adult' }, torpor = chain(black, 'torpor'), h = stingBy(red, black, false), played = lab(chain(black, 'health'), torpor, torpor * chain(black, 'torporFadesAwake'), h);
  const check = (what: string, cell: string | undefined, mine: number): void => void checks.push({ what, workbook: Number(cell), here: round(mine, 4), same: Math.abs(Number(cell) - mine) <= 2e-4 * Math.max(1, Math.abs(mine)) });
  check('Combat Lab!C50, a sting by a Red Worker on a Black Soldier', duel.get('C50'), h.direct);
  check('Combat Lab!D16, her health', duel.get('D16'), workbookSheet({ species: 'ant.fire.black', caste: 'soldier' }).health);
  check('KO Lab!C9, seconds until she is defeated', ko.get('C9'), played.seconds);
  check('KO Lab!C10, stings', ko.get('C10'), played.hits);
  check('KO Lab!C12, torpor by then', ko.get('C12'), played.torpor);
  check('Combat Lab!C80, seconds asleep', duel.get('C80'), 1 / chain(black, 'torporFadesAsleep'));
  const level = cellsOf(`${IN}/v02/Level_Lab.txt`);
  check('Level Lab!K28, health of the recruited one', level.get('K28'), workbookSheet({ species: NEUTRAL, caste: 'worker', rank: 'recruited', level: 100, bonusLevels: 40, points: { health: 28 }, earned: { health: 5 } }).health);
  // (vi) What the lab leaves out, for that very duel.
  const row = abilityRow('sting'), bite = abilityRow('bite'), recovers = chain(red, 'recovers'), costs = row.stamina / row.cooldown, bitten = bite.theirStamina / bite.cooldown;
  older.leftOut = [
    { what: 'Stings the lab lets her do', value: played.hits, unit: 'stings' }, { what: 'What they cost', value: round(100 * played.hits * row.stamina, 0), unit: '% of all her stamina' },
    { what: 'Her breath, standing still and never bitten', value: round(100 * (recovers - costs), 2), unit: '%/s' }, { what: 'Her breath, bitten back every 1.5 s', value: round(100 * (recovers - costs - bitten), 2), unit: '%/s' },
    { what: 'Out of breath then after', value: round(1 / (costs + bitten - recovers), 0), unit: 's' }, { what: 'What the other mends meanwhile', value: round(played.seconds * chain(black, 'heals'), 0), unit: 'points' },
  ];

  // 2022.
  const ants = cellsOf(`${IN}/2022/Ant_Stats.txt`), modes = cellsOf(`${IN}/2022/Game_Modes.txt`), num = (of: ReadonlyMap<string, string>, at: string): number => Number(of.get(at));
  const LINES: Readonly<Record<string, { readonly line: string; readonly stats: readonly StatId[]; readonly zone: string; readonly says: string }>> = {
    Legs: { line: 'Legs', stats: ['stamina'], zone: 'limbs', says: 'More breath, never more speed: the host goes by one top speed for each caste' },
    Head: { line: 'Head', stats: ['carry'], zone: 'head', says: 'The muscles of her jaws and neck: what she lifts and holds up' },
    'Armor/Exoskeleton': { line: 'Shell', stats: ['health'], zone: 'body', says: 'Health, not armor: a share taken away on top of twice the health would be more than twice' },
    'Pinchers/Jaw': { line: 'Jaws', stats: ['bite'], zone: 'head', says: 'What a bite does, and one day how long she holds on' },
    'Special Attack': { line: 'Sting', stats: [], zone: 'abdomen', says: 'With the next one a single line, and nothing before there is a sting. Its venom ×1.5 at the most, its cooldown and its seconds never' },
    'DOT (Damage over Time)': { line: 'Sting', stats: [], zone: 'abdomen', says: 'As above: the registry’s `venom`' },
  };
  const skills: Row[] = [];
  for (let r = 5; r <= 10; r += 1) {
    const name = ants.get(`B${r}`)!, start = num(ants, `C${r}`), most = num(ants, `D${r}`), { line, stats: into, zone, says } = LINES[name], id = into.at(0), at = (n: number): number | null => (id === undefined ? null : round(trained({ points: { [id]: n } }, id), 3));
    skills.push({ skill: name, start2022: start, most2022: most, times2022: most / start, shareOfItsHalf: round(start / (r < 8 ? num(ants, 'C11') : num(ants, 'C12')), 3), line, stats: into.join(' + '), zone, zoneTakes: (WORKBOOK.zones.ant as Readonly<Record<string, number>>)[zone], at25: at(25), at50: at(50), at100: at(100), most: id === undefined ? 1.5 : at(1e9), says });
  }
  // And the one that sheet hadn't, for nobody was hungry in 2022.
  const half = (n: number): number => round(trained({ points: { food: n / 2 } }, 'food'), 3);
  skills.push({ skill: '(none)', start2022: null, most2022: null, times2022: null, shareOfItsHalf: null, line: 'Crop', stats: 'food + water', zone: 'abdomen', zoneTakes: WORKBOOK.zones.ant.abdomen, at25: half(25), at50: half(50), at100: half(100), most: half(1e9), says: 'A point counts half for each of the two' });
  const weights: Row[] = [];
  for (let r = 17; ants.has(`B${r}`); r += 1) weights.push({ ant: ants.get(`B${r}`)!, mg: num(ants, `C${r}`), health: num(ants, `D${r}`), healthPerMg: num(ants, `D${r}`) / num(ants, `C${r}`), timesLiveWorkerMass: round(num(ants, `C${r}`) / SET.massWorker, 1) });
  const xpAt = (level: number): number => num(modes, level <= 50 ? `E${level + 2}` : `G${level - 48}`);
  was = (cell) => ants.get(cell) ?? '?';
  xp2022 = String(xpAt(100));
  older.skills = skills;
  older.weights = weights;
  older.xp = [2, 5, 10, 25, 50, 100, 150].map((level) => ({ level, total2022: level <= 100 ? xpAt(level) : null, live: toLevel(level), livePlus1PercentPerLevel: toLevel(level, 0.01), nextLevelLive: level < HIGHEST_LEVEL ? xpFor(level) : null, earthworms: Math.round(toLevel(level) / PREY.earthworm.xp) }));

  // His "AI Ant Stats".
  const sheet = cellsOf(`${IN}/v02/Legacy_Ant_Stats.txt`), rows = Array.from({ length: 35 }, (_, i) => 8 + i), names = rows.map((r) => sheet.get(`C${r}`)!), specials = rows.map((r) => sheet.get(`G${r}`)!);
  older.legacy = rows.map((r, i) => {
    const n = (column: string): number => num(sheet, `${column}${r}`), dot = n('H') * n('I');
    return { cell: `C${r}`, ant: names[i], again: names.filter((x) => x === names[i]).length > 1, health: n('D'), armor: n('E'), attack: n('F'), special: specials[i], specialAgain: specials.filter((x) => x === specials[i]).length, dotPerSecond: n('H'), dotSeconds: n('I'), cooldown: n('J'), dotTotal: dot, dotInBites: round(dot / n('F'), 2), dotPerSecondOfCooldown: round(dot / n('J'), 2), tough: round((n('D') / (1 - n('E') / 100)) * n('F'), 0) };
  });
  const all = rows.map((r) => num(sheet, `J${r}`));
  waits = `${Math.min(...all)} to ${Math.max(...all)} s`;
  const fire = rows[names.indexOf('Fire Ant')], base = WORKBOOK.groups.ant.stats, ball = abilityRow('fireball');
  ai = (cell) => sheet.get(`${cell}${fire}`) ?? '?';
  older.fireAnt = ([['health ×10', num(sheet, `K${fire}`), base.health], ['armor, %', num(sheet, `E${fire}`), 100 * base.armor], ['attack ×10', num(sheet, `L${fire}`), base.attack], ['burn a second ×10', num(sheet, `M${fire}`), ball.effects[0].potency], ['burn, s', num(sheet, `I${fire}`), ball.effects[0].seconds], ['cooldown, s', num(sheet, `J${fire}`), ball.cooldown]] as const).map(([what, old, now]) => ({ what, aiAntStats: old, v02: now, same: Math.abs(old - now) < 1e-9 }));
}

// ---- The plan's own fighting weight and armor -----------------------------------------------

const plan = readFileSync('docs/BUILD-PLAN.md', 'utf8').split('\n'), planned = plan.find((l) => l.startsWith('| Fighting weight'))!.split('|').slice(2, 5).map((c) => c.split(',').map(Number));
const weight: Row[] = ANT_CASTES.flatMap((caste, c) => STAGE_KEYS.map((stage, s) => {
  const one = planned[0][4];
  return { caste, stage, buildPlan: planned[c][s], buildPlanShare: round(planned[c][s] / one, 3), workbookShare: round(chain(W(caste, stage), 'combatWeight', true) / chain(ADULT, 'combatWeight', true), 3), realMassShare: stage === 'adult' ? round({ worker: SET.massWorker, soldier: SET.massSoldier, flyer: SET.massFlyer }[caste] / SET.massWorker, 2) : null };
}));

// ---- One page of it ----------------------------------------------------------------------------

const l = (caste: AntCaste, stat: Stat, stage: StageKey = 'adult'): number => round(live(W(caste, stage), stat) as number, 2), b = (caste: AntCaste, stat: Stat, stage: StageKey = 'adult'): number => round(book(W(caste, stage), stat, true) as number, 2);
const three = (of: (c: AntCaste, s: Stat) => number, stat: Stat): string => ANT_CASTES.map((c) => of(c, stat)).join(' / ');
const shares = (from: typeof live | typeof book, stat: Stat): string => ANT_CASTES.map((c) => against(from(W(c), stat, true), from(ADULT, stat, true))).join(' / ');
const off = (stat: Stat): number => round(100 * Math.max(...(['soldier', 'flyer'] as const).map((c) => Math.abs((against(book(W(c), stat, true), bookOne(stat)) as number) / (against(live(W(c), stat), liveOne(stat)) as number) - 1))), 0);
const { wildMost, recruitedPoints, tameBonus } = WORKBOOK.rules, sting = abilityRow('sting').effects[0], most = (rank: 'wild' | 'player'): string => { const all = PAIRS.map(([, key]) => WORKBOOK.points[key][rank][1]); return `×${Math.min(...all)} to ×${Math.max(...all)}`; };
const conflicts: Row[] = [
  { topic: 'Health, adult W/S/F', live: three(l, 'health'), y2022: `${was('C11')} in three parts, up to ${was('D11')}`, aiAntStats: ai('D'), v02: three(b, 'health'), recommend: `Live. The castes stand to one another the same way, to within ${off('health')} %` },
  { topic: 'Bite, adult W/S/F', live: three(l, 'attack'), y2022: `${was('C8')}, up to ${was('D8')}`, aiAntStats: ai('F'), v02: three(b, 'attack'), recommend: 'Live. v0.2 makes the castes more alike' },
  { topic: 'Seconds between bites', live: String(ABILITIES.bite.cooldown), y2022: '-', aiAntStats: '-', v02: String(abilityRow('bite').cooldown), recommend: 'Live, it is played already. A number taken over from v0.2 has to be reckoned over to it' },
  { topic: 'Bite of a hatchling, of her adult’s', live: String(round(l('worker', 'attack', 'hatchling') / l('worker', 'attack'), 2)), y2022: '-', aiAntStats: '-', v02: String(WORKBOOK.growth.hatchling.times.attack), recommend: 'Live. Weight, when it comes, makes her weaker once more' },
  { topic: 'Lift W/S/F, Worker 1', live: shares(live, 'carry'), y2022: '-', aiAntStats: '-', v02: shares(book, 'carry'), recommend: 'Live, in mg. Species modifiers may go on top' },
  { topic: 'Top speed W/S/F, cm/s', live: three(l, 'speed'), y2022: '-', aiAntStats: '-', v02: three(b, 'speed'), recommend: 'Live. A Flyer as fast on foot as a Worker takes from the Worker what is hers' },
  { topic: 'Stamina', live: `${STAMINA} for all; castes and stages differ in how fast it goes and comes`, y2022: '-', aiAntStats: '-', v02: `W/S/F ${three(b, 'stamina')}, hatchling ${b('worker', 'stamina', 'hatchling')}; all as fast`, recommend: 'Live. What an attack costs is points, never a share of the most' },
  { topic: 'Breath back, % a second W/S/F', live: three(l, 'recovers'), y2022: '-', aiAntStats: '-', v02: three(b, 'recovers'), recommend: `Live. v0.2 is ${round(b('worker', 'recovers') / l('worker', 'recovers'), 1)} times as quick` },
  { topic: 'Armor', live: 'none; the registry has a multiplier for it', y2022: `health of a part, ${was('C7')}`, aiAntStats: `${ai('E')} %`, v02: `W/S/F ${three(b, 'armor')} of a hit, never over ${WORKBOOK.armorMost}`, recommend: 'v0.2’s share of a hit, once ants fight ants' },
  { topic: 'Weight', live: `real mass, ${SET.massWorker} / ${SET.massSoldier} / ${SET.massFlyer} mg, for falling only`, y2022: `${was('C17')} mg, and health by it`, aiAntStats: '-', v02: `rating ${three(b, 'combatWeight')}; ×${WORKBOOK.weight.least} to ×${WORKBOOK.weight.most}`, recommend: 'v0.2’s rule under a name of its own. Growth into attack or into weight, not both' },
  { topic: 'Venom', live: 'registry: how strong hers is; nothing uses it', y2022: `damage over time, ${was('C10')}`, aiAntStats: `${ai('H')} a second for ${ai('I')} s`, v02: `how much she feels; ${sting.potency} a second for ${sting.seconds} s from anybody`, recommend: 'Two names, `venom` and `venomTaken`, and what it does goes by her growth' },
  { topic: 'Special attack', live: `Fire Ball, ${ABILITIES.fireball.cooldown} s, not ready`, y2022: `one, ${was('C9')}`, aiAntStats: `one each, ${waits}`, v02: `${keysOf(WORKBOOK.abilities).length} abilities, one first for each species`, recommend: 'One each. The natural one first, the fantasy one behind `fantasyAbilities`' },
  { topic: 'Points', live: `less and less, to ×${trained({ points: { bite: 1e9 } }, 'bite')} or ×${trained({ points: { health: 1e9 } }, 'health')}; can’t be spent`, y2022: `×${Number(was('D5')) / Number(was('C5'))}`, aiAntStats: '-', v02: `straight on, players ${most('player')}, wild ${most('wild')}`, recommend: 'Live’s curve, for wild and recruited ones too' },
  { topic: 'Highest level, XP to it', live: `${HIGHEST_LEVEL}, ${toLevel(HIGHEST_LEVEL)}`, y2022: `100 in the table, ${xp2022}`, aiAntStats: '-', v02: `${wildMost}, recruited up to ${wildMost * (1 + tameBonus) + recruitedPoints}`, recommend: 'Live’s level. What it takes to get there is a question of its own' },
  { topic: 'First flight', live: `${ANT_KINDS.flyer.fliesFrom}`, y2022: '-', aiAntStats: '-', v02: `adolescent, ×${WORKBOOK.growth.adolescent.times.flight}`, recommend: 'Live' },
  { topic: 'Earthworm, of a Worker’s health', live: String(round(PREY.earthworm.health / l('worker', 'health'), 2)), y2022: '-', aiAntStats: '-', v02: String(WORKBOOK.groups.worm.stats.health / WORKBOOK.groups.ant.stats.health), recommend: 'Live, as long as she is meant to bring one down alone' },
];

const speciesNeutral = Object.values(SPECIES).every((s) => Object.values(s.modifiers).every((v) => v === 1));
write('compare', {
  study: 'The game, Joshua’s two older sheets and the Global Creature Stats side by side',
  says: 'Shares are against the same source’s own adult Worker of no particular species. Points of two sources are never to be compared.',
  hypothetical: ['every number of the workbook', 'points in Bite, Stamina and Carry', 'armor and weight', 'venom, torpor and all other effects', 'the upgrade lines in `skills`'],
  battlesPerMatchup: null,
}, { castes, casteByStage, stages, stats, between, duels, fields, ids, attacks, flat, doubled, breath, crowd, asleep, points, caps, strongest, spent, asked, heals, lacks, holding, weight, ...older, checks, conflicts }, {
  liveSpeciesAreAllNeutral: speciesNeutral, oneAntsStingsOverlap: ALONE, highestArmorOfAnyAdult: round(Math.max(...SPECIES_KEYS.flatMap((id) => keysOf(WORKBOOK.castes).filter((c) => (c === 'standard') !== (speciesRow(id).group === 'ant')).map((c) => WORKBOOK.groups[speciesRow(id).group as GroupKey].stats.armor * (speciesRow(id).times.armor ?? 1) * ((WORKBOOK.castes[c].times as Times).armor ?? 1)))), 3), olderSheetsRead: existsSync(IN),
  notInIdsJson: fields.filter((f) => f.inIdsJson === false).map((f) => f.field), abilitiesNobodyHasFirst: attacks.filter((a) => a.someoneHasItFirst === false).map((a) => a.id),
});
