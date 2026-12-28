/**
 * QUESTION 4: how many it takes. The workbook's bigger animals against more and more ants, which is all hypothetical; and the game's own earthworm, which is not.
 *
 * WHAT TO KNOW FIRST: an animal of the workbook goes for one ant at a time and has no attack that hits several, so of a group only one is ever being hurt, while all of them bite.
 */
import type { Fighter } from '../sim/battle';
import { ANT_CASTES, speciesRow, type SpeciesKey } from '../sim/master';
import { liveWorm, workbookSheet, type Sheet } from '../sim/sheet';
import { bout, cut, each, madeWith, rulesOf, sheetOf } from './combat-kit';
import { write, type Row } from './write';

const ANIMALS: readonly SpeciesKey[] = ['aphid.pea', 'worm.earth', 'spider.jumping', 'spider.wolf', 'spider.tarantula', 'beetle.stag', 'beetle.rhino', 'beetle.tiger', 'beetle.bombardier', 'scorpion.bark', 'scorpion.emperor', 'centipede.giant', 'mantis.praying'];
const SIZES: Readonly<Record<'worker' | 'soldier', readonly number[]>> = { worker: [1, 2, 3, 5, 8, 12], soldier: [1, 2, 3, 4, 5] };

const asItIs = (s: Sheet): Sheet => s;
const sapless = (s: Sheet): Sheet => ({ ...s, attacks: s.attacks.map((a) => ({ ...a, saps: 0, effects: a.effects.filter((e) => e.effect !== 'fatigue') })) });
const thrice = (s: Sheet): Sheet => ({ ...s, attacks: s.attacks.map((a) => ({ ...a, cooldown: a.cooldown / 3, costs: a.costs / 3, needs: a.needs / 3 })) });
/** As the workbook has it, and with the two things changed that might make a crowd too good. */
const WAYS = {
  'as the workbook has it': { ant: asItIs, animal: asItIs },
  'ants take none of its breath': { ant: sapless, animal: asItIs },
  'and it strikes three times as often': { ant: sapless, animal: thrice },
} as const;
type Way = keyof typeof WAYS;

function hunt(way: Way, id: SpeciesKey, caste: 'worker' | 'soldier', n: number): Row {
  const ant = WAYS[way].ant(sheetOf('workbook neutral', { caste })), animal = WAYS[way].animal(workbookSheet({ species: id, rank: 'wild' })), ants: Fighter[] = Array.from({ length: n }, () => ({ sheet: ant })), times: number[] = [];
  let wins = 0, away = 0, dead = 0, lost = 0, knocked = 0, slept = 0, breath = 0;
  each(`groups ${way} ${id} ${n} ${caste}`, ants, [{ sheet: animal }], {}, (r) => {
    times.push(r.seconds);
    breath += r.sides[1].stamina;
    // Asleep and alive, or asleep when she died: either way it was sleep that took her out of it.
    slept += r.sides[0].asleep + r.sides[0].diedAsleep;
    if (r.won === 0) { wins += 1; dead += r.sides[0].dead + r.sides[0].asleep; if (r.by === 'flight') away += 1; } else if (r.won === 1) { lost += 1; if (r.by === 'knockout') knocked += 1; }
  });
  times.sort((a, b) => a - b);
  const all = times.length;
  return {
    ruleSet: 'workbook neutral', way, animal: speciesRow(id).name, caste, ants: n, winsPercent: cut((100 * wins) / all), ofThoseItGotAwayPercent: cut((100 * away) / all), lossesPercent: cut((100 * lost) / all), defeatsByKnockoutPercent: lost === 0 ? null : cut((100 * knocked) / lost), antsKnockedOut: cut(slept / all, 2),
    lostPerWin: wins === 0 ? null : cut(dead / wins, 2), secondsMedian: cut(times[all / 2]), animalsBreathLeft: cut(breath / all, 3),
  };
}

/** How many get at it at once by the simulator's rule. */
const roomRound = (id: SpeciesKey, ant: Sheet): number => { const { length } = workbookSheet({ species: id, rank: 'wild' }); return Math.max(2, Math.floor((2 * length + Math.PI * ant.length) / (0.6 * ant.length))); };

export function groups(): void {
  const all: Row[] = [], smallest: Row[] = [];
  for (const way of Object.keys(WAYS) as Way[]) for (const id of ANIMALS) for (const caste of ['worker', 'soldier'] as const) {
    if (way !== 'as the workbook has it' && (id === 'aphid.pea' || id === 'worm.earth')) continue;
    const mine = SIZES[caste].map((n) => hunt(way, id, caste, n));
    all.push(...mine);
    const first = (least: number): Row | undefined => mine.find((r) => (r.winsPercent as number) >= least), half = first(50), nine = first(90);
    smallest.push({
      ruleSet: 'workbook neutral', way, animal: speciesRow(id).name, caste, tried: SIZES[caste].join(' '), roomForAtOnce: roomRound(id, sheetOf('workbook neutral', { caste })), oneAloneWinsPercent: mine[0].winsPercent, defeatsByKnockoutPercent: mine[0].defeatsByKnockoutPercent,
      halfTheTime: half?.ants ?? null, nineOfTen: nine?.ants ?? null, winsPercent: nine?.winsPercent ?? null, lostPerWin: nine?.lostPerWin ?? null, secondsMedian: nine?.secondsMedian ?? null, animalsBreathLeft: nine?.animalsBreathLeft ?? null,
    });
  }
  const worms = ANT_CASTES.flatMap((caste) => [0.6, 1, 1.4].flatMap((size) => [1, 2, 3, 4, 5].map((n) => {
    const r = bout(`live worm ${size} ${n} ${caste}`, Array.from({ length: n }, () => ({ sheet: sheetOf('live', { caste }) })), [{ sheet: liveWorm(size) }], rulesOf('live'));
    return { ruleSet: 'live', caste, ants: n, wormSize: size, wormHealth: liveWorm(size).health, killedPercent: cut(r.wins - r.byFlight), gotAwayPercent: r.byFlight, secondsMedian: r.seconds, secondsP90: r.p90, staminaLeft: r.stamina };
  })));
  write('combat-groups', {
    study: 'How many ants it takes', says: 'Ants without species modifiers; the animals are wild and of level 1. `halfTheTime`, `nineOfTen`: the smallest of the numbers tried that wins so often; empty: none did. `lostPerWin`: dead or lying senseless. What follows `nineOfTen` is for the group that wins nine of ten; `defeatsByKnockout` in `smallest` is for one ant alone, in `groups` for that group.',
    hypothetical: ['every fight in `groups` and `smallest`: of these animals the game has the earthworm and the aphid, and neither hurts anybody'], battlesPerMatchup: 1000,
  }, { smallest, groups: all, worms }, { madeWith: madeWith() });
}
