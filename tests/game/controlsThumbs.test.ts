import { describe, expect, it } from 'vitest';
import { DEAD_ZONE, paceOfPush, pushOf, RUN_FROM, RUN_PACE, SprintLatch, STICK_REACH, Thumbs } from '../../src/game/controls/thumbs';

const WIDE = 844;
const drag = (t: Thumbs) => {
  const out = { turn: 0, tilt: 0, zoom: 1 };
  t.take(out);
  return out;
};

describe('how far the stick is pushed', () => {
  it('ignores a resting thumb and answers just past the dead zone with a creep, not a jump', () => {
    expect(paceOfPush(0)).toBe(0);
    expect(paceOfPush(DEAD_ZONE)).toBe(0);
    expect(paceOfPush(DEAD_ZONE + 0.02)).toBeGreaterThan(0);
    expect(paceOfPush(DEAD_ZONE + 0.02)).toBeLessThan(0.03);
  });

  it('walks at half and runs near the rim', () => {
    // On a worker at 18 cm/s that is about 5 and 13.5 cm/s.
    const half = paceOfPush(0.5) * RUN_PACE * 18;
    expect(half).toBeGreaterThan(3.5);
    expect(half).toBeLessThan(7);
    expect(paceOfPush(RUN_FROM)).toBe(1);
    expect(paceOfPush(1)).toBe(1);
  });

  it('never slows down for a harder push', () => {
    for (const sprinting of [false, true]) {
      for (let r = 0.01; r <= 1.2; r += 0.01) expect(paceOfPush(r, sprinting)).toBeGreaterThanOrEqual(paceOfPush(r - 0.01, sprinting));
    }
  });

  it('is all out at half a push while sprinting', () => {
    expect(paceOfPush(0.6, true)).toBe(1);
  });

  it('keeps the direction and calls up on the screen forward', () => {
    const p = pushOf(30, -40, { x: 0, y: 0 });
    expect(p.x).toBeGreaterThan(0);
    expect(p.y).toBeGreaterThan(0);
    expect(p.y / p.x).toBeCloseTo(40 / 30, 6);
    expect(Math.hypot(p.x, p.y)).toBeCloseTo(paceOfPush(50 / STICK_REACH), 6);
    expect(pushOf(0, 0, p)).toEqual({ x: 0, y: 0 });
  });
});

describe('sprint', () => {
  it('stays on after a tap and goes off when the stick is let go', () => {
    const s = new SprintLatch();
    expect(s.update(true, false)).toBe(false);
    s.tap();
    for (let i = 0; i < 100; i++) expect(s.update(true, false)).toBe(true);
    expect(s.update(false, false)).toBe(false);
    expect(s.update(true, false)).toBe(false);
  });

  it('goes off on a second tap', () => {
    const s = new SprintLatch();
    s.tap();
    s.update(true, false);
    s.tap();
    expect(s.update(true, false)).toBe(false);
  });

  it('tapped while standing, waits for her to set off', () => {
    const s = new SprintLatch();
    s.tap();
    for (let i = 0; i < 60; i++) s.update(false, false);
    expect(s.update(true, false)).toBe(true);
  });

  it('goes off when she runs out of breath and does not come back by itself', () => {
    const s = new SprintLatch();
    s.tap();
    s.update(true, false);
    expect(s.update(true, true)).toBe(false);
    expect(s.update(true, false)).toBe(false);
  });
});

