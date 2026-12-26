// @vitest-environment jsdom
/** The tutorial: one line at a time, most of them steps of the quest she is at, and gone once she has done it. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LessonCard } from '../../src/game/controls/LessonCard';
import { Lessons, LINGERS, PAUSE, PRAISE, type Sight } from '../../src/game/lessons/Lessons';
import { LESSONS } from '../../src/game/lessons/list';
import { QUESTS } from '../../src/game/quest/quests';

const STANDS: Sight = {
  bearing: 0, travelled: 0, food: 0.8, water: 0.8, held: 0, flask: 0, mouth: null, mouthFrom: 'here', quest: null, count: 0, finished: [], away: Infinity, leads: false, grabs: '', carries: '', inStore: false,
  stamina: 1, repose: 'up', byClimb: false, steep: false, canFly: false, flying: false, canBite: false, bites: 0, hunts: false, foe: false, canCall: false, called: false, atHome: false,
};
const EAT = 'sweet-discovery', DRINK = 'first-drink', SEEDS = 'stock-the-nursery', CLIMB = 'above-the-grass';
let lessons: Lessons, now: Sight;
/** So many seconds go by, a tenth at a time, with this changed. */
const pass = (seconds: number, change: Partial<Sight> = {}): string | null => {
  now = { ...now, ...change };
  for (let i = 0; i < Math.round(seconds * 10); i += 1) lessons.pass(now, 0.1);
  return lessons.now?.id ?? null;
};
const next = (change: Partial<Sight> = {}): string | null => pass(PRAISE + PAUSE + 0.3, change);
/** She goes so far along the trail. */
const follow = (cm: number): void => {
  for (let i = 0; i < cm; i += 1) pass(0.1, { away: now.away - 1, travelled: now.travelled + 1 });
};
/** Looks round and walks a little. */
const begin = (): void => {
  pass(PAUSE + 0.2);
  for (let i = 1; i <= 4; i += 1) pass(0.1, { bearing: i * 25 });
  next();
  pass(0.1, { travelled: 5 });
  next();
};
const learned = (): string[] => (JSON.parse(localStorage.getItem('dominion.lessons') ?? '{}') as { learned?: string[] }).learned ?? [];

beforeEach(() => {
  localStorage.clear();
  lessons = new Lessons();
  now = STANDS;
});

describe('the list', () => {
  it('has a name of its own for each, and steps only for quests that teach', () => {
    const ids = LESSONS.map((l) => l.id), teach = QUESTS.filter((q) => q.intro === true).map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(LESSONS.flatMap((l) => l.quest ?? []))).toEqual(new Set(teach));
    expect(ids).toEqual(expect.arrayContaining(['look', 'walk', 'bite', 'needs', 'flask', 'rest', 'sleep', 'fly']));
  });
  it('is one short line each', () => {
    for (const { id, words } of LESSONS) expect(words.length, id).toBeLessThan(id === 'flask' ? 90 : 60);
  });
});

describe('the basics', () => {
  it('come first, and each is learned by doing it', () => {
    now = { ...STANDS, quest: EAT, away: 90 };
    expect(pass(PAUSE + 0.2)).toBe('look');
    expect(pass(5)).toBe('look');
    for (let i = 1; i <= 4; i += 1) pass(0.1, { bearing: -i * 25 });
    expect([lessons.now?.id, lessons.praised]).toEqual(['look', true]);
    expect(next()).toBe('walk');
    expect(pass(3)).toBe('walk');
    // Put somewhere else she hasn't walked there.
    pass(0.1, { travelled: 900 });
    expect(lessons.praised).toBe(false);
    pass(0.1, { travelled: 906 });
    expect(lessons.praised).toBe(true);
    expect(learned()).toEqual(['look', 'walk']);
    expect(next()).toBe('eat-follow');
  });
});

