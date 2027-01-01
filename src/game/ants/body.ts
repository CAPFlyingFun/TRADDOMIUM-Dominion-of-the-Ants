/**
 * ONE ANT'S BODY, as plain numbers: what the movement code steps, the host
 * checks, the wire carries and the renderer draws.
 *
 * POSITION is a WorldPoint plus a height above sea level, in centimetres.
 * DIRECTION is two unit vectors, `up` (out of whatever she stands on) and
 * `forward` (the way she faces, always at right angles to `up`). There is no
 * "heading" angle, because an ant on a ceiling hasn't got a useful one.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { v3, type Vec3 } from '../vec';
import type { Points } from '../life/points';
import type { Mover } from './flight';
import type { AntKindId } from './kinds';
import { MARCH } from './paces';
import type { Repose } from './repose';
import type { SpeciesId } from './species';

/** surface: feet on something. air: flying or falling. water: swimming. */
export type MoveMode = 'surface' | 'air' | 'water';

export interface AntBody {
  kind: AntKindId;
  /** She is no ant but an animal the player goes about as, and this is what is different about it (`flight.ts`). Then `kind` says nothing. Left out: she is one. */
  readonly as?: Mover;
  /** What species she is of (`species.ts`). Left out: none in particular. */
  speciesId?: SpeciesId;
  /** 0 just hatched .. 1 adult (`life/growth.ts`). The host says how grown she is, and all of her size and speed follows. */
  growth: number;
  /** What she has put her points into: the very list her life has, never a copy of it. Left out: nothing. */
  points?: Points;
  /** What is in her bag, mg (`bag/`). Left out: nothing. */
  bag?: number;
  /** How much of all she could have on her she has, 0..1 (`burdenOf` in `carry/weight.ts`). Left out: nothing. */
  burden?: number;
  /** So many times as fast as by herself: she keeps up with somebody (`kinds.ts`). Left out: just as fast. */
  quick?: number;
  at: WorldPoint;
  /** Where her feet are, cm above sea level. */
  height: number;
  readonly up: Vec3;
  readonly forward: Vec3;
  mode: MoveMode;
  /** cm/s along her path. */
  speed: number;
  /** Air only: cm/s, world axes. */
  readonly velocity: Vec3;
  /** 0..1 */
  stamina: number;
  /** She ran the bar dry: no faster than the easy pace (`paces.ts`) and no take-off until she has her second wind (`stamina.ts`). */
  spent: boolean;
  /** Distance walked, cm. The legs step from this, so feet don't slide. */
  travelled: number;
  /** On her feet, lying down or asleep (`repose.ts`). */
  repose: Repose;
  /** Something has hold of her that she pulls at, a spider's web (`webs/`): how hard her legs go for that, 0..1. Left out: nothing has. */
  kicks?: number;
}

export function newBody(kind: AntKindId, at: WorldPoint, height: number): AntBody {
  return {
    kind, growth: 1, at: world(at.wx, at.wz), height,
    up: v3(0, 1, 0), forward: v3(0, 0, 1), mode: 'surface', speed: 0, velocity: v3(),
    stamina: 1, spent: false, travelled: 0, repose: 'up',
  };
}

/**
 * WHAT THE PLAYER (or an AI) WANTS, in the camera's terms.
 *
 * Pushing the stick up means "away from the camera", whatever she stands on.
 * The movement code flattens `look` and `right` onto the surface under her, so
 * the same thumb works on a floor, a wall and a ceiling.
 */
export interface AntIntent {
  /** −1 left .. 1 right, and −1 toward the camera .. 1 away. Never longer than 1 together: how long is the share of her speed she is asked for. */
  readonly moveX: number;
  readonly moveY: number;
  /** Unit vectors: where the camera looks, and the camera's right. */
  readonly look: Vec3;
  readonly right: Vec3;
  /** On foot: how fast a full push is, 1 a creep .. 5 a rush, or between two (`paces.ts`). */
  readonly pace: number;
  /** Pressed this frame: take off, or let go and land. */
  readonly fly: boolean;
  /** Air: −1 down .. 1 up. */
  readonly lift: number;
  /** Air: she answers `lift` as a plane does its yoke, and not as eased as from a button. */
  readonly yoke?: boolean;
  /** Hop, pressed this frame: a small hop, or a push off whatever she hangs on. */
  readonly jump?: boolean;
  /** On foot: she turns no faster than this, rad/s. Left out, as fast as she can. */
  readonly turn?: number;
  /** On foot: the share of her speed that what she carries leaves her. Left out, all of it. */
  readonly slowed?: number;
  /** Pressed this frame: lie down, sleep, or get up. */
  readonly rest?: boolean;
}

export const STILL: AntIntent = Object.freeze({
  moveX: 0, moveY: 0, look: v3(0, 0, 1), right: v3(-1, 0, 0), pace: MARCH, fly: false, lift: 0,
});

/** The part of a body other phones need in order to draw it. */
export interface AntPose {
  readonly at: WorldPoint;
  readonly height: number;
  readonly up: Vec3;
  readonly forward: Vec3;
  readonly mode: MoveMode;
  readonly speed: number;
  /** Air: hopping or falling, not flying. Not sent: left out, an ant with wings is taken to be using them. */
  readonly falling?: boolean;
  /** She may be going sideways or backward, and her legs go by the way she really makes: taken along by what she and others carry (`carry/team.ts`), or stepping aside to stay in somebody's way (`guard/`). Not sent: every phone works it out. */
  readonly led?: boolean;
  /** Lying down or asleep. Left out: on her feet. */
  readonly repose?: Repose;
  /** How hard her legs pull at what holds her, 0..1: they row in the air, or scrabble and get her nowhere. Not sent. */
  readonly kicks?: number;
}

export function poseOf(b: AntBody): AntPose {
  return {
    at: world(b.at.wx, b.at.wz), height: b.height, up: { ...b.up }, forward: { ...b.forward }, mode: b.mode, speed: b.speed,
    ...(b.repose === 'up' ? {} : { repose: b.repose }), ...(b.kicks === undefined || b.kicks === 0 ? {} : { kicks: b.kicks }),
  };
}
