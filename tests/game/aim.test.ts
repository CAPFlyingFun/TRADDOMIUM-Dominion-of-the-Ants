// @vitest-environment jsdom
/** What she looks at and what there is near her (Joshua, 2026-12-28): one answer for the crosshair, the light round a thing, her jaws and the wheel. */
import * as THREE from 'three';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { isPlenty, looseAround } from '../../src/game/aim/around';
import { seesNothing, type Line, type Seen, type Target } from '../../src/game/aim/contract';
import { Highlight, type Grabs, type HighlightFrame, type Tastes } from '../../src/game/aim/Highlight';
import { Sight, type Close } from '../../src/game/aim/Sight';
import { AMBER, clearness, CROSS_STYLES, crossSvg, PALE_GOLD, readColor, TONES, toneOf } from '../../src/game/aim/style';
import { antsFor } from '../../src/game/carry/weight';
import { heavyWords, limitWords, farWords, tagWords, weightWords } from '../../src/game/aim/words';
import { newBody } from '../../src/game/ants/body';
import { bodyLength } from '../../src/game/ants/kinds';
import { findReach } from '../../src/game/carry/reach';
import { mostFor } from '../../src/game/carry/weight';
import { AimTag } from '../../src/game/controls/AimTag';
import { clearCockpit, cockpit } from '../../src/game/controls/cockpit';
import { Crosshair } from '../../src/game/controls/Crosshair';
import { Hud } from '../../src/game/controls/Hud';
import type { Offer } from '../../src/game/forage/offers';
import { GroundShape } from '../../src/game/ground/shape';
import { inward, loadOf, nearestOn, outward, type Load, type Place } from '../../src/game/ground/load';
import type { Shine } from '../../src/game/ground/MovedView';
import type { SurfaceHit, SurfaceWorld } from '../../src/game/ground/surface';
import { nameOf, spanOf } from '../../src/game/ground/thingName';
import { ThingStore } from '../../src/game/ground/thingStore';
import { BALL, BITS, CRUMBS, GRAINS, LOOK, STICK, STRIDE, ThingMaker } from '../../src/game/ground/things';
import { MineBox, MY_DEFAULTS, readMine, type MySettings } from '../../src/game/mine';
import { ORDERS } from '../../src/game/orders/contract';
import { forOrders, Pointer, type PointerFrame, type PointerOptions } from '../../src/game/scene/Pointer';
import { DEFAULT_SETTINGS, SettingsBox } from '../../src/game/settings';
import { insectName } from '../../src/game/life/names';
import { set, v3, type Vec3 } from '../../src/game/vec';
import { calledOf } from '../../src/game/wild/numbers';
import { Drowsy } from '../../src/game/knock/Drowsy';
import { Wilds } from '../../src/game/wild/Wilds';
import { PLACES, testIsland, type TestIsland } from './groundIsland';

let island: TestIsland;
beforeAll(() => { island = testIsland(); }, 60_000);

function groundThings(): { readonly store: ThingStore; readonly heightAt: (wx: number, wz: number) => number } {
  const shape = new GroundShape(island.habitatAt), heightAt = (wx: number, wz: number): number => island.baseHeight(world(wx, wz)) + shape.rise(wx, wz);
  return { store: new ThingStore(new ThingMaker(shape, heightAt)), heightAt };
}
/** All that can be lifted in the squares round a place, which are laid out by asking for them. */
function loadsNear(store: ThingStore, at: WorldPoint, sizes: readonly number[] = [CRUMBS, BITS], round = 1): Load[] {
  const out: Load[] = [];
  for (const size of sizes) {
    const cx = Math.floor(at.wx / spanOf(size)), cz = Math.floor(at.wz / spanOf(size));
    for (let iz = cz - round; iz <= cz + round; iz += 1) for (let ix = cx - round; ix <= cx + round; ix += 1) {
      const sq = store.square(size, ix, iz);
      for (let i = 0; i < sq.count; i += 1) {
        const load = loadOf(sq, i, nameOf(size, ix, iz, i));
        if (load !== null) out.push(load);
      }
    }
  }
  return out;
}

/** Flat ground, and a wall across it at `z`, so high. */
const ground = (wall: { readonly z: number; readonly high: number } | null = null): SurfaceWorld => ({
  groundAt: () => 0, waterAt: () => null,
  nearest: ({ wz }: WorldPoint, height: number, out: SurfaceHit) => {
    out.distance = height;
    if (wall !== null) out.distance = Math.min(out.distance, Math.hypot(Math.max(0, Math.abs(wz - wall.z) - 0.1), Math.max(0, height - wall.high)));
    return out;
  },
});

