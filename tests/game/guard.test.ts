/** Guardians on the real ground: how they keep near her, what they do when there is a fight, and how they go home. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newBody } from '../../src/game/ants/body';
import { notesOf } from '../../src/game/ants/notes';
import { RUSH, speedAt } from '../../src/game/ants/paces';
import { sprintSpeedOf } from '../../src/game/ants/kinds';
import { GUARD_NUMBERS } from '../../src/game/guard/contract';
import { Company } from '../../src/game/guard/follow';
import { isOwn } from '../../src/game/guard/Guards';
import type { Hunt } from '../../src/game/fight/contract';
import { normalize } from '../../src/game/vec';
import { grownLife } from '../../src/game/life/life';
import { mostOf } from '../../src/game/life/stats';
import { HOLD_MS } from '../../src/game/net/Host';
import { STEPS_PER_CM } from '../../src/game/net/pose';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { apart, DT, floor, gapOf, heightAt, holds, laid, nest, offHome, QUIET, site, Some, v3, type Player } from './guardRig';

const { view, calm, leash } = GUARD_NUMBERS;
/** How near somebody comes to the line from the eye to her, cm: less than nothing is before her. */
function offView(p: Player, at: { at: { wx: number; wz: number }; height: number }): number {
  const { eye, her } = p, d = [her.at.wx - eye.at.wx, her.height + 0.1 - eye.height, her.at.wz - eye.at.wz], q = [at.at.wx - eye.at.wx, at.height + 0.1 - eye.height, at.at.wz - eye.at.wz];
  const t = Math.min(1, Math.max(0, (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)));
  return Math.hypot(q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t);
}

