/**
 * WHERE THINGS THAT WERE CARRIED OFF LIE NOW.
 *
 * The host says which things aren't in their own places, and where each was let
 * go of. Where it came to rest from there is worked out here (`settle.ts`), for
 * those near enough to be seen, against the ground, the plants, the things that
 * nature laid there and whatever was laid down BEFORE it. So every phone comes to
 * the same answer in whatever order it hears of them, and when something is taken
 * out from under a pile, the rest of it comes down.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { Hollowed } from './surface';
import type { Load, Place } from './load';
import { ASIDE, settle } from './settle';
import { isPiece } from '../harvest/contract';
import type { Solid } from './surface';
import { addressOf } from './thingName';
import type { ThingStore } from './thingStore';

/** Closer than this, cm, a thing is laid down; farther than that it is forgotten until she comes back. Past what is drawn. */
const NEAR = 330, FAR = 420;
/** Let go of deeper than this under the ground, cm, and not in a nest she knows of, it is in one she doesn't. */
const BURIED = 8;
/** How many are worked out in one frame when she comes upon a heap. */
const A_FRAME = 4;

interface Moved {
  readonly name: string;
  readonly load: Load;
  /** The order they were laid in. */
  readonly n: number;
  readonly from: Place;
  rest: Place | null;
  /** It lies deep in a nest that isn't dug on this phone: for her it is nowhere. */
  buried: boolean;
}

/** All that stands in a box but was not laid there by anyone. */
export type Standing = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, out: Solid[]) => void;

export class MovedThings {
  private readonly all = new Map<string, Moved>();
  private readonly solids: Solid[] = [];
  /** Goes up whenever something lies elsewhere than before. */
  version = 0;

  constructor(
    private readonly store: ThingStore,
    private readonly standing: Standing,
    private readonly heightAt: (wx: number, wz: number) => number,
    private readonly changed: () => void = () => {},
    /** The nest there is, if any. */
    private readonly nest: () => Pick<Hollowed, 'floorUnder'> | null = () => null,
  ) {}

  /** What nature or somebody laid down under this name has been picked up. */
  lift(name: string): void {
    const at = addressOf(name), was = this.all.get(name);
    // What was cut off an animal has no place of its own that it could be missing from.
    if (at === null && !isPiece(name)) return;
    const spot = was?.rest ?? (was === undefined ? this.store.load(name)?.home : undefined), size = was?.load.size ?? 0;
    this.all.delete(name);
    this.store.liftLaid(name);
    if (at !== null) this.store.setGone(at, true);
    this.stirred();
    if (spot !== undefined) this.disturb(spot, Math.max(size, 5));
  }

  /** It was let go of here. Returns where it comes to rest, or null if that is too far off to be worth knowing. */
  drop(load: Load, n: number, from: Place, at: WorldPoint): Place | null {
    this.lift(load.name);
    const moved: Moved = { name: load.name, load, n, from, rest: null, buried: false };
    this.all.set(load.name, moved);
    if (Math.hypot(from.wx - at.wx, from.wz - at.wz) < NEAR) this.settle(moved);
    return moved.rest;
  }

  /** Back where nature put it, or, for what nature never put anywhere, gone. */
  goHome(name: string): void {
    const at = addressOf(name);
    this.lift(name);
    if (at === null) return;
    this.store.setGone(at, false);
    this.stirred();
  }

  /** Once a frame: lay down what has come near, forget what is far. */
  look(at: WorldPoint): void {
    let laid = 0;
    for (const m of this.all.values()) {
      const far = Math.hypot(m.from.wx - at.wx, m.from.wz - at.wz);
      if (far > FAR) m.buried = false;
      if (m.rest !== null && far > FAR) {
        m.rest = null;
        this.store.liftLaid(m.name);
        this.stirred();
      } else if (m.rest === null && !m.buried && far < NEAR && laid < A_FRAME) {
        this.settle(m);
        // Whatever was laid on top of it can only now be told.
        this.disturb(m.rest ?? m.from, m.load.size, m.n);
        laid += 1;
      }
    }
  }

  /** The ground itself is another: everything is laid anew. */
  groundChanged(): void {
    for (const m of this.all.values()) {
      m.rest = null;
      m.buried = false;
      this.store.liftLaid(m.name);
    }
  }

  /** Under the ground, so near to there, there is a floor that wasn't there, or the other way round. */
  floorChanged(at: WorldPoint, reach: number): void {
    for (const m of this.all.values()) {
      const { from: { wx, wz, height }, load: { size } } = m;
      if (m.rest === null || Math.hypot(wx - at.wx, wz - at.wz) > reach + size || height > this.heightAt(wx, wz) - size) continue;
      m.rest = null;
      this.store.liftLaid(m.name);
    }
  }

  private stirred(): void {
    this.version += 1;
    this.changed();
  }

  /** How high the ground is for something let go of here: in a nest that is its floor, and where there is a wall beside it, the floor under it. */
  private under(from: Place): (wx: number, wz: number) => number {
    const { heightAt } = this, nest = this.nest();
    const floor = nest?.floorUnder(from.wx, from.height, from.wz, heightAt(from.wx, from.wz)) ?? null;
    if (nest === null || floor === null) return heightAt;
    return (wx, wz) => nest.floorUnder(wx, from.height, wz, heightAt(wx, wz)) ?? floor;
  }

  private settle(m: Moved): void {
    const over = this.heightAt(m.from.wx, m.from.wz);
    m.buried = m.from.height < over - BURIED && (this.nest()?.floorUnder(m.from.wx, m.from.height, m.from.wz, over) ?? null) === null;
    if (m.buried) return;
    // From high up it may slide a way down a trunk; put down, it stays where it is put.
    const { from, load } = m, heightAt = this.under(from), under = heightAt(from.wx, from.wz), high = from.height - under > load.size + 1, r = load.size + (high ? ASIDE : 0.6), solids = this.solids;
    const low = under - load.size * 2 - (high ? ASIDE : 1);
    const box = [from.wx - r, low, from.wz - r, from.wx + r, from.height + r, from.wz + r] as const;
    solids.length = 0;
    this.standing(...box, solids);
    for (const o of this.all.values()) if (o.n < m.n && o.rest !== null) this.store.lying.get(o.name)?.solids.touching(...box, solids);
    m.rest = settle(load, from, heightAt, solids);
    this.store.lay(load, m.rest, heightAt);
    this.stirred();
  }

  /** Something at a spot is gone or new: whatever was laid there later comes to rest afresh, and what lay on that. */
  private disturb(spot: Place, size: number, after = -Infinity): void {
    const spots = [{ wx: spot.wx, wz: spot.wz, size }];
    const later = [...this.all.values()].filter((m) => m.rest !== null && m.n > after).sort((a, b) => a.n - b.n);
    for (const m of later) {
      const was = m.rest as Place;
      if (!spots.some((s) => Math.hypot(s.wx - was.wx, s.wz - was.wz) < s.size + m.load.size)) continue;
      this.settle(m);
      const now = m.rest as Place;
      if (Math.abs(now.height - was.height) > 1e-3) spots.push({ wx: was.wx, wz: was.wz, size: m.load.size });
    }
  }
}
