// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { newBody } from '../../src/game/ants/body';
import { looseShelf } from '../../src/game/app/shelf';
import { complete, DEFAULT, designText, parseDesign, pointOf, readDesign, withNewcomers } from '../../src/game/controls/design';
import { Hud, type HudFrame } from '../../src/game/controls/Hud';
import { LayoutBox } from '../../src/game/controls/layout';
import { grownLife } from '../../src/game/life/life';
import type { Known, MapMark } from '../../src/game/map/contract';
import { Maps, type MapsOptions } from '../../src/game/map/Maps';
import { howFar, meant } from '../../src/game/map/MapScreen';
import { lookAt } from '../../src/game/map/view';
import { MineBox, readMine } from '../../src/game/mine';
import { HOME } from '../../src/game/nest/site';
import { newProfile } from '../../src/game/quest/profile';
import { SettingsBox } from '../../src/game/settings';
import { beaconOf } from '../../src/game/travel/beacons';
import { FOUGHT_MS, whyNot, type Traveller } from '../../src/game/travel/travel';

const WIDE = 932, HIGH = 430, GOAL = 'b:kealia.0';
const known: Known = { versions: { island: 0, ground: 0, nests: 0 }, cells: { island: 10_000, ground: 20 }, region: (id) => id === 'kealia', island: (at) => Math.hypot(at.wx - HOME.wx, at.wz - HOME.wz) < 50_000, ground: () => false, nest: () => ({ rooms: new Set(), tunnels: new Set(), mouths: new Set() }) };
let hud: Hud, maps: Maps, mine: MineBox, layout: LayoutBox, no = '', clock = 1000, needs = { food: 1, water: 1 };
const asked: string[] = [];
const q = <E extends HTMLElement>(what: string): E => document.querySelector(what) as E;
const press = (what: string): void => q(`[data-do="${what}"]`).click();
const card = (): string => q('.bigmap-card').textContent ?? '';

function update(more: Partial<HudFrame> = {}): void {
  clock += 100;
  const body = newBody('worker', HOME, 0);
  maps.update({ body, looks: 0, aims: [], needs, shown: true }, 0.1);
  hud.update({
    body, life: { ...grownLife('a1', 'worker'), home: 'n:0' }, end: null, topSpeed: 18, place: '', clock: '', link: { state: 'solo', players: 1, roundTripMs: null, refused: 0 }, fps: 60, slowest: 60, sharpness: '',
    triangles: { seen: 0, shade: 0 }, loadingSquares: 0, arrived: 1, ...more,
  } as HudFrame);
}

/** A finger down at one point and up at another. */
function finger(from: readonly [number, number], to: readonly [number, number] = from, id = 1, back = to): void {
  const canvas = q('.bigmap canvas');
  for (const [type, [x, y]] of [['pointerdown', from], ['pointermove', to], ['pointermove', back], ['pointerup', back]] as const) canvas.dispatchEvent(Object.defineProperties(new MouseEvent(type, { bubbles: true }), { pointerId: { value: id }, offsetX: { value: x }, offsetY: { value: y } }));
}

/** Where a place is on the big map as it opens, with her in its middle. */
const spot = (at: WorldPoint): [number, number] => [WIDE / 2 + (at.wx - HOME.wx) / 5, HIGH / 2 + (at.wz - HOME.wz) / 5];