describe('going with her', () => {
  it('keeps them loosely behind her with room between, never ahead, out of the view and out of her way, on their own feet', async () => {
    const s = new Some(true), p = await s.join('p-anna');
    await s.run(1);
    expect(p.guards.doings.map((d) => d.kind).sort()).toEqual(['soldier', 'worker', 'worker']);
    const before = { far: 0, n: 0, ahead: 0, behind: 0, view: 0, way: 0, near: Infinity, gap: 0, jump: 0, close: Infinity }, last = new Map<string, { wx: number; wz: number; h: number }>();
    const ways = [offHome(150, 90), offHome(120, -60), offHome(60, -90), offHome(-70, -80), offHome(-90, 60), offHome(70, 95)];
    const look = (): void => {
      const { doings } = p.guards;
      for (const { body: b, name } of doings) {
        const d = apart(b, p.her), was = last.get(name);
        before.gap = Math.max(before.gap, gapOf(b));
        if (was !== undefined) before.jump = Math.max(before.jump, Math.hypot(b.at.wx - was.wx, b.height - was.h, b.at.wz - was.wz));
        last.set(name, { wx: b.at.wx, wz: b.at.wz, h: b.height });
        if (p.goes === null) continue;
        const dx = b.at.wx - p.her.at.wx, dz = b.at.wz - p.her.at.wz, { x, z } = p.goes, ahead = (dx * x + dz * z) / Math.hypot(x, z);
        before.n += 1;
        before.far += d;
        before.near = Math.min(before.near, d);
        if (offView(p, b) < view.clear * 0.6) before.view += 1;
        if (ahead > 1) before.ahead += 1;
        if (ahead < -1) before.behind += 1;
        if (ahead > 0.3 && ahead < 3 && Math.abs(dx * z - dz * x) / Math.hypot(x, z) < 0.6) before.way += 1;
      }
      for (const a of doings) for (const b of doings) if (a !== b) before.close = Math.min(before.close, apart(a.body, b.body));
    };
    for (const [i, to] of ways.entries()) {
      p.pace = i % 2 === 0 ? 4 : i === 3 ? RUSH : 3;
      while (Math.hypot(to.wx - p.her.at.wx, to.wz - p.her.at.wz) > 4 && before.n < 60_000) {
        p.toward(to);
        await s.run(0.5, look);
      }
      p.goes = null;
      await s.run(3, look);
    }
    console.log('walk', JSON.stringify({ ...before, far: before.far / before.n, view: before.view / before.n, way: before.way / before.n, ahead: before.ahead / before.n, behind: before.behind / before.n }), p.guards.doings.map((d) => d.tale.length));
    expect(before.far / before.n).toBeLessThan(7);
    expect(before.near).toBeGreaterThan(0.2);
    expect(before.close).toBeGreaterThan(0.2);
    expect(before.view / before.n).toBeLessThan(0.03);
    expect(before.way / before.n).toBeLessThan(0.03);
    // Nobody leads her: only where she turns round one may be ahead for a moment (Joshua, 2026-12-27).
    expect(before.ahead / before.n).toBeLessThan(0.08);
    expect(before.behind / before.n).toBeGreaterThan(0.8);
    expect(before.jump).toBeLessThan(sprintSpeedOf('worker', DEFAULT_SETTINGS) * DT * 1.6);
    expect(p.guards.doings.every((d) => d.tale.length === 0)).toBe(true);
  }, 60_000);

  it('over leaves, sticks and stones they keep up with her, on top of them', async () => {
    const from = offHome(70, 40), to = { wx: from.wx + 220, wz: from.wz + 60 }, l = Math.hypot(220, 60), x = 220 / l, z = 60 / l, any = (n: number): number => (Math.sin(n * 127.1) * 43758.5453) % 1;
    // Something every four centimetres, on either side of her way and across it: a leaf that lies hollow, a stick, a stone.
    for (let i = 0; i < 52; i += 1) {
      const along = 8 + i * 4, off = any(i) * 4.5, wx = from.wx + x * along - z * off, wz = from.wz + z * along + x * off, y = heightAt({ wx, wz } as never), a = any(i + 99) * 3, side = v3(Math.cos(a), 0, Math.sin(a));
      if (i % 3 === 0) laid.push({ shape: 'slab', kind: 'leaf', x: wx, y: y + 0.36, z: wz, hx: 2.6, hy: 0.015, hz: 1.7, round: 0.01, side, up: normalize(v3(-side.z * 0.12, 1, side.x * 0.12)) });
      else if (i % 3 === 1) laid.push({ shape: 'capsule', kind: 'wood', ax: wx - side.x * 4, ay: heightAt({ wx: wx - side.x * 4, wz: wz - side.z * 4 } as never) + 0.3, az: wz - side.z * 4, bx: wx + side.x * 4, by: heightAt({ wx: wx + side.x * 4, wz: wz + side.z * 4 } as never) + 0.3, bz: wz + side.z * 4, ra: 0.35, rb: 0.3 });
      else laid.push({ shape: 'ellipsoid', kind: 'rock', x: wx, y: y + 0.4, z: wz, rx: 1.1, ry: 0.8, rz: 0.9, side, up: v3(0, 1, 0) });
    }
    try {
      const s = new Some(true), p = await s.join('p-anna', { at: from });
      await s.run(12);
      const was = { n: 0, near: 0, far: 0, over: 0, under: 0, jump: 0, gap: 0, t: 0 }, last = new Map<string, { wx: number; wz: number; h: number }>();
      p.over = true;
      while (Math.hypot(to.wx - p.her.at.wx, to.wz - p.her.at.wz) > 12 && was.t < 60) {
        p.toward(to as never);
        await s.run(0.5, () => {
          was.t += DT;
          p.guards.doings.forEach(({ body: b, name }) => {
            const d = apart(b, p.her), o = last.get(name), h = b.height - heightAt(b.at);
            was.n += 1;
            was.far = Math.max(was.far, d);
            if (d < 6) was.near += 1;
            if (h > 0.12) was.over += 1;
            if (b.up.y < 0) was.under += 1;
            was.gap = Math.max(was.gap, gapOf(b));
            if (o !== undefined) was.jump = Math.max(was.jump, Math.hypot(b.at.wx - o.wx, b.height - o.h, b.at.wz - o.wz));
            last.set(name, { wx: b.at.wx, wz: b.at.wz, h: b.height });
          });
        });
      }
      console.log('over things', JSON.stringify({ ...was, near: was.near / was.n, over: was.over / was.n, under: was.under / was.n }));
      expect(was.t).toBeLessThan(60);
      // It is over things that they went.
      expect(was.over / was.n).toBeGreaterThan(0.15);
      expect(was.near / was.n).toBeGreaterThan(0.95);
      expect(was.far).toBeLessThan(10);
      expect(was.under / was.n).toBeLessThan(0.02);
      // On foot: no farther in a tick than she can run in it, and nobody up in the air.
      expect(was.jump).toBeLessThan(sprintSpeedOf('worker', DEFAULT_SETTINGS) * DT * 1.3);
      expect(was.gap).toBeLessThan(0.6);
    } finally {
      laid.length = 0;
    }
  }, 60_000);

  it('on a leaf or caught under one she is still on open ground, up a stem or in the nest she is not', () => {
    const company = new Company({ settings: DEFAULT_SETTINGS, heightAt: () => 0, isGood: () => true, isFree: () => true }), her = newBody('worker', offHome(70, 40), 0);
    const open = (height: number, up: number, under = false): boolean => {
      Object.assign(her, { height });
      her.up.y = up;
      company.lead(her, under, null, DT);
      return company.isOpen;
    };
    expect([open(0, 1), open(1.2, 1), open(0.4, -1), open(1.5, 0)]).toEqual([true, true, true, true]);
    expect([open(6, 0), open(0, 1, true)]).toEqual([false, false]);
  });

  it('through the nest one behind the other, and she can turn round', async () => {
    const s = new Some(true), begin = floor('queen'), p = await s.join('p-anna', begin);
    await s.run(1);
    expect(p.guards.doings.every(({ body }) => holds(body.at, body.height + 0.2))).toBe(true);
    // Along the ways of the nest and out of it.
    const m = nest.plan.mouths[0], here = (q: { at: { wx: number; wz: number }; height: number }) => v3(q.at.wx - site.at.wx, q.height - nest.base, q.at.wz - site.at.wz);
    const { path } = await import('./colonyRig');
    const steps = path.ways.between(here(begin), m.at), out = [...steps.map((q) => ({ at: offHome(q.x, q.z), y: nest.base + q.y })), { at: offHome(m.at.x + m.out.x * 14, m.at.z + m.out.z * 14), y: 0 }];
    let gap = 0, block = 0, n = 0;
    const walk = async (places: typeof out): Promise<void> => {
      for (const to of places) for (let i = 0; i < 80 && Math.hypot(to.at.wx - p.her.at.wx, to.at.wz - p.her.at.wz) > 1.2; i += 1) {
        p.toward(to.at);
        await s.run(0.1, () => {
          for (const { body } of p.guards.doings) {
            gap = Math.max(gap, gapOf(body));
            n += 1;
            if (offView(p, body) < 0.35) block += 1;
          }
        });
      }
    };
    await walk(out);
    expect(holds(p.her.at, p.her.height + 0.2)).toBe(false);
    p.goes = null;
    await s.run(8);
    console.log('out', p.far, p.guards.doings.map((d) => d.mode), { gap, block: block / n });
    for (const far of p.far) expect(far).toBeLessThan(8);
    expect(p.guards.doings.every(({ body }) => !holds(body.at, body.height + 0.2))).toBe(true);
    // Back in, and halfway down she turns round and comes out again.
    await walk([...out].reverse().slice(0, Math.ceil(out.length * 0.6)));
    await walk(out.slice(-Math.ceil(out.length * 0.6)));
    p.goes = null;
    await s.run(10);
    console.log('again', p.far, p.guards.doings.map((d) => [d.mode, d.tale.length]));
    for (const far of p.far) expect(far).toBeLessThan(9);
    expect(block / n).toBeLessThan(0.08);
  }, 60_000);

  it('when she stands they stand about, and when she lies down two do and one keeps watch', async () => {
    const s = new Some(true), p = await s.join('p-anna');
    await s.run(4);
    let moving = 0, n = 0;
    await s.run(30, () => {
      for (const { body } of p.guards.doings) {
        n += 1;
        if (body.speed > 0.2) moving += 1;
      }
    });
    // Now and then one shifts, and they are no statues.
    expect(moving / n).toBeGreaterThan(0.005);
    expect(moving / n).toBeLessThan(0.35);
    p.her.repose = 'rest';
    await s.run(8);
    expect(p.guards.doings.map((d) => [d.kind, d.doing, d.body.repose !== 'up']).sort()).toEqual([['soldier', 'guards', false], ['worker', 'rests', true], ['worker', 'rests', true]]);
    p.toward(offHome(150, 90));
    await s.run(4);
    expect(p.guards.doings.every((d) => d.aim === 'follows' && d.body.repose === 'up')).toBe(true);
  }, 30_000);

  it('up a stem and down again they come after her on it, and whoever is still up there comes down when she is', async () => {
    const at = offHome(70, 40), x = at.wx + 12, z = at.wz, foot = heightAt({ wx: x, wz: z } as never);
    laid.push({ shape: 'capsule', kind: 'plant', ax: x, ay: foot - 0.5, az: z, bx: x + 1.5, by: foot + 24, bz: z, ra: 0.35, rb: 0.3 });
    try {
      const s = new Some(true), p = await s.join('p-anna', { at }), was = { far: 0, gap: 0, top: 0, jump: 0 }, last = new Map<string, { at: { wx: number; wz: number }; height: number }>();
      await s.run(10);
      const look = (): void => p.guards.doings.forEach(({ body: b, name }) => {
        const o = last.get(name);
        was.far = Math.max(was.far, apart(b, p.her));
        was.gap = Math.max(was.gap, gapOf(b));
        was.top = Math.max(was.top, b.height - foot);
        if (o !== undefined) was.jump = Math.max(was.jump, Math.hypot(b.at.wx - o.at.wx, b.height - o.height, b.at.wz - o.at.wz));
        last.set(name, { at: b.at, height: b.height });
      });
      p.toward({ wx: x, wz: z } as never);
      await s.run(3.4, look);
      const { height } = p.her;
      expect(height - foot).toBeGreaterThan(6);
      p.goes = null;
      await s.run(4, look);
      expect(was.top).toBeGreaterThan(4);
      expect(Math.max(...p.far)).toBeLessThan(10);
      // Down: the camera looks along the stem.
      p.down = true;
      for (let i = 0; i < 100 && p.her.up.y < 0.9; i += 1) await s.run(0.1, look);
      p.down = false;
      p.goes = { x: p.her.at.wx - x, z: p.her.at.wz - z };
      await s.run(1, look);
      expect(p.her.height - heightAt(p.her.at)).toBeLessThan(0.1);
      p.goes = null;
      await s.run(6, look);
      console.log('stem', JSON.stringify(was), p.far.map((d) => d.toFixed(1)), p.guards.doings.map((d) => (d.body.height - heightAt(d.body.at)).toFixed(2)));
      expect(was.far).toBeLessThan(16);
      expect(was.gap).toBeLessThan(0.6);
      expect(was.jump).toBeLessThan(sprintSpeedOf('worker', DEFAULT_SETTINGS) * DT * 1.3);
      for (const { body: b } of p.guards.doings) expect(b.height - heightAt(b.at)).toBeLessThan(0.6);
      expect(Math.max(...p.far)).toBeLessThan(7);
    } finally {
      laid.length = 0;
    }
  }, 60_000);

  it('by a stone that is too high to climb over they go round it, and nobody takes a place inside it', async () => {
    const at = offHome(70, 40), x = at.wx + 26, z = at.wz + 2.5, foot = heightAt({ wx: x, wz: z } as never);
    laid.push({ shape: 'ellipsoid', kind: 'rock', x, y: foot + 2.5, z, rx: 5, ry: 4.5, rz: 4, side: v3(1, 0, 0), up: v3(0, 1, 0) });
    try {
      const s = new Some(true), p = await s.join('p-anna', { at });
      await s.run(10);
      let far = 0, high = 0, restless = 0, n = 0;
      const look = (): void => p.guards.doings.forEach(({ body: b }) => {
        far = Math.max(far, apart(b, p.her));
        high = Math.max(high, b.height - heightAt(b.at));
      });
      // Right past it, stopping beside it.
      for (const to of [{ wx: x - 2, wz: z - 4.6 }, { wx: x + 2, wz: z - 4.6 }, { wx: x + 6, wz: z }, { wx: x + 2, wz: z + 4.8 }, { wx: x + 40, wz: z + 5 }]) {
        while (Math.hypot(to.wx - p.her.at.wx, to.wz - p.her.at.wz) > 1) {
          p.toward(to as never);
          await s.run(0.2, look);
        }
        p.goes = null;
        await s.run(4, look);
        // By then everybody has a place she can get to, and stands there.
        await s.run(5, () => (look(), p.guards.doings.forEach(({ body: b }) => {
          n += 1;
          if (b.speed > 1) restless += 1;
        })));
        for (const { body: b } of p.guards.doings) expect(Math.hypot((b.at.wx - x) / 5, (b.at.wz - z) / 4)).toBeGreaterThan(0.85);
      }
      console.log('stone', far, high, restless / n);
      expect(restless / n).toBeLessThan(0.1);
      expect(far).toBeLessThan(10);
      expect(high).toBeLessThan(1);
    } finally {
      laid.length = 0;
    }
  }, 60_000);

  it('in at the mouth of the nest after her, one behind the other, where she went in', async () => {
    // She stands right before it, and those who like to be ahead of her on the other side.
    const mouth = nest.plan.mouths[0], out = offHome(mouth.at.x + mouth.out.x * 3.5, mouth.at.z + mouth.out.z * 3.5), s = new Some(true), p = await s.join('p-anna', { at: out });
    p.her.forward.x = -mouth.out.x;
    p.her.forward.z = -mouth.out.z;
    await s.run(14);
    let far = 0, solid = 0, n = 0;
    p.goes = { x: -mouth.out.x, z: -mouth.out.z };
    await s.run(3.5, () => p.guards.doings.forEach(({ body: b }) => {
      n += 1;
      far = Math.max(far, apart(b, p.her));
      if (gapOf(b) > 0.25) solid += 1;
    }));
    console.log('mouth', far, solid / n, p.her.height - heightAt(p.her.at), p.guards.doings.map((d) => (d.body.height - heightAt(d.body.at)).toFixed(1)));
    expect(p.her.height - heightAt(p.her.at)).toBeLessThan(-3);
    expect(far).toBeLessThan(18);
    expect(solid / n).toBeLessThan(0.02);
  }, 60_000);

  it('when she turns round in a tunnel they let her by, and nobody then stands in another', async () => {
    const s = new Some(true), begin = floor('food'), p = await s.join('p-anna', begin), { path } = await import('./colonyRig');
    const way = path.ways.between(v3(begin.at.wx - site.at.wx, begin.height - nest.base, begin.at.wz - site.at.wz), nest.plan.mouths[0].at).map((q) => offHome(q.x, q.z)), half = Math.floor(way.length * 0.55);
    let since = 0, longest = 0;
    const walk = async (places: typeof way): Promise<void> => {
      for (const to of places) for (let i = 0; i < 80 && Math.hypot(to.wx - p.her.at.wx, to.wz - p.her.at.wz) > 1.2; i += 1) {
        p.toward(to);
        await s.run(0.1, watch);
      }
    };
    const watch = (): void => {
      const all = p.guards.doings.map((g) => g.body), inOne = all.some((a, i) => all.slice(i + 1).some((b) => apart(a, b) < 0.3 && a.speed < 0.1 && b.speed < 0.1));
      since = inOne ? since + DT : 0;
      longest = Math.max(longest, since);
    };
    await s.run(4);
    await walk(way.slice(0, half));
    for (let k = 0; k < 4; k += 1) {
      await walk(way.slice(half - 3, half).reverse());
      await walk(way.slice(half - 3, half + 2));
      p.goes = null;
      await s.run(3, watch);
    }
    expect(longest).toBeLessThan(0.4);
  }, 60_000);

  it('whoever stands beyond a hole she goes down goes to its mouth first, and not to where she is nearest through the soil', () => {
    const company = new Company({ settings: DEFAULT_SETTINGS, heightAt: () => 0, isGood: () => true, isFree: () => true }), her = newBody('worker', world(0, 0), 0), went: string[] = [];
    const f = company.join(0), body = newBody('worker', world(6.5, 0.5), 0), w = {
      body, kind: 'worker', length: 0.45, dt: DT, inNest: false, close: true, forget: () => undefined, stop: () => went.push('stops'),
      farFrom: (o: typeof her) => Math.hypot(o.at.wx - body.at.wx, o.height - body.height, o.at.wz - body.at.wz), flatTo: (o: Pick<typeof her, 'at'>) => Math.hypot(o.at.wx - body.at.wx, o.at.wz - body.at.wz),
      across: ({ at }: Pick<typeof her, 'at'>) => {
        const x = at.wx - body.at.wx, z = at.wz - body.at.wz, l = Math.hypot(x, z) || 1, step = Math.min(l, 16 * DT);
        body.at = world(body.at.wx + (x / l) * step, body.at.wz + (z / l) * step);
        went.push('to the mouth');
      },
      along: () => went.push(`in, ${Math.hypot(body.at.wx - 4, body.at.wz).toFixed(1)} off it`), chase: () => went.push('looks for a way'),
    };
    // She has been following for a while.
    f.kept = 1;
    // Along the ground to 4, straight down there, and on under where the other one stands.
    for (let s = 0; s < 22; s += 9 * DT) {
      Object.assign(her, { at: world(s < 4 ? s : s < 9 ? 4 : s - 5, 0), height: s < 4 ? 0 : -Math.min(5, s - 4), speed: 9 });
      company.lead(her, false, null, DT);
      if (s >= 4.6) company.follow(w as never, f, () => 0.5);
    }
    const first = went.findIndex((o) => o.startsWith('in'));
    expect(went.slice(0, first)).toContain('to the mouth');
    expect(Number(went[first].split(' ')[1])).toBeLessThan(1);
    expect(went.filter((o) => o === 'looks for a way')).toEqual([]);
  });

  it('at her own speed, and faster only for as long as they are really behind', async () => {
    const s = new Some(true), p = await s.join('p-anna');
    await s.run(3);
    const to = offHome(260, 160), top = sprintSpeedOf('worker', DEFAULT_SETTINGS), hers: number[] = [], theirs: number[] = [];
    let fastest = 0, t = 0;
    p.pace = 3;
    for (; t < 24; t += 0.5) {
      p.toward(to);
      const { wx, wz } = p.her.at, her: number[] = [], them: number[] = [];
      await s.run(0.5, () => {
        her.push(p.her.speed);
        for (const { body } of p.guards.doings) {
          them.push(body.speed);
          if (t >= 4) fastest = Math.max(fastest, body.speed);
        }
      });
      // Once they are on their way, and while she gets on: at a stem she runs round and round for a while, and they wait for her.
      if (t < 4 || Math.hypot(p.her.at.wx - wx, p.her.at.wz - wz) < 0.4 * speedAt('worker', 3, DEFAULT_SETTINGS) * 0.5) continue;
      hers.push(...her);
      theirs.push(...them);
    }
    expect(hers.length).toBeGreaterThan(200);
    const middle = (all: number[]): number => all.reduce((sum, v) => sum + v, 0) / all.length;
    expect(Math.abs(middle(theirs) / middle(hers) - 1)).toBeLessThan(0.15);
    expect(fastest).toBeLessThan(top * 0.75);
    // She stops, and they walk to where they stand.
    p.goes = null;
    await s.run(1.5);
    let after = 0;
    await s.run(12, () => { for (const { body } of p.guards.doings) after = Math.max(after, body.speed); });
    expect(after).toBeLessThan(speedAt('worker', 3, DEFAULT_SETTINGS) * 1.05);
  }, 30_000);

  it('none of them is left behind at a full rush, whatever she is: not the Major by a Worker, nor any of them by a Southern one who is nearly Sub-adult', async () => {
    for (const [alone, speciesId, growth] of [[true, undefined, 0.3], [true, 'solenopsis-xyloni', 0.74], [false, 'solenopsis-xyloni', 0.74]] as const) {
      const s = new Some(alone, growth), p = await s.join('p-anna', { speciesId });
      await s.run(3);
      const { refused } = p.link.status, hers = sprintSpeedOf(p.her, DEFAULT_SETTINGS), to = offHome(420, 260);
      // By herself a Major is slower than either, and a grown Worker slower than the second.
      expect(sprintSpeedOf('soldier', DEFAULT_SETTINGS)).toBeLessThan(hers);
      if (growth > 0.5) expect(sprintSpeedOf('worker', DEFAULT_SETTINGS)).toBeLessThan(hers);
      p.pace = RUSH;
      // Over whatever lies there, and not caught on it.
      p.over = true;
      const begins = p.her.at;
      let far = 0, fastest = 0;
      for (let t = 0; t < 20; t += 0.5) {
        p.toward(to);
        await s.run(0.5, () => {
          fastest = Math.max(fastest, ...p.guards.doings.map((d) => d.body.speed));
          if (t > 6) far = Math.max(far, ...p.far);
        });
      }
      console.log('at a full rush', speciesId ?? 'plain', growth, hers.toFixed(1), 'cm/s, the last one behind', far.toFixed(1));
      expect(Math.hypot(p.her.at.wx - begins.wx, p.her.at.wz - begins.wz)).toBeGreaterThan(hers * 20 * 0.85);
      expect(far).toBeLessThan(10);
      // They keep up, and are no missiles (Joshua, 2026-12-27).
      expect(fastest).toBeLessThan(Math.max(hers * GUARD_NUMBERS.keepsUp, sprintSpeedOf('worker', DEFAULT_SETTINGS)) * 1.02);
      expect(p.link.status.refused).toBe(refused);
      if (!alone) for (const g of (s.host as unknown as { members: Map<string, { escort: { guards: { n: number; pose: { x: number; z: number } }[] } }> }).members.get('p-anna')!.escort.guards) {
        const { body } = p.guards.doings.find((d) => d.n === g.n)!;
        expect(Math.hypot(g.pose.x / STEPS_PER_CM - body.at.wx, g.pose.z / STEPS_PER_CM - body.at.wz)).toBeLessThan(4);
      }
      // For anything else they are as fast as their caste.
      p.goes = null;
      p.link.order({ who: 'guardians', order: 'stay', far: 'normal' });
      await s.run(1);
      expect(p.guards.doings.map((d) => [d.aim, sprintSpeedOf(d.body, DEFAULT_SETTINGS)])).toEqual((['worker', 'worker', 'soldier'] as const).map((kind) => ['stays', sprintSpeedOf(kind, DEFAULT_SETTINGS)]));
    }
  }, 60_000);

  it('who has come round from the underside of something doesn’t run away from where she wants to go', async () => {
    const s = new Some(true), p = await s.join('p-anna');
    await s.run(10);
    const [w] = p.guards.walkers, { body } = w, from = body.at, to = { at: world(from.wx + 8, from.wz), height: heightAt(from) }, { steering } = notesOf(body);
    // As it is after hanging head down from a lip: on is back, and held.
    Object.assign(steering, { hand: -1, held: true, thumbX: 0, thumbY: 1 });
    Object.assign(steering.ahead, { x: -1, y: 0, z: 0 });
    Object.assign(steering.right, { x: 0, y: 0, z: 1 });
    w.dt = DT;
    for (let t = 0; t < 1; t += DT) w.straightTo(to, 4);
    expect(w.flatTo(to)).toBeLessThan(5);
  });

  it('a journey by beacon takes them along, in a world of her own too, and back again', async () => {
    const s = new Some(true), p = await s.join('p-anna', { at: offHome(14, 10) }), no: string[] = [];
    p.link.onNo((w) => no.push(w));
    await s.run(12);
    expect(Math.max(...p.far)).toBeLessThan(12);
    for (const to of ['b:kealia.0', 'n:0']) {
      const { at } = p.her;
      p.link.ask({ ask: 'travel', to });
      await s.run(3);
      expect([no, Math.hypot(p.her.at.wx - at.wx, p.her.at.wz - at.wz) > 1000]).toEqual([[], true]);
      expect(Math.max(...p.far)).toBeLessThan(12);
      await s.run(40);
      expect(Math.max(...p.far)).toBeLessThan(12);
    }
  }, 60_000);

  it('they are not worn out by it: at her pace they lose no breath, and what running after her took comes back when she stands', async () => {
    const s = new Some(true), p = await s.join('p-anna'), breath = (): number => Math.min(...p.guards.doings.map((d) => d.body.stamina));
    await s.run(2);
    let least = 1, turn = 0;
    for (let i = 0; i < 40; i += 1) {
      // Five minutes at March, round and round on open ground.
      turn += 0.45;
      p.goes = { x: Math.cos(turn), z: Math.sin(turn) };
      await s.run(7.5);
      least = Math.min(least, breath());
    }
    console.log('breath after five minutes at March', least.toFixed(2));
    expect(least).toBeGreaterThan(0.5);
    p.goes = null;
    for (const { body } of p.guards.doings) body.stamina = 0.3;
    await s.run(30);
    expect(breath()).toBeGreaterThan(0.45);
  }, 60_000);

  it('they find their way to one who got away from them, and never by a leap', async () => {
    const s = new Some(true), p = await s.join('p-anna');
    await s.run(2);
    // As if she had flown there.
    const at = offHome(150, 100);
    Object.assign(p.her, { at, height: heightAt(at) });
    const was = p.guards.doings.map(({ body }) => ({ wx: body.at.wx, wz: body.at.wz }));
    await s.run(1);
    expect(Math.min(...p.far)).toBeGreaterThan(60);
    p.guards.doings.forEach(({ body }, i) => expect(Math.hypot(body.at.wx - was[i].wx, body.at.wz - was[i].wz)).toBeLessThan(17));
    await s.run(16);
    for (const far of p.far) expect(far).toBeLessThan(8);
  }, 30_000);
});

