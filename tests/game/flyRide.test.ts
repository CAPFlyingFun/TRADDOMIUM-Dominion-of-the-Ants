/** A Worker on a housefly, from wherever she is on it to her seat, and staying there through everything it does in the air (Joshua, 2026-12-31 and 2027-01-01). */
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { local, world } from '../../src/engine/world/coords';
import { newBody, STILL, type AntIntent } from '../../src/game/ants/body';
import { FLIERS } from '../../src/game/ants/flight';
import { stepAnt } from '../../src/game/ants/motion';
import { Clings } from '../../src/game/control/Clings';
import { canBoard, newAboard, Passenger } from '../../src/game/control/Passenger';
import { seatsOn, wayOver } from '../../src/game/hunters/climbs';
import { bodyPartOf, intoFrame, partsIn, partsOf, perchAt, skinGap, wingOf, type Perch } from '../../src/game/hunters/perches';
import { FLY } from '../../src/game/insects/fly/parts';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { DT, WORKER } from './climbRig';
import { Buzzer, flyModel } from './flyRig';
import { LEGS } from './footholds.test';

vi.mock('../../src/engine/world/origin', () => ({ toLocal: (at: { wx: number; wz: number }) => local(at.wx, at.wz), toWorld: ({ lx, lz }: { lx: number; lz: number }) => world(lx, lz) }));

let model: THREE.Object3D;
beforeAll(async () => { model = await flyModel(); }, 60_000);

const KEY = 'housefly' as const;
/** On each leg at its tip and its middle, on the abdomen, on both wings near the tip, from above and from below. */
const STARTS: readonly Perch[] = [
  ...FLY.legs.flatMap(({ long }, i) => [perchAt(FLY.eggs.length + i * 3 + 2, 0, 0.012, long[2] * 0.7), perchAt(FLY.eggs.length + i * 3 + 1, 0.015, 0, long[1] * 0.5)]),
  perchAt(2, 0, FLY.eggs[2].at[1] + FLY.eggs[2].r[1], FLY.eggs[2].at[2]),
  ...FLY.pads.flatMap(({ at: [x, y, z], r }, i) => [1, -1].map((s) => perchAt(partsOf(KEY) - 2 + i, x + 0.3 * r[0], y + s * r[1] * 0.8, z * 1.5))),
];
const level = (heading: number, bank = 0): THREE.Quaternion => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, heading, bank, 'YXZ'));

