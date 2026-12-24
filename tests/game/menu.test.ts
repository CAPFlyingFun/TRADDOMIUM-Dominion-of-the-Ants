// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PRESETS } from '../../src/game/graphics';
import { MineBox } from '../../src/game/mine';
import { Menu } from '../../src/game/ui/Menu';

const open = (): { menu: Menu; name: HTMLInputElement; done: HTMLButtonElement } => {
  const menu = new Menu({ version: 'v0 · test', online: false, onChoose: () => undefined });
  document.body.append(menu.element);
  return { menu, name: menu.element.querySelector('.menu-name') as HTMLInputElement, done: menu.element.querySelector('.menu-done') as HTMLButtonElement };
};

describe('typing a name on a phone', () => {
  afterEach(() => { vi.useRealTimers(); document.body.replaceChildren(); });

  it('shows only the box while the keyboard is up, and Done puts it away', () => {
    vi.useFakeTimers();
    const { menu, name, done } = open();
    expect(menu.element.classList.contains('is-typing')).toBe(false);
    name.focus();
    expect(menu.element.classList.contains('is-typing')).toBe(true);
    done.click();
    expect(document.activeElement).not.toBe(name);
    // The page holds still until the tap has landed.
    expect(menu.element.classList.contains('is-typing')).toBe(true);
    vi.advanceTimersByTime(300);
    expect(menu.element.classList.contains('is-typing')).toBe(false);
  });

  it('and so does Return, but not while a word is still being composed', () => {
    const { name } = open();
    name.focus();
    name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, isComposing: true }));
    expect(document.activeElement).toBe(name);
    name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(document.activeElement).not.toBe(name);
    expect(name.enterKeyHint ?? name.getAttribute('enterkeyhint')).toBe('done');
  });
});

describe('the graphics on the start screen', () => {
  afterEach(() => { localStorage.clear(); document.body.replaceChildren(); });
  const choose = (value?: string): void => {
    const menu = new Menu({ version: 'v0 · test', online: false, onChoose: () => undefined });
    const select = menu.element.querySelector('.menu-quality') as HTMLSelectElement;
    if (value !== undefined) select.value = value;
    (menu.element.querySelector('.menu-solo') as HTMLElement).click();
  };
  const offered = (): [string, string[]] => {
    const select = new Menu({ version: 'v0', online: false, onChoose: () => undefined }).element.querySelector('.menu-quality') as HTMLSelectElement;
    return [select.value, [...select.options].map((o) => o.textContent ?? '')];
  };

  it('are the presets of the settings, and leave alone what she set for herself unless she picks another', () => {
    expect(offered()).toEqual(['medium', ['Low', 'Medium', 'High']]);
    choose('high');
    expect(new MineBox().now).toMatchObject(PRESETS.high);
    new MineBox().change({ textures: 'low', sharpness: '2x' });
    expect(offered()).toEqual(['custom', ['Low', 'Medium', 'High', 'Custom']]);
    choose();
    expect(new MineBox().now).toMatchObject({ ...PRESETS.high, textures: 'low' });
    choose('low');
    expect(new MineBox().now).toMatchObject({ ...PRESETS.low, sharpness: '2x' });
  });
});

describe('a world that was begun', () => {
  afterEach(() => { vi.useRealTimers(); document.body.replaceChildren(); });
  const make = (begun: boolean, onForget = vi.fn()): { solo: HTMLElement; anew: HTMLButtonElement; onForget: typeof onForget } => {
    const { element } = new Menu({ version: 'v0', online: false, onChoose: () => undefined, begun, onForget });
    return { solo: element.querySelector('.menu-solo') as HTMLElement, anew: element.querySelector('.menu-anew') as HTMLButtonElement, onForget };
  };
  it('is gone on with, and only let go of with two taps', () => {
    vi.useFakeTimers();
    const fresh = make(false);
    expect([fresh.solo.textContent, fresh.anew.hidden]).toEqual(['Play solo', true]);
    const { solo, anew, onForget } = make(true);
    expect([solo.textContent, anew.hidden, anew.textContent]).toEqual(['Continue', false, 'Start over']);
    anew.click();
    expect(anew.textContent).toMatch(/again/);
    vi.advanceTimersByTime(5000);
    expect(anew.textContent).toBe('Start over');
    anew.click();
    expect(onForget).not.toHaveBeenCalled();
    anew.click();
    expect(onForget).toHaveBeenCalledOnce();
    expect([solo.textContent, anew.hidden]).toEqual(['Play solo', true]);
  });
});
