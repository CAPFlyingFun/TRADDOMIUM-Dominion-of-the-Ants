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
 * IN THE TUTORIAL ANTHILL she is at one lesson, the first that is left, but whatever she does counts for the lesson it belongs to, whether that one's turn has come or not. And one comes FORWARD when she comes near what it is about
 * (`NEAR` in `quests.ts`): the one she was at waits, with all she has done for it, and is hers again afterwards.
 *
 * OUT IN THE WORLD some lessons wait for the first time she meets something (`meets` in `quests.ts`). They are hers from the start and count from the start; which of them stands on her screen her phone says (`guide/Near.ts`).
 *
 * Those that come again are `RoundKeeper.ts`'s, which hears of all that this does.
 *
 * Pure. The server runs this file.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { foodOf } from '../forage/foods';
import { isPiece } from '../harvest/contract';
import { pointsLeft } from '../life/life';
import { mostOf } from '../life/stats';
import type { Landmark } from '../nest/catalog';
import { homeOf } from '../nest/site';
import { isIn, isSchool, isVisiting, SCHOOL } from '../school/contract';
import { farFrom, isSeen, roomIn, soilTop, type Thing } from '../school/place';
import type { Deed, Passed, Quester, QuestOut } from './deeds';
import { nextAfter } from './milestones';
import { COUNTS, MOST_FOUND, MOST_QUESTS, type Count, type Profile, type QuestState, type Tally } from './profile';
import { ASLEEP_SECONDS, EXPLORE, HOME_QUESTS, HOME_WIDE, isForHer, isHere, isOnTop, knowsOf, landmarkOf, lessonNow, lessonsLeft, NEAR, ON_TOP_SECONDS, questOf, questsOf, REGION_SECONDS, REST_SECONDS, SITTING, skipsOf, WORLD_QUESTS, type Learnt, type Quest, type Taken } from './quests';
import { RoundKeeper, together } from './RoundKeeper';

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

/** One that goes by where she is or how she lies there: she explores, or is to sleep at home, to rest, to walk into a room or to hop onto something. */
interface Stay {
  readonly quest: Quest;
  readonly state: QuestState;
  /** Where that is, how high its floor is, and how far round it it counts, cm. */
  readonly at: WorldPoint;
  readonly height: number;
  readonly wide: number;
  /** Seconds she has been asleep there, or down for a rest, and whether she has been in the air since she last stood on something. */
  slept: number;
  aloft: boolean;
  /** She has been right over it since she left the ground. */
  over: boolean;
  /** She has been told of it. Only the lesson about dying waits for that: for its turn in the tutorial anthill, and out in the world until she has been badly hurt. */
  met: boolean;
}

/** What is only so just now. */
interface Now {
  readonly drink: Sitting;
  readonly eat: Sitting;
  climbs: readonly Climb[];
  stays: readonly Stay[];
  /** In the tutorial anthill: how things were with her when it was looked last, or null; seconds since it was last looked what she is near, and how long she has been well away from what the lesson is about that has come forward. */
  here: Passed | null;
  looked: number;
  away: number;
  /** What the world asks waits until she has had her first drink and her first meal, or goes out. */
  waits: boolean;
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

/** What each lesson is about that has a place in there. */
const ABOUT: Readonly<Partial<Record<string, Thing>>> = {
  'sweet-discovery': 'store', 'save-for-later': 'store', 'first-drink': 'spring', 'stock-the-nursery': 'seeds', 'many-at-once': 'seeds', 'up-the-root': 'root', 'little-hop': 'soil', 'first-bites': 'husk', 'never-alone': 'husk', 'where-you-wake': 'nursery', 'sound-asleep': 'nursery',
};
const isSpending = (quest: Quest | null): boolean => quest?.goal.do === 'learn' && quest.goal.of.includes('spend');
/** Seconds between two looks at what she is near. */
const LOOKS = 0.25;
const begun = ({ id, revision }: Quest, nest: string): QuestState => ({ id, revision, nest, done: 0, status: 'open', counted: [] });

/** Asleep this far past the walls of the nursery she is still in it, and the raised soil she stands on is this much lower at its rim, cm. */
const BESIDE = 1.5, RIM = 0.3;
/** And who has hopped right over it may land so far beyond it, cm. */
const ACROSS = 3;
const far = (a: WorldPoint, b: WorldPoint): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);

