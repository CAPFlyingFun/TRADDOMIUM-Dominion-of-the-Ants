// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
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
