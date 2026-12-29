/**
 * THE SPIDER AND THE BEETLE AGAINST ANTS, played out some hundreds of times each (`hunters-arena.ts`). `npx vite-node balance/studies/hunters.ts`, about four minutes.
 *
 *   aims      what was asked for, and whether it comes out like that: against grown ants of level 1, the animal at level 1 and of the mean size of its species
 *   who       every caste from the stage on in which they go for her at all, alone and with her three guardians, careless (she goes straight at it and minds no sign) and careful (`skill 0.8`, and she saves her breath)
 *   skill     what it is worth to a lone Worker to get out of the way every time, most times or never
 *   others    what else somebody could try: never stand still, hold on with her jaws, and so on
 *   deadly    from which level on one blow is the end of somebody who had all of her health
 *   levels    the same with stronger ones, their points dealt as the game deals them, and with one of any level there is, as they are spread over the island (`SPREAD`)
 *   ground    the first fights once more on the island's own ground, with its bumps, stones and plants
 *   what-if   what one number does when it is another: the ones worth thinking about
 *   meets     how often somebody who walks straight on through good land for them comes near one, with as many as the workbook has there (`src/game/wildlife/kinds.ts`)
 *   worth     what there would be to learn from either, against the worm's 80 XP for 13 bites
 *
 * HOW GOOD THE PLAYERS ARE is a guess, and it matters more than any number here. `skill 0.8`: at eight signs of ten she does the right thing after 0.3 to 0.5 s. `middling` is five of ten.
 *
 * EVERY FIGHT HERE IS WITH ONE THAT HAS DECIDED TO FIGHT, and in `meets` every one of them goes for her: in the game three spiders of ten do and one beetle of twenty (`aggression` in `data/habits.json`), and the others let her be.
 *
 * HYPOTHETICAL: the animals, for the game has none that fight back yet. The ants' legs, breath, reach and bites are the game's own.
 */
import { world } from '../../src/engine/world/coords';
import { mulberry32 } from '../../src/engine/world/random';
import { ABILITIES } from '../../src/game/abilities/table';
import type { HunterKey } from '../../src/game/hunters/contract';
import type { HunterSeat, HunterStats, Somebody } from '../../src/game/hunters/mind/contract';
import { Minds } from '../../src/game/hunters/mind/Minds';
import { attackOf, MINDS } from '../../src/game/hunters/mind/numbers';
import { STAGES, startOf } from '../../src/game/life/growth';
import { mostOf } from '../../src/game/life/stats';
import { v3 } from '../../src/game/vec';
import { deal } from '../../src/game/wild/being';
import { statsOf } from '../../src/game/wild/numbers';
import { CREATURES, eligible } from '../../src/game/wild/species';
import { kindFor } from '../../src/game/wildlife/kinds';
import { PLACES } from '../../tests/game/groundIsland';
import { realGround } from '../../tests/game/hunterMindRig';
import { DECIDED, Fight, FLAT, HERE, HUNGRY, type FightOptions, type Result, type Role } from './hunters-arena';
import { evenly } from './progress-lib';
import { write, type Row } from './write';

const SPIDER = 'jumping-spider', BEETLE = 'stag-beetle';
const MANY = 200, FEWER = 100, EACH = 50, GROUND = 20;

const worker = (plays: Role['plays'], skill = 0, more: Partial<Role> = {}): Role => ({ kind: 'worker', plays, skill, ...more });
const soldier = (plays: Role['plays'], skill = 0, more: Partial<Role> = {}): Role => ({ kind: 'soldier', plays, skill, ...more });
const good = worker('dodges', 0.8, { saves: true }), middling = worker('dodges', 0.5), fighter = soldier('dodges', 0.5);
const young = worker('waits', 0, { stage: 'juvenile', from: 5.5 }), runs = worker('runs', 1), youngRuns = worker('runs', 1, { stage: 'juvenile' });
/** Hers at level 1 (`life/guard.ts`). */
const guards: readonly Role[] = [soldier('guards', 0, { from: 13 }), worker('guards', 0, { from: 12 }), worker('guards', 0, { from: 14 })];

