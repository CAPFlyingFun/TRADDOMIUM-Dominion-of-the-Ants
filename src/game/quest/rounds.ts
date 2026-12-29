/**
 * QUESTS THAT COME AGAIN (approved by Joshua and ChatGPT, 2026-12-28): what her nest and the region she is in ask for just now, how much of it,
 * and what share of her next level that pays. What there is to choose from, with every word and number of it, is `data/rounds.json`.
 *
 * THE BOARD. Every nest has one (`local`) and every region has one (`regional`), with a few places on it, each for one or two kinds of quest. What
 * stands on it follows from the island's seed, the nest or region, and the round, and from nothing else. So whoever lives in the same nest sees
 * the same, and nothing of it has to be sent or saved. No quest stands there twice, none comes twice running but for a very rare one where a cycle
 * begins, and the longer one hasn't come the likelier it comes.
 *
 * A ROUND IS HALF AN HOUR OF THE WORLD'S AGE, and not of the day. Everybody in a world has that clock already, and nobody can set it forward. In a
 * room it goes on while she is away, so there is something new whenever she comes. A world of her own stands still without her, and an hour of
 * playing brings just as much there.
 *
 * HERS IS WHAT SHE HAS BEGUN, or has said that she is at (`Ask`, `take`): her phone says that of whatever stands on her screen. It is in her
 * profile then (`RoundState`) and stays hers when the round turns or she leaves the region. No more than `late` of those are kept, and what she
 * only began by the way, going past a drop or a place, is let go of before anything she said she is at.
 *
 * NOBODY IS ASKED FOR WHAT CAN'T BE DONE. Where there is nothing to hunt, which is wherever there are others so far and in a world that is set to have no worms (`hasPrey`),
 * nothing `wild` is asked, and what she has begun of it waits until there is.
 * `grows`: something sweet that is got at on foot is near the nests of some regions, and grass with ripe seeds near those of the others
 * (`oil`; `tests/game/rounds.test.ts` looks at the real ground). And whoever has discovered all there is isn't sent to discover more.
 *
 * WHAT IT PAYS is a share of what it takes her to get from her level to the next, worked out in the moment it is paid. The `kinds` say between
 * which two each may lie. STORY quests are a kind and nothing more until there is a story.
 *
 *   minutes     how long a round is
 *   alongside   with no more than so many quests of the introduction before her (`quests.ts`) there is a board for her. Those still come first
 *   cycle       whoever looks goes through the rounds since the beginning of the cycle before this one, and no more. What came earlier has no say in it any longer
 *   rests       after so many rounds without it a quest is as likely as it gets
 *   most        so many of a board are paid in one round. It is there for whoever goes from region to region to do what is easy in each
 *   full        a stomach this full is full, 0..1
 *
 * Pure. The server runs this file.
 */
import rounds from '../data/rounds.json';
import type { WorldPoint } from '../../engine/world/coords';
import { WORLD_SEED } from '../../engine/world/objects/seed';
import { stableHash } from '../../engine/world/random';
import type { FoodId } from '../forage/foods';
import { HIGHEST_LEVEL, xpFor } from '../life/life';
import { NESTS, type NestSite } from '../nest/catalog';
import type { RoomName } from '../nest/plan';
import { homeOf } from '../nest/site';
import { isIn } from '../school/contract';
import { BEACONS } from '../travel/beacons';
import { regionOf } from '../world/regions';
import type { Profile, RoundState } from './profile';
import { stillToLearn } from './quests';

export type RoundKind = keyof typeof rounds.kinds;
export const ROUND_KINDS = rounds.kinds as unknown as Readonly<Record<RoundKind, { readonly name: string; /** From and to, % of the next level. */ readonly pays: readonly [number, number] }>>;

export const ROUND_LAYERS = ['local', 'regional'] as const;
export type RoundLayer = (typeof ROUND_LAYERS)[number];

