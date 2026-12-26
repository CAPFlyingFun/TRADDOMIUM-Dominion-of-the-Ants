/**
 * The earthworm the game draws itself: its body, how it crawls, and that she stands on what is seen.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { CreatureState } from '../../src/engine/creatures/state';
import { newCreature } from '../../src/engine/creatures/state';
import { local, world, type WorldPoint } from '../../src/engine/world/coords';
import { setOrigin, toWorld } from '../../src/engine/world/origin';
import { SolidList } from '../../src/game/ground/solidBox';
import { CombinedSurface, solidDistance, type Solid } from '../../src/game/ground/surface';
import { Seats } from '../../src/game/insects/seats';
import { radiusAt, wormShapes } from '../../src/game/insects/worm/body';
import { Crawl } from '../../src/game/insects/worm/crawl';
import { skinDots } from '../../src/game/insects/worm/skin';
import { OVER, Underway } from '../../src/game/insects/worm/underway';
import { WormView } from '../../src/game/insects/worm/WormView';
import { WORM } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';

const START = world(120_000, -80_000);
const lumpy = (at: WorldPoint): number => 500 + 0.15 * Math.sin(at.wx * 2.1) * Math.cos(at.wz * 1.7) + at.wx * 0.02;
const at60 = 1 / 60;
/** Straight along x at so many cm a second, `depth` under the ground. */
const crawlOn = (crawl: Crawl, seconds: number, from: number, speed: number, groundAt: (at: WorldPoint) => number, depth: (s: number) => number = () => 0, each: (x: number, s: number) => void = () => undefined): number => {
  let x = from;
  for (let i = 0; i < seconds * 60; i += 1) {
    x += speed * at60;
    const at = world(START.wx + x, START.wz);
    crawl.step({ at, height: groundAt(at) - depth(i * at60), heading: Math.PI / 2, alarmed: false, here: true }, at60);
    each(x, i * at60);
  }
  return x;
};
const flat = (): number => 500;

describe('its body', () => {
  const { levels } = wormShapes();
  it('is closed, faces outward and hangs on two joints everywhere, in every shape', () => {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), out = new THREE.Vector3();
    for (const geometry of levels) {
      const { position, skinWeight } = geometry.attributes, index = geometry.index!, seen = geometry.drawRange.count;
      expect(seen).toBe(geometry.userData.shade.seen);
      expect(index.count).toBe(seen + geometry.userData.shade.count);
      for (let t = 0; t < index.count; t += 3) {
        [a, b, c].forEach((p, k) => p.fromBufferAttribute(position, index.getX(t + k)));
        out.copy(a).add(b).add(c).divideScalar(3).setZ(0);
        const normal = b.sub(a).cross(c.sub(a));
        if (normal.length() > 1e-9) expect(normal.dot(out)).toBeGreaterThan(-1e-9);
      }
      for (let i = 0; i < skinWeight.count; i += 37) expect(skinWeight.getX(i) + skinWeight.getY(i)).toBeCloseTo(1, 5);
    }
    // Well under a fly's 25,635, and each much lighter than the one before.
    const many = levels.map((g) => g.drawRange.count / 3);
    expect(many[0]).toBeLessThan(17_000);
    expect(many[1]).toBeLessThan(many[0] / 6);
    expect(many[2]).toBeLessThan(many[1] / 3);
  });

  it('is thickest behind its front and comes to an end at both', () => {
    expect(radiusAt(0)).toBe(0);
    expect(radiusAt(1)).toBeCloseTo(0, 6);
    expect(radiusAt(0.4)).toBe(WORM.thick);
    expect(radiusAt(0.03)).toBeLessThan(WORM.thick);
  });

  it('has a skin whose pictures go on without a seam', () => {
    const { side, colours, leans } = skinDots(128);
    for (const dots of [colours, leans]) {
      const step = (p: number, q: number): number => Math.abs(dots[p * 4] - dots[q * 4]) + Math.abs(dots[p * 4 + 1] - dots[q * 4 + 1]);
      let seam = 0, within = 0;
      for (let i = 0; i < side; i += 1) {
        // Round it, and along it: from one picture to the next there is a groove, as there is a quarter of the way down one.
        seam += step(i * side, i * side + side - 1) + step(i, (side - 1) * side + i);
        within += step(i * side + 40, i * side + 41) + step((side / 4) * side + i, (side / 4 - 1) * side + i);
      }
      expect(seam).toBeLessThan(within * 1.3);
    }
  });
});