const share = (all: readonly Result[], is: (r: Result) => boolean): number => Math.round((1000 * all.filter(is).length) / all.length) / 10;
const mean = (all: readonly Result[], of: (r: Result) => number): number => Math.round((10 * all.reduce((sum, r) => sum + of(r), 0)) / all.length) / 10;
const at = (sorted: readonly number[], part: number): number | null => (sorted.length === 0 ? null : Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part))]));

/** What so many of these fights come to. */
function told(all: readonly Result[]): { readonly won: number; readonly lost: number; readonly away: number; readonly lives: number; readonly row: Row } {
  const seconds = all.map((r) => r.seconds).sort((a, b) => a - b), wins = all.filter((r) => r.by === 'won').map((r) => r.seconds).sort((a, b) => a - b);
  const won = share(all, (r) => r.by === 'won'), lost = share(all, (r) => r.by === 'lost'), away = share(all, (r) => r.by === 'got away'), lives = share(all, (r) => r.left[0] > 0);
  return {
    won, lost, away, lives,
    row: {
      antsWin: won, antsLose: lost, letGo: away, tooLong: share(all, (r) => r.by === 'time'), firstLives: lives, seconds: at(seconds, 0.5), wonIn10: at(wins, 0.1), wonIn: at(wins, 0.5), wonIn90: at(wins, 0.9),
      othersLost: mean(all, (r) => r.left.slice(1).filter((left) => left <= 0).length), signs: mean(all, (r) => r.signs), hits: mean(all, (r) => r.hits), bites: mean(all, (r) => r.bites), weakBites: mean(all, (r) => r.weak), animalLeft: Math.round(100 * all.reduce((sum, r) => sum + r.foeLeft, 0) / all.length), fights: all.length,
    },
  };
}

const plays = (species: HunterKey, roles: readonly Role[], many: number, options: FightOptions | ((i: number) => FightOptions) = {}): Result[] =>
  Array.from({ length: many }, (_, i) => new Fight(species, roles, (7919 + i * 104_729) >>> 0, typeof options === 'function' ? options(i) : options).play());

type Told = ReturnType<typeof told>;
const between = (v: number | null, from: number, to: number): boolean => v !== null && v >= from && v <= to;

/** What was asked for, in words, and when it counts as met. */
const AIMS: readonly { readonly fight: string; readonly species: HunterKey; readonly roles: readonly Role[]; readonly aim: string; readonly isMet: (t: Told) => boolean }[] = [
  { fight: 'spider, one Worker who stands and bites', species: SPIDER, roles: [worker('stands')], aim: 'the spider wins about 85 %', isMet: ({ lost }) => between(lost, 78, 92) },
  { fight: 'spider, one Worker who dodges well', species: SPIDER, roles: [good], aim: 'she wins 60 to 70 % in 45 to 90 s', isMet: ({ won, row }) => between(won, 57, 73) && between(row.wonIn as number | null, 45, 90) },
  { fight: 'spider, two middling Workers', species: SPIDER, roles: [middling, middling], aim: 'they win about 90 %', isMet: ({ won }) => between(won, 84, 96) },
  { fight: 'spider, two middling Soldiers', species: SPIDER, roles: [fighter, fighter], aim: 'they win about 90 %', isMet: ({ won }) => between(won, 84, 96) },
  { fight: 'spider, a Worker runs at the first sign', species: SPIDER, roles: [runs], aim: 'at least 90 % get away', isMet: ({ lives }) => lives >= 90 },
  { fight: 'spider, a Juvenile runs at the first sign', species: SPIDER, roles: [youngRuns], aim: 'at least 90 % get away', isMet: ({ lives }) => lives >= 90 },
  { fight: 'spider, a Juvenile with her three guardians', species: SPIDER, roles: [young, ...guards], aim: 'she lives at least 80 %', isMet: ({ lives }) => lives >= 80 },
  { fight: 'beetle, three middling Workers', species: BEETLE, roles: [middling, middling, middling], aim: 'they win about 90 %', isMet: ({ won }) => between(won, 84, 96) },
  { fight: 'beetle, two middling Soldiers', species: BEETLE, roles: [fighter, fighter], aim: 'they win about 90 %', isMet: ({ won }) => between(won, 84, 96) },
  { fight: 'beetle, one Worker who dodges well', species: BEETLE, roles: [good], aim: 'now and then, in 2 minutes or more', isMet: ({ won, row }) => between(won, 5, 50) && (row.wonIn as number) >= 120 },
  { fight: 'beetle, one Worker who stands before it', species: BEETLE, roles: [worker('goes')], aim: 'hopeless', isMet: ({ won }) => won <= 2 },
  { fight: 'beetle, a Worker runs at the first sign', species: BEETLE, roles: [runs], aim: 'at least 90 % get away', isMet: ({ lives }) => lives >= 90 },
  { fight: 'beetle, a Juvenile runs at the first sign', species: BEETLE, roles: [youngRuns], aim: 'at least 90 % get away', isMet: ({ lives }) => lives >= 90 },
];

