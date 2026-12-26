/**
 * WHO KEEPS EVERYBODY'S QUESTS AND COUNTERS: the part of the host that offers them, hears what was done, and pays once.
 *
 * PAID ONCE, WHATEVER HAPPENS. A quest is marked done before anything else comes of it, and that mark and what it paid are
 * written down in the same save. So a thing said twice, or late, or right after a restart finds it done, or finds it as if
 * nothing had happened yet.
 *
 * Quests and counters are the player's (`profile.ts`), and only what matters for a few seconds is kept in here: how long she
 * has stood on top of something, and which mouthfuls belong together.
 *
 * Pure. The server runs this file.
 */
import { foodOf } from '../forage/foods';
import { isPiece } from '../harvest/contract';
import { mostOf } from '../life/stats';
import type { Landmark } from '../nest/catalog';
import { homeOf } from '../nest/site';
import type { Deed, Passed, Quester, QuestOut } from './deeds';
import { nextAfter } from './milestones';
import { COUNTS, MOST_FOUND, MOST_QUESTS, type Count, type Profile, type QuestState, type Tally } from './profile';
import { canBeDone, isOnTop, landmarkOf, ON_TOP_SECONDS, questOf, QUESTS, REGION_SECONDS, SITTING, type Quest, type Taken } from './quests';

/** One drink or one meal: when the last mouthful was, world time ms, what she took in it, points, and whether it has counted. */
interface Sitting {
  at: number;
  took: number;
  counted: boolean;
}

interface Climb {
  readonly quest: Quest;
  readonly state: QuestState;
  readonly top: Landmark;
  /** Seconds she has stood up there. */
  stood: number;
}

/** What is only so just now. */
interface Now {
  readonly drink: Sitting;
  readonly eat: Sitting;
  climbs: readonly Climb[];
  /** Where she is, whether that is new to her, and for how long she has been there, s. */
  region: string;
  isNew: boolean;
  there: number;
  /** The next milestone of every count. */
  readonly next: Tally;
}

/** What drinking and eating count as, and the bar each fills. */
const TAKES = {
  drink: { points: 'drunk', times: 'drinks', bar: 'water' },
  eat: { points: 'eaten', times: 'meals', bar: 'food' },
} as const;

/** Points. What was poured from one number into another comes out a hair less. */
const ROUNDING = 1e-6;

export class QuestKeeper {
  private readonly now = new WeakMap<Profile, Now>();

  constructor(private readonly out: QuestOut) {}

  /** She has come in: what she should have by now is hers. `home`: the nest she lives in. */
  greet(her: Quester, home: string): void {
    // A quest may ask for less than it did when she took it on.
    for (const { quest, state } of this.open(her)) if (state.done >= quest.goal.count) this.finish(her, quest, state);
    this.offer(her, home);
  }

  /** She did something. */
  hear(her: Quester, { happened: h, own = 0, worldMs }: Deed): void {
    switch (h.what) {
      case 'drank':
      case 'ate':
        this.takes(her, h.what === 'ate' ? 'eat' : 'drink', h.from === her.id ? 'crop' : foodOf(h.from), own, worldMs);
        break;
      case 'delivered':
        this.adds(her, 'delivered', 1);
        for (const { quest, state } of this.open(her)) {
          // They are for the brood, and what they ask for is seeds.
          if (quest.goal.do !== 'deliver' || isPiece(h.thing) || state.nest !== h.to || state.counted.includes(h.thing)) continue;
          state.counted.push(h.thing);
          this.goesOn(her, quest, state);
        }
        break;
      case 'felled':
        this.adds(her, 'felled', 1);
        break;
      case 'died':
        this.adds(her, 'deaths', 1);
        break;
      default:
    }
  }

  /** A little of her time went by. Called many times a second for everybody in the world: nothing is made in here, and nothing gone through that needn't be. */
  pass(her: Quester, passed: Passed): void {
    const { life: { lived }, profile } = her, { seconds } = passed, now = this.of(her);
    if (passed.active) this.adds(her, 'played', seconds);
    if (lived > profile.tally.longest) this.adds(her, 'longest', lived - profile.tally.longest);
    if (passed.walked > 0) this.adds(her, 'walked', passed.walked);
    if (passed.flown > 0) this.adds(her, 'flown', passed.flown);

    if (passed.region !== now.region) {
      now.region = passed.region;
      now.isNew = !profile.regions.includes(passed.region);
      now.there = 0;
    }
    // Running along a border she is now in the one, now in the other, and hasn't been in either.
    if (now.isNew && (now.there += seconds) >= REGION_SECONDS) {
      now.isNew = false;
      profile.regions.push(passed.region);
      this.out.changed(her);
    }

    for (let i = 0; i < now.climbs.length; i += 1) {
      const climb = now.climbs[i];
      climb.stood = passed.mode === 'surface' && isOnTop(climb.top, passed.at, passed.height) ? climb.stood + seconds : 0;
      if (climb.stood < ON_TOP_SECONDS) continue;
      this.reaches(her, climb);
      // That made another list of them.
      break;
    }
  }

