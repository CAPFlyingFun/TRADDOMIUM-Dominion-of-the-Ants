/**
 * WHO KEEPS THE QUESTS THAT COME AGAIN (`rounds.ts`): the part of `QuestKeeper` that looks which of them are there for her, counts what she does for
 * them, and pays each of them once.
 *
 * PAID ONCE. One is known by what it is, for which nest or region, and in which round. When it is done that is written into her profile before
 * anything comes of it, in the same save as what it pays, and it is kept there for as long as it stands on any board. Her level is that of the
 * moment. Each player has her own list, by what she did herself: nobody gets anything for being there, and nobody less because of others.
 *
 * EVERYTHING COUNTS FOR ONE OF THEM, AND IN IT ONCE. A drop, a seed, an animal and a place are written down by name (`RoundState.counted`), so the same drop
 * in many sips, a seed carried out and in again, or going round and round one blade of grass is one. An animal's name says only where it lives, so its generation
 * goes with it (`wild/`): whoever comes after one that was brought down is another one, and counts again. What two of them could use goes to the
 * one she says she is at, the last she said it of before the others; an animal, which nobody brings down twice, to the one that pays more.
 *
 * NOT FOR STANDING ABOUT. Whatever is done by being somewhere, asleep, up on a blade or before the Queen, has to begin after it was asked for: she has to come there.
 * And where the host puts her down, after a journey or on waking, is no place she has got to: only what lies `apart` from there is.
 *
 * Pure. The server runs this file.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { foodOf } from '../forage/foods';
import { isPiece } from '../harvest/contract';
import { cropRoom, cropSpace } from '../life/crop';
import type { Happened } from '../life/happenings';
import { oneOf } from '../life/names';
import { nestAround, siteOf, type NestSite } from '../nest/catalog';
import { roomOf } from '../nest/plan';
import { homeOf, planOf } from '../nest/site';
import { isSchool } from '../school/contract';
import type { Deed, Passed, Quester, QuestOut } from './deeds';
import { MOST_COUNTED, MOST_FOUND, MOST_ROUNDS, type Count, type Profile, type RoundState } from './profile';
import { HOME_WIDE, isOnTop, landmarkOf, ON_TOP_SECONDS, REGION_SECONDS } from './quests';
import { fits, FULL, goingOf, isAt, isFull, payOf, placesIn, placeWords, roundAt, tidy, turnsAt, type Flat, type RoundGoal, type RoundQuest, type Where } from './rounds';

/** One she could go on with. */
interface Open {
  readonly quest: RoundQuest;
  state: RoundState | null;
  /** The places among what has counted. */
  readonly been: Flat[];
  /** Done by being somewhere: she was seen anywhere else since it was asked, and has been there for so long since, s. */
  away: boolean;
  stood: number;
}

/** What is only so just now. */
interface Now {
  round: number;
  /** World time, ms, until which what is open stays as it is, whatever else happens. */
  until: number;
  open: readonly Open[];
  /** The region she counts as being in, the one she was in last, and for how long, s: along a border she is now in the one, now in the other. */
  region: string;
  seen: string;
  there: number;
  /** Where the host put her down last, or null. */
  put: WorldPoint | null;
  /** How many places she had found when that was looked at last. */
  found: number;
  /** How long she has stood on top of a landmark, s. */
  stood: number;
}

/** A nest's landmark stands no farther from its middle than this, cm. */
const LANDMARK_WITHIN = 260;
/** What the host has seen her do for an animal (`merit/`): only for these it is hers. */
const TOOK_PART: ReadonlySet<string> = new Set(['own', 'beside', 'held', 'helped']);
/** Did she take part in bringing it down, and did others? */
export const tookPart = ({ why = '' }: Happened & { readonly what: 'felled' }): boolean => TOOK_PART.has(why);
export const together = (h: Happened & { readonly what: 'felled' }): boolean => tookPart(h) && h.beside !== undefined;

type Does = RoundGoal['do'];
type Goal<D extends Does> = Extract<RoundGoal, { readonly do: D }>;

export class RoundKeeper {
  private readonly now = new WeakMap<Profile, Now>();

  /** `adds`: so much more of something is counted over her whole time (`QuestKeeper`). */
  constructor(private readonly out: QuestOut, private readonly adds: (her: Quester, count: Count, amount: number) => void) {}

  /** Which of them are there for her may be another matter now: she has come in, has finished one of the others, or the world has other settings. */
  look(her: Quester): void {
    this.of(her).until = -Infinity;
  }

  /** She says that she is at this one: it stays hers when the round turns, and what she does is for that one first. */
  take(her: Quester, name: string, worldMs: number): void {
    const one = this.upToDate(her, worldMs).open.find((o) => o.quest.name === name), state = one === undefined ? null : one.state ?? this.begin(her, one), { rounds } = her.profile;
    if (state === null) return;
    const isNews = state.took !== true;
    state.took = true;
    rounds.push(...rounds.splice(rounds.indexOf(state), 1));
    this.look(her);
    if (isNews) this.out.changed(her);
    else this.out.counted(her);
  }

