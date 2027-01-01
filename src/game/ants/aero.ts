/**
 * FALLING THROUGH REAL AIR: weight against drag, and nothing told how fast to
 * fall. How fast each ant ends up falling comes out of her weight, her outline
 * and the air.
 *
 *   drag = ½ · air density · (speed through the air)² · outline · drag coefficient
 *
 * The outline and the coefficient depend on the way the air meets her, so she is
 * two or three simple parts (body, legs, folded wings), each with an outline seen
 * from above, from the side and from the front. Those were MEASURED once on the
 * real models. Nothing here looks at a model or a vertex: it is a few dozen sums
 * for an ant in the air, and none at all for one on the ground.
 *
 * So small a thing feels air as thick stuff. How much more a thin leg drags than
 * a fat body for its size is the Reynolds number's doing: White's fit for a
 * cylinder across the flow, 1 + 10 · Re^(−2/3).
 *
 * UNITS: metres, seconds, kilograms, in here only. The world is in centimetres;
 * `air.ts` changes over at the door.
 *
 * FOR LATER: `wind` is ready but nothing blows yet. Every phone and the host must
 * agree on it first, because the host judges how far an ant can get. Lift and
 * thrust from wings would be further forces added where `drag` is.
 *
 * Pure.
 */
import type { WorldSettings } from '../settings';
import { dot, set, type Vec3 } from '../vec';
import { sizeAt } from '../life/growth';
import { bodyLength, grownOf, kindOf, type Ant, type AntKindId } from './kinds';

/** m/s² */
const GRAVITY = 9.81;
/** Air's stickiness at about 25 °C, kg/(m·s). It hardly changes with height. */
const VISCOSITY = 1.84e-5;
/** Metres to climb for the air to thin by a third (to 1/e). */
const THINS_OVER = 8500;
/** The step of the sum, s. Always this long, whatever the picture rate. */
export const AIR_STEP = 1 / 120;
/** Seconds for her legs to open once she starts to fall. */
const OPENS = 0.07;
/** Legs held in show this much of the outline they show spread. */
const HELD_IN = 0.55;
/** Nothing falls faster than this, m/s: the host's own limit is a little above it. */
const FASTEST = 9.5;

/** One part of her. Outlines are shares of her body length squared. */
interface Part {
  readonly top: number;
  readonly side: number;
  readonly front: number;
  /** How thick it is across the flow, share of her length. */
  readonly thick: number;
}

export interface Airframe {
  readonly body: Part;
  readonly legs: Part;
  /** Folded along her back. */
  readonly wings: Part | null;
  readonly mass: 'massWorker' | 'massSoldier' | 'massFlyer';
  readonly drag: 'dragWorker' | 'dragSoldier' | 'dragFlyer';
}

const part = (top: number, side: number, front: number, thick: number): Part => Object.freeze({ top, side, front, thick });

/**
 * Measured from the models as the game draws them, falling, legs spread.
 *
 * WEIGHTS (`settings.ts`) are for these sizes. The heaviest red imported fire ant
 * worker in PMC7412113 was 4.36 mg; that is our 6 mm soldier. The 4.5 mm worker
 * is the same ant scaled down, 1.8 mg, inside that paper's range for its middle
 * size. It weighed no queens: the flyer's 14 mg is her model's volume at a little
 * over the weight of water.
 */
export const AIRFRAMES: Readonly<Record<AntKindId, Airframe>> = Object.freeze({
  worker: Object.freeze({ body: part(0.141, 0.114, 0.076, 0.14), legs: part(0.107, 0.041, 0.048, 0.02), wings: null, mass: 'massWorker', drag: 'dragWorker' }),
  soldier: Object.freeze({ body: part(0.169, 0.168, 0.114, 0.17), legs: part(0.094, 0.042, 0.054, 0.02), wings: null, mass: 'massSoldier', drag: 'dragSoldier' }),
  flyer: Object.freeze({
    body: part(0.156, 0.156, 0.105, 0.16), legs: part(0.124, 0.035, 0.065, 0.02), wings: part(0.105, 0.149, 0.037, 0.16), mass: 'massFlyer', drag: 'dragFlyer',
  }),
});

/** Air density at this height above the sea, kg/m³. `world` is the setting: what it is at the shore. */
export const airDensity = (atShore: number, height: number): number => atShore * Math.exp(-height / THINS_OVER);