/** With no more than this share of what she can hold still to go she was full. */
const FULL = 0.02;
/** Points. What was poured from one number into another comes out a hair less. */
const ROUNDING = 1e-6;

/** Time alone is no news: her phone hears of it with whatever comes next. */
const TIME: ReadonlySet<Count> = new Set(['played', 'longest', 'slept']);

export class QuestKeeper {
  private readonly now = new WeakMap<Profile, Now>();
  /** Those that come again. */
  private readonly rounds: RoundKeeper;

  constructor(private readonly out: QuestOut) {
    this.rounds = new RoundKeeper(out, (her, count, amount) => this.adds(her, count, amount));
  }

  /** She has come in: what she should have by now is hers. `home`: the nest she lives in. */
  greet(her: Quester, home: string): void {
    // A quest may ask for less than it did when she took it on.
    for (const { quest, state } of this.open(her)) if (state.done >= quest.goal.count) this.finish(her, quest, state);
    this.offer(her, home);
  }

  /** The world has other settings now, and may ask for something else: where there are animals now, there are the lessons about them. */
  look(her: Quester): void {
    if (isIn(her.profile)) this.rounds.look(her);
    else this.offer(her, homeOf(her.life.home).name);
  }

  /** She has done one of the small things a lesson can be about (`Learnt`): her phone says so, or the host has seen it. Each counts once for a lesson. */
  did(her: Quester, what: Learnt): void {
    for (const { quest, state } of this.open(her)) {
      if (quest.goal.do !== 'learn' || !quest.goal.of.includes(what) || state.counted.includes(what)) continue;
      state.counted.push(what);
      this.goesOn(her, quest, state);
    }
  }

  /** She says that she is at this one of those that come again. */
  take(her: Quester, name: string, worldMs: number): void {
    this.rounds.take(her, name, worldMs);
  }

  /** A bite of hers has landed, or she has cut a piece off a dead animal. */
  bit(her: Quester): void {
    this.adds(her, 'bites', 1);
  }
  cut(her: Quester): void {
    this.adds(her, 'cut', 1);
  }

  /** She did something. */
  hear(her: Quester, deed: Deed): void {
    const { happened: h, own = 0, worldMs } = deed;
    switch (h.what) {
      case 'drank':
      case 'ate':
        this.outOfTurn(her, h.what === 'ate' ? 'eat' : 'drink', h.from === her.id ? 'crop' : foodOf(h.from));
        this.takes(her, h.what === 'ate' ? 'eat' : 'drink', h.from === her.id ? 'crop' : foodOf(h.from), h.amount, own, worldMs);
        break;
      case 'practised':
        this.counts(her, 'bite');
        break;
      case 'delivered':
        this.adds(her, 'delivered', 1);
        this.adds(her, isPiece(h.thing) ? 'meat' : 'seeds', 1);
        for (const { quest, state } of this.open(her)) {
          // They are for the brood, and what they ask for is seeds.
          if (quest.goal.do !== 'deliver' || isPiece(h.thing) || state.nest !== h.to || state.counted.includes(h.thing)) continue;
          // In the tutorial anthill the same seeds come back, and it is no matter whether she has had one already.
          if (state.nest !== SCHOOL) state.counted.push(h.thing);
          this.goesOn(her, quest, state);
        }
        break;
      case 'felled':
        this.adds(her, 'felled', 1);
        if (together(h)) this.adds(her, 'together', 1);
        break;
      case 'travelled':
        // In and out of the tutorial anthill is no journey.
        if (!isSchool(h.from) && !isSchool(h.to)) {
          this.adds(her, 'journeys', 1);
          // Whoever has gone has seen where she can go.
          this.did(her, 'ways');
        }
        break;
      case 'died':
        this.adds(her, 'deaths', 1);
        this.knowsNow(her);
        break;
      default:
    }
    this.rounds.hear(her, deed);
  }

