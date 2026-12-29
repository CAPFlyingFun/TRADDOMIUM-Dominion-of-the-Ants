/**
 * MANY OF THE ANIMALS THAT FIGHT BACK: whoever can't be seen costs next to nothing, whoever can be seen goes on in every frame, and nothing that takes long is done all at once. Counted, not timed: a test runs on any machine.
 */
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { setOrigin, toLocal } from '../../src/engine/world/origin';
import { newBody } from '../../src/game/ants/body';
import { plantShapes } from '../../src/game/ground/plantShapes';
import { PlantSolids } from '../../src/game/ground/plantSolids';
import { GroundShape } from '../../src/game/ground/shape';
import { SolidIndex } from '../../src/game/ground/SolidIndex';
import { SolidList } from '../../src/game/ground/solidBox';
import { CombinedSurface, newHit, type Solid } from '../../src/game/ground/surface';
import { ThingStore } from '../../src/game/ground/thingStore';
import { ThingMaker } from '../../src/game/ground/things';
import { packLine } from '../../src/game/harvest/carcass';
import { Beasts } from '../../src/game/hunters/Beasts';
import type { Act, HunterKey, Moved } from '../../src/game/hunters/contract';
import { Hunters, type HuntersOptions } from '../../src/game/hunters/Hunters';
import { KINDS } from '../../src/game/hunters/kinds';
import type { HunterSeat } from '../../src/game/hunters/mind/contract';
import { Minds, type MindsOptions } from '../../src/game/hunters/mind/Minds';
import { cleared, moundAt } from '../../src/game/nest/site';
import { DEFAULT_SETTINGS, HUNTER_LOOK } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { Wilds } from '../../src/game/wild/Wilds';
import { roomInFrame } from '../../src/game/wildlife/budget';
import { AWAKE } from '../../src/game/wildlife/kinds';
import { PLACES, testIsland } from './groundIsland';
import { at, BEETLE, counted, handMade, realGround, seatOf, somebody, SPIDER } from './hunterMindRig';

const DT = 1 / 30;
/** An iPhone's picture at two dots to a point, cm to dots. */
const dotsAt = (length: number, distance: number): number => (1.732 * 860 * length) / (2 * distance);

describe('their minds, when there are many of them', () => {
  const crowd = (homes: readonly (readonly [HunterKey, number, number])[], more: Partial<MindsOptions> = {}) => {
    const seats = homes.map(([species, x, z], n): HunterSeat => seatOf(species, at(x, z), n)), ground = counted(handMade()), her = somebody('me', at(0, 0)), minds = new Minds({ ground, seats: () => seats, ...more });
    const frame = (height?: number): string[] => {
      minds.update({ at: her.at, height, all: [her], light: 1, temper: 0, dt: DT, left: () => 1 });
      return minds.moved.map((m) => m.name);
    };
    return { minds, seats, her, ground, frame };
  };

  it('get up a few in a frame, the nearest first', () => {
    const { frame, seats } = crowd([400, 300, 90, 200, 480, 150, 250, 100].map((x) => [SPIDER, x, 0])), nearest = [...seats].sort((a, b) => a.at.wx - b.at.wx).map((s) => s.name);
    const first = frame();
    expect(first.length).toBeGreaterThan(0);
    expect(first.length).toBeLessThan(5);
    expect(first).toEqual(nearest.slice(0, first.length));
    for (let i = 0; i < 4; i += 1) frame();
    expect(frame()).toEqual(nearest);
  });

  it('go on in every frame when they are seen, however far off, and only then', () => {
    const watched = new Set<string>(), { frame, seats: [a, b], minds } = crowd([[BEETLE, 300, 0], [BEETLE, -300, 0]], { isWatched: (name) => watched.has(name) }), since = new Map<string, Set<number>>();
    const plays = (): number[] => {
      since.clear();
      for (let i = 0; i < 60; i += 1) {
        frame();
        // How long it has been at that goes up whenever it thinks, or begins anew.
        for (const m of minds.moved) since.set(m.name, (since.get(m.name) ?? new Set()).add(m.since));
      }
      return [a, b].map(({ name }) => since.get(name)!.size);
    };
    const [one, two] = plays();
    expect(one).toBeLessThan(12);
    expect(two).toBeLessThan(12);
    watched.add(a.name);
    const [seen, unseen] = plays();
    expect(seen).toBeGreaterThan(55);
    expect(unseen).toBeLessThan(12);
  });

  it('go by what lies there only when all of it has been laid out, and that is done a piece in a frame for all of them', () => {
    let pieces = 0, most = 0, now = 0;
    const left = new Map<number, number>(), isLaidOut = (p: WorldPoint): boolean => {
      const key = Math.round(p.wx), has = left.get(key) ?? 4;
      if (has === 0) return true;
      left.set(key, has - 1);
      pieces += 1;
      now += 1;
      return false;
    };
    const { frame, minds, her, ground, seats } = crowd([[SPIDER, 100, 0], [SPIDER, 104, 0], [SPIDER, 108, 0]], { isLaidOut });
    frame();
    expect(minds.moved).toHaveLength(3);
    // She comes. They stay on their feet, and ask nothing dear as long as it isn't ready.
    her.at = at(90, 0);
    for (let i = 0; i < 20; i += 1) {
      now = 0;
      const asked = ground.asked, were = seats.map(({ name }) => minds.isOnAll(name));
      expect(frame()).toHaveLength(3);
      most = Math.max(most, now);
      if (!were.some(Boolean) && !seats.some(({ name }) => minds.isOnAll(name))) expect(ground.asked).toBe(asked);
    }
    expect(most).toBe(1);
    expect(pieces).toBe(12);
    expect(seats.every(({ name }) => minds.isOnAll(name))).toBe(true);
    // And away from her they go by the bare ground again.
    her.at = at(-100, 0);
    frame();
    expect(seats.some(({ name }) => minds.isOnAll(name))).toBe(false);
  });

  it('aren’t near her while she flies over them: nothing is laid out down there', () => {
    const { frame, minds, seats: [{ name }], ground } = crowd([[SPIDER, 20, 0]]);
    for (let i = 0; i < 30; i += 1) frame(200);
    expect(minds.moved).toHaveLength(1);
    expect(minds.isOnAll(name)).toBe(false);
    expect(ground.asked).toBe(0);
    frame(10);
    expect(minds.isOnAll(name)).toBe(true);
  });
});

