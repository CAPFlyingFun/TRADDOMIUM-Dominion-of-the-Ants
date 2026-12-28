/**
 * WHAT ALL THE COMBAT STUDIES SHARE: who fights by which numbers, how two are matched, and how a result is told.
 *
 * Pure, but for reading the simulator's own files for their fingerprint.
 */
import { readFileSync } from 'node:fs';
import { battle, type Fighter, type Result, type Rules } from '../sim/battle';
import { BATTLES, many, wilson } from '../sim/many';
import { ANT_CASTES, FIRE_ANTS, SHORT, type AntCaste, type FireAnt, type StageKey, type Times } from '../sim/master';
import { rngOf, seedOf } from '../sim/rng';
import { liveSheet, workbookSheet, type Sheet } from '../sim/sheet';

/** The ways of counting that are kept apart. Points of one are never compared with points of another. */
export type RuleSet = 'live' | 'live+species' | 'live+species+armor' | 'workbook neutral' | 'workbook';
export const RULE_SETS: readonly RuleSet[] = ['live', 'live+species', 'live+species+armor', 'workbook neutral', 'workbook'];
export const SAYS: Readonly<Record<RuleSet, string>> = {
  live: 'the game’s own numbers (v3.0.72), all species alike, one health bar, no armor, no zones',
  'live+species': 'the same with the workbook’s species modifiers on health, bite, speed and stamina',
  'live+species+armor': 'the same with the workbook’s armor and fighting weight as well, which the game hasn’t got',
  'workbook neutral': 'the workbook’s own scale, every species modifier left out',
  workbook: 'the workbook’s own scale and its own species modifiers',
};
export const isLive = (set: RuleSet): boolean => set.startsWith('live');
/** The game has one health bar and nothing counts for more on her head; the workbook has a page for that. */
export const rulesOf = (set: RuleSet): Partial<Rules> => (isLive(set) ? { multipliers: false } : {});

export interface Who {
  readonly species?: FireAnt;
  readonly caste: AntCaste;
  readonly stage?: StageKey;
  /** Instead of the species' modifiers of that rule set. */
  readonly times?: Times;
}
export function sheetOf(set: RuleSet, { species = 'ant.fire.red', caste, stage = 'adult', times }: Who): Sheet {
  if (isLive(set)) return liveSheet({ species, caste, stage, modified: set !== 'live', armored: set === 'live+species+armor', times });
  return workbookSheet({ species, caste, stage, times: times ?? (set === 'workbook neutral' ? {} : undefined) });
}

/** One pair as the first of the two sees it. Shares 0..1; `seconds`: the median. */
export interface Bout {
  readonly battles: number;
  readonly wins: number;
  readonly from: number;
  readonly to: number;
  readonly losses: number;
  readonly draws: number;
  readonly seconds: number;
  readonly p10: number;
  readonly p90: number;
  readonly healthWhenWon: number;
  readonly foeHealthWhenLost: number;
  readonly stamina: number;
  readonly foeStamina: number;
  readonly dealt: number;
  readonly taken: number;
  /** How many of each side, per battle. */
  readonly fled: number;
  readonly foeFled: number;
  readonly dead: number;
  readonly foeDead: number;
  /** % of battles that ended because a side had run away. */
  readonly byFlight: number;
  readonly byTime: number;
}
export const cut = (v: number, n = 1): number => Number(v.toFixed(n));

export function bout(name: string, a: readonly Fighter[], b: readonly Fighter[], rules: Partial<Rules> = {}, battles = BATTLES): Bout {
  const { sides: [me, foe], draws, seconds, by } = many(name, a, b, rules, battles);
  return {
    battles, wins: me.wins, from: me.from, to: me.to, losses: foe.wins, draws, seconds: seconds.median, p10: seconds.p10, p90: seconds.p90, healthWhenWon: me.healthWon, foeHealthWhenLost: foe.healthWon,
    stamina: me.stamina, foeStamina: foe.stamina, dealt: cut(me.dealt, 0), taken: cut(foe.dealt, 0), fled: me.fled, foeFled: foe.fled, dead: me.dead, foeDead: foe.dead, byFlight: by.flight, byTime: by.time,
  };
}
/** The same battles as the other one sees them. */
export const turned = (b: Bout): Bout => {
  const [from, to] = wilson((b.losses * b.battles) / 100, b.battles);
  return { ...b, wins: b.losses, losses: b.wins, from: cut(100 * from), to: cut(100 * to), healthWhenWon: b.foeHealthWhenLost, foeHealthWhenLost: b.healthWhenWon, stamina: b.foeStamina, foeStamina: b.stamina, dealt: b.taken, taken: b.dealt, fled: b.foeFled, foeFled: b.fled, dead: b.foeDead, foeDead: b.dead };
};
/** Draws are nobody's, so of two who are alike each wins a little less than half. Half of the draws to each makes that 50 again. */
export const fair = (b: Bout): number => b.wins + b.draws / 2;

/** One battle after another, for whoever has to look at each. `again`: the same battle by the same seed with something else asked of it, such as to stop sooner: up to there it goes the same way. */
export function each(name: string, a: readonly Fighter[], b: readonly Fighter[], rules: Partial<Rules>, look: (r: Result, again: (over: Partial<Rules>) => Result) => void, battles = BATTLES): void {
  const from = seedOf(name);
  for (let i = 0; i < battles; i++) {
    const go = (over: Partial<Rules>): Result => battle(a, b, rngOf(from + Math.imul(i, 2654435761)), { ...rules, ...over });
    look(go({}), go);
  }
}

export interface Character { readonly species: FireAnt; readonly caste: AntCaste; readonly name: string }
export const CASTE_NAMES: Readonly<Record<AntCaste, string>> = { worker: 'Worker', soldier: 'Soldier', flyer: 'Flyer' };
/** The twelve you can be: four species, three castes. */
export const TWELVE: readonly Character[] = ANT_CASTES.flatMap((caste) => FIRE_ANTS.map((species) => ({ species, caste, name: `${SHORT[species].replace(' Imported', '')} ${CASTE_NAMES[caste]}` })));

export const average = (all: readonly number[]): number => (all.length === 0 ? 0 : all.reduce((a, b) => a + b, 0) / all.length);

/** A number for the simulator and the master data as they are now. A result with another one is out of date. */
export const madeWith = (): string => (['sim/battle.ts', 'sim/many.ts', 'sim/master.ts', 'sim/rng.ts', 'sim/sheet.ts', 'master/workbook.json', 'master/assumptions.json'].reduce((h, f) => seedOf(`${h}${readFileSync(`balance/${f}`, 'utf8')}`), 0)).toString(16);