  /** What a lesson was to tell her before it happened has happened: she knows it now, and isn't told on waking up what dying costs. */
  private knowsNow(her: Quester): void {
    const { profile } = her, { quests } = profile;
    if (isIn(profile)) return;
    let fewer = false;
    for (let i = quests.length - 1; i >= 0; i -= 1) {
      const quest = quests[i].status === 'open' ? questOf(quests[i].id) : null;
      if (quest === null || quest.meets === undefined || !knowsOf(quest, profile)) continue;
      quests.splice(i, 1);
      fewer = true;
    }
    if (!fewer) return;
    this.offer(her, homeOf(her.life.home).name);
    this.out.changed(her);
  }

  /** She has called, and they have come, or nobody could. */
  answered(her: Quester): void {
    this.counts(her, 'call');
  }

  /** Something has gone into her inventory, or out of it into the food store. */
  collected(her: Quester): void {
    this.counts(her, 'collect');
  }
  stowed(her: Quester): void {
    this.counts(her, 'stow');
  }

  /** She has picked another speed: only her phone knows that. */
  paced(her: Quester): void {
    this.counts(her, 'pace');
  }

  /** A little of her time went by. Called many times a second for everybody in the world: nothing is made in here, and nothing gone through that needn't be. */
  pass(her: Quester, passed: Passed): void {
    const { life: { lived }, profile } = her, { seconds } = passed, now = this.of(her);
    if (passed.active) this.adds(her, 'played', seconds);
    if (passed.asleep) this.adds(her, 'slept', seconds);
    if (lived > profile.tally.longest) this.adds(her, 'longest', lived - profile.tally.longest);
    if (passed.walked > 0) this.adds(her, 'walked', passed.walked);
    if (passed.flown > 0) this.adds(her, 'flown', passed.flown);

    if (passed.region !== '' && passed.region !== now.region) {
      now.region = passed.region;
      now.isNew = !profile.regions.includes(passed.region);
      now.there = 0;
    }
    // Running along a border she is now in the one, now in the other, and hasn't been in either.
    if (passed.region !== '' && now.isNew && (now.there += seconds) >= REGION_SECONDS) {
      now.isNew = false;
      profile.regions.push(passed.region);
      this.out.changed(her);
    }

    if (isIn(profile)) this.looksRound(her, now, passed);
    else if (now.waits && far(passed.at, homeOf(her.life.home).at) > EXPLORE.away) this.offer(her, homeOf(her.life.home).name, true);
    for (let i = 0; i < now.climbs.length; i += 1) {
      const climb = now.climbs[i];
      climb.stood = passed.mode === 'surface' && isOnTop(climb.top, passed.at, passed.height) ? climb.stood + seconds : 0;
      if (climb.stood < ON_TOP_SECONDS) continue;
      this.reaches(her, climb);
      // That made another list of them.
      break;
    }
    for (const stay of now.stays) {
      // Where she would wake is something she is told, and nothing she can have done by the way: in the tutorial anthill it counts once its turn has come, and out in the world once she has been badly hurt.
      // Badly hurt she has been told, wherever that was. Whose turn it is in the tutorial anthill is looked at only where she stands in the right place, for this is asked many times a second.
      if (!stay.met && stay.state.nest !== SCHOOL && her.life.health <= NEAR.hurt) stay.met = true;
      if (!this.stays(stay, passed) || !(stay.met ||= stay.quest.meets === undefined || (stay.state.nest === SCHOOL && lessonNow(profile)?.id === stay.quest.id))) continue;
      this.goesOn(her, stay.quest, stay.state);
      break;
    }
    this.rounds.pass(her, passed);
  }

