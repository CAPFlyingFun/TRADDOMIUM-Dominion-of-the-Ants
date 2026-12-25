import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { speciesProblems, type WildCreatureId } from '../../src/engine/creatures/species';
import type { CreatureState } from '../../src/engine/creatures/state';
import { distance, world, type WorldPoint } from '../../src/engine/world/coords';
import type { Habitat } from '../../src/engine/world/habitat';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { setOrigin } from '../../src/engine/world/origin';
import { SolidIndex } from '../../src/game/ground/SolidIndex';
import { CombinedSurface, newHit, solidDistance, type Solid } from '../../src/game/ground/surface';
import { SolidList } from '../../src/game/ground/solidBox';
import type { ThingStore } from '../../src/game/ground/thingStore';
import { layChain, ringsOf } from '../../src/game/insects/chainShape';
import { Insects, type InsectsOptions } from '../../src/game/insects/Insects';
import { awayFromNest, disturbanceOf, onNest, WILD, WILD_IDS } from '../../src/game/insects/wild';
import { v3 } from '../../src/game/vec';

const NEST = { at: world(120_000, -80_000), radius: 30 };
const BESIDE = world(NEST.at.wx + 60, NEST.at.wz);
const GROUND = 500;
const meadow = { kind: 'shrubland', lake: 0, channel: false, slopeDegrees: 4 } as unknown as Habitat;
const NOTHING: Solid[] = [];

const made: Insects[] = [];
afterEach(() => made.splice(0).forEach((i) => i.dispose()));

const live = async (more: Partial<InsectsOptions> = {}): Promise<{ insects: Insects; bumped: (SolidList | null)[] }> => {
  setOrigin(BESIDE);
  const bumped: (SolidList | null)[] = [];
  const insects = new Insects({
    seed: WORLD_SEED, rung: 'medium', loadModel: async (_path, standIn) => Object.assign(standIn(), { userData: { isPlaceholder: true } }),
    groundAt: () => GROUND, normalAt: () => ({ nx: 0, ny: 1, nz: 0 }), habitatAt: () => meadow, plantsOf: () => [], weather: () => ({ rainMmHr: 0, windX: 0, windZ: 0, night: false }),
    still: new CombinedSurface({ heightAt: () => GROUND }, { solidsNear: () => NOTHING }), nest: () => NEST, dotsAt: () => 100, bump: (solids) => bumped.push(solids), ...more,
  });
  await insects.ready();
  made.push(insects);
  return { insects, bumped };
};
const her = (at: WorldPoint, speed = 0) => ({ at, height: GROUND, length: 0.25, speed });
const pass = (insects: Insects, seconds: number, at = BESIDE, speed = 0): void => {
  for (let i = 0; i < seconds * 30; i += 1) insects.update({ passers: [her(at, speed)], eye: at, eyeHeight: GROUND + 2, dt: 1 / 30 });
};
const of = (insects: Insects, species: WildCreatureId): CreatureState[] => insects.about.filter((c) => c.species === species);

/** A fly that has just sat down, and for a while. */
const sitting = (insects: Insects): CreatureState => {
  for (let i = 0; i < 4000; i += 1) {
    pass(insects, 0.1);
    const fly = of(insects, 'housefly').find((c) => c.behaviour === 'idle' && c.behaviourUntilS > 5 && c.behaviourS < 2 && distance(c.at, BESIDE) < 390);
    if (fly !== undefined) return fly;
  }
  throw new Error('no fly sat down');
};

describe('the wild ones as they are set', () => {
  it('are whole and sound', () => {
    for (const id of WILD_IDS) expect(speciesProblems(WILD[id])).toEqual([]);
  });

  it('keep their real sizes and paces', () => {
    expect(WILD.housefly.lengthMm).toBe(6.5);
    expect(WILD.aphid.lengthMm).toBeLessThan(2);
    expect(WILD.earthworm.pace.wanderMmS).toBe(15);
  });

  it('see an ant that comes on fast from farther off', () => {
    const slow = disturbanceOf(her(BESIDE)), fast = disturbanceOf(her(BESIDE, 15));
    expect(fast.radius).toBeCloseTo(slow.radius * 2, 9);
    expect(slow.radius).toBeCloseTo(0.125, 9);
  });

  it('are turned back from the nest', () => {
    const near = world(NEST.at.wx + 20, NEST.at.wz + 5);
    expect(onNest(NEST, near)).toBe(true);
    expect(onNest(NEST, awayFromNest(NEST, near))).toBe(false);
    expect(onNest(NEST, awayFromNest(NEST, NEST.at))).toBe(false);
  });
});

