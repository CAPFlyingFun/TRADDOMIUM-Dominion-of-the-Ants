// @vitest-environment jsdom
/** The tutorial: one line at a time, most of them steps of the lesson she is at in the tutorial anthill, and gone once she has done it. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LessonCard } from '../../src/game/controls/LessonCard';
import { Lessons, LINGERS, PAUSE, PRAISE, type Sight } from '../../src/game/lessons/Lessons';
import { LESSONS } from '../../src/game/lessons/list';
import { NO_TAMING } from '../../src/game/knock/Pupils';
import { HOME_QUESTS, LESSON_QUESTS, WORLD_QUESTS } from '../../src/game/quest/quests';

const STANDS: Sight = {
  taming: NO_TAMING,
  bearing: 0, travelled: 0, food: 0.8, water: 0.8, held: 0, flask: 0, mouth: null, mouthFrom: 'here', quest: null, count: 0, finished: [], away: Infinity, leads: false, grabs: '', carries: '', collects: false, bagged: 0, there: false, full: false, school: true,
  stamina: 1, repose: 'up', byClimb: false, steep: false, canFly: false, flying: false, caught: false, prey: Infinity, canBite: false, bites: 0, canClimb: false, climbs: 0, hunts: false, foe: false, canCall: false, called: false, pace: 'march', senses: false, wheel: false, lacks: false, points: 0, had: [],
};
const STEPS = 'first-steps', SPEEDS = 'five-speeds', BREATH = 'catch-your-breath', EAT = 'sweet-discovery', SAVE = 'save-for-later', DRINK = 'first-drink', SEEDS = 'stock-the-nursery', CLIMB = 'up-the-root', HOP = 'little-hop', USE = 'packed-lunch', BITE = 'first-bites', CALL = 'never-alone', SLEEP = 'sound-asleep';
/** Out in the world. */
const OUT: Partial<Sight> = { school: false, quest: null, away: Infinity, leads: false };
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
const learned = (): string[] => (JSON.parse(localStorage.getItem('dominion.lessons') ?? '{}') as { learned?: string[] }).learned ?? [];

beforeEach(() => {
  localStorage.clear();
  lessons = new Lessons();
  now = STANDS;
});

describe('the list', () => {
  it('has a name of its own for each, and steps for every lesson of the tutorial anthill, for the first two quests at home, for what she meets for the first time and for nothing else', () => {
    const ids = LESSONS.map((l) => l.id), teach = [...LESSON_QUESTS, ...HOME_QUESTS, ...WORLD_QUESTS.filter((q) => q.meets !== undefined)].map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(LESSONS.flatMap((l) => l.quest ?? []))).toEqual(new Set(teach));
    expect(LESSONS.filter((l) => l.quest === undefined).map((l) => l.id)).toEqual(['web', 'bite', 'grip', 'worm', 'call', 'hunt', 'needs', 'flask', 'rest', 'sleep', 'fly']);
  });
  it('is one short line each, but for what Joshua wrote himself', () => {
    for (const { id, words } of LESSONS) if (id !== 'save-now') expect(words.length, id).toBeLessThan(60);
    expect(LESSONS.find((l) => l.id === 'save-now')!.words).toBe('Your stomach is full, but you can carry more nourishment in your reserve stomach. Eat again to store some for later.');
  });
});

describe('the first steps', () => {
  it('are looking, walking and the trail, each learned by doing it', () => {
    now = { ...STANDS, quest: STEPS, away: 90 };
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
    expect(next()).toBe('steps-follow');
    follow(10);
    expect([lessons.praised, next()]).toEqual([true, null]);
    // How far she is with the lesson says enough: none of it is kept.
    expect(learned()).toEqual([]);
  });
  it('are over when she is through with the lesson', () => {
    now = { ...STANDS, quest: STEPS, away: 90 };
    pass(PAUSE + 0.2);
    expect(pass(LINGERS + 0.4, { quest: EAT, away: 3, leads: true, finished: [STEPS] })).toBe('eat-closer');
  });
});