  private stays(stay: Stay, passed: Passed): boolean {
    switch (stay.quest.goal.do) {
      case 'sleep':
        return this.sleeps(stay, passed);
      case 'rest':
        stay.slept = passed.lying ? stay.slept + passed.seconds : 0;
        return stay.slept >= REST_SECONDS;
      case 'explore':
        return this.explores(stay, passed);
      case 'hop':
        return this.hops(stay, passed);
      default:
        return passed.mode === 'surface' && far(passed.at, stay.at) < stay.wide;
    }
  }

  private sleeps(stay: Stay, { asleep, at, seconds }: Passed): boolean {
    stay.slept = asleep && far(at, stay.at) < stay.wide ? stay.slept + seconds : 0;
    return stay.slept >= ASLEEP_SECONDS;
  }

  /** She comes down on it, wherever she has hopped from. Or she has been in the air right over it and lands a little farther on: at a march one hop takes her across it, and she did what was asked. */
  private hops(stay: Stay, { mode, at, height }: Passed): boolean {
    const landed = stay.aloft && mode === 'surface', away = far(at, stay.at), over = stay.over;
    stay.aloft = mode === 'air';
    stay.over = stay.aloft && (over || away < stay.wide);
    return landed && ((away < stay.wide && height > stay.height - RIM) || (over && away < stay.wide + ACROSS));
  }

  /** The places that counted are written down as `x_z`, cm. The first is where she set out. */
  private explores({ state: { counted }, at: nest }: Stay, { mode, at }: Passed): boolean {
    if (mode !== 'surface') return false;
    for (const place of counted) {
      const [wx, wz] = place.split('_').map(Number);
      if (Math.hypot(at.wx - wx, at.wz - wz) < EXPLORE.apart) return false;
    }
    if (counted.length > 0 && far(at, nest) < EXPLORE.away) return false;
    counted.push(`${Math.round(at.wx)}_${Math.round(at.wz)}`);
    return counted.length > 1;
  }

  // ---- Quests -----------------------------------------------------------------------

  /** Those she is at and that there still are. In the tutorial anthill that is every lesson that is left: one she hasn't come to yet is hers from the first thing she does for it. */
  private open({ profile }: Quester): { readonly quest: Quest; readonly state: QuestState }[] {
    if (isIn(profile)) return lessonsLeft(profile).map((quest) => ({ quest, state: questsOf(profile).find((q) => q.id === quest.id && q.nest === SCHOOL) ?? begun(quest, SCHOOL) }));
    return questsOf(profile).flatMap((state) => {
      const quest = state.status === 'open' && isHere(profile, state) ? questOf(state.id) : null;
      return quest === null ? [] : [{ quest, state }];
    });
  }

  /** Everything she could have and hasn't had is hers from now on. In the tutorial anthill that is one lesson, the next. And nothing outside, as long as there is something to be done in her own nest first. */
  private offer(her: Quester, home: string, out = false): void {
    const { profile } = her, quests = questsOf(profile), has = (id: string): boolean => quests.some((q) => q.id === id && isHere(profile, q)), done = (id: string): boolean => quests.some((q) => q.id === id && q.status === 'done' && isHere(profile, q));
    const take = (quest: Quest, nest: string): void => {
      quests.push(begun(quest, nest));
      // What she is offered for having stepped out of her nest she would be offered again at the next step: no world is written for that.
      if (out && this.out.told !== undefined) this.out.told(her);
      else this.out.changed(her);
    };
    const now = this.of(her);
    now.waits = false;
    if (isIn(profile)) {
      profile.skips ??= [...skipsOf(profile)];
      if (profile.forward !== undefined && profile.forward !== lessonNow(profile)?.id) delete profile.forward;
      if (profile.forward === undefined) this.comesForward(her);
      // Whoever has no point left when she is to spend one has spent them all, and knows how: a visitor, mostly.
      if (isSpending(lessonNow(profile)) && pointsLeft(her.life) <= 0) return this.did(her, 'spend');
      const next = lessonNow(profile);
      if (next !== null && !has(next.id)) take(next, SCHOOL);
      if (next?.goal.do === 'use') this.out.hungry(her);
    } else for (const quest of [...HOME_QUESTS, ...WORLD_QUESTS]) {
      const { id, after, place } = quest;
      if (quests.length >= MOST_QUESTS || has(id) || !after.every(done) || !isForHer(quest, profile, home) || knowsOf(quest, profile) || (quest.wild === true && this.out.wild?.() !== true)) continue;
      if (place !== 'home' && !out && !quests.some((q) => questOf(q.id)?.place === 'world') && HOME_QUESTS.some((q) => has(q.id) && !done(q.id))) {
        now.waits = true;
        break;
      }
      take(quest, home);
    }
    this.rounds.look(her);
    this.of(her).climbs = this.open(her).flatMap(({ quest, state }) => {
      const top = quest.goal.do === 'climb' ? landmarkOf(state.nest) : null;
      return top === null ? [] : [{ quest, state, top, stood: 0 }];
    });
    this.of(her).stays = this.open(her).flatMap(({ quest, state }) => {
      const spot = this.spotOf(quest, state);
      return spot === null ? [] : [{ quest, state, ...spot, slept: 0, aloft: false, over: false, met: false }];
    });
  }

