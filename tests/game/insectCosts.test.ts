/**
 * MANY WORMS, FLIES AND APHIDS: nothing that takes long is done all at once, whoever can't be seen is moved now and then, and nobody can tell. Counted, not timed.
 */
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { newCreature, type CreatureState } from '../../src/engine/creatures/state';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import type { Habitat } from '../../src/engine/world/habitat';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { mulberry32 } from '../../src/engine/world/random';
import { setOrigin, toLocal } from '../../src/engine/world/origin';
import { CombinedSurface, newHit, type IsLaidOut, type Solid } from '../../src/game/ground/surface';
import { Insects } from '../../src/game/insects/Insects';
import { Crawl } from '../../src/game/insects/worm/crawl';
import { Underway } from '../../src/game/insects/worm/underway';
import { WormView } from '../../src/game/insects/worm/WormView';
import { WILD } from '../../src/game/insects/wild';
import { WORM } from '../../src/game/settings';
import { cross, normalize, v3 } from '../../src/game/vec';

const START = world(120_000, -80_000), GROUND = 500, DT = 1 / 60;
const flat = (): number => GROUND, NOWHERE = { heightAt: (): number => -1e9 };
const pebble = (x: number, z: number, r: number, high = r): Solid => ({ shape: 'ellipsoid', kind: 'rock', x: START.wx + x, y: GROUND, z: START.wz + z, rx: r, ry: high, rz: r, up: v3(0, 1, 0), side: v3(1, 0, 0) });

describe('questions about one small spot', () => {
  it('get the same answer from what comes near it as from everything there is', () => {
    const roll = mulberry32(5), by = (n: number): number => (roll() - 0.5) * n, solids: Solid[] = [];
    for (let i = 0; i < 260; i += 1) {
      const x = START.wx + by(9), y = GROUND + by(4), z = START.wz + by(9), up = normalize(v3(by(2), 1, by(2))), side = normalize(cross(v3(), up, v3(by(1), by(1), 1)));
      if (i % 3 === 0) solids.push({ shape: 'capsule', kind: 'wood', ax: x, ay: y, az: z, bx: x + by(3), by: y + by(1), bz: z + by(3), ra: 0.1 * roll(), rb: 0.05 });
      else if (i % 3 === 1) solids.push({ shape: 'ellipsoid', kind: 'rock', x, y, z, rx: 0.1 + 0.4 * roll(), ry: 0.1 + 0.2 * roll(), rz: 0.1 + 0.4 * roll(), up, side });
      else solids.push({ shape: 'slab', kind: 'leaf', x, y, z, hx: 0.6 * roll(), hy: 0.02, hz: 0.6 * roll(), up, side, round: 0.01 });
    }
    let picked = 0;
    const all = new CombinedSurface(NOWHERE, { solidsNear: () => solids }), a = newHit(), b = newHit(), within = 1.1, near = all.about(START, GROUND + 0.3, within);
    for (let i = 0; i < 2000; i += 1) {
      const dx = by(1.4), dy = by(1), dz = by(1.4), at = world(START.wx + dx, START.wz + dz), high = GROUND + 0.3 + dy, far = Math.hypot(dx, dy, dz);
      all.nearest(at, high, a);
      near.nearest(at, high, b);
      // What it leaves out is farther off than the ball reaches.
      if (far + a.distance < within) {
        expect(b.distance).toBeCloseTo(a.distance, 9);
        expect(Math.hypot(b.normal.x - a.normal.x, b.normal.y - a.normal.y, b.normal.z - a.normal.z)).toBeLessThan(1e-9);
        picked += 1;
      } else expect(b.distance).toBeGreaterThanOrEqual(a.distance - 1e-9);
    }
    expect(picked).toBeGreaterThan(500);
  });
});

