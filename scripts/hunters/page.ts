/**
 * THE ANIMALS THAT FIGHT BACK ON A STAGE, at any moment of anything they do. They are the very ones of the game (`src/game/hunters/`), told what to do as the game's mind will tell them, sixty times a second. `scripts/hunters.mjs` opens this page
 * and takes its pictures; `window.look` is what it, or whoever writes a script of their own, has to go by.
 */
import type * as THREE from 'three';
import type { WorldPoint } from '../../src/engine/world/coords';
import { AntView, prepareAnt } from '../../src/game/ants/AntView';
import type { AntPose } from '../../src/game/ants/body';
import type { Act, BodyKey, Moved } from '../../src/game/hunters/contract';
import { BODIES } from '../../src/game/hunters/acts';
import { Hunters } from '../../src/game/hunters/Hunters';
import { longOf } from '../../src/game/hunters/kinds';
import { packLine } from '../../src/game/harvest/carcass';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { cross, normalize, v3, type Vec3 } from '../../src/game/vec';
import { MIDDLE, pointAt, Stage, type Look } from './stage';

/** One thing after another: what it is at, for how long, s (left out: as long as that takes), how fast it goes meanwhile, cm/s, how high it leaps, and how fast it turns to its left, rad/s. */
interface Part {
  readonly act: Act;
  readonly for?: number;
  readonly speed?: number;
  readonly high?: number;
  readonly turns?: number;
}

