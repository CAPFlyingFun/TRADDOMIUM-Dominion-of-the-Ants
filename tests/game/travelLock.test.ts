/** The movement lock: cruise control that steers only when she is steered. */
import { describe, expect, it } from 'vitest';
import { newBody, type AntBody } from '../../src/game/ants/body';
import { bodyLength, sprintSpeedOf } from '../../src/game/ants/kinds';
import { stepAnt } from '../../src/game/ants/motion';
import { Course, STEER_RATE } from '../../src/game/controls/course';
import { Gearbox } from '../../src/game/controls/gearbox';
import { LOCK_AT, LOCK_SIZE, RUN_PACE, STICK_REACH, Thumbs } from '../../src/game/controls/thumbs';
import { STUCK_SECONDS, TravelLock } from '../../src/game/controls/travelLock';
import { readMine } from '../../src/game/mine';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { world } from '../../src/engine/world/coords';
import { OX, OZ, pebble, place, rod, slab, type Place } from './antsWorlds';

const DT = 1 / 60;
const L = bodyLength('worker', DEFAULT_SETTINGS);
const NORTH = v3(0, 0, 1);

interface Run { body: AntBody; course: Course; go(seconds: number, steer?: number, each?: () => void): void; readonly x: number; readonly z: number }
/** She is locked at once, at full speed, as `World.ts` does it. */
function locked(where: Place, kind: 'worker' | 'soldier' | 'flyer' = 'worker', thumb: [number, number] = [0, 1], sprint = true): Run {
  const body = newBody(kind, world(OX, OZ), 0), course = new Course();
  course.begin(body, NORTH, ...thumb);
  return {
    body, course,
    get x() { return body.at.wx - OX; },
    get z() { return body.at.wz - OZ; },
    go(seconds, steer = 0, each) {
      for (let t = 0; t < seconds - 1e-9; t += DT) {
        const { look, right } = course.update(body, steer * STEER_RATE * DT, DT);
        stepAnt(body, { moveX: 0, moveY: 1, look, right, sprint, pace: RUN_PACE, fly: false, lift: 0 }, where.surface, DEFAULT_SETTINGS, DT);
        each?.();
      }
    },
  };
}

describe('the lane to the padlock', () => {
  const at = (dx: number, dy: number, fromY = 260, open = true): Thumbs => {
    const t = new Thumbs();
    t.laneOpen = open;
    t.down(1, 150, fromY, 844);
    // As a thumb goes: in small steps.
    for (let i = 1; i <= 20; i++) t.move(1, 150 + (dx * i) / 20, fromY + (dy * i) / 20);
    return t;
  };

  it('opens past the rim, straight up, and is ready only on the padlock itself', () => {
    expect(at(0, -STICK_REACH).lane()).toBe('none');
    expect(at(0, -STICK_REACH * 1.25).lane()).toBe('arming');
    expect(at(0, -LOCK_AT).lane()).toBe('ready');
    expect(at(18, -LOCK_AT + 12).lane()).toBe('ready');
    expect(at(100, -100).lane()).toBe('none');
    for (const [dx, dy] of [[120, 0], [-120, 0], [0, 80], [120, -60]]) expect(at(dx, dy).lane()).toBe('none');
  });

  it('can be reached from anywhere the thumb has been, for the padlock never moves', () => {
    // Out to the side, past the top, all the way back, and there by the crooked road a real thumb takes.
    const t = at(0, 0);
    for (const [dx, dy] of [[90, -20], [160, -90], [-70, -120], [0, -200], [10, 90], [60, -60], [45, -85]]) {
      t.move(1, 150 + dx, 260 + dy);
      expect(t.lane()).not.toBe('ready');
    }
    t.move(1, 150 + 8, 260 - LOCK_AT - 6);
    expect(t.lane()).toBe('ready');
    // Too far, and back again.
    t.move(1, 150, 260 - LOCK_AT - LOCK_SIZE - 20);
    expect(t.lane()).toBe('arming');
    t.move(1, 150, 260 - LOCK_AT);
    expect(t.lane()).toBe('ready');
  });

  it('isn’t there when locking is turned off, or when there is no room for it', () => {
    expect(at(0, -LOCK_AT, 260, false).lane()).toBe('none');
    expect(at(0, -80, 90).lane()).toBe('none');
    // A little nearer when the thumb landed high up, but never where a full push ahead ends.
    const t = at(0, -96, 122);
    expect(t.lane()).toBe('ready');
    expect(t.stick!.lockAt).toBe(96);
    for (let y = 60; y < 390; y += 1) expect(at(0, -STICK_REACH, y).lane()).toBe('none');
  });
});

