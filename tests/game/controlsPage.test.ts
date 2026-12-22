// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newBody } from '../../src/game/ants/body';
import type { AntKindId } from '../../src/game/ants/kinds';
import { cockpit } from '../../src/game/controls/cockpit';
import { Controls } from '../../src/game/controls/Controls';
import { Hud, linkWords, type HudFrame } from '../../src/game/controls/Hud';
import { snapped, stepped, valueText } from '../../src/game/controls/Panel';
import type { LinkStatus } from '../../src/game/net/link';
import { DEFAULT_SETTINGS, SETTING_SPECS, SettingsBox, type SettingId } from '../../src/game/settings';

const SOLO: LinkStatus = { state: 'solo', players: 1, roundTripMs: null, refused: 0 };

/** jsdom has no PointerEvent. A mouse event with the finger's number on it is the same to the page. */
function touch(target: EventTarget, type: string, id: number, x: number, y: number, more: PointerEventInit = {}): void {
  const e = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true });
  target.dispatchEvent(Object.assign(e, { pointerId: id, pointerType: 'touch', ...more }));
}

function hudFrame(kind: AntKindId = 'worker', more: Partial<HudFrame> = {}): HudFrame {
  return { body: newBody(kind, world(0, 0), 0), topSpeed: 18, place: 'BJ22-b5', clock: '9:00 AM', link: SOLO, fps: 60, loadingSquares: 0, ...more };
}

let host: HTMLElement;
let ui: HTMLElement;
const open: { dispose(): void }[] = [];

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '<div id="app"><canvas></canvas></div><div id="ui"></div>';
  host = document.getElementById('app') as HTMLElement;
  ui = document.getElementById('ui') as HTMLElement;
  Object.defineProperty(window, 'innerWidth', { value: 844, configurable: true });
});
afterEach(() => {
  for (const o of open.splice(0)) o.dispose();
  vi.useRealTimers();
});

function thumbs(): Controls {
  const c = new Controls(host);
  open.push(c);
  return c;
}
function screen(box = new SettingsBox(), change: (id: string, v: number) => void = (id, v) => box.set(id as SettingId, v), onLeave = () => {}): Hud {
  const h = new Hud({ settings: box, changeSetting: change, onLeave, version: 'v3.0.0 · test' });
  ui.append(h.element);
  open.push(h);
  return h;
}
const button = (id: string): HTMLButtonElement => host.querySelector(`[data-button="${id}"]`) as HTMLButtonElement;
const part = (name: string): HTMLElement => ui.querySelector(`.${name}`) as HTMLElement;