/** How each act comes about, up to the one that is looked at. */
const COMES: Readonly<Record<BodyKey, Readonly<Partial<Record<Act, readonly Part[]>>>>> = {
  'jumping-spider': {
    stands: [], walks: [{ act: 'stands', for: 0.5 }], watches: [{ act: 'stands', for: 0.6 }], creeps: [{ act: 'watches', for: 0.5 }], crouches: [{ act: 'watches', for: 0.6 }], leaps: [{ act: 'watches', for: 0.6 }, { act: 'crouches' }],
    lands: [{ act: 'watches', for: 0.6 }, { act: 'crouches' }, { act: 'leaps', speed: 14, high: 1.3 }], bites: [{ act: 'watches', for: 0.8 }], shakes: [{ act: 'watches', for: 0.6 }], flinches: [{ act: 'watches', for: 0.6 }],
    staggers: [{ act: 'stands', for: 0.4 }], dies: [{ act: 'staggers', for: 1 }], lies: [{ act: 'staggers', for: 1 }, { act: 'dies' }], sleeps: [{ act: 'staggers', for: 1 }],
  },
  'stag-beetle': {
    stands: [], walks: [{ act: 'stands', for: 0.5 }], watches: [{ act: 'stands', for: 0.6 }], rears: [{ act: 'watches', for: 0.6 }], charges: [{ act: 'watches', for: 0.6 }, { act: 'rears' }],
    clamps: [{ act: 'watches', for: 0.4 }, { act: 'rears' }, { act: 'charges', for: 0.3, speed: 11 }], tosses: [{ act: 'watches', for: 0.4 }, { act: 'clamps' }], shakes: [{ act: 'watches', for: 0.6 }], flinches: [{ act: 'watches', for: 0.6 }],
    staggers: [{ act: 'stands', for: 0.4 }], dies: [{ act: 'staggers', for: 1 }], lies: [{ act: 'staggers', for: 1 }, { act: 'dies' }], sleeps: [{ act: 'staggers', for: 1 }],
  },
  'wolf-spider': {
    stands: [], walks: [{ act: 'stands', for: 0.5 }], watches: [{ act: 'stands', for: 0.6 }], creeps: [{ act: 'watches', for: 0.5 }], rears: [{ act: 'watches', for: 0.6 }], charges: [{ act: 'watches', for: 0.4 }, { act: 'rears' }],
    grabs: [{ act: 'watches', for: 0.4 }, { act: 'rears' }, { act: 'charges', for: 0.2 }], bites: [{ act: 'watches', for: 0.4 }, { act: 'grabs' }], shakes: [{ act: 'watches', for: 0.6 }], flinches: [{ act: 'watches', for: 0.6 }],
    staggers: [{ act: 'stands', for: 0.4 }], dies: [{ act: 'staggers', for: 1 }], lies: [{ act: 'staggers', for: 1 }, { act: 'dies' }], sleeps: [{ act: 'staggers', for: 1 }],
  },
  'cane-spider': {
    stands: [], walks: [{ act: 'stands', for: 0.5 }], watches: [{ act: 'stands', for: 0.6 }], creeps: [{ act: 'watches', for: 0.5 }], flattens: [{ act: 'watches', for: 0.6 }], darts: [{ act: 'watches', for: 0.4 }, { act: 'flattens' }],
    grabs: [{ act: 'watches', for: 0.4 }, { act: 'flattens' }, { act: 'darts', for: 0.2 }], bites: [{ act: 'watches', for: 0.4 }, { act: 'grabs' }], shakes: [{ act: 'watches', for: 0.6 }], flinches: [{ act: 'watches', for: 0.6 }],
    staggers: [{ act: 'stands', for: 0.4 }], dies: [{ act: 'staggers', for: 1 }], lies: [{ act: 'staggers', for: 1 }, { act: 'dies' }], sleeps: [{ act: 'staggers', for: 1 }],
  },
  'ant-mimic': {
    stands: [], walks: [{ act: 'stands', for: 0.5 }], watches: [{ act: 'stands', for: 0.6 }], creeps: [{ act: 'watches', for: 0.5 }], crouches: [{ act: 'watches', for: 0.6 }], lunges: [{ act: 'watches', for: 0.4 }, { act: 'crouches' }],
    bites: [{ act: 'watches', for: 0.4 }, { act: 'crouches' }, { act: 'lunges' }], shakes: [{ act: 'watches', for: 0.6 }], flinches: [{ act: 'watches', for: 0.6 }],
    staggers: [{ act: 'stands', for: 0.4 }], dies: [{ act: 'staggers', for: 1 }], lies: [{ act: 'staggers', for: 1 }, { act: 'dies' }], sleeps: [{ act: 'staggers', for: 1 }],
  },
  'black-widow': {
    stands: [], walks: [{ act: 'stands', for: 0.5 }], watches: [{ act: 'stands', for: 0.6 }], drums: [{ act: 'watches', for: 0.6 }], lunges: [{ act: 'watches', for: 0.4 }, { act: 'drums' }], bites: [{ act: 'watches', for: 0.4 }, { act: 'lunges' }], hangs: [],
    shakes: [{ act: 'watches', for: 0.6 }], flinches: [{ act: 'watches', for: 0.6 }], staggers: [{ act: 'stands', for: 0.4 }], dies: [{ act: 'staggers', for: 1 }], lies: [{ act: 'staggers', for: 1 }, { act: 'dies' }], sleeps: [{ act: 'staggers', for: 1 }],
  },
};
/** Of an act without an end so much is looked at, s, and how fast one goes at it, cm/s. */
const ENDLESS = 2;
const SMALL: Readonly<Partial<Record<Act, number>>> = { walks: 4, creeps: 2.2, leaps: 14, charges: 11 };
const GOES: Readonly<Record<BodyKey, Readonly<Partial<Record<Act, number>>>>> = { 'jumping-spider': SMALL, 'stag-beetle': SMALL, 'wolf-spider': { walks: 9, creeps: 4, charges: 30 }, 'cane-spider': { walks: 12, creeps: 5, darts: 62 }, 'ant-mimic': { walks: 3.5, creeps: 1.2, lunges: 14 }, 'black-widow': { walks: 2.4, lunges: 4.5 } };
/** The ant it is after stands so far before the middle of it, cm. */
const BEFORE: Readonly<Record<BodyKey, number>> = { 'jumping-spider': 2.6, 'stag-beetle': 2.6, 'wolf-spider': 5.2, 'cane-spider': 6, 'ant-mimic': 1.6, 'black-widow': 2.8 };
const HIGH: Readonly<Partial<Record<Act, number>>> = { leaps: 1.3 };
/** So high is the web somebody hangs under, cm, and so far under it the camera looks. */
const WEB = 3.2, UNDER = 0.95;
const TICK = 1 / 60;

/** Where the camera is, seen from the animal: to its left, up and ahead, and what it looks at. In lengths of it, but for the ant's own height. */
const VIEWS: Readonly<Record<string, (long: number) => Look>> = {
  side: (l) => ({ from: [1.75 * l, 0.42 * l, 0.1 * l], to: [0, 0.28 * l, 0.1 * l], fov: 44 }),
  front: (l) => ({ from: [0.25 * l, 0.52 * l, 2.1 * l], to: [0, 0.32 * l, 0.1 * l], fov: 42 }),
  ant: (l) => ({ from: [0.3 * l, 0.17, 2.1 * l], to: [0, 0.4 * l, 0], fov: 46 }),
  back: (l) => ({ from: [-1.1 * l, 1.3 * l, -1.9 * l], to: [0, 0.2 * l, 0], fov: 42 }),
  top: (l) => ({ from: [0, 3 * l, 0.01], to: [0, 0, 0], fov: 42, up: [0, 0, 1] }),
  play: () => ({ from: [0.9, 1.9, 6.2], to: [0, 0.35, 0.9], fov: 55 }),
};