describe('two thumbs at once', () => {
  it('steers with the left while the right looks', () => {
    const t = new Thumbs();
    expect(t.down(1, 150, 250, WIDE)).toBe('stick');
    expect(t.down(2, 650, 200, WIDE)).toBe('look');
    t.move(1, 150, 210);
    t.move(2, 700, 190);
    expect(t.stick).toMatchObject({ fromX: 150, fromY: 250, x: 150, y: 210 });
    const d = drag(t);
    expect(d.turn).toBeGreaterThan(0.2);
    expect(d.tilt).toBeLessThan(0);
    expect(d.zoom).toBe(1);
    // Each lifts on its own.
    t.up(2);
    expect(t.stick).not.toBeNull();
    t.up(1);
    expect(t.stick).toBeNull();
  });

  it('gives a drag out once', () => {
    const t = new Thumbs();
    t.down(1, 600, 200, WIDE);
    t.move(1, 640, 200);
    expect(drag(t).turn).toBeGreaterThan(0);
    expect(drag(t).turn).toBe(0);
  });

  it('puts the stick where the thumb lands and leaves it there, however far the thumb goes', () => {
    const t = new Thumbs();
    t.laneOpen = true;
    t.down(1, 150, 250, WIDE);
    const { lockAt } = t.stick!;
    // Out and back every way there is, past the padlock too.
    for (let a = 0; a < 360; a += 5) {
      for (const far of [30, STICK_REACH, 110, 190, 60]) {
        t.move(1, 150 + Math.sin((a * Math.PI) / 180) * far, 250 - Math.cos((a * Math.PI) / 180) * far);
        expect(t.stick).toMatchObject({ fromX: 150, fromY: 250, lockAt });
        // The drawn thumb never leaves the rim, but for the lane.
        const n = t.nub({ x: 0, y: 0 });
        expect(Math.hypot(n.x, n.y)).toBeLessThanOrEqual((a <= 55 || a >= 305 ? lockAt : STICK_REACH) + 1e-9);
      }
    }
    // A push beyond the rim is a full one, and no more.
    t.move(1, 150 + 190, 250);
    expect(pushOf(t.stick!.x - t.stick!.fromX, 0, { x: 0, y: 0 }).x).toBe(1);
    // The next thumb puts it somewhere else.
    t.up(1);
    t.down(2, 90, 300, WIDE);
    expect(t.stick).toMatchObject({ fromX: 90, fromY: 300 });
  });

  it('ignores a palm on the stick side, and never gives a mouse the stick', () => {
    const t = new Thumbs();
    t.down(1, 100, 200, WIDE);
    expect(t.down(2, 40, 300, WIDE)).toBeNull();
    t.move(2, 90, 300);
    expect(t.stick).toMatchObject({ x: 100, y: 200 });
    expect(drag(t).turn).toBe(0);
    expect(new Thumbs().down(1, 100, 200, WIDE, '', false)).toBe('look');
  });

  it('zooms with a pinch, without turning, and hands back to looking without a jump', () => {
    const t = new Thumbs();
    t.down(1, 550, 200, WIDE);
    t.down(2, 650, 200, WIDE);
    t.move(1, 500, 200);
    t.move(2, 700, 200);
    let d = drag(t);
    // Fingers twice as far apart: half as far away.
    expect(d.zoom).toBeCloseTo(0.5, 6);
    expect(d.turn).toBe(0);
    t.up(1);
    t.move(2, 705, 200);
    d = drag(t);
    expect(d.zoom).toBe(1);
    expect(d.turn).toBeGreaterThan(0);
    expect(d.turn).toBeLessThan(0.05);
  });

  it('lets a finger on a button look as well, once it has clearly slid', () => {
    const t = new Thumbs();
    expect(t.down(1, 700, 300, WIDE, 'rise')).toBe('button');
    t.move(1, 704, 303);
    expect(drag(t).turn).toBe(0);
    t.move(1, 720, 300);
    expect(drag(t).turn).toBe(0);
    t.move(1, 740, 300);
    expect(drag(t).turn).toBeGreaterThan(0.05);
    expect(t.held('rise')).toBe(true);
    t.up(1);
    expect(t.held('rise')).toBe(false);
  });

  it('lets go of everything at once, and a finger still down has to land again', () => {
    const t = new Thumbs();
    t.down(1, 100, 200, WIDE);
    t.down(2, 700, 300, WIDE, 'sink');
    t.move(1, 100, 150);
    t.clear();
    expect(t.stick).toBeNull();
    expect(t.held('sink')).toBe(false);
    t.move(1, 100, 120);
    expect(t.stick).toBeNull();
    expect(drag(t)).toEqual({ turn: 0, tilt: 0, zoom: 1 });
  });
});
