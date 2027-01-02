/** How she holds herself on an animal (`control/Clings.ts`), and her real model doing it: her feet where they stand, and letting go one by one (Joshua, 2026-12-31). */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { local, world } from '../../src/engine/world/coords';
import { AntView } from '../../src/game/ants/AntView';
import { antModel, type AntRig } from '../../src/game/ants/antModel';
import { COMPANIONS } from '../../src/game/companions/contract';
import { Clings } from '../../src/game/control/Clings';
import { newAboard, Passenger } from '../../src/game/control/Passenger';
import { leaps } from '../../src/game/control/ride';
import { seatsOn } from '../../src/game/hunters/climbs';
import { HUNTER_KEYS } from '../../src/game/hunters/acts';
import type { HunterKey } from '../../src/game/hunters/contract';
import { bodyLength } from '../../src/game/ants/kinds';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { DT, Goer, PLAIN, starts } from './climbRig';

vi.mock('../../src/engine/assets/assets', () => ({
  loadModel: async (path: string) => {
    const file = readFileSync(`public/${path}`);
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    return (await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, '')).scene;
  },
}));
vi.mock('../../src/engine/world/origin', () => ({ toLocal: (at: { wx: number; wz: number }) => local(at.wx, at.wz) }));

beforeAll(async () => {
  (globalThis as { self?: unknown }).self ??= globalThis;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  await antModel('worker');
}, 60_000);

const LONG = bodyLength({ kind: 'worker', growth: 1 }, DEFAULT_SETTINGS);
const fastest = (key: HunterKey): number => (COMPANIONS.paces[key] as readonly number[])[1];
const rigOf = (view: AntView): AntRig => (view as unknown as { rig: AntRig }).rig;

/** One Worker on one animal, seen from near by. */
class Ride {
  readonly view = new AntView('worker');
  readonly goer: Goer;
  readonly is = newAboard();
  clings!: Clings;
  t = 0;
  private readonly rider: Passenger;
  constructor(readonly key: HunterKey, crawls = false) {
    this.goer = new Goer(key);
    const [to] = seatsOn(key, LONG, 1);
    this.rider = new Passenger({ from: crawls ? starts(key)[0] : to, to, since: 0 });
  }
  async dressed(): Promise<this> {
    await antModel('worker');
    await Promise.resolve();
    expect(this.view.stance).toHaveLength(6);
    this.clings = new Clings(this.view.stance!);
    return this;
  }
  step(speed: number, turns = 0, leap = false, holds = true): void {
    const { goer, rider, is, clings, view } = this;
    goer.step(speed, turns, leap ? 'leaps' : undefined, leap ? 4 * Math.sin((this.t % 7) * 2 * Math.PI) : 0);
    rider.step(goer.moves, LONG, this.t * 1000, DT, is);
    if (holds) clings.step(goer.moves, is, LONG, this.t * 1000, DT);
    const { held: { at, up, forward } } = clings;
    view.held = holds ? clings : null;
    view.update({ at: world(at.x, at.z), height: at.y, up, forward, mode: 'surface', speed: is.speed }, 0, DEFAULT_SETTINGS, DT, 3, PLAIN as never);
    view.group.updateMatrixWorld(true);
    this.t += DT;
  }
  /** How far the ankle of each of her legs is from where it belongs over what its foot holds on to, cm, or null: that one is in the air. */
  ankles(): (number | null)[] {
    const { clings, view } = this, p = new THREE.Vector3();
    return rigOf(view).legs.map(({ ankle }, i) => {
      const { at, out, holds } = clings.feet[i], high = view.stance![i].ankle * LONG;
      if (!holds) return null;
      p.setFromMatrixPosition(ankle!.matrixWorld);
      return Math.hypot(p.x - at.x - out.x * high, p.y - at.y - out.y * high, p.z - at.z - out.z * high);
    });
  }
}

