/** The rules of the tutorial anthill, through the real host: who begins in it, one lesson after the other, nobody comes to harm, nothing runs out, and what it gives it gives once. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { ANT_KIND_IDS } from '../../src/game/ants/kinds';
import { SPRING } from '../../src/game/forage/foods';
import type { Ask } from '../../src/game/life/happenings';
import { inCrop, putIn } from '../../src/game/life/crop';
import { stageOf } from '../../src/game/life/growth';
import { newLife, xpFor } from '../../src/game/life/life';
import { sortOf } from '../../src/game/life/names';
import { siteOf } from '../../src/game/nest/catalog';
import { SCHOOL_SITE } from '../../src/game/nest/site';
import { STEPS_PER_CM } from '../../src/game/net/pose';
import { readHostMessage, readPhoneMessage } from '../../src/game/net/protocol';
import { newProfile, readProfile } from '../../src/game/quest/profile';
import { newsOf } from '../../src/game/controls/QuestCards';
import { journalOf } from '../../src/game/quest/journal';
import { lessonNow, LESSON_QUESTS, NEAR, questOf } from '../../src/game/quest/quests';
import { BEFORE, isBurrow, isIn, LEFT_OUT, NEW_SCHOOLING, readRested, readSchooling, SCHOOL, type Schooling } from '../../src/game/school/contract';
import { Legs } from '../../src/game/school/Legs';
import { farFrom, huskSpot, isSeen, looseSeeds, roomIn, rootFoot, schoolPlan, soilTop } from '../../src/game/school/place';
import { GROWN, growthDue, mayHurt, protect, TIRED } from '../../src/game/school/rules';
import type { WorldSettings } from '../../src/game/settings';
import { OUTSIDE, Room } from './netRig';
import { Talk, type Player } from './questRig';

const LESSONS = LESSON_QUESTS.map((q) => q.id), WORTH = LESSON_QUESTS.reduce((sum, q) => sum + q.xp, 0);
/** Everything out there that she is asked first who has been through it, and what she is asked who begins in her own nest. */
const FIRST = ['morning-dew', 'wild-sweetness', 'above-the-grass'], AT_HOME = ['home-water', 'home-meal'];

/** A world as it is played: whoever is new begins in there. */
const school = (settings: Partial<WorldSettings> = {}, options: ConstructorParameters<typeof Talk>[0] = {}): Talk => new Talk(options, settings);
const begin = (talk: Talk, player = 'p-anna', ant: Parameters<Talk['join']>[1] = 'worker', nest?: string): Player => {
  const p = talk.join(player, ant, nest);
  if (isIn(p.own.profile)) goTo(p, 'queen');
  return p;
};
const goTo = (p: Player, room: Parameters<typeof roomIn>[0]): void => { const { at, height } = roomIn(room); p.put(at, height + 0.05); };
/** Out in the world the lessons that wait until she meets something are left out: they are open from the start (`firsts.test.ts`). */
const open = (p: Player): string[] => (p.own.profile.visit ?? p.own.profile.quests).filter((q) => q.status === 'open' && (q.nest === SCHOOL || questOf(q.id)?.meets === undefined)).map((q) => q.id);
const learned = ({ own: { life } }: Player): number => life.xp + Array.from({ length: life.level - 1 }, (_, i) => xpFor(i + 1)).reduce((a, b) => a + b, 0);
const at = ({ own: { pose } }: Player): readonly [number, number, number] => [pose.x / STEPS_PER_CM, pose.height / STEPS_PER_CM, pose.z / STEPS_PER_CM];
const isAt = (p: Player, nest: string): boolean => { const { wx, wz } = siteOf(nest)!.at, [x, , z] = at(p); return Math.hypot(x - wx, z - wz) < 60; };

/** Does what this lesson asks for, as her phone would say it. */
function does(w: Talk, p: Player, id: string): void {
  const { life } = p.own, ask = (what: Ask): void => p.ask(what);
  switch (id) {
    case 'first-steps': goTo(p, 'food'); break;
    case 'five-speeds': for (let i = 0; i < 2; i += 1) ask({ ask: 'paced' }); break;
    case 'catch-your-breath': p.own.pose.repose = 1; w.run(4.5); p.own.pose.repose = 0; break;
    case 'sweet-discovery': goTo(p, 'food'); ask({ ask: 'eat', from: SCHOOL }); break;
    case 'save-for-later': goTo(p, 'food'); life.food = 1; ask({ ask: 'eat', from: SCHOOL }); break;
    case 'first-drink': goTo(p, 'spring'); ask({ ask: 'drink', from: SPRING }); break;
    case 'stock-the-nursery': for (const seed of looseSeeds().slice(0, 3)) p.fetch(seed.name, seed.at, SCHOOL); break;
    case 'many-at-once': for (const seed of looseSeeds().slice(5, 7)) { p.put(world(seed.at[0] / STEPS_PER_CM, seed.at[2] / STEPS_PER_CM), seed.at[1] / STEPS_PER_CM); ask({ ask: 'bag', does: 'in', thing: seed.name, mg: 2.5, look: 3 }); } break;
    case 'a-lighter-load': goTo(p, 'food'); ask({ ask: 'bag', does: 'gives', names: (life.bag ?? []).map((i) => i.name), with: SCHOOL }); break;
    case 'up-the-root': { const { at: top, height } = SCHOOL_SITE.landmark!; p.put(top, height); break; }
    case 'little-hop': { const { at: top, height } = soilTop(); p.put(rootFoot().at, rootFoot().height); w.run(0.3); p.put(top, height + 1, 'air'); w.run(0.3); p.put(top, height); break; }
    case 'packed-lunch': goTo(p, 'climb'); ask({ ask: 'eat', from: p.own.life.name }); break;
    case 'first-bites': for (let i = 0; i < 5; i += 1) { p.put(huskSpot().at, huskSpot().height); ask({ ask: 'practise' }); w.run(0.6); } break;
    case 'never-alone': p.say({ kind: 'call', at: { x: at(p)[0], y: at(p)[1], z: at(p)[2] }, about: '' }); break;
    case 'feel-your-way': ask({ ask: 'did', what: 'sense' }); break;
    case 'grown-stronger': ask({ ask: 'spend', on: { health: 1 } }); break;
    case 'where-you-wake': goTo(p, 'nursery'); break;
    case 'sound-asleep': goTo(p, 'nursery'); p.own.pose.repose = 2; w.run(4); p.own.pose.repose = 0; break;
    default: throw new Error(id);
  }
  w.run(1);
}
/** All of it. */
const learn = (w: Talk, p: Player): void => { for (const id of LESSONS) does(w, p, id); };

