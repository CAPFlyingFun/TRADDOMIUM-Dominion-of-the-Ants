/**
 * QUESTION 8: modifiers for the four species that make them different and leave them a match for one another, by the game's numbers and by the workbook's at once.
 *
 *   worth    what each single modifier is worth in a fight, one at a time
 *   search   every combination that keeps to a species' role, against an ant without any modifier; and then the best of the four together
 *   finish   the likeliest once more, in simple steps, every pair of them fought out, and with armor in the game as well
 *   tuned    the set that came of it (`PROPOSED`), twelve against twelve, before and after, with everything that might upset it
 *
 * THE ROLES ARE GIVEN, not searched for: a tank has more health and more armor and is slow, a forager is fast and slight, a carrier carries and is a little slow, and the balanced one bites a
 * little harder and pays for it. What is searched for is how much of each.
 */
import { ANT_CASTES, FIRE_ANTS, SHORT, speciesRow, type AntCaste, type FireAnt, type StageKey, type Times } from '../sim/master';
import type { Sheet } from '../sim/sheet';
import { duelRows, matrixRows, speciesPairRows, speciesRows, twelveByTwelve, whatIf } from './combat-duels';
import { flight } from './combat-escape';
import { bout, cut, fair, isLive, madeWith, rulesOf, sheetOf, type RuleSet } from './combat-kit';
import { write, type Row } from './write';

/** By the names of the game's own registry (`data/species.json`). */
export type Mods = Readonly<Partial<Record<'health' | 'armor' | 'bite' | 'venom' | 'speed' | 'stamina' | 'carry' | 'foodUse' | 'waterUse', number>>>;
const WORKBOOKS: Readonly<Record<keyof Mods, string | null>> = { health: 'health', armor: 'armor', bite: 'attack', venom: null, speed: 'speed', stamina: 'stamina', carry: 'carry', foodUse: 'foodDrain', waterUse: 'waterDrain' };
const timesOf = (m: Mods): Times => Object.fromEntries(Object.entries(m).flatMap(([k, v]) => { const to = WORKBOOKS[k as keyof Mods]; return to === null ? [] : [[to, v]]; }));
const saying = (m: Mods): string => Object.entries(m).filter(([, v]) => v !== 1).map(([k, v]) => `${k} ${v}`).join(', ');

type Set2 = 'live' | 'workbook neutral';
const SETS: readonly Set2[] = ['live', 'workbook neutral'];

// ---- What each is worth ---------------------------------------------------------------

export function worthOfEach(): void {
  const rows: Row[] = [];
  const stronger = (s: Sheet, by: number): Sheet => ({ ...s, attacks: s.attacks.map((a) => ({ ...a, effects: a.effects.map((e) => (e.effect === 'venom' ? { ...e, potency: e.potency * by } : e)) })) });
  for (const set of SETS) for (const what of ['health', 'attack', 'stamina', 'speed', 'armor', 'combatWeight', 'venom'] as const) {
    if (set === 'live' && (what === 'armor' || what === 'combatWeight' || what === 'venom')) continue;
    for (const by of [0.9, 0.95, 1.05, 1.1]) {
      const wins = ANT_CASTES.map((caste) => {
        const she = what === 'venom' ? stronger(sheetOf(set, { caste }), by) : sheetOf(set, { caste, times: { [what]: by } });
        return cut(fair(bout(`worth ${set} ${caste}`, [{ sheet: she }], [{ sheet: sheetOf(set, { caste }) }], rulesOf(set))));
      });
      rows.push({ ruleSet: set, modifier: what === 'attack' ? 'bite' : what, by, workers: wins[0], soldiers: wins[1], flyers: wins[2], average: cut((wins[0] + wins[1] + wins[2]) / 3) });
    }
  }
  // In the game a bite in reach always lands. Then there is hardly any chance left in a duel, and the smallest difference decides it.
  const always: Row[] = [];
  for (const hits of [1, 0.95, 0.85, 0.7]) for (const what of ['health', 'attack', 'speed'] as const) for (const by of [0.95, 0.975, 1.025, 1.05]) {
    const wins = ANT_CASTES.map((caste) => cut(fair(bout(`always ${hits} ${caste}`, [{ sheet: sheetOf('live', { caste, times: { [what]: by } }) }], [{ sheet: sheetOf('live', { caste }) }], { ...rulesOf('live'), hits }))));
    always.push({ ruleSet: 'live', attacksThatLand: hits, modifier: what === 'attack' ? 'bite' : what, by, workers: wins[0], soldiers: wins[1], flyers: wins[2] });
  }
  write('combat-worth', {
    study: 'What one modifier is worth', says: 'Win % of an ant with this one modifier against one of her caste without any, half of the draws to each. Always the same seeds, so that rows can be compared.',
    hypothetical: ['any fight between two ants'], battlesPerMatchup: 1000,
  }, { worth: rows, 'every-bite-lands': always }, { madeWith: madeWith() });
}