describe('the steps of a quest', () => {
  it('lead her to it, say to get closer, and say what to press only once a press would do it', () => {
    begin();
    expect(next({ quest: DRINK, away: 30 })).toBe('drink-follow');
    follow(10);
    expect(lessons.praised).toBe(true);
    // She knows now. On the way there is nothing to be said.
    expect(next()).toBeNull();
    expect(pass(3)).toBeNull();
    // At the mouth of the nest it is still the way out.
    expect(pass(2, { away: 5 })).toBeNull();
    expect(pass(0.2, { leads: true })).toBe('drink-closer');
    // Out of her flask doesn't count.
    expect(pass(1, { away: 1, mouth: 'drink', mouthFrom: 'flask' })).toBe('drink-closer');
    pass(0.1, { mouthFrom: 'here' });
    expect(next()).toBe('drink-here');
    expect(pass(9)).toBe('drink-here');
    pass(0.1, { water: 0.95 });
    expect([lessons.now?.id, lessons.praised]).toEqual(['drink-here', true]);
    // None of it is kept: how far she is with the quest says enough.
    expect(learned()).toEqual(['look', 'walk']);
  });

  it('take her through the first seed, and leave the other two to her', () => {
    begin();
    expect(next({ quest: SEEDS, away: 12 })).toBe('seed-follow');
    follow(10);
    expect(next({ leads: true })).toBe('seed-closer');
    // A twig is in reach, and that is what Grab would take: no word of Grab.
    expect(pass(3, { grabs: 'twig' })).toBe('seed-closer');
    pass(0.1, { grabs: 'seed' });
    expect(next()).toBe('seed-grab');
    pass(0.1, { grabs: '', carries: 'seed', away: 60, leads: false });
    expect([lessons.now?.id, lessons.praised]).toEqual(['seed-grab', true]);
    expect(next()).toBe('seed-carry');
    follow(10);
    expect(next()).toBeNull();
    // She drops it on the way: back to where she was.
    expect(next({ carries: '', grabs: 'seed', away: 0.5, leads: true })).toBe('seed-grab');
    pass(0.1, { grabs: '', carries: 'seed', away: 40, leads: false });
    expect(next()).toBeNull();
    expect(next({ away: 0.5, leads: true, inStore: true })).toBe('seed-drop');
    pass(0.1, { carries: '', count: 1, inStore: false, away: 80, leads: false });
    expect(lessons.praised).toBe(true);
    expect(next()).toBeNull();
    for (const change of [{ away: 5, leads: true }, { grabs: 'seed' }, { grabs: '', carries: 'seed' }, { inStore: true }] satisfies Partial<Sight>[]) expect(next(change)).toBeNull();
  });

  it('let her go where she likes, and then take her home to sleep', () => {
    begin();
    expect(next({ quest: 'lay-of-the-land', away: Infinity })).toBe('explore-go');
    for (let i = 0; i < 7; i += 1) pass(0.1, { travelled: now.travelled + 10 });
    expect(lessons.praised).toBe(true);
    expect(next()).toBeNull();
    expect(next({ quest: 'home-to-sleep', away: 90 })).toBe('sleep-follow');
    // One of a quest she has done meanwhile doesn't stay.
    lessons = new Lessons();
    begin();
    expect(next({ quest: 'lay-of-the-land', away: Infinity })).toBe('explore-go');
    expect(pass(LINGERS + 0.4, { quest: 'home-to-sleep', away: 90 })).toBe('sleep-follow');
    follow(10);
    expect(next()).toBeNull();
    // Lying down out there is a tip for another time.
    expect(next({ away: Infinity, atHome: true })).toBe('sleep-here');
    pass(0.1, { repose: 'rest' });
    expect(next()).toBe('sleep-now');
    pass(0.1, { repose: 'sleep' });
    expect(lessons.praised).toBe(true);
  });

  it('tell her when what she has is no seed', () => {
    begin();
    expect(next({ quest: SEEDS, away: 12, carries: 'twig' })).toBe('seed-wrong');
    pass(0.1, { carries: '' });
    expect(next()).toBe('seed-follow');
  });

  it('don’t flicker at the edge of her reach, and are taken over by what comes before them', () => {
    begin();
    expect(next({ quest: DRINK, away: 3, leads: true })).toBe('drink-closer');
    pass(PRAISE + 1, { mouth: 'drink' });
    expect(lessons.now?.id).toBe('drink-here');
    expect(pass(LINGERS - 0.2, { mouth: null })).toBe('drink-here');
    expect(pass(0.2, { mouth: 'drink' })).toBe('drink-here');
    expect(pass(LINGERS + 0.4, { mouth: null })).toBe('drink-closer');
    expect(pass(LINGERS + 0.4, { canBite: true })).toBe('bite');
  });

  it('show how to climb', () => {
    begin();
    expect(next({ quest: CLIMB, away: 20 })).toBe('climb-follow');
    follow(10);
    // At its foot it goes on for as long as the blade is.
    expect(next({ away: 19, leads: true, byClimb: true })).toBe('climb-up');
    pass(2, { steep: true });
    expect(next()).toBeNull();
  });
});