/** Something to bite, that stands where it is. */
function stands(x: number, z: number): Hunt & { readonly on: Set<string>; alive: boolean; at: { wx: number; wz: number } } {
  const on = new Set<string>(), at = offHome(x, z);
  return {
    prey: 'i:earthworm:1.1.1', why: 'hers', most: 6, on, alive: true, at,
    cling: (body, who) => {
      if (Math.hypot(body.at.wx - at.wx, body.at.wz - at.wz) > 0.6) return false;
      on.add(who);
      return true;
    },
    toward: () => v3(at.wx, heightAt(at), at.wz), leave: (who) => void on.delete(who),
  };
}

describe('a fight with an animal', () => {
  it('is theirs when she is in it, and not before', async () => {
    const s = new Some(true), p = await s.join('p-anna'), hunt = stands(78, 44);
    await s.run(2);
    // Somebody else's, or nobody's yet.
    p.hunt = hunt;
    await s.run(4);
    expect(p.guards.doings.every((d) => d.aim === 'follows')).toBe(true);
    p.bites = true;
    await s.run(5);
    expect(hunt.on.size).toBe(3);
    expect(p.guards.doings.map((d) => d.doing)).toEqual(['fights', 'fights', 'fights']);
    // She has got away. They let go and come after her.
    p.bites = false;
    p.toward(offHome(20, 130));
    p.pace = RUSH;
    await s.run((leash + 25) / 13);
    expect(hunt.on.size).toBe(0);
    p.goes = null;
    await s.run(8);
    for (const far of p.far) expect(far).toBeLessThan(9);
  }, 30_000);

  it('and when she has called about it, first of all who could come', async () => {
    const s = new Some(true), p = await s.join('p-anna'), hunt = stands(84, 48);
    await s.run(2);
    p.hunt = hunt;
    p.guards.called();
    await s.run(1);
    const now = p.guards.answering({ state: 'none', coming: 0, there: 0, seconds: 0 });
    expect(now.coming + now.there).toBe(3);
    await s.run(4);
    expect(p.guards.answering({ state: 'coming', coming: 2, there: 0, seconds: 9 })).toMatchObject({ state: 'there', there: 3, coming: 2 });
    p.hunt = null;
    await s.run(2);
    expect(p.guards.answering({ state: 'none', coming: 0, there: 0, seconds: 0 }).state).toBe('none');
    expect(p.guards.doings.every((d) => d.aim === 'follows')).toBe(true);
  }, 30_000);

  it('one who is badly hurt or out of breath keeps out of it, and one who is beaten lies there', async () => {
    const s = new Some(true), p = await s.join('p-anna'), hunt = stands(76, 43);
    await s.run(2);
    const [a, b, c] = p.guards.doings;
    s.host.struck('i:earthworm:1.1.1', a.name, 1e4);
    s.host.struck('i:earthworm:1.1.1', b.name, 0.8 * mostOf(grownLife(b.name, 'worker'), 'health'));
    await s.run(0.5);
    c.body.stamina = 0;
    c.body.spent = true;
    p.hunt = hunt;
    p.bites = true;
    await s.run(1.5);
    expect(p.guards.doings.map((d) => d.aim)).toEqual(['beaten', 'hurt', 'spent']);
    expect(p.guards.doings[0].body.repose).toBe('sleep');
    expect(p.guards.takeNews()).toEqual({ words: `${a.called} is down`, queen: false });
    await s.run(GUARD_NUMBERS.lies);
    expect(p.guards.doings.map((d) => d.name)).toEqual([b.name, c.name]);
    // The soldier gets her breath back and is at it again.
    await s.run(40);
    expect(p.guards.doings.find((d) => d.name === c.name)!.aim).toBe('fights');
  }, 30_000);
});

