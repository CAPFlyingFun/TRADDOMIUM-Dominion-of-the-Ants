/** For the tests of who hunts with a web: a real web between stones, its snare, its spider, and whoever is put into it, a frame at a time. Nobody but her does anything by herself. */
import { world } from '../../src/engine/world/coords';
import { CombinedSurface, type SurfaceWorld } from '../../src/game/ground/surface';
import type { Act, HunterKey } from '../../src/game/hunters/contract';
import type { Blow, HunterSeat, SeatNow, Somebody } from '../../src/game/hunters/mind/contract';
import { mindOf } from '../../src/game/hunters/mind/make';
import { attackOf, type Make, type WebNumbers } from '../../src/game/hunters/mind/numbers';
import { WebMind } from '../../src/game/hunters/mind/WebMind';
import { v3, type Vec3 } from '../../src/game/vec';
import type { Body } from '../../src/game/webs/bodies';
import { knotAt, sortOf, threadsIn, type Pattern, type Web } from '../../src/game/webs/contract';
import { planWeb } from '../../src/game/webs/plan';
import { Snare, type Held } from '../../src/game/webs/snare';
import { statsOf } from '../../src/game/wild/numbers';
import { AT, FLOORS, siteFor } from './websSites';
import { touchesOf } from './websTouch';

const WEBS = new Map<string, Web>();
export function webOf(pattern: Pattern, seed = 1): Web {
  const key = `${pattern} ${seed}`, web = WEBS.get(key) ?? planWeb(siteFor(pattern, seed), seed);
  if (web === null) throw new Error(`${key}: none`);
  WEBS.set(key, web);
  return web;
}

/** Flat ground right under where the feet of a tangle end. */
export const FLOOR = FLOORS.tangle;
export const floor = (height = FLOOR): SurfaceWorld => new CombinedSurface({ heightAt: () => height }, { solidsNear: () => [] });

export type Told = { -readonly [K in keyof Somebody]: Somebody[K] };
/** A grown Worker, as she is to a web. */
export const WORKER: Body = { pulls: 1, weighs: 1.64, wings: false, round: 0.25 };

export interface Puppet {
  readonly seen: Told;
  readonly body: Body;
  /** She is on her feet somewhere, and wants to go on. */
  wants: number;
}

export interface WebStageOptions {
  readonly species?: HunterKey;
  readonly pattern?: Pattern;
  readonly seed?: number;
  readonly fps?: number;
  readonly size?: number;
  readonly hunger?: number;
  /** 0 the darkest night .. 1 broad day. */
  readonly light?: number;
  readonly temper?: number;
  readonly torn?: Iterable<number>;
  readonly n?: number;
  /** Somebody else than the black widow, by numbers of her own, and how long that one is, cm. */
  readonly make?: Make<WebNumbers>;
  readonly long?: number;
  /** What she was at as she woke up. And what is done to her web before that. */
  readonly now?: Partial<SeatNow>;
  readonly before?: (stage: WebStage) => void;
}

export class WebStage {
  readonly web: Web;
  readonly snare: Snare;
  readonly mind: WebMind;
  /** How high the ground is under it. */
  readonly low: number;
  readonly ground: SurfaceWorld;
  readonly all: Puppet[] = [];
  readonly dt: number;
  light: number;
  temper: number;
  health = 1;
  t = 0;
  next: number | null | undefined = undefined;
  readonly blows: (Blow & { readonly t: number })[] = [];
  readonly acts: { readonly act: Act; readonly t: number }[] = [];
  /** Whom she has caught that was so small that one bite was the end of it. */
  readonly taken: string[] = [];

  constructor({ species = 'black-widow', pattern = 'tangle', seed = 1, fps = 60, size = 1, hunger = 0.5, light = 0, temper = 1, torn = [], n = 0, now = {}, before, make, long }: WebStageOptions = {}) {
    this.web = webOf(pattern, seed);
    this.low = FLOORS[pattern];
    this.ground = floor(this.low);
    const name = `i:${species}:${n}.0.0`, { health = 1, stamina = 1, bite = 1 } = statsOf({ species, level: 1, size, wild: {} }), at = world(AT.x, AT.z);
    this.snare = new Snare(name, this.web, torn);
    this.dt = 1 / fps;
    this.light = light;
    this.temper = temper;
    // Her own web, as she has it: what the snare says, and what is to be mended next.
    Object.defineProperty(this.snare, 'next', { get: () => this.next });
    if (before !== undefined) before(this);
    const seat: HunterSeat = { name, species, size, at, stats: { health, stamina, bite }, lodge: this.snare, now: { at, hunger, ...now } };
    this.mind = make === undefined ? mindOf(seat) as unknown as WebMind : new WebMind(seat, make, long);
  }

