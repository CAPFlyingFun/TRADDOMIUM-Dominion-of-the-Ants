/**
 * THE ANT MODELS, loaded and measured once each and shared by every ant.
 *
 * The files have bones but no names for them and no animations. The engine
 * finds legs, wings, feelers, jaws, head and abdomen by where they sit
 * (`fauna/rig.ts`); this puts that together for an ant and hands out copies
 * that share the shape, the skin and the pictures, each with bones of its own.
 */
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { insectModel } from '../../engine/fauna/insects';
import type { BoundAntenna, BoundJaw, BoundJoint } from '../../engine/fauna/motion';
import {
  bonesOf, dressRig, findAntennae, findLegs, findMandibles, findTrunk, findWings, MEDIAN_BAND, type AntennaSpec, type JawSpec,
  type JointSpec, type WingSpec,
} from '../../engine/fauna/rig';
import type { BoundWing } from '../../engine/fauna/wings';
import { bindLegs, planLeg, type Leg, type LegPlan } from './antLegs';
import { ANT_LOOKS, type AntLookId } from './kinds';
import { nearSunLoop, SKY_SHARE } from '../ground/NearShadow';
import { lightInNest } from '../nest/nestLight';
import { CAVE, INSECT_DETAIL, WET } from '../settings';
import { shinesAsSkin } from '../ground/shine';

export interface AntModel {
  readonly root: THREE.Object3D;
  /** Jaws to tail, model units: what `lengthMm` in kinds.ts is about. Legs, feelers and wings stick out past it. */
  readonly length: number;
  /** How far the lowest foot is below the model's origin. */
  readonly drop: number;
  readonly legs: readonly LegPlan[];
  readonly wings: readonly WingSpec[];
  readonly antennae: readonly AntennaSpec[];
  readonly jaws: readonly JawSpec[];
  readonly head: JointSpec | null;
  readonly gaster: JointSpec | null;
  readonly mouth: Mouth;
}

/** Where she takes hold of things, model units, as the model stands in its file. */
export interface Mouth {
  /** Between the tips of her jaws, and the joint her head turns on. */
  readonly at: THREE.Vector3;
  readonly neck: THREE.Vector3;
  /** From the head bone's own frame to one that stands at `at`, straight like the model. */
  readonly inHead: THREE.Matrix4;
  /** Each jaw, −X first: from where it turns to its tip, what it turns about, and how far its tip is to the side of the middle. */
  readonly jaws: readonly { readonly arm: THREE.Vector3; readonly hinge: THREE.Vector3; readonly side: number; readonly off: number }[];
}

/** One ant's own bones. */
export interface AntRig {
  readonly root: THREE.Object3D;
  readonly meshes: readonly THREE.Mesh[];
  readonly legs: readonly Leg[];
  readonly wings: readonly BoundWing[];
  readonly antennae: readonly BoundAntenna[];
  readonly jaws: readonly BoundJaw[];
  readonly head: BoundJoint | null;
  readonly gaster: BoundJoint | null;
}

const isMesh = (o: THREE.Object3D): o is THREE.Mesh => (o as THREE.Mesh).isMesh === true;
export const isSkinned = (o: THREE.Object3D): o is THREE.SkinnedMesh => (o as THREE.SkinnedMesh).isSkinnedMesh === true;

/** The pictures on the models are painted for brighter lights than the island's. */
const SKIN_GAIN = 1.5;

/** Every so many points of the skin is plenty for measuring, and a quarter of the wait. */
const SAMPLE = 4;

interface Skin {
  /** Position in the model, and the bone it follows most, one after another. */
  readonly points: Float32Array;
  readonly bones: readonly (THREE.Bone | null)[];
}

/** Where the skin really is. The files store it squeezed, so only the bones know: reading the raw points would be wrong. */
function sampleSkin(root: THREE.Object3D): Skin {
  const points: number[] = [], bones: (THREE.Bone | null)[] = [];
  const p = new THREE.Vector3();
  root.traverse((o) => {
    if (!isMesh(o)) return;
    const { position, skinIndex, skinWeight } = o.geometry.attributes;
    for (let i = 0; i < position.count; i += SAMPLE) {
      o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld);
      points.push(p.x, p.y, p.z);
      let bone: THREE.Bone | null = null, weight = -1;
      if (isSkinned(o)) {
        for (let k = 0; k < 4; k++) {
          const w = skinWeight.getComponent(i, k);
          if (w > weight) {
            weight = w;
            bone = o.skeleton.bones[skinIndex.getComponent(i, k)];
          }
        }
      }
      bones.push(bone);
    }
  });
  return { points: new Float32Array(points), bones };
}

