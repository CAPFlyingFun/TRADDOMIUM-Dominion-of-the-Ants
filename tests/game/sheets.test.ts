import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { mulberry32 } from '../../src/engine/world/random';
import { finestFor, patchesOf, SHEET_REACH, SheetPlan, type Patch } from '../../src/game/ground/Sheets';
import { SHEET_TEXELS } from '../../src/game/ground/paintFast';
import { GroundPaint } from '../../src/game/ground/paint';
import { GroundShape } from '../../src/game/ground/shape';
import { SHEETS } from '../../src/game/settings';

const { side, count } = SHEETS;
const mod = (a: number): number => ((a % side) + side) % side;

/** A sheet that remembers which dot of the island each of its own was painted for. */
class Painted {
  readonly ix = new Int32Array(side * side).fill(-1);
  readonly iz = new Int32Array(side * side).fill(-1);
  paint(patches: readonly Patch[]): number {
    let dots = 0;
    for (const p of patches) {
      expect(Math.min(p.x, p.y)).toBeGreaterThanOrEqual(0);
      expect(Math.max(p.x + p.wide, p.y + p.high)).toBeLessThanOrEqual(side);
      dots += p.wide * p.high;
      for (let v = 0; v < p.high; v += 1) {
        for (let u = 0; u < p.wide; u += 1) {
          this.ix[(p.y + v) * side + p.x + u] = p.ix + u;
          this.iz[(p.y + v) * side + p.x + u] = p.iz + v;
        }
      }
    }
    return dots;
  }
  /** How many of the dots in the window aren't what should lie there. */
  wrong(plan: SheetPlan): number {
    let n = 0;
    for (let z = plan.iz; z < plan.iz + side; z += 1) {
      for (let x = plan.ix; x < plan.ix + side; x += 1) {
        const at = mod(z) * side + mod(x);
        if (this.ix[at] !== x || this.iz[at] !== z) n += 1;
      }
    }
    return n;
  }
}

describe('a sheet of painted ground', () => {
  it('is cut where it goes round, and only there', () => {
    expect(patchesOf(5, 7, 10, 20)).toEqual([{ x: 5, y: 7, wide: 10, high: 20, ix: 5, iz: 7 }]);
    const over = patchesOf(side - 4, -3, 10, 8);
    expect(over).toHaveLength(4);
    expect(over.reduce((n, p) => n + p.wide * p.high, 0)).toBe(80);
  });

  it('has all round her painted however she walks, and paints no more than what is new', () => {
    const texel = SHEET_TEXELS[0], plan = new SheetPlan(texel), sheet = new Painted(), random = mulberry32(7);
    let x = 2_551_015.3, z = -914_692.1, dots = 0, gone = 0;
    plan.follow(world(x, z));
    expect(plan.ready).toBe(false);
    while (!plan.ready) sheet.paint(plan.goOn(SHEETS.dots));
    expect(sheet.wrong(plan)).toBe(0);
    for (let i = 0; i < 260; i += 1) {
      const turn = Math.floor(i / 40) * 2.2, step = 0.05 + 0.1 * random();
      x += Math.cos(turn) * step;
      z += Math.sin(turn) * step;
      gone += Math.abs(Math.cos(turn) * step) + Math.abs(Math.sin(turn) * step);
      dots += sheet.paint(plan.follow(world(x, z)));
      // What is to be looked at is always on it.
      const reach = SHEET_REACH[0] / texel;
      for (const [at, from] of [[x / texel, plan.ix], [z / texel, plan.iz]]) {
        expect(at - reach).toBeGreaterThan(from + 1);
        expect(at + reach).toBeLessThan(from + side - 1);
      }
    }
    expect(sheet.wrong(plan)).toBe(0);
    expect(dots).toBeLessThan((gone / texel + SHEETS.move * 14) * side);
    // Standing still, and swaying a little, takes nothing.
    for (let i = 0; i < 50; i += 1) expect(plan.follow(world(x + 0.01 * random(), z)).length === 0 || i === 0).toBe(true);
  });

  it('goes on with a painting while she walks, and begins anew when she is somewhere else', () => {
    const plan = new SheetPlan(SHEET_TEXELS[2]), sheet = new Painted();
    let x = 100;
    plan.follow(world(x, 50));
    while (!plan.ready) {
      sheet.paint([...plan.follow(world(x, 50)), ...plan.goOn(SHEETS.dots)]);
      x += 0.4;
    }
    expect(sheet.wrong(plan)).toBe(0);
    // Painted over in another look it can be looked at all the while.
    plan.renew();
    plan.goOn(SHEETS.dots);
    expect(plan.ready).toBe(true);
    expect(plan.rows).toBeLessThan(side);
    expect(plan.follow(world(x + 5000, 50))).toEqual([]);
    expect([plan.ready, plan.rows]).toEqual([false, 0]);
  });

  it('rests while she goes too fast for it, the finest first', () => {
    expect(finestFor(4, count - 1)).toBe(0);
    // A Flyer at a Rush is not.
    expect(finestFor(11.2, 0)).toBe(0);
    expect(finestFor(20, 0)).toBe(1);
    expect(finestFor(70, 0)).toBeGreaterThan(2);
    expect(finestFor(1e6, 0)).toBe(count - 1);
    // One that rests is taken up again a bit later than it was let go.
    const edge = SHEET_TEXELS[0] * SHEETS.fast * 0.9;
    expect([finestFor(edge, 0), finestFor(edge, 1)]).toEqual([0, 1]);
  });
});

