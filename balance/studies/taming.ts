/**
 * WINNING CREATURES OVER, worked out. ALL OF IT HYPOTHETICAL: the game has no taming. Two sets of numbers side by side, the workbook's and the one proposed here (`SIZES`, `WAYS`):
 *
 *   workbook     every group, and the species that have a way of their own, at wild levels 1, 25, 50, 100 and 150: meals, time, effectiveness, levels, and what keeps a knocked out one asleep
 *   checks       the workbook's own Taming Lab: a wolf spider of level 100
 *   lost         what the fixed loss for each meal costs a high level
 *   food         better and worse food
 *   proposed     the same with the proposed numbers, a thousand times each, because a meal can be refused
 *   asleep       how much torpor keeps the three knockout groups asleep so long, by how fast it fades
 *   fights       who can knock such a one out in the first place: ants of level 50 against wild ones of level 1, 50 and 150
 *   owned        a creature that belongs to a player, knocked out by another player
 *
 * Run: npx vite-node balance/studies/taming.ts
 */
import { BATTLES } from '../sim/many';
import { speciesRow, WORKBOOK, type GroupKey, type SpeciesKey } from '../sim/master';
import { rngOf, seedOf } from '../sim/rng';
import type { Sheet } from '../sim/sheet';
import { crowd, dodged, having, HYPOTHETICAL, knock, KNOCKOUT, mean, only, PROPOSED, round, still, who } from './torpor-kit';
import { CLEAN, FADES_ASLEEP, HEALTH_LEFT, LATE, SIZES, SIZE_OF, WAYS, type Way } from './taming-kit';
import { write, type Row } from './write';

interface Taming { readonly method: string; readonly food: string; readonly affinity: number; readonly perLevel: number; readonly perFeed: number; readonly interval: number; readonly lossPerFeed: number }
const GROUPS = WORKBOOK.taming.groups as Readonly<Record<string, Taming>>, OWN = WORKBOOK.taming.species as Readonly<Record<string, Partial<Taming>>>, RULES = WORKBOOK.rules, LEVELS = [1, 25, 50, 100, 150];
const tamingOf = (id: SpeciesKey): Taming => ({ ...GROUPS[speciesRow(id).group], ...OWN[id] });
const ALL = Object.keys(WORKBOOK.species) as SpeciesKey[];
// One for each group, and every species whose way isn't its group's.
const WHO = ALL.filter((id) => ALL.find((other) => speciesRow(other).group === speciesRow(id).group) === id || OWN[id]?.method !== undefined).filter((id) => tamingOf(id).method !== 'Not recruitable');
const torporAt = (id: SpeciesKey, level: number): number => WORKBOOK.groups[speciesRow(id).group as GroupKey].stats.torpor * Math.min(RULES.wildTorporMost, 1 + (level - 1) * RULES.wildTorporPerLevel);
const statsOf = (id: SpeciesKey) => WORKBOOK.groups[speciesRow(id).group as GroupKey].stats;

