/**
 * HER SMALL ONE, for the maps: the same ant, only that her legs go at a pace of their own (Joshua, 2026-12-28: "looks funny and like it's
 * trying to run on ice").
 *
 * On a map she is drawn a hundred times as big as she is there, and the ground goes by under her that much too slowly for her legs. So
 * they take only a share of her strides, and her wings of their beats; how big a share is the map's to say. It is still counted in the strides she takes:
 * who walks slower steps slower here too, and who stands, stands.
 *
 * Her shapes, skins and pictures are the ones she has in the game. Only the joints are its own, sixty small numbers or so, and they are set
 * when a picture is taken and not in every frame. No foot of it looks for the ground: from above nobody sees that.
 */
import * as THREE from 'three';
import { poseAntennae, type RigMotion } from '../../engine/fauna/motion';
import { bonesOf } from '../../engine/fauna/rig';
import { poseWings } from '../../engine/fauna/wings';
import { stepLegs, type Stride } from './antLegs';
import { copyAnt, isSkinned, type AntModel, type AntRig } from './antModel';

/** What there is to know of how she moves just now. */
export interface HerMoves {
  readonly model: AntModel;
  readonly rig: AntRig;
  readonly motion: Readonly<RigMotion>;
  readonly stride: Readonly<Stride>;
  readonly phase: number;
  /** How far she has let herself down to lie, model units, and how often her wings beat, a second. */
  readonly settled: number;
  readonly wingbeat: number;
}

export class SmallAnt {
  /** Stands where she stands: whoever draws it says where that is. */
  readonly group = new THREE.Group();
  readonly rig: AntRig;
  /** Strides taken and time beaten so far, by its own count, and hers when it was last asked. */
  private strides = 0;
  private beaten = 0;
  private was: { readonly strides: number; readonly alive: number } | null = null;
  private readonly hers: readonly THREE.Bone[];
  private readonly own: readonly THREE.Bone[];

  constructor(readonly of: AntRig, model: AntModel) {
    this.rig = copyAnt(model);
    this.group.add(this.rig.root);
    this.hers = bonesOf(of.root);
    this.own = bonesOf(this.rig.root);
  }

  /** As she is this moment, with this share of the strides and wingbeats since it was last asked. */
  pose({ model, motion, stride, phase, settled, wingbeat }: HerMoves, share: number): void {
    const { rig, was, hers, own } = this;
    if (was !== null) {
      this.strides += Math.max(0, motion.strides - was.strides) * share;
      this.beaten += Math.max(0, motion.alive - was.alive) * share;
    }
    this.was = { strides: motion.strides, alive: motion.alive };
    // Her head, jaws and abdomen are as hers are.
    own.forEach((bone, i) => bone.quaternion.copy(hers[i].quaternion));
    rig.root.position.y = model.drop - settled;
    stepLegs(rig.legs, { ...stride, cycle: this.strides + phase, risen: -settled });
    poseAntennae(rig.antennae, { ...motion, strides: this.strides }, phase);
    poseWings(rig.wings, { ...motion, alive: this.beaten }, phase, wingbeat);
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const mesh of this.rig.meshes) if (isSkinned(mesh)) mesh.skeleton.dispose();
  }
}