describe('what the ground round her wears', () => {
  const chip = (): { gl: THREE.WebGLRenderer; drawn: () => number } => {
    let drawn = 0;
    const gl = { autoClear: true, domElement: new EventTarget(), getRenderTarget: () => null, setRenderTarget: () => undefined, render: () => { drawn += 1; } };
    return { gl: gl as unknown as THREE.WebGLRenderer, drawn: () => drawn };
  };
  const eye = new THREE.Vector3(-3, 2, 0), at = world(500, 700);

  it('is worked out until all of it is painted, read off the sheets while she is low, and worked out again higher up', () => {
    const paint = new GroundPaint(new GroundShape(() => ({ kind: 'grassland', slopeDegrees: 0 }) as never)), { gl, drawn } = chip(), { sheets } = paint;
    const frames = (n: number, above: number, speed = 0): string => {
      const seen: string[] = [];
      for (let i = 0; i < n; i += 1) {
        paint.moveTo(at, 10);
        sheets.update(above, speed, 1 / 60);
        paint.ahead(gl, eye);
        expect(sheets.dots).toBeLessThanOrEqual(SHEETS.dots);
        if (seen.at(-1) !== paint.style) seen.push(paint.style);
      }
      return seen.join(' ');
    };
    expect(sheets.bytes).toBe(0);
    expect(frames(20, 0)).toBe('each');
    expect(sheets.bytes).toBe(side * side * 8 * count);
    expect(frames(60, 0)).toBe('each both sheets');
    const all = drawn();
    // Standing there costs nothing more.
    expect(frames(30, 0)).toBe('sheets');
    expect(drawn()).toBe(all);
    // A hop is not high, and between the two heights it stays as it is.
    expect(frames(10, 1.6)).toBe('sheets');
    expect(frames(10, 4)).toBe('sheets');
    expect(frames(40, 6)).toBe('both each');
    expect(frames(40, 4)).toBe('each');
    expect(frames(40, 2)).toBe('both sheets');
    // At a flyer's speed it is worked out too.
    expect(frames(40, 2, 70)).toBe('both each');
    // High up nothing is painted.
    frames(60, 0);
    sheets.rest();
    expect(paint.style).toBe('each');
    // And its place on the chip can be had back.
    sheets.letGo();
    expect(sheets.bytes).toBe(0);
    paint.dispose();
  });

  it('is not painted for nothing under a Flyer in fast flight, and is there soon after she has landed', () => {
    const paint = new GroundPaint(new GroundShape(() => ({ kind: 'grassland', slopeDegrees: 0 }) as never)), { gl } = chip(), { sheets } = paint;
    let x = 500;
    const fly = (n: number, above: number, speed: number, until = ''): number => {
      for (let i = 0; i < n; i += 1) {
        x += speed / 20;
        paint.moveTo(world(x, 700), 10);
        sheets.update(above, speed, 1 / 20);
        paint.ahead(gl, eye);
        if (paint.style === until) return i + 1;
      }
      return n;
    };
    // At 20 frames a second, as on Joshua's phone.
    expect(fly(60, 0, 0, 'sheets')).toBeLessThan(50);
    fly(20, 8, 50);
    const before = sheets.allDots;
    fly(200, 8, 50);
    // It was 200,000 and more, none of which was ever looked at.
    expect((sheets.allDots - before) / 200).toBeLessThan(40_000);
    expect(paint.style).toBe('each');
    expect(fly(60, 0, 0, 'sheets')).toBeLessThan(38);
    // At a Rush, and at only 15 frames a second, all of them keep up.
    for (let i = 0; i < 90; i += 1) {
      x += 11.2 / 15;
      paint.moveTo(world(x, 700), 10);
      sheets.update(0, 11.2, 1 / 15);
      paint.ahead(gl, eye);
      expect([paint.style, sheets.plans.every((p) => p.ready)]).toEqual(['sheets', true]);
      expect(sheets.dots).toBeLessThan(SHEETS.dots * 3);
    }
    paint.dispose();
  });

  it('is there within three quarters of a second of a landing out of full flight, however few frames that is, and she is slow for no longer', () => {
    for (const fps of [13, 20, 30, 60]) {
      const paint = new GroundPaint(new GroundShape(() => ({ kind: 'grassland', slopeDegrees: 0 }) as never)), { gl } = chip(), { sheets } = paint, dt = 1 / fps;
      let x = 500, speed = 70, t = 0;
      const frame = (above: number, going: number, told: number): void => {
        x += going * dt;
        paint.moveTo(world(x, 700), 10);
        sheets.update(above, told, dt);
        paint.ahead(gl, eye);
      };
      for (let i = 0; i < 40; i += 1) frame(30, 70, 70);
      for (; paint.style !== 'sheets' && t < 5; t += dt) {
        // As `GroundDetail.pace` forgets how fast she flew.
        speed = Math.max(3.5, speed * Math.exp(-12 * dt));
        frame(0, 3.5, speed);
        expect(sheets.dots).toBeLessThan(SHEETS.most * 1.5);
      }
      expect(t).toBeLessThan(0.8);
      frame(0, 3.5, 3.5);
      expect(sheets.dots).toBeLessThan(SHEETS.dots * 2);
      paint.dispose();
    }
  });

  it('rests all but the widest while she sits on a plant or hovers over the ground', () => {
    const paint = new GroundPaint(new GroundShape(() => ({ kind: 'grassland', slopeDegrees: 0 }) as never)), { gl } = chip(), { sheets } = paint;
    for (let i = 0; i < 60; i += 1) {
      paint.moveTo(at, 20);
      sheets.update(SHEETS.from + 3, 0, 1 / 30);
      paint.ahead(gl, eye);
    }
    expect(sheets.plans.map((p) => p.ready)).toEqual([false, false, false, false, false, true, true]);
    expect(sheets.dots).toBe(0);
    paint.dispose();
  });

  it('is painted anew when what it is made of changes', () => {
    const paint = new GroundPaint(new GroundShape(() => ({ kind: 'grassland', slopeDegrees: 0 }) as never)), { gl } = chip(), { sheets } = paint;
    const go = (): void => {
      for (let i = 0; i < 80; i += 1) {
        paint.moveTo(at, 10);
        sheets.update(0, 0, 1 / 60);
        paint.ahead(gl, eye);
      }
    };
    go();
    const all = sheets.allDots;
    go();
    expect(sheets.allDots).toBe(all);
    paint.dug(3, 4, 20, []);
    go();
    expect(sheets.allDots).toBe(all * 2);
    // While the pictures come up nothing is, and once when they are there.
    paint.uniforms.uPhoto.value = 0.4;
    go();
    expect(sheets.allDots).toBe(all * 2);
    paint.uniforms.uPhoto.value = 1;
    go();
    expect(sheets.allDots).toBe(all * 3);
    paint.dispose();
  });
});
