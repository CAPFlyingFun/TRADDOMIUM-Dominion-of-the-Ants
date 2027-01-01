// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newBody } from '../../src/game/ants/body';
import type { AntKindId } from '../../src/game/ants/kinds';
import { clearCockpit, cockpit } from '../../src/game/controls/cockpit';
import { Controls } from '../../src/game/controls/Controls';
import { Hud, linkWords, type HudFrame } from '../../src/game/controls/Hud';
import { designText, parseDesign } from '../../src/game/controls/design';
import { LayoutBox } from '../../src/game/controls/layout';
import { motion } from '../../src/game/controls/motion';
import { shareOfPush } from '../../src/game/controls/thumbs';
import { snapped, stepped, valueText } from '../../src/game/controls/widgets';
import { type AntDetail, PRESETS, REFLECTION_WORDS } from '../../src/game/graphics';
import { parseSettings, settingsText } from '../../src/game/settingsFile';
import { SettingsScreen } from '../../src/game/controls/SettingsScreen';
import { MineBox, MY_DEFAULTS, MY_DIALS, NIGHT_DIALS, readMine } from '../../src/game/mine';
import { REACHES } from '../../src/game/ground/reach';
import { grownLife, newLife } from '../../src/game/life/life';
import { putIn } from '../../src/game/life/crop';
import type { LinkStatus } from '../../src/game/net/link';
import type { Trial } from '../../src/game/net/protocol';
import { DEFAULT_SETTINGS, SETTING_SPECS, SettingsBox, type SettingId } from '../../src/game/settings';

const SOLO: LinkStatus = { state: 'solo', players: 1, roundTripMs: null, refused: 0 };

/** jsdom has no PointerEvent. A mouse event with the finger's number on it is the same to the page. */
function touch(target: EventTarget, type: string, id: number, x: number, y: number, more: PointerEventInit = {}): void {
  const e = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true });
  target.dispatchEvent(Object.assign(e, { pointerId: id, pointerType: 'touch', ...more }));
}

function hudFrame(kind: AntKindId = 'worker', more: Partial<HudFrame> = {}): HudFrame {
  return { body: newBody(kind, world(0, 0), 0), life: grownLife('a1', kind), end: null, topSpeed: 18, place: 'BJ22-b5', clock: '9:00 AM', link: SOLO, fps: 60, slowest: 41, sharpness: '2x', triangles: { seen: 456_637, shade: 38_966 }, loadingSquares: 0, arrived: 1, ...more };
}

let host: HTMLElement;
let ui: HTMLElement;
const open: { dispose(): void }[] = [];

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '<div id="app"><canvas></canvas></div><div id="ui"></div>';
  host = document.getElementById('app') as HTMLElement;
  ui = document.getElementById('ui') as HTMLElement;
  Object.defineProperty(window, 'innerWidth', { value: 932, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: 430, configurable: true });
});
afterEach(() => {
  for (const o of open.splice(0)) o.dispose();
  vi.useRealTimers();
});

/** Here it is about the controls as such, and a stick that comes to the thumb. The big buttons, the pill and the hotbar are `hotbarScreen.test.ts`. */
function each(): MineBox {
  const mine = new MineBox();
  mine.change({ stick: 'floating' });
  return mine;
}
/** The stick as big as it was up to v3.0.56, and where: what follows is reckoned with that. */
function grownStick(): LayoutBox {
  const layout = new LayoutBox();
  layout.put('stick', { x: 79, y: 351 }, 0.75);
  return layout;
}
function thumbs(mine = each(), layout = grownStick()): Controls {
  const c = new Controls(host, mine, layout);
  open.push(c);
  return c;
}
function screen(box = new SettingsBox(), change: (id: string, v: number) => void = (id, v) => box.set(id as SettingId, v), onLeave = () => {}): Hud {
  const h = new Hud({ settings: box, changeSetting: change, onLeave, version: 'v3.0.0 · test' });
  ui.append(h.element);
  open.push(h);
  return h;
}
const pick = (name: string): HTMLElement => host.querySelector(`.picker${name && `-${name}`}`) as HTMLElement;
const pace = (id: string): HTMLElement => host.querySelector(`[data-button="pace-${id}"]`) as HTMLElement;
const chosen = (): string[] => [...host.querySelectorAll<HTMLElement>('.pace.is-on')].map((g) => g.dataset.button ?? '');
/** A quick tap on something in the pace picker. */
const tapPace = (id: string, finger = 1): void => {
  touch(pace(id), 'pointerdown', finger, 466, 375);
  touch(window, 'pointerup', finger, 467, 376);
};
const button = (id: string): HTMLButtonElement => host.querySelector(`[data-button="${id}"]`) as HTMLButtonElement;
const part = (name: string): HTMLElement => ui.querySelector(`.${name}`) as HTMLElement;

describe('nothing leaves her walking', () => {
  const walkOff = (c: Controls): void => {
    touch(host, 'pointerdown', 1, 150, 250);
    touch(window, 'pointermove', 1, 150, 170);
    expect(c.read().moveY).toBe(1);
  };

  it.each([
    ['the finger lifts', () => touch(window, 'pointerup', 1, 150, 190)],
    ['the finger slides off the screen', () => touch(window, 'pointercancel', 1, 0, 190)],
    ['the phone takes the touch', () => window.dispatchEvent(new Event('blur'))],
    ['the phone is turned', () => window.dispatchEvent(new Event('orientationchange'))],
    ['the app is put away', () => window.dispatchEvent(new Event('pagehide'))],
    ['the page is hidden', () => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    }],
    ['the lift was never heard, and the glass is empty', () => window.dispatchEvent(Object.assign(new Event('touchend'), { touches: [] }))],
    ['the lift was never heard, and one new finger lands alone', () => {
      touch(host, 'pointerdown', 9, 700, 100);
      host.dispatchEvent(Object.assign(new Event('touchstart', { bubbles: true, cancelable: true }), { touches: [{}] }));
    }],
    ['the menu opens', () => {
      cockpit.panelOpen = true;
    }],
  ])('%s', (_, end) => {
    const c = thumbs();
    walkOff(c);
    end();
    const f = c.read();
    expect([f.moveX, f.moveY]).toEqual([0, 0]);
    // And a finger that is still down doesn't bring it back.
    cockpit.panelOpen = false;
    touch(window, 'pointermove', 1, 150, 150);
    expect(c.read().moveY).toBe(0);
  });

  it('lets go of a held key too', () => {
    const c = thumbs();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    expect(c.read().moveY).toBe(1);
    window.dispatchEvent(new Event('blur'));
    expect(c.read().moveY).toBe(0);
  });
});

describe('the buttons', () => {
  it('show only what this ant can do right now', () => {
    const c = thumbs();
    const h = screen();
    h.update(hudFrame('worker'));
    c.read();
    expect(button('rise').hidden).toBe(true);
    expect(button('jump').hidden).toBe(false);
    expect(button('jump').textContent?.trim()).toBe('Hop');
    expect(pick('name').textContent).toBe('Scout');

    h.update(hudFrame('flyer'));
    c.read();
    expect(button('rise').hidden).toBe(false);
    expect(button('rise').textContent).toBe('Fly');
    expect(button('jump').hidden).toBe(false);
    expect(button('land').hidden).toBe(true);

    const body = newBody('flyer', world(0, 0), 50);
    body.mode = 'air';
    h.update(hudFrame('flyer', { body }));
    c.read();
    expect(button('rise').textContent).toBe('Up');
    expect(button('jump').textContent?.trim()).toBe('Down');
    expect(button('land').hidden).toBe(false);
    // The paces are for her feet: up here there is nothing to open.
    expect(pick('name').textContent).toBe('Flying');
    tapPace('menu');
    expect(pick('tray').hidden).toBe(true);
  });

  it('take off once for a tap, then climb while held', () => {
    const c = thumbs();
    cockpit.flies = true;
    touch(button('rise'), 'pointerdown', 1, 700, 250);
    expect(button('rise').classList.contains('is-down')).toBe(true);
    let f = c.read();
    expect(f.fly).toBe(true);
    expect(f.lift).toBe(0);
    cockpit.flying = true;
    f = c.read();
    expect(f.fly).toBe(false);
    expect(f.lift).toBe(1);
    touch(window, 'pointerup', 1, 700, 250);
    expect(c.read().lift).toBe(0);
    expect(button('rise').classList.contains('is-down')).toBe(false);
    touch(button('land'), 'pointerdown', 2, 780, 250);
    expect(c.read().fly).toBe(true);
    expect(c.read().fly).toBe(false);
  });

  it('hop on her feet and go down in the air from the same place, never the one for the other', () => {
    const c = thumbs();
    cockpit.flies = true;
    touch(button('jump'), 'pointerdown', 1, 780, 330);
    expect(c.read()).toMatchObject({ jump: true, lift: 0 });
    touch(window, 'pointerup', 1, 780, 330);
    cockpit.flying = true;
    c.read();
    touch(button('jump'), 'pointerdown', 2, 780, 330);
    expect(c.read()).toMatchObject({ jump: false, lift: -1 });
    // Held until she is down: she does not hop off again by herself.
    cockpit.flying = false;
    expect(c.read()).toMatchObject({ jump: false, lift: 0 });
    touch(window, 'pointerup', 2, 780, 330);
    expect(c.read()).toMatchObject({ jump: false, lift: 0 });
  });

  it('open the two ways to see with a tap on View, and each is a tap more', () => {
    const c = thumbs(), tray = document.querySelector('.view-tray') as HTMLElement;
    const tap = (id: string): void => {
      touch(button(id), 'pointerdown', 3, 700, 30);
      touch(window, 'pointerup', 3, 700, 30);
    };
    expect(tray.hidden).toBe(true);
    tap('view');
    expect([tray.hidden, c.read().switchView]).toEqual([false, false]);
    tap('sees-eyes');
    expect(c.read().switchView).toBe(true);
    expect(c.read().switchView).toBe(false);
    // Night Vision goes on and off, the menu stays, and it is hers for next time.
    tap('sees-night');
    c.read();
    expect([tray.hidden, button('sees-night').getAttribute('aria-pressed'), new MineBox().now.night]).toEqual([false, 'true', true]);
    tap('sees-night');
    c.read();
    expect([button('sees-night').getAttribute('aria-pressed'), new MineBox().now.night]).toEqual(['false', false]);
    tap('view');
    expect(tray.hidden).toBe(true);
  });

  it('open the five paces with a tap, pick one, close them, and keep the choice for next time', () => {
    const c = thumbs();
    const h = screen();
    h.update(hudFrame());
    c.read();
    expect(pick('tray').hidden).toBe(true);
    expect(chosen()).toEqual(['pace-scout']);
    for (const [id, name] of [['creep', 'Creep'], ['rush', 'Rush'], ['scout', 'Scout']]) {
      tapPace('menu');
      expect(pick('tray').hidden).toBe(false);
      expect(pick('pill').getAttribute('aria-expanded')).toBe('true');
      tapPace(id);
      expect(pick('tray').hidden).toBe(true);
      c.read();
      expect(chosen()).toEqual([`pace-${id}`]);
      expect(pick('name').textContent).toBe(name);
      expect(new MineBox().now.pace).toBe(id);
    }
    // Neither tap ever walks her.
    expect(c.read()).toMatchObject({ moveX: 0, moveY: 0 });
    // A second tap on the pill puts them away.
    tapPace('menu');
    tapPace('menu');
    expect(pick('tray').hidden).toBe(true);
    // On a computer: C for the next, Z for the one before.
    const key = (code: string): void => void window.dispatchEvent(new KeyboardEvent('keydown', { code }));
    key('KeyC');
    c.read();
    expect(chosen()).toEqual(['pace-march']);
    key('KeyC');
    key('KeyC');
    c.read();
    expect(chosen()).toEqual(['pace-creep']);
    for (let i = 0; i < 3; i += 1) key('KeyZ');
    c.read();
    expect(chosen()).toEqual(['pace-scout']);
    c.dispose();
    thumbs().read();
    expect(chosen()).toEqual(['pace-scout']);
  });

  it('say what each pace is for this ant in this world', () => {
    const c = thumbs();
    const box = new SettingsBox();
    const h = screen(box);
    const words = (kind: AntKindId): string[] => {
      for (let i = 0; i < 6; i++) h.update(hudFrame(kind));
      c.read();
      return [...host.querySelectorAll('.pace small')].map((e) => e.textContent ?? '');
    };
    expect(words('worker')).toEqual(['0.5 cm/s', '2 cm/s', '5 cm/s', '10 cm/s', '16 cm/s']);
    expect(words('soldier')).toEqual(['0.4 cm/s', '1.6 cm/s', '4 cm/s', '8 cm/s', '12.8 cm/s']);
    expect(words('flyer')).toEqual(['0.35 cm/s', '1.4 cm/s', '3.5 cm/s', '7 cm/s', '11.2 cm/s']);
    // A slider in Settings is heard at once.
    box.set('marchSpeed', 12);
    expect(words('worker')[3]).toBe('12 cm/s');
  });

  it('put the paces away for any other touch, which does what it came for', () => {
    const c = thumbs();
    c.read();
    tapPace('menu');
    touch(host, 'pointerdown', 5, 700, 200);
    touch(window, 'pointermove', 5, 760, 200);
    expect(pick('tray').hidden).toBe(true);
    expect(c.read().turn).toBeGreaterThan(0.3);
    // With the other thumb on the stick all the while, they open and are picked from.
    touch(host, 'pointerdown', 1, 150, 300);
    touch(window, 'pointermove', 1, 150, 215);
    tapPace('menu', 2);
    expect(pick('tray').hidden).toBe(false);
    expect(chosen()).toEqual(['pace-scout']);
    tapPace('forage', 2);
    expect(c.read().moveY).toBeCloseTo(1, 5);
    expect(chosen()).toEqual(['pace-forage']);
    // And the menu puts them away too.
    tapPace('menu', 2);
    cockpit.panelOpen = true;
    c.read();
    expect(pick('tray').hidden).toBe(true);
  });

  it('let a thumb that lands on the pill and slides walk her, without opening it', () => {
    const c = thumbs();
    c.read();
    touch(pace('menu'), 'pointerdown', 1, 380, 300);
    for (let y = 295; y >= 225; y -= 5) touch(window, 'pointermove', 1, 380, y);
    expect(c.read().moveY).toBeCloseTo(1, 5);
    expect(host.querySelector<HTMLElement>('.stick')?.style.transform).toContain('translate(380px, 300px)');
    touch(window, 'pointerup', 1, 380, 225);
    expect(c.read()).toMatchObject({ moveY: 0, locked: false });
    expect(pick('tray').hidden).toBe(true);
  });

  it('show how fast she really is, which pace that is, and dim those her breath doesn’t let her go at', () => {
    const c = thumbs();
    const h = screen();
    const body = newBody('worker', world(0, 0), 0);
    const now = (speed: number, most = 5): string[] => {
      Object.assign(body, { speed });
      cockpit.most = most;
      for (let i = 0; i < 60; i++) {
        h.update(hudFrame('worker', { body }));
        c.read();
      }
      return [...host.querySelectorAll<HTMLElement>('.pace.is-now')].map((g) => g.dataset.button ?? '');
    };
    expect(now(0)).toEqual([]);
    expect(pick('speed').textContent).toBe('0 cm/s');
    expect(now(0.5)).toEqual(['pace-creep']);
    expect(pick('speed').textContent).toBe('0.5 cm/s');
    expect(now(5)).toEqual(['pace-scout']);
    expect(now(16)).toEqual(['pace-rush']);
    expect(pick('speed').textContent).toBe('16.0 cm/s');
    const dimmed = (): string[] => ['creep', 'forage', 'scout', 'march', 'rush'].filter((name) => pace(name).classList.contains('is-resting'));
    expect(dimmed()).toEqual([]);
    expect(now(5, 3)).toEqual(['pace-scout']);
    expect(dimmed()).toEqual(['march', 'rush']);
    // On her way back up a pace is hers again as soon as she is given any of it.
    now(7, 3.4);
    expect(dimmed()).toEqual(['rush']);
  });

  it('let a mouse take hold of the stick itself, and look round everywhere else', () => {
    const c = thumbs();
    c.read();
    const mouse = { pointerType: 'mouse' };
    touch(host, 'pointerdown', 1, 94, 338, mouse);
    touch(window, 'pointermove', 1, 94, 338 - 75, mouse);
    expect(c.read()).toMatchObject({ moveY: 1, turn: 0 });
    touch(window, 'pointerup', 1, 94, 263, mouse);
    expect(c.read().moveY).toBe(0);
    touch(host, 'pointerdown', 1, 300, 150, mouse);
    touch(window, 'pointermove', 1, 360, 150, mouse);
    const f = c.read();
    expect(f.moveY).toBe(0);
    expect(f.turn).toBeGreaterThan(0.3);
  });

  it('hop with Space, unless she has wings', () => {
    const c = thumbs();
    const space = (): void => void window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }));
    space();
    expect(c.read()).toMatchObject({ jump: true, fly: false });
    expect(c.read().jump).toBe(false);
    cockpit.flies = true;
    space();
    expect(c.read()).toMatchObject({ jump: false, fly: true });
  });

  it('keep a computer playable', () => {
    const c = thumbs();
    cockpit.flies = true;
    const key = (type: string, code: string): boolean => window.dispatchEvent(new KeyboardEvent(type, { code, cancelable: true }));
    key('keydown', 'KeyW');
    key('keydown', 'KeyD');
    key('keydown', 'KeyQ');
    // Space may not scroll the page.
    expect(key('keydown', 'Space')).toBe(false);
    key('keydown', 'KeyV');
    const f = c.read();
    expect(Math.hypot(f.moveX, f.moveY)).toBeCloseTo(1, 6);
    expect(f.moveX).toBeGreaterThan(0.7);
    expect(f).toMatchObject({ lift: -1, fly: true, switchView: true });
    host.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }));
    touch(host, 'pointerdown', 5, 100, 100, { pointerType: 'mouse' });
    touch(window, 'pointermove', 5, 150, 100, { pointerType: 'mouse' });
    const g = c.read();
    expect(g.zoom).toBeGreaterThan(1);
    expect(g.turn).toBeGreaterThan(0);
  });

  it('refuse the touch itself, so Safari can’t zoom, select or swipe back', () => {
    thumbs();
    for (const type of ['touchstart', 'contextmenu']) {
      const e = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { touches: [{}] });
      (host.firstElementChild as Element).dispatchEvent(e);
      expect(e.defaultPrevented).toBe(true);
    }
  });
});

