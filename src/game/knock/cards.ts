/**
 * WHAT STANDS ON THE CARD of one she takes in with her feelers, and of one that sleeps before her (Joshua's and ChatGPT's designs, 2026-12-30), in words and bars. Only what the game knows: none of them has a sex or needs water, so nothing is said of that.
 *
 * Pure.
 */
import type { Living } from '../ants/kinds';
import type { Card, CardAct, CardBar, Health, Row } from '../inspect/contract';
import type { WorldSettings } from '../settings';
import { bonusFor } from '../tame/bonus';
import { MEAL, needOf, tamingOf } from '../tame/trust';
import type { Being } from '../wild/contract';
import { statsOf } from '../wild/numbers';
import { CREATURES } from '../wild/species';
import type { Claim } from './claim';
import { stingsLeft, UNCLAIMED, type Now } from './Drowsy';
import { foodWord, isFedAsleep, likesBest, OF_CROP, OF_LITTER, takesFood, takesOf, TORPOR, wantsFood } from './numbers';
import { ailsAt, portionsIn, wakesIn, type Attempt } from './state';
import type { AilId } from './stings';

export interface KnockFacts {
  /** Null: it is wide awake. */
  readonly now: Now | null;
  readonly settings: WorldSettings;
  readonly worldMs: number;
  readonly her: Living;
  /** What is left of its breath and how full it is, 0..1, as far as whoever walks it says. */
  readonly stamina?: number;
  readonly food?: number;
  /** What she has with her as a thing that it eats: the animal the meat is from, or that it rots (`OF_LITTER`). And points of food in her second stomach. */
  readonly gives: string | null;
  readonly crop: number;
  /** In a room: who fed it first, or who is asked just now whether she claims it, by what she is called, or `You`. */
  readonly whose?: string;
  readonly isShared?: boolean;
}

const many = (n: number): string => Math.round(n).toLocaleString('en-US');
const of = (has: number, most: number): string => `${many(Math.min(has, most))} / ${many(most)}`;
const percent = (share: number): string => `${Math.floor(share * 100 + 1e-6)}%`;
/** `0:42`, `12:05`. */
export const clockWords = (seconds: number): string => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const shareOf = ({ left, most }: Health): number => (most <= 0 ? 0 : Math.min(1, Math.max(0, left / most)));

type Part = Pick<Card, 'what' | 'rows' | 'health' | 'says'> & { readonly bars: readonly CardBar[]; readonly acts?: readonly CardAct[] };

/** What a sting of hers has left in it, each by a word a player reads (`knock/stings.ts`). */
const AILS: Readonly<Record<AilId, string>> = { venom: 'Venom', festering: 'Festering wound', tired: 'Tired and slow', marked: 'Marked' };

/** What is still at work in it, with the seconds each has left: `Venom 3s · Marked 1:48`. Empty: nothing is. */
export function ailWords(now: Pick<Now, 'd'> | null, worldMs: number): string {
  return (now === null ? [] : ailsAt(now.d, worldMs)).map((a) => `${AILS[a.of]} ${clockWords((a.until - worldMs) / 1000)}`).join(' · ');
}

/** How she could win it over, in a word or two. */
const wayWords = ({ species }: Being): string => {
  const { way } = tamingOf(species);
  return way === 'knockout' ? 'Knockout tame' : way === 'never' ? 'Can’t be tamed' : way === 'strokes' ? 'Tame by stroking' : 'Tame by feeding';
};

/** Portions it has to eat until it is hers, all of the kind it gets, or of what it likes best. */
export function portionsFor({ species, level }: Being, attempt: Attempt | undefined, gives: string | null = null): number {
  const next = attempt !== undefined && attempt.bag.length > 0 ? Math.max(...attempt.bag.map((p) => wantsFood(species, p.of))) : gives !== null ? wantsFood(species, gives) : 1;
  return Math.max(0, Math.ceil((needOf(species, level) - (attempt?.trust ?? 0)) / (MEAL.worth * (MEAL.least + (1 - MEAL.least) * next)) - 1e-6));
}

/** While she has her feelers down: all of it. */
export function sensed(who: Being, health: Health | null, { now, settings, worldMs, her, stamina, food }: KnockFacts, doing: string): Part {
  const takes = takesOf(who, settings), stats = statsOf(who), torpor = now?.d.torpor ?? 0, bars: CardBar[] = [];
  if (health !== null) bars.push({ id: 'health', share: shareOf(health), words: of(Math.ceil(health.left), health.most) });
  if (stamina !== undefined && stats.stamina !== undefined) bars.push({ id: 'stamina', share: stamina, words: of(stamina * stats.stamina, stats.stamina) });
  if (food !== undefined) bars.push({ id: 'food', share: food, words: percent(food) });
  if (takes !== null) bars.push({ id: 'torpor', share: torpor / takes.most, words: of(torpor, takes.most) });
  const rows: Row[] = [], fresh: Now | null = now ?? (takes === null ? null : { who, takes, asleep: false, d: { name: who.name, generation: who.generation, torpor: 0, at: worldMs, doses: [] } });
  if (isFedAsleep(who.species)) rows.push({ icon: 'food', words: `Likes best: ${likesBest(who.species)}` });
  if (fresh !== null && CREATURES[who.species].ready) rows.push({ icon: 'sleeps', words: `About ${stingsLeft(fresh, her, settings, worldMs)} of your stings to knock it out` });
  if (isFedAsleep(who.species)) rows.push({ icon: 'later', words: `About ${portionsFor(who, undefined)} portions to tame it` });
  const ails = ailWords(now, worldMs);
  if (ails !== '') rows.push({ icon: 'ails', words: ails });
  if (doing !== '') rows.push({ icon: 'doing', words: doing });
  return { what: `Wild · ${wayWords(who)}`, health: null, says: '', bars, rows };
}

