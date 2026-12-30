/**
 * BARK, STONE AND LEAF, close to: the grain on the engine's own plants, twigs
 * and rocks.
 *
 * The engine draws them in plain colours, which is all they need from across a
 * field and far too little from an ant's distance. This finds its meshes in the
 * scene by name and gives them materials that read the ground's grain pictures
 * (`tiles.ts`) by where on the plant a point is. The meshes, their number and
 * their triangles stay as they are. Past a few metres the grain is gone and only
 * the colour is left.
 *
 * On top of the grain goes the colour of the island's pictures (`Pictures.ts`):
 * bark up a trunk and along a twig, a green leaf's veins on what grows, a dry
 * one's on what has fallen. The rib and side veins stay drawn along each leaf's
 * own shape, and the bumps stay the grain's.
 *
 * They take the sun, the shade and the near shadows as the ground does
 * (`NearShadow.ts`), so she and what she stands on sit in the same light.
 */
import * as THREE from 'three';
import { FLOWER_UNIT_HEAD } from '../../engine/world/objects/plantTransform';
import { castInto, nearSunLoop, SKY_SHARE } from './NearShadow';
import { MATERIALS, type MaterialName, type MaterialSpec } from './materials';
import type { GroundPaint } from './paint';
import { SEE_THROUGH_DEFINES, SEE_THROUGH_HEAD, seeThroughTest, type SeeThrough } from './SeeThrough';
import { LEVELS_GLSL, PICTURES_GLSL, REACH_UNIFORMS, reads } from './Pictures';
import { WET } from '../settings';
import { byTheSea, shines, type Shines } from './shine';
import { LAYER } from './tiles';
import { unrolled } from './unrolled';

type Kind = 'wood' | 'palm' | 'twig' | 'stone' | 'leaf' | 'shrub' | 'coastal' | 'litter' | 'flower' | 'blade';

const KINDS: Readonly<Record<string, Kind>> = Object.freeze({
  tree: 'wood', twig: 'twig', stone: 'stone', rock: 'stone',
  fern: 'leaf', shrub: 'shrub', broadleaf: 'leaf', coastal: 'coastal', leaf: 'litter', flower: 'flower',
  grass: 'blade', reed: 'blade',
});

/** The scene's lights are dim for these too (`paint.ts`, LIGHT_GAIN). Set to 1 if they are turned up. */
const GAIN: Readonly<Record<Kind, number>> = Object.freeze({ wood: 3.6, palm: 3.6, twig: 2.8, stone: 2.1, leaf: 1.35, shrub: 1.35, coastal: 1.35, litter: 1.35, flower: 1.35, blade: 1.4 });
/** The ones with a rib and veins, that the sun shines through. */
const leafy = (kind: Kind): boolean => kind !== 'wood' && kind !== 'palm' && kind !== 'twig' && kind !== 'stone' && kind !== 'blade';

export class PropDress {
  private readonly made = new Map<string, THREE.MeshLambertMaterial>();
  /** Every plant's mesh, and what it wears whole and thinned. */
  private readonly worn: { mesh: THREE.InstancedMesh; whole: THREE.Material; thinned: THREE.Material }[] = [];
  private done = false;

  constructor(private readonly paint: GroundPaint, private readonly see: SeeThrough['uniforms'] | null = null) {}

  /** Put on the materials that can thin (`SeeThrough.ts`), or take them off. */
  thin(on: boolean): void {
    for (const w of this.worn) w.mesh.material = on ? w.thinned : w.whole;
  }

  /** Look for the plants, once they are in the scene. Cheap to call every frame. */
  dress(scene: THREE.Object3D | null): void {
    if (this.done || scene === null) return;
    const plants = scene.getObjectByName('vegetation');
    if (plants === undefined) return;
    this.done = true;
    for (const mesh of plants.children as THREE.InstancedMesh[]) {
      const kind = mesh.userData.shape === 'palm' ? 'palm' : KINDS[mesh.name];
      if (kind === undefined) continue;
      const plain = mesh.material as THREE.MeshLambertMaterial, whole = this.material(kind, plain, false);
      mesh.material = whole;
      if (this.see !== null) this.worn.push({ mesh, whole, thinned: this.material(kind, plain, true) });
      if (leafy(kind)) mesh.geometry.setAttribute('aSheet', new THREE.Float32BufferAttribute(unrolled(mesh.geometry.getAttribute('position').array as Float32Array, mesh.geometry.getAttribute('aLeaf').array as Float32Array), 3));
      // Blades are too many to draw again for their shade.
      if (mesh.name === 'twig' || mesh.name === 'stone') castInto('near', mesh);
      else if (mesh.castShadow) castInto('island', mesh, mesh.userData.shadeShape as THREE.BufferGeometry | undefined);
      if (kind !== 'blade') mesh.receiveShadow = true;
    }
  }

