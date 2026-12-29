import { describe, expect, it } from 'vitest';
import { FLY_SECONDS } from '../../src/game/ants/feel';
import { topSpeedOf } from '../../src/game/ants/kinds';
import { isFlying } from '../../src/game/ants/motion';
import { tossed } from '../../src/game/ants/notes';
import { DEFAULT_SETTINGS, readSettings } from '../../src/game/settings';
import { length } from '../../src/game/vec';
import { camera, FRAMES, pebble, place, push, rod, slab, Walker, type Place } from './antsWorlds';

const FLY = DEFAULT_SETTINGS.flightSpeed;
const open = (): Place => place([]);

/** Up in the air over flat ground, wings working. */
function aloft(where: Place, dt: number, x = 0, y = 0, z = 0, seconds = 1.2): Walker {
  const w = new Walker(where, 'flyer', x, y, z);
  w.step(push(0, 0, { fly: true }), dt);
  return w.run(push(0, 0), seconds, dt);
}

for (const dt of FRAMES) {
  describe(`flying at ${Math.round(1 / dt)} frames a second`, () => {
    it('takes off with a push that builds up, and holds her height with hands off', () => {
      const w = new Walker(open(), 'flyer');
      w.step(push(0, 0, { fly: true }), dt);
      expect(w.body.mode).toBe('air');
      w.run(push(0, 0), 0.1, dt);
      expect(w.y).toBeLessThan(2);
      w.run(push(0, 0), 1.9, dt);
      const height = w.y;
      expect(height).toBeGreaterThan(6);
      expect(height).toBeLessThan(16);
      w.run(push(0, 0), 3, dt);
      expect(Math.abs(w.y - height)).toBeLessThan(0.5);
      expect(w.body.speed).toBeLessThan(0.5);
      expect(w.body.up.y).toBeGreaterThan(0.99);
    });

    it('cruises at flying speed toward the thumb, level, and never faster than the host allows', () => {
      for (const yaw of [0, 2.1, -1.3]) {
        const w = aloft(open(), dt);
        const height = w.y;
        w.run(push(0, 1, camera(yaw)), 3, dt);
        expect(w.body.speed).toBeGreaterThan(FLY * 0.98);
        expect(w.body.speed).toBeLessThanOrEqual(FLY + 1e-6);
        expect(Math.abs(w.y - height)).toBeLessThan(0.5);
        expect(w.body.forward.x * Math.sin(yaw) + w.body.forward.z * Math.cos(yaw)).toBeGreaterThan(0.99);
        expect(w.seen.overspeed).toBeLessThan(1);
        // The pace setting works in the air as it does on foot.
        const slow = aloft(open(), dt).run(push(0, 0.5), 3, dt);
        expect(slow.body.speed).toBeCloseTo(FLY * 0.5, 0);
        // Letting go, she drifts to a stop.
        w.run(push(0, 0), 3, dt);
        expect(w.body.speed).toBeLessThan(2);
      }
    });

    it('dives faster than she cruises, up to the limit and not past it, in any direction', () => {
      const top = topSpeedOf('flyer', DEFAULT_SETTINGS);
      let best = 0;
      for (const [x, y, lift] of [[0, 1, -1], [0.7, 0.7, -1], [-1, 0, -0.6], [0, 0, -1], [0, 1, 1], [0, 1, -0.3]] as const) {
        const w = aloft(open(), dt, 0, 300);
        w.run(push(x, y, { lift }), 2.5, dt, () => {
          expect(length(w.body.velocity)).toBeLessThanOrEqual(top + 1e-6);
          if (lift > 0) expect(w.body.speed).toBeLessThanOrEqual(FLY + 1e-6);
          best = Math.max(best, w.body.speed);
        });
        expect(w.seen.overspeed).toBeLessThan(1);
      }
      expect(best).toBeGreaterThan(top * 0.97);
    });

    it('lands on the ground, on walls and on ceilings, and pushes off from each', () => {
      // Ground: hold the lift down.
      const down = aloft(open(), dt).run(push(0, 0, { lift: -1 }), 1, dt);
      expect(down.body.mode).toBe('surface');
      expect(down.y).toBeCloseTo(0, 3);
      expect(down.body.up.y).toBeGreaterThan(0.99);

      // Wall: fly into it at full tilt. Its face is at z = 60.
      const wall = place([slab(0, 50, 61, 50, 50, 1)]);
      const side = aloft(wall, dt).run(push(0, 1), 1.6, dt).run(push(0, 0), 0.4, dt);
      expect(side.body.mode).toBe('surface');
      expect(side.z).toBeCloseTo(60, 3);
      expect(side.body.up.z).toBeLessThan(-0.99);
      expect(side.body.forward.y).toBeGreaterThan(0.9);
      side.step(push(0, 0, { fly: true }), dt);
      side.run(push(0, 0), 1, dt);
      expect(side.body.mode).toBe('air');
      expect(side.z).toBeLessThan(55);

      // Ceiling 19 cm up.
      const roof = place([slab(0, 20, 0, 50, 1, 50)]);
      const under = aloft(roof, dt, 0, 0, 0, 0.6).run(push(0, 0, { lift: 1 }), 1.5, dt);
      expect(under.body.mode).toBe('surface');
      expect(under.y).toBeCloseTo(19, 3);
      expect(under.body.up.y).toBeLessThan(-0.99);
      under.step(push(0, 0, { fly: true }), dt);
      under.run(push(0, 0), 1, dt);
      expect(under.y).toBeLessThan(14);
      expect(under.y).toBeGreaterThan(3);
      expect(under.body.up.y).toBeGreaterThan(0.99);

      // A bare stem.
      const stem = aloft(place([rod(0, -1, 40, 0, 60, 40, 0.05)]), dt).run(push(0, 0.5), 2, dt);
      expect(stem.body.mode).toBe('surface');
      expect(Math.hypot(stem.x, stem.z - 40)).toBeCloseTo(0.05, 3);
      for (const w of [down, side, under, stem]) {
        expect(w.seen.gap).toBeLessThan(0.05);
        expect(w.seen.overspeed).toBeLessThan(1);
      }
    });

    it('never goes into the ground or through a solid, whatever she is asked to do', () => {
      const things = [slab(0, 12, 30, 40, 18, 0.01, 0.01), rod(-20, 10, -20, 20, 14, -20, 0.4), slab(-30, 18, 0, 0.02, 22, 40), slab(0, 40, 0, 60, 0.02, 60)];
      for (let i = 0; i < 12; i++) things.push(pebble(Math.sin(i * 2.4) * 18, 0.6, Math.cos(i * 2.4) * 18, 1.6, 1.1, 1.3, i));
      const hills = place(things, (x, z) => 3 * Math.sin(x * 0.12) * Math.cos(z * 0.1));
      let h = 11;
      const roll = (): number => (h = (h * 16807) % 2147483647) / 2147483647;
      const w = aloft(hills, dt, 0, 3);
      let deepest = 0, flown = 0;
      let want = push(0, 1);
      let was = { x: 0, y: 0, z: 0, flying: false };
      for (let i = 0; i < 120; i++) {
        const a = roll() * Math.PI * 2;
        const hard = roll() < 0.6 ? 1 : 0.75;
        want = push(Math.sin(a) * hard, Math.cos(a) * hard, { lift: roll() * 2.4 - 1.4, ...camera(roll() * 6, roll()) });
        if (w.body.mode !== 'air') w.step({ ...want, fly: true }, dt);
        w.run(want, 0.4, dt, () => {
          deepest = Math.min(deepest, w.distance());
          const now = { x: w.x, y: w.y, z: w.z, flying: w.body.mode === 'air' };
          if (now.flying && was.flying) {
            flown++;
            // The three sheets are thinner than one frame's flight: she mustn't be on the other side of one.
            const inside = (a: number, b: number, c: number, d: number): boolean => Math.abs(a) < b && Math.abs(c) < d;
            if (inside(now.x, 58, now.z, 58) && inside(was.x, 58, was.z, 58)) expect(now.y > 40).toBe(was.y > 40);
            if (inside(now.x, 38, now.y, 28) && inside(was.x, 38, was.y, 28)) expect(now.z > 30).toBe(was.z > 30);
            if (inside(now.z, 38, now.y, 38) && inside(was.z, 38, was.y, 38)) expect(now.x > -30).toBe(was.x > -30);
          }
          was = now;
        });
        w.body.stamina = 1;
      }
      expect(flown * dt).toBeGreaterThan(15);
      expect(deepest).toBeGreaterThan(-0.02);
      expect(w.seen.overspeed).toBeLessThan(1);
    });

    it('drops when the button is pressed again, and can catch herself', () => {
      const w = aloft(open(), dt, 0, 80);
      const from = w.y;
      w.step(push(0, 0, { fly: true }), dt);
      w.run(push(0, 0), 0.3, dt);
      expect(from - w.y).toBeGreaterThan(20);
      w.step(push(0, 0, { fly: true }), dt);
      w.run(push(0, 0), 1, dt);
      const held = w.y;
      expect(held).toBeGreaterThan(2);
      w.run(push(0, 0), 1, dt);
      expect(Math.abs(w.y - held)).toBeLessThan(0.5);
      w.step(push(0, 0, { fly: true }), dt);
      w.run(push(0, 0), 1.2, dt);
      expect(w.body.mode).toBe('surface');
      expect(w.y).toBeCloseTo(0, 3);
    });
  });
}

