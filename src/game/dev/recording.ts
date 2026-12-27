/**
 * A RECORDING OF THE GAME WHILE IT IS PLAYED (Joshua, 2026-12-23: "record once a second for maybe 60 seconds and then
 * exports as a JSON with all the stats", to see where it lags and what was there). Every second it writes down how fast the
 * game was, where she was, where the camera looked, what was drawn and what the game was busy with.
 *
 * It has no player's name in it, hers or another's.
 *
 * Pure.
 */
import type { MoveMode } from '../ants/body';
import type { ColonyCost } from '../colony/contract';
import type { GuardCost } from '../guard/contract';
import type { Spent } from '../map/MapCost';
import type { Vec3 } from '../vec';

/** Seconds, and how many of them go into one line. */
export const RECORD_FOR = 60, RECORD_EVERY = 1;

export interface PartTriangles {
  readonly seen: number;
  readonly shadows: number;
  readonly draws: number;
}

/** How things are at one moment. Centimetres, seconds, degrees; north is 0 and east 90. */
export interface Moment {
  readonly place: string;
  readonly clock: string;
  /** Her feet: x east, z south, y above the sea. */
  readonly at: Vec3;
  /** Her feet over the ground under her, and what she stands on. `null` in the air and in the water. */
  readonly aboveGround: number;
  readonly on: string | null;
  readonly land: { readonly kind: string; readonly slope: number };
  /** `speed`: cm/s along whatever she is on or through the air. `going`: which way that takes her on the compass, `null` when it takes her nowhere, and `climbing`: cm/s up, or down below 0. */
  readonly ant: { readonly mode: MoveMode; readonly flying: boolean; readonly speed: number; readonly going: number | null; readonly climbing: number; readonly facing: number; readonly up: Vec3; readonly stamina: number };
  /** Where the joystick is (or the keys), its rim at 1: `right` and `ahead` below 0 are left and back. `push`: how far from the middle, `ring`: which of its rings that is, 0 to 4. `pace`: the speed picked for walking. `locked`: she goes on by herself, and `steer` is how hard she is steered then, −1 left .. 1 right. */
  readonly stick: { readonly right: number; readonly ahead: number; readonly push: number; readonly ring: number; readonly pace: string; readonly locked: boolean; readonly steer: number };
  readonly camera: { readonly at: Vec3; readonly facing: number; readonly tilt: number; readonly fromHer: number; readonly fov: number; readonly herOwnEyes: boolean };
  /** Dots a point along a side, and in the whole picture. */
  readonly sharpness: number;
  readonly dots: number;
  readonly around: { readonly groundThings: number; readonly plants: Readonly<Record<string, number>>; readonly otherAnts: number; readonly wildInsects?: number; /** The nest's own ants: how many there are, are walked and are drawn, what they are at, and ms they took in the last frame. */ readonly colony?: ColonyCost; /** Guardians, hers and other players': the same. */ readonly guards?: GuardCost };
  /** What costs something only now and then. */
  readonly now: { /** A worm's tunnel while it is worked out or dug: ms that took in the last frame, and how far it is dug and will be, cm. */ readonly digging?: { readonly ms: number; readonly dug: number; readonly of: number }; readonly seeThrough: boolean; readonly speedBlur: boolean; readonly menuOpen: boolean; readonly squaresLoading: number; /** How much of the graphics chosen is there, 0..1. */ readonly graphicsThere: number; /** Advanced Detail, %, which can be moved while the recording runs. */ readonly textureDistance: number; readonly materialComplexityDistance: number; /** What was chosen, and what the close ground really wore: `sheets`, painted once, `each`, worked out anew, or `both` while it changes over. */ readonly groundShader: string; readonly groundOff: string };
  /** How often lists were made anew and buffers sent to the chip since the game began. In the recording: during that second. */
  readonly rewrites: Readonly<Record<string, number>>;
  /** The small map since the game began: how often it was drawn, how long that took, and all the time it took (`map/MapCost.ts`). */
  readonly minimap?: Spent;
}

export interface Sample extends Omit<Moment, 'minimap'> {
  /** The same during that second: draws, ms for one of them, and ms for all that is done for it. */
  readonly minimap?: { readonly draws: number; readonly msADraw: number; readonly msInAll: number };
  /** Seconds since it began, and how long this line is of. */
  readonly t: number;
  readonly seconds: number;
  readonly fps: number;
  /** Every frame of it, milliseconds. */
  readonly frameMs: readonly number[];
  /** Of those, how long the game's own code took on average. The rest is the graphics chip, or waiting for the screen. */
  readonly codeMs: { readonly update: number; readonly draw: number };
  readonly triangles: { readonly total: number; readonly seen: number; readonly shadows: number; readonly draws: number; readonly by: Readonly<Record<string, PartTriangles>> };
}

