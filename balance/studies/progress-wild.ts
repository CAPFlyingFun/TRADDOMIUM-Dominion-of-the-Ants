/**
 * WILD ONES BY LEVEL, AND RECRUITED ONES against players. `npx vite-node balance/studies/progress-wild.ts`
 *
 * All on the workbook's scale, for the game has neither spiders nor beetles to fight. `book`: the players' levels do what the workbook says; `game`: what the game's own curve makes of the same points.
 *
 * `even`: its points over all seven stats alike, which is what rolling dice for each of them comes to on the whole (at level 150 21 in each, give or take 4). `fight`: half in health and half in attack, up to the
 * caps, which dice would never do: it is the worst there could be. `one`: what is proposed, one percent more health and one percent more bite for every level, with nothing to spend and no dice, and at most
 * three times as much, just as the workbook has it for torpor.
 *
 * HYPOTHETICAL: all of it.
 */
import type { Fighter, Rules } from '../sim/battle';
import { BATTLES, many } from '../sim/many';
import type { Rank, SpeciesKey } from '../sim/master';
import { workbookSheet } from '../sim/sheet';
import { bookPlayer, bookRaise, evenly, evenlyBook, FAIR, liveRaise, NONE, raise, round, strengthOf, times, type Fair, type Raise } from './progress-lib';
import { write, type Row } from './write';

const RULES: Partial<Rules> = { asleep: 'wakes', most: 900 };
const BEASTS = ['spider.wolf', 'beetle.stag', 'scorpion.bark'] as const satisfies readonly SpeciesKey[];
type Roll = 'even' | 'fight' | 'one';
const ROLLS: readonly Roll[] = ['even', 'fight', 'one'];
/** Points it takes to come to the caps: 50 in health, a little more than 54 in attack. */
const HEALTH_FULL = 4 / 0.08, ATTACK_FULL = 3 / 0.055;
const fighting = (points: number): { readonly health: number; readonly attack: number } => { const health = Math.min(HEALTH_FULL, points / 2); return { health, attack: Math.min(ATTACK_FULL, points - health) }; };
/** The proposal. */
const EACH = 0.01, MOST = 3;
const byLevel = (level: number): Raise => { const m = Math.min(MOST, 1 + EACH * (level - 1)); return { health: m, bite: m, stamina: 1 }; };
const wildBy = (roll: Roll, level: number): Raise => (roll === 'one' ? byLevel(level) : bookRaise('wild', roll === 'even' ? evenlyBook(level - 1) : fighting(level - 1)));
const beast = (species: SpeciesKey, by: Raise, level: number, rank: Rank = 'wild', bonusLevels = 0): Fighter => ({ sheet: raise(workbookSheet({ species, rank, level, bonusLevels }), by, level) });

type Curve = 'book' | 'game';
const soldierBy = (curve: Curve, level: number): Raise => (curve === 'book' ? bookRaise('player', evenlyBook(level - 1)) : liveRaise(evenly(level - 1)));
const soldier = (curve: Curve, level: number, fair: Fair = 'as they are'): Fighter => bookPlayer('soldier', FAIR[fair](soldierBy(curve, level)), level);

// ---- 5. Wild ones --------------------------------------------------------------------

const wild: Row[] = [], fails: Row[] = [];
for (const species of BEASTS) for (const roll of ROLLS) {
  for (const level of [1, 25, 50, 100, 150]) for (const curve of ['book', 'game'] as const) for (const of of [1, 50, 150]) for (const n of [1, 3, 5]) {
    if (of === 1 && curve === 'game') continue;
    const by = wildBy(roll, level), r = many(`wild/${species}/${roll}/${level}/${curve}/${of}/${n}`, times(n, soldier(curve, of)), [beast(species, by, level)], RULES);
    wild.push({ species, points: roll, level, health: round(by.health), bite: round(by.bite), strength: round(strengthOf(by)), soldiers: n, theirLevel: of, curve: of === 1 ? 'none' : curve, soldiersWin: r.sides[0].wins, seconds: r.seconds.mean, soldiersDead: r.sides[0].dead, beastLeft: r.sides[1].health });
  }
  // From which wild level on do so many of them lose more often than they win? Null: they never do, up to 150.
  for (const curve of ['book', 'game'] as const) for (const of of [1, 50, 150]) for (const n of [1, 2, 3, 5]) {
    if (of === 1 && curve === 'game') continue;
    const wins = (level: number): number => many(`fail/${species}/${roll}/${curve}/${of}/${n}/${level}`, times(n, soldier(curve, of)), [beast(species, wildBy(roll, level), level)], RULES, 400).sides[0].wins;
    let lo = 0, hi = 151;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (wins(mid) < 50) hi = mid; else lo = mid; }
    fails.push({ species, points: roll, soldiers: n, theirLevel: of, curve: of === 1 ? 'none' : curve, failFrom: hi > 150 ? null : hi });
  }
}

// ---- Recruited ones against players of 150 ---------------------------------------------

/** 275: wild 150, half as many again for a perfect taming, 50 earned since. */
const WILD = 150, BONUS = 75, EARNED = 50, TOP = WILD + BONUS + EARNED;
const forms: Readonly<Record<string, { readonly by: Raise; readonly fair: Fair }>> = {
  'workbook, even': { by: bookRaise('recruited', evenlyBook(WILD - 1 + BONUS), evenlyBook(EARNED)), fair: 'as they are' },
  'workbook, all for fighting': { by: bookRaise('recruited', fighting(WILD - 1 + BONUS), { health: EARNED / 2, attack: EARNED / 2 }), fair: 'as they are' },
  'one percent a level': { by: byLevel(TOP), fair: 'as they are' },
  'one percent a level, half counts': { by: byLevel(TOP), fair: 'half counts' },
  'one percent a level, cap 1.25': { by: byLevel(TOP), fair: 'cap 1.25' },
  'levels count for nothing': { by: NONE, fair: 'as they are' },
};
const pets: Row[] = [];
for (const species of [...BEASTS, 'ant.fire.red' as const]) for (const [form, { by, fair }] of Object.entries(forms)) for (const curve of ['book', 'game'] as const) for (const n of [1, 2, 3, 5]) {
  const own = FAIR[fair](by), sheet = species === 'ant.fire.red' ? raise(workbookSheet({ species, caste: 'soldier', rank: 'recruited', level: WILD, bonusLevels: BONUS }), own, TOP) : beast(species, own, WILD, 'recruited', BONUS).sheet;
  const r = many(`pet/${species}/${form}/${curve}/${n}`, [{ sheet }], times(n, soldier(curve, 150, fair)), RULES);
  pets.push({ species, form, health: round(own.health), bite: round(own.bite), players: n, playersCurve: curve, petWins: r.sides[0].wins, seconds: r.seconds.mean, playersDead: r.sides[1].dead, petLeft: r.sides[0].health });
}

write('progress-wild', { study: 'Wild and recruited creatures by level', says: 'A wolf spider, a stag beetle and a bark scorpion of level 1 to 150 against one, three and five Soldiers, from which level on groups fail, and a recruited one of 275 against players of 150.', hypothetical: ['all of it: the game has none of these animals to fight, no taming and no fight between ants'], battlesPerMatchup: BATTLES, rules: RULES },
  { wild, fails, pets }, { proposal: { each: EACH, most: MOST }, failSearchBattles: 400 });
