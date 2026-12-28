/**
 * QUESTION 1 AND 7: the twelve fire ants against one another, one to one, by each rule set; and whether the ranking of the species would be another one if a guess were another.
 */
import type { Rules } from '../sim/battle';
import { ANT_CASTES, FIRE_ANTS, SHORT, type AntCaste, type FireAnt } from '../sim/master';
import type { Sheet } from '../sim/sheet';
import { workbookSheet } from '../sim/sheet';
import { average, bout, cut, fair, isLive, madeWith, RULE_SETS, rulesOf, SAYS, sheetOf, turned, TWELVE, type Bout, type Character, type RuleSet } from './combat-kit';
import { write, type Row } from './write';

type Grid = ReadonlyMap<string, Bout>;
const key = (a: Character, b: Character): string => `${a.name} v ${b.name}`;

/** Everybody against everybody, a thousand battles each. */
export function twelveByTwelve(set: string, sheet: (c: Character) => Sheet, rules: Partial<Rules>): Grid {
  const all = new Map<string, Bout>();
  TWELVE.forEach((a, i) => {
    for (const b of TWELVE.slice(i)) {
      const r = bout(`${set}: ${key(a, b)}`, [{ sheet: sheet(a) }], [{ sheet: sheet(b) }], rules);
      all.set(key(a, b), r);
      if (a !== b) all.set(key(b, a), turned(r));
    }
  });
  return all;
}
export const matrixRows = (ruleSet: string, grid: Grid): Row[] => TWELVE.map((a) => ({ ruleSet, wins: a.name, ...Object.fromEntries(TWELVE.map((b) => [`v ${b.name}`, cut(fair(grid.get(key(a, b)) as Bout))])) }));
export const duelRows = (ruleSet: string, grid: Grid): Row[] => TWELVE.flatMap((a) => TWELVE.map((b) => {
  const { battles, wins, from, to, draws, seconds, p10, p90, healthWhenWon, stamina, foeStamina, dealt, taken } = grid.get(key(a, b)) as Bout;
  return { ruleSet, a: a.name, b: b.name, battles, winsPercent: cut(wins), from, to, drawsPercent: cut(draws), secondsMedian: seconds, secondsP10: p10, secondsP90: p90, healthLeftWhenWon: healthWhenWon, staminaLeft: stamina, foeStaminaLeft: foeStamina, dealt, taken };
}));

/** How each species does against the three others, within a caste and over all of them, and against everybody whatever her caste. */
export function speciesRows(ruleSet: string, grid: Grid): Row[] {
  return FIRE_ANTS.map((species) => {
    const mine = TWELVE.filter((c) => c.species === species), of = (caste: AntCaste | null): number => average(mine.filter((c) => caste === null || c.caste === caste).flatMap((a) => TWELVE.filter((b) => b.caste === a.caste && b !== a).map((b) => fair(grid.get(key(a, b)) as Bout))));
    return { ruleSet, species: SHORT[species], sameCaste: cut(of(null)), ...Object.fromEntries(ANT_CASTES.map((c) => [`${c}s`, cut(of(c))])), againstAllTwelve: cut(average(mine.flatMap((a) => TWELVE.map((b) => fair(grid.get(key(a, b)) as Bout))))) };
  });
}
export function casteRows(ruleSet: string, grid: Grid): Row[] {
  return ANT_CASTES.map((caste) => {
    const against = (other: AntCaste): number => cut(average(TWELVE.filter((c) => c.caste === caste).flatMap((a) => TWELVE.filter((b) => b.caste === other).map((b) => fair(grid.get(key(a, b)) as Bout)))));
    return { ruleSet, caste, vWorker: against('worker'), vSoldier: against('soldier'), vFlyer: against('flyer'), average: cut(average(ANT_CASTES.map(against))) };
  });
}
export function speciesPairRows(ruleSet: string, grid: Grid): Row[] {
  return ANT_CASTES.flatMap((caste) => FIRE_ANTS.map((species) => ({
    ruleSet, caste, wins: SHORT[species], ...Object.fromEntries(FIRE_ANTS.map((foe) => [`v ${SHORT[foe]}`, cut(fair(grid.get(key(...([species, foe].map((s) => TWELVE.find((c) => c.species === s && c.caste === caste)) as [Character, Character]))) as Bout))])),
  })));
}

