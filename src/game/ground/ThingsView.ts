/**
 * THE THINGS ON THE GROUND, DRAWN: every grain, pebble, twig bit and leaf scrap
 * near the ant, as a handful of shapes stamped many times over.
 *
 * Which things exist is `things.ts`'s business. This picks the squares in
 * sight, makes the missing ones a few at a time, and copies what is near enough
 * into the stamp lists. A thing shrinks into the ground as she leaves it
 * behind, small ones first, so nothing pops. What she could climb or bump into
 * goes no sooner than its size says; grains too low for that are gone twenty of
 * her lengths off (`LOOSE_LENGTHS`).
 */
import * as THREE from 'three';
import { world, type WorldPoint } from '../../engine/world/coords';
import { toLocal } from '../../engine/world/origin';
import { stableHash } from '../../engine/world/random';
import { lightInNest } from '../nest/nestLight';
import { castInto, SKY_SHARE, nearSunLoop } from './NearShadow';
import { byTheSea, shines, type Shines } from './shine';
import type { GroundPaint } from './paint';
import { LIGHT_GAIN } from './paintNumbers';
import { SCRAPS, SCRAP_THICK } from './scraps';
import { LOOSE_LENGTHS, WET } from '../settings';
import { isLoose, type ThingStore } from './thingStore';
import { SEE_THROUGH_DEFINES, SEE_THROUGH_HEAD, seeThroughTest, type SeeThrough } from './SeeThrough';
import { AT_SEEN, BALL, BITS, CLASSES, GONE, GRAINS, SCRAP, SHOOTS, STICK, STICK_TAPER, STRIDE, type SquareOfThings } from './things';
import { MATERIALS } from './materials';
import { LEVELS_GLSL, PICTURES_GLSL, REACH_UNIFORMS, reads } from './Pictures';
import { LAYER } from './tiles';

/** Share of the full distance each size is drawn to: grains, crumbs, bits. The same on every setting, because an ant can climb them. */
export const SIGHT: readonly [number, number, number] = [1.15, 1.1, 1];
/**
 * The balls, coarsest first: how many cuts an icosahedron's edge has, and how big one must look for it, its half size over
 * how far it is. The second is out of round by under half a point of a phone's screen where it takes over from the third.
 */
const BALLS: readonly (readonly [cuts: number, from: number])[] = [[1, 0], [2, 0.017], [3, 0.027], [5, 0.07]];

/** cm she may move before the lists are sorted again. Low and fast it is what she covers in `RESORT_FOR` seconds, but no more than `RESORT_MOST`. */
const RESORT = 1.1, RESORT_FOR = 0.08, RESORT_MOST = 3;
/** What making new squares may take of a frame, and the least and the most milliseconds of it. */
const MAKING = Object.freeze({ share: 0.06, least: 1, most: 4 });
/** While they are being made, this many milliseconds go by between one sorting and the next: every list is sorted and sent anew each time. */
const SORT_EVERY = 250;

interface Stamp {
  readonly mesh: THREE.InstancedMesh;
  readonly thing: THREE.InstancedBufferAttribute;
  readonly room: number;
  count: number;
}

/** Where among the stamps each sort is, after the balls. */
const FAR_STICK = 0, NEAR_STICK = 1, FIRST_SCRAP = 2, TUFT = FIRST_SCRAP + 4;

export class ThingsView {
  readonly group = new THREE.Group();
  private readonly stamps: Stamp[] = [];
  private readonly materials: THREE.Material[] = [];
  /** What each mesh wears, whole and thinned. */
  private readonly worn: { mesh: THREE.InstancedMesh; whole: THREE.Material; thinned: THREE.Material }[] = [];
  private readonly depths: THREE.MeshDepthMaterial[] = [];
  private readonly shades: THREE.BufferGeometry[] = [];
  /** Where it was last looked at from is among them. The shadow pass has no other way to know. */
  private readonly uniforms: ThingUniforms = { ant: { value: new THREE.Vector3() }, eye: { value: new THREE.Vector3() } };
  private readonly sight = { value: new THREE.Vector3() };
  private readonly squares: SquareOfThings[][] = [[], [], []];
  private readonly wanted: { size: number; ix: number; iz: number; d: number }[] = [];
  private readonly centre = [{ ix: NaN, iz: NaN }, { ix: NaN, iz: NaN }, { ix: NaN, iz: NaN }];
  private readonly anchor = { wx: 0, wz: 0, level: 0 };
  private sorted = { wx: NaN, wz: NaN, height: 0, ms: -Infinity };
  /** How far she may go from there before it is done again, cm. */
  private step: number = RESORT;
  private dirty = true;
  private clock = 0;
  /** Hers, cm. */
  private length = 1;
  /** How much of `LOOSE_LENGTHS` the grains too low to climb are drawn to. */
  private loose = 1;
  /** Things near her, in the picture or not. */
  count = 0;
  /** Goes up whenever the lists were written anew. */
  written = 0;

