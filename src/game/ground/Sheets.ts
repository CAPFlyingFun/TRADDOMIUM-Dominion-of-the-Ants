/**
 * THE GROUND ROUND HER, PAINTED ONCE AND THEN ONLY LOOKED AT. What a place of the ground is made of never changes, yet the
 * phone worked it out anew for every dot of every frame: a dozen looks at pictures and all their blending, half of its
 * time on foot (Joshua's reports, 2026-12-24). So it is painted onto a few square sheets that lie flat on the island with
 * her in the middle, each twice as wide and half as fine as the one before, and a dot of the picture reads one or two.
 *
 * A sheet is endless the way a globe is: what falls off behind her is where the new goes in ahead. So a step paints a
 * narrow strip, and turning round paints nothing. What goes by the eye isn't on them: the depth in the pictures, the
 * shadows, the light, and the dark under things (`paintFast.ts`, `SHEETS_GLSL`).
 *
 * `whatToPaint` and `SheetPlan` are pure.
 */
import * as THREE from 'three';
import { world, type WorldPoint } from '../../engine/world/coords';
import { SHEETS } from '../settings';
import { ONCE_FRAGMENT, ONCE_VERTEX, SHEET_TEXELS } from './paintFast';

const { side, move, count } = SHEETS;
const LAST = count - 1;
/** Dots she may be off the middle of a sheet before it moves up, and dots at its rim that aren't read. */
const SLACK = move * 0.75;
const RIM = 8;
/** How far round her each may be read, cm. */
export const SHEET_REACH: readonly number[] = Object.freeze(SHEET_TEXELS.map((texel) => (side / 2 - SLACK - RIM) * texel));
/** Seconds one sheet takes to come in over the next, and to go. */
const COMES = 0.25, GOES = 0.12;
/** Seconds from the first dot that is read off them until all are, or back. */
const TURNS = 0.2;
/** The most patches there can be of one sheet in one frame: two strips over its corner, and as many rows. */
const MOST = 16;
/** With fewer than this many of the finest there is no looking at them. */
const RESTING = 1;
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const;
const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** A stretch of a sheet to be painted: its columns and rows, and which dot of the island its first one is. */
export interface Patch {
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly high: number;
  readonly ix: number;
  readonly iz: number;
}

/** Dots of the island from ix, iz on, so many each way, as they lie on an endless sheet: up to four patches. */
export function patchesOf(ix: number, iz: number, wide: number, high: number): Patch[] {
  const out: Patch[] = [];
  for (let z = iz; z < iz + high;) {
    const y = mod(z, side), tall = Math.min(side - y, iz + high - z);
    for (let x = ix; x < ix + wide;) {
      const at = mod(x, side), broad = Math.min(side - at, ix + wide - x);
      out.push({ x: at, y, wide: broad, high: tall, ix: x, iz: z });
      x += broad;
    }
    z += tall;
  }
  return out;
}

/** Where one sheet lies, and how much of it is painted. In dots of its own, counted from the island's middle. */
export class SheetPlan {
  /** Its first dot. */
  ix = 0;
  iz = 0;
  /** Rows of it that are painted, of a painting under way. `side`: it is done. */
  rows = 0;
  /** It lies somewhere, and all of it can be looked at. Being painted anew it still can. */
  known = false;
  ready = false;

  constructor(readonly texel: number) {}

  forget(): void {
    this.known = this.ready = false;
    this.rows = 0;
  }

  /** Paint all of it anew, bit by bit, over what is there. */
  renew(): void {
    this.rows = 0;
  }

  /** Follow her. What has come into it on the side she goes to. */
  follow(at: WorldPoint): Patch[] {
    const cx = at.wx / this.texel - side / 2, cz = at.wz / this.texel - side / 2;
    if (this.known && Math.abs(cx - this.ix) <= SLACK && Math.abs(cz - this.iz) <= SLACK) return [];
    const ix = Math.round(cx / move) * move, iz = Math.round(cz / move) * move, dx = ix - this.ix, dz = iz - this.iz;
    // With more than half of it new it is begun again, a bit in each frame: a strip has to be there at once. At a Rush and 15 frames a second a strip is a sixth of the finest.
    const near = this.known && Math.abs(dx) + Math.abs(dz) <= side / 2;
    this.ix = ix;
    this.iz = iz;
    if (!near) {
      this.known = true;
      this.ready = false;
      this.rows = 0;
      return [];
    }
    const out: Patch[] = [];
    if (dx !== 0) out.push(...patchesOf(dx > 0 ? ix + side - dx : ix, iz, Math.abs(dx), side));
    // Less the corner the columns already did.
    if (dz !== 0) out.push(...patchesOf(dx < 0 ? ix - dx : ix, dz > 0 ? iz + side - dz : iz, side - Math.abs(dx), Math.abs(dz)));
    // The rows that are still to be painted are painted where they will lie then.
    return this.ready ? out : out.filter((p) => p.y < this.rows).map((p) => ({ ...p, high: Math.min(p.high, this.rows - p.y) }));
  }

