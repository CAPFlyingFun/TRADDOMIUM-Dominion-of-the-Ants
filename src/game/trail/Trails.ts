/**
 * TRAILS OF SCENT to what her quests ask for, one for each place there is to go to. Ants find their way by them, and so does
 * she: in a tunnel, where a mark behind a wall says nothing of the way there, it is the trail that does (Joshua, 2026-12-26).
 *
 * A trail is laid once and stays where it is while she follows it. It is laid anew when she has left it, when it leads
 * somewhere else, and at the mouth of a nest, and then the old one fades while the new one comes. On her wings there are
 * none, and none up what she climbs: the mark at the top is before her eyes there.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { AntBody } from '../ants/body';
import { isFlying } from '../ants/motion';
import { nextOf, type Aim, type Sort, type Standing } from '../guide/aims';
import { TRAIL } from '../settings';
import { TrailPath, type PathWorld } from './path';

export interface Trail {
  readonly sort: Sort;
  readonly path: TrailPath;
  /** It lies in a nest. */
  readonly within: boolean;
  /** Two that go the same way lie side by side: 0 in the middle, 1 and -1 to either side. */
  readonly lane: number;
  /** How far along it she is, and up to where it is to be seen, cm. */
  along: number;
  shown: number;
  /** 0..1: how much of it is there. */
  there: number;
  /** It is on its way out. */
  goes: boolean;
  /** Seconds since it was laid. */
  age: number;
  /** What it leads to is only so far along it, cm. */
  to?: number;
}

/** What the compass can say of a way that isn't straight. */
export interface Way {
  /** How far it still is, cm. */
  readonly left: number;
  /** Where it leads next: that is the way to turn. */
  readonly toward: WorldPoint;
}

const LANES = [0, 1, -1] as const;
const near = (a: Standing, b: Standing): boolean => Math.hypot(a.at.wx - b.at.wx, a.at.wz - b.at.wz) < 1 && Math.abs(a.height - b.height) < 2;

export class Trails {
  /** All there is to be seen, those that are fading too. */
  readonly all: Trail[] = [];
  private readonly of = new Map<string, Trail>();

  /** `clock`: ms, for how long a frame may take over laying them. */
  constructor(
    private readonly world: () => PathWorld,
    /** A trail that is known already, and how far along it what she looks for is: a worm's, down its tunnel. */
    private readonly known: (aim: Aim) => { readonly path: TrailPath; readonly to: number } | null = () => null,
    private readonly clock: () => number = () => performance.now(),
  ) {}

  /** Once a frame. `places`: what she is shown, each place once. `within`: she is in the nest that is dug. */
  update(places: readonly Aim[], body: AntBody, within: boolean, dt: number): void {
    const { of } = this, wanted = new Set<string>(), grounded = !isFlying(body);
    for (const aim of grounded ? places : []) {
      const to = nextOf(body, aim), away = Math.hypot(to.at.wx - body.at.wx, to.at.wz - body.at.wz);
      // Up what she climbs there is nothing to follow, and right beside it she sees it.
      if ((aim.foot !== null && to === aim) || (away < TRAIL.near && Math.abs(to.height - body.height) < TRAIL.near)) continue;
      wanted.add(aim.quest);
      let trail = of.get(aim.quest);
      const known = this.known(aim);
      if (known !== null) {
        if (trail?.path !== known.path) {
          if (trail !== undefined) trail.goes = true;
          trail = { sort: aim.sort, path: known.path, within: true, lane: 0, along: 0, shown: 0, there: 0, goes: false, age: 0, to: known.to };
          of.set(aim.quest, trail);
          this.all.push(trail);
        }
        trail.to = known.to;
        trail.along = known.path.nearest(body, 0, true, Infinity).along;
        trail.shown = Math.max(trail.shown, trail.along);
        continue;
      }
      if (trail !== undefined && (trail.to !== undefined || trail.within !== within || trail.sort !== aim.sort || !near(trail.path.to, to) || this.strayed(trail, body))) {
        trail.goes = true;
        trail = undefined;
      }
      if (trail === undefined) {
        const w = this.world();
        trail = { sort: aim.sort, path: within ? TrailPath.within(body, to, w) : TrailPath.outside(body, to, w), within, lane: LANES.find((lane) => ![...of].some(([quest, t]) => quest !== aim.quest && t.lane === lane)) ?? 0, along: 0, shown: 0, there: 0, goes: false, age: 0 };
        of.set(aim.quest, trail);
        this.all.push(trail);
      }
    }
    for (const [quest, trail] of of) {
      if (wanted.has(quest)) continue;
      trail.goes = true;
      of.delete(quest);
    }
    const began = this.clock(), enough = (): boolean => this.clock() - began > TRAIL.laying;
    for (const trail of of.values()) trail.path.grow(trail.along + TRAIL.reach, enough);
    for (let i = this.all.length - 1; i >= 0; i -= 1) {
      const t = this.all[i];
      t.age += dt;
      t.there = Math.min(1, Math.max(0, t.there + (t.goes ? -dt : dt) / TRAIL.comes));
      // It runs ahead of her as if somebody were laying it.
      t.shown = Math.min(t.to ?? t.path.end, t.along + TRAIL.reach, t.shown + TRAIL.runs * dt);
      if (t.goes && t.there === 0) this.all.splice(i, 1);
    }
  }

  /** Keeps up with where she is on it. True: she has gone another way. */
  private strayed(trail: Trail, body: AntBody): boolean {
    if (trail.path.steps.length === 0 || body.mode !== 'surface') return false;
    const { along, off } = trail.path.nearest(body, trail.along, trail.within);
    if (off <= TRAIL.stray) trail.along = along;
    return off > TRAIL.stray && trail.age > TRAIL.stays;
  }

  /** How far it still is through the nest, and which way to turn, or null: outside the straight way says it well enough. */
  wayOf(aim: Aim): Way | null {
    const trail = this.of.get(aim.quest);
    if (trail === undefined || !trail.within || !(trail.path.long > 0)) return null;
    const { path, along } = trail, next = path.spotAt(along + TRAIL.ahead);
    return next === null ? null : { left: Math.max(0, (trail.to ?? path.long) - along), toward: world(next.at.x, next.at.z) };
  }
}