// ---- Looking for them -----------------------------------------------------------------

const MENUS: Readonly<Record<FireAnt, Readonly<Partial<Record<keyof Mods, readonly number[]>>>>> = {
  'ant.fire.red': { bite: [1.025, 1.05, 1.1], health: [0.9, 0.95, 0.975, 1], stamina: [0.9, 0.95, 1] },
  'ant.fire.southern': { speed: [1.1, 1.15], health: [0.9, 0.925, 0.95], bite: [0.95, 1, 1.025, 1.05], stamina: [1, 1.05, 1.1], armor: [0.9, 1] },
  'ant.fire.tropical': { carry: [1.2], health: [1, 1.025, 1.05], bite: [0.95, 0.975, 1, 1.025, 1.05], speed: [0.9, 0.95], stamina: [0.9, 0.95, 1, 1.05] },
  'ant.fire.black': { health: [1.05, 1.1, 1.15], armor: [1.05, 1.1, 1.15], bite: [0.85, 0.9, 0.925, 0.95], speed: [0.9, 0.95], stamina: [0.95, 1, 1.05] },
};
const every = (menu: Readonly<Partial<Record<keyof Mods, readonly number[]>>>): Mods[] => Object.entries(menu).reduce<Mods[]>((all, [k, values]) => all.flatMap((m) => values.map((v) => ({ ...m, [k]: v }))), [{}]);

interface Tried { readonly mods: Mods; readonly wins: readonly number[]; readonly off: number }
const CELLS = SETS.flatMap((set) => ANT_CASTES.map((caste) => ({ set, caste })));
const logit = (percent: number): number => { const p = Math.min(0.995, Math.max(0.005, percent / 100)); return Math.log(p / (1 - p)); };