describe('whoever is new', () => {
  it('begins in there as a hatchling, whatever she is and wherever she wants to live', () => {
    for (const kind of ANT_KIND_IDS) for (const nest of [undefined, 'n:41']) {
      const p = begin(school(), 'p-anna', kind, nest);
      expect(p.profile.school).toEqual(NEW_SCHOOLING);
      expect(p.own.life).toMatchObject({ growth: 0, health: 1, home: nest ?? 'n:0' });
      expect([p.own.life.food < 0.6, p.own.life.food > 0.45]).toEqual([true, true]);
      expect(isAt(p, SCHOOL)).toBe(true);
      expect(open(p)).toEqual(['first-steps']);
    }
  });

  it('begins outside in a world that asks nobody to go through it, a hatchling all the same, and gets nothing for that', () => {
    const p = begin(school({ requireTutorial: 0 }), 'p-anna', 'worker', 'n:41');
    expect(p.profile.school).toEqual(LEFT_OUT);
    expect(p.own.life).toMatchObject({ growth: 0, level: 1, xp: 0, food: 1, water: 1 });
    // The first thing she does is in there as well.
    expect(open(p)).toEqual(AT_HOME);
  });

  it('is told by the host, whatever her phone says, and can’t ask to live in there', () => {
    expect(readPhoneMessage({ kind: 'hello', protocol: 1, player: 'p-anna', name: 'Anna', ant: 'worker', settings: {}, again: false, nest: SCHOOL, outside: true })).not.toHaveProperty('nest');
    const wake = { kind: 'wake', at: { wx: 1, wz: 2 }, correction: 3, by: 'travel' };
    expect([readHostMessage({ ...wake, stood: [1, 2, 3, 4] }), readHostMessage({ ...wake, stood: [1, 'x'] })]).toEqual([{ ...wake, stood: [1, 2, 3, 4] }, wake]);
  });
});

