// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Roster } from '../../src/game/app/roster';
import { PRESETS } from '../../src/game/graphics';
import { MineBox } from '../../src/game/mine';
import { Menu, type Choice, type MenuOptions, type Stage } from '../../src/game/ui/Menu';

const q = <E extends HTMLElement = HTMLElement>(what: string): E => document.querySelector(what) as E;
const go = (...what: readonly string[]): void => what.forEach((w) => q(w).click());
const words = (what: string): string[] => [...document.querySelectorAll(what)].map((e) => e.textContent?.trim() ?? '');

const open = (more: Partial<MenuOptions> = {}): { menu: Menu; roster: Roster; choices: Choice[] } => {
  const choices: Choice[] = [], roster = new Roster(), menu = new Menu({ version: 'v0 · test', roster, online: false, onChoose: (c) => choices.push(c), ...more });
  document.body.replaceChildren(menu.element);
  return { menu, roster, choices };
};
const HOME = { mode: 'solo', world: 'first' } as const;
/** Two of them live there. */
const two = (): Roster => {
  const roster = new Roster();
  const brick = roster.add(HOME, { name: 'Brick', kind: 'soldier', look: 'dark', nest: 'n:0' }), cinder = roster.add(HOME, { name: 'Cinder', kind: 'flyer', look: 'copper', nest: 'n:41' });
  roster.play(HOME, brick?.id ?? '');
  roster.play(HOME, cinder?.id ?? '');
  return roster;
};

beforeEach(() => localStorage.clear());
afterEach(() => { vi.useRealTimers(); document.body.replaceChildren(); });

describe('the title', () => {
  it('has one big button for somebody new, and Continue for whoever was here', () => {
    open();
    expect(words('.m-big b')).toEqual(['Play', 'Settings']);
    two();
    const { choices } = open();
    expect(words('.m-big b')).toEqual(['Continue', 'Play', 'Settings']);
    expect(q('.m-big.is-first small').textContent).toBe('Cinder · New · Kauaʻi');
    go('[data-do="continue"]');
    expect(choices).toMatchObject([{ place: HOME, name: 'Cinder', kind: 'flyer', look: 'copper', nest: 'n:41' }]);
  });

  it('says why a world closed', () => {
    const { menu } = open();
    menu.say('The room is full.');
    expect(q('.m-note').textContent).toBe('The room is full.');
    go('[data-go="settings"]', '[data-go="home"]');
    expect(q('.m-note').textContent).toBe('');
  });
});

describe('the colony', () => {
  const enter = (): void => go('[data-go="worlds"]', '[data-do="enter-place"]');

  it('shows everybody, and plays whoever was tapped', () => {
    two();
    const { choices } = open();
    enter();
    expect(words('.m-card b')).toEqual(['Brick', 'Cinder', '+']);
    expect(q('.m-her h3').textContent).toBe('Cinder');
    go('.m-card');
    expect([q('.m-her h3').textContent, q('.m-card').getAttribute('aria-pressed')]).toEqual(['Brick', 'true']);
    go('[data-do="play"]');
    expect(choices).toMatchObject([{ name: 'Brick', kind: 'soldier', look: 'dark' }]);
  });

  it('lets go of one only with a second tap on a button that names her', () => {
    two();
    open();
    enter();
    go('[data-do="more"]');
    expect(words('.m-modal h3')).toEqual(['Delete Cinder?']);
    go('[data-no]');
    expect(words('.m-card b')).toEqual(['Brick', 'Cinder', '+']);
    go('[data-do="more"]', '[data-yes]');
    expect([words('.m-card b'), q('.m-modal').hidden]).toEqual([['Brick', '+'], true]);
  });

  it('gives her another name and colour, and never another kind', () => {
    two();
    open();
    enter();
    go('[data-do="change"]');
    expect(document.querySelector('[data-kind]')).toBeNull();
    q<HTMLInputElement>('[data-field="name"]').value = '';
    go('[data-look="natural"]', '[data-do="made"]');
    expect(q('.m-note').textContent).toBe('Give her a name first.');
    q<HTMLInputElement>('[data-field="name"]').value = 'Ash <b>';
    go('[data-do="made"]');
    expect(words('.m-her h3')).toEqual(['Ash <b>']);
    expect(new Roster().last?.character).toMatchObject({ name: 'Ash <b>', look: 'natural', kind: 'flyer' });
  });

  it('puts her on her log, and takes her off it on the way out', () => {
    two();
    const stage = { show: vi.fn(), turn: vi.fn(), zoom: vi.fn(), light: vi.fn(), step: vi.fn(), resize: vi.fn(), dispose: vi.fn(), act: 'stand', side: 'roster' }, { menu } = open({ stage: (ready) => { ready(); return stage as unknown as Stage; } });
    menu.step(0.1);
    expect(stage.step).not.toHaveBeenCalled();
    enter();
    expect(stage.show).toHaveBeenLastCalledWith({ kind: 'flyer', look: 'copper', growth: 0 });
    expect(menu.element.classList.contains('is-live')).toBe(true);
    go('[data-do="new"]', '[data-act="walk"]', '[data-kind="soldier"]');
    expect([stage.side, stage.act]).toEqual(['create', 'walk']);
    menu.step(0.1);
    expect(stage.step).toHaveBeenCalledTimes(1);
    go('[data-do="unmake"]', '[data-go="worlds"]');
    expect([stage.dispose.mock.calls.length, menu.element.classList.contains('is-live')]).toEqual([1, false]);
  });
});