export function search(): void {
  const known = new Map<string, number>(), ROUGH = 400;
  // The game knows no armor: whoever differs in that alone is the same ant there.
  const against = (set: Set2, caste: AntCaste, m: Mods): number => {
    const times = timesOf(isLive(set) ? { ...m, armor: 1, carry: 1 } : { ...m, carry: 1 }), key = `${set} ${caste} ${JSON.stringify(times)}`, had = known.get(key);
    if (had !== undefined) return had;
    const wins = fair(bout(`search ${set} ${caste}`, [{ sheet: sheetOf(set, { caste, times }) }], [{ sheet: sheetOf(set, { caste }) }], rulesOf(set), ROUGH));
    known.set(key, wins);
    return wins;
  };
  const best = {} as Record<FireAnt, Tried[]>, rows: Row[] = [];
  for (const species of FIRE_ANTS) {
    const all = every(MENUS[species]).map((mods) => { const wins = CELLS.map(({ set, caste }) => against(set, caste, mods)); return { mods, wins, off: Math.max(...wins.map((w) => Math.abs(w - 50))) }; }).sort((a, b) => a.off - b.off);
    best[species] = all.slice(0, 14);
    rows.push(...all.map(({ mods, wins, off }) => ({ species: SHORT[species], modifiers: saying(mods), ...Object.fromEntries(CELLS.map(({ set, caste }, i) => [`${isLive(set) ? 'live' : 'workbook'} ${caste}`, cut(wins[i])])), farthestFrom50: cut(off) })));
    console.log(SHORT[species], all.length, 'tried; best:', all.slice(0, 5).map((t) => `${saying(t.mods)} (${t.off.toFixed(1)})`).join(' | '));
  }
  // Four together: how two of them would do against each other follows, nearly, from how each does against the ant without modifiers.
  const sets: { readonly four: readonly Tried[]; readonly off: number }[] = [];
  for (const a of best[FIRE_ANTS[0]]) for (const b of best[FIRE_ANTS[1]]) for (const c of best[FIRE_ANTS[2]]) for (const d of best[FIRE_ANTS[3]]) {
    const four = [a, b, c, d];
    let off = 0;
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) CELLS.forEach((_, k) => { off = Math.max(off, Math.abs(100 / (1 + Math.exp(logit(four[j].wins[k]) - logit(four[i].wins[k]))) - 50)); });
    sets.push({ four, off });
  }
  sets.sort((a, b) => a.off - b.off);
  const together = sets.slice(0, 8).map(({ four, off }) => {
    const pairs: number[] = [], sum = FIRE_ANTS.map(() => 0);
    for (const { set, caste } of CELLS) for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      const w = fair(bout(`together ${set} ${caste} ${i} ${j}`, [{ sheet: sheetOf(set, { caste, times: timesOf(four[i].mods) }) }], [{ sheet: sheetOf(set, { caste, times: timesOf(four[j].mods) }) }], rulesOf(set)));
      pairs.push(w);
      sum[i] += w / 18;
      sum[j] += (100 - w) / 18;
    }
    return { ...Object.fromEntries(FIRE_ANTS.map((s, i) => [SHORT[s], saying(four[i].mods)])), ...Object.fromEntries(FIRE_ANTS.map((s, i) => [`${SHORT[s]} wins`, cut(sum[i])])), expectedFarthestPair: cut(50 + off), farthestPair: cut(Math.max(...pairs.map((p) => Math.max(p, 100 - p)))) };
  }).sort((a, b) => a.farthestPair - b.farthestPair);
  for (const t of together) console.log(JSON.stringify(t));
  write('combat-search', {
    study: 'The search for modifiers', says: '`tried`: every combination against an ant of her caste without modifiers, win % with half of the draws, 400 battles each and always the same seeds. `together`: the eight likeliest sets of four, the four against one another within each caste, 1,000 battles a pair.',
    hypothetical: ['any fight between two ants'], battlesPerMatchup: 1000,
  }, { tried: rows, together }, { menus: MENUS, madeWith: madeWith() });
}

/**
 * The second look: few and simple steps, and every pair really fought. The third way of counting is the game's numbers with armor, for the day it has some. A longer list in which nobody had more
 * stamina than another was tried first (1,848 sets): its best still had a pair at 69 to 31 in the game, Red against Black, so Black keeps the 5 % more stamina the workbook gives her.
 */
