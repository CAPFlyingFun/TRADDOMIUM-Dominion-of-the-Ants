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
 * They take the sun, the shade and the near shadows as the ground does
 * (`NearShadow.ts`), so she and what she stands on sit in the same light.
 */
import * as THREE from 'three';
import { castInto, nearSunLoop, SKY_SHARE } from './NearShadow';
import type { GroundPaint } from './paint';
import { LAYER } from './tiles';

type Kind = 'wood' | 'twig' | 'stone' | 'leaf' | 'blade';

const KINDS: Readonly<Record<string, Kind>> = Object.freeze({
  tree: 'wood', twig: 'twig', stone: 'stone', rock: 'stone',
  fern: 'leaf', leaf: 'leaf', shrub: 'leaf', broadleaf: 'leaf', coastal: 'leaf', flower: 'leaf',
  grass: 'blade', reed: 'blade',
});

/** The scene's lights are dim for these too (`paint.ts`, LIGHT_GAIN). Set to 1 if they are turned up. */
const GAIN: Readonly<Record<Kind, number>> = Object.freeze({ wood: 3.6, twig: 2.8, stone: 2.1, leaf: 1.35, blade: 1.4 });

export class PropDress {
  private readonly made = new Map<string, THREE.MeshLambertMaterial>();
  private done = false;

  constructor(private readonly paint: GroundPaint) {}

  /** Look for the plants, once they are in the scene. Cheap to call every frame. */
  dress(scene: THREE.Object3D | null): void {
    if (this.done || scene === null) return;
    const plants = scene.getObjectByName('vegetation');
    if (plants === undefined) return;
    this.done = true;
    for (const mesh of plants.children as THREE.InstancedMesh[]) {
      const kind = KINDS[mesh.name];
      if (kind === undefined) continue;
      mesh.material = this.material(kind, mesh.material as THREE.MeshLambertMaterial);
      // Blades are too many to draw again for their shade.
      if (mesh.name === 'twig' || mesh.name === 'stone') castInto('near', mesh);
      else if (mesh.castShadow) castInto('island', mesh);
      if (kind !== 'blade') mesh.receiveShadow = true;
    }
  }

  private material(kind: Kind, plain: THREE.MeshLambertMaterial): THREE.MeshLambertMaterial {
    const key = `${kind}:${plain.vertexColors}`;
    const known = this.made.get(key);
    if (known !== undefined) return known;
    const material = plain.clone();
    material.customProgramCacheKey = () => `dominion:prop:1:${key}`;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTiles = this.paint.uniforms.uTiles;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          ${kind === 'leaf' ? 'attribute vec2 aLeaf;\nvarying vec2 vLeaf;' : ''}
          varying vec3 vOn;
          varying vec3 vFace;
          varying float vUpIt;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          // Where on the plant, cm, along its own axes: y runs up a trunk and along a twig.
          vOn = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          vFace = normal;
          vUpIt = position.y;
          #ifdef USE_INSTANCING_COLOR
            // No two alike.
            vOn += instanceColor.rgb * vec3(61.0, 143.0, 97.0);
          #endif
          ${kind === 'leaf' ? 'vLeaf = aLeaf;' : ''}`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${COMMON}\n${kind === 'leaf' ? 'varying vec2 vLeaf;' : ''}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float away = length(vViewPosition);
          vec3 worn = vec3(1.0);
          ${WEAR[kind]}
          diffuseColor.rgb *= worn * ${GAIN[kind].toFixed(2)};`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          normal = pressed(normal, -vViewPosition);`)
        .replace('#include <lights_fragment_begin>', nearSunLoop('1.0'))
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${SKY_SHARE}\n${kind === 'leaf' || kind === 'blade' ? THROUGH : ''}`);
    };
    this.made.set(key, material);
    return material;
  }

  dispose(): void {
    for (const m of this.made.values()) m.dispose();
  }
}

/** Sun coming through a leaf from behind it. */
const THROUGH = `
    #if NUM_DIR_LIGHTS > 0
      reflectedLight.directDiffuse += BRDF_Lambert( diffuseColor.rgb ) * vec3( 0.95, 1.0, 0.5 ) * directionalLights[ 0 ].color
        * ( 0.8 * sunShade * saturate( - dot( geometryNormal, directionalLights[ 0 ].direction ) ) );
    #endif`;

const COMMON = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uTiles;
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
          if (away < 420.0 && ${test}) {
            float near = 1.0 - smoothstep(140.0, 420.0, away);
            float close = 1.0 - smoothstep(14.0, 45.0, away);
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

/** What each kind looks like: sets \`worn\`, the colour's multiplier, and how the light is bent. */
const WEAR: Readonly<Record<Kind, string>> = Object.freeze({
  // A tree's leaves share its mesh and are greener than they are red; they are left plain.
  wood: bark('21.0', '3.4', 'vColor.r > vColor.g'),
  twig: bark('5.2', '1.3', 'true'),
  stone: /* glsl */ `
          if (away < 420.0) {
            float near = 1.0 - smoothstep(140.0, 420.0, away);
            float close = 1.0 - smoothstep(14.0, 45.0, away);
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
  leaf: /* glsl */ `
          if (away < 320.0) {
            float near = 1.0 - smoothstep(90.0, 320.0, away);
            float close = 1.0 - smoothstep(12.0, 50.0, away);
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
            if (close > 0.0) {
              vec4 c = grain(layA, 2.4, ${LAYER.fineSand});
              pressA = slopeOf(c) * 0.22 * close;
              leaf *= mix(1.0, 0.8 + 0.28 * c.b + 0.16 * c.a, close);
            }
            worn = mix(vec3(1.0), leaf, near);
          }`,
  blade: /* glsl */ `
          worn = vec3(mix(0.72, 1.18, smoothstep(0.0, 0.7, vUpIt)));
          if (away < 160.0) {
            float near = 1.0 - smoothstep(50.0, 160.0, away);
            float line = vOn.x * 13.0, tight = fwidth(line);
            float vein = 0.5 + 0.5 * cos(line * 6.2832);
            float seen = near * (1.0 - smoothstep(0.25, 0.8, tight));
            vec4 t = grain(vec2(vOn.x * 2.0 + vOn.z, vOn.y * 0.22), 3.0, ${LAYER.fineLitter});
            worn *= mix(1.0, 0.86 + 0.24 * vein, seen) * mix(1.0, 0.82 + 0.36 * t.a, near);
            worn = mix(worn, worn * vec3(1.5, 1.15, 0.6), near * 0.4 * smoothstep(0.62, 0.85, grain(vOn.xy, 23.0, ${LAYER.patch}).r));
          }`,
});
