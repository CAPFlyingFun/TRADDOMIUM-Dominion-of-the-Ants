/**
 * SIX FEET THAT HOLD ON TO AN ANIMAL (Joshua, 2026-12-31: “Establish six foot-contact anchors … Keep feet planted or adjust them naturally as the carrier moves”). One of these is for one ant on one phone, and says where her feet are. What bends her legs to them
 * is the same as everywhere (`ants/antLegs.ts`, `ants/grip.ts`).
 *
 * A FOOT STANDS at a spot of a part of the animal (`Perch`), and goes where that goes: it never slides, however the joints move under her. Nothing of it is looked for again as long as it stands.
 * IT IS LIFTED and set down anew when it has come too far from where it belongs under her, for she has crawled on or the part it is on has moved. Her feet go in threes, as an ant walks: as long as one of the one three is in the air the other three hold on.
 * IT IS SET DOWN on the skin nearest to where it belongs, as far as her leg can reach, and not in the foot of somebody else.
 *
 * Pure.
 */
import type { Jointed } from '../hunters/bodies';
import { intoFrame, outOf, perchIn, perchOn, pointed, skinGap, type Perch } from '../hunters/perches';
import { copy, cross, dot, normalize, set, v3, type Vec3 } from '../vec';
import { RIDE } from './ride';

/** What there is to know of one leg, as she stands on a flat floor, in her own lengths: where its foot is, to her left and ahead, and how high its ankle is over that; where it turns at her body; how far it reaches; and which three it goes with. */
export interface Stance {
  readonly x: number;
  readonly z: number;
  readonly ankle: number;
  readonly root: readonly [number, number, number];
  readonly reach: number;
  readonly set: 0 | 1;
}
/** One foot. `at`: where it touches, `out`: the way out of what it touches: x = wx, y = height, z = wz. `lift`: cm it is off it. `holds`: false, it is in the air. */
export interface Foot {
  readonly at: Vec3;
  readonly out: Vec3;
  lift: number;
  holds: boolean;
  /** What it is on, or null: there is nothing there for it. */
  on: Perch | null;
  from: Perch | null;
  /** How far its step has come, 0..1. */
  along: number;
  /** Where it belongs under her, in her own ways and lengths, as it was when it was set down. */
  readonly home: Vec3;
}
/** How she holds herself: where the middle of her is over her feet, which way is up and which way she faces, and how far she has let her body down, in her own lengths. */
export interface Held {
  readonly at: Vec3;
  readonly up: Vec3;
  readonly forward: Vec3;
  readonly low: number;
}

const { feet: F } = RIDE;
/** So often a place is looked for nearer to her, when the first one is out of reach, and by how much of the way each time. */
const TRIES = 4, NEARER = 0.3;
const X = v3(), want = v3(), to = v3(), n = v3(), root = v3(), a = v3(), spot = v3();
/** Where to look beside a place that is taken, in her own lengths. */
const ASIDE: readonly (readonly [number, number])[] = [[0, 0], [0, 0.09], [0, -0.09], [0.09, 0], [-0.09, 0]];

export class Footholds {
  readonly feet: readonly Foot[];
  private fresh = true;
  /** s since any of them was lifted. */
  private still = 0;
  /** How fast she crawls, in her own lengths a second. */
  private goes = 0;

  constructor(private readonly legs: readonly Stance[]) {
    this.feet = legs.map(() => ({ at: v3(), out: v3(0, 1, 0), lift: 0, holds: true, on: null, from: null, along: 1, home: v3() }));
  }

  /** Nobody has looked at her for a while: all of them are where they belong at once. */
  forget(): void {
    this.fresh = true;
  }