describe('a worm where nobody has looked yet what lies there', () => {
  const things = [pebble(20, 0, 0.35), pebble(24, 0.25, 0.4, 0.3), pebble(40, 0, 0.9)];
  it('goes on if it can wait for the answer, and comes up only where there is room', () => {
    let ready = false;
    const under = new Underway(new CombinedSurface(NOWHERE, { solidsNear: () => things }), flat, () => ready), blocked = world(START.wx + 40, START.wz), low = world(START.wx + 20, START.wz), wide = WORM.thick * 1.2;
    expect(under.roomAt(blocked, wide, true)).toBe(true);
    expect(under.roomAt(blocked, wide)).toBe(false);
    expect(under.roomAt(low, wide)).toBe(true);
    expect(under.liftAt(low, WORM.thick)).toBeNaN();
    ready = true;
    expect(under.roomAt(blocked, wide, true)).toBe(false);
    expect(under.liftAt(low, WORM.thick)).toBeGreaterThan(0.3);
  });

  it('asks nothing as long as nobody sees it, and lies on everything soon after somebody does', () => {
    const under = new Underway(new CombinedSurface(NOWHERE, { solidsNear: () => things }), flat);
    let asked = 0;
    const lift = (at: WorldPoint, thick: number): number => { asked += 1; return under.liftAt(at, thick); }, [seen, unseen] = [0, 1].map(() => new Crawl(1, 0.4, flat, lift));
    const go = (crawl: Crawl, frames: number, blind: boolean, from: number, speed: number): number => {
      let x = from;
      for (let i = 0; i < frames; i += 1) {
        x += speed * DT;
        crawl.step({ at: world(START.wx + x, START.wz), height: GROUND, heading: Math.PI / 2, alarmed: false, here: true, blind }, DT);
      }
      return x;
    };
    const end = go(seen, 1600, false, 2, 1.2);
    expect(asked).toBeGreaterThan(100);
    asked = 0;
    go(unseen, 1600, true, 2, 1.2);
    expect(asked).toBe(0);
    const lifted = (c: Crawl): number => Math.max(...Array.from(c.y, (y, i) => y - c.r[i])) - GROUND;
    expect(lifted(seen)).toBeGreaterThan(0.2);
    expect(lifted(unseen)).toBeLessThan(lifted(seen) - 0.15);
    // Half a second, and no more than a few places in any frame of it.
    let most = 0;
    for (let i = 0; i < 30; i += 1) {
      asked = 0;
      go(unseen, 1, false, end, 0);
      go(seen, 1, false, end, 0);
      most = Math.max(most, asked);
    }
    expect(most).toBeLessThan(8);
    for (let i = 0; i < WORM.joints; i += 1) expect(Math.abs(unseen.y[i] - seen.y[i])).toBeLessThan(0.05);
  });
});

describe('a worm far from the eye', () => {
  const state = (at: WorldPoint): CreatureState => ({ ...newCreature({ id: 'earthworm:0,0:0', species: 'earthworm', cellKey: '', at, height: GROUND, heading: Math.PI / 2, phase: 0.4 }), tier: 'full', lengthMm: 150, behaviour: 'surface' }) as CreatureState;
  const headOf = (view: WormView): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition((view.group.children[0] as THREE.SkinnedMesh).skeleton.bones[0].matrixWorld);

  it('is moved now and then, more often when it is seen, and is never far behind', () => {
    setOrigin(START);
    let isSeen = false, steps = 0;
    const view = new WormView(flat, (long, far) => (740 * long) / far, () => 0, () => isSeen), step = Crawl.prototype.step;
    Crawl.prototype.step = function (...a) { steps += 1; step.apply(this, a); };
    try {
      const goes = (from: number, far: number): number => {
        steps = 0;
        for (let i = 0; i < 240; i += 1) {
          const x = from + i * 0.5 * DT;
          view.update([state(world(START.wx + x, START.wz + far))], START, GROUND + 3, DT);
          // As it squeezes its front lies up to a centimetre behind the place it is at.
          expect(Math.abs((view.jointsOf('earthworm:0,0:0')?.x[0] ?? 0) - START.wx - x)).toBeLessThan(1.2);
        }
        return steps;
      };
      expect(goes(0, 200)).toBeLessThan(35);
      isSeen = true;
      const far = goes(2, 200), near = goes(4, 50);
      expect(far).toBeGreaterThan(50);
      expect(far).toBeLessThan(130);
      expect(near).toBe(240);
      isSeen = false;
      // Right beside the eye it goes on behind her back as well.
      expect(goes(6, 20)).toBe(240);
    } finally {
      Crawl.prototype.step = step;
      view.dispose();
    }
  });

  it('stays where it is when everything is drawn from somewhere else', () => {
    setOrigin(START);
    const view = new WormView(flat, (long, far) => (740 * long) / far, () => 0), at = world(START.wx + 3, START.wz + 250);
    for (let i = 0; i < 60; i += 1) view.update([state(at)], START, GROUND + 3, DT);
    const was = headOf(view), from = toLocal(at);
    for (const origin of [world(START.wx + 4096, START.wz), world(START.wx + 4096, START.wz - 5120), START]) {
      setOrigin(origin);
      view.update([state(at)], START, GROUND + 3, DT);
      const now = headOf(view), { lx, lz } = toLocal(at);
      expect(now.x - lx).toBeCloseTo(was.x - from.lx, 1);
      expect(now.z - lz).toBeCloseTo(was.z - from.lz, 1);
    }
    view.dispose();
  });
});