  constructor(private readonly store: ThingStore, private readonly paint: GroundPaint, private readonly see: SeeThrough['uniforms'] | null = null) {
    this.group.name = 'ground-things';
    this.sight.value.fromArray(SIGHT as unknown as number[]);
    const [ball, stick, scrap, tuft] = (['ball', 'stick', 'scrap', 'tuft'] as const).map((kind) => {
      const pair = [this.material(kind, false), this.material(kind, true)] as const;
      // By that Night Vision knows a stone from a straw (`scene/nightLook.ts`).
      for (const each of pair) each.name = kind;
      return pair;
    });
    // Their shades are thrown by the simplest shape that has the outline.
    const ballShade = ballShape(2), stickShade = stickShape(5, false);
    BALLS.forEach(([cuts], i) => this.stamp(ballShape(cuts), ball, i === 0 ? 2700 : i === BALLS.length - 1 ? 216 : 1260, i === 0 ? null : ballShade));
    this.stamp(stickShape(5, false), stick, 1200, stickShade);
    this.stamp(stickShape(8, true), stick, 160, stickShade);
    for (const s of SCRAPS) this.stamp(scrapShape(s), scrap, 330, scrapShade(s));
    this.stamp(tuftShape(), tuft, 90, null);
    this.shades.push(ballShade, stickShade);
  }

  /** `loose`: how far the grains too low to climb are drawn, as a share. */
  setAmount(loose: number): void {
    this.dirty ||= loose !== this.loose;
    this.loose = loose;
  }

  /** Put on the materials that can thin (`SeeThrough.ts`), or take them off. */
  thin(on: boolean): void {
    for (const w of this.worn) w.mesh.material = on ? w.thinned : w.whole;
  }

