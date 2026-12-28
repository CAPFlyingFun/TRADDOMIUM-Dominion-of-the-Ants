/**
 * QUESTION 8, SECOND HALF: what each caste is good for in a fight, how many of one are worth one of another, and what it would take to bring them nearer to one another. Options, not a proposal.
 */
import type { Fighter } from '../sim/battle';
import { ANT_CASTES, WORKBOOK, type AntCaste, type Times } from '../sim/master';
import { liveWorm, workbookSheet, type Sheet } from '../sim/sheet';
import { numberOf } from '../../src/game/life/stats';
import { ANT_KINDS } from '../../src/game/ants/kinds';
import { bout, cut, fair, madeWith, rulesOf, sheetOf, type RuleSet } from './combat-kit';
import { write, type Row } from './write';

const SETS = ['live', 'workbook neutral'] as const;
const team = (sheet: Sheet, n: number): Fighter[] => Array.from({ length: n }, () => ({ sheet }));

/** What she is, side by side. Points of the two rule sets are on two scales. */
function sheets(): Row[] {
  return SETS.flatMap((set) => ANT_CASTES.map((caste) => {
    const s = sheetOf(set, { caste }), bite = s.attacks[s.attacks.length - 1], worm = bout(`castes worm ${caste}`, team(sheetOf('live', { caste }), 1), [{ sheet: liveWorm() }], rulesOf('live'));
    return {
      ruleSet: set, caste, health: cut(s.health, 0), armor: cut(s.armor, 3), bite: cut(bite.hit), biteEverySeconds: bite.cooldown, speed: cut(s.speed), flight: cut(s.flight), carry: set === 'live' ? ANT_KINDS[caste].carry : cut(((WORKBOOK.castes[caste].times as Times).carry ?? 1), 2), healsASecond: cut(s.heals, 2), breathBackASecond: cut(s.recovers, 2),
      foodLastsMinutes: set === 'live' ? numberOf(caste, 'lasts', 1) : null, secondsToKillTheEarthworm: set === 'live' ? worm.seconds : null,
    };
  }));
}

/** So many of one against one of another. */
function worth(): Row[] {
  const rows: Row[] = [];
  for (const set of SETS) for (const [many, one] of [['worker', 'soldier'], ['flyer', 'worker'], ['flyer', 'soldier']] as const) for (const n of [1, 2, 3, 4]) {
    const r = bout(`castes ${set} ${n} ${many} v 1 ${one}`, team(sheetOf(set, { caste: many }), n), team(sheetOf(set, { caste: one }), 1), rulesOf(set));
    rows.push({ ruleSet: set, many: `${n} ${many}${n > 1 ? 's' : ''}`, against: `1 ${one}`, winsPercent: r.wins, from: r.from, to: r.to, dead: r.dead, secondsMedian: r.seconds });
  }
  return rows;
}

/** Her caste's numbers changed by so much: `times` go on top of what she has. */
function changed(set: (typeof SETS)[number], caste: AntCaste, by: Times): Sheet {
  if (set === 'live') return sheetOf('live', { caste, times: by });
  const own = WORKBOOK.castes[caste].times as Record<string, number>, both = Object.fromEntries([...new Set([...Object.keys(own), ...Object.keys(by)])].map((k) => [k, (own[k] ?? 1) * ((by as Record<string, number>)[k] ?? 1)]));
  return workbookSheet({ species: 'ant.fire.red', caste, times: {}, casteTimes: both as Times });
}
type Option = Readonly<Partial<Record<AntCaste, Times>>>;
const OPTIONS: Readonly<Record<string, Option>> = {
  'as it is': {},
  'Soldier bites 10 % less': { soldier: { attack: 0.9 } },
  'Soldier bites 20 % less': { soldier: { attack: 0.8 } },
  'Soldier bites 30 % less': { soldier: { attack: 0.7 } },
  'Soldier bites 25 % less and has 10 % less health': { soldier: { attack: 0.75, health: 0.9 } },
  'Soldier bites 30 % less and has 10 % less health': { soldier: { attack: 0.7, health: 0.9 } },
  'Flyer bites 15 % more': { flyer: { attack: 1.15 } },
  'Flyer bites 30 % more': { flyer: { attack: 1.3 } },
  'Flyer bites 40 % more': { flyer: { attack: 1.4 } },
};
function options(): Row[] {
  const rows: Row[] = [];
  for (const set of SETS) for (const [option, by] of Object.entries(OPTIONS)) {
    const of = (caste: AntCaste): Sheet => changed(set, caste, by[caste] ?? {}), wins = (a: AntCaste, b: AntCaste): number => cut(fair(bout(`caste options ${set} ${option} ${a} v ${b}`, team(of(a), 1), team(of(b), 1), rulesOf(set as RuleSet))));
    rows.push({ ruleSet: set, option, workerVSoldier: wins('worker', 'soldier'), workerVFlyer: wins('worker', 'flyer'), flyerVSoldier: wins('flyer', 'soldier'), twoWorkersVSoldier: cut(fair(bout(`caste options ${set} ${option} two workers v soldier`, team(of('worker'), 2), team(of('soldier'), 1), rulesOf(set)))) });
  }
  return rows;
}

export function castes(): void {
  write('combat-castes', {
    study: 'What each caste is good for', says: '`worth` leaves draws out, `options` gives half of them to each.', hypothetical: ['any fight between two ants', 'every option'], battlesPerMatchup: 1000,
  }, { sheets: sheets(), worth: worth(), options: options() }, { madeWith: madeWith() });
}