describe('when she is grown enough', () => {
  it('they stay until there is peace, the Queen says why, and they walk home', async () => {
    const s = new Some(true, 0.74), p = await s.join('p-anna', { at: offHome(60, 30) }), hunt = stands(66, 33);
    await s.run(2);
    p.hunt = hunt;
    p.bites = true;
    await s.run(3);
    p.link.tryOut({ growth: 0.76 });
    await s.run(10);
    expect(p.guards.doings.map((d) => d.aim)).toEqual(['fights', 'fights', 'fights']);
    p.hunt = null;
    p.bites = false;
    await s.run(calm - 3);
    expect(p.guards.doings.every((d) => d.aim === 'follows')).toBe(true);
    expect(p.guards.takeNews()).toBeNull();
    const last = new Map<string, { wx: number; wz: number; h: number }>();
    let jump = 0;
    const look = (): void => {
      for (const { body: b, name } of p.guards.doings) {
        const was = last.get(name);
        if (was !== undefined) jump = Math.max(jump, Math.hypot(b.at.wx - was.wx, b.height - was.h, b.at.wz - was.wz));
        last.set(name, { wx: b.at.wx, wz: b.at.wz, h: b.height });
      }
    };
    await s.run(5, look);
    expect(p.guards.takeNews()).toMatchObject({ queen: true });
    expect(p.guards.takeNews()).toBeNull();
    // They have no need to hurry.
    await s.run(75, look);
    expect(p.guards.doings).toHaveLength(0);
    expect(jump).toBeLessThan(sprintSpeedOf('worker', DEFAULT_SETTINGS) * 0.3 + 6);
    await s.run(60);
    expect(p.guards.doings).toHaveLength(0);
  }, 30_000);
});

