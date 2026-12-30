/**
 * THE ANIMALS THAT FIGHT BACK AGAINST ANTS, played out some hundreds of times each (`hunters-arena.ts`). `npx vite-node balance/studies/hunters.ts`, one to three minutes for each of them. With names behind it (`... hunters.ts wolf-spider ant-mimic`) only those
 * are played again, and what is written down of the others stays as it is.
 *
 *   aims      what was asked for, and whether it comes out like that: against grown ants of level 1, the animal at level 1 and of the mean size of its species
 *   who       every caste from the stage on in which they go for her at all, alone and with her three guardians, careless (she goes straight at it and minds no sign) and careful (`skill 0.8`, and she saves her breath)
 *   skill     what it is worth to a lone Worker to get out of the way every time, most times or never
 *   others    what else somebody could try: never stand still, hold on with her jaws, and so on. `as it is in the game`: with one that hasn't decided to fight
 *   deadly    from which level on one blow is the end of somebody who had all of her health
 *   levels    the same with stronger ones, their points dealt as the game deals them, and with one of any level there is, as they are spread over the island (`SPREAD`)
 *   ground    the first fights once more on the island's own ground, with its bumps, stones and plants
 *   what-if   what one number does when it is another: the ones worth thinking about
 *   meets     how often somebody who walks straight on through good land for them comes near one, with as many as the workbook has there (`src/game/wildlife/kinds.ts`)
 *   worth     what there is to learn from each, against the worm's 80 XP for 13 bites
 *
 * HOW GOOD THE PLAYERS ARE is a guess, and it matters more than any number here. `skill 0.8`: at eight signs of ten she does the right thing after 0.3 to 0.5 s. `middling` is five of ten.
 *
 * EVERY FIGHT HERE IS WITH ONE THAT HAS DECIDED TO FIGHT, if it isn't said otherwise, and in `meets` every one of them goes for her: in the game most of them let her be (`aggression` in `data/habits.json`), and some run away from whoever bites them (`defends`).
 */
import { existsSync, readFileSync } from 'node:fs';
import { world } from '../../src/engine/world/coords';
import type { HabitatKind } from '../../src/engine/world/habitat';
import { mulberry32 } from '../../src/engine/world/random';
import { ABILITIES } from '../../src/game/abilities/table';
import { HUNTER_KEYS, RUSHES } from '../../src/game/hunters/acts';
import type { HunterKey } from '../../src/game/hunters/contract';
import type { HunterSeat, HunterStats, Somebody } from '../../src/game/hunters/mind/contract';
import { Minds } from '../../src/game/hunters/mind/Minds';
import { attackOf, MINDS, type AttackId } from '../../src/game/hunters/mind/numbers';
import { STAGES, startOf } from '../../src/game/life/growth';
import { mostOf } from '../../src/game/life/stats';
import { v3 } from '../../src/game/vec';
import { deal } from '../../src/game/wild/being';
import { statsOf } from '../../src/game/wild/numbers';
import { CREATURES, eligible } from '../../src/game/wild/species';
import { kindFor } from '../../src/game/wildlife/kinds';
import { PLACES } from '../../tests/game/groundIsland';
import { lightFor, realGround } from '../../tests/game/hunterMindRig';
import { DECIDED, Fight, FLAT, HERE, HUNGRY, type FightOptions, type Result, type Role } from './hunters-arena';
import { evenly } from './progress-lib';
import { write, type Row } from './write';

const SPIDER = 'jumping-spider', BEETLE = 'stag-beetle', WOLF = 'wolf-spider', CANE = 'cane-spider', MIMIC = 'ant-mimic';
const MANY = 200, FEWER = 100, EACH = 50, GROUND = 20;

const worker = (plays: Role['plays'], skill = 0, more: Partial<Role> = {}): Role => ({ kind: 'worker', plays, skill, ...more });
const soldier = (plays: Role['plays'], skill = 0, more: Partial<Role> = {}): Role => ({ kind: 'soldier', plays, skill, ...more });
const good = worker('dodges', 0.8, { saves: true }), middling = worker('dodges', 0.5), fighter = soldier('dodges', 0.5), careless = worker('goes');
const young = worker('waits', 0, { stage: 'juvenile', from: 5.5 }), runs = worker('runs', 1), youngRuns = worker('runs', 1, { stage: 'juvenile' });
/** Whoever comes near a cane spider is seen from farther off than the others begin, and a mimic has to be bitten before she minds an ant. */
const FAR = { from: 16 }, BITTEN = { provokes: true };
const holdsOn = (skill: number, saves = false): Role => worker('dodges', skill, { holds: true, saves });
const many = (n: number, role: Role): Role[] => Array.from({ length: n }, () => role);
/** Hers at level 1 (`life/guard.ts`). */
const guards: readonly Role[] = [soldier('guards', 0, { from: 13 }), worker('guards', 0, { from: 12 }), worker('guards', 0, { from: 14 })];
/** She is of level 50, and has put as much into every stat. */
const POINTS = evenly(49);
const carefulYoung = worker('dodges', 0.8, { stage: 'juvenile', saves: true });
/** What if no blow took more than this share of all her health? */
const MOST = 0.7;

