/**
 * QUESTION 3: a juvenile with her three guardians, two grown Workers and a grown Soldier, against grown ants. She is the only one who counts: when she falls the battle is lost, whoever
 * else is left. The guardians come half a second to a second late and leave when they have a quarter of their health, as in `data/guards.json`.
 */
import guards from '../../src/game/data/guards.json';
import type { Fighter } from '../sim/battle';
import { ANT_CASTES } from '../sim/master';
import { liveSheet } from '../sim/sheet';
import { bout, cut, madeWith, rulesOf, sheetOf } from './combat-kit';
import { write, type Row } from './write';

type With = 'alone' | 'with guardians who help' | 'with guardians at full strength';
const LATE = [0.5, 0.75, 1];

function company(set: 'live' | 'workbook neutral', how: With): Fighter[] {
  if (how === 'alone') return [];
  // Only the game knows helping: every 1.2 s, 0.4 as hard, and it costs them no breath.
  const helps = how === 'with guardians who help';
  return (['worker', 'worker', 'soldier'] as const).map((caste, i) => ({ sheet: helps ? liveSheet({ species: 'ant.fire.red', caste, helps }) : sheetOf(set, { caste }), guards: true, leaves: guards.hurt.quits, late: LATE[i] }));
}

export function guardians(): void {
  const rows: Row[] = [];
  for (const set of ['live', 'workbook neutral'] as const) for (const young of ANT_CASTES) for (const many of [1, 2, 3]) for (const foe of ANT_CASTES) {
    if (young !== 'worker' && many > 1) continue;
    for (const how of ['alone', 'with guardians who help', 'with guardians at full strength'] as const) {
      if (how === 'with guardians who help' && set !== 'live') continue;
      for (const hunts of how === 'alone' ? [false] : [false, true]) for (const she of ['fights', 'runs at once'] as const) {
        const juvenile: Fighter = { sheet: sheetOf(set, { caste: young, stage: 'juvenile' }), ...(she === 'fights' ? {} : { leaves: 1 }) }, foes: Fighter[] = Array.from({ length: many }, () => ({ sheet: sheetOf(set, { caste: foe }), hunts }));
        const r = bout(`guardians ${set} ${young} ${how} ${she} v ${many} ${foe} ${hunts}`, [juvenile, ...company(set, how)], foes, rulesOf(set));
        rows.push({
          ruleSet: set, juvenile: young, how, she, foes: `${many} ${foe}${many > 1 ? 's' : ''}`, foesGoFor: how === 'alone' ? 'her' : hunts ? 'her, past the guardians' : 'whoever is nearest',
          // Only she can have run away: the foes never do, and guardians count for nobody's end.
          sheSurvivesPercent: cut(r.wins + r.byFlight + r.byTime), foesBeatenPercent: r.wins, sheGotAwayPercent: r.byFlight, secondsMedian: r.seconds, foesDead: r.foeDead,
        });
      }
    }
  }
  write('combat-guards', {
    study: 'A juvenile and her guardians', says: '`sheSurvives`: the foes are dead, or she got away. Guardians who help bite every 1.2 s and 0.4 as hard, as the game has it (`HELP`); at full strength they bite as a player of their caste does.',
    hypothetical: ['any fight between two ants'], battlesPerMatchup: 1000,
  }, { guards: rows }, { madeWith: madeWith() });
}
