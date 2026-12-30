/**
 * WHAT A NEST LOOKS LIKE: its walls, and its mound where the fine ground doesn't
 * reach.
 *
 * Round the ant the mound is part of the fine ground (`ground/GroundMesh.ts`),
 * which leaves a round hole at each mouth (`paint.ts`, HOLES). The walls begin
 * under the edge of that hole. Farther off than the fine ground a mound of its own
 * lies on the island's big sheet, painted by the same code.
 *
 * The walls wear the soil's picture, laid on from three sides, and the same grain
 * as the ground outside.
 */
import * as THREE from 'three';
import { toLocal } from '../../engine/world/origin';
import type { GroundPaint, Hole } from '../ground/paint';
import { SPARING_GLSL } from '../ground/paintFast';
import { LIGHT_GAIN } from '../ground/paintNumbers';
import { MATERIALS } from '../ground/materials';
import { nearSunLoop, SKY_SHARE } from '../ground/NearShadow';
import { shines } from '../ground/shine';
import { WET } from '../settings';
import { LEVELS_GLSL, PICTURES_GLSL, REACH_UNIFORMS, reads } from '../ground/Pictures';
import { LAYER } from '../ground/tiles';
import type { Nest } from './Nest';
import { lightInNest } from './nestLight';
import { mouthBar, type Mouth } from './plan';
import type { Skin } from './skin';

/** From outside only the lumps this near a mouth can be seen, cm. */
const LOOKED_INTO = 27;
/** The hole in the drawn ground is this much smaller than where the wall's rim begins, cm, so that nothing shows between them. */
const LAP = 0.12;
/** The far mound: rings, and corners round each. */
const RINGS = 16, ROUND = 40;