const SHORTLIST: Readonly<Record<FireAnt, readonly Mods[]>> = {
  'ant.fire.red': [{ bite: 1.05, health: 0.95 }, { bite: 1.05, health: 0.95, stamina: 0.975 }],
  'ant.fire.southern': [{ speed: 1.1, health: 0.95, armor: 0.9 }, { speed: 1.1, health: 0.95, bite: 1.025, armor: 0.9 }, { speed: 1.1, health: 0.975, armor: 0.9 }, { speed: 1.15, health: 0.95, armor: 0.9 }],
  'ant.fire.tropical': [{ carry: 1.2, health: 1.025, speed: 0.95 }, { carry: 1.2, health: 1.05, bite: 0.975, speed: 0.95 }, { carry: 1.2, bite: 1.025, speed: 0.95 }, { carry: 1.2, health: 1.05, speed: 0.9 }],
  'ant.fire.black': [{ health: 1.1, armor: 1.1, bite: 0.95, speed: 0.9, stamina: 1.05 }, { health: 1.1, armor: 1.05, bite: 0.95, speed: 0.9, stamina: 1.05 }, { health: 1.15, armor: 1.1, bite: 0.9, speed: 0.9, stamina: 1.05 }, { health: 1.1, armor: 1.1, bite: 0.95, speed: 0.9, stamina: 1.025 }],
};
export function finish(): void {
  const COUNTS = ['live+species', 'live+species+armor', 'workbook'] as const, known = new Map<string, number>();
  const pair = (set: (typeof COUNTS)[number], caste: AntCaste, i: number, j: number, a: Mods, b: Mods): number => {
    const of = (m: Mods): Times => timesOf({ ...m, carry: 1, ...(set === 'live+species' ? { armor: 1 } : {}) }), key = JSON.stringify([set, caste, i, j, of(a), of(b)]), had = known.get(key);
    if (had !== undefined) return had;
    const wins = fair(bout(`finish ${set} ${caste} ${i} ${j}`, [{ sheet: sheetOf(set, { caste, times: of(a) }) }], [{ sheet: sheetOf(set, { caste, times: of(b) }) }], rulesOf(set)));
    known.set(key, wins);
    return wins;
  };
  const all: { readonly four: readonly Mods[]; readonly worst: readonly number[]; readonly means: readonly (readonly number[])[]; readonly score: number }[] = [];
  for (const a of SHORTLIST[FIRE_ANTS[0]]) for (const b of SHORTLIST[FIRE_ANTS[1]]) for (const c of SHORTLIST[FIRE_ANTS[2]]) for (const d of SHORTLIST[FIRE_ANTS[3]]) {
    const four = [a, b, c, d], worst: number[] = [], means: number[][] = [];
    for (const set of COUNTS) {
      const sum = [0, 0, 0, 0];
      let most = 50;
      for (const caste of ANT_CASTES) for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
        const w = pair(set, caste, i, j, four[i], four[j]);
        sum[i] += w / 9;
        sum[j] += (100 - w) / 9;
        most = Math.max(most, w, 100 - w);
      }
      worst.push(most);
      means.push(sum);
    }
    // What the game has comes first and what it may have one day counts for half.
    all.push({ four, worst, means, score: Math.max(worst[0], worst[2]) + 0.5 * Math.max(0, worst[1] - 60) });
  }
  all.sort((x, y) => x.score - y.score);
  const rows = all.slice(0, 40).map(({ four, worst, means, score }) => ({
    ...Object.fromEntries(FIRE_ANTS.map((s, i) => [SHORT[s], saying(four[i])])), farthestPairLive: cut(worst[0]), farthestPairLiveWithArmor: cut(worst[1]), farthestPairWorkbook: cut(worst[2]), score: cut(score),
    ...Object.fromEntries(COUNTS.map((set, k) => [`averages ${set}`, means[k].map((m) => cut(m)).join(' / ')])),
  }));
  for (const r of rows.slice(0, 8)) console.log(JSON.stringify(r));
  write('combat-finish', {
    study: 'The second look at the modifiers', says: 'Every set of four out of a short list of simple ones, half of the draws to each. The 40 best. Averages: Red / Southern / Tropical / Black, against the other three of her caste.',
    hypothetical: ['any fight between two ants', 'armor'], battlesPerMatchup: 1000,
  }, { best: rows }, { tried: all.length, shortlist: SHORTLIST, madeWith: madeWith() });
}

// ---- What came of it ------------------------------------------------------------------

/** The best set of `finish`: what the game has now came first, the workbook with it, armor in the game for half. */
export const PROPOSED: Readonly<Record<FireAnt, Mods>> = {
  'ant.fire.red': { bite: 1.05, health: 0.95 },
  'ant.fire.southern': { speed: 1.1, health: 0.95, bite: 1.025, armor: 0.9 },
  'ant.fire.tropical': { carry: 1.2, health: 1.025, speed: 0.95 },
  'ant.fire.black': { health: 1.1, armor: 1.05, bite: 0.95, speed: 0.9, stamina: 1.05 },
};

