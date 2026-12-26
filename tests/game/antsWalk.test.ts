import { describe, expect, it } from 'vitest';
import { newBody, type AntIntent } from '../../src/game/ants/body';
import { levelAt, levelOf, MARCH, RUSH, speedAt } from '../../src/game/ants/paces';
import { rateOf } from '../../src/game/ants/stamina';
import { numberOf } from '../../src/game/life/stats';
import { ANT_KIND_IDS, bodyLength, sprintSpeedOf, type AntKindId } from '../../src/game/ants/kinds';
import { DEFAULT_SETTINGS, readSettings, type WorldSettings } from '../../src/game/settings';
import type { Solid } from '../../src/game/ground/surface';
import { camera, FRAMES, OX, OZ, pebble, place, push, rod, slab, Walker as AnyWalker, type Place } from './antsWorlds';
import { world } from '../../src/engine/world/coords';
import { set, v3 } from '../../src/game/vec';

const L = bodyLength('worker', DEFAULT_SETTINGS);

/** Speeds of these tests' own, cm/s: they are about corners and climbing, and tuning how fast she goes is no business of theirs. */
const SPEEDS = readSettings({ sprintSpeed: 18, marchSpeed: 13.5 });
class Walker extends AnyWalker {
  constructor(where: Place, kind: AntKindId = 'worker', x = 0, y = 0, z = 0) {
    super(where, kind, x, y, z, SPEEDS);
  }
}

/** What must hold everywhere she walks: feet within 5% of her length, never faster than allowed, turning smoothly. */
function sound(w: Walker, gap = 0.05): void {
  expect(w.seen.gap).toBeLessThan(gap);
  expect(w.seen.overspeed).toBeLessThan(1.001);
  expect(w.seen.upRate).toBeLessThan(16.1);
}

const gait = [MARCH, RUSH] as const;