describe('and when nothing is going on', () => {
  it('the Queen says it as they set out, once, and not again to one who comes back while they are on their way', async () => {
    let s = new Some(true, 0.7), p = await s.join('p-anna', { at: offHome(150, 100) }), said = 0;
    const listen = (): void => { if (p.guards.takeNews()?.queen === true) said += 1; };
    await s.run(3);
    p.link.tryOut({ growth: 0.76 });
    await s.run(8, listen);
    expect(said).toBe(1);
    expect(p.guards.doings.map((d) => d.doing)).toEqual(['returns', 'returns', 'returns']);
    const { saved } = s, at = p.her.at;
    s = new Some(true, 0, saved);
    p = await s.join('p-anna', { at });
    await s.run(6, listen);
    expect(p.guards.doings).toHaveLength(3);
    expect(said).toBe(1);
  }, 30_000);
});

describe('out of the tutorial anthill', () => {
  it('she comes to her nest and they are there, once, and wait outside when she goes back in for a visit', async () => {
    const s = new Some(true), p = await s.join('p-anna', { settings: { ...QUIET, requireTutorial: 1, allowSkipping: 1 }, at: floor('queen').at, height: floor('queen').height });
    await s.run(5);
    expect(p.link.profile.school.state).toBe('in');
    expect(p.guards.doings).toHaveLength(0);
    p.link.ask({ ask: 'school', way: 'skip' });
    await s.run(2);
    expect(p.link.profile.school.state).toBe('out');
    const names = p.guards.doings.map((d) => d.name);
    expect(names).toHaveLength(3);
    for (const far of p.far) expect(far).toBeLessThan(14);
    expect(p.guards.doings.every(({ body }) => holds(body.at, body.height + 0.2))).toBe(true);
    p.link.ask({ ask: 'school', way: 'visit' });
    await s.run(2);
    expect(p.link.profile.school.state).toBe('in');
    p.link.ask({ ask: 'school', way: 'skip' });
    await s.run(3);
    expect(p.guards.doings.map((d) => d.name)).toEqual(names);
    for (const far of p.far) expect(far).toBeLessThan(14);
  }, 30_000);
});