/** And no minus before a 0. */
const to = (n: number, places: number): number => Math.round(n * 10 ** places) / 10 ** places + 0;

const sinceThen = (was: Spent, now: Spent): Sample['minimap'] => {
  const draws = now.draws - was.draws;
  return { draws, msADraw: draws === 0 ? 0 : to((now.drawMs - was.drawMs) / draws, 2), msInAll: to(now.allMs - was.allMs, 1) };
};

/** Which way a direction points on the compass. */
export const bearingOf = (x: number, z: number): number => (180 - (Math.atan2(x, z) * 180) / Math.PI + 360) % 360;

export class Recording {
  readonly samples: Sample[] = [];
  /** Why it is shorter than it should be, or ''. */
  note = '';
  private frames: number[] = [];
  private update = 0;
  private draw = 0;
  private time = 0;
  private total = 0;
  /** When the line that is being filled ends, s. */
  private due = RECORD_EVERY;
  private open: Omit<Sample, 'triangles'> | null = null;
  private before: Readonly<Record<string, number>> | null = null;
  private map: Spent | undefined;

  /** `began`: how often everything had been rewritten by then, and what the small map had taken. */
  begin(began: Readonly<Record<string, number>>, map?: Spent): void {
    this.before = began;
    this.map = map;
  }

  get secondsLeft(): number {
    return Math.max(0, Math.ceil(RECORD_FOR - this.total));
  }

  get fps(): number {
    return this.samples.length === 0 ? 0 : this.samples[this.samples.length - 1].fps;
  }

  get over(): boolean {
    return this.note !== '' || (this.due > RECORD_FOR && this.open === null);
  }

  /** Once a frame, with what it really took, s, and what the game's code took in the one before it, ms. True when a line is full and wants `take`. */
  frame(rawDt: number, updateMs: number, drawMs: number): boolean {
    if (this.over || this.open !== null || !(rawDt > 0)) return false;
    this.frames.push(rawDt * 1000);
    this.update += updateMs;
    this.draw += drawMs;
    this.time += rawDt;
    this.total += rawDt;
    // To the nearest frame, or sixty lines would come to a minute and some.
    if (this.total < this.due - rawDt / 2) return false;
    this.due = (Math.floor(this.total / RECORD_EVERY + 0.5) + 1) * RECORD_EVERY;
    return true;
  }

  /** How things are as the line is full. Its triangles come with the next picture (`drawn`). */
  take(moment: Moment): void {
    const n = this.frames.length, { before, map = moment.minimap } = this, { minimap, ...rest } = moment;
    const { at, camera, ant, land, stick } = moment, point = (v: Vec3, places: number): Vec3 => ({ x: to(v.x, places), y: to(v.y, places), z: to(v.z, places) });
    this.open = {
      t: to(this.total, 2), seconds: to(this.time, 3), fps: to(n / this.time, 1), frameMs: this.frames.map((ms) => to(ms, 1)),
      codeMs: { update: to(this.update / n, 1), draw: to(this.draw / n, 1) },
      ...rest, ...(minimap === undefined || map === undefined ? {} : { minimap: sinceThen(map, minimap) }), at: point(at, 1), aboveGround: to(moment.aboveGround, 1), land: { kind: land.kind, slope: to(land.slope, 0) },
      ant: { ...ant, speed: to(ant.speed, 1), going: ant.going === null ? null : to(ant.going, 0) % 360, climbing: to(ant.climbing, 1), facing: to(ant.facing, 0), up: point(ant.up, 2), stamina: to(ant.stamina, 2) },
      stick: { ...stick, right: to(stick.right, 2), ahead: to(stick.ahead, 2), push: to(stick.push, 2), steer: to(stick.steer, 2) },
      camera: { ...camera, at: point(camera.at, 1), facing: to(camera.facing, 0), tilt: to(camera.tilt, 0), fromHer: to(camera.fromHer, 1) },
      rewrites: Object.fromEntries(Object.entries(moment.rewrites).map(([name, count]) => [name, count - (before?.[name] ?? count)])),
    };
    this.before = moment.rewrites;
    this.map = minimap;
    this.frames = [];
    this.update = this.draw = this.time = 0;
  }

