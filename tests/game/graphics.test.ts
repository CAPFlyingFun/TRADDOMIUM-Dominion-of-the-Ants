// @vitest-environment jsdom
/**
 * The graphics settings: what a preset is, what changes with them and, more to
 * the point, what never does: anything an ant can climb or hide behind.
 */
import * as THREE from 'three';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { objectRadius } from '../../src/engine/assets/detailQuality';
import { WorldObjects } from '../../src/engine/flora/WorldObjects';
import { setOrigin, toLocal } from '../../src/engine/world/origin';
import { CLOSE_BY } from '../../src/engine/world/objects/closeBy';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { FrameLimit } from '../../src/game/app/frameLimit';
import { GroundLook } from '../../src/game/ground/look';
import { GroundDetail } from '../../src/game/ground/GroundDetail';
import { isLoose } from '../../src/game/ground/thingStore';
import { AT_EXTRA, AT_LOOK, BALL, STRIDE } from '../../src/game/ground/things';
import { LEVELS, presetOf, PRESETS, REFLECTION_WORDS, REFLECTIONS, SHADOWS, waterWords, type Level } from '../../src/game/graphics';
import { CANDIDATES, MineBox, MY_DEFAULTS, readMine } from '../../src/game/mine';
import { HoldFps } from '../../src/game/scene/holdFps';
import { parseSettings, settingsText } from '../../src/game/settingsFile';
import { PLACES, testIsland, type TestIsland } from './groundIsland';

describe('a preset', () => {
  it('is several settings at once, and any one of them set otherwise makes it her own', () => {
    for (const { id } of LEVELS) expect(presetOf({ ...MY_DEFAULTS, ...PRESETS[id] })).toBe(id);
    expect(presetOf(MY_DEFAULTS)).toBe('medium');
    expect(presetOf({ ...PRESETS.high, textures: 'medium' })).toBe('custom');
    // How sharp and how fast go by the screen, not by the preset.
    expect(presetOf({ ...MY_DEFAULTS, sharpness: '3x', maxFps: '30', fov: 80 } as typeof MY_DEFAULTS)).toBe('medium');
  });

  it('gets no lighter going up', () => {
    const maps = (level: Level | 'off'): number => (SHADOWS[level].island?.mapSize ?? 0) + (SHADOWS[level].near?.map ?? 0);
    expect([maps('off'), maps('low'), maps('medium'), maps('high')]).toEqual([0, 512, 1536, 2560]);
    expect(LEVELS.map((l) => waterWords(l.id))).toEqual([
      'Waves to 6.3 m, ripples to 5 m, foam along the shore to 2.5 m and on open water to 5 m.',
      'Waves to 12.5 m, ripples to 10 m, foam along the shore to 5 m and on open water to 10 m.',
      'Waves to 30 m, ripples to 10 m, foam along the shore to 5 m and on open water to 10 m.',
    ]);
  });
});

describe('what was chosen before there were these settings', () => {
  afterEach(() => localStorage.clear());

  it('is taken over from the start screen once, with everything else left as it was', () => {
    localStorage.setItem('dominion.menu', JSON.stringify({ name: 'Joshua', kind: 'flyer', quality: 'high', room: '' }));
    localStorage.setItem('dominion.mine', JSON.stringify({ sharpness: '2x', fov: 70 }));
    const box = new MineBox();
    expect(box.now).toMatchObject({ shadows: 'high', foliage: 'high', view: 'high', water: 'high', textures: 'medium', depth: true, sharpness: '2x', fov: 70 });
    expect(JSON.parse(localStorage.getItem('dominion.menu') ?? '')).toEqual({ name: 'Joshua', kind: 'flyer', room: '' });
    box.change({ shadows: 'low' });
    expect(new MineBox().now).toMatchObject({ shadows: 'low', foliage: 'high', fov: 70 });
  });

  it('one that is only being tried changes the graphics and nothing else, and what she had can be put back', () => {
    localStorage.clear();
    const box = new MineBox();
    box.change({ foliage: 'high', myAnt: 'high', sharpness: '2x', fov: 75, tilt: 'flight', buttons: 'each' });
    const had = box.now, [{ label, set }] = CANDIDATES;
    expect(label).toBe('Balanced Mobile');
    // All of it is something the game knows.
    expect(readMine(set)).toMatchObject(set);
    box.keepTried(set, box.now);
    expect(box.now).toEqual({ ...had, ...set });
    expect([presetOf(box.now), box.now.fov, box.now.buttons]).toEqual(['custom', 75, 'each']);
    box.putBack();
    expect(box.now).toEqual(had);
    expect(MY_DEFAULTS).toMatchObject(PRESETS.medium);
  });

  it('and rubbish is left out', () => {
    expect(readMine({ shadows: 'huge', foliage: 3, view: 'off', water: 'high', maxFps: '30', leastSharp: 9, myAnt: 'giant', otherAnts: 'low' })).toMatchObject({ myAnt: 'full', otherAnts: 'low', shadows: 'medium', foliage: 'medium', view: 'medium', water: 'high', maxFps: '30', leastSharp: 2.5 });
  });
});

