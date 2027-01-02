// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cockpit } from '../../src/game/controls/cockpit';
import { Controls } from '../../src/game/controls/Controls';
import { Hud } from '../../src/game/controls/Hud';
import pad from '../../src/game/data/pad.json';
import { ACTION_IDS } from '../../src/game/keys/contract';
import { PlayerKeys } from '../../src/game/keys/keys';
import { Pad, stickOf, type PadLike } from '../../src/game/keys/Pad';
import { MineBox } from '../../src/game/mine';
import { newBody } from '../../src/game/ants/body';
import { world } from '../../src/engine/world/coords';
import { grownLife } from '../../src/game/life/life';
import { DEFAULT_SETTINGS, SettingsBox } from '../../src/game/settings';

/** One in her hands: these buttons down, by what the browser counts them as, and the sticks so. */
const held = (down: readonly number[] = [], axes: readonly number[] = [0, 0, 0, 0]): PadLike => ({ connected: true, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i) })) });
const at = (does: string): number => pad.buttons.indexOf(does);

describe('a controller', () => {
  it('has an action for each button but the left trigger, and none twice', () => {
    expect(pad.buttons).toHaveLength(16);
    expect(pad.names).toHaveLength(16);
    expect(new Set(pad.buttons).size).toBe(16);
    // That was Grip until v3.0.119. It stays free, so that nothing else has moved.
    expect(pad.buttons.indexOf('')).toBe(6);
    for (const does of pad.buttons) if (does !== '') expect(ACTION_IDS).toContain(does);
  });

  it('has sticks that are nothing near the middle, all at the rim, and never more', () => {
    expect([stickOf(), stickOf(0.1, 0.1), stickOf(NaN, 0)]).toEqual(Array(3).fill({ x: 0, y: 0 }));
    expect(stickOf(1, 0)).toEqual({ x: 1, y: 0 });
    const { x, y } = stickOf(1, 1);
    expect(Math.hypot(x, y)).toBeCloseTo(1);
    expect(stickOf(0.6, 0).x).toBeCloseTo((0.6 - pad.dead) / (1 - pad.dead));
  });

  it('says once that a button went down and once that it came up, and lets go of all of them when it is pulled out', () => {
    const p = new Pad(), read = (one: PadLike | null): string[][] => {
      p.read([null, one], 1 / 60);
      return [[...p.pressed], [...p.lifted]];
    };
    expect([read(held()), read(held([0, 7])), read(held([0, 7])), read(held([7])), read(null)]).toEqual([[[], []], [['Pad0', 'Pad7'], []], [[], []], [[], ['Pad0']], [[], ['Pad7']]]);
    expect(p.used).toBe(false);
  });
});

describe('played with one', () => {
  let host: HTMLElement, pads: PadLike[], mine: MineBox, controls: Controls;
  const open: { dispose(): void }[] = [], HER = { kind: 'worker', growth: 1, stamina: 1, spent: false } as const;
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '<div id="app"></div><div id="ui"></div>';
    host = document.getElementById('app') as HTMLElement;
    pads = [];
    Object.defineProperty(navigator, 'getGamepads', { value: () => pads, configurable: true });
    mine = new MineBox();
    controls = new Controls(host, mine);
    open.push(controls);
  });
  afterEach(() => {
    for (const o of open.splice(0)) o.dispose();
    Reflect.deleteProperty(navigator, 'getGamepads');
  });

  it('nothing comes of it until it is turned on', () => {
    expect(mine.now.controller).toBe(false);
    pads = [held([at('hop')], [0, -1, 1, 0])];
    expect(controls.read(1 / 60)).toMatchObject({ moveY: 0, turn: 0, jump: false });
    expect(cockpit.hands).toBe('touch');
  });

  it('walks and looks with the sticks, and does with its buttons what the keys do', () => {
    mine.change({ controller: true });
    pads = [held([at('hop')], [0, -1, 1, 0.5])];
    const f = controls.read(1 / 60);
    expect(f).toMatchObject({ moveX: 0, moveY: 1, jump: true });
    expect(f.turn).toBeGreaterThan(0);
    expect(f.tilt).toBeGreaterThan(0);
    expect(cockpit.hands).toBe('keys');
    expect(controls.read(1 / 60).jump).toBe(false);
    // The trigger is the main attack: the same Bite, with the same wait.
    const { abilities } = cockpit;
    pads = [held([at('main')])];
    controls.read(1 / 60);
    abilities.step(1 / 60, HER, DEFAULT_SETTINGS);
    abilities.offer('bite', true, true);
    expect([abilities.wish('bite'), abilities.now('bite').down]).toEqual(['does', true]);
    pads = [held()];
    controls.read(1 / 60);
    expect(abilities.now('bite').down).toBe(false);
  });

  it('keeps going by herself, is steered with the stick, and stops when it is pulled back', () => {
    mine.change({ controller: true });
    pads = [held([at('cruise')])];
    expect(controls.read(1 / 60)).toMatchObject({ locked: true, moveY: 1 });
    pads = [held([], [0.7, 0.25, 0, 0])];
    const f = controls.read(1 / 60);
    expect(f.locked).toBe(true);
    expect(f.steer).toBeGreaterThan(0.4);
    pads = [held([], [0, 1, 0, 0])];
    // That pull is used up: it doesn't walk her backward too.
    expect(controls.read(1 / 60)).toMatchObject({ locked: false, moveY: 0 });
    expect(controls.read(1 / 60).moveY).toBe(0);
    pads = [held()];
    controls.read(1 / 60);
    pads = [held([], [0, 1, 0, 0])];
    expect(controls.read(1 / 60).moveY).toBe(-1);
  });

  it('opens the menu and closes it again, and does nothing else meanwhile', () => {
    mine.change({ controller: true });
    const hud = new Hud({ settings: new SettingsBox(), mine, keys: new PlayerKeys(), changeSetting: () => {}, onLeave: () => {}, version: 'v' });
    open.push(hud);
    document.getElementById('ui')?.append(hud.element);
    const frame = (down: number[], axes?: number[]): ReturnType<Controls['read']> => {
      pads = [held(down, axes)];
      const f = controls.read(1 / 60);
      hud.update({
        body: newBody('worker', world(0, 0), 0), life: grownLife('a1', 'worker'), end: null, topSpeed: 18, place: '', clock: '', link: { state: 'solo', players: 1, roundTripMs: null, refused: 0 }, fps: 60, slowest: 60, sharpness: '',
        triangles: { seen: 0, shade: 0 }, loadingSquares: 0, arrived: 1,
      });
      return f;
    };
    const panel = document.querySelector('.panel') as HTMLElement;
    frame([at('menu')]);
    expect(panel.hidden).toBe(false);
    expect(frame([at('menu'), at('hop')], [0, -1, 1, 0])).toMatchObject({ moveY: 0, turn: 0, jump: false });
    expect(panel.hidden).toBe(false);
    frame([]);
    frame([at('menu')]);
    expect(panel.hidden).toBe(true);
    // The stick has been held all the while and still counts. A button has to be pressed anew.
    expect(frame([at('menu')], [0, -1, 0, 0])).toMatchObject({ moveY: 1, jump: false });
  });
});