const colour = (hex: number): string => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)})`;
};
const num = (n: number): string => n.toFixed(3);

interface Lump {
  readonly mesh: THREE.Mesh;
  /** Whether it can be seen through a mouth. */
  readonly shows: boolean;
}

/**
 * What walls and a far mound wear. The same for every nest and kept from one to the next: with the last thing that wears it
 * the chip forgets a shader, and would stand still building it again.
 */
export class NestCoats {
  readonly wall: THREE.Material;
  readonly mound: THREE.Material;

  constructor(paint: GroundPaint) {
    this.wall = wallMaterial(paint);
    this.mound = moundMaterial(paint);
  }

  dispose(): void {
    this.wall.dispose();
    this.mound.dispose();
  }
}

export class NestView {
  readonly group = new THREE.Group();
  readonly walls = new THREE.Group();
  /** A tunnel has none. */
  readonly mound: THREE.Mesh | null;
  private readonly lumps: Lump[] = [];
  private readonly holes: readonly Hole[];
  triangles = 0;
  /** How wide the hole of a tunnel is by now, 0..1: it all grows from the middle of that. */
  wide = 1;
  /** By stretch of a tunnel, or the whole nest in one: its corners, and which of the lumps are its own. */
  private readonly parts: { readonly position: THREE.BufferAttribute; readonly normal: THREE.BufferAttribute; readonly lumps: readonly Lump[] }[] = [];

  constructor(private readonly nest: Nest, skin: Skin, private readonly paint: GroundPaint, private readonly coats: NestCoats, baseAt: (wx: number, wz: number) => number) {
    this.group.name = 'nest';
    this.walls.name = 'nest walls';
    const { plan } = nest;
    if (skin.lumps.length > 0) this.grow(skin);
    this.mound = plan.mound.radius > 0 ? moundOf(nest, coats.mound, baseAt) : null;
    this.group.add(this.walls, ...(this.mound === null ? [] : [this.mound]));
    this.holes = holesOf(nest);
  }

  /** More of its walls. */
  grow(skin: Skin): void {
    const { coats, nest: { plan } } = this, position = new THREE.BufferAttribute(skin.position, 3), normal = new THREE.BufferAttribute(skin.normal, 3), open = new THREE.BufferAttribute(opened(skin.open, skin.position, plan.mouths), 2), lumps: Lump[] = [];
    for (const { index, middle, radius } of skin.lumps) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', position);
      geometry.setAttribute('normal', normal);
      geometry.setAttribute('aOpen', open);
      geometry.setIndex(new THREE.BufferAttribute(index, 1));
      geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(middle.x, middle.y, middle.z), radius);
      const mesh = new THREE.Mesh(geometry, coats.wall);
      mesh.name = 'nest wall';
      mesh.receiveShadow = true;
      this.walls.add(mesh);
      lumps.push({ mesh, shows: plan.mouths.some((m) => Math.hypot(m.at.x - middle.x, m.at.y - middle.y, m.at.z - middle.z) - radius < LOOKED_INTO) });
      this.triangles += index.length / 3;
    }
    this.lumps.push(...lumps);
    this.parts.push({ position, normal, lumps });
  }

  /** A tunnel is dug on (`fight/bore.ts`): these corners of its so-manieth part were moved, and so much of each lump is there. */
  show(part: number, { from, to, shown }: { readonly from: number; readonly to: number; readonly shown: readonly number[] }): void {
    const { position, normal, lumps } = this.parts[part];
    if (to > from) for (const a of [position, normal]) {
      // What was moved before and hasn't been drawn yet goes with it.
      const [last] = a.updateRanges, start = Math.min(last?.start ?? Infinity, from * 3), end = Math.max(last === undefined ? 0 : last.start + last.count, to * 3);
      a.clearUpdateRanges();
      a.addUpdateRange(start, end - start);
      a.needsUpdate = true;
    }
    lumps.forEach(({ mesh }, i) => mesh.geometry.setDrawRange(0, shown[i]));
  }

  /** Once a frame, and after the origin has moved. `her`: where she is in the scene. `inside`: the eye is in the nest. `fine`: how far round her the fine ground is drawn, cm. */
  update(her: THREE.Vector3, inside: boolean, fine: number): void {
    const { nest, group, wide } = this, { lx, lz } = toLocal(nest.at), x = lx - her.x, z = lz - her.z, at = nest.plan.mouths[0]?.at ?? nest.plan.rooms[0].at, less = 1 - wide;
    group.position.set(lx + at.x * less, nest.base + at.y * less, lz + at.z * less);
    group.scale.setScalar(wide);
    for (const { mesh, shows } of this.lumps) mesh.visible = inside || shows;
    // Every dot of the ground asks whether it lies in a hole, so there are none where none can be.
    const holes = (Math.hypot(x, z) < fine + nest.plan.mound.radius ? this.holes : []).map(({ from, along, radius }): Hole => ({ from: { x: from.x + x, y: from.y + nest.base, z: from.z + z }, along, radius: radius * wide }));
    if (this.mound === null) {
      this.paint.bored(holes[0] ?? null);
      return;
    }
    this.mound.visible = !inside && Math.hypot(x, z) + nest.plan.mound.radius > fine - 2;
    this.paint.dug(x, z, nest.plan.mound.radius, holes);
  }

  /** The ground has another shader from now on, and the mound with it. */
  repaint(): void {
    this.coats.mound.needsUpdate = true;
  }

  dispose(): void {
    if (this.mound === null) this.paint.bored(null);
    else this.paint.dug(0, 0, 0, []);
    this.group.removeFromParent();
    for (const { mesh } of this.lumps) mesh.geometry.dispose();
    this.mound?.geometry.dispose();
  }
}

/** What the ground that is drawn is left out of, from the nest's own middle: a round bar through each mouth, a hair narrower than where its rim begins. */
export const holesOf = ({ plan: { mouths }, lip }: Nest): Hole[] => mouths.map((m) => {
  const [from, to] = mouthBar(m);
  return { from, along: { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }, radius: m.radius + lip - LAP };
});

/** How open the wall is at each corner, and how far that is from the nearest mouth. */
function opened(open: Float32Array, position: Float32Array, mouths: readonly Mouth[]): Float32Array {
  const out = new Float32Array(open.length * 2);
  for (let i = 0; i < open.length; i += 1) {
    let least = Infinity;
    for (let m = 0; m < mouths.length; m += 1) {
      const { at } = mouths[m], x = at.x - position[i * 3], y = at.y - position[i * 3 + 1], z = at.z - position[i * 3 + 2];
      least = Math.min(least, x * x + y * y + z * z);
    }
    out[i * 2] = open[i];
    out[i * 2 + 1] = Math.sqrt(least);
  }
  return out;
}

/** The mound as it is seen from beyond the fine ground. The mouths are only dark there. */
function moundOf(nest: Nest, coat: THREE.Material, baseAt: (wx: number, wz: number) => number): THREE.Mesh {
  const { at, base, plan: { mound: { radius }, mouths } } = nest, position: number[] = [], dark: number[] = [], index: number[] = [];
  for (let r = 0; r <= RINGS; r += 1) {
    for (let a = 0; a < ROUND; a += 1) {
      const out = (radius * r) / RINGS, turn = ((a + (r % 2) * 0.5) / ROUND) * Math.PI * 2, x = Math.cos(turn) * out, z = Math.sin(turn) * out;
      // Its foot is under the big sheet, so the two never fight over a dot.
      position.push(x, baseAt(at.wx + x, at.wz + z) + nest.mound(at.wx + x, at.wz + z) - base - 0.25, z);
      dark.push(Math.max(0, ...mouths.map((m) => 1 - Math.hypot(m.at.x - x, m.at.z - z) / (m.radius * 1.5))));
      if (r === RINGS) continue;
      const next = (a + 1) % ROUND, o = r * ROUND, p = o + ROUND;
      if (r % 2 === 0) index.push(o + a, o + next, p + a, o + next, p + next, p + a);
      else index.push(o + a, o + next, p + next, o + a, p + next, p + a);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('aDark', new THREE.Float32BufferAttribute(dark, 1));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, coat);
  mesh.name = 'nest mound';
  mesh.receiveShadow = true;
  return mesh;
}

function moundMaterial(paint: GroundPaint): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ color: 0x6d5338 });
  material.customProgramCacheKey = () => `dominion:mound:3:${paint.shader}`;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uCentre;\nattribute float aDark;\nvarying vec2 vGroundXZ;\nvarying float vDark;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGroundXZ = (modelMatrix * vec4(position, 1.0)).xz - uCentre;\nvDark = aDark;');
    paint.patch(shader, null);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vDark;')
      .replace('diffuseColor.rgb = ground.colour;', 'diffuseColor.rgb = ground.colour * (1.0 - 0.9 * smoothstep(0.1, 0.5, vDark));');
    // Rain darkens it as it darkens the ground it stands on; like the big sheet, it is too far off for the sky to show in it.
    shines(shader, { takes: '1.0', rough: WET.rough.rain, darkens: 1, sky: '0.0' });
  };
  return material;
}

/** The grain's own two pictures on a wall, cm across. */
const COARSE = 7.5, FINE = 2.1;

/** Where it lies in the ground, round a mouth, the ground is what is seen: the walls count as a hair farther off. */
function wallMaterial(paint: GroundPaint): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ fog: true, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 6 }), { soil } = MATERIALS;
  material.customProgramCacheKey = () => 'dominion:nest:2';
  material.onBeforeCompile = (shader) => {
    for (const u of ['uTiles', 'uPhoto', 'uDeep', 'uHer', 'uDepthTo', 'uRelief', 'uSoil', 'uStanding', 'uMatAt', ...REACH_UNIFORMS]) shader.uniforms[u] = paint.uniforms[u];
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aOpen;\nvarying vec3 vOn;\nvarying vec3 vFace;\nvarying float vOpen;\nvarying float vIn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOn = position;\nvFace = normal;\nvOpen = aOpen.x;\nvIn = aOpen.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uTiles;
        uniform sampler2D uSoil;
        uniform vec2 uStanding;
        varying vec3 vOn;
        varying vec3 vFace;
        varying float vOpen;
        /** How far from the nearest mouth, cm. */
        varying float vIn;
        ${PICTURES_GLSL}
        ${SPARING_GLSL}
        /** The grain laid on one side of the wall, with its share of the light's tilt. */
        vec4 grain(int layer, vec2 at, vec2 dx, vec2 dy, float wide, float tall, float share) {
          vec4 t = textureGrad(uTiles, vec3(at / wide, float(layer)), dx / wide, dy / wide);
          vec2 s = (t.rg * 2.0 - 1.004) * tall * share;
          rise += vec2(dot(s, dx), dot(s, dy));
          return t * share;
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${LEVELS_GLSL}
        sparing();
        {
          vec3 side = pow(abs(normalize(vFace)), vec3(5.0));
          side /= side.x + side.y + side.z;
          // One side alone is read wherever the others hardly show.
          side = max(side - mix(0.08, 0.2, simple), 0.0);
          side /= side.x + side.y + side.z;
          vec3 ox = dFdx(vOn), oy = dFdy(vOn);
          float away = length(vViewPosition), slow = textureLod(uTiles, vec3((vOn.xz + vOn.yy * vec2(0.7, 0.4)) / 61.0, ${LAYER.patch}.0), 0.0).b;
          vec4 a = vec4(0.0), c = vec4(0.0);
          vec3 pic = vec3(0.0), average = averageOf(uSoil);
          float is = 1.0 - bare, close = is * (1.0 - smoothstep(9.0, 26.0, away)), flat_ = pics * (1.0 - smoothstep(12.0, 40.0, away));
          for (int i = 0; i < 3; i++) {
            float share = i == 0 ? side.x : i == 1 ? side.y : side.z;
            if (share <= 0.0) continue;
            vec2 at = i == 0 ? vOn.zy + 3.7 : i == 1 ? vOn.xz : vOn.xy + 8.1, dx = i == 0 ? ox.zy : i == 1 ? ox.xz : ox.xy, dy = i == 0 ? oy.zy : i == 1 ? oy.xz : oy.xy;
            even(dx, dy);
            if (is > 0.0) a += grain(${LAYER.midSoil}, at, dx, dy, ${num(COARSE)}, 0.62 * is, share);
            if (close > 0.0) c += grain(${LAYER.fineSoil}, at, dx, dy, ${num(FINE)}, 0.5 * close, share);
            if (uPhoto > 0.0 && pics > 0.0) pic += share * seamless(${reads('soil')}, at / ${num(soil.repeat)}, dx / ${num(soil.repeat)}, dy / ${num(soil.repeat)}, slow, ${num(soil.repeat)}, share * flat_ * uPhoto * stands);
          }
          a = mix(vec4(0.5), a, is);
          c = mix(vec4(0.5), c, close);
          float speck = clamp(0.6 * c.a + 0.4 * a.a + 0.35 * (c.b - 0.5) + 0.3 * (a.b - 0.5), 0.0, 1.0);
          // Damp and packed, and redder here and there the deeper in.
          float red = (0.1 + 0.55 * smoothstep(0.35, 0.7, slow)) * smoothstep(3.0, 15.0, vIn);
          vec3 earth = mix(mix(${colour(0x3f2d1e)}, ${colour(0x80603f)}, speck), mix(${colour(0x44200f)}, ${colour(0x955330)}, speck), red);
          if (uPhoto > 0.0) {
            vec3 look = mix(average, pic, pics) * ${num(soil.lift)} * mix(0.5 + speck, 0.8 + 0.4 * a.a, pics) * mix(vec3(0.94, 0.88, 0.82), vec3(1.05, 0.72, 0.52), red);
            earth = mix(earth, look, uPhoto);
          }
          // Under her own feet it is dark.
          vec3 below = nestAtHer();
          float under = uStanding.x * exp(-dot(below, below) * uStanding.y);
          diffuseColor.rgb = earth * ${num(LIGHT_GAIN * 0.8)} * vOpen * mix(0.62, 1.1, smoothstep(0.1, 0.65, a.b)) * mix(0.72, 1.08, smoothstep(0.05, 0.6, c.b)) * (1.0 - 0.75 * under);
        }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = raised(normal, -vViewPosition, rise);')
      .replace('#include <lights_fragment_begin>', nearSunLoop('1.0', 'few > 0.0'))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${SKY_SHARE}`);
    lightInNest(shader);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'vec3 nestAtHer() { return cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz - uNestHer; }\nvoid main() {');
  };
  return material;
}