describe('worlds', () => {
  it('can be added, named and let go of', () => {
    two();
    const { roster } = open();
    go('[data-go="worlds"]', '[data-do="new-world"]');
    q<HTMLInputElement>('[data-field="ask"]').value = 'Test colony';
    go('[data-yes]');
    expect(roster.worlds.map((w) => w.name)).toEqual(['Kauaʻi', 'Test colony']);
    go('[data-do="enter-place"]');
    expect([q('.m-head h2').textContent, q('.m-empty h3').textContent]).toEqual(['Test colony', 'Nobody lives here yet']);
    go('[data-go="worlds"]', '[data-go="saves"]');
    (document.querySelectorAll('[data-erase]')[1] as HTMLElement).click();
    go('[data-yes]');
    expect(roster.worlds.map((w) => w.name)).toEqual(['Kauaʻi']);
    expect(roster.charactersIn(HOME)).toHaveLength(2);
  });

  it('with others in them wait for the server', () => {
    open();
    two();
    open();
    go('[data-go="worlds"]');
    expect([...document.querySelectorAll<HTMLButtonElement>('.m-world')].map((b) => b.disabled)).toEqual([false, true, true]);
    open({ online: true });
    go('[data-go="worlds"]');
    expect([...document.querySelectorAll<HTMLButtonElement>('.m-world')].map((b) => b.disabled)).toEqual([false, false, true]);
  });
});

describe('typing on a phone', () => {
  it('shows only the box while the keyboard is up, and Return puts it away, but not while a word is still being composed', () => {
    vi.useFakeTimers();
    const { menu } = open();
    go('[data-do="first"]');
    const name = q<HTMLInputElement>('[data-field="name"]'), typing = (): boolean => menu.element.classList.contains('is-typing');
    expect([typing(), name.getAttribute('enterkeyhint')]).toEqual([false, 'done']);
    name.focus();
    expect(typing()).toBe(true);
    name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, isComposing: true }));
    expect(document.activeElement).toBe(name);
    name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(document.activeElement).not.toBe(name);
    // The page holds still until the tap has landed.
    expect(typing()).toBe(true);
    vi.advanceTimersByTime(400);
    expect(typing()).toBe(false);
  });
});

describe('the graphics on the start screen', () => {
  const offered = (): [string[], string[]] => [words('[data-preset]'), words('[data-preset][aria-checked="true"]')];

  it('are the presets of the settings, and leave alone what she set for herself unless she picks another', () => {
    open();
    go('[data-go="settings"]');
    expect(offered()).toEqual([['Low', 'Medium', 'High'], ['Medium']]);
    go('[data-preset="high"]');
    expect(new MineBox().now).toMatchObject(PRESETS.high);
    new MineBox().change({ textures: 'low', sharpness: '2x' });
    open();
    go('[data-go="settings"]');
    expect(offered()).toEqual([['Low', 'Medium', 'High', 'Custom'], ['Custom']]);
    go('[data-preset="custom"]');
    expect(new MineBox().now).toMatchObject({ ...PRESETS.high, textures: 'low' });
    go('[data-preset="low"]', '[data-fps="30"]');
    expect(new MineBox().now).toMatchObject({ ...PRESETS.low, sharpness: '2x', maxFps: '30' });
  });
});