const share = (all: readonly Result[], is: (r: Result) => boolean): number => Math.round((1000 * all.filter(is).length) / all.length) / 10;
const mean = (all: readonly Result[], of: (r: Result) => number): number => Math.round((10 * all.reduce((sum, r) => sum + of(r), 0)) / all.length) / 10;
const at = (sorted: readonly number[], part: number): number | null => (sorted.length === 0 ? null : Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part))]));

/** What so many of these fights come to. */
function told(all: readonly Result[]): { readonly won: number; readonly lost: number; readonly away: number; readonly lives: number; readonly hits: number; readonly row: Row } {
  const seconds = all.map((r) => r.seconds).sort((a, b) => a - b), wins = all.filter((r) => r.by === 'won').map((r) => r.seconds).sort((a, b) => a - b);
  const won = share(all, (r) => r.by === 'won'), lost = share(all, (r) => r.by === 'lost'), away = share(all, (r) => r.by === 'got away'), lives = share(all, (r) => r.left[0] > 0), hits = mean(all, (r) => r.hits);
  return {
    won, lost, away, lives, hits,
    row: {
      antsWin: won, antsLose: lost, letGo: away, tooLong: share(all, (r) => r.by === 'time'), firstLives: lives, seconds: at(seconds, 0.5), wonIn10: at(wins, 0.1), wonIn: at(wins, 0.5), wonIn90: at(wins, 0.9),
      othersLost: mean(all, (r) => r.left.slice(1).filter((left) => left <= 0).length), signs: mean(all, (r) => r.signs), hits, bites: mean(all, (r) => r.bites), weakBites: mean(all, (r) => r.weak), animalLeft: Math.round(100 * all.reduce((sum, r) => sum + r.foeLeft, 0) / all.length), fights: all.length,
    },
  };
}

const plays = (species: HunterKey, roles: readonly Role[], fights: number, options: FightOptions | ((i: number) => FightOptions) = {}): Result[] =>
  Array.from({ length: fights }, (_, i) => new Fight(species, roles, (7919 + i * 104_729) >>> 0, typeof options === 'function' ? options(i) : options).play());

type Told = ReturnType<typeof told>;
const between = (v: number | null, from: number, to: number): boolean => v !== null && v >= from && v <= to;

/** What was asked for, in words, and when it counts as met. `ground`: it is played on the island's own ground as well. */
interface Aim { readonly fight: string; readonly roles: readonly Role[]; readonly aim: string; readonly isMet: (t: Told) => boolean; readonly ground?: true }
const aim = (fight: string, roles: readonly Role[], words: string, isMet: Aim['isMet'], ground?: true): Aim => ({ fight, roles, aim: words, isMet, ...(ground === undefined ? {} : { ground }) });
type Asked = readonly [fight: string, roles: readonly Role[], options?: FightOptions];

/** What there is to ask of one of them. */
interface Questions {
  /** What it is called in the tables. */
  readonly word: string;
  readonly aims: readonly Aim[];
  readonly others: readonly Asked[];
  readonly levels: readonly Asked[];
  /** One number after another. */
  readonly whatIf: readonly (readonly [string, FightOptions])[];
  /** Those it is a fight for, and the fewest who have any chance. By these two goes what it is worth. */
  readonly group: Asked;
  readonly few: Asked;
  /** The blow that hurts most, and the land where most of them live. */
  readonly blow: AttackId;
  readonly land: HabitatKind;
}

const ONE_GOOD: Asked = ['one Worker who dodges well', [good]], TWO: Asked = ['two middling Workers', many(2, middling)], THREE: Asked = ['three middling Workers', many(3, middling)], TWO_GOOD: Asked = ['two Workers who dodge well', many(2, good)];
const STRONG: Asked = ['one Worker who dodges well, 49 points', [{ ...good, points: POINTS }]], TWO_STRONG: Asked = ['two Workers who dodge well, 49 points each', many(2, { ...good, points: POINTS })];
const BY_LUCK: Asked = ['a Juvenile alone runs at 8 signs of 10', [{ ...youngRuns, skill: 0.8 }]];

