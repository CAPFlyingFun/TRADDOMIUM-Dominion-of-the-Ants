/** For the tests of the grass spider at her funnel: a real funnel web between stones, its snare, its spider, and whoever is put onto its sheet, a frame at a time. Nobody but her does anything by herself. */
import { world } from '../../src/engine/world/coords';
import { CombinedSurface, type SurfaceWorld } from '../../src/game/ground/surface';
import type { Act } from '../../src/game/hunters/contract';
import type { Blow, HunterSeat, SeatNow, Somebody } from '../../src/game/hunters/mind/contract';
import type { FunnelMind } from '../../src/game/hunters/mind/FunnelMind';
import { mindOf } from '../../src/game/hunters/mind/make';
import { GRASS } from '../../src/game/hunters/mind/numbers';
import { v3, type Vec3 } from '../../src/game/vec';
import type { Body } from '../../src/game/webs/bodies';
import type { Web } from '../../src/game/webs/contract';
import { sheetOf, type Sheet } from '../../src/game/webs/sheet';
import { Snare } from '../../src/game/webs/snare';
import { statsOf } from '../../src/game/wild/numbers';
import { webOf, WORKER, type Told } from './webRig';
import { AT, FLOORS } from './websSites';
import { touchesOf } from './websTouch';

export const N = GRASS.mind;

export interface Walker {
  readonly seen: Told;
  readonly body: Body;
  /** Which way she goes over the sheet, one long, and how fast, cm/s. Nowhere: she keeps still. */
  way: readonly [number, number];
  pace: number;
}

export interface FunnelOptions {
  readonly seed?: number;
  readonly fps?: number;
  readonly hunger?: number;
  readonly temper?: number;
  readonly n?: number;
  readonly now?: Partial<SeatNow>;
}

export class FunnelStage {
  readonly web: Web;
  readonly sheet: Sheet;
  readonly snare: Snare;
  readonly mind: FunnelMind;
  readonly low = FLOORS.funnel;
  readonly ground: SurfaceWorld = new CombinedSurface({ heightAt: () => this.low }, { solidsNear: () => [] });
  readonly all: Walker[] = [];
  readonly dt: number;
  temper: number;
  health = 1;
  t = 0;
  readonly blows: (Blow & { readonly t: number })[] = [];
  readonly acts: { readonly act: Act; readonly t: number }[] = [];
  readonly taken: string[] = [];
  /** Whom she has had in her jaws, and where she was farthest from the mouth of her funnel, cm. */
  readonly held = new Set<string>();
  farthest = 0;

  constructor({ seed = 1, fps = 60, hunger = 0.7, temper = 1, n = 0, now = {} }: FunnelOptions = {}) {
    this.web = webOf('funnel', seed);
    this.sheet = sheetOf(this.web) as Sheet;
    this.dt = 1 / fps;
    this.temper = temper;
    const name = `i:grass-spider:${n}.0.0`, { health = 1, stamina = 1, bite = 1 } = statsOf({ species: 'grass-spider', level: 1, size: 1, wild: {} }), at = world(AT.x, AT.z);
    this.snare = new Snare(name, this.web);
    const seat: HunterSeat = { name, species: 'grass-spider', size: 1, at, stats: { health, stamina, bite }, lodge: this.snare, now: { at, hunger, ...now } };
    this.mind = mindOf(seat) as unknown as FunnelMind;
  }

  /** A spot on the sheet: so far from its middle, of half its width, that way round. Null: there it isn't. */
  spot(share: number, angle: number): Vec3 | null {
    const x = AT.x + Math.cos(angle) * share * this.web.across / 2, z = AT.z + Math.sin(angle) * share * this.web.across / 2, top = this.sheet.topAt(x, z);
    return top === null ? null : v3(x, top, z);
  }

  /** The spot on it that is farthest from the mouth of the funnel, of those half way out. */
  get far(): Vec3 {
    let best = v3(), most = -1;
    for (let k = 0; k < 24; k += 1) {
      const p = this.spot(0.55, (k / 24) * Math.PI * 2), off = p === null ? -1 : Math.hypot(p.x - this.sheet.mouth.x, p.z - this.sheet.mouth.z);
      if (p !== null && off > most) { most = off; best = p; }
    }
    return best;
  }

  /** Somebody with her feet there, x = wx, y = height, z = wz. */
  puts(name: string, { x, y, z }: Vec3, more: Partial<Somebody> = {}, body: Body = WORKER): Walker {
    const seen: Told = { name, what: 'ant', at: world(x, z), height: y, going: v3(), faces: v3(0, 0, 1), length: 0.45, counts: 1, flies: false, hangsOn: null, standsOn: null, ...more }, one: Walker = { seen, body, way: [0, 0], pace: 0 };
    this.all.push(one);
    return one;
  }

