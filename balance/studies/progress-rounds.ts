/**
 * QUESTS THAT COME AGAIN: how long the levels take with them, and what somebody gets who only looks for the easiest way. `npx vite-node balance/studies/progress-rounds.ts`
 *
 * The boards, the counts, the shares, what they pay and how levels go up are the game's own code (`src/game/quest/rounds.ts`, `life/life.ts`). She plays through them round by round, at a nest and in a region
 * that the seed chooses, until she is at the highest level.
 *
 * GUESSED: how long a quest takes. That is the way it asks for (`way`, cm, at March, which is 10 cm/s for a grown Worker) and what there is to do at the end of it (`hands`, s). The ways are the ones there really are: the next
 * nest is 29 m off in the middle, dew lies 60 cm apart, and sweet plants and seed heads stand 1 to 2 m from a nest. And guessed is how people play (`STYLES`).
 *
 * LEFT OUT, and all of it would make it slower: dying, hunger, night, and that somebody grows. What would make it quicker: two quests on one way, and running.
 */
import { MARCH, speedAt } from '../../src/game/ants/paces';
import { HIGHEST_LEVEL, learn, newLife, xpFor } from '../../src/game/life/life';
import { NESTS } from '../../src/game/nest/catalog';
import { boardOf, BOARDS, payOf, ROUND_KINDS, ROUND_LAYERS, TEMPLATES, turnsAt, type RoundLayer, type RoundQuest } from '../../src/game/quest/rounds';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { levelAt, rangeOf, spreadOf } from '../../src/game/wild/levels';
import { xpOf } from '../../src/game/wild/numbers';
import { regionOf, REGIONS } from '../../src/game/world/regions';
import { rngOf, seedOf, type Rng } from '../sim/rng';
import { round } from './progress-lib';
import { write, type Row } from './write';

/** All there is to learn from once: the tutorial, the first quests, growing up and first tastes (`progress.ts`). */
const ONCE = 1490;
/** What a worm teaches on the whole in an easy, a middling and a hard region, by how their levels fall in the game: 112, 122 and 132. Up to v3.0.80, when all of them were of level 1, it was 80. */
const WORMS = [1, 2, 3].map((difficulty) => {
  const { lowest, highest } = rangeOf(DEFAULT_SETTINGS), bands = spreadOf(DEFAULT_SETTINGS, difficulty), many = 10_000;
  return Array.from({ length: many }, (_, i) => xpOf({ species: 'earthworm', level: levelAt((i + 0.5) / many, lowest, highest, bands), size: 1 })).reduce((a, b) => a + b, 0) / many;
});
const wormOf = (region: string): number => WORMS[(regionOf(region)?.difficulty ?? 2) - 1];
const MINUTES = turnsAt(0) / 60_000, PACE = speedAt({ kind: 'worker', growth: 1 } as Parameters<typeof speedAt>[0], MARCH, DEFAULT_SETTINGS);
const nextNest = ((far) => far.sort((a, b) => a - b)[far.length >> 1])(NESTS.map((n) => Math.min(...NESTS.filter((m) => m !== n && m.region === n.region).map((m) => Math.hypot(m.at.wx - n.at.wx, m.at.wz - n.at.wz)))));

/** GUESS: for each of them how far she goes, cm, and what she does there, s. `n`: how many are asked. */
const TAKES: Readonly<Record<string, (n: number) => { readonly way: number; readonly hands: number }>> = {
  'dew-round': (n) => ({ way: 120 + 90 * n, hands: 6 * n }), 'sweet-tooth': (n) => ({ way: 120 + 160 * n, hands: 25 * n }), 'top-of-the-grass': (n) => ({ way: 120 + 120 * n, hands: 25 * n }), lookout: () => ({ way: 260, hands: 25 }),
  doorstep: (n) => ({ way: 120 + 110 * n, hands: 5 }), 'well-fed': () => ({ way: 80, hands: 30 }), 'for-the-road': () => ({ way: 80, hands: 45 }), 'forty-winks': () => ({ way: 60, hands: 25 }), 'news-for-the-queen': () => ({ way: 80, hands: 5 }),
  'seed-run': (n) => ({ way: 60 + 260 * n, hands: 14 * n }), 'border-walk': (n) => ({ way: 420 * (n + 1), hands: 0 }), 'word-from-elsewhere': (n) => ({ way: 300 + 525 * n, hands: 60 }),
  'meat-for-the-brood': (n) => ({ way: 500 + 500 * n, hands: 180 + 15 * n }), 'something-big': () => ({ way: 800, hands: 240 }),
  'good-neighbors': (n) => ({ way: nextNest + 260 * n, hands: 14 * n }), 'water-elsewhere': (n) => ({ way: 2050 + 70 * n, hands: 6 * n }), 'strange-and-sweet': (n) => ({ way: 2050 + 160 * n, hands: 25 * n }), 'other-pastures': (n) => ({ way: 2050 + 120 * n, hands: 25 * n }),
  'view-from-there': (n) => ({ way: nextNest * n, hands: 25 * n }), 'far-and-wide': (n) => ({ way: 1500 + 1050 * (n - 1), hands: 0 }), 'first-footprints': () => ({ way: nextNest * 1.5, hands: 40 }), 'all-of-us': () => ({ way: 800, hands: 330 }),
};
/** `wings`: what a way takes her of what it takes on foot. */
const minutesOf = ({ is: { id }, count }: Pick<RoundQuest, 'is' | 'count'>, wings = 1): number => { const { way, hands } = TAKES[id](count); return ((way / PACE) * wings + hands) / 60; };