const aims = AIMS.map(({ fight, species, roles, aim, isMet }): Row => {
  const t = told(plays(species, roles, MANY));
  return { fight, aim, met: isMet(t), ...t.row };
});
const say = (rows: readonly Row[], words: (r: Row) => string): void => { for (const r of rows) console.log(words(r)); };
const line = (r: Row): string => `ants win ${String(r.antsWin).padStart(5)} %, first lives ${String(r.firstLives).padStart(5)} %, ${String(r.seconds).padStart(3)} s${r.wonIn === null ? '' : `, won in ${r.wonIn10}, ${r.wonIn}, ${r.wonIn90}`}; ${r.signs} signs, ${r.hits} hits, animal left ${r.animalLeft} %`;
console.log('\nWHAT WAS ASKED FOR');
say(aims, (r) => `${r.met === true ? 'met   ' : 'MISSED'} ${String(r.fight).padEnd(45)} ${String(r.aim).padEnd(36)} ${line(r)}`);

const CASTES: readonly (readonly [Role['kind'], string])[] = [['worker', 'Worker'], ['soldier', 'Soldier'], ['flyer', 'Flyer']];
const who: Row[] = [];
for (const species of [SPIDER, BEETLE] as const) for (const [kind, caste] of CASTES) for (const { id: stage, name } of STAGES.filter(({ from }) => from >= startOf('juvenile'))) for (const company of ['alone', 'with three guardians'] as const) for (const care of ['careless', 'careful'] as const) {
  const she: Role = care === 'careless' ? { kind, stage, plays: 'goes' } : { kind, stage, plays: 'dodges', skill: 0.8, saves: true }, t = told(plays(species, company === 'alone' ? [she] : [she, ...guards], EACH));
  who.push({ animal: species, caste, stage: name, company, care, ...t.row });
}
console.log('\nWHO WINS HOW OFTEN, AND LIVES (percent, and the seconds it takes)');
for (const species of [SPIDER, BEETLE]) for (const company of ['alone', 'with three guardians']) for (const care of ['careless', 'careful']) {
  const rows = who.filter((r) => r.animal === species && r.company === company && r.care === care);
  console.log(`${species.padEnd(15)} ${company.padEnd(20)} ${care.padEnd(9)} ${CASTES.map(([, caste]) => `${caste}: ${rows.filter((r) => r.caste === caste).map((r) => `${String(r.stage)} ${Math.round(r.antsWin as number)}/${Math.round(r.firstLives as number)} ${r.seconds}s`).join(', ')}`).join(' | ')}`);
}

const skill: Row[] = [];
for (const species of [SPIDER, BEETLE] as const) for (const s of [0, 0.3, 0.5, 0.8, 1]) skill.push({ animal: species, skill: s, ...told(plays(species, [worker('dodges', s, { saves: s >= 0.8 })], FEWER)).row });
console.log('\nONE WORKER ALONE, BY HOW GOOD SHE IS');
say(skill, (r) => `${String(r.animal).padEnd(15)} skill ${String(r.skill).padEnd(4)} ${line(r)}`);

