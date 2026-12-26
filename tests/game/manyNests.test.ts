/** Many nests on one island: which one she is at, what is the same round all of them, and that nobody is held up by any of it. */
import * as THREE from 'three';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { populateCell } from '../../src/engine/world/objects/populate';
import { OBJECT_FAMILIES } from '../../src/engine/world/objects/families';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { seededRandom } from '../../src/engine/net/seededRandom';
import { setOrigin, toLocal } from '../../src/engine/world/origin';
import { dewAt, DEW_APART } from '../../src/game/forage/dew';
import { foodOf, placeOf } from '../../src/game/forage/foods';
import { GroundDetail } from '../../src/game/ground/GroundDetail';
import { GroundLook } from '../../src/game/ground/look';
import { CombinedSurface, newHit } from '../../src/game/ground/surface';
import { SLEEP_SECONDS } from '../../src/game/life/needs';
import { nestAround, NESTS, nestNear, siteOf, type NestSite } from '../../src/game/nest/catalog';
import { HomeNest } from '../../src/game/nest/HomeNest';
import { queenPlace, roomOf, wakePlace } from '../../src/game/nest/plan';
import { birthSpot, cleared, CLEARED, planOf, SCHOOL_SITE, wakeSpot } from '../../src/game/nest/site';
import { schoolPlan } from '../../src/game/school/place';
import { Host } from '../../src/game/net/Host';
import { newWirePose, STEPS_PER_CM } from '../../src/game/net/pose';
import { PROTOCOL, writeClaim } from '../../src/game/net/protocol';
import { DEFAULT_SETTINGS, type WorldSettings } from '../../src/game/settings';
import { PLACES, testIsland, type TestIsland } from './groundIsland';
import { OUTSIDE } from './netRig';

// A handful round the first home, one of each design, and one in another region.
vi.mock('../../src/game/data/nests.json', () => ({
  default: {
    revision: 1,
    nests: [
      { name: 'n:0', region: 'kealia', wx: 2_551_077, wz: -914_732, seed: 1, faces: -0.35, design: null, landmark: null },
      { name: 'n:41', region: 'kealia', wx: 2_550_197, wz: -912_607, seed: 41, faces: 0.9, design: 2, landmark: null },
      { name: 'n:42', region: 'kealia', wx: 2_548_700, wz: -914_000, seed: 42, faces: 0.2, design: 3, landmark: null },
      { name: 'n:43', region: 'kealia', wx: 2_552_200, wz: -912_700, seed: 43, faces: 1.2, design: 1, landmark: null },
      { name: 'n:51', region: 'anini', wx: 918_000, wz: -1_863_000, seed: 51, faces: 2.4, design: 3, landmark: null },
    ],
  },
}));
// How they look is no matter here: something plain stands there for the queen and the larvae.
vi.mock('../../src/engine/assets/assets', () => ({
  loadModel: async (_: string, standIn: () => THREE.Object3D) => {
    const root = standIn();
    root.userData.isPlaceholder = true;
    return root;
  },
}));

const nest = (name: string): NestSite => siteOf(name)!;
const apart = (a: WorldPoint, b: WorldPoint): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);

let island: TestIsland;
beforeAll(() => { island = testIsland(); }, 60_000);

describe('the nearest nest', () => {
  it('is the same as by going through all of them, near and far, and across the edges of its squares', () => {
    const random = seededRandom(7);
    let found = 0;
    for (let i = 0; i < 6000; i += 1) {
      const by = NESTS[i % NESTS.length].at, wide = [60, 400, 5_000, 60_000][i % 4], p = world(by.wx + (random() - 0.5) * wide, by.wz + (random() - 0.5) * wide), within = [30, 41, 170, 4_500, 90_000, Infinity][i % 6];
      const best = NESTS.filter((n) => apart(n.at, p) < within).sort((a, b) => apart(a.at, p) - apart(b.at, p))[0] ?? null;
      expect(nestNear(p, within)?.name).toBe(best?.name);
      if (best !== null) found += 1;
    }
    expect(found).toBeGreaterThan(2000);
    expect(nestAround(0, 0, 4_500)).toBeNull();
  });
});

