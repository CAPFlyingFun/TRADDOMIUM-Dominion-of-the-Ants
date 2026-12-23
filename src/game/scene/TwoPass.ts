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
 * straight onto the screen with every dot it has. They meet across the line of sight,
 * a set distance beyond her. Round each such place both are drawn, and the one behind
 * is mixed into the one in front, more of it the farther off, so no edge shows.
 */
import * as THREE from 'three';
import { SHARPNESS_LEVELS } from '../settings';
import type { Dots } from './sharpness';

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
/** The sky alone. */
const SKY_LAYER = 3;
/** The sea alone. */
const SEA_LAYER = 4;

/** Mark a thing, and everything under it, as visible past 60 m. Lights always are, or the two pictures would be lit differently. */
export function reachesFar(root: THREE.Object3D, reaches: (o: THREE.Object3D) => boolean = () => true): void {
  root.traverse((o) => {
    const light = (o as THREE.Light).isLight;
    if (light || reaches(o)) o.layers.enable(FAR_LAYER);
    if (light) o.layers.enable(SEA_LAYER);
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
  /** The sea's sheets: they are see-through, and must not be blended twice where two layers overlap. */
  readonly sea: readonly THREE.Mesh[];
}

export class TwoPass {
  readonly near = new THREE.PerspectiveCamera(60, 1, NEAREST.behind, SPLIT);
  private nearest: number = NEAREST.behind;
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

  private renderLayers(scene: THREE.Scene, background: THREE.Color, { dots, toHer, sky, without, sea }: InLayers): void {
    const { gl, near, far, paste } = this;
    const screen = gl.getPixelRatio();
    // Where the screen has no more dots than the middle layer, that one and the close one are the same.
    const inMiddle = dots.middle < screen;
    const around = (cm: number): Band => ({ from: toHer + cm - SHARPNESS_LEVELS.fade, to: toHer + cm + SHARPNESS_LEVELS.fade });
    const farBand = around(SHARPNESS_LEVELS.middle.to), nearBand = inMiddle ? around(SHARPNESS_LEVELS.close.to) : farBand;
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
    this.slice(farBand.from * OVERLAP, SPLIT);
    gl.render(scene, near);
    sky.visible = skyShown;

    const absent = without(farBand.to).filter((o) => o.visible);
    for (const o of absent) o.visible = false;
    const wet = sea.filter((o) => o.visible && o.layers.isEnabled(0));
    for (const o of wet) o.layers.enable(SEA_LAYER);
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
      this.slab(scene, nearBand.from * OVERLAP, farBand, beyond.texture, wet, () => close(middle));
    }

    gl.setRenderTarget(null);
    gl.setClearColor(background, 1);
    gl.clear();
    if (!skyInMiddle) drawSky();
    paste.lay(gl, (middle ?? beyond).texture);
    gl.clearDepth();
    this.slab(scene, this.nearest, nearBand, (middle ?? beyond).texture, wet, () => undefined);

    for (const o of absent) o.visible = true;
    scene.matrixWorldAutoUpdate = matrixWorldAutoUpdate;
    this.slice(this.nearest, SPLIT);
  }

  /**
   * What stands from `from` to the end of `band`, over a picture of all that is farther than the band's beginning, and that
   * picture mixed into it across the band. `last` is called before the last thing is drawn.
   */
  private slab(scene: THREE.Scene, from: number, band: Band, behind: THREE.Texture, wet: readonly THREE.Mesh[], last: () => void): void {
    const { gl, near, paste } = this;
    this.slice(from, band.to);
    if (wet.length === 0) {
      gl.render(scene, near);
      last();
      paste.mix(gl, behind, band, near);
      return;
    }
    // The sea's part inside the band is in the picture behind as well. It is drawn over the ground that is in this slab,
    // and where there is none the picture behind is put back.
    for (const o of wet) o.visible = false;
    gl.render(scene, near);
    for (const o of wet) o.visible = true;
    const writes = wet.map((o) => (o.material as THREE.Material).depthWrite);
    for (const o of wet) (o.material as THREE.Material).depthWrite = false;
    this.seaAlone(scene, from, band.to, band);
    wet.forEach((o, i) => { (o.material as THREE.Material).depthWrite = writes[i]; });
    paste.lay(gl, behind, true);
    paste.mix(gl, behind, band, near);
    last();
    this.seaAlone(scene, from, band.to, { from, to: band.from });
  }

  /** The sea and nothing else, no nearer and no farther than `part`, in the depths of a slab from `from` to `to`. */
  private seaAlone(scene: THREE.Scene, from: number, to: number, part: Band): void {
    const { gl, near } = this;
    const depth = (cm: number): number => (to * (cm - from)) / (cm * (to - from));
    const context = gl.getContext();
    context.depthRange(depth(part.from), depth(part.to));
    this.slice(part.from, part.to);
    near.layers.set(SEA_LAYER);
    gl.render(scene, near);
    near.layers.set(0);
    this.slice(from, to);
    context.depthRange(0, 1);
  }

  /** Whether she is seen from behind or sees for herself. */
  lookOut(ofHerEyes: boolean): void {
    const nearest = ofHerEyes ? NEAREST.eyes : NEAREST.behind;
    if (nearest === this.nearest) return;
    this.nearest = nearest;
    this.slice(nearest, SPLIT);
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

/** cm from the eye: where one layer goes over into the next. */
interface Band {
  readonly from: number;
  readonly to: number;
}

/** In how many steps one layer goes over into the next: two centimetres each. The two are so alike that more would only cost. */
const STEPS = 3;

/** Lays one finished picture over the whole of another, or mixes it in by distance. */
class Paste {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // Its colours are already as faint as it is see-through.
  private readonly over = {
    depthWrite: false, toneMapped: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  } as const;
  private readonly whole = new THREE.ShaderMaterial({
    ...this.over,
    // As far off as can be: with the depth looked at, it lands only where nothing stands. There it lies on itself, and what
    // of it is see-through (water against the sky) must not be laid twice: `uLeast` leaves that out.
    vertexShader: 'varying vec2 vAt;\nvoid main() { vAt = uv; gl_Position = vec4(position.xy, 0.999999, 1.0); }',
    fragmentShader: 'uniform sampler2D uPicture;\nuniform float uLeast;\nvarying vec2 vAt;\nvoid main() { vec4 seen = texture2D(uPicture, vAt); gl_FragColor = seen * step(uLeast, seen.a); }',
    uniforms: { uPicture: { value: null }, uLeast: { value: 0 } },
  });
  /**
   * Panes of the picture standing in the scene, one behind the other across the band. Each covers only what is farther than
   * itself, a little more of it, so the depth test alone does the mixing and no shader has to know of it. Where the picture
   * isn't whole, at an edge against the sky, it is left be, or the edge would grow with every pane.
   */
  private readonly panes = new THREE.ShaderMaterial({
    ...this.over,
    vertexShader: `attribute float aPane;
uniform vec4 uBand;
varying vec2 vAt;
varying float vShare;
void main() {
  vAt = uv;
  vShare = 1.0 / (${(STEPS + 1).toFixed(1)} - aPane);
  float far = mix(uBand.x, uBand.y, (aPane + 0.5) / ${STEPS.toFixed(1)});
  gl_Position = vec4(position.xy, uBand.w / far - uBand.z, 1.0);
}`,
    fragmentShader: `uniform sampler2D uPicture;
varying vec2 vAt;
varying float vShare;
void main() {
  vec4 seen = texture2D(uPicture, vAt);
  gl_FragColor = seen * (vShare * step(0.99, seen.a));
}`,
    uniforms: { uPicture: { value: null }, uBand: { value: new THREE.Vector4() } },
  });
  private readonly quad: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly sheet = new THREE.PlaneGeometry(2, 2);
  private readonly stack = new THREE.InstancedBufferGeometry();

  constructor() {
    const { index, attributes: { position, uv } } = this.sheet;
    this.stack.setIndex(index);
    this.stack.setAttribute('position', position);
    this.stack.setAttribute('uv', uv);
    this.stack.setAttribute('aPane', new THREE.InstancedBufferAttribute(Float32Array.from({ length: STEPS }, (_, i) => i), 1));
    this.stack.instanceCount = STEPS;
    this.quad = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(this.sheet, this.whole);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  /** Over everything, or only where nothing stands. */
  lay(gl: THREE.WebGLRenderer, picture: THREE.Texture, onlyWhereEmpty = false): void {
    this.whole.depthTest = onlyWhereEmpty;
    this.whole.uniforms.uLeast.value = onlyWhereEmpty ? 0.99 : 0;
    this.whole.uniforms.uPicture.value = picture;
    this.quad.geometry = this.sheet;
    this.quad.material = this.whole;
    gl.render(this.scene, this.camera);
  }

  /** None of it where the band begins and all of it where it ends, by the depths that `camera` has drawn. */
  mix(gl: THREE.WebGLRenderer, picture: THREE.Texture, { from, to }: Band, camera: THREE.PerspectiveCamera): void {
    const e = camera.projectionMatrix.elements;
    (this.panes.uniforms.uBand.value as THREE.Vector4).set(from, to, e[10], e[14]);
    this.panes.uniforms.uPicture.value = picture;
    this.quad.geometry = this.stack;
    this.quad.material = this.panes;
    gl.render(this.scene, this.camera);
  }

  dispose(): void {
    this.whole.dispose();
    this.panes.dispose();
    this.sheet.dispose();
    this.stack.dispose();
  }
}
