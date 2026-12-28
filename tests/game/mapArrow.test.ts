// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import type { FamilyBatch } from '../../src/engine/world/objects/populate';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { newBody } from '../../src/game/ants/body';
import { ANT_KIND_IDS, type AntKindId } from '../../src/game/ants/kinds';
import { LOOKS, type LookId } from '../../src/game/ants/looks';
import { looseShelf } from '../../src/game/app/shelf';
import { plantShapes } from '../../src/game/ground/plantShapes';
import { PlantSolids } from '../../src/game/ground/plantSolids';
import { GroundShape } from '../../src/game/ground/shape';
import { CombinedSurface, newHit } from '../../src/game/ground/surface';
import { drawArrow, worn } from '../../src/game/map/arrows';
import type { Known } from '../../src/game/map/contract';
import { middleOf } from '../../src/game/map/plants';
import { HOME } from '../../src/game/nest/site';
import { MineBox } from '../../src/game/mine';
import { PLACES, testIsland } from './groundIsland';

describe('what she has her feet on', () => {
  let plants: PlantSolids, ground: (at: WorldPoint) => number;
  beforeAll(() => {
    const { habitatAt, baseHeight } = testIsland(), shape = new GroundShape(habitatAt);
    ground = ({ wx, wz }) => baseHeight(world(wx, wz)) + shape.rise(wx, wz);
    plants = new PlantSolids({ seed: WORLD_SEED, habitatAt, baseHeight, groundAt: (wx, wz) => ground(world(wx, wz)), shapes: plantShapes() });
  }, 60_000);
  /** Straight at a thing from outside, so high up, until her feet are on it. */
  const onto = (to: WorldPoint, up: number, from: number): { at: WorldPoint; height: number } => {
    const surface = new CombinedSurface({ heightAt: () => -1e9 }, { solidsNear: (at, h, reach) => {
      const out: never[] = [];
      plants.gather(at.wx - reach, h - reach, at.wz - reach, at.wx + reach, h + reach, at.wz + reach, out);
      return out;
    } }), hit = newHit(), height = ground(to) + up;
    let far = from;
    for (let i = 0; i < 2_000 && far > 0; i += 1) {
      if (surface.nearest(world(to.wx + far, to.wz), height, hit).distance < 0.05) break;
      far -= Math.max(0.02, Math.min(2, hit.distance * 0.7));
    }
    return { at: world(to.wx + far, to.wz), height };
  };
  it('is the tree whose bark she is on, and its middle is the middle of the trunk', () => {
    const [tree] = plants.standing(PLACES.forest, 3_000, 'tree'), { at, height } = onto(tree, 30, 150), on = plants.underfoot(at, height, 0.4);
    expect(at.wx - tree.wx).toBeGreaterThan(2);
    expect(on?.batch.family).toBe('tree');
    expect(middleOf(on?.batch as FamilyBatch, on?.i as number, at)).toEqual(tree);
    // A step off it she is on nothing.
    expect(plants.underfoot(world(at.wx + 2, at.wz), height, 0.4)).toBeNull();
  });
  it('is nothing where nothing grows', () => {
    expect(plants.underfoot(PLACES.forest, ground(PLACES.forest) + 5_000, 0.4)).toBeNull();
  });
});

it('the middle of a stick is the nearest place along it, and of a blade of grass somewhere on it, never past an end', () => {
  const batch = (family: string): FamilyBatch => ({ family, wx: [100], wz: [200], size: [40], spin: [0], lean: [Math.PI / 2], leanDir: [0] }) as unknown as FamilyBatch;
  expect(middleOf(batch('twig'), 0, world(110, 203))).toEqual(world(110, 200));
  expect(middleOf(batch('twig'), 0, world(500, 200))).toEqual(world(120, 200));
  expect(middleOf(batch('grass'), 0, world(90, 200))).toEqual(world(100, 200));
  expect(middleOf(batch('rock'), 0, world(110, 203))).toEqual(world(100, 200));
});

const setUp = async (kind: AntKindId = 'worker') => {
  const { Maps } = await import('../../src/game/map/Maps'), mine = new MineBox();
  let on: WorldPoint | null = null;
  const known = { versions: { island: 0, ground: 0, nests: 0 }, cells: { island: 10_000, ground: 20 }, region: () => true, island: () => true, ground: () => true, nest: () => ({ rooms: new Set(), tunnels: new Set(), mouths: new Set() }) } as Known;
  const maps = new Maps({
    land: { heightAt: () => 12, habitatAt: () => { throw new Error('nothing is painted here'); }, moundAt: () => 0, cleared: () => false, populationOf: () => null, changedNear: () => 0 },
    known, shelf: looseShelf(), base: '/', look: 'natural', on: () => on, below: () => null, home: () => 'n:0', design: () => 1, beacons: () => [], offers: () => [], has: () => true, neighbours: () => [], wishes: () => mine.now, noTravel: () => '',
  });
  const body = newBody(kind, HOME, 0);
  return { maps, body, onto: (at: WorldPoint | null) => { on = at; }, frames: (n: number) => { for (let i = 0; i < n; i += 1) maps.update({ body, looks: 0, aims: [], needs: { food: 1, water: 1 }, shown: true }, 1 / 60); } };
};

