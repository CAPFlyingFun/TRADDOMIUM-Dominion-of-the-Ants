/**
 * HOW SHE HOLDS HERSELF ON AN ANIMAL (Joshua, 2026-12-31: “a low crouched riding posture … subtle swaying, breathing, antenna movement and head movement”). `Passenger.ts` says where on it she is, `Footholds.ts` where her feet are, and this what her body does over them. One of these is for
 * one ant on one phone.
 *
 * SHE IS LOW, and lower when it shakes itself, leaps or falls.
 * SHE SWAYS: her body is a little late for everything the animal does, and swings back over her feet. Those stay where they are, so she never sways farther than her legs reach.
 * A LEG THAT SWINGS ROUND in a tenth of a second takes her feet along and not at once her body (`whips`, `trails`).
 * SHE BREATHES AND LOOKS ABOUT by the world's clock.
 *
 * All of it follows from how the animal is drawn and from that clock. So nothing is sent, and she does the same on every phone.
 *
 * Pure.
 */
import type { Act } from '../hunters/contract';
import type { Jointed } from '../hunters/bodies';
import { intoFrame } from '../hunters/perches';
import { copy, cross, normalize, set, tangent, v3 } from '../vec';
import { Footholds, type Foot, type Held, type Stance } from './Footholds';
import type { Aboard } from './Passenger';
import { RIDE } from './ride';

const { holds: H } = RIDE;
/** s: her speed is taken over so long, or every little step of the animal's would be a push. No frame counts for longer than the second. */
const SMOOTH = 0.05, LONGEST = 0.05;
/** So often she sways only half as far, if a leg would be too short. */
const HALVES = 4;
/** What an animal does to get rid of whoever is on it, or that nobody stays on easily: she is down before it is felt. */
const HARD: ReadonlySet<Act | null> = new Set<Act>(['shakes', 'leaps', 'charges', 'tosses', 'whirls', 'rocks', 'darts']);
const d = v3(), q = v3(), v = v3(), goes = v3(), aside = v3();

/** Goes to and fro without ever doing the same twice, -1..1. */
const wanders = (t: number): number => (Math.sin(t) + Math.sin(t * 0.618 + 1.3) + Math.sin(t * 1.71 + 4.1)) / 2.4;

export class Clings {
  readonly footholds: Footholds;
  get feet(): readonly Foot[] {
    return this.footholds.feet;
  }
  get low(): number {
    return this.held.low;
  }
  /** Her body as it is to be drawn. */
  readonly held: { -readonly [K in keyof Held]: Held[K] } = { at: v3(), up: v3(0, 1, 0), forward: v3(0, 0, 1), low: 0 };
  /** Where her head turns, rad: to her left, and down. */
  yaw = 0;
  nod = 0;
  /** s of the world's clock, for what goes on by itself. */
  clock = 0;
  /** How hard she presses herself to it, 0..1. */
  presses = 0;
  private fresh = true;
  private lies = 0;
  /** Where she was in the last frame: in the world, and in the animal's own frame, cm. */
  private readonly was = v3();
  private readonly lay = v3();
  /** How fast she goes, how far she has swayed and how fast that is, cm. */
  private readonly speed = v3();
  private readonly off = v3();
  private readonly sways = v3();
  private readonly hips: number;

  /** `phase`: 0..1, so that two of them don't breathe as one. */
  constructor(legs: readonly Stance[], private readonly phase = 0) {
    this.footholds = new Footholds(legs);
    this.hips = legs.reduce((sum, { root }) => sum + root[1], 0) / Math.max(1, legs.length);
  }

  /** Nobody has looked at her for a while. */
  forget(): void {
    this.fresh = true;
    this.footholds.forget();
  }