describe('their bodies, when there are many of them', () => {
  const X = 2_551_167, Z = -914_672, HERE = world(X, Z);
  let asked = 0, cheap = 0, sees = (_at: WorldPoint): boolean => true, room: { full: number; drawn: number } = { full: Infinity, drawn: Infinity };
  const still = new CombinedSurface({ heightAt: () => 0 }, { solidsNear: () => { asked += 1; return []; } });
  const make = (more: Partial<HuntersOptions> = {}): Hunters => new Hunters({ still, groundAt: () => { cheap += 1; return 0; }, dotsAt, sees: (p) => sees(p), her: () => ({ at: HERE, height: 0 }), budget: () => room, ...more });
  const moved = (species: HunterKey, n: number, x: number, z: number, more: Partial<Moved> = {}): Moved =>
    ({ name: `i:${species}:1.1.${n}`, species, size: 1, at: world(X + x, Z + z), height: 0, up: v3(0, 1, 0), forward: v3(0, 0, 1), speed: 0, act: 'stands' as Act, since: 1, along: 0, looks: null, weary: 0, ...more });
  const run = (h: Hunters, all: readonly Moved[], frames = 1): void => { for (let i = 0; i < frames; i += 1) h.update(all, HERE, 1, DT); };
  const drawn = (h: Hunters): THREE.SkinnedMesh[] => h.group.children.filter((c) => c.visible) as THREE.SkinnedMesh[];
  /** From the middle, whatever it is drawn from. */
  const placeOf = ({ matrix }: THREE.Object3D): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(matrix).sub(new THREE.Vector3(toLocal(HERE).lx, 0, toLocal(HERE).lz));
  let h: Hunters;

  beforeAll(async () => {
    setOrigin(HERE);
    h = make();
    await h.ready();
  }, 120_000);
  afterAll(() => h.dispose());

  it('ask nothing while nobody sees them, and nothing is made to draw them with, but they are where they are', () => {
    sees = () => false;
    asked = cheap = 0;
    const one = moved(BEETLE, 1, 200, 0, { act: 'walks', speed: 4 });
    for (let i = 1; i <= 40; i += 1) run(h, [{ ...one, at: world(X + 200, Z + i * 4 * DT) }]);
    expect(h.group.children).toHaveLength(0);
    expect(asked + cheap).toBe(0);
    // Whoever is there bumps into it.
    const now = Z + 160 * DT, list = new SolidList();
    expect(h.harden(world(X + 200, now), 0.2, 1, list)).toBeGreaterThan(KINDS[BEETLE].eggs.length);
    expect(h.harden(world(X + 200, now - 12), 0.2, 1, new SolidList())).toBe(0);
    // The moment it is seen it is there, and every foot of it is where a foot can be: one it had left behind would be a leg as long as its way.
    sees = () => true;
    run(h, [{ ...one, at: world(X + 200, now) }]);
    expect(drawn(h)).toHaveLength(1);
    expect(placeOf(drawn(h)[0]).distanceTo(new THREE.Vector3(200, 0, now - Z))).toBeLessThan(0.1);
    const mesh = drawn(h)[0], { position } = mesh.geometry.attributes, p = new THREE.Vector3();
    mesh.skeleton.update();
    for (let i = 0; i < position.count; i += 7) {
      p.fromBufferAttribute(position as THREE.BufferAttribute, i);
      mesh.applyBoneTransform(i, p);
      expect(p.length()).toBeLessThan(KINDS[BEETLE].long * 1.3);
      expect(p.y).toBeGreaterThan(-0.1);
    }
    run(h, []);
  });

  it('keep their legs going behind her back as long as they are at something, or right beside her', () => {
    sees = () => false;
    const mouth = v3(), far = moved(SPIDER, 2, 120, 0, { act: 'stands' }), jaws = (m: Moved): number => { run(h, [m], 12); h.mouthOf(m.name, mouth); return mouth.y; };
    const calm = jaws(far), walks = jaws({ ...far, act: 'walks' }), shakes = jaws({ ...far, act: 'shakes', since: 0.3 }), near = moved(SPIDER, 3, 6, 0, { act: 'stands' });
    expect(walks).toBeCloseTo(calm, 9);
    expect(Math.abs(shakes - calm)).toBeGreaterThan(1e-4);
    asked = 0;
    run(h, [near], 30);
    expect(asked).toBeGreaterThan(0);
    run(h, []);
  });

  it('set their feet on what lies there only when their mind goes by it as well', () => {
    sees = () => true;
    const one = moved(SPIDER, 4, 20, 0, { act: 'walks', speed: 4 }), goes = (onAll: boolean): number => {
      asked = cheap = 0;
      for (let i = 1; i <= 30; i += 1) h.update([{ ...one, at: world(X + 20, Z + i * 4 * DT) }], HERE, 1, DT, () => onAll);
      return asked;
    };
    expect(goes(false)).toBe(0);
    expect(cheap).toBe(0);
    expect(goes(true)).toBeGreaterThan(20);
    run(h, []);
  });

  it('go before the others when there is no room for all, those that come out biggest', () => {
    sees = () => true;
    room = { full: 2, drawn: 3 };
    // A big one comes out bigger from farther off.
    const all = [moved(SPIDER, 5, 70, 0), moved(SPIDER, 6, 50, 0), moved(BEETLE, 7, 90, 0, { size: (1.9 * KINDS[SPIDER].long) / KINDS[BEETLE].long }), moved(SPIDER, 8, 60, 0), moved(SPIDER, 9, 45, 0)].map((m) => ({ ...m, act: 'walks' as Act, speed: 4 })), were = new Map<string, number[]>();
    run(h, all);
    expect(drawn(h).map((m) => Math.round(placeOf(m).x)).sort((a, b) => a - b)).toEqual([45, 50, 90]);
    expect(all.map(({ name }) => h.isWatched(name))).toEqual([false, true, true, false, true]);
    for (let i = 1; i <= 30; i += 1) {
      run(h, all.map((m) => ({ ...m, at: world(m.at.wx, Z + i * 4 * DT) })));
      for (const mesh of drawn(h)) {
        const { x, z } = placeOf(mesh), key = `${Math.round(x)}`;
        were.set(key, [...(were.get(key) ?? []), z]);
      }
    }
    // Two of them go on in every frame, and the third in turns.
    const stands = (key: string): number => were.get(key)!.filter((z, i, list) => i > 0 && Math.abs(z - list[i - 1]) < 1e-6).length;
    expect(stands('45') + stands('90')).toBe(0);
    expect(stands('50')).toBeGreaterThan(12);
    room = { full: Infinity, drawn: Infinity };
    run(h, []);
  });

  it('aren’t drawn when they are but a dot, and don’t flicker where that begins', () => {
    sees = () => true;
    const edge = dotsAt(KINDS[SPIDER].long, 1) / HUNTER_LOOK.least;
    expect(edge).toBeGreaterThan(100);
    let changes = 0, was = false;
    for (let i = 0; i < 60; i += 1) {
      run(h, [moved(SPIDER, 10, edge * (0.97 + 0.04 * Math.sin(i)), 0)]);
      const now = drawn(h).length > 0;
      if (now !== was) changes += 1;
      was = now;
    }
    expect(changes).toBeLessThanOrEqual(1);
    run(h, [moved(SPIDER, 10, edge * 1.3, 0)]);
    expect(drawn(h)).toHaveLength(0);
    run(h, []);
  });

  it('lie on the stones they died on when she has gone, and look for them only when all has been laid out', () => {
    sees = () => true;
    let ready = false, her = world(X + 300, Z), high = 0;
    const stone: Solid = { shape: 'slab', kind: 'rock', x: X, y: 0.25, z: Z, hx: 4, hy: 0.25, hz: 4, up: v3(0, 1, 0), side: v3(1, 0, 0), round: 0 }, ground = new CombinedSurface({ heightAt: () => 0 }, { solidsNear: () => [stone] });
    const other = make({ like: h, still: ground, her: () => ({ at: her, height: 0 }), isLaidOut: () => ready }), m = moved(BEETLE, 11, 0, 0), lies = packLine([v3(X, 0.3, Z + 1), v3(X, 0.3, Z), v3(X, 0.3, Z - 1)]), rests = (): number => {
      for (let i = 0; i < 150; i += 1) other.update([], HERE, 6, DT);
      return placeOf(other.group.children[0]).y;
    };
    other.lay({ name: m.name, size: 1, line: lies });
    high = rests();
    her = HERE;
    expect(rests()).toBeCloseTo(high, 2);
    ready = true;
    const up = rests();
    expect(up).toBeGreaterThan(high + 0.3);
    her = world(X + 300, Z);
    expect(rests()).toBeCloseTo(up, 3);
    other.dispose();
  });
});

