/**
 * A SHINING LINE ROUND SOMEBODY, as in ARK (Joshua, 2026-12-30): whom the crosshair is on, in the colour it has for her, and whoever is tracked, in the violet of her pins.
 *
 * All of them are drawn once more, each as nothing but its shape, into a small picture of its own. Where that shape ends is the line. For whom it is doesn't matter: a spider, a worm, a fly and an ant are drawn in four ways,
 * and none of them has to know of this.
 *
 * It lies as far off as the nearest of its body, so what stands before that one hides its line as well: nobody is given away by it behind a stone.
 */
import * as THREE from 'three';
import { keepsColour } from './ownColour';

export interface Outlined {
  /** What it is drawn with, joints and all. */
  readonly body: THREE.Object3D;
  /** Its middle, in the scene, and how far round that all of it goes, legs too, cm. */
  readonly at: THREE.Vector3;
  readonly round: number;
  readonly color: THREE.ColorRepresentation;
  readonly much: number;
}

/** One dot of its small picture for so many of the screen's, both ways; how wide the line is and how far its light goes, points; how strong that is; and how much colour lies over the body itself. */
const COARSE = 2, LINE = 1.7, SOFT = 6, LIGHT = 0.55, OVER = 0.1;
/** So many at once. */
export const MOST_OUTLINED = 6;

const FRAGMENT = /* glsl */ `
uniform sampler2D uShape;
uniform vec2 uDot;
uniform vec3 uColor;
uniform float uMuch;
varying vec2 vAt;
void main() {
  float here = texture2D(uShape, vAt).r, line = 0.0, light = 0.0;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 0.5236;
    vec2 way = vec2(cos(a), sin(a)) * uDot;
    line = max(line, texture2D(uShape, vAt + way * ${LINE.toFixed(1)}).r);
    light += texture2D(uShape, vAt + way * ${(SOFT * 0.5).toFixed(1)}).r + 0.6 * texture2D(uShape, vAt + way * ${SOFT.toFixed(1)}).r;
  }
  float out_ = 1.0 - here, much = max(line * out_, ${LIGHT.toFixed(2)} * min(1.0, light / 9.0) * out_) + ${OVER.toFixed(2)} * here;
  if (much < 0.004) discard;
  gl_FragColor = vec4(uColor, much * uMuch);
  #include <colorspace_fragment>
}`;
/** A square before it that faces the eye, as near as the nearest of it. */
const VERTEX = /* glsl */ `
uniform vec4 uBox;
uniform float uDeep;
varying vec2 vAt;
void main() {
  vec2 p = mix(uBox.xy, uBox.zw, position.xy * 0.5 + 0.5);
  vAt = p * 0.5 + 0.5;
  gl_Position = vec4(p, uDeep, 1.0);
}`;

const eye = new THREE.Vector3(), edge = new THREE.Vector3();