describe('the lessons', () => {
  it('come one after the other, each when the last is done, pay once, and then there is the way out', () => {
    for (const kind of ANT_KIND_IDS) {
      const w = school(), p = begin(w, 'p-anna', kind);
      LESSONS.forEach((id, i) => {
        // She is at one, whichever it is: right before the store it is what is there to be learned.
        expect(open(p).length, kind).toBeGreaterThan(0);
        expect(lessonNow(p.own.profile), kind).not.toBeNull();
        does(w, p, id);
        expect(p.finished(id), `${kind}: ${id}`).toHaveLength(1);
        expect(p.own.profile.tally.quests).toBe(i + 1);
      });
      expect(open(p)).toEqual([]);
      // And what the first taste of honeydew and of spring water teach her.
      expect(learned(p)).toBe(WORTH + 2 * 35);
      expect(isIn(p.own.profile)).toBe(true);
      expect(p.own.life.growth).toBeLessThan(0.02);
    }
  });

  it('have her a little hungry when she is to use what she has saved, and she can always do it', () => {
    const w = school(), p = begin(w);
    for (const id of LESSONS.slice(0, LESSONS.indexOf('packed-lunch'))) does(w, p, id);
    expect(open(p)).toEqual(['packed-lunch']);
    expect(p.own.life.food).toBeLessThanOrEqual(0.85);
    expect(inCrop(p.own.life, 'honeydew')).toBeGreaterThan(5);
    // She fills herself at the store instead: she is hungry again.
    goTo(p, 'food');
    p.ask({ ask: 'eat', from: SCHOOL });
    w.run(1);
    expect([p.own.life.food <= 0.86, p.finished('packed-lunch').length]).toEqual([true, 0]);
    does(w, p, 'packed-lunch');
    expect(p.finished('packed-lunch')).toHaveLength(1);
  });

  it('go on where she was, after a break and after the host was started anew, and are not begun again', () => {
    const w = school(), p = begin(w);
    const seeds = LESSONS.indexOf('stock-the-nursery');
    for (const id of LESSONS.slice(0, seeds)) does(w, p, id);
    p.fetch(looseSeeds()[0].name, looseSeeds()[0].at, SCHOOL);
    w.restart(w.save());
    expect([isIn(p.profile), isAt(p, SCHOOL), open(p), p.quest('stock-the-nursery')?.done]).toEqual([true, true, ['stock-the-nursery'], 1]);
    goTo(p, 'food');
    for (const id of LESSONS.slice(seeds)) does(w, p, id);
    p.ask({ ask: 'school', way: 'done' });
    w.run(1);
    w.restart(w.save());
    expect(p.profile.school).toEqual({ state: 'out', how: 'done', paid: true });
    expect(open(p)).toEqual(FIRST);
  });

  it('about her speeds goes by what her phone says, one at a time', () => {
    const w = school(), p = begin(w), paced = (): void => { p.ask({ ask: 'paced' }); w.run(0.3); };
    does(w, p, 'first-steps');
    // It is the store she stands in, and food comes first there. Away from it her speeds are next.
    expect(lessonNow(p.own.profile)?.id).toBe('sweet-discovery');
    goTo(p, 'queen');
    w.run(9);
    expect(lessonNow(p.own.profile)?.id).toBe('five-speeds');
    paced();
    expect(p.quest('five-speeds')).toMatchObject({ status: 'open', done: 1 });
    paced();
    expect(lessonNow(p.own.profile)?.id).toBe('catch-your-breath');
    // Picked again it is nobody's business, in there or outside.
    paced();
    expect(p.own.profile.tally.quests).toBe(2);
    expect([readPhoneMessage({ kind: 'ask', ask: { ask: 'paced', pace: 'x' } }), readPhoneMessage({ kind: 'ask', ask: { ask: 'pace' } })]).toEqual([{ kind: 'ask', ask: { ask: 'paced' } }, null]);
  });

  it('about resting is lying down for a moment, wherever she is, and up again too soon she begins anew. Asleep is as good', () => {
    for (const lies of [1, 2]) {
      const w = school(), p = begin(w), rest = (repose: number, seconds: number): boolean => { p.own.pose.repose = repose; w.run(seconds); return p.finished('catch-your-breath').length > 0; };
      for (const id of LESSONS.slice(0, LESSONS.indexOf('catch-your-breath'))) does(w, p, id);
      expect([rest(0, 6), rest(lies, 3), rest(0, 0.5), rest(lies, 3), rest(lies, 1.5)]).toEqual([false, false, false, false, true]);
      expect(open(p)).toContain('sweet-discovery');
    }
  });

  it('come forward when she comes near what they are about, and the one she was at waits and is hers again', () => {
    const w = school(), p = begin(w), now = (): string | undefined => p.own.profile.forward, turn = (): string | null => lessonNow(p.own.profile)?.id ?? null, walk = (room: Parameters<typeof roomIn>[0], seconds: number): void => { goTo(p, room); w.run(seconds); };
    w.run(2);
    expect([turn(), now()]).toEqual(['first-steps', undefined]);
    // Past the spring on her way to the store.
    walk('spring', 1);
    expect([turn(), now(), open(p)]).toEqual(['first-drink', 'first-drink', ['first-steps', 'first-drink']]);
    expect(journalOf(p.own.profile, 'n:0').quests.filter((q) => q.now).map((q) => q.id)).toEqual(['first-drink']);
    // A step away it stays, and so it does for a while when she is far off.
    walk('nursery', 3);
    expect(turn()).toBe('first-drink');
    walk('queen', 6);
    expect([turn(), now()]).toEqual(['first-steps', undefined]);
    // Again, and this time she drinks. It pays what it always does.
    walk('spring', 1);
    p.ask({ ask: 'drink', from: SPRING });
    w.run(0.5);
    expect([p.finished('first-drink'), turn()]).toEqual([[expect.objectContaining({ xp: 65 })], 'first-steps']);
    // It is written down like the rest.
    walk('nursery', 1);
    w.restart(w.save());
    expect([turn(), open(p)]).toEqual(['sound-asleep', ['first-steps', 'sound-asleep']]);
    walk('queen', 10);
    // In whichever order: at the end she has had each of them once, and there is the way out.
    for (const id of LESSONS.filter((l) => l !== 'first-drink')) does(w, p, id);
    expect(LESSONS.map((id) => p.finished(id).length)).toEqual(LESSONS.map(() => 1));
    expect([turn(), learned(p)]).toEqual([null, WORTH + 2 * 35]);
    p.ask({ ask: 'school', way: 'done' });
    w.run(0.5);
    expect([p.profile.school.how, p.own.profile.forward, p.own.profile.skips]).toEqual(['done', undefined, undefined]);
  });

  it('count for what she has done before their turn came, and say so', () => {
    const w = school(), p = begin(w), seeds = looseSeeds();
    p.fetch(seeds[0].name, seeds[0].at, SCHOOL);
    p.say({ kind: 'call', at: { x: at(p)[0], y: at(p)[1], z: at(p)[2] }, about: '' });
    p.ask({ ask: 'paced' });
    w.run(1);
    expect(p.finished('never-alone')).toHaveLength(1);
    expect([p.quest('stock-the-nursery')?.done, p.quest('five-speeds')?.done]).toEqual([1, 1]);
    const { quests } = journalOf(p.own.profile, 'n:0');
    expect(newsOf({ quests: [], milestones: [] }, { quests, milestones: [] })).toContainEqual({ words: 'Never Alone', gain: '+20 XP' });
  });

  it('are about each loose seed where it lies, and not only about the middle of the room they lie in', () => {
    const middle = roomIn('seeds');
    for (const { at } of looseSeeds()) {
      const [wx, height, wz] = [at[0] / STEPS_PER_CM, at[1] / STEPS_PER_CM, at[2] / STEPS_PER_CM];
      expect(farFrom('seeds', world(wx + 1.5, wz), height), 'beside it').toBeLessThan(NEAR.seeds);
      expect(isSeen('seeds', world(wx + 1.5, wz), height)).toBe(true);
    }
    expect(farFrom('seeds', middle.at, middle.height)).toBe(0);
  });

  it('don’t come forward through a wall, nor for one who has something in her jaws', () => {
    const spring = roomIn('spring');
    expect([isSeen('spring', spring.at, spring.height), farFrom('spring', spring.at, spring.height)]).toEqual([true, 0]);
    // Every other room is out of sight.
    for (const room of ['queen', 'nursery', 'climb', 'practice'] as const) expect(isSeen('spring', roomIn(room).at, roomIn(room).height), room).toBe(false);
    const w = school(), p = begin(w);
    (p.own as unknown as { holding: string | null }).holding = '1.0.0.1';
    goTo(p, 'spring');
    w.run(1);
    expect(p.own.profile.forward).toBeUndefined();
  });

  it('that were put in later are asked of nobody who was past their place: she goes on where she was, and who had learned it all goes out as ever', () => {
    const LATER = ['five-speeds', 'catch-your-breath'], OLD = LESSONS.filter((id) => !LATER.includes(id));
    /** A save from before them, with so many of the old ones done and the next begun. */
    const from = (done: number): { w: Talk; p: Player } => {
      const w = school(), p = begin(w), saved = w.save();
      (saved.people[0].profile as unknown as { quests: unknown[] }).quests = OLD.slice(0, done + 1).map((id, i) => ({ id, revision: 1, nest: SCHOOL, done: i < done ? 1 : 0, status: i < done ? 'done' : 'open', counted: [] }));
      delete (saved.people[0].profile as unknown as { skips?: unknown }).skips;
      w.restart(saved);
      putIn(p.own.life, 'honeydew', 30);
      return { w, p };
    };
    for (const at of [1, 4, OLD.length - 1]) {
      const { w, p } = from(at);
      expect(open(p)).toEqual([OLD[at]]);
      for (const id of OLD.slice(at)) { does(w, p, id); expect(open(p).filter((o) => LATER.includes(o))).toEqual([]); }
      expect(open(p)).toEqual([]);
      p.ask({ ask: 'school', way: 'done' });
      w.run(0.5);
      expect([p.profile.school, p.no]).toEqual([{ state: 'out', how: 'done', paid: true }, []]);
    }
    // All of it was behind her, and she hadn't gone out yet.
    const { w, p } = from(OLD.length);
    expect(open(p)).toEqual([]);
    p.ask({ ask: 'school', way: 'done' });
    w.run(0.5);
    expect([isIn(p.own.profile), stageOf(p.own.life.growth).id]).toEqual([false, 'juvenile']);
    // Whoever had only just begun has both of them before her.
    const fresh = from(0);
    does(fresh.w, fresh.p, 'first-steps');
    goTo(fresh.p, 'queen');
    fresh.w.run(9);
    expect(lessonNow(fresh.p.own.profile)?.id).toBe('five-speeds');
  });

  it('about her legs her phone sees to: it says when she picks another speed while that is asked, and has her short of breath when she is to rest', () => {
    const asked: Ask[] = [], at = (id: string): ReturnType<typeof newProfile> => ({ ...newProfile(), quests: [{ id, revision: 1, nest: SCHOOL, done: 0, status: 'open', counted: [] }] }), link = { profile: at('first-steps'), ask: (a: Ask) => void asked.push(a) }, legs = new Legs(link), body = { stamina: 1 };
    // Out in the world it is nobody's business.
    link.profile = { ...at('first-steps'), school: LEFT_OUT };
    legs.update(body, 'scout');
    legs.update(body, 'rush');
    expect([asked.length, body.stamina]).toEqual([0, 1]);
    link.profile = at('five-speeds');
    for (const pace of ['rush', 'rush', 'creep', 'creep', 'scout'] as const) legs.update(body, pace);
    expect(asked).toEqual([{ ask: 'paced' }, { ask: 'paced' }]);
    link.profile = { ...at('catch-your-breath'), skips: ['first-steps', 'five-speeds'] };
    legs.update(body, 'scout');
    expect(body.stamina).toBe(TIRED);
    // It comes back as it does, and isn't taken a second time.
    body.stamina = 0.8;
    legs.update(body, 'march');
    expect([body.stamina, asked.length]).toEqual([0.8, 2]);
  });

  it('a hop counts that takes her onto the raised soil or right over it, and none that never came near', () => {
    const { at: top, height, wide } = soilTop(), hop = (over: number, lands: number): number => {
      const w = school(), p = begin(w);
      p.put(rootFoot().at, rootFoot().height);
      w.run(0.3);
      p.put(world(top.wx + over, top.wz), height + 0.6, 'air');
      w.run(0.2);
      p.put(world(top.wx + lands, top.wz), height - 0.31);
      w.run(0.3);
      return p.finished('little-hop').length;
    };
    expect([hop(0, wide + 2), hop(wide + 2, wide + 2), hop(0, wide + 5)]).toEqual([1, 0, 0]);
  });

  it('call for help is done when somebody has come, and also when nobody can', () => {
    for (const comes of [true, false]) {
      const w = school(), p = begin(w);
      for (const id of LESSONS.slice(0, LESSONS.indexOf('never-alone'))) does(w, p, id);
      if (comes) p.say({ kind: 'walks', nest: SCHOOL });
      p.say({ kind: 'call', at: { x: at(p)[0], y: at(p)[1], z: at(p)[2] }, about: '' });
      w.run(0.5);
      const answer = (state: string, there: number): void => { p.say({ kind: 'answer', to: p.own.life.name, now: { state, coming: 2, there, seconds: 3 } }); w.run(0.3); };
      if (comes) {
        expect(p.finished('never-alone')).toHaveLength(0);
        answer('coming', 0);
        expect(p.finished('never-alone')).toHaveLength(0);
        answer('there', 1);
      }
      expect(p.finished('never-alone')).toHaveLength(1);
    }
  });
});