  /** When the animal has moved and she on it. `crawls`: how fast she goes over it, cm/s. `others`: whoever else has her feet on it. Returns how many were set down anew or lifted. */
  step(moves: Jointed, body: Held, length: number, crawls: number, dt: number, others: Iterable<Footholds> = NOBODY): number {
    const { feet, legs } = this;
    cross(X, body.up, body.forward);
    this.goes = crawls / length;
    let changes = 0;
    if (this.fresh) {
      this.fresh = false;
      for (let i = 0; i < legs.length; i += 1) {
        this.land(i, moves, body, length, 0, others);
        Object.assign(feet[i], { from: null, along: 1, lift: 0, holds: feet[i].on !== null });
      }
      changes = legs.length;
    }
    const swings = [0, 0];
    for (let i = 0; i < legs.length; i += 1) if (feet[i].along < 1) swings[legs[i].set] += 1;
    // Where each is, and how far that is from where it belongs under her.
    const off = [0, 0];
    for (let i = 0; i < legs.length; i += 1) {
      const foot = feet[i];
      this.carry(foot, moves, length, dt);
      if (foot.along < 1) continue;
      this.stray[i] = this.isSwallowed(i, moves, length) ? 2 : this.strays(i, body, length);
      off[legs[i].set] = Math.max(off[legs[i].set], this.stray[i]);
    }
    this.turn = (this.turn + 1) % 3;
    this.still = swings[0] + swings[1] > 0 || crawls > 0 ? 0 : this.still + dt;
    if (swings[0] + swings[1] > 0) return changes;
    const set1 = off[1] > off[0] ? 1 : 0;
    if (off[set1] > 1) {
      // The others of her three go with it, if they would have to soon anyway.
      for (let i = 0; i < legs.length; i += 1) if (legs[i].set === set1 && this.stray[i] > F.along) changes += this.lifts(i, moves, body, length, others);
    } else if (this.still > F.settles) {
      // She has come to rest: one after the other is put right.
      let worst = -1;
      for (let i = 0; i < legs.length; i += 1) if (this.stray[i] > F.neat && (worst < 0 || this.stray[i] > this.stray[worst])) worst = i;
      if (worst >= 0) changes += this.lifts(worst, moves, body, length, others);
      this.still = 0;
    }
    return changes;
  }
  private readonly stray: number[] = [];
  private turn = 0;

  /** Has another part of the animal come over what that foot stands on? Two of them are asked about in each frame. */
  private isSwallowed(i: number, moves: Jointed, length: number): boolean {
    const { at, on } = this.feet[i];
    return i % 3 === this.turn && on !== null && skinGap(moves, intoFrame(moves, at, a), n) * moves.frame.size < -F.deep * length * 1.5;
  }

  /** So far it is from where it belongs, 1: as far as it may be. More, when her leg is too short for it. */
  private strays(i: number, { at, up, forward, low }: Held, length: number): number {
    const foot = this.feet[i], { root: [rx, ry, rz], reach, ankle } = this.legs[i];
    if (foot.on === null) return 2;
    set(a, (foot.at.x - at.x) / length, (foot.at.y - at.y) / length, (foot.at.z - at.z) / length);
    const x = dot(a, X), y = dot(a, up), z = dot(a, forward), ahead = z - foot.home.z, k = ankle;
    // While she crawls one that is ahead of its place is right where it was meant to be.
    const off = Math.hypot(x - foot.home.x, y - foot.home.y, this.goes > 0 && ahead > 0 ? 0 : ahead) / F.strays;
    const far = Math.hypot(x + k * dot(foot.out, X) - rx, y + k * dot(foot.out, up) - (ry - low), z + k * dot(foot.out, forward) - rz);
    return far > reach * F.taut ? Math.max(off, 1 + far - reach * F.taut) : off;
  }

  /** With her body like that, could a leg of hers no longer reach what its foot holds on to? */
  isTorn({ at, up, forward, low }: Held, length: number): boolean {
    cross(X, up, forward);
    for (let i = 0; i < this.legs.length; i += 1) {
      const { holds, at: foot, out } = this.feet[i], { root: [rx, ry, rz], reach, ankle } = this.legs[i];
      if (!holds) continue;
      set(a, (foot.x - at.x) / length + ankle * out.x, (foot.y - at.y) / length + ankle * out.y, (foot.z - at.z) / length + ankle * out.z);
      if (Math.hypot(dot(a, X) - rx, dot(a, up) - (ry - low), dot(a, forward) - rz) > reach * F.taut) return true;
    }
    return false;
  }

  private lifts(i: number, moves: Jointed, body: Held, length: number, others: Iterable<Footholds>): number {
    const foot = this.feet[i], from = foot.on;
    this.land(i, moves, body, length, Math.min(F.leads, this.goes * F.takes[1]), others);
    if (foot.on === null && from === null) return 0;
    foot.from = from;
    foot.along = 0;
    foot.holds = false;
    return 1;
  }