describe('the one thing near her that is worth being shown', () => {
  const eye = v3(0, 2.4, -3), her = v3(0, 0.1, 0);
  const lineTo = (x: number, y: number, z: number): Line => {
    const d = v3(x - eye.x, y - eye.y, z - eye.z), l = Math.hypot(d.x, d.y, d.z);
    return { from: eye, way: v3(d.x / l, d.y / l, d.z / l) };
  };
  const made: string[] = [];
  const close = (name: string, x: number, z: number, more: Partial<Close> & { readonly none?: boolean } = {}): Close => {
    const at = v3(x, 0.1, z), target: Target = { sort: 'thing', name, title: name, at, round: 0.1, foe: '', food: '' };
    return { name, at, round: 0.1, less: 0, make: () => (made.push(name), more.none === true ? null : target), ...more };
  };
  const finds = (all: readonly Close[], line: Line, { far = 7, was = null as string | null, wall = null as Parameters<typeof ground>[0] } = {}): string | null => new Sight({ surface: () => ground(wall), all: () => [], lying: () => null }).nearest(line, her, all, far, was)?.name ?? null;
  beforeEach(() => { made.length = 0; });

  it('is the one nearest to the crosshair, and of two alike the one nearer to her', () => {
    const all = [close('left', -2, 3), close('right', 2, 3), close('there', 0, 5)];
    expect([finds(all, lineTo(-2, 0.1, 3)), finds(all, lineTo(2, 0.1, 3)), finds(all, lineTo(0, 0.1, 5))]).toEqual(['left', 'right', 'there']);
    expect(finds([close('far', -1.4, 6), close('near', 0.7, 1.5)], lineTo(0, 0.1, 3))).toBe('near');
    expect(finds([], lineTo(0, 0, 3))).toBeNull();
  });

  it('stays that one until another is clearly better', () => {
    const all = [close('left', -1, 3), close('right', 1, 3)], alittle = lineTo(0.12, 0.1, 3), much = lineTo(0.9, 0.1, 3);
    expect([finds(all, alittle), finds(all, alittle, { was: 'left' }), finds(all, much, { was: 'left' })]).toEqual(['right', 'left', 'right']);
    // It may be a little farther off as well, and not much.
    expect([finds([close('it', 0, 7.4)], lineTo(0, 0.1, 5)), finds([close('it', 0, 7.4)], lineTo(0, 0.1, 5), { was: 'it' }), finds([close('it', 0, 9)], lineTo(0, 0.1, 5), { was: 'it' })]).toEqual([null, 'it', null]);
  });

  it('is nothing that is hidden, out of the picture, too far off or no use to her', () => {
    const behind = [close('behind', 0, 4), close('before', 1.6, 1)];
    expect(finds(behind, lineTo(0, 0.1, 4))).toBe('behind');
    expect(finds(behind, lineTo(0, 0.1, 4), { wall: { z: 3, high: 2 } })).toBe('before');
    expect(finds([close('at her back', 0, -4)], lineTo(0, 0.1, 4))).toBeNull();
    expect(finds([close('off', 0, 4)], lineTo(0, 0.1, 4), { far: 3 })).toBeNull();
    expect(finds([close('too heavy', 0, 3, { none: true }), close('light', 1, 3)], lineTo(0, 0.1, 3))).toBe('light');
  });

  it('is rather what matters more, and costs no more than a few lines however much lies about', () => {
    expect(finds([close('pebble', 0, 3, { less: 0.16 }), close('seed', 0.4, 3)], lineTo(0, 0.1, 3))).toBe('seed');
    expect(finds([close('pebble', 0, 3, { less: 0.16 }), close('seed', 3, 3)], lineTo(0, 0.1, 3))).toBe('pebble');
    const all = Array.from({ length: 300 }, (_, i) => close(`no. ${i}`, Math.sin(i) * 3, 1 + (i % 50) / 10));
    made.length = 0;
    expect(finds(all, lineTo(0, 0.1, 3), { wall: { z: 0.5, high: 9 } })).toBeNull();
    expect(made.length).toBeLessThanOrEqual(3);
  });
});

describe('what lies about close to her', () => {
  it('is all she could pick up but soil and sand, once each or a long one twice, with its weight', () => {
    const { store } = groundThings();
    let many = 0;
    for (const place of [PLACES.start, PLACES.forest, PLACES.rocky]) {
      const loads = loadsNear(store, place), her = v3(place.wx, 0, place.wz);
      her.y = loads.reduce((a, l) => (Math.hypot(l.home.wx - her.x, l.home.wz - her.z) < Math.hypot(a.home.wx - her.x, a.home.wz - her.z) ? l : a)).home.height;
      const found = [...looseAround(store, her, 7)], names = new Set(found.map((f) => f.name));
      expect(found.some((f) => isPlenty(f.look))).toBe(false);
      for (const f of found) {
        const load = f.load()!.load;
        expect(load.name).toBe(f.name);
        expect(load.look).toBe(f.look);
        expect(load.mg).toBeGreaterThan(0);
        expect(Math.hypot(f.at.x - her.x, f.at.y - her.y, f.at.z - her.z) - f.round).toBeLessThanOrEqual(7);
      }
      // Whatever has its middle well within is there.
      const within = loads.filter((l) => !isPlenty(l.look) && l.form === BALL && Math.hypot(l.home.wx - her.x, l.home.height - her.y, l.home.wz - her.z) < 6.9);
      many += within.length;
      for (const l of within) expect(names.has(l.name), l.name).toBe(true);
    }
    expect(many).toBeGreaterThan(8);
  });

  it('asks for no ground that isn’t laid out yet', () => {
    const { store } = groundThings(), { start } = PLACES;
    expect([...looseAround(store, v3(start.wx, 0, start.wz), 7)]).toEqual([]);
    expect(store.made).toBe(0);
  });
});