describe('in there', () => {
  it('nobody dies or goes hungry, however long she stays, and she grows up to a Juvenile and no further', () => {
    const w = school(), p = begin(w), { life } = p.own;
    life.health = 0;
    w.run(1);
    expect([p.own.life.health > 0, p.own.profile.tally.deaths]).toEqual([true, 0]);
    Object.assign(p.own.life, { food: 0, water: 0 });
    w.run(1);
    expect([p.own.life.food, p.own.life.water].every((v) => v >= 0.44)).toBe(true);
    p.own.life.growth = GROWN - 0.0002;
    for (let i = 0; i < 30; i += 1) { Object.assign(p.own.life, { food: 1, water: 1, health: 1 }); w.run(60); }
    expect(p.own.life.growth).toBeCloseTo(GROWN, 2);
    expect(stageOf(p.own.life.growth).id).toBe('juvenile');
    expect(p.own.life.health).toBe(1);
  }, 60_000);

  it('whoever will let one ant hurt another has to ask, and the answer is no', () => {
    const inside = { school: NEW_SCHOOLING }, visitor: { school: Schooling } = { school: { ...BEFORE, state: 'in' } }, outside = { school: BEFORE };
    expect([mayHurt(null, inside), mayHurt(outside, inside), mayHurt(visitor, inside), mayHurt(inside, outside), mayHurt(null, visitor)]).toEqual([false, false, false, false, false]);
    expect([mayHurt(null, outside), mayHurt(outside, outside)]).toEqual([true, true]);
    const life = newLife('a1', 'worker');
    Object.assign(life, { health: 0, food: 0.1, water: 0.9 });
    protect(life);
    expect([life.health > 0, life.food >= 0.45, life.water]).toEqual([true, true, 0.9]);
  });

  it('the store and the spring never run dry, and the seeds come back to where they lay', () => {
    const w = school({}, { alone: false }), all = Array.from({ length: 4 }, (_, i) => begin(w, `p-ant-${i}`)), [p] = all, stock = (w.host as unknown as { keeper: { stock: { left(name: string, ms: number): number } } }).keeper.stock;
    const full = [SCHOOL, SPRING].map((name) => stock.left(name, 0));
    for (let i = 0; i < 40; i += 1) {
      for (const a of all) { Object.assign(a.own.life, { food: 0.5, water: 0.5 }); goTo(a, 'food'); a.ask({ ask: 'eat', from: SCHOOL }); goTo(a, 'spring'); a.ask({ ask: 'drink', from: SPRING }); }
      w.run(0.7);
    }
    expect(p.own.life.food).toBeGreaterThan(0.5);
    expect([SCHOOL, SPRING].map((name) => stock.left(name, 60_000))).toEqual(full);
    const things = (w.host as unknown as { moved: Map<string, { at?: number[]; in?: string; by?: unknown }> }).moved, lies = (): boolean[] => looseSeeds().map(({ name, at: [x, , z] }) => { const t = things.get(name); return t?.at !== undefined && t.in === undefined && Math.hypot(t.at[0] - x, t.at[2] - z) < 8; });
    w.run(1);
    expect(lies().every((v) => v)).toBe(true);
    // All of them go into the store, and one is left lying in the nursery.
    looseSeeds().forEach((seed, i) => all[i % 4].fetch(seed.name, seed.at, i === 0 ? null : SCHOOL));
    expect(lies().some((v) => v)).toBe(false);
    w.run(25);
    expect(lies()).toEqual(looseSeeds().map((_, i) => i !== 0));
    w.run(25);
    expect(lies().every((v) => v)).toBe(true);
  }, 60_000);

  it('others are seen in there and nobody over it, and it counts in no region', async () => {
    const room = new Room({ bornAs: 0 }), a = room.phone('p-anna', { settings: { requireTutorial: 1 } }), b = room.phone('p-ben');
    await room.run(1500);
    expect([a.link.profile, b.link.profile].map(isIn)).toEqual([true, true]);
    a.link.requestSettings({ ...OUTSIDE });
    await room.run(500);
    const c = room.phone('p-cleo');
    await room.run(500);
    expect(isIn(c.link.profile)).toBe(false);
    // Right over the two of them.
    const { members } = room.host as unknown as { members: Map<string, { pose: { x: number; z: number }; footing: { x: number; z: number } }> }, her = members.get('p-cleo')!, there = members.get('p-anna')!.pose;
    for (const pose of [her.pose, her.footing]) Object.assign(pose, { x: there.x, z: there.z });
    c.body!.at = world(there.x / STEPS_PER_CM, there.z / STEPS_PER_CM);
    await room.run(2500);
    expect([a.sees(b) !== undefined, b.sees(a) !== undefined, a.sees(c), c.sees(a), c.sees(b)]).toEqual([true, true, undefined, undefined, undefined]);
    // They are all in the room, and only one of them is anywhere on the island.
    expect(c.link.status.players).toBe(3);
    const host = room.host as unknown as { regions: Record<string, number>; countRegions(nowMs: number): void };
    host.countRegions(room.t + 60_000);
    expect(Object.values(host.regions).reduce((n, v) => n + v, 0)).toBe(1);
    expect(a.link.profile.regions).toEqual([]);
  }, 60_000);
});

