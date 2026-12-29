/**
 * WHERE ONE ON FOOT HAS ITS PLACE BESIDE HER while it comes along. Each has one of its own, beside her or behind, by the way SHE goes and not by where she looks. None is ahead of her: whoever walks ahead seems to lead (Joshua, 2026-12-27, of
 * her guardians, whose places `guard/follow.ts` finds). Nor is any in the way of the picture, in somebody else, in the water or where something stands that is too high to get over. Whoever has a place keeps it until there is a much better one.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { Body } from '../colony/Walker';
import type { Country } from '../guard/follow';
import type { Vec3 } from '../vec';
import { COMPANIONS, type Fellow } from './contract';

const { turns: TURNS, gap: GAP, apart: APART, keeps: KEEPS, clear: CLEAR } = COMPANIONS.beside, RAD = Math.PI / 180;
/** s: so often it looks whether there is a better one. */
const LOOKS = 0.25;
/** cm: so much each place counts as farther off than the one named before it, a place that is somebody else's for each cm the two are in each other, and one that is right in the way of the picture. */
const NEXT = 0.4, TAKEN = 4, BEFORE = 8;

/** She whom it goes with, and what is round her. */
export interface Leader {
  readonly at: WorldPoint;
  readonly height: number;
  readonly length: number;
  /** The way she goes, or went last: flat, and one long. */
  readonly heading: Vec3;
  readonly eye: Body | null;
  /** So many times as far off as usual they are to keep. */
  readonly spread: number;
}

/** So far round from the way she goes, radians, and so far off, cm. */
export function roundHer({ at: { wx, wz }, heading: { x, z } }: Pick<Leader, 'at' | 'heading'>, turn: number, far: number): WorldPoint {
  const way = Math.atan2(x, z) + turn;
  return world(wx + Math.sin(way) * far, wz + Math.cos(way) * far);
}

/** 0..1: how much of the view of her somebody would take away there. */
export function blocks(p: WorldPoint, floor: number, half: number, { at, height, eye }: Pick<Leader, 'at' | 'height' | 'eye'>): number {
  if (eye === null) return 0;
  const { at: { wx, wz }, height: high } = eye, dx = at.wx - wx, dy = height - high, dz = at.wz - wz, long = dx * dx + dy * dy + dz * dz, px = p.wx - wx, py = floor + half * 0.5 - high, pz = p.wz - wz;
  const t = long > 0 ? Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / long)) : 0;
  return Math.max(0, 1 - Math.hypot(px - dx * t, py - dy * t, pz - dz * t) / (CLEAR + half));
}

export class Beside {
  /** Which way round its place is, radians, and whether it has one. */
  turn = 0;
  private has = false;
  private looks = 0;

  /** Where its place is now, or null: there is none. `me`: where it is and how long that one is. `taken`: whoever else goes with her, and the places that are spoken for; asked only when it looks. */
  now(me: Fellow, her: Leader, taken: () => readonly Fellow[], country: Pick<Country, 'heightAt' | 'isGood' | 'isFree'>, dt: number): WorldPoint | null {
    const far = (her.length + me.length) / 2 + GAP * her.spread;
    if ((this.looks -= dt) <= 0) {
      this.looks = LOOKS;
      const others = taken();
      let best = Infinity;
      for (const [i, degrees] of TURNS.entries()) {
        const turn = degrees * RAD, p = roundHer(her, turn, far), cost = this.costOf(p, me, her, others, country) + i * NEXT - (this.has && turn === this.turn ? KEEPS : 0);
        if (cost >= best || !country.isGood(p) || !country.isFree(p)) continue;
        best = cost;
        this.turn = turn;
      }
      this.has = best < Infinity;
    }
    return this.has ? roundHer(her, this.turn, far) : null;
  }

  /** It is somewhere else: any place is as good as another. */
  forgets(): void {
    this.has = false;
    this.looks = 0;
  }

  /** What speaks against a place, cm: the way there, whoever is in it already, and that it is in the way of the picture. */
  private costOf(p: WorldPoint, me: Fellow, her: Leader, taken: readonly Fellow[], country: Pick<Country, 'heightAt'>): number {
    let cost = Math.hypot(p.wx - me.at.wx, p.wz - me.at.wz) + BEFORE * blocks(p, country.heightAt(p), me.length / 2, her);
    for (const { at, length } of taken) cost += TAKEN * Math.max(0, (length + me.length) / 2 + APART - Math.hypot(at.wx - p.wx, at.wz - p.wz));
    return cost;
  }
}