  private material(kind: Kind, plain: THREE.MeshLambertMaterial, thins: boolean): THREE.MeshLambertMaterial {
    const key = `${kind}:${plain.vertexColors}${thins ? ':thins' : ''}`;
    const known = this.made.get(key);
    if (known !== undefined) return known;
    const material = plain.clone();
    if (thins) material.defines = { ...SEE_THROUGH_DEFINES };
    material.customProgramCacheKey = () => `dominion:prop:14:${key}`;
    material.onBeforeCompile = (shader) => {
      for (const u of ['uTiles', 'uPhoto', 'uDeep', 'uHer', 'uDepthTo', 'uRelief', 'uDryLeaf', 'uGreenLeaf', 'uBark', 'uLava', 'uGrass', 'uFoliage', 'uPalm', 'uPetal', ...REACH_UNIFORMS]) shader.uniforms[u] = this.paint.uniforms[u];
      if (thins) Object.assign(shader.uniforms, this.see);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          ${leafy(kind) ? 'attribute vec2 aLeaf;\nattribute vec3 aSheet;\nvarying vec2 vLeaf;\nvarying vec3 vSheet;' : ''}
          varying vec3 vOn;
          varying vec3 vFace;
          varying float vUpIt;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          // Where on the plant, cm, along its own axes: y runs up a trunk and along a twig.
          vOn = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          ${kind === 'flower' ? `// Where on the flower's head, cm from its middle.
          vSheet = vec3(aLeaf.x, aLeaf.y * 2.0 - 1.0, 0.0) * length(instanceMatrix[0].xyz) * ${num(FLOWER_UNIT_HEAD)};`
            : leafy(kind) ? 'vSheet = vec3(aSheet.x * length(instanceMatrix[0].xyz), aSheet.y * length(instanceMatrix[1].xyz), aSheet.z);' : ''}
          vFace = normal;
          vUpIt = position.y;
          #ifdef USE_INSTANCING_COLOR
            // No two alike.
            vOn += instanceColor.rgb * vec3(61.0, 143.0, 97.0);
            ${leafy(kind) && kind !== 'flower' ? 'vSheet.xy += instanceColor.rg * vec2(61.0, 143.0);' : ''}
          #endif
          ${leafy(kind) ? 'vLeaf = aLeaf;' : ''}`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${COMMON}\n${leafy(kind) ? 'varying vec2 vLeaf;\nvarying vec3 vSheet;' : ''}\n${SEE_THROUGH_HEAD}`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${seeThroughTest(kind === 'wood' || kind === 'palm' || kind === 'shrub' || kind === 'coastal' ? 'vColor.r > vColor.g' : null)}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          ${LEVELS_GLSL}
          float away = length(vViewPosition);
          vec3 worn = vec3(1.0);
          ${WEAR[kind]}
          vec3 plain = diffuseColor.rgb;
          diffuseColor.rgb *= worn * ${GAIN[kind].toFixed(2)};
          ${PHOTO[kind] ?? ''}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          normal = pressed(normal, -vViewPosition);
          if (uPhoto > 0.0) normal = raised(normal, -vViewPosition, rise * uPhoto);`)
        .replace('#include <lights_fragment_begin>', nearSunLoop('1.0'))
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${SKY_SHARE}\n${leafy(kind) || kind === 'blade' ? THROUGH : kind === 'wood' || kind === 'palm' ? `if (vColor.r <= vColor.g) {${THROUGH}\n    }` : ''}`);
      shines(shader, WET_PLANTS[kind]);
    };
    this.made.set(key, material);
    return material;
  }

  dispose(): void {
    for (const m of this.made.values()) m.dispose();
  }
}

/** Is this dot of a plant green and alive, 1, or its wood, 0: by its colour, as the sun that comes through a leaf goes by it. */
const GREEN = `float green = 1.0;
      #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
        green = vColor.r <= vColor.g ? 1.0 : 0.0;
      #endif`;
const leaf = (dew: number): Shines => ({ takes: '1.0', dew, soaked: byTheSea, rough: WET.rough.leaf, darkens: 0.2, own: WET.leaf.toFixed(3), ownRough: WET.rough.dryLeaf });
/** A plant with wood and leaves in one: the leaves as `leaf`, the wood as bark. */
const woody = (dew: number): Shines => ({
  first: GREEN, takes: 'mix( 0.2, 1.0, green )', dew, soaked: byTheSea, rough: `mix( 0.65, ${WET.rough.leaf.toFixed(3)}, green )`, darkens: 'mix( 0.9, 0.2, green )',
  own: `${WET.leaf.toFixed(3)} * green`, ownRough: WET.rough.dryLeaf,
});
/**
 * How each takes water (`shine.ts`). A green leaf has a little shine of its own, from its wax, and a strong one when rain or dew lies on it. Bark, twigs
 * and fallen leaves drink the rain: they get darker and stay dull. A rock is a big pebble.
 */