describe('what her jaws close on, of several in reach', () => {
  /** She stands before a thing, so that her mouth is right at it. */
  const at = (load: Load, heightAt: (wx: number, wz: number) => number, bearing = 0.4) => {
    const length = bodyLength('flyer', DEFAULT_SETTINGS), ahead = v3(Math.sin(bearing), 0, Math.cos(bearing)), { home } = load, grip = v3();
    nearestOn(load, inward(home, set(v3(), -ahead.x * 5, 0, -ahead.z * 5), v3()), grip);
    const spot = outward(home, grip, v3()), mouth = v3(home.wx + spot.x - ahead.x * 0.05, home.height + spot.y + 0.02, home.wz + spot.z - ahead.z * 0.05), body = newBody('flyer', world(mouth.x - ahead.x * length * 0.46, mouth.z - ahead.z * length * 0.46), 0);
    body.height = heightAt(body.at.wx, body.at.wz);
    Object.assign(body.forward, ahead);
    return { body, mouth, length };
  };
  const down = (x: number, y: number, z: number): Line => ({ from: v3(x, y + 3, z), way: v3(0, -1, 0) });

  it('is what the crosshair is nearest to, but the lit one stays the one she gets', () => {
    const { store, heightAt } = groundThings(), most = mostFor('flyer', DEFAULT_SETTINGS);
    let turned = 0, tried = 0;
    for (const load of [PLACES.start, PLACES.rocky, PLACES.forest].flatMap((p) => loadsNear(store, p, [CRUMBS], 2))) {
      if (load.mg > 12 || load.form === STICK || isPlenty(load.look)) continue;
      const { body, mouth, length } = at(load, heightAt), reach = (line: Line | null, name: string | null = null, on: string | null = null) => findReach(store, body, mouth, length, most, [], most, { look: null, name, line, on, better: true })?.load.name ?? null, first = reach(null);
      if (first === null) continue;
      expect(isPlenty(store.load(first)!.look)).toBe(false);
      // Whatever else is in reach comes first with the crosshair on it, and mostly with it only near that.
      for (const other of loadsNear(store, body.at, [CRUMBS, BITS], 0)) {
        // It has to be before her as well: then it is hers if it is the one that is marked. And as near as she reaches without stretching for it.
        if (other.name === first || isPlenty(other.look) || other.form !== BALL || reach(null, other.name) !== other.name || findReach(store, body, mouth, length, most, [], most, { look: null, name: null, last: (name) => name !== other.name })?.load.name !== other.name) continue;
        tried += 1;
        if (reach(down(other.home.wx, other.home.height, other.home.wz)) === other.name) turned += 1;
        expect(reach(null, null, other.name)).toBe(other.name);
        expect(reach(down(other.home.wx, other.home.height, other.home.wz), first, other.name)).toBe(first);
      }
    }
    expect(tried).toBeGreaterThan(5);
    expect(turned / tried).toBeGreaterThan(0.5);
  });

  it('is no crumb of soil while something better is near, and one where there is nothing else', () => {
    const { store, heightAt } = groundThings(), most = mostFor('flyer', DEFAULT_SETTINGS), soil = loadsNear(store, PLACES.start, [GRAINS, CRUMBS]).filter((l) => isPlenty(l.look) && l.mg < 12);
    let had = 0;
    for (const load of soil.slice(0, 60)) {
      const { body, mouth, length } = at(load, heightAt), alone = findReach(store, body, mouth, length, most), better = findReach(store, body, mouth, length, most, [], most, { look: null, name: null, better: true });
      if (alone !== null && isPlenty(alone.load.look)) {
        had += 1;
        // The one that is lit is hers for all that.
        expect(findReach(store, body, mouth, length, most, [], most, { look: null, name: alone.load.name, better: true })?.load.name).toBe(alone.load.name);
      }
      expect(better === null || !isPlenty(better.load.look)).toBe(true);
    }
    expect(had).toBeGreaterThan(20);
  });
});

describe('what is said of it', () => {
  it('is its name and what it weighs, and how far off it is if she wants that', () => {
    const seed = { title: 'Seed', mg: 8.44 }, tags = { tagName: true, tagWeight: true, tagFar: false };
    expect(tagWords(seed, 3.1, tags)).toBe('Seed · 8.4 mg');
    expect(tagWords(seed, 3.1, { ...tags, tagFar: true })).toBe('Seed · 8.4 mg · 3.0 cm');
    expect(tagWords({ title: 'Dew' }, 3.1, tags)).toBe('Dew');
    expect(tagWords(seed, 3.1, { tagName: false, tagWeight: false, tagFar: false })).toBe('');
    expect([0.04, 9.94, 9.96, 34.4, 999, 1200, 12_300].map(weightWords)).toEqual(['0.0 mg', '9.9 mg', '10 mg', '34 mg', '999 mg', '1.2 g', '12 g']);
    expect([-0.2, 0.2, 0.3, 9.6, 9.8, 42, 99.6, 312].map(farWords)).toEqual(['0.0 cm', '0.0 cm', '0.5 cm', '9.5 cm', '10 cm', '42 cm', '1.0 m', '3.1 m']);
  });
});

describe('how the crosshair looks', () => {
  it('has five shapes, each with a dark edge that can be left out, and lines as thick as she wants at any size', () => {
    expect(CROSS_STYLES.map((s) => s.label)).toEqual(['Cross', 'Dot', 'Circle', 'Cross + Dot', 'Brackets']);
    const drawn = CROSS_STYLES.map(({ id }) => crossSvg({ ...MY_DEFAULTS, crossStyle: id }));
    expect(new Set(drawn).size).toBe(5);
    for (const { id } of CROSS_STYLES) {
      const count = (svg: string): number => svg.split('<path').length - 1, look = { ...MY_DEFAULTS, crossStyle: id };
      expect(count(crossSvg(look))).toBe(2 * count(crossSvg({ ...look, crossEdge: 0 })));
      expect(crossSvg({ ...look, crossEdge: 0 })).not.toContain('rgba');
    }
    const wide = (size: number): number => Number(/stroke="currentColor" stroke-width="([\d.]+)"/.exec(crossSvg({ ...MY_DEFAULTS, crossSize: size }))![1]) * (size / 100);
    expect([wide(50), wide(100), wide(200)]).toEqual([2, 2, 2]);
  });

  it('is a quiet amber on nothing and takes the colour of what it is on, unless she would rather it didn’t', () => {
    expect(MY_DEFAULTS).toMatchObject({ crosshair: 'on', crossStyle: 'cross', crossColor: AMBER, crossTones: true, glow: 'near', glowColor: PALE_GOLD, tagName: true, tagWeight: true, tagFar: false });
    expect(MY_DEFAULTS.crossEdge).toBeGreaterThan(0);
    expect([toneOf(MY_DEFAULTS, undefined), toneOf(MY_DEFAULTS, 'foe'), toneOf({ ...MY_DEFAULTS, crossTones: false }, 'foe')]).toEqual([AMBER, TONES.foe, AMBER]);
    expect(new Set([...Object.values(TONES), AMBER]).size).toBe(7);
    expect(clearness(65, true)).toBeGreaterThan(clearness(65, false));
    expect(clearness(100, true)).toBe(1);
    expect([readColor('#A0b1C2'), readColor('red'), readColor('#fff'), readColor(7), readColor('#a0b1c2; x')]).toEqual(['#a0b1c2', null, null, null, null]);
  });

  it('is kept with her other settings: an old save has what she had, and nonsense changes nothing', () => {
    expect(readMine({ crosshair: 'off', stick: 'floating' })).toMatchObject({ crosshair: 'off', stick: 'floating', crossStyle: 'cross', glow: 'near' });
    const all = { crosshair: 'target', crossStyle: 'brackets', crossColor: '#5FD8FF', crossSize: 150, crossOpacity: 80, crossLine: 3.5, crossEdge: 0, crossTones: false, glow: 'reach', glowColor: '#7ee06f', glowStrength: 60, glowFar: 4, tagName: false, tagWeight: false, tagFar: true };
    expect(readMine(JSON.parse(JSON.stringify(all)))).toMatchObject({ ...all, crossColor: '#5fd8ff' });
    expect(readMine({ crossStyle: 'skull', crossColor: 'url(x)', crossSize: 1e9, crossOpacity: 'much', glow: 7, glowColor: null, tagName: 'yes' })).toMatchObject({ crossStyle: 'cross', crossColor: AMBER, crossSize: 200, crossOpacity: 65, glow: 'near', glowColor: PALE_GOLD, tagName: true });
  });
});