  /** A little of her time went by. Many times a second for everybody: nothing is made in here. */
  pass(her: Quester, passed: Passed): void {
    const now = this.of(her), { seconds, region } = passed;
    now.there = region === now.seen ? now.there + seconds : 0;
    now.seen = region;
    if (region !== now.region && (now.region === '' || now.there >= REGION_SECONDS)) {
      now.region = region;
      now.until = -Infinity;
    }
    this.upToDate(her, passed.worldMs);
    this.climbs(her, now, passed);
    this.finds(her, now);
    for (let i = 0; i < now.open.length; i += 1) {
      const one = now.open[i];
      if (!this.isThere(her, now, one, passed)) continue;
      this.goesOn(her, now, one, one.quest.is.goal.do === 'explore' ? placeWords(passed.at) : null);
      // That may have made another list of them, and one place is for one of them.
      break;
    }
  }

  /** She did something. */
  hear(her: Quester, { happened: h, own = 0, at, region, worldMs }: Deed): void {
    const now = this.of(her);
    if (h.what === 'travelled' || h.what === 'woke' || h.what === 'hatched') now.put = at;
    if (h.what !== 'ate' && h.what !== 'drank' && h.what !== 'delivered' && h.what !== 'felled') return;
    this.upToDate(her, worldMs);
    const home = homeOf(her.life.home), other = (nest: string, place: string): boolean => nest !== home.name && !isSchool(nest) && siteOf(nest)?.region === place;
    switch (h.what) {
      case 'ate':
      case 'drank': {
        const does = h.what === 'ate' ? 'eat' : 'drink', food = h.from === her.id ? null : foodOf(h.from);
        if (food !== null) this.counts(her, now, does, h.from, (goal, { quest, been }) => goal.of.includes(food) && fits(quest, at, region, home, been));
        this.fills(her, now, food !== null, own);
        break;
      }
      case 'delivered': {
        const what = isPiece(h.thing) ? 'meat' : 'seed';
        this.counts(her, now, 'deliver', h.thing, (goal, { quest: { place } }) => goal.what === what && (goal.whose === 'home' ? h.to === home.name : other(h.to, place)));
        break;
      }
      case 'felled':
        this.counts(her, now, 'fell', oneOf(h.prey, h.generation ?? 0), (goal) => (goal.together === true ? together(h) : tookPart(h)), true);
        break;
      default:
    }
  }

  // ---- Which are there -------------------------------------------------------------

  private upToDate(her: Quester, worldMs: number): Now {
    const now = this.of(her);
    if (worldMs < now.until) return now;
    const { profile, life: { home } } = her, round = roundAt(worldMs), was = now.open;
    if (tidy(profile.rounds, round)) this.out.changed(her);
    now.round = round;
    now.until = turnsAt(round);
    const going = goingOf(profile, { round, home: homeOf(home).name, region: now.region, wild: this.out.wild?.() ?? false });
    now.open = [...going.filter(isAt).reverse(), ...going.filter((g) => !isAt(g))].flatMap(({ quest, state }): Open[] => {
      if (state?.status === 'done' || isFull(quest.is.layer, profile.rounds, round)) return [];
      const before = was.find((o) => o.quest.name === quest.name);
      return [{ quest, state, been: placesIn(state?.counted ?? []), away: before?.away ?? false, stood: before?.stood ?? 0 }];
    });
    // It may ask for less than it did when she began it.
    const enough = now.open.find(({ quest, state }) => state !== null && state.done >= quest.count);
    if (enough !== undefined) {
      this.finish(her, now, enough, enough.state as RoundState);
      return this.upToDate(her, worldMs);
    }
    return now;
  }

  private of({ profile }: Quester): Now {
    let now = this.now.get(profile);
    if (now === undefined) {
      now = { round: 0, until: -Infinity, open: [], region: '', seen: '', there: 0, put: null, found: profile.found.length, stood: 0 };
      this.now.set(profile, now);
    }
    return now;
  }

  // ---- What she does ---------------------------------------------------------------

  /** Something with a name counts for the first of them that has a use for it and hasn't had it yet. `dearest`: for the one that pays most. False: none has. */
  private counts<D extends Does>(her: Quester, now: Now, does: D, name: string, use: (goal: Goal<D>, one: Open) => boolean, dearest = false): boolean {
    let best: Open | null = null;
    for (const one of now.open) {
      const { quest: { is: { goal }, share }, state } = one;
      if (goal.do !== does || state?.counted.includes(name) === true || (best !== null && !(dearest && share > best.quest.share)) || !use(goal as Goal<D>, one)) continue;
      best = one;
    }
    if (best !== null) this.goesOn(her, now, best, name);
    return best !== null;
  }

