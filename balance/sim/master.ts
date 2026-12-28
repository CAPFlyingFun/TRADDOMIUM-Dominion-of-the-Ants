/**
 * THE NUMBERS A BATTLE ON PAPER IS MADE OF, out of `balance/master/`. `workbook.json` comes from the workbook by `balance/tools/from-workbook.py`, `ids.json` says what the game
 * calls the same things, and `assumptions.json` holds every guess. Nothing in `src/` reads any of them.
 *
 * Pure.
 */
import guesses from '../master/assumptions.json';
import ids from '../master/ids.json';
import workbook from '../master/workbook.json';
import type { SpeciesId } from '../../src/game/ants/species';

export type StatKey = keyof (typeof workbook)['groups']['ant']['stats'];
export type Times = Readonly<Partial<Record<StatKey | 'damageTaken', number>>>;
export type GroupKey = keyof typeof workbook.groups;
export type SpeciesKey = keyof typeof workbook.species;
export type CasteKey = 'standard' | 'worker' | 'soldier' | 'flyer';
export type StageKey = 'hatchling' | 'juvenile' | 'adolescent' | 'subadult' | 'adult';
export type AbilityKey = keyof typeof workbook.abilities;
export type EffectKey = 'bleed' | 'venom' | 'poison' | 'burn' | 'shock' | 'injury' | 'web' | 'fatigue' | 'fear';
export type PointKey = keyof typeof workbook.points;
export type Rank = 'wild' | 'player' | 'recruited';
export type Zone = 'body' | 'head' | 'abdomen' | 'limbs' | 'wings' | 'tail';

export interface AbilityRow {
  readonly name: string; readonly for: string; readonly nature: string; readonly times: number; readonly flat: number; readonly cooldown: number; readonly stamina: number; readonly theirStamina: number;
  readonly effects: readonly { readonly effect: string; readonly potency: number; readonly seconds: number }[];
  readonly torpor: { readonly atOnce: number; readonly slowly: number; readonly seconds: number; readonly stacks: number };
}
export interface SpeciesRow {
  readonly group: string; readonly lineage: string; readonly name: string; readonly latin: string; readonly role: string; readonly ability: string; readonly times: Times;
  readonly levelRates: Readonly<Record<Rank, number>>;
}

export const WORKBOOK = workbook;
export const GUESS = guesses;
export const IDS = ids;
export const speciesRow = (id: SpeciesKey): SpeciesRow => workbook.species[id] as unknown as SpeciesRow;
export const abilityRow = (id: AbilityKey): AbilityRow => workbook.abilities[id] as unknown as AbilityRow;

export const FIRE_ANTS = ['ant.fire.red', 'ant.fire.southern', 'ant.fire.tropical', 'ant.fire.black'] as const satisfies readonly SpeciesKey[];
export type FireAnt = (typeof FIRE_ANTS)[number];
export const ANT_CASTES = ['worker', 'soldier', 'flyer'] as const;
export type AntCaste = (typeof ANT_CASTES)[number];
export const STAGE_KEYS: readonly StageKey[] = ['hatchling', 'juvenile', 'adolescent', 'subadult', 'adult'];
export const SHORT: Readonly<Record<FireAnt, string>> = { 'ant.fire.red': 'Red Imported', 'ant.fire.southern': 'Southern', 'ant.fire.tropical': 'Tropical', 'ant.fire.black': 'Black Imported' };
/** The game's own name for it. */
export const inGame = (id: FireAnt): SpeciesId => ids.species[id] as SpeciesId;
export const lengthOf = (id: string): number => (guesses.lengthCm as unknown as Record<string, number>)[id] ?? guesses.lengthCm.otherwise;
