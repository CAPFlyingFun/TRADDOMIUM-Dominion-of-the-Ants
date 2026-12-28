/**
 * WHAT ONE FIGHTER COMES TO. Every way of getting there ends in the same `Sheet`, and from then on nobody multiplies anything any more: that is how growth and levels can't be
 * counted twice. Each layer signs its name (`layers`), and signing twice throws.
 *
 *   liveSheet      the game: her health, bite, pace and breath come out of the game's OWN functions, so this can't drift from it. Of no species in particular, as it was up to
 *                  v3.0.76, so that the studies of then still come to what they came to
 *                  `played`: as she is played now, of her own species, by the game's functions alone and with nothing put on top of it here
 *                  `times`: other species modifiers on top of the plain one, as the registry would apply them
 *                  `armored`: with armor and fighting weight, which the game hasn't got, taken from the workbook
 *   workbookSheet  the workbook's own chain: group × species × caste × stage, and then levels
 *
 * Pure.
 */
import { ABILITIES } from '../../src/game/abilities/table';
import { ANT_KINDS, bodyLength, canFly, flightSpeedOf, sprintSpeedOf, type Living } from '../../src/game/ants/kinds';
import { biteOf, HELP, PREY } from '../../src/game/fight/prey';
import { startOf } from '../../src/game/life/growth';
import type { StatId } from '../../src/game/life/life';
import { mostOf, numberOf, STAMINA } from '../../src/game/life/stats';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { abilityRow, GUESS, inGame, lengthOf, speciesRow, WORKBOOK, type AbilityKey, type AntCaste, type CasteKey, type EffectKey, type FireAnt, type PointKey, type Rank, type SpeciesKey, type StageKey, type StatKey, type Times, type Zone } from './master';

export interface Attack {
  readonly id: string;
  /** Points, before armor, weight and where it lands. */
  readonly hit: number;
  readonly cooldown: number;
  /** Points of her own stamina, what she has to have at the least, and the share of all of theirs it takes from whoever is hit. */
  readonly costs: number;
  readonly needs: number;
  readonly saps: number;
  readonly reach: number;
  /** `sting`: a hurt abdomen spoils it. */
  readonly sting: boolean;
  readonly effects: readonly { readonly effect: EffectKey; readonly potency: number; readonly seconds: number }[];
  readonly torpor: { readonly atOnce: number; readonly slowly: number; readonly seconds: number; readonly stacks: number };
  /** It hurts, and does nothing else that counts here: fear, webs and leaps are not played out. */
  readonly says?: string;
}

export interface Sheet {
  readonly name: string;
  readonly key: string;
  readonly rank: Rank;
  readonly level: number;
  readonly layers: readonly string[];
  readonly health: number;
  /** 0..0.8 of a hit. */
  readonly armor: number;
  /** Null: nobody has said, and it counts for nothing. */
  readonly weight: number | null;
  readonly stamina: number;
  readonly speed: number;
  /** 0: she has no wings that carry her. */
  readonly flight: number;
  readonly length: number;
  /** Points a second. */
  readonly heals: number;
  /** Points a second, standing; and flat out. */
  readonly recovers: number;
  readonly runs: number;
  readonly taken: Readonly<Record<'bleed' | 'venom' | 'poison' | 'burn' | 'shock' | 'injury' | 'web' | 'torpor' | 'damage', number>>;
  /** Out of breath she can't bite before a quarter of it is back, as in the game. The workbook says nothing of that. */
  readonly winded: boolean;
  /** Null: she can't be knocked out. */
  readonly torpor: { readonly most: number; readonly fadesAwake: number; readonly fadesAsleep: number } | null;
  readonly zones: Readonly<Partial<Record<Zone, number>>>;
  /** In the order she would rather. */
  readonly attacks: readonly Attack[];
  readonly nature: 'fights' | 'flees' | 'worm';
}

export type Points = Readonly<Partial<Record<StatId, number>>>;

class Layers {
  private readonly signed: string[] = [];
  sign(what: string): void {
    if (this.signed.includes(what)) throw new Error(`${what} is in it already`);
    this.signed.push(what);
  }
  get all(): readonly string[] {
    return this.signed;
  }
}

const NO_TORPOR = Object.freeze({ atOnce: 0, slowly: 0, seconds: 0, stacks: 1 });
const ALL_TAKEN = Object.freeze({ bleed: 1, venom: 1, poison: 1, burn: 1, shock: 1, injury: 1, web: 1, torpor: 1, damage: 1 });
const reachOf = (length: number): number => Math.max(GUESS.reach.least, GUESS.reach.lengths * length);
const zonesOf = (group: keyof typeof WORKBOOK.zones, wings: boolean): Partial<Record<Zone, number>> =>
  Object.fromEntries(Object.entries(WORKBOOK.zones[group]).filter(([zone, times]) => times > 0 && (zone !== 'wings' || wings)));

// ---- The game ----------------------------------------------------------------------