  private stamp(shape: THREE.BufferGeometry, [material, thinned]: readonly [THREE.Material, THREE.Material], room: number, shade: THREE.BufferGeometry | null): void {
    const mesh = new THREE.InstancedMesh(shape, material, room);
    this.worn.push({ mesh, whole: material, thinned });
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const thing = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(THREE.DynamicDrawUsage);
    shape.setAttribute('aThing', thing);
    // Its true size, so the far picture (`scene/TwoPass.ts`) can skip it.
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), CLASSES[BITS].far + 30);
    mesh.onBeforeRender = (_gl, _scene, camera) => { this.uniforms.eye.value.setFromMatrixPosition(camera.matrixWorld).sub(this.group.position); };
    mesh.receiveShadow = true;
    mesh.count = 0;
    this.group.add(mesh);
    if (shade !== null) castInto('near', mesh, shade, this.depth(material === this.materials[2]));
    this.stamps.push({ mesh, thing, room, count: 0 });
  }

  /**
   * Follow her. Returns true when the stamp lists were rewritten.
   * `above` is her height over the ground, cm; `speed` how fast she crosses it; `length` her own.
   */
  update(at: WorldPoint, height: number, above: number, speed: number, length: number, now: () => number): boolean {
    if (length !== this.length) this.dirty = true;
    this.length = length;
    this.look(at, above, speed);
    const began = now(), frame = began - this.clock;
    this.clock = began;
    // Nearest first, a little each frame.
    if (this.wanted.length > 0) {
      const until = began + Math.min(MAKING.most, Math.max(MAKING.least, frame * MAKING.share));
      do {
        const w = this.wanted.pop();
        if (w === undefined) break;
        this.squares[w.size].push(this.store.square(w.size, w.ix, w.iz));
        this.dirty = true;
      } while (now() < until);
    }
    const moved = Math.max(Math.abs(at.wx - this.sorted.wx), Math.abs(at.wz - this.sorted.wz), Math.abs(height - this.sorted.height));
    let wrote = false;
    const waits = this.wanted.length > 0 && began - this.sorted.ms < SORT_EVERY;
    const step = Math.min(RESORT_MOST, Math.max(RESORT, speed * RESORT_FOR));
    // Slow again, she needs far less listed ahead of her.
    if ((this.dirty && !waits) || this.step > step * 2 || !(moved < Math.max(this.step, above * 0.1))) {
      this.step = step;
      this.sort(at, height, began);
      wrote = true;
    }
    const p = toLocal(world(this.anchor.wx, this.anchor.wz));
    this.group.position.set(p.lx, this.anchor.level, p.lz);
    this.uniforms.ant.value.set(at.wx - this.anchor.wx, height - this.anchor.level, at.wz - this.anchor.wz);
    return wrote;
  }

  /** Which squares are in reach. Only does anything when she enters another square. */
  private look(at: WorldPoint, above: number, speed: number): void {
    for (let size = GRAINS; size <= BITS; size += 1) {
      const c = CLASSES[size];
      const span = c.pitch * c.places;
      const reach = c.far * this.sight.value.getComponent(size);
      const was = this.centre[size];
      // Out of sight from this high, or gone by in a blink. A little slack, so it doesn't flicker at the limit.
      const rest = above > reach || speed > reach * (Number.isNaN(was.ix) ? 5 : 6.5);
      const ix = rest ? NaN : Math.floor(at.wx / span), iz = rest ? NaN : Math.floor(at.wz / span);
      if (Object.is(was.ix, ix) && Object.is(was.iz, iz)) continue;
      was.ix = ix;
      was.iz = iz;
      this.dirty = true;
      for (let i = this.wanted.length - 1; i >= 0; i -= 1) if (this.wanted[i].size === size) this.wanted.splice(i, 1);
      const list = this.squares[size];
      list.length = 0;
      if (Number.isNaN(ix)) continue;
      const n = Math.ceil(reach / span) + 1;
      for (let dz = -n; dz <= n; dz += 1) {
        for (let dx = -n; dx <= n; dx += 1) {
          // Everything she could see from anywhere in this square, and one square more, ready before she needs it.
          const gx = Math.max(0, Math.abs(dx) - 1) * span, gz = Math.max(0, Math.abs(dz) - 1) * span;
          const d = Math.hypot(gx, gz);
          if (d > reach) continue;
          if (this.store.has(size, ix + dx, iz + dz)) list.push(this.store.square(size, ix + dx, iz + dz));
          else this.wanted.push({ size, ix: ix + dx, iz: iz + dz, d: d / reach });
        }
      }
    }
    if (this.wanted.length > 1) this.wanted.sort((a, b) => b.d - a.d);
  }

  /** Nothing is left to be made or listed where she was at the last `update`. */
  get settled(): boolean {
    return !this.dirty && this.wanted.length === 0;
  }

  /** Something was carried off or laid down: list everything anew. */
  touch(): void {
    this.dirty = true;
  }

  /** Make everything in reach now, behind the loading screen. */
  finish(): void {
    for (let w = this.wanted.pop(); w !== undefined; w = this.wanted.pop()) this.squares[w.size].push(this.store.square(w.size, w.ix, w.iz));
    this.dirty = true;
  }

  private sort(at: WorldPoint, height: number, ms: number): void {
    const { stamps, anchor } = this;
    // Whatever may come into sight before the next time.
    const slack = this.step * 1.5;
    this.dirty = false;
    this.written += 1;
    this.sorted = { wx: at.wx, wz: at.wz, height, ms };
    const loose = LOOSE_LENGTHS * this.loose * this.length, from = BALLS.map(([, big]) => big), balls = from.length;
    anchor.wx = Math.round(at.wx);
    anchor.wz = Math.round(at.wz);
    anchor.level = Math.round(height);
    for (const s of stamps) s.count = 0;
    this.count = 0;
    for (let size = GRAINS; size <= BITS; size += 1) {
      const share = this.sight.value.getComponent(size), half = (CLASSES[size].pitch * CLASSES[size].places) / 2;
      // Nearest first: in thick litter there are more than there is room for, and she may be on her way up any of those close by.
      const far = (sq: SquareOfThings): number => (sq.x + half - at.wx) ** 2 + (sq.z + half - at.wz) ** 2;
      this.squares[size].sort((a, b) => far(a) - far(b));
      for (const sq of this.squares[size]) {
        const d = sq.data;
        const bx = sq.x - at.wx, by = sq.level - height, bz = sq.z - at.wz;
        for (let i = 0, o = 0; i < sq.count; i += 1, o += STRIDE) {
          const dx = bx + d[o + 9], dy = by + d[o + 10], dz = bz + d[o + 11];
          const d2 = dx * dx + dy * dy + dz * dz;
          const form = sq.form[i];
          if (form === GONE) continue;
          let seen = d[o + AT_SEEN] * share;
          if (seen > loose && isLoose(form, d, o)) seen = loose;
          if (d2 > (seen + slack) ** 2) continue;
          let which: number;
          if (form === BALL || form === STICK) {
            // How big it looks: half its size over how far it is. The eye may be a couple of centimetres nearer than she is.
            const big = Math.hypot(d[o], d[o + 1], d[o + 2]) / Math.max(0.6, Math.sqrt(d2) - 1.6);
            if (form === STICK) which = balls + (big > 0.016 ? NEAR_STICK : FAR_STICK);
            else for (which = balls - 1; which > 0 && big <= from[which]; ) which -= 1;
          } else which = balls + (form === SHOOTS ? TUFT : FIRST_SCRAP + form - SCRAP);
          let s = stamps[which];
          if (s.count >= s.room) {
            if ((which > 0 && which < balls) || which === balls + NEAR_STICK) s = stamps[which - 1];
            if (s.count >= s.room) continue;
          }
          const m = s.mesh.instanceMatrix.array as Float32Array, tint = (s.mesh.instanceColor as THREE.InstancedBufferAttribute).array as Float32Array, t = s.thing.array as Float32Array;
          const k = s.count * 16;
          m[k] = d[o];
          m[k + 1] = d[o + 1];
          m[k + 2] = d[o + 2];
          m[k + 4] = d[o + 3];
          m[k + 5] = d[o + 4];
          m[k + 6] = d[o + 5];
          m[k + 8] = d[o + 6];
          m[k + 9] = d[o + 7];
          m[k + 10] = d[o + 8];
          m[k + 12] = sq.x - anchor.wx + d[o + 9];
          m[k + 13] = sq.level - anchor.level + d[o + 10];
          m[k + 14] = sq.z - anchor.wz + d[o + 11];
          m[k + 15] = 1;
          const j = s.count * 3, q = s.count * 4;
          tint[j] = d[o + 12];
          tint[j + 1] = d[o + 13];
          tint[j + 2] = d[o + 14];
          t[q] = seen;
          t[q + 1] = d[o + 16];
          t[q + 2] = d[o + 17];
          t[q + 3] = d[o + 18];
          s.count += 1;
        }
      }
    }
    const { contact } = this.paint;
    contact.begin(at.wx, at.wz);
    for (const list of this.squares) for (const sq of list) contact.add(sq);
    for (const { square } of this.store.lying.values()) contact.add(square);
    contact.end();
    for (const s of stamps) {
      s.mesh.count = s.count;
      s.mesh.visible = s.count > 0;
      this.count += s.count;
      upload(s.mesh.instanceMatrix, s.count * 16);
      upload(s.mesh.instanceColor as THREE.InstancedBufferAttribute, s.count * 3);
      upload(s.thing, s.count * 4);
    }
  }

  private material(kind: ThingShape, thins: boolean): THREE.MeshLambertMaterial {
    const material = thingMaterial(kind, this.paint, this.uniforms, thins ? this.see : undefined);
    this.materials.push(material);
    return material;
  }

  private depth(stick: boolean): THREE.MeshDepthMaterial {
    return (this.depths[stick ? 1 : 0] ??= thingDepth(stick, this.uniforms));
  }

  get triangles(): number {
    return this.stamps.reduce((sum, s) => sum + (s.mesh.count * (s.mesh.geometry.getIndex() as THREE.BufferAttribute).count) / 3, 0);
  }

  get draws(): number {
    return this.stamps.filter((s) => s.mesh.count > 0).length;
  }

  /** The ground changed: forget every square and start again. */
  reset(): void {
    for (const c of this.centre) c.ix = NaN;
    this.squares.forEach((l) => { l.length = 0; });
    this.wanted.length = 0;
    this.dirty = true;
  }

  dispose(): void {
    for (const s of this.stamps) {
      s.mesh.geometry.dispose();
      s.mesh.dispose();
    }
    for (const m of this.materials) m.dispose();
    for (const m of this.depths) m?.dispose();
    for (const g of this.shades) g.dispose();
    this.group.removeFromParent();
  }
}