  /** The next rows of a painting under way: at most so many dots. */
  goOn(dots: number): Patch[] {
    const high = Math.min(side - this.rows, Math.floor(dots / side));
    if (high <= 0) return [];
    // Rows as they lie on the sheet, whatever place of the island each is.
    const y = this.rows, z0 = this.iz + mod(y - this.iz, side), out: Patch[] = [];
    for (let row = 0; row < high;) {
      const iz = z0 + row >= this.iz + side ? z0 + row - side : z0 + row, tall = Math.min(high - row, this.iz + side - iz);
      out.push(...patchesOf(this.ix, iz, side, tall));
      row += tall;
    }
    this.rows += high;
    if (this.rows >= side) this.ready = true;
    return out;
  }
}

/** The finest sheet worth painting, going `speed` cm/s over the ground. `now`: the finest there is; a bit slower than that before one is taken up again. */
export function finestFor(speed: number, now: number): number {
  let k = 0;
  while (k < LAST && speed >= SHEET_TEXELS[k] * SHEETS.fast * (k < now ? 0.8 : 1)) k += 1;
  return k;
}

export class Sheets {
  readonly plans = SHEET_TEXELS.map((texel) => new SheetPlan(texel));
  readonly uniforms: Record<string, THREE.IUniform>;
  private readonly at = SHEET_TEXELS.map((_, k) => new THREE.Vector4(0, 0, 1 / (side * SHEET_TEXELS[k]), SHEET_REACH[k]));
  private readonly mid = new THREE.Vector2();
  private readonly comesIn = SHEET_REACH.map((reach) => reach * SHEETS.next);
  private target: THREE.WebGLArrayRenderTarget | null = null;
  private readonly blank = new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1);
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly material: THREE.ShaderMaterial;
  private readonly patches: THREE.Mesh;
  /** The finest sheet there is to look at. Between two whole numbers one is coming in over the other. */
  private finest = LAST;
  /** The finest that is worth painting. */
  private wanted = LAST;
  /** How much of the ground is read off them, 0..1: from her outward. The rest is worked out. */
  private turned = 0;
  private low = false;
  /** She is near enough to the ground for more than the widest to be worth it. */
  private near = false;
  /** What all of it was painted from. */
  private painted = '';
  private ease = 0;
  /** Dots painted in the last frame, and since the beginning: what it costs. */
  dots = 0;
  allDots = 0;

  /** `paint`: what the ground's shaders are handed. */
  constructor(private readonly paint: Record<string, THREE.IUniform>) {
    this.blank.needsUpdate = true;
    this.uniforms = {
      uSheets: { value: this.blank }, uLeans: { value: this.blank }, uSheetAt: { value: this.at }, uSheetIn: { value: this.comesIn }, uSheetMid: { value: this.mid }, uFinest: { value: LAST }, uSheetsTo: { value: 0 },
    };
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: ONCE_VERTEX, fragmentShader: ONCE_FRAGMENT, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { ...paint, uTexel: { value: 1 }, uFor: { value: new THREE.Vector2() } },
    });
    const geometry = new THREE.BufferGeometry(), corners = (size: number): THREE.BufferAttribute => new THREE.BufferAttribute(new Float32Array(MOST * 6 * size), size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', corners(3));
    geometry.setAttribute('aFrom', corners(2));
    this.patches = new THREE.Mesh(geometry, this.material);
    this.patches.frustumCulled = false;
    this.scene.add(this.patches);
    this.scene.matrixAutoUpdate = this.scene.matrixWorldAutoUpdate = false;
  }

  /** What they take on the chip, bytes. */
  get bytes(): number {
    return this.target === null ? 0 : side * side * 8 * count;
  }

  /** Is all of it there that is worth having? */
  get settled(): boolean {
    return this.finest <= this.wanted && this.plans.every((p, k) => k < this.wanted || (p.ready && p.rows >= side));
  }

  /** The chip has lost them, or the ground is another. */
  forget(): void {
    for (const p of this.plans) p.forget();
    this.finest = this.wanted = LAST;
    this.turned = 0;
  }

  /** Nothing is painted just now, and so nothing is read off them either. */
  rest(): void {
    this.turned = 0;
  }

  /** What the fine ground is to wear. */
  get shown(): 'sheets' | 'both' | 'each' {
    return this.turned >= 1 ? 'sheets' : this.turned > 0 ? 'both' : 'each';
  }

  /** Paint all of it anew, over what is there. */
  renew(): void {
    for (const p of this.plans) p.renew();
  }

  /** Once a frame: how high she is over the ground and how fast she goes over it. */
  update(above: number, speed: number, dt: number): void {
    this.wanted = finestFor(speed, this.finest);
    this.low = above < SHEETS.low[this.turned > 0 ? 1 : 0];
    this.near = above < SHEETS.from;
    this.ease += dt;
  }

  /** What it is all made from has changed: the pictures, how far round her they reach, or a mound. */
  private news(): string {
    const { uPhoto, uDeep, uShapeSide, uTexAt, uTexOver, uTexOut, uMatAt, uHeap, uSoil } = this.paint, v = (u: THREE.IUniform): string => (u.value as THREE.Vector4).toArray().map((n) => n.toFixed(3)).join();
    // While the pictures come up it is left as it is, and painted when they are there.
    const photo = uPhoto.value as number;
    if (photo > 0 && photo < 1 && this.painted !== '') return this.painted;
    return [photo, uDeep.value, uShapeSide.value, v(uTexAt), uTexOver.value, v(uTexOut), v(uMatAt), (uHeap.value as THREE.Vector3).z.toFixed(1), (uSoil.value as THREE.Texture).id].join('|');
  }

  /**
   * Before the picture is taken, and after everything has moved: paint what is missing round her. `x`, `z`: how far the eye
   * is from her along the ground, cm. The ground she is seen over is nearer to it than she is, so the sheets lie a bit that way.
   */
  draw(gl: THREE.WebGLRenderer, her: WorldPoint, x = 0, z = 0): void {
    const { plans, paint } = this, dt = this.ease;
    // Too fast to look at them, and nothing is read off them any more: what she flies over isn't painted for nothing. Only the widest two go on, for next to nothing, and so are there when she lands.
    const from = this.turned === 0 && (this.wanted > RESTING || !this.near) ? Math.max(this.wanted, LAST - 1) : this.wanted;
    this.mid.set(x, z).multiplyScalar(SHEETS.toEye).clampLength(0, SHEETS.toEye * 30);
    const mid = world(her.wx + this.mid.x, her.wz + this.mid.y);
    this.ease = 0;
    this.dots = 0;
    if (this.target === null) this.begin(gl);
    const news = this.news();
    if (news !== this.painted) {
      this.painted = news;
      this.reaches(paint);
      this.renew();
    }
    const was = { target: gl.getRenderTarget(), clear: gl.autoClear };
    gl.autoClear = false;
    // She has landed, and until all of it is there each picture is dear: then it is better done in a few of them.
    let left: number = this.low && this.turned === 0 ? THREE.MathUtils.clamp(SHEETS.hurry * dt, SHEETS.dots, SHEETS.most) : SHEETS.dots;
    // The widest first. Those that are only going, not gone, still follow her.
    for (let k = LAST; k >= Math.min(from, this.turned === 0 ? LAST : Math.floor(this.finest)); k -= 1) {
      const patches = plans[k].follow(mid);
      if (k >= from && plans[k].rows < side && left >= side) {
        const rows = plans[k].goOn(Math.min(left, side * side));
        left -= rows.reduce((n, p) => n + p.wide * p.high, 0);
        patches.push(...rows);
      }
      this.fill(gl, k, patches, her);
    }
    if (this.dots > 0) gl.setRenderTarget(was.target);
    gl.autoClear = was.clear;

    let there = LAST;
    while (there > this.wanted && plans[there - 1].ready && plans[there - 1].known) there -= 1;
    // Nobody sees one come in where none is looked at.
    this.finest = this.turned === 0 ? there : this.finest > there ? Math.max(there, this.finest - dt / COMES) : Math.min(there, this.finest + dt / GOES);
    // What isn't painted can't be waited for.
    for (let k = LAST; k > this.finest; k -= 1) if (!plans[k - 1].ready) this.finest = Math.max(this.finest, k);
    for (let k = 0; k < Math.min(this.wanted, Math.floor(this.finest)); k += 1) plans[k].forget();
    this.uniforms.uFinest.value = this.finest;
    // It takes all of them to begin with, and she is not to be above them or too fast for them from then on.
    const goes = this.low && this.wanted <= RESTING && (this.turned > 0 ? plans[LAST].ready : this.settled);
    this.turned = THREE.MathUtils.clamp(this.turned + (goes ? dt : -dt) / TURNS, 0, 1);
    this.uniforms.uSheetsTo.value = 0.5 * 700 ** this.turned;
    for (const [k, { texel }] of plans.entries()) {
      const wide = side * texel;
      this.at[k].x = her.wx / wide - Math.floor(her.wx / wide);
      this.at[k].y = her.wz / wide - Math.floor(her.wz / wide);
    }
  }

  private fill(gl: THREE.WebGLRenderer, k: number, patches: readonly Patch[], her: WorldPoint): void {
    if (patches.length === 0) return;
    const target = this.target as THREE.WebGLArrayRenderTarget, { uTexel, uFor } = this.material.uniforms, { texel } = this.plans[k];
    uTexel.value = texel;
    // As it is painted, so it looks from where it begins to be read. The last is plain: beyond it is the big sheet.
    const off = k === LAST ? 1000 : k === 0 ? SHEET_REACH[0] / 2 : SHEET_REACH[k - 1];
    (uFor.value as THREE.Vector2).set(off, Math.min(off, 200) + 4);
    const { geometry } = this.patches, position = geometry.getAttribute('position') as THREE.BufferAttribute, from = geometry.getAttribute('aFrom') as THREE.BufferAttribute;
    const shown = patches.slice(0, MOST), on = (dot: number): number => (dot / side) * 2 - 1;
    shown.forEach(({ x, y, wide, high, ix, iz }, i) => {
      const dx = (ix - x) * texel - her.wx, dz = (iz - y) * texel - her.wz;
      CORNERS.forEach(([u, v], c) => {
        position.setXYZ(i * 6 + c, on(x + u * wide), on(y + v * high), 0);
        from.setXY(i * 6 + c, dx, dz);
      });
      this.dots += wide * high;
      this.allDots += wide * high;
    });
    position.needsUpdate = from.needsUpdate = true;
    geometry.setDrawRange(0, shown.length * 6);
    // One picture for all of them: going from one to another is dear.
    gl.setRenderTarget(target, k);
    gl.render(this.scene, this.camera);
  }

  /** Where what is worked out for a dot differs from one sheet to the next, one gives way to the other all along, or it would show as a ring. */
  private reaches(paint: Record<string, THREE.IUniform>): void {
    const out = paint.uTexOut.value as THREE.Vector4, mat = paint.uMatAt.value as THREE.Vector4;
    const step = (a: number, b: number, d: number): number => THREE.MathUtils.smoothstep(d, a, b);
    const at = (d: number): number[] => [step(out.x, out.y, d), step(0.65 * mat.z, 1.05 * mat.z, d), step(out.z, out.w, d), step(0.68 * mat.w, 1.02 * mat.w, d), THREE.MathUtils.clamp((d - mat.x) / (0.25 * mat.x), 0, 1), step(16, 66, d)];
    SHEET_REACH.forEach((reach, k) => {
      const near = at(k === 0 ? reach / 2 : SHEET_REACH[k - 1]), far = at(k >= LAST - 1 ? 1000 : reach);
      this.comesIn[k] = near.some((n, i) => Math.abs(n - far[i]) > 0.02) ? (k === 0 ? reach / 2 : SHEET_REACH[k - 1]) : reach * SHEETS.next;
    });
  }

  private begin(gl: THREE.WebGLRenderer): void {
    const target = new THREE.WebGLArrayRenderTarget(side, side, count, { count: 2, depthBuffer: false, generateMipmaps: false });
    // three makes only the first of them a stack.
    target.textures[1] = target.textures[0].clone();
    for (const t of target.textures) {
      t.isRenderTargetTexture = true;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.minFilter = t.magFilter = THREE.LinearFilter;
    }
    this.target = target;
    this.uniforms.uSheets.value = target.textures[0];
    this.uniforms.uLeans.value = target.textures[1];
    this.forget();
    // three makes it again by itself, but with nothing on it.
    gl.domElement.addEventListener('webglcontextrestored', this.lost);
    this.gone = () => gl.domElement.removeEventListener('webglcontextrestored', this.lost);
  }

  private gone: () => void = () => undefined;
  private readonly lost = (): void => this.forget();

  /** The ground is painted another way: what they take on the chip is given back. */
  letGo(): void {
    this.gone();
    this.target?.dispose();
    this.target = null;
    this.uniforms.uSheets.value = this.uniforms.uLeans.value = this.blank;
    this.forget();
  }

  dispose(): void {
    this.letGo();
    this.blank.dispose();
    this.material.dispose();
    this.patches.geometry.dispose();
  }
}
