// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AbilityId } from '../../src/game/abilities/table';
import { clearCockpit, cockpit } from '../../src/game/controls/cockpit';
import { Controls } from '../../src/game/controls/Controls';
import { Hud } from '../../src/game/controls/Hud';
import { LayoutBox } from '../../src/game/controls/layout';
import { Hotbar } from '../../src/game/hotbar/Hotbar';
import { PlayerKeys } from '../../src/game/keys/keys';
import { MineBox } from '../../src/game/mine';
import { DEFAULT_SETTINGS, SettingsBox } from '../../src/game/settings';

const HER = { kind: 'worker', growth: 1, stamina: 1, spent: false } as const;
const DO = ['bite', 'grip', 'call'] as const satisfies readonly AbilityId[];

let host: HTMLElement;
const open: { dispose(): void }[] = [];

beforeEach(() => {
  localStorage.clear();
  clearCockpit();
  document.body.innerHTML = '<div id="app"><canvas></canvas></div><div id="ui"></div>';
  host = document.getElementById('app') as HTMLElement;
  Object.defineProperty(window, 'innerWidth', { value: 932, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: 430, configurable: true });
});
afterEach(() => {
  for (const o of open.splice(0)) o.dispose();
});

function rig() {
  const mine = new MineBox(), keys = new PlayerKeys(), hotbar = new Hotbar({ who: () => HER, world: () => DEFAULT_SETTINGS, fought: () => Infinity });
  const controls = new Controls(host, mine, new LayoutBox(), keys, hotbar);
  open.push(controls);
  /** A frame of the game: whoever carries it out says what there is to do it to and asks what she wants. */
  const frame = (near = true): string[] => {
    controls.read();
    const { abilities } = cockpit;
    abilities.step(1 / 30, HER, DEFAULT_SETTINGS);
    for (const id of DO) abilities.offer(id, near, near);
    return DO.flatMap((id) => {
      const wish = abilities.wish(id);
      if (wish === 'does') abilities.did(id, { goesOn: id === 'grip' });
      if (wish === 'ends') abilities.ends(id);
      return wish === null ? [] : [`${id} ${wish}`];
    });
  };
  const run = (seconds: number): string[] => Array.from({ length: Math.round(seconds * 30) }, () => frame()).flat();
  return { mine, keys, hotbar, controls, frame, run };
}
const key = (type: 'keydown' | 'keyup', code: string, more: KeyboardEventInit = {}): boolean => window.dispatchEvent(new KeyboardEvent(type, { code, cancelable: true, ...more }));
const tap = (code: string): void => {
  key('keydown', code);
  key('keyup', code);
};
function pointer(target: EventTarget, type: string, pointerType: 'mouse' | 'touch', x: number, y: number, pointerId = 1): void {
  target.dispatchEvent(Object.assign(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true }), { pointerId, pointerType }));
}
/** What the browser tells of one button of a mouse going down, and up. */
function mouse(target: EventTarget, down: boolean, button = 0, x = 600, y = 150): void {
  pointer(target, down ? 'pointerdown' : 'pointerup', 'mouse', x, y);
  target.dispatchEvent(new MouseEvent(down ? 'mousedown' : 'mouseup', { button, clientX: x, clientY: y, bubbles: true, cancelable: true }));
}

