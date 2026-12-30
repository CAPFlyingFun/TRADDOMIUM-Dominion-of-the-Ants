/**
 * NIGHT VISION, DRAWN (`nightLook.ts` says what an edge is, `NIGHT` in `settings.ts` has the numbers).
 *
 * The world is drawn once, as ever, but into a picture that keeps how far off each dot is. Then one picture over all the glass is made of that: black, with the outlines on it. Nothing is drawn a second time and nothing gets an
 * outline of its own to be drawn, so it costs the same however much there is to see. What would only make light is left out meanwhile (`World.ts`): the shadows, the sea's mirror, the film finish, the sun's shafts and the blur.
 *
 * WHICH KIND OF THING a dot is of is left beside its distance as the world is drawn (the stencil), and goes into the picture's alpha before the outlines are made: how strong one is goes by that.
 *
 * WHAT KEEPS ITS OWN COLOUR (`ownColour.ts`): the rings, the trail, the marks of a quest and what her feelers tell her. They are drawn after it, in their colours. The outlines leave behind how far off everything is, so those marks
 * are hidden by what stands before them just as they always are.
 */
import * as THREE from 'three';
import { KINDS, type Kind, kindOf, NIGHT_GLSL, spreads, strengths } from './nightLook';
import type { TwoPass } from './TwoPass';

/** Whatever is drawn in its own colours over the outlines. */
const OWN_LAYER = 5;

const VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const FRAGMENT = /* glsl */ `
precision highp sampler2D;
uniform sampler2D uPicture, uKept;
/** Half a line, in shares of the picture, and slantwise; one dot, for what is far off; how wide that is an arm's length off; and by what to tell how far off a dot is. */
uniform vec2 uDot, uSlant, uFine, uRange;
uniform float uWide, uMuch, uStars, uFeels, uFront;
uniform vec3 uColor, uWarm;
varying vec2 vAt;
${NIGHT_GLSL}
void main() {
  int kind = kindAt(vAt);
  vec3 was = texture2D(uPicture, vAt).rgb, seen = (kind == HUNTER ? uWarm : uColor) * min(1.0, edgeAt(vAt) * uMuch);
  // Where there is light on water a little of it glints.
  if (kind == WATER) seen += uColor * 0.45 * smoothstep(0.5, 0.95, lightAt(vAt));
  // The sky has no outlines. What stars and moon there are show as they are.
  if (kind == 0) seen = was * uStars;
  // A web she feels shines in the colour her feelers give it, though she can hardly see it.
  if (kind == SILK && nearnessAt(vAt) * uFeels > 1.0) seen = max(seen, was);
  // It has only just been turned on: it spreads from her, with a bright line where it has got to.
  if (uFront > 0.0) {
    float ahead = log(1.0 / nearnessAt(vAt) / uFront);
    seen = mix(seen, was, smoothstep(0.0, 0.06, ahead)) + uColor * 0.8 * exp(-abs(ahead) * 14.0);
  }
  gl_FragColor = vec4(seen, 1.0);
  // For whatever is drawn over it, and is to be hidden by what stands before it.
  gl_FragDepth = texture2D(uKept, vAt).r;
}`;

/** What the outline of somebody who is after her goes over into. */
const WARM = new THREE.Vector3(1, 0.36, 0.1), HUNTER = KINDS.indexOf('hunter'), INSECT = KINDS.indexOf('insect');

/** See-through things that are thin or small enough to be all outline: kept with how far off they are, as long as this is on. */
const THIN: ReadonlySet<string> = new Set(['web', 'bundle']);

/** Writes which kind it is into the alpha of every dot of that kind. */
const MARKS = /* glsl */ `
uniform float uKind;
void main() {
  gl_FragColor = vec4(0.0, 0.0, 0.0, uKind / 255.0);
}`;
/** What a material is given while this is on, and had before. */
type Stamp = Pick<THREE.Material, 'stencilWrite' | 'stencilRef' | 'stencilZPass'>;

