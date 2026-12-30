/**
 * THE SKY, SMALL AND BLURRED, ALL ROUND: what a wet pebble, a drop of dew and an ant's shell show of it (`ground/shine.ts`).
 * It is the drawn sky itself (`drawnSky.ts`), painted onto the six faces of a cube `WET.side` dots wide, with its smaller
 * copies for whatever is too dull to be a mirror. The sun's disc, the moon and the stars are left out: a picture this
 * small can't hold them, and the sun's own glint is worked out where it falls.
 *
 * The sky changes slowly, so it is painted anew every few seconds and not in every frame, and before the picture is
 * begun, never in the middle of it: six faces of 64 dots are 25,000 dots, against the million and more of a frame.
 */
import * as THREE from 'three';
import { WET } from '../settings';
import type { DrawnSky } from './drawnSky';

export class ShineSky {
  private readonly target = new THREE.WebGLCubeRenderTarget(WET.side, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  private readonly camera = new THREE.CubeCamera(0.1, 10, this.target);
  private readonly scene = new THREE.Scene();
  /** The sky's own clock when it was last painted, s. */
  private paintedAt = -Infinity;
  /** How often it has been painted, for whoever counts. */
  painted = 0;

  constructor(private readonly sky: DrawnSky) {
    // The same shape and the same shader as the dome, so it can never show another sky.
    const dome = new THREE.Mesh(sky.mesh.geometry, sky.mesh.material);
    dome.frustumCulled = false;
    this.scene.add(dome);
    this.scene.matrixWorldAutoUpdate = false;
  }

  get texture(): THREE.CubeTexture {
    return this.target.texture;
  }

  /** The next `ahead` paints it, whenever it was painted last: the hour was set, or the weather. */
  renew(): void {
    this.paintedAt = -Infinity;
  }

  /** Before a picture is taken: paint it if that is due. */
  ahead(gl: THREE.WebGLRenderer): void {
    const { uTime, uWhole } = this.sky.uniforms;
    if (uTime.value - this.paintedAt < WET.every && uTime.value >= this.paintedAt) return;
    this.paintedAt = uTime.value;
    this.painted += 1;
    const clear = gl.autoClear;
    gl.autoClear = false;
    uWhole.value = 0;
    this.camera.update(gl, this.scene);
    uWhole.value = 1;
    gl.autoClear = clear;
  }

  dispose(): void {
    this.target.dispose();
  }
}