// ---- Out in the world --------------------------------------------------------------------------

const drop = (name: string, x: number, z: number, more: Partial<Offer> = {}): Offer => ({ name, food: 'dew', at: v3(x, 0.15, z), out: v3(0, 1, 0), round: 0.2, flat: false, falls: 0, drop: true, inside: false, ...more });
/** Behind her and over her, as in the game: the crosshair is on the ground a little way before her. */
function cameraAt(eye: Vec3, to: Vec3): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(60, 932 / 430, 0.02, 1000);
  camera.position.set(eye.x, eye.y, eye.z);
  camera.lookAt(to.x, to.y, to.z);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  return camera;
}

describe('what the world writes down for everybody', () => {
  const body = newBody('worker', world(0, 0), 0), empties = new Set<string>();
  let offers: Offer[], pointer: Pointer, wall: Parameters<typeof ground>[0], fighting: string, insects: object | null, beasts: object | null, carries: string | null, strong = true;
  const nothing = { lying: new Map<string, { load: Load; at: Place }>(), has: () => false, square: () => { throw new Error('nothing is laid out here'); } };
  const link = {
    me: 'a1', others: () => [], guardsAbout: () => [], matesAbout: () => [], settings: { now: DEFAULT_SETTINGS }, status: { state: 'solo' }, things: new Map(), worldMs: () => 0, order: vi.fn(),
    stock: { has: (name: string) => !empties.has(name) }, wild: new Wilds(), drowsy: new Drowsy(new Wilds()), hers: { now: [], of: () => null, lent: [], known: () => null, lentOf: () => null, may: () => false },
  };
  /** The crosshair is so far down the screen: the camera looks past her, so that it is on the ground at `z`. */
  const frame = (z: number, more: Partial<PointerFrame> = {}): PointerFrame => {
    const eye = v3(0, 2, -2.4), camera = cameraAt(eye, v3(0, 0, z)), aim = new THREE.Vector3(0, 0, 0.5).unproject(camera).sub(camera.position).normalize(), at = new THREE.Vector3(0, 1 - 2 * ORDERS.cross.behind, 0.5).unproject(camera).sub(camera.position).normalize();
    // Down by as much as the crosshair is over the middle.
    camera.rotateX(-aim.angleTo(at));
    camera.updateMatrixWorld(true);
    // So long that it looks again though nothing has moved.
    return { her: body, dt: 0.4, camera, firstPerson: false, sees: true, signals: true, under: false, far: 7, ...more };
  };
  beforeEach(() => {
    clearCockpit();
    empties.clear();
    offers = [];
    wall = null;
    fighting = '';
    strong = true;
    insects = beasts = carries = null;
    body.height = 0.1;
    Object.assign(body.forward, v3(0, 0, 1));
    const surface: SurfaceWorld = { groundAt: () => 0, waterAt: () => null, nearest: (at, height, out) => ground(wall).nearest(at, height, out) };
    const options = {
      link, scene: new THREE.Scene(), colony: { allies: () => [], ants: () => [], site: { at: world(0, 0) } }, guards: { allies: () => [], ants: () => [] }, detail: { lying: nothing }, forage: { offers: () => offers },
      loads: {
        lifts: () => strong, wantsSeed: false, canAsk: false, helpers: [],
        liftingOf: (load: Load | null) => (load === null ? null : { name: load.name, mg: load.mg, has: 0, needs: 2, held: false, food: false, up: false, load, place: load.home }),
      }, surface, get insects() { return insects; }, get beasts() { return beasts; }, fight: () => ({ foeName: fighting, hunt: null }), dead: () => [], companions: { allies: () => [], get carries() { return carries; } },
    };
    pointer = new Pointer(options as unknown as PointerOptions);
  });
  afterEach(() => pointer.dispose());

  it('what lies where the crosshair is can be carried with help, however heavy it is for her alone', () => {
    const home = { wx: 0, height: 0.3, wz: 6, up: v3(0, 1, 0), forward: v3(0, 0, 1) }, pieces = new Float32Array(STRIDE);
    pieces.set([0.3, 0, 0, 0, 0.3, 0, 0, 0, 0.3]);
    const stone = { name: '1.0.0.4', look: LOOK.stone, form: BALL, forms: new Uint8Array([BALL]), pieces, points: new Float32Array(0), mg: 90, size: 0.3, home } as unknown as Load;
    nothing.lying.set(stone.name, { load: stone, at: home });
    const { signals } = cockpit;
    // Too heavy for her, it is part of the ground to everything else, and what the order to carry is about.
    strong = false;
    pointer.update(frame(6));
    expect([signals.live?.sort, signals.load]).toEqual(['spot', { name: stone.name, title: 'Pebble', at: v3(0, 0.3, 6), mg: 90, has: 0, needs: 2, held: false, food: false, up: false }]);
    // Beside it there is nothing; nor is there while she can give no signals.
    pointer.update(frame(9));
    expect(signals.load).toBeNull();
    pointer.update(frame(6));
    expect(signals.load?.name).toBe(stone.name);
    pointer.update(frame(6, { signals: false }));
    expect(signals.load).toBeNull();
    nothing.lying.clear();
  });

  it('is what the crosshair is on, how it is toward her, and the one thing near her', () => {
    offers = [drop('s:dew:1', 0, 3), drop('s:dew:2', 2.5, 3)];
    pointer.update(frame(3));
    const { sees, signals } = cockpit;
    expect([sees.isOn, sees.on?.name, sees.on?.stance, sees.near?.name, signals.live?.name]).toEqual([true, 's:dew:1', 'water', 's:dew:1', 's:dew:1']);
    expect(sees.far).toBeCloseTo(3 - 0.2, 1);
    // With the crosshair on the ground between them it is the nearer one still, and nothing is on it.
    pointer.update(frame(6));
    expect([sees.on?.sort, sees.near?.name]).toEqual(['spot', 's:dew:1']);
  });

  it('is nothing that is empty, hidden or farther off than she wants', () => {
    const { sees } = cockpit;
    offers = [drop('s:dew:1', 0, 4)];
    empties.add('s:dew:1');
    pointer.update(frame(6));
    expect(sees.near).toBeNull();
    empties.clear();
    pointer.update(frame(6, { far: 3 }));
    expect(sees.near).toBeNull();
    wall = { z: 3, high: 2 };
    pointer.update(frame(6));
    expect(sees.near).toBeNull();
    wall = null;
    pointer.update(frame(6));
    expect(sees.near?.name).toBe('s:dew:1');
  });

  it('leaves her alone in a fight, on the wing, lying down, and while nothing is to be seen', () => {
    const { sees } = cockpit;
    offers = [drop('s:dew:1', 0, 3)];
    const near = (): string | null => (pointer.update(frame(6)), sees.near?.name ?? null);
    expect(near()).toBe('s:dew:1');
    cockpit.foe = true;
    expect(near()).toBeNull();
    cockpit.foe = false;
    cockpit.repose = 'rest';
    expect(near()).toBeNull();
    cockpit.repose = 'up';
    body.mode = 'air';
    expect(near()).toBeNull();
    body.mode = 'surface';
    pointer.update(frame(3, { sees: false, signals: false }));
    expect([sees.isOn, sees.on, sees.near, sees.line]).toEqual([false, null, null, null]);
  });

  it('shows what is near without any signals too, as in the tutorial anthill', () => {
    offers = [drop('s:dew:1', 0, 3)];
    pointer.update(frame(3, { signals: false }));
    expect([cockpit.sees.on?.name, cockpit.sees.near?.name, cockpit.signals.isOn, cockpit.signals.live]).toEqual(['s:dew:1', 's:dew:1', false, null]);
  });

  it('keeps the wheel on what it was opened on, wherever she looks meanwhile', () => {
    const { sees, signals } = cockpit;
    offers = [drop('s:dew:1', 0, 3), drop('s:dew:2', 0, 9)];
    pointer.update(frame(3));
    signals.open();
    pointer.update(frame(9));
    expect([signals.target?.name, sees.on, sees.near]).toEqual(['s:dew:1', null, null]);
    signals.close();
    pointer.update(frame(9));
    expect(sees.on?.name).toBe('s:dew:2');
  });

  it('says of every wild animal how strong it is, and of none that she could go for it when nobody can yet', () => {
    const { sees, signals } = cockpit, at = world(0, 3), joints = { x: [0, 0, 0], y: [0.2, 0.2, 0.2], z: [2, 3, 4], r: [0.3, 0.3, 0.3], shown: 1 };
    const kinds = [['aphid', 'Aphid', 'Aphids can’t be hunted yet', 'neutral'], ['housefly', 'Housefly', 'Houseflies can’t be hunted yet', 'neutral'], ['earthworm', 'Earthworm', '', 'neutral'], ['jumping-spider', 'Jumping spider', '', 'foe'], ['stag-beetle', 'Stag beetle', '', 'foe']] as const;
    for (const [species, title, no, stance] of kinds) {
      const name = insectName(species, 9, -4, 7), who = link.wild.who(name, DEFAULT_SETTINGS)!, fights = species === 'jumping-spider' || species === 'stag-beetle';
      insects = { about: fights ? [] : [{ id: `${species}:9,-4:7`, species, at, height: 0, lengthMm: 6 }], worms: { jointsOf: () => joints, led: new Map() } };
      beasts = { about: fights ? [{ name, species, at, height: 0, up: v3(0, 1, 0), size: 1, act: 'sits' }] : [] };
      pointer.update(frame(3));
      expect(sees.on).toMatchObject({ sort: 'insect', name, title: `${title} · level ${who.level}`, foe: no, stance });
      expect(sees.on!.title).toBe(calledOf(who));
      // On the wheel it is the same one, and Attack says why not.
      signals.near = [{ name: 'g', called: 'Amber', kind: 'worker', group: 'guardians', told: null, far: 4 }];
      signals.open();
      expect([signals.target?.title, signals.whyNot('attack')]).toEqual([sees.on!.title, no]);
      signals.close();
    }
  });

  it('says of one that is hers what she calls it, that it is hers, and nothing at all while it is in her jaws', () => {
    const { sees } = cockpit;
    insects = { about: [{ id: 'o:3', species: 'aphid', at: world(0, 3), height: 0, lengthMm: 6 }], worms: { jointsOf: () => null, led: new Map() } };
    link.hers.of = () => ({ name: 'Drop' }) as never;
    pointer.update(frame(3));
    expect(sees.on).toMatchObject({ sort: 'insect', name: 'o:3', title: 'Drop', stance: 'friend', foe: 'Drop is yours' });
    carries = 'o:3';
    pointer.update(frame(3));
    expect(sees.on?.sort).toBe('spot');
    link.hers.of = () => null;
  });

  it('says of what is too heavy for her alone how many ants it takes, also where nobody is there to help, and lights nothing for that', () => {
    expect([antsFor(10, 10), antsFor(10.1, 10), antsFor(66, 18.7), antsFor(1, 0)]).toEqual([1, 2, 4, Infinity]);
    const loose = { title: 'Pebble', mg: 66, needs: 4 }, tags = { tagName: true, tagWeight: true, tagFar: false, carryLimit: true };
    expect([tagWords(loose, 3, tags), heavyWords(loose, tags)]).toEqual(['Pebble · 66 mg · needs 4', '66 mg · needs 4']);
    expect([tagWords(loose, 3, { ...tags, carryLimit: false }), heavyWords(loose, { ...tags, carryLimit: false })]).toEqual(['Pebble · 66 mg', '']);
    expect([tagWords({ title: 'Seed', mg: 3.1 }, 3, tags), heavyWords({ mg: 3.1 }, tags), heavyWords(loose, { ...tags, tagWeight: false })]).toEqual(['Seed · 3.1 mg', '', 'needs 4']);
    // Never more than she really can.
    expect([limitWords(18.97), limitWords(9.99), limitWords(3.64)]).toEqual(['Carry 18 mg', 'Carry 9.9 mg', 'Carry 3.6 mg']);
  });

  it('looks less often while nothing moves', () => {
    let asked = 0;
    offers = [drop('s:dew:1', 0, 3)];
    const f = frame(3), list = offers;
    Object.defineProperty(link, 'others', { value: () => (asked += 1, []), configurable: true });
    const over = (n: number, dt: number, g: PointerFrame): number => {
      asked = 0;
      for (let i = 0; i < n; i += 1) pointer.update({ ...g, dt });
      return asked;
    };
    offers = list;
    const still = over(60, 1 / 60, f);
    body.at = world(0.5, 0);
    let moving = 0;
    for (let i = 0; i < 60; i += 1) {
      body.at = world(0.05 * i, 0);
      moving += over(1, 1 / 60, f);
    }
    body.at = world(0, 0);
    Object.defineProperty(link, 'others', { value: () => [], configurable: true });
    expect(still).toBeLessThanOrEqual(4);
    expect(moving).toBeGreaterThan(2 * still);
    expect(moving).toBeLessThanOrEqual(10);
  });

  it('is only the ground for her signals where a pebble lies, and a seed is a seed', () => {
    const seed: Target = { sort: 'thing', name: '1.0.0.1', title: 'Seed', at: v3(1, 0, 2), round: 0.1, foe: '', food: '', stance: 'use' };
    expect(forOrders(seed)).toBe(seed);
    expect(forOrders({ ...seed, title: 'Pebble', food: 'Only food is brought home' })).toMatchObject({ sort: 'spot', name: '', at: seed.at, food: '' });
    expect(forOrders(null)).toBeNull();
  });
});

