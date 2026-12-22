/**
 * THE BLUR OF BEATING WINGS. A real wingbeat is faster than the screen, so at
 * any moment the eye sees a pale fan where the wing has been. One faint fan on
 * each side stands for it, and every flyer shares the same one.
 */
import * as THREE from 'three';
import { WING_SPREAD_YAW } from '../../engine/fauna/wings';
import type { AntModel } from './antModel';

/** How far up and down the fan reaches, rad, and in how many leaves. */
const SWEEP = 0.62;
const LEAVES = 11;
/** The wings are held with the front edge high, rad. */
const PITCH = 0.85;
const LEFT = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

const shared = new WeakMap<AntModel, THREE.BufferGeometry>();
let material: THREE.MeshLambertMaterial | null = null;

/** Wing-shaped leaves fanned about the wing's root, brighter toward the middle of the stroke. */
function fan(model: AntModel): THREE.BufferGeometry {
  const at: number[] = [], shade: number[] = [], faces: number[] = [];
  const root = new THREE.Vector3(), tip = new THREE.Vector3(), p = new THREE.Vector3(), about = new THREE.Vector3();
  for (const wing of model.wings) {
    if (wing.rank !== 0) continue;
    root.setFromMatrixPosition(model.root.getObjectByName(wing.bone)!.matrixWorld);
    tip.setFromMatrixPosition(model.root.getObjectByName(wing.tip)!.matrixWorld);
    const long = tip.distanceTo(root) * 1.2, wide = long * 0.36;
    for (let l = 0; l < LEAVES; l++) {
      const swing = ((l / (LEAVES - 1)) * 2 - 1) * SWEEP + 0.12;
      const first = at.length / 3;
      const steps = 8;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        // A rounded blade: narrow at the root, widest past the middle.
        const chord = wide * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.92) ** 0.8);
        for (const edge of [0.45, -0.55]) {
          p.set(wing.side * t * long, 0, edge * chord - 0.05 * long);
          about.set(0, 0, 1);
          // Swept back as the wings themselves are.
          p.applyAxisAngle(LEFT, -PITCH).applyAxisAngle(UP, wing.side * (Math.PI / 2 - WING_SPREAD_YAW)).applyAxisAngle(about, wing.side * swing).add(root);
          at.push(p.x, p.y, p.z);
          const pale = (1 - 0.6 * Math.abs(swing - 0.12) / SWEEP) * Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.03));
          shade.push(1, 1, 1, Math.max(0, pale));
        }
        if (i > 0) {
          const k = first + i * 2;
          // Wound the same way round on both sides, so both take the light from above.
          if (wing.side < 0) faces.push(k - 2, k - 1, k, k, k - 1, k + 1);
          else faces.push(k - 2, k, k - 1, k, k + 1, k - 1);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(shade, 4));
  // All facing up, so the whole fan takes one light and shows no edges.
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(at.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setIndex(faces);
  geometry.computeBoundingSphere();
  return geometry;
}

export class WingBlur {
  readonly group: THREE.Mesh;

  constructor(model: AntModel) {
    let geometry = shared.get(model);
    if (geometry === undefined) {
      geometry = fan(model);
      shared.set(model, geometry);
    }
    // Lit like everything else, or it would glow at night.
    material ??= new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.065, depthWrite: false, side: THREE.DoubleSide });
    this.group = new THREE.Mesh(geometry, material);
    this.group.visible = false;
  }

  /** 0 folded .. 1 flying. */
  set(air: number): void {
    this.group.visible = air > 0.6;
  }
}