const WET_PLANTS: Readonly<Record<Kind, Shines>> = Object.freeze({
  wood: woody(0.6), palm: woody(0.6), shrub: woody(0.9), coastal: woody(0.9),
  leaf: leaf(1), flower: leaf(0.8), blade: leaf(1),
  twig: { takes: '0.2', soaked: byTheSea, rough: 0.65, darkens: 0.9 },
  litter: { takes: '0.3', soaked: byTheSea, rough: 0.55, darkens: 0.9 },
  stone: { takes: '1.0', soaked: byTheSea, rough: WET.rough.pebble, darkens: 0.9 },
});

/** Sun coming through a leaf from behind it. */
const THROUGH = `
    #if NUM_DIR_LIGHTS > 0
      reflectedLight.directDiffuse += BRDF_Lambert( diffuseColor.rgb ) * vec3( 0.95, 1.0, 0.5 ) * directionalLights[ 0 ].color
        * ( 0.8 * sunShade * saturate( - dot( geometryNormal, directionalLights[ 0 ].direction ) ) );
    #endif`;

const COMMON = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uTiles;
uniform sampler2D uDryLeaf;
uniform sampler2D uGreenLeaf;
uniform sampler2D uBark;
uniform sampler2D uLava;
uniform sampler2D uGrass;
uniform sampler2D uFoliage;
uniform sampler2D uPalm;
uniform sampler2D uPetal;
${PICTURES_GLSL}
varying vec3 vOn;
varying vec3 vFace;
varying float vUpIt;

/** Two ways the grain can be laid on, and how much it presses the surface in along each. */
vec2 layA = vec2(0.0), layB = vec2(0.0), pressA = vec2(0.0), pressB = vec2(0.0);

vec4 grain(vec2 at, float wide, int layer) { return texture(uTiles, vec3(at / wide, float(layer))); }
vec2 slopeOf(vec4 t) { return t.rg * 2.0 - 1.004; }