describe('its crawl', () => {
  it('stands still where it is thick, and goes on where it is thin', () => {
    const crawl = new Crawl(1, 0.3, flat), was = new Float64Array(WORM.joints), sums = { thick: 0, thin: 0, thicks: 0, thins: 0 };
    let x = crawlOn(crawl, 6, 0, 1.5, flat);
    for (let k = 0; k < 300; k += 1) {
      was.set(crawl.x);
      x = crawlOn(crawl, at60, x, 1.5, flat);
      for (let i = 12; i < WORM.joints - 6; i += 1) {
        const speed = (crawl.x[i] - was[i]) / at60;
        if (crawl.swell[i] > 1.2) [sums.thick, sums.thicks] = [sums.thick + Math.abs(speed), sums.thicks + 1];
        if (crawl.swell[i] < 0.87) [sums.thin, sums.thins] = [sums.thin + speed, sums.thins + 1];
      }
    }
    expect(sums.thicks).toBeGreaterThan(500);
    // Its head makes 1.5 cm a second: the thick part next to nothing, the thin part twice that.
    expect(sums.thick / sums.thicks).toBeLessThan(0.15);
    expect(sums.thin / sums.thins).toBeGreaterThan(2.7);
  });

  it('is as long as it is, thick and thin, and lies on the way its head came', () => {
    const crawl = new Crawl(1.4, 0.8, lumpy);
    crawlOn(crawl, 20, 0, 2, lumpy);
    let long = 0;
    for (let i = 1; i < WORM.joints; i += 1) long += Math.hypot(crawl.x[i] - crawl.x[i - 1], crawl.z[i] - crawl.z[i - 1]);
    expect(long).toBeGreaterThan(WORM.long * 1.4 * 0.9);
    expect(long).toBeLessThan(WORM.long * 1.4 * 1.1);
    // The front feels its way about; the rest of it keeps to the way.
    for (let i = 12; i < WORM.joints; i += 1) expect(Math.abs(crawl.z[i] - START.wz)).toBeLessThan(1e-6);
  });

  it('lies on the ground, not in it, and hangs in no air', () => {
    const crawl = new Crawl(1, 0.1, lumpy);
    crawlOn(crawl, 12, 0, 1.5, lumpy, () => 0, (_x, s) => {
      if (s < 2) return;
      for (let i = 10; i < WORM.joints - 5; i += 1) {
        const under = crawl.y[i] - crawl.r[i] - lumpy(world(crawl.x[i], crawl.z[i]));
        expect(under).toBeGreaterThan(-0.14);
        expect(under).toBeLessThan(0.16);
      }
    });
  });

  it('goes down head first and is gone, and comes up head first', () => {
    const crawl = new Crawl(1, 0.5, flat), deep = (i: number): number => 500 - crawl.y[i];
    let x = crawlOn(crawl, 3, 0, 1.5, flat);
    expect(crawl.out).toBe(true);
    x = crawlOn(crawl, 4, x, 1.5, flat, (s) => Math.min(1.2, s * 1.5));
    expect(deep(4)).toBeGreaterThan(0.6);
    expect(deep(50)).toBeLessThan(0);
    x = crawlOn(crawl, 12, x, 1.5, flat, () => 1.2);
    expect(crawl.out).toBe(false);
    crawlOn(crawl, 4, x, 1.5, flat, (s) => Math.max(0, 1.2 - s * 1.5));
    expect(crawl.out).toBe(true);
    expect(deep(4)).toBeLessThan(0);
    expect(deep(50)).toBeGreaterThan(0.6);
  });

  it('draws its front back at a touch, at once, and dares out again slowly', () => {
    const crawl = new Crawl(1, 0.5, flat), x = crawlOn(crawl, 3, 0, 0, flat), at = world(START.wx + x, START.wz), was = crawl.x[0];
    const pass = (seconds: number, alarmed: boolean): void => { for (let i = 0; i < seconds * 60; i += 1) crawl.step({ at, height: 500, heading: Math.PI / 2, alarmed, here: true }, at60); };
    pass(0.2, true);
    expect(was - crawl.x[0]).toBeGreaterThan(WORM.pull * WORM.long * 0.7);
    pass(0.5, false);
    expect(was - crawl.x[0]).toBeGreaterThan(WORM.pull * WORM.long * 0.5);
    pass(12, false);
    expect(Math.abs(was - crawl.x[0])).toBeLessThan(0.4);
  });
});