describe('the same three', () => {
  it('after the game was closed and opened, where they stood, however often', async () => {
    let s = new Some(true), p = await s.join('p-anna');
    await s.run(3);
    const names = p.guards.doings.map((d) => d.name), hurt = p.guards.doings[1].name;
    s.host.struck('i:earthworm:1.1.1', hurt, 60);
    await s.run(1);
    for (let i = 0; i < 4; i += 1) {
      const places = p.guards.doings.map(({ body }) => ({ at: body.at, height: body.height })), { saved } = s, her = { at: p.her.at, height: p.her.height };
      s = new Some(true, 0.3, saved);
      p = await s.join('p-anna', her);
      await s.run(0.3);
      expect(p.guards.doings.map((d) => d.name)).toEqual(names);
      p.guards.doings.forEach(({ body }, k) => expect(apart(body, places[k])).toBeLessThan(2.5));
      await s.run(2);
    }
    expect(s.saved.people[0].escort!.guards.map((g) => g.life.health < 1)).toEqual([false, true, false]);
  }, 30_000);

  it('a character from before there were any gets them once, and one who is too young or too old none', async () => {
    for (const [growth, many] of [[0.1, 0], [0.4, 3], [0.8, 0]] as const) {
      const s = new Some(true, growth);
      await s.join('p-anna');
      const { people, ...rest } = s.saved, old = { ...rest, people: people.map(({ escort: _, ...her }) => her) }, t = new Some(true, 0, old), p = await t.join('p-anna');
      await t.run(1);
      expect(p.guards.doings).toHaveLength(many);
      for (const far of p.far) expect(far).toBeLessThan(15);
      const u = new Some(true, 0, t.saved), again = await u.join('p-anna');
      await u.run(1);
      expect(again.guards.doings.map((d) => d.name)).toEqual(p.guards.doings.map((d) => d.name));
    }
  }, 30_000);

  it('another character in the same world has her own, or none, and changes nothing about them', async () => {
    const s = new Some(true), anna = await s.join('p-anna');
    await s.run(2);
    const names = anna.guards.doings.map((d) => d.name);
    s.leave(anna);
    const bea = await s.join('p-beatrix');
    await s.run(2);
    expect(bea.guards.doings).toHaveLength(3);
    expect(bea.guards.doings.some((d) => names.includes(d.name))).toBe(false);
    s.leave(bea);
    const back = await s.join('p-anna');
    await s.run(2);
    expect(back.guards.doings.map((d) => d.name)).toEqual(names);
  }, 30_000);
});

