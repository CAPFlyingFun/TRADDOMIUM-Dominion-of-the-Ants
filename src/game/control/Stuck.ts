/**
 * IS HER ANT STUCK, OR ONLY SLOW? (Joshua, 2026-12-31: “Distance alone must never determine whether an ant is stuck.”) While the player goes about as an animal her own ant comes after it by herself, and may be far behind for a long time and do well.
 * What counts is what she has to show for the last half a minute, held against what she could have done in it at her own speed: how old she is, what she carries and how tired she is are all in that.
 *
 *   ON THE WAY IT WENT   she has got farther along it than ever before
 *   NEARER               she is nearer to it, or has less of her way left, than at any time before that half minute
 *   NEW GROUND           she has been going where she hasn't been lately, up and down as well: round a rock, up a trunk. While the animal stays where it is that is enough for a while, and then she has to have come nearer as well
 *
 * Pushing against a stone, going round in circles and to and fro are none of the three, however fast her legs go.
 *
 * It is told a few times a minute how things stand (`due`), and not in every frame. She is watched from one distance on and has caught up at another, a little less, so that nothing changes to and fro there. The alert comes once; it is taken back when
 * she has been getting on again for a few seconds, or has caught up; and it doesn't come again right away.
 *
 * Numbers in `data/ride.json` (`stuck`). Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { RIDE } from './ride';

const { stuck: S } = RIDE;

/** How things stand with her at one moment. */
export interface Sample {
  readonly at: WorldPoint;
  readonly height: number;
  /** The animal. */
  readonly to: { readonly at: WorldPoint; readonly height: number };
  /** cm of her way she still has before her, if she is on one. Null: nobody knows. */
  readonly left: number | null;
  /** How far along the way the animal went she is, cm, and which way that is: it can break off and begin anew. Null: she isn't on it. */
  readonly along: { readonly piece: number; readonly at: number } | null;
  /** cm/s she can go as she is. */
  readonly speed: number;
  /** cm: how long she is. */
  readonly long: number;
  /** She is fighting, or something has hold of her: then she isn't following, and that time doesn't count. */
  readonly busy: boolean;
}

interface Mark {
  readonly s: number;
  readonly wx: number;
  readonly wz: number;
  readonly height: number;
  /** cm she had gone by then, all told. And of that, over new ground. And how far she could have gone. */
  readonly went: number;
  readonly fresh: number;
  readonly could: number;
  readonly left: number;
  readonly far: number;
  readonly piece: number;
  readonly along: number;
  readonly toX: number;
  readonly toZ: number;
}

/** So many of her `near` she has to have gone on from a place before coming back to it is coming back. */
const ROUND = 3;

export class Stuck {
  /** She needs help. */
  isOn = false;
  /** s she has been too far behind without a break. */
  since = 0;
  /** How fast she goes over the ground, and up (or down, below 0), cm/s, and which share of what she could have done she has to show for it: for the DEV page. */
  flat = 0;
  rise = 0;
  share = 1;
  private isBehind = false;
  private frees = 0;
  private s = 0;
  private waits = 0;
  private saidAt = -Infinity;
  private readonly marks: Mark[] = [];

  /** Once a frame. True: it is time to say how things stand. */
  due(dt: number): boolean {
    if ((this.waits -= dt) > 0) return false;
    this.waits = S.every;
    return true;
  }

  begins(): void {
    this.isOn = this.isBehind = false;
    this.since = this.frees = this.waits = 0;
    this.saidAt = -Infinity;
    this.marks.length = 0;
  }