// ---- The workbook ---------------------------------------------------------------------
interface Book { readonly meals: number; readonly seconds: number; readonly effectiveness: number; readonly bonus: number; readonly after: number; readonly highest: number }
function book(id: SpeciesKey, level: number, food = 1): Book {
  const t = tamingOf(id), meals = Math.ceil((t.affinity + (level - 1) * t.perLevel) / (t.perFeed * food)), effectiveness = Math.max(0, 1 - meals * t.lossPerFeed), bonus = Math.floor(level * effectiveness * RULES.tameBonus + 1e-9);
  return { meals, seconds: (meals - 1) * t.interval, effectiveness, bonus, after: level + bonus, highest: level + bonus + RULES.recruitedPoints };
}
/** What keeps it asleep for `seconds`: torpor beyond what it fell asleep with, and how many bites of `dose` that is (on one who lies there every bite lands). */
const keep = (id: SpeciesKey, level: number, seconds: number, dose: number, fades: number): { readonly wakesAfter: number; readonly torpor: number; readonly bites: number } => {
  const most = torporAt(id, level), torpor = Math.max(0, most * fades * seconds - most);
  return { wakesAfter: round(1 / fades, 0), torpor: round(torpor, 0), bites: Math.ceil(torpor / (dose * statsOf(id).torporTaken)) };
};
const workbook: Row[] = WHO.flatMap((id) => LEVELS.map((level) => {
  const t = tamingOf(id), b = book(id, level), k = t.method === 'Knockout' ? keep(id, level, b.seconds, 60, statsOf(id).torporFadesAsleep) : null;
  return { group: speciesRow(id).group, species: speciesRow(id).name, way: t.method, level, meals: b.meals, minutes: round(b.seconds / 60, 1), effectiveness: round(100 * b.effectiveness), bonusLevels: b.bonus, levelAfter: b.after, highest: b.highest, wakesAfterMinutes: k === null ? null : round(k.wakesAfter / 60), wakesTooSoon: k === null ? null : k.torpor > 0, bitesToKeepAsleep: k?.bites ?? null };
}));
const spider = book('spider.wolf', 100), checks: Row[] = [
  { what: 'actions', sheet: 15, here: spider.meals }, { what: 'seconds', sheet: 168, here: spider.seconds }, { what: 'effectiveness', sheet: 0.82, here: round(spider.effectiveness, 3) }, { what: 'level after', sheet: 141, here: spider.after }, { what: 'final level', sheet: 191, here: spider.highest },
  { what: 'max torpor', sheet: 1194, here: round(torporAt('spider.wolf', 100), 1) }, { what: 'time until wake', sheet: 285.71, here: round(1 / statsOf('spider.wolf').torporFadesAsleep, 2) },
];
const lost: Row[] = WHO.map((id) => {
  const low = book(id, 1), high = book(id, 150);
  return { group: speciesRow(id).group, species: speciesRow(id).name, lostAtLevel1: round(100 * (1 - low.effectiveness)), lostAtLevel150: round(100 * (1 - high.effectiveness)), timesAsMuch: round((1 - high.effectiveness) / (1 - low.effectiveness)), bonusLevelsLostOf75: 75 - high.bonus, highest: high.highest };
});
const food: Row[] = (['aphid.pea', 'ant.fire.red', 'spider.wolf', 'scorpion.emperor'] as const).flatMap((id) => [0.5, 1, 2, 4].map((quality) => { const b = book(id, 150, quality); return { species: speciesRow(id).name, level: 150, foodQuality: quality, meals: b.meals, minutes: round(b.seconds / 60), effectiveness: round(100 * b.effectiveness), bonusLevels: b.bonus }; }));

// ---- What is proposed -------------------------------------------------------------------
const proposed: Row[] = WHO.flatMap((id) => LEVELS.map((level) => {
  const t = tamingOf(id), way = t.method as Way, size = SIZES[SIZE_OF[speciesRow(id).group]], { worth, goesWell } = WAYS[way], meals = Math.ceil((size.trust + (level - 1) * size.perLevel) / worth), from = seedOf(`taming/${id}/${level}`);
  const tries: { readonly minutes: number; readonly effectiveness: number; readonly bonus: number }[] = [];
  for (let i = 0; i < BATTLES; i++) {
    const rng = rngOf(from + Math.imul(i, 2654435761));
    let well = 0, all = 0, seconds = 0;
    while (well < meals) { if (all > 0) seconds += size.every + rng() * LATE; all += 1; if (rng() < goesWell) well += 1; }
    // How much of it went well, that is all there is to effectiveness: no loss for a meal, so a high level loses no more than a low one.
    const effectiveness = (well / all) * (way === 'Knockout' ? Math.min(1, HEALTH_LEFT / CLEAN) : 1);
    tries.push({ minutes: seconds / 60, effectiveness, bonus: Math.floor(level * effectiveness * RULES.tameBonus + 1e-9) });
  }
  const minutes = tries.map((x) => x.minutes).sort((a, b) => a - b), bonus = mean(tries.map((x) => x.bonus)) as number, k = way === 'Knockout' ? keep(id, level, 60 * minutes[Math.floor(BATTLES * 0.9)], 150, FADES_ASLEEP) : null;
  return {
    group: speciesRow(id).group, species: speciesRow(id).name, way, size: SIZE_OF[speciesRow(id).group], level, meals, leastMinutes: round(((meals - 1) * size.every) / 60), minutes: round(minutes[BATTLES / 2]), slowestTenth: round(minutes[Math.floor(BATTLES * 0.9)]), effectiveness: round(100 * (mean(tries.map((x) => x.effectiveness)) as number)),
    bonusLevels: round(bonus), levelAfter: round(level + bonus, 0), highest: level + Math.floor(level * RULES.tameBonus) + RULES.recruitedPoints, bitesToKeepAsleep: k?.bites ?? null,
  };
}));