describe('a locked ant', () => {
  it('keeps her heading for minutes, wherever the player looks', () => {
    const run = locked(place([]));
    run.go(120);
    expect(run.z).toBeGreaterThan(1500);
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
    expect(x - run.x).toBeGreaterThan(80);
    expect(Math.abs(run.z - z)).toBeLessThan(5);
  });

  it('comes back onto her heading after pebbles have knocked her about', () => {
    const stones = [];
    for (let i = 0; i < 60; i++) stones.push(pebble(Math.sin(i * 2.4) * 0.8, 0.05, 3 + i * 1.6, 0.3, 0.2, 0.35, i));
    const run = locked(place(stones));
    run.go(12);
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
    const seen: { spent: boolean; speed: number }[] = [];
    run.go(80, 0, () => seen.push({ spent: run.body.spent, speed: run.body.speed }));
    const top = sprintSpeedOf('worker', DEFAULT_SETTINGS);
    const settled = seen.slice(60);
    expect(Math.min(...settled.map((s) => s.speed))).toBeGreaterThan(RUN_PACE * top * 0.98);
    expect(Math.max(...settled.map((s) => s.speed))).toBeLessThan(top * 1.001);
    // Sprint, breath, sprint: two changes in 80 seconds, not a flicker.
    let changes = 0;
    for (let i = 1; i < seen.length; i++) if (seen[i].spent !== seen[i - 1].spent) changes += 1;
    expect(changes).toBe(3);
  });

  it('covers ground in Adaptive about as quickly as in Normal, and in Slow stays under its limit', () => {
    const far = (mode: 'adaptive' | 'normal' | 'slow'): number => {
      const { surface } = place([]), body = newBody('worker', world(OX, OZ), 0), course = new Course(), gears = new Gearbox(), mine = readMine({ mode });
      course.begin(body, NORTH, 0, 1);
      let fastest = 0;
      for (let t = 0; t < 180; t += DT) {
        const { look, right } = course.update(body, 0, DT);
        stepAnt(body, { moveX: 0, moveY: 1, look, right, sprint: true, pace: RUN_PACE, fly: false, lift: 0, gear: gears.update(mine, body.speed > 0.5, DT) }, surface, DEFAULT_SETTINGS, DT);
        fastest = Math.max(fastest, body.speed);
      }
      if (mode === 'slow') expect(fastest).toBeLessThan(9.01);
      return body.at.wz - OZ;
    };
    const normal = far('normal');
    expect(far('adaptive') / normal).toBeGreaterThan(0.95);
    expect(far('slow') / normal).toBeCloseTo(0.5, 1);
  });

  it('works for a soldier, and for a flyer on her wings', () => {
    const soldier = locked(place([]), 'soldier');
    soldier.go(5);
    expect(soldier.z).toBeGreaterThan(13 * 5);
    const { surface } = place([]), body = newBody('flyer', world(OX, OZ), 0), course = new Course();
    const step = (more: object): void => {
      const { look, right } = course.update(body, 0, DT);
      stepAnt(body, { moveX: 0, moveY: 1, look, right, sprint: true, pace: RUN_PACE, fly: false, lift: 0, ...more }, surface, DEFAULT_SETTINGS, DT);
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
