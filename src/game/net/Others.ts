/**
 * DRAWING OTHER PEOPLE'S ANTS SMOOTHLY, from 15 uneven reports a second.
 *
 * Everyone is drawn a moment ago (`BUFFER_MS`), so there is nearly always a
 * report from before and one from after to draw her between. If the next one is
 * late she carries on the way she was going for a blink, slowing to a stop; she
 * never slides away. When it does arrive and says something else, the
 * difference is melted away instead of jumped.
 *
 * Reports carry the time the pose was true, on the host's clock, so a report
 * that was held up on the way doesn't bend her path.
 *
 * BETWEEN TWO REPORTS she may have gone over the rim of a nest's mouth or round a
 * stem, and the straight line from the one to the other leads through the air or
 * through the soil. So whoever can be seen from close by is put back on what she
 * walks on there (`Feet`), as long as this phone knows that: at both reports her
 * feet have to have been on it.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { MoveMode } from '../ants/body';
import type { AntKindId } from '../ants/kinds';
import type { SpeciesId } from '../ants/species';
import { REPOSES, type Repose } from '../ants/repose';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { v3, type Vec3 } from '../vec';
import type { RemoteAnt } from './link';
import { MODES, SPEED_STEPS, STEPS_PER_CM, directionsOf, unpackTurn, type Quat, type WirePose } from './pose';
import { CLAIM_MS } from './protocol';

/** How long ago everyone is drawn, on top of the quickest trip here. */
export const BUFFER_MS = 120;
/** Carrying on without news covers at most this much travel, in milliseconds of it. */
export const CARRY_MS = 150;
/** How fast a wrong guess melts away. */
const MELT_MS = 120;
/** Further off than this, cm, she really was somewhere else: put her there. */
const SNAP_CM = 60;
/** cm: as near as this to what this phone has there somebody stands on it. */
const ON = 0.12;
/** cm: nobody is off it by less than this, and by more than half the way between the reports and this nobody can be. */
const EXACT = 0.012, SPARE = 0.12;
/** ms: asked for again as soon as this, in one and the same frame, she is where she was. */
const SAME_FRAME = 3;
/** Older than any report can say it is, ms. */
const LONG_AGO = 100_000;
/** Reports kept for each ant. */
const KEPT = 10;

/** What this phone knows to stand on, and who is so near that it is seen whether she does. */
export interface Feet extends Pick<SurfaceWorld, 'nearest'> {
  isNear(at: WorldPoint, height: number): boolean;
}

interface Report extends Quat {
  /** Host time this was true, ms. */
  t: number;
  /** Were her feet on what this phone has there? Null: nobody has looked. */
  on: boolean | null;
  px: number;
  pz: number;
  height: number;
  speed: number;
  mode: MoveMode;
  repose: Repose;
  growth: number;
}

const newReport = (): Report => ({ t: 0, on: null, px: 0, pz: 0, height: 0, speed: 0, mode: 'surface', repose: 'up', growth: 1, x: 0, y: 0, z: 0, w: 1 });

function copyReport(out: Report, a: Report): void {
  out.t = a.t;
  out.on = a.on;
  out.px = a.px;
  out.pz = a.pz;
  out.height = a.height;
  out.speed = a.speed;
  out.mode = a.mode;
  out.repose = a.repose;
  out.growth = a.growth;
  out.x = a.x;
  out.y = a.y;
  out.z = a.z;
  out.w = a.w;
}

const before = newReport();
const now = newReport();
const hit = newHit();

/** What `RemoteAnt` shows of one ant, written in place each frame. */
interface Shown {
  id: string;
  name: string;
  color: string;
  kind: AntKindId;
  speciesId?: SpeciesId;
  growth: number;
  readonly pose: { at: WorldPoint; height: number; readonly up: Vec3; readonly forward: Vec3; mode: MoveMode; speed: number; repose: Repose; led?: boolean };
}

export class Track {
  readonly shown: Shown;
  private readonly reports: Report[] = Array.from({ length: KEPT }, newReport);
  /** Index of the newest report, and how many there are. */
  private head = -1;
  private count = 0;
  /** How far behind the host's clock she is drawn. Longer when reports come less often, as for far ones. */
  private behind = BUFFER_MS;
  private spacing = CLAIM_MS;
  /** What is left of the last wrong guess, cm. */
  private readonly off = v3();
  private drawnAt = 0;
  /** Nothing has been heard of her since. */
  private isDrawn = false;
  /** After a reconnection: forget her at this host time unless the host mentions her first. */
  private doubtUntil = Infinity;
  /** The reports she was last drawn between. */
  private from: Report = this.reports[0];
  private to: Report = this.reports[0];

  constructor(id: string) {
    this.shown = {
      id, name: '', color: '#ffffff', kind: 'worker', growth: 1,
      pose: { at: world(0, 0), height: 0, up: v3(0, 1, 0), forward: v3(0, 0, 1), mode: 'surface', speed: 0, repose: 'up' },
    };
  }