export class Outline {
  readonly group = keepsColour(new THREE.Group());
  private target: THREE.WebGLRenderTarget | null = null;
  private readonly shape = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: false, toneMapped: false });
  /** Whoever is drawn there, without being taken out of the world for it. */
  private readonly those = new THREE.Scene();
  private readonly squares: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[];
  private readonly size = new THREE.Vector2();
  private shown = 0;

  constructor(private readonly gl: THREE.WebGLRenderer) {
    this.group.name = 'outlines';
    this.those.overrideMaterial = this.shape;
    // They are where the world has put them.
    this.those.matrixWorldAutoUpdate = false;
    const plane = new THREE.PlaneGeometry(2, 2);
    this.squares = Array.from({ length: MOST_OUTLINED }, () => {
      const square = new THREE.Mesh(plane, new THREE.ShaderMaterial({
        name: 'outline', vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, toneMapped: false, fog: false,
        uniforms: { uShape: { value: null }, uDot: { value: new THREE.Vector2() }, uColor: { value: new THREE.Color() }, uMuch: { value: 0 }, uBox: { value: new THREE.Vector4() }, uDeep: { value: 0 } },
      }));
      square.name = 'outline';
      square.frustumCulled = false;
      square.renderOrder = 4;
      square.visible = false;
      this.group.add(square);
      return square;
    });
  }

  /** How many have one just now. */
  get count(): number {
    return this.shown;
  }

  /** Before the picture is begun, with everybody and the camera in their places. */
  draw(all: readonly Outlined[], camera: THREE.PerspectiveCamera): void {
    const { gl, those, squares, size } = this, meshes: THREE.Mesh[] = [];
    let n = 0;
    camera.updateMatrixWorld();
    for (const one of all) {
      if (n >= squares.length || one.much <= 0) continue;
      const square = squares[n], { uniforms: u } = square.material;
      if (!this.boxOf(one, camera, u.uBox.value as THREE.Vector4)) continue;
      const had = meshes.length;
      solidOf(one.body, meshes);
      if (meshes.length === had) continue;
      one.body.updateWorldMatrix(true, true);
      u.uDeep.value = edge.set(0, 0, -Math.max(camera.near * 1.01, -eye.z - one.round)).applyMatrix4(camera.projectionMatrix).z;
      (u.uColor.value as THREE.Color).set(one.color);
      u.uMuch.value = one.much;
      n += 1;
    }
    this.shown = n;
    squares.forEach((s, i) => { s.visible = i < n; });
    if (n === 0) return;
    gl.getDrawingBufferSize(size);
    const target = this.onto(Math.ceil(size.x / COARSE), Math.ceil(size.y / COARSE)), dots = gl.getPixelRatio();
    for (let i = 0; i < n; i += 1) {
      const { uniforms: u } = squares[i].material;
      u.uShape.value = target.texture;
      (u.uDot.value as THREE.Vector2).set(dots / size.x, dots / size.y);
    }
    those.children = meshes;
    const was = gl.getRenderTarget(), { autoClear, shadowMap } = gl, shades = shadowMap.needsUpdate, color = gl.getClearColor(new THREE.Color()), alpha = gl.getClearAlpha();
    shadowMap.needsUpdate = false;
    gl.setRenderTarget(target);
    gl.setClearColor(0x000000, 0);
    gl.autoClear = true;
    gl.render(those, camera);
    gl.setRenderTarget(was);
    gl.setClearColor(color, alpha);
    gl.autoClear = autoClear;
    shadowMap.needsUpdate = shades;
    those.children = [];
  }

  /** What it takes of the picture, with room for its light. False: it isn't in it. */
  private boxOf({ at, round }: Outlined, camera: THREE.PerspectiveCamera, box: THREE.Vector4): boolean {
    eye.copy(at).applyMatrix4(camera.matrixWorldInverse);
    if (-eye.z + round < camera.near) return false;
    const near = -eye.z - round;
    // Right before the eye it may be anywhere.
    if (near <= camera.near) {
      box.set(-1, -1, 1, 1);
      return true;
    }
    const e = camera.projectionMatrix.elements, room = (2 * SOFT * this.gl.getPixelRatio()) / Math.max(1, this.gl.domElement.height), x = (e[0] * eye.x) / -eye.z, y = (e[5] * eye.y) / -eye.z, w = (e[0] * round) / near + room, h = (e[5] * round) / near + room;
    box.set(Math.max(-1, x - w), Math.max(-1, y - h), Math.min(1, x + w), Math.min(1, y + h));
    return box.x < box.z && box.y < box.w;
  }

  private onto(wide: number, high: number): THREE.WebGLRenderTarget {
    if (this.target?.width !== wide || this.target.height !== high) {
      this.target?.dispose();
      this.target = new THREE.WebGLRenderTarget(wide, high, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    }
    return this.target;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.squares[0].geometry.dispose();
    for (const s of this.squares) s.material.dispose();
    this.shape.dispose();
    this.target?.dispose();
  }
}

/** All that somebody is drawn with, but for what is only light or a blur: her wings as they beat would be a plate. */
export function solidOf(root: THREE.Object3D, into: THREE.Mesh[]): void {
  if (!root.visible) return;
  const mesh = root as THREE.Mesh;
  if (mesh.isMesh) {
    const m = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh || m.depthWrite) into.push(mesh);
  }
  for (const c of root.children) solidOf(c, into);
}