describe('a fixed stick, and a floating one', () => {
  const ring = (): string => (host.querySelector('.stick') as HTMLElement).style.transform, away = (): boolean => (host.querySelector('.stick') as HTMLElement).classList.contains('is-away');
  const stuck = (stick: 'fixed' | 'floating'): { c: Controls; mine: MineBox } => {
    const mine = each();
    mine.change({ stick });
    const c = thumbs(mine);
    c.read();
    return { c, mine };
  };
  // Its middle is at 79, 351, and it is 75 to the rim.
  it('is fixed to begin with', () => {
    expect(new MineBox().now.stick).toBe('fixed');
    expect(readMine({ stick: 'elsewhere' }).stick).toBe('fixed');
    expect(readMine({ stick: 'floating' }).stick).toBe('floating');
  });
  it('fixed it never leaves its place, is always to be seen, and goes by where on it the thumb is', () => {
    const { c } = stuck('fixed'), place = ring();
    expect(away()).toBe(false);
    touch(host, 'pointerdown', 1, 79, 291);
    expect(ring()).toBe(place);
    // Right where it was put down: 60 up of 75.
    expect(c.read()).toMatchObject({ moveX: 0, moveY: expect.closeTo(0.8, 5), turn: 0 });
    touch(window, 'pointermove', 1, 154, 351);
    expect(ring()).toBe(place);
    expect(c.read()).toMatchObject({ moveX: expect.closeTo(1, 5), moveY: expect.closeTo(0, 5) });
    touch(window, 'pointerup', 1, 154, 351);
    expect([c.read().moveX, ring(), away()]).toEqual([0, place, false]);
  });
  it('fixed it leaves the rest of that side for looking round, up by her portrait above all, but takes a thumb right beside it', () => {
    const { c } = stuck('fixed'), place = ring();
    touch(host, 'pointerdown', 1, 90, 80);
    touch(window, 'pointermove', 1, 130, 80);
    const looks = c.read();
    expect([looks.moveX, looks.moveY]).toEqual([0, 0]);
    expect(looks.turn).toBeGreaterThan(0);
    expect(ring()).toBe(place);
    touch(window, 'pointerup', 1, 130, 80);
    touch(host, 'pointerdown', 2, 175, 351);
    expect(c.read()).toMatchObject({ moveX: expect.closeTo(1, 5) });
  });
  it('floating it isn’t there until a thumb lands anywhere on that half, comes up under it, and is gone again', () => {
    const { c } = stuck('floating');
    expect(away()).toBe(true);
    touch(host, 'pointerdown', 1, 460, 200);
    expect([away(), ring()]).toEqual([false, expect.stringMatching(/^translate\(460px, 200px\)/)]);
    expect(c.read()).toMatchObject({ moveX: 0, moveY: 0 });
    touch(window, 'pointermove', 1, 460, 120);
    expect(c.read().moveY).toBe(1);
    touch(window, 'pointerup', 1, 460, 120);
    expect(away()).toBe(true);
    // On the other half she looks round.
    touch(host, 'pointerdown', 2, 480, 200);
    expect(away()).toBe(true);
  });
  it('floating it shows while the controls are arranged, and the choice counts at once', () => {
    const { c, mine } = stuck('floating');
    cockpit.panelOpen = cockpit.editing = true;
    c.read();
    expect(away()).toBe(false);
    cockpit.panelOpen = cockpit.editing = false;
    c.read();
    expect(away()).toBe(true);
    mine.change({ stick: 'fixed' });
    c.read();
    expect(away()).toBe(false);
  });
  it('fixed it locks at its padlock too, which stays over it', () => {
    const { c } = stuck('fixed'), place = ring();
    touch(host, 'pointerdown', 1, 79, 351);
    touch(window, 'pointermove', 1, 79, 235);
    touch(window, 'pointerup', 1, 79, 235);
    expect(c.read()).toMatchObject({ locked: true, moveY: 1 });
    expect(ring()).toBe(place);
    // Pulled back from wherever the thumb is put down on it, she stops.
    touch(host, 'pointerdown', 2, 79, 390);
    expect(c.read().locked).toBe(true);
    touch(window, 'pointermove', 2, 79, 428);
    expect(c.read().locked).toBe(false);
  });
});