/** All who are fought on the ground. How one is fought in her web is a study of its own (`webs.ts`). */
type OnFoot = Exclude<HunterKey, 'black-widow' | 'orb-weaver' | 'cellar-spider' | 'grass-spider'>;
const ON_FOOT = HUNTER_KEYS.filter((key): key is OnFoot => MINDS[key].habits.hunts !== 'web');
const ASKED: Readonly<Record<OnFoot, Questions>> = {
  [SPIDER]: {
    word: 'spider', group: TWO, few: ONE_GOOD, blow: 'bite', land: 'grassland',
    aims: [
      aim('one Worker who stands and bites', [worker('stands')], 'the spider wins about 85 %', ({ lost }) => between(lost, 78, 92)),
      aim('one Worker who dodges well', [good], 'she wins 60 to 70 % in 45 to 90 s', ({ won, row }) => between(won, 57, 73) && between(row.wonIn as number | null, 45, 90), true),
      aim('two middling Workers', many(2, middling), 'they win about 90 %', ({ won }) => between(won, 84, 96), true),
      aim('two middling Soldiers', many(2, fighter), 'they win about 90 %', ({ won }) => between(won, 84, 96), true),
      aim('a Worker runs at the first sign', [runs], 'at least 90 % get away', ({ lives }) => lives >= 90),
      aim('a Juvenile runs at the first sign', [youngRuns], 'at least 90 % get away', ({ lives }) => lives >= 90, true),
      aim('a Juvenile with her three guardians', [young, ...guards], 'she lives at least 80 %', ({ lives }) => lives >= 80, true),
    ],
    others: [
      ['one Worker goes straight at it', [careless]], ['one Worker never stands still and minds no sign', [worker('circles')]], ['one middling Worker who holds on', [holdsOn(0.5)]], ['one good Worker who holds on', [holdsOn(0.8, true)]], THREE,
      ['two Workers who mind no sign', many(2, careless)], ['a Juvenile alone who stands there', [young]],
    ],
    levels: [
      ONE_GOOD, STRONG, TWO,
      // She rests for a while when she has brought somebody down, and then she is back. So this goes on for as long as she stands there, five minutes at the most.
      ['a Juvenile with her guardians stands there 5 min', [young, ...guards], { most: 300, peace: 120 }], ['a Juvenile with her guardians dodges well', [carefulYoung, ...guards]], ['a Juvenile with her guardians runs', [youngRuns, ...guards]],
      ['a Juvenile alone runs', [youngRuns]], BY_LUCK, ['the same, if no blow took more than 70 % of hers', BY_LUCK[1], { mostOfHers: MOST }],
    ],
    whatIf: [
      ['her bite 10 times instead of 12', { times: { bite: 10 } }], ['her bite 14 times instead of 12', { times: { bite: 14 } }], ['after a miss she stands there half as long', { mind: { misses: [0.55, 0.75] } }],
      ['after a miss she stands there half as long again', { mind: { misses: [1.65, 2.25] } }], ['she gets her breath back a quarter slower', { mind: { recovers: 3.4 } }], ['she settles where she leaps 0.35 s before instead of 0.22', { mind: { fixes: 0.35 } }],
    ],
  },
  [BEETLE]: {
    word: 'beetle', group: THREE, few: ONE_GOOD, blow: 'shake', land: 'forest',
    aims: [
      aim('three middling Workers', many(3, middling), 'they win about 90 %', ({ won }) => between(won, 84, 96), true),
      aim('two middling Soldiers', many(2, fighter), 'they win about 90 %', ({ won }) => between(won, 84, 96), true),
      aim('one Worker who dodges well', [good], 'now and then, in 2 minutes or more', ({ won, row }) => between(won, 5, 50) && (row.wonIn as number) >= 120, true),
      aim('one Worker who stands before it', [careless], 'hopeless', ({ won }) => won <= 2, true),
      aim('a Worker runs at the first sign', [runs], 'at least 90 % get away', ({ lives }) => lives >= 90),
      aim('a Juvenile runs at the first sign', [youngRuns], 'at least 90 % get away', ({ lives }) => lives >= 90, true),
    ],
    others: [
      ['one Worker never stands still and minds no sign', [worker('circles')]], ['one good Worker who holds on', [holdsOn(0.8, true)]], TWO, ['three middling Workers who hold on', many(3, holdsOn(0.5))], ['four middling Workers', many(4, middling)],
    ],
    levels: [ONE_GOOD, STRONG, THREE, ['a Juvenile with her guardians dodges well', [carefulYoung, ...guards]], ['a Juvenile alone runs', [youngRuns]]],
    whatIf: [
      ['its shaking 8 times instead of 12', { times: { shake: 8 } }], ['its shaking 15 times instead of 12', { times: { shake: 15 } }], ['it does something after 4 bites at its sides instead of 2', { mind: { crowded: 4 } }],
      ['from one alone it never breaks out, it only shakes itself', { mind: { alone: 99 } }], ['it turns twice as fast', { mind: { turns: 3.4 } }], ['it mends in 10 minutes instead of 30 (creatures.json)', { mends: 10 }],
    ],
  },
  [WOLF]: {
    word: 'wolf spider', group: THREE, few: TWO_GOOD, blow: 'bite', land: 'grassland',
    aims: [
      aim('three middling Workers', many(3, middling), 'they win at least 90 %', ({ won }) => won >= 90, true),
      aim('two middling Workers', many(2, middling), 'they win one time in three to one in two', ({ won }) => between(won, 30, 55), true),
      aim('two Workers who dodge well', many(2, good), 'they nearly always win', ({ won }) => won >= 85),
      aim('two middling Soldiers', many(2, fighter), 'they win at least 90 %', ({ won }) => won >= 90, true),
      aim('one Worker who dodges well', [good], 'hardly ever', ({ won }) => won <= 10),
      aim('one Worker who goes straight at it', [careless], 'hopeless', ({ won }) => won <= 2),
      aim('a Worker runs at the first sign', [runs], 'at least 90 % get away', ({ lives }) => lives >= 90, true),
      aim('a Juvenile runs at the first sign', [youngRuns], 'at least 75 % get away', ({ lives }) => lives >= 75, true),
      aim('a Juvenile with her three guardians runs', [youngRuns, ...guards], 'she lives at least 90 %', ({ lives }) => lives >= 90),
    ],
    others: [
      ['one middling Worker', [middling]], ['one Soldier who dodges well', [{ ...good, kind: 'soldier' }]], ['one Worker never stands still and minds no sign', [worker('circles')]], ['two good Workers who hold on', many(2, holdsOn(0.8, true))], ['four middling Workers', many(4, middling)],
      ['a Juvenile with her three guardians stands there', [young, ...guards]], ['two middling Workers, as it is in the game', many(2, middling), { asLived: true }], ['three middling Workers, as it is in the game', many(3, middling), { asLived: true }],
    ],
    levels: [THREE, TWO_GOOD, TWO_STRONG, ['a Juvenile alone runs', [youngRuns]], BY_LUCK],
    whatIf: [
      ['her bite 12 times instead of 8.8: two are enough for a Worker', { times: { bite: 12 } }], ['after a miss she stands there half as long again', { mind: { misses: [1.65, 2.25] } }], ['she gets her breath back as slowly as the jumping spider', { mind: { recovers: 4.5 } }],
      ['badly hurt she doesn’t run away', { mind: { hurt: 0 } }], ['she goes round for twice as long between two charges', { mind: { ready: [0.5, 1.6] } }],
    ],
  },
  [CANE]: {
    word: 'cane spider', group: THREE, few: TWO_GOOD, blow: 'bite', land: 'forest',
    aims: [
      aim('three middling Workers', many(3, middling), 'they win at least 85 %', ({ won }) => won >= 85, true),
      aim('two middling Workers', many(2, middling), 'hardly ever', ({ won }) => won <= 10, true),
      aim('two Workers who dodge well', many(2, good), 'about every second time', ({ won }) => between(won, 30, 65)),
      aim('two middling Soldiers', many(2, fighter), 'they win at least 85 %', ({ won }) => won >= 85, true),
      aim('one Worker who dodges well', [good], 'nobody by herself', ({ won }) => won <= 2),
      aim('one Worker who goes straight at it', [careless], 'hopeless', ({ won }) => won <= 2),
      aim('a Worker runs at the first sign', [{ ...runs, ...FAR }], 'at least 90 % get away', ({ lives }) => lives >= 90, true),
      aim('a Juvenile runs at the first sign', [{ ...youngRuns, ...FAR }], 'at least 75 % get away', ({ lives }) => lives >= 75, true),
      aim('a Juvenile with her three guardians runs', [{ ...youngRuns, ...FAR }, ...guards], 'she lives at least 90 %', ({ lives }) => lives >= 90),
    ],
    others: [
      ['one Soldier who dodges well', [{ ...good, kind: 'soldier' }]], ['one Worker never stands still and minds no sign', [worker('circles')]], ['two good Workers who hold on', many(2, holdsOn(0.8, true))], ['four middling Workers', many(4, middling)],
      ['a Juvenile runs who was near already', [youngRuns]], ['a Juvenile with her three guardians stands there', [young, ...guards]], ['two Workers who dodge well, as it is in the game', many(2, good), { asLived: true }], ['three middling Workers, as it is in the game', many(3, middling), { asLived: true }],
    ],
    levels: [THREE, TWO_GOOD, TWO_STRONG, ['a Juvenile alone runs', [{ ...youngRuns, ...FAR }]], ['a Juvenile alone runs at 8 signs of 10', [{ ...youngRuns, ...FAR, skill: 0.8 }]]],
    whatIf: [
      ['her bite 13 times instead of 9.3: two are enough for a Worker', { times: { bite: 13 } }], ['after a miss she stands there half as long again', { mind: { misses: [1.8, 2.4] } }], ['she gets her breath back as slowly as the jumping spider', { mind: { recovers: 4.5 } }],
      ['badly hurt she doesn’t run away', { mind: { hurt: 0 } }], ['she goes round for twice as long between two darts', { mind: { ready: [0.6, 1.8] } }],
    ],
  },
  [MIMIC]: {
    word: 'ant mimic', group: TWO, few: ONE_GOOD, blow: 'bite', land: 'shrubland',
    aims: [
      aim('one Worker who dodges well', [good], 'an even fight', ({ won }) => between(won, 45, 65), true),
      aim('two middling Workers', many(2, middling), 'they win at least 90 %', ({ won }) => won >= 90, true),
      aim('one Soldier who dodges well', [{ ...good, kind: 'soldier' }], 'she wins at least 85 %', ({ won }) => won >= 85),
      aim('one Worker who goes straight at it', [careless], 'she loses', ({ won }) => won <= 10),
      aim('a Worker who has bitten her runs at the first sign', [{ ...runs, ...BITTEN }], 'always gets away, unhurt', ({ lives, hits }) => lives === 100 && hits === 0, true),
      aim('a Juvenile who has bitten her runs at the first sign', [{ ...youngRuns, ...BITTEN }], 'always gets away, unhurt', ({ lives, hits }) => lives === 100 && hits === 0, true),
      aim('a Juvenile who only stands there', [young], 'nothing happens to her', ({ lives, hits }) => lives === 100 && hits === 0),
    ],
    others: [
      ['one middling Worker', [middling]], ['one Worker never stands still and minds no sign', [worker('circles')]], ['one good Worker who holds on', [holdsOn(0.8, true)]], ['two Workers who mind no sign', many(2, careless)], THREE,
      ['one Worker who dodges well, as it is in the game', [good], { asLived: true }], ['two middling Workers, as it is in the game', many(2, middling), { asLived: true }],
    ],
    levels: [ONE_GOOD, STRONG, TWO, ['a Juvenile alone who has bitten her runs', [{ ...youngRuns, ...BITTEN }]]],
    whatIf: [
      ['her bite 12 times instead of 17', { times: { bite: 12 } }], ['her bite 20 times instead of 17', { times: { bite: 20 } }], ['after a miss she stands there half as long again', { mind: { misses: [1.05, 1.65] } }],
      ['she gets her breath back as slowly as the jumping spider', { mind: { recovers: 4.5 } }], ['hurt she doesn’t run away', { mind: { hurt: 0 } }],
    ],
  },
};

