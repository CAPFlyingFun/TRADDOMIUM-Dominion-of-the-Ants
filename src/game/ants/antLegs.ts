/**
 * SIX LEGS THAT PUT THEIR FEET DOWN.
 *
 * The engine finds the legs in a rig whose bones have no names, and knows the
 * alternating threes (`fauna/rig.ts`, `fauna/gait.ts`). Its own poser swings a
 * leg by one angle at the body, which carries a sideways leg's foot three times
 * as far as a forward one's. Up close that slides, so here each foot is given
 * a place and the leg is bent at two joints to reach it.
 *
 * Everything is in the model's own units and its own frame: +Z ahead, +Y up,
 * +X her left, the ground at 0.
 */
import * as THREE from 'three';
import { legCycle, lift, protraction } from '../../engine/fauna/gait';
import { bonesOf, isBone, type LegSpec } from '../../engine/fauna/rig';
import type { Grip } from './grip';

/** One leg, measured once on the shared model. */
export interface LegPlan {
  readonly spec: LegSpec;
  readonly knee: string;
  /** Where the toes start. They stay flat on the ground whatever the leg above does. Null when the leg has none. */
  readonly ankle: string | null;
  /** Where the leg turns, where the foot (its ankle, if it has one) rests, and the two long bones between, at rest. */
  readonly root: THREE.Vector3;
  readonly foot: THREE.Vector3;
  readonly upper: THREE.Vector3;
  readonly lower: THREE.Vector3;
  /** The knee's hinge, and the angle between the two bones at rest. */
  readonly hinge: THREE.Vector3;
  readonly bent: number;
  readonly hingeAtKnee: THREE.Vector3;
  /** Turns a direction from the model's frame into the one the hip bone is posed in. */
  readonly toHip: THREE.Quaternion;
  readonly hipRest: THREE.Quaternion;
  readonly kneeRest: THREE.Quaternion;
  readonly toAnkle: THREE.Quaternion;
  readonly ankleRest: THREE.Quaternion;
}

/** The same leg on one ant. */
export interface Leg {
  readonly plan: LegPlan;
  readonly hip: THREE.Bone;
  readonly knee: THREE.Bone;
  readonly ankle: THREE.Bone | null;
}

/** An ankle is a joint this near the ground, against the knee's height. */
const ANKLE_HEIGHT = 0.2;

const at = (bone: THREE.Object3D): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);

/** Work out how a leg bends. Null for one with too few bones to bend. The model must stand at the origin, unposed. */
export function planLeg(model: THREE.Object3D, spec: LegSpec): LegPlan | null {
  const hip = spec.femur === null ? undefined : model.getObjectByName(spec.femur);
  const tip = model.getObjectByName(spec.tip);
  if (hip === undefined || tip === undefined || hip.parent === null) return null;
  const root = at(hip), toe = at(tip);
  const line = new THREE.Line3(root, toe);
  let knee: THREE.Object3D | null = null, most = 0;
  for (let b = tip.parent; b !== null && b !== hip && isBone(b); b = b.parent) {
    const p = at(b);
    const off = p.distanceTo(line.closestPointToPoint(p, true, new THREE.Vector3()));
    if (off > most) {
      most = off;
      knee = b;
    }
  }
  if (knee === null || knee.parent === null) return null;
  const top = at(knee);
  let ankle: THREE.Object3D | null = null;
  for (let b = tip.parent; b !== null && b !== knee && isBone(b); b = b.parent) if (at(b).y - toe.y < ANKLE_HEIGHT * top.y) ankle = b;
  const foot = ankle === null ? toe : at(ankle);
  const upper = top.clone().sub(root), lower = foot.clone().sub(top);
  const hinge = upper.clone().cross(lower);
  if (hinge.lengthSq() < 1e-9) return null;
  hinge.normalize();
  const inverse = (o: THREE.Object3D): THREE.Quaternion => o.getWorldQuaternion(new THREE.Quaternion()).invert();
  return {
    spec, knee: knee.name, ankle: ankle?.name ?? null, root, foot, upper, lower, hinge,
    bent: upper.angleTo(lower),
    hingeAtKnee: hinge.clone().applyQuaternion(inverse(knee.parent)).normalize(),
    toHip: inverse(hip.parent), hipRest: hip.quaternion.clone(), kneeRest: knee.quaternion.clone(),
    toAnkle: ankle?.parent ? inverse(ankle.parent) : new THREE.Quaternion(), ankleRest: ankle?.quaternion.clone() ?? new THREE.Quaternion(),
  };
}

export function bindLegs(model: THREE.Object3D, plans: readonly LegPlan[]): Leg[] {
  const bones = new Map(bonesOf(model).map((b) => [b.name, b]));
  return plans.map((plan) => ({ plan, hip: bones.get(plan.spec.femur ?? '')!, knee: bones.get(plan.knee)!, ankle: bones.get(plan.ankle ?? '') ?? null }));
}

const aim = new THREE.Vector3();
const reach = new THREE.Vector3();
const turn = new THREE.Quaternion();
const bend = new THREE.Quaternion();
const whole = new THREE.Quaternion();

