/** The movement lock: cruise control that steers only when she is steered. */
import { describe, expect, it } from 'vitest';
import { newBody, type AntBody } from '../../src/game/ants/body';
import { bodyLength, sprintSpeedOf } from '../../src/game/ants/kinds';
import { stepAnt } from '../../src/game/ants/motion';
import { MARCH, RUSH, speedAt } from '../../src/game/ants/paces';
import { Course, STEER_RATE } from '../../src/game/controls/course';
import { Pacing } from '../../src/game/controls/pacing';
import { LOCK_LANE, STICK_RADIUS, STICK_SIZE, Thumbs } from '../../src/game/controls/thumbs';
import { STUCK_SECONDS, TravelLock } from '../../src/game/controls/travelLock';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { world } from '../../src/engine/world/coords';
import { OX, OZ, pebble, place, rod, slab, type Place } from './antsWorlds';

const DT = 1 / 60;
const L = bodyLength('worker', DEFAULT_SETTINGS);
const NORTH = v3(0, 0, 1);

interface Run { body: AntBody; course: Course; go(seconds: number, steer?: number, each?: () => void): void; readonly x: number; readonly z: number }
/** She is locked at once, as `World.ts` does it: a full push ahead that nobody holds. */
function locked(where: Place, kind: 'worker' | 'soldier' | 'flyer' = 'worker', thumb: [number, number] = [0, 1], chosen = RUSH): Run {
  const body = newBody(kind, world(OX, OZ), 0), course = new Course(), pacing = new Pacing();
  course.begin(body, NORTH, ...thumb);
  return {
    body, course,
    get x() { return body.at.wx - OX; },
    get z() { return body.at.wz - OZ; },
    go(seconds, steer = 0, each) {
      for (let t = 0; t < seconds - 1e-9; t += DT) {
        const { look, right } = course.update(body, steer * STEER_RATE * DT, DT);
        const pace = pacing.step(0, 1, body.spent ? Math.min(chosen, MARCH) : chosen, DT);
        stepAnt(body, { moveX: 0, moveY: 1, look, right, pace, fly: false, lift: 0 }, where.surface, DEFAULT_SETTINGS, DT);
        each?.();
      }
    },
  };
}

describe('the lane to the padlock', () => {
  const R = STICK_RADIUS * STICK_SIZE, LOCK = LOCK_LANE.lock * R;
  const at = (dx: number, dy: number, lockAt = LOCK): Thumbs => {
    const t = new Thumbs();
    t.lockAt = lockAt;
    t.down(1, 150, 260, true);
    // As a thumb goes: in small steps.
    for (let i = 1; i <= 20; i++) t.move(1, 150 + (dx * i) / 20, 260 + (dy * i) / 20);
    return t;
  };

  it('opens past the rim, straight up, and is ready on the padlock and beyond it, as in Motherlands', () => {
    expect(at(0, -R).lane()).toBe('none');
    expect(at(0, -R * 1.15).lane()).toBe('arming');
    expect(at(0, -LOCK).lane()).toBe('ready');
    expect(at(18, -LOCK + 12).lane()).toBe('ready');
    expect(at(0, -LOCK - 90).lane()).toBe('ready');
    // A hard push to the side, slantwise or back is only that.
    for (const [dx, dy] of [[100, -100], [160, 0], [-160, 0], [0, 140], [160, -80]]) expect(at(dx, dy).lane()).toBe('none');
  });

  it('can be reached from anywhere the thumb has been, for the padlock never moves', () => {
    const t = at(0, 0);
    for (const [dx, dy] of [[90, -20], [160, -90], [-90, -90], [10, 90], [60, -60]]) {
      t.move(1, 150 + dx, 260 + dy);
      expect(t.lane()).not.toBe('ready');
    }
    t.move(1, 150 + 8, 260 - LOCK - 6);
    expect(t.lane()).toBe('ready');
  });

  it('isn’t there for a thumb that was given none', () => {
    expect(at(0, -LOCK, 0).lane()).toBe('none');
    expect(at(0, -LOCK - 90, 0).lane()).toBe('none');
  });
});