export interface LiveWho {
  readonly species: FireAnt;
  readonly caste: AntCaste;
  readonly stage?: StageKey;
  readonly level?: number;
  readonly points?: Points;
  /** With the modifiers of the game's own registry (`data/species.json`), as she is played. Then nothing else can be tried on her: a species counts once. */
  readonly played?: boolean;
  /** The workbook's species modifiers, on the game's numbers. */
  readonly modified?: boolean;
  /** Any others in their place, for trying things out. */
  readonly times?: Times;
  /** Armor and weight, which the game hasn't got yet. */
  readonly armored?: boolean;
  /** She helps somebody: a nestmate or a guardian bites every 1.2 s, 0.4 as hard. */
  readonly helps?: boolean;
}

export function liveSheet({ species, caste, stage = 'adult', level = 1, points = {}, played = false, modified = false, times: own, armored = false, helps = false }: LiveWho): Sheet {
  const layers = new Layers(), growth = startOf(stage), body: Living = { kind: caste, growth, points, ...(played ? { speciesId: inGame(species) } : {}) };
  // The game's functions have caste, stage and points in them already, and her species when she is played.
  layers.sign('caste');
  layers.sign('stage');
  layers.sign('levels');
  layers.sign('species');
  if (played && (modified || own !== undefined)) layers.sign('species');
  const times: Times = own ?? (modified ? speciesRow(species).times : {}), by = (what: StatKey): number => times[what] ?? 1;
  const { bite } = ABILITIES, length = bodyLength(body, DEFAULT_SETTINGS), stamina = mostOf(body, 'stamina') * by('stamina'), hit = biteOf(body) * by('attack') * (helps ? HELP.share : 1);
  const casteRow = WORKBOOK.castes[caste].times as Times, stageRow = WORKBOOK.growth[stage].times as Times, ant = WORKBOOK.groups.ant.stats;
  return {
    name: `${speciesRow(species).name.replace(' Fire Ant', '')} ${ANT_KINDS[caste].name}`, key: `${species}/${caste}/${stage}/${level}`, rank: 'player', level, layers: layers.all,
    health: mostOf(body, 'health') * by('health'),
    armor: armored ? Math.min(WORKBOOK.armorMost, ant.armor * by('armor') * (casteRow.armor ?? 1) * (stageRow.armor ?? 1)) : 0,
    weight: armored ? ant.combatWeight * by('combatWeight') * (casteRow.combatWeight ?? 1) * (stageRow.combatWeight ?? 1) : null,
    stamina, speed: sprintSpeedOf(body, DEFAULT_SETTINGS) * by('speed'), flight: canFly(body) ? flightSpeedOf(body, DEFAULT_SETTINGS) * by('flight') : 0, length,
    heals: numberOf(caste, 'heals', growth), recovers: numberOf(caste, 'recovers', growth), runs: numberOf(caste, 'rush', growth), taken: { ...ALL_TAKEN, venom: by('venomTaken') }, winded: true, torpor: null, zones: zonesOf('ant', caste === 'flyer'),
    attacks: [{ id: 'bite', hit, cooldown: helps ? HELP.every : (bite.cooldown ?? 0.6), costs: helps ? 0 : (bite.stamina ?? 0) * STAMINA, needs: helps ? 0 : (bite.needs ?? 0) * stamina, saps: 0, reach: Math.max(bite.least, (bite.range ?? 1) * length), sting: false, effects: [], torpor: NO_TORPOR }],
    nature: 'fights',
  };
}

/** The earthworm as the game has it: it can't hurt anybody, only throw them off and get away. */
export function liveWorm(size = 1): Sheet {
  const { health, heals, flees } = PREY.earthworm;
  return {
    name: 'Earthworm', key: `earthworm/${size}`, rank: 'wild', level: 1, layers: ['species', 'size'], health: Math.round(health * size), armor: 0, weight: null, stamina: 100, speed: flees, flight: 0, length: lengthOf('earthworm') * size, heals, recovers: 0, runs: 0,
    taken: ALL_TAKEN, winded: true, torpor: null, zones: { body: 1 }, attacks: [], nature: 'worm',
  };
}

// ---- The workbook ------------------------------------------------------------------

export interface BookWho {
  readonly species: SpeciesKey;
  readonly caste?: CasteKey;
  readonly stage?: StageKey;
  readonly rank?: Rank;
  /** Wild and players: 1..150. A recruited one: what it was in the wild. */
  readonly level?: number;
  readonly points?: Readonly<Partial<Record<PointKey, number>>>;
  /** Only for a recruited one: the points it won when it was tamed go where `points` go; these it has earned since. */
  readonly earned?: Readonly<Partial<Record<PointKey, number>>>;
  readonly bonusLevels?: number;
  /** Instead of the workbook's own species modifiers: what is being tried. `{}`: neutral. */
  readonly times?: Times;
  /** And of its caste's. */
  readonly casteTimes?: Times;
  /** What it uses, in the order it would rather. Left out: the species' own ability, then its bite. */
  readonly uses?: readonly AbilityKey[];
  /** `max`, as the workbook has it: an attack takes a share of ALL her stamina, so more stamina never buys another bite. `base`: the share is of what her group has. */
  readonly staminaBy?: 'max' | 'base';
}

