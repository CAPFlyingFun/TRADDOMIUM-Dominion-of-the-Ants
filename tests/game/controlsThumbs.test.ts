import { describe, expect, it } from 'vitest';
import { Pacing, PACING } from '../../src/game/controls/pacing';
import type { Glass } from '../../src/game/controls/glass';
import { freeSpot, inside, onTop, type Room, type Spot } from '../../src/game/controls/room';
import { LOCK_LANE, placeStick, ringOf, shareOfPush, STICK_RADIUS, STICK_SIZE, Thumbs } from '../../src/game/controls/thumbs';

const R = STICK_RADIUS * STICK_SIZE;
const drag = (t: Thumbs) => {
  const out = { turn: 0, tilt: 0, zoom: 1 };
  t.take(out);
  return out;
};

describe('the five rings, as in Motherlands', () => {
  const DT = 1 / 60;
  const hold = (p: Pacing, reach: number, seconds: number, most = 5, dt = DT): number => {
    for (let t = 0; t < seconds - 1e-9; t += dt) p.step(0, reach, most, dt);
    return p.level;
  };

  it('are a fifth of the way to the rim each, and past the rim is the last', () => {
    expect([0, 0.19, 0.2, 0.39, 0.4, 0.6, 0.79, 0.8, 1, 3].map(ringOf)).toEqual([0, 0, 1, 1, 2, 3, 3, 4, 4, 4]);
  });

  it('stop her, ease her down, hold, build up slowly and build up quickly', () => {
    const p = new Pacing();
    // Any push at all sets her off at a creep, and the outer ring adds a pace each 0.3 s.
    expect(p.step(0, 1, 5, DT)).toBeLessThan(1.06);
    expect(hold(p, 1, 2 * PACING.fastUp - DT)).toBeCloseTo(3, 1);
    // The middle ring keeps what she has, for as long as it is held.
    const kept = hold(p, 0.5, 60);
    expect(kept).toBeCloseTo(3, 1);
    expect(hold(p, 0.7, PACING.slowUp)).toBeCloseTo(kept + 1, 1);
    expect(hold(p, 0.3, PACING.down)).toBeCloseTo(kept, 1);
    // Never below a creep while it is pushed, and nothing at all in the middle.
    expect(hold(p, 0.3, 10)).toBe(1);
    expect(hold(p, 0.1, DT)).toBe(0);
  });

  it('build up to the pace that was chosen and never past it, however long the stick is held', () => {
    for (let most = 1; most <= 5; most++) {
      const p = new Pacing();
      for (let i = 0; i < 60 * 120; i++) expect(p.step(0, 1, most, DT)).toBeLessThanOrEqual(most);
      expect(p.level).toBe(most);
    }
    // From standing to a march in 0.9 s and a rush in 1.2, at any frame rate: twice as quick as Motherlands' people (Joshua, v3.0.6).
    for (const dt of [1 / 120, 1 / 60, 1 / 20]) {
      const p = new Pacing();
      expect(hold(p, 1, 0.8, 5, dt)).toBeLessThan(4);
      expect(hold(p, 1, 0.5, 5, dt)).toBe(5);
    }
  });

  it('ease her down to a slower pace chosen on the way, a pace a second, and never up meanwhile', () => {
    const p = new Pacing();
    hold(p, 1, 5);
    let was = p.level;
    for (let i = 0; i < 60; i++) {
      const now = p.step(0, 1, 2, DT);
      expect(now).toBeLessThan(was);
      was = now;
    }
    expect(was).toBeCloseTo(5 - 1 / PACING.tooFast, 1);
    expect(hold(p, 1, 5, 2)).toBe(2);
  });

  it('cost her a pace for turning right round, and nothing for a bend', () => {
    const p = new Pacing();
    hold(p, 0.5, 1);
    p.level = 4;
    p.step(0.5, 0, 5, DT);
    expect(p.level).toBe(4);
    p.step(-0.5, 0, 5, DT);
    expect(p.level).toBe(3);
    p.level = 1;
    p.step(0.5, 0, 5, DT);
    expect(p.level).toBe(1);
  });

  it('go on from what her wings were doing when she lands', () => {
    const p = new Pacing();
    p.carryOn(4);
    expect(p.step(0, 0.5, 4, DT)).toBe(4);
  });

  it('are plain shares in the air: nothing in the middle, all of it at the rim', () => {
    expect([0, 0.2, 0.4, 0.6, 0.8, 1, 2].map((r) => Math.round(shareOfPush(r) * 100))).toEqual([0, 0, 25, 50, 75, 100, 100]);
  });
});