describe('a locked ant', () => {
  it('keeps her heading for minutes, wherever the player looks', () => {
    const run = locked(place([]));
    run.go(120);
    expect(run.z).toBeGreaterThan(1250);
    expect(Math.abs(run.x)).toBeLessThan(0.01);
  });

  it('goes the way the thumb pointed, not only straight ahead', () => {
    const run = locked(place([]), 'worker', [Math.sin(0.4), Math.cos(0.4)]);
    run.go(4);
    // North is +z here and the camera's right is −x.
    expect(Math.atan2(-run.x, run.z)).toBeCloseTo(0.4, 2);
  });

  it('turns when she is steered, and holds the new heading', () => {
    const run = locked(place([]));
    run.go(1);
    run.go(Math.PI / 2 / STEER_RATE, 1);
    const x = run.x, z = run.z;
    run.go(5);
    expect(x - run.x).toBeGreaterThan(70);
    expect(Math.abs(run.z - z)).toBeLessThan(5);
  });

  it('comes back onto her heading after pebbles have knocked her about', () => {
    const stones = [];
    for (let i = 0; i < 60; i++) stones.push(pebble(Math.sin(i * 2.4) * 0.8, 0.05, 3 + i * 1.6, 0.3, 0.2, 0.35, i));
    const run = locked(place(stones));
    // While she still has breath to rush.
    run.go(9);
    const x = run.x, z = run.z;
    run.go(4);
    expect(run.z - z).toBeGreaterThan(50);
    expect(Math.abs(Math.atan2(run.x - x, run.z - z))).toBeLessThan(0.02);
  });

  it('isn’t steered round things: head on, she climbs over what is in the way, just as with the stick held', () => {
    const run = locked(place([slab(0, 1, 6, 4, 1, 0.6, 0.05)]));
    let top = 0;
    run.go(3, 0, () => { top = Math.max(top, run.body.height); });
    expect(top).toBeGreaterThan(1.9);
    expect(run.z).toBeGreaterThan(20);
    expect(Math.abs(run.x)).toBeLessThan(1);
    // A stem she meets square on, she goes up.
    const stem = locked(place([rod(0, -1, 6, 0, 60, 6, 0.3)]));
    let high = 0;
    stem.go(3, 0, () => { high = Math.max(high, stem.body.height); });
    expect(high).toBeGreaterThan(5);
  });

  it('runs on when she is out of breath, gets it back, and sprints again', () => {
    const run = locked(place([]));
    // Nearly out of it to begin with.
    run.body.stamina = 0.05;
    const seen: { spent: boolean; speed: number }[] = [];
    run.go(90, 0, () => seen.push({ spent: run.body.spent, speed: run.body.speed }));
    const top = sprintSpeedOf('worker', DEFAULT_SETTINGS), march = speedAt('worker', MARCH, DEFAULT_SETTINGS);
    const settled = seen.slice(180);
    expect(Math.min(...settled.map((s) => s.speed))).toBeGreaterThan(march * 0.98);
    expect(Math.max(...settled.map((s) => s.speed))).toBeLessThan(top * 1.001);
    // Without breath the lock gets her no faster than a march.
    settled.forEach((s, i) => { if (s.spent && settled[i - 15]?.spent) expect(s.speed).toBeLessThan(march * 1.01); });
    // Rush, breath, rush: three changes in 90 seconds, not a flicker.
    let changes = 0;
    for (let i = 1; i < seen.length; i++) if (seen[i].spent !== seen[i - 1].spent) changes += 1;
    expect(changes).toBe(3);
    expect(Math.max(...seen.slice(60 * 50).map((s) => s.speed))).toBeCloseTo(top, 1);
  });

  it('keeps to the pace that was chosen, for as long as she is locked', () => {
    [0.5, 2, 5, 10].forEach((speed, i) => {
      const run = locked(place([]), 'worker', [0, 1], i + 1);
      let fastest = 0;
      run.go(60, 0, () => { fastest = Math.max(fastest, run.body.speed); });
      expect(fastest).toBeLessThan(speed * 1.001);
      expect(run.body.speed).toBeCloseTo(speed, 1);
      expect(run.body.stamina).toBe(1);
    });
  });

  it('works for a soldier, and for a flyer on her wings', () => {
    const soldier = locked(place([]), 'soldier');
    soldier.go(5);
    expect(soldier.z).toBeGreaterThan(8.5 * 5);
    const { surface } = place([]), body = newBody('flyer', world(OX, OZ), 0), course = new Course();
    const step = (more: object): void => {
      const { look, right } = course.update(body, 0, DT);
      stepAnt(body, { moveX: 0, moveY: 1, look, right, pace: MARCH, fly: false, lift: 0, ...more }, surface, DEFAULT_SETTINGS, DT);
    };
    course.begin(body, NORTH, 0, 1);
    step({ fly: true });
    for (let i = 0; i < 60; i++) step({ lift: 1 });
    const height = body.height;
    for (let i = 0; i < 300; i++) step({});
    expect(body.mode).toBe('air');
    expect(body.at.wz - OZ).toBeGreaterThan(300);
    expect(Math.abs(body.at.wx - OX)).toBeLessThan(1);
    expect(Math.abs(body.height - height)).toBeLessThan(15);
  });
});

describe('getting nowhere', () => {
  it('is noticed after a second and a half, and never while she is getting on', () => {
    const lock = new TravelLock();
    lock.engage();
    let t = 0;
    while (!lock.stuck(0.01 * Math.sin(t * 40), 0, 0, 6.75, DT)) t += DT;
    expect(t).toBeGreaterThan(STUCK_SECONDS - 0.1);
    expect(t).toBeLessThan(STUCK_SECONDS + 0.1);
    lock.engage();
    for (let i = 0; i < 600; i++) expect(lock.stuck(0, 0, i * DT * 2, 6.75, DT)).toBe(false);
  });

  it('counts climbing as getting on', () => {
    const run = locked(place([rod(0, -1, 3, 0, 300, 3, 0.3)])), lock = new TravelLock();
    lock.engage();
    let stuck = false;
    run.go(8, 0, () => { stuck ||= lock.stuck(run.body.at.wx, run.body.height, run.body.at.wz, 13.5, DT); });
    expect(stuck).toBe(false);
    expect(run.body.height).toBeGreaterThan(20 * L);
  });
});