/** Where it has to be, cm: so far from the middle of her nest at the least and at the most. `beyond`: in any region but that of her nest. */
export interface Where {
  readonly from?: number;
  readonly to?: number;
  readonly beyond?: true;
  /** For places: so far from every other one that has counted. */
  readonly apart?: number;
}
/** Of her own nest, or of any other in the region. */
type Whose = 'home' | 'others';

export type RoundGoal =
  /** A mouthful each from different drops or plants. */
  | (Where & { readonly do: 'drink' | 'eat'; readonly of: readonly FoodId[] })
  /** Different places, on her feet. */
  | (Where & { readonly do: 'explore' })
  | { readonly do: 'deliver'; readonly what: 'seed' | 'meat'; readonly whose: Whose }
  /** On top of the landmark there. */
  | { readonly do: 'climb'; readonly whose: Whose }
  /** A room of her own nest, or asleep there, for so long. */
  | { readonly do: 'visit'; readonly room: RoomName; readonly seconds: number }
  | { readonly do: 'sleep'; readonly seconds: number }
  /** Until her own stomach has no more room for food or water, or her second one. */
  | { readonly do: 'fill'; readonly what: 'stomach' | 'reserve' }
  /** She took part in it. `together`: and so did others. */
  | { readonly do: 'fell'; readonly together?: true }
  /** A landmark or a hidden beacon she hadn't found yet, wherever that is. */
  | { readonly do: 'discover' };

export interface Template {
  /** Never changes, for saves know it. One that asks for something else gets a higher `revision`. */
  readonly id: string;
  readonly revision: number;
  readonly layer: RoundLayer;
  readonly kind: RoundKind;
  readonly wild?: true;
  readonly grows?: 'sweets' | 'oil';
  readonly title: string;
  readonly why: string;
  /** In a few words. `{what}` stands for the landmark. */
  readonly task: string;
  readonly goal: RoundGoal;
  /** How often, and for how much, % of the next level: from the least to the most, and who has more to do gets more. */
  readonly count: readonly [number, number];
  readonly share: readonly [number, number];
}

/** In the order they are written in. */
export const TEMPLATES = rounds.templates as unknown as readonly Template[];
const BY_ID = new Map(TEMPLATES.map((t) => [t.id, t]));

export const BOARDS = rounds.boards as unknown as Readonly<Record<RoundLayer, { readonly name: string; readonly slots: readonly (readonly RoundKind[])[]; readonly most: number }>>;

/** One of them as a nest or a region asks for it in one round. */
export interface RoundQuest {
  /** `seed-run/n:0/118`: nobody ever has two of that name. */
  readonly name: string;
  readonly is: Template;
  readonly place: string;
  readonly round: number;
  readonly count: number;
  readonly share: number;
}

// ---- When ----------------------------------------------------------------------

const LONG = rounds.minutes * 60_000;
/** Which round it is when the world is so old, ms, and how old it is when that is over. */
export const roundAt = (worldMs: number): number => Math.max(0, Math.floor(worldMs / LONG));
export const turnsAt = (round: number): number => (round + 1) * LONG;

// ---- What ----------------------------------------------------------------------

const SALT = 0x51d3;

/** A number for a word, the same everywhere (FNV-1a). */
function numberOf(word: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < word.length; i += 1) h = Math.imul(h ^ word.charCodeAt(i), 0x01000193);
  return h | 0;
}

const isOf = (layer: RoundLayer, place: string): boolean => (layer === 'local') === place.startsWith('n:');
/** What an ant gets at on foot near the nests of this region. */
export const growsIn = (region: string): 'sweets' | 'oil' => (rounds.oil.includes(region) ? 'oil' : 'sweets');

const nameOf = ({ id, place, round }: Pick<RoundState, 'id' | 'place' | 'round'>): string => `${id}/${place}/${round}`;
const NAME = /^[a-z][a-z0-9-]{1,39}\/(n:\d{1,6}|[a-z-]{2,24})\/\d{1,9}$/;
/** Can one of them be called that? */
export const isRoundName = (name: unknown): name is string => typeof name === 'string' && NAME.test(name);