describe('going out', () => {
  it('is for whoever has learned it all: at the nest she picked, a Juvenile with full bars, and that once', () => {
    for (const kind of ANT_KIND_IDS) {
      const w = school(), p = begin(w, 'p-anna', kind, 'n:41');
      p.ask({ ask: 'school', way: 'done' });
      w.run(0.5);
      expect([isIn(p.own.profile), p.no]).toEqual([true, ['There’s still something to learn first']]);
      learn(w, p);
      const had = learned(p);
      // She may stay as long as she likes.
      w.run(20);
      expect(isIn(p.own.profile)).toBe(true);
      p.ask({ ask: 'school', way: 'done' });
      w.run(0.5);
      expect(p.profile.school).toEqual({ state: 'out', how: 'done', paid: true });
      expect(isAt(p, 'n:41')).toBe(true);
      expect(stageOf(p.own.life.growth).id).toBe('juvenile');
      expect(growthDue(p.own.life)).toBe(0);
      expect(p.own.life).toMatchObject({ health: 1, food: 1, water: 1, stamina: 1 });
      // Becoming a Juvenile teaches her as much as it does out there.
      expect(learned(p)).toBe(had + 60);
      expect(open(p)).toEqual(FIRST.filter((id) => id !== 'above-the-grass' || siteOf('n:41')!.landmark !== null));
      // Asked again nothing happens.
      const was = JSON.stringify(p.own.life);
      p.ask({ ask: 'school', way: 'done' });
      p.ask({ ask: 'school', way: 'skip' });
      expect(JSON.stringify(p.own.life)).toBe(was);
    }
  });

  it('before that is refused as the game is, and with it allowed she goes as the hatchling she is, with nothing for it', () => {
    const strict = school(), a = begin(strict);
    a.ask({ ask: 'school', way: 'skip' });
    strict.run(0.5);
    expect([isIn(a.own.profile), a.no]).toEqual([true, ['There’s still something to learn first']]);
    const free = school({ allowSkipping: 1 }), b = begin(free, 'p-ben', 'flyer', 'n:41');
    does(free, b, 'first-steps');
    b.ask({ ask: 'school', way: 'skip' });
    free.run(0.5);
    expect(b.profile.school).toEqual({ state: 'out', how: 'skipped', paid: false });
    expect(isAt(b, 'n:41')).toBe(true);
    expect([b.own.life.growth < 0.01, learned(b)]).toEqual([true, 10]);
    // The lesson she was at stays behind, and the one she did is hers.
    expect(b.own.profile.quests.filter((q) => q.nest === SCHOOL).map((q) => [q.id, q.status])).toEqual([['first-steps', 'done']]);
    // What she hasn't learned about food and water she finds out in her own nest.
    expect(open(b)).toEqual(AT_HOME);
    const some = school({ allowSkipping: 1 }), c = begin(some);
    for (const id of LESSONS.slice(0, LESSONS.indexOf('first-drink'))) does(some, c, id);
    c.ask({ ask: 'school', way: 'skip' });
    some.run(0.5);
    expect(open(c)).toEqual(['home-water']);
  });

  it('can be together: several to the same nest, whoever lives where, each in a place of her own', () => {
    const w = school({}, { alone: false }), a = begin(w, 'p-anna', 'worker', 'n:41'), b = begin(w, 'p-ben', 'soldier'), host = w.host as unknown as { goOut(them: readonly unknown[], nowMs: number): void };
    for (const p of [a, b]) learn(w, p);
    host.goOut([a.own, b.own], w.t);
    w.run(0.5);
    expect([a, b].map((p) => [isAt(p, 'n:41'), isIn(p.own.profile)])).toEqual([[true, false], [true, false]]);
    expect(Math.hypot(at(a)[0] - at(b)[0], at(a)[2] - at(b)[2])).toBeGreaterThan(0.3);
    expect(b.own.life.home).toBe('n:0');
  });
});

