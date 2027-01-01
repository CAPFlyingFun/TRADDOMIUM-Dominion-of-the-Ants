/** Hand-made places for the ant tests, and a way to walk an ant through them while checking every frame. */
import type { Mover } from '../../src/game/ants/flight';
import { MARCH } from '../../src/game/ants/paces';
import { expect } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { newBody, STILL, type AntBody, type AntIntent } from '../../src/game/ants/body';
import { bodyLength, topSpeedOf, type AntKindId } from '../../src/game/ants/kinds';
import { stepAnt } from '../../src/game/ants/motion';
import { CombinedSurface, newHit, type Solid, type SolidSource, type SurfaceWorld } from '../../src/game/ground/surface';
import { DEFAULT_SETTINGS, type WorldSettings } from '../../src/game/settings';
import { dot, length, v3, type Vec3 } from '../../src/game/vec';

/** True island coordinates, so nothing passes only because it is near zero. */
export const OX = 2_345_678, OZ = 1_234_567;
export const FRAMES = [1 / 60, 1 / 30, 0.05] as const;

export const slab = (x: number, y: number, z: number, hx: number, hy: number, hz: number, round = 0, up: Vec3 = v3(0, 1, 0), side: Vec3 = v3(1, 0, 0)): Solid =>
  ({ shape: 'slab', kind: 'wood', x: OX + x, y, z: OZ + z, hx, hy, hz, up, side, round });
export const rod = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb = ra): Solid =>
  ({ shape: 'capsule', kind: 'plant', ax: OX + ax, ay, az: OZ + az, bx: OX + bx, by, bz: OZ + bz, ra, rb });
export const pebble = (x: number, y: number, z: number, rx: number, ry: number, rz: number, turn = 0): Solid =>
  ({ shape: 'ellipsoid', kind: 'rock', x: OX + x, y, z: OZ + z, rx, ry, rz, up: v3(0, 1, 0), side: v3(Math.cos(turn), 0, Math.sin(turn)) });

export interface Place {
  readonly surface: SurfaceWorld;
  asked: number;
}

export function place(solids: readonly Solid[], ground: (x: number, z: number) => number = () => 0, water: (x: number, z: number) => number | null = () => null): Place {
  const source: SolidSource = { solidsNear: () => solids };
  const inner = new CombinedSurface({ heightAt: (at) => ground(at.wx - OX, at.wz - OZ) }, source, (at) => water(at.wx - OX, at.wz - OZ));
  const made: Place = {
    asked: 0,
    surface: {
      groundAt: (at) => inner.groundAt(at),
      waterAt: (at) => inner.waterAt(at),
      nearest: (at: WorldPoint, height, out) => {
        made.asked++;
        return inner.nearest(at, height, out);
      },
    },
  };
  return made;
}

/** A level camera facing `yaw` and tipped down by `pitch`, as the third-person one is. */
export function camera(yaw: number, pitch = 0.35): Pick<AntIntent, 'look' | 'right'> {
  return {
    look: v3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)),
    right: v3(-Math.cos(yaw), 0, Math.sin(yaw)),
  };
}

export const push = (moveX: number, moveY: number, more: Partial<AntIntent> = {}): AntIntent => ({ ...STILL, ...camera(0), moveX, moveY, pace: MARCH, ...more });

export interface Walked {
  /** Largest gap between her feet and the nearest surface while on foot, body lengths. */
  gap: number;
  /** Fastest single step, as a share of the speed allowed plus one corner stride. */
  overspeed: number;
  /** Most the drawn up turned in one step, rad per second. */
  upRate: number;
  frames: number;
}

export class Walker {
  readonly body: AntBody;
  readonly seen: Walked = { gap: 0, overspeed: 0, upRate: 0, frames: 0 };
  private readonly hit = newHit();

  constructor(readonly where: Place, kind: AntKindId = 'worker', x = 0, y = 0, z = 0, readonly settings: WorldSettings = DEFAULT_SETTINGS, as?: Mover) {
    this.body = { ...newBody(kind, world(OX + x, OZ + z), y), ...(as === undefined ? {} : { as }) };
  }

  get x(): number { return this.body.at.wx - OX; }
  get y(): number { return this.body.height; }
  get z(): number { return this.body.at.wz - OZ; }

  /** How far she really is from the nearest surface, cm. */
  distance(): number {
    const asked = this.where.asked;
    const d = this.where.surface.nearest(this.body.at, this.body.height, this.hit).distance;
    this.where.asked = asked;
    return d;
  }

  /** One frame, checked. */
  step(intent: AntIntent, dt: number): void {
    const b = this.body;
    const bx = this.x, by = this.y, bz = this.z, up = { ...b.up }, wasMode = b.mode;
    stepAnt(b, intent, this.where.surface, this.settings, dt);
    const who = b.as === undefined ? b.kind : b, L = bodyLength(who, this.settings);
    const s = this.seen;
    s.frames++;
    expect(Math.abs(length(b.up) - 1)).toBeLessThan(1e-6);
    expect(Math.abs(length(b.forward) - 1)).toBeLessThan(1e-6);
    expect(Math.abs(dot(b.up, b.forward))).toBeLessThan(1e-6);
    const went = Math.hypot(this.x - bx, this.y - by, this.z - bz);
    const top = topSpeedOf(who, this.settings);
    if (b.mode === wasMode) s.overspeed = Math.max(s.overspeed, (went - 0.2 * L) / (top * dt));
    s.upRate = Math.max(s.upRate, Math.acos(Math.min(1, dot(up, b.up))) / dt);
    if (b.mode === 'surface') s.gap = Math.max(s.gap, Math.abs(this.distance()) / L);
  }

  run(intent: AntIntent | (() => AntIntent), seconds: number, dt: number, each?: () => void): this {
    for (let t = 0; t < seconds - 1e-9; t += dt) {
      this.step(typeof intent === 'function' ? intent() : intent, dt);
      each?.();
    }
    return this;
  }
}