beforeEach(() => {
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(WIDE);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(HIGH);
  localStorage.clear();
  asked.length = 0;
  no = '';
  needs = { food: 1, water: 1 };
  document.body.innerHTML = '<div id="ui"></div>';
  mine = new MineBox();
  layout = new LayoutBox();
  const options: MapsOptions = {
    land: { heightAt: () => 12, habitatAt: () => { throw new Error('nothing is painted here'); }, moundAt: () => 0, cleared: () => false, populationOf: () => null, changedNear: () => 0 },
    known, shelf: looseShelf(), base: '/', below: () => null, home: () => 'n:0', design: () => 1, beacons: () => [GOAL], offers: () => [], has: () => true, neighbours: () => [], wishes: () => mine.now, noTravel: () => no,
  };
  maps = new Maps(options);
  hud = new Hud({ settings: new SettingsBox(), mine, layout, maps, noTravel: () => no, changeSetting: () => {}, onLeave: () => {}, onTravel: (to) => asked.push(to), version: 'v' });
  q('#ui').append(hud.element);
  update();
});
afterEach(() => {
  hud.dispose();
  vi.restoreAllMocks();
});

describe('the small map', () => {
  it('opens the big one with a tap, and that closes into the game', () => {
    expect(q('.bigmap').hidden).toBe(true);
    q('.hud-map').click();
    expect([q('.bigmap').hidden, q('.panel').hidden]).toEqual([false, false]);
    q('.bigmap-close').click();
    expect([q('.bigmap').hidden, q('.panel').hidden]).toEqual([true, true]);
  });
  it('is hers to hide, turn and shape, and the big one stays in the menu', () => {
    expect(q('.hud-map').classList.contains('is-round')).toBe(false);
    mine.change({ minimap: false, mapShape: 'round', mapUp: 'heading' });
    update();
    expect([q('.hud-map').hidden, q('.hud-map').classList.contains('is-round')]).toEqual([true, true]);
    q('.hud-menu').click();
    q('.panel-map').click();
    expect(q('.bigmap').hidden).toBe(false);
    expect(readMine({ minimap: 'no', mapShape: 'star', mapUp: 4 })).toMatchObject({ minimap: true, mapShape: 'square', mapUp: 'north' });
  });
  it('is a piece of the layout, and moves nothing in one from before there was a map', () => {
    expect(layout.items.some((i) => i.id === 'map')).toBe(true);
    const old = readDesign({ dominionHud: 1, name: 'old', both: { needs: { from: 'left top', x: 90, y: 90, size: 1 } }, ground: DEFAULT.ground, air: DEFAULT.air })!;
    expect(withNewcomers(old, { wide: WIDE, high: HIGH, left: 59, right: 59, top: 0, bottom: 21 })).toEqual(old);
    expect(complete(old).both.map).toBeUndefined();
    // Whoever had put the quests where the map comes keeps them there, and the map stands elsewhere.
    const glass = { wide: WIDE, high: HIGH, left: 59, right: 59, top: 0, bottom: 21 }, quests = { from: 'right top', x: 125, y: 115, size: 1 } as const, both = withNewcomers({ ...old, both: { quests } }, glass).both;
    expect(both.quests).toEqual(quests);
    expect(pointOf(both.map, glass)).not.toEqual({ x: WIDE - 59 - 66, y: 112 });
    expect(withNewcomers({ ...old, both: { quests: { ...quests, from: 'left bottom' } } }, glass).both.map).toBeUndefined();
    const moved = { ...old, both: { ...old.both, map: { from: 'right middle', x: 60, y: 10, size: 1.5 } } } as const;
    expect(parseDesign(designText(moved))?.both.map).toEqual(moved.both.map);
  });
});

