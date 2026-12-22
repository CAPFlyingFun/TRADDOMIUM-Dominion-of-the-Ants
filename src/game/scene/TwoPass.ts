/**
 * AN ANT'S EYE AND A MOUNTAIN IN ONE PICTURE.
 *
 * The nearest thing on screen is a millimetre away and the farthest is fifty
 * kilometres. One depth buffer can't tell those apart, so the frame is drawn
 * twice from the same eye: everything past SPLIT first, then the depth is
 * wiped and everything nearer is drawn on top. Things that lie across the split
 * are drawn in both, each pass keeping only its own side.
 */
import * as THREE from 'three';

/** cm. The near picture reaches 60 m; the far one starts a little sooner so no gap shows. */
export const SPLIT = 6000;
const OVERLAP = 0.97;
export const FAR_CLIP = 6_000_000;
export const NEAREST = 0.04;

export class TwoPass {
  readonly near = new THREE.PerspectiveCamera(60, 1, NEAREST, SPLIT);
  readonly far = new THREE.PerspectiveCamera(60, 1, SPLIT * OVERLAP, FAR_CLIP);

  constructor(private readonly gl: THREE.WebGLRenderer) {
    gl.autoClear = false;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.shadowMap.autoUpdate = false;
  }

  resize(width: number, height: number): void {
    for (const c of [this.near, this.far]) {
      c.aspect = width / Math.max(1, height);
      c.updateProjectionMatrix();
    }
  }

  setFov(fov: number): void {
    if (this.near.fov === fov) return;
    for (const c of [this.near, this.far]) {
      c.fov = fov;
      c.updateProjectionMatrix();
    }
  }

  /** The near camera is the one the game moves; the far one copies it. */
  sync(): void {
    this.far.position.copy(this.near.position);
    this.far.quaternion.copy(this.near.quaternion);
    this.near.updateMatrixWorld();
    this.far.updateMatrixWorld();
  }

  render(scene: THREE.Scene, background: THREE.Color): void {
    this.sync();
    this.gl.setClearColor(background, 1);
    this.gl.clear();
    // One shadow map serves both passes.
    this.gl.shadowMap.needsUpdate = true;
    this.gl.render(scene, this.far);
    this.gl.clearDepth();
    this.gl.render(scene, this.near);
  }
}