/** It sleeps before her. */
export function sleeping(who: Being, health: Health | null, now: Now, { settings, worldMs, food, gives, crop, whose, isShared }: KnockFacts): Part {
  const { d, takes } = now, { attempt } = d, wakes = wakesIn(d, takes, worldMs), bars: CardBar[] = [{ id: 'torpor', share: d.torpor / takes.most, words: of(d.torpor, takes.most) }], rows: Row[] = [], hurt: CardBar[] = health === null ? [] : [{ id: 'health', share: shareOf(health), words: of(Math.ceil(health.left), health.most) }];
  const wakeWords = Number.isFinite(wakes) ? `Wakes up in ${clockWords(wakes)}` : 'Sleeps until somebody wakes it', ails = ailWords(now, worldMs);
  const stillOn: Row[] = ails === '' ? [] : [{ icon: 'ails', words: ails }];
  if (attempt === undefined) return { what: 'Unconscious', health: null, says: '', bars: [...bars, ...hurt], rows: [{ icon: 'sleeps', words: wakeWords }, ...stillOn, { icon: 'later', words: tamingOf(who.species).way === 'never' ? 'Can’t be tamed' : 'Can’t be tamed asleep. Feed it when it’s awake' }] };
  const need = needOf(who.species, who.level), there = portionsIn(attempt.bag), left = portionsFor(who, attempt, gives), bonus = bonusFor(who.level, attempt.well, settings.tameBonus / 100), every = tamingOf(who.species).every / Math.max(0.01, settings.tameSpeed), hungry = Math.max(0, attempt.next - worldMs) / 1000;
  const mine = attempt.by === undefined && attempt.mine !== true && attempt.helps !== true && attempt.ate > 0 ? 'Somebody else is taming it' : '';
  bars.push({ id: 'taming', share: Math.min(1, attempt.trust / need), words: percent(Math.min(1, attempt.trust / need)) }, { id: 'quality', share: attempt.well, words: `${percent(attempt.well)} · +${bonus}` }, ...hurt);
  if (food !== undefined) bars.push({ id: 'food', share: food, words: percent(food) });
  const what = attempt.bag.map(({ of: from, many: n }) => `${n} ${from === OF_CROP ? 'from your reserve' : from === OF_LITTER ? `dead ${n === 1 ? 'leaf' : 'leaves'}` : (CREATURES[from as keyof typeof CREATURES]?.meat?.name ?? 'meat').toLowerCase()}`).join(', ');
  rows.push({ icon: 'food', words: mine !== '' ? mine : there === 0 ? `Needs about ${left} more portions. Likes ${likesBest(who.species).toLowerCase()}` : `Food: ${what}. Needs ${left}` });
  rows.push({ icon: 'sleeps', words: `${wakeWords} · ${there === 0 ? 'waiting for food' : `eats in ${clockWords(hungry)}`}` });
  rows.push(...stillOn);
  if (there > 0) rows.push({ icon: 'later', words: there >= left ? `Tamed in about ${clockWords(hungry + (left - 1) * every)}, at level ${who.level + bonus}` : `Will be level ${who.level + bonus}. Not enough food yet` });
  // In a room it will be nobody's at first, and everybody beside it reads who is asked before the others.
  if (isShared === true) rows.push({ icon: 'told', words: whose === undefined ? 'Whoever feeds it first can claim it first' : `${whose} fed it first and can claim it first` });
  const rests = attempt.calmed === undefined ? 0 : Math.max(0, TORPOR.calm.every - (worldMs - attempt.calmed) / 1000), full = there >= TORPOR.food.most, reserve = crop >= TORPOR.food.portion && takesFood(who.species, OF_CROP), word = foodWord(who.species);
  return {
    what: attempt.helps === true ? 'Unconscious · You can help' : attempt.ate > 0 ? 'Unconscious · Taming' : 'Unconscious', health: null, says: '', bars, rows,
    acts: [
      { id: 'food', words: full ? 'Plenty of food' : gives !== null ? `Give ${word}` : reserve ? 'Give from reserve' : `Bring it ${word}`, dim: full || (gives === null && !reserve) },
      { id: 'calm', words: rests > 0.5 ? `Sedate in ${Math.ceil(rests)} s` : 'Sedate', dim: rests > 0.5 },
    ],
  };
}

/** It is tamed, and nobody's yet (`claim.ts`). */
export function unclaimed({ level }: Being, health: Health | null, claim: Claim, { settings, worldMs, whose }: KnockFacts): Part {
  const { until, till, mine, well } = claim, first = till === undefined ? '' : clockWords((till - worldMs) / 1000), isOthers = till !== undefined && mine !== true, bonus = bonusFor(level, well, settings.tameBonus / 100);
  return {
    what: UNCLAIMED, health, says: '', bars: [],
    rows: [
      { icon: 'later', words: `Wild again in ${clockWords((until - worldMs) / 1000)}` }, { icon: 'told', words: till === undefined ? 'Whoever is near can claim it' : `${mine === true ? 'You' : whose ?? 'Somebody else'} can claim it first, for ${first}` },
      ...(bonus > 0 ? [{ icon: 'can' as const, words: `Will be level ${level + bonus} once it is claimed` }] : []),
    ],
    acts: [{ id: 'claim', words: isOthers ? `Claim it in ${first}` : 'Claim it', dim: isOthers }, ...(mine === true ? [{ id: 'pass' as const, words: 'Pass', dim: false }] : [])],
  };
}