describe('where the stick stands', () => {
  const phone: Glass = { wide: 932, high: 430, left: 59, right: 59, top: 0, bottom: 21 };

  it('is where the thumb landed, wherever all of it fits', () => {
    for (const [x, y] of [[170, 280], [120, 200], [400, 250]]) expect(placeStick(x, y, STICK_SIZE, phone)).toEqual({ x, y, lockAt: LOCK_LANE.lock * R });
  });

  it('is never so near an edge that a part of it or its padlock is off the glass', () => {
    for (const glass of [phone, { ...phone, high: 330 }, { ...phone, wide: 667, high: 375 }]) {
      for (const size of [0.5, 0.75, 1]) {
        const r = STICK_RADIUS * size;
        for (let x = 0; x <= glass.wide; x += 40) {
          for (let y = 0; y <= glass.high; y += 30) {
            const at = placeStick(x, y, size, glass);
            expect(at.x - r).toBeGreaterThanOrEqual(0);
            expect(at.x + r).toBeLessThanOrEqual(glass.wide);
            expect(at.lockAt).toBeGreaterThan(1.3 * r);
            expect(at.y - at.lockAt - 0.32 * r).toBeGreaterThanOrEqual(0);
            expect(at.y + r).toBeLessThanOrEqual(glass.high - glass.bottom);
          }
        }
      }
    }
  });
});

describe('keeping clear of one another', () => {
  const phone: Glass = { wide: 932, high: 430, left: 59, right: 59, top: 0, bottom: 21 };
  const pill: Room = { left: 344, right: 588, top: 353, bottom: 397 };

  it('the stick comes to the thumb but never over the pace picker', () => {
    for (const size of [0.5, 0.75, 1]) {
      const r = STICK_RADIUS * size;
      for (let x = 0; x <= 932 * 0.45; x += 15) {
        for (let y = 0; y <= 430; y += 15) {
          const at = placeStick(x, y, size, phone, pill), free = placeStick(x, y, size, phone);
          expect(at.x + r <= pill.left || at.x - r >= pill.right || at.y + r <= pill.top || at.y - r >= pill.bottom).toBe(true);
          expect(at.x - r).toBeGreaterThanOrEqual(0);
          expect(at.y - at.lockAt - 0.3 * r).toBeGreaterThanOrEqual(0);
          // Where it wouldn't cover it, it is where it always was.
          if (!onTop({ ...free, w: 2 * r, h: 2 * r }, { x: 466, y: 375, w: 244, h: 44 }, 5)) expect(at).toEqual(free);
        }
      }
    }
  });

  const room: Room = { left: 59, top: 0, right: 873, bottom: 409 };
  const set: Spot[] = [{ x: 466, y: 375, w: 244, h: 44 }, { x: 823, y: 359, w: 72, h: 72 }, { x: 153, y: 317, w: 150, h: 150 }, { x: 466, y: 25, w: 236, h: 30 }];

  it('a control goes where it is wanted, or to the nearest place that is free', () => {
    expect(freeSpot({ x: 600, y: 200, w: 72, h: 72 }, set, room)).toEqual({ x: 600, y: 200, w: 72, h: 72 });
    for (let x = 0; x < 932; x += 37) {
      for (let y = 0; y < 430; y += 31) {
        const want = { x, y, w: 90, h: 72 }, at = freeSpot(want, set, room)!;
        expect(at).not.toBeNull();
        expect(set.some((o) => onTop(at, o))).toBe(false);
        expect(at.x - 45 >= room.left && at.x + 45 <= room.right && at.y - 36 >= room.top && at.y + 36 <= room.bottom).toBe(true);
        // No farther than it had to: past the biggest thing in the way, and no more.
        const first = inside(want, room);
        expect(Math.hypot(at.x - first.x, at.y - first.y)).toBeLessThan(180);
      }
    }
  });

  it('and is told when there is no such place', () => {
    expect(freeSpot({ x: 400, y: 200, w: 900, h: 50 }, [], room)).toBeNull();
    expect(freeSpot({ x: 400, y: 200, w: 500, h: 380 }, set, room)).toBeNull();
  });
});

