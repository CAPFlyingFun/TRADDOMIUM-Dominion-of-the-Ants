/**
 * SHAFTS OF SUNLIGHT, drawn (`shaftLook.ts` says where they are and why they
 * are worked out in the picture): three small pictures, a quarter as wide and as
 * high as the whole one, a sixteenth of its dots.
 *
 * First, what lets light through: for every small dot, how bright the picture is
 * there and how near the sun that is, and only over the horizon: the sun on the
 * sea is as bright as the sky, and would throw shafts of its own down the beach. Then that is gathered along the way to the
 * sun, twice: eight looks over an eighth of a shaft's length, which smooths it,
 * and eight over the whole length of what came of that, the nearer counting more.
 * That is sixty-four steps of marching for sixteen looks. What comes out says
 * for each dot how much of the way to the sun is open, and is nothing where she
 * looks down at the ground.
 *
 * It doesn't draw on the picture itself. `finished()` in `filmLook.ts` adds the
 * light, to what is dark only, when the whole picture is drawn anew from its
 * copy, with the film finish or without; the blur of speed does the same.
 *
 * While the sun is behind her, down, or behind cloud, or she is in the nest,
 * none of this is done, and nothing is copied for it.
 */
import * as THREE from 'three';
import { SHAFTS } from '../settings';
import type { FilmUniforms } from './Film';
import type { PictureCopy } from './PictureCopy';
import { LETS_GLSL, shaftShare, sunInPicture, TIGHT } from './shaftLook';

const SMALLER = 4;
const LOOKS = 8;
/** Under this share of them they are not worth a copy of the picture. */
const LEAST = 0.02;

const VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** What lets light through. Kept as its root, so that the little there is in the dark has steps enough. */
const OPEN = /* glsl */ `
uniform sampler2D uPicture;
/** One dot of the picture. */
uniform vec2 uDot;
/** Half the width and height of the picture one unit ahead, and the way to the sun as the camera sees it. */
uniform vec2 uHalf;
uniform vec3 uSunWay;
/** The way up, as the camera sees it. */
uniform vec3 uUp;
varying vec2 vAt;
${LETS_GLSL}
float open(vec2 off) {
  vec3 c = texture2D(uPicture, vAt + uDot * off).rgb;
  return letsThrough(dot(c * c, vec3(0.2126, 0.7152, 0.0722)));
}
void main() {
  float through = 0.25 * (open(vec2(-1.0, -1.0)) + open(vec2(1.0, -1.0)) + open(vec2(-1.0, 1.0)) + open(vec2(1.0, 1.0)));
  vec3 way = normalize(vec3((vAt * 2.0 - 1.0) * uHalf, -1.0));
  float near = pow(max(dot(way, uSunWay), 0.0), ${TIGHT.toFixed(3)});
  // Only the sky lets the sun through: what is bright under the horizon is the sun on the sea, or sand.
  float sky = smoothstep(-0.01, 0.015, dot(way, uUp));
  gl_FragColor = vec4(vec3(sqrt(through * near * sky)), 1.0);
}`;

const GATHER = /* glsl */ `
uniform sampler2D uPicture;
/** Where the sun is in the picture, and the picture's width over its height. */
uniform vec2 uSun;
uniform float uAspect;
/** How far toward the sun it looks, in heights of the picture, and whether what is farther counts less. */
uniform float uLong;
uniform float uThins;
/** With a place in the picture and a 1 behind it, how steeply the eye looks up there. Only the last of the two looks asks. */
uniform vec3 uRise;
varying vec2 vAt;
${LETS_GLSL}
void main() {
  vec2 to = (uSun - vAt) * vec2(uAspect, 1.0);
  float far = length(to);
  vec2 step = to * (min(far, uLong) / max(far, 1e-5)) / vec2(uAspect, 1.0) / ${LOOKS.toFixed(1)};
  float sum = 0.0, weight = 0.0;
  for (int i = 0; i < ${LOOKS}; i++) {
    float t = texture2D(uPicture, vAt + step * float(i)).r;
    float w = 1.0 - uThins * float(i) / ${LOOKS.toFixed(1)};
    sum += t * t * w;
    weight += w;
  }
  // What she looks down on gets none: that is the ground close before her.
  float up = mix(1.0, standsUp(dot(vec3(vAt, 1.0), uRise)), uThins);
  gl_FragColor = vec4(vec3(sqrt(sum / weight * up)), 1.0);
}`;

const way = new THREE.Vector3(), turn = new THREE.Quaternion(), shown = new THREE.Color();

