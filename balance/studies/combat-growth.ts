/**
 * QUESTION 2: what a stage is worth, what a level is worth, and which stat is the one to buy. The game's points and the workbook's are two curves and are asked separately.
 */
import type { StatId } from '../../src/game/life/life';
import type { Rules } from '../sim/battle';
import { ANT_CASTES, STAGE_KEYS, type AntCaste, type PointKey } from '../sim/master';
import { liveSheet, workbookSheet, type Sheet } from '../sim/sheet';
import { average, bout, cut, fair, madeWith, rulesOf, sheetOf, type Bout } from './combat-kit';
import { write, type Row } from './write';

type Sort = 'live' | 'workbook neutral' | 'workbook neutral, stamina corrected';
const SORTS: readonly Sort[] = ['live', 'workbook neutral', 'workbook neutral, stamina corrected'];
const rules = (sort: Sort): Partial<Rules> => rulesOf(sort === 'live' ? 'live' : 'workbook neutral');
const told = ({ wins, from, to, draws, seconds, healthWhenWon, foeHealthWhenLost }: Bout): Row => ({ winsPercent: wins, from, to, drawsPercent: draws, secondsMedian: seconds, healthLeftWhenWon: healthWhenWon, foeHealthLeftWhenLost: foeHealthWhenLost });

/** Within a caste every stage against every younger one; between two castes an adult against all that are younger. */
function stages(): Row[] {
  const rows: Row[] = [];
  for (const set of ['live', 'workbook neutral'] as const) for (const caste of ANT_CASTES) for (const other of ANT_CASTES) STAGE_KEYS.forEach((stage, i) => {
    if (caste !== other && stage !== 'adult') return;
    for (const younger of STAGE_KEYS.slice(0, i)) rows.push({
      ruleSet: set, older: `${stage} ${caste}`, younger: `${younger} ${other}`, sameCaste: caste === other, stagesApart: i - STAGE_KEYS.indexOf(younger),
      ...told(bout(`stages ${set} ${stage} ${caste} v ${younger} ${other}`, [{ sheet: sheetOf(set, { caste, stage }) }], [{ sheet: sheetOf(set, { caste: other, stage: younger }) }], rules(set))),
    });
  });
  return rows;
}

/** How many of the younger ones are a match for one adult of their caste, up to eight. */
function crowds(): Row[] {
  const rows: Row[] = [];
  for (const set of ['live', 'workbook neutral'] as const) for (const caste of ANT_CASTES) for (const younger of STAGE_KEYS.slice(0, 4)) {
    const adult = [{ sheet: sheetOf(set, { caste }) }], young = { sheet: sheetOf(set, { caste, stage: younger }) };
    let row: Row = { ruleSet: set, adult: caste, younger, needed: null, winsPercent: null, dead: null };
    for (let n = 1; n <= 8 && row.needed === null; n++) {
      const r = bout(`crowds ${set} ${n} ${younger} ${caste}`, Array.from({ length: n }, () => young), adult, rules(set));
      if (fair(r) >= 50) row = { ...row, needed: n, winsPercent: r.wins, dead: r.dead };
    }
    rows.push(row);
  }
  return rows;
}

// ---- Points --------------------------------------------------------------------------

const BUILDS = ['nothing', 'health', 'bite', 'stamina', 'half health, half bite', 'a third each of the three', 'evenly over all'] as const;
type Build = (typeof BUILDS)[number];
const LIVE: Readonly<Record<Build, readonly StatId[]>> = {
  nothing: ['health'], health: ['health'], bite: ['bite'], stamina: ['stamina'], 'half health, half bite': ['health', 'bite'], 'a third each of the three': ['health', 'bite', 'stamina'], 'evenly over all': ['health', 'bite', 'stamina', 'food', 'water', 'carry'],
};
const BOOK: Readonly<Record<Build, readonly PointKey[]>> = {
  nothing: ['health'], health: ['health'], bite: ['attack'], stamina: ['stamina'], 'half health, half bite': ['health', 'attack'], 'a third each of the three': ['health', 'attack', 'stamina'], 'evenly over all': ['health', 'attack', 'stamina', 'food', 'water', 'carry', 'air'],
};
/** Whole points, and those left over go to the first ones. */
function share<K extends string>(points: number, over: readonly K[]): Partial<Record<K, number>> {
  const each = Math.floor(points / over.length), left = points - each * over.length;
  return Object.fromEntries(over.map((k, i) => [k, each + (i < left ? 1 : 0)])) as Partial<Record<K, number>>;
}
function built(sort: Sort, caste: AntCaste, level: number, build: Build): Sheet {
  const points = build === 'nothing' ? 0 : level - 1;
  if (sort === 'live') return liveSheet({ species: 'ant.fire.red', caste, level, points: share(points, LIVE[build]) });
  return workbookSheet({ species: 'ant.fire.red', caste, level, times: {}, points: share(points, BOOK[build]), staminaBy: sort === 'workbook neutral' ? 'max' : 'base' });
}

const LEVELS = [1, 25, 50, 100, 150] as const;
function levels(): Row[] {
  return SORTS.flatMap((sort) => ANT_CASTES.flatMap((caste) => LEVELS.flatMap((level, i) => LEVELS.slice(0, i).map((lower) => ({
    ruleSet: sort, caste, higher: level, lower, ...told(bout(`levels ${sort} ${caste} ${level} v ${lower}`, [{ sheet: built(sort, caste, level, 'evenly over all') }], [{ sheet: built(sort, caste, lower, 'evenly over all') }], rules(sort))),
  })))));
}

/** Level 11 is there for what the first ten points are worth. */
function builds(): { readonly pairs: Row[]; readonly ranking: Row[] } {
  const pairs: Row[] = [], ranking: Row[] = [];
  for (const sort of SORTS) for (const level of [11, 50, 100, 150]) for (const caste of ANT_CASTES) {
    const wins = new Map<Build, number[]>(BUILDS.map((b) => [b, []])), first = new Map<Build, number>();
    BUILDS.forEach((a, i) => {
      for (const b of BUILDS.slice(i + 1)) {
        const r = bout(`builds ${sort} ${caste} ${level} ${a} v ${b}`, [{ sheet: built(sort, caste, level, a) }], [{ sheet: built(sort, caste, level, b) }], rules(sort));
        pairs.push({ ruleSet: sort, caste, level, a, b, ...told(r) });
        wins.get(a)?.push(fair(r));
        wins.get(b)?.push(100 - fair(r));
        if (a === 'nothing') first.set(b, cut(100 - fair(r)));
      }
    });
    for (const b of BUILDS) {
      const s = built(sort, caste, level, b);
      ranking.push({ ruleSet: sort, caste, level, build: b, averageWinsPercent: cut(average(wins.get(b) as number[])), vNothing: first.get(b) ?? null, health: cut(s.health, 0), bite: cut(s.attacks[s.attacks.length - 1].hit), stamina: cut(s.stamina, 0) });
    }
  }
  return { pairs, ranking };
}

export function growth(): void {
  const { pairs, ranking } = builds();
  write('combat-growth', {
    study: 'Stages, levels and points', says: 'Win % leaves draws out; averages and `vNothing` give half of them to each. A player has one point a level from level 2 on. `evenly over all`: over all six stats of the game, or all seven of the workbook.',
    hypothetical: ['any fight between two ants', 'points in Bite and Stamina: the game keeps them and they do nothing yet'], battlesPerMatchup: 1000,
  }, { stages: stages(), crowds: crowds(), levels: levels(), builds: pairs, 'builds-ranking': ranking }, { madeWith: madeWith() });
}