describe('the wild ones round her', () => {
  it('are a few of each, within reach, and the same on every phone', async () => {
    const [a, b] = [await live(), await live()];
    pass(a.insects, 0.1);
    pass(b.insects, 0.1);
    const flies = of(a.insects, 'housefly'), worms = of(a.insects, 'earthworm');
    expect(flies).toHaveLength(5);
    expect(worms).toHaveLength(3);
    expect(Math.min(...worms.map((c) => distance(c.at, BESIDE)))).toBeLessThan(200);
    expect(a.insects.about.map((c) => c.id)).toEqual(b.insects.about.map((c) => c.id));
  });

  it('never live or go on the mound, and time stands still for them while nobody sees them', async () => {
    const { insects } = await live();
    for (let i = 0; i < 60; i += 1) {
      pass(insects, 1);
      for (const c of insects.about) if (c.behaviour !== 'fly' && c.behaviour !== 'land' && c.behaviour !== 'hover') expect(onNest({ ...NEST, radius: NEST.radius - 3 }, c.at)).toBe(false);
    }
    insects.rest();
    expect(insects.group.visible).toBe(false);
    pass(insects, 0.1);
    expect(insects.group.visible).toBe(true);
  }, 60_000);

  it('come up now and then by day, and a fly lets her come close but not fast', async () => {
    const { insects } = await live();
    let up = false;
    for (let i = 0; i < 180 && !up; i += 1) {
      pass(insects, 1);
      up = of(insects, 'earthworm').some((c) => c.height > GROUND - 0.1);
    }
    expect(up).toBe(true);
    const calm = sitting(insects);
    pass(insects, 1, world(calm.at.wx + 1.1, calm.at.wz));
    expect(calm.alarm).toBe(0);
    pass(insects, 0.5, world(calm.at.wx + 1.1, calm.at.wz), 40);
    expect(calm.alarm).toBeGreaterThan(0);
  }, 60_000);
});

describe('a fly', () => {
  it('sits down on top of what lies there', async () => {
    const stone: Solid[] = [{ shape: 'ellipsoid', kind: 'rock', x: 0, y: GROUND, z: 0, rx: 4000, ry: 1.5, rz: 4000, up: v3(0, 1, 0), side: v3(1, 0, 0) }].map((s) => ({ ...s, x: BESIDE.wx, z: BESIDE.wz }) as Solid);
    const { insects } = await live({ still: new CombinedSurface({ heightAt: () => GROUND }, { solidsNear: () => stone }) });
    expect(sitting(insects).height).toBeCloseTo(GROUND + 1.5, 1);
  }, 60_000);
});

describe('what she bumps into', () => {
  it('is a worm as thick as it is drawn, joint by joint', async () => {
    // No pictures here, only the shape.
    vi.stubGlobal('self', globalThis);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const file = readFileSync(`public/${WILD.earthworm.model.path}`), loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const { scene } = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, '');
    const names = WILD.earthworm.model.chain!, rings = ringsOf(scene, names)!;
    expect(rings).toHaveLength(17);
    const bones = names.map((n) => scene.getObjectByName(n)!), list = new SolidList();
    // Bent, turned and somewhere else: the bars go with it.
    scene.position.set(7, 2, -3);
    scene.rotation.set(0.1, 1.2, 0);
    bones[8].rotation.z += 0.4;
    layChain(bones, rings, (x, z) => ({ wx: x, wz: z }), list);
    expect(list.solids).toHaveLength(16);
    scene.updateMatrixWorld(true);
    let mesh!: THREE.SkinnedMesh;
    scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh; });
    mesh.skeleton.update();
    const p = new THREE.Vector3(), off: number[] = [], thick = list.solids.map((s) => (s.shape === 'capsule' ? s.ra : 0)).sort((a, b) => a - b)[8];
    for (let i = 0; i < mesh.geometry.attributes.position.count; i += 9) {
      mesh.localToWorld(mesh.getVertexPosition(i, p));
      off.push(Math.min(...list.solids.map((s) => solidDistance(s, p.x, p.y, p.z, v3()))) / thick);
    }
    off.sort((a, b) => a - b);
    // Nearly all of its skin is within a quarter of its thickness of what she stands on.
    expect(off[Math.floor(off.length * 0.05)]).toBeGreaterThan(-0.3);
    expect(off[Math.floor(off.length * 0.95)]).toBeLessThan(0.3);
  });

  it('is asked for afresh every time, and nothing for whoever goes by what stands still', () => {
    const index = new SolidIndex({ gather: () => undefined, gatherNatural: () => undefined } as unknown as ThingStore, null), at = world(10, 10), ground = { heightAt: () => 0 };
    const surface = new CombinedSurface(ground, index), still = new CombinedSurface(ground, { solidsNear: (p, h, r) => index.stillNear(p, h, r) });
    const ball = (x: number): SolidList => {
      const list = new SolidList();
      list.add({ shape: 'capsule', kind: 'plant', ax: x, ay: 0, az: 10, bx: x + 0.01, by: 0, bz: 10, ra: 0.5, rb: 0.5 });
      return list;
    };
    index.moving = ball(10);
    expect(surface.nearest(at, 0.6, newHit()).distance).toBeCloseTo(0.1, 6);
    index.moving = ball(10.3);
    expect(surface.nearest(at, 0.6, newHit()).distance).toBeCloseTo(Math.hypot(0.3, 0.6) - 0.5, 2);
    expect(still.nearest(at, 0.6, newHit()).distance).toBeCloseTo(0.6, 6);
    index.moving = null;
    expect(surface.nearest(at, 0.6, newHit()).distance).toBeCloseTo(0.6, 6);
  });

  it('is a fly that sits, near her only, and nothing once nobody sees them', async () => {
    const { insects, bumped } = await live(), fly = sitting(insects), { wx, wz } = fly.at;
    const there = (): boolean => bumped.at(-1)?.solids.some((s) => s.shape === 'ellipsoid' && Math.abs(s.x - wx) < 0.1 && Math.abs(s.z - wz) < 0.1) ?? false;
    pass(insects, 0.1, world(wx + 2, wz));
    expect(there()).toBe(true);
    pass(insects, 0.1, world(wx + 2, wz + 100));
    expect(there()).toBe(false);
    pass(insects, 0.1, world(wx + 2, wz));
    insects.rest();
    expect(bumped.at(-1)).toBeNull();
  }, 60_000);
});