describe('the light round it', () => {
  const lights: { name: string | null; over: number; edge: number; color: string }[] = [], scene = new THREE.Scene();
  let light: Highlight, clock: number, seen: Seen;
  const load = (look: number, name = '1.0.0.5', size = 0.12): Load => ({ name, form: BALL, look, size, mg: 8.4 }) as unknown as Load;
  const grabs = (look: number, more: Partial<Grabs> = {}): Grabs => ({ load: load(look), place: {} as Grabs['place'], at: v3(0, 0.1, 0.6), round: 0.12, wanted: false, ...more });
  const nearby = (look: number, more: Partial<Target> = {}): Target => ({ sort: 'thing', name: '1.0.0.5', title: 'Seed', at: v3(0, 0.1, 3), round: 0.12, foe: '', food: '', mg: 8.4, thing: { load: load(look), place: {} as Grabs['place'] }, ...more });
  const tastes = (more: Partial<Offer> = {}): Tastes => ({ offer: drop('s:dew:1', 0, 0.6, more), title: 'Dew', touch: v3(0, 0.2, 0.5) });
  const look = (more: Partial<HighlightFrame> = {}, mine: Partial<MySettings> = {}, camera = cameraAt(v3(0, 2, -2.4), v3(0, 0.6, 2))) => {
    let tag = null;
    // Long enough for it to have come all the way.
    for (let i = 0; i < 40; i += 1) {
      clock += 16;
      tag = light.look({ camera, her: { at: world(0, 0), height: 0.1 }, length: 0.35, sees: seen, grabs: null, tastes: null, wantsSeed: false, mine: { ...MY_DEFAULTS, ...mine }, ...more });
    }
    const ring = scene.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    return { tag, rim: lights.at(-1)!, ring: ring.visible ? { much: ring.material.uniforms.uMuch.value as number, round: ring.scale.x, at: ring.position.clone(), color: `#${(ring.material.uniforms.uColor.value as THREE.Color).getHexString()}` } : null };
  };
  beforeEach(() => {
    lights.length = 0;
    clock = 1000;
    seen = seesNothing();
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    light = new Highlight({ lightUp: (one, { color, over, edge }: Shine) => void lights.push({ name: one?.load.name ?? null, over, edge, color: `#${color.getHexString()}` }) }, scene);
  });
  afterEach(() => {
    light.dispose();
    vi.restoreAllMocks();
  });

  it('is faint near her, stronger with the crosshair on it, and strongest where she can have it', () => {
    seen.near = nearby(LOOK.seed);
    const near = look();
    seen.on = seen.near;
    const aimed = look(), had = look({ grabs: grabs(LOOK.seed) });
    seen.on = null;
    const reach = look({ grabs: grabs(LOOK.seed) });
    const steps = [near, aimed, reach, had];
    for (const what of [(s: typeof near) => s.ring!.much, (s: typeof near) => s.rim.edge, (s: typeof near) => s.rim.over]) for (let i = 1; i < 4; i += 1) expect(what(steps[i])).toBeGreaterThan(what(steps[i - 1]) + 0.01);
    expect(near.rim).toMatchObject({ name: '1.0.0.5', color: PALE_GOLD });
    // What it weighs is said beside it, and by the crosshair itself where that is on it.
    expect([near.tag, reach.tag].map((t) => [t?.words, t?.strong])).toEqual([['Seed · 8.4 mg', false], ['Seed · 8.4 mg', true]]);
    expect([aimed.tag, had.tag]).toEqual([null, null]);
    seen.on = seen.near;
    expect(look({}, { crosshair: 'off' }).tag?.words).toBe('Seed · 8.4 mg');
  });

  it('is what she chose: only in reach, any colour, any strength, or none at all', () => {
    seen.near = nearby(LOOK.stone);
    expect(look({}, { glow: 'reach' })).toMatchObject({ tag: null, ring: null, rim: { name: null } });
    expect(look({ grabs: grabs(LOOK.stone) }, { glow: 'reach' }).rim.name).toBe('1.0.0.5');
    for (const more of [{}, { grabs: grabs(LOOK.stone) }, { tastes: tastes() }]) expect(look(more, { glow: 'off' })).toMatchObject({ tag: null, ring: null, rim: { name: null } });
    const plain = look(), pink = look({}, { glowColor: '#ff7ab8', glowStrength: 50 });
    expect([pink.ring!.color, pink.rim.color]).toEqual(['#ff7ab8', '#ff7ab8']);
    expect(pink.ring!.much).toBeCloseTo(plain.ring!.much / 2, 2);
  });

  it('is gold round what her quest asks for, and only the rim round a crumb of soil', () => {
    seen.near = nearby(LOOK.seed);
    expect(look({ wantsSeed: true }).rim.color).toBe('#ffc247');
    seen.near = nearby(LOOK.seed, { food: 'That’s in the store already' });
    expect(look({ wantsSeed: true }).rim.color).toBe(PALE_GOLD);
    expect(look({ grabs: grabs(LOOK.seed, { wanted: true }) }).rim.color).toBe('#ffc247');
    const crumb = look({ grabs: grabs(LOOK.crumb) });
    expect([crumb.rim.name, crumb.ring, crumb.tag]).toEqual(['1.0.0.5', null, null]);
  });

  it('is a ring round a whole drop, only round the spot on something bigger, and never all over the picture', () => {
    const whole = look({ tastes: tastes() }), big = look({ tastes: tastes({ round: 2, flat: true }) });
    expect(whole.ring!.round).toBeGreaterThan(0.2);
    expect(whole.ring!.at.z).toBeCloseTo(0.6, 2);
    expect([big.ring!.at.z, big.ring!.round < 0.15]).toEqual([expect.closeTo(0.5, 2), true]);
    // Out of her own eyes, with the seed right before them.
    const eyes = cameraAt(v3(0, 0.2, 0.2), v3(0, 0.18, 3)), close = look({ grabs: grabs(LOOK.seed) }, {}, eyes);
    expect(close.ring!.round).toBeLessThan(0.12);
    expect(close.ring!.much).toBeLessThan(0.8);
    // The words stay over the slots.
    expect(close.tag!.y).toBeLessThanOrEqual(0.67);
    // What is behind the eye has none.
    expect(look({ grabs: grabs(LOOK.seed) }, {}, cameraAt(v3(0, 0.2, 2), v3(0, 0.18, 9))).tag).toBeNull();
  });
});