describe('the keys', () => {
  it('press what lies in the slots of the page that is up', () => {
    const { run, hotbar, controls } = rig();
    run(0.1);
    tap('Digit1');
    expect(run(0.1)).toEqual(['bite does']);
    key('keydown', 'Digit2');
    expect(run(1.7)).toEqual(['grip begins', 'grip does']);
    key('keyup', 'Digit2');
    tap('KeyH');
    expect(run(0.1)).toEqual(['grip ends']);
    tap('Digit3');
    expect(run(0.1)).toEqual(['call does']);
    // An empty one does nothing.
    tap('Digit7');
    expect(run(0.1)).toEqual([]);
    tap('Tab');
    expect(hotbar.now.page).toBe('survival');
    tap('Digit2');
    expect(controls.read()).toMatchObject({ rest: true, reserve: false });
    key('keydown', 'Digit1');
    expect([controls.read().reserve, controls.read().reserve, controls.read().eat]).toEqual([true, true, false]);
    key('keyup', 'Digit1');
    controls.read();
    expect(controls.read().reserve).toBe(false);
    // One tap is one mouthful, however short.
    tap('Digit1');
    expect([controls.read().reserve, controls.read().reserve]).toEqual([true, false]);
  });

  it('let go of what they pressed, though the page is turned meanwhile', () => {
    const { run, hotbar } = rig();
    run(0.1);
    key('keydown', 'Digit2');
    run(0.5);
    hotbar.turn('survival');
    expect(cockpit.abilities.now('grip')).toMatchObject({ state: 'holding', down: true });
    key('keyup', 'Digit2');
    run(0.1);
    expect(cockpit.abilities.now('grip')).toMatchObject({ state: 'ready', down: false });
  });

  it('go on with what another key still holds', () => {
    const { run } = rig();
    run(0.1);
    key('keydown', 'KeyB');
    key('keydown', 'Digit1');
    run(0.1);
    key('keyup', 'Digit1');
    expect(run(2).length).toBeGreaterThan(2);
    key('keyup', 'KeyB');
    expect(run(1)).toEqual([]);
  });

  it('do what the player says they do, from the next press on', () => {
    const { keys, controls } = rig();
    expect(keys.bind('ahead', 0, 'KeyJ')).toBeNull();
    key('keydown', 'KeyW');
    expect(controls.read().moveY).toBe(0);
    key('keydown', 'KeyJ');
    expect(controls.read().moveY).toBe(1);
    key('keyup', 'KeyJ');
    keys.bind('view', 0, 'KeyG');
    tap('KeyG');
    expect(controls.read()).toMatchObject({ switchView: true, grab: false });
  });

  it('have one for hopping and flying, until flying gets its own', () => {
    const { keys, controls } = rig();
    cockpit.flies = true;
    tap('Space');
    expect(controls.read()).toMatchObject({ fly: true, jump: false });
    keys.bind('fly', 0, 'KeyJ');
    tap('Space');
    expect(controls.read()).toMatchObject({ fly: false, jump: true });
    tap('KeyJ');
    expect(controls.read()).toMatchObject({ fly: true, jump: false });
    cockpit.flies = false;
    tap('KeyJ');
    expect(controls.read().fly).toBe(false);
  });

  it('travel only from where she can, and leave the browser its own', () => {
    const { controls } = rig();
    tap('KeyT');
    expect([cockpit.wantsAway, cockpit.notice]).toEqual([false, expect.stringMatching(/beacon/)]);
    cockpit.travel = true;
    tap('KeyT');
    expect(cockpit.wantsAway).toBe(true);
    // Something of hers isn't also something of the page's, but Ctrl and a letter is the browser's.
    expect([key('keydown', 'Tab'), key('keydown', 'KeyV', { ctrlKey: true }), key('keydown', 'KeyP')]).toEqual([false, true, true]);
    controls.read();
  });

  it('write, where she is writing', () => {
    const { controls } = rig(), field = document.createElement('textarea');
    document.body.append(field);
    field.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
    expect(controls.read().moveY).toBe(0);
    expect(cockpit.hands).toBe('touch');
  });
});

