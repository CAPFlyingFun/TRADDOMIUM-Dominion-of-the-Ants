// @vitest-environment jsdom
/** The tutorial: one thing at a time, learned by doing it. */
import { beforeEach, describe, expect, it } from 'vitest';
import { LessonCard } from '../../src/game/controls/LessonCard';
import { Lessons, PAUSE, PRAISE, type Sight } from '../../src/game/lessons/Lessons';
import { LESSONS } from '../../src/game/lessons/list';

const STANDS: Sight = {
  bearing: 0, travelled: 0, food: 0.8, water: 0.8, held: 0, flask: 0, mouth: null, mouthFrom: 'here', inReach: false, carries: false, stamina: 1, repose: 'up',
  outside: false, trail: false, byClimb: false, steep: false, canFly: false, flying: false,
};
let lessons: Lessons, now: Sight;
/** So many seconds go by, a tenth at a time, with this changed. */
const pass = (seconds: number, change: Partial<Sight> = {}): string | null => {
  now = { ...now, ...change };
  for (let i = 0; i < Math.round(seconds * 10); i += 1) lessons.pass(now, 0.1);
  return lessons.now?.id ?? null;
};
const next = (): string | null => pass(PRAISE + PAUSE + 0.3);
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
  it('has a name of its own for each, and none waits for one that comes later or never', () => {
    const ids = LESSONS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    LESSONS.forEach((l, i) => {
      for (const id of l.after) expect(ids.slice(0, i)).toContain(id);
    });
    expect(ids).toEqual(expect.arrayContaining(['look', 'walk', 'needs', 'drink', 'eat', 'flask', 'grab', 'climb', 'rest', 'sleep', 'fly']));
  });
  it('is short enough to be read while she stands there', () => {
    for (const { title, words } of LESSONS) {
      expect(title.length).toBeLessThan(26);
      expect(words.length).toBeLessThan(135);
    }
  });
});

describe('the lessons', () => {
  it('begin with looking and walking, and each is learned by doing it', () => {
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
  });

  it('say that food and water run down and that the flask is never used by itself, and wait until that is read', () => {
    begin();
    expect(lessons.now?.id).toBe('needs');
    expect(pass(30)).toBe('needs');
    lessons.read();
    expect(pass(2)).toBeNull();
    expect(pass(PAUSE, { flask: 0.3, held: 15 })).toBe('flask');
    expect(lessons.now?.words).toContain('never used by itself');
    lessons.read();
    expect(learned()).toEqual(['look', 'walk', 'needs', 'flask']);
  });

  it('come when they are of use and wait when they aren’t', () => {
    begin();
    lessons.read();
    expect(pass(PAUSE + 0.2, { mouth: 'drink' })).toBe('drink');
    // She has walked on.
    expect(pass(2, { mouth: null })).toBeNull();
    expect(pass(PAUSE + 0.2, { mouth: 'drink' })).toBe('drink');
    pass(0.1, { water: 0.95 });
    expect(lessons.praised).toBe(true);
    next();
    // Out of her flask it isn't what this one is about.
    expect(pass(1, { mouth: 'eat', mouthFrom: 'flask' })).toBeNull();
  });

  it('teach rest and sleep', () => {
    begin();
    lessons.read();
    expect(pass(PAUSE + 0.2, { stamina: 0.5 })).toBe('rest');
    pass(0.1, { repose: 'rest' });
    expect(next()).toBe('sleep');
    pass(0.1, { repose: 'sleep' });
    expect(learned()).toEqual(expect.arrayContaining(['rest', 'sleep']));
  });

  it('are over once she skips them, stay learned on this phone, and begin again for a new life', () => {
    begin();
    lessons.skip();
    expect(pass(10, { mouth: 'drink' })).toBeNull();
    lessons = new Lessons();
    expect([lessons.off, pass(10)]).toEqual([true, null]);
    lessons.startAfresh();
    expect(pass(PAUSE + 0.2, STANDS)).toBe('look');
  });
});

describe('the card', () => {
  it('says what to do, points at it, and has a button only for what is read', () => {
    const stick = document.createElement('div');
    stick.getBoundingClientRect = () => ({ left: 20, top: 200, width: 100, height: 100 }) as DOMRect;
    const card = new LessonCard({ lessons, piece: (id) => (id === 'stick' ? stick : null) }), part = (name: string): HTMLElement => card.element.querySelector(name) as HTMLElement;
    card.show(true);
    expect(card.element.hidden).toBe(true);
    pass(PAUSE + 0.2);
    card.show(true);
    expect([card.element.hidden, part('strong').textContent, part('.lesson-read').hidden, card.pointer.className]).toEqual([false, 'Look around', true, 'hud-pointer is-slide']);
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
    next();
    card.show(true);
    expect(part('.lesson-read').hidden).toBe(false);
    part('.lesson-read').click();
    expect(learned()).toContain('needs');
    pass(PAUSE + 0.2, { mouth: 'drink' });
    card.show(true);
    part('.lesson-skip').click();
    expect([card.element.hidden, lessons.off]).toEqual([true, true]);
  });
});