describe('what grows', () => {
  it('keeps off every nest at once, and is as it was everywhere else', () => {
    for (const { at } of [nest('n:0'), nest('n:41'), nest('n:51')]) {
      const id = { cx: Math.floor(at.wx / 1600), cz: Math.floor(at.wz / 1600) }, ask = { seed: WORLD_SEED, habitatAt: island.habitatAt, families: OBJECT_FAMILIES };
      const now = populateCell(id, { ...ask, cleared }), wild = populateCell(id, ask);
      let gone = 0;
      for (const family of OBJECT_FAMILIES) {
        const feet = (b: { count: number; wx: ArrayLike<number>; wz: ArrayLike<number> }): string[] => Array.from({ length: b.count }, (_, i) => `${b.wx[i]} ${b.wz[i]}`);
        const near = (foot: string): boolean => NESTS.some((n) => Math.hypot(Number(foot.split(' ')[0]) - n.at.wx, Number(foot.split(' ')[1]) - n.at.wz) < CLEARED);
        const left = feet(now.batches[family]), all = feet(wild.batches[family]);
        expect(left.some(near)).toBe(false);
        expect(left).toEqual(all.filter((f) => !near(f)));
        gone += all.length - left.length;
      }
      expect(gone, 'something would have grown there').toBeGreaterThan(0);
    }
  }, 60_000);
});

describe('dew', () => {
  const round = ({ at }: NestSite, within: number): string[] => {
    const out: string[] = [], x0 = Math.floor(at.wx / DEW_APART), z0 = Math.floor(at.wz / DEW_APART);
    for (let x = x0 - 4; x <= x0 + 4; x += 1) for (let z = z0 - 4; z <= z0 + 4; z += 1) {
      const d = dewAt(x, z);
      if (d !== null && apart(d.at, at) < within) out.push(`${x}.${z}`);
    }
    return out;
  };

  it('lies round the first home where it always did', () => {
    // From v3.0.44.
    expect(round(nest('n:0'), 170)).toEqual(('42515.-15246 42516.-15248 42516.-15247 42516.-15245 42516.-15244 42517.-15248 42517.-15247 42518.-15248 42518.-15247 42518.-15245 '
      + '42519.-15248 42519.-15247 42519.-15245 42519.-15244 42520.-15246').split(' '));
  });

  it('lies round every other nest as thickly, and never on a mound', () => {
    for (const n of NESTS) {
      expect(round(n, 170).length, n.name).toBeGreaterThan(7);
      expect(round(n, 120).length, n.name).toBeGreaterThanOrEqual(3);
      expect(round(n, 36)).toEqual([]);
    }
  });
});

// ---- The nest she is at --------------------------------------------------------------

/** One phone's ground and nest. */
class Phone {
  readonly scene = new THREE.Scene();
  readonly detail: GroundDetail;
  readonly surface: CombinedSurface;
  readonly home: HomeNest;
  /** Everything that was built, in turn, and how far off it was, cm. */
  readonly changes: { readonly to: string; readonly far: number }[] = [];
  settings: WorldSettings = OUTSIDE;
  /** The survey is so much higher than it will be, cm. */
  off = 0;
  at: WorldPoint;

  constructor(at: WorldPoint) {
    setOrigin(at);
    this.at = at;
    const baseHeight = (p: WorldPoint): number => island.baseHeight(p) + this.off;
    this.detail = new GroundDetail({ baseHeight, habitatAt: island.habitatAt, look: new GroundLook() });
    this.home = new HomeNest({ detail: this.detail, scene: this.scene, baseHeight, settings: this.settings, at });
    this.surface = new CombinedSurface(this.detail, this.detail);
  }

  /** One frame with her here. */
  frame(at: WorldPoint, dt = 1 / 30): void {
    this.at = at;
    const { lx, lz } = toLocal(at), height = this.detail.heightAt(at) + 1, was = this.home.nest;
    this.home.update(new THREE.Vector3(lx, height, lz), new THREE.Vector3(lx, height + 1, lz), this.settings, dt);
    if (this.home.nest !== was) this.changes.push({ to: this.home.site.name, far: apart(this.home.site.at, at) });
  }

  /** From here in a straight line, so many cm a second. */
  go(to: WorldPoint, speed: number): void {
    const { at } = this, frames = Math.ceil((apart(at, to) / speed) * 30);
    for (let i = 1; i <= frames; i += 1) this.frame(world(at.wx + ((to.wx - at.wx) * i) / frames, at.wz + ((to.wz - at.wz) * i) / frames));
  }

  /** The floor of the room at this spot. */
  floor(at: WorldPoint, floor: number): number {
    return this.surface.groundAt(at, this.home.nest.base + floor + 1.2);
  }

  dispose(): void {
    this.home.dispose();
    this.detail.dispose();
  }
}