export type ThingShape = 'ball' | 'stick' | 'scrap' | 'tuft';

/**
 * How each takes water (`shine.ts`): a grain of sand and a pebble are smooth and shine wet; a crumb of soil, moss, a bit of twig and a scrap of dead leaf
 * only get darker, with next to no light on them; a tuft is green and takes the dew as well.
 */
const WET_THINGS: Readonly<Record<ThingShape, Shines>> = Object.freeze({
  ball: { takes: '( what == 1 || what == 2 ? 1.0 : 0.25 )', soaked: byTheSea, rough: `( what == 1 || what == 2 ? ${WET.rough.pebble.toFixed(3)} : 0.6 )`, darkens: 0.9 },
  stick: { takes: '0.25', soaked: byTheSea, rough: 0.6, darkens: 0.9 },
  scrap: { takes: '0.3', soaked: byTheSea, rough: 0.55, darkens: 0.9 },
  tuft: { takes: '0.9', dew: 0.9, soaked: byTheSea, rough: WET.rough.leaf, darkens: 0.25 },
});

/** Her place and the eye's, from where the lists are written from. */
export interface ThingUniforms {
  readonly ant: { value: THREE.Vector3 };
  readonly eye: { value: THREE.Vector3 };
}

const TURNED_BY = 'vec3 turnedBy(vec3 v, vec4 q) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }';
const TURN_VERTEX = `
          #ifdef TURNED
            attribute vec4 aTurn;
            varying vec4 vTurn;
            ${TURNED_BY}
          #endif`;
/** From the world to the way the thing lay at first, and back. */
const TURN_FRAGMENT = `
          #ifdef TURNED
            varying vec4 vTurn;
            ${TURNED_BY}
            #define INWARD(v) turnedBy(v, vec4(-vTurn.xyz, vTurn.w))
            #define OUTWARD(v) turnedBy(v, vTurn)
          #else
            #define INWARD(v) (v)
            #define OUTWARD(v) (v)
          #endif`;

/**
 * What a thing is drawn with. `see`: it can go see-through; null when there is no camera to hide her from. `turned`: things
 * that don't lie as nature laid them, each with the turn it has made since (`aTurn`), so that a pebble keeps its own grain
 * however it is held.
 */
