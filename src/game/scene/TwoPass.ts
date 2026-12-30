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
 * What is told apart in the near picture goes by the distance squared over the
 * nearest thing drawn: from a millimetre on, 20 cm at 60 m. That is where it
 * ended once, and a shore seen from the air was sand and water by turns, torn,
 * and torn another way with every step of the camera (Joshua, 2026-12-24: "the
 * shoreline with the jagged edges and it also changing"). At 12 m it is less
 * than one, and from there on the far picture tells a tenth of a millimetre
 * apart for another hundred metres.
 *
 * The shadow maps come before either. A phone draws a picture in small tiles, and
 * each time it leaves one half done for a shadow map and comes back, all of it goes
 * out to memory and in again.
 */
import * as THREE from 'three';
import { TriangleCount } from './triangles';

/** cm. The near picture ends here. */
export const SPLIT = 1200;
export const FAR_CLIP = 6_000_000;
/** The nearest thing drawn, cm: from behind her a millimetre, Joshua's number. Out of her own eyes less, or what she stands on and walks into would be cut open: they are a millimetre and a half off the ground. */
export const NEAREST = Object.freeze({ behind: 0.1, eyes: 0.04 });
/**
 * How much sooner the far picture begins than the near one ends, cm: a good deal more than the near one can be mistaken in
 * there. When it wasn't, there was at times a strip with no sea on it, right across the picture (Joshua, 2026-12-24). What
 * is solid may be drawn twice in there. The sea is see-through, so it is told where to change over (`seam`).
 */
export const LAP = Object.freeze({ behind: 10, eyes: 25 });
/** A dot reaches so far over level sea at the split, cm times cm of the eye's height, at the least sharpness there is; and the most it is given. */
const DOT = 2000;
const DOT_MOST = 300;
/** Where the sea goes over from the near picture to the far one and where the far one itself begins, cm ahead of an eye so high over the sea. Pure. */
export function lap(ofHerEyes: boolean, height: number): { readonly changes: number; readonly begins: number } {
  const dot = Math.min(DOT_MOST, DOT / Math.max(1, Math.abs(height)));
  const changes = SPLIT - (ofHerEyes ? LAP.eyes : LAP.behind) - dot;
  return { changes, begins: changes - dot };
}

/**
 * The far picture shows only what is marked for it with `reachesFar`. Anything
 * unmarked is taken to end inside the split and is drawn once, not twice: every
 * pebble, blade and ant.
 */
export const FAR_LAYER = 2;

/** Mark a thing, and everything under it, as visible past the split. Lights always are, or the two pictures would be lit differently. */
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
  readonly far = new THREE.PerspectiveCamera(60, 1, lap(false, 0).begins, FAR_CLIP);

  /** Whether the shadow maps are drawn anew. Off only while it is measured what that takes. */
  shades = true;
  /** What the last picture took. */
  readonly triangles: TriangleCount;

  /** `seam`: kept at how far ahead of the eye the sea goes from the near picture to the far one, and at where the near one ends, cm. */
  constructor(private readonly gl: THREE.WebGLRenderer, private readonly seam = new THREE.Vector2()) {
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
    const { changes, begins } = lap(this.nearest === NEAREST.eyes, this.near.position.y);
    this.seam.set(changes, SPLIT);
    if (begins !== this.far.near) {
      this.far.near = begins;
      this.far.updateProjectionMatrix();
    }
    this.near.updateMatrixWorld();
    this.far.updateMatrixWorld();
  }

  /**
   * `partOf`: count its triangles by what they belong to as well (`triangles.parts`). `first`: pictures that this one is
   * made with, such as what the sea mirrors. They are drawn before it is begun, for the same reason as the shadow maps,
   * and their triangles count with its own.
   */
  render(scene: THREE.Scene, background: THREE.Color, partOf: ((o: THREE.Object3D) => string) | null = null, first: (() => void) | null = null): void {
    this.sync();
    this.triangles.begin(partOf);
    this.gl.setClearColor(background, 1);
    // three draws the shadow maps, then wipes the screen, then draws on it.
    this.gl.shadowMap.needsUpdate = this.shades;
    first?.();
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
