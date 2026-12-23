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
 * SHARPER CLOSE TO HER (`sharpness.ts`). A picture has one sharpness, so for more
 * than one it is made of layers, each in its own size, laid over one another from
 * the back: the sky and all that is far off; what is a step away; and what is close,
 * straight onto the screen with every dot it has. They are cut across the line of
 * sight, a set distance beyond her.
 */
import * as THREE from 'three';
import { SHARPNESS_LEVELS } from '../settings';
import type { Dots } from './sharpness';

/** cm. The near picture reaches 60 m; the far one starts a hair sooner so no gap shows. */
export const SPLIT = 6000;
// Only a sliver: whatever is see-through, like the sea, is blended twice inside it.
const OVERLAP = 0.999;
export const FAR_CLIP = 6_000_000;
export const NEAREST = 0.04;

/**
 * The far picture shows only what is marked for it with `reachesFar`. Anything
 * unmarked is taken to end inside 60 m and is drawn once, not twice: every
 * pebble, blade and ant.
 */
const FAR_LAYER = 2;
/** The sky alone. */
const SKY_LAYER = 3;

/** Mark a thing, and everything under it, as visible past 60 m. Lights always are, or the two pictures would be lit differently. */
export function reachesFar(root: THREE.Object3D, reaches: (o: THREE.Object3D) => boolean = () => true): void {
  root.traverse((o) => {
    if ((o as THREE.Light).isLight || reaches(o)) o.layers.enable(FAR_LAYER);
  });
}

/** Leave a thing out of one of the two pictures, or put it back. */
export function show(o: THREE.Object3D, near: boolean, far: boolean): void {
  if (near) o.layers.enable(0);
  else o.layers.disable(0);
  if (far) o.layers.enable(FAR_LAYER);
  else o.layers.disable(FAR_LAYER);
}

/** What it takes to draw one frame in layers. */
export interface InLayers {
  readonly dots: NonNullable<Dots['layers']>;
  /** cm from the eye to her: the layers are measured from there. */
  readonly toHer: number;
  readonly sky: THREE.Object3D;
  /** What has nothing nearer than `reach` cm to the eye, and can be left out of the close layers. */
  readonly without: (reach: number) => readonly THREE.Object3D[];
}

export class TwoPass {
  readonly near = new THREE.PerspectiveCamera(60, 1, NEAREST, SPLIT);
  readonly far = new THREE.PerspectiveCamera(60, 1, SPLIT * OVERLAP, FAR_CLIP);

  private readonly sheets: { middle: THREE.WebGLRenderTarget | null; beyond: THREE.WebGLRenderTarget | null } = { middle: null, beyond: null };
  private readonly paste = new Paste();
  private readonly size = new THREE.Vector2();