const wanted = process.argv.slice(2).filter((a) => a !== '--');
for (const name of wanted) if (!(ON_FOOT as readonly string[]).includes(name)) throw new Error(`there is no ${name}: ${ON_FOOT.join(', ')}`);
const PLAYED: readonly OnFoot[] = wanted.length === 0 ? ON_FOOT : ON_FOOT.filter((key) => wanted.includes(key));
const say = (rows: readonly Row[], words: (r: Row) => string): void => { for (const r of rows) console.log(words(r)); };
const line = (r: Row): string => `ants win ${String(r.antsWin).padStart(5)} %, first lives ${String(r.firstLives).padStart(5)} %, ${String(r.seconds).padStart(3)} s${r.wonIn === null ? '' : `, won in ${r.wonIn10}, ${r.wonIn}, ${r.wonIn90}`}; ${r.signs} signs, ${r.hits} hits, animal left ${r.animalLeft} %`;
const named = (species: OnFoot, fight: string): string => `${ASKED[species].word}, ${fight}`;

const aims = PLAYED.flatMap((species) => ASKED[species].aims.map(({ fight, roles, aim: words, isMet }): Row => {
  const t = told(plays(species, roles, MANY));
  return { animal: species, fight: named(species, fight), aim: words, met: isMet(t), ...t.row };
}));
console.log('\nWHAT WAS ASKED FOR');
say(aims, (r) => `${r.met === true ? 'met   ' : 'MISSED'} ${String(r.fight).padEnd(62)} ${String(r.aim).padEnd(42)} ${line(r)}`);

