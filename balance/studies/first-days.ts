/**
 * WHAT SOMEBODY MEETS IN AN EASY REGION in her first days: at level 1, 10 and 25. `npx vite-node balance/studies/first-days.ts`, about four minutes.
 *
 * Nobody is protected for being new (Joshua, 2026-12-28), and a level has nothing to do with how far a nest is. So this is what there is: animals out of real seats round the nests of the easy regions, with the level, the size and the points they have there.
 *
 *   fights   of a hundred of a kind, how many she brings down: alone, with her three guardians, with a fourth; and how often she lives when she would rather run
 *   meets    how long she walks, straight on, until one is near her, and until one goes for her
 *
 * WHO SHE IS. A Worker. At level 1 she has just come out of the tutorial anthill, a Juvenile. An hour and a quarter later she is grown, and level 10 takes about eight hours (`progress-rounds.ts`): so at 10 and 25 she is, with as many points in every stat.
 * WHO GOES WITH HER: two Workers and a Major, until she is Sub-adult. For the grown one it is what it would be with them. The fourth is one Worker more.
 *
 * GUESSED: how well she plays (`hunters-arena.ts`). `middling`: at five signs of ten she does the right thing, and `good` at eight, and she saves her breath. It matters more than her level.
 * EVERY ONE HERE HAS DECIDED TO FIGHT. In the game three hungry spiders of ten begin with her, and of the beetles whose jaws she stands before one of twenty (`aggression` in `data/habits.json`). The others let her be, and so does nearly every spider that has eaten:
 * so it is longer until one goes for her than `meets` says.
 * A WORM HURTS NOBODY: whom she can't bring down gets away. Worms are fought by the simulator's rules, where they get away sooner than in the game.
 */
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { cellAt, cellCentre } from '../../src/engine/world/objects/cells';
import { MARCH, speedAt } from '../../src/game/ants/paces';
import type { HunterKey } from '../../src/game/hunters/contract';
import { MINDS } from '../../src/game/hunters/mind/numbers';
import type { StageId } from '../../src/game/life/growth';
import { insectName } from '../../src/game/life/names';
import type { Points } from '../../src/game/life/points';
import { NESTS } from '../../src/game/nest/catalog';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { beingOf } from '../../src/game/wild/being';
import type { Being } from '../../src/game/wild/contract';
import { statsOf } from '../../src/game/wild/numbers';
import { CREATURES, type CreatureKey } from '../../src/game/wild/species';
import { DANGER, kindFor } from '../../src/game/wildlife/kinds';
import { regionAt } from '../../src/game/world/regions';
import { battle } from '../sim/battle';
import { rngOf, seedOf } from '../sim/rng';
import { liveSheet, liveWorm } from '../sim/sheet';
import { Fight, type Role } from './hunters-arena';
import { evenly, raise, round } from './progress-lib';
import { write, type Row } from './write';

const EACH = 120, EASY = 1;
const nests = NESTS.filter(({ at }) => regionAt(at).difficulty === EASY);
/** So many of a kind, each from another square within 80 m of a nest in an easy region. */
function some(species: CreatureKey): readonly Being[] {
  const out: Being[] = [];
  for (let i = 0; out.length < EACH; i += 1) {
    const { cx, cz } = cellAt(nests[i % nests.length].at), cell = { cx: cx + ((i * 7) % 11) - 5, cz: cz + ((i * 5) % 9) - 4 }, who = beingOf(WORLD_SEED, insectName(species, cell.cx, cell.cz, i % 3), 0, DEFAULT_SETTINGS);
    if (who !== null && regionAt(cellCentre(cell)).difficulty === EASY) out.push(who);
  }
  return out;
}

interface She { readonly level: number; readonly stage: StageId; readonly points: Points }
const SHE: readonly She[] = [{ level: 1, stage: 'juvenile', points: {} }, { level: 10, stage: 'adult', points: evenly(9) }, { level: 25, stage: 'adult', points: evenly(24) }];
const PLAYS = [['middling', { skill: 0.5 }], ['good', { skill: 0.8, saves: true }]] as const;
const THREE: readonly Role[] = [{ kind: 'soldier', plays: 'guards', from: 13 }, { kind: 'worker', plays: 'guards', from: 12 }, { kind: 'worker', plays: 'guards', from: 14 }], FOUR: readonly Role[] = [...THREE, { kind: 'worker', plays: 'guards', from: 15 }];
const percent = (n: number): number => round((100 * n) / EACH, 0);
const animals = Object.fromEntries((['earthworm', 'jumping-spider', 'stag-beetle'] as const).map((species) => [species, some(species)])) as Readonly<Record<'earthworm' | HunterKey, readonly Being[]>>;