describe('what she collects in there', () => {
  const picks = (p: Player, n: number): void => { const { name, at: [x, y, z] } = looseSeeds()[n]; p.put(world(x / STEPS_PER_CM, z / STEPS_PER_CM), y / STEPS_PER_CM); p.ask({ ask: 'bag', does: 'in', thing: name, mg: 2.5, look: 3 }); };
  const names = (p: Player): string[] => (p.own.life.bag ?? []).map(({ name }) => name);

  it('is hers and no longer the seed that lay there, which is soon back for the next one', () => {
    const w = school(), a = begin(w), b = begin(w, 'p-ben01');
    const things = (w.host as unknown as { moved: Map<string, { at?: number[]; off?: true }> }).moved;
    w.run(1);
    picks(a, 0);
    picks(b, 0);
    w.run(1);
    expect([names(a).length, names(b).length]).toEqual([1, 0]);
    expect(looseSeeds().some(({ name }) => names(a).includes(name))).toBe(false);
    w.run(22);
    expect(things.get(looseSeeds()[0].name)?.at).toBeDefined();
    picks(b, 0);
    picks(a, 0);
    w.run(1);
    expect([names(a).length, names(b).length]).toEqual([1, 1]);
    expect(names(a)[0]).not.toBe(names(b)[0]);
  });

  it('she still has when she comes out, after a break as well, and can put into the store of her own nest', () => {
    const w = school(), p = begin(w);
    learn(w, p);
    picks(p, 8);
    picks(p, 9);
    w.run(1);
    const had = names(p);
    expect(had).toHaveLength(2);
    p.ask({ ask: 'school', way: 'done' });
    w.run(1);
    w.restart(w.save());
    expect([isIn(p.own.profile), names(p)]).toEqual([false, had]);
    // The food store in there is out of reach now, and at home it is hers to use.
    p.ask({ ask: 'bag', does: 'gives', names: had, with: SCHOOL });
    expect(names(p)).toEqual(had);
    p.put(siteOf(p.own.life.home!)!.at, 0);
    p.ask({ ask: 'bag', does: 'gives', names: [had[0]], with: p.own.life.home! });
    expect(names(p)).toEqual([had[1]]);
  });

  it('that is no food nobody keeps for her in there', () => {
    const w = school(), p = begin(w);
    p.own.life.bag = [{ name: '1.10.10.1', mg: 1, look: 2 }];
    goTo(p, 'food');
    p.ask({ ask: 'bag', does: 'gives', names: ['1.10.10.1'], with: SCHOOL });
    expect([names(p), p.no]).toEqual([['1.10.10.1'], [expect.stringMatching(/Only food/)]]);
  });
});