describe('how she holds herself on an animal', () => {
  it.each(HUNTER_KEYS)('has the real feet of a Worker where they hold on to a %s that walks, turns and leaps', async (key) => {
    const ride = await new Ride(key, true).dressed();
    let worst = 0, many = 0, off = 0;
    for (let i = 0; i < 60 * 30; i += 1) {
      const t = i * DT;
      ride.step(t % 3 < 2 ? fastest(key) * 0.7 : 0, Math.sin(t * 2) * 2, leaps(key) && t % 7 < 0.5);
      if (i > 30) for (const far of ride.ankles()) if (far !== null) {
        many += 1;
        worst = Math.max(worst, far);
        if (far > 0.03) off += 1;
      }
    }
    expect(worst).toBeLessThan(0.25);
    expect(off / many).toBeLessThan(0.005);
  }, 60_000);

  it('lies lower than she crawls, and lowest when it leaps', async () => {
    const ride = await new Ride('wolf-spider', true).dressed();
    ride.step(0);
    while (ride.t < 0.5) ride.step(0);
    const crawls = ride.clings.low;
    while (!ride.is.isThere || ride.t < 20) ride.step(0);
    const lies = ride.clings.low;
    for (let i = 0; i < 20; i += 1) ride.step(fastest('wolf-spider'), 0, true);
    expect(crawls).toBeGreaterThan(0.02);
    expect(lies).toBeGreaterThan(crawls * 2);
    expect(ride.clings.low).toBeGreaterThan(lies * 1.15);
  });

  it('sways when it stops and turns, never farther than a tenth of her, and not at all with it standing', async () => {
    const ride = await new Ride('stag-beetle').dressed(), far = (): number => Math.hypot(ride.clings.held.at.x - ride.is.at.x, ride.clings.held.at.y - ride.is.at.y, ride.clings.held.at.z - ride.is.at.z) / LONG;
    for (let i = 0; i < 120; i += 1) ride.step(fastest('stag-beetle'));
    let most = 0;
    for (let i = 0; i < 30; i += 1) {
      ride.step(0);
      most = Math.max(most, far());
    }
    expect(most).toBeGreaterThan(0.02);
    expect(most).toBeLessThan(0.1);
    for (let i = 0; i < 240; i += 1) ride.step(0);
    expect(far()).toBeLessThan(0.003);
  });

  it('breathes and looks about, the same on two phones that began to look at different times', async () => {
    const one = await new Ride('wolf-spider').dressed(), two = await new Ride('wolf-spider').dressed(), lows: number[] = [], yaws: number[] = [];
    for (let i = 0; i < 600; i += 1) {
      one.step(0);
      if (i < 200) two.t += DT;
      else two.step(0);
      lows.push(one.clings.low);
      yaws.push(one.clings.yaw);
    }
    expect(Math.max(...lows) - Math.min(...lows.slice(60))).toBeGreaterThan(0.005);
    expect(Math.max(...yaws) - Math.min(...yaws)).toBeGreaterThan(0.2);
    expect(two.clings.low).toBeCloseTo(one.clings.low, 6);
    expect(two.clings.yaw).toBeCloseTo(one.clings.yaw, 6);
  });

  it('lets go foot by foot', async () => {
    const ride = await new Ride('stag-beetle').dressed(), { holds } = (ride.view as unknown as { grip: { holds: { planted: number }[] } }).grip;
    for (let i = 0; i < 120; i += 1) ride.step(0);
    expect(holds.every(({ planted }) => planted === 1)).toBe(true);
    const gone = holds.map(() => Infinity);
    for (let i = 0; i < 60; i += 1) {
      ride.step(0, 0, false, false);
      holds.forEach(({ planted }, k) => { if (planted < 1) gone[k] = Math.min(gone[k], i); });
    }
    expect(new Set(gone).size).toBe(6);
    expect(holds.every(({ planted }) => planted === 0)).toBe(true);
  });

  it('costs little: one, six and twenty Workers on a stag beetle that goes about, and nothing for those too far off to have legs', async () => {
    const key = 'stag-beetle', middle = (all: number[]): number => all.sort((a, b) => a - b)[Math.floor(all.length / 2)], words: string[] = [];
    let twenty = Infinity;
    for (const many of [1, 6, 20]) {
      const goer = new Goer(key), seats = seatsOn(key, LONG, 1), all = await Promise.all(Array.from({ length: many }, async (_, i) => {
        const view = new AntView('worker');
        await antModel('worker');
        await Promise.resolve();
        return { view, clings: new Clings(view.stance!, i * 0.618 % 1), rider: new Passenger({ from: seats[i % seats.length], to: seats[i % seats.length], since: 0 }), is: newAboard() };
      })), feet = all.map(({ clings }) => clings.footholds), holds: number[] = [], legs: number[] = [], plain: number[] = [];
      const draws = (held: boolean): void => {
        for (const { view, clings, is } of all) {
          const { at, up, forward } = held ? clings.held : is;
          view.held = held ? clings : null;
          view.update({ at: world(at.x, at.z), height: at.y, up, forward, mode: 'surface', speed: 0, repose: 'rest' }, 0, DEFAULT_SETTINGS, DT, 3, PLAIN as never);
        }
      };
      for (let i = 0; i < 400; i += 1) {
        goer.step(i % 120 < 80 ? fastest(key) * 0.7 : 0, Math.sin(i / 30));
        for (const { rider, is } of all) rider.step(goer.moves, LONG, i * DT * 1000, DT, is);
        const a = performance.now();
        for (const { clings, is } of all) clings.step(goer.moves, is, LONG, i * DT * 1000, DT, feet);
        const b = performance.now();
        draws(true);
        const c = performance.now();
        if (i < 100) continue;
        holds.push(b - a);
        legs.push(c - b);
      }
      for (let i = 0; i < 200; i += 1) {
        const a = performance.now();
        draws(false);
        if (i >= 100) plain.push(performance.now() - a);
      }
      twenty = middle(holds);
      words.push(`${many}: ${middle(holds).toFixed(3)} ms for how they hold on, ${middle(legs).toFixed(3)} ms to draw their legs there (${middle(plain).toFixed(3)} ms standing on flat ground)`);
    }
    console.log(`Workers on a stag beetle, a frame. ${words.join('. ')}`);
    expect(twenty).toBeLessThan(3);
  }, 60_000);
});
