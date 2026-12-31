/**
 * The lessons for what used to be only shown (Joshua, 2026-12-29: “All of them for a beginner”): three more in the tutorial anthill, and seven for the first time she meets something out in the world. Each comes when it should, counts
 * what she does, is never taught where it can't be done, and sends nobody from an old save back to anything.
 */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { looseShelf } from '../../src/game/app/shelf';
import { Pins } from '../../src/game/controls/pins';
import type { Standing } from '../../src/game/guide/aims';
import { Near } from '../../src/game/guide/Near';
import { Firsts, type Around } from '../../src/game/lessons/Firsts';
import { LESSONS, type Doing } from '../../src/game/lessons/list';
import type { Ask } from '../../src/game/life/happenings';
import { readAsk } from '../../src/game/life/happenings';
import { pointsLeft, xpFor } from '../../src/game/life/life';
import { HOME } from '../../src/game/nest/site';
import { journalOf } from '../../src/game/quest/journal';
import { newProfile, type Profile } from '../../src/game/quest/profile';
import { hasCome, learns, LESSON_QUESTS, lessonNow, NEAR, QUESTS, questOf, stillToLearn, TOLD, WORLD_QUESTS, type Meets } from '../../src/game/quest/quests';
import { hasBoards } from '../../src/game/quest/rounds';
import type { QuestRow } from '../../src/game/quest/view';
import { BEFORE, isIn, LEFT_OUT, SCHOOL } from '../../src/game/school/contract';
import { roomIn } from '../../src/game/school/place';
import type { WorldSettings } from '../../src/game/settings';
import { Talk, type Player } from './questRig';

const IN_SCHOOL = ['feel-your-way', 'grown-stronger', 'where-you-wake'], OUTSIDE = ['know-your-way', 'scent-roads', 'speak-up', 'many-jaws', 'know-when-to-run', 'gentle-ways', 'how-to-tame', 'silk-ahead'], ALL = [...IN_SCHOOL, ...OUTSIDE];
/** Those about wild animals. */
const WILD = ['know-when-to-run', 'gentle-ways', 'how-to-tame', 'silk-ahead'];

const school = (settings: Partial<WorldSettings> = {}): Talk => new Talk({}, settings);
const goTo = (p: Player, room: Parameters<typeof roomIn>[0]): void => { const { at, height } = roomIn(room); p.put(at, height + 0.05); };
const begin = (w: Talk): Player => { const p = w.join('p-anna'); if (isIn(p.own.profile)) goTo(p, 'queen'); return p; };
const state = (p: Player, id: string) => (p.own.profile.visit ?? p.own.profile.quests).find((q) => q.id === id);
const open = (p: Player): string[] => p.own.profile.quests.filter((q) => q.status === 'open').map((q) => q.id);
const learned = ({ own: { life } }: Player): number => life.xp + Array.from({ length: life.level - 1 }, (_, i) => xpFor(i + 1)).reduce((a, b) => a + b, 0);
/** All the lessons before this one are behind her, as a save would have it. */
function upTo(w: Talk, p: Player, id: string): void {
  const saved = w.save(), before = LESSON_QUESTS.slice(0, LESSON_QUESTS.findIndex((q) => q.id === id));
  (saved.people[0].profile as unknown as { quests: unknown[] }).quests = before.map((q) => ({ id: q.id, revision: 1, nest: SCHOOL, done: q.goal.count, status: 'done', counted: [] }));
  delete (saved.people[0].profile as unknown as { skips?: unknown }).skips;
  delete (saved.people[0].profile as unknown as { forward?: unknown }).forward;
  w.restart(saved);
  goTo(p, 'queen');
  w.run(0.5);
}