describe('her own legs', () => {
  it('are two other speeds, with what they are good for in between, however long the host takes to hear of the first', () => {
    expect(next({ quest: SPEEDS })).toBe('pace');
    expect(pass(4)).toBe('pace');
    pass(0.1, { pace: 'rush' });
    expect(lessons.praised).toBe(true);
    // The host has counted it.
    expect(next({ count: 1 })).toBe('pace-again');
    expect(lessons.now!.words).toMatch(/Slow is quiet, fast costs stamina/);
    expect(pass(4)).toBe('pace-again');
    pass(0.1, { pace: 'scout' });
    expect(lessons.praised).toBe(true);
    // Everything else is taught once: the second and third seed are her own.
    expect(next({ quest: SEEDS, count: 1, away: 30 })).toBeNull();
  });
  it('and a rest: down, and then her stamina comes back. Up again too soon she is told once more', () => {
    expect(next({ quest: BREATH, stamina: 0.35 })).toBe('breath-down');
    pass(0.1, { repose: 'rest' });
    expect(lessons.praised).toBe(true);
    expect(next()).toBe('breath-back');
    expect(lessons.now!.shown).toBe('needs');
    expect(next({ repose: 'up' })).toBe('breath-down');
    pass(0.1, { repose: 'rest' });
    expect(next()).toBe('breath-back');
    pass(0.1, { quest: EAT, finished: [STEPS, SPEEDS, BREATH] });
    expect([lessons.now?.id, lessons.praised]).toEqual(['breath-back', true]);
    // Out in the world nobody has to tell her again.
    expect(learned()).toContain('rest');
  });
});

describe('the first quests of one who begins in her own nest', () => {
  it('have steps like the lessons have, to the pool and to the store', () => {
    expect(next({ ...OUT, quest: 'home-water', away: 30 })).toBe('home-drink-follow');
    follow(10);
    expect(next({ away: 5, leads: true })).toBe('home-drink-closer');
    pass(0.1, { away: 1, mouth: 'drink' });
    expect(next()).toBe('home-drink-here');
    pass(0.1, { water: 0.95 });
    expect(lessons.praised).toBe(true);
    expect(next({ quest: 'home-meal', away: 3, mouth: 'eat' })).toBe('home-eat-here');
    pass(0.1, { food: 0.95 });
    expect(lessons.praised).toBe(true);
  });
});

describe('a worm that she comes near', () => {
  it('is taught there and then, before what she was at in her own nest, and never in the tutorial anthill', () => {
    const there = { ...OUT, quest: 'home-water', away: 30 };
    expect(next({ ...there, prey: 51 })).toBe('home-drink-follow');
    expect(pass(LINGERS + 0.3, { prey: 49 })).toBe('worm');
    expect(next({ prey: 2, canBite: true, foe: true })).toBe('bite');
    // Gone again, she goes on where she was.
    expect(pass(LINGERS + 0.4, { prey: Infinity, canBite: false, foe: false })).toBe('home-drink-follow');
    expect(learned()).toContain('worm');
    lessons = new Lessons();
    expect(next({ school: true, quest: null, prey: 10 })).toBeNull();
  });
});