describe('two thumbs at once', () => {
  it('steers with the left while the right looks', () => {
    const t = new Thumbs();
    expect(t.down(1, 150, 250, true)).toBe('stick');
    expect(t.down(2, 650, 200, false)).toBe('look');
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
    t.down(1, 600, 200, false);
    t.move(1, 640, 200);
    expect(drag(t).turn).toBeGreaterThan(0);
    expect(drag(t).turn).toBe(0);
  });

  it('puts the stick where the thumb lands and leaves it there, however far the thumb goes', () => {
    const t = new Thumbs();
    t.lockAt = LOCK_LANE.lock * R;
    t.down(1, 150, 250, true);
    // Out and back every way there is, past the padlock too.
    for (let a = 0; a < 360; a += 5) {
      for (const far of [30, R, 110, 190, 60]) {
        t.move(1, 150 + Math.sin((a * Math.PI) / 180) * far, 250 - Math.cos((a * Math.PI) / 180) * far);
        expect(t.stick).toMatchObject({ fromX: 150, fromY: 250, lockAt: t.lockAt });
        const d = t.drag({ x: 0, y: 0 });
        expect(Math.hypot(d.x, d.y)).toBeCloseTo(far / R, 9);
        // The drawn thumb never leaves the rim, but for the lane.
        const n = t.nub({ x: 0, y: 0 });
        expect(Math.hypot(n.x, n.y)).toBeLessThanOrEqual((a <= 55 || a >= 305 ? LOCK_LANE.lock : 1) + 1e-9);
      }
    }
    // The next thumb puts it somewhere else.
    t.up(1);
    t.down(2, 90, 300, true);
    expect(t.stick).toMatchObject({ fromX: 90, fromY: 300 });
  });

  it('takes a tap on a pace for a tap, and a slide that began on one for the stick', () => {
    const t = new Thumbs();
    expect(t.down(1, 240, 300, true, 'pace-rush')).toBe('button');
    expect(t.move(1, 244, 303)).toBe(false);
    expect(t.tapping(1)).toBe('pace-rush');
    expect(t.move(1, 244, 280)).toBe(true);
    expect(t.tapping(1)).toBe('');
    expect(t.held('pace-rush')).toBe(false);
    expect(t.stick).toMatchObject({ fromX: 240, fromY: 300, x: 244, y: 280 });
    expect(drag(t).turn).toBe(0);
    // With a thumb on the stick already, it looks round like any other button.
    expect(t.down(2, 260, 200, true, 'pace-creep')).toBe('button');
    expect(t.move(2, 300, 200)).toBe(false);
    t.move(2, 340, 200);
    expect(drag(t).turn).toBeGreaterThan(0.1);
    expect(t.stick).toMatchObject({ fromX: 240 });
  });

  it('ignores a palm on the stick side, and gives a touch that isn’t the stick’s to looking', () => {
    const t = new Thumbs();
    t.down(1, 100, 200, true);
    expect(t.down(2, 40, 300, true)).toBeNull();
    t.move(2, 90, 300);
    expect(t.stick).toMatchObject({ x: 100, y: 200 });
    expect(drag(t).turn).toBe(0);
    expect(new Thumbs().down(1, 100, 200, false)).toBe('look');
  });

  it('zooms with a pinch, without turning, and hands back to looking without a jump', () => {
    const t = new Thumbs();
    t.down(1, 550, 200, false);
    t.down(2, 650, 200, false);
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
    expect(t.down(1, 700, 300, false, 'rise')).toBe('button');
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
    t.down(1, 100, 200, true);
    t.down(2, 700, 300, false, 'sink');
    t.move(1, 100, 150);
    t.clear();
    expect(t.stick).toBeNull();
    expect(t.held('sink')).toBe(false);
    t.move(1, 100, 120);
    expect(t.stick).toBeNull();
    expect(drag(t)).toEqual({ turn: 0, tilt: 0, zoom: 1 });
  });
});