describe('a Worker on a housefly', () => {
  it('has her seat on its thorax, between the roots of its wings, and nobody’s is on a wing', () => {
    const seats = seatsOn(KEY, WORKER, 1);
    expect(bodyPartOf(KEY, seats[0].part)).toBe('body');
    expect(seats.length).toBeGreaterThanOrEqual(2);
    for (const { part } of seats) expect(wingOf(KEY, part)).toBeNull();
    for (const part of [0, 20, 22]) expect(canBoard(KEY, { from: perchAt(part, 0, 0, 0), to: null })).toBe(true);
    expect(canBoard(KEY, { from: perchAt(23, 0, 0, 0), to: null })).toBe(false);
  });

  it('crawls there from every leg, the abdomen and both wings, along its skin and without a jump', () => {
    const [to] = seatsOn(KEY, WORKER, 1);
    for (const from of STARTS) {
      const fly = new Buzzer(model), rider = new Passenger({ from, to, since: 0 }), is = newAboard(), p = v3(), n = v3(), was = v3();
      let most = 0, off = 0, deep = 0, t = 0;
      for (; t < 20 && !is.isThere; t += DT) {
        fly.put(v3(), level(0), { walked: t > 1 ? 0.03 : 0 });
        rider.step(fly.parts, WORKER, t * 1000, DT, is);
        const gap = skinGap(fly.parts, intoFrame(fly.parts, is.at, p), n);
        off = Math.max(off, gap);
        deep = Math.min(deep, gap);
        if (t > 0) most = Math.max(most, Math.hypot(is.at.x - was.x, is.at.y - was.y, is.at.z - was.z));
        Object.assign(was, is.at);
      }
      expect(is.isThere).toBe(true);
      expect(off).toBeLessThan(0.1);
      expect(most).toBeLessThan(0.15);
    }
  });

  it('a Flyer crawls down to the ground instead, from a wing as well', () => {
    for (const from of STARTS) {
      const last = wayOver(KEY, from, null).spots.at(-1)!;
      expect(bodyPartOf(KEY, last.part)).toMatch(/^leg/);
      expect((last.part - FLY.eggs.length) % 3).toBe(2);
    }
  });

  it('stays on her seat through a minute of climbing, diving, banking and whirling round at its fastest, all her feet on it and none on a wing that beats', () => {
    const fly = new Buzzer(model), [to] = seatsOn(KEY, WORKER, 1), rider = new Passenger({ from: to, to, since: 0 }), is = newAboard(), clings = new Clings(LEGS), body = { ...newBody('flyer', world(0, 0), 300), as: { length: 0.65, flight: FLIERS.housefly } };
    const air = { nearest: (_: unknown, height: number, out: { distance: number; normal: { x: number; y: number; z: number } }) => { out.distance = height; Object.assign(out.normal, { x: 0, y: 1, z: 0 }); return out; }, waterAt: () => null } as never;
    let fastest = 0, turned = 0, bank = 0, was = 0, sway = 0, least = 6, onWing = 0, off = 0;
    const seat: number[] = [], p = v3(), n = v3();
    Object.assign(body, { mode: 'air' });
    for (let t = 0; t < 60; t += DT) {
      const turn = Math.sin(t * 1.3) * 3 + (t % 5 < 2.5 ? 0 : Math.PI), wish: AntIntent = { ...STILL, look: v3(Math.sin(turn), 0, Math.cos(turn)), right: v3(-Math.cos(turn), 0, Math.sin(turn)), moveY: 1, pace: 5, lift: Math.sin(t * 0.9), fly: t === 0 };
      body.stamina = 1;
      stepAnt(body, wish, air, DEFAULT_SETTINGS, DT);
      const heading = Math.atan2(body.forward.x, body.forward.z), spin = Math.abs(Math.atan2(Math.sin(heading - was), Math.cos(heading - was))) / DT;
      turned = Math.max(turned, t > 0.1 ? spin : 0);
      was = heading;
      bank = Math.sin(t * 2) * 42;
      fly.put(v3(body.at.wx, body.height, body.at.wz), level(heading, (bank * Math.PI) / 180), { air: 1 });
      fastest = Math.max(fastest, body.speed);
      rider.step(fly.parts, WORKER, t * 1000, DT, is);
      clings.step(fly.parts, is, WORKER, t * 1000, DT);
      intoFrame(fly.parts, is.at, p);
      if (t > 1) seat.push(p.x, p.y, p.z);
      sway = Math.max(sway, Math.hypot(clings.held.at.x - is.at.x, clings.held.at.y - is.at.y, clings.held.at.z - is.at.z) / WORKER);
      least = Math.min(least, clings.feet.filter((f) => f.holds).length);
      for (const { on, holds, at } of clings.feet) if (holds && on !== null) {
        if (partsIn(KEY)[on.part].pad !== null) onWing += 1;
        off = Math.max(off, skinGap(fly.parts, intoFrame(fly.parts, at, p), n));
      }
    }
    const spread = [0, 1, 2].map((i) => { const own = seat.filter((_, k) => k % 3 === i); return Math.max(...own) - Math.min(...own); });
    expect(fastest).toBeGreaterThan(90);
    expect(Math.max(...spread)).toBeLessThan(0.02);
    expect(sway).toBeLessThan(0.11);
    expect(least).toBeGreaterThanOrEqual(3);
    expect(onWing).toBe(0);
    expect(off).toBeLessThan(0.03);
  }, 30_000);
});