  /** Where one is done that goes by where she is, or null: this one doesn't. */
  private spotOf({ goal }: Quest, { nest }: QuestState): Pick<Stay, 'at' | 'height' | 'wide'> | null {
    // She may lie down wherever she is.
    if (goal.do === 'rest') return { at: homeOf(nest).at, height: 0, wide: Infinity };
    // Of no other nest does the host know the floors: there she is led home, and near the middle of it she is in it.
    if (goal.do === 'go') return nest === SCHOOL ? roomIn(goal.to) : { at: homeOf(nest).at, height: 0, wide: HOME_WIDE };
    if (goal.do === 'hop') return soilTop();
    if (goal.do !== 'explore' && goal.do !== 'sleep') return null;
    if (nest !== SCHOOL) return { at: homeOf(nest).at, height: 0, wide: HOME_WIDE };
    const nursery = roomIn('nursery');
    return { ...nursery, wide: nursery.wide + BESIDE };
  }

  // ---- The tutorial anthill -----------------------------------------------------------

  /** Now and then in the tutorial anthill: has she come near what another lesson is about, or gone well away from what the one that has come forward is about? */
  private looksRound(her: Quester, now: Now, passed: Passed): void {
    if ((now.looked += passed.seconds) < LOOKS) return;
    const { profile } = her, { at, height } = passed, since = now.looked, own = ABOUT[profile.forward ?? ''];
    now.looked = 0;
    now.here = passed;
    if (profile.forward !== undefined) {
      now.away = own !== undefined && farFrom(own, at, height) > NEAR[own] * NEAR.leaves ? now.away + since : 0;
      if (now.away < NEAR.after) return;
      delete profile.forward;
    } else if (!this.comesForward(her)) return;
    this.offer(her, homeOf(her.life.home).name);
    this.out.changed(her);
  }

  /** Is she near what one of the lessons that are left is about, and can see it? Then that one is next. With something in her jaws she is on her way with that. */
  private comesForward({ profile }: Quester): boolean {
    const now = this.now.get(profile), here = now?.here ?? null;
    if (now === undefined || here === null || here.holds || here.mode !== 'surface') return false;
    const isAt = (id: string): boolean => { const what = ABOUT[id]; return what !== undefined && farFrom(what, here.at, here.height) <= NEAR[what] && isSeen(what, here.at, here.height); };
    // Of two about the same thing the first comes first. And where she is to be she is already.
    const next = lessonsLeft(profile).find(({ id }) => isAt(id)), lesson = lessonNow(profile);
    if (next === undefined || lesson === null || next.id === lesson.id || isAt(lesson.id)) return false;
    profile.forward = next.id;
    now.away = 0;
    return true;
  }

  /** She has come in, or begins again from nothing. The first time its lessons are hers as any quest is; on a visit they are a list of their own. `home`: the nest she lives in. */
  enter(her: Quester, home: string): void {
    const { profile } = her;
    delete profile.forward;
    delete profile.skips;
    // Where she was a moment ago is no part of this.
    this.of(her).here = null;
    if (isVisiting(profile)) profile.visit = [];
    this.offer(her, home);
    this.out.changed(her);
  }