describe('all of them together', () => {
  const made: Insects[] = [];
  afterEach(() => made.splice(0).forEach((i) => i.dispose()));

  it('have no more than a few pieces of new ground made in one frame, and what lies round the worms first', async () => {
    setOrigin(START);
    const pieces = new Map<string, number>(), key = ({ wx, wz }: WorldPoint): string => `${Math.floor(wx / 8)},${Math.floor(wz / 8)}`;
    let now = 0;
    const isLaidOut: IsLaidOut = (at, _height, within, makes = false) => {
      for (const [dx, dz] of within > 0 ? [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] : [[0, 0]]) {
        const k = key(world(at.wx + dx * within, at.wz + dz * within)), left = pieces.get(k) ?? 6;
        if (left === 0) continue;
        if (makes) {
          pieces.set(k, left - 1);
          now += 1;
        }
        return false;
      }
      return true;
    };
    const roomy = (s: (typeof WILD)['earthworm']): (typeof WILD)['earthworm'] => ({ ...s, population: { ...s.population, caps: Object.fromEntries(Object.keys(s.population.caps).map((r) => [r, 100])) as typeof s.population.caps } });
    const ground = new CombinedSurface({ heightAt: flat }, { solidsNear: () => [] }), insects = new Insects({
      seed: WORLD_SEED, rung: 'medium', loadModel: async (_path, standIn) => Object.assign(standIn(), { userData: { isPlaceholder: true } }), groundAt: flat, normalAt: () => ({ nx: 0, ny: 1, nz: 0 }), habitatAt: () => ({ kind: 'forest', lake: 0, channel: false, slopeDegrees: 2 }) as unknown as Habitat,
      plantsOf: () => [], weather: () => ({ rainMmHr: 0, windX: 0, windZ: 0, night: false }), still: ground, lying: new CombinedSurface(NOWHERE, { solidsNear: () => [] }), nest: () => ({ at: world(0, 0), radius: 30 }), dotsAt: () => 100, bump: () => undefined, isLaidOut, only: [roomy(WILD.earthworm), roomy(WILD.housefly)],
    });
    made.push(insects);
    await insects.ready();
    const worms: CreatureState[] = [];
    for (let i = 0; i < 24; i += 1) {
      const at = world(START.wx + 120 * Math.cos(i * 2.4) * Math.sqrt(i / 6), START.wz + 120 * Math.sin(i * 2.4) * Math.sqrt(i / 6)), species = i % 2 === 0 ? 'earthworm' : 'housefly', one = insects.puts({ id: `t:${species}:${i}`, species, cellKey: '', at, height: GROUND, heading: i, phase: (i * 0.618) % 1, lengthMm: species === 'earthworm' ? 150 : 7, behaviour: species === 'earthworm' ? 'surface' : 'idle', hunger: 0.1, fatigue: 0.1 });
      if (species === 'earthworm') {
        one.behaviourUntilS = 600;
        worms.push(one);
      }
    }
    let most = 0;
    for (let i = 0; i < 1500; i += 1) {
      now = 0;
      insects.update({ passers: [{ at: START, height: GROUND, speed: 0, length: 0.45 }], eye: START, eyeHeight: GROUND + 3, dt: DT });
      most = Math.max(most, now);
    }
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThan(4);
    // They are out there still, and know what is about them.
    expect(worms.filter((w) => w.behaviour === 'surface').length).toBeGreaterThan(8);
    expect(worms.filter((w) => w.tier !== 'far').every((w) => pieces.get(key(w.at)) === 0)).toBe(true);
  }, 60_000);
});