const HURTS = new Set<string>(['bleed', 'venom', 'poison', 'burn', 'shock', 'injury', 'web', 'fatigue', 'fear']);

export function bookAttack(id: AbilityKey, attack: number, length: number, pool: number): Attack {
  const row = abilityRow(id);
  return {
    id, hit: attack * row.times + row.flat, cooldown: row.cooldown, costs: row.stamina * pool, needs: row.stamina * pool, saps: row.theirStamina, reach: id === 'fireball' ? GUESS.reach.fireball : reachOf(length), sting: id.startsWith('sting'),
    effects: row.effects.filter((e) => HURTS.has(e.effect)) as Attack['effects'], torpor: row.torpor,
  };
}

export function workbookSheet({ species, caste = 'standard', stage = 'adult', rank = 'player', level = 1, points = {}, earned = {}, bonusLevels = 0, times: own, casteTimes, uses, staminaBy = 'max' }: BookWho): Sheet {
  const layers = new Layers(), row = speciesRow(species), group = row.group as keyof typeof WORKBOOK.groups, isAnt = group === 'ant';
  if (isAnt === (caste === 'standard')) throw new Error(`${species} can’t be ${caste}`);
  const base = WORKBOOK.groups[group].stats, of: Times[] = [];
  layers.sign('group');
  layers.sign('species');
  of.push(own ?? row.times);
  layers.sign('caste');
  of.push(casteTimes ?? (WORKBOOK.castes[caste].times as Times));
  layers.sign('stage');
  of.push(WORKBOOK.growth[stage].times as Times);
  const at = (what: StatKey): number => of.reduce((v, t) => v * (t[what] ?? 1), base[what]);
  layers.sign('levels');
  const rates = WORKBOOK.points, rules = WORKBOOK.rules, first = rank === 'recruited' ? 'wild' : rank;
  const grown = (what: PointKey): number => {
    const [each, most] = rates[what][first], before = Math.min(most, 1 + (points[what] ?? 0) * each * row.levelRates[first]);
    if (rank !== 'recruited') return before;
    const [more, top] = rates[what].recruited;
    return before * Math.min(top, 1 + (earned[what] ?? 0) * more * row.levelRates.recruited);
  };
  const health = at('health') * grown('health'), stamina = at('stamina') * grown('stamina'), attack = at('attack') * grown('attack'), length = lengthOf(species) * 1;
  const long = isAnt ? bodyLength({ kind: caste as AntCaste, growth: startOf(stage) }, DEFAULT_SETTINGS) : length, flight = at('flight');
  const sleepy = rank === 'player' ? Math.min(rules.playerTorporMost, 1 + (level - 1) * rules.playerTorporPerLevel) : Math.min(rules.wildTorporMost, 1 + (level + bonusLevels - 1) * rules.wildTorporPerLevel);
  const pool = staminaBy === 'max' ? stamina : base.stamina * ((WORKBOOK.growth[stage].times as Times).stamina ?? 1);
  const all: AbilityKey[] = [...(uses ?? [...new Set([row.ability as AbilityKey, 'bite' as const])])], can = all.filter((id) => { const a = abilityRow(id); return id === 'thrash' || a.times > 0 && attack > 0; });
  return {
    name: isAnt ? `${row.name.replace(' Fire Ant', '')} ${caste[0].toUpperCase()}${caste.slice(1)}` : row.name, key: `${species}/${caste}/${stage}/${rank}${level}`, rank, level, layers: layers.all,
    health, armor: Math.min(WORKBOOK.armorMost, at('armor')), weight: at('combatWeight'), stamina, speed: at('speed'), flight: isAnt && caste !== 'flyer' ? 0 : flight, length: long, heals: at('heals'), recovers: at('recovers') * stamina, runs: at('moveDrain') * stamina,
    taken: { bleed: at('bleedTaken'), venom: at('venomTaken'), poison: at('poisonTaken'), burn: at('burnTaken'), shock: at('shockTaken'), injury: at('injuryTaken'), web: at('webTaken'), torpor: at('torporTaken'), damage: (own ?? row.times).damageTaken ?? 1 },
    winded: false, torpor: { most: at('torpor') * sleepy, fadesAwake: at('torporFadesAwake'), fadesAsleep: at('torporFadesAsleep') }, zones: zonesOf(group, isAnt ? caste === 'flyer' : flight > 0),
    attacks: can.map((id) => bookAttack(id, attack, long, pool)), nature: group === 'worm' ? 'worm' : can.length === 0 || group === 'aphid' || group === 'fly' || group === 'butterfly' ? 'flees' : 'fights',
  };
}