describe('the movement lock', () => {
  /** A thumb that has gone up the lane and is on the padlock. */
  const onPadlock = (c: Controls): void => {
    c.read();
    touch(host, 'pointerdown', 1, 150, 260);
    for (let y = 250; y >= 150; y -= 10) touch(window, 'pointermove', 1, 150, y);
    expect(host.querySelector('.stick')?.classList.contains('is-ready')).toBe(true);
    expect(c.read()).toMatchObject({ locked: false, moveY: 1 });
  };
  const lockIt = (c: Controls): void => {
    onPadlock(c);
    touch(window, 'pointerup', 1, 150, 150);
    // The phone's own list of fingers follows, and is empty.
    window.dispatchEvent(Object.assign(new Event('touchend'), { touches: [] }));
    later += 1000;
  };
  /** Milliseconds the clock is ahead: a thumb takes a moment between two touches. */
  let later = 0;
  beforeEach(() => {
    const real = performance.now.bind(performance);
    later = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => real() + later);
  });
  afterEach(() => void vi.restoreAllMocks());
  const stick = (): HTMLElement => host.querySelector('.stick') as HTMLElement;
  /** Where the stick and its padlock are drawn. */
  const standing = (): [string, string] => [stick().style.transform, stick().style.getPropertyValue('--lock-at')];
  const key = (type: string, code: string): void => void window.dispatchEvent(new KeyboardEvent(type, { code, cancelable: true }));
  const slide = (id: number, dx: number, dy: number): void => {
    touch(host, 'pointerdown', id, 150, 260);
    touch(window, 'pointermove', id, 150 + dx, 260 + dy);
  };

  it('goes on by itself once the thumb is lifted on the padlock, and shows it', () => {
    const c = thumbs();
    lockIt(c);
    for (let i = 0; i < 50; i++) expect(c.read()).toMatchObject({ locked: true, moveX: 0, moveY: 1, steer: 0, lockX: 0, lockY: 1 });
    expect(host.querySelector('.stick')?.classList.contains('is-locked')).toBe(true);
  });

  it.each([
    ['the phone cancels the touch', () => touch(window, 'pointercancel', 1, 150, 160)],
    ['the touch is taken away', () => touch(host, 'lostpointercapture', 1, 150, 160)],
    ['the lift was never heard', () => window.dispatchEvent(Object.assign(new Event('touchend'), { touches: [] }))],
    ['touches are cancelled', () => window.dispatchEvent(Object.assign(new Event('touchcancel'), { touches: [] }))],
    ['a call comes in', () => window.dispatchEvent(new Event('blur'))],
    ['the menu opens', () => {
      cockpit.panelOpen = true;
    }],
  ])('never locks when %s with the thumb on the padlock', (_, end) => {
    const c = thumbs();
    onPadlock(c);
    end();
    c.read();
    cockpit.panelOpen = false;
    touch(window, 'pointerup', 1, 150, 160);
    expect(c.read()).toMatchObject({ locked: false, moveX: 0, moveY: 0 });
  });

  it('doesn’t lock when the thumb is lifted anywhere else in the lane', () => {
    const c = thumbs();
    c.read();
    slide(1, 0, -70);
    touch(window, 'pointerup', 1, 150, 190);
    expect(c.read()).toMatchObject({ locked: false, moveY: 0 });
  });

  it.each([
    ['the padlock is tapped', () => touch(button('lock'), 'pointerdown', 5, 150, 178)],
    ['L is pressed', () => key('keydown', 'KeyL')],
    ['the phone is turned', () => window.dispatchEvent(new Event('orientationchange'))],
    ['the app is put away', () => window.dispatchEvent(new Event('pagehide'))],
    ['a call comes in', () => window.dispatchEvent(new Event('blur'))],
    ['the menu opens', () => {
      cockpit.panelOpen = true;
    }],
  ])('lets go when %s, and stays off', (_, end) => {
    const c = thumbs();
    lockIt(c);
    expect(c.read().locked).toBe(true);
    end();
    expect(c.read()).toMatchObject({ locked: false, moveY: 0 });
    cockpit.panelOpen = false;
    expect(c.read()).toMatchObject({ locked: false, moveY: 0 });
    expect(host.querySelector('.stick')?.classList.contains('is-locked')).toBe(false);
  });

  it('keeps the stick and its padlock where the thumb landed until it lifts, and while she is locked', () => {
    const c = thumbs();
    c.read();
    touch(host, 'pointerdown', 1, 120, 280);
    const put = standing();
    expect(put).toEqual(['translate(120px, 280px) scale(0.75)', '155.0px']);
    expect(stick().classList.contains('has-lock')).toBe(true);
    // A crooked road to the padlock, far outside the ring.
    for (const [x, y] of [[180, 270], [240, 200], [60, 190], [120, 60], [150, 200], [124, 168]]) {
      touch(window, 'pointermove', 1, x, y);
      c.read();
      expect(standing()).toEqual(put);
    }
    touch(window, 'pointerup', 1, 124, 168);
    window.dispatchEvent(Object.assign(new Event('touchend'), { touches: [] }));
    expect(c.read().locked).toBe(true);
    expect(standing()).toEqual(put);
    // Steering her from somewhere else moves neither, nor does lifting or losing that thumb.
    later += 1000;
    for (const end of ['pointerup', 'pointercancel']) {
      touch(host, 'pointerdown', 2, 300, 340);
      expect(c.read()).toMatchObject({ locked: true, steer: 0 });
      touch(window, 'pointermove', 2, 370, 335);
      expect(c.read().steer).toBeGreaterThan(0.8);
      expect(standing()).toEqual(put);
      touch(window, end, 2, 370, 335);
      expect(c.read()).toMatchObject({ locked: true, steer: 0, moveY: 1 });
      expect(standing()).toEqual(put);
    }
    // The thumb that stops her moves nothing either. The one after it does.
    touch(host, 'pointerdown', 3, 300, 300);
    touch(window, 'pointermove', 3, 300, 350);
    expect(c.read().locked).toBe(false);
    touch(window, 'pointermove', 3, 300, 200);
    c.read();
    expect(standing()).toEqual(put);
    expect(stick().classList.contains('is-ready')).toBe(false);
    touch(window, 'pointerup', 3, 300, 200);
    expect(c.read()).toMatchObject({ locked: false, moveY: 0 });
    touch(host, 'pointerdown', 4, 200, 240);
    expect(standing()).toEqual(['translate(200px, 240px) scale(0.75)', '155.0px']);
  });

  it('is reached and held while the other thumb looks round, and neither disturbs the other', () => {
    const c = thumbs();
    c.read();
    touch(host, 'pointerdown', 1, 150, 260);
    touch(host, 'pointerdown', 2, 600, 200);
    const put = standing();
    let turned = 0;
    for (let i = 1; i <= 10; i++) {
      touch(window, 'pointermove', 1, 150 + i, 260 - i * 10);
      touch(window, 'pointermove', 2, 600 + i * 12, 200);
      const f = c.read();
      turned += f.turn;
      expect(f.moveY).toBeGreaterThan(i < 2 ? -1 : 0);
      expect(standing()).toEqual(put);
    }
    expect(turned).toBeCloseTo(120 * 0.0058, 6);
    // The left thumb lifts on the padlock with the right one still down.
    touch(window, 'pointerup', 1, 160, 160);
    window.dispatchEvent(Object.assign(new Event('touchend'), { touches: [{}] }));
    expect(c.read()).toMatchObject({ locked: true, turn: 0 });
    touch(window, 'pointermove', 2, 700, 200);
    const f = c.read();
    expect(f.turn).toBeLessThan(0);
    expect(f).toMatchObject({ locked: true, steer: 0, moveY: 1 });
    // The phone takes the looking thumb away: she runs on.
    touch(window, 'pointercancel', 2, 700, 200);
    window.dispatchEvent(Object.assign(new Event('touchcancel'), { touches: [] }));
    expect(c.read()).toMatchObject({ locked: true, moveY: 1, turn: 0 });
    expect(standing()).toEqual(put);
  });

  it('doesn’t take the bounce of the thumb that locked her for a tap on the padlock', () => {
    const c = thumbs();
    onPadlock(c);
    touch(window, 'pointerup', 1, 150, 160);
    touch(button('lock'), 'pointerdown', 2, 150, 158);
    touch(window, 'pointerup', 2, 150, 158);
    expect(c.read().locked).toBe(true);
    later += 400;
    touch(button('lock'), 'pointerdown', 3, 150, 158);
    expect(c.read().locked).toBe(false);
  });

  it('stops when the stick is pulled back or S is pressed, without walking her backward', () => {
    const c = thumbs();
    lockIt(c);
    c.read();
    slide(2, 5, 50);
    for (let i = 0; i < 5; i++) expect(c.read()).toMatchObject({ locked: false, moveX: 0, moveY: 0 });
    touch(window, 'pointerup', 2, 155, 310);
    c.read();
    // The next push is an ordinary one.
    slide(3, 0, 50);
    expect(c.read().moveY).toBeLessThan(-0.5);
    touch(window, 'pointerup', 3, 150, 310);

    key('keydown', 'KeyL');
    expect(c.read().locked).toBe(true);
    key('keydown', 'KeyS');
    expect(c.read()).toMatchObject({ locked: false, moveY: 0 });
    expect(c.read().moveY).toBe(0);
    key('keyup', 'KeyS');
    c.read();
    key('keydown', 'KeyS');
    expect(c.read().moveY).toBe(-1);
  });

  it('is steered by a push to the side, and looking round steers nothing', () => {
    const c = thumbs();
    lockIt(c);
    c.read();
    slide(2, 68, -10);
    let f = c.read();
    expect(f.locked).toBe(true);
    expect(f.steer).toBeGreaterThan(0.8);
    expect(f.turn).toBe(0);
    touch(window, 'pointerup', 2, 200, 250);
    expect(c.read()).toMatchObject({ locked: true, steer: 0 });
    // A resting thumb, or one pushed ahead, does nothing.
    slide(3, 4, -50);
    expect(c.read()).toMatchObject({ locked: true, steer: 0 });
    touch(window, 'pointerup', 3, 154, 210);
    touch(host, 'pointerdown', 4, 600, 200);
    touch(window, 'pointermove', 4, 700, 200);
    f = c.read();
    expect(f.turn).toBeGreaterThan(0.3);
    expect(f).toMatchObject({ locked: true, steer: 0 });
    key('keydown', 'KeyA');
    expect(c.read().steer).toBe(-1);
  });

  it('stays on, going the same way, while another pace is picked', () => {
    const c = thumbs();
    lockIt(c);
    const before = { ...c.read() }, at = standing();
    tapPace('menu', 2);
    expect(c.read()).toEqual(before);
    tapPace('creep', 2);
    for (let i = 0; i < 5; i++) expect(c.read()).toEqual(before);
    expect(before).toMatchObject({ locked: true, moveX: 0, moveY: 1, steer: 0 });
    expect(chosen()).toEqual(['pace-creep']);
    expect(standing()).toEqual(at);
  });

  it('says why when it lets go by itself, and is gone when turned off in Settings', () => {
    const c = thumbs();
    const h = screen();
    lockIt(c);
    c.unlock('water');
    h.update(hudFrame());
    expect(part('hud-alert').textContent).toContain('water');
    c.dispose();
    const mine = new MineBox();
    mine.change({ lock: false });
    const off = new Controls(host, mine);
    open.push(off);
    off.read();
    slide(6, 0, -100);
    expect(host.querySelector('.stick')?.classList.contains('is-ready')).toBe(false);
    touch(window, 'pointerup', 6, 150, 160);
    key('keydown', 'KeyL');
    expect(off.read().locked).toBe(false);
  });
});

describe('tilting the phone', () => {
  const RAD = Math.PI / 180;
  /** Held sideways at 45 degrees, its right end so much lower and its far edge so much farther away. */
  const hold = (side: number, ahead: number): void => motion.tilt.feel({ right: -Math.sin(side * RAD), top: Math.sin((45 - ahead) * RAD) * Math.cos(side * RAD), out: Math.cos((45 - ahead) * RAD) * Math.cos(side * RAD) });
  const settle = (c: Controls): ReturnType<Controls['read']> => {
    for (let i = 0; i < 40; i++) c.read(1 / 30);
    return c.read(1 / 30);
  };
  const press = (code: string): void => void window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true }));
  const flown = (): Controls => {
    const mine = each();
    mine.change({ tilt: 'flight' });
    const c = thumbs(mine);
    hold(0, 0);
    c.read(1 / 30);
    return c;
  };
  const stickIs = (): string => (host.querySelector('.stick')?.classList.contains('is-throttle') === true ? 'throttle' : 'stick');
  /** What share of her flying speed that push asks for. */
  const speed = (c: Controls): number => shareOfPush(Math.hypot(c.read(1 / 30).moveX, c.read(1 / 30).moveY));

  it('flies her: it turns the view and nods it, and adds to Up and Down', () => {
    const c = flown();
    cockpit.flies = cockpit.flying = true;
    expect(settle(c)).toMatchObject({ turn: 0, tilt: 0, lift: 0, nod: 0, steer: 0, yoke: true });
    hold(30, -30);
    const free = settle(c);
    expect([free.turn * 30, free.lift, free.steer]).toEqual([expect.closeTo(1.7, 2), 1, 0]);
    // Climbing it looks up.
    expect(free.nod).toBeLessThan(-0.2);
    // On her feet it is nothing to her, and with the menu up nothing at all.
    cockpit.flying = false;
    expect(settle(c)).toMatchObject({ turn: 0, tilt: 0, lift: 0, nod: 0, steer: 0, yoke: false });
    cockpit.flying = cockpit.panelOpen = true;
    expect(settle(c)).toMatchObject({ turn: 0, tilt: 0, lift: 0, nod: 0 });
    // Turned off, or with the world gone, the phone isn't listened to any more.
    c.dispose();
    expect([motion.state, motion.tilt.known]).toEqual(['off', false]);
  });

  it('makes the stick a throttle in flight: it goes with the thumb, stays where it is left, and hovers at the bottom', () => {
    const c = flown();
    expect(stickIs()).toBe('stick');
    cockpit.flies = cockpit.flying = true;
    expect([speed(c), stickIs()]).toEqual([0, 'throttle']);
    // From the bottom to the top is 120 points. It moves by as much as the thumb does, wherever that lands.
    touch(host, 'pointerdown', 1, 200, 300);
    expect(speed(c)).toBe(0);
    touch(window, 'pointermove', 1, 260, 240);
    expect(speed(c)).toBeCloseTo(0.47, 1);
    expect(c.read(1 / 30).moveX).toBe(0);
    touch(window, 'pointerup', 1, 260, 240);
    expect(speed(c)).toBeCloseTo(0.47, 1);
    expect((host.querySelector('.stick-nub') as HTMLElement).dataset.at).toMatch(/^4\d%$/);
    // Past the top is the top, and coming back moves it at once.
    touch(host, 'pointerdown', 2, 100, 350);
    touch(window, 'pointermove', 2, 100, 50);
    expect(speed(c)).toBe(1);
    touch(window, 'pointermove', 2, 100, 80);
    expect(speed(c)).toBeCloseTo(0.74, 1);
    touch(window, 'pointermove', 2, 100, 400);
    expect(speed(c)).toBe(0);
    touch(window, 'pointermove', 2, 100, 380);
    expect(speed(c)).toBeGreaterThan(0.1);
    // Nothing leaves her flying off by herself: the menu, a call, another app.
    window.dispatchEvent(new Event('blur'));
    expect([speed(c), stickIs()]).toEqual([0, 'throttle']);
  });

  it('takes over the speed she had, and lands without walking off', () => {
    const c = flown();
    touch(host, 'pointerdown', 1, 200, 300);
    touch(window, 'pointermove', 1, 200, 225);
    c.read(1 / 30);
    cockpit.flies = cockpit.flying = true;
    expect(speed(c)).toBe(1);
    // The same thumb, never lifted, works it from there.
    touch(window, 'pointermove', 1, 200, 285);
    expect(speed(c)).toBeCloseTo(0.47, 1);
    cockpit.flying = false;
    expect([c.read(1 / 30).moveY, stickIs()]).toEqual([0, 'stick']);
    touch(window, 'pointermove', 1, 200, 210);
    expect(c.read(1 / 30).moveY).toBe(1);
    touch(window, 'pointerup', 1, 200, 210);
    // Locked and off the ground, she goes on at full speed, and the lock has no more to do.
    press('KeyL');
    expect(c.read(1 / 30).locked).toBe(true);
    cockpit.flying = true;
    expect(c.read(1 / 30)).toMatchObject({ locked: false, moveX: 0, moveY: 1 });
    press('KeyL');
    expect(c.read(1 / 30).locked).toBe(false);
    // Tilt turned off up there, it is a stick again.
    cockpit.flying = false;
    c.read(1 / 30);
  });

  it('leaves the stick alone without tilt, or where the phone says nothing', () => {
    const c = thumbs();
    cockpit.flies = cockpit.flying = true;
    c.read(1 / 30);
    expect(stickIs()).toBe('stick');
    const mine = new MineBox();
    mine.change({ tilt: 'always' });
    const d = thumbs(mine);
    cockpit.flies = cockpit.flying = true;
    expect(d.read(1 / 30).yoke).toBe(false);
    hold(0, 0);
    expect(d.read(1 / 30).yoke).toBe(true);
  });
});