describe('a tap on the big map', () => {
  beforeEach(() => {
    q('.hud-map').click();
    update();
  });

  it('only looks: it says how far and which way, and nobody goes anywhere', () => {
    finger([600, 90]);
    expect(card()).toMatch(/^Keālia Strand9(\.\d)? m · NE 047°/);
    expect([asked, maps.waypoints.all.length]).toEqual([[], 0]);
    press('close');
    expect(q('.bigmap-card').hidden).toBe(true);
  });

  it('is none when the thumb moved, even if it came back to where it began', () => {
    finger([600, 90], [660, 90]);
    finger([600, 90], [660, 90], 1, [600, 90]);
    expect(q('.bigmap-card').hidden).toBe(true);
  });

  it('says how far an unexplored place is, but not what is there', () => {
    expect(howFar(world(0, 0), world(-2_400_000, 2_400_000))).toBe('33.9 km · SW 225°');
    for (let i = 0; i < 6; i += 1) {
      q('.bigmap-farther').click();
      for (let k = 0; k < 5; k += 1) update();
    }
    finger([120, 200]);
    expect(card()).toContain('Unexplored land');
  });

  it('sets a waypoint only when she says so, and takes it away again', () => {
    finger([600, 90]);
    press('set');
    expect(maps.waypoints.all).toHaveLength(1);
    expect(maps.waypoints.active?.at).toEqual(world(HOME.wx + (600 - WIDE / 2) * 5, HOME.wz + (90 - HIGH / 2) * 5));
    expect(card()).toContain('Waypoint 1');
    press('track');
    expect(maps.waypoints.active).toBeNull();
    press('remove');
    expect([maps.waypoints.all.length, q('.bigmap-card').hidden, asked]).toEqual([0, true, []]);
  });

  it('means the mark it is nearest to', () => {
    const mark = (id: string, wx: number, kind: MapMark['kind'] = 'nest'): MapMark => ({ id, kind, at: world(wx, 0), height: 0, name: id, tint: '', picture: null, within: null }), view = lookAt(world(0, 0), 1, 932, 430);
    expect(meant([mark('a', 0), mark('b', 30)], view, 466 + 21, 215)?.id).toBe('b');
    expect(meant([mark('a', 0)], view, 466 + 30, 215)).toBeNull();
    expect(meant([mark('w', 0, 'waypoint'), mark('n', 0)], view, 466, 207)?.id).toBe('w');
  });
});

describe('travelling from the map', () => {
  const pick = (): void => {
    q('.hud-map').click();
    update();
    const at = beaconOf(GOAL)!.at;
    let [x, y] = spot(at);
    for (let far = 5; x < 0 || y < 0 || x > WIDE || y > HIGH; far *= 4) {
      q('.bigmap-farther').click();
      for (let k = 0; k < 5; k += 1) update();
      [x, y] = [WIDE / 2 + (at.wx - HOME.wx) / (far * 4), HIGH / 2 + (at.wz - HOME.wz) / (far * 4)];
    }
    finger([x, y]);
  };

  it('takes a second press, and only then asks', () => {
    pick();
    expect(card()).toContain('Pheromone beacon');
    press('travel');
    expect(card()).toContain('Travel to Keālia Strand?');
    expect(asked).toEqual([]);
    press('stay');
    expect(card()).not.toContain('?');
    press('travel');
    press('go');
    expect([asked, q('.panel').hidden]).toEqual([[GOAL], true]);
  });

  it('can’t be pressed while something is in the way, and says what', () => {
    pick();
    press('travel');
    no = 'You’ve just been in a fight. Wait 12 s';
    press('go'); // before the card has noticed
    expect(asked).toEqual([]);
    for (let k = 0; k < 10; k += 1) update();
    expect(card()).toContain('Wait 12 s');
    expect(q<HTMLButtonElement>('[data-do="go"]').disabled).toBe(true);
    press('go');
    expect(asked).toEqual([]);
  });

  it('has no autopilot to offer yet', () => {
    pick();
    expect(card()).not.toMatch(/autopilot/i);
  });
});

it('nobody travels for thirty seconds after a bite, and no fight at all is no hindrance', () => {
  const her: Traveller = { dead: false, profile: newProfile(), home: 'n:0', at: HOME, holds: false, still: Infinity, since: Infinity };
  expect(FOUGHT_MS).toBe(30_000);
  expect(whyNot(her, GOAL)).toBeNull();
  expect(whyNot({ ...her, fought: 29_999 }, GOAL)).toBe('fought');
  expect(whyNot({ ...her, fought: 30_000 }, GOAL)).toBeNull();
});