describe('what lies in its way', () => {
  const NOWHERE = { heightAt: (): number => -1e9 };
  const pebble = (x: number, z: number, r: number, high = r): Solid => ({ shape: 'ellipsoid', kind: 'rock', x: START.wx + x, y: 500, z: START.wz + z, rx: r, ry: high, rz: r, up: v3(0, 1, 0), side: v3(1, 0, 0) });
  /** A dead leaf's corner, thin and standing up. */
  const shard = (x: number, z: number, high: number): Solid => ({ shape: 'capsule', kind: 'leaf', ax: START.wx + x, ay: 500, az: START.wz + z, bx: START.wx + x + 0.1, by: 500 + high, bz: START.wz + z, ra: 0.02, rb: 0.02 });
  const among = (things: readonly Solid[]): Underway => new Underway(new CombinedSurface(NOWHERE, { solidsNear: () => things }), flat);

  it('it crawls over when it is low, and nothing of it runs through the worm', () => {
    const things = [pebble(20, 0, 0.35), pebble(24, 0.25, 0.4, 0.3), shard(27, 0.1, 0.4), shard(29.5, -0.2, 0.3), pebble(33, -0.3, 0.45)], under = among(things), crawl = new Crawl(1, 0.4, flat, under.liftAt), way = v3();
    let highest = 0, worst = 0, looked = 0, where = '';
    crawlOn(crawl, 34, 0, 1.5, flat, () => 0, (_x, s) => {
      if (s < 3) return;
      for (let i = 9; i < WORM.joints - 2; i += 1) {
        highest = Math.max(highest, crawl.y[i] - crawl.r[i] - 500);
        for (const thing of things) {
          if (Math.abs(crawl.x[i] - ('ax' in thing ? thing.ax : thing.x)) > 1.5) continue;
          looked += 1;
          const into = crawl.r[i] - solidDistance(thing, crawl.x[i], crawl.y[i], crawl.z[i], way);
          if (into > worst) [worst, where] = [into, `joint ${i} at ${(crawl.x[i] - START.wx).toFixed(2)}, ${(crawl.y[i] - 500).toFixed(2)} high, ${crawl.r[i].toFixed(2)} thick, after ${s.toFixed(1)} s, ${thing.shape}`];
        }
      }
    });
    expect(looked).toBeGreaterThan(5000);
    // It hangs into what it lies on by a tenth of itself, and no more.
    expect(worst, where).toBeLessThan(0.07);
    expect(highest).toBeGreaterThan(0.25);
    expect(highest).toBeLessThan(WORM.thick * OVER);
  });

  it('is nothing to it when it is beside it or it goes under it', () => {
    const under = among([pebble(20, 0, 0.35)]);
    expect(under.liftAt(world(START.wx + 20, START.wz), WORM.thick)).toBeGreaterThan(0.3);
    expect(under.liftAt(world(START.wx + 20, START.wz + 1), WORM.thick)).toBe(0);
    const crawl = new Crawl(1, 0.4, flat, under.liftAt);
    crawlOn(crawl, 18, 0, 1.5, flat, () => 1.2, () => { expect(crawl.out).toBe(false); });
  });

  it('there is room over what is low, and none where something is higher', () => {
    const under = among([pebble(20, 0, 0.35), pebble(40, 0, 0.9), shard(60, 0, 3)]);
    const room = (x: number, z = 0): boolean => under.roomAt(world(START.wx + x, START.wz + z), WORM.thick * 1.2);
    expect([room(20), room(40), room(60), room(30), room(40, 1.6)]).toEqual([true, false, false, true, true]);
  });
});