  /** Whether the next picture's triangles are wanted. */
  get wantsTriangles(): boolean {
    return this.open !== null;
  }

  drawn(by: ReadonlyMap<string, PartTriangles>): void {
    if (this.open === null) return;
    const all = { seen: 0, shadows: 0, draws: 0 };
    for (const p of by.values()) {
      all.seen += p.seen;
      all.shadows += p.shadows;
      all.draws += p.draws;
    }
    this.samples.push({ ...this.open, triangles: { total: all.seen + all.shadows, ...all, by: Object.fromEntries([...by].sort(([, a], [, b]) => b.seen + b.shadows - a.seen - a.shadows)) } });
    this.open = null;
  }

  stop(note: string): void {
    if (!this.over) this.note = note;
  }
}

/** The file: the setup, and then a line for every second. */
export function recordingFile(recording: Recording, setup: Readonly<Record<string, unknown>>): string {
  const { samples, note } = recording;
  const head = JSON.stringify({
    what: 'TRADDOMIUM: Dominion of the Ants, a recording', format: 1, ...setup, ...(note === '' ? {} : { note }),
    units: 'cm, seconds, ms, degrees with north 0 and east 90; x is east, z south, y up from the sea; tilt is down from level; the joystick is 1 at its rim, right and ahead of the camera above 0',
    everySeconds: RECORD_EVERY, lines: samples.length,
  }, null, 1);
  return `${head.slice(0, -2)},\n "samples": [\n${samples.map((s) => `  ${JSON.stringify(s)}`).join(',\n')}\n ]\n}\n`;
}

const mean = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
/** Frames over time: the mean of the lines' FPS would make too much of the fast ones. */
const rate = (list: readonly Sample[]): number => list.reduce((n, s) => n + s.frameMs.length, 0) / Math.max(1e-9, list.reduce((n, s) => n + s.seconds, 0));
const thousands = (n: number): string => `${Math.round(n / 1000)}K`;
/** What she was on, or where she was if on nothing. */
const spot = (s: Sample): string => (s.ant.flying ? 'flying' : s.on ?? (s.ant.mode === 'water' ? 'water' : 'in the air'));

export function recordingHeadline({ samples }: Recording): string {
  if (samples.length === 0) return 'Nothing was recorded';
  return `${rate(samples).toFixed(0)} FPS on average over ${Math.round(samples[samples.length - 1].t)} seconds`;
}

/** The recording at a glance, for the screen. */
export function recordingWords(recording: Recording): string {
  const { samples, note } = recording;
  if (samples.length === 0) return note;
  const line = (s: Sample): string => `${s.fps.toFixed(0)} FPS at ${Math.round(s.t)} s, ${spot(s)}, ${s.sharpness.toFixed(2)}x, ${thousands(s.triangles.total)} triangles`;
  const sorted = [...samples].sort((a, b) => a.fps - b.fps), spots = new Map<string, Sample[]>();
  for (const s of samples) spots.set(spot(s), [...(spots.get(spot(s)) ?? []), s]);
  const maps = samples.flatMap((s) => s.minimap ?? []), draws = maps.reduce((all, m) => all + m.draws, 0);
  return [
    `Slowest second    ${line(sorted[0])}`, `Fastest second    ${line(sorted[sorted.length - 1])}`, `Longest frame     ${Math.max(...samples.flatMap((s) => s.frameMs)).toFixed(0)} ms`,
    ...(maps.length === 0 ? [] : [`Small map         ${mean(maps.map((m) => m.msInAll)).toFixed(1)} ms a second, ${(maps.reduce((all, m) => all + m.msADraw * m.draws, 0) / Math.max(1, draws)).toFixed(2)} ms for each of ${(draws / maps.length).toFixed(0)} draws`]), '',
    'WHERE SHE WAS     SECONDS   FPS   SHARPNESS   TRIANGLES',
    ...[...spots].sort(([, a], [, b]) => b.length - a.length).map(([name, list]) => `${name.padEnd(18)}${String(list.length).padStart(7)}${rate(list).toFixed(0).padStart(6)}${`${mean(list.map((s) => s.sharpness)).toFixed(2)}x`.padStart(12)}${thousands(mean(list.map((s) => s.triangles.total))).padStart(12)}`),
    ...(note === '' ? [] : ['', note]), '', 'The file has all of it, second by second.',
  ].join('\n');
}
