/**
 * A LEAP from where it stands to somewhere else: so high, evenly along, and up and down again like anything that is thrown. Where it ends is settled before it begins. Only one thing changes that on the way: somebody is in it, and then it
 * ends at her (`endsAfter`), sooner and never farther round.
 *
 * NOTHING IS LEAPT THROUGH. Before it is off it feels the whole way (`feels`), a few questions at a time: from each point on it goes on as far as there is room, so that nothing is missed. While that isn't done nobody knows whether it is `free`.
 *
 * Pure. The server runs this file.
 */
import { set, v3, type Vec3 } from '../../vec';
import type { Tread } from './Tread';

/** cm: it feels no nearer together than this, however little room there is, or it would never get there. */
const LEAST = 0.12;
/** So much of the way at its beginning and at its end is the ground it leaves and comes down on, and says nothing. */
const ENDS = 0.12;

export class Leap {
  /** Is the way free? Null: it isn't known yet. */
  free: boolean | null = false;
  /** Which way it goes, as a heading, and where it ends, x = wx, y = height, z = wz. */
  way = 0;
  readonly to = v3();
  /** From where, and from how far along, it goes to where it goes now. `y` is the straight line under it. */
  private readonly from = v3();
  private since = 0;
  private high = 0;
  /** How far of it has been felt, 0..1. */
  private known = ENDS;
  private readonly p = v3();

  /** `middle`: how high over its feet the middle of its body is, cm. */
  constructor(private readonly tread: Tread, private readonly middle: number) {}

  /** From here to there, so high. False: there is no coming down there. */
  lays(x: number, z: number, high: number): boolean {
    const { tread: { at, height }, from, to } = this, down = this.tread.comesDown(x, z);
    this.free = false;
    if (!Number.isFinite(down)) return false;
    set(from, at.wx, height, at.wz);
    set(to, x, down, z);
    this.since = 0;
    this.high = high;
    this.known = ENDS;
    this.way = Math.atan2(x - at.wx, z - at.wz);
    this.free = null;
    return true;
  }

  /** Feel on along it, with no more than so many questions, and no more than there are left. */
  feels(most: number): void {
    const { p, tread } = this, long = Math.hypot(this.to.x - this.from.x, this.to.z - this.from.z) + this.high, many = Math.min(most, tread.left);
    for (let i = 0; i < many && this.free === null; i += 1) {
      this.at(this.known, p);
      p.y += this.middle;
      const room = tread.roomIn(p);
      if (room < 0) this.free = false;
      else if ((this.known += Math.max(LEAST, room) / Math.max(LEAST, long)) >= 1 - ENDS) this.free = true;
    }
  }

  /** It is off, from where it is now. */
  starts(): void {
    const { tread: { at, height } } = this;
    set(this.from, at.wx, height, at.wz);
    this.tread.leaves();
  }

  /** So much of it is done, 0..1: there it is. On its way it feels what it is going to stand on. */
  flies(along: number, dt: number): void {
    const { tread, to, p } = this;
    if (along > 0.25) tread.foresees(to.x, to.z, to.y);
    this.at(along, p);
    tread.flies(p.x, p.y, p.z, dt);
  }

  /** How far it is over the ground from where it is to where it comes down, cm. */
  get left(): number {
    const { tread: { at }, to } = this;
    return Math.hypot(to.x - at.wx, to.z - at.wz);
  }

  /** So much of it being done, it comes down after no more than so many cm, on the same line. */
  endsAfter(along: number, far: number): void {
    const { from, to, p, high } = this, share = far / Math.max(1e-6, this.left);
    this.at(along, p);
    p.y -= high * 4 * along * (1 - along);
    set(from, p.x, p.y, p.z);
    set(to, p.x + (to.x - p.x) * share, p.y + (to.y - p.y) * share, p.z + (to.z - p.z) * share);
    this.since = along;
  }

  private at(along: number, out: Vec3): Vec3 {
    const { from, since, to, high } = this, k = since >= 1 ? 1 : Math.min(1, Math.max(0, (along - since) / (1 - since)));
    return set(out, from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k + high * 4 * along * (1 - along), from.z + (to.z - from.z) * k);
  }
}