// ---- 1. Each by itself -----------------------------------------------------------------

const each: Row[] = TEMPLATES.map((t) => {
  const at = (n: number, share: number): number => share / minutesOf({ is: t, count: n } as RoundQuest);
  const [few, many] = t.count, [least, most] = t.share;
  return { id: t.id, board: t.layer, kind: ROUND_KINDS[t.kind].name, wild: t.wild === true, count: few === many ? `${few}` : `${few} to ${many}`, share: least === most ? `${least}` : `${least} to ${most}`, minutes: `${round(minutesOf({ is: t, count: few } as RoundQuest), 1)}${few === many ? '' : ` to ${round(minutesOf({ is: t, count: many } as RoundQuest), 1)}`}`, percentAMinute: round((at(few, least) + at(many, most)) / 2, 2) };
});

/** What the boards of a round come to in the middle, % of a level and minutes, over every nest and region for two days. */
const supply: Row[] = [true, false].map((wild) => {
  const sum = (layer: RoundLayer, places: readonly string[]): { share: number; minutes: number } => {
    const all = places.flatMap((p) => [...Array(96).keys()].flatMap((r) => boardOf(layer, p, r, wild)));
    return { share: all.reduce((s, q) => s + q.share, 0) / places.length / 96, minutes: all.reduce((s, q) => s + minutesOf(q), 0) / places.length / 96 };
  };
  const local = sum('local', NESTS.map((n) => n.name)), regional = sum('regional', REGIONS.map((r) => r.id));
  return { world: wild ? 'her own' : 'a room', localShare: round(local.share, 1), localMinutes: round(local.minutes, 1), regionalShare: round(regional.share, 1), regionalMinutes: round(regional.minutes, 1), shareOfALevelARound: round(local.share + regional.share, 1), levelsAnHourAtTheMost: round(((local.share + regional.share) / 100) * (60 / MINUTES), 2) };
});

// ---- 2. Playing through all of it ----------------------------------------------------------

/** GUESS: how somebody plays. */
interface Style {
  readonly name: string;
  /** How much of her time goes into quests, and how many times as long as it need be each of them takes her. */
  readonly keen: number;
  readonly slow: number;
  /** She takes what pays best for its time, and not what comes first. */
  readonly picks: boolean;
  /** Worms she brings down on the side, so many an hour, where there are any. And with nothing left to do she does nothing else, and it is `MOST_WORMS`. */
  readonly worms: number;
  /** She goes on to other regions for more of the same, s for each journey. Null: she stays. */
  readonly hops: number | null;
  /** Minutes she plays at a time. */
  readonly sits: number;
  /** She flies wherever she can. */
  readonly wings?: number;
}
const STYLES: readonly Style[] = [
  { name: 'modest', keen: 0.4, slow: 1.8, picks: false, worms: 1, hops: null, sits: 30 },
  { name: 'usual', keen: 0.65, slow: 1.4, picks: false, worms: 2, hops: null, sits: 60 },
  { name: 'heavy', keen: 0.9, slow: 1.1, picks: true, worms: 3, hops: null, sits: 180 },
  { name: 'region to region', keen: 1, slow: 1, picks: true, worms: 0, hops: 45, sits: 240 },
  { name: 'region to region, on wings', keen: 1, slow: 1, picks: true, worms: 0, hops: 45, sits: 240, wings: 0.35 },
];
/** GUESS: as many as anybody can find and bring down in an hour (`progress.ts`). */
const MOST_WORMS = 20;
const TO = [10, 25, 50, 100, 150] as const;
const SEEDS = 60;

