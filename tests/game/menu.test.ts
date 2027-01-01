// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANT_KINDS } from '../../src/game/ants/kinds';
import { SPECIES } from '../../src/game/ants/species';
import { Roster } from '../../src/game/app/roster';
import { loadWorldSettings } from '../../src/game/app/savedWorld';
import { Updates } from '../../src/game/app/updates';
import { cockpit } from '../../src/game/controls/cockpit';
import { PRESETS } from '../../src/game/graphics';
import { newLife } from '../../src/game/life/life';
import { MineBox } from '../../src/game/mine';
import { Menu, type Choice, type MenuOptions, type Stage } from '../../src/game/ui/Menu';
import type { ServerInfo } from '../../src/game/ui/menu/servers';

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

/** From the title to her worlds, and into the first of them. */
const toWorlds = ['[data-go="map"]', '[data-go="type"]', '[data-go="worlds"]'], enter = (): void => go(...toWorlds, '[data-world="first"]');

beforeEach(() => localStorage.clear());
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); document.body.replaceChildren(); });

describe('the title', () => {
  it('has Play and Settings for everybody, and goes on with nobody by itself', () => {
    open();
    expect(words('.m-big b')).toEqual(['Play', 'Settings']);
    two();
    open();
    expect(words('.m-big b')).toEqual(['Play', 'Settings']);
  });

  it('says why a world closed', () => {
    const { menu } = open();
    menu.say('The room is full.');
    expect(q('.m-note').textContent).toBe('The room is full.');
    go('[data-do="settings"]', '.set-back');
    expect(q('.m-note').textContent).toBe('');
  });
});

describe('the way in', () => {
  it('asks for the map, how to play, which save and which creature, one page after the other', () => {
    two();
    const { choices } = open(), title = (): string => q('.m-head h2').textContent ?? '';
    go('[data-go="map"]');
    expect([title(), words('.m-map b'), words('.m-map .m-tag')]).toEqual(['Select Map', ['Kauaʻi'], ['Available']]);
    go('[data-go="type"]');
    expect([title(), words('.m-bar b')]).toEqual(['Play Type', ['Solo', 'Private Multiplayer', 'Public Multiplayer']]);
    go('[data-go="worlds"]');
    expect([title(), words('.m-bar b'), words('.m-bar small')]).toEqual(['Your Worlds', ['Kauaʻi'], ['2 creatures · Local save']]);
    go('[data-world="first"]');
    expect([title(), words('.m-card > span:first-of-type b')]).toEqual(['Your Creatures', ['Brick', 'Cinder']]);
    // Every page leads back the way she came.
    for (const back of ['Your Worlds', 'Play Type', 'Select Map']) {
      go('.m-back');
      expect(title()).toBe(back);
    }
    go('.m-back');
    expect(document.querySelector('.m-title')).not.toBeNull();
    expect(choices).toEqual([]);
  });

  it('leads somebody new straight to her first creature, and into the world with one button', () => {
    const { choices, roster } = open();
    enter();
    expect(q('.m-name h2').textContent).toBe('Create Creature');
    q<HTMLInputElement>('[data-field="name"]').value = 'Koa';
    go('[data-do="nest"]', '[data-region="hanalei-bay"]', '.hatch-go');
    // Her name is still there after the map of nests.
    expect([q<HTMLInputElement>('[data-field="name"]').value, q('.m-nest span').textContent]).toEqual(['Koa', 'Hanalei Bay · Nest 1']);
    expect(roster.charactersIn(HOME)).toEqual([]);
    go('[data-do="made"]');
    expect(choices).toMatchObject([{ place: HOME, name: 'Koa', kind: 'worker', speciesId: 'solenopsis-invicta' }]);
    expect(choices[0].nest).toBe(roster.charactersIn(HOME)[0].nest);
    expect(choices[0].nest).not.toBe('n:0');
  });

  it('says Continue for a life that has begun, and Enter World for one that has not', () => {
    two();
    open();
    enter();
    expect(q('[data-do="play"]').textContent).toBe('Enter World');
    const roster = new Roster(), [her] = roster.charactersIn(HOME), life = { ...newLife('Brick', 'soldier'), level: 12, growth: 0.78 };
    vi.spyOn(Roster.prototype, 'charactersIn').mockReturnValue([{ ...her, life, seenAt: 5 }]);
    open();
    enter();
    expect([q('[data-do="play"]').textContent, q('.m-card small').textContent, q('.m-grown').textContent]).toEqual(['Continue', 'Soldier · Lv. 12', 'Sub-adultGrowth 78%']);
    expect(document.querySelectorAll('.m-card .m-meter')).toHaveLength(4);
  });
});

