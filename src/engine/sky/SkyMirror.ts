/**
 * THE PICTURE OF THE SKY THAT WATER MIRRORS (`flatSky.ts` says how it is laid
 * out). Whoever owns the sky hands in a material that paints it by `vUv`, from
 * the same numbers the dome is painted with, so the two can't come apart: the
 * same blue, the same clouds where they are, the sun where it stands.
 *
 * It is small, 256 dots a side, and it is drawn before the picture of the
 * world is begun, never in the middle of it: a phone draws in tiles, and
 * leaving a picture half done for another sends all of it out to memory and
 * back (`game/scene/TwoPass.ts`).
 */
import * as THREE from 'three';
import { FLAT_SKY_SIZE } from './flatSky';

/** What a material that paints the sky flat needs for its corners: `vUv` is the place in the picture. */
export const FLAT_SKY_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

export class SkyMirror {
  /** A slot for a shader: the picture, in three's working colours when it is read. */
  readonly picture: { value: THREE.Texture };
  /** How often it was painted, for a test and for whoever counts. */
  painted = 0;

  private readonly target: THREE.WebGLRenderTarget;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly sheet: THREE.Mesh;

  constructor(material: THREE.ShaderMaterial, size = FLAT_SKY_SIZE) {
    // Eight bits a colour are enough for a sky when they are kept the way a screen keeps them: the dark end has most of the steps.
    this.target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, stencilBuffer: false, colorSpace: THREE.SRGBColorSpace, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.target.texture.name = 'sky-mirror';
    this.picture = { value: this.target.texture };
    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    this.sheet.frustumCulled = false;
    this.scene.add(this.sheet);
    this.scene.matrixWorldAutoUpdate = false;
  }

  /** Paint it. Whatever the renderer was drawing into, it draws into again after. */
  draw(gl: THREE.WebGLRenderer): void {
    const was = gl.getRenderTarget(), clears = gl.autoClear;
    gl.autoClear = false;
    gl.setRenderTarget(this.target);
    gl.render(this.scene, this.camera);
    gl.setRenderTarget(was);
    gl.autoClear = clears;
    this.painted += 1;
  }

  dispose(): void {
    this.target.dispose();
    this.sheet.geometry.dispose();
  }
}