function asked(is: Template, place: string, round: number): RoundQuest {
  const { id, count: [few, many], share: [least, most] } = is, count = few + Math.floor(stableHash(numberOf(`${id} ${place}`), round, SALT + 1) * (many - few + 1));
  return { name: nameOf({ id, place, round }), is, place, round, count, share: Math.round((many === few ? most : least + ((most - least) * (count - few)) / (many - few)) * 10) / 10 };
}

/** What she has begun, or null: a save can know of one that is no longer there. */
export function questOfRound({ id, place, round }: Pick<RoundState, 'id' | 'place' | 'round'>): RoundQuest | null {
  const is = BY_ID.get(id);
  return is === undefined || !isOf(is.layer, place) ? null : asked(is, place, round);
}

/** What stands on the board of this nest or this region in this round. `wild`: there is something to hunt in this world. */
export function boardOf(layer: RoundLayer, place: string, round: number, wild: boolean): readonly RoundQuest[] {
  const grows = growsIn(layer === 'local' ? homeOf(place).region : place), here = TEMPLATES.filter((t) => t.layer === layer && (wild || t.wild !== true) && (t.grows ?? grows) === grows);
  const own = numberOf(place) ^ WORLD_SEED, last = new Map<string, number>();
  let board: Template[] = [];
  for (let r = Math.max(0, round - (round % rounds.cycle) - rounds.cycle); r <= round; r += 1) {
    board = [];
    BOARDS[layer].slots.forEach((kinds, slot) => {
      const free = here.filter((t) => kinds.includes(t.kind) && !board.includes(t)), rested = (t: Template): number => Math.min(rounds.rests, r - (last.get(t.id) ?? -Infinity) - 1);
      let roll = stableHash(own, r * 8 + slot, SALT) * free.reduce((sum, t) => sum + rested(t), 0);
      const next = free.find((t) => (roll -= rested(t)) < 0) ?? free[0];
      if (next !== undefined) board.push(next);
    });
    for (const { id } of board) last.set(id, r);
  }
  return board.map((t) => asked(t, place, round));
}

/** What it pays somebody of this level. At the highest there is nothing left to learn. */
export const payOf = (share: number, level: number): number => (level >= HIGHEST_LEVEL ? 0 : Math.max(1, Math.round((xpFor(level) * share) / 100)));

// ---- For her -------------------------------------------------------------------

/** What it goes by which of them are there for her. */
export interface Whereabouts {
  readonly round: number;
  /** The nest she lives in, by name, and the region she is in, by its id, or '': in none. */
  readonly home: string;
  readonly region: string;
  readonly wild: boolean;
}

export interface Going {
  readonly quest: RoundQuest;
  /** Null: she hasn't begun it, nor said that she is at it (`RoundState.took`). */
  readonly state: RoundState | null;
  /** It is hers from before: it stands on no board that is there for her now. */
  readonly late: boolean;
}

/** She says that she is at it. */
export const isAt = ({ state }: Pick<Going, 'state'>): boolean => state?.took === true;

/** Everything there is to be discovered. */
const FINDS: readonly string[] = [...NESTS.flatMap(({ landmark }) => landmark?.name ?? []), ...BEACONS.filter((b) => !b.main).map((b) => b.name)];
const hasMoreToFind = ({ found }: Pick<Profile, 'found'>): boolean => {
  const known = new Set(found);
  return FINDS.some((name) => !known.has(name));
};

/** Is there any work for her that comes again? Not in the tutorial anthill, and not while the world is still new to her. */
export const hasBoards = (profile: Profile, home: string): boolean => !isIn(profile) && stillToLearn(profile, home) <= rounds.alongside;