const CASTES: readonly (readonly [Role['kind'], string])[] = [['worker', 'Worker'], ['soldier', 'Soldier'], ['flyer', 'Flyer']];
const who: Row[] = [];
for (const species of PLAYED) for (const [kind, caste] of CASTES) for (const { id: stage, name } of STAGES.filter(({ from }) => from >= startOf('juvenile'))) for (const company of ['alone', 'with three guardians'] as const) for (const care of ['careless', 'careful'] as const) {
  const she: Role = care === 'careless' ? { kind, stage, plays: 'goes' } : { kind, stage, plays: 'dodges', skill: 0.8, saves: true }, t = told(plays(species, company === 'alone' ? [she] : [she, ...guards], EACH));
  who.push({ animal: species, caste, stage: name, company, care, ...t.row });
}
console.log('\nWHO WINS HOW OFTEN, AND LIVES (percent, and the seconds it takes)');
for (const species of PLAYED) for (const company of ['alone', 'with three guardians']) for (const care of ['careless', 'careful']) {
  const rows = who.filter((r) => r.animal === species && r.company === company && r.care === care);
  console.log(`${species.padEnd(15)} ${company.padEnd(20)} ${care.padEnd(9)} ${CASTES.map(([, caste]) => `${caste}: ${rows.filter((r) => r.caste === caste).map((r) => `${String(r.stage)} ${Math.round(r.antsWin as number)}/${Math.round(r.firstLives as number)} ${r.seconds}s`).join(', ')}`).join(' | ')}`);
}