describe('in a room', () => {
  it('three young ones, each with her own three: everybody sees all of them where they are, and nobody has two sets', async () => {
    const s = new Some(false), all: Player[] = [];
    for (const [i, id] of ['p-anna', 'p-ben1', 'p-cleo'].entries()) all.push(await s.join(id, { at: offHome(70 + i * 7, 40), kind: i === 1 ? 'soldier' : 'worker' }));
    await s.run(3);
    for (const [i, p] of all.entries()) p.toward(offHome(170 + i * 7, 100));
    for (const p of all) p.spent = p.frames = p.sent = p.got = 0;
    const refused = all.map((p) => p.link.status.refused);
    s.spent = 0;
    await s.run(10);
    for (const p of all) p.goes = null;
    await s.run(10);
    const ms = all.map((p) => p.spent / p.frames), kb = all.map((p) => [p.sent / 20_000, p.got / 20_000]);
    console.log('three with three: ms a frame each', ms.map((v) => v.toFixed(3)), 'host ms a step', (s.spent / 400).toFixed(3), 'kB/s out, in', kb.map((v) => v.map((x) => x.toFixed(2))));
    for (const [i, p] of all.entries()) {
      expect(p.guards.doings).toHaveLength(3);
      expect(p.link.status.refused).toBe(refused[i]);
      const seen = p.link.guardsAbout(), theirs = all.filter((o) => o !== p).flatMap((o) => o.guards.doings);
      expect(seen.map((g) => g.id).sort()).toEqual(theirs.map((d) => d.name).sort());
      for (const d of theirs) {
        const g = seen.find((o) => o.id === d.name)!;
        expect(g.kind).toBe(d.kind);
        expect(apart(g.pose, d.body)).toBeLessThan(0.4);
      }
    }
    // Her connection breaks and comes back: the same three go on from where they are.
    const [anna, ben] = all, names = anna.guards.doings.map((d) => d.name);
    anna.cutOff();
    await s.run(8);
    expect(anna.link.status.state).toBe('online');
    expect(anna.guards.doings.map((d) => d.name)).toEqual(names);
    expect(ben.link.guardsAbout()).toHaveLength(6);
    // She leaves, and they with her.
    s.leave(anna);
    await s.run(1);
    expect(ben.link.guardsAbout()).toHaveLength(3);
  }, 60_000);

  it('they stand between her and a player who attacks her, not one whom she attacks, and closing the game is no way out', async () => {
    const s = new Some(false), anna = await s.join('p-anna'), ben = await s.join('p-ben1', { at: offHome(78, 46), kind: 'soldier' }), aims = (p: Player): string[] => [...new Set(p.guards.doings.map((d) => d.aim))];
    await s.run(3);
    const { me } = anna.link, foe = ben.link.me;
    s.host.struck(foe, me);
    await s.run(3);
    expect([aims(anna), aims(ben)]).toEqual([['between'], ['follows']]);
    for (const d of anna.guards.doings) expect(apart(d.body, anna.her)).toBeLessThan(3.5);
    // He has stopped, and a minute later they are behind her again.
    await s.run(GUARD_NUMBERS.quarrel.wary + 2);
    expect(aims(anna)).toEqual(['follows']);
    // With whom she attacks first she is alone, and his defend him.
    const carl = await s.join('p-carl', { at: offHome(64, 38) });
    await s.run(3);
    s.host.struck(me, carl.link.me);
    s.host.struck(carl.link.me, me);
    await s.run(2);
    expect([aims(anna), aims(carl)]).toEqual([['follows'], ['between']]);
    // She says goodbye in the middle of it, and still stands there.
    s.leave(anna);
    await s.run(2);
    expect(ben.link.others().map((o) => o.id).sort()).toEqual([me, carl.link.me].sort());
    expect(ben.link.guardsAbout().filter((g) => isOwn(g.id, me))).toHaveLength(3);
    await s.run(HOLD_MS / 1000);
    expect(ben.link.others().map((o) => o.id)).toEqual([carl.link.me]);
    expect(ben.link.guardsAbout().filter((g) => isOwn(g.id, me))).toHaveLength(0);
  }, 60_000);

  it('whoever has attacked her can’t walk through them, nor through her, and everybody else can', async () => {
    const s = new Some(false), anna = await s.join('p-anna'), ben = await s.join('p-ben1', { at: offHome(76, 40) }), carl = await s.join('p-carl', { at: offHome(70, 46) });
    await s.run(3);
    s.host.struck(ben.link.me, anna.link.me);
    await s.run(2);
    // He hears whom they keep off her. Whoever looks on hears only that they are there: nobody's guardians can shut a door.
    expect(ben.bars()).toHaveLength(4);
    expect([carl.bars(), anna.bars()]).toEqual([[], []]);
    expect(carl.link.guardsAbout().filter((g) => isOwn(g.id, anna.link.me))).toHaveLength(3);
    let n = 0, near = 0, least = Infinity, through = Infinity;
    ben.pace = carl.pace = 4;
    await s.run(5, () => {
      const her = ben.link.others().find((o) => o.id === anna.link.me)!.pose, d = apart(ben.her, her);
      ben.toward(her.at);
      carl.toward(anna.her.at);
      least = Math.min(least, d);
      n += 1;
      if (d < 0.93) near += 1;
      for (const g of carl.link.guardsAbout()) if (isOwn(g.id, anna.link.me)) through = Math.min(through, apart(g.pose, carl.her));
      through = Math.min(through, apart(anna.her, carl.her));
    });
    // Straight at her all the time he comes to nothing, and the other walks right up to her.
    expect(near / n).toBeLessThan(0.05);
    expect(least).toBeGreaterThan(0.6);
    expect(through).toBeLessThan(0.2);
    // A minute after his last blow the way is free for him too.
    ben.goes = carl.goes = null;
    await s.run(GUARD_NUMBERS.quarrel.wary);
    expect(ben.bars()).toHaveLength(0);
    expect(anna.guards.doings.every((d) => d.aim === 'follows')).toBe(true);
  }, 60_000);

  it('whoever began it can’t wash that off by leaving and coming back', async () => {
    const s = new Some(false), anna = await s.join('p-anna'), ben = await s.join('p-ben1', { at: offHome(78, 46) });
    await s.run(2);
    const { me } = anna.link;
    s.host.struck(me, ben.link.me);
    s.leave(anna);
    await s.run(HOLD_MS / 1000 + 2);
    expect(ben.link.others()).toHaveLength(0);
    const back = await s.join('p-anna');
    await s.run(2);
    expect(back.link.me).toBe(me);
    s.host.struck(ben.link.me, me);
    await s.run(2);
    expect(back.guards.doings.map((d) => d.aim)).toEqual(['follows', 'follows', 'follows']);
    expect(ben.bars()).toHaveLength(0);
  }, 60_000);

  it('the world’s numbers are the host’s: who made the room says how many, and nobody else', async () => {
    const s = new Some(false), anna = await s.join('p-anna'), ben = await s.join('p-ben1', { at: offHome(80, 46) });
    await s.run(1);
    ben.link.requestSettings({ guardWorkers: 4 });
    await s.run(1);
    expect(anna.guards.doings).toHaveLength(3);
    anna.link.requestSettings({ guardWorkers: 1, guardMajors: 0 });
    await s.run(calm + 40);
    expect(anna.guards.doings.map((d) => d.kind)).toEqual(['worker']);
    expect(ben.guards.doings.map((d) => d.kind)).toEqual(['worker']);
  }, 60_000);
});