for (const dt of FRAMES) {
  describe(`walking at ${Math.round(1 / dt)} frames a second`, () => {
    it('goes where the thumb points on open ground, whichever way the camera looks', () => {
      for (let k = 0; k < 8; k++) {
        const yaw = (k * Math.PI) / 4 + 0.2;
        const w = new Walker(place([])).run(push(0, 1, camera(yaw)), 1, dt);
        // 0.75 of 18 cm/s for a second, less the start.
        expect(w.x * Math.sin(yaw) + w.z * Math.cos(yaw)).toBeGreaterThan(12);
        expect(Math.abs(w.x * Math.cos(yaw) - w.z * Math.sin(yaw))).toBeLessThan(0.75);
        sound(w);
        const right = new Walker(place([])).run(push(1, 0, camera(yaw)), 1, dt);
        const r = camera(yaw).right;
        expect(right.x * r.x + right.z * r.z).toBeGreaterThan(12);
      }
    });

    it('starts and stops within about a tenth of a second, and turns right round in a quarter', () => {
      const w = new Walker(place([]));
      w.run(push(0, 1, { pace: RUSH }), 0.15, dt);
      expect(w.body.speed).toBeGreaterThan(18 * 0.9);
      w.run(push(0, 0), 0.15, dt);
      expect(w.body.speed).toBeLessThan(1);
      w.run(push(0, -1), 0.25, dt);
      expect(w.body.forward.z).toBeLessThan(-0.95);
      // It isn't instant either.
      const quick = new Walker(place([]));
      quick.step(push(0, -1), dt);
      expect(quick.body.forward.z).toBeGreaterThan(-0.5);
    });

    it('walks up a wall, over the top, down the far side and away, on one push of the stick', () => {
      for (const pace of gait) {
        const box = place([slab(0, 2, 4, 5, 2, 1)]);
        const w = new Walker(box);
        let top = false, up = false, down = false;
        w.run(push(0, 1, { pace }), 1.4, dt, () => {
          up ||= w.body.up.z < -0.99 && w.body.forward.y > 0.99;
          top ||= Math.abs(w.y - 4) < 0.03 && w.body.up.y > 0.7;
          down ||= w.body.up.z > 0.99 && w.body.forward.y < -0.99;
        });
        expect([up, top, down]).toEqual([true, true, true]);
        expect(w.z).toBeGreaterThan(5.5);
        expect(w.y).toBeCloseTo(0, 3);
        expect(Math.abs(w.x)).toBeLessThan(0.05);
        sound(w);
      }
    });

    it('goes up a wall and out across the ceiling without turning back', () => {
      for (const pace of gait) {
        // Wall face at z = 5, ceiling 3.5 cm up reaching back to z = −5.
        const w = new Walker(place([slab(0, 5, 6, 5, 5, 1), slab(0, 4, 0, 5, 0.5, 5)]), 'worker', 0, 0, 3);
        const heights: number[] = [];
        w.run(push(0, 1, { pace }), 0.9, dt, () => heights.push(w.y));
        expect(w.y).toBeCloseTo(3.5, 3);
        expect(w.body.up.y).toBeLessThan(-0.99);
        expect(w.z).toBeLessThan(2.6);
        for (let i = 1; i < heights.length; i++) expect(heights[i]).toBeGreaterThan(heights[i - 1] - 1e-6);
        sound(w);
      }
    });

    it('climbs a thin stem, hangs on, goes round it, and comes down again', () => {
      for (const [offset, slope] of [[0, 0], [0.03, 0], [-0.06, 0], [0, 0.12], [0.02, -0.12]] as const) {
        const w = new Walker(place([rod(0, -1, 3, 0, 9, 3, 0.05, 0.04)], (x) => slope * x), 'worker', offset, slope * offset);
        w.run(push(0, 1), 0.8, dt);
        expect(w.y).toBeGreaterThan(4.5);
        expect(Math.hypot(w.x, w.z - 3)).toBeLessThan(0.0505);
        expect(Math.abs(w.body.up.y)).toBeLessThan(0.15);
        // Straight up the side she came to, not wound round it.
        expect(w.body.forward.y).toBeGreaterThan(0.95);
        expect(w.z).toBeLessThan(3.02);
        w.run(push(0, 0), 1, dt);
        const rest = w.y;
        w.run(push(0, 0), 1, dt);
        expect(w.y).toBe(rest);
        // Stick right: round and round, at the same height.
        const sides = new Set<number>();
        w.run(push(1, 0), 1.2, dt, () => sides.add(Math.round((Math.atan2(w.x, w.z - 3) * 2) / Math.PI)));
        expect(sides.size).toBeGreaterThanOrEqual(4);
        expect(Math.abs(w.y - rest)).toBeLessThan(1);
        w.run(push(0, 0), 0.2, dt);
        w.run(push(0, -1), 1.2, dt);
        expect(w.y - slope * w.x).toBeCloseTo(0, 2);
        sound(w);
      }
    });

    it('crosses an edge at a slant, fast or slow, and carries on down the side', () => {
      const box = place([slab(0, 2, 0, 5, 2, 5)]);
      for (const share of [0.12, 0.75]) {
        const pace = levelAt('worker', share * 18, SPEEDS);
        for (const slant of [0.5, 0.8]) {
          // 0.6 cm from the edge at z = 5, heading for it at a slant.
          const w = new Walker(box, 'worker', 0, 4, 4.4);
          w.run(push(0, 1, { ...camera(slant), pace }), 0.25 / share, dt);
          expect(w.body.up.z).toBeGreaterThan(0.9);
          expect(w.y).toBeLessThan(3.5);
          sound(w);
        }
      }
    });

    it('goes round a stem she only brushes', () => {
      for (const pace of gait) {
        const w = new Walker(place([rod(0, -1, 3, 0, 9, 3, 0.05)]), 'worker', 0.11);
        let highest = 0;
        w.run(push(0, 1, { pace }), 0.6, dt, () => (highest = Math.max(highest, w.y)));
        expect(highest).toBeLessThan(0.05);
        expect(w.z).toBeGreaterThan(7);
        sound(w);
      }
    });

    it('never passes through a leaf blade 0.4 mm thick, however fast', () => {
      const blade = place([slab(0, 3, 3, 4, 3, 0.01, 0.01)]);
      for (let k = -3; k <= 3; k++) {
        const w = new Walker(blade, 'worker', k * 0.4, 0, -0.07 * k);
        // She may get to the other side, but only round an edge: never from the middle of it.
        let near = w.z < 3, edge = 9, reached = 0;
        w.run(push(0, 1, { pace: RUSH, ...camera(k * 0.2) }), 1.2, dt, () => {
          if (near !== w.z < 3) expect(edge).toBeLessThan(18 * dt + 0.1);
          near = w.z < 3;
          edge = Math.min(6 - w.y, 4 - Math.abs(w.x));
          reached = Math.max(reached, w.y);
        });
        expect(reached).toBeGreaterThan(2);
        sound(w);
      }
    });

    it('makes headway over a heap of pebbles in every direction', () => {
      const heap: Solid[] = [];
      let h = 7;
      const roll = (): number => (h = (h * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 260; i++) {
        const s = 0.08 + roll() * 0.42;
        heap.push(pebble((roll() - 0.5) * 10, s * (roll() * 0.7 - 0.2), (roll() - 0.5) * 10, s, s * (0.5 + roll() * 0.5), s * (0.6 + roll() * 0.4), roll() * 6));
      }
      const stones = place(heap);
      for (let k = 0; k < 8; k++) {
        const yaw = (k * Math.PI) / 4;
        // In from the edge, so she doesn't begin sealed up under a stone.
        const w = new Walker(stones, 'worker', -6 * Math.sin(yaw), 0, -6 * Math.cos(yaw));
        let highest = 0;
        w.run(push(0, 1, { ...camera(yaw), pace: RUSH }), 1.5, dt, () => (highest = Math.max(highest, w.y)));
        expect(highest).toBeGreaterThan(0.2);
        // 27 cm on the flat; the heap is 10 across, and up and over is farther than along.
        expect(6 + w.x * Math.sin(yaw) + w.z * Math.cos(yaw)).toBeGreaterThan(8);
        sound(w);
      }
    });

    it('crosses a twig between two stones and gets back to the ground', () => {
      const bridge = place([pebble(0, 0, 3, 0.8, 0.8, 0.8), pebble(0, 0, 7, 0.8, 0.8, 0.8), rod(0, 0.9, 2.8, 0, 0.9, 7.2, 0.12)]);
      for (const pace of gait) {
        const w = new Walker(bridge);
        let across = false;
        w.run(push(0, 1, { pace }), 1.4, dt, () => (across ||= w.z > 4.5 && w.z < 5.5 && Math.abs(w.y - 1.02) < 0.03));
        expect(across).toBe(true);
        expect(w.y).toBeCloseTo(0, 3);
        expect(w.z).toBeGreaterThan(8.5);
        sound(w);
      }
    });
  });
}

describe('rough and crowded places', () => {
  it('squeezes along a slot narrower than she usually needs, without shaking', () => {
    for (const dt of FRAMES) {
      const w = new Walker(place([rod(-0.48, 0.2, 1, -0.48, 0.2, 9, 0.45), rod(0.48, 0.2, 1, 0.48, 0.2, 9, 0.45)]));
      let x = 0, sideways = 0;
      w.run(push(0, 1), 1, dt, () => {
        if (w.z > 1.5 && w.z < 8.5) sideways += Math.abs(w.x - x);
        x = w.x;
      });
      expect(w.z).toBeGreaterThan(9);
      expect(sideways).toBeLessThan(0.2);
      sound(w);
    }
  });

  it('keeps her feet down on ground that is all bumps', () => {
    const bumps = (x: number, z: number): number => 0.12 * Math.sin(x * 5) * Math.sin(z * 4) + 0.03 * Math.sin(x * 17 + z * 11);
    for (const dt of FRAMES) {
      const w = new Walker(place([], bumps), 'worker', 0, 0, 0);
      let worst = 0;
      w.run(push(0.3, 0.9, { pace: RUSH }), 2, dt, () => (worst = Math.max(worst, Math.abs(w.y - bumps(w.x, w.z)))));
      expect(worst).toBeLessThan(0.05 * L);
      expect(Math.hypot(w.x, w.z)).toBeGreaterThan(25);
      sound(w);
    }
  });

  it('holds on in a tangle of everything, however the thumb and the camera are thrown about', () => {
    for (let seed = 1; seed <= 6; seed++) {
      let h = seed * 7919;
      const roll = (): number => (h = (h * 16807) % 2147483647) / 2147483647;
      const tangle: Solid[] = [];
      for (let i = 0; i < 90; i++) {
        const x = (roll() - 0.5) * 9, z = (roll() - 0.5) * 9, pick = roll();
        if (pick < 0.4) tangle.push(pebble(x, roll() * 0.4 - 0.1, z, 0.1 + roll() * 0.5, 0.1 + roll() * 0.3, 0.1 + roll() * 0.5, roll() * 6));
        else if (pick < 0.7) tangle.push(rod(x, -0.5, z, x + roll() - 0.5, 2 + roll() * 4, z + roll() - 0.5, 0.05 + roll() * 0.05, 0.03));
        else if (pick < 0.85) tangle.push(rod(x, roll() * 0.8, z, x + roll() * 4 - 2, roll() * 0.8, z + roll() * 4 - 2, 0.06 + roll() * 0.12));
        else {
          const a = roll() * 6, t = roll() - 0.5, c = Math.cos(t), s = Math.sin(t);
          tangle.push(slab(x, 0.3 + roll(), z, 0.3 + roll(), 0.01, 0.5 + roll(), 0.01, { x: s * Math.sin(a), y: c, z: s * Math.cos(a) }, { x: Math.cos(a), y: 0, z: -Math.sin(a) }));
        }
      }
      const w = new Walker(place(tangle), 'worker', 0, 3);
      w.run(push(0, 0), 0.3, 1 / 60);
      w.seen.overspeed = 0;
      let fell = 0;
      for (let i = 0; i < 40; i++) {
        const a = roll() * 7;
        const want = push(Math.sin(a), Math.cos(a), { pace: roll() < 0.5 ? RUSH : MARCH, ...camera(roll() * 7, roll() * 1.3 - 0.1) });
        w.body.stamina = 1;
        w.run(want, 0.5, FRAMES[i % 3], () => {
          if (w.body.mode !== 'surface') fell++;
          expect(w.distance()).toBeGreaterThan(-0.02 * L);
        });
        // Turn back before she wanders out of it.
        if (Math.hypot(w.x, w.z) > 5) w.run(push(0, 1, camera(Math.atan2(-w.x, -w.z))), 0.4, 1 / 60);
      }
      expect(fell).toBe(0);
      // Sprinting into the crack between two stones, her feet can hang half a millimetre clear for a few frames.
      sound(w, 0.11);
    }
  });
});

describe('the thumb on a wall', () => {
  // Wall face at z = 5, and she is already on it.
  const onWall = (): Walker => new Walker(place([slab(0, 50, 6, 50, 50, 1)]), 'worker', 0, 0, 4).run(push(0, 1), 1, 1 / 60).run(push(0, 0), 0.3, 1 / 60);

  it('is up the wall for up, whatever the camera’s tilt, and the camera’s right for right', () => {
    for (const pitch of [-0.2, 0, 0.35, 0.8, 1.2]) {
      const up = onWall(), from = up.y;
      up.run(push(0, 1, camera(0, pitch)), 0.5, 1 / 60);
      expect(up.y - from).toBeGreaterThan(5);
      expect(Math.abs(up.x)).toBeLessThan(0.1);
      const across = onWall(), level = across.y;
      across.run(push(1, 0, camera(0, pitch)), 0.5, 1 / 60);
      expect(across.x).toBeLessThan(-4);
      expect(Math.abs(across.y - level)).toBeLessThan(0.7);
    }
  });

  it('is along the wall for up when the camera looks along it', () => {
    const w = onWall(), from = w.y;
    w.run(push(0, 1, camera(Math.PI / 2)), 0.5, 1 / 60);
    expect(w.x).toBeGreaterThan(4);
    expect(Math.abs(w.y - from)).toBeLessThan(1);
  });

  it('does the same when the camera rides on the wall behind her', () => {
    const w = onWall(), from = w.y;
    // Up the wall and tipped a little into it; and the same looking down it.
    const c = Math.cos(0.35), s = Math.sin(0.35);
    w.run(push(0, 1, { look: { x: 0, y: c, z: s }, right: { x: -1, y: 0, z: 0 } }), 0.4, 1 / 60);
    const high = w.y;
    expect(high - from).toBeGreaterThan(3.5);
    w.run(push(0, 0), 0.2, 1 / 60).run(push(0, 1, { look: { x: 0, y: -c, z: s }, right: { x: 1, y: 0, z: 0 } }), 0.4, 1 / 60);
    expect(high - w.y).toBeGreaterThan(3);
    // Heading along it, with the wall as her floor.
    w.run(push(0, 0), 0.2, 1 / 60).run(push(0, 1, { look: { x: -c, y: 0, z: s }, right: { x: 0, y: -1, z: 0 } }), 0.4, 1 / 60);
    expect(w.x).toBeLessThan(-3);
  });

  it('holds its direction while the camera is dragged about, and doesn’t shake', () => {
    const w = onWall();
    let pitch = 0.1, last = w.y;
    w.run(() => push(0, 1, camera(0, (pitch += 0.01))), 2, 1 / 60, () => {
      expect(w.y).toBeGreaterThan(last - 1e-9);
      last = w.y;
    });
    // Turning the camera steers her.
    let yaw = 0;
    const from = w.x;
    w.run(() => push(0, 1, camera((yaw += 0.01), 0.35)), 1, 1 / 60);
    expect(w.x - from).toBeGreaterThan(2);
  });
});

describe('stamina', () => {
  const flat = place([]);
  const secondsToEmpty = (kind: AntKindId): number => {
    const w = new Walker(flat, kind);
    let t = 0;
    while (!w.body.spent && t < 300) {
      w.step(push(0, 1, { pace: RUSH }), 1 / 60);
      t += 1 / 60;
    }
    return t;
  };

  it('is a hundred points, and a rush takes them as in Path of Titans: two and a half minutes for a worker, two for a soldier', () => {
    expect(secondsToEmpty('worker')).toBeCloseTo(100 / 0.65, 0);
    expect(secondsToEmpty('soldier')).toBeCloseTo(100 / 0.8, 0);
  });

  it('goes by the share of her top speed she really goes at: all of it back standing, half at a quarter, none at half, and the same the other way', () => {
    for (const kind of ANT_KIND_IDS) for (const growth of [0, 0.3, 1]) {
      const back = numberOf(kind, 'recovers', growth), goes = numberOf(kind, 'rush', growth);
      for (const [share, points] of [[0, back], [0.25, back / 2], [0.5, 0], [0.75, -goes / 2], [1, -goes]] as const) {
        const w = new Walker(flat, kind), top = sprintSpeedOf({ kind, growth }, SPEEDS);
        Object.assign(w.body, { growth, stamina: 0.5 });
        const go = push(0, 1, { pace: levelAt({ kind, growth }, share * top, SPEEDS) });
        w.run(go, 0.5, 1 / 60);
        const had = w.body.stamina;
        w.run(share === 0 ? push(0, 0) : go, 2, 1 / 60);
        expect((w.body.stamina - had) * 50).toBeCloseTo(points, 2);
      }
    }
  });

  it('counts what her own legs do: nothing goes while she runs against something she can’t get up, falls, or is taken along', () => {
    // On top of a drop of water she can't get over its edge, however hard she is pushed that way.
    const w = new Walker(flat);
    w.body.stamina = 0.5;
    for (const [effort, rate] of [['none', 0], [0, numberOf('worker', 'recovers', 1) / 100]] as const) expect(rateOf(w.body, effort, SPEEDS)).toBeCloseTo(rate, 9);
    const up = new Walker(flat, 'worker', 0, 40);
    Object.assign(up.body, { stamina: 0.5, mode: 'air' });
    up.run(push(0, 1, { pace: RUSH }), 0.1, 1 / 60);
    expect([up.body.mode, up.body.stamina]).toEqual(['air', 0.5]);
  });

  it('costs her as much, flat out, with a load that slows her, and afloat', () => {
    const run = (more: Partial<AntIntent>, share: number, where = flat, z = 0): number => {
      const w = new Walker(where, 'worker', 0, 0, z);
      w.run(push(0, share, { pace: RUSH, ...more }), 0.5, 1 / 60);
      const had = w.body.stamina;
      w.run(push(0, share, { pace: RUSH, ...more }), 1, 1 / 60);
      return (had - w.body.stamina) * 100;
    };
    const flatOut = run({}, 1);
    expect(flatOut).toBeCloseTo(0.65, 2);
    expect(run({ slowed: 0.4 }, 0.4)).toBeCloseTo(flatOut, 2);
    expect(run({}, 1, place([], () => -5, () => -0.2))).toBeCloseTo(flatOut, 2);
  });

  it('goes by the world’s settings', () => {
    const with_ = (more: Partial<WorldSettings>, share: number): number => rateOf(newBody('worker', world(0, 0), 0), share, { ...DEFAULT_SETTINGS, ...more }) / rateOf(newBody('worker', world(0, 0), 0), share < 0.5 ? 0 : 1, DEFAULT_SETTINGS);
    expect(with_({ staminaRecovery: 3 }, 0)).toBeCloseTo(3, 9);
    expect(with_({ staminaDrain: 2 }, 1)).toBeCloseTo(2, 9);
    expect(with_({ staminaNeutral: 80 }, 0.4)).toBeCloseTo(0.5, 9);
    expect(with_({ staminaNeutral: 80 }, 0.9)).toBeCloseTo(0.5, 9);
  });

  it('leaves her a Scout’s pace once it is all gone, until she has a quarter of it back, and what counts as her top speed stays what it was', () => {
    const w = new Walker(flat), top = sprintSpeedOf('worker', SPEEDS), scout = speedAt('worker', levelOf('scout'), SPEEDS);
    w.body.stamina = 0.001;
    w.run(push(0, 1, { pace: RUSH }), 0.5, 1 / 60);
    expect(w.body.spent).toBe(true);
    // At five sixteenths of her top speed three eighths of the most comes back.
    const long = 25 / (numberOf('worker', 'recovers', 1) * (1 - scout / top / 0.5));
    w.run(push(0, 1, { pace: RUSH }), long - 2, 1 / 60);
    expect([w.body.spent, w.body.speed]).toEqual([true, expect.closeTo(scout, 1)]);
    w.run(push(0, 1, { pace: RUSH }), 4, 1 / 60);
    expect(w.body.spent).toBe(false);
    expect(w.body.speed).toBeCloseTo(top, 1);
  });
});

describe('falling, water and being moved', () => {
  it('falls when what she stood on is gone, no faster than a small insect does, and lands unhurt on her feet', () => {
    for (const dt of FRAMES) {
      const solids: Solid[] = [slab(0, 60, 0, 5, 1, 5), slab(0, 20, 0, 5, 0.01, 5, 0.01)];
      const here = place(solids);
      const w = new Walker(here, 'worker', 0, 59);
      w.body.up.y = -1;
      w.run(push(0, 0), 0.3, dt);
      expect(w.y).toBeCloseTo(59, 3);
      solids.shift();
      let fastest = 0;
      w.run(push(0, 0), 1, dt, () => (fastest = Math.max(fastest, w.body.speed)));
      expect(fastest).toBeGreaterThan(130);
      expect(fastest).toBeLessThan(181);
      // On the thin leaf 39 cm below, not through it.
      expect(w.y).toBeCloseTo(20.02, 3);
      expect(w.body.mode).toBe('surface');
      expect(w.body.up.y).toBeGreaterThan(0.99);
    }
  });

  it('swims at a quarter speed with her feet at the surface, and walks out where the ground rises', () => {
    for (const dt of FRAMES) {
      // A pool from z = 1 to z = 9, two centimetres deep, water level −0.2.
      const pool = place([], (_x, z) => -2 * Math.min(1, Math.max(0, Math.min(z - 1, 9 - z))), (_x, z) => (z > 1.1 && z < 8.9 ? -0.2 : null));
      const w = new Walker(pool);
      w.run(push(0, 1), 0.8, dt);
      expect(w.body.mode).toBe('water');
      expect(w.y).toBeGreaterThan(-0.2 - 0.1 * L);
      expect(w.y).toBeLessThanOrEqual(-0.2);
      expect(w.body.speed).toBeCloseTo((18 * 0.75) / 4, 1);
      w.run(push(0, 1), 2.6, dt);
      expect(w.body.mode).toBe('surface');
      expect(w.y).toBeCloseTo(0, 3);
      expect(w.z).toBeGreaterThan(9);
      sound(w);
    }
  });

  it('rides up and down on waves without being left behind', () => {
    let t = 0;
    const sea = place([], () => -300, () => 20 * Math.sin(t * 1.3));
    const w = new Walker(sea);
    w.run(push(0, 0), 10, 1 / 60, () => {
      t += 1 / 60;
      if (t > 0.5) expect(Math.abs(w.y - 20 * Math.sin(t * 1.3))).toBeLessThan(0.8);
    });
    expect(w.body.mode).toBe('water');
  });

  it('carries on from wherever the host puts her', () => {
    const w = new Walker(place([slab(0, 50, 6, 50, 50, 1)])).run(push(0, 1), 0.3, 1 / 60);
    w.body.at = world(OX + 2, OZ + 5);
    w.body.height = 10;
    Object.assign(w.body.up, { x: 0, y: 0, z: -1 });
    Object.assign(w.body.forward, { x: 0, y: 1, z: 0 });
    w.run(push(0, 1), 0.5, 1 / 60);
    expect(w.x).toBeCloseTo(2, 1);
    expect(w.y).toBeGreaterThan(15);
    sound(w);
  });

  it('gives the same walk twice', () => {
    const go = (): string => {
      const w = new Walker(place([pebble(0.1, 0.1, 2, 0.5, 0.4, 0.5), rod(0, -1, 4, 0.3, 9, 4, 0.05)])).run(push(0.1, 0.9), 1.5, 1 / 60);
      return JSON.stringify(w.body);
    };
    expect(go()).toBe(go());
  });
});

describe('a drop of water', () => {
  /** As `Forage` makes it: on the ground, or hanging. */
  const drop = (x: number, z: number, r: number, y = r * 0.72 * 0.62): Solid => ({ shape: 'ellipsoid', kind: 'drop', x: OX + x, y, z: OZ + z, rx: r, ry: r * 0.72, rz: r, up: v3(0, 1, 0), side: v3(1, 0, 0) });

  it('stops her with her mouth at it, and she is never on its side or under it (Joshua, 2026-12-25)', () => {
    for (const dt of FRAMES) for (const r of [0.22, 0.3, 0.4]) for (let k = 0; k < 9; k += 1) for (const pace of [levelOf('scout'), MARCH, RUSH]) {
      const w = new Walker(place([drop((k - 4) * 0.09, 2, r)]), 'flyer');
      w.body.growth = 0;
      w.run(push(0, 1, { pace }), 4, dt, () => {
        expect(w.body.up.y, `r ${r}, ${k}, ${dt}`).toBeGreaterThan(0.2);
        expect(w.distance() / 0.5).toBeGreaterThan(-0.05);
      });
      // Head-on she stands before it; past its edge she went round or on.
      if (k === 4 && r > 0.25) {
        expect(w.y).toBeLessThan(0.05);
        const mouth = w.z + 0.4 * bodyLength(w.body, SPEEDS);
        expect(mouth).toBeLessThan(2 - r * 0.6);
        expect(mouth).toBeGreaterThan(2 - r - 0.25);
      }
    }
  });

  it('lets her turn round at it and go', () => {
    const w = new Walker(place([drop(0, 2, 0.35)]), 'flyer');
    w.body.growth = 0;
    w.run(push(0, 1), 3, 1 / 60);
    const there = w.z;
    w.run(push(0, -1), 2, 1 / 60);
    expect(w.z).toBeLessThan(there - 2);
  });

  it('carries her on top, and not down its side', () => {
    for (let k = 0; k < 12; k += 1) {
      const r = 0.4, top = r * 0.72 * 1.62, w = new Walker(place([drop(0, 0, r)]), 'flyer', 0, top, 0), a = (k * Math.PI) / 6;
      w.body.growth = 0;
      w.run(push(Math.sin(a), Math.cos(a), { pace: levelOf('scout') }), 2, 1 / 60);
      expect(w.body.mode).toBe('surface');
      expect(w.body.up.y).toBeGreaterThan(0.2);
      expect(w.y).toBeGreaterThan(r * 0.72 * 0.62);
    }
  });

  it('drops her when she hangs on it, and she lands beside it on her feet', () => {
    const w = new Walker(place([drop(0, 0, 0.4, 3)]), 'flyer', 0, 3 - 0.4 * 0.72, 0);
    w.body.growth = 0;
    set(w.body.up, 0, -1, 0);
    set(w.body.forward, 0, 0, 1);
    w.step(push(0, 0), 1 / 60);
    expect(w.body.mode).toBe('air');
    w.run(push(0, 0), 2, 1 / 60);
    expect(w.body.mode).toBe('surface');
    expect(w.y).toBeLessThan(0.05);
    expect(w.body.up.y).toBeGreaterThan(0.95);
  });

  it('is nothing to land on from the side or from under it', () => {
    const w = new Walker(place([drop(0, 0, 0.4, 3)]), 'flyer', 0, 1, 0);
    w.body.growth = 1;
    w.run(push(0, 0, { fly: true }), 0.05, 1 / 60);
    w.run(push(0, 0, { lift: 1 }), 3, 1 / 60, () => { if (w.body.mode === 'surface') expect(w.body.up.y).toBeGreaterThan(0.2); });
    expect(w.y).toBeGreaterThan(1.5);
  });
});

describe('what it costs', () => {
  it('asks the surface little: 1 question standing, about 3 a frame on open ground, under 9 among pebbles', () => {
    const per = (w: Walker): number => w.where.asked / w.seen.frames;
    expect(per(new Walker(place([])).run(push(0, 0), 1, 1 / 60))).toBe(1);
    expect(per(new Walker(place([])).run(push(0, 1), 1, 1 / 60))).toBeLessThan(3.1);
    expect(per(new Walker(place([])).run(push(0, 1, { pace: RUSH }), 1, 1 / 60))).toBeLessThan(4.1);
    const stones = Array.from({ length: 40 }, (_, i) => pebble(((i * 7) % 5) * 0.4 - 0.8, 0.1, 1 + i * 0.3, 0.3, 0.25, 0.3));
    expect(per(new Walker(place(stones)).run(push(0, 1, { pace: RUSH }), 1, 1 / 60))).toBeLessThan(9);
  });

  it('keeps every kind to its own top speed', () => {
    for (const kind of ['worker', 'soldier', 'flyer'] as const) {
      const w = new Walker(place([]), kind).run(push(0, 1, { pace: RUSH }), 1, 1 / 30);
      expect(w.body.speed).toBeCloseTo(kind === 'worker' ? 18 : sprintSpeedOf(kind, DEFAULT_SETTINGS), 1);
      sound(w);
    }
  });
});