describe('the room there is for them', () => {
  it('is never more than are awake, and a phone with less to spare has less of it', () => {
    const [low, medium, high] = (['low', 'medium', 'high'] as const).map(roomInFrame);
    for (const { full, drawn } of [low, medium, high]) {
      expect(full).toBeLessThanOrEqual(drawn);
      expect(drawn).toBeLessThanOrEqual(AWAKE);
    }
    expect(low.full).toBeLessThan(medium.full);
    expect(low.drawn).toBeLessThan(medium.drawn);
    expect(high.full).toBeGreaterThanOrEqual(medium.full);
  });
});

describe('all of it together', () => {
  it('those that are seen from two metres off walk smoothly', async () => {
    const seats = [0, 1, 2, 3, 4, 5].map((n) => seatOf(n % 2 === 0 ? BEETLE : SPIDER, at(150 + 12 * n, 10 * n), n, 1)), ground = handMade(), her = newBody('worker', at(0, 0), 0);
    setOrigin(at(0, 0));
    const bodies = new Hunters({ still: ground, groundAt: () => 0, dotsAt, her: () => her });
    await bodies.ready();
    const beasts = new Beasts({ link: { me: 'me', wild: new Wilds(), worldMs: () => 0, settings: { now: DEFAULT_SETTINGS } as never, ask: () => undefined }, bodies, ground, seats: () => () => seats, bodyOf: () => null, strikes: () => undefined });
    const were = new Map<string, { x: number; z: number }>(), steps = new Map<string, number[]>();
    for (let i = 0; i < 900; i += 1) {
      beasts.update({ her, isHere: false, folk: [], hangsOn: () => null, standsOn: () => null, light: 1, eye: at(0, 0), eyeHeight: 3, dt: DT });
      for (const m of beasts.about) {
        const was = were.get(m.name), { wx: x, wz: z } = m.at;
        if (was !== undefined) steps.set(m.name, [...(steps.get(m.name) ?? []), Math.hypot(x - was.x, z - was.z)]);
        were.set(m.name, { x, z });
      }
    }
    let walked = 0;
    for (const all of steps.values()) {
      // It never stands for a frame in the middle of its way, as one would that thinks only now and then.
      for (let i = 2; i + 2 < all.length; i += 1) {
        if (all[i - 1] > 1e-6 && all[i + 1] > 1e-6) expect(all[i]).toBeGreaterThan(1e-6);
        if (all[i] > 1e-6) walked += 1;
      }
    }
    expect(walked).toBeGreaterThan(300);
    beasts.dispose();
  }, 120_000);

  it('forty of them on real ground ask few things of it, however she goes among them', async () => {
    const inner = realGround(), start = PLACES.forest, her = newBody('worker', start, inner.groundAt(start));
    let near = 0, most = 0, all = 0;
    const ground = { ...counted(inner), nearest: (...a: Parameters<typeof inner.nearest>) => { near += 1; return inner.nearest(...a); } };
    setOrigin(start);
    const bodies = new Hunters({ still: ground, groundAt: (p) => inner.groundAt(p), dotsAt, her: () => her, budget: () => roomInFrame('medium') });
    await bodies.ready();
    const seats = Array.from({ length: 40 }, (_, n) => seatOf(n % 2 === 0 ? SPIDER : BEETLE, world(start.wx + 130 * Math.cos(n * 2.4) * Math.sqrt(n / 3), start.wz + 130 * Math.sin(n * 2.4) * Math.sqrt(n / 3)), n));
    const beasts = new Beasts({ link: { me: 'me', wild: new Wilds(), worldMs: () => 0, settings: { now: DEFAULT_SETTINGS } as never, ask: () => undefined }, bodies, ground, seats: () => () => seats, bodyOf: () => null, strikes: () => undefined });
    const frames = 300;
    for (let i = 0; i < frames; i += 1) {
      her.at = world(start.wx + 13 * i * DT, start.wz);
      her.height = inner.groundAt(her.at);
      near = 0;
      beasts.update({ her, isHere: true, folk: [], hangsOn: () => null, standsOn: () => null, light: 1, eye: her.at, eyeHeight: her.height + 2, dt: DT });
      all += near;
      if (i > 10) most = Math.max(most, near);
    }
    expect(beasts.about).toHaveLength(40);
    expect(all / frames).toBeLessThan(6);
    expect(most).toBeLessThan(70);
    beasts.dispose();
  }, 120_000);
});