describe('what the sea mirrors', () => {
  it('is a setting by itself: Off, Sky, or Sky and land, and no part of a preset', () => {
    expect(REFLECTIONS.map((r) => [r.id, r.label])).toEqual([['off', 'Off'], ['sky', 'Sky'], ['land', 'Sky and land']]);
    for (const { id } of REFLECTIONS) expect(REFLECTION_WORDS[id].length).toBeGreaterThan(20);
    for (const { id } of LEVELS) expect('reflections' in PRESETS[id]).toBe(false);
    for (const { id } of REFLECTIONS) expect(presetOf({ ...MY_DEFAULTS, reflections: id } as typeof MY_DEFAULTS)).toBe('medium');
    // The sky costs next to nothing and everybody has it; the land is the island drawn again, and is for her to turn on.
    expect(MY_DEFAULTS.reflections).toBe('sky');
  });

  it('is read like the others, and settings kept before there was a mirror load as they were', () => {
    expect([readMine({ reflections: 'land' }).reflections, readMine({ reflections: 'off' }).reflections]).toEqual(['land', 'off']);
    for (const rubbish of ['mirror', 3, null, true, ['land']]) expect(readMine({ reflections: rubbish }).reflections).toBe('sky');
    // What a phone kept at v3.0.90: only what she had changed.
    const kept = { pace: 'march', shadows: 'low', foliage: 'low', view: 'medium', water: 'high', textures: 'low', depth: false, sharpness: '1.5x', maxFps: '30', fov: 72, myAnt: 'high' };
    localStorage.clear();
    localStorage.setItem('dominion.mine', JSON.stringify(kept));
    const box = new MineBox();
    expect(box.now).toMatchObject({ ...kept, reflections: 'sky' });
    expect(box.now).toEqual({ ...readMine(kept), reflections: 'sky' });
    // And one of hers that she wrote out then comes in the same way.
    const file = JSON.stringify({ dominionSettings: 1, game: '3.0.90', ...kept });
    expect(parseSettings(file, MY_DEFAULTS)).toEqual({ ...readMine({ ...kept, pace: MY_DEFAULTS.pace }), reflections: 'sky' });
    // Once chosen it is kept, and goes out and comes in with the rest.
    box.change({ reflections: 'land' });
    expect(JSON.parse(localStorage.getItem('dominion.mine') ?? '{}')).toMatchObject({ reflections: 'land', water: 'high' });
    expect(new MineBox().now.reflections).toBe('land');
    expect(parseSettings(settingsText(box.now, '3.0.91'), MY_DEFAULTS)?.reflections).toBe('land');
    // A preset leaves it alone.
    box.change(PRESETS.low);
    expect([presetOf(box.now), box.now.reflections]).toEqual(['low', 'land']);
    localStorage.clear();
  });
});