describe('coming back for a visit', () => {
  const grown = (): { w: Talk; p: Player; stood: readonly [number, number, number] } => {
    const w = new Talk({ bornAs: 0.7 }), p = w.join('p-anna'), top = siteOf('n:0')!.landmark!;
    Object.assign(p.own.life, { level: 9, xp: 12 });
    p.put(top.at, top.height);
    p.own.pose.turn = 123_456;
    w.run(1);
    return { w, p, stood: at(p) };
  };

  it('pays nothing a second time, leaves all she has and is at alone, and takes her back to where she stood', () => {
    const { w, p, stood } = grown(), before = JSON.parse(JSON.stringify(p.own.profile)) as { quests: unknown }, had = learned(p), { growth } = p.own.life;
    p.ask({ ask: 'school', way: 'visit' });
    w.run(0.5);
    expect([isIn(p.profile), isAt(p, SCHOOL), open(p)]).toEqual([true, true, ['first-steps']]);
    learn(w, p);
    expect(p.finished('stock-the-nursery')).toEqual([{ what: 'finished', who: p.own.life.name, quest: 'stock-the-nursery', xp: 0 }]);
    // The first taste of honeydew and spring water she would have had anywhere.
    expect(learned(p)).toBe(had + 2 * 35);
    expect(p.own.life.growth).toBeCloseTo(growth, 2);
    p.ask({ ask: 'school', way: 'done' });
    w.run(0.5);
    at(p).forEach((v, i) => expect(v).toBeCloseTo(stood[i], 2));
    expect(p.own.pose.turn).toBe(123_456);
    expect(p.own.profile.quests).toEqual(before.quests);
    expect([p.own.profile.visit, p.profile.school]).toEqual([undefined, { ...LEFT_OUT }]);
  });

  it('can be broken off whenever she likes, also where nobody may skip, and after the host was started anew', () => {
    const { w, p, stood } = grown();
    p.ask({ ask: 'school', way: 'visit' });
    w.run(0.5);
    w.restart(w.save());
    goTo(p, 'queen');
    expect([isIn(p.profile), open(p)]).toEqual([true, ['first-steps']]);
    p.ask({ ask: 'school', way: 'skip' });
    w.run(0.5);
    at(p).forEach((v, i) => expect(v).toBeCloseTo(stood[i], 2));
    // Up on her nest's landmark she is outside.
    expect(open(p)).toEqual([...AT_HOME, 'morning-dew', 'wild-sweetness', 'lay-of-the-land']);
  });

  it('has to wait while she is in the air, has something in her jaws or was in a fight a moment ago', () => {
    const { w, p } = grown(), tries = (): string | undefined => { p.no.length = 0; p.ask({ ask: 'school', way: 'visit' }); return p.no[0]; }, m = p.own as unknown as { foughtAt: number; holding: string | null };
    p.put(siteOf('n:0')!.landmark!.at, 300, 'air');
    expect(tries()).toMatch(/Stand on something/);
    p.put(siteOf('n:0')!.landmark!.at, 240);
    m.holding = 'x';
    expect(tries()).toMatch(/Put down/);
    m.holding = null;
    m.foughtAt = w.t - 5_000;
    expect(tries()).toMatch(/fight/);
    expect(isIn(p.own.profile)).toBe(false);
    m.foughtAt = w.t - 31_000;
    expect(tries()).toBeUndefined();
    expect(isIn(p.own.profile)).toBe(true);
  });
});

