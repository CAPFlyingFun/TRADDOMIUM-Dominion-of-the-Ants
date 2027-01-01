// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Places of its own, so that the island's may be moved, added to and renamed.
vi.mock('../../src/game/data/beacons.json', () => ({
  default: {
    revision: 1,
    beacons: [
      { name: 'b:kealia.0', region: 'kealia', wx: 2553077, wz: -914732 }, { name: 'b:kealia.1', region: 'kealia', wx: 2551077, wz: -880732 },
      { name: 'b:lihue.0', region: 'lihue', wx: 1900000, wz: 700000 }, { name: 'b:lihue.2', region: 'lihue', wx: 1950000, wz: 700000 }, { name: 'b:kawaikini.0', region: 'kawaikini', wx: 500000, wz: -100000 },
    ],
  },
}));

const { world } = await import('../../src/engine/world/coords');
const { newBody } = await import('../../src/game/ants/body');
const { cockpit } = await import('../../src/game/controls/cockpit');
const { Controls } = await import('../../src/game/controls/Controls');
const { Hud } = await import('../../src/game/controls/Hud');
const { MineBox } = await import('../../src/game/mine');
const { goalsOf } = await import('../../src/game/controls/TravelPage');
const { grownLife } = await import('../../src/game/life/life');
const { HOME } = await import('../../src/game/nest/site');
const { newProfile } = await import('../../src/game/quest/profile');
const { SettingsBox } = await import('../../src/game/settings');
const { beaconWords, farWords, wayWords } = await import('../../src/game/ui/placeNames');
const { WayFinder } = await import('../../src/game/ui/ways');
const { placeHere: placeAt } = await import('../../src/game/travel/travel');
type Hud = InstanceType<typeof Hud>;
type HudFrame = Parameters<Hud['update']>[0];
type Ways = NonNullable<HudFrame['ways']>;

const KNOWN = ['b:kealia.0', 'b:lihue.0', 'b:lihue.2'];
const home = (): Ways => ({ from: 'n:0', here: HOME, home: 'n:0', known: KNOWN });
let ui: HTMLElement, host: HTMLElement, hud: Hud;
const asked: string[] = [];
const q = <E extends HTMLElement>(what: string): E => document.querySelector(what) as E;
const words = (what: string): string[] => [...document.querySelectorAll(what)].map((e) => e.textContent ?? '');