describe('the information', () => {
  it('writes to the page only when something changed', async () => {
    const h = screen();
    h.update(hudFrame());
    await Promise.resolve();
    let writes = 0;
    const watch = new MutationObserver((list) => {
      writes += list.length;
    });
    watch.observe(ui, { subtree: true, childList: true, characterData: true, attributes: true });
    for (let i = 0; i < 100; i++) h.update(hudFrame());
    await new Promise((r) => setTimeout(r, 0));
    expect(writes).toBe(0);
    h.update(hudFrame('worker', { clock: '9:01 AM' }));
    await new Promise((r) => setTimeout(r, 0));
    expect(writes).toBeGreaterThan(0);
    expect(part('hud-place').textContent).toBe('BJ22-b5 · 9:01 AM');
    watch.disconnect();
  });

  it('shows how it is with her, what she carries inside, and when something is too low', () => {
    const h = screen(), life = Object.assign(newLife('a1', 'worker'), { health: 0.8, food: 0.5, water: 0.25, level: 3 }), body = newBody('worker', world(0, 0), 0);
    body.growth = 0.3;
    h.update(hudFrame('worker', { body, life }));
    const plate = part('hud-needs'), row = (id: string): HTMLElement => plate.querySelector(`.vital-${id}`) as HTMLElement, says = (id: string): string | undefined => row(id).querySelector('.vital-words')?.textContent ?? undefined;
    expect([...plate.querySelectorAll('.vital')].map((r) => r.getAttribute('aria-label'))).toEqual(['Stamina', 'Health', 'Food', 'Water', 'Carried inside you']);
    // Four fifths of the 150 a hatchling of a Worker has, and of that a twentieth less: she is a Red Imported Fire Ant.
    expect(['health', 'food', 'water', 'crop'].map(says)).toEqual(['114', '25', '13', '0']);
    expect(['health', 'food', 'water'].map((id) => row(id).classList.contains('is-low'))).toEqual([false, false, true]);
    expect(part('vitals-stage').textContent).toBe('Juvenile · Level 3');
    // Her plate is as wide as it is: a longer line is made to fit.
    for (const [growth, level, words] of [[0.3, 45, 'Juvenile · Level 45'], [0.55, 9, 'Adolescent · Level 9'], [0.55, 12, 'Adolescent · Lv 12'], [0.8, 150, 'Sub-adult · Lv 150']] as const) {
      h.update(hudFrame('worker', { body: { ...body, growth }, life: { ...life, level } }));
      expect(part('vitals-stage').textContent).toBe(words);
    }
    // Half of all there is room for is honeydew, and a quarter water behind it.
    putIn(life, 'honeydew', 25);
    putIn(life, 'water', 12.5);
    h.update(hudFrame('worker', { body, life: { ...life, water: 0, food: 0.001 } }));
    expect([...row('crop').querySelectorAll<HTMLElement>('.vital-bar')].map((b) => b.style.transform)).toEqual(['scaleX(0.500)', 'scaleX(0.750)']);
    expect(['food', 'water', 'crop'].map(says)).toEqual(['1', '0', '38']);
    expect([row('water').className.includes('is-empty'), row('food').className.includes('is-empty')]).toEqual([true, false]);
  });

  it('says calmly what happened when she dies, and the menu still works', () => {
    const h = screen(), card = part('hud-end');
    h.update(hudFrame());
    expect(card.hidden).toBe(true);
    h.update(hudFrame('worker', { end: 'You ran out of water' }));
    expect(card.hidden).toBe(false);
    expect(card.textContent).toMatch(/You ran out of water.*wake up at home/);
    part('hud-menu').click();
    expect(cockpit.panelOpen).toBe(true);
    part('panel-resume').click();
    h.update(hudFrame());
    expect(card.hidden).toBe(true);
  });

  it('shows who she is and how much breath she has, and no number the game doesn’t keep', () => {
    const h = screen();
    const body = newBody('soldier', world(0, 0), 0);
    h.update(hudFrame('soldier', { body }));
    const plate = part('hud-vitals');
    expect(plate.querySelector('strong')?.textContent).toBe('Soldier');
    expect(plate.querySelector('img')?.src).toContain('ui/soldier.webp');
    expect(plate.textContent).toContain('Adult · Level 1');
    expect(plate.textContent).not.toMatch(/hunger|XP|points/i);
    // Her stamina is the first of the bars under it.
    const first = part('hud-needs').querySelector('.vital-stamina') as HTMLElement, bar = first.querySelector('.vital-bar') as HTMLElement, words = first.querySelector('.vital-words') as HTMLElement;
    expect(words.textContent).toBe('100');
    body.stamina = 0.4;
    h.update(hudFrame('soldier', { body }));
    expect(bar.style.transform).toBe('scaleX(0.400)');
    expect(words.textContent).toBe('40');
    expect(part('hud-tired').hidden).toBe(true);
    Object.assign(body, { stamina: 0, spent: true });
    h.update(hudFrame('soldier', { body }));
    expect(plate.className).toContain('is-spent');
    expect(words.textContent).toBe('0');
    expect(part('hud-tired').hidden).toBe(false);
  });

  it('keeps quiet about the connection until it matters', () => {
    const h = screen();
    h.update(hudFrame());
    expect(part('hud-alert').hidden).toBe(true);
    expect(part('hud-people').hidden).toBe(true);
    h.update(hudFrame('worker', { link: { ...SOLO, state: 'online', players: 3 } }));
    expect(part('hud-people').textContent).toBe('3 players here');
    expect(part('hud-alert').hidden).toBe(true);
    h.update(hudFrame('worker', { link: { ...SOLO, state: 'online', players: 3, refused: 1 } }));
    expect(part('hud-alert').textContent).toContain('moved you back');
    h.update(hudFrame('worker', { link: { ...SOLO, state: 'reconnecting', players: 1 } }));
    expect(part('hud-alert').textContent).toBe(linkWords('reconnecting'));
    expect(linkWords('full')).toContain('full');
  });

  it('mentions loading only after two seconds of it', () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    const h = screen();
    h.update(hudFrame('worker', { loadingSquares: 2 }));
    vi.advanceTimersByTime(1500);
    h.update(hudFrame('worker', { loadingSquares: 1 }));
    expect(part('hud-loading').hidden).toBe(true);
    vi.advanceTimersByTime(700);
    h.update(hudFrame('worker', { loadingSquares: 1 }));
    expect(part('hud-loading').hidden).toBe(false);
    h.update(hudFrame('worker', { loadingSquares: 0 }));
    expect(part('hud-loading').hidden).toBe(true);
  });
});