describe('the steps of a lesson', () => {
  it('lead her to it, say to get closer, and say what to press only once a press would do it', () => {
    expect(next({ quest: DRINK, away: 30 })).toBe('drink-follow');
    follow(10);
    expect(lessons.praised).toBe(true);
    // She knows now. On the way there is nothing to be said.
    expect(next()).toBeNull();
    expect(pass(3)).toBeNull();
    expect(pass(2, { away: 5 })).toBeNull();
    expect(pass(0.2, { leads: true })).toBe('drink-closer');
    // Out of her flask doesn't count.
    expect(pass(1, { away: 1, mouth: 'drink', mouthFrom: 'flask' })).toBe('drink-closer');
    pass(0.1, { mouthFrom: 'here' });
    expect(next()).toBe('drink-here');
    expect(pass(9)).toBe('drink-here');
    pass(0.1, { water: 0.95 });
    expect([lessons.now?.id, lessons.praised]).toEqual(['drink-here', true]);
  });

  it('fill her own stomach first, then the other, and have her use that one', () => {
    const near = { quest: SAVE, away: 1, leads: true, mouth: 'eat', mouthFrom: 'here' } as const;
    expect(next({ ...near, food: 0.9 })).toBe('save-fill');
    pass(0.1, { food: 1, full: true });
    expect(lessons.praised).toBe(true);
    expect(next()).toBe('save-now');
    pass(0.1, { held: 7, flask: 0.2 });
    expect(lessons.praised).toBe(true);
    // Up in the high chamber, with nothing there but what she has saved.
    expect(next({ quest: USE, away: Infinity, leads: false, mouthFrom: 'flask', food: 0.85, full: false })).toBe('use-now');
    pass(0.1, { held: 0, flask: 0, food: 0.95 });
    expect(lessons.praised).toBe(true);
    // And if she stands in the store, or has nothing left.
    expect(next({ mouthFrom: 'here', flask: 0.2 })).toBe('use-away');
    expect(pass(LINGERS + 0.4, { mouth: null, flask: 0 })).toBe('use-empty');
  });

  it('take her through the first seed, and leave the other two to her', () => {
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
    expect(next({ away: 0.5, leads: true, there: true })).toBe('seed-drop');
    pass(0.1, { carries: '', count: 1, there: false, away: 80, leads: false });
    expect(lessons.praised).toBe(true);
    expect(next()).toBeNull();
    for (const change of [{ away: 5, leads: true }, { grabs: 'seed' }, { grabs: '', carries: 'seed' }, { there: true }] satisfies Partial<Sight>[]) expect(next(change)).toBeNull();
  });

  it('tell her when what she has is no seed', () => {
    expect(next({ quest: SEEDS, away: 12, carries: 'twig' })).toBe('seed-wrong');
    pass(0.1, { carries: '' });
    expect(next()).toBe('seed-follow');
  });

  it('don’t flicker at the edge of her reach', () => {
    expect(next({ quest: DRINK, away: 3, leads: true })).toBe('drink-closer');
    pass(PRAISE + 1, { mouth: 'drink' });
    expect(lessons.now?.id).toBe('drink-here');
    expect(pass(LINGERS - 0.2, { mouth: null })).toBe('drink-here');
    expect(pass(0.2, { mouth: 'drink' })).toBe('drink-here');
    expect(pass(LINGERS + 0.4, { mouth: null })).toBe('drink-closer');
  });

  it('show how to climb, hop, bite, call and sleep', () => {
    expect(next({ quest: CLIMB, away: 20 })).toBe('climb-follow');
    follow(10);
    // At its foot it goes on for as long as the root is.
    expect(next({ away: 19, leads: true, byClimb: true })).toBe('climb-up');
    pass(2, { steep: true });
    expect(next()).toBeNull();
    expect(next({ quest: HOP, away: 11, byClimb: false, steep: false })).toBe('hop-follow');
    follow(10);
    expect(next()).toBe('hop-now');
    expect(next({ quest: BITE, away: 6, leads: true })).toBe('bite-closer');
    pass(0.1, { away: 1, canBite: true });
    expect(next()).toBe('bite-here');
    // One bite isn't all that is asked for, and what to press stays until it is.
    pass(2, { bites: 1, count: 1 });
    expect([lessons.now?.id, lessons.praised]).toEqual(['bite-here', false]);
    pass(0.1, { bites: 5, count: 5, finished: [BITE] });
    expect(lessons.praised).toBe(true);
    expect(next({ quest: CALL, count: 0, canCall: true })).toBe('call-here');
    pass(0.1, { canCall: false, called: true });
    expect(lessons.praised).toBe(true);
    expect(next({ quest: SLEEP, called: false, canBite: false, there: true, away: 2 })).toBe('sleep-here');
    pass(0.1, { repose: 'rest' });
    expect(next()).toBe('sleep-now');
    pass(0.1, { repose: 'sleep' });
    expect(lessons.praised).toBe(true);
    // Whoever has done it in there needs no tip about it outside.
    expect(learned().sort()).toEqual(['call', 'rest', 'sleep']);
  });
});

describe('the tips', () => {
  it('are for the world outside: in the tutorial anthill there are only its lessons', () => {
    expect(next({ food: 0.4, water: 0.4, flask: 0.3, stamina: 0.3, canBite: true, canCall: true, canFly: true })).toBeNull();
    expect(next({ ...OUT })).toBe('bite');
  });

  it('say that food and water run down and what the flask is for, once either is of use, and go by themselves', () => {
    expect(next({ ...OUT, flask: 0.3, held: 15 })).toBeNull();
    expect(next({ food: 0.5 })).toBe('needs');
    pass(8);
    expect(next()).toBe('flask');
    pass(8);
    expect(next()).toBeNull();
    expect(learned()).toEqual(['needs', 'flask']);
  });

  it('wait for whoever has opened one to read more', () => {
    expect(next({ ...OUT, water: 0.5 })).toBe('needs');
    lessons.reading = true;
    expect(pass(30)).toBe('needs');
    expect(lessons.praised).toBe(false);
    lessons.reading = false;
    pass(8);
    expect(learned()).toContain('needs');
  });

  it('teach rest and sleep when she is out of breath, and a fight goes before that', () => {
    expect(next({ ...OUT, stamina: 0.5 })).toBe('rest');
    expect(pass(LINGERS + 0.4, { canBite: true })).toBe('bite');
    expect(pass(LINGERS + 0.4, { canBite: false })).toBe('rest');
    pass(0.1, { repose: 'rest' });
    expect(next()).toBe('sleep');
    pass(0.1, { repose: 'sleep' });
    expect(learned()).toEqual(expect.arrayContaining(['rest', 'sleep']));
  });

  it('teach how to bite and then to climb right up onto it, for she holds on by herself, and not once more whoever learned the button for it', () => {
    expect(next({ ...OUT, canBite: true, canClimb: true })).toBe('bite');
    pass(0.1, { bites: 3 });
    expect(next()).toBe('grip');
    const { words, more, shown } = LESSONS.find((l) => l.id === 'grip')!;
    expect(`${words} ${more}`).not.toMatch(/Grip|Release/);
    expect(shown).toBe('stick');
    pass(0.1, { climbs: 1 });
    expect(learned()).toEqual(expect.arrayContaining(['grip', 'bite']));
    expect(next({ canClimb: true, canBite: true })).not.toBe('grip');
  });

  it('tell her to call for help once she has bitten something bigger than she is', () => {
    expect(next({ ...OUT, canBite: true })).toBe('bite');
    pass(0.1, { foe: true, canCall: true, bites: 3 });
    expect(next()).toBe('call');
    // It is gone: nothing was learned.
    pass(1, { foe: false, canCall: false, canBite: false });
    expect(learned()).not.toContain('call');
    expect(next({ foe: true, canCall: true })).toBe('call');
    pass(0.1, { canCall: false, called: true });
    expect(learned()).toContain('call');
  });

  it('are over once she wants no more of them, stay so on this phone, and go on or begin again when she wants', () => {
    lessons.set(false);
    expect(pass(10, { quest: DRINK, away: 3, leads: true })).toBeNull();
    lessons = new Lessons();
    expect([lessons.off, pass(10)]).toEqual([true, null]);
    lessons.set(true);
    expect(pass(PAUSE + 0.2)).toBe('drink-closer');
    lessons.startAfresh();
    expect(pass(PAUSE + 0.2, { quest: STEPS })).toBe('look');
  });
});