describe('the ground, laid out ahead', () => {
  it('is made a piece at every call, and then nothing is left to be made for whoever asks there', () => {
    const island = testIsland(), shape = new GroundShape(island.habitatAt), high = (wx: number, wz: number): number => island.baseHeight(world(wx, wz)) + shape.rise(wx, wz) + moundAt(wx, wz), { wx, wz } = PLACES.forest, height = high(wx, wz);
    const plants = new PlantSolids({ seed: WORLD_SEED, habitatAt: island.habitatAt, baseHeight: island.baseHeight, groundAt: high, cleared, shapes: plantShapes() }), store = new ThingStore(new ThingMaker(shape, high, (x, z) => plants.under(x, z)), (_s, x, z) => cleared(x, z)), index = new SolidIndex(store, plants);
    const unfolds = vi.spyOn(PlantSolids.prototype as unknown as { unfold: () => SolidList }, 'unfold'), tiles = (plants as unknown as { tiles: Map<number, unknown> }).tiles, within = 5;
    // Whoever only looks has nothing made.
    for (let i = 0; i < 5; i += 1) expect(index.isLaidOut(PLACES.forest, height, within)).toBe(false);
    expect(store.made + unfolds.mock.calls.length + tiles.size).toBe(0);
    let calls = 1;
    for (; !index.isLaidOut(PLACES.forest, height, within, true); calls += 1) {
      expect(calls).toBeLessThan(400);
    }
    expect(calls).toBeGreaterThan(8);
    expect(calls).toBeGreaterThan(unfolds.mock.calls.length);
    const made = store.made, unfolded = unfolds.mock.calls.length, listed = tiles.size, surface = new CombinedSurface({ heightAt: (p) => high(p.wx, p.wz) }, index), hit = newHit();
    let solid = 0;
    for (let i = 0; i < 400; i += 1) {
      const a = i * 2.4, r = within * Math.sqrt(i / 400);
      surface.nearest(world(wx + Math.cos(a) * r, wz + Math.sin(a) * r), height + 0.3 * Math.sin(i), hit);
      if (hit.kind !== 'soil') solid += 1;
    }
    expect(store.made).toBe(made);
    expect(tiles.size).toBe(listed);
    expect(unfolds.mock.calls.length).toBe(unfolded);
    expect(solid).toBeGreaterThan(5);
    expect(index.isLaidOut(PLACES.forest, height, within)).toBe(true);
    unfolds.mockRestore();
  }, 60_000);
});