describe('the menu panel', () => {
  const tab = (page: string): HTMLElement => ui.querySelector(`[data-page="${page}"]`) as HTMLElement;
  const row = (label: string): HTMLElement =>
    [...ui.querySelectorAll<HTMLElement>('.set-row')].find((r) => r.querySelector('.set-name > :first-child')?.textContent === label) as HTMLElement;
  const choices = (label: string): HTMLElement[] => [...row(label).querySelectorAll<HTMLElement>('[role="radio"]')];
  const on = (label: string): (string | null)[] => choices(label).filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.textContent);
  const pickOne = (label: string, words: string): void => choices(label).find((b) => b.textContent === words)?.click();
  const words = (label: string): string | null | undefined => row(label).querySelector('small')?.textContent;

  it('stills the thumbs while open, resumes, and leaves', () => {
    const c = thumbs();
    const left = vi.fn();
    screen(undefined, undefined, left);
    part('hud-menu').click();
    expect(part('panel').hidden).toBe(false);
    expect(cockpit.panelOpen).toBe(true);
    touch(host, 'pointerdown', 1, 150, 250);
    touch(window, 'pointermove', 1, 150, 190);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    expect(c.read().moveY).toBe(0);
    part('panel-resume').click();
    expect(cockpit.panelOpen).toBe(false);
    part('hud-menu').click();
    part('panel-leave').click();
    expect(left).toHaveBeenCalledOnce();
    expect(part('panel-version').textContent).toBe('v3.0.0 · test');
  });

  it('opens for a second finger while the first is still on the stick', () => {
    thumbs();
    screen();
    touch(host, 'pointerdown', 1, 150, 250);
    const lift = new Event('touchend', { bubbles: true, cancelable: true });
    part('hud-menu').dispatchEvent(Object.assign(lift, { touches: [{}], changedTouches: [{ clientX: 0, clientY: 0 }] }));
    // Handled here, so a phone that does make a click makes no second one.
    expect(lift.defaultPrevented).toBe(true);
    expect(cockpit.panelOpen).toBe(true);
  });

  it('lists every setting, and only the ones in the game can be moved', () => {
    screen();
    const live = SETTING_SPECS.filter((s) => s.live), tried = live.filter((s) => s.group === 'fight' || s.group === 'merit' || s.group === 'stamina' || s.group === 'guard'), later = live.filter((s) => s.group === 'tutorial' || s.group === 'transport');
    expect(ui.querySelectorAll('.set-world .set-dial')).toHaveLength(live.length - tried.length - later.length);
    // Whether the tutorial has to be gone through is for custom rooms one day, and only on the DEV page so far.
    expect(later).toHaveLength(3);
    expect(ui.querySelector('.set-world')?.textContent).not.toMatch(/tutorial/i);
    // And whether weight counts when animals carry somebody is on no page at all.
    expect(ui.textContent).not.toMatch(/weight counts/i);
    // How a worm fights, what XP that gives, what running costs and who goes with her are tried out on the DEV page, where there is one.
    expect(tried).toHaveLength(23);
    const h = new Hud({ settings: new SettingsBox(), changeSetting: () => {}, onLeave: () => {}, onRecord: () => {}, version: 'v' });
    expect(h.element.querySelectorAll('.set-dev .set-dial')).toHaveLength(tried.length + NIGHT_DIALS.length);
    h.dispose();
    expect(ui.querySelectorAll('.set-page:not(.set-world, .set-tune, .set-dev) .set-dial:not(.has-auto)')).toHaveLength(MY_DIALS.length - NIGHT_DIALS.length);
    expect(ui.querySelectorAll('.set-detail .has-auto')).toHaveLength(REACHES.length);
    expect(ui.querySelectorAll('.set-later > div')).toHaveLength(SETTING_SPECS.length - live.length);
    expect(ui.querySelectorAll('.set-later :is(input, button)')).toHaveLength(0);
    expect(row('Worker top speed (Rush)').querySelector('output')?.textContent).toBe('16 cm/s');
    expect(row('Ant size').querySelector('output')?.textContent).toBe('1.0×');
  });

  it('opens Advanced Detail from Graphics, moves the ground’s distances at once, and goes back to Graphics', () => {
    const mine = new MineBox();
    const h = new Hud({ settings: new SettingsBox(), mine, changeSetting: () => {}, onLeave: () => {}, version: 'v' });
    ui.append(h.element);
    open.push(h);
    part('hud-menu').click();
    part('panel-settings').click();
    part('set-open-detail').click();
    const shown = (label: string): string | null | undefined => row(label).querySelector('output')?.textContent, press = (label: string, n: number): void => (row(label).querySelectorAll('button')[n] as HTMLElement).click();
    expect(part('set-detail').hidden).toBe(false);
    expect(part('set-graphics').hidden).toBe(true);
    expect(tab('graphics').getAttribute('aria-selected')).toBe('true');
    expect([shown('Texture Distance'), shown('Material Complexity Distance'), shown('Full detail to'), shown('2048 pixels to')]).toEqual(['100%', '100%', '5.0 cm', '5.0 cm']);
    mine.change({ materialReach: 50 });
    press('Material Complexity Distance', 1);
    expect([mine.now.materialReach, mine.now.textureReach, shown('Full detail to')]).toEqual([55, 100, '2.8 cm']);
    // One by itself stays where it was put, until Auto.
    press('Full detail to', 1);
    expect([mine.now.ownReach, shown('Full detail to')]).toEqual([{ full: 3 }, '3.0 cm']);
    mine.change({ materialReach: 100 });
    expect([shown('Full detail to'), shown('Simplified blending to')]).toEqual(['3.0 cm', '12.0 cm']);
    press('Full detail to', 2);
    expect([mine.now.ownReach, shown('Full detail to')]).toEqual([{}, '5.0 cm']);
    part('set-reset').click();
    expect([mine.now.materialReach, mine.now.textureReach]).toEqual([100, 100]);
    part('set-back').click();
    expect(part('set-graphics').hidden).toBe(false);
  });

  it('keeps how the picture is to be set up for the next start, and has a button for that', () => {
    const mine = new MineBox(), restart = vi.fn();
    const s = new SettingsScreen({ settings: new SettingsBox(), mine, changeSetting: () => {}, onRecord: () => {}, onResume: () => {}, onRestart: restart } as unknown as ConstructorParameters<typeof SettingsScreen>[0]);
    ui.append(s.element);
    expect([mine.now.power, mine.now.smoothEdges]).toEqual(['high-performance', true]);
    pickOne('Graphics power', 'Default');
    (row('Edge smoothing').querySelector('[role=switch]') as HTMLElement).click();
    expect([mine.now.power, mine.now.smoothEdges]).toEqual(['default', false]);
    expect(row('Edge smoothing').querySelector('[role=switch]')?.getAttribute('aria-checked')).toBe('false');
    // It is there again after a start, and rubbish isn't taken.
    expect([new MineBox().now.power, new MineBox().now.smoothEdges]).toEqual(['default', false]);
    expect(readMine({ power: 'nuclear', smoothEdges: 3 })).toMatchObject({ power: 'high-performance', smoothEdges: true });
    part('set-restart').click();
    expect(restart).toHaveBeenCalledTimes(1);
  });

  it('changes the world while a slider is dragged, sends the last number, and Reset puts all back', () => {
    vi.useFakeTimers();
    const box = new SettingsBox();
    const sent: number[] = [];
    screen(box, (id, v) => {
      sent.push(v);
      box.set(id as SettingId, v);
    });
    const slider = row('Worker top speed (Rush)').querySelector('input') as HTMLInputElement;
    for (let v = 19; v <= 40; v++) {
      slider.value = String(v + 0.3);
      slider.dispatchEvent(new Event('input'));
      vi.advanceTimersByTime(10);
    }
    vi.advanceTimersByTime(200);
    expect(box.now.sprintSpeed).toBe(40);
    expect(sent.length).toBeLessThan(6);
    (row('Day and night length').querySelectorAll('button')[1] as HTMLElement).click();
    vi.advanceTimersByTime(200);
    expect(box.now.dayMinutes).toBe(185);
    // Reset is for the page that is open.
    part('set-reset').click();
    vi.advanceTimersByTime(200);
    expect(box.now.sprintSpeed).toBe(40);
    tab('world').click();
    part('set-reset').click();
    vi.advanceTimersByTime(200);
    expect(box.now).toEqual(DEFAULT_SETTINGS);
    expect(row('Worker top speed (Rush)').querySelector('output')?.textContent).toBe('16 cm/s');
  });

  it('goes back to the room’s number and says so when the room says no', () => {
    vi.useFakeTimers();
    screen(new SettingsBox(), () => {});
    (row('Worker top speed (Rush)').querySelectorAll('button')[1] as HTMLElement).click();
    expect(row('Worker top speed (Rush)').querySelector('output')?.textContent).toBe('17 cm/s');
    vi.advanceTimersByTime(2000);
    expect(row('Worker top speed (Rush)').querySelector('output')?.textContent).toBe('16 cm/s');
    expect(part('set-note').hidden).toBe(false);
  });

  it('has a page for automatic settings: a frame rate, a lock for each thing it may change, and Start', () => {
    const mine = new MineBox(), start = vi.fn();
    mine.change({ sharpness: '2x', depth: true });
    const h = new Hud({ settings: new SettingsBox(), mine, changeSetting: () => {}, onLeave: () => {}, version: 'v', onAuto: start });
    ui.append(h.element);
    open.push(h);
    part('hud-menu').click();
    part('panel-settings').click();
    part('set-open-tune').click();
    const page = part('set-tune');
    expect([page.hidden, part('set-graphics').hidden, ui.querySelector('.set-head h2')?.textContent, tab('graphics').getAttribute('aria-selected')]).toEqual([false, true, 'Automatic settings', 'true']);
    const lock = (name: string): HTMLElement => page.querySelector(`.panel-switch[aria-label="Lock ${name}"]`) as HTMLElement;
    expect(lock('sharpness').closest('.set-row')?.textContent).toContain('Now 2x');
    lock('sharpness').click();
    lock('depth maps').click();
    lock('water distance').click();
    lock('water distance').click();
    expect(new MineBox().now.autoLocks).toEqual(['sharpness', 'depth']);
    expect([lock('sharpness'), lock('water distance')].map((b) => b.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    const back = part('set-tune-back').closest('.set-row') as HTMLElement;
    expect(back.hidden).toBe(true);
    mine.keepTried({ shadows: 'low' }, mine.now);
    expect(back.hidden).toBe(false);
    part('set-tune-back').click();
    expect([new MineBox().now.shadows, back.hidden]).toEqual([MY_DEFAULTS.shadows, true]);
    part('set-tune-start').click();
    expect(start).toHaveBeenCalledTimes(1);
    expect(cockpit.panelOpen).toBe(false);
    part('hud-menu').click();
    part('panel-settings').click();
    // Back is to Graphics, and its own Reset takes the locks away.
    if (page.hidden) part('set-open-tune').click();
    part('set-reset').click();
    expect(new MineBox().now).toMatchObject({ autoLocks: [], sharpness: '2x' });
    part('set-back').click();
    expect(part('set-graphics').hidden).toBe(false);
  });

  it('leaves tilt off until she turns it on, and only then has a sensitivity and a Center', () => {
    const mine = new MineBox();
    const h = new Hud({ settings: new SettingsBox(), mine, changeSetting: () => {}, onLeave: () => {}, version: 'v' });
    ui.append(h.element);
    open.push(h);
    part('hud-menu').click();
    part('panel-settings').click();
    tab('controls').click();
    const page = part('set-controls'), center = part('set-center'), line = center.closest('.set-row') as HTMLElement;
    const pickTilt = (id: string): void => (row('Tilt controls').querySelector(`[data-choice="${id}"]`) as HTMLElement).click();
    expect(page.contains(row('Tilt controls'))).toBe(true);
    expect(row('Tilt controls').querySelector('[data-choice="off"]')?.getAttribute('aria-checked')).toBe('true');
    expect([row('Yaw, left and right').hidden, row('Pitch, up and down').hidden, line.hidden]).toEqual([true, true, true]);
    pickTilt('always');
    expect(new MineBox().now.tilt).toBe('always');
    expect([row('Yaw, left and right').hidden, row('Pitch, up and down').hidden, line.hidden]).toEqual([false, false, false]);
    center.click();
    expect(line.textContent).toContain('is level');
    part('set-reset').click();
    expect(new MineBox().now.tilt).toBe('off');
    expect(readMine({ tilt: 'sideways', tiltSense: 900, pitchSense: 1 })).toMatchObject({ tilt: 'off', tiltSense: 300, pitchSense: 30 });
  });

  it('keeps what is her own on this phone and never sends it to the world', () => {
    const mine = new MineBox();
    const sent = vi.fn();
    const h = new Hud({ settings: new SettingsBox(), mine, changeSetting: sent, onLeave: () => {}, version: 'v' });
    ui.append(h.element);
    open.push(h);
    mine.change({ pace: 'scout' });
    part('hud-menu').click();
    part('panel-settings').click();
    expect(part('set-graphics').hidden).toBe(false);
    tab('camera').click();
    expect([part('set-graphics').hidden, part('set-camera').hidden, part('set-world').hidden]).toEqual([true, false, true]);
    expect(ui.querySelector('.set-head h2')?.textContent).toBe('Camera');
    const flip = (label: string): void => (ui.querySelector(`.panel-switch[aria-label="${label}"]`) as HTMLElement).click();
    flip('Motion blur');
    flip('Movement lock');
    (row('Blur starts at').querySelectorAll('button')[1] as HTMLElement).click();
    expect(row('Blur starts at').querySelector('output')?.textContent).toBe('7 cm/s');
    expect(new MineBox().now).toMatchObject({ pace: 'scout', blur: false, lock: false, blurFrom: 7 });
    expect(sent).not.toHaveBeenCalled();
    // Reset is for what is on the page. The pace is picked on the stick, and stays.
    part('set-reset').click();
    expect(new MineBox().now).toEqual({ ...MY_DEFAULTS, lock: false, pace: 'scout' });
    tab('controls').click();
    part('set-reset').click();
    expect(new MineBox().now).toEqual({ ...MY_DEFAULTS, pace: 'scout' });
  });

  it('picks the size of the textures, one of six, shows how they are getting on, and keeps the choice', () => {
    const mine = new MineBox();
    let getting = '512 × 512 pixels';
    const told = new Set<() => void>();
    const pictures = { get words() { return getting; }, brief: 'textures 512 px', onChange: (cb: () => void) => { told.add(cb); return () => told.delete(cb); } };
    const h = new Hud({ settings: new SettingsBox(), mine, pictures, changeSetting: () => {}, onLeave: () => {}, version: 'v' });
    ui.append(h.element);
    open.push(h);
    const buttons = choices('Textures');
    expect(buttons.map((b) => b.textContent)).toEqual(['Original', 'Ultra low', 'Low', 'Medium', 'High', 'Ultra']);
    expect(on('Textures')).toEqual(['Medium']);
    expect(words('Textures')).toBe('Changes the speed a lot. 512 × 512 pixels');
    buttons[4].click();
    expect(on('Textures')).toEqual(['High']);
    getting = 'Loading…';
    told.forEach((cb) => cb());
    expect(words('Textures')).toBe('Changes the speed a lot. Loading…');
    expect(new MineBox().now.textures).toBe('high');
    part('set-reset').click();
    expect(on('Textures')).toEqual(['Medium']);
  });

  it('sets several at once with a preset, says Custom once one is set by itself, and shows only what counts', () => {
    const mine = new MineBox();
    const h = new Hud({ settings: new SettingsBox(), mine, changeSetting: () => {}, onLeave: () => {}, version: 'v' });
    ui.append(h.element);
    open.push(h);
    const custom = choices('Preset')[3];
    expect([on('Preset'), custom.hidden]).toEqual([['Medium'], true]);
    pickOne('Preset', 'High');
    expect(mine.now).toMatchObject(PRESETS.high);
    expect([on('Shadows'), on('Foliage'), on('View distance'), on('Water distance')]).toEqual([['High'], ['High'], ['High'], ['High']]);
    pickOne('Shadows', 'Off');
    expect([on('Preset'), custom.hidden, mine.now.shadows]).toEqual([['Custom'], false, 'off']);
    custom.click();
    expect(mine.now.shadows).toBe('off');
    pickOne('Preset', 'Low');
    expect([on('Preset'), custom.hidden]).toEqual([['Low'], true]);
    // The two that only Auto goes by.
    const auto = (): boolean[] => ['Frame rate to hold', 'Never softer than'].map((l) => row(l).hidden);
    expect(auto()).toEqual([false, false]);
    pickOne('Sharpness', '2x');
    expect([auto(), on('Preset')]).toEqual([[true, true], ['Low']]);
    pickOne('Max FPS', '30');
    expect(mine.now.maxFps).toBe('30');
    expect(words('Water distance')).toContain('Waves to 6.3 m');
  });

  it('has what the sea mirrors under the water distance, by itself, and Reset puts both back', () => {
    localStorage.clear();
    const mine = new MineBox();
    const h = new Hud({ settings: new SettingsBox(), mine, changeSetting: () => {}, onLeave: () => {}, version: 'v' });
    ui.append(h.element);
    open.push(h);
    part('hud-menu').click();
    part('panel-settings').click();
    tab('water').click();
    // Added below what was there, with nothing moved.
    expect([...(ui.querySelector('#page-water') as HTMLElement).querySelectorAll('.set-pick')].map((line) => line.querySelector('[role="radiogroup"]')?.getAttribute('aria-label'))).toEqual(['Water distance', 'Reflections']);
    expect(choices('Reflections').map((b) => b.textContent)).toEqual(['Off', 'Sky', 'Sky and land']);
    expect([on('Reflections'), words('Reflections')]).toEqual([['Sky'], REFLECTION_WORDS.sky]);
    pickOne('Reflections', 'Sky and land');
    expect([mine.now.reflections, on('Reflections'), words('Reflections'), on('Preset')]).toEqual(['land', ['Sky and land'], REFLECTION_WORDS.land, ['Medium']]);
    pickOne('Water distance', 'High');
    pickOne('Reflections', 'Off');
    expect([mine.now.reflections, new MineBox().now.reflections, words('Reflections')]).toEqual(['off', 'off', REFLECTION_WORDS.off]);
    part('set-reset').click();
    expect([mine.now.water, mine.now.reflections, on('Reflections')]).toEqual(['medium', 'sky', ['Sky']]);
  });

  it('has how fine the ants are, hers and the others by themselves, with the triangles that come to', () => {
    const mine = new MineBox(), counts: Partial<Record<AntDetail, number>> = {};
    const h = new Hud({ settings: new SettingsBox(), mine, changeSetting: () => {}, onLeave: () => {}, version: 'v', antTriangles: (d) => counts[d] ?? null });
    ui.append(h.element);
    open.push(h);
    expect([on('Your ant'), on('Other ants'), on('Preset')]).toEqual([['Full'], ['Medium'], ['Medium']]);
    expect(words('Your ant')).toBe('Always simpler when she looks small.');
    // Her model comes a little later than the settings.
    Object.assign(counts, { full: 103491, medium: 9000, low: 3200 });
    part('hud-menu').click();
    part('panel-settings').click();
    expect(words('Your ant')).toContain('103,491 triangles');
    expect(words('Other ants')).toContain('9,000 triangles');
    pickOne('Other ants', 'Low');
    expect([mine.now.myAnt, mine.now.otherAnts, on('Preset')]).toEqual(['full', 'low', ['Medium']]);
    expect(words('Other ants')).toContain('3,200 triangles');
    pickOne('Preset', 'High');
    expect(new MineBox().now).toMatchObject({ myAnt: 'full', otherAnts: 'low' });
    part('set-reset').click();
    expect([on('Your ant'), on('Other ants')]).toEqual([['Full'], ['Medium']]);
  });

  it('says at the top how fast the game is, and goes back to the menu or the game', () => {
    vi.useFakeTimers();
    const h = screen();
    part('hud-menu').click();
    part('panel-settings').click();
    vi.advanceTimersByTime(300);
    h.update(hudFrame('worker', { fps: 47.6, slowest: 38.2 }));
    expect([part('set-fps').textContent, part('set-slowest').textContent, part('set-busy').textContent]).toEqual(['48 FPS', 'slowest 38', '']);
    // What she picked is still on its way: said here, and in the game when she goes back to it early.
    vi.advanceTimersByTime(300);
    h.update(hudFrame('worker', { arrived: 0.629 }));
    expect([part('set-busy').textContent, part('hud-alert').textContent]).toEqual(['Updating graphics, 62%', 'Updating graphics, 62%']);
    vi.advanceTimersByTime(300);
    h.update(hudFrame('worker'));
    expect([part('set-busy').textContent, part('hud-alert').hidden]).toEqual(['', true]);
    part('set-back').click();
    expect([part('set').hidden, part('panel-home').hidden, cockpit.panelOpen]).toEqual([true, false, true]);
    part('panel-settings').click();
    part('set-resume').click();
    expect([part('panel').hidden, cockpit.panelOpen]).toEqual([true, false]);
    // Next time it begins at the menu again, and the settings on the page they were left on.
    tab('water').click();
    part('hud-menu').click();
    expect(part('set').hidden).toBe(true);
    part('panel-settings').click();
    expect(ui.querySelector('.set-head h2')?.textContent).toBe('Water');
  });

  it('hands her settings out as text and takes them back in, but no pace, nothing of the world’s, and no rubbish', async () => {
    const mine = new MineBox();
    const h = new Hud({ settings: new SettingsBox(), mine, changeSetting: () => {}, onLeave: () => {}, version: 'v3.0.28 · test' });
    ui.append(h.element);
    open.push(h);
    mine.change({ ...PRESETS.high, textures: 'medium', sharpness: '2x', fov: 70, pace: 'scout' });
    part('hud-menu').click();
    part('panel-settings').click();
    tab('share').click();
    expect(part('set-reset').hidden).toBe(true);
    let clip = '';
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { clip = t; }, readText: async () => clip } });
    const settle = async (): Promise<void> => { for (let i = 0; i < 5; i += 1) await Promise.resolve(); };
    part('share-copy').click();
    await settle();
    expect(JSON.parse(clip)).toMatchObject({ dominionSettings: 1, game: 'v3.0.28 · test', textures: 'medium', shadows: 'high', sharpness: '2x', fov: 70 });
    expect(clip).not.toContain('scout');
    const hers = mine.now;
    mine.change({ ...PRESETS.low, sharpness: '1x', pace: 'march' });
    const before = mine.now;
    part('share-clip').click();
    await settle();
    expect(mine.now).toEqual({ ...hers, pace: 'march' });
    part('share-undo').click();
    expect(mine.now).toEqual(before);
    clip = 'a shopping list';
    part('share-clip').click();
    await settle();
    expect(part('share-foot').textContent).toContain('isn’t a settings file');
    expect(mine.now).toEqual(before);
    // Where the phone won't hand it over, there is a box to paste into.
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: () => Promise.reject(new Error('no')) } });
    part('share-clip').click();
    await settle();
    expect(part('share-paste').hidden).toBe(false);
    (ui.querySelector('.share textarea') as HTMLTextAreaElement).value = settingsText({ ...before, fov: 85 }, 'v').replaceAll('"', '\u201c');
    part('share-take').click();
    expect(mine.now.fov).toBe(85);
    expect(parseSettings(JSON.stringify({ dominionSettings: 1, foliage: 'jungle', fov: 9000 }), before)).toEqual({ ...before, fov: 90 });
    expect(parseSettings(JSON.stringify({ dominionHud: 1 }), before)).toBeNull();
  });

  it('reads what an older version kept, and makes sense of rubbish', () => {
    localStorage.setItem('dominion.mine', JSON.stringify({ mode: 'slow', precision: 30, blurFull: 20 }));
    expect(new MineBox().now).toEqual({ ...MY_DEFAULTS, blurFull: 20, pace: 'march' });
    localStorage.setItem('dominion.mine', JSON.stringify({ pace: 'warp', blur: 3 }));
    expect(new MineBox().now).toEqual(MY_DEFAULTS);
  });

  it('has whoever is new begin at a Scout’s pace, and leaves everybody at the one she has', () => {
    localStorage.clear();
    expect([MY_DEFAULTS.pace, new MineBox().now.pace]).toEqual(['scout', 'scout']);
    // Up to v3.0.91 one began at March, and that was written down nowhere: whoever has settings from then goes on at it, and keeps it.
    for (const [had, goes] of [[{}, 'march'], [{ blur: false }, 'march'], [{ pace: 'scout' }, 'scout'], [{ pace: 'rush', fov: 70 }, 'rush'], [{ pace: 'creep' }, 'creep']] as const) {
      localStorage.setItem('dominion.mine', JSON.stringify(had));
      const mine = new MineBox();
      expect(mine.now.pace, JSON.stringify(had)).toBe(goes);
      mine.change({ fov: 80 });
      expect([new MineBox().now.pace, new MineBox().now.fov]).toEqual([goes, 80]);
    }
    // And March is kept by whoever picks it now.
    localStorage.clear();
    new MineBox().change({ pace: 'march' });
    expect(new MineBox().now.pace).toBe('march');
  });

  it('says how fast each ant falls, and says so afresh when a number changes', () => {
    const box = new SettingsBox();
    screen(box);
    const all = (): string => [...ui.querySelectorAll('.set-say')].map((e) => e.textContent).join(' ');
    expect(all()).toMatch(/worker 1\.6, soldier 2\.[01], flyer 2\.4/);
    box.set('airDensity', 5);
    expect(all()).not.toContain('worker 1.6');
  });

  /** The performance display: off, one line, or all of it. */
  const info = (id: string): HTMLElement => ui.querySelector(`.panel-home [data-choice="${id}"]`) as HTMLElement;
  const lately = { average: 48.8, lowest: 31.25 };

  it('says how fast it runs in one line, in all of them or not at all, and remembers which on this phone', () => {
    const h = screen();
    h.update(hudFrame());
    expect(part('hud-test').hidden).toBe(true);
    expect(info('off').getAttribute('aria-checked')).toBe('true');
    info('compact').click();
    h.update(hudFrame('worker', { loadingSquares: 2, lately }));
    expect(part('hud-test').textContent).toBe('60 FPS · avg 49 · low 31');
    info('detailed').click();
    h.update(hudFrame('worker', { loadingSquares: 2, lately }));
    expect(part('hud-test').textContent).toBe('60 FPS · avg 49 · low 31\nSlowest moment 41 · frame 20.5 ms, worst 32.0\nSharpness: 2x\nTriangles: 457,000 seen, 39,000 in shadows\n2 squares loading');
    h.dispose();
    const again = screen();
    again.update(hudFrame());
    expect(part('hud-test').hidden).toBe(false);
    info('off').click();
    again.update(hudFrame());
    expect(part('hud-test').hidden).toBe(true);
  });

  it('has all of it where the test info was on up to v3.0.50, and none where it was off', () => {
    localStorage.setItem('dominion.mine', JSON.stringify({ fov: 70 }));
    localStorage.setItem('dominion.testInfo', '1');
    expect(new MineBox().now).toEqual({ ...MY_DEFAULTS, fov: 70, testInfo: 'detailed', pace: 'march' });
    // Once, and from then on it is what she picks.
    new MineBox().change({ testInfo: 'compact' });
    expect([new MineBox().now.testInfo, localStorage.getItem('dominion.testInfo')]).toEqual(['compact', null]);
    localStorage.clear();
    localStorage.setItem('dominion.testInfo', '0');
    expect(new MineBox().now).toEqual(MY_DEFAULTS);
  });

  it('writes how fast it runs no more than four times a second', () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    try {
      const h = screen(), seen = new Set<string | null>();
      info('compact').click();
      for (let i = 0; i < 120; i += 1) {
        vi.advanceTimersByTime(1000 / 60);
        h.update(hudFrame('worker', { fps: 100 + i, lately }));
        seen.add(part('hud-test').textContent);
      }
      expect(seen.size).toBeGreaterThan(5);
      expect(seen.size).toBeLessThanOrEqual(9);
    } finally {
      vi.useRealTimers();
    }
  });

  it('steps in whole steps, even from an end that isn’t one', () => {
    const day = SETTING_SPECS.find((s) => s.id === 'dayMinutes')!;
    const size = SETTING_SPECS.find((s) => s.id === 'antSize')!;
    expect(snapped(day, 180.9)).toBe(180);
    expect(stepped(day, 2, 1)).toBe(5);
    expect(stepped(day, 5, -1)).toBe(2);
    expect(stepped(day, 1440, 1)).toBe(1440);
    expect(stepped(size, 1, 1)).toBe(1.1);
    expect(stepped(size, 1.1, -1)).toBe(1);
    expect(valueText(size, 1.1)).toBe('1.1×');
    const say = (id: string, v: number): string => valueText([...SETTING_SPECS, ...MY_DIALS].find((s) => s.id === id)!, v);
    expect(say('hopUp', 0.18)).toBe('0.18 s');
    expect(say('creepSpeed', 0.5)).toBe('0.5 cm/s');
    expect(say('hopWorker', 1.5)).toBe('1.5× her length');
    expect(say('soldierSpeed', 12.8)).toBe('12.8 cm/s');
  });
});