describe('what stands on the screen', () => {
  const glass = { wide: 932, high: 430 };
  it('keeps the words clear of the crosshair, on the side their thing is on', () => {
    const tag = new AimTag(), at = (x: number, y: number, hangs = false): number[] => {
      tag.put({ x, y, hangs, words: 'Pebble · 20 mg', strong: true }, glass, { at: 0.36, round: 15 });
      return [...tag.element.style.transform.matchAll(/(-?[\d.]+)px/g)].map((m) => Number(m[1]));
    };
    // The crosshair is not quite 155 points down, and 15 points go round that.
    const [x, under] = at(0.5, 0.42), [, over] = at(0.5, 0.36), [, aside] = at(0.2, 0.4);
    expect(x).toBe(466);
    expect(under).toBeGreaterThanOrEqual(154.8 + 15);
    expect(over + 20).toBeLessThanOrEqual(154.8 - 15 + 0.1);
    expect(aside).toBeCloseTo(0.4 * 430 - 26, 1);
    tag.put(null, glass, null);
    expect(tag.element.hidden).toBe(true);
  });

  it('names somebody at once and a thing when the crosshair has rested on it, in the colour of what that is', () => {
    let clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    clearCockpit();
    const cross = new Crosshair(), sees = seesNothing(), words = (): string => cross.element.querySelector('span')!.textContent!, strokes = cross.element.querySelector('b')!;
    const show = (on: Target | null, mine: Partial<MySettings> = {}): void => {
      Object.assign(sees, { isOn: true, on, far: 2 });
      cross.show({ sees, signals: cockpit.signals, mine: { ...MY_DEFAULTS, ...mine }, firstPerson: false, still: false });
    };
    const seed: Target = { sort: 'thing', name: '1.0.0.1', title: 'Seed', at: v3(), round: 0.1, foe: '', food: '', stance: 'use', mg: 2 }, worm: Target = { ...seed, sort: 'insect', name: 'i:earthworm:0.0.1', title: 'Earthworm', stance: 'foe', mg: undefined };
    show(seed);
    expect(words()).toBe('');
    clock += 300;
    show(seed);
    expect(words()).toBe('Seed · 2.0 mg');
    show({ ...seed, name: '1.0.0.2', title: 'Pebble', mg: 66, needs: 4 });
    clock += 300;
    show({ ...seed, name: '1.0.0.2', title: 'Pebble', mg: 66, needs: 4 });
    expect([words(), cross.element.querySelector('em')?.textContent]).toEqual(['Pebble · 66 mg · needs 4', '66 mg · needs 4']);
    show({ ...seed, name: '1.0.0.2', title: 'Pebble', mg: 66, needs: 4 }, { carryLimit: false });
    expect([words(), cross.element.querySelector('em')]).toEqual(['Pebble · 66 mg', null]);
    show(worm);
    expect(words()).toBe('Earthworm');
    expect(new THREE.Color(strokes.style.color).getHexString()).toBe(TONES.foe.slice(1));
    show(worm, { crossTones: false });
    expect(new THREE.Color(strokes.style.color).getHexString()).toBe(AMBER.slice(1));
    show(null, { crossSize: 150 });
    expect([words(), cross.element.style.getPropertyValue('--across')]).toEqual(['', '45px']);
    // Out of her own eyes the words stand over it, for what she looks at lies under it.
    cross.show({ sees, signals: cockpit.signals, mine: MY_DEFAULTS, firstPerson: true, still: false });
    expect([cross.element.classList.contains('is-eyes'), cross.element.style.top]).toEqual([true, '50%']);
    show(null, { crosshair: 'target' });
    expect([cross.element.hidden, cross.element.classList.contains('is-eyes')]).toEqual([true, false]);
    show(seed, { crosshair: 'target' });
    expect(cross.element.hidden).toBe(false);
    show(seed, { crosshair: 'off' });
    expect(cross.element.hidden).toBe(true);
    vi.restoreAllMocks();
  });
});