function update(more: Partial<HudFrame>): void {
  hud.update({
    body: newBody('worker', HOME, 0), life: { ...grownLife('a1', 'worker'), home: 'n:0' }, end: null, topSpeed: 18, place: 'BJ22-b5', clock: '', link: { state: 'solo', players: 1, roundTripMs: null, refused: 0 }, fps: 60, slowest: 41, sharpness: '',
    triangles: { seen: 0, shade: 0 }, loadingSquares: 0, arrived: 1, ...more,
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance'] });
  localStorage.clear();
  asked.length = 0;
  document.body.innerHTML = '<div id="app"></div><div id="ui"></div>';
  ui = q('#ui');
  host = q('#app');
  hud = new Hud({ settings: new SettingsBox(), changeSetting: () => {}, onLeave: () => {}, onTravel: (to) => asked.push(to), version: 'v' });
  ui.append(hud.element);
});
afterEach(() => {
  hud.dispose();
  vi.useRealTimers();
});

describe('where she could go from', () => {
  it('is a beacon she stands at, or her own nest, and nowhere else', () => {
    expect(placeAt(HOME, 'n:0')).toBe('n:0');
    expect(placeAt(world(HOME.wx + 59, HOME.wz), 'n:0')).toBe('n:0');
    expect(placeAt(world(HOME.wx + 61, HOME.wz), 'n:0')).toBeNull();
    expect(placeAt(world(1900030, 700030), 'n:0')).toBe('b:lihue.0');
  });

  it('is told anew only when something about it changes', () => {
    const profile = newProfile(), finder = new WayFinder(() => KNOWN);
    const first = finder.look(HOME, 'n:0', profile);
    expect(first).toMatchObject({ from: 'n:0', home: 'n:0', known: KNOWN });
    expect(finder.look(world(HOME.wx + 20, HOME.wz), 'n:0', profile)).toBe(first);
    expect(finder.look(HOME, 'n:0', newProfile())).not.toBe(first);
    expect(finder.look(HOME, 'n:0', profile, { kealia: 2 }, 5)).toMatchObject({ players: { kealia: 2 }, everybody: 5 });
    expect(finder.look(world(0, 0), 'n:0', profile)).toBeNull();
  });

  it('is nothing at home while she knows no way, but from a beacon there is always the way home', () => {
    const finder = new WayFinder(() => []);
    expect(finder.look(HOME, 'n:0', newProfile())).toBeNull();
    const far = finder.look(world(1900000, 700000), 'n:0', newProfile())!;
    expect(goalsOf(far).map((g) => g.name)).toEqual(['n:0']);
  });
});

describe('the Travel button', () => {
  const button = (): HTMLElement => q('[data-button="slot-5"]');

  it('is quieter while there is no way, says where there is one, and opens the page', () => {
    const c = new Controls(host, new MineBox()), tap = (): void => {
      button().dispatchEvent(Object.assign(new MouseEvent('pointerdown', { bubbles: true, clientX: 700, clientY: 300 }), { pointerId: 1, pointerType: 'touch' }));
      window.dispatchEvent(Object.assign(new MouseEvent('pointerup', { bubbles: true, clientX: 700, clientY: 300 }), { pointerId: 1, pointerType: 'touch' }));
      c.read();
    };
    update({});
    c.read();
    expect([button().dataset.state, button().getAttribute('aria-label')]).toEqual(['far', 'Travel']);
    tap();
    expect([cockpit.wantsAway, cockpit.notice]).toEqual([false, expect.stringMatching(/beacon/)]);
    cockpit.travel = true;
    c.read();
    expect(button().dataset.state).toBe('ready');
    tap();
    update({ ways: home() });
    expect([q('.travel').hidden, cockpit.panelOpen]).toEqual([false, true]);
    c.dispose();
  });

  it('opens nothing when she is gone from there by then', () => {
    cockpit.wantsAway = true;
    update({ ways: null });
    expect([q('.panel').hidden, cockpit.wantsAway]).toEqual([true, false]);
  });
});

describe('the page', () => {
  const open = (ways: Ways): void => {
    cockpit.wantsAway = true;
    update({ ways });
  };

  it('lists where she can go, home first and then the nearest, and not where she is', () => {
    open({ ...home(), from: 'b:lihue.0', here: world(1900000, 700000) });
    expect(words('.travel-list strong')).toEqual(['Home', 'Līhuʻe Plain · Beacon 3', 'Keālia Strand']);
    expect(words('.travel-list span')).toEqual(['17.4 km', '500 m', '17.4 km']);
    expect(words('.travel-list small')[0]).toBe('Keālia Strand · First nest');
    q('.travel .set-back').click();
    open(home());
    expect(words('.travel-list strong')).toEqual(['Keālia Strand', 'Līhuʻe Plain · Beacon 3', 'Līhuʻe Plain']);
  });

  it('shows what she doesn’t know as faint dots, and names none of it', () => {
    open(home());
    expect(document.querySelectorAll('.travel .map-faint')).toHaveLength(2);
    expect(q('.travel').textContent).not.toMatch(/Kawaikini|Beacon 2/);
  });

  it('counts players only where it knows', () => {
    open(home());
    expect([q('.travel-all').textContent, words('.travel-list small')]).toEqual(['', ['', '', '']]);
    update({ ways: { ...home(), players: { kealia: 1, lihue: 4 }, everybody: 5 } });
    expect(q('.travel-all').textContent).toBe('5 players on the island');
    expect(words('.travel-list small')).toEqual(['1 player in the region', '4 players in the region', '4 players in the region']);
  });

  it('sends her to the one she chose, and Back sends her nowhere', () => {
    open(home());
    q('.travel .set-back').click();
    expect([asked, q('.panel').hidden, cockpit.panelOpen]).toEqual([[], true, false]);
    open(home());
    q('[data-to="b:lihue.2"]').click();
    expect(q('[data-to="b:lihue.2"]').getAttribute('aria-checked')).toBe('true');
    q('.travel-go').click();
    expect([asked, q('.panel').hidden]).toEqual([['b:lihue.2'], true]);
  });

  it('leaves nothing behind when it is closed, however often', () => {
    update({ ways: home() });
    const count = (): number => document.querySelectorAll('*').length, before = count();
    for (let i = 0; i < 50; i++) {
      open(home());
      expect(count()).toBeGreaterThan(before);
      q('.travel .set-back').click();
    }
    expect(count()).toBe(before);
  });
});

describe('on the way', () => {
  const pass = (seconds: number, more: Partial<HudFrame>): void => {
    for (let i = 0; i < seconds * 10; i++) {
      vi.advanceTimersByTime(100);
      update(more);
    }
  };

  it('says where to and how far the ground there is, and lifts when she is there', () => {
    const view = q('.hud-journey'), bar = q('.journey-track > div');
    pass(0.1, {});
    expect(view.hidden).toBe(true);
    pass(0.1, { journey: { to: 'b:lihue.0', share: 0.25 } });
    expect([view.hidden, view.querySelector('p')?.textContent, bar.style.transform]).toEqual([false, 'On the way to Līhuʻe Plain', 'scaleX(0.250)']);
    pass(0.1, { journey: { to: 'b:lihue.0', share: 1 } });
    expect(bar.style.transform).toBe('scaleX(1.000)');
    pass(0.2, {});
    expect([view.hidden, view.classList.contains('is-going')]).toEqual([false, true]);
    pass(0.5, {});
    expect(view.hidden).toBe(true);
    pass(0.1, { journey: { to: 'n:0', share: 0 } });
    expect([view.hidden, view.classList.contains('is-going'), view.querySelector('p')?.textContent, bar.style.transform]).toEqual([false, false, 'On the way home', 'scaleX(0.000)']);
  });
});

describe('what places are called', () => {
  it('is words, never their names in a save', () => {
    expect(['b:lihue.0', 'b:kealia.1', 'b:nowhere.0'].map(beaconWords)).toEqual(['Līhuʻe Plain', 'Keālia Strand · Beacon 2', '']);
    expect(wayWords('n:0')).toBe('On the way home');
    expect([30, 2000, 99_400, 99_900, 1_420_000].map(farWords)).toEqual(['1 m', '20 m', '994 m', '1.0 km', '14.2 km']);
  });
});