describe('nothing leaves her walking', () => {
  const walkOff = (c: Controls): void => {
    touch(host, 'pointerdown', 1, 150, 250);
    touch(window, 'pointermove', 1, 150, 190);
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
    expect(button('sprint').hidden).toBe(false);

    h.update(hudFrame('flyer'));
    c.read();
    expect(button('rise').hidden).toBe(false);
    expect(button('rise').textContent).toBe('Fly');
    expect(button('sink').hidden).toBe(true);

    const body = newBody('flyer', world(0, 0), 50);
    body.mode = 'air';
    h.update(hudFrame('flyer', { body }));
    c.read();
    expect(button('rise').textContent).toBe('Up');
    expect(button('sink').hidden).toBe(false);
    expect(button('land').hidden).toBe(false);
  });

  it('take off once for a tap, then climb while held', () => {
    const c = thumbs();
    cockpit.flies = true;
    touch(button('rise'), 'pointerdown', 1, 700, 250);
    expect(button('rise').classList.contains('is-down')).toBe(true);
    let f = c.read();
    expect(f.fly).toBe(true);
    expect(f.lift).toBe(0);
    cockpit.airborne = true;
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

  it('sprint on a tap until the stick is let go, with the look switch beside it', () => {
    const c = thumbs();
    touch(host, 'pointerdown', 1, 150, 250);
    touch(window, 'pointermove', 1, 150, 190);
    expect(c.read().sprint).toBe(false);
    touch(button('sprint'), 'pointerdown', 2, 780, 330);
    touch(window, 'pointerup', 2, 780, 330);
    expect(c.read().sprint).toBe(true);
    expect(c.read().sprint).toBe(true);
    expect(button('sprint').classList.contains('is-on')).toBe(true);
    touch(window, 'pointerup', 1, 150, 190);
    expect(c.read().sprint).toBe(false);

    touch(button('view'), 'pointerdown', 3, 700, 30);
    expect(c.read().switchView).toBe(true);
    expect(c.read().switchView).toBe(false);
  });

  it('go round Adaptive, Slow and Normal, and keep the choice', () => {
    const c = thumbs();
    c.read();
    expect(button('mode').textContent).toBe('Adaptive');
    touch(button('mode'), 'pointerdown', 1, 560, 30);
    touch(window, 'pointerup', 1, 560, 30);
    expect(button('mode').textContent).toBe('Slow');
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' }));
    c.read();
    expect(button('mode').textContent).toBe('Normal');
    c.dispose();
    const again = thumbs();
    again.read();
    expect(button('mode').textContent).toBe('Normal');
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
    key('keydown', 'ShiftLeft');
    key('keydown', 'KeyQ');
    // Space may not scroll the page.
    expect(key('keydown', 'Space')).toBe(false);
    key('keydown', 'KeyV');
    const f = c.read();
    expect(Math.hypot(f.moveX, f.moveY)).toBeCloseTo(1, 6);
    expect(f.moveX).toBeGreaterThan(0.7);
    expect(f).toMatchObject({ sprint: true, lift: -1, fly: true, switchView: true });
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

  it('shows stamina only while it isn’t full, and says when she is spent', () => {
    const h = screen();
    const body = newBody('worker', world(0, 0), 0);
    h.update(hudFrame('worker', { body }));
    expect(part('hud-breath').className).not.toContain('is-shown');
    body.stamina = 0.4;
    h.update(hudFrame('worker', { body }));
    expect(part('hud-breath').className).toContain('is-shown');
    expect(part('hud-bar').style.transform).toBe('scaleX(0.400)');
    body.stamina = 0.1;
    body.spent = true;
    h.update(hudFrame('worker', { body }));
    expect(part('hud-breath').className).toContain('is-spent');
    expect(part('hud-tired').textContent).toBe('Out of breath');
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
  const row = (label: string): HTMLElement =>
    [...ui.querySelectorAll<HTMLElement>('.panel-row')].find((r) => r.querySelector('label')?.textContent === label) as HTMLElement;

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
    const live = SETTING_SPECS.filter((s) => s.live);
    expect(ui.querySelectorAll('.panel-row')).toHaveLength(live.length);
    expect(ui.querySelectorAll('.panel-line')).toHaveLength(SETTING_SPECS.length - live.length);
    expect(ui.querySelectorAll('.panel-later input, .panel-later button')).toHaveLength(0);
    expect(row('Base sprint speed').querySelector('output')?.textContent).toBe('18 cm/s');
    expect(row('Ant size').querySelector('output')?.textContent).toBe('1.0×');
  });

  it('changes the world while a slider is dragged, sends the last number, and Reset puts all back', () => {
    vi.useFakeTimers();
    const box = new SettingsBox();
    const sent: number[] = [];
    screen(box, (id, v) => {
      sent.push(v);
      box.set(id as SettingId, v);
    });
    const slider = row('Base sprint speed').querySelector('input') as HTMLInputElement;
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
    part('panel-reset').click();
    vi.advanceTimersByTime(200);
    expect(box.now).toEqual(DEFAULT_SETTINGS);
    expect(row('Base sprint speed').querySelector('output')?.textContent).toBe('18 cm/s');
  });

  it('goes back to the room’s number and says so when the room says no', () => {
    vi.useFakeTimers();
    screen(new SettingsBox(), () => {});
    (row('Base sprint speed').querySelectorAll('button')[1] as HTMLElement).click();
    expect(row('Base sprint speed').querySelector('output')?.textContent).toBe('19 cm/s');
    vi.advanceTimersByTime(2000);
    expect(row('Base sprint speed').querySelector('output')?.textContent).toBe('18 cm/s');
    expect(part('panel-note').hidden).toBe(false);
  });

  it('keeps the test numbers behind their switch and remembers it on this phone', () => {
    const h = screen();
    h.update(hudFrame());
    expect(part('hud-test').hidden).toBe(true);
    part('panel-switch').click();
    for (let i = 0; i < 40; i++) h.update(hudFrame('worker', { loadingSquares: 2 }));
    expect(part('hud-test').textContent).toBe('60 frames a second\n2 squares loading');
    h.dispose();
    const again = screen();
    again.update(hudFrame());
    expect(part('hud-test').hidden).toBe(false);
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
  });
});