describe('the ten lessons', () => {
  it('are each a short task worth 10 XP in the Queen’s words, three of them in the tutorial anthill and all of them out in the world for whoever is there without them', () => {
    for (const id of ALL) {
      const quest = questOf(id)!;
      expect([id, quest.xp, quest.goal.count <= (id === 'how-to-tame' ? 4 : 2), quest.why.length <= 105, quest.task.length < 40, quest.meets !== undefined], id).toEqual([id, 10, true, true, true, true]);
    }
    expect(LESSON_QUESTS.filter((q) => q.meets !== undefined).map((q) => [q.id, q.late])).toEqual(IN_SCHOOL.map((id) => [id, true]));
    expect(WORLD_QUESTS.filter((q) => q.meets !== undefined).map((q) => q.id).sort()).toEqual([...ALL].sort());
    expect(WORLD_QUESTS.filter((q) => q.wild === true).map((q) => q.id)).toEqual(WILD);
    // Each has a line that says what to press.
    for (const id of ALL) expect(LESSONS.some((l) => l.quest === id), id).toBe(true);
  });

  it('ask for small things, and a phone can only say those that nobody else could know of', () => {
    for (const what of TOLD) expect(readAsk({ ask: 'did', what })).toEqual({ ask: 'did', what });
    for (const what of ['spend', 'follow', 'carry', 'passive', '', 7, undefined]) expect(readAsk({ ask: 'did', what })).toBeNull();
  });
});

describe('in the tutorial anthill', () => {
  it('Feel Your Way is done by lowering her feelers, whenever she does it', () => {
    const w = school(), p = begin(w);
    expect(learns(p.own.profile, 'sense')).toBe(true);
    p.ask({ ask: 'did', what: 'sense' });
    w.run(0.5);
    expect([p.finished('feel-your-way').length, learns(p.own.profile, 'sense'), lessonNow(p.own.profile)?.id]).toEqual([1, false, 'first-steps']);
    // And once is enough.
    p.ask({ ask: 'did', what: 'sense' });
    w.run(0.5);
    expect([p.finished('feel-your-way').length, state(p, 'feel-your-way')?.done]).toEqual([1, 1]);
  });

  it('Stronger Every Level waits for its turn: until then no point can be spent in there, and then spending one is the lesson', () => {
    const w = school(), p = begin(w);
    p.own.life.level = 2;
    expect([pointsLeft(p.own.life), hasCome(p.own.profile, 'spend')]).toEqual([1, false]);
    p.ask({ ask: 'spend', on: { health: 1 } });
    w.run(0.5);
    expect([p.own.life.points, p.no]).toEqual([{}, ['The Queen will tell you about your points a little later']]);
    upTo(w, p, 'grown-stronger');
    p.own.life.level = 2;
    expect([lessonNow(p.own.profile)?.id, hasCome(p.own.profile, 'spend')]).toEqual(['grown-stronger', true]);
    p.ask({ ask: 'spend', on: { bite: 1 } });
    w.run(0.5);
    expect([p.own.life.points, p.finished('grown-stronger').length, lessonNow(p.own.profile)?.id]).toEqual([{ bite: 1 }, 1, 'where-you-wake']);
  });

  it('Stronger Every Level holds nobody up who has no point to spend: she has spent them, and knows how', () => {
    const w = school(), p = begin(w);
    upTo(w, p, 'grown-stronger');
    expect([pointsLeft(p.own.life), p.finished('grown-stronger').length, lessonNow(p.own.profile)?.id]).toEqual([0, 1, 'where-you-wake']);
  });

  it('If the Worst Happens is told where she would wake, in the nursery: it counts once it is her lesson, and never by the way', () => {
    const w = school(), p = begin(w);
    // On her way through with a seed in her jaws nothing comes forward, and she has been told nothing.
    (p.own as unknown as { holding: string | null }).holding = '1.0.0.1';
    goTo(p, 'nursery');
    w.run(1);
    expect([p.finished('where-you-wake').length, lessonNow(p.own.profile)?.id]).toEqual([0, 'first-steps']);
    (p.own as unknown as { holding: string | null }).holding = null;
    upTo(w, p, 'where-you-wake');
    expect([lessonNow(p.own.profile)?.id, journalOf(p.own.profile, 'n:0').quests.find((q) => q.now)?.seeks]).toEqual(['where-you-wake', expect.objectContaining({ sort: 'place', what: 'Nursery' })]);
    goTo(p, 'nursery');
    w.run(1);
    expect([p.finished('where-you-wake').length, lessonNow(p.own.profile)?.id]).toEqual([1, 'sound-asleep']);
    // Whoever wanders into the nursery early has it there and then, before she is asked to sleep.
    const early = school(), q = begin(early);
    goTo(q, 'nursery');
    early.run(1);
    expect([q.finished('where-you-wake').length, q.finished('sound-asleep').length, lessonNow(q.own.profile)?.id]).toEqual([1, 0, 'sound-asleep']);
  });

  it('nobody from a save in the middle of it is sent back: what stands before where she was is never asked in there, and is hers outside', () => {
    const w = school(), p = begin(w);
    upTo(w, p, 'up-the-root');
    const saved = w.save();
    // As a save from before there were any of them: nothing is known of the one that stands before her place.
    (saved.people[0].profile as unknown as { quests: { id: string }[] }).quests = (saved.people[0].profile as unknown as { quests: { id: string }[] }).quests.filter(({ id }) => id !== 'feel-your-way');
    (saved.people[0].profile as unknown as { quests: unknown[] }).quests.push({ id: 'up-the-root', revision: 1, nest: SCHOOL, done: 0, status: 'open', counted: [] });
    delete (saved.people[0].profile as unknown as { skips?: unknown }).skips;
    w.restart(saved);
    w.run(0.5);
    expect([lessonNow(p.own.profile)?.id, p.own.profile.skips]).toEqual(['up-the-root', ['feel-your-way']]);
    p.ask({ ask: 'did', what: 'sense' });
    w.run(0.5);
    expect(p.finished('feel-your-way')).toHaveLength(0);
    // The two that stand after it come in their turn.
    expect(LESSON_QUESTS.filter(({ id }) => !p.own.profile.skips!.includes(id) && state(p, id)?.status !== 'done').map((q) => q.id)).toEqual(expect.arrayContaining(['grown-stronger', 'where-you-wake']));
  });
});