export function duels(): void {
  const rows: Record<'duels' | 'matrix' | 'species' | 'castes' | 'species-pairs', Row[]> = { duels: [], matrix: [], species: [], castes: [], 'species-pairs': [] };
  for (const set of RULE_SETS) {
    const grid = twelveByTwelve(set, (c) => sheetOf(set, c), rulesOf(set));
    rows.duels.push(...duelRows(set, grid));
    rows.matrix.push(...matrixRows(set, grid));
    rows.species.push(...speciesRows(set, grid));
    rows.castes.push(...casteRows(set, grid));
    rows['species-pairs'].push(...speciesPairRows(set, grid));
  }
  // The four are one and the same in the game: not nearly, but to the last digit.
  const alike = (['live', 'workbook neutral'] as const).map((set) => ({ ruleSet: set, identical: ANT_CASTES.every((caste) => new Set(FIRE_ANTS.map((species) => JSON.stringify({ ...sheetOf(set, { species, caste }), name: '', key: '' }))).size === 1) }));
  write('combat-duels', {
    study: 'The twelve fire ants, one to one', says: 'Win % counts half of the draws in the matrix, species and caste tables, and leaves them out in `duels`.',
    hypothetical: ['any fight between two ants', 'missing', 'armor and weight', 'the workbook’s sting, venom and hit zones'], battlesPerMatchup: 1000,
  }, { ...rows, alike }, { ruleSets: SAYS, madeWith: madeWith() });
}

// ---- What if a guess is wrong --------------------------------------------------------

interface What { readonly name: string; readonly rules?: Partial<Rules>; readonly of?: (s: Sheet) => Sheet; readonly biteOnly?: boolean }
const WHATS: readonly What[] = [
  { name: 'as it is' },
  { name: '70 % of attacks land', rules: { hits: 0.7 } },
  { name: 'every attack lands', rules: { hits: 1 } },
  { name: 'no bleeding, no venom, no exhaustion', rules: { effects: false } },
  { name: 'every attacker has stacks of her own', rules: { stacksPer: 'attacker' } },
  { name: 'nothing counts for more on her head', rules: { multipliers: false } },
  { name: 'parts get hurt for good', rules: { injuries: true } },
  { name: 'nobody ever gets out of breath', of: (s) => ({ ...s, runs: 0, attacks: s.attacks.map((a) => ({ ...a, costs: 0, needs: 0, saps: 0 })) }) },
  { name: 'bites take none of their breath', of: (s) => ({ ...s, attacks: s.attacks.map((a) => ({ ...a, saps: 0 })) }) },
  { name: 'biting only, no sting', biteOnly: true },
  { name: 'half as quick to bite again', of: (s) => ({ ...s, attacks: s.attacks.map((a) => ({ ...a, cooldown: 2 * a.cooldown })) }) },
];

/** Same caste, each species against the three others, with one thing changed at a time. `times`: what is being tried in place of the workbook's modifiers. */
export function whatIf(sets: readonly RuleSet[], times: Readonly<Record<FireAnt, object>> | null): Row[] {
  return sets.flatMap((set) => WHATS.filter((w) => !(isLive(set) && (w.biteOnly === true || w.name.startsWith('bites take') || w.rules?.effects === false || w.rules?.stacksPer !== undefined))).map((w) => {
    const sheet = (species: FireAnt, caste: AntCaste): Sheet => {
      const s = w.biteOnly === true ? workbookSheet({ species, caste, times: times?.[species] ?? (set === 'workbook neutral' ? {} : undefined), uses: ['bite'] }) : sheetOf(set, { species, caste, times: times?.[species] });
      return w.of === undefined ? s : w.of(s);
    };
    const score = new Map<FireAnt, number[]>(FIRE_ANTS.map((s) => [s, []]));
    let farthest = 50;
    for (const caste of ANT_CASTES) FIRE_ANTS.forEach((a, i) => {
      for (const b of FIRE_ANTS.slice(i + 1)) {
        const r = bout(`what if ${set} ${times === null ? '' : 'tuned '}${w.name} ${caste} ${a} v ${b}`, [{ sheet: sheet(a, caste) }], [{ sheet: sheet(b, caste) }], { ...rulesOf(set), ...w.rules });
        score.get(a)?.push(fair(r));
        score.get(b)?.push(100 - fair(r));
        if (Math.abs(fair(r) - 50) > Math.abs(farthest - 50)) farthest = fair(r);
      }
    });
    const each = FIRE_ANTS.map((s) => [SHORT[s], cut(average(score.get(s) as number[]))] as const);
    return { ruleSet: set, whatIf: w.name, ...Object.fromEntries(each), ranking: [...each].sort((p, q) => q[1] - p[1]).map(([n]) => n.split(' ')[0]).join(' > '), mostOneSidedPair: cut(Math.max(farthest, 100 - farthest)) };
  }));
}

export function sensitivity(): void {
  write('combat-sensitivity', {
    study: 'Would the species rank otherwise if a guess were wrong?', says: 'Win % of each species against the three others of her caste, averaged over the castes, half of the draws to each. One thing is changed at a time.',
    hypothetical: ['any fight between two ants'], battlesPerMatchup: 1000,
  }, { species: whatIf(['live+species', 'live+species+armor', 'workbook'], null) }, { madeWith: madeWith() });
}
