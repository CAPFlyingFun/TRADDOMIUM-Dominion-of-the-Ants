/**
 * AN ANT'S EYE AND A MOUNTAIN IN ONE PICTURE.
 *
 * The nearest thing on screen is a millimetre away and the farthest is fifty
 * kilometres. One depth buffer can't tell those apart, so the frame is drawn
 * twice from the same eye: everything past SPLIT first, then the depth is
 * wiped and everything nearer is drawn on top. Things that lie across the split
 * are drawn in both, each pass keeping only its own side. Small things that never
 * reach that far are drawn once.
 *
 * The shadow maps come before either. A phone draws a picture in small tiles, and
 * each time it leaves one half done for a shadow map and comes back, all of it goes
 * out to memory and in again.
 */
import * as THREE from 'three';
import { TriangleCount } from './triangles';

/** cm. The near picture reaches 60 m; the far one starts a hair sooner so no gap shows. */
export const SPLIT = 6000;
// Only a sliver: whatever is see-through, like the sea, is blended twice inside it.
const OVERLAP = 0.999;
export const FAR_CLIP = 6_000_000;
/** The nearest thing drawn, cm: from behind her a millimetre, Joshua's number. Out of her own eyes less, or what she stands on and walks into would be cut open: they are a millimetre and a half off the ground. */
export const NEAREST = Object.freeze({ behind: 0.1, eyes: 0.04 });

/**
 * The far picture shows only what is marked for it with `reachesFar`. Anything
 * unmarked is taken to end inside 60 m and is drawn once, not twice: every
 * pebble, blade and ant.
 */
const FAR_LAYER = 2;

/** Mark a thing, and everything under it, as visible past 60 m. Lights always are, or the two pictures would be lit differently. */
export function reachesFar(root: THREE.Object3D, reaches: (o: THREE.Object3D) => boolean = () => true): void {
  root.traverse((o) => {
    const light = (o as THREE.Light).isLight;
    if (light || reaches(o)) o.layers.enable(FAR_LAYER);
  });
}

/** Leave a thing out of one of the two pictures, or put it back. */
export function show(o: THREE.Object3D, near: boolean, far: boolean): void {
  if (near) o.layers.enable(0);
  else o.layers.disable(0);
  if (far) o.layers.enable(FAR_LAYER);
  else o.layers.disable(FAR_LAYER);
}

export class TwoPass {
  readonly near = new THREE.PerspectiveCamera(60, 1, NEAREST.behind, SPLIT);
  private nearest: number = NEAREST.behind;
  readonly far = new THREE.PerspectiveCamera(60, 1, SPLIT * OVERLAP, FAR_CLIP);

  /** Whether the shadow maps are drawn anew. Off only while it is measured what that takes. */
  shades = true;
  /** What the last picture took. */
  readonly triangles: TriangleCount;

  constructor(private readonly gl: THREE.WebGLRenderer) {
    this.triangles = TriangleCount.of(gl);
    // No shadow reaches past the near picture, so what throws one is what that one shows.
    this.triangles.shadesFor = this.near;
    gl.autoClear = false;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.shadowMap.autoUpdate = false;
    this.far.layers.set(FAR_LAYER);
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

  /** `partOf`: count its triangles by what they belong to as well (`triangles.parts`). */
  render(scene: THREE.Scene, background: THREE.Color, partOf: ((o: THREE.Object3D) => string) | null = null): void {
    this.sync();
    this.triangles.begin(partOf);
    this.gl.setClearColor(background, 1);
    // three draws the shadow maps, then wipes the screen, then draws on it.
    this.gl.shadowMap.needsUpdate = this.shades;
    this.gl.autoClear = true;
    this.gl.render(scene, this.far);
    this.gl.autoClear = false;
    this.gl.clearDepth();
    this.gl.render(scene, this.near);
    this.triangles.end();
  }

  /** Whether she is seen from behind or sees for herself. */
  lookOut(ofHerEyes: boolean): void {
    const nearest = ofHerEyes ? NEAREST.eyes : NEAREST.behind;
    if (nearest === this.nearest) return;
    this.nearest = this.near.near = nearest;
    this.near.updateProjectionMatrix();
  }
}