/** A place on the way from one nest to another, 0 at the one, 1 at the other. */
const between = (a: string, b: string, share: number): WorldPoint => world(nest(a).at.wx + (nest(b).at.wx - nest(a).at.wx) * share, nest(a).at.wz + (nest(b).at.wz - nest(a).at.wz) * share);

describe('the nest she is at', () => {
  let phone: Phone, clock: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    // Every look at the clock is a twentieth of a millisecond on: about 6,000 steps to a nest, a third of a second in all.
    let t = 0;
    clock = vi.spyOn(performance, 'now').mockImplementation(() => (t += 0.05));
  });
  afterEach(async () => {
    clock.mockRestore();
    phone.dispose();
    // Digging leaves the machine no time for anything else, and the tests' own messages have to get through.
    await new Promise((done) => setTimeout(done, 5));
  });

  it('is the nearest, in time for whoever walks or flies there, and changes far from both', () => {
    phone = new Phone(between('n:0', 'n:41', 0.02));
    expect(phone.home.site.name).toBe('n:0');
    // On her wings, as fast as they carry her.
    phone.go(nest('n:41').at, 70);
    expect(phone.changes.map((c) => c.to)).toEqual(['n:41']);
    // They are 23 m from each other.
    expect(phone.changes[0].far).toBeGreaterThan(1050);
    phone.go(nest('n:42').at, 16);
    expect(phone.changes.map((c) => c.to)).toEqual(['n:41', 'n:42']);
    expect(phone.changes[1].far).toBeGreaterThan(900);
    expect(phone.home.nest.design).toBe(3);
  }, 60_000);

  it('is the tutorial anthill as long as she is in it, whatever lies nearer, and as soon as she is put out the nest she is put at', () => {
    const below = SCHOOL_SITE, queen = birthSpot(0, 1, below);
    phone = new Phone(queen);
    const { home } = phone, inside = (at: WorldPoint, floor: number): void => {
      const { lx, lz } = toLocal(at), height = home.nest.base + floor + 1;
      home.update(new THREE.Vector3(lx, height, lz), new THREE.Vector3(lx, height + 1, lz), phone.settings, 1 / 30);
    };
    expect(home.site.name).toBe('n:41');
    home.closed = below;
    home.settle(queen);
    expect([home.site.name, home.nest.plan.mouths.length, home.school !== null, home.water.length > 0]).toEqual([below.name, 0, true, true]);
    for (let i = 0; i < 60; i += 1) inside(queen, roomOf(home.nest.plan, 'queen').floor);
    // Nothing of the world outside is seen from in there, and nothing of it from the world.
    expect([home.site.name, home.inside, home.outside, home.school!.group.parent !== null]).toEqual([below.name, true, false, true]);
    // The camera keeps out of the root.
    const { top } = schoolPlan();
    expect(home.standing.solidsNear(world(below.at.wx + top.x, below.at.wz + top.z), home.nest.base + top.y, 1).length).toBeGreaterThan(0);
    home.closed = null;
    home.settle(nest('n:0').at);
    expect([home.site.name, home.school, home.water.length, home.standing.solidsNear(nest('n:0').at, home.nest.base - 10, 20).length]).toEqual(['n:0', null, 0, 0]);
    phone.frame(nest('n:0').at);
  }, 60_000);

  it('does not go to and fro when she stands on the line between two', () => {
    phone = new Phone(between('n:0', 'n:41', 0.3));
    phone.go(between('n:0', 'n:41', 0.6), 40);
    expect(phone.changes).toHaveLength(1);
    for (let i = 0; i < 20; i += 1) phone.go(between('n:0', 'n:41', i % 2 === 0 ? 0.48 : 0.52), 40);
    expect(phone.changes).toHaveLength(1);
    phone.go(between('n:0', 'n:41', 0.4), 40);
    expect(phone.changes.map((c) => c.to)).toEqual(['n:41', 'n:0']);
  }, 60_000);

  it('never holds a frame up on the way', () => {
    phone = new Phone(between('n:0', 'n:41', 0.1));
    let most = 0, busy = 0;
    const { at } = phone, to = nest('n:41').at, frames = Math.ceil((apart(at, to) / 70) * 30);
    for (let i = 1; i <= frames; i += 1) {
      const before = clock.mock.calls.length;
      phone.frame(world(at.wx + ((to.wx - at.wx) * i) / frames, at.wz + ((to.wz - at.wz) * i) / frames));
      const steps = clock.mock.calls.length - before;
      most = Math.max(most, steps);
      if (steps > 0) busy += 1;
    }
    expect(phone.changes).toHaveLength(1);
    // 3 ms of a frame at the most, and so more than a hundred frames.
    expect(most * 0.05).toBeLessThan(3.2);
    expect(busy).toBeGreaterThan(90);
  }, 60_000);

  it('is there before she is put down, wherever that is, with its queen, its store and its floor', () => {
    phone = new Phone(birthSpot(0, 1));
    const hit = newHit();
    let honey = phone.home.honey;
    for (const name of ['n:41', 'n:42', 'n:51']) {
      const site = nest(name), plan = planOf(site, 1), born = birthSpot(0, 1, site), woken = wakeSpot(0, 1, site);
      phone.home.settle(born);
      setOrigin(born);
      expect(phone.home.site.name).toBe(name);
      expect(phone.home.honey).not.toBe(honey);
      honey = phone.home.honey;
      expect(honey.length).toBeGreaterThan(1);
      for (const l of honey) expect(Math.hypot(l.at.wx - placeOf(name, 1)!.wx, l.at.wz - placeOf(name, 1)!.wz)).toBeLessThan(placeOf(name, 1)!.within);
      expect(foodOf(name)).toBe('store');
      for (const [spot, room] of [[born, queenPlace(plan)], [woken, wakePlace(plan, 0)]] as const) {
        const height = phone.floor(spot, room.floor);
        expect(Math.abs(phone.surface.nearest(spot, height, hit).distance)).toBeLessThan(0.02);
        expect(phone.home.hasIn({ at: spot, height: height + 0.1, up: { x: 0, y: 1, z: 0 } }), `${name}: under the ground, in the hollow`).toBe(true);
      }
      // The queen is right before the newborn.
      const { queen } = phone.home;
      expect(apart(queen.at, born)).toBeGreaterThan(1.4);
      expect(apart(queen.at, born)).toBeLessThan(2);
      expect(Math.abs(queen.height - phone.floor(born, queenPlace(plan).floor))).toBeLessThan(0.7);
    }
    // What is there already isn't dug again.
    const { nest: same } = phone.home;
    phone.home.settle(birthSpot(1, 1, nest('n:51')));
    expect(phone.home.nest).toBe(same);
  }, 60_000);

  it('far from all of them stays the last one, out of her way, and answers whatever is asked', () => {
    phone = new Phone(between('n:0', 'n:41', 0.1));
    const { nest: last } = phone.home, far = world(PLACES.grass.wx + 90_000, PLACES.grass.wz), pose = { at: far, height: island.baseHeight(far), up: { x: 0, y: 1, z: 0 }, forward: { x: 0, y: 0, z: 1 }, mode: 'surface' as const, speed: 0 };
    phone.home.settle(far);
    setOrigin(far);
    for (let i = 0; i < 40; i += 1) phone.frame(far);
    const { home } = phone;
    expect(home.nest).toBe(last);
    expect([home.outside, home.inside, home.deep]).toEqual([true, false, false]);
    expect(home.hasIn(pose)).toBe(false);
    expect(home.warn(pose, [pose])).toBe('');
    expect(home.queen.at.wx).toBeCloseTo(last.at.wx, -2);
    expect(home.parts).toHaveLength(3);
    expect(phone.surface.groundAt(far, pose.height + 1)).toBe(phone.detail.heightAt(far));
    // Somebody who begins out here has a nest to ask too.
    const other = new Phone(far);
    expect(other.home.site.name).toBe('n:51');
    other.dispose();
  }, 60_000);

  it('goes by the world’s design in the first home and by its own in the others', () => {
    phone = new Phone(birthSpot(0, 1));
    const three = { ...DEFAULT_SETTINGS, nestDesign: 3 };
    expect(phone.home.isOutdated(DEFAULT_SETTINGS)).toBe(false);
    expect(phone.home.isOutdated(three)).toBe(true);
    phone.home.build(three);
    expect(phone.home.nest.design).toBe(3);
    phone.settings = three;
    phone.home.settle(nest('n:41').at);
    expect([phone.home.nest.design, phone.home.isOutdated(three), phone.home.isOutdated(DEFAULT_SETTINGS)]).toEqual([2, false, false]);
  }, 60_000);

  it('is dug anew on the ground there is when a finer survey of it comes, near and from afar', () => {
    phone = new Phone(between('n:0', 'n:41', 0.02));
    phone.off = 1.7;
    phone.frame(phone.at);
    expect(phone.home.nest.base).toBeCloseTo(island.baseHeight(nest('n:0').at) + 1.7, 6);
    // It comes while the next one is being dug: that is begun again.
    phone.go(between('n:0', 'n:41', 0.42), 70);
    expect(phone.home.site.name).toBe('n:0');
    phone.off = 0;
    phone.go(between('n:0', 'n:41', 0.98), 70);
    expect(phone.home.site.name).toBe('n:41');
    expect(phone.home.nest.base).toBeCloseTo(island.baseHeight(nest('n:41').at), 6);
  }, 60_000);

  it('has the mound of every nest in the ground, dug or not, and only one has a way in', () => {
    phone = new Phone(birthSpot(0, 1));
    const { at } = nest('n:41'), spots = [[0, 0], [12, 5], [-20, 14], [29, 0], [31, 0]].map(([x, z]) => world(at.wx + x, at.wz + z)), before = spots.map((s) => phone.detail.heightAt(s));
    expect(before[0] - island.baseHeight(at)).toBeGreaterThan(11);
    phone.home.settle(at);
    expect(spots.map((s) => phone.detail.heightAt(s))).toEqual(before);
    const { at: mouth, out } = phone.home.nest.plan.mouths[0], under = world(at.wx + mouth.x - out.x * 2, at.wz + mouth.z - out.z * 2), from = phone.detail.heightAt(under);
    expect(from - phone.surface.groundAt(under, from - 1)).toBeGreaterThan(1);
    phone.home.settle(nest('n:0').at);
    expect(phone.surface.groundAt(under, from - 1)).toBe(from);
  }, 60_000);

  it('leaves nothing behind: the same meshes in the scene after many changes', () => {
    phone = new Phone(birthSpot(0, 1));
    const count = (): number => { let n = 0; phone.scene.traverse(() => { n += 1; }); return n; }, disposed: THREE.BufferGeometry[] = [], first = count();
    for (let i = 0; i < 2; i += 1) {
      const old: THREE.BufferGeometry[] = [];
      phone.home.view.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) old.push((o as THREE.Mesh).geometry); });
      for (const g of old) g.addEventListener('dispose', () => disposed.push(g));
      const coats = new Set(phone.home.view.walls.children.map((o) => (o as THREE.Mesh).material));
      phone.home.settle(nest(i % 2 === 0 ? 'n:41' : 'n:0').at);
      expect(old.every((g) => disposed.includes(g))).toBe(true);
      // Its shaders go with the last thing that wears them: they are handed on.
      for (const o of phone.home.view.walls.children) expect(coats.has((o as THREE.Mesh).material)).toBe(true);
    }
    expect(count()).toBe(first);
  }, 60_000);
});