/** Jaws to tail: the skin that follows neither a leg, a wing nor a feeler. */
function bodySpan(root: THREE.Object3D, skin: Skin, limbs: readonly string[]): number {
  const out = new Set<THREE.Object3D | null>();
  for (const name of limbs) root.getObjectByName(name)?.traverse((o) => out.add(o));
  let lo = Infinity, hi = -Infinity;
  skin.bones.forEach((bone, i) => {
    if (out.has(bone)) return;
    lo = Math.min(lo, skin.points[i * 3 + 2]);
    hi = Math.max(hi, skin.points[i * 3 + 2]);
  });
  return hi > lo ? hi - lo : 1;
}

/** Her mouth, from the skin that follows each jaw. An ant without jaws has it at the front of her head. */
function findMouth(root: THREE.Object3D, skin: Skin, jaws: readonly JawSpec[], head: JointSpec | null, box: THREE.Box3): Mouth {
  const placeOf = (name: string): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(root.getObjectByName(name)!.matrixWorld);
  const tips = jaws.map((jaw) => {
    const own = new Set<THREE.Object3D | null>(), tip = new THREE.Vector3(0, 0, -Infinity);
    root.getObjectByName(jaw.bone)?.traverse((o) => own.add(o));
    skin.bones.forEach((bone, i) => {
      if (own.has(bone) && skin.points[i * 3 + 2] > tip.z) tip.fromArray(skin.points, i * 3);
    });
    return Number.isFinite(tip.z) ? tip : placeOf(jaw.tip);
  });
  const at = tips.length === 2 ? tips[0].clone().add(tips[1]).multiplyScalar(0.5) : new THREE.Vector3(0, box.max.y * 0.4, box.max.z);
  const bone = head === null ? null : root.getObjectByName(head.bone) ?? null;
  const inHead = new THREE.Matrix4().makeTranslation(at);
  if (bone !== null) inHead.premultiply(new THREE.Matrix4().copy(bone.matrixWorld).invert());
  return {
    at, neck: head === null ? at.clone() : placeOf(head.bone), inHead,
    jaws: jaws.map((jaw, i) => {
      const joint = placeOf(jaw.bone), arm = tips[i].clone().sub(joint), up = new THREE.Vector3(0, 1, 0);
      const way = placeOf(jaw.tip).sub(joint).normalize();
      return { arm, hinge: up.addScaledVector(way, -way.y).normalize(), side: jaw.side, off: (tips[i].x - at.x) * jaw.side };
    }),
  };
}

/**
 * Skin that takes the sun, the shade and the light thrown up by the ground exactly as the ground itself does. `shell`: it is an insect's, hard and
 * smooth, and with "Wet and shiny" a little smoother than its model says and with the sky on it (`ground/shine.ts`). Its colours stay as they are.
 */
export function lightLikeGround(material: THREE.Material, shell = false): void {
  material.customProgramCacheKey = () => (shell ? 'dominion:ant:4:shell' : 'dominion:ant:2');
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= ${SKIN_GAIN.toFixed(2)};`)
      .replace('#include <lights_fragment_begin>', nearSunLoop('1.0'))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${SKY_SHARE}`);
    // Dark red on brown earth: in there she needs more of it than the walls do.
    lightInNest(shader, CAVE.ants);
    if (shell) shinesAsSkin(shader, WET.rough.shell);
  };
}

/** The same for an insect's shell. */
export const shellLight = (material: THREE.Material): void => lightLikeGround(material, true);

/** The view copies a model's skins for every insect, and a copy forgets how it is lit. These remember. */
const lit = new WeakSet<THREE.Material>();

/** A model of an animal the engine draws (`FaunaView`), lit like the ground, and every copy of its skins too. */
export function litLikeGround(model: THREE.Object3D): THREE.Object3D {
  model.traverse((o) => {
    const { material } = o as THREE.Mesh;
    if (material === undefined) return;
    for (const m of Array.isArray(material) ? material : [material]) {
      if (lit.has(m)) continue;
      lit.add(m);
      const plain = m.clone.bind(m);
      m.clone = () => {
        const copy = plain();
        shellLight(copy);
        return copy;
      };
    }
  });
  return model;
}

