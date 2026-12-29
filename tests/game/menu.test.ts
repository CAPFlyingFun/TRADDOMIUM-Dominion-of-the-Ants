// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANT_KINDS } from '../../src/game/ants/kinds';
import { SPECIES } from '../../src/game/ants/species';
import { Roster } from '../../src/game/app/roster';
import { loadWorldSettings } from '../../src/game/app/savedWorld';
import { Updates } from '../../src/game/app/updates';
import { cockpit } from '../../src/game/controls/cockpit';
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
  const brick = roster.add(HOME, { name: 'Brick', kind: 'soldier', speciesId: 'solenopsis-richteri', nest: 'n:0' }), cinder = roster.add(HOME, { name: 'Cinder', kind: 'flyer', speciesId: 'solenopsis-xyloni', nest: 'n:41' });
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
    expect(choices).toMatchObject([{ place: HOME, name: 'Cinder', kind: 'flyer', speciesId: 'solenopsis-xyloni', look: 'copper', nest: 'n:41' }]);
  });

  it('says why a world closed', () => {
    const { menu } = open();
    menu.say('The room is full.');
    expect(q('.m-note').textContent).toBe('The room is full.');
    go('[data-do="settings"]', '.set-back');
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

  it('gives her another name, and never makes something else of her', () => {
    two();
    open();
    enter();
    go('[data-do="change"]');
    expect(document.querySelector('[data-group], [data-species], [data-kind]')).toBeNull();
    expect(words('.m-pick p')).toEqual(['Fire Ants', 'Southern Fire AntSolenopsis xyloni', 'Flyer']);
    q<HTMLInputElement>('[data-field="name"]').value = '';
    go('[data-do="made"]');
    expect(q('.m-note').textContent).toBe('Give her a name first.');
    q<HTMLInputElement>('[data-field="name"]').value = 'Ash <b>';
    go('[data-do="made"]');
    expect(words('.m-her h3')).toEqual(['Ash <b>']);
    expect(new Roster().last?.character).toMatchObject({ name: 'Ash <b>', speciesId: 'solenopsis-xyloni', look: 'copper', kind: 'flyer' });
  });

  it('makes any caste of any species, one having nothing to do with the other', () => {
    two();
    const { roster } = open();
    enter();
    go('[data-do="new"]');
    const checked = (): (string | undefined)[] => [...document.querySelectorAll<HTMLElement>('.m-make [aria-checked="true"]')].map((b) => b.dataset.group ?? b.dataset.species ?? b.dataset.kind);
    expect(checked()).toEqual(['fire', 'solenopsis-invicta', 'worker']);
    expect(words('.m-species b')).toEqual(['Red Imported', 'Southern', 'Tropical', 'Black Imported']);
    expect(words('.m-kinds button')).toEqual(['Worker', 'Soldier/Major', 'Flyer']);
    go('[data-kind="soldier"]', '[data-species="solenopsis-geminata"]');
    expect(checked()).toEqual(['fire', 'solenopsis-geminata', 'soldier']);
    expect([q('.is-species').textContent, q('.is-caste').textContent]).toEqual([SPECIES['solenopsis-geminata'].says, ANT_KINDS.soldier.blurb]);
    go('[data-kind="flyer"]');
    expect(checked()).toEqual(['fire', 'solenopsis-geminata', 'flyer']);
    q<HTMLInputElement>('[data-field="name"]').value = 'Koa';
    go('[data-do="made"]', '.hatch-go');
    expect(roster.last?.character).toMatchObject({ name: 'Koa', kind: 'flyer', speciesId: 'solenopsis-geminata', look: 'mahogany' });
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

describe('the settings on the start screen', () => {
  const tab = (id: string): void => go(`#tab-${id}`);
  const shown = (): string[] => [...document.querySelectorAll<HTMLElement>('.set-page')].filter((p) => !p.hidden).map((p) => p.id);

  it('are the ones of the game, page for page, and go back to the title', () => {
    const { menu } = open();
    expect(menu.atRest).toBe(true);
    go('[data-do="settings"]');
    expect(words('.set-tabs button')).toEqual(['Graphics', 'Water', 'Camera', 'Sound', 'Controls', 'Chat', 'World', 'DEV', 'Copy and share']);
    // Nothing runs that could be measured or gone back to, and a new version doesn't load over it.
    expect([q('.set-resume').hidden, q('.set-speed').hidden, menu.atRest]).toEqual([true, true, false]);
    for (const id of ['water', 'camera', 'sound', 'controls', 'world', 'dev', 'share']) {
      tab(id);
      expect(shown()).toEqual([`page-${id}`]);
    }
    go('.set-back');
    expect([document.querySelector('.set'), menu.atRest]).toEqual([null, true]);
    go('[data-do="settings"]');
    expect(shown()).toEqual(['page-graphics']);
    menu.dispose();
    expect(document.querySelector('.set')).toBeNull();
  });

  it('are kept where the game reads them, and show what was set in it', () => {
    new MineBox().change({ ...PRESETS.high, textures: 'low' });
    open();
    go('[data-do="settings"]');
    expect(words('.set-preset [aria-checked="true"]')).toEqual(['Custom']);
    go('.set-preset [data-choice="low"]');
    expect(new MineBox().now).toMatchObject(PRESETS.low);
    tab('controls');
    go('.set-page:not([hidden]) [data-choice="each"]');
    expect(new MineBox().now.buttons).toBe('each');
  });

  it('are those of the world she was in last, or of another of hers', () => {
    const roster = two(), other = roster.addWorld('Second home');
    open({ roster });
    go('[data-do="settings"]');
    tab('world');
    const list = (): HTMLSelectElement => q<HTMLSelectElement>('#page-world .set-list select');
    expect([...list().options].map((o) => o.value)).toEqual(['first', other?.id]);
    expect(list().value).toBe('first');
    list().value = other?.id ?? '';
    list().dispatchEvent(new Event('change'));
    expect([shown(), list().value]).toEqual([['page-world'], other?.id]);
    tab('dev');
    go('.set-dev .set-onoff button');
    expect(loadWorldSettings(other?.id).requireTutorial).toBe(0);
    expect(loadWorldSettings('first').requireTutorial).toBe(1);
  });

  it('let her move the buttons before she plays, and come back to where she was', () => {
    open({ roster: two() });
    go('[data-do="settings"]');
    tab('controls');
    go('.set-arrange');
    expect([q('.menu-set').hidden, cockpit.editing, document.querySelectorAll('.thumbs .stick, .hud .arrange').length]).toEqual([true, true, 2]);
    // She was a flyer.
    expect(cockpit.flies).toBe(true);
    const ids = [...document.querySelectorAll<HTMLElement>('.arrange-item')].length;
    expect(ids).toBeGreaterThan(8);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    expect([q('.menu-set').hidden, cockpit.editing, document.querySelector('.thumbs'), shown()]).toEqual([false, false, null, ['page-controls']]);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    expect(document.querySelector('.menu-set')).toBeNull();
  });
});

describe('a newer version, on the start screen', () => {
  const served = (): { updates: Updates; done: string[] } => {
    const updates = new Updates(), done: string[] = [];
    updates.serve({ ask: async () => ({ kind: 'current', live: 'aaaaaaa' }), install: () => done.push('installed') });
    return { updates, done };
  };

  it('can be asked for beside the version', async () => {
    const { updates } = served();
    open({ updates });
    go('[data-do="update"]');
    expect(q<HTMLButtonElement>('[data-do="update"]').disabled).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(q('[data-do="update"]').textContent).toBe('You have the newest');
  });

  it('is offered once, and stands beside the version after that', () => {
    const { updates, done } = served();
    open({ updates });
    updates.found({ commit: 'bbbbbbb', version: '3.0.61' });
    expect(words('.m-modal h3')).toEqual(['Update ready']);
    go('[data-no]');
    expect([q('.m-modal').hidden, q('[data-do="update"]').textContent]).toEqual([true, 'Update to v3.0.61']);
    updates.found({ commit: 'bbbbbbb', version: '3.0.61' });
    expect(q('.m-modal').hidden).toBe(true);
    go('[data-do="update"]');
    expect(done).toEqual(['installed']);
  });

  it('waits until she is back on the title', () => {
    const { updates } = served();
    open({ updates, roster: two() });
    go('[data-go="worlds"]');
    updates.found({ commit: 'bbbbbbb', version: '3.0.61' });
    expect(q('.m-modal').hidden).toBe(true);
    go('[data-go="home"]');
    expect(words('.m-modal h3')).toEqual(['Update ready']);
  });
});