describe('the mouse', () => {
  it('bites with its left button where there is something to bite, and looks round with it everywhere', () => {
    const { frame, controls } = rig();
    frame(false);
    mouse(host, true);
    expect(frame(false)).toEqual([]);
    pointer(window, 'pointermove', 'mouse', 660, 150);
    expect(controls.read().turn).toBeGreaterThan(0.3);
    mouse(host, false);
    frame();
    mouse(host, true);
    expect(frame()).toEqual(['bite does']);
    pointer(window, 'pointermove', 'mouse', 700, 150);
    expect(controls.read().turn).toBeGreaterThan(0.1);
    mouse(host, false);
    controls.read();
    expect(cockpit.abilities.now('bite').down).toBe(false);
  });

  it('only clicks what lies over the world', () => {
    const { run } = rig();
    run(0.1);
    const button = host.querySelector<HTMLElement>('[data-button="view"]') as HTMLElement;
    mouse(button, true);
    expect(run(0.2)).toEqual([]);
    mouse(button, false);
    expect(host.querySelector<HTMLElement>('.view-tray')?.hidden).toBe(false);
    // Something on the screen that isn't the world's.
    mouse(document.getElementById('ui') as HTMLElement, true);
    expect(run(0.2)).toEqual([]);
    cockpit.panelOpen = true;
    mouse(host, true);
    cockpit.panelOpen = false;
    expect(run(0.2)).toEqual([]);
  });

  it('has other buttons, and a wheel that zooms as long as it does nothing else', () => {
    const { keys, controls, mine } = rig(), wheel = (deltaY: number): void => void host.dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true }));
    keys.bind('view', 0, 'Mouse2');
    mouse(host, true, 2);
    expect(controls.read().switchView).toBe(true);
    wheel(100);
    expect(controls.read().zoom).toBeGreaterThan(1);
    keys.bind('faster', 1, 'WheelUp');
    wheel(-100);
    wheel(-100);
    expect(controls.read().zoom).toBe(1);
    // She begins at Scout, and the wheel takes her one pace up.
    expect(mine.now.pace).toBe('march');
  });
});

describe('what she has in her hands', () => {
  it('is what was used last, and never a mouse alone', () => {
    rig();
    expect(cockpit.hands).toBe('touch');
    mouse(host, true);
    mouse(host, false);
    key('keydown', 'KeyP');
    expect(cockpit.hands).toBe('touch');
    key('keydown', 'KeyW');
    expect(cockpit.hands).toBe('keys');
    // Wherever the finger lands, on the menu's button too.
    pointer(document.getElementById('ui') as HTMLElement, 'pointerdown', 'touch', 900, 20);
    expect(cockpit.hands).toBe('touch');
  });

  it('is what she says it is, if she says so', () => {
    const { mine } = rig();
    mine.change({ touchShown: 'never' });
    expect(cockpit.hands).toBe('keys');
    pointer(host, 'pointerdown', 'touch', 600, 150);
    expect(cockpit.hands).toBe('keys');
    mine.change({ touchShown: 'always' });
    key('keydown', 'KeyW');
    expect(cockpit.hands).toBe('touch');
    mine.change({ touchShown: 'auto' });
    expect(cockpit.hands).toBe('keys');
    expect(new MineBox().now.touchShown).toBe('auto');
  });

  it('begins with keys where the screen knows no fingers', () => {
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 0, configurable: true });
    rig();
    expect(cockpit.hands).toBe('keys');
    // The stick isn't there to be taken hold of: the mouse looks round there too.
    mouse(host, true, 0, 150, 280);
    pointer(window, 'pointermove', 'mouse', 210, 280);
    const f = (open.at(-1) as Controls).read();
    expect([f.moveX, f.turn > 0.3]).toEqual([0, true]);
    Reflect.deleteProperty(navigator, 'maxTouchPoints');
  });
});

describe('the menu’s and the map’s keys', () => {
  it('are asked of the same box', () => {
    const { keys, mine } = rig(), hud = new Hud({ settings: new SettingsBox(), mine, keys, changeSetting: () => {}, onLeave: () => {}, version: 'v' });
    document.getElementById('ui')?.append(hud.element);
    open.push(hud);
    const home = document.querySelector('.panel') as HTMLElement;
    tap('Escape');
    expect(home.hidden).toBe(false);
    tap('Escape');
    keys.bind('menu', 1, 'KeyP');
    tap('KeyP');
    expect(home.hidden).toBe(false);
    tap('KeyP');
    expect(home.hidden).toBe(true);
    // There is no map here to be shown.
    tap('KeyM');
    expect(home.hidden).toBe(true);
  });
});