const skill: Row[] = [];
for (const species of PLAYED) for (const s of [0, 0.3, 0.5, 0.8, 1]) skill.push({ animal: species, skill: s, ...told(plays(species, [worker('dodges', s, { saves: s >= 0.8 })], FEWER)).row });
console.log('\nONE WORKER ALONE, BY HOW GOOD SHE IS');
say(skill, (r) => `${String(r.animal).padEnd(15)} skill ${String(r.skill).padEnd(4)} ${line(r)}`);

const others = PLAYED.flatMap((species) => ASKED[species].others.map(([fight, roles, options]): Row => ({ animal: species, fight: named(species, fight), ...told(plays(species, roles, FEWER, options)).row })));
console.log('\nWHAT ELSE SOMEBODY COULD TRY');
say(others, (r) => `${String(r.fight).padEnd(64)} ${line(r)}`);

/** One of this level, its points dealt by lot. */
const strong = (species: HunterKey, level: number, i: number): HunterStats => {
  const { health = 1, stamina = 1, bite = 1 } = statsOf({ species, level, size: 1, wild: deal(level - 1, eligible(species), mulberry32(977 * i + level)) });
  return { health, stamina, bite };
};
/** How the levels of wild animals are spread, wherever on the island (Joshua, 2026-12-28): so many of a hundred are from this level to that one, all of those alike. The game's own is `wild/levels.ts`. */
const SPREAD = [[60, 1, 50], [20, 51, 90], [8, 91, 110], [7, 111, 130], [5, 131, 150]] as const;
/** The level of one of so many that are spread like that, the lowest first. */
function anyLevel(i: number, of: number): number {
  let left = (100 * (i + 0.5)) / of;
  for (const [part, from, to] of SPREAD) {
    if (left < part) return from + Math.floor((left / part) * (to - from + 1));
    left -= part;
  }
  return 150;
}
const levels: Row[] = [];
for (const species of PLAYED) for (const [fight, roles, options = {}] of ASKED[species].levels) {
  for (const level of [1, 10, 25, 50, 75, 100, 125, 150]) levels.push({ animal: species, fight: named(species, fight), level, ...told(plays(species, roles, EACH, (i) => ({ ...options, stats: strong(species, level, i) }))).row });
  levels.push({ animal: species, fight: named(species, fight), level: 'any', ...told(plays(species, roles, 2 * FEWER, (i) => ({ ...options, stats: strong(species, anyLevel(i, 2 * FEWER), i) }))).row });
}
/** From which level on one blow is the end of somebody with all of her health, on the average. */
const deadly: Row[] = [];
for (const species of PLAYED) for (const [name, she] of [['Juvenile Worker', { kind: 'worker', growth: startOf('juvenile') }], ['Juvenile Soldier', { kind: 'soldier', growth: startOf('juvenile') }], ['grown Worker', { kind: 'worker', growth: 1 }], ['grown Soldier', { kind: 'soldier', growth: 1 }], ['grown Worker, 49 points', { kind: 'worker', growth: 1, points: POINTS }]] as const) {
  const { blow } = ASKED[species], health = mostOf(she, 'health'), { times, effects } = attackOf(species, blow), all = times + effects.filter(({ id }) => id === 'venom' || id === 'bleeding').reduce((sum, { strong: s, lasts }) => sum + s * lasts, 0);
  const isDeadly = (level: number): boolean => { let sum = 0; for (let i = 0; i < 100; i += 1) sum += strong(species, level, i).bite; return (sum / 100) * all >= health; };
  let from: number | null = null;
  for (let level = 1; level <= 150 && from === null; level += 1) if (isDeadly(level)) from = level;
  deadly.push({ animal: species, attack: blow, who: name, health: Math.round(health), oneIsEnoughFromLevel: from });
}
console.log('\nANIMALS OF EVERY LEVEL (how many in a hundred: the ants win, and the first of them lives; how many of the others die; `any`: as they are spread over the island)');
for (const fight of new Set(levels.map((r) => r.fight))) console.log(`${String(fight).padEnd(62)} ${levels.filter((r) => r.fight === fight).map((r) => `${r.level}: ${Math.round(r.antsWin as number)}/${Math.round(r.firstLives as number)}${r.othersLost === 0 ? '' : ` -${r.othersLost}`}`).join('  ')}`);
console.log('\nFROM WHICH LEVEL ON ONE BLOW IS ENOUGH');
for (const { animal, attack, who: she, health, oneIsEnoughFromLevel: from } of deadly) console.log(`${animal} (${attack}): a ${she} with all of her ${health} health ${from === null ? 'always lives through one' : `from level ${from} on`}`);