describe('whose home it is', () => {
  it('is where she is born and where she wakes, though she dies beside another', () => {
    const host = new Host(0, { alone: true }), heard: Record<string, unknown>[] = [], link = host.connect({ send: (m) => { if (!(m instanceof Uint8Array)) heard.push(m as unknown as Record<string, unknown>); }, close: () => {} }, 0);
    let t = 0;
    const say = (m: unknown): void => host.receive(link, m, (t += 100)), told = (kind: string): WorldPoint => (heard.find((m) => m.kind === kind) as { at: WorldPoint }).at;
    say({ kind: 'hello', protocol: PROTOCOL, player: 'p-anna', name: 'Anna', ant: 'worker', settings: OUTSIDE, again: false, nest: 'n:41' });
    expect(apart(told('welcome'), birthSpot(0, 1, nest('n:41')))).toBeLessThan(0.01);
    // In a world of her own she is where she says: a few steps from the mouth of the next nest.
    const { at } = nest('n:42');
    say(writeClaim(0, t, { ...newWirePose(), x: (at.wx + 45) * STEPS_PER_CM, z: at.wz * STEPS_PER_CM, height: 300 * STEPS_PER_CM }));
    expect(host.save(t)?.people[0].pose?.x).toBe((at.wx + 45) * STEPS_PER_CM);
    say({ kind: 'try', what: { die: true } });
    for (let i = 0; i < SLEEP_SECONDS * 10 + 10; i += 1) {
      say({ kind: 'who' });
      host.step(t);
    }
    expect(host.save(t)?.people[0].life).toMatchObject({ home: 'n:41', health: 1 });
    expect(apart(told('wake'), wakeSpot(0, 1, nest('n:41')))).toBeLessThan(0.01);
  });
});