  get visible(): boolean {
    return this.count > 0;
  }

  /** So long ago she is drawn, ms of the host. */
  get late(): number {
    return this.behind;
  }

  forget(): void {
    this.isDrawn = false;
    this.count = 0;
    this.head = -1;
    this.doubtUntil = Infinity;
    this.off.x = this.off.y = this.off.z = 0;
  }

  /** The host's clock may have started over. Leave her standing where she is drawn until there's news. */
  restart(hostNow: number): void {
    if (this.count === 0) return;
    const { pose, growth } = this.shown;
    const facing = this.back(0);
    this.count = 0;
    const r = this.add(hostNow - LONG_AGO);
    copyReport(r, facing);
    r.t = hostNow - LONG_AGO;
    r.px = pose.at.wx;
    r.pz = pose.at.wz;
    r.height = pose.height;
    r.speed = 0;
    r.growth = growth;
    this.off.x = this.off.y = this.off.z = 0;
    this.doubtUntil = hostNow + 1500;
    this.drawnAt = hostNow;
  }

  private back(i: number): Report {
    return this.reports[(this.head - i + KEPT) % KEPT];
  }

  private add(t: number): Report {
    this.isDrawn = false;
    this.head = (this.head + 1) % KEPT;
    this.count = Math.min(KEPT, this.count + 1);
    const r = this.reports[this.head];
    r.t = t;
    r.on = null;
    return r;
  }

  hear(t: number, pose: WirePose, hostNow: number): void {
    this.doubtUntil = Infinity;
    const last = this.count > 0 ? this.back(0) : null;
    if (last !== null && t <= last.t) return;
    const at = hostNow - this.behind;
    if (last !== null) this.where(at, before);
    if (last !== null && last.speed === 0 && t - last.t > 2 * CLAIM_MS) {
      // Nothing was said while she stood still. She set off just before this, not when we last heard.
      const stood = this.add(t);
      copyReport(stood, last);
      stood.t = t - CLAIM_MS;
    } else if (last !== null && t - last.t < 2000) {
      this.spacing += (t - last.t - this.spacing) * 0.3;
    }
    const r = this.add(t);
    r.px = pose.x / STEPS_PER_CM;
    r.pz = pose.z / STEPS_PER_CM;
    r.height = pose.height / STEPS_PER_CM;
    r.speed = pose.speed / SPEED_STEPS;
    r.mode = MODES[pose.mode] ?? 'surface';
    r.repose = REPOSES[pose.repose] ?? 'up';
    r.growth = pose.growth / 255;
    unpackTurn(pose.turn, r);
    if (last === null) return;
    this.where(at, now);
    const off = this.off;
    off.x += before.px - now.px;
    off.y += before.height - now.height;
    off.z += before.pz - now.pz;
    if (Math.hypot(off.x, off.y, off.z) > SNAP_CM) off.x = off.y = off.z = 0;
  }

  /** Where she was at host time `t`, as far as we know. */
  private where(t: number, out: Report): void {
    const newest = this.back(0);
    const over = t - newest.t;
    if (over >= 0) {
      this.from = this.to = newest;
      copyReport(out, newest);
      if (newest.speed === 0) return;
      // Eases to a stop, and never goes further than CARRY_MS would take her.
      const fade = Math.exp(-over / CARRY_MS);
      out.speed = newest.speed * fade;
      const prev = this.back(1);
      const gap = newest.t - prev.t;
      if (this.count < 2 || gap > 500) return;
      const ms = CARRY_MS * (1 - fade);
      const dx = newest.px - prev.px, dy = newest.height - prev.height, dz = newest.pz - prev.pz;
      const speed = (Math.hypot(dx, dy, dz) / gap) * 1000;
      const k = (ms / gap) * Math.min(1, (newest.speed * 1.2) / Math.max(speed, 1e-6));
      out.px += dx * k;
      out.height += dy * k;
      out.pz += dz * k;
      return;
    }
    let i = 1;
    while (i < this.count && this.back(i).t > t) i += 1;
    if (i >= this.count) {
      this.from = this.to = this.back(this.count - 1);
      copyReport(out, this.to);
      return;
    }
    const a = this.from = this.back(i);
    const b = this.to = this.back(i - 1);
    const f = (t - a.t) / (b.t - a.t);
    copyReport(out, f < 0.5 ? a : b);
    out.t = t;
    out.px = a.px + (b.px - a.px) * f;
    out.pz = a.pz + (b.pz - a.pz) * f;
    out.height = a.height + (b.height - a.height) * f;
    out.speed = a.speed + (b.speed - a.speed) * f;
    // The short way round, and back to unit length: up and forward stay square to each other.
    const g = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -f : f;
    const x = a.x * (1 - f) + b.x * g, y = a.y * (1 - f) + b.y * g, z = a.z * (1 - f) + b.z * g, w = a.w * (1 - f) + b.w * g;
    const l = Math.hypot(x, y, z, w);
    out.x = x / l;
    out.y = y / l;
    out.z = z / l;
    out.w = w / l;
  }