/** Tilt the light's idea of the surface by a slope measured along \`uv\`. */
vec3 pressOne(vec3 n, vec3 at, vec2 uv, vec2 slope) {
  if (slope.x == 0.0 && slope.y == 0.0) return vec3(0.0);
  vec3 q0 = dFdx(at), q1 = dFdy(at);
  vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 p1 = cross(q1, n), p0 = cross(n, q0);
  vec3 t = p1 * s0.x + p0 * s1.x, b = p1 * s0.y + p0 * s1.y;
  float d = max(dot(t, t), dot(b, b));
  return d <= 0.0 ? vec3(0.0) : -(t * slope.x + b * slope.y) * inversesqrt(d);
}
vec3 pressed(vec3 n, vec3 at) { return normalize(n + pressOne(n, at, layA, pressA) + pressOne(n, at, layB, pressB)); }
`;

/** Bark: laid on from two sides, blended round the corner. `coarse` and `fine` are how wide the picture is, cm. */
const bark = (coarse: string, fine: string, test: string): string => /* glsl */ `
          // What the bark below comes to on average, so a trunk keeps its colour as the grain fades.
          worn = ${test} ? vec3(0.62, 0.61, 0.6) : vec3(0.4);
          if (away < 420.0 && bare < 1.0 && ${test}) {
            float near = (1.0 - smoothstep(140.0, 420.0, away)) * (1.0 - bare);
            float close = (1.0 - smoothstep(14.0, 45.0, away)) * (1.0 - bare);
            float turn = smoothstep(0.36, 0.64, abs(vFace.x) / max(1e-4, abs(vFace.x) + abs(vFace.z)));
            layA = vOn.zy;
            layB = vOn.xy + 7.3;
            vec4 a = grain(layA, ${coarse}, ${LAYER.bark}), b = grain(layB, ${coarse}, ${LAYER.bark});
            pressA = slopeOf(a) * 0.85 * turn * near;
            pressB = slopeOf(b) * 0.85 * (1.0 - turn) * near;
            vec2 rough = mix(b.ba, a.ba, turn);
            vec2 small = vec2(0.5);
            if (close > 0.0) {
              vec4 c = grain(layA, ${fine}, ${LAYER.bark}), d = grain(layB, ${fine}, ${LAYER.bark});
              pressA += slopeOf(c) * 0.95 * turn * close;
              pressB += slopeOf(d) * 0.95 * (1.0 - turn) * close;
              small = mix(vec2(0.5), mix(d.ba, c.ba, turn), close);
            }
            // Furrows dark, ridges weathered pale, and here and there a grey-green crust.
            float ridge = smoothstep(0.15, 0.75, rough.x) * mix(0.45, 1.1, smoothstep(0.15, 0.7, small.x));
            vec3 wood = mix(vec3(0.42, 0.38, 0.36), vec3(1.3, 1.27, 1.22), ridge) * (0.58 + 0.34 * rough.y + 0.52 * small.y);
            float crust = smoothstep(0.62, 0.8, grain(vOn.xy + vOn.zz, 260.0, ${LAYER.patch}).g) * smoothstep(0.3, 0.7, rough.y);
            wood = mix(wood, vec3(1.25, 1.5, 1.35), crust * 0.5);
            worn = mix(worn, wood, near);
          }`;

/** A leaf: slow blotches, one rib and its side veins, and a fine nap. `ribbed` is all of that but the nap, for the picture to go under. */
const LEAF = /* glsl */ `
          vec3 ribbed = vec3(1.0);
          if (away < 320.0 && bare < 1.0) {
            float near = (1.0 - smoothstep(90.0, 320.0, away)) * (1.0 - bare);
            float close = (1.0 - smoothstep(12.0, 50.0, away)) * (1.0 - bare);
            vec3 f = abs(vFace);
            layA = f.y >= max(f.x, f.z) ? vOn.xz : f.x >= f.z ? vOn.zy : vOn.xy;
            vec4 slow = grain(layA, 70.0, ${LAYER.patch});
            vec3 leaf = vec3(0.78 + 0.44 * slow.r) * mix(vec3(1.0), vec3(1.35, 1.08, 0.6), 0.55 * smoothstep(0.55, 0.85, slow.b));
            if (abs(vLeaf.x) < 1.5) {
              // One rib, and veins leaving it at a slant. Lines keep their width on screen as they fade out.
              float across = abs(vLeaf.x), run = (vLeaf.y - across * 0.4) * 9.0;
              float soft = fwidth(across), tight = fwidth(run);
              float rib = 1.0 - smoothstep(0.025, 0.05 + soft, across);
              float vein = (1.0 - smoothstep(0.035, 0.09 + tight, abs(fract(run) - 0.5))) * (1.0 - smoothstep(0.3, 0.9, tight));
              leaf = mix(leaf, leaf * 1.45 + 0.08, max(rib, vein * 0.55));
              leaf *= 1.0 - 0.18 * smoothstep(0.82, 1.0, across);
            }
            ribbed = leaf;
            if (close > 0.0) {
              vec4 c = grain(layA, 2.4, ${LAYER.fineSand});
              pressA = slopeOf(c) * 0.22 * close;
              leaf *= mix(1.0, 0.8 + 0.28 * c.b + 0.16 * c.a, close);
            }
            worn = mix(vec3(1.0), leaf, near);
          }`;

/** What each kind looks like: sets \`worn\`, the colour's multiplier, and how the light is bent. */
const WEAR: Readonly<Record<Kind, string>> = Object.freeze({
  // A tree's leaves share its mesh and are greener than they are red; they are left plain.
  wood: bark('21.0', '3.4', 'vColor.r > vColor.g'),
  palm: bark('21.0', '3.4', 'vColor.r > vColor.g'),
  twig: bark('5.2', '1.3', 'true'),
  stone: /* glsl */ `
          if (away < 420.0 && bare < 1.0) {
            float near = (1.0 - smoothstep(140.0, 420.0, away)) * (1.0 - bare);
            float close = (1.0 - smoothstep(14.0, 45.0, away)) * (1.0 - bare);
            vec3 f = abs(vFace);
            layA = f.y >= max(f.x, f.z) ? vOn.xz : f.x >= f.z ? vOn.zy : vOn.xy;
            vec4 a = grain(layA, 27.0, ${LAYER.midRock});
            pressA = slopeOf(a) * 0.8 * near;
            vec2 small = vec2(0.5);
            if (close > 0.0) {
              vec4 c = grain(layA, 4.6, ${LAYER.fineRock});
              pressA += slopeOf(c) * 0.55 * close;
              small = mix(vec2(0.5), c.ba, close);
            }
            vec4 slow = grain(vOn.xz + vOn.yy, 190.0, ${LAYER.patch});
            vec3 stone = vec3(0.55 + 0.4 * smoothstep(0.1, 0.7, a.b) + 0.3 * a.a) * (0.68 + 0.3 * small.x + 0.34 * small.y);
            stone = mix(stone, stone * vec3(1.45, 1.0, 0.72), 0.7 * smoothstep(0.5, 0.75, slow.r));
            stone = mix(stone, vec3(1.35, 1.5, 1.2), 0.45 * smoothstep(0.66, 0.8, slow.g) * smoothstep(0.35, 0.7, a.a));
            worn = mix(vec3(1.0), stone, near);
          }`,
  leaf: LEAF,
  shrub: LEAF,
  coastal: LEAF,
  litter: LEAF,
  flower: LEAF,
  blade: /* glsl */ `
          worn = vec3(mix(0.72, 1.18, smoothstep(0.0, 0.7, vUpIt)));
          vec3 aged = worn;
          if (away < 160.0 && bare < 1.0) {
            float near = (1.0 - smoothstep(50.0, 160.0, away)) * (1.0 - bare);
            float line = vOn.x * 13.0, tight = fwidth(line);
            float vein = 0.5 + 0.5 * cos(line * 6.2832);
            float seen = near * (1.0 - smoothstep(0.25, 0.8, tight));
            vec4 t = grain(vec2(vOn.x * 2.0 + vOn.z, vOn.y * 0.22), 3.0, ${LAYER.fineLitter});
            worn *= mix(1.0, 0.86 + 0.24 * vein, seen) * mix(1.0, 0.82 + 0.36 * t.a, near);
            float dying = near * 0.4 * smoothstep(0.62, 0.85, grain(vOn.xy, 23.0, ${LAYER.patch}).r);
            worn = mix(worn, worn * vec3(1.5, 1.15, 0.6), dying);
            aged = mix(aged, aged * vec3(1.5, 1.15, 0.6), dying);
          }`,
});

const num = (n: number): string => n.toFixed(4);

/**
 * The picture's colour in place of the plain one: `own` of it as it is, the rest
 * only its lights and darks on the plant's own colour. `usual` is what the grain
 * comes to on average. Past `far` cm it is the picture's average.
 */
const blend = (m: MaterialSpec, gain: number, usual: string, more: string, plain = 'plain'): string => /* glsl */ `
            vec3 look = mix(${plain} * ${usual} * ${num(gain)} * against(pic, average), pic * ${num(m.lift)}, ${num(m.own)}) * ${more};
            diffuseColor.rgb = mix(diffuseColor.rgb, look, uPhoto);`;

const FAR = { bark: 420, leaf: 320, blade: 200, crown: 6000 } as const;

/** Broad furrows up a trunk, cm, for where the bark picture has stopped: a trunk a step away was one flat brown. */
const FURROWS = '(1.0 + 0.26 * (1.0 - pics) * sin(vOn.x * 0.31 + 1.4 * sin(vOn.y * 0.023)) * sin(vOn.z * 0.27 + 1.2 * sin(vOn.y * 0.031)))';

const BARK_CLOSE = MATERIALS.bark.close as readonly [number, number];

/**
 * Bark on whatever part of a thing passes `test`. `plain` is the thing's own colour under it, `more` a last multiplier.
 * `skin` is what is seen from a few strides away, if it isn't `uBark`; the fibres close to are always that one's.
 */
const barkPhoto = (test: string, wide: number, [close, tiny]: readonly [number, number], gain: number, plain = 'plain', more = 'mix(vec3(1.0), worn / 0.62, mix(1.0, 0.35, pics))', skin: { readonly map: string; readonly name: MaterialName } = { map: 'uBark', name: 'bark' }): string => /* glsl */ `
          if (uPhoto > 0.0) {
            vec3 ox = dFdx(vOn), oy = dFdy(vOn);
            if (${test}) {
              vec3 fibres = averageOf(uBark), average = ${skin.map === 'uBark' ? 'fibres' : `averageOf(${skin.map})`}, pic = average;
              if (away < ${num(FAR.bark)} && pics > 0.0) {
                float turn = smoothstep(0.36, 0.64, abs(vFace.x) / max(1e-4, abs(vFace.x) + abs(vFace.z)));
                // Where the wood looks straight up, at the end of a trunk, it is laid on from above: from the side it would run in streaks.
                float top = smoothstep(0.66, 0.86, vFace.y / max(1e-4, length(vFace)));
                worn = mix(worn, vec3(0.62), top);
                float slow = grain(vOn.xy + vOn.zz, 800.0, ${LAYER.patch}).b;
                vec2 near = 1.0 - smoothstep(vec2(40.0, 8.0), vec2(130.0, 26.0), vec2(away));
                // The picture's own ridges take over from most of the grain's.
                pressA *= (1.0 - 0.35 * uPhoto * stands * pics) * (1.0 - top);
                pressB *= (1.0 - 0.35 * uPhoto * stands * pics) * (1.0 - top);
                float flat_ = pics * (1.0 - smoothstep(${num(FAR.bark * 0.4)}, ${num(FAR.bark)}, away));
                pic = vec3(0.0);
                // The grain of the picture runs up it, and up the trunk is y.
                for (int side = 0; side < 3; side++) {
                  float share = side == 2 ? top : (side == 0 ? turn : 1.0 - turn) * (1.0 - top);
                  if (share < 0.01) continue;
                  vec2 at = vec2(side == 0 ? vOn.z : vOn.x + 7.3, -vOn.y), dx = vec2(side == 0 ? ox.z : ox.x, -ox.y), dy = vec2(side == 0 ? oy.z : oy.x, -oy.y);
                  if (side == 2) { at = vOn.xz; dx = ox.xz; dy = oy.xz; }
                  vec3 one = unrepeated(${reads(skin.name)}, at / ${num(wide)}, dx / ${num(wide)}, dy / ${num(wide)}, slow, ${num(wide)}, share * flat_);
                  // Nearer, the same picture again, and once more from an ant's length away, so there is always something fine to see.
                  if (near.x > 0.0) one *= mix(vec3(1.0), laid(${reads('bark')}, at / ${num(close)} + 0.37, dx / ${num(close)}, dy / ${num(close)}, ${num(close)}, share * pics * near.x * ${skin.map === 'uBark' ? '0.65' : '0.35'}) / fibres, ${skin.map === 'uBark' ? '0.65' : '0.35'} * near.x);
                  if (near.y > 0.0) one *= mix(vec3(1.0), laid(${reads('bark')}, at / ${num(tiny)} + 0.71, dx / ${num(tiny)}, dy / ${num(tiny)}, ${num(tiny)}, share * pics * near.y * 0.6) / fibres, 0.6 * near.y);
                  pic += one * share;
                }
                pic = mix(pic, average, max(1.0 - pics, smoothstep(${num(FAR.bark * 0.5)}, ${num(FAR.bark)}, away)));
              }
              ${blend(MATERIALS[skin.name], gain, '0.62', more, plain)}
            }
          }`;

/** Lava rock, laid flat on whichever way a face looks, and again small from nearer. */
const [STONE_CLOSE] = MATERIALS.lava.close as readonly number[];
const stonePhoto = /* glsl */ `
          if (uPhoto > 0.0) {
            vec3 ox = dFdx(vOn), oy = dFdy(vOn), f = abs(vFace);
            vec2 at = vOn.xy, dx = ox.xy, dy = oy.xy;
            if (f.y >= max(f.x, f.z)) { at = vOn.xz; dx = ox.xz; dy = oy.xz; }
            else if (f.x >= f.z) { at = vOn.zy; dx = ox.zy; dy = oy.zy; }
            vec3 average = averageOf(uLava), pic = average, over = vec3(1.0);
            float far = smoothstep(${num(FAR.bark * 0.5)}, ${num(FAR.bark)}, away);
            // The hollows, the rust and the lichen of the grain stay on, at half where the picture has its own.
            if (far < 1.0) over = mix(mix(vec3(1.0), worn, mix(1.0, 0.5, pics)), vec3(1.0), far);
            if (far < 1.0 && pics > 0.0) {
              pressA *= 1.0 - 0.25 * uPhoto * stands * pics;
              pic = unrepeated(${reads('lava')}, at / ${num(MATERIALS.lava.repeat)}, dx / ${num(MATERIALS.lava.repeat)}, dy / ${num(MATERIALS.lava.repeat)}, grain(at, 800.0, ${LAYER.patch}).b, ${num(MATERIALS.lava.repeat)}, pics * (1.0 - smoothstep(${num(FAR.bark * 0.4)}, ${num(FAR.bark)}, away)));
              float near = 1.0 - smoothstep(40.0, 130.0, away);
              if (near > 0.0) pic *= mix(vec3(1.0), against(laid(${reads('lava')}, at / ${num(STONE_CLOSE)} + 0.37, dx / ${num(STONE_CLOSE)}, dy / ${num(STONE_CLOSE)}, ${num(STONE_CLOSE)}, 0.7 * near * pics), average), 0.7 * near);
              pic = mix(pic, average, max(1.0 - pics, far));
            }
            ${blend(MATERIALS.lava, GAIN.stone, 'vec3(1.0)', 'over')}
          }`;

/** The veins of a blade of grass, up whichever way it stands. `plain` and `usual` as in `blend`; dry ones keep their straw. */
const bladePhoto = (gain: number, plain: string, more: string): string => /* glsl */ `
            {
              vec3 average = averageOf(uGrass), pic = average;
              if (away < ${num(FAR.blade)} && pics > 0.0) {
                vec3 ox = dFdx(vOn), oy = dFdy(vOn);
                bool side = abs(vFace.x) > abs(vFace.z);
                vec2 at = vec2(side ? vOn.z : vOn.x, -vOn.y) / ${num(MATERIALS.grass.repeat)}, dx = vec2(side ? ox.z : ox.x, -ox.y) / ${num(MATERIALS.grass.repeat)}, dy = vec2(side ? oy.z : oy.x, -oy.y) / ${num(MATERIALS.grass.repeat)};
                pic = mix(laid(${reads('grass')}, at, dx, dy, ${num(MATERIALS.grass.repeat)}, pics * (1.0 - smoothstep(12.0, 50.0, away))), average, max(1.0 - pics, smoothstep(${num(FAR.blade * 0.5)}, ${num(FAR.blade)}, away)));
              }
              vec3 colour = ${plain};
              float living = ${num(MATERIALS.grass.own)} * smoothstep(0.95, 1.25, colour.g / max(colour.r, 1e-3));
              vec3 look = mix(colour * ${num(gain)} * against(pic, average), pic * ${num(MATERIALS.grass.lift)}, living) * ${more};
              diffuseColor.rgb = mix(diffuseColor.rgb, look, uPhoto);
            }`;

/**
 * A mass of leaves. `flat`: on the flat sides of a bush, each laid as it lies.
 * Otherwise round a crown, from the three sides at once.
 */
const foliagePhoto = (test: string, wide: number, gain: number, usual: string, flat: boolean): string => /* glsl */ `
          if (uPhoto > 0.0 && ${test}) {
            vec3 ox = dFdx(vOn), oy = dFdy(vOn), average = averageOf(uFoliage), pic = average;
            if (away < ${num(FAR.crown)} && pics > 0.0) {
              float slow = grain(vOn.xy + vOn.zz, 800.0, ${LAYER.patch}).b;
              ${flat ? /* glsl */ `
              vec2 at = vOn.xz, dx = ox.xz, dy = oy.xz;
              if (abs(vFace.y) < 0.7) {
                vec2 along = normalize(vec2(-vFace.z, vFace.x));
                at = vec2(dot(vOn.xz, along), -vOn.y); dx = vec2(dot(ox.xz, along), -ox.y); dy = vec2(dot(oy.xz, along), -oy.y);
              }
              pic = unrepeated(${reads('foliage')}, at / ${num(wide)}, dx / ${num(wide)}, dy / ${num(wide)}, slow, ${num(wide)}, pics * (1.0 - smoothstep(150.0, 900.0, away)));
              // From an ant's length away, the veins of the one she is on.
              float near = 1.0 - smoothstep(6.0, 24.0, away);
              if (near > 0.0) pic *= mix(vec3(1.0), against(laid(${reads('greenLeaf')}, at / ${num(MATERIALS.greenLeaf.repeat)}, dx / ${num(MATERIALS.greenLeaf.repeat)}, dy / ${num(MATERIALS.greenLeaf.repeat)}, ${num(MATERIALS.greenLeaf.repeat)}, 0.6 * near * pics), averageOf(uGreenLeaf)), 0.6 * near);` : /* glsl */ `
              vec3 share = pow(abs(normalize(vFace)), vec3(6.0));
              share /= share.x + share.y + share.z;
              float near = pics * (1.0 - smoothstep(400.0, 2500.0, away));
              pic = vec3(0.0);
              if (share.x > 0.02) pic += share.x * unrepeated(${reads('foliage')}, vOn.zy / ${num(wide)}, ox.zy / ${num(wide)}, oy.zy / ${num(wide)}, slow, ${num(wide)}, share.x * near);
              if (share.y > 0.02) pic += share.y * unrepeated(${reads('foliage')}, vOn.xz / ${num(wide)}, ox.xz / ${num(wide)}, oy.xz / ${num(wide)}, slow, ${num(wide)}, share.y * near);
              if (share.z > 0.02) pic += share.z * unrepeated(${reads('foliage')}, vOn.xy / ${num(wide)}, ox.xy / ${num(wide)}, oy.xy / ${num(wide)}, slow, ${num(wide)}, share.z * near);`}
              pic = mix(average, pic, pics);
            }
            ${blend(MATERIALS.foliage, gain, usual, 'vec3(1.0)')}
          }`;

const leafPhoto = (name: 'greenLeaf' | 'dryLeaf', map: string, m: MaterialSpec = MATERIALS[name]): string => /* glsl */ `
          if (uPhoto > 0.0 && !stem) {
            vec3 ox = dFdx(vOn), oy = dFdy(vOn);
            vec2 at = vSheet.xy, dx = dFdx(vSheet.xy), dy = dFdy(vSheet.xy);
            // Not part of a leaf that could be unrolled: laid on from whichever side it faces.
            if (vSheet.z < 0.5) {
              vec3 f = abs(vFace);
              if (f.y >= max(f.x, f.z)) { at = vOn.xz; dx = ox.xz; dy = oy.xz; }
              else if (f.x >= f.z) { at = vOn.zy; dx = ox.zy; dy = oy.zy; }
              else { at = vOn.xy; dx = ox.xy; dy = oy.xy; }
            }
            vec3 average = averageOf(${map}), pic = average, over = vec3(1.0);
            if (away < ${num(FAR.leaf)}) {
              if (pics > 0.0) pic = mix(unrepeated(${reads(name)}, at / ${num(m.repeat)}, dx / ${num(m.repeat)}, dy / ${num(m.repeat)}, grain(at, 800.0, ${LAYER.patch}).b, ${num(m.repeat)}, pics * (1.0 - smoothstep(20.0, 120.0, away))), average, max(1.0 - pics, smoothstep(${num(FAR.leaf * 0.5)}, ${num(FAR.leaf)}, away)));
              over = mix(vec3(1.0), ribbed, (1.0 - bare) * (1.0 - smoothstep(90.0, ${num(FAR.leaf)}, away)));
            }
            ${blend(m, GAIN.leaf, 'vec3(1.0)', 'over')}
          }`;

/** Six petals, each with its fibres running out from the middle. Its colour is the flower's own. */
const PETAL = 1.047198;
const petalPhoto = /* glsl */ `
          if (uPhoto > 0.0 && !stem) {
            vec2 dx = dFdx(vSheet.xy), dy = dFdy(vSheet.xy);
            float middle = (floor(atan(vSheet.y, vSheet.x) / ${num(PETAL)}) + 0.5) * ${num(PETAL)};
            mat2 lie = mat2(-sin(middle), -cos(middle), cos(middle), -sin(middle)) / ${num(MATERIALS.petal.repeat)};
            vec3 average = averageOf(uPetal), pic = average;
            if (pics > 0.0) pic = mix(laid(${reads('petal')}, lie * vSheet.xy + middle * 0.37, lie * dx, lie * dy, ${num(MATERIALS.petal.repeat)}, pics * (1.0 - smoothstep(10.0, 60.0, away))), average, max(1.0 - pics, smoothstep(${num(FAR.leaf * 0.5)}, ${num(FAR.leaf)}, away)));
            // A petal is nearly one colour, and so is the picture: its lights and darks are deepened to be seen at all.
            diffuseColor.rgb = mix(diffuseColor.rgb, plain * ${num(GAIN.flower)} * pow(pic / average, vec3(3.0)), uPhoto);
          }`;

/** The parts of a plant that aren't leaf: the engine marks their corners past any edge. */
const STEM = '\n          bool stem = abs(vLeaf.x) > 1.5;';
/** A woody stem's own brown, as the trees' is, and a stalk's green. Linear. */
const WOODY = 'vec3(0.147, 0.095, 0.058)';
const STALK = 'vec3(0.115, 0.185, 0.045)';

/** A bush: leaves on limbs of wood, which share its mesh and would come out in their green. */
const BUSH = `${STEM}${leafPhoto('greenLeaf', 'uGreenLeaf')}${barkPhoto('stem', BARK_CLOSE[0], [BARK_CLOSE[1], BARK_CLOSE[1] * 0.4], GAIN.wood, WOODY, 'vec3(1.0)')}`;

/** The pictures, over what `WEAR` did. */
const PHOTO: Readonly<Partial<Record<Kind, string>>> = Object.freeze({
  // A tree's leaves share its mesh and are greener than they are red.
  wood: barkPhoto('vColor.r > vColor.g', MATERIALS.bark.repeat, BARK_CLOSE, GAIN.wood, 'plain', `mix(vec3(1.0), worn / 0.62, mix(1.0, 0.35, pics)) * ${FURROWS}`) + foliagePhoto('vColor.r <= vColor.g', MATERIALS.foliage.repeat, GAIN.wood, '0.4', false),
  stone: stonePhoto,
  palm: barkPhoto('vColor.r > vColor.g', MATERIALS.palm.repeat, BARK_CLOSE, GAIN.palm, 'plain', 'mix(vec3(1.0), worn / 0.62, mix(1.0, 0.35, pics))', { map: 'uPalm', name: 'palm' }) + foliagePhoto('vColor.r <= vColor.g', MATERIALS.foliage.repeat, GAIN.palm, '0.4', false),
  // A cut end is laid flat on, in the paler wood inside, or the bark would run over it in long streaks.
  twig: /* glsl */ `
          bool cut = vUpIt < 0.0004 || vUpIt > 0.9996;` + barkPhoto('!cut', BARK_CLOSE[0], [BARK_CLOSE[1], BARK_CLOSE[1] * 0.4], GAIN.twig) + /* glsl */ `
          if (uPhoto > 0.0 && cut) {
            vec3 average = averageOf(uBark);
            vec3 pic = mix(average, textureLod(uBark, vOn.xz / ${num(BARK_CLOSE[0])}, 3.0).rgb, 0.8 * pics);
            pressA *= 1.0 - uPhoto;
            pressB *= 1.0 - uPhoto;
            diffuseColor.rgb = mix(diffuseColor.rgb, plain * ${num(0.62 * 1.35 * GAIN.twig)} * against(pic, average), uPhoto);
          }`,
  leaf: STEM + leafPhoto('greenLeaf', 'uGreenLeaf'),
  shrub: BUSH,
  coastal: BUSH,
  litter: STEM + leafPhoto('dryLeaf', 'uDryLeaf'),
  // Its petals keep their colour. Its stalk would take it too, so that is given a green.
  flower: STEM + petalPhoto + /* glsl */ `
          if (uPhoto > 0.0 && stem) ${bladePhoto(GAIN.flower, STALK, 'vec3(1.0)')}`,
  blade: /* glsl */ `
          if (uPhoto > 0.0) ${bladePhoto(GAIN.blade, 'plain', 'mix(aged, worn, 0.6)')}`,
});