  /** Where that foot is to stand, `lead` of her lengths farther on than where it belongs. */
  private land(i: number, moves: Jointed, { at, up, forward, low }: Held, length: number, lead: number, others: Iterable<Footholds>): void {
    const foot = this.feet[i], leg = this.legs[i], [rx, ry, rz] = leg.root, trunk = moves.kind.eggs.length;
    // As long as she lies still a foot of hers would rather be on the trunk than on a leg of the animal beside her, which goes to and fro.
    let second: Perch | null = null;
    set(root, at.x + (X.x * rx + up.x * (ry - low) + forward.x * rz) * length, at.y + (X.y * rx + up.y * (ry - low) + forward.y * rz) * length, at.z + (X.z * rx + up.z * (ry - low) + forward.z * rz) * length);
    foot.on = null;
    for (const [dx, dz] of ASIDE) {
      let x = leg.x * F.wide + dx, z = leg.z + lead + dz;
      for (let k = 0; k < TRIES; k += 1) {
        set(want, at.x + (X.x * x + forward.x * z) * length, at.y + (X.y * x + forward.y * z) * length, at.z + (X.z * x + forward.z * z) * length);
        const perch = this.skinAt(moves, want, length);
        if (perch !== null) {
          perchIn(moves, perch, to);
          way(moves, perch, n);
          const far = Math.hypot(to.x + n.x * leg.ankle * length - root.x, to.y + n.y * leg.ankle * length - root.y, to.z + n.z * leg.ankle * length - root.z);
          if (far < leg.reach * F.easy * length) {
            if (this.goes === 0 && perch.part >= trunk) second ??= perch;
            else {
              foot.on = perch;
              break;
            }
          }
        }
        // Nearer to under her hip.
        x += (rx - x) * NEARER;
        z += (rz - z) * NEARER;
      }
      if (foot.on !== null && !isTaken(to, F.apart * length, this, others)) break;
    }
    foot.on ??= second;
    if (foot.on === null) return;
    perchIn(moves, foot.on, to);
    set(a, (to.x - at.x) / length, (to.y - at.y) / length, (to.z - at.z) / length);
    set(foot.home, dot(a, X), dot(a, up), dot(a, forward) - lead);
  }

  /** The spot of its skin nearest to there, and really on the outside of it: where two parts go into one another that is not the nearest of the one. */
  private skinAt(moves: Jointed, p: Vec3, length: number): Perch | null {
    copy(spot, p);
    for (let k = 0; k < 3; k += 1) {
      const perch = perchOn(moves, spot, F.looks * length);
      if (perch === null) return null;
      perchIn(moves, perch, to);
      const deep = skinGap(moves, intoFrame(moves, to, a), n) * moves.frame.size;
      if (deep > -F.deep * length) return perch;
      const { x, y, z } = moves.frame, out = -deep + F.deep * length;
      set(spot, to.x + (x.x * n.x + y.x * n.y + z.x * n.z) * out, to.y + (x.y * n.x + y.y * n.y + z.y * n.z) * out, to.z + (x.z * n.x + y.z * n.y + z.z * n.z) * out);
    }
    return null;
  }

  /** Where it is now: with what it stands on, or on its way from there to where it is set down. */
  private carry(foot: Foot, moves: Jointed, length: number, dt: number): void {
    const { on, from } = foot;
    if (on === null) {
      foot.holds = false;
      foot.along = 1;
      return;
    }
    perchIn(moves, on, foot.at);
    way(moves, on, foot.out);
    if (foot.along >= 1) return;
    const fast = Math.min(1, this.goes / F.fast);
    foot.along = Math.min(1, foot.along + dt / (F.takes[1] + (F.takes[0] - F.takes[1]) * fast));
    foot.holds = foot.along >= 1;
    if (foot.holds) {
      foot.lift = 0;
      foot.from = null;
      return;
    }
    const t = foot.along, go = t * t * (3 - 2 * t);
    if (from !== null) {
      perchIn(moves, from, a);
      set(foot.at, a.x + (foot.at.x - a.x) * go, a.y + (foot.at.y - a.y) * go, a.z + (foot.at.z - a.z) * go);
      way(moves, from, a);
      normalize(set(foot.out, a.x + (foot.out.x - a.x) * go, a.y + (foot.out.y - a.y) * go, a.z + (foot.out.z - a.z) * go), foot.out);
    }
    foot.lift = 4 * t * (1 - t) * F.lifts * length;
  }
}

const NOBODY: readonly Footholds[] = [];

/** Out of the skin at a perch, in the world. */
function way(moves: Jointed, perch: Perch, out: Vec3): void {
  const { frame: { x, y, z }, kind: { key } } = moves;
  outOf(key, perch, out);
  pointed(moves, perch.part, out.x, out.y, out.z, out);
  const { x: u, y: v, z: w } = out;
  set(out, x.x * u + y.x * v + z.x * w, x.y * u + y.y * v + z.y * w, x.z * u + y.z * v + z.z * w);
}

/** Is a foot of somebody else as near to there as that, cm? */
function isTaken(p: Vec3, near: number, me: Footholds, others: Iterable<Footholds>): boolean {
  for (const other of others) if (other !== me) for (const { at, on } of other.feet) if (on !== null && Math.hypot(at.x - p.x, at.y - p.y, at.z - p.z) < near) return true;
  return false;
}