const asleep: Row[] = (['spider.wolf', 'centipede.giant', 'scorpion.emperor'] as const).flatMap((id) => [1, 50, 150].flatMap((level) => {
  const size = SIZES.large, seconds = (Math.ceil((size.trust + (level - 1) * size.perLevel) / 100) - 1) * size.every, theirs = statsOf(id).torporFadesAsleep;
  return ([['workbook', theirs, 60], ['workbook’s fading, proposed bite', theirs, 150], ['0.002, proposed bite', 0.002, 150], ['0.0015, proposed bite', 0.0015, 150]] as const).map(([what, fades, dose]) => ({ species: speciesRow(id).name, level, minutesToTame: round(seconds / 60), what, ...keep(id, level, seconds, dose, fades) }));
}));

// ---- Getting it to sleep in the first place ------------------------------------------------
const fights: Row[] = [];
const knocker = (level: number): Sheet => having(who({ level }), 'ko_bite', KNOCKOUT);
for (const id of ['spider.jumping', 'spider.wolf', 'centipede.house', 'centipede.giant', 'scorpion.bark', 'scorpion.emperor'] as const) for (const level of [1, 50, 150]) {
  const v = who({ species: id, rank: 'wild', level }), row: Record<string, string | number | null> = { species: speciesRow(id).name, level };
  for (const [n, part] of [[1, 0], [1, 0.5], [3, 0], [5, 0], [8, 0]] as const) {
    const k = knock(`taming/fight/${id}/${level}/${n}/${part}`, crowd(n, only(knocker(50))), [{ sheet: dodged(v, part) }], { most: 180, ...PROPOSED }), as = `${n}${part > 0 ? 'Skilled' : ''}`;
    Object.assign(row, { [`out${as}`]: k.knockedOut, [`seconds${as}`]: k.seconds, [`healthLeft${as}`]: k.healthLeft });
  }
  fights.push(row);
}
const owned: Row[] = (['spider.wolf', 'ant.fire.red'] as const).flatMap((id) => [1, 3].map((n) => {
  const v = still(who({ species: id, rank: 'wild', level: 100 })), k = knock(`taming/owned/${id}/${n}`, crowd(n, only(knocker(50))), [{ sheet: v }], { most: 240, ...PROPOSED });
  return { species: speciesRow(id).name, wildLevel: 100, attackers: n, knockedOut: k.knockedOut, seconds: k.seconds, senselessSeconds: round(1 / statsOf(id).torporFadesAsleep, 0), playerSenselessSeconds: RULES.playerAsleepMost };
}));

write('taming', {
  study: 'balance/studies/taming.ts', says: 'Winning creatures over: the workbook’s numbers and the proposed ones. Shares are %.', hypothetical: [...HYPOTHETICAL, 'all taming', 'how often a meal is refused', 'wild ones spread their points evenly'], battlesPerMatchup: BATTLES,
  rules: { sizes: SIZES, sizeOf: SIZE_OF, ways: WAYS, secondsLate: LATE, fadesAsleep: FADES_ASLEEP, cleanFrom: CLEAN, knockoutBite: KNOCKOUT, fights: PROPOSED },
}, { workbook, checks, lost, food, proposed, asleep, fights, owned });