export class NightVision {
  private target: THREE.WebGLRenderTarget | null = null;
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly scene = new THREE.Scene();
  private readonly material: THREE.ShaderMaterial;
  private readonly size = new THREE.Vector2();
  private readonly thin = new Set<THREE.Material>();
  private readonly stamped = new Map<THREE.Material, Stamp>();
  /** One for each kind, over all the picture. */
  private readonly marks = new THREE.Scene();
  /** Whoever keeps her colour, and of those the ones that show just now. */
  private own: THREE.Object3D[] = [];
  /** Whom it has looked at. */
  private known = new WeakSet<THREE.Material>();
  private isOn = false;
  /** When it was turned on, ms. */
  private since = -Infinity;

  constructor(private readonly gl: THREE.WebGLRenderer) {
    this.material = new THREE.ShaderMaterial({
      name: 'night-vision', vertexShader: VERTEX, fragmentShader: FRAGMENT, depthFunc: THREE.AlwaysDepth, toneMapped: false,
      uniforms: { uPicture: { value: null }, uKept: { value: null }, uDot: { value: new THREE.Vector2() }, uSlant: { value: new THREE.Vector2() }, uFine: { value: new THREE.Vector2() }, uRange: { value: new THREE.Vector2() }, uWide: { value: 1 }, uMuch: { value: 1 }, uStars: { value: 0 }, uFeels: { value: 0 }, uFront: { value: 0 }, uWarm: { value: new THREE.Vector3() }, uStrong: { value: KINDS.map(() => new THREE.Vector2(1, 1)) }, uColor: { value: new THREE.Vector3() } },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
    KINDS.forEach((_, i) => {
      const mark = new THREE.Mesh(quad.geometry, new THREE.ShaderMaterial({
        name: 'night-marks', vertexShader: VERTEX, fragmentShader: MARKS, uniforms: { uKind: { value: i } }, depthTest: false, depthWrite: false, toneMapped: false,
        // Only the alpha, and only where that number was left.
        transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor,
        stencilWrite: true, stencilWriteMask: 0, stencilFunc: THREE.EqualStencilFunc, stencilRef: i,
      }));
      mark.frustumCulled = false;
      this.marks.add(mark);
    });
  }

  get on(): boolean {
    return this.isOn;
  }

  /** `width`: how wide an outline is, points. `strength`: 1 for as it was made. */
  set(on: boolean, color: string, strength: number, width: number): void {
    if (on && !this.isOn) this.since = performance.now();
    this.isOn = on;
    const c = new THREE.Color().setStyle(color, THREE.LinearSRGBColorSpace);
    (this.material.uniforms.uColor.value as THREE.Vector3).set(c.r, c.g, c.b);
    (this.material.uniforms.uWarm.value as THREE.Vector3).set(c.r, c.g, c.b).lerp(WARM, 0.8);
    this.material.uniforms.uMuch.value = strength;
    this.width = width;
    if (on) return;
    for (const m of this.thin) m.depthWrite = false;
    for (const [m, was] of this.stamped) Object.assign(m, was);
    this.stamped.clear();
    this.thin.clear();
    this.known = new WeakSet();
    this.own = [];
    this.target?.depthTexture?.dispose();
    this.target?.dispose();
    this.target = null;
  }
  private width = 1;
  private sky = 1;

  /** How strong each kind is, %. */
  weigh(much: Readonly<Record<Kind, number>>): void {
    KINDS.forEach((kind, i) => (this.material.uniforms.uStrong.value as THREE.Vector2[])[i].set(...strengths(kind, much[kind])));
    this.sky = much.sky / 100;
  }

  /** The world, and then what is to be seen of it. `stars`: how much of the sky shows as it is, 0..1. `feels`: how far her feelers tell her of webs just now, cm. */
  draw(passes: TwoPass, world: THREE.Scene, background: THREE.Color, { stars, feels }: { readonly stars: number; readonly feels: number }): void {
    const { gl, size, material: { uniforms: u } } = this, { near } = passes, target = this.onto();
    this.sort(world);
    const own = this.own.filter((root) => root.visible);
    for (const root of own) root.visible = false;
    const was = gl.getRenderTarget();
    gl.setRenderTarget(target);
    passes.render(world, background);
    gl.render(this.marks, this.camera);
    gl.setRenderTarget(was);
    // Whole dots, or it would be read between two of them, and one side taken for farther off than the other: stripes all over the ground.
    const half = Math.max(1, Math.round((this.width * gl.getPixelRatio()) / 2)), slant = Math.max(1, Math.round(half * Math.SQRT1_2));
    u.uPicture.value = target.texture;
    u.uStars.value = stars * this.sky;
    u.uFeels.value = feels;
    const front = spreads((performance.now() - this.since) / 1000);
    u.uFront.value = Number.isFinite(front) ? front : 0;
    u.uKept.value = target.depthTexture;
    (u.uDot.value as THREE.Vector2).set(half / size.x, half / size.y);
    (u.uSlant.value as THREE.Vector2).set(slant / size.x, slant / size.y);
    (u.uFine.value as THREE.Vector2).set(1 / size.x, 1 / size.y);
    (u.uRange.value as THREE.Vector2).set(1 / near.near, 1 / near.near - 1 / near.far);
    u.uWide.value = (half * 2 * Math.tan((near.fov * Math.PI) / 360)) / size.y;
    gl.autoClear = false;
    gl.clear(true, true, true);
    gl.render(this.scene, this.camera);
    if (own.length === 0) return;
    for (const root of own) {
      root.visible = true;
      root.traverse((part) => part.layers.enable(OWN_LAYER));
    }
    const { mask } = near.layers;
    near.layers.set(OWN_LAYER);
    gl.render(world, near);
    near.layers.mask = mask;
  }

  /** As many dots as the glass has just now. */
  private onto(): THREE.WebGLRenderTarget {
    const { gl, size } = this;
    gl.getDrawingBufferSize(size);
    if (this.target !== null && this.target.width === size.x && this.target.height === size.y) return this.target;
    this.target?.depthTexture?.dispose();
    this.target?.dispose();
    const depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedInt248Type, undefined, undefined, undefined, undefined, undefined, undefined, THREE.DepthStencilFormat);
    const target = this.target = new THREE.WebGLRenderTarget(size.x, size.y, { depthTexture, stencilBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, colorSpace: THREE.SRGBColorSpace });
    // three makes every shader anew for a picture that isn't the glass, because it keeps other colours there, and on a phone that is seconds of standing still. A headset's picture is drawn with the glass's own: so this one passes for that.
    (target as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
    return target;
  }

  /** Who keeps her colour, and what kind everything is. There is always somebody new, and he is to have his outline at once. */
  private sort(world: THREE.Scene): void {
    this.own = [];
    world.traverse((o: THREE.Object3D & { material?: THREE.Material | THREE.Material[] }) => {
      const { material } = o;
      if (o.userData.keepsColour === true) this.own.push(o);
      for (const m of Array.isArray(material) ? material : material === undefined ? [] : [material]) {
        if (!this.known.has(m)) this.stamp(m, o);
        // Whether it is after her may be another thing with every picture, and its skin is its own.
        if (o.userData.hunts !== undefined && this.stamped.has(m)) m.stencilRef = o.userData.hunts === true ? HUNTER : INSECT;
      }
    });
  }

  /** Whoever is drawn leaves the number of its kind behind, in the bits beside how far off it is. That is only a setting of the chip's: no shader is made for it. */
  private stamp(material: THREE.Material, o: THREE.Object3D): void {
    this.known.add(material);
    if (THIN.has(material.name) && !material.depthWrite) {
      material.depthWrite = true;
      this.thin.add(material);
    }
    const names: string[] = [material.name];
    for (let at: THREE.Object3D | null = o; at !== null; at = at.parent) names.push(at.name);
    const kind = kindOf(names);
    // What keeps no distance has no outline of its own, and what is seen through it is what it was. Water makes all under it faint.
    if (!material.depthWrite && kind !== 'water') return;
    if (!this.stamped.has(material)) {
      const { stencilWrite, stencilRef, stencilZPass } = material;
      this.stamped.set(material, { stencilWrite, stencilRef, stencilZPass });
    }
    Object.assign(material, { stencilWrite: true, stencilRef: KINDS.indexOf(kind), stencilZPass: THREE.ReplaceStencilOp } satisfies Stamp);
  }

  dispose(): void {
    this.set(false, '#000000', 1, 1);
    this.material.dispose();
    for (const mark of this.marks.children) ((mark as THREE.Mesh).material as THREE.Material).dispose();
  }
}