describe('out in the world', () => {
  /** She has stepped out of her nest: what the world asks is hers from then on. */
  const out = (options: ConstructorParameters<typeof Talk>[0] = {}): { w: Talk; p: Player } => {
    const w = new Talk(options), p = w.join('p-anna');
    p.put(world(HOME.wx + 70, HOME.wz));
    w.run(0.5);
    return { w, p };
  };

  it('whoever is past the tutorial anthill has them from the start, keeps all she had, and is never back in there', () => {
    for (const how of [BEFORE, LEFT_OUT, { state: 'out', how: 'done', paid: true }] as const) {
      const w = new Talk(), p = w.join('p-anna'), saved = w.save(), [her] = saved.people;
      Object.assign(her.life as object, { level: 7, xp: 33, growth: 1 });
      (her as { profile: unknown }).profile = { ...newProfile(), school: how, quests: [{ id: 'morning-dew', revision: 1, nest: 'n:0', done: 1, status: 'done', counted: [] }], tally: { ...newProfile().tally, quests: 1, walked: 900 } };
      w.restart(saved);
      w.run(0.5);
      expect(p.own.life).toMatchObject({ level: 7, xp: 33, growth: 1 });
      expect([p.own.profile.school, p.own.profile.tally.walked, state(p, 'morning-dew')?.status]).toEqual([how, 900, 'done']);
      expect(open(p)).toEqual(expect.arrayContaining(ALL.filter((id) => id !== 'know-your-way' && id !== 'scent-roads')));
      for (const id of ALL) expect(state(p, id)?.nest ?? 'n:0', id).toBe('n:0');
    }
  });

  it('whoever learned one in the tutorial anthill isn’t asked again outside', () => {
    const w = school(), p = begin(w);
    p.ask({ ask: 'did', what: 'sense' });
    w.run(0.5);
    for (const q of LESSON_QUESTS) {
      const has = state(p, q.id);
      if (has === undefined) (p.own.profile.quests as unknown[]).push({ id: q.id, revision: 1, nest: SCHOOL, done: q.goal.count, status: 'done', counted: [] });
      else has.status = 'done';
    }
    p.ask({ ask: 'school', way: 'done' });
    w.run(1);
    expect([isIn(p.own.profile), p.own.profile.quests.filter((q) => IN_SCHOOL.includes(q.id)).map((q) => [q.id, q.nest, q.status])]).toEqual([false, expect.arrayContaining(IN_SCHOOL.map((id) => [id, SCHOOL, 'done']))]);
    expect(open(p).filter((id) => IN_SCHOOL.includes(id))).toEqual([]);
  });

  it('count each small thing once, whenever she does it, and pay 10 XP', () => {
    const { w, p } = out(), before = learned(p);
    for (const [id, deeds] of [['feel-your-way', ['sense']], ['know-when-to-run', ['heed']], ['gentle-ways', ['tend']], ['silk-ahead', ['web']]] as const) {
      for (const what of deeds) p.ask({ ask: 'did', what });
      w.run(0.3);
      expect(p.finished(id), id).toHaveLength(1);
    }
    expect(learned(p)).toBe(before + 40);
    // Twice the same is once.
    for (let i = 0; i < 2; i += 1) p.ask({ ask: 'did', what: 'mark' });
    w.run(0.3);
    expect(open(p)).not.toContain('know-your-way');
  });

  it('Know Your Way comes after the climb, and takes a waypoint and somebody tracked', () => {
    const { w, p } = out();
    (p.own.profile.quests.find((q) => q.id === 'above-the-grass') as { status: string }).status = 'done';
    w.restart(w.save());
    w.run(0.5);
    expect(open(p)).toContain('know-your-way');
    for (const what of ['mark', 'mark', 'track'] as const) {
      expect(p.finished('know-your-way')).toHaveLength(0);
      p.ask({ ask: 'did', what });
      w.run(0.3);
    }
    expect([p.finished('know-your-way').length, state(p, 'know-your-way')?.counted]).toEqual([1, ['mark', 'track']]);
  });

  it('Stronger Every Level is the first point she spends, and If the Worst Happens is coming home once she has been badly hurt', () => {
    const { w, p } = out();
    p.own.life.level = 3;
    p.ask({ ask: 'spend', on: { stamina: 1 } });
    w.run(0.3);
    expect(p.finished('grown-stronger')).toHaveLength(1);
    // At home and well, nothing has been said to her yet.
    p.put(HOME);
    w.run(2);
    expect(p.finished('where-you-wake')).toHaveLength(0);
    p.put(world(HOME.wx + 300, HOME.wz));
    p.own.life.health = NEAR.hurt - 0.1;
    w.run(1);
    expect(p.finished('where-you-wake')).toHaveLength(0);
    p.put(HOME);
    w.run(1);
    expect(p.finished('where-you-wake')).toHaveLength(1);
  });

  it('whoever dies before she was told what that costs knows it now: the lesson is gone, and waking up at home pays nothing', () => {
    const { w, p } = out();
    expect(open(p)).toContain('where-you-wake');
    p.own.life.health = 0;
    w.run(8);
    expect([p.own.profile.tally.deaths, p.own.life.health > 0, open(p).includes('where-you-wake'), p.finished('where-you-wake').length]).toEqual([1, true, false, 0]);
    p.put(HOME);
    w.run(2);
    expect([state(p, 'where-you-wake'), p.finished('where-you-wake').length]).toEqual([undefined, 0]);
    // The others are as they were.
    expect(open(p)).toEqual(expect.arrayContaining(['feel-your-way', 'speak-up', 'silk-ahead']));
  });

  it('whoever has died or travelled before knows what those two would tell her, and isn’t asked', () => {
    const w = new Talk(), p = w.join('p-anna'), saved = w.save(), [her] = saved.people;
    (her as { profile: unknown }).profile = { ...newProfile(), school: BEFORE, quests: ['above-the-grass', 'lay-of-the-land'].map((id) => ({ id, revision: 1, nest: 'n:0', done: 4, status: 'done', counted: [] })), tally: { ...newProfile().tally, deaths: 2, journeys: 1 } };
    w.restart(saved);
    w.run(0.5);
    expect(open(p).filter((id) => id === 'where-you-wake' || id === 'scent-roads')).toEqual([]);
    expect(open(p)).toEqual(expect.arrayContaining(['feel-your-way', 'know-your-way', 'speak-up']));
  });

  it('Roads of Scent comes after she has explored, and looking where she could go is enough', () => {
    const w = new Talk(), p = w.join('p-anna'), saved = w.save(), [her] = saved.people;
    (her as { profile: unknown }).profile = { ...newProfile(), school: BEFORE, quests: ['above-the-grass', 'lay-of-the-land'].map((id) => ({ id, revision: 1, nest: 'n:0', done: 4, status: 'done', counted: [] })) };
    w.restart(saved);
    w.run(0.5);
    expect(open(p)).toContain('scent-roads');
    p.ask({ ask: 'did', what: 'ways' });
    w.run(0.3);
    expect(p.finished('scent-roads')).toHaveLength(1);
  });

  it('Speak Up and Many Jaws are heard by the host itself: an order that somebody took, and nothing a phone could claim', () => {
    const { w, p } = out();
    // Nobody goes with her yet, and nobody is near: said to nobody it is nothing.
    p.say({ kind: 'order', command: { who: 'guardians', order: 'follow', far: 'normal' } });
    w.run(0.3);
    expect([state(p, 'speak-up')?.done, readAsk({ ask: 'did', what: 'follow' })]).toEqual([0, null]);
    // What the host does when somebody has heard her.
    const { quests } = w.host as unknown as { quests: { did(her: unknown, what: string): void } };
    for (const said of ['follow', 'follow', 'carry']) quests.did(p.own, said);
    expect([state(p, 'speak-up')?.done, p.finished('many-jaws').length]).toEqual([1, 1]);
    quests.did(p.own, 'passive');
    w.run(0.3);
    expect([p.finished('speak-up').length, state(p, 'speak-up')?.counted]).toEqual([1, ['follow', 'passive']]);
  });

  it('the three about wild animals are in a room as well, now that they live there too', () => {
    const { w, p } = out({ alone: false });
    expect(open(p).filter((id) => WILD.includes(id)).sort()).toEqual([...WILD].sort());
    expect(open(p)).toEqual(expect.arrayContaining(['feel-your-way', 'speak-up', 'many-jaws']));
    for (const what of ['heed', 'tend', 'web', 'likes'] as const) {
      expect(learns(p.own.profile, what)).toBe(true);
      p.ask({ ask: 'did', what });
    }
    // The rest of what How to Tame asks for the host sees for itself, and takes no phone's word for it.
    expect(readAsk({ ask: 'did', what: 'won' })).toBeNull();
    for (const what of ['knocked', 'fed', 'won']) (w.host as unknown as { quests: { did(her: unknown, what: string): void } }).quests.did(p.own, what);
    w.run(0.5);
    for (const id of WILD) expect(p.finished(id), id).toHaveLength(1);
    // And in a world of her own with its animals switched off.
    const quiet = new Talk({}, { requireTutorial: 0, prey: 0 } as Partial<WorldSettings>), q = quiet.join('p-ben');
    quiet.run(0.5);
    if (open(q).some((id) => WILD.includes(id))) expect((quiet.host as unknown as { settings: { prey?: number } }).settings.prey).not.toBe(0);
  });

  it('hold nothing up: the work that comes again is there with all of them still open', () => {
    const profile: Profile = { ...newProfile(), school: BEFORE, quests: [...ALL.map((id) => ({ id, revision: 1, nest: 'n:0', done: 0, status: 'open' as const, counted: [] })), ...['morning-dew', 'wild-sweetness', 'above-the-grass', 'lay-of-the-land'].map((id) => ({ id, revision: 1, nest: 'n:0', done: 9, status: 'done' as const, counted: [] }))] };
    expect([stillToLearn(profile, 'n:0'), hasBoards(profile, 'n:0')]).toEqual([0, true]);
  });
});