export function tuned(): void {
  const times = Object.fromEntries(FIRE_ANTS.map((s) => [s, timesOf(PROPOSED[s])])) as unknown as Record<FireAnt, Times>, rows: Record<'matrix' | 'duels' | 'species' | 'species-pairs', Row[]> = { matrix: [], duels: [], species: [], 'species-pairs': [] };
  const summary: Row[] = [];
  // Before: the workbook's modifiers. After: these. The armored one is the game's numbers with the workbook's armor and weight on top.
  for (const [label, set, own] of [['live, before', 'live+species', false], ['live, after', 'live+species', true], ['live with armor, before', 'live+species+armor', false], ['live with armor, after', 'live+species+armor', true], ['workbook, before', 'workbook', false], ['workbook, after', 'workbook', true]] as const) {
    const grid = twelveByTwelve(`tuned ${label}`, ({ species, caste }) => sheetOf(set as RuleSet, { species, caste, times: own ? times[species] : undefined }), rulesOf(set));
    const pairs = speciesPairRows(label, grid), mean = speciesRows(label, grid);
    rows.matrix.push(...matrixRows(label, grid));
    rows.duels.push(...duelRows(label, grid));
    rows.species.push(...mean);
    rows['species-pairs'].push(...pairs);
    const all = pairs.flatMap((r) => FIRE_ANTS.filter((f) => SHORT[f] !== r.wins).map((f) => r[`v ${SHORT[f]}`] as number));
    summary.push({ ruleSet: label, ...Object.fromEntries(mean.map((r) => [r.species as string, r.sameCaste])), mostOneSidedPair: Math.max(...all), pairsWithin40To60: `${all.filter((w) => w >= 50 && w <= 60).length} of ${all.filter((w) => w >= 50).length}` });
  }
  // Southern may lose a standing fight if she can leave it.
  const leaving: Row[] = [];
  for (const [label, set, own] of [['live, before', 'live+species', false], ['live, after', 'live+species', true], ['workbook, before', 'workbook', false], ['workbook, after', 'workbook', true]] as const) for (const caste of ['worker', 'soldier'] as const) for (const she of FIRE_ANTS) for (const at of [0.3, 1]) {
    const sheet = (species: FireAnt): Sheet => sheetOf(set, { species, caste, times: own ? times[species] : undefined });
    leaving.push({ ruleSet: label, caste, she: SHORT[she], turnsAt: at, ...Object.fromEntries(FIRE_ANTS.map((foe) => [`from ${SHORT[foe]}`, foe === she ? null : flight(`tuned leaving ${label} ${caste} ${she} from ${foe} at ${at}`, set, sheet(she), sheet(foe), at).gets])) });
  }
  // Younger ones: the same modifiers on other numbers.
  const ages: Row[] = [];
  for (const set of ['live', 'workbook'] as const) for (const stage of ['hatchling', 'juvenile', 'adolescent', 'subadult'] as readonly StageKey[]) {
    const sum = FIRE_ANTS.map(() => 0);
    let most = 50;
    for (const caste of ANT_CASTES) FIRE_ANTS.forEach((a, i) => FIRE_ANTS.slice(i + 1).forEach((b, k) => {
      const w = fair(bout(`tuned ages ${set} ${stage} ${caste} ${a} v ${b}`, [{ sheet: sheetOf(set, { species: a, caste, stage, times: times[a] }) }], [{ sheet: sheetOf(set, { species: b, caste, stage, times: times[b] }) }], rulesOf(set)));
      sum[i] += w / 9;
      sum[i + 1 + k] += (100 - w) / 9;
      most = Math.max(most, w, 100 - w);
    }));
    ages.push({ ruleSet: `${set}, after`, stage, ...Object.fromEntries(FIRE_ANTS.map((s, i) => [SHORT[s], cut(sum[i])])), mostOneSidedPair: cut(most) });
  }
  const proposed = FIRE_ANTS.map((s) => ({ species: SHORT[s], role: speciesRow(s).role, now: Object.entries(speciesRow(s).times).map(([k, v]) => `${k} ${v}`).join(', '), proposed: saying(PROPOSED[s]) }));
  write('combat-tuning', {
    study: 'Species modifiers: the workbook’s, and those proposed', says: 'Win % gives half of the draws to each. Before: the workbook’s own modifiers. After: the proposed ones, in the names of the game’s registry. `leaving`: % of the battles in which she turned to run at so much of her health that she got away (1: at first sight).',
    hypothetical: ['any fight between two ants', 'armor and weight'], battlesPerMatchup: 1000,
  }, { proposed, summary, ...rows, leaving, ages, 'what-if': whatIf(['live+species', 'workbook'], times) }, { proposedForTheRegistry: PROPOSED, madeWith: madeWith() });
}