/** Outline × drag coefficient of one part, m², for air coming along (up, side, front) in her own frame at `speed` m/s. */
function dragArea(p: Part, up: number, side: number, front: number, speed: number, density: number, length: number): number {
  const re = (density * speed * p.thick * length) / VISCOSITY;
  const outline = Math.hypot(p.top * up, p.side * side, p.front * front) * length * length;
  return outline * (1 + 10 / Math.cbrt(Math.max(re, 1e-3) ** 2));
}

/** Everything about one ant that stays the same through one step of falling. */
export interface Falling {
  readonly frame: Airframe;
  /** kg and m */
  readonly mass: number;
  readonly length: number;
  /** The player's own thumb on the scale, 1 for what the physics says. */
  readonly draggy: number;
  /** kg/m³ */
  readonly density: number;
}

export function fallingOf(ant: Ant, settings: WorldSettings, height: number): Falling {
  const as = typeof ant === 'string' ? undefined : ant.as;
  // A fly is about as much body, leg and folded wing as a Flyer ant for its length. Nobody has measured its outline.
  if (as !== undefined) return { frame: AIRFRAMES.flyer, mass: as.flight.weighs * 1e-6, length: as.length / 100, draggy: 1, density: airDensity(settings.airDensity, height) };
  const frame = AIRFRAMES[kindOf(ant)];
  return {
    // Twice the length is eight times the weight.
    frame, mass: settings[frame.mass] * 1e-6 * (settings.antSize * sizeAt(grownOf(ant))) ** 3, length: bodyLength(ant, settings) / 100,
    draggy: settings[frame.drag], density: airDensity(settings.airDensity, height),
  };
}

/** kg/s: drag for each m/s of `speed` through air coming along (up, side, front) in her frame. `spread`: 0 legs in .. 1 out. */
function hold(a: Falling, up: number, side: number, front: number, speed: number, spread: number): number {
  const { body, legs, wings } = a.frame;
  let area = dragArea(body, up, side, front, speed, a.density, a.length)
    + dragArea(legs, up, side, front, speed, a.density, a.length) * (HELD_IN + (1 - HELD_IN) * spread);
  if (wings !== null) area += dragArea(wings, up, side, front, speed, a.density, a.length);
  return 0.5 * a.density * speed * area * a.draggy;
}

/**
 * One step of `AIR_STEP`: `v`, m/s, world axes, changed in place. `up` and
 * `forward` are how she is turned, `wind` how the air itself moves, m/s.
 * The drag is taken at the end of the step, so no weight, size or air can make it
 * overshoot.
 */
export function fallStep(v: Vec3, a: Falling, up: Readonly<Vec3>, forward: Readonly<Vec3>, spread: number, wind: Readonly<Vec3> = STILL): Vec3 {
  const x = v.x - wind.x, y = v.y - wind.y, z = v.z - wind.z;
  const speed = Math.hypot(x, y, z);
  let keep = 1;
  if (speed > 1e-6) {
    set(through, x / speed, y / speed, z / speed);
    const u = dot(through, up), f = dot(through, forward);
    keep = 1 / (1 + (hold(a, u, Math.sqrt(Math.max(0, 1 - u * u - f * f)), f, speed, spread) * AIR_STEP) / a.mass);
  }
  set(v, wind.x + x * keep, wind.y + (y - GRAVITY * AIR_STEP) * keep, wind.z + z * keep);
  const now = Math.hypot(v.x, v.y, v.z);
  return now > FASTEST ? set(v, (v.x * FASTEST) / now, (v.y * FASTEST) / now, (v.z * FASTEST) / now) : v;
}

const through = { x: 0, y: 0, z: 0 };
const STILL: Readonly<Vec3> = Object.freeze({ x: 0, y: 0, z: 0 });

/** How far her legs have opened, `t` seconds into a fall. */
export const spreadAt = (t: number): number => 1 - Math.exp(-t / OPENS);

/** The speed at which drag carries her whole weight, level with her legs out, m/s. For the host and the panel; falling itself never asks. */
export function terminalSpeed(ant: Ant, settings: WorldSettings, height = 0): number {
  const a = fallingOf(ant, settings, height);
  let low = 0, high = FASTEST;
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    if (hold(a, 1, 0, 0, mid, 1) * mid < a.mass * GRAVITY) low = mid;
    else high = mid;
  }
  return high;
}