const island = realGround(), places = Object.values(PLACES);
const ground = PLAYED.flatMap((species) => ASKED[species].aims.filter((a) => a.ground === true).map(({ fight, roles }): Row => ({
  animal: species, fight: named(species, fight), ...told(plays(species, roles, GROUND, (i) => { const p = places[i % places.length]; return { ground: island, at: world(p.wx + 37 * i, p.wz - 29 * i), most: 400 }; })).row,
})));
console.log('\nON THE ISLAND’S OWN GROUND');
say(ground, (r) => `${String(r.fight).padEnd(62)} ${line(r)}`);

/** One number after another, and the two fights it matters for. */
const whatIf = PLAYED.flatMap((species) => [['as it is', {}] as const, ...ASKED[species].whatIf].map(([what, options]): Row => {
  const { few: [fewer, them], group: [group, all] } = ASKED[species], a = told(plays(species, them, FEWER, options)), b = told(plays(species, all, FEWER, options));
  return { animal: species, what, few: fewer, fewWin: a.won, fewIn: a.row.wonIn, group, groupWins: b.won, firstLives: b.lives, groupIn: b.row.wonIn };
}));
console.log('\nWHAT IF');
say(whatIf, (r) => `${String(r.animal).padEnd(15)} ${String(r.what).padEnd(62)} ${r.few} ${String(r.fewWin).padStart(5)} % in ${String(r.fewIn).padStart(4)} s; ${r.group} ${String(r.groupWins).padStart(5)} % in ${r.groupIn} s, the first lives ${r.firstLives} %`);

/** Somebody walks straight on, at so many cm/s, for so many minutes, and stops for a while in every half minute. How often is there one? */
function meets(species: HunterKey, perHectare: number, speed: number, stops: number, minutes: number): Row {
  const CELL = 400, stats = strong(species, 1, 0), dt = 1 / 20, she: { -readonly [K in keyof Somebody]: Somebody[K] } = { name: 'a1', what: 'ant', at: HERE, height: 0, going: v3(), faces: v3(1, 0, 0), length: 0.45, counts: 1, flies: false, hangsOn: null, standsOn: null };
  const seats = (from: { readonly wx: number; readonly wz: number }, within: number): HunterSeat[] => {
    const out: HunterSeat[] = [];
    for (let cx = Math.floor((from.wx - within) / CELL); cx <= (from.wx + within) / CELL; cx += 1) for (let cz = Math.floor((from.wz - within) / CELL); cz <= (from.wz + within) / CELL; cz += 1) {
      const roll = mulberry32(Math.imul(cx, 73_856_093) ^ Math.imul(cz, 19_349_663)), expected = (perHectare * CELL * CELL) / 1e8, there = Math.floor(expected) + (roll() < expected % 1 ? 1 : 0);
      for (let n = 0; n < there; n += 1) {
        const home = world((cx + roll()) * CELL, (cz + roll()) * CELL);
        if (Math.hypot(home.wx - from.wx, home.wz - from.wz) < within) out.push({ name: `i:${species}:${cx}.${cz}.${n}`, species, size: 1, at: home, stats, now: { at: home, hunger: HUNGRY } });
      }
    }
    return out;
  };
  const minds = new Minds({ seats, ground: FLAT }), near = new Set<string>(), after = new Set<string>(), struck = new Set<string>(), light = lightFor(species);
  let there = 0, frames = 0;
  for (let t = 0; t < minutes * 60; t += dt) {
    const v = t % 30 < stops ? 0 : speed;
    she.at = world(she.at.wx + v * dt, she.at.wz);
    she.going.x = v;
    minds.update({ at: she.at, all: [she], light, temper: DECIDED, dt, left: () => 1 });
    frames += 1;
    there += minds.moved.length;
    for (const { name, at: p, act } of minds.moved) {
      if (Math.hypot(p.wx - she.at.wx, p.wz - she.at.wz) < 30) near.add(name);
      if (minds.find(name)?.after !== she.name) continue;
      after.add(name);
      if (act === RUSHES[species]) struck.add(name);
    }
  }
  const every = (n: number): number | null => (n === 0 ? null : Math.round((10 * minutes) / n) / 10);
  return { animal: species, perHectare, speed, stopsOf30: stops, within5m: Math.round((10 * there) / frames) / 10, minutesToOneWithin30cm: every(near.size), minutesToOneAfterHer: every(after.size), minutesToOneThatStrikes: every(struck.size) };
}
const met: Row[] = [];
for (const species of PLAYED) for (const [speed, stops] of [[10, 0], [10, 10]]) met.push({ land: ASKED[species].land, ...meets(species, kindFor(species).perHectare[ASKED[species].land], speed, stops, 600) });
console.log('\nHOW OFTEN ONE IS MET');
say(met, (r) => `${String(r.animal).padEnd(15)} ${r.perHectare} a hectare (${r.land}), she goes ${r.speed} cm/s and stops ${r.stopsOf30} s of 30: about ${r.within5m} within 5 m; one within 30 cm every ${r.minutesToOneWithin30cm} min, one goes for her every ${r.minutesToOneAfterHer ?? 'never'}, strikes every ${r.minutesToOneThatStrikes ?? 'never'}`);