describe('what flying costs', () => {
  it('drains slowly, and on an empty bar she glides down and lands wherever she is, still steering', () => {
    const w = aloft(open(), 1 / 60);
    const before = w.body.stamina;
    w.run(push(0, 1), 3, 1 / 60);
    expect(before - w.body.stamina).toBeCloseTo(3 / FLY_SECONDS, 3);

    w.run(push(0, 0, { lift: 1 }), 1.5, 1 / 60);
    w.body.stamina = 0.001;
    const high = w.y, from = w.x;
    // Holding "up" doesn't help.
    w.run(push(-1, 0, { lift: 1 }), 0.8, 1 / 60);
    expect(w.body.spent).toBe(true);
    expect(w.y).toBeLessThan(high);
    expect(w.body.velocity.y).toBeGreaterThan(-0.3 * FLY);
    expect(w.x).toBeGreaterThan(from + 8);
    w.run(push(-1, 0, { lift: 1 }), 6, 1 / 60);
    expect(w.body.mode).toBe('surface');
    // Too tired to take off again.
    w.step(push(0, 0, { fly: true }), 1 / 60);
    expect(w.body.mode).toBe('surface');
    // Standing about she has her second wind in half a minute, lying down in ten seconds.
    w.step(push(0, 0, { rest: true }), 1 / 60);
    w.run(push(0, 0), 5, 1 / 60);
    expect(w.body).toMatchObject({ repose: 'rest', spent: true });
    w.run(push(0, 0), 5, 1 / 60);
    expect(w.body.spent).toBe(false);
    w.step(push(0, 0, { fly: true }), 1 / 60);
    expect(w.body.mode).toBe('air');
  });

  it('is only for the winged: a worker and a soldier stay on their feet', () => {
    for (const kind of ['worker', 'soldier'] as const) {
      const w = new Walker(place([slab(0, 5, 0, 5, 1, 5)]), kind, 0, 4);
      w.body.up.y = -1;
      w.step(push(0, 0, { fly: true }), 1 / 60);
      w.run(push(0, 1, { fly: true }), 0.3, 1 / 60);
      expect(w.body.mode).toBe('surface');
      expect(w.y).toBeCloseTo(4, 3);
    }
  });

  it('takes off from water', () => {
    const w = new Walker(place([], () => -50, () => 0), 'flyer');
    w.run(push(0, 0), 0.3, 1 / 60);
    expect(w.body.mode).toBe('water');
    w.step(push(0, 0, { fly: true }), 1 / 60);
    w.run(push(0, 0), 1, 1 / 60);
    expect(w.body.mode).toBe('air');
    expect(w.y).toBeGreaterThan(5);
    w.run(push(0, 0, { lift: -1 }), 1, 1 / 60);
    expect(w.body.mode).toBe('water');
  });

  it('falls when somebody throws her, from the ground as in flight, until she opens her wings herself', () => {
    for (const from of [new Walker(open(), 'flyer').run(push(0, 0), 0.3, 1 / 60), aloft(open(), 1 / 60)]) {
      const height = from.y;
      Object.assign(from.body.velocity, { x: 8, y: 60, z: 0 });
      tossed(from.body);
      expect(isFlying(from.body)).toBe(false);
      let most = height;
      from.run(push(0, 0), 0.6, 1 / 60, () => { most = Math.max(most, from.y); });
      expect(most).toBeGreaterThan(height + 0.5);
      expect([from.body.mode, from.y < 0.01]).toEqual(['surface', true]);
    }
    const caught = new Walker(open(), 'flyer').run(push(0, 0), 0.3, 1 / 60);
    Object.assign(caught.body.velocity, { x: 0, y: 60, z: 0 });
    tossed(caught.body);
    caught.run(push(0, 0), 0.05, 1 / 60);
    caught.step(push(0, 0, { fly: true }), 1 / 60);
    caught.run(push(0, 0), 1, 1 / 60);
    expect([caught.body.mode, isFlying(caught.body)]).toEqual(['air', true]);
  });

  it('slows at once when the room turns flying speed down', () => {
    const w = aloft(open(), 1 / 60).run(push(0, 1), 2, 1 / 60);
    const slow = readSettings({ flightSpeed: 20 });
    const tired = new Walker(w.where, 'flyer', 0, 0, 0, slow);
    Object.assign(tired.body, w.body);
    tired.run(push(0, 1), 0.1, 1 / 60);
    expect(tired.body.speed).toBeLessThanOrEqual(topSpeedOf('flyer', slow));
  });
});