  takes(name: string): void {
    const i = this.all.findIndex(({ seen }) => seen.name === name);
    if (i >= 0) this.all.splice(i, 1);
  }

  /** Is she on the sheet or in the tube, and nowhere else? */
  get isOnHerWeb(): boolean {
    const { at: { wx, wz }, height } = this.mind.moved;
    return this.sheet.isOn(wx, height, wz, 0.8) || (height > this.low + 0.5 && (this.sheet.downAt(wx, height + 0.3, wz) !== null || Math.hypot(wx - this.sheet.mouth.x, wz - this.sheet.mouth.z) < 1.4 * this.sheet.wide[0]));
  }

  step(does?: () => void): void {
    const { snare, mind, all, dt, web, sheet } = this, was = mind.moved.act, since = mind.moved.since;
    this.t += dt;
    snare.begins(dt);
    for (const one of all) {
      const { seen, body } = one, held = mind.holds === seen.name, wasAt = v3(seen.at.wx, seen.height, seen.at.wz);
      let wants = 0, stands = true;
      if (held) {
        // In her jaws she goes where they go.
        const { at, height, forward, size } = mind.moved;
        seen.at = world(at.wx + forward.x * N.jaws * size, at.wz + forward.z * N.jaws * size);
        seen.height = height + forward.y * N.jaws * size;
        this.held.add(seen.name);
      } else if (seen.flies) stands = false;
      else if (one.pace > 0) {
        const x = seen.at.wx + one.way[0] * one.pace * dt, z = seen.at.wz + one.way[1] * one.pace * dt, over = sheet.topAt(x, z), top = over !== null && seen.height > over - 1 ? over : null;
        // Whoever walks under it stays down there.
        if (over !== null && top === null) seen.at = world(x, z);
        else if (top !== null) {
          seen.at = world(x, z);
          seen.height = top;
          wants = 1;
        } else if (sheet.topAt(seen.at.wx, seen.at.wz) === null && sheet.downAt(seen.at.wx, seen.height + 0.1, seen.at.wz) === null) {
          // Off it, on the ground: she goes on there.
          seen.at = world(x, z);
          seen.height = Math.max(this.low, seen.height - 60 * dt);
        } else if (Math.hypot(x - sheet.mouth.x, z - sheet.mouth.z) > 2.6 * sheet.wide[0]) {
          seen.at = world(x, z);
          seen.height = Math.max(this.low, seen.height - 60 * dt);
        }
      } else if (sheet.topAt(seen.at.wx, seen.at.wz) === null && sheet.downAt(seen.at.wx, seen.height + 0.1, seen.at.wz) === null) seen.height = Math.max(this.low, seen.height - 60 * dt);
      seen.going.x = (seen.at.wx - wasAt.x) / dt;
      seen.going.y = (seen.height - wasAt.y) / dt;
      seen.going.z = (seen.at.wz - wasAt.z) / dt;
      if (held) continue;
      const at = v3(seen.at.wx, seen.height + 0.2 * seen.length, seen.at.wz);
      snare.meets(seen.name, body, { at, touching: touchesOf(web, at, body.round, snare.isTorn), wants, stands, flies: seen.flies }, dt);
    }
    does?.();
    snare.ends();
    mind.step(dt, this.health, { all: all.map(({ seen }) => seen), light: 1, ground: this.ground, temper: this.temper });
    const { act, at } = mind.moved;
    if (act !== was || mind.moved.since < since || this.acts.length === 0) this.acts.push({ act, t: this.t });
    if (this.sheet.isOn(at.wx, mind.moved.height, at.wz, 0.8)) this.farthest = Math.max(this.farthest, Math.hypot(at.wx - sheet.mouth.x, at.wz - sheet.mouth.z));
    for (const blow of mind.blows) this.blows.push({ ...blow, t: this.t });
    for (const name of mind.taken) {
      this.taken.push(name);
      this.takes(name);
    }
  }

  plays(seconds: number, does?: () => void): this {
    for (const end = this.t + seconds - 1e-9; this.t < end; ) this.step(does);
    return this;
  }

  /** Until that is so, or so long at the most. True: it was. */
  until(is: () => boolean, most = 20, does?: () => void): boolean {
    for (const end = this.t + most; this.t < end; ) {
      this.step(does);
      if (is()) return true;
    }
    return false;
  }

  /** When she was at that for the first time, s, or Infinity. */
  first(act: Act): number {
    return this.acts.find((a) => a.act === act)?.t ?? Infinity;
  }
}

/** She walks that way from now on, so fast. */
export function walks(one: Walker, x: number, z: number, pace: number): void {
  const long = Math.hypot(x, z) || 1;
  one.way = [x / long, z / long];
  one.pace = pace;
}