const OTHERS: readonly (readonly [string, HunterKey, readonly Role[]])[] = [
  ['spider, one Worker goes straight at it', SPIDER, [worker('goes')]],
  ['spider, one Worker never stands still and minds no sign', SPIDER, [worker('circles')]],
  ['spider, one middling Worker who holds on', SPIDER, [worker('dodges', 0.5, { holds: true })]],
  ['spider, one good Worker who holds on', SPIDER, [worker('dodges', 0.8, { holds: true, saves: true })]],
  ['spider, three middling Workers', SPIDER, [middling, middling, middling]],
  ['spider, two Workers who mind no sign', SPIDER, [worker('goes'), worker('goes')]],
  ['spider, a Juvenile alone who stands there', SPIDER, [young]],
  ['beetle, one Worker never stands still and minds no sign', BEETLE, [worker('circles')]],
  ['beetle, one good Worker who holds on', BEETLE, [worker('dodges', 0.8, { holds: true, saves: true })]],
  ['beetle, two middling Workers', BEETLE, [middling, middling]],
  ['beetle, three middling Workers who hold on', BEETLE, [1, 2, 3].map(() => worker('dodges', 0.5, { holds: true }))],
  ['beetle, four middling Workers', BEETLE, [middling, middling, middling, middling]],
];
const others = OTHERS.map(([fight, species, roles]): Row => ({ fight, ...told(plays(species, roles, FEWER)).row }));
console.log('\nWHAT ELSE SOMEBODY COULD TRY');
say(others, (r) => `${String(r.fight).padEnd(58)} ${line(r)}`);