describe('Edit controls', () => {
  /** jsdom lays nothing out. A button is as big as its style says, anything else 60 by 40, where its style puts it or in the middle. */
  const boxes = (): void => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const { style } = this as HTMLElement;
      const at = (v: string, all: number): number => (v === '' ? all / 2 : parseFloat(v));
      const size = Number(/scale\(([\d.]+)\)/.exec(style?.transform ?? '')?.[1] ?? 1);
      const own = (this as HTMLElement).dataset?.button !== undefined && style.width !== '';
      const w = (own ? parseFloat(style.width) : 60) * size, h = (own ? parseFloat(style.height) : 40) * size;
      // The stick puts itself in its place, by where its ring is moved to.
      const moved = this.className === 'stick-face' ? /translate\(([\d.]+)px, ([\d.]+)px\)/.exec((this.parentElement as HTMLElement).style.transform) : null;
      // What only says something is held by its edges until it is moved.
      const held = style?.transform === 'none', left = parseFloat(style?.left ?? '');
      const x = moved ? Number(moved[1]) : held ? (Number.isNaN(left) ? 932 - parseFloat(style.right) - w / 2 : left + w / 2) : at(style?.left ?? '', 932), y = moved ? Number(moved[2]) : held ? parseFloat(style.top) + h / 2 : at(style?.top ?? '', 430);
      return { left: x - w / 2, top: y - h / 2, width: w, height: h, right: x + w / 2, bottom: y + h / 2, x: x - w / 2, y: y - h / 2, toJSON: () => '' } as DOMRect;
    });
  };
  afterEach(() => void vi.restoreAllMocks());
  const outline = (id: string): HTMLElement => ui.querySelector(`[data-item="${id}"]`) as HTMLElement;
  const drag = (id: string, dx: number, dy: number, end = 'pointerup'): void => {
    touch(outline(id), 'pointerdown', 1, 400, 200);
    touch(outline(id), 'pointermove', 1, 400 + dx, 200 + dy);
    touch(outline(id), end, 1, 400 + dx, 200 + dy);
  };
  /** Off the grid, and with something in every piece, unless it is about those two. */
  const start = (ways = { grid: false, examples: true }): { c: Controls; h: Hud; layout: LayoutBox } => {
    boxes();
    localStorage.setItem('dominion.arrange', JSON.stringify(ways));
    const mine = each(), layout = new LayoutBox();
    const c = thumbs(mine, layout);
    const h = new Hud({ settings: new SettingsBox(), mine, layout, changeSetting: () => {}, onLeave: () => {}, version: 'v' });
    ui.append(h.element);
    open.push(h);
    h.update(hudFrame('flyer'));
    c.read();
    part('hud-menu').click();
    part('panel-settings').click();
    part('set-arrange').click();
    return { c, h, layout };
  };

  const slide = (percent: number): void => {
    const slider = ui.querySelector('.arrange-bar input') as HTMLInputElement;
    slider.value = String(percent);
    slider.dispatchEvent(new Event('input'));
    slider.dispatchEvent(new Event('change'));
  };
  const tab = (mode: string): void => (ui.querySelector(`[data-mode="${mode}"]`) as HTMLElement).click();
  const shape = (id: string): void => (ui.querySelector(`[data-pick="${id}"]`) as HTMLElement).click();
  const title = (): string | null | undefined => ui.querySelector('.arrange-bar strong')?.textContent;
  /** Put everything somewhere of its own: jsdom has in the middle what the style sheet puts in its place. */
  const spread = (): void => {
    const spots: Record<string, [number, number]> = { compass: [0, -190], place: [0, -120], alert: [0, -70], side: [-350, -80], view: [-60, 0] };
    for (const [id, [dx, dy]] of Object.entries(spots)) drag(id, dx, dy);
  };

  it('keeps clear what hangs from the compass, and puts the compass itself where it was dropped', () => {
    const { layout } = start();
    // It is 60 by 40 here like all else, and the chip under it so much more.
    expect([outline('compass').style.height, outline('place').style.height]).toEqual(['71.7px', '40px']);
    expect([part('hud-aim').hidden, part('hud-aim').textContent]).toEqual([false, 'Dew85 cm']);
    spread();
    drag('compass', 0, 5);
    const at = layout.point('compass')!;
    // Its box' middle, and not that of the outline, which is lower by half the tag. The top of the screen is what it ends at.
    expect(outline('compass').style.transform).toBe(`translate(${at.x - 30}px, ${Number((at.y - 20).toFixed(6))}px)`);
    drag('compass', 0, -300);
    expect(layout.point('compass')!.y).toBeCloseTo(20, 5);
    drag('compass', 0, 600);
    expect(layout.point('compass')!.y).toBeLessThanOrEqual(430 - 31.7 - 20);
  });

  it('shows every control there is, hers to use now or not, and stills the game under them', () => {
    const { c } = start();
    for (const id of ['stick', 'paces', 'fly', 'hop', 'grab', 'bite', 'sting', 'grip', 'act', 'more', 'hotbar', 'view', 'vitals', 'needs', 'quests', 'compass', 'place', 'alert', 'side', 'menu']) expect(outline(id).hidden).toBe(false);
    // Land is for in the air, and that is the other tab.
    expect([button('rise'), button('jump'), button('land')].map((b) => b.hidden)).toEqual([false, false, true]);
    expect(outline('land').hidden).toBe(true);
    tab('air');
    expect([button('rise'), button('jump'), button('land')].map((b) => [b.hidden, b.textContent?.trim()])).toEqual([[false, 'Up'], [false, 'Down'], [false, 'Land']]);
    expect(outline('land').hidden).toBe(false);
    expect(part('hud-alert').hidden).toBe(false);
    touch(host, 'pointerdown', 9, 150, 260);
    touch(window, 'pointermove', 9, 150, 160);
    expect(c.read()).toMatchObject({ moveX: 0, moveY: 0 });
    part('arrange-done').click();
    c.read();
    expect(cockpit).toMatchObject({ panelOpen: false, editing: false });
    // She stands on the ground, whichever tab was open last.
    expect(button('land').hidden).toBe(true);
    expect(button('jump').textContent?.trim()).toBe('Hop');
    expect(part('hud-alert').hidden).toBe(true);
    expect(ui.querySelector('.arrange')).toBeNull();
  });

  it('moves and resizes, keeps it for next time, and puts everything back at once', () => {
    const { c, layout } = start(), was = layout.point('hop')!, stick = layout.point('stick')!, { size } = layout.get('stick')!;
    drag('hop', -160, -70);
    expect(layout.point('hop')).toEqual({ x: expect.closeTo(was.x - 160, 5), y: expect.closeTo(was.y - 70, 5) });
    slide(150);
    expect(button('jump').style.transform).toContain('scale(1.5)');
    const again = new LayoutBox();
    for (const item of layout.items) again.track({ ...item, element: document.createElement('button') });
    expect(again.get('hop')).toEqual(layout.get('hop'));
    // The stick rests where it was put, as big as it was made.
    spread();
    drag('stick', 100, -60);
    expect(layout.point('stick')).toEqual({ x: expect.closeTo(stick.x + 100, 5), y: expect.closeTo(stick.y - 60, 5) });
    expect(host.querySelector<HTMLElement>('.stick')?.style.transform).toBe(`translate(${layout.point('stick')!.x}px, ${layout.point('stick')!.y}px) scale(${size})`);
    part('arrange-reset').click();
    expect(layout.point('hop')).toEqual(was);
    expect(layout.now()).toEqual({ name: '', both: {}, ground: {}, air: {} });
    expect(new LayoutBox().now()).toEqual({ name: '', both: {}, ground: {}, air: {} });
    expect(layout.point('stick')).toEqual(stick);
    part('arrange-done').click();
    c.read();
  });

  it('has a layout for the ground and one for the air, and changes over as she takes off and lands', () => {
    const { c, h, layout } = start(), was = layout.point('hop')!;
    drag('hop', -200, 0);
    tab('air');
    // One button with two names is in one place until it is moved in the air as well.
    expect(layout.point('hop')).toEqual({ x: expect.closeTo(was.x - 200, 5), y: expect.closeTo(was.y, 5) });
    drag('hop', -100, -100);
    shape('hexagon');
    slide(130);
    part('arrange-done').click();
    c.read();
    const now = (): (string | undefined)[] => [button('jump').style.left, button('jump').style.top, button('jump').style.transform, button('jump').dataset.shape];
    const ground = now();
    // Right where it was let go, on top of others.
    expect(parseFloat(ground[0]!)).toBeCloseTo(was.x - 200, 1);
    expect(ground[3]).toBe('circle');
    const up = newBody('flyer', world(0, 0), 0);
    up.mode = 'air';
    h.update(hudFrame('flyer', { body: up }));
    c.read();
    expect(cockpit.flying).toBe(true);
    const air = now();
    expect(air[2]).toContain('scale(1.3)');
    expect(air[3]).toBe('hexagon');
    expect(air[1]).not.toBe(ground[1]);
    h.update(hudFrame('flyer'));
    c.read();
    expect(now()).toEqual(ground);
  });

  it('clicks hexagons together as a honeycomb, and keeps the pattern when all of them grow', () => {
    const { layout } = start({ grid: true, examples: true });
    spread();
    tab('air');
    expect(title()).toBe('All buttons, or tap one');
    shape('hexagon-flat');
    const shapes = (mode: 'ground' | 'air'): unknown[] => layout.spots(mode).filter((s) => s.shape !== undefined).map((s) => s.shape);
    expect(shapes('air')).toEqual(Array(7).fill('hexagon-flat'));
    // The other layout keeps its own.
    expect(shapes('ground')).toEqual(Array(6).fill('circle'));
    // All as big as each other, the others out of the way, and Down where there is room round it.
    for (const [id, x, y] of [['bite', 330, 330], ['sting', 430, 330], ['grip', 330, 240], ['grab', 430, 240], ['act', 520, 330], ['more', 520, 240], ['hop', 760, 330], ['fly', 760, 160], ['land', 660, 160]] as const) layout.put(id, { x, y }, 1, 'hexagon-flat');
    // Up let go somewhere near over Down, and Land near the notch between them.
    const of = (label: string): { x: number; y: number } => layout.spots('air').find((s) => s.label === label)!;
    const near = (id: string, label: string, dx: number, dy: number): void => drag(id, of('Down').x + dx - of(label).x, of('Down').y + dy - of(label).y);
    near('fly', 'Up', 6, -76);
    near('land', 'Land', -58, -41);
    const [up, land, down] = [of('Up'), of('Land'), of('Down')];
    expect([up.x - down.x, down.y - up.y]).toEqual([expect.closeTo(0, 1), expect.closeTo(71.5, 1)]);
    expect([land.x - down.x, down.y - land.y]).toEqual([expect.closeTo(-61.96, 1), expect.closeTo(35.75, 1)]);
    touch(part('arrange'), 'pointerdown', 1, 10, 10);
    slide(150);
    expect(layout.spots('air').filter((s) => s.shape !== undefined).map((s) => s.w)).toEqual(Array(7).fill(117));
    expect(of('Down').y - of('Up').y).toBeCloseTo(105.25, 0);
    expect(of('Land').x - of('Down').x).toBeCloseTo(-91.2, 0);
  });

  it('loses nothing off the edge, the menu button least of all', () => {
    const { layout } = start();
    drag('view', -100, 0);
    drag('menu', 5000, -5000);
    expect(layout.point('menu')).toEqual({ x: 902, y: 20 });
    drag('menu', -5000, 5000, 'pointercancel');
    expect(layout.point('menu')).toEqual({ x: 30, y: 410 });
  });

  it('lets anything stand on top of anything else, moved or grown, and nothing else moves for it', () => {
    const { layout } = start();
    spread();
    const places = (): Record<string, unknown> => Object.fromEntries(layout.items.map((i) => [i.id, layout.point(i.id)])), before = places(), fly = layout.point('fly')!, hop = layout.point('hop')!;
    drag('hop', fly.x - hop.x - 7, fly.y - hop.y - 3);
    expect(layout.point('hop')).toEqual({ x: expect.closeTo(fly.x - 7, 5), y: expect.closeTo(fly.y - 3, 5) });
    const paces = layout.point('paces')!;
    drag('view', paces.x - layout.point('view')!.x, paces.y - layout.point('view')!.y);
    expect(layout.point('view')).toEqual({ x: expect.closeTo(paces.x, 5), y: expect.closeTo(paces.y, 5) });
    slide(200);
    expect(layout.get('view')!.size).toBe(2);
    const { hop: _, view: __, ...after } = places(), { hop: ___, view: ____, ...rest } = before;
    expect(after).toEqual(rest);
    // And it is all the same at the next start.
    const again = new LayoutBox();
    again.suit(layout.fit);
    for (const item of layout.items) again.track({ ...item, element: document.createElement('button') });
    for (const { id } of layout.items) expect(again.point(id), id).toEqual(layout.point(id) === undefined ? undefined : { x: expect.closeTo(layout.point(id)!.x, 1), y: expect.closeTo(layout.point(id)!.y, 1) });
  });

  it('gives a finger the smaller of two that lie on each other', () => {
    const { layout } = start();
    drag('view', layout.point('hop')!.x - layout.point('view')!.x, layout.point('hop')!.y - layout.point('view')!.y);
    expect(Number(outline('view').style.zIndex)).toBeGreaterThan(Number(outline('hop').style.zIndex));
  });

  it('shows the other layout’s buttons while something is held that has one place for both', () => {
    start();
    spread();
    touch(outline('view'), 'pointerdown', 1, 400, 200);
    touch(outline('view'), 'pointerup', 1, 400, 200);
    expect(ui.querySelectorAll('.arrange-ghost').length).toBe(9);
    drag('hop', 0, -1);
    expect(ui.querySelector('.arrange-ghost')).toBeNull();
  });

  it('shows what is really there, with the name of what isn’t, and an example in everything when asked to', () => {
    const { c } = start({ grid: false, examples: false }), names = (): string[] => [...ui.querySelectorAll('.arrange-item:not([hidden]) .arrange-name')].map((n) => n.textContent!).filter((n) => n !== '');
    c.read();
    expect(part('hud-alert').classList.contains('is-absent')).toBe(true);
    expect([part('hud-aim').hidden, part('hud-loading').hidden]).toEqual([true, true]);
    expect(names()).toEqual(expect.arrayContaining(['Messages', 'Quests']));
    const examples = ui.querySelector('[data-way="examples"]') as HTMLElement;
    expect(examples.getAttribute('aria-pressed')).toBe('false');
    examples.click();
    c.read();
    expect([part('hud-alert').classList.contains('is-absent'), part('hud-aim').hidden, part('hud-loading').textContent]).toEqual([false, false, 'Loading land nearby']);
    expect(names()).toEqual([]);
    examples.click();
    c.read();
    expect([part('hud-alert').classList.contains('is-absent'), part('hud-aim').hidden, part('hud-loading').hidden]).toEqual([true, true, true]);
    part('arrange-done').click();
    expect([part('hud-alert').hidden, part('hud-alert').classList.contains('is-absent')]).toEqual([true, false]);
  });

  it('goes from line to line on the grid, by the edge that is nearest to the side of the screen, and right to that side', () => {
    const { layout } = start({ grid: true, examples: true }), edges = (id: string): number[] => {
      const { x, y } = layout.point(id)!;
      return [x - 30, x + 30, y - 20, y + 20].map((v, i) => ((v - (i < 2 ? 466 : 215)) % 10 + 10) % 10);
    };
    expect(part('arrange').classList.contains('has-grid')).toBe(true);
    // Lower right: by its right and lower edge. In the middle by its middle.
    layout.put('menu', { x: 700, y: 330 }, 1);
    drag('menu', 23, 17);
    expect([edges('menu')[1], edges('menu')[3]]).toEqual([expect.closeTo(0, 5), expect.closeTo(0, 5)]);
    drag('menu', 466 - layout.point('menu')!.x + 3, 215 - layout.point('menu')!.y - 4);
    expect(layout.point('menu')).toEqual({ x: 466, y: 215 });
    drag('menu', 5000, -5000);
    expect(layout.point('menu')).toEqual({ x: 902, y: 20 });
    (ui.querySelector('[data-way="grid"]') as HTMLElement).click();
    drag('menu', -101.5, 33.25);
    expect(layout.point('menu')).toEqual({ x: expect.closeTo(800.5, 5), y: expect.closeTo(53.25, 5) });
    expect(JSON.parse(localStorage.getItem('dominion.arrange')!)).toEqual({ grid: false, examples: true });
  });

  it('fades whatever the open paces lie over, and brings it back', () => {
    boxes();
    const layout = new LayoutBox();
    const c = thumbs(undefined, layout);
    c.read();
    // In jsdom the paces open in the middle.
    layout.put('view', { x: 466, y: 215 }, 1);
    tapPace('menu');
    expect(button('jump').classList.contains('is-behind')).toBe(false);
    expect(button('view').classList.contains('is-behind')).toBe(true);
    expect(pick('').classList.contains('is-behind')).toBe(false);
    tapPace('march');
    expect(host.querySelector('.is-behind')).toBeNull();
  });

  it('takes a press that hardly moves for picking, not moving', () => {
    const { layout } = start();
    drag('view', 3, 2);
    expect(layout.now().both.view).toBeUndefined();
    expect(title()).toBe('View');
    // It has no other shape to wear.
    expect([...ui.querySelectorAll<HTMLButtonElement>('.arrange-shape')].every((b) => b.disabled)).toBe(true);
  });

  it('gives the stick the side of the screen it rests on', () => {
    const layout = new LayoutBox();
    layout.put('stick', { x: 746, y: 258 }, 0.75);
    const c = thumbs(undefined, layout);
    touch(host, 'pointerdown', 1, 700, 260);
    touch(window, 'pointermove', 1, 700, 150);
    expect(c.read()).toMatchObject({ moveY: 1, turn: 0 });
    touch(host, 'pointerdown', 2, 200, 200);
    touch(window, 'pointermove', 2, 300, 200);
    expect(c.read().turn).toBeGreaterThan(0.3);
  });

  it('brings along what an older version kept, and makes sense of rubbish', () => {
    localStorage.setItem('dominion.layout', JSON.stringify({ jump: { x: 0.9, y: 0.8, size: 1.2 }, menu: { x: 0.5, y: 0.1, size: 50 }, view: null, stick: { x: NaN, y: 0, size: 1 } }));
    const c = new LayoutBox();
    thumbs(undefined, c);
    expect(c.point('hop')).toEqual({ x: expect.closeTo(838.8, 5), y: 344 });
    expect(c.get('hop', 'air')).toEqual(c.get('hop', 'ground'));
    expect(c.get('menu')).toMatchObject({ from: 'middle top', x: 0, size: 2 });
    expect(c.now().both.stick).toBeUndefined();
    c.keep();
    // What an older version of the game reads stays where it lay, and what this one keeps is beside it.
    expect(localStorage.getItem('dominion.layout')).not.toBeNull();
    expect(new LayoutBox().now().ground.hop).toEqual(c.now().ground.hop);
    localStorage.removeItem('dominion.layouts');
    localStorage.removeItem('dominion.layout');
    for (const bad of ['{oops', '"no"', '{"dominionHud":1,"ground":[],"both":{"menu":{"from":"left bottom top","x":1,"y":1}}}']) {
      localStorage.setItem('dominion.hud', bad);
      expect(new LayoutBox().now().both.menu).toBeUndefined();
      localStorage.setItem('dominion.layouts', bad);
      expect(new LayoutBox().now().both.menu).toBeUndefined();
      localStorage.removeItem('dominion.layouts');
    }
  });

  describe('designs', () => {
    const shelf = (name: string): HTMLElement => ui.querySelector(`.shelf-${name}`) as HTMLElement;
    const said = (): string | null => shelf('foot').querySelector('p')!.textContent;
    const type = (name: string): void => {
      (shelf('name').querySelector('input') as HTMLInputElement).value = name;
    };
    const clip = (over: Partial<Clipboard>): void => void Object.defineProperty(navigator, 'clipboard', { value: over, configurable: true });
    const press = (words: string): void => (ui.querySelector(`.shelf [aria-label="${words}"]`) as HTMLElement).click();
    const later = async (): Promise<void> => void await new Promise((r) => setTimeout(r));

    it('saves under a name, loads it back, and lets a load be undone', () => {
      const { layout } = start();
      drag('hop', -120, 0);
      const mine = layout.now();
      part('arrange-designs').click();
      shelf('save').click();
      expect(said()).toBe('Give it a name first');
      type(' left-handed ');
      shelf('save').click();
      expect(said()).toMatch(/ready-made/);
      type('  Left   thumb <b>');
      shelf('save').click();
      expect(said()).toBe('Saved as Left thumb <b>');
      expect(shelf('mine').querySelector('span')?.textContent).toBe('Left thumb <b>');
      press('Load Left-handed');
      expect([layout.left, layout.point('hop')!.x < 466]).toEqual([true, true]);
      shelf('undo').click();
      expect(layout.now().ground).toEqual(mine.ground);
      press('Load Bars at the bottom');
      expect(said()).toBe('Loaded Bars at the bottom');
      // What was never saved is, before another one takes its place.
      layout.put('menu', { x: 400, y: 200 }, 1);
      const changed = layout.now();
      press('Load Standard');
      expect(said()).toBe('Loaded Standard. Yours is kept as My layout');
      press('Load My layout');
      expect(layout.now()).toEqual({ ...changed, name: 'My layout' });
      press('Delete My layout');
      press('Delete My layout');
      layout.use(mine);
      press('Load Left thumb <b>');
      expect(layout.now()).toEqual({ ...mine, name: 'Left thumb <b>' });
      // The same name again takes the old one's place.
      type('left thumb <b>');
      shelf('save').click();
      expect(shelf('mine').querySelectorAll('.shelf-row')).toHaveLength(1);
      press('Delete left thumb <b>');
      expect(shelf('mine').querySelectorAll('.shelf-row')).toHaveLength(1);
      press('Delete left thumb <b>');
      expect(shelf('mine').textContent).toBe('None saved yet');
      // Escape goes one step back at a time.
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
      expect(shelf('card')).toBeNull();
      expect(part('arrange-bar').hidden).toBe(false);
    });

    it('goes out as text and comes back the same, by the clipboard, a box or a file', async () => {
      let board = '';
      clip({ writeText: async (t) => void (board = t), readText: async () => board });
      const { layout } = start();
      spread();
      drag('hop', -200, 0);
      const hop = layout.get('hop')!;
      drag('stick', 100, -60);
      // Without a place for the map it would be a design from before that, and get one.
      layout.put('map', { x: 700, y: 250 }, 1);
      const mine = parseDesign(designText(layout.now('Mine')));
      part('arrange-designs').click();
      type('Mine');
      shelf('copy').click();
      await later();
      expect(said()).toMatch(/^Copied/);
      const text = board;
      expect(JSON.parse(text)).toMatchObject({ dominionHud: 4, name: 'Mine', madeOn: '932 x 430', ground: { hop: { from: hop.from, x: expect.closeTo(hop.x, 1), y: expect.closeTo(hop.y, 1), shape: 'circle' } } });
      press('Load Left-handed');
      shelf('clip').click();
      await later();
      expect(said()).toBe('Loaded Mine');
      expect(layout.now()).toEqual(mine);

      board = 'milk, eggs';
      shelf('clip').click();
      await later();
      expect(said()).toBe('What you copied isn’t a HUD design');
      expect(layout.now()).toEqual(mine);

      // No reading allowed: a box to paste into. Curly quotes and words round it are forgiven.
      clip({ readText: () => Promise.reject(new Error('no')) });
      press('Load Left-handed');
      expect(shelf('paste').hidden).toBe(true);
      shelf('clip').click();
      await later();
      expect(shelf('paste').hidden).toBe(false);
      (ui.querySelector('.shelf textarea') as HTMLTextAreaElement).value = `Here you go:\n${text.replaceAll('"', '\u201d')}\nEnjoy`;
      shelf('take').click();
      expect(layout.now()).toEqual(mine);

      press('Load Left-handed');
      const file = ui.querySelector('.shelf input[type="file"]') as HTMLInputElement;
      Object.defineProperty(file, 'files', { value: [{ size: text.length, text: async () => text }], configurable: true });
      file.dispatchEvent(new Event('change'));
      await later();
      expect(said()).toBe('Loaded Mine');
      expect(layout.now()).toEqual(mine);
    });
  });
});

