/** She hatches small and grows: all of her, together, and never by a jump. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { toLocal } from '../../src/engine/world/origin';
import { fallingOf, terminalSpeed } from '../../src/game/ants/aero';
import { AntView } from '../../src/game/ants/AntView';
import { antModel } from '../../src/game/ants/antModel';
import { newBody, STILL } from '../../src/game/ants/body';
import { fadeReach } from '../../src/game/ants/crowd';
import { ANT_KIND_IDS, bodyLength, canFly, flightSpeedOf, hopHeightOf, sprintSpeedOf, topSpeedOf } from '../../src/game/ants/kinds';
import { isFlying, stepAnt } from '../../src/game/ants/motion';
import { easyPace, MARCH, PACES, RUSH, shareOfTop, speedAt } from '../../src/game/ants/paces';
import { rateOf } from '../../src/game/ants/stamina';
import { mostFor } from '../../src/game/carry/weight';
import { AntCamera, NEAREST_DISTANCE, START_DISTANCE } from '../../src/game/controls/AntCamera';
import type { ControlFrame } from '../../src/game/controls/Controls';
import { shareAt, startOf, STAGES } from '../../src/game/life/growth';
import { DEFAULT_SETTINGS as S } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { OX, OZ, place } from './antsWorlds';

vi.mock('../../src/engine/assets/assets', () => ({
  loadModel: async (path: string) => {
    const file = readFileSync(`public/${path}`), loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    return (await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, '')).scene;
  },
}));

/** What a grown ant was before anybody grew: these must never move by accident. */
const GROWN = {
  worker: { length: 0.45, rush: 16, march: 10, hop: 0.675, lift: 40, fall: 1.5875 },
  soldier: { length: 0.6, rush: 12.8, march: 8, hop: 0.9, lift: 60, fall: 2.0524 },
  flyer: { length: 0.8, rush: 11.2, march: 7, hop: 1.2, lift: 12, fall: 2.4333 },
} as const;