describe('the line on the screen', () => {
  it('says what to do, points at it, turns green, and a tap opens it for more', () => {
    const stick = document.createElement('div');
    stick.getBoundingClientRect = () => ({ left: 20, top: 200, width: 100, height: 100 }) as DOMRect;
    const onSkip = vi.fn(), card = new LessonCard({ lessons, onSkip, piece: (id) => (id === 'stick' ? stick : null) }), part = (name: string): HTMLElement => card.element.querySelector(name) as HTMLElement, has = (name: string): boolean => card.element.classList.contains(name);
    now = { ...now, quest: STEPS };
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
    expect([has('is-open'), lessons.reading, part('p').textContent]).toEqual([true, true, 'Water seeps out of the wall there, day and night.']);
    // The next one is closed again.
    pass(LINGERS + 0.6, { away: 4, leads: true });
    card.show(true);
    expect([part('span').textContent, has('is-open')]).toEqual(['Get closer to the water', false]);
    // The tips outside she can do without.
    next({ ...OUT, water: 0.5 });
    card.show(true);
    expect([part('.lesson-skip').textContent, part('.lesson-skip').hidden]).toEqual(['No more tips', false]);
    part('.lesson-skip').click();
    expect([card.element.hidden, lessons.off, onSkip.mock.calls.length]).toEqual([true, true, 0]);
  });

  it('offers a way out of the tutorial anthill only where the world allows it, and to whoever is on a visit', () => {
    const onSkip = vi.fn(), card = new LessonCard({ lessons, onSkip, piece: () => null }), skip = card.element.querySelector('.lesson-skip') as HTMLElement, now = { visits: false, through: false, mayGo: false };
    const shows = (school: typeof now): [string, boolean] => {
      lessons.startAfresh();
      pass(PAUSE + 0.2, { quest: STEPS });
      card.show(false, school);
      card.show(true, school);
      return [skip.textContent ?? '', !skip.hidden];
    };
    expect(shows(now)[1]).toBe(false);
    expect(shows({ ...now, mayGo: true })).toEqual(['Skip tutorial', true]);
    skip.click();
    expect([onSkip.mock.calls.length, lessons.off]).toEqual([1, false]);
    expect(shows({ ...now, visits: true, mayGo: true })).toEqual(['Leave the tutorial', true]);
  });

  it('stands beside a button that would be under it, and points at free glass right of the ant', () => {
    vi.stubGlobal('innerWidth', 932);
    vi.stubGlobal('innerHeight', 430);
    const at = (left: number, top: number, right: number, bottom: number): DOMRect => ({ left, top, right, bottom, width: right - left, height: bottom - top }) as DOMRect;
    const boxes: Record<string, DOMRect> = { map: at(755, 60, 859, 164), quests: at(635, 168, 859, 194), hop: at(795, 341, 873, 409), rest: at(671, 341, 749, 409) };
    const card = new LessonCard({ lessons, onSkip: () => {}, piece: (id) => (boxes[id] === undefined ? null : ({ getBoundingClientRect: () => boxes[id] }) as HTMLElement) });
    Object.defineProperty(card.element, 'offsetWidth', { value: 224 });
    const aside = (): number => -Number(/-?[\d.]+/.exec(card.element.style.transform)?.[0] ?? 0);
    card.element.getBoundingClientRect = () => at(635 - aside(), 202, 859 - aside(), 261);
    const looks = (): void => {
      for (let i = 0; i < 20; i += 1) card.show(true);
    };
    now = { ...now, quest: STEPS };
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