/** All that are hers or there for her, open and done: first those she says she is at, then what is on the boards, and last what she once began and left. */
export function goingOf(profile: Profile, { round, home, region, wild }: Whereabouts): readonly Going[] {
  if (!hasBoards(profile, home)) return [];
  const boards = [...boardOf('local', home, round, wild), ...(regionOf(region) === null ? [] : boardOf('regional', region, round, wild))];
  const hers = profile.rounds.flatMap((state): Going[] => {
    const quest = questOfRound(state);
    return quest === null || (!wild && quest.is.wild === true && state.status === 'open') ? [] : [{ quest, state, late: !boards.some((b) => b.name === quest.name) }];
  });
  const there = boards.flatMap((quest): Going[] => {
    const mine = hers.find((h) => h.quest.name === quest.name);
    return mine !== undefined ? [mine] : quest.is.goal.do === 'discover' && !hasMoreToFind(profile) ? [] : [{ quest, state: null, late: false }];
  });
  return [...hers.filter(isAt), ...there.filter((g) => !isAt(g)), ...hers.filter((h) => h.late && !isAt(h))];
}

/** So many of this board have been paid for in this round that it is enough. */
export const isFull = (layer: RoundLayer, states: readonly RoundState[], round: number): boolean =>
  states.filter((s) => s.status === 'done' && s.at === round && BY_ID.get(s.id)?.layer === layer).length >= BOARDS[layer].most;

/**
 * The round has turned, or it is looked at for the first time: what can't come again is forgotten, and of what she has begun before no more is kept than there is room for:
 * first what she says she is at, and whatever she came to last before the rest. True: that left out something.
 */
export function tidy(states: RoundState[], round: number): boolean {
  const before = states.length, late = states.filter((s) => s.status === 'open' && s.round < round).reverse();
  const kept = new Set([...late.filter((s) => s.took === true), ...late.filter((s) => s.took !== true)].slice(0, rounds.late));
  for (let i = states.length - 1; i >= 0; i -= 1) {
    const s = states[i], stays = s.status === 'done' ? s.round <= round && (s.at ?? 0) >= round : s.round === round || kept.has(s);
    if (!stays) states.splice(i, 1);
  }
  return states.length < before;
}

// ---- Where ---------------------------------------------------------------------

export const FULL = rounds.full;
export const placeWords = ({ wx, wz }: WorldPoint): string => `${Math.round(wx)}_${Math.round(wz)}`;
const PLACE = /^(-?\d{1,9})_(-?\d{1,9})$/;
export type Flat = Pick<WorldPoint, 'wx' | 'wz'>;
/** The places among what has counted. */
export const placesIn = (counted: readonly string[]): Flat[] => counted.flatMap((c) => {
  const place = PLACE.exec(c);
  return place === null ? [] : { wx: Number(place[1]), wz: Number(place[2]) };
});

const near = (a: Flat, b: Flat, within: number): boolean => (a.wx - b.wx) ** 2 + (a.wz - b.wz) ** 2 < within * within;

/** Is that as far from her nest and from every place that has counted as it has to be? Her phone looks for it by this. */
export function liesRight({ from = 0, to = Infinity, apart = 0 }: Where, at: Flat, home: Flat, been: readonly Flat[]): boolean {
  if (near(at, home, from) || (to < Infinity && !near(at, home, to))) return false;
  if (apart > 0) for (let i = 0; i < been.length; i += 1) if (near(at, been[i], apart)) return false;
  return true;
}

/** And is it in the right region as well? Then it counts, says the host. `region`: the one that is in. */
export function fits({ is: { goal, layer }, place }: Pick<RoundQuest, 'is' | 'place'>, at: Flat, region: string, home: Pick<NestSite, 'at' | 'region'>, been: readonly Flat[]): boolean {
  const where = goal as Where;
  return region !== '' && (where.beyond === true ? region !== home.region : layer === 'local' || region === place) && liesRight(where, at, home.at, been);
}