  // ---- Quests -----------------------------------------------------------------------

  /** Those she is at and that there still are. */
  private open({ profile: { quests } }: Quester): { readonly quest: Quest; readonly state: QuestState }[] {
    return quests.flatMap((state) => {
      const quest = state.status === 'open' ? questOf(state.id) : null;
      return quest === null ? [] : [{ quest, state }];
    });
  }

  /** Everything she could have and hasn't had is hers from now on. */
  private offer(her: Quester, home: string): void {
    const { quests } = her.profile, done = (id: string): boolean => quests.some((q) => q.id === id && q.status === 'done');
    for (const quest of QUESTS) {
      const { id, revision, after } = quest;
      if (quests.length >= MOST_QUESTS || quests.some((q) => q.id === id) || !after.every(done) || !canBeDone(quest, home)) continue;
      quests.push({ id, revision, nest: home, done: 0, status: 'open', counted: [] });
      this.out.changed(her);
    }
    this.of(her).climbs = this.open(her).flatMap(({ quest, state }) => {
      const top = quest.goal.do === 'climb' ? landmarkOf(state.nest) : null;
      return top === null ? [] : [{ quest, state, top, stood: 0 }];
    });
  }

  /** Once more. */
  private goesOn(her: Quester, quest: Quest, state: QuestState): void {
    state.done += 1;
    if (state.done >= quest.goal.count) this.finish(her, quest, state);
    else this.out.changed(her);
  }

  private finish(her: Quester, quest: Quest, state: QuestState): void {
    if (state.status === 'done') return;
    state.status = 'done';
    state.done = quest.goal.count;
    this.adds(her, 'quests', 1);
    this.out.happened(her, { what: 'finished', who: her.id, quest: quest.id, xp: quest.xp });
    this.out.reward(her, quest.xp, quest.growth);
    this.out.changed(her);
    this.offer(her, homeOf(her.life.home).name);
  }

  private reaches(her: Quester, { quest, state, top: { name } }: Climb): void {
    const { found } = her.profile;
    if (!found.includes(name) && found.length < MOST_FOUND) found.push(name);
    this.out.happened(her, { what: 'reached', who: her.id, place: name });
    this.goesOn(her, quest, state);
  }

  // ---- What adds up -------------------------------------------------------------------

  /** A mouthful. `own`: what of it went into her own stomach, points. */
  private takes(her: Quester, does: 'drink' | 'eat', what: Taken | null, own: number, worldMs: number): void {
    const { points, times, bar } = TAKES[does], sitting = this.of(her)[does];
    if (worldMs - sitting.at > SITTING.apartSeconds * 1000) {
      sitting.took = 0;
      sitting.counted = false;
    }
    sitting.at = worldMs;
    sitting.took += own;
    if (own > 0) this.adds(her, points, own);
    if (!sitting.counted && sitting.took >= SITTING.share * mostOf(her.life, bar) - ROUNDING) {
      sitting.counted = true;
      this.adds(her, times, 1);
    }
    for (const { quest, state } of this.open(her)) if (quest.goal.do === does && what !== null && quest.goal.of.includes(what)) this.goesOn(her, quest, state);
  }

  private adds(her: Quester, count: Count, amount: number): void {
    const { tally } = her.profile, { next } = this.of(her);
    tally[count] += amount;
    if (tally[count] >= next[count]) {
      next[count] = nextAfter(count, tally[count]);
      this.out.changed(her);
    } else if (count !== 'played' && count !== 'longest') this.out.counted(her);
  }

  private of({ profile }: Quester): Now {
    let now = this.now.get(profile);
    if (now === undefined) {
      const sitting = (): Sitting => ({ at: -Infinity, took: 0, counted: false });
      now = {
        drink: sitting(), eat: sitting(), climbs: [], region: '', isNew: false, there: 0,
        next: Object.fromEntries(COUNTS.map((c) => [c, nextAfter(c, profile.tally[c])])) as Tally,
      };
      this.now.set(profile, now);
    }
    return now;
  }
}