  /** Somebody at that place, x = wx, y = height, z = wz. */
  puts(name: string, { x, y, z }: Vec3, more: Partial<Somebody> = {}, body: Body = WORKER): Puppet {
    const seen: Told = { name, what: 'ant', at: world(x, z), height: y, going: v3(), faces: v3(0, 0, 1), length: 0.45, counts: 1, flies: false, hangsOn: null, standsOn: null, ...more }, one: Puppet = { seen, body, wants: 0 };
    this.all.push(one);
    return one;
  }

  /** Somebody walks into the lower end of a foot. Which thread that is. */
  trips(name: string, which = 0, more: Partial<Somebody> = {}, body: Body = WORKER): Puppet & { readonly foot: number } {
    const feet = this.feet, foot = feet[which % feet.length], { x, y, z } = knotAt(this.web, this.web.to[foot]);
    return Object.assign(this.puts(name, v3(x, y + 0.12, z), more, body), { foot });
  }

  get feet(): number[] {
    return Array.from({ length: threadsIn(this.web) }, (_, i) => i).filter((i) => sortOf(this.web, i) === 'foot');
  }

  takes(name: string): void {
    this.all.splice(this.all.findIndex(({ seen }) => seen.name === name), 1);
  }

  held(name: string): Held | null {
    return this.snare.of(name);
  }

  step(does?: () => void): void {
    const { snare, mind, all, dt, web, low } = this, was = mind.moved.act, since = mind.moved.since;
    this.t += dt;
    snare.begins(dt);
    for (const { seen, body, wants } of all) {
      const at = v3(seen.at.wx, seen.height + 0.12, seen.at.wz), stands = seen.height <= low + 0.5 && snare.of(seen.name)?.hangs == null;
      snare.meets(seen.name, body, { at, touching: touchesOf(web, at, body.round, snare.isTorn), wants, stands, flies: seen.flies }, dt);
      if (snare.keeps(seen.name, at)) {
        seen.at = world(at.x, at.z);
        seen.height = at.y - 0.12;
      } else if (seen.height > low + 0.12 && !seen.flies && snare.of(seen.name) === null) seen.height = Math.max(low, seen.height - 60 * dt);
    }
    does?.();
    snare.ends();
    mind.step(dt, this.health, { all: all.map(({ seen }) => seen), light: this.light, ground: this.ground, temper: this.temper });
    const { act } = mind.moved;
    if (act !== was || mind.moved.since < since || this.acts.length === 0) this.acts.push({ act, t: this.t });
    for (const blow of mind.blows) {
      this.blows.push({ ...blow, t: this.t });
      const { winds = 0 } = attackOf(mind.seat.species, blow.attack), one = all.find(({ seen }) => seen.name === blow.on);
      if (winds > 0 && one !== undefined) snare.winds(blow.on, one.body, winds);
    }
    for (const name of mind.taken) {
      this.taken.push(name);
      if (snare.of(name)?.isStill !== true) snare.frees(name);
      this.takes(name);
    }
  }

  plays(seconds: number, does?: () => void): this {
    for (let i = Math.round(seconds / this.dt); i > 0; i -= 1) this.step(does);
    return this;
  }

  /** Until that is so. The seconds it took, or it throws: it never was. */
  until(what: () => boolean, most = 30, does?: () => void): number {
    const from = this.t;
    while (!what()) {
      if (this.t - from > most) throw new Error(`after ${most} s still at '${this.act}', ${this.mind.tells.doing} ${this.mind.tells.on}: ${what.toString()}`);
      this.step(does);
    }
    return this.t - from;
  }

  get act(): Act {
    return this.mind.moved.act;
  }

  /** cm from where she holds on to somebody. */
  gap({ seen }: Puppet): number {
    const { at, height } = this.mind.moved;
    return Math.hypot(seen.at.wx - at.wx, seen.height + 0.12 - height, seen.at.wz - at.wz);
  }

  /** It has begun with that so often. */
  many(act: Act): number {
    return this.acts.filter((a) => a.act === act).length;
  }
}