type Shown = { -readonly [K in keyof Moved<BodyKey>]: Moved<BodyKey>[K] };

class Play {
  readonly stage = new Stage();
  readonly bodies: Hunters;
  private readonly ant = new AntView('worker');
  /** Where it is, from the middle of the patch, which way it faces, rad, and how high it is off the ground. */
  private x = 0;
  private z = 0;
  private heading = 0;
  private high = 0;
  private now: Shown;
  /** Whoever it looks at: seen from where it begins, cm. */
  private target: { x: number; z: number } | null = { x: 0, z: 2.6 };

  constructor() {
    this.stage.ground();
    this.bodies = new Hunters({ still: this.stage.surface, groundAt: (at) => this.stage.surface.groundAt(at), dotsAt: this.stage.dotsAt });
    this.stage.scene.add(this.bodies.group, this.ant.group);
    this.now = this.fresh('jumping-spider', 1, 'i:jumping-spider:1.2.0');
  }

  private fresh(species: BodyKey, size: number, name: string): Shown {
    return { name, species, size, at: MIDDLE, height: 0, up: v3(0, 1, 0), forward: v3(0, 0, 1), speed: 0, act: 'stands', since: 0, along: 0, looks: null, weary: 0 };
  }

  /** That kind can be drawn. */
  ready(species: BodyKey): Promise<void> {
    return this.bodies.ready([species]);
  }

  /** Somebody new in the middle, standing, or hanging there from the first. */
  begin(species: BodyKey, { size = 1, name = `i:${species}:1.2.0`, weary = 0, heading = 0, target = { x: 0, z: BEFORE[species] } as { x: number; z: number } | null } = {}, act: 'stands' | 'hangs' = 'stands'): void {
    this.bodies.update([], MIDDLE, 0, TICK);
    this.x = this.z = this.high = 0;
    this.heading = heading;
    this.target = target;
    this.now = this.fresh(species, size, name);
    this.now.weary = weary;
    this.now.act = act;
    this.place();
    this.tick(act, 0, 0);
  }

  private place(): void {
    const { stage, x, z, heading, now, high } = this, hangs = now.act === 'hangs' && stage.hung !== null, up = hangs ? v3(0, -1, 0) : high > 0 ? v3(0, 1, 0) : (stage.normalAt(x, z) as Vec3), side = normalize(cross(v3(), up, v3(Math.sin(heading), 0, Math.cos(heading))));
    now.at = pointAt(x, z);
    now.height = hangs ? stage.hung! : stage.heightAt(x, z) + high;
    now.up = up;
    now.forward = normalize(cross(v3(), side, up));
    now.looks = this.target === null ? null : v3(MIDDLE.wx + this.target.x, stage.heightAt(this.target.x, this.target.z) + 0.1, MIDDLE.wz + this.target.z);
  }

  private tick(act: Act, since: number, lasts: number, { speed = 0, high = 0, turns = 0 }: Partial<Part> = {}, dt = TICK): void {
    const { now } = this;
    this.heading += turns * dt;
    this.x += Math.sin(this.heading) * speed * dt;
    this.z += Math.cos(this.heading) * speed * dt;
    now.act = act;
    now.since = since;
    now.along = lasts > 0 ? Math.min(1, since / lasts) : 0;
    now.speed = speed;
    this.high = high > 0 ? high * 4 * now.along * (1 - now.along) : 0;
    this.place();
    this.bodies.update([now], pointAt(this.x + 1, this.z + 2), now.height + 1, dt);
  }

  /** Go on with something for so many seconds, or to a share of what it takes. */
  play(part: Part, share = 1): void {
    const { species } = this.now, lasts = BODIES[species].acts[part.act] ?? 0, long = part.for ?? (lasts > 0 ? lasts * share : ENDLESS * share), full = { ...part, speed: part.speed ?? GOES[species][part.act] ?? 0, high: part.high ?? HIGH[part.act] ?? 0 };
    const steps = Math.max(1, Math.round(long / TICK));
    for (let i = 1; i <= steps; i += 1) this.tick(part.act, (long * i) / steps, lasts, full, long / steps);
  }