/** Measure a freshly loaded model and get it ready to be shared. */
export function measureAnt(root: THREE.Object3D): AntModel {
  root.updateMatrixWorld(true);
  dressRig(root);
  root.traverse((o) => {
    if (!isMesh(o)) return;
    // three skins with four bones a point; the files carry up to twelve. The rest is only memory.
    for (const name of Object.keys(o.geometry.attributes)) if (/^(joints|weights)_\d/.test(name)) o.geometry.deleteAttribute(name);
    for (const material of Array.isArray(o.material) ? o.material : [o.material]) shellLight(material);
    o.receiveShadow = true;
  });
  const bones = bonesOf(root);
  const skin = sampleSkin(root);
  const box = new THREE.Box3().setFromArray(skin.points);
  // The soldier's abdomen hangs as low as her feet and would be taken for a leg. Legs end out to the side.
  const wide = (box.max.x - box.min.x) * MEDIAN_BAND;
  const beside = bones.filter((b) => b.children.some((c) => (c as THREE.Bone).isBone) || Math.abs(new THREE.Vector3().setFromMatrixPosition(b.matrixWorld).x) > wide);
  const found = findLegs(root, beside);
  const wings = findWings(root, bones, found);
  const antennae = findAntennae(root, bones, found);
  const jaws = findMandibles(root, bones, found, antennae);
  const { head, gaster } = findTrunk(root, bones, found);
  const legs = found.map((spec) => planLeg(root, spec)).filter((p): p is LegPlan => p !== null);
  const span = bodySpan(root, skin, [...found.map((l) => l.coxa), ...wings.map((w) => w.bone), ...antennae.map((a) => a.bone)]);
  // Culling uses this. Round the origin and generous, so wings and stretched legs stay inside it.
  const size = box.getSize(new THREE.Vector3());
  const ball = new THREE.Sphere(new THREE.Vector3(0, size.y * 0.4, 0), Math.max(size.x, size.z) * 0.62);
  root.traverse((o) => {
    if (!isMesh(o)) return;
    o.frustumCulled = true;
    if (isSkinned(o)) o.boundingSphere = ball.clone();
  });
  return { root, length: span, drop: -box.min.y, legs, wings, antennae, jaws, head, gaster, mouth: findMouth(root, skin, jaws, head, box) };
}

/** A copy with its own bones. Shape, skin and pictures stay shared. */
export function copyAnt(model: AntModel): AntRig {
  const root = cloneSkinned(model.root);
  const bones = new Map(bonesOf(root).map((b) => [b.name, b]));
  const bind = <S extends { readonly bone: string }>(specs: readonly S[]): { bone: THREE.Bone; spec: S }[] => specs.map((spec) => ({ bone: bones.get(spec.bone)!, spec }));
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (isMesh(o)) meshes.push(o);
  });
  return {
    root, meshes, legs: bindLegs(root, model.legs), wings: bind(model.wings), antennae: bind(model.antennae),
    jaws: bind(model.jaws).map((j) => ({ ...j, angle: 0 })),
    head: model.head === null ? null : bind([model.head])[0],
    gaster: model.gaster === null ? null : bind([model.gaster])[0],
  };
}

const loaded = new Map<AntLookId, Promise<AntModel>>();

const standIn = (): THREE.Object3D => new THREE.Mesh(
  new THREE.CapsuleGeometry(0.2, 0.6).rotateX(Math.PI / 2).translate(0, 0.2, 0),
  new THREE.MeshLambertMaterial({ color: 0x8a3b1c }),
);

/** The shared model of one kind. Kept for as long as the page is open. */
export function antModel(kind: AntLookId): Promise<AntModel> {
  let model = loaded.get(kind);
  if (model === undefined) {
    model = insectModel(ANT_LOOKS[kind].model, standIn, INSECT_DETAIL).then((root) => {
      // A stand-in means the download failed: the next ant tries again.
      if (root.userData.isPlaceholder === true) loaded.delete(kind);
      return measureAnt(root);
    });
    loaded.set(kind, model);
  }
  return model;
}