describe('her arrow', () => {
  const apart = (a: WorldPoint, b: WorldPoint): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);
  it('goes to the middle of what she is on and stays there while she walks round it, turning as she does', async () => {
    const { maps, body, onto, frames } = await setUp(), middle = world(HOME.wx + 20, HOME.wz);
    frames(5);
    expect(maps.her.shown).toEqual(body.at);
    onto(middle);
    frames(12);
    // On its way, not there with a jump.
    expect(apart(maps.her.shown, middle)).toBeGreaterThan(1);
    expect(apart(maps.her.shown, middle)).toBeLessThan(20);
    frames(60);
    expect(maps.her.shown).toEqual(middle);
    for (const angle of [0.3, 1.4, 2.9]) {
      body.at = world(middle.wx + Math.cos(angle) * 20, middle.wz + Math.sin(angle) * 20);
      Object.assign(body.forward, { x: Math.sin(angle), y: 0, z: -Math.cos(angle) });
      frames(60);
      expect(apart(maps.her.shown, middle)).toBeLessThan(0.1);
      expect(maps.her.facing).toBeCloseTo((angle * 180) / Math.PI, 3);
      expect(maps.her.at).toEqual(body.at);
    }
  });
  it('comes back to her once she is off it, but not for a single step beside it', async () => {
    const { maps, body, onto, frames } = await setUp(), middle = world(HOME.wx + 20, HOME.wz);
    onto(middle);
    frames(80);
    onto(null);
    frames(8);
    onto(middle);
    frames(12);
    expect(maps.her.shown).toEqual(middle);
    onto(null);
    frames(90);
    expect(maps.her.shown).toEqual(body.at);
  });
  it('is where she is at once after she has travelled', async () => {
    const { maps, body, onto, frames } = await setUp();
    onto(world(HOME.wx + 20, HOME.wz));
    frames(80);
    onto(null);
    body.at = world(HOME.wx + 900_000, HOME.wz);
    frames(1);
    expect(maps.her.shown).toEqual(body.at);
  });
});

describe('what her arrow looks like', () => {
  const sum = (colour: string): number => colour.match(/\d+/g)!.reduce((all, v) => all + Number(v), 0);

  it('is in her own colours, under what she wears, and pale while she is young', () => {
    expect(worn('#a8360c', 'natural', 0)).toBe('rgb(168, 54, 12)');
    const of = (look: LookId, pale = 0): number => sum(worn('#a8360c', look, pale));
    expect(of('copper')).toBeGreaterThan(of('natural'));
    expect(of('natural')).toBeGreaterThan(of('mahogany'));
    expect(of('mahogany')).toBeGreaterThan(of('dark'));
    for (const look of LOOKS.map((l) => l.id)) expect([0, 0.3, 0.72, 1].map((pale) => of(look, pale)), look).toEqual([0, 0.3, 0.72, 1].map((pale) => of(look, pale)).sort((a, b) => a - b));
  });

  it('is another one for each kind of ant, and only a Flyer’s has wings', () => {
    vi.stubGlobal('Path2D', class { moveTo() {} lineTo() {} quadraticCurveTo() {} bezierCurveTo() {} closePath() {} });
    const filled = (kind: AntKindId, aloft: boolean): string[] => {
      const all: string[] = [], ink: Record<string, unknown> = { fillStyle: '' }, put = (): void => void all.push(String(ink.fillStyle));
      drawArrow(new Proxy(ink, { get: (_, what) => (what === 'fill' || what === 'fillRect' ? put : what in ink ? ink[what as string] : () => {}) }) as unknown as CanvasRenderingContext2D, { kind, look: 'natural', pale: 0, aloft });
      return all;
    };
    const wings = (kind: AntKindId, aloft = false): number => filled(kind, aloft).filter((c) => c === '#f3f6ee').length;
    expect([wings('worker'), wings('soldier'), wings('flyer'), wings('flyer', true)]).toEqual([0, 0, 4, 4]);
    expect(new Set(ANT_KIND_IDS.map((kind) => filled(kind, false).join(' '))).size).toBe(3);
    vi.unstubAllGlobals();
  });

  it('is drawn anew when she has grown or has taken off, and not otherwise', async () => {
    const { maps, body, frames } = await setUp('flyer');
    frames(3);
    const { dressed } = maps;
    expect(maps.worn).toEqual({ kind: 'flyer', look: 'natural', pale: 0, aloft: false });
    frames(30);
    expect(maps.dressed).toBe(dressed);
    body.growth = 0;
    frames(30);
    expect([maps.worn.pale, maps.dressed]).toEqual([1, dressed + 1]);
    // Up on her wings. A hop is none of that.
    const up = await setUp('flyer');
    up.body.mode = 'air';
    up.frames(1);
    expect(up.maps.worn.aloft).toBe(true);
    const hops = await setUp('worker');
    hops.body.mode = 'air';
    hops.frames(1);
    expect(hops.maps.worn.aloft).toBe(false);
  });
});