/** The worm's: so much XP for so many bites of a grown Worker. */
const WORM = { xp: CREATURES.earthworm.xp ?? 0, bites: Math.ceil((CREATURES.earthworm.stats.health?.base ?? 0) / (ABILITIES.bite.damage ?? 1)) };
/** What it is worth more for being dangerous. */
const DANGER = 1.25;
const worth = PLAYED.map((species): Row => {
  const { group: [group], few: [few] } = ASKED[species], of = (fight: string): Row => aims.find((r) => r.fight === named(species, fight)) as Row;
  const bites = Math.round(((of(group).bites as number) + (of(few).bites as number) * (100 / (100 - (of(few).animalLeft as number)))) / 2), even = (bites * WORM.xp) / WORM.bites;
  return { animal: species, bitesItTakes: bites, atTheWormsRate: Math.round(even), forTheDanger: DANGER, xp: Math.round((even * DANGER) / 10) * 10 };
});
console.log('\nWHAT EACH IS WORTH');
say(worth, (r) => `${String(r.animal).padEnd(15)} ${r.bitesItTakes} bites of a grown Worker. At the worm's ${WORM.xp} XP for ${WORM.bites} bites that is ${r.atTheWormsRate}, and with ${Math.round(100 * (DANGER - 1))} % more for the danger ${r.xp}`);

// ---- Written down, with what is known of those who weren't played now ------------------------------
const FILE = 'balance/results/hunters.json', played = { aims, who, skill, others, levels, deadly, ground, 'what-if': whatIf, meets: met, worth };
/** What each was played with: the numbers one moves and strikes by, and its strength. How it lives has a file of its own. */
interface PlayedWith { readonly numbers: Record<string, object>; readonly animals: Record<string, object> }
const known = existsSync(FILE) && PLAYED.length < ON_FOOT.length ? (JSON.parse(readFileSync(FILE, 'utf8')) as { readonly playedWith: PlayedWith; readonly tables: Readonly<Record<string, readonly Row[]>> }) : null;
const tables = Object.fromEntries(Object.entries(played).map(([table, rows]) => {
  const all = [...(known?.tables[table] ?? []).filter((r) => !PLAYED.some((key) => key === r.animal)), ...rows];
  return [table, ON_FOOT.flatMap((key) => all.filter((r) => r.animal === key))];
}));
const of = <T>(what: keyof PlayedWith, now: (key: OnFoot) => T): object => Object.fromEntries(ON_FOOT.flatMap((key): [string, unknown][] => (PLAYED.includes(key) ? [[key, now(key)]] : known?.playedWith[what][key] === undefined ? [] : [[key, known.playedWith[what][key]]])));
write('hunters', {
  study: 'The animals that fight back against ants', says: 'Fights played out with the game’s own minds, on its own legs, breath and bites. What the players are like is a guess: at so many signs of a hundred they do the right thing after 0.3 to 0.5 s',
  hypothetical: ['how good the players are', 'the armor in data/creatures.json is not counted here: the parts of a body are its shell'], battlesPerMatchup: MANY,
}, tables, {
  playedWith: {
    numbers: of('numbers', (key) => ({ acts: MINDS[key].acts, mind: MINDS[key].mind, attacks: MINDS[key].attacks })),
    animals: of('animals', (key) => ({ stats: CREATURES[key].stats, mends: CREATURES[key].mends })),
  },
});
