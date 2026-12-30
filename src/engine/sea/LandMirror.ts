/**
 * THE LAND AS THE SEA MIRRORS IT: one small picture, drawn from the eye's twin
 * under the water (`mirrorEye.ts`) before the picture of the world is begun.
 * The water looks it up for every dot, bent by its ripples (`waterLook.ts`).
 *
 * WHAT A PHONE CAN PAY decides the rest. It is a few hundred dots wide whatever
 * the screen has, since water never shows anything sharply. It shows only what
 * its owner marks for it, the large things, and neither the sea nor the sky:
 * where it shows nothing it is see-through, and the water takes the sky from
 * its own flat picture (`sky/SkyMirror.ts`). And it is not drawn at all when
 * no sea is in sight (`mirrorDrawn`).
 *
 * ONE LEVEL. It is the mirror of water that lies at one height, the sea's. A
 * pond up a hill would need a picture of its own.
 */
import * as THREE from 'three';
import { cutAtLevel, mirroredWay, mirrorSize, twinOf } from './mirrorEye';

export interface LandMirrorOptions {
  /** The layer of what is mirrored. */
  readonly layer: number;
  /** How wide the picture is at the most, dots. */
  readonly wide: number;
  /** The twin is never nearer under the water than this, world units (`twinOf`). */
  readonly least: number;
  /** How much more it sees to every side than the eye, as a share: what a wave bends in from beyond the picture's edge has to be there. */
  readonly room: number;
}

const HALF = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const way = new THREE.Vector3(), up = new THREE.Vector3(), plane = new THREE.Plane(), clear = new THREE.Color();
const LEVEL = new THREE.Vector3(0, 1, 0), EMPTY = new THREE.Scene();

export class LandMirror {
  /** The picture, see-through where it shows only sky, and what takes a point of the frame the world is drawn in to its place in it. Slots for a shader. */
  readonly picture: { value: THREE.Texture };
  readonly place = { value: new THREE.Matrix4() };
  readonly twin = new THREE.PerspectiveCamera();
  /** How often it was drawn. */
  drawn = 0;

  private readonly target: THREE.WebGLRenderTarget;

  constructor(private readonly options: LandMirrorOptions) {
    this.target = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: true, stencilBuffer: false, colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.target.texture.name = 'land-mirror';
    // It is read soft (`soft` in `waterLook.ts`), from its halved copies: that is what smooths the steps a small picture has along a ridge.
    // DRAWN BY THE SHADERS THE SCREEN'S PICTURE HAS. three builds a shader anew for a picture that is not the screen's,
    // because it leaves the colours of such a one as it reckons with them and writes the screen's the way a screen
    // shows them. Here that would be a second shader for the island, for every plant and for the nest, and a phone
    // stands still for seconds while it builds them (`World.getReady`). A picture for a headset is the one kind three
    // draws with the screen's shaders, and that is all the mark below says. So the colours in this picture are the
    // screen's, kept as plain numbers (`RGBA8`: a picture marked as the screen's colours would have the chip turn them
    // once more), and the water turns them back as it reads them (`waterLook.ts`).
    this.target.texture.internalFormat = 'RGBA8';
    (this.target as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
    this.picture = { value: this.target.texture };
    this.twin.layers.set(options.layer);
  }

  get size(): { readonly width: number; readonly height: number } {
    return this.target;
  }

  /**
   * Stand the twin under `eye`, for water at the height `level` of the frame the world is drawn in. Apart from `draw`,
   * so that whoever cuts lists down to what is in sight can ask the twin before the picture is taken.
   */
  aim(eye: THREE.PerspectiveCamera, level: number): void {
    const { twin, options: { least, room } } = this, { x, y, z } = eye.position;
    twin.position.fromArray(twinOf([x, y, z], level, least));
    twin.updateMatrixWorld(true);
    eye.getWorldDirection(way);
    up.set(0, 1, 0).applyQuaternion(eye.quaternion);
    twin.up.fromArray(mirroredWay([up.x, up.y, up.z]));
    twin.lookAt(way.fromArray(mirroredWay([way.x, way.y, way.z])).add(twin.position));
    twin.updateMatrixWorld(true);
    twin.fov = (Math.atan(Math.tan((eye.fov * Math.PI) / 360) * (1 + room)) * 360) / Math.PI;
    twin.aspect = eye.aspect;
    twin.near = eye.near;
    twin.far = eye.far;
    twin.updateProjectionMatrix();
    // Before the cut, so that the picture begins at the water's level: the place of a point is the same with it or without.
    this.place.value.copy(HALF).multiply(twin.projectionMatrix).multiply(twin.matrixWorldInverse);
    plane.setFromNormalAndCoplanarPoint(LEVEL, way.set(0, level, 0)).applyMatrix4(twin.matrixWorldInverse);
    cutAtLevel(twin.projectionMatrix.elements, [plane.normal.x, plane.normal.y, plane.normal.z, plane.constant]);
    twin.projectionMatrixInverse.copy(twin.projectionMatrix).invert();
  }

  /** Draw it, after `aim`. `width` and `height` are the screen's dots, for its shape. Whatever of the scene is `left out` isn't in it. */
  draw(gl: THREE.WebGLRenderer, scene: THREE.Scene, width: number, height: number, leftOut: readonly THREE.Object3D[]): void {
    const { target, twin } = this, [w, h] = scene === EMPTY ? [width, height] : mirrorSize(width, height, this.options.wide);
    if (target.width !== w || target.height !== h) target.setSize(w, h);
    const shown = leftOut.map((o) => o.visible);
    for (const o of leftOut) o.visible = false;
    const was = gl.getRenderTarget(), clears = gl.autoClear, alpha = gl.getClearAlpha();
    gl.getClearColor(clear);
    gl.setRenderTarget(target);
    // See-through wherever nothing is drawn.
    gl.setClearColor(0x000000, 0);
    gl.autoClear = true;
    gl.render(scene, twin);
    gl.setRenderTarget(was);
    gl.setClearColor(clear, alpha);
    gl.autoClear = clears;
    leftOut.forEach((o, i) => { o.visible = shown[i]; });
    this.drawn += 1;
  }

  /** Nothing in it: the water shows the sky alone, as if no land were in sight. For whoever measures what drawing it takes. */
  blank(gl: THREE.WebGLRenderer): void {
    this.draw(gl, EMPTY, this.target.width, this.target.height, []);
    this.drawn -= 1;
  }

  dispose(): void {
    this.target.dispose();
  }
}