  constructor(private readonly gl: THREE.WebGLRenderer) {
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

  render(scene: THREE.Scene, background: THREE.Color, layers: InLayers | null = null): void {
    this.sync();
    if (layers !== null) {
      this.renderLayers(scene, background, layers);
      return;
    }
    this.letGo();
    this.gl.setClearColor(background, 1);
    this.gl.clear();
    this.gl.render(scene, this.far);
    this.gl.clearDepth();
    // Shadows are drawn with the near picture: no shadow reaches past it.
    this.gl.shadowMap.needsUpdate = true;
    this.gl.render(scene, this.near);
  }

  private renderLayers(scene: THREE.Scene, background: THREE.Color, { dots, toHer, sky, without }: InLayers): void {
    const { gl, near, far, paste } = this;
    const screen = gl.getPixelRatio();
    // Where the screen has no more dots than the middle layer, that one and the close one are the same.
    const inMiddle = dots.middle < screen;
    const farCut = toHer + SHARPNESS_LEVELS.middle.to, nearCut = inMiddle ? toHer + SHARPNESS_LEVELS.close.to : farCut;
    const beyond = this.sheet('beyond', dots.beyond);
    const middle = inMiddle ? this.sheet('middle', dots.middle) : null;

    // Everything from a step away to the horizon, on nothing: the sky goes behind it.
    const skyShown = sky.visible;
    sky.visible = false;
    open(gl, beyond);
    gl.setClearColor(background, 0);
    gl.clear();
    gl.render(scene, far);
    // The world is where it was for the rest of this frame.
    const { matrixWorldAutoUpdate } = scene;
    scene.matrixWorldAutoUpdate = false;
    gl.clearDepth();
    gl.shadowMap.needsUpdate = true;
    close(beyond);
    this.slice(farCut * OVERLAP, SPLIT);
    gl.render(scene, near);
    sky.visible = skyShown;

    const absent = without(farCut).filter((o) => o.visible);
    for (const o of absent) o.visible = false;
    const drawSky = (): void => {
      sky.layers.enable(SKY_LAYER);
      far.layers.set(SKY_LAYER);
      gl.render(scene, far);
      far.layers.set(FAR_LAYER);
    };
    const skyInMiddle = middle !== null && dots.sky <= dots.middle;
    if (middle !== null) {
      open(gl, middle);
      gl.setClearColor(background, skyInMiddle ? 1 : 0);
      gl.clear();
      if (skyInMiddle) drawSky();
      paste.lay(gl, beyond.texture);
      gl.clearDepth();
      close(middle);
      this.slice(nearCut * OVERLAP, farCut);
      gl.render(scene, near);
    }

    gl.setRenderTarget(null);
    gl.setClearColor(background, 1);
    gl.clear();
    if (!skyInMiddle) drawSky();
    paste.lay(gl, (middle ?? beyond).texture);
    gl.clearDepth();
    this.slice(NEAREST, nearCut);
    gl.render(scene, near);

    for (const o of absent) o.visible = true;
    scene.matrixWorldAutoUpdate = matrixWorldAutoUpdate;
    this.slice(NEAREST, SPLIT);
  }

  /** What part of the way to 60 m the near camera sees. */
  private slice(from: number, to: number): void {
    this.near.near = from;
    this.near.far = to;
    this.near.updateProjectionMatrix();
  }

  /** A layer's own picture, at so many dots a point. It is made just as the screen's is, so the same shaders paint it in the same colours. */
  private sheet(which: 'middle' | 'beyond', dots: number): THREE.WebGLRenderTarget {
    this.gl.getSize(this.size);
    const w = Math.max(1, Math.floor(this.size.x * dots)), h = Math.max(1, Math.floor(this.size.y * dots));
    let sheet = this.sheets[which];
    if (sheet === null) {
      sheet = new THREE.WebGLRenderTarget(w, h, { samples: SAMPLES, colorSpace: THREE.SRGBColorSpace, generateMipmaps: false, resolveDepthBuffer: false });
      // three.js paints into a picture of one's own in other colours than onto the screen, except into a headset's.
      (sheet as THREE.WebGLRenderTarget & { isXRRenderTarget: boolean }).isXRRenderTarget = true;
      // Colours go in and come out as they are shown: the chip is not to turn them round once more.
      sheet.texture.internalFormat = 'RGBA8';
      this.sheets[which] = sheet;
    } else if (sheet.width !== w || sheet.height !== h) sheet.setSize(w, h);
    return sheet;
  }

  private letGo(): void {
    this.sheets.middle?.dispose();
    this.sheets.beyond?.dispose();
    this.sheets.middle = this.sheets.beyond = null;
  }

  dispose(): void {
    this.letGo();
    this.paste.dispose();
  }
}

/** Edges are smoothed as they are on the screen. */
const SAMPLES = 4;

/**
 * Draw into a layer from here on. three.js finishes a layer after every single thing drawn into it, which on a phone
 * means writing all of it out and reading it back. Until `close` it believes there is nothing to finish.
 */
function open(gl: THREE.WebGLRenderer, sheet: THREE.WebGLRenderTarget): void {
  sheet.samples = SAMPLES;
  gl.setRenderTarget(sheet);
  sheet.samples = 0;
}

/** The next thing drawn is the last: finish the layer after it. */
function close(sheet: THREE.WebGLRenderTarget): void {
  sheet.samples = SAMPLES;
}

/** Lays one finished picture over the whole of another. */
class Paste {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vAt;\nvoid main() { vAt = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D uPicture;\nvarying vec2 vAt;\nvoid main() { gl_FragColor = texture2D(uPicture, vAt); }',
    uniforms: { uPicture: { value: null } },
    depthTest: false, depthWrite: false, toneMapped: false,
    // Its colours are already as faint as it is see-through.
    transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);

  constructor() {
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  lay(gl: THREE.WebGLRenderer, picture: THREE.Texture): void {
    this.material.uniforms.uPicture.value = picture;
    gl.render(this.scene, this.camera);
  }

  dispose(): void {
    this.material.dispose();
    this.quad.geometry.dispose();
  }
}