describe('its page in Settings', () => {
  let ui: HTMLElement, hud: Hud, mine: MineBox;
  const part = (name: string): HTMLElement => ui.querySelector(`.${name}`) as HTMLElement;
  const page = (): HTMLElement => ui.querySelector('#page-aim') as HTMLElement;
  const rows = (label: string): HTMLElement[] => [...page().querySelectorAll<HTMLElement>('.set-row')].filter((r) => r.querySelector('.set-name > :first-child')?.textContent === label);
  const press = (row: HTMLElement, words: string): void => [...row.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === words)!.click();
  const previews = (): string[] => [...page().querySelectorAll<HTMLElement>('.aim-look b')].map((b) => `${b.hidden ? 'hidden' : b.innerHTML} ${b.style.color} ${b.style.opacity} ${b.style.width}`);
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '<div id="ui"></div>';
    ui = document.getElementById('ui') as HTMLElement;
    mine = new MineBox();
    hud = new Hud({ settings: new SettingsBox(), mine, changeSetting: () => {}, onLeave: () => {}, version: 'v' });
    ui.append(hud.element);
    part('hud-menu').click();
    part('panel-settings').click();
    part('set-open-aim').click();
  });
  afterEach(() => hud.dispose());

  it('opens from Controls, shows at once how it will look, and keeps it', () => {
    expect(page().hidden).toBe(false);
    const before = previews();
    expect(before).toHaveLength(2);
    // On nothing it is amber, and on a friend green.
    expect(before.map((b) => b.split(' rgb')[1]?.slice(0, 15))).toEqual(['(233, 184, 114)', '(116, 220, 108)']);
    press(rows('Style')[0], 'Brackets');
    expect(mine.now.crossStyle).toBe('brackets');
    expect(previews()[0]).not.toBe(before[0]);
    press(rows('Show')[0], 'On target only');
    expect(previews().map((p) => p.startsWith('hidden'))).toEqual([true, false]);
    (rows('Color')[0].querySelector('[data-color="#5fd8ff"]') as HTMLElement).click();
    const own = rows('Color')[1].querySelector('input') as HTMLInputElement;
    own.value = '#123456';
    own.dispatchEvent(new Event('input'));
    (rows('Distance')[0].querySelector('input, button, [role="switch"]') as HTMLElement).click();
    expect(page().querySelector('.aim-look .aim-tag')!.textContent).toBe('Seed · 8.4 mg · 3.0 cm');
    expect(new MineBox().now).toMatchObject({ crossStyle: 'brackets', crosshair: 'target', crossColor: '#5fd8ff', glowColor: '#123456', tagFar: true });
  });

  it('puts the one or the other back as it was, and nothing else', () => {
    for (const label of ['Carry limit', 'Names of players']) (rows(label)[0].querySelector('[role="switch"]') as HTMLElement).click();
    expect(new MineBox().now).toMatchObject({ carryLimit: false, playerNames: false });
    mine.change({ crossStyle: 'dot', crossSize: 180, crossColor: '#ffffff', crosshair: 'off', glow: 'off', tagName: false, glowFar: 12, stick: 'floating', fov: 80 });
    press(rows('Crosshair')[0], 'Reset to Default');
    expect(mine.now).toMatchObject({ carryLimit: true, playerNames: true, crossStyle: 'cross', crossSize: 100, crossColor: AMBER, crosshair: 'on', glow: 'off', tagName: false, glowFar: 12, stick: 'floating', fov: 80 });
    press(rows('Highlights')[0], 'Reset to Default');
    expect(mine.now).toMatchObject({ glow: 'near', tagName: true, glowFar: 7, stick: 'floating', fov: 80 });
  });

  it('shows only what matters for what she picked', () => {
    const near = rows('How near')[0], name = rows('Name')[0], tones = page().querySelector('.aim-tones') as HTMLElement;
    expect([near.hidden, name.hidden, tones.hidden, tones.textContent]).toEqual([false, false, false, 'FriendlyNeutralHostileUsableWater']);
    mine.change({ glow: 'reach', crossTones: false });
    expect([near.hidden, name.hidden, tones.hidden]).toEqual([true, false, true]);
    mine.change({ glow: 'off' });
    expect([near.hidden, name.hidden]).toEqual([true, true]);
  });
});