  /** `dt`: s since the last one. */
  hears(now: Sample, dt: number): void {
    const { marks } = this, { at, height, to, left, along, long, busy } = now, last = marks[marks.length - 1] as Mark | undefined;
    const far = Math.hypot(to.at.wx - at.wx, to.height - height, to.at.wz - at.wz);
    this.isBehind = far > S.watches[this.isBehind ? 1 : 0];
    if (!this.isBehind) {
      this.since = this.frees = 0;
      this.isOn = false;
      this.share = 1;
      marks.length = 0;
      return;
    }
    if (busy) return;
    this.s += dt;
    this.since += dt;
    const step = last === undefined ? 0 : Math.hypot(at.wx - last.wx, height - last.height, at.wz - last.wz), went = (last?.went ?? 0) + step;
    this.flat = last === undefined ? 0 : Math.hypot(at.wx - last.wx, at.wz - last.wz) / dt;
    this.rise = last === undefined ? 0 : (height - last.height) / dt;
    marks.push({
      s: this.s, wx: at.wx, wz: at.wz, height, went, fresh: (last?.fresh ?? 0) + (this.isNew(now, went, S.near * long) ? step : 0), could: (last?.could ?? 0) + now.speed * dt,
      left: left ?? far, far, piece: along?.piece ?? -1, along: along?.at ?? 0, toX: to.at.wx, toZ: to.at.wz,
    });
    while (marks[0].s < this.s - S.keeps) marks.shift();
    if (this.since < S.after) return;
    const gets = this.getsOn(long);
    this.frees = gets ? this.frees + dt : 0;
    if (this.isOn) this.isOn = this.frees < S.frees;
    else if (!gets && this.s - this.saidAt >= S.again) {
      this.isOn = true;
      this.saidAt = this.s;
    }
  }

  /** Has she not been here lately? Between two marks she was everywhere in between. */
  private isNew({ at, height }: Sample, went: number, near: number): boolean {
    const { marks } = this;
    for (let i = 1; i < marks.length; i += 1) {
      const a = marks[i - 1], b = marks[i];
      if (went - b.went < near * ROUND) return true;
      const x = b.wx - a.wx, y = b.height - a.height, z = b.wz - a.wz, l = x * x + y * y + z * z, t = l < 1e-9 ? 0 : Math.min(1, Math.max(0, ((at.wx - a.wx) * x + (height - a.height) * y + (at.wz - a.wz) * z) / l));
      if (Math.hypot(a.wx + x * t - at.wx, a.height + y * t - height, a.wz + z * t - at.wz) < near) return false;
    }
    return true;
  }

  private getsOn(long: number): boolean {
    const { marks } = this, now = marks[marks.length - 1], i = this.firstSince(S.after), then = marks[i], could = now.could - then.could, needs = Math.max(long, S.share * could);
    // Nearer, or farther along it, than she had ever been before this half minute.
    let nearest = then.far, least = then.left, farthest = then.along, nearestNow = Infinity, leastNow = Infinity, farthestNow = -Infinity;
    marks.forEach((m, k) => {
      if (k <= i) {
        nearest = Math.min(nearest, m.far);
        least = Math.min(least, m.left);
        if (m.piece === now.piece) farthest = Math.max(farthest, m.along);
      } else {
        nearestNow = Math.min(nearestNow, m.far);
        leastNow = Math.min(leastNow, m.left);
        if (m.piece === now.piece) farthestNow = Math.max(farthestNow, m.along);
      }
    });
    const along = now.piece >= 0 && then.piece === now.piece ? farthestNow - farthest : 0, nearer = Math.max(nearest - nearestNow, least - leastNow), fresh = now.fresh - then.fresh;
    this.share = could > 0 ? Math.max(0, along, nearer, fresh) / could : 0;
    if (along >= needs || nearer >= needs) return true;
    return fresh >= needs && !this.isWaitedFor(needs);
  }

  /** The animal has stayed where it is for a good while, and all her going about has brought her no nearer to it. */
  private isWaitedFor(needs: number): boolean {
    const { marks } = this;
    if (this.s - marks[0].s < S.stays) return false;
    const now = marks[marks.length - 1], i = this.firstSince(S.stays), then = marks[i];
    let far = now.far, left = now.left;
    for (let k = i; k < marks.length; k += 1) {
      const m = marks[k];
      if (Math.hypot(m.toX - now.toX, m.toZ - now.toZ) > S.rests) return false;
      far = Math.min(far, m.far);
      left = Math.min(left, m.left);
    }
    return then.far - far < needs && then.left - left < needs;
  }

  private firstSince(ago: number): number {
    const { marks } = this;
    let i = marks.length - 1;
    while (i > 0 && marks[i - 1].s >= this.s - ago - 1e-6) i -= 1;
    return i;
  }

  /** For the DEV page. */
  get line(): string {
    return `${this.isOn ? 'STUCK' : this.isBehind ? `behind for ${Math.round(this.since)} s` : 'near'} · ${this.flat.toFixed(1)} cm/s along, ${this.rise.toFixed(1)} up · has done ${Math.round(this.share * 100)}% of what she could`;
  }
}