describe('the stress test, from the settings', () => {
  const withStress = (onStress?: () => void): Hud => {
    const h = new Hud({ settings: new SettingsBox(), changeSetting: () => {}, onStress, onLeave: () => {}, version: 'v3.0.10 · test' });
    ui.append(h.element);
    open.push(h);
    return h;
  };

  it('has its button on a page of its own, which makes way and starts it', () => {
    const go = vi.fn(() => expect(cockpit.panelOpen).toBe(false));
    withStress(go);
    (ui.querySelector('.hud-menu') as HTMLElement).click();
    (ui.querySelector('.panel-settings') as HTMLElement).click();
    const button = ui.querySelector('.set-dev .set-stress') as HTMLElement;
    button.click();
    expect(go).toHaveBeenCalledOnce();
    expect((ui.querySelector('.panel') as HTMLElement).hidden).toBe(true);
  });

  it('isn’t offered where there can’t be one', () => {
    withStress();
    expect(ui.querySelector('.set-stress')).toBeNull();
    expect(ui.textContent).not.toContain('DEV');
  });

  it('has the recorder above it, in a room too, which makes way as well', () => {
    const go = vi.fn(() => expect(cockpit.panelOpen).toBe(false));
    const h = new Hud({ settings: new SettingsBox(), changeSetting: () => {}, onRecord: go, onLeave: () => {}, version: 'v3.0.27 · test' });
    ui.append(h.element);
    open.push(h);
    (ui.querySelector('.hud-menu') as HTMLElement).click();
    (ui.querySelector('.panel-settings') as HTMLElement).click();
    expect(ui.querySelector('.set-stress')).toBeNull();
    const button = ui.querySelector('.set-record') as HTMLElement;
    expect(button.textContent).toBe('Record 60 seconds');
    button.click();
    expect(go).toHaveBeenCalledOnce();
  });

  it('keeps the thumbs from her while it runs, and gives them back', () => {
    const c = thumbs();
    cockpit.testing = true;
    touch(host, 'pointerdown', 1, 120, 320);
    touch(host, 'pointermove', 1, 120, 240);
    expect(c.read()).toMatchObject({ moveX: 0, moveY: 0 });
    expect((host.querySelector('.thumbs') as HTMLElement).hidden).toBe(true);
    touch(host, 'pointerup', 1, 120, 240);
    cockpit.testing = false;
    touch(host, 'pointerdown', 2, 120, 320);
    touch(host, 'pointermove', 2, 120, 240);
    expect(c.read().moveY).toBeGreaterThan(0);
    expect((host.querySelector('.thumbs') as HTMLElement).hidden).toBe(false);
  });
});