describe('going online', () => {
  const sockets: string[] = [];
  beforeEach(() => {
    sockets.length = 0;
    vi.stubGlobal('WebSocket', class { constructor(url: string) { sockets.push(url); } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('talks to nobody on any page, and names a room only when she enters it', () => {
    const { choices } = open({ online: true });
    go('[data-go="map"]', '[data-go="type"]', '[data-go="room"]');
    q<HTMLInputElement>('[data-field="code"]').value = 'no';
    go('[data-do="enter-room"]');
    expect(q('.m-note').textContent).toContain('3 to 24 letters');
    q<HTMLInputElement>('[data-field="code"]').value = ' Red-Ant-7 ';
    go('[data-do="enter-room"]');
    q<HTMLInputElement>('[data-field="name"]').value = 'Koa';
    expect([choices, sockets]).toEqual([[], []]);
    go('[data-do="made"]');
    expect(choices).toMatchObject([{ place: { mode: 'room', room: 'red-ant-7' }, name: 'Koa' }]);
    expect(sockets).toEqual([]);
  });

  it('never happens in a world of her own', async () => {
    const { openLocalWorld } = await import('../../src/game/net/link');
    const link = openLocalWorld({ identity: { playerId: 'p-test1', name: 'Koa', kind: 'worker', speciesId: 'solenopsis-invicta', nest: 'n:0' }, settings: loadWorldSettings('first'), saved: null, keep: () => undefined });
    link.close();
    expect(sockets).toEqual([]);
  });

  it('is offered for private rooms with the game’s server, and for everybody once there are servers', () => {
    const off = (more: Partial<MenuOptions>): boolean[] => {
      open(more);
      go('[data-go="map"]', '[data-go="type"]');
      return [...document.querySelectorAll<HTMLButtonElement>('.m-bar')].map((b) => b.disabled);
    };
    expect(off({})).toEqual([false, true, true]);
    expect(off({ online: true })).toEqual([false, false, true]);
    expect(words('.m-tag')).toEqual(['Coming soon']);
    expect(off({ online: true, servers: [] })).toEqual([false, false, false]);
  });

  it('lists servers with players, ping, rules and settings, the full ones last', () => {
    const server = (name: string, more: Partial<ServerInfo>): ServerInfo => ({ room: name.toLowerCase(), name, players: 3, most: 20, ping: 40, rules: 'pve', settings: [], ...more });
    const { choices } = open({ online: true, servers: [server('Full', { players: 20, ping: 10 }), server('Slow', { ping: 180, players: 12, settings: ['Harvest ×2'] }), server('New', { ping: null }), server('Near', { rules: 'pvp', ping: 25 })] });
    go('[data-go="map"]', '[data-go="type"]', '[data-go="servers"]');
    expect(words('.m-server b')).toEqual(['Near', 'Slow', 'New', 'Full']);
    expect(words('.m-server')[1]).toContain('PvE · Harvest ×2');
    expect(words('.m-server')[1]).toContain('12 / 20');
    go('[data-sort="players"]');
    expect(words('.m-server b')).toEqual(['Slow', 'Near', 'New', 'Full']);
    go('[data-rules="pvp"]');
    expect(words('.m-server b')).toEqual(['Near']);
    go('[data-server="near"]', '[data-do="unmake"]');
    expect(q('.m-head h2').textContent).toBe('Official Servers');
    expect([choices, sockets]).toEqual([[], []]);
  });
});

describe('her creatures', () => {

  it('shows everybody, and plays whoever was tapped', () => {
    two();
    const { choices } = open();
    enter();
    expect(words('.m-card > span:first-of-type b')).toEqual(['Brick', 'Cinder']);
    expect(q('.m-card[aria-pressed="true"] b').textContent).toBe('Cinder');
    go('.m-card');
    expect(q('.m-card[aria-pressed="true"] b').textContent).toBe('Brick');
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
    expect(words('.m-card > span:first-of-type b')).toEqual(['Brick', 'Cinder']);
    go('[data-do="more"]', '[data-yes]');
    expect([words('.m-card > span:first-of-type b'), q('.m-modal').hidden]).toEqual([['Brick'], true]);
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
    expect(q('.m-card[aria-pressed="true"] b').textContent).toBe('Ash <b>');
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
    go('[data-do="made"]');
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
    go('[data-do="unmake"]', '.m-back');
    expect([stage.dispose.mock.calls.length, menu.element.classList.contains('is-live')]).toEqual([1, false]);
  });
});

describe('worlds', () => {
  it('can be added, named and let go of', () => {
    two();
    const { roster } = open();
    go(...toWorlds, '[data-do="new-world"]');
    q<HTMLInputElement>('[data-field="ask"]').value = 'Test colony';
    go('[data-yes]');
    expect(roster.worlds.map((w) => w.name)).toEqual(['Kauaʻi', 'Test colony']);
    // Nobody is in it yet, so the next thing is somebody for it.
    expect(q('.m-name h2').textContent).toBe('Create Creature');
    go('[data-do="unmake"]', '[data-go="saves"]');
    (document.querySelectorAll('[data-erase]')[1] as HTMLElement).click();
    go('[data-yes]');
    expect(roster.worlds.map((w) => w.name)).toEqual(['Kauaʻi']);
    expect(roster.charactersIn(HOME)).toHaveLength(2);
  });

});

describe('typing on a phone', () => {
  it('shows only the box while the keyboard is up, and Return puts it away, but not while a word is still being composed', () => {
    vi.useFakeTimers();
    const { menu } = open();
    enter();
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
    go('.set-page:not([hidden]) [data-choice="floating"]');
    expect(new MineBox().now.stick).toBe('floating');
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
    go('[data-go="map"]');
    updates.found({ commit: 'bbbbbbb', version: '3.0.61' });
    expect(q('.m-modal').hidden).toBe(true);
    go('[data-go="home"]');
    expect(words('.m-modal h3')).toEqual(['Update ready']);
  });
});
