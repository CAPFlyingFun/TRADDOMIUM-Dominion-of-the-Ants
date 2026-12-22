/** What an ant's pose loses on the wire, and how two clocks are lined up. */
import { describe, expect, it } from 'vitest';
import { seededRandom } from '../../src/engine/net/seededRandom';
import { world } from '../../src/engine/world/coords';
import type { AntPose } from '../../src/game/ants/body';
import { ClockLine } from '../../src/game/net/ClockLine';
import { fromWire, newWirePose, packTurn, readPose, toWire, writePose, POSE_BYTES } from '../../src/game/net/pose';
import { cross, dot, length, normalize, tangent, v3, type Vec3 } from '../../src/game/vec';

const random = seededRandom(7);
const anywhere = (): Vec3 => normalize(v3(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1));
const degrees = (a: Vec3, b: Vec3): number => (Math.atan2(length(cross(v3(), a, b)), dot(a, b)) * 180) / Math.PI;

function overTheWire(pose: AntPose): AntPose {
  const wire = newWirePose();
  expect(toWire(pose, 1, wire)).toBe(true);
  const view = new DataView(new ArrayBuffer(POSE_BYTES));
  writePose(view, 0, wire);
  return fromWire(readPose(view, 0, newWirePose()));
}

describe('a pose on the wire', () => {
  it('arrives within a fiftieth of a millimetre and a fifth of a degree, anywhere on the island and any way up', () => {
    for (let i = 0; i < 3000; i += 1) {
      const up = anywhere();
      const forward = normalize(tangent(v3(), anywhere(), up));
      const pose: AntPose = {
        at: world((random() - 0.5) * 5_600_000, (random() - 0.5) * 5_600_000), height: random() * 160_000 - 100, up, forward,
        mode: (['surface', 'air', 'water'] as const)[i % 3], speed: random() * 400,
      };
      const got = overTheWire(pose);
      expect(Math.abs(got.at.wx - pose.at.wx)).toBeLessThan(0.002);
      expect(Math.abs(got.at.wz - pose.at.wz)).toBeLessThan(0.002);
      expect(Math.abs(got.height - pose.height)).toBeLessThan(0.002);
      expect(Math.abs(got.speed - pose.speed)).toBeLessThan(0.01);
      expect(got.mode).toBe(pose.mode);
      expect(degrees(got.up, up)).toBeLessThan(0.2);
      expect(degrees(got.forward, forward)).toBeLessThan(0.2);
    }
  });

  it('keeps an ant on level ground exactly level', () => {
    const got = overTheWire({ at: world(0, 0), height: 0, up: v3(0, 1, 0), forward: v3(0, 0, 1), mode: 'surface', speed: 0 });
    expect(got.up).toEqual({ x: 0, y: 1, z: 0 });
  });

  it('always unpacks to two unit directions at right angles, whatever the bits say', () => {
    const wire = newWirePose();
    for (let i = 0; i < 5000; i += 1) {
      wire.turn = Math.floor(random() * 0x100000000);
      const { up, forward } = fromWire(wire);
      expect(Math.abs(length(up) - 1)).toBeLessThan(1e-9);
      expect(Math.abs(length(forward) - 1)).toBeLessThan(1e-9);
      expect(Math.abs(dot(up, forward))).toBeLessThan(1e-9);
    }
  });

  it('copes with a forward that says nothing', () => {
    for (const up of [v3(0, 1, 0), v3(1, 0, 0), v3(0, 0, -1)]) expect(Number.isFinite(packTurn(up, up))).toBe(true);
  });

  it('refuses to send a pose with a broken number in it', () => {
    const pose: AntPose = { at: world(Number.NaN, 0), height: 0, up: v3(0, 1, 0), forward: v3(0, 0, 1), mode: 'surface', speed: 0 };
    expect(toWire(pose, 1, newWirePose())).toBe(false);
  });
});

describe('lining up clocks', () => {
  /** Messages stamped by a clock 5000 ms ahead, each `trip` ms on the way. */
  const run = (line: ClockLine, from: number, ms: number, trip: () => number): void => {
    for (let t = from; t < from + ms; t += 66) line.hear(t + 5000, t + trip());
  };

  it('goes by the quickest trips and ignores the slow ones', () => {
    const line = new ClockLine();
    run(line, 0, 8000, () => 100 + random() * 30 + (random() < 0.05 ? 400 : 0));
    // 5000 ahead, less the 100 ms every message needs.
    expect(line.toTheirs(8000)).toBeGreaterThan(12_880);
    expect(line.toTheirs(8000)).toBeLessThan(12_901);
  });

  it('follows when the network gets slower for good, without a jump', () => {
    const line = new ClockLine();
    run(line, 0, 4000, () => 50);
    let last = line.toTheirs(4000);
    for (let t = 4000; t < 18_000; t += 66) {
      line.hear(t + 5000, t + 200);
      const now = line.toTheirs(t + 200);
      if (t > 4300) expect(now - last).toBeGreaterThan(55);
      last = now;
    }
    expect(line.toTheirs(18_200)).toBeCloseTo(18_200 + 5000 - 200, -1);
  });
});