describe('trying out a life, from the settings', () => {
  const withTrials = (life: ReturnType<typeof newLife>, tryOut?: (what: Trial) => void): HTMLElement => {
    const h = new Hud({ settings: new SettingsBox(), changeSetting: () => {}, onRecord: () => {}, trials: tryOut && { life: () => life, tryOut }, onLeave: () => {}, version: 'v3.0.35 · test' });
    ui.append(h.element);
    open.push(h);
    (ui.querySelector('.hud-menu') as HTMLElement).click();
    (ui.querySelector('.panel-settings') as HTMLElement).click();
    return ui.querySelector('.set-dev') as HTMLElement;
  };
  const press = (page: HTMLElement, line: string, button: string): HTMLElement => {
    const b = [...page.querySelectorAll<HTMLElement>(`[aria-label="${line}"] button`)].find((x) => x.textContent === button) as HTMLElement;
    b.click();
    return b;
  };

  it('sets the stage, fills and empties, and makes her grow faster, and the page stays open for it', () => {
    const tried: Trial[] = [], life = newLife('a1', 'flyer', null, 'n:0');
    const page = withTrials(life, (what) => tried.push(what));
    expect(page.querySelector('[aria-label="Stage"] [aria-checked="true"]')?.textContent).toBe('Hatchling');
    expect(page.querySelector('[aria-label="Growing"] [aria-checked="true"]')?.textContent).toBe('1x');
    expect(press(page, 'Stage', 'Sub-adult').getAttribute('aria-checked')).toBe('true');
    press(page, 'Food', 'Empty');
    press(page, 'Water', 'Fill');
    expect(press(page, 'Growing', '20x').getAttribute('aria-checked')).toBe('true');
    // Pressed as often as she likes, and never lit.
    expect([press(page, 'Level', '+10'), press(page, 'Level', '+1')].map((b) => b.getAttribute('aria-checked'))).not.toContain('true');
    expect(tried).toEqual([{ growth: 0.75 }, { food: 0 }, { water: 1 }, { growing: 20 }, { levels: 10 }, { levels: 1 }]);
    expect((ui.querySelector('.panel') as HTMLElement).hidden).toBe(false);
  });

  it('dies with the settings out of the way', () => {
    const go = vi.fn(() => expect(cockpit.panelOpen).toBe(false));
    (withTrials(newLife('a1', 'worker', null, 'n:0'), go).querySelector('.set-die') as HTMLElement).click();
    expect(go).toHaveBeenCalledExactlyOnceWith({ die: true });
  });

  it('hatches anew with one press, back in the game', () => {
    const go = vi.fn(() => expect(cockpit.panelOpen).toBe(false));
    (withTrials(grownLife('a1', 'flyer', null, 'n:0'), go).querySelector('.set-hatch') as HTMLElement).click();
    expect(go).toHaveBeenCalledExactlyOnceWith({ hatch: true });
  });

  it('isn’t there in a room: others would see it', () => {
    expect(withTrials(newLife('a1', 'worker', null, 'n:0')).textContent).not.toContain('Die now');
  });
});

describe('what she can do in a fight, on its buttons', () => {
  const HER = { kind: 'worker', growth: 1, stamina: 1, spent: false } as const;
  /** A frame of the game: the fight says what there is to do it to and asks what she wants. */
  const frame = (c: Controls, seconds = 1 / 30, near = true, who: typeof HER | (Omit<typeof HER, 'stamina'> & { stamina: number }) = HER): (string | null)[] => {
    c.read();
    const { abilities } = cockpit;
    abilities.step(seconds, who, DEFAULT_SETTINGS);
    for (const id of ['grip', 'bite'] as const) abilities.offer(id, true, near);
    return (['grip', 'bite'] as const).map((id) => {
      const wish = abilities.wish(id);
      if (wish === 'does') abilities.did(id, { landed: near, goesOn: id === 'grip' });
      if (wish === 'ends') abilities.ends(id);
      return wish;
    });
  };
  const run = (c: Controls, seconds: number): string[] => Array.from({ length: Math.round(seconds * 30) }, () => frame(c)).flat().filter((w) => w !== null);
  const word = (id: string): string => button(id).querySelector('span')!.textContent!;
  const ring = (id: string): number => 100 - parseFloat((button(id).querySelector('.ability-ring') as HTMLElement).style.getPropertyValue('--left'));

  it('are there all the time, quieter while there is nothing to do it to, and as if there were while the controls are arranged', () => {
    const c = thumbs(), at = (): unknown[] => ['grip', 'bite', 'sting'].map((id) => [button(id).hidden, button(id).dataset.state]);
    cockpit.abilities.step(0.1, HER, DEFAULT_SETTINGS);
    c.read();
    expect(at()).toEqual([[false, 'far'], [false, 'far'], [false, 'far']]);
    frame(c);
    c.read();
    expect(at()).toEqual([[false, 'ready'], [false, 'ready'], [false, 'far']]);
    cockpit.panelOpen = cockpit.editing = cockpit.examples = true;
    c.read();
    expect(at()).toEqual([[false, 'ready'], [false, 'ready'], [false, 'ready']]);
  });

  it('Grip fills its ring, becomes Release with no finger on it, and a tap lets go', () => {
    const c = thumbs();
    frame(c);
    touch(button('grip'), 'pointerdown', 1, 650, 268);
    expect(run(c, 0.8)).toEqual(['begins']);
    c.read();
    expect([button('grip').dataset.state, word('grip')]).toEqual(['holding', 'Grip']);
    expect(ring('grip')).toBeGreaterThan(45);
    expect(ring('grip')).toBeLessThan(60);
    // Her thumb slides: it turns the view as well, and holds on all the same.
    touch(window, 'pointermove', 1, 690, 268);
    expect(run(c, 0.8)).toEqual(['does']);
    touch(window, 'pointerup', 1, 690, 268);
    expect(run(c, 1)).toEqual([]);
    cockpit.stamina = 0.5;
    c.read();
    expect([button('grip').dataset.state, word('grip'), button('grip').getAttribute('aria-label')]).toEqual(['active', 'Release', 'Release']);
    // Now it is her stamina, and under the word how well she still holds.
    expect(ring('grip')).toBeCloseTo(50, 0);
    expect((button('grip').querySelector('.ability-lasts') as HTMLElement).hidden).toBe(true);
    cockpit.abilities.lasts('grip', 0.3);
    c.read();
    expect((button('grip').querySelector('.ability-lasts') as HTMLElement).hidden).toBe(false);
    touch(button('grip'), 'pointerdown', 2, 650, 268);
    touch(window, 'pointerup', 2, 650, 268);
    expect(run(c, 0.2)).toEqual(['ends']);
    c.read();
    expect(word('grip')).toBe('Grip');
  });

  it.each([
    ['is lifted', () => touch(window, 'pointerup', 1, 650, 268)],
    ['is taken by the phone', () => touch(window, 'pointercancel', 1, 650, 268)],
    ['is forgotten as the app goes away', () => window.dispatchEvent(new Event('pagehide'))],
    ['is under the menu', () => {
      cockpit.panelOpen = true;
    }],
  ])('a thumb that %s before the ring is full holds on to nothing', (_, end) => {
    const c = thumbs();
    frame(c);
    touch(button('grip'), 'pointerdown', 1, 650, 268);
    run(c, 1.4);
    end();
    expect(run(c, 2)).toEqual([]);
    expect(cockpit.abilities.now('grip')).toMatchObject({ state: 'ready', landed: 0 });
  });

  it('Bite is one for a tap and goes on while it is held, shows the wait, and jumps when it lands', () => {
    const c = thumbs();
    frame(c);
    touch(button('bite'), 'pointerdown', 1, 650, 340);
    touch(window, 'pointerup', 1, 650, 340);
    expect(run(c, 0.1)).toEqual(['does']);
    c.read();
    expect([button('bite').dataset.state, button('bite').dataset.flash]).toEqual(['cooling', 'landed-1']);
    expect(ring('bite')).toBeGreaterThan(60);
    expect(run(c, 1.5)).toEqual([]);
    touch(button('bite'), 'pointerdown', 1, 650, 340);
    expect(run(c, 2)).toHaveLength(4);
    touch(window, 'pointerup', 1, 650, 340);
    expect(run(c, 1)).toEqual([]);
  });

  it('has a key for each as well', () => {
    const c = thumbs();
    frame(c);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH' }));
    expect(run(c, 1.6)).toEqual(['begins', 'does']);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyH' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyB' }));
    expect(run(c, 1)).toEqual(['does']);
  });
});

describe('the panel of an animal', () => {
  const foe = { name: 'Earthworm', health: 90, most: 150 };
  const shown = (h: Hud, more: Partial<HudFrame>): string => {
    h.update(hudFrame('worker', more));
    const element = part('hud-foe');
    return element.hidden ? '' : [...element.children].filter((e) => !(e as HTMLElement).hidden).map((e) => e.textContent).join('|');
  };
  it('says whom she fights, and its health only when she wants to see that', () => {
    const mine = new MineBox(), h = new Hud({ settings: new SettingsBox(), mine, changeSetting: () => {}, onLeave: () => {}, version: 'v' });
    ui.append(h.element);
    open.push(h);
    clearCockpit();
    expect(mine.now.foeHealth).toBe(false);
    expect(shown(h, { foe })).toBe('Earthworm');
    // Dead, there is nothing more to say of it.
    expect(shown(h, { foe: { ...foe, health: 0 } })).toBe('');
    mine.change({ foeHealth: true });
    expect(shown(h, { foe })).toBe('Earthworm|90 / 150|');
    expect(shown(h, { foe: { ...foe, health: 0 } })).toBe('Earthworm|0 / 150|');
  });
  it('calls through the same ability as anything else that calls', () => {
    const h = screen();
    clearCockpit();
    const { abilities } = cockpit;
    expect(shown(h, { foe: null, call: { about: 'Earthworm', now: { state: 'quiet', coming: 0, there: 0, seconds: 0 } } })).toBe('');
    abilities.offer('call', true, true);
    expect(shown(h, { foe: null, call: { about: 'Earthworm', now: { state: 'quiet', coming: 0, there: 0, seconds: 0 } } })).toBe('Earthworm|Call for help');
    (part('foe-call') as HTMLButtonElement).click();
    expect([abilities.wish('call'), abilities.wish('call')]).toEqual(['does', null]);
  });
});