  private isOn(r: Report, feet: Feet): boolean {
    return (r.on ??= r.mode === 'surface' && Math.abs(feet.nearest(world(r.px, r.pz), r.height, hit).distance) < ON);
  }

  /** Onto what she walks on there. */
  private stands(feet: Feet): void {
    const { pose } = this.shown, { from: a, to: b, off } = this, far = Math.hypot(b.px - a.px, b.height - a.height, b.pz - a.pz), aside = Math.hypot(off.x, off.y, off.z);
    if (pose.mode !== 'surface' || (far + aside < EXACT && pose.speed === 0) || !feet.isNear(pose.at, pose.height) || !this.isOn(a, feet) || !this.isOn(b, feet)) return;
    // Carried on without news she may be a little farther.
    const most = far / 2 + aside + SPARE + (a === b ? (pose.speed * CARRY_MS) / 1000 : 0);
    for (let i = 0; i < 2; i += 1) {
      const { distance: d, normal: n } = feet.nearest(pose.at, pose.height, hit);
      if (Math.abs(d) < EXACT || Math.abs(d) > most) return;
      pose.at = world(pose.at.wx - n.x * d, pose.at.wz - n.z * d);
      pose.height -= n.y * d;
    }
  }

  draw(hostNow: number, feet: Feet | null = null): RemoteAnt | null {
    if (hostNow > this.doubtUntil) {
      this.forget();
      return null;
    }
    if (this.isDrawn && hostNow >= this.drawnAt && hostNow - this.drawnAt < SAME_FRAME) return this.shown;
    this.isDrawn = true;
    const ms = Math.max(0, hostNow - this.drawnAt);
    this.drawnAt = hostNow;
    const wanted = BUFFER_MS + Math.min(1000, Math.max(0, this.spacing - CLAIM_MS * 1.5));
    // Change the delay slowly: a tenth faster or slower than real time isn't noticed.
    this.behind += Math.min(ms * 0.1, Math.max(-ms * 0.1, wanted - this.behind));
    this.where(hostNow - this.behind, now);
    const melt = Math.exp(-ms / MELT_MS);
    const off = this.off;
    off.x *= melt;
    off.y *= melt;
    off.z *= melt;
    const { shown } = this;
    const { pose } = shown;
    pose.at = world(now.px + off.x, now.pz + off.z);
    pose.height = now.height + off.y;
    pose.speed = now.speed;
    pose.mode = now.mode;
    pose.repose = now.repose;
    directionsOf(now, pose.up, pose.forward);
    shown.growth = now.growth;
    if (feet !== null) this.stands(feet);
    return shown;
  }
}

export class Others {
  private readonly tracks = new Map<string, Track>();
  private readonly list: RemoteAnt[] = [];
  /** What they stand on, once there is a world here. */
  feet: Feet | null = null;

  /** Who is in the room now. Anyone else is forgotten; anyone still here carries on without a hitch. `led`: she may step aside without turning for it (`AntPose`). */
  setPeople(people: readonly { readonly id: string; readonly name: string; readonly ant: AntKindId; readonly speciesId?: SpeciesId; readonly color: string; readonly led?: boolean }[]): void {
    const here = new Set(people.map((p) => p.id));
    for (const id of this.tracks.keys()) if (!here.has(id)) this.tracks.delete(id);
    for (const p of people) {
      let track = this.tracks.get(p.id);
      if (track === undefined) this.tracks.set(p.id, (track = new Track(p.id)));
      track.shown.name = p.name;
      track.shown.kind = p.ant;
      track.shown.speciesId = p.speciesId;
      track.shown.color = p.color;
      if (p.led === true) track.shown.pose.led = true;
    }
  }

  hear(id: string, stampMs: number, pose: WirePose, hostNow: number): void {
    this.tracks.get(id)?.hear(stampMs, pose, hostNow);
  }

  /** She has walked out of sight. */
  lose(id: string): void {
    this.tracks.get(id)?.forget();
  }

  /** Connected again. `hostNow` is the host's clock, which may have started over. */
  restart(hostNow: number): void {
    for (const track of this.tracks.values()) track.restart(hostNow);
  }

  /** Everyone in sight, as she should be drawn now. The same list and objects every time. */
  draw(hostNow: number): readonly RemoteAnt[] {
    this.list.length = 0;
    for (const track of this.tracks.values()) {
      const shown = track.visible ? track.draw(hostNow, this.feet) : null;
      if (shown !== null) this.list.push(shown);
    }
    return this.list;
  }
}