  /** And out again. What she hadn't come to in there doesn't follow her. `home`: the nest she lives in. */
  leave(her: Quester, home: string): void {
    const { profile } = her, { quests } = profile;
    delete profile.visit;
    delete profile.forward;
    delete profile.skips;
    for (let i = quests.length - 1; i >= 0; i -= 1) if (quests[i].nest === SCHOOL && quests[i].status !== 'done') quests.splice(i, 1);
    this.offer(her, home);
    this.out.changed(her);
  }

  /** Once more. */
  private goesOn(her: Quester, quest: Quest, state: QuestState): void {
    const hers = questsOf(her.profile);
    if (!hers.includes(state)) hers.push(state);
    state.done += 1;
    if (state.done >= quest.goal.count) this.finish(her, quest, state);
    else this.out.changed(her);
  }

  private finish(her: Quester, quest: Quest, state: QuestState): void {
    if (state.status === 'done') return;
    const { profile } = her, paid = !isVisiting(profile);
    state.status = 'done';
    state.done = quest.goal.count;
    if (paid) this.adds(her, 'quests', 1);
    this.out.happened(her, { what: 'finished', who: her.id, quest: quest.id, xp: paid ? quest.xp : 0 });
    if (paid) this.out.reward(her, quest.xp, quest.growth);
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

  private counts(her: Quester, does: Quest['goal']['do']): void {
    for (const { quest, state } of this.open(her)) if (quest.goal.do === does) this.goesOn(her, quest, state);
  }

  /** A mouthful of so many points. `own`: what of it went into her own stomach. */
  /** What the world asks waits for her first drink and meal at home. But a mouthful of dew before that is her Morning Dew all the same: what she does out of turn counts, so it is asked of her from that moment. */
  private outOfTurn(her: Quester, does: 'drink' | 'eat', what: Taken | null): void {
    if (!this.of(her).waits || isIn(her.profile) || what === null) return;
    if (WORLD_QUESTS.some(({ goal }) => goal.do === does && goal.of.includes(what))) this.offer(her, homeOf(her.life.home).name, true);
  }

  private takes(her: Quester, does: 'drink' | 'eat', what: Taken | null, amount: number, own: number, worldMs: number): void {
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
    const open = this.open(her);
    for (const { quest, state } of open) if (quest.goal.do === does && what !== null && quest.goal.of.includes(what)) this.goesOn(her, quest, state);
    // She has to have been full: what is over of the mouthful that fills her is no more than an overflow.
    const saves = what !== 'crop' && amount - own > ROUNDING && own <= FULL * mostOf(her.life, bar);
    // Whoever eats at the store in the middle of that lesson would be too full to use what she has saved.
    if (what !== 'crop' && isIn(her.profile) && lessonNow(her.profile)?.goal.do === 'use') this.out.hungry(her);
    for (const { quest, state } of open) if ((quest.goal.do === 'save' && saves) || (quest.goal.do === 'use' && what === 'crop')) this.goesOn(her, quest, state);
  }

  private adds(her: Quester, count: Count, amount: number): void {
    const { tally } = her.profile, { next } = this.of(her);
    tally[count] += amount;
    if (tally[count] >= next[count]) {
      next[count] = nextAfter(count, tally[count]);
      this.out.changed(her);
    } else if (!TIME.has(count)) this.out.counted(her);
  }

  private of({ profile }: Quester): Now {
    let now = this.now.get(profile);
    if (now === undefined) {
      const sitting = (): Sitting => ({ at: -Infinity, took: 0, counted: false });
      now = {
        drink: sitting(), eat: sitting(), climbs: [], stays: [], here: null, looked: 0, away: 0, waits: false, region: '', isNew: false, there: 0,
        next: Object.fromEntries(COUNTS.map((c) => [c, nextAfter(c, profile.tally[c])])) as Tally,
      };
      this.now.set(profile, now);
    }
    return now;
  }
}