/** One of this level, its points dealt by lot. */
const strong = (species: HunterKey, level: number, i: number): HunterStats => {
  const { health = 1, stamina = 1, bite = 1 } = statsOf({ species, level, size: 1, wild: deal(level - 1, eligible(species), mulberry32(977 * i + level)) });
  return { health, stamina, bite };
};
/** How the levels of wild animals are spread, wherever on the island (Joshua, 2026-12-28): so many of a hundred are from this level to that one, all of those alike. The game's own is `wild/levels.ts`. */
const SPREAD = [[60, 1, 50], [20, 51, 90], [8, 91, 110], [7, 111, 130], [5, 131, 150]] as const;
/** The level of one of so many that are spread like that, the lowest first. */
function anyLevel(i: number, many: number): number {
  let at = (100 * (i + 0.5)) / many;
  for (const [share, from, to] of SPREAD) {
    if (at < share) return from + Math.floor((at / share) * (to - from + 1));
    at -= share;
  }
  return 150;
}
/** She is of level 50, and has put as much into every stat. */
const POINTS = evenly(49);
const carefulYoung = worker('dodges', 0.8, { stage: 'juvenile', saves: true });
/** What if no blow took more than this share of all her health? */
const MOST = 0.7;
const levels: Row[] = [];
for (const [fight, species, roles, options = {}] of [
  ['spider, one Worker who dodges well', SPIDER, [good]],
  ['spider, one Worker who dodges well, 49 points', SPIDER, [{ ...good, points: POINTS }]],
  ['spider, two middling Workers', SPIDER, [middling, middling]],
  // She rests for a while when she has brought somebody down, and then she is back. So this goes on for as long as she stands there, five minutes at the most.
  ['spider, a Juvenile with her guardians stands there 5 min', SPIDER, [young, ...guards], { most: 300, peace: 120 }],
  ['spider, a Juvenile with her guardians dodges well', SPIDER, [carefulYoung, ...guards]],
  ['spider, a Juvenile with her guardians runs', SPIDER, [youngRuns, ...guards]],
  ['spider, a Juvenile alone runs', SPIDER, [youngRuns]],
  ['spider, a Juvenile alone runs at 8 signs of 10', SPIDER, [{ ...youngRuns, skill: 0.8 }]],
  ['  the same, if no blow took more than 70 % of hers', SPIDER, [{ ...youngRuns, skill: 0.8 }], { mostOfHers: MOST }],
  ['beetle, one Worker who dodges well', BEETLE, [good]],
  ['beetle, one Worker who dodges well, 49 points', BEETLE, [{ ...good, points: POINTS }]],
  ['beetle, three middling Workers', BEETLE, [middling, middling, middling]],
  ['beetle, a Juvenile with her guardians dodges well', BEETLE, [carefulYoung, ...guards]],
  ['beetle, a Juvenile alone runs', BEETLE, [youngRuns]],
] as readonly (readonly [string, HunterKey, readonly Role[], FightOptions?])[]) {
  for (const level of [1, 10, 25, 50, 75, 100, 125, 150]) levels.push({ fight: fight.trim(), level, ...told(plays(species, roles, EACH, (i) => ({ ...options, stats: strong(species, level, i) }))).row });
  levels.push({ fight: fight.trim(), level: 'any', ...told(plays(species, roles, 2 * FEWER, (i) => ({ ...options, stats: strong(species, anyLevel(i, 2 * FEWER), i) }))).row });
}
/** From which level on one blow is the end of somebody with all of her health, on the average. */
const deadly: Row[] = [];
for (const [species, attack] of [[SPIDER, 'bite'], [BEETLE, 'shake']] as const) for (const [name, she] of [['Juvenile Worker', { kind: 'worker', growth: startOf('juvenile') }], ['Juvenile Soldier', { kind: 'soldier', growth: startOf('juvenile') }], ['grown Worker', { kind: 'worker', growth: 1 }], ['grown Soldier', { kind: 'soldier', growth: 1 }], ['grown Worker, 49 points', { kind: 'worker', growth: 1, points: POINTS }]] as const) {
  const health = mostOf(she, 'health'), { times, effects } = attackOf(species, attack), all = times + effects.filter(({ id }) => id === 'venom' || id === 'bleeding').reduce((sum, { strong: s, lasts }) => sum + s * lasts, 0);
  const isDeadly = (level: number): boolean => { let sum = 0; for (let i = 0; i < 100; i += 1) sum += strong(species, level, i).bite; return (sum / 100) * all >= health; };
  let from: number | null = null;
  for (let level = 1; level <= 150 && from === null; level += 1) if (isDeadly(level)) from = level;
  deadly.push({ animal: species, attack, who: name, health: Math.round(health), oneIsEnoughFromLevel: from });
}
console.log('\nANIMALS OF EVERY LEVEL (how many in a hundred: the ants win, and the first of them lives; how many of the others die; `any`: as they are spread over the island)');
for (const fight of new Set(levels.map((r) => r.fight))) console.log(`${String(fight).padEnd(57)} ${levels.filter((r) => r.fight === fight).map((r) => `${r.level}: ${Math.round(r.antsWin as number)}/${Math.round(r.firstLives as number)}${r.othersLost === 0 ? '' : ` -${r.othersLost}`}`).join('  ')}`);
console.log('\nFROM WHICH LEVEL ON ONE BLOW IS ENOUGH');
for (const { animal, attack, who: she, health, oneIsEnoughFromLevel: from } of deadly) console.log(`${animal} (${attack}): a ${she} with all of her ${health} health ${from === null ? 'always lives through one' : `from level ${from} on`}`);

const island = realGround(), places = Object.values(PLACES);
const ground = AIMS.filter((_, i) => i !== 0 && i !== 4 && i !== 11).map(({ fight, species, roles }): Row => ({
  fight, ...told(plays(species, roles, GROUND, (i) => { const p = places[i % places.length]; return { ground: island, at: world(p.wx + 37 * i, p.wz - 29 * i), most: 400 }; })).row,
}));
console.log('\nON THE ISLAND’S OWN GROUND');
say(ground, (r) => `${String(r.fight).padEnd(45)} ${line(r)}`);

