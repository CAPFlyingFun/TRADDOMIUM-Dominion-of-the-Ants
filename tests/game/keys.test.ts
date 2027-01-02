// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTION_IDS } from '../../src/game/keys/contract';
import { FIRST_KEYS, keyWords, PlayerKeys, readKeys } from '../../src/game/keys/keys';

beforeEach(() => localStorage.clear());

describe('which key does what', () => {
  it('begins with every key that did something before there was a choice, and one key never does two things', () => {
    const box = new PlayerKeys(), does = (key: string) => box.actionOf(key);
    expect(['KeyW', 'ArrowUp', 'KeyS', 'ArrowDown', 'KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight'].map(does)).toEqual(['ahead', 'ahead', 'back', 'back', 'left', 'left', 'right', 'right']);
    expect(['KeyE', 'KeyQ', 'KeyF', 'KeyG', 'KeyB', 'KeyJ', 'KeyH', 'KeyR', 'KeyC', 'KeyV', 'KeyL', 'Space', 'Escape'].map(does)).toEqual(['up', 'down', 'act', 'other', 'main', 'sting', null, 'rest', 'faster', 'view', 'cruise', 'hop', 'menu']);
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) => does(`Digit${n}`))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `slot-${n}`));
    expect([does('Mouse0'), does('KeyP'), does('')]).toEqual(['main', null, null]);
    const all = Object.values(FIRST_KEYS).flat();
    expect(new Set(all).size).toBe(all.length);
    expect(Object.keys(FIRST_KEYS)).toEqual([...ACTION_IDS]);
  });

  it('gives a key to something else, says who had it, and is still so the next time', () => {
    const box = new PlayerKeys(), heard = vi.fn();
    box.onChange(heard);
    expect(box.bind('rest', 0, 'KeyP')).toBeNull();
    expect([box.actionOf('KeyP'), box.actionOf('KeyR'), box.wordsFor('rest')]).toEqual(['rest', null, 'P']);
    expect(box.bind('rest', 1, 'KeyG')).toBe('other');
    expect([box.now.rest, box.now.other, box.wordsFor('other')]).toEqual([['KeyP', 'KeyG'], [], '']);
    expect(box.bind('rest', 0, null)).toBeNull();
    expect(box.now.rest).toEqual(['KeyG']);
    expect(heard).toHaveBeenCalledTimes(3);
    const again = new PlayerKeys();
    expect(again.now).toEqual(box.now);
    again.reset();
    expect(again.now).toEqual(FIRST_KEYS);
    expect(localStorage.length).toBe(0);
  });

  it('keeps every key she had chosen up to v3.0.119 but the one for Grip, and leaves what an older version reads where it lay', () => {
    const hers = JSON.stringify({ grip: ['KeyP', 'Mouse2'], rest: ['KeyH'], sting: ['KeyK', 'KeyJ'] });
    localStorage.setItem('dominion.keys', hers);
    const box = new PlayerKeys();
    expect([box.now.rest, box.now.sting, box.actionOf('KeyP'), box.actionOf('Mouse2'), Object.keys(box.now).includes('grip')]).toEqual([['KeyH'], ['KeyK', 'KeyJ'], null, null, false]);
    expect(JSON.parse(localStorage.getItem('dominion.keys.2')!)).toEqual({ rest: ['KeyH'], sting: ['KeyK', 'KeyJ'] });
    expect(localStorage.getItem('dominion.keys')).toBe(hers);
    // Once brought along it is hers: what is changed or reset now stays so.
    box.reset();
    expect(new PlayerKeys().now).toEqual(FIRST_KEYS);
    expect(localStorage.getItem('dominion.keys')).toBe(hers);
  });

  it('changes its two keys round when it is given its own other one', () => {
    const box = new PlayerKeys();
    expect(box.bind('ahead', 0, 'ArrowUp')).toBeNull();
    expect(box.now.ahead).toEqual(['ArrowUp', 'KeyW']);
    expect(box.bind('ahead', 0, 'ArrowUp')).toBeNull();
    expect(box.now.ahead).toEqual(['ArrowUp', 'KeyW']);
    expect(box.bind('rest', 1, 'KeyR')).toBeNull();
    expect(box.now.rest).toEqual(['KeyR']);
  });

  it('never takes Escape from the menu, which may have a second one', () => {
    const box = new PlayerKeys();
    expect([box.bind('rest', 0, 'Escape'), box.bind('menu', 0, 'KeyP'), box.bind('menu', 0, null)]).toEqual([null, null, null]);
    expect([box.actionOf('Escape'), box.actionOf('KeyP'), box.now.rest]).toEqual(['menu', null, ['KeyR']]);
    box.bind('menu', 1, 'KeyP');
    expect(new PlayerKeys().now.menu).toEqual(['Escape', 'KeyP']);
  });

  it.each([null, 7, 'keys', [], { rest: 'KeyP' }, { nothing: ['KeyP'] }, { rest: null }, { __proto__: null }])('makes the first keys of %j', (raw) => {
    expect(readKeys(raw)).toEqual(FIRST_KEYS);
  });

  it('reads strictly: no more than two, no key twice, no nonsense, and an action it doesn’t know has the keys nobody else took', () => {
    const keys = readKeys({ rest: ['KeyP', 'KeyO', 'KeyI'], view: ['KeyP', 'F5 ', '<b>', 3, 'KeyU'], other: [], menu: ['F1'], travel: ['KeyW'], hop: ['Unidentified'] });
    expect([keys.rest, keys.view, keys.other, keys.menu, keys.travel, keys.hop]).toEqual([['KeyP', 'KeyO'], ['KeyU'], [], ['Escape', 'F1'], ['KeyW'], []]);
    expect([keys.ahead, keys.back]).toEqual([['ArrowUp'], ['KeyS', 'ArrowDown']]);
    localStorage.setItem('dominion.keys', '{rubbish');
    expect(new PlayerKeys().now).toEqual(FIRST_KEYS);
  });

  it('knows a controller’s buttons, unless one was given something else', () => {
    const box = new PlayerKeys();
    expect([box.actionOf('Pad0'), box.actionOf('Pad7'), box.actionOf('Pad99')]).toEqual(['hop', 'main', null]);
    // That was Grip's. Nothing else has come onto it.
    expect(box.actionOf('Pad6')).toBeNull();
    box.bind('rest', 1, 'Pad0');
    expect(box.actionOf('Pad0')).toBe('rest');
  });

  it.each([
    ['KeyH', 'H'], ['Digit0', '0'], ['Space', 'Space'], ['ShiftLeft', 'Left Shift'], ['ControlRight', 'Right Ctrl'], ['ArrowUp', 'Up arrow'], ['Mouse0', 'Left mouse'], ['Mouse2', 'Right mouse'],
    ['WheelUp', 'Wheel up'], ['Numpad4', 'Num 4'], ['NumpadAdd', 'Num +'], ['Comma', ','], ['F5', 'F5'], ['PageDown', 'Page Down'], ['Pad0', 'A'], ['Pad40', 'Button 41'], ['IntlBackslash', 'Intl Backslash'],
  ])('says %s as %s', (key, words) => expect(keyWords(key)).toBe(words));
});