describe('what is written down', () => {
  it('of somebody from before there was one says that it is behind her, and nothing else about her changes', () => {
    const w = school(), p = begin(w, 'p-anna'), saved = w.save(), [her] = saved.people;
    const old = her.profile as unknown as { school?: unknown; quests: unknown[] };
    delete old.school;
    old.quests = [{ id: 'first-drink', revision: 1, nest: 'n:0', done: 1, status: 'done', counted: [] }, { id: 'home-to-sleep', revision: 1, nest: 'n:0', done: 0, status: 'open', counted: [] }];
    Object.assign(her.life as object, { level: 4, xp: 9, growth: 0.4 });
    w.restart(saved);
    expect(p.profile.school).toEqual(BEFORE);
    expect(p.own.life).toMatchObject({ level: 4, xp: 9, growth: 0.4 });
    // Dew she has found already.
    expect(open(p)).toEqual(['home-to-sleep', 'wild-sweetness', 'above-the-grass']);
  });

  it('is read strictly', () => {
    const all: Schooling[] = [NEW_SCHOOLING, BEFORE, LEFT_OUT, { state: 'in', how: 'done', paid: true, back: [1, 2, 3, 4] }];
    for (const s of all) expect(readSchooling(JSON.parse(JSON.stringify(s)))).toEqual(s);
    for (const no of [null, 5, {}, { state: 'in' }, { state: 'up', how: null, paid: false }, { state: 'out', how: null, paid: false }, { state: 'out', how: 'done', paid: 'yes' }]) expect(readSchooling(no)).toBeNull();
    // A place to go back to is only for whoever is in there, and only if it is one.
    expect(readSchooling({ state: 'out', how: 'done', paid: true, back: [1, 2, 3, 4] })).not.toHaveProperty('back');
    expect(readSchooling({ state: 'in', how: 'done', paid: true, back: [1, 2, 'x', 4] })).not.toHaveProperty('back');
    expect(readProfile({ school: { state: 'nonsense' } }).school).toEqual(BEFORE);
    expect(readProfile(JSON.parse(JSON.stringify(newProfile()))).school).toEqual(NEW_SCHOOLING);
  });

  it('has a place for resting burrows, which nothing uses yet', () => {
    expect(['r:1', 'r:204', 'r:0', 'r:01', 'r:', 'n:1', 'r:1.2', 7].map(isBurrow)).toEqual([true, true, false, false, false, false, false, false]);
    expect([sortOf('r:12'), sortOf(SCHOOL), sortOf('r:x')]).toEqual(['burrow', 'nest', null]);
    const rested = { burrow: 'r:3', since: 1_790_000_000_000, quests: 5 };
    expect(readRested({ ...rested, more: 1 })).toEqual(rested);
    for (const no of [null, {}, { ...rested, burrow: 'n:0' }, { ...rested, since: -1 }, { ...rested, since: NaN }, { ...rested, quests: 1.5 }, { ...rested, quests: 1e6 }]) expect(readRested(no)).toBeNull();
    const w = school(), p = begin(w), saved = w.save();
    Object.assign(saved.people[0].life as object, { rested });
    w.restart(saved);
    expect((p.own.life as { rested?: unknown }).rested).toEqual(rested);
    Object.assign(saved.people[0].life as object, { rested: { ...rested, quests: 'x' } });
    w.restart(saved);
    expect(p.own.life).not.toHaveProperty('rested');
  });
});

it('the things to learn on are all where the lessons look for them', () => {
  const { soil: [clod], husks: [husk], top } = schoolPlan(), { wx, wz } = SCHOOL_SITE.at;
  expect(Math.hypot(soilTop().at.wx - wx - clod.x, soilTop().at.wz - wz - clod.z)).toBeLessThan(0.01);
  expect(Math.hypot(huskSpot().at.wx - wx - husk.x, huskSpot().at.wz - wz - husk.z)).toBeLessThan(0.01);
  expect(Math.hypot(SCHOOL_SITE.landmark!.at.wx - wx - top.x, SCHOOL_SITE.landmark!.at.wz - wz - top.z)).toBeLessThan(0.01);
});