const fights: Row[] = [];
for (const { level, stage, points } of SHE) {
  const her = liveSheet({ species: 'ant.fire.red', caste: 'worker', stage, points }), help = [liveSheet({ species: 'ant.fire.red', caste: 'soldier', helps: true }), ...[1, 2, 3].map(() => liveSheet({ species: 'ant.fire.red', caste: 'worker', helps: true }))];
  const kills = (with_: number): number => percent(animals.earthworm.filter((worm, i) => {
    const plain = liveWorm(worm.size), foe = raise(plain, { health: (statsOf(worm).health ?? 1) / plain.health, bite: 1, stamina: 1 }, worm.level);
    const r = battle([her, ...help.slice(0, with_)].map((sheet) => ({ sheet })), [{ sheet: foe }], rngOf(seedOf(`first days/worm/${level}/${with_}`) + i), { multipliers: false });
    return r.won === 0 && r.by !== 'flight';
  }).length);
  fights.push({ level, she: `${stage} Worker`, plays: 'any', animal: 'earthworm', meanLevel: round(animals.earthworm.reduce((sum, w) => sum + w.level, 0) / EACH, 0), alone: kills(0), withThree: kills(3), withFour: kills(4), livesWhenSheRuns: null });
  for (const species of ['jumping-spider', 'stag-beetle'] as const) for (const [plays, how] of PLAYS) {
    const all = (roles: readonly Role[]): readonly ReturnType<Fight['play']>[] => animals[species].map((who, i) => { const { health = 1, stamina = 1, bite = 1 } = statsOf(who); return new Fight(species, roles, (7919 + i * 104_729) >>> 0, { size: who.size, stats: { health, stamina, bite } }).play(); });
    const she: Role = { kind: 'worker', stage, points, plays: 'dodges', ...how }, wins = (others: readonly Role[]): number => percent(all([she, ...others]).filter((r) => r.by === 'won' && r.left[0] > 0).length);
    fights.push({
      level, she: `${stage} Worker`, plays, animal: species, meanLevel: round(animals[species].reduce((sum, w) => sum + w.level, 0) / EACH, 0),
      alone: wins([]), withThree: wins(THREE), withFour: wins(FOUR), livesWhenSheRuns: percent(all([{ ...she, plays: 'runs' }]).filter((r) => r.left[0] > 0).length),
    });
  }
}

/** Straight on at March over one kind of land: how long until one is within 30 cm, which is about as far as a spider sees, and until one goes for her that doesn't let her pass. Of four that are so near three notice her (`meets` in `hunters.ts`, where that is walked). A beetle begins only with somebody who stays before its jaws, so with nobody who walks by. */
const NOTICES = { 'jumping-spider': 0.75, 'stag-beetle': 0 } as const;
const PACE = speedAt({ kind: 'worker', growth: 1 } as Parameters<typeof speedAt>[0], MARCH, DEFAULT_SETTINGS), NEAR = 30, meets: Row[] = [];
for (const species of ['jumping-spider', 'stag-beetle'] as const) for (const land of ['grassland', 'shrubland', 'forest'] as const) {
  const kind = kindFor(species), goes = NOTICES[species] * MINDS[species].habits.aggression;
  const [easy, , hard] = DANGER.byDifficulty.map((by) => kind.perHectare[land] * kind.times * (kind.hunts ? by : 1)), minutes = (many: number): number | null => (many <= 0 ? null : round(1 / ((many / 1e8) * 2 * NEAR * PACE * 60), 0));
  meets.push({ animal: species, land, perHectareInAnEasyRegion: easy, minutesToOneNearHer: minutes(easy), minutesToOneThatGoesForHer: minutes(easy * goes), theSameInAHardRegion: minutes(hard * goes) });
}

write('first-days', {
  study: 'What somebody meets in an easy region at level 1, 10 and 25', says: '`fights`: of a hundred animals as they really are there, how many she brings down and lives, alone, with her three guardians and with a fourth, and how often she lives when she runs from the first sign on. Played out with the game’s own minds, legs, breath and bites. `meets`: minutes of walking.',
  hypothetical: ['how well she plays', 'her guardians once she is grown: in the game they leave her when she is Sub-adult', 'worms get away sooner in the simulator than in the game'], battlesPerMatchup: EACH,
}, { fights, meets }, { cmPerSecond: PACE, playedWith: Object.fromEntries((['earthworm', 'jumping-spider', 'stag-beetle'] as const).map((s) => [s, CREATURES[s].stats])) });
console.table(fights);
console.table(meets);