export function thingMaterial(kind: ThingShape, paint: GroundPaint, own: ThingUniforms, see?: SeeThrough['uniforms'] | null, turned = false): THREE.MeshLambertMaterial {
  const thins = see !== undefined;
  const material = new THREE.MeshLambertMaterial({ fog: true, side: kind === 'tuft' || kind === 'scrap' ? THREE.DoubleSide : THREE.FrontSide });
  material.customProgramCacheKey = () => `dominion:things:17:${kind}`;
  material.defines = { ...(thins ? SEE_THROUGH_DEFINES : {}), ...(turned ? { TURNED: '' } : {}) };
  material.onBeforeCompile = (shader) => {
    for (const u of ['uTiles', 'uPhoto', 'uDeep', 'uHer', 'uDepthTo', 'uSoil', 'uDryLeaf', 'uBark', 'uLava', 'uGrass', 'uMoss', 'uRelief', ...REACH_UNIFORMS]) shader.uniforms[u] = paint.uniforms[u];
    if (thins) Object.assign(shader.uniforms, see);
    shader.uniforms.uAnt = own.ant;
    shader.uniforms.uEye = own.eye;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aThing;
        uniform vec3 uAnt;
        uniform vec3 uEye;
        varying vec3 vFrom;
        attribute vec2 aRoll;
        varying vec2 vRoll;
        varying float vAbove;
        varying float vBed;
        varying float vWhat;
        ${TURN_VERTEX}`)
      .replace('#include <beginnormal_vertex>', kind === 'stick'
        ? 'float sEnd = position.y > 0.5 ? 1.0 : 0.0; float sThin = mix(1.0, ' + STICK_TAPER + ', sEnd);\nvec3 objectNormal = vec3(normal.x, normal.y / aThing.w, normal.z);'
        : '#include <beginnormal_vertex>')
      .replace('#include <begin_vertex>', `
        vec3 transformed = position;
        ${kind === 'stick' ? 'transformed = vec3(position.x * sThin, sEnd + aRoll.x * aThing.w * sThin, position.z * sThin);' : ''}
        // Smaller with distance from her, and gone where the eye itself is far off.
        transformed *= 1.0 - smoothstep(0.7, 1.0, max(distance(instanceMatrix[3].xyz, uAnt), 0.5 * distance(instanceMatrix[3].xyz, uEye)) / aThing.x);
        vFrom = mat3(instanceMatrix) * transformed;
        vAbove = vFrom.y - aThing.z;
        vWhat = aThing.y + 0.5;
        vRoll = ${kind === 'stick' ? 'vec2(aRoll.y * length(instanceMatrix[0].xyz) * 6.0, transformed.y * length(instanceMatrix[1].xyz))' : 'aRoll'};
        vBed = ${kind === 'stick' ? 'length(instanceMatrix[0].xyz) * 1.6' : kind === 'scrap' ? 'aThing.w * 0.12' : 'aThing.w * 0.55'};
        #ifdef TURNED
          vTurn = aTurn;
          vFrom = turnedBy(vFrom, vec4(-aTurn.xyz, aTurn.w));
        #endif
        vFrom += instanceColor * 97.0;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uTiles;
        uniform sampler2D uSoil;
        uniform sampler2D uDryLeaf;
        uniform sampler2D uBark;
        uniform sampler2D uLava;
        uniform sampler2D uGrass;
        uniform sampler2D uMoss;
        ${PICTURES_GLSL}
        varying vec3 vFrom;
        varying vec2 vRoll;
        varying float vAbove;
        varying float vBed;
        varying float vWhat;
        vec3 bump = vec3(0.0);
        ${TURN_FRAGMENT}
        /** The grain at a point, and what it comes to on average where only plain colours are. */
        vec4 grain(vec2 at, float layer) { return bare < 1.0 ? mix(texture(uTiles, vec3(at, layer)), vec4(0.502, 0.502, 0.5, 0.5), bare) : vec4(0.502, 0.502, 0.5, 0.5); }
        ${SEE_THROUGH_HEAD}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${seeThroughTest(null)}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        int what = int(vWhat);
        ${LEVELS_GLSL}
        ${DETAIL[kind]}
        diffuseColor.rgb *= ${(LIGHT_GAIN * 0.62).toFixed(2)} * mix(0.32, 1.0, smoothstep(-0.02, max(vBed, 0.02), vAbove));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + (viewMatrix * vec4(OUTWARD(bump), 0.0)).xyz);
        if (uPhoto > 0.0) normal = raised(normal, -vViewPosition, rise * uPhoto);`)
      .replace('#include <lights_fragment_begin>', nearSunLoop('1.0'))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${SKY_SHARE}`);
    lightInNest(shader);
    shines(shader, WET_THINGS[kind]);
  };
  material.shadowSide = THREE.FrontSide;
  return material;
}