describe('the tips', () => {
  it('say that food and water run down and what the flask is for, and go by themselves', () => {
    begin();
    expect(pass(5, { flask: 0.3, held: 15 })).toBeNull();
    expect(pass(1, { finished: [EAT] })).toBe('flask');
    expect(next()).toBe('flask');
    pass(6);
    expect(next({ finished: [EAT, DRINK] })).toBe('needs');
    pass(6);
    expect(next()).toBeNull();
    expect(learned()).toEqual(['look', 'walk', 'flask', 'needs']);
  });

  it('wait for whoever has opened one to read more', () => {
    begin();
    expect(next({ finished: [EAT, DRINK] })).toBe('needs');
    lessons.reading = true;
    expect(pass(30)).toBe('needs');
    expect(lessons.praised).toBe(false);
    lessons.reading = false;
    pass(8);
    expect(learned()).toContain('needs');
  });

  it('teach rest and sleep when she is out of breath', () => {
    begin();
    expect(next({ stamina: 0.5 })).toBe('rest');
    pass(0.1, { repose: 'rest' });
    expect(next()).toBe('sleep');
    pass(0.1, { repose: 'sleep' });
    expect(learned()).toEqual(expect.arrayContaining(['rest', 'sleep']));
  });

  it('tell her to call for help once she has bitten something bigger than she is', () => {
    begin();
    expect(next({ canBite: true })).toBe('bite');
    pass(0.1, { foe: true, canCall: true, bites: 3 });
    expect(next()).toBe('call');
    // It is gone: nothing was learned.
    pass(1, { foe: false, canCall: false, canBite: false });
    expect(learned()).not.toContain('call');
    expect(next({ foe: true, canCall: true })).toBe('call');
    pass(0.1, { canCall: false, called: true });
    expect(learned()).toContain('call');
  });

  it('are over once she skips them, stay so on this phone, and go on or begin again when she wants', () => {
    begin();
    lessons.set(false);
    expect(pass(10, { quest: DRINK, away: 3, leads: true })).toBeNull();
    lessons = new Lessons();
    expect([lessons.off, pass(10)]).toEqual([true, null]);
    lessons.set(true);
    expect(pass(PAUSE + 0.2)).toBe('drink-closer');
    lessons.startAfresh();
    expect(pass(PAUSE + 0.2)).toBe('look');
  });
});

describe('the line on the screen', () => {
  it('says what to do, points at it, turns green, and a tap opens it for more', () => {
    const stick = document.createElement('div');
    stick.getBoundingClientRect = () => ({ left: 20, top: 200, width: 100, height: 100 }) as DOMRect;
    const card = new LessonCard({ lessons, piece: (id) => (id === 'stick' ? stick : null) }), part = (name: string): HTMLElement => card.element.querySelector(name) as HTMLElement, has = (name: string): boolean => card.element.classList.contains(name);
    card.show(true);
    expect(card.element.hidden).toBe(true);
    pass(PAUSE + 0.2);
    card.show(true);
    expect([card.element.hidden, part('span').textContent, has('is-first'), card.pointer.className]).toEqual([false, 'Slide here to look around', true, 'hud-pointer is-slide']);
    // Something else is being said.
    card.show(false);
    expect([card.element.hidden, card.pointer.hidden]).toEqual([true, true]);
    for (let i = 1; i <= 4; i += 1) pass(0.1, { bearing: i * 25 });
    card.show(true);
    expect([card.element.classList.contains('is-done'), card.pointer.hidden]).toEqual([true, true]);
    next();
    card.show(true);
    expect([card.pointer.className, card.pointer.style.transform]).toEqual(['hud-pointer is-push', 'translate(70.0px, 250.0px)']);
    pass(0.1, { travelled: 5 });
    next({ quest: DRINK, away: 30 });
    card.show(true);
    expect([has('is-first'), has('is-open'), card.pointer.hidden]).toEqual([false, false, true]);
    part('.lesson-line').click();
    expect([has('is-open'), lessons.reading, part('p').textContent]).toEqual([true, true, 'Dew lies on the ground round your nest.']);
    // The next one is closed again.
    pass(LINGERS + 0.6, { away: 4, leads: true });
    card.show(true);
    expect([part('span').textContent, has('is-open')]).toEqual(['Get closer to the water', false]);
    lessons.startAfresh();
    pass(PAUSE + 0.2);
    card.show(true);
    part('.lesson-skip').click();
    expect([card.element.hidden, lessons.off]).toEqual([true, true]);
  });

  it('stands beside a button that would be under it, and points at free glass right of the ant', () => {
    vi.stubGlobal('innerWidth', 932);
    vi.stubGlobal('innerHeight', 430);
    const at = (left: number, top: number, right: number, bottom: number): DOMRect => ({ left, top, right, bottom, width: right - left, height: bottom - top }) as DOMRect;
    const boxes: Record<string, DOMRect> = { map: at(755, 60, 859, 164), quests: at(635, 168, 859, 194), hop: at(795, 341, 873, 409), rest: at(671, 341, 749, 409) };
    const card = new LessonCard({ lessons, piece: (id) => (boxes[id] === undefined ? null : ({ getBoundingClientRect: () => boxes[id] }) as HTMLElement) });
    Object.defineProperty(card.element, 'offsetWidth', { value: 224 });
    const aside = (): number => -Number(/-?[\d.]+/.exec(card.element.style.transform)?.[0] ?? 0);
    card.element.getBoundingClientRect = () => at(635 - aside(), 202, 859 - aside(), 261);
    const looks = (): void => {
      for (let i = 0; i < 20; i += 1) card.show(true);
    };
    pass(PAUSE + 0.2);
    looks();
    expect([card.element.style.transform, card.pointer.style.transform]).toEqual(['', 'translate(567.5px, 266.6px)']);
    // Up in the air there is a button at its end, and then there isn't.
    boxes.fly = at(795, 198, 873, 266);
    looks();
    looks();
    expect(card.element.style.transform).toBe('translateX(-70.0px)');
    delete boxes.fly;
    looks();
    expect(card.element.style.transform).toBe('');
    vi.unstubAllGlobals();
  });
});