  /** From standing to that moment of that act, 0..1. */
  to(species: BodyKey, act: Act, share: number, options: Parameters<Play['begin']>[1] & { readonly part?: Partial<Part> } = {}): void {
    const { stage } = this, hangs = act === 'hangs';
    if (hangs !== (stage.hung !== null)) {
      stage.ground(stage.heightAt);
      if (hangs) stage.web(WEB);
    }
    const first = hangs ? 'hangs' : 'stands';
    this.begin(species, options, first);
    this.play({ act: first, for: 0.4 });
    for (const part of COMES[species][act] ?? []) this.play(part);
    this.play({ act, ...options.part }, share);
  }

  /** The ant whom it is after, for how big everything is. */
  private stand(at: { readonly x: number; readonly z: number } | null): void {
    this.ant.group.visible = at !== null;
    if (at === null) return;
    const { stage } = this, turn = Math.atan2(this.x - at.x, this.z - at.z), up = stage.normalAt(at.x, at.z), side = normalize(cross(v3(), up, v3(Math.sin(turn), 0, Math.cos(turn)))), pose: AntPose = { at: pointAt(at.x, at.z), height: stage.heightAt(at.x, at.z), up, forward: normalize(cross(v3(), side, up)), mode: 'surface', speed: 0 };
    for (let i = 0; i < 20; i += 1) this.ant.update(pose, 0, DEFAULT_SETTINGS, TICK, 3, stage.surface);
  }

  /** A view of it as it is now. */
  view(name: string): Look {
    const { x, z, heading, now, stage } = this, long = longOf(now.species) * now.size, { from, to, ...rest } = VIEWS[name](long), base = now.act === 'hangs' ? now.height - UNDER : stage.heightAt(x, z) + (name === 'ant' || name === 'play' ? 0 : this.high), s = Math.sin(heading), c = Math.cos(heading);
    const place = ([a, up, b]: readonly [number, number, number]): [number, number, number] => [x + a * c + b * s, base + up, z - a * s + b * c];
    const at = place(from);
    // Never under the ground.
    at[1] = Math.max(at[1], stage.heightAt(at[0], at[2]) + 0.12);
    return { from: at, to: place(to), ...rest };
  }

  /** One act: a column for each moment of it and a row for each view. */
  sheet(species: BodyKey, act: Act, moments: readonly number[], views: readonly string[], wide = 420, high = 300, options: Parameters<Play['to']>[3] = {}): void {
    // Drawn row by row, so each moment is played anew for each view. It comes out the same every time.
    const looks = views.flatMap((name) => moments.map((share) => ({ name, share })));
    this.stage.sheet(looks.map(({ name, share }) => {
      const look = { from: [0, 0, 0] as [number, number, number], to: [0, 0, 0] as [number, number, number], fov: 50, up: [0, 1, 0] as [number, number, number] };
      return Object.assign(look, { before: () => {
        this.to(species, act, share, options);
        this.stand(this.target);
        const { from, to, fov = 50, up = [0, 1, 0] } = this.view(name);
        Object.assign(look, { from, to, fov, up });
      } });
    }), moments.length, wide, high);
  }

  /** What it looks like now, from several sides. */
  shoot(views: readonly (string | Look)[], across: number, wide: number, high: number, ant = true): void {
    this.stand(ant ? this.target : null);
    this.stage.sheet(views.map((v) => (typeof v === 'string' ? this.view(v) : v)), across, wide, high);
  }

  /** It is dead and lies there, with so much left of each part of it. */
  die(species: BodyKey, shares: readonly number[], options: Parameters<Play['begin']>[1] = {}): void {
    this.to(species, 'lies', 1, options);
    const { name, size } = this.now, line = this.bodies.lineOf(name);
    if (line === null) throw new Error('nobody lies there');
    this.bodies.lay({ name, size, line: packLine(line) }, name);
    this.bodies.wear(name, shares);
    for (let i = 0; i < 90; i += 1) this.bodies.update([], pointAt(this.x + 1, this.z + 2), 1, TICK);
  }

  leave(): void {
    this.bodies.leave(this.now.name);
  }

  /** Everything drawn once more a moment later, with nobody moved from outside: for one that is dead. */
  rest(seconds: number): void {
    for (let i = 0; i < seconds * 60; i += 1) this.bodies.update([], pointAt(this.x + 1, this.z + 2), 1, TICK);
  }

  /** The mesh that is seen of the first of them. */
  get mesh(): THREE.SkinnedMesh {
    return this.bodies.group.children[0] as THREE.SkinnedMesh;
  }

  get at(): { readonly wx: number; readonly wz: number } & WorldPoint {
    return this.now.at;
  }
}

declare global {
  interface Window {
    look: { ready: boolean; play: Play | null };
  }
}
window.look = { ready: false, play: null };
void (async () => {
  const play = new Play();
  await prepareAnt('worker');
  window.look = { ready: true, play };
})();