describe('on her screen', () => {
  const row = (id: string, first?: Meets, finished = false): QuestRow => ({ id, title: id, why: '', task: '', layer: 'personal', done: 0, of: 1, finished, intro: false, xp: 10, seeks: null, ...(finished ? {} : { early: true }), ...(first === undefined ? {} : { first }) });
  const put = (x: number): Standing => ({ at: world(x, 0), height: 0 });

  it('the journal says which of them wait for something she meets, and what of each she has done', () => {
    const profile: Profile = { ...newProfile(), school: BEFORE, quests: [...ALL, 'morning-dew'].map((id) => ({ id, revision: 1, nest: 'n:0', done: id === 'know-your-way' ? 1 : 0, status: 'open' as const, counted: id === 'know-your-way' ? ['track'] : [] })) };
    const rows = journalOf(profile, 'n:0').quests, of = (id: string): QuestRow => rows.find((q) => q.id === id)!;
    expect(ALL.map((id) => [id, of(id).first])).toEqual(ALL.map((id) => [id, questOf(id)!.meets === 'out' ? undefined : questOf(id)!.meets]));
    expect([of('know-your-way').had, of('morning-dew').had, of('morning-dew').first, of('where-you-wake').seeks]).toEqual([['track'], undefined, undefined, { sort: 'home', nest: 'n:0' }]);
    // In the tutorial anthill they are lessons like the others, in their turn.
    const inside: Profile = { ...newProfile(), quests: [{ id: 'grown-stronger', revision: 1, nest: SCHOOL, done: 0, status: 'open', counted: [] }] };
    expect(journalOf(inside, 'n:0').quests.map((q) => [q.id, q.first])).toEqual([['grown-stronger', undefined]]);
    expect(QUESTS.filter((q) => q.meets === 'out').map((q) => q.id)).toEqual(['feel-your-way', 'know-your-way']);
  });

  it('one of them stands there only while she is with what it is about, the Queen’s other quests go on meanwhile, and it steps back when that is gone', () => {
    const met = new Set<string>(), quests = [row('dew'), row('web', 'web'), row('points', 'points')];
    const near = new Near(({ id }) => (id === 'dew' ? put(0) : met.has(id) ? put(500) : null), () => true), pins = new Pins(looseShelf());
    const go = (x: number, seconds = 0.6, busy = false): string | undefined => { for (let t = 0; t < seconds; t += 0.1) pins.near = near.update(put(x), quests, pins.shown(quests), false, busy, 0.1); return pins.shown(quests)[0]?.id; };
    expect(go(500)).toBe('dew');
    met.add('web');
    // With her jaws full too, and with nothing of it in sight.
    expect(go(500, 0.6, true)).toBe('web');
    met.delete('web');
    expect([go(500, NEAR.after - 1), go(500, 2)]).toEqual(['web', 'dew']);
    // What is met in passing goes before the quest she stands at, and what is there all day waits until she is through with that.
    met.add('points');
    expect(go(0)).toBe('dew');
    met.add('web');
    expect(go(0)).toBe('web');
    met.delete('web');
    expect(go(300, NEAR.after + 1)).toBe('points');
    // And it goes before a lesson about something that is there all day, too: a hunter doesn't wait for her to spend a point.
    met.add('web');
    expect(go(300)).toBe('web');
    // Nor for her to have looked at a web.
    quests.push(row('hunter', 'hunter'));
    met.add('hunter');
    expect(go(300)).toBe('hunter');
  });

  it('with none of them met, and all else done, nothing of them is on her screen; and one she lets be makes way', () => {
    const met = new Set<string>(['allies']), quests = [row('dew', undefined, true), row('allies', 'allies'), row('web', 'web')];
    const near = new Near(({ id }) => (met.has(id) ? put(0) : null), () => true), pins = new Pins(looseShelf());
    const go = (seconds: number): string | undefined => { for (let t = 0; t < seconds; t += 0.5) pins.near = near.update(put(0), quests, pins.shown(quests), false, false, 0.5); return pins.shown(quests)[0]?.id; };
    expect(go(2)).toBe('allies');
    expect(go(NEAR.patience + 2)).toBeUndefined();
    expect(go(30)).toBeUndefined();
    met.add('web');
    expect(go(2)).toBe('web');
  });

  it('her phone says what she has just done, once, and only if a lesson would count it', () => {
    const asked: Ask[] = [], profile: Profile = { ...newProfile(), school: BEFORE, quests: ['feel-your-way', 'know-your-way', 'know-when-to-run'].map((id) => ({ id, revision: 1, nest: 'n:0', done: 0, status: 'open' as const, counted: [] })) };
    const link = { profile, ask: (a: Ask) => void asked.push(a) }, firsts = new Firsts(link);
    const meets = { heavy: false, allies: false, points: false, hurt: false, hunter: false, tameable: false, sleeper: false, ways: false, web: false }, does = { likes: false, sense: false, mark: 0, track: 0, tend: false, ways: false, web: false };
    const at = (change: { meets?: Partial<Around['meets']>; does?: Partial<Around['does']>; up?: boolean }, seconds = 0.1): void => firsts.update({ up: change.up ?? true, meets: { ...meets, ...change.meets }, does: { ...does, ...change.does } }, seconds);
    at({});
    expect([firsts.meets('out'), firsts.meets('web')]).toEqual([true, false]);
    at({ does: { sense: true } });
    at({ does: { sense: true } });
    at({ does: { mark: 1 } });
    // Nothing asks for these.
    at({ does: { tend: true, web: true, ways: true } });
    expect(asked).toEqual([{ ask: 'did', what: 'sense' }, { ask: 'did', what: 'mark' }]);
    // A hunter that was after her for a blink is none she got away from; one that has let her be is, if she is still on her feet.
    at({ meets: { hunter: true } }, 0.5);
    at({});
    at({ meets: { hunter: true } }, 1);
    at({ meets: { hunter: true } }, 1);
    expect(firsts.meets('hunter')).toBe(true);
    at({ up: false });
    at({ meets: { hunter: true } }, 2);
    at({});
    expect(asked.slice(2)).toEqual([{ ask: 'did', what: 'heed' }]);
    // In the tutorial anthill her feelers count from the first moment.
    expect([learns(newProfile(), 'sense'), learns(newProfile(), 'web'), learns({ ...newProfile(), school: BEFORE }, 'sense')]).toEqual([true, false, false]);
  });

  it('each has a line that says what to press now, and it is gone when that is done', () => {
    const doing = { quest: null, count: 0, finished: [], senses: false, wheel: false, lacks: false, points: 0, had: [], grabs: '', away: Infinity, carries: '' } as unknown as Doing, of = (id: string) => LESSONS.find((l) => l.id === id)!;
    const on = (id: string, now: Partial<Doing>): boolean => of(id).when({ ...doing, ...now }), over = (id: string, now: Partial<Doing>): boolean => of(id).done({ ...doing, ...now });
    expect([on('sense-now', {}), over('sense-now', { senses: true }), of('sense-now').shown]).toEqual([true, true, 'sense']);
    expect([on('points-spend', {}), on('points-spend', { points: 1 }), over('points-spend', { finished: ['grown-stronger'] }), of('points-spend').shown]).toEqual([false, true, true, 'menu']);
    expect([on('way-mark', {}), on('way-track', {}), on('way-mark', { had: ['mark'] }), on('way-track', { had: ['mark'] }), over('way-track', { had: ['mark', 'track'] })]).toEqual([true, false, false, true, true]);
    expect([on('speak-open', {}), on('speak-say', {}), on('speak-say', { wheel: true }), over('speak-open', { wheel: true })]).toEqual([true, false, true, true]);
    expect([on('jaws-grab', { grabs: 'twig' }), on('jaws-ask', {}), on('jaws-ask', { lacks: true }), of('jaws-ask').shown]).toEqual([true, false, true, 'ask']);
    // And in the tutorial anthill, whoever has run over the seed she was to pick up is told so.
    expect([on('seed-over', { leads: true, away: 0.2 }), on('seed-over', { leads: true, away: 0.2, grabs: 'seed' }), on('seed-over', { leads: true, away: 0.5 }), over('seed-over', { away: 1.5 }), of('seed-over').shown]).toEqual([true, false, false, true, 'paces']);
    // In a fight only what helps her now is said, and a web that holds her goes before all of it.
    for (const id of ['way-mark', 'speak-open', 'roads-open', 'jaws-closer', 'gentle-near', 'silk-look']) expect([on(id, {}), on(id, { foe: true })], id).toEqual([true, false]);
    expect(LESSONS.findIndex((l) => l.id === 'web')).toBeLessThan(LESSONS.findIndex((l) => l.id === 'way-mark'));
    for (const [id, quest] of [['run-now', 'know-when-to-run'], ['gentle-near', 'gentle-ways'], ['silk-look', 'silk-ahead'], ['roads-open', 'scent-roads']] as const) expect([on(id, {}), over(id, {}), over(id, { finished: [quest] })], id).toEqual([true, false, true]);
  });
});
