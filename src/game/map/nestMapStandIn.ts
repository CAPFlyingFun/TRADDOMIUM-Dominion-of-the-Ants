/**
 * STANDS IN until the other half of the maps is merged: the picture of a nest (`map/nestMap.ts`) and what she has discovered
 * (`discovery/`). When both are there `Maps.ts` and `World.ts` take them instead, and this file goes.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { NestPlan } from '../nest/plan';
import { onMap, type Known, type MapMark, type MapView, type NestKnown } from './contract';

const TAU = Math.PI * 2;

export class NestPicture {
  draw(ink: CanvasRenderingContext2D, view: MapView, nest: { name: string; at: WorldPoint; base: number; plan: NestPlan }, known: NestKnown, her: { at: WorldPoint; height: number } | null, marks: readonly MapMark[]): void {
    ink.fillStyle = '#2a1c11';
    ink.fillRect(0, 0, view.wide, view.high);
    const on = (x: number, z: number): { x: number; y: number } => onMap(view, nest.at.wx + x, nest.at.wz + z);
    ink.lineCap = ink.lineJoin = 'round';
    for (const { points, radii } of nest.plan.tunnels) {
      ink.beginPath();
      for (const p of points) {
        const { x, y } = on(p.x, p.z);
        ink.lineTo(x, y);
      }
      ink.lineWidth = (radii[0] * 2) / view.scale;
      ink.strokeStyle = '#8a623d';
      ink.stroke();
    }
    nest.plan.rooms.forEach(({ at, wide }, i) => {
      if (!known.rooms.has(i)) return;
      const { x, y } = on(at.x, at.z);
      ink.beginPath();
      ink.arc(x, y, wide / view.scale, 0, TAU);
      ink.fillStyle = '#a97a4c';
      ink.fill();
    });
    for (const { at, tint } of marks) {
      const { x, y } = onMap(view, at.wx, at.wz);
      ink.beginPath();
      ink.arc(x, y, 4, 0, TAU);
      ink.fillStyle = tint;
      ink.fill();
    }
    if (her === null) return;
    const { x, y } = onMap(view, her.at.wx, her.at.wz);
    ink.beginPath();
    ink.arc(x, y, 5, 0, TAU);
    ink.fillStyle = '#fff6e0';
    ink.fill();
  }
}

const everything = <T>(): ReadonlySet<T> => ({ has: () => true, size: Infinity }) as unknown as ReadonlySet<T>;
const ALL: NestKnown = { rooms: everything(), tunnels: everything(), mouths: everything() };

/** She knows it all. */
export const EVERYTHING: Known = { versions: { island: 0, ground: 0, nests: 0 }, cells: { island: 14_600, ground: 50 }, region: () => true, island: () => true, ground: () => true, nest: () => ALL };

/** For looking at the fog: a walk from her home outward, as somebody may have gone. */
export function walked(from: WorldPoint, versions = { island: 1, ground: 1, nests: 1 }): Known {
  const near = (at: WorldPoint, ax: number, az: number, bx: number, bz: number, far: number): boolean => {
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((at.wx - ax) * dx + (at.wz - az) * dz) / (dx * dx + dz * dz))), a = Math.atan2(at.wz - az, at.wx - ax);
    return Math.hypot(at.wx - ax - dx * t, at.wz - az - dz * t) < far * (1 + 0.12 * Math.sin(a * 5));
  };
  return {
    ...EVERYTHING, versions,
    region: (id) => ['kealia', 'kapaa', 'lihue'].includes(id),
    island: (at) => near(at, from.wx, from.wz, from.wx - 900_000, from.wz + 700_000, 260_000),
    ground: (at) => near(at, from.wx, from.wz, from.wx + 180, from.wz + 60, 150) || near(at, from.wx + 180, from.wz + 60, from.wx + 420, from.wz - 260, 110),
  };
}