  /** When the animal has moved and she on it. `length`: how long she is, cm. `others`: whoever else has her feet on it. */
  step(moves: Jointed, is: Pick<Aboard, 'at' | 'up' | 'forward' | 'speed' | 'isThere'>, length: number, worldMs: number, dt: number, others?: Iterable<Footholds>): void {
    const { held, was, lay, speed, off, sways, footholds } = this, { size } = moves.frame, s = Math.min(dt, LONGEST);
    intoFrame(moves, is.at, q);
    set(q, q.x * size, q.y * size, q.z * size);
    const isNew = this.fresh || Math.hypot(is.at.x - was.x, is.at.y - was.y, is.at.z - was.z) > H.jumps + length;
    if (isNew) {
      this.fresh = false;
      for (const each of [speed, off, sways]) set(each, 0, 0, 0);
      copy(was, is.at);
      this.lies = is.isThere ? 1 : 0;
      this.presses = 0;
      footholds.forget();
    }
    copy(held.up, is.up);
    copy(held.forward, is.forward);
    copy(held.at, is.at);
    if (!isNew && dt > 0) this.trails(moves, length, dt);
    intoFrame(moves, held.at, lay);
    set(lay, lay.x * size, lay.y * size, lay.z * size);

    // What the animal does to her: how much faster she goes than a moment ago.
    if (!isNew && s > 0) {
      const k = 1 - Math.exp(-s / SMOOTH);
      set(goes, (held.at.x - was.x) / dt, (held.at.y - was.y) / dt, (held.at.z - was.z) / dt);
      set(v, (goes.x - speed.x) * k, (goes.y - speed.y) * k, (goes.z - speed.z) * k);
      set(speed, speed.x + v.x, speed.y + v.y, speed.z + v.z);
      const push = Math.hypot(v.x, v.y, v.z) / s, hard = HARD.has(moves.act) ? 1 : Math.min(1, Math.max(0, (push - H.calm) / (H.hard - H.calm))), [down, up] = H.presses;
      this.presses += (hard - this.presses) * (1 - Math.exp(-s / (hard > this.presses ? down : up)));
      const w = H.swings * 2 * Math.PI, damps = Math.exp(-2 * H.damps * w * s);
      set(sways, (sways.x - v.x * H.gives - off.x * w * w * s) * damps, (sways.y - v.y * H.gives - off.y * w * w * s) * damps, (sways.z - v.z * H.gives - off.z * w * w * s) * damps);
      set(off, off.x + sways.x * s, off.y + sways.y * s, off.z + sways.z * s);
      this.lies += ((is.isThere ? 1 : 0) - this.lies) * (1 - Math.exp(-s / H.settles));
    }
    copy(was, held.at);

    // How low, and her breath.
    const t = this.clock = worldMs / 1000, [far, often] = H.breathes, calm = H.crawls + (H.lies - H.crawls) * this.lies;
    held.low = (calm + (H.pressed - calm) * this.presses) * this.hips - far * this.lies * (1 - this.presses) * (0.5 + 0.5 * Math.sin((t * often + this.phase) * 2 * Math.PI));
    const [wide, high] = H.looks, about = this.lies * (1 - this.presses), at = t * 0.9 + this.phase * 40;
    this.yaw = wide * about * wanders(at);
    this.nod = high * about * wanders(at * 1.3 + 7);

    footholds.step(moves, held, length, is.speed, dt, others);
    this.swings(length);
  }

  /** What swings round faster than anybody could hold on leaves her body a little behind. */
  private trails(moves: Jointed, length: number, dt: number): void {
    const { held: { at }, was, lay } = this, { x, y, z, size, at: mid } = moves.frame, most = H.whips * dt;
    // By the animal, and by the world: a foot of it that stands still goes back under its body.
    const byIt = Math.hypot(q.x - lay.x, q.y - lay.y, q.z - lay.z), byAll = Math.hypot(at.x - was.x, at.y - was.y, at.z - was.z);
    if (Math.min(byIt, byAll) <= most) return;
    const back = Math.min(H.trails * length, byIt - most) / byIt;
    set(d, (q.x - lay.x) * back, (q.y - lay.y) * back, (q.z - lay.z) * back);
    set(d, (q.x - d.x) / size, (q.y - d.y) / size, (q.z - d.z) / size);
    set(at, mid.x + (x.x * d.x + y.x * d.y + z.x * d.z) * size, mid.y + (x.y * d.x + y.y * d.y + z.y * d.z) * size, mid.z + (x.z * d.x + y.z * d.y + z.z * d.z) * size);
  }

  /** Her body to one side over her feet, and leaning that way. */
  private swings(length: number): void {
    const { held: { at, up, forward }, held, off, footholds } = this, most = H.sways * length;
    tangent(aside, off, up);
    const [wide, often, full] = H.rocks, { speed, clock } = this, rocks = wide * length * Math.min(1, Math.hypot(speed.x, speed.y, speed.z) / full) * wanders((clock * often + this.phase) * 2 * Math.PI);
    cross(d, up, forward);
    set(aside, aside.x + d.x * rocks, aside.y + d.y * rocks, aside.z + d.z * rocks);
    const far = Math.hypot(aside.x, aside.y, aside.z);
    if (far < 1e-5) return;
    copy(d, at);
    copy(v, up);
    copy(goes, forward);
    let to = (most * Math.tanh(far / most)) / far;
    for (let i = 0; i <= HALVES; i += 1, to = i === HALVES ? 0 : to / 2) {
      const lean = (to * H.leans) / length;
      set(at, d.x + aside.x * to, d.y + aside.y * to, d.z + aside.z * to);
      normalize(set(up, v.x + aside.x * lean, v.y + aside.y * lean, v.z + aside.z * lean));
      tangent(forward, goes, up);
      normalize(forward, goes);
      if (to === 0 || !footholds.isTorn(held, length)) return;
    }
  }
}