/** One number after another, and the fights it matters for. */
const WHAT_IF: readonly (readonly [string, HunterKey, FightOptions])[] = [
  ['as it is', SPIDER, {}],
  ['her bite 10 times instead of 12', SPIDER, { times: { bite: 10 } }],
  ['her bite 14 times instead of 12', SPIDER, { times: { bite: 14 } }],
  ['after a miss she stands there half as long', SPIDER, { mind: { misses: [0.55, 0.75] } }],
  ['after a miss she stands there half as long again', SPIDER, { mind: { misses: [1.65, 2.25] } }],
  ['she gets her breath back a quarter slower', SPIDER, { mind: { recovers: 3.4 } }],
  ['she settles where she leaps 0.35 s before instead of 0.22', SPIDER, { mind: { fixes: 0.35 } }],
  ['as it is', BEETLE, {}],
  ['its shaking 8 times instead of 12', BEETLE, { times: { shake: 8 } }],
  ['its shaking 15 times instead of 12', BEETLE, { times: { shake: 15 } }],
  ['it does something after 4 bites at its sides instead of 2', BEETLE, { mind: { crowded: 4 } }],
  ['from one alone it never breaks out, it only shakes itself', BEETLE, { mind: { alone: 99 } }],
  ['it turns twice as fast', BEETLE, { mind: { turns: 3.4 } }],
  ['it mends in 10 minutes instead of 30 (creatures.json)', BEETLE, { mends: 10 }],
];
const whatIf = WHAT_IF.map(([what, species, options]): Row => {
  const one = told(plays(species, [good], FEWER, options)), group = told(plays(species, species === SPIDER ? [middling, middling] : [middling, middling, middling], FEWER, options));
  return { animal: species, what, goodWorkerWins: one.won, in: one.row.wonIn, group: species === SPIDER ? 'two middling Workers' : 'three middling Workers', groupWins: group.won, firstLives: group.lives, groupIn: group.row.wonIn };
});
console.log('\nWHAT IF');
say(whatIf, (r) => `${String(r.animal).padEnd(15)} ${String(r.what).padEnd(58)} a good Worker wins ${String(r.goodWorkerWins).padStart(5)} % in ${String(r.in).padStart(4)} s; ${r.group} ${String(r.groupWins).padStart(5)} % in ${r.groupIn} s, the first lives ${r.firstLives} %`);

/** Somebody walks straight on, at so many cm/s, for so many minutes, and stops for a while in every half minute. How often is there one? */
function meets(species: HunterKey, perHectare: number, speed: number, stops: number, minutes: number): Row {
  const CELL = 400, stats = strong(species, 1, 0), dt = 1 / 20, she: { -readonly [K in keyof Somebody]: Somebody[K] } = { name: 'a1', what: 'ant', at: HERE, height: 0, going: v3(), faces: v3(1, 0, 0), length: 0.45, counts: 1, flies: false, hangsOn: null, standsOn: null };
  const seats = (from: { readonly wx: number; readonly wz: number }, within: number): HunterSeat[] => {
    const out: HunterSeat[] = [];
    for (let cx = Math.floor((from.wx - within) / CELL); cx <= (from.wx + within) / CELL; cx += 1) for (let cz = Math.floor((from.wz - within) / CELL); cz <= (from.wz + within) / CELL; cz += 1) {
      const roll = mulberry32(Math.imul(cx, 73_856_093) ^ Math.imul(cz, 19_349_663)), expected = (perHectare * CELL * CELL) / 1e8, many = Math.floor(expected) + (roll() < expected % 1 ? 1 : 0);
      for (let n = 0; n < many; n += 1) {
        const home = world((cx + roll()) * CELL, (cz + roll()) * CELL);
        if (Math.hypot(home.wx - from.wx, home.wz - from.wz) < within) out.push({ name: `i:${species}:${cx}.${cz}.${n}`, species, size: 1, at: home, stats, now: { at: home, hunger: HUNGRY } });
      }
    }
    return out;
  };
  const minds = new Minds({ seats, ground: FLAT }), near = new Set<string>(), after = new Set<string>(), struck = new Set<string>();
  let there = 0, frames = 0;
  for (let t = 0; t < minutes * 60; t += dt) {
    const v = t % 30 < stops ? 0 : speed;
    she.at = world(she.at.wx + v * dt, she.at.wz);
    she.going.x = v;
    minds.update({ at: she.at, all: [she], light: 1, temper: DECIDED, dt, left: () => 1 });
    frames += 1;
    there += minds.moved.length;
    for (const { name, at: p, act } of minds.moved) {
      if (Math.hypot(p.wx - she.at.wx, p.wz - she.at.wz) < 30) near.add(name);
      if (minds.find(name)?.after !== she.name) continue;
      after.add(name);
      if (act === 'leaps' || act === 'charges') struck.add(name);
    }
  }
  const every = (n: number): number | null => (n === 0 ? null : Math.round((10 * minutes) / n) / 10);
  return { animal: species, perHectare, speed, stopsOf30: stops, within5m: Math.round((10 * there) / frames) / 10, minutesToOneWithin30cm: every(near.size), minutesToOneAfterHer: every(after.size), minutesToOneThatStrikes: every(struck.size) };
}
const met: Row[] = [];
for (const [species, land] of [[SPIDER, 'grassland'], [BEETLE, 'forest']] as const) for (const [speed, stops] of [[10, 0], [10, 10]]) met.push({ land, ...meets(species, kindFor(species).perHectare[land], speed, stops, 600) });
console.log('\nHOW OFTEN ONE IS MET');
say(met, (r) => `${String(r.animal).padEnd(15)} ${r.perHectare} a hectare (${r.land}), she goes ${r.speed} cm/s and stops ${r.stopsOf30} s of 30: about ${r.within5m} within 5 m; one within 30 cm every ${r.minutesToOneWithin30cm} min, one goes for her every ${r.minutesToOneAfterHer ?? 'never'}, strikes every ${r.minutesToOneThatStrikes ?? 'never'}`);