/** Bend one leg so its foot is at `to` (or as near as it can get), toes flat, or turned by `tilt` from flat. */
export function placeFoot(leg: Leg, to: THREE.Vector3, tilt: THREE.Quaternion | null = null): void {
  const p = leg.plan;
  const a = p.upper.length(), b = p.lower.length();
  aim.copy(to).sub(p.root);
  const d = Math.min(0.995 * (a + b), Math.max(1.02 * Math.abs(a - b), aim.length()));
  const open = Math.acos(Math.min(1, Math.max(-1, (d * d - a * a - b * b) / (2 * a * b))));
  bend.setFromAxisAngle(p.hingeAtKnee, open - p.bent);
  leg.knee.quaternion.copy(bend).multiply(p.kneeRest);
  reach.copy(p.lower).applyAxisAngle(p.hinge, open - p.bent).add(p.upper).normalize();
  turn.setFromUnitVectors(reach, aim.normalize());
  if (leg.ankle !== null) {
    // Undo at the ankle everything the leg above has turned.
    whole.copy(turn).multiply(bend.setFromAxisAngle(p.hinge, open - p.bent)).invert();
    if (tilt !== null) whole.multiply(tilt);
    reach.set(whole.x, whole.y, whole.z).applyQuaternion(p.toAnkle);
    leg.ankle.quaternion.set(reach.x, reach.y, reach.z, whole.w).multiply(p.ankleRest);
  }
  // The same turn, said in the frame the hip bone is posed in.
  reach.set(turn.x, turn.y, turn.z).applyQuaternion(p.toHip);
  turn.set(reach.x, reach.y, reach.z, turn.w);
  leg.hip.quaternion.copy(turn).multiply(p.hipRest);
}

/** What her legs are doing this frame. Lengths are model units. */
export interface Stride {
  /** Stride cycles so far. */
  cycle: number;
  /** Half the distance a foot covers on the ground, ahead, to her left, and per radian of turning. */
  ahead: number;
  aside: number;
  spin: number;
  /** How high a swinging foot comes. */
  height: number;
  /** 0 standing .. 1 stepping, and 0 on the ground .. 1 in the air. */
  moving: number;
  air: number;
  /** In the air without wings: 0 half folded, as in flight .. 1 spread wide to catch the air. And 1 stretched out for whatever is coming. */
  spread: number;
  ready: number;
  /** In the air, and something holds her there: how hard they row, 0..1, and how many strokes so far. */
  kick: number;
  strokes: number;
  /** The body has risen this much: feet reach down to stay where they are. */
  risen: number;
  /** The longest half-stride any foot takes. */
  most: number;
}

/** Falling, a leg is stretched out to this share of its length, this far above level, radians. */
const STRETCH = 0.94;
const RAISED = 0.2;
/** Rowing, a foot goes that far, a share of its leg. */
const ROWS = 0.55;

const foot = new THREE.Vector3();
const toes = new THREE.Quaternion();

/**
 * Alternating threes: while three feet stand and push back, three swing forward.
 * With `grip` each foot goes to the real surface there; `rise` is where the
 * model's origin is above her feet.
 */
export function stepLegs(legs: readonly Leg[], s: Stride, grip: Grip | null = null, rise = 0): void {
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    const { spec, foot: rest } = leg.plan;
    const c = legCycle(s.cycle, spec.phase);
    // The way the ground goes past under this foot, for walking and turning together.
    let x = s.aside + s.spin * rest.z, z = s.ahead - s.spin * rest.x;
    const long = Math.hypot(x, z);
    if (long > s.most) {
      x *= s.most / long;
      z *= s.most / long;
    }
    const swing = protraction(c) * s.moving * (1 - s.air);
    const raised = lift(c) * s.height * s.moving * (1 - s.air);
    foot.set(rest.x + x * swing, rest.y - s.risen, rest.z + z * swing);
    if (grip === null) foot.y += raised;
    else grip.take(i, foot, raised, rise, toes);
    if (s.air > 0) {
      // Flying, they hang half folded and trail. Falling, they are held out wide and high,
      // as real ants do, and come down to meet the ground just before it arrives.
      const { root, upper, lower } = leg.plan;
      const out = Math.hypot(rest.x - root.x, rest.z - root.z);
      const long = (upper.length() + lower.length()) * STRETCH;
      const wide = s.spread * (1 - s.ready), down = s.spread * s.ready, tucked = 1 - s.spread;
      const tall = root.y - rest.y;
      let x = tucked * (root.x + (rest.x - root.x) * 0.62) + wide * (root.x + ((rest.x - root.x) / out) * long * Math.cos(RAISED)) + down * rest.x;
      let y = tucked * root.y * 0.42 + wide * (root.y + long * Math.sin(RAISED)) + down * (rest.y - tall * 0.22);
      let z = tucked * (rest.z * 0.75 - s.most * 1.1) + wide * (root.z + ((rest.z - root.z) / out) * long * Math.cos(RAISED)) + down * (rest.z + s.most * 0.25);
      if (s.kick > 0) {
        // Each by itself, no two at one time: in to her body, down, and out again.
        const turn = (s.strokes * (1 + 0.13 * i) + 0.37 * i) * Math.PI * 2, by = s.kick * long * ROWS, inward = 0.5 - 0.5 * Math.cos(turn);
        x -= ((rest.x - root.x) / out) * by * inward;
        y -= by * (0.9 * inward + 0.35 * Math.sin(turn));
        z += by * 0.8 * Math.sin(turn);
      }
      foot.x += (x - foot.x) * s.air;
      foot.y += (y - foot.y) * s.air;
      foot.z += (z - foot.z) * s.air;
    }
    placeFoot(leg, foot, grip === null ? null : toes);
  }
}