describe('what is seen of it', () => {
  it('is what she stands on, all along it', () => {
    setOrigin(START);
    const view = new WormView(lumpy, () => 100);
    const c = { ...newCreature({ id: 'earthworm:0,0:0', species: 'earthworm', cellKey: '', at: START, height: 0, heading: 1.1, phase: 0.4 }), tier: 'full', lengthMm: 180, behaviour: 'surface' } as CreatureState;
    let at = START;
    for (let i = 0; i < 600; i += 1) {
      const heading = 1.1 + i * 0.003;
      at = world(at.wx + Math.sin(heading) * 0.03, at.wz + Math.cos(heading) * 0.03);
      view.update([{ ...c, at, heading, height: lumpy(at) }], START, 505, at60);
    }
    const list = new SolidList(), mesh = view.group.children[0] as THREE.SkinnedMesh, p = new THREE.Vector3(), way = v3();
    expect(mesh.visible).toBe(true);
    expect(view.harden(at, lumpy(at), 40, list)).toBeGreaterThan(25);
    let worst = 0, where = 0, sum = 0, n = 0;
    for (let i = 21 * 8; i < mesh.geometry.attributes.position.count - 21 * 6; i += 5) {
      mesh.getVertexPosition(i, p);
      const { wx, wz } = toWorld(local(p.x, p.z)), off = Math.abs(Math.min(...list.solids.map((s) => solidDistance(s, wx, p.y, wz, way))));
      if (off > worst) [worst, where] = [off, Math.floor(i / 21)];
      sum += off;
      n += 1;
    }
    // A groove is 0.02 cm deep on one so big. A hatchling is 0.25 cm long.
    expect(worst, `row ${where}`).toBeLessThan(0.05);
    expect(sum / n).toBeLessThan(0.012);
    view.dispose();
  });

  it('sinks into the ground when it is forgotten, and what it was drawn with is used again', () => {
    setOrigin(START);
    const view = new WormView(flat, () => 100), worm = (id: string): CreatureState => ({ ...newCreature({ id, species: 'earthworm', cellKey: '', at: START, height: 500, heading: 0, phase: 0.4 }), tier: 'near' }) as CreatureState;
    for (let i = 0; i < 90; i += 1) view.update([worm('a')], START, 505, at60);
    const { children } = view.group;
    expect(children.filter((m) => m.visible)).toHaveLength(1);
    view.update([], START, 505, at60);
    expect(children.filter((m) => m.visible)).toHaveLength(1);
    for (let i = 0; i < 90; i += 1) view.update([], START, 505, at60);
    expect(children.filter((m) => m.visible)).toHaveLength(0);
    for (let i = 0; i < 90; i += 1) view.update([worm('b')], START, 505, at60);
    expect(children).toHaveLength(1);
    expect(children[0].visible).toBe(true);
    view.dispose();
  });
});

describe('the one that is only shown to the chip', () => {
  it('is gone again with the next picture, however few worms there are (Joshua, 2026-12-25: a worm hung in the air)', () => {
    const view = new WormView(flat, () => 100), seen = (): number => view.group.children.filter((m) => m.visible).length;
    view.tryOn(START, 503);
    expect(seen()).toBe(1);
    view.update([], START, 503, at60);
    expect(seen()).toBe(0);
    view.dispose();
  });
});

describe('how a fly sits', () => {
  const fly = (more: Partial<CreatureState> = {}): CreatureState => ({ ...newCreature({ id: 'housefly:0,0:0', species: 'housefly', cellKey: '', at: START, height: 500, heading: 0, phase: 0 }), tier: 'full', behaviour: 'idle', lengthMm: 6.5, ...more }) as CreatureState;
  const settle = (seats: Seats, c: CreatureState): CreatureState => {
    let out = c;
    for (let i = 0; i < 30; i += 1) out = seats.sit(c, at60);
    return out;
  };
  it('leans as the ground does, with all six feet on it', () => {
    const slope = (at: WorldPoint): number => 500 + (at.wx - START.wx) * 0.3 - (at.wz - START.wz) * 0.2, seated = settle(new Seats(slope), fly());
    expect(seated.height).toBeCloseTo(500, 6);
    expect(seated.up.x / seated.up.y).toBeCloseTo(-0.3, 6);
    expect(seated.up.z / seated.up.y).toBeCloseTo(0.2, 6);
  });
  it('stands on a lump, not in it, and is left as it is in the air', () => {
    const lump = (at: WorldPoint): number => 500 + (at.wx > START.wx + 0.1 && at.wz > START.wz + 0.1 ? 0.12 : 0), seats = new Seats(lump), seated = settle(seats, fly());
    const foot = 0.65 * 0.41, ahead = 0.65 * 0.62, there = seated.height - (seated.up.x * foot + seated.up.z * ahead) / seated.up.y;
    expect(500.12 - there).toBeLessThan(0.03);
    const flying = fly({ behaviour: 'fly', height: 560 });
    expect(seats.sit(flying, at60)).toBe(flying);
  });
});