/** The worm's: so much XP for so many bites of a grown Worker. */
const WORM = { xp: CREATURES.earthworm.xp ?? 0, bites: Math.ceil((CREATURES.earthworm.stats.health?.base ?? 0) / (ABILITIES.bite.damage ?? 1)) };
/** What it is worth more for being dangerous. */
const DANGER = 1.25;
const worth = ([[SPIDER, 'spider, two middling Workers', 'spider, one Worker who dodges well'], [BEETLE, 'beetle, three middling Workers', 'beetle, one Worker who dodges well']] as const).map(([species, group, alone]): Row => {
  const of = (fight: string): Row => aims.find((r) => r.fight === fight) as Row, bites = Math.round(((of(group).bites as number) + (of(alone).bites as number) * (100 / (100 - (of(alone).animalLeft as number)))) / 2), even = (bites * WORM.xp) / WORM.bites;
  return { animal: species, bitesItTakes: bites, atTheWormsRate: Math.round(even), forTheDanger: DANGER, xp: Math.round((even * DANGER) / 10) * 10 };
});
console.log('\nWHAT EITHER IS WORTH');
say(worth, (r) => `${String(r.animal).padEnd(15)} ${r.bitesItTakes} bites of a grown Worker. At the worm's ${WORM.xp} XP for ${WORM.bites} bites that is ${r.atTheWormsRate}, and with ${Math.round(100 * (DANGER - 1))} % more for the danger ${r.xp}`);

/** The numbers one moves and strikes by. How it lives has a file of its own. */
const numbersOf = (species: HunterKey): object => ({ mind: MINDS[species].mind, attacks: MINDS[species].attacks });
const { stats: spider, mends: spiderMends } = CREATURES[SPIDER], { stats: beetle, mends: beetleMends } = CREATURES[BEETLE];
write('hunters', {
  study: 'The jumping spider and the stag beetle against ants', says: 'Fights played out with the minds the game will have, on the game’s own legs, breath and bites. What the players are like is a guess: at so many signs of a hundred they do the right thing after 0.3 to 0.5 s',
  hypothetical: ['the animals that fight back, which the game has not got yet', 'how good the players are', 'the points of level 1 in data/creatures.json, of which the armor is not counted here'], battlesPerMatchup: MANY,
}, { aims, who, skill, others, levels, deadly, ground, 'what-if': whatIf, meets: met, worth }, { playedWith: { numbers: { [SPIDER]: numbersOf(SPIDER), [BEETLE]: numbersOf(BEETLE) }, animals: { [SPIDER]: { stats: spider, mends: spiderMends }, [BEETLE]: { stats: beetle, mends: beetleMends } } } });