describe('growing up', () => {
  it('hatches her at 0.55 of a grown one’s length, whatever her kind', () => {
    for (const kind of ANT_KIND_IDS) expect(bodyLength({ kind, growth: 0 }, S)).toBeCloseTo(0.55 * bodyLength(kind, S), 12);
  });

  it('goes by Joshua’s five sizes, and between them on a straight line', () => {
    expect(STAGES.map((s) => s.from)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(STAGES.map((s) => bodyLength({ kind: 'flyer', growth: s.from }, S) / 0.8).map((v) => Number(v.toFixed(6)))).toEqual([0.55, 0.68, 0.8, 0.91, 1]);
    expect(bodyLength({ kind: 'worker', growth: 0.125 }, S)).toBeCloseTo((0.45 * (0.55 + 0.68)) / 2, 12);
  });

  it('never makes her shorter, slower or weaker, and never by a jump', () => {
    const step = 1 / 4000;
    for (const kind of ANT_KIND_IDS) {
      for (const of of ['size', 'speed', 'strength'] as const) {
        for (let g = step; g <= 1 + 1e-9; g += step) {
          const more = shareAt(Math.min(1, g), of) - shareAt(g - step, of);
          expect(more).toBeGreaterThan(0);
          expect(more).toBeLessThan(step * 1.01);
        }
      }
      for (let g = step; g <= 1; g += step) expect(bodyLength({ kind, growth: g }, S)).toBeGreaterThan(bodyLength({ kind, growth: g - step }, S));
    }
  });

  it('ends at exactly what a grown ant always was', () => {
    for (const kind of ANT_KIND_IDS) {
      const was = GROWN[kind], she = { kind, growth: 1 };
      for (const ant of [kind, she]) {
        expect(bodyLength(ant, S)).toBeCloseTo(was.length, 12);
        expect(sprintSpeedOf(ant, S)).toBeCloseTo(was.rush, 12);
        expect(speedAt(ant, MARCH, S)).toBeCloseTo(was.march, 12);
        expect(hopHeightOf(ant, S)).toBeCloseTo(was.hop, 12);
        expect(mostFor(ant, S)).toBeCloseTo(was.lift, 12);
        expect(terminalSpeed(ant, S)).toBeCloseTo(was.fall, 3);
      }
      expect(newBody(kind, world(0, 0), 0).growth).toBe(1);
    }
    expect(topSpeedOf('flyer', S)).toBeCloseTo(94.5, 9);
  });

  it('makes a small one slower at every pace, lighter, and sooner fresh again', () => {
    const young = { kind: 'worker', growth: 0 } as const;
    PACES.forEach((_, i) => expect(speedAt(young, i + 1, S)).toBeCloseTo(0.72 * speedAt('worker', i + 1, S), 9));
    // What a pace is of her own top speed is the same for small and big, and so is what it takes of her breath.
    for (const level of [1, 2, 3, MARCH, RUSH]) expect(shareOfTop(young, speedAt(young, level, S), S)).toBeCloseTo(shareOfTop('worker', speedAt('worker', level, S), S), 12);
    expect([easyPace(young, S), easyPace('worker', S)]).toEqual([3, 3]);
    expect(fallingOf(young, S, 0).mass / fallingOf('worker', S, 0).mass).toBeCloseTo(0.55 ** 3, 9);
    for (const kind of ANT_KIND_IDS) {
      const grown = newBody(kind, world(0, 0), 0), small = { ...grown, growth: 0 };
      expect(rateOf(small, 0, S) / rateOf(grown, 0, S)).toBeGreaterThan(1.7);
      expect(rateOf(small, 1, S)).toBeGreaterThan(rateOf(grown, 1, S));
    }
  });

  it('walks and hops by her own size and speed', () => {
    const { surface } = place([]), go = { ...STILL, moveY: 1, look: v3(0, 0, 1), right: v3(-1, 0, 0), pace: MARCH };
    for (const growth of [0, 0.5, 1]) {
      const body = newBody('worker', world(OX, OZ), 0);
      body.growth = growth;
      for (let i = 0; i < 60; i += 1) stepAnt(body, go, surface, S, 1 / 60);
      expect(body.speed).toBeCloseTo(speedAt(body, MARCH, S), 2);
      for (let i = 0; i < 30; i += 1) stepAnt(body, STILL, surface, S, 1 / 60);
      let high = 0;
      for (let i = 0; i < 40; i += 1) {
        stepAnt(body, { ...STILL, jump: i === 0 }, surface, S, 1 / 60);
        high = Math.max(high, body.height);
      }
      expect(high / hopHeightOf(body, S)).toBeCloseTo(1, 1);
    }
  });
});

describe('her wings', () => {
  it('carry her from the stage the data says, and not a moment sooner', () => {
    const from = startOf('subadult');
    expect(from).toBe(0.75);
    expect([0, 0.5, from - 1e-6].map((growth) => canFly({ kind: 'flyer', growth }))).toEqual([false, false, false]);
    expect([from, 1].map((growth) => canFly({ kind: 'flyer', growth }))).toEqual([true, true]);
    expect(ANT_KIND_IDS.filter((k) => canFly(k))).toEqual(['flyer']);
    // On her feet alone she is no faster than her feet, and the host checks her against that.
    expect(topSpeedOf({ kind: 'flyer', growth: 0.5 }, S)).toBeCloseTo(sprintSpeedOf({ kind: 'flyer', growth: 0.5 }, S), 12);
    expect(flightSpeedOf({ kind: 'flyer', growth: 0.75 }, S)).toBeCloseTo(70 * 0.96, 9);
  });

  it('do nothing for her before that', () => {
    const { surface } = place([]), body = newBody('flyer', world(OX, OZ), 0), fly = { ...STILL, fly: true };
    body.growth = 0.7;
    stepAnt(body, fly, surface, S, 1 / 60);
    expect([body.mode, isFlying(body)]).toEqual(['surface', false]);
    body.growth = 0.75;
    stepAnt(body, fly, surface, S, 1 / 60);
    expect(isFlying(body)).toBe(true);
  });
});

describe('all of her', () => {
  it('is drawn that much smaller: legs, jaws and where she holds things', async () => {
    (globalThis as { self?: unknown }).self ??= globalThis;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const view = new AntView('worker'), pose = { at: world(OX, OZ), height: 0, up: v3(0, 1, 0), forward: v3(0, 0, 1), mode: 'surface', speed: 0 } as const;
    await antModel('worker');
    await Promise.resolve();
    const measure = (growth: number): { scale: number; mouth: number; neck: number; away: number; far: number } => {
      view.growth = growth;
      view.update(pose, 0, S, 1 / 60, 3);
      const m = new THREE.Matrix4();
      view.mouth(m);
      const { height, neck, length } = view.gauge(S)!;
      expect(length).toBeCloseTo(bodyLength({ kind: 'worker', growth }, S), 9);
      return { scale: view.group.scale.x, mouth: height, neck, away: (view as unknown as { away: number }).away, far: m.elements[14] - view.group.position.z };
    };
    const grown = measure(1), small = measure(0);
    for (const of of ['scale', 'mouth', 'neck'] as const) expect(small[of] / grown[of]).toBeCloseTo(0.55, 6);
    // How much of her is drawn goes by her own lengths: the same 3 cm are farther off for a small one.
    expect(small.away / grown.away).toBeCloseTo(1 / 0.55, 6);
    view.dispose();
  }, 60_000);

  it('is followed by a camera that comes nearer, in her own lengths', () => {
    const look: ControlFrame = { moveX: 0, moveY: 0, turn: 0, tilt: 0, zoom: 1, fly: false, lift: 0, yoke: false, nod: 0, jump: false, grab: false, eat: false, reserve: false, here: false, rest: false, wake: false, pull: false, pulls: false, switchView: false, locked: false, lockX: 0, lockY: 1, steer: 0 };
    const far = (growth: number, zoom: number): number => {
      const lens = new THREE.PerspectiveCamera(), camera = new AntCamera(lens), body = newBody('flyer', world(OX, OZ), 0), { surface } = place([]);
      body.growth = growth;
      for (let i = 0; i < 120; i += 1) {
        camera.aim({ ...look, zoom });
        camera.follow(body, bodyLength(body, S), surface, 1 / 60);
      }
      const { lx, lz } = toLocal(body.at);
      return lens.position.distanceTo(new THREE.Vector3(lx, body.height, lz));
    };
    for (const zoom of [1, 0.5]) expect(far(0, zoom) / far(1, zoom)).toBeCloseTo(0.55, 1);
    expect(START_DISTANCE).toBeGreaterThan(NEAREST_DISTANCE);
  });

  it('fades by the longer of the two as they are now', () => {
    const small = bodyLength({ kind: 'worker', growth: 0 }, S), grown = bodyLength('worker', S);
    expect(fadeReach(small, small).gone / fadeReach(grown, grown).gone).toBeCloseTo(0.55, 9);
    expect(fadeReach(small, grown)).toEqual(fadeReach(grown, grown));
  });
});
