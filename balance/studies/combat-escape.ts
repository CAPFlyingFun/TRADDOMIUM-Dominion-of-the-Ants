/**
 * QUESTION 5: who gets away from whom. She turns and runs at so much of her health, straight away from the other, who comes after her and bites whenever she is in reach. She has got away
 * once she is 40 cm off. A Flyer needs half a second to be in the air; the same Flyer without her wings is asked as well, for legs against legs.
 */
import { ANT_CASTES, type AntCaste } from '../sim/master';
import type { Sheet } from '../sim/sheet';
import { cut, each, isLive, madeWith, rulesOf, sheetOf, type RuleSet } from './combat-kit';
import { write, type Row } from './write';

export interface Flight { readonly turns: number; readonly gets: number; readonly wins: number; readonly seconds: number; readonly breath: number; readonly chasersBreath: number }
/** Of a thousand battles: how often it came to her turning, and % of those in which she got away. `at` 1: she runs as soon as she sees her, 12 cm off and fresh. */
export function flight(name: string, set: RuleSet, she: Sheet, chaser: Sheet, at: number): Flight {
  const times: number[] = [];
  let fled = 0, died = 0, wins = 0, breath = 0, chasers = 0;
  each(name, [{ sheet: she, leaves: at }], [{ sheet: chaser }], rulesOf(set), (r) => {
    if (r.won === 0) { wins += 1; return; }
    if (r.sides[0].fled > 0) { fled += 1; times.push(r.seconds); breath += r.sides[0].stamina; chasers += r.sides[1].stamina; } else died += 1;
  });
  times.sort((a, b) => a - b);
  const turns = fled + died;
  return { turns: cut(turns / 10), gets: turns === 0 ? 0 : cut((100 * fled) / turns), wins: cut(wins / 10), seconds: times.length === 0 ? 0 : cut(times[Math.floor(times.length / 2)]), breath: fled === 0 ? 0 : cut(breath / fled, 2), chasersBreath: fled === 0 ? 0 : cut(chasers / fled, 2) };
}

const RUNS = ['worker', 'soldier', 'flyer', 'flyer on foot'] as const;
export function escapes(): void {
  const rows: Row[] = [], tired: Row[] = [];
  for (const set of ['live', 'workbook neutral'] as const) for (const who of RUNS) for (const chaser of ANT_CASTES) {
    const caste = (who === 'flyer on foot' ? 'flyer' : who) as AntCaste, own = sheetOf(set, { caste }), she = who === 'flyer on foot' ? { ...own, flight: 0 } : own, other = sheetOf(set, { caste: chaser });
    for (const at of [0.25, 0.3, 0.4, 1]) {
      const f = flight(`escape ${set} ${who} from ${chaser} at ${at}`, set, she, other, at);
      rows.push({ ruleSet: set, she: who, from: chaser, turnsAt: at, speed: cut(who === 'flyer' ? she.flight : she.speed), chasersSpeed: cut(other.speed), winsBeforeThatPercent: f.wins, getsAwayPercent: f.gets, secondsMedian: f.seconds, breathLeft: f.breath, chasersBreathLeft: f.chasersBreath });
    }
    // Nobody ever tires: then only their legs decide.
    const fresh = (s: Sheet): Sheet => ({ ...s, runs: 0, attacks: s.attacks.map((a) => ({ ...a, costs: 0, needs: 0, saps: 0, effects: isLive(set) ? a.effects : a.effects.filter((e) => e.effect !== 'fatigue') })) }), f = flight(`escape tireless ${set} ${who} from ${chaser}`, set, fresh(she), fresh(other), 0.3);
    tired.push({ ruleSet: set, she: who, from: chaser, turnsAt: 0.3, getsAwayIfNobodyTiresPercent: f.gets, getsAwayPercent: rows.find((r) => r.ruleSet === set && r.she === who && r.from === chaser && r.turnsAt === 0.3)?.getsAwayPercent ?? null });
  }
  write('combat-escape', {
    study: 'Who gets away from whom', says: '`getsAwayPercent`: of the battles in which she turned to run (she may have won before it came to that). `turnsAt` 1: she runs at first sight, fresh and 12 cm ahead.',
    hypothetical: ['any fight between two ants', 'that whoever is 40 cm off has got away', 'a chaser who never saves her breath'], battlesPerMatchup: 1000,
  }, { escapes: rows, tired }, { madeWith: madeWith() });
}