describe('the most frames a second', () => {
  const shown = (beat: number, limit: number | null, wobble = 0): number => {
    const l = new FrameLimit();
    let n = 0;
    for (let i = 0; i * beat < 10_000; i += 1) if (l.take(1000 + i * beat + (i % 2 === 0 ? wobble : -wobble), limit)) n += 1;
    return n / 10;
  };
  it('are kept on any screen, by letting beats go by', () => {
    expect(shown(1000 / 60, 30)).toBeCloseTo(30, 0);
    expect(shown(1000 / 60, 30, 1)).toBeCloseTo(30, 0);
    expect(shown(1000 / 60, 60, 1)).toBeCloseTo(60, 0);
    expect(shown(1000 / 120, 60)).toBeCloseTo(60, 0);
    expect(shown(1000 / 120, 30)).toBeCloseTo(30, 0);
    expect(shown(1000 / 60, null)).toBeCloseTo(60, 0);
  });
  it('come evenly, wherever the first of them falls and however the beats wobble', () => {
    // How late a beat is told of, ms: up to a quarter of one, as on a phone, and now and then a good deal more.
    const late = (i: number): number => ((i * 7919) % 13) / 3 + (i % 97 === 0 ? 7 : 0);
    for (const hz of [60, 59.94, 120]) {
      for (let first = 0; first < 1000 / 30; first += 1.3) {
        const l = new FrameLimit(), times: number[] = [];
        // It had drawn one before, at any time at all.
        l.take(1000 - first, 30);
        for (let i = 0; i < hz * 20; i += 1) {
          const now = 1000 + (i * 1000) / hz + late(i);
          if (l.take(now, 30)) times.push(now);
        }
        const gaps = times.slice(30).map((t, i, all) => (i === 0 ? 1000 / 30 : t - all[i - 1]));
        expect(gaps.length / 19).toBeCloseTo(30, 0);
        // Never one beat and then three.
        expect(gaps.filter((g) => g < 22 || g > 45).length / gaps.length).toBeLessThan(0.01);
      }
    }
  });
  it('takes nothing from a phone that is slower than that', () => {
    expect(shown(50, 30)).toBeCloseTo(20, 0);
    expect(shown(1000 / 30, 30, 1)).toBeCloseTo(30, 0);
  });
});

it('Auto sharpness gets no softer than she lets it, however slow it is', () => {
  const hold = new HoldFps();
  for (let i = 0; i < 600; i += 1) hold.add(0.1, 30, 3, 1.75);
  expect(hold.now).toBe(1.75);
  for (let i = 0; i < 600; i += 1) hold.add(0.1, 30, 3, 1);
  expect(hold.now).toBe(1);
  // A screen with fewer dots than that has the last word.
  hold.add(0.02, 30, 1.5, 2);
  expect(hold.now).toBe(1.5);
});