/** Hours until each of `TO`. `capped`: no more than so many of a board are paid in a round, as in the game. */
function plays({ keen, slow, picks, worms, hops, sits, wings = 1 }: Style, wild: boolean, capped: boolean, rng: Rng): number[] {
  const life = newLife('a1', 'worker'), home = NESTS[Math.floor(rng() * NESTS.length)], hours: number[] = [];
  learn(life, ONCE);
  let minutes = 0, worldAt = Math.floor(rng() * 200) * MINUTES + rng() * MINUTES, sat = 0, worm = 0;
  const reached = (): void => { while (hours.length < TO.length && life.level >= TO[hours.length]) hours.push(minutes / 60); };
  reached();
  while (hours.length < TO.length && minutes < 60 * 3000) {
    const r = Math.floor(worldAt / MINUTES), done = new Set<string>(), paid: Record<RoundLayer, number> = { local: 0, regional: 0 };
    let left = (r + 1) * MINUTES - worldAt, region = home.region, open = ROUND_LAYERS.flatMap((l) => [...boardOf(l, l === 'local' ? home.name : region, r, wild)]);
    const spend = (m: number, many = worms): void => {
      left -= m; minutes += m; worldAt += m; sat += m;
      for (worm += wild ? (m / 60) * many : 0; worm >= 1; worm -= 1) learn(life, wormOf(region));
    };
    for (;;) {
      const there = open.filter((q) => !done.has(q.name) && (!capped || paid[q.is.layer] < BOARDS[q.is.layer].most)), worth = (q: RoundQuest): number => q.share / minutesOf(q, wings);
      const next = picks ? there.reduce<RoundQuest | null>((best, q) => (best === null || worth(q) > worth(best) ? q : best), null) : there[0] ?? null;
      if (next !== null) {
        const takes = (minutesOf(next, wings) * slow * (0.75 + 0.5 * rng())) / keen;
        // What she has begun she finishes in the next round, too.
        spend(takes);
        learn(life, payOf(next.share, life.level));
        done.add(next.name);
        paid[next.is.layer] += 1;
        reached();
      } else if (hops !== null && left > 6 && (!capped || paid.regional < BOARDS.regional.most)) {
        spend(hops / 60);
        region = REGIONS[Math.floor(rng() * REGIONS.length)].id;
        open = [...boardOf('regional', region, r, wild)];
      } else {
        spend(Math.max(0.01, left), MOST_WORMS * keen);
        reached();
      }
      if (left <= 0) break;
      // She puts the phone away. Her own world stands still meanwhile, and a room goes on: she comes back somewhere in another round.
      if (sat >= sits) {
        sat = 0;
        if (!wild) { worldAt += 60 * (4 + rng() * 40); break; }
      }
    }
    if (life.level >= HIGHEST_LEVEL) reached();
  }
  return hours;
}

const middle = (all: number[]): number => all.sort((a, b) => a - b)[all.length >> 1];
const runs = (style: Style, wild: boolean, capped = true): Row => {
  const all = Array.from({ length: SEEDS }, (_, i) => plays(style, wild, capped, rngOf(seedOf(`rounds/${style.name}/${wild}/${capped}/${i}`))));
  const at = TO.map((_, i) => middle(all.map((h) => h[i] ?? 3000)));
  return { style: style.name, world: wild ? 'her own' : 'a room', cap: capped, ...Object.fromEntries(TO.map((l, i) => [`hoursTo${l}`, round(at[i], at[i] < 10 ? 1 : 0)])), levelsAnHour: round((100 - 50) / (at[3] - at[2]), 2) };
};
const hours: Row[] = STYLES.flatMap((s) => [true, false].map((wild) => runs(s, wild)));
const without: Row[] = STYLES.filter((s) => s.hops !== null).flatMap((s) => [true, false].map((wild) => runs(s, wild, false)));

// ---- 3. The easy way ------------------------------------------------------------------------

/** % of a level an hour, for whoever does only this. */
const easy: Row[] = [];
{
  const everywhere = NESTS.flatMap((n) => [...Array(48).keys()].map((r) => boardOf('local', n.name, r, true))), rounds_ = everywhere.length, perHour = 60 / MINUTES;
  const small = everywhere.flatMap((b) => b.filter((q) => q.is.kind === 'small'));
  easy.push({ what: 'only the small ones, every round', percentAnHour: round((small.reduce((s, q) => s + q.share, 0) / rounds_) * perHour, 1), minutesAnHour: round((small.reduce((s, q) => s + minutesOf(q), 0) / rounds_) * perHour, 1), closed: 'As it is meant: a few minutes well spent' });
  easy.push({ what: 'standing about, asleep, before the Queen, on a lookout', percentAnHour: 0, minutesAnHour: 60, closed: 'She has to come there after it was asked, and once' });
  easy.push({ what: 'one drop in sips, one seed in and out, round one place', percentAnHour: 0, minutesAnHour: 60, closed: 'Each thing counts once, by name' });
  const levels = [10, 50, 100] as const;
  for (const l of levels) easy.push({ what: `worms and nothing else at level ${l}, ${MOST_WORMS} an hour, in a middling region`, percentAnHour: round((MOST_WORMS * WORMS[1] * 100) / xpFor(l), 1), minutesAnHour: 60, closed: 'Fixed XP is worth less with every level' });
}

write('progress-rounds', { study: 'Quests that come again: hours to each level, and the easy ways', says: 'The game’s own boards and pay, played through round by round by four sorts of player, in a world of her own and in a room.', hypothetical: ['how long a quest takes', 'how somebody plays'], battlesPerMatchup: null },
  { hours, without, each, supply, easy }, { seeds: SEEDS, xpAWorm: WORMS.map((x) => round(x, 1)), minutesARound: MINUTES, cmPerSecond: PACE, nextNestCm: round(nextNest, 0), onceXp: ONCE, styles: STYLES });
console.table(hours);
console.table(without);
console.table(each);
console.table(supply);
console.table(easy);