/** What the shadow maps draw: the same shapes, shrinking the same way. */
export function thingDepth(stick: boolean, own: ThingUniforms): THREE.MeshDepthMaterial {
  const material = new THREE.MeshDepthMaterial();
  material.customProgramCacheKey = () => `dominion:things:depth:1:${stick}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uAnt = own.ant;
    shader.uniforms.uEye = own.eye;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aThing;\nuniform vec3 uAnt;\nuniform vec3 uEye;${stick ? '\nattribute vec2 aRoll;' : ''}`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = position;
        ${stick ? `float sEnd = position.y > 0.5 ? 1.0 : 0.0;
        float sThin = mix(1.0, ${STICK_TAPER}, sEnd);
        transformed = vec3(position.x * sThin, sEnd + aRoll.x * aThing.w * sThin, position.z * sThin);` : ''}
        transformed *= 1.0 - smoothstep(0.7, 1.0, max(distance(instanceMatrix[3].xyz, uAnt), 0.5 * distance(instanceMatrix[3].xyz, uEye)) / aThing.x);`);
  };
  return material;
}

export function upload(a: THREE.BufferAttribute, used: number): void {
  a.clearUpdateRanges();
  if (used === 0) return;
  a.addUpdateRange(0, used);
  a.needsUpdate = true;
}

/** How bright a middling crumb's own colour is, and how wide the bark is laid on a twig bit and on a curl of bark, cm. */
const MIDDLING = '0.09';
const TWIG_WIDE = '1.60';
const CURL_WIDE = '2.40';
/** The rock's picture on a pebble, cm. */
const PEBBLE_WIDE = (MATERIALS.lava.close as readonly number[])[0].toFixed(2);

/**
 * What each shape's surface looks like close to: `what` is `LOOK` in
 * `things.ts`. Rough things read the ground's own grain pictures, laid on from
 * whichever side they face.
 */
const DETAIL = {
  ball: /* glsl */ `
          {
            vec3 face = abs(INWARD(inverseTransformDirection(normalize(vNormal), viewMatrix)));
            vec2 q = face.y >= max(face.x, face.z) ? vFrom.xz : face.x >= face.z ? vFrom.zy : vFrom.xy;
            // How far along the picture the next pixel is. Asked of the whole ball: q jumps where one side's laying meets another's.
            vec3 nx = dFdx(vFrom), ny = dFdy(vFrom);
            vec2 qx = face.y >= max(face.x, face.z) ? nx.xz : face.x >= face.z ? nx.zy : nx.xy, qy = face.y >= max(face.x, face.z) ? ny.xz : face.x >= face.z ? ny.zy : ny.xy;
            float layer = what == 0 ? ${LAYER.fineSoil}.0 : what == 4 ? ${LAYER.fineLitter}.0 : ${LAYER.fineRock}.0;
            float rough = what == 0 ? 0.75 : what == 1 ? 0.2 : what == 2 ? 0.55 : what == 4 ? 0.8 : 0.15;
            float wide = clamp(vBed * 9.0, 0.7, 4.0);
            vec4 t = grain(q / wide, layer);
            vec2 g = (t.rg * 2.0 - 1.004) * rough;
            // Broad dents, so no pebble is a perfect egg.
            vec4 dent = grain(q / (wide * 5.0) + 0.37, ${LAYER.lumps}.0);
            g += (dent.rg * 2.0 - 1.004) * (what == 1 ? 0.35 : 0.8);
            bump = face.y >= max(face.x, face.z) ? vec3(-g.x, 0.0, -g.y) : face.x >= face.z ? vec3(0.0, -g.y, -g.x) : vec3(-g.x, -g.y, 0.0);
            float speck = 0.6 * t.a + 0.4 * t.b;
            vec3 plain = diffuseColor.rgb;
            diffuseColor.rgb *= mix(1.0, 0.45 + 1.1 * speck, what == 1 ? 0.35 : 0.85);
            // A crumb is a lump of the soil it lies on.
            if (uPhoto > 0.0 && what == 0) {
              vec3 average = averageOf(uSoil);
              float light = dot(plain, vec3(0.4, 0.4, 0.2)) / ${MIDDLING};
              diffuseColor.rgb = mix(diffuseColor.rgb, average * ${(MATERIALS.soil.lift / 0.62).toFixed(3)} * mix(1.0, light, 0.6) * (0.45 + 1.1 * speck), uPhoto * 0.75);
            }
            // A cushion of moss: hundreds of little shoots, each standing up from it.
            if (uPhoto > 0.0 && what == 4) {
              vec3 average = averageOf(uMoss), pic = average;
              if (pics > 0.0) pic = mix(average, laid(${reads('moss')}, q / ${MATERIALS.moss.repeat.toFixed(2)}, qx / ${MATERIALS.moss.repeat.toFixed(2)}, qy / ${MATERIALS.moss.repeat.toFixed(2)}, ${MATERIALS.moss.repeat.toFixed(2)}, pics * 1.0), pics);
              bump *= 1.0 - 0.6 * uPhoto * stands * pics;
              diffuseColor.rgb = mix(diffuseColor.rgb, mix(plain * 1.35 * against(pic, average), pic * ${(MATERIALS.moss.lift / 0.62).toFixed(3)}, ${MATERIALS.moss.own.toFixed(2)}), uPhoto);
            }
            // Cut off a worm: on its back the ringed skin, and all round smooth and paler where it was cut.
            if (what == 10) {
              vec3 own = INWARD(inverseTransformDirection(normalize(vNormal), viewMatrix));
              float skin = smoothstep(0.1, 0.5, own.y), ring = fract(vFrom.z / 0.15), groove = 1.0 - smoothstep(0.0, 0.16, min(ring, 1.0 - ring));
              vec3 flesh = vec3(0.72, 0.4, 0.33);
              diffuseColor.rgb = mix(flesh * (0.86 + 0.2 * speck), plain * (0.85 + 0.3 * speck) * (1.0 - 0.45 * groove), skin);
              bump = mix(bump * 0.35, vec3(0.0, 0.0, (ring - 0.5) * 0.5) * groove, skin);
            }
            // A pebble is a bit of lava rock, but for the pale ones, which are shell and coral.
            if (uPhoto > 0.0 && what == 2) {
              vec3 average = averageOf(uLava), pic = average;
              if (pics > 0.0) pic = mix(average, laid(${reads('lava')}, q / ${PEBBLE_WIDE}, qx / ${PEBBLE_WIDE}, qy / ${PEBBLE_WIDE}, ${PEBBLE_WIDE}, pics * 0.5), pics);
              float lava = 1.0 - smoothstep(0.3, 0.55, plain.g);
              diffuseColor.rgb = mix(diffuseColor.rgb, plain * against(pic, average) * mix(1.0, 0.45 + 1.1 * speck, 0.45), uPhoto * mix(0.35, 1.0, lava));
            }
          }`,
  stick: /* glsl */ `
          {
            vec4 t = grain(vec2(vRoll.x * 0.16, vRoll.y * 0.045), ${LAYER.fineLitter}.0);
            float line = 0.5 + 0.5 * (1.0 - bare) * sin(vRoll.x * (what == 6 ? 40.0 : 14.0) + t.a * 5.0);
            vec3 plain = diffuseColor.rgb;
            diffuseColor.rgb *= what == 6 ? 0.78 + 0.3 * line : 0.5 + 0.45 * line + 0.4 * t.b;
            // Twig bits are bark, laid small.
            if (uPhoto > 0.0 && what == 5) {
              vec2 at = vec2(vRoll.x, -vRoll.y) / ${TWIG_WIDE} + vColor.rg * 37.0;
              vec3 average = averageOf(uBark), pic = average;
              if (pics > 0.0) pic = mix(average, laid(${reads('bark')}, at, dFdx(at), dFdy(at), ${TWIG_WIDE}, pics * 1.0), pics);
              diffuseColor.rgb = mix(diffuseColor.rgb, mix(plain * 0.95 * against(pic, average), pic * ${(MATERIALS.bark.lift / 1.8).toFixed(3)}, ${(MATERIALS.bark.own * 0.6).toFixed(3)}), uPhoto);
            }
            // A straw is a blade of grass gone dry: its veins, in its own colour.
            if (uPhoto > 0.0 && what == 6) {
              vec3 average = averageOf(uGrass), pic = average;
              if (pics > 0.0) pic = mix(average, texture(uGrass, vec2(vRoll.x, -vRoll.y) / ${MATERIALS.grass.repeat.toFixed(2)} + vColor.rg * 37.0).rgb, pics);
              diffuseColor.rgb = mix(diffuseColor.rgb, plain * 0.93 * dot(against(pic, average), vec3(0.3, 0.6, 0.1)), uPhoto);
            }
          }`,
  scrap: /* glsl */ `
          {
            vec2 l = vRoll;
            float rib = (1.0 - bare) * (1.0 - smoothstep(0.02, 0.07, abs(l.x)));
            float side = abs(fract((l.y - abs(l.x) * 0.75) * 7.0) - 0.5) * 2.0;
            vec4 t = grain(vFrom.xz * 0.21, ${LAYER.fineLitter}.0);
            float blotch = 0.55 + 0.65 * t.a;
            float veins = mix(0.72 + 0.34 * smoothstep(0.0, 0.25, side), 1.02, bare);
            vec3 plain = diffuseColor.rgb;
            diffuseColor.rgb *= blotch * veins + rib * 0.35;
            if (uPhoto > 0.0) {
              // vRoll is along the scrap, whose length is 1; its real length is in how it beds.
              vec2 at = vRoll * (vBed / 0.12), ax = dFdx(at), ay = dFdy(at);
              vec3 look;
              if (what == 8) {
                // A bit of shell: its own pale colour, and no rib.
                look = plain * (0.82 + 0.3 * t.a);
              } else if (what == 9) {
                // A curl of bark, its grain running along the gutter.
                vec3 average = averageOf(uBark), pic = average;
              if (pics > 0.0) pic = mix(average, laid(${reads('bark')}, vec2(at.x, -at.y) / ${CURL_WIDE} + vColor.rg * 37.0, vec2(ax.x, -ax.y) / ${CURL_WIDE}, vec2(ay.x, -ay.y) / ${CURL_WIDE}, ${CURL_WIDE}, pics * 1.0), pics);
                look = mix(plain * against(pic, average), pic * ${(MATERIALS.bark.lift / 1.8).toFixed(3)}, ${MATERIALS.bark.own.toFixed(3)});
              } else {
                vec3 average = averageOf(uDryLeaf), pic = average;
              if (pics > 0.0) pic = mix(average, laid(${reads('dryLeaf')}, at / ${MATERIALS.dryLeaf.repeat.toFixed(2)} + vColor.rg * 37.0, ax / ${MATERIALS.dryLeaf.repeat.toFixed(2)}, ay / ${MATERIALS.dryLeaf.repeat.toFixed(2)}, ${MATERIALS.dryLeaf.repeat.toFixed(2)}, pics * 1.0), pics);
                look = mix(plain * against(pic, average), pic * ${(MATERIALS.dryLeaf.lift / 1.8).toFixed(3)}, ${MATERIALS.dryLeaf.own.toFixed(3)}) * (veins + rib * 0.35);
              }
              diffuseColor.rgb = mix(diffuseColor.rgb, look, uPhoto);
            }
            if (!gl_FrontFacing) diffuseColor.rgb *= 0.8;
          }`,
  tuft: /* glsl */ `
          diffuseColor.rgb *= 0.55 + 1.1 * vRoll.y;`,
} as const;

/** An even ball. `cuts` is how many pieces each edge of an icosahedron is cut into. Sized so its flats and corners miss the true ball by the same amount. */
export function ballShape(cuts: number): THREE.BufferGeometry {
  const rough = new THREE.IcosahedronGeometry(1, cuts - 1);
  const p = rough.getAttribute('position');
  const seen = new Map<string, number>();
  const corners: number[] = [], index: number[] = [];
  let least = 1;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 1) {
    a.fromBufferAttribute(p, i).normalize();
    const key = `${a.x.toFixed(4)},${a.y.toFixed(4)},${a.z.toFixed(4)}`;
    let at = seen.get(key);
    if (at === undefined) {
      at = corners.length / 3;
      seen.set(key, at);
      corners.push(a.x, a.y, a.z);
    }
    index.push(at);
  }
  for (let i = 0; i < index.length; i += 3) {
    a.fromArray(corners, index[i] * 3);
    b.fromArray(corners, index[i + 1] * 3);
    c.fromArray(corners, index[i + 2] * 3);
    least = Math.min(least, a.add(b).add(c).divideScalar(3).length());
  }
  rough.dispose();
  const out = new THREE.BufferGeometry();
  const size = 2 / (1 + least);
  out.setAttribute('normal', new THREE.Float32BufferAttribute(corners, 3));
  out.setAttribute('position', new THREE.Float32BufferAttribute(corners.map((v) => v * size), 3));
  out.setAttribute('aRoll', new THREE.Float32BufferAttribute(new Float32Array((corners.length / 3) * 2), 2));
  out.setIndex(index);
  return out;
}

/**
 * A round bar with round ends. y is 0 at the thick end and 1 at the thin one;
 * aRoll.x is how far a corner sticks out past its end, in thicknesses, and aRoll.y is
 * how far round it is.
 */
export function stickShape(sides: number, roundEnds: boolean): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], index: number[] = [];
  const size = 2 / (1 + Math.cos(Math.PI / sides));
  const rings: (readonly [number, number])[] = roundEnds
    ? [[0, -90], [0, -45], [0, 0], [1, 0], [1, 45], [1, 90]]
    : [[0, -90], [0, 0], [1, 0], [1, 90]];
  for (const [end, tilt] of rings) {
    const c = Math.cos((tilt * Math.PI) / 180), s = Math.sin((tilt * Math.PI) / 180);
    for (let k = 0; k <= sides; k += 1) {
      const a = (k / sides) * Math.PI * 2;
      pos.push(Math.cos(a) * c * size, end, Math.sin(a) * c * size);
      nrm.push(Math.cos(a) * c, s, Math.sin(a) * c);
      uv.push(s, k / sides);
    }
  }
  const w = sides + 1;
  for (let r = 0; r + 1 < rings.length; r += 1) {
    for (let k = 0; k < sides; k += 1) {
      const a = r * w + k, b = a + 1, c = a + w, d = c + 1;
      if (r > 0) index.push(a, c, b);
      if (r + 2 < rings.length) index.push(b, c, d);
      if (r === 0) index.push(a, c, b);
      if (r + 2 === rings.length && r > 0) continue;
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('aRoll', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(index);
  return out;
}

/** A leaf scrap: its upper side, seen from below as well, and a rim, so it is thick enough to see from beside it. */
export function scrapShape(s: (typeof SCRAPS)[number]): THREE.BufferGeometry {
  const flat = new THREE.BufferGeometry();
  flat.setAttribute('position', new THREE.Float32BufferAttribute(s.corners, 3));
  flat.setIndex(Array.from(s.triangles));
  flat.computeVertexNormals();
  const n = flat.getAttribute('normal');
  const count = s.corners.length / 3;
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], index: number[] = [];
  // The upper side is drawn double. The under side's corners are only there for the rim to reach down to.
  for (const side of [1, -1]) {
    for (let i = 0; i < count; i += 1) {
      const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i), up = side * SCRAP_THICK * 0.5;
      pos.push(s.corners[i * 3] + nx * up, s.corners[i * 3 + 1] + ny * up, s.corners[i * 3 + 2] + nz * up);
      nrm.push(nx, ny, nz);
      uv.push(s.corners[i * 3], s.corners[i * 3 + 2]);
    }
  }
  index.push(...s.triangles);
  const middle = new THREE.Vector3(), out_ = new THREE.Vector3();
  s.rim.forEach((a, k) => {
    const b = s.rim[(k + 1) % s.rim.length];
    middle.set((s.corners[a * 3] + s.corners[b * 3]) / 2, 0, (s.corners[a * 3 + 2] + s.corners[b * 3 + 2]) / 2);
    // Out of the sheet: square to the edge, away from the middle.
    out_.set(s.corners[b * 3 + 2] - s.corners[a * 3 + 2], 0, s.corners[a * 3] - s.corners[b * 3]);
    if (out_.dot(middle) < 0) out_.negate();
    out_.normalize();
    const at = pos.length / 3;
    for (const v of [a, b, a + count, b + count]) {
      pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
      nrm.push(out_.x, out_.y, out_.z);
      uv.push(uv[v * 2], uv[v * 2 + 1]);
    }
    // The rim runs one way round with the upper side up.
    index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
  });
  flat.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('aRoll', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(index);
  return out;
}

/** What throws a scrap's shade: its sheet, without the rim. */
export function scrapShade(s: (typeof SCRAPS)[number]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(s.corners, 3));
  out.setIndex(Array.from(s.triangles));
  return out;
}

/** Moss: a crowd of little starry shoots standing on a cushion. aRoll.y is 0 at the foot and 1 at the tip. */
function tuftShape(): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], index: number[] = [];
  const shoots = 12;
  for (let i = 0; i < shoots; i += 1) {
    const out = Math.sqrt((i + 0.5) / shoots) * 0.92, turn = i * 2.39996;
    const x = Math.cos(turn) * out, z = Math.sin(turn) * out;
    const foot = Math.sqrt(Math.max(0, 1 - out * out)) * 0.96;
    const tall = 0.42 + 0.5 * stableHash(i, 1, 77);
    for (let ring = 0; ring < 3; ring += 1) {
      const y = foot + tall * (0.12 + 0.3 * ring);
      const reach = 0.22 - 0.04 * ring;
      for (let k = 0; k < 4; k += 1) {
        const a = turn + ring * 0.8 + (k / 4) * Math.PI * 2;
        const c = Math.cos(a), s = Math.sin(a);
        const at = pos.length / 3;
        const low = (0.15 + 0.28 * ring), high = low + 0.3;
        pos.push(x + s * 0.045, y, z - c * 0.045, x - s * 0.045, y, z + c * 0.045, x + c * reach + x * 0.05, y + tall * 0.42, z + s * reach + z * 0.05);
        for (let v = 0; v < 3; v += 1) nrm.push(c * 0.4, 0.9, s * 0.4);
        uv.push(0, low, 0, low, 0, high);
        index.push(at, at + 1, at + 2);
      }
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('aRoll', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(index);
  return out;
}