  /** She has had a mouthful. `outside`: it wasn't out of her second stomach. */
  private fills(her: Quester, now: Now, outside: boolean, own: number): void {
    const { life } = her;
    for (const one of now.open) {
      const { goal } = one.quest.is;
      if (goal.do !== 'fill' || !(goal.what === 'stomach' ? own > 0 && life.food >= FULL && life.water >= FULL : outside && cropRoom(life) <= (1 - FULL) * cropSpace(life))) continue;
      this.goesOn(her, now, one, null);
      return;
    }
  }

  /** On top of a landmark for a moment, whether anybody has asked for that or not. Once for each time she gets up there. */
  private climbs(her: Quester, now: Now, { mode, at, height, seconds }: Passed): void {
    const site = mode === 'surface' ? nestAround(at.wx, at.wz, LANDMARK_WITHIN) : null, top = site === null ? null : landmarkOf(site.name);
    if (site === null || top === null || !isOnTop(top, at, height)) {
      now.stood = 0;
      return;
    }
    const was = now.stood;
    now.stood += seconds;
    if (was >= ON_TOP_SECONDS || now.stood < ON_TOP_SECONDS) return;
    const { found } = her.profile, home = homeOf(her.life.home).name;
    if (!found.includes(top.name) && found.length < MOST_FOUND) {
      found.push(top.name);
      this.out.changed(her);
    }
    if (!this.finds(her, now)) this.counts(her, now, 'climb', site.name, (goal, { quest: { place } }) => (goal.whose === 'home' ? site.name === home : site.name !== home && site.region === place));
  }

  /** What she has discovered since that was looked at last, whoever wrote it down. True: one of them was about that. */
  private finds(her: Quester, now: Now): boolean {
    const { found } = her.profile;
    let used = false;
    for (; now.found < found.length; now.found += 1) used = this.counts(her, now, 'discover', found[now.found], () => true) || used;
    now.found = found.length;
    return used;
  }

  /** Is she somewhere that counts, or has she been there for long enough? */
  private isThere(her: Quester, now: Now, one: Open, passed: Passed): boolean {
    const { quest } = one, { goal } = quest.is, { at, region, mode, asleep, seconds } = passed;
    if (goal.do === 'explore') {
      const { put } = now, { apart = 0 } = goal as Where;
      return mode === 'surface' && fits(quest, at, region, homeOf(her.life.home), one.been) && (put === null || Math.hypot(at.wx - put.wx, at.wz - put.wz) >= apart);
    }
    if (goal.do !== 'sleep' && goal.do !== 'visit') return false;
    const home = homeOf(her.life.home), there = goal.do === 'sleep' ? asleep && Math.hypot(at.wx - home.at.wx, at.wz - home.at.wz) < HOME_WIDE : mode === 'surface' && isInRoom(home, goal.room, at, this.out.design?.() ?? 1);
    if (!there) {
      one.away = true;
      one.stood = 0;
      return false;
    }
    if (!one.away) return false;
    one.stood += seconds;
    return one.stood >= goal.seconds;
  }

  // ---- And what comes of it ----------------------------------------------------------

  /** Null: she has begun more than anybody can keep in mind. */
  private begin({ profile: { rounds } }: Quester, one: Open): RoundState | null {
    if (rounds.length >= MOST_ROUNDS) return null;
    const { quest: { is: { id, revision }, place, round } } = one, state: RoundState = { id, revision, place, round, done: 0, status: 'open', counted: [] };
    rounds.push(state);
    one.state = state;
    return state;
  }

  /** Once more. `counted`: what that was, so that it won't be again. */
  private goesOn(her: Quester, now: Now, one: Open, counted: string | null): void {
    const state = one.state ?? this.begin(her, one);
    if (state === null) return;
    if (counted !== null && state.counted.length < MOST_COUNTED) {
      state.counted.push(counted);
      one.been.push(...placesIn([counted]));
    }
    state.done += 1;
    if (state.done >= one.quest.count) this.finish(her, now, one, state);
    else this.out.changed(her);
  }

  private finish(her: Quester, now: Now, { quest: { is: { id, layer }, count, share } }: Open, state: RoundState): void {
    if (state.status === 'done') return;
    const xp = payOf(share, her.life.level);
    state.status = 'done';
    state.done = count;
    state.paid = xp;
    state.at = now.round;
    // Nobody needs to know any more what it was that counted.
    state.counted.length = 0;
    now.until = -Infinity;
    this.adds(her, 'quests', 1);
    this.adds(her, layer, 1);
    this.out.happened(her, { what: 'finished', who: her.id, quest: id, xp });
    this.out.reward(her, xp, 0);
    this.out.changed(her);
  }
}

/** The host doesn't know how high the floor is. Right over that room, on the mound, is as good as in it. */
function isInRoom(site: NestSite, name: Goal<'visit'>['room'], at: WorldPoint, design: number): boolean {
  const { at: middle, wide } = roomOf(planOf(site, design), name);
  return Math.hypot(at.wx - site.at.wx - middle.x, at.wz - site.at.wz - middle.z) < wide;
}