export class Shafts {
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly scene = new THREE.Scene();
  private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly open: THREE.ShaderMaterial;
  private readonly gather: THREE.ShaderMaterial;
  private first: THREE.WebGLRenderTarget | null = null;
  private second: THREE.WebGLRenderTarget | null = null;
  private wanted = false;
  private left = false;
  private readonly size = new THREE.Vector2();

  /** `film`: what `finished()` reads on the chip. The shafts and their colour are written into it. */
  constructor(private readonly gl: THREE.WebGLRenderer, private readonly copy: PictureCopy, private readonly film: FilmUniforms) {
    const made = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    this.open = made(OPEN, { uPicture: { value: null }, uDot: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2() }, uSunWay: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() } });
    this.gather = made(GATHER, { uPicture: { value: null }, uSun: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uLong: { value: 0 }, uThins: { value: 0 }, uRise: { value: new THREE.Vector3() } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.open);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  set(on: boolean): void {
    this.wanted = on;
    if (on) return;
    this.none();
    this.first?.dispose();
    this.second?.dispose();
    this.first = this.second = null;
    this.film.uShafts.value = null;
  }

  /** Left out of the picture for now, as if they were off: for measuring what they take. */
  leaveOut(left: boolean): void {
    this.left = left;
  }

  get on(): boolean {
    return this.wanted && !this.left;
  }

  private none(): false {
    this.film.uShaft.value.set(0, 0, 0);
    return false;
  }

  /**
   * Once a picture, before the film finish. `sun`: the way to it. `colour`: the sunlight's. `elevation`: degrees it stands
   * over the horizon. `through`: how much of it the weather lets through. Says whether there are any in this picture.
   */
  draw(eye: THREE.PerspectiveCamera, sun: THREE.Vector3, colour: THREE.Color, elevation: number, through: number): boolean {
    if (!this.on) return this.none();
    const { gl, quad, size, film } = this, high = Math.tan((eye.fov * Math.PI) / 360);
    way.copy(sun).applyQuaternion(turn.copy(eye.quaternion).invert());
    const seen = sunInPicture(way, high, eye.aspect), share = shaftShare(seen, elevation, through);
    if (share < LEAST) return this.none();

    const picture = this.copy.take();
    gl.getDrawingBufferSize(size);
    const wide = Math.max(1, Math.ceil(size.x / SMALLER)), tall = Math.max(1, Math.ceil(size.y / SMALLER));
    if (this.first === null || this.second === null || this.first.width !== wide || this.first.height !== tall) {
      this.first?.dispose();
      this.second?.dispose();
      const small = (): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(wide, tall, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
      this.first = small();
      this.second = small();
    }
    const { first, second } = this;
    // Wiped first, as in `Film.ts`: a phone would fetch what was there.
    const onto = (target: THREE.WebGLRenderTarget, material: THREE.ShaderMaterial): void => {
      quad.material = material;
      gl.setRenderTarget(target);
      gl.clear(true, false, false);
      gl.render(this.scene, this.camera);
    };
    const o = this.open.uniforms, g = this.gather.uniforms;
    o.uPicture.value = picture;
    (o.uDot.value as THREE.Vector2).set(1 / size.x, 1 / size.y);
    (o.uHalf.value as THREE.Vector2).set(high * eye.aspect, high);
    (o.uSunWay.value as THREE.Vector3).copy(way);
    const up = (o.uUp.value as THREE.Vector3).set(0, 1, 0).applyQuaternion(turn), broad = high * eye.aspect;
    // The way to a place in the picture is (its x and y from −1 to 1 times half the width and height, −1), and its rise the share of that which is up.
    (g.uRise.value as THREE.Vector3).set(2 * broad * up.x, 2 * high * up.y, -broad * up.x - high * up.y - up.z);
    onto(first, this.open);
    (g.uSun.value as THREE.Vector2).set(seen.x, seen.y);
    g.uAspect.value = eye.aspect;
    // Finely over a short way, then the whole way over what came of it.
    g.uPicture.value = first.texture;
    g.uLong.value = SHAFTS.long / LOOKS;
    g.uThins.value = 0;
    onto(second, this.gather);
    g.uPicture.value = second.texture;
    g.uLong.value = SHAFTS.long;
    g.uThins.value = 1;
    onto(first, this.gather);
    gl.setRenderTarget(null);

    film.uShafts.value = first.texture;
    // The sunlight's colour as a screen shows it, times itself, is its light.
    shown.copy(colour).convertLinearToSRGB();
    const most = SHAFTS.strength * share;
    film.uShaft.value.set(shown.r * shown.r * most, shown.g * shown.g * most, shown.b * shown.b * most);
    return true;
  }

  dispose(): void {
    this.first?.dispose();
    this.second?.dispose();
    this.open.dispose();
    this.gather.dispose();
    this.quad.geometry.dispose();
  }
}
