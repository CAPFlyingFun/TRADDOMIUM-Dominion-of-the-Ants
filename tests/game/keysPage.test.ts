// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Hud } from '../../src/game/controls/Hud';
import { ACTION_IDS, type ActionId } from '../../src/game/keys/contract';
import { FIRST_KEYS, PlayerKeys } from '../../src/game/keys/keys';
import { ACTION_GROUPS, ACTION_WORDS } from '../../src/game/keys/words';
import { SettingsBox } from '../../src/game/settings';

let hud: Hud, keys: PlayerKeys;
const find = <E extends HTMLElement>(what: string): E => document.querySelector(what) as E;
const place = (action: ActionId, nth = 0): HTMLButtonElement => document.querySelectorAll<HTMLButtonElement>(`[data-action="${action}"] button`)[nth];
const note = (): string => find('.keys-note').textContent ?? '';
const press = (code: string): boolean => document.body.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
/** What a browser tells of a press and what comes after it. */
function click(target: HTMLElement, pointerType: 'mouse' | 'touch' = 'mouse', button = 0): void {
  target.dispatchEvent(Object.assign(new MouseEvent('pointerdown', { button, bubbles: true, cancelable: true }), { pointerId: 1, pointerType }));
  if (button === 0) target.click();
}

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '<div id="ui"></div>';
  keys = new PlayerKeys();
  hud = new Hud({ settings: new SettingsBox(), keys, changeSetting: () => {}, onLeave: () => {}, version: 'v' });
  find('#ui').append(hud.element);
  for (const what of ['.hud-menu', '.panel-settings', '[data-page="controls"]', '.set-open-keys']) find(what).click();
});
afterEach(() => {
  hud.dispose();
  vi.useRealTimers();
});

describe('the page of the keys', () => {
  it('has every action once, with what is on it, and Back goes to the controls', () => {
    expect(ACTION_GROUPS.flatMap((g) => g.actions).sort()).toEqual([...ACTION_IDS].sort());
    expect(find('#page-keys').hidden).toBe(false);
    expect([place('ahead').textContent, place('ahead', 1).textContent, place('fly').textContent, place('main').textContent]).toEqual(['W', 'Up arrow', '+', 'Left mouse']);
    expect(place('fly').getAttribute('aria-label')).toBe('Fly and land: add a key');
    expect([place('menu').disabled, place('menu', 1).disabled]).toEqual([true, false]);
    find('.set-back').click();
    expect([find('#page-keys').hidden, find('#page-controls').hidden]).toEqual([true, false]);
  });

  it('takes the next key that is pressed, keeps it from everybody else, and says who has lost it', () => {
    click(place('rest'));
    expect([place('rest').textContent, note()]).toEqual(['Press a key', expect.stringContaining('Rest, sleep, get up')]);
    // Not even the menu hears of it.
    expect(press('KeyG')).toBe(false);
    expect([keys.now.rest, place('rest').textContent, place('other').textContent]).toEqual([['KeyG'], 'G', '+']);
    expect(note()).toBe('G is “Rest, sleep, get up” now. It was “Carry or drop”, which has no key any more.');
    click(place('hop', 1));
    press('ArrowUp');
    expect(note()).toBe('Up arrow is “Hop” now. It was “Go ahead”, which is still on W.');
    click(place('travel'));
    press('KeyY');
    expect(note()).toBe('Y is “Travel” now.');
    expect(new PlayerKeys().now).toEqual(keys.now);
  });

  it('leaves it with Esc, and the menu open; takes it away with Delete; and Reset puts all of them back', () => {
    click(place('rest'));
    press('Escape');
    expect([keys.now.rest, find('.panel').hidden, place('rest').textContent]).toEqual([['KeyR'], false, 'R']);
    click(place('rest'));
    press('Delete');
    expect([keys.now.rest, place('rest').textContent]).toEqual([[], '+']);
    find('.set-reset').click();
    expect(keys.now).toEqual(FIRST_KEYS);
    click(place('rest'));
    press('Unidentified');
    expect([note(), place('rest').textContent]).toEqual([expect.stringMatching(/can’t tell/), 'Press a key']);
    find('.set-back').click();
    // It isn't waited for any more.
    press('KeyP');
    expect([keys.now.rest, place('rest').textContent]).toEqual([['KeyR'], 'R']);
  });

  it('takes a button of the mouse: the left one only where it was asked, for with that everything else is clicked', () => {
    click(place('view'));
    click(find('.set-pages'), 'mouse', 2);
    expect(keys.now.view).toEqual(['Mouse2']);
    click(place('travel'));
    click(place('more'));
    expect([keys.now.travel, keys.now.main, place('more').textContent]).toEqual([['KeyT'], FIRST_KEYS.main, 'Press a key']);
    click(place('more'));
    expect([keys.now.more, place('more').textContent]).toEqual([['Mouse0'], 'Left mouse']);
  });

  it('lets a finger take the question back', () => {
    click(place('view'), 'touch');
    expect(place('view').textContent).toBe('Press a key');
    click(place('view'), 'touch');
    expect([place('view').textContent, keys.now]).toEqual(['V', FIRST_KEYS]);
  });

  it('takes the wheel, but not one that is still turning', () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    vi.advanceTimersByTime(1000);
    click(place('faster'));
    const turn = (deltaY: number): void => void find('.set-pages').dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true }));
    turn(-50);
    expect(keys.now.faster).toEqual(['KeyC']);
    vi.advanceTimersByTime(600);
    turn(-50);
    expect(keys.now.faster).toEqual(['WheelUp']);
  });

  it('has all of its actions in words', () => {
    for (const id of ACTION_IDS) expect(ACTION_WORDS[id].length).toBeGreaterThan(2);
  });
});