describe('on every setting', () => {
  let island: TestIsland;
  beforeAll(() => { island = testIsland(); }, 60_000);

  /** Every plant and stone within `reach` of the eye, by its place to a tenth of a millimetre. */
  const plantsBy = (o: WorldObjects, eye: { lx: number; lz: number; y: number }, reach: number): string[] => {
    const out: string[] = [], { position } = o.group;
    for (const mesh of o.group.children as THREE.InstancedMesh[]) {
      const e = mesh.instanceMatrix.array;
      for (let i = 0; i < mesh.count; i += 1) {
        const x = e[i * 16 + 12] + position.x, y = e[i * 16 + 13], z = e[i * 16 + 14] + position.z;
        if (Math.hypot(x - eye.lx, y - eye.y, z - eye.lz) < reach) out.push(`${mesh.name} ${x.toFixed(2)} ${z.toFixed(2)}`);
      }
    }
    return out.sort();
  };

  it('the same plants, stones and trees stand close by, and a change while playing comes to what it would have been from the start', () => {
    for (const p of Object.values(PLACES)) {
      setOrigin(p);
      const height = island.baseHeight(p) + 3, here = toLocal(p), eye = { lx: here.lx, lz: here.lz, y: height };
      const grow = (level: Level): WorldObjects => {
        const o = new WorldObjects({ field: island.field, habitatAt: island.habitatAt, seed: WORLD_SEED, detail: level, radius: objectRadius(level), most: 'high' });
        o.prime(p, height);
        return o;
      };
      const all = { low: grow('low'), medium: grow('medium'), high: grow('high') };
      const near = plantsBy(all.high, eye, CLOSE_BY * 0.95);
      expect(plantsBy(all.low, eye, CLOSE_BY * 0.95)).toEqual(near);
      expect(plantsBy(all.medium, eye, CLOSE_BY * 0.95)).toEqual(near);
      // But there is less of it farther off.
      const drawn = (o: WorldObjects): number => Object.values(o.cost.drawn).reduce((a, b) => a + b, 0);
      expect(drawn(all.low)).toBeLessThan(drawn(all.medium));
      expect(drawn(all.medium)).toBeLessThan(drawn(all.high));

      const whole = plantsBy(all.high, eye, Infinity);
      const { low } = all;
      expect(low.arrived).toBe(1);
      low.setAmount('high', objectRadius('high'));
      // How far it is only ever goes up, and it says 1 when it is all there and not before.
      let arrived = 0;
      for (let i = 0; i < 4000 && (i < 2 || low.pendingCells > 0); i += 1) {
        expect(low.arrived).toBeGreaterThanOrEqual(arrived);
        arrived = low.arrived;
        expect(arrived).toBeLessThan(1);
        low.update(p, height);
      }
      low.update(p, height);
      expect(low.arrived).toBe(1);
      expect(plantsBy(low, eye, Infinity)).toEqual(whole);
      low.setAmount('medium', objectRadius('medium'));
      low.update(p, height);
      low.update(p, height);
      expect(plantsBy(low, eye, Infinity)).toEqual(plantsBy(all.medium, eye, Infinity));
      for (const o of Object.values(all)) o.dispose();
    }
  }, 120_000);

  it('no tree or rock near her is left out for want of room, so none is in her way unseen', () => {
    for (const p of [PLACES.forest, PLACES.rocky]) {
      setOrigin(p);
      const o = new WorldObjects({ field: island.field, habitatAt: island.habitatAt, seed: WORLD_SEED, detail: 'high', radius: objectRadius('high') });
      const height = island.baseHeight(p) + 3, here = toLocal(p);
      o.prime(p, height);
      const seen = plantsBy(o, { lx: here.lx, lz: here.lz, y: height }, 1500).filter((n) => /^(tree|rock|shrub) /.test(n));
      let there = 0;
      for (let cz = -2; cz <= 2; cz += 1) {
        for (let cx = -2; cx <= 2; cx += 1) {
          const cell = o.populationOf({ cx: Math.floor(p.wx / 1600) + cx, cz: Math.floor(p.wz / 1600) + cz });
          for (const f of ['tree', 'rock', 'shrub'] as const) {
            const b = cell?.batches[f];
            for (let i = 0; b !== undefined && i < b.count; i += 1) {
              if (Math.hypot(b.wx[i] - p.wx, island.baseHeight({ wx: b.wx[i], wz: b.wz[i] } as never) - height, b.wz[i] - p.wz) < 1450) there += 1;
            }
          }
        }
      }
      expect(there).toBeGreaterThan(5);
      expect(seen.length).toBeGreaterThanOrEqual(there);
      o.dispose();
    }
  }, 60_000);

  it('the same pebbles and twigs are there to climb, and only the loose grains go sooner', () => {
    const p = PLACES.start;
    setOrigin(p);
    const detail = new GroundDetail({ baseHeight: island.baseHeight, habitatAt: island.habitatAt, look: new GroundLook() });
    const height = detail.heightAt(p);
    detail.update(p, height, 0, 0.8);
    const count = (level: Level): { loose: number; solid: number; steps: number } => {
      detail.setFoliage(level);
      for (let i = 0; i < 3; i += 1) detail.update(p, height, 1 / 60, 0.8);
      let loose = 0, solid = 0;
      (detail.parts.things.children as THREE.InstancedMesh[]).filter((m) => m.userData.isShade !== true).forEach((m, which) => {
        const thing = m.geometry.getAttribute('aThing');
        for (let i = 0; i < m.count; i += 1) {
          const d = new Float32Array(STRIDE);
          d[AT_EXTRA] = thing.getW(i);
          d[AT_LOOK] = thing.getY(i);
          if (which < 4 && isLoose(BALL, d, 0)) loose += 1;
          else solid += 1;
        }
      });
      return { loose, solid, steps: detail.parts.ground.children.length };
    };
    const high = count('high'), low = count('low'), medium = count('medium');
    expect(low.solid).toBe(high.solid);
    expect(medium.solid).toBe(high.solid);
    expect(low.loose).toBeLessThan(medium.loose);
    expect(medium.loose).toBeLessThan(high.loose);
    detail.dispose();
  });
});
