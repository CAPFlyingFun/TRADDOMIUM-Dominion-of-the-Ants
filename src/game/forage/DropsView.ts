/**
 * THE DROPS, DRAWN: dew on the ground, honeydew on leaves and in the nest's store, sap on bark. One shape and one skin for
 * all of them, so however many there are they are one thing to draw. What tells them apart is their colour and how far one
 * sees into them: water is nearly clear, sap is thick.
 *
 * What makes a drop a drop to the eye is its rim, which is brighter than its middle, and the light standing in it.
 */
import * as THREE from 'three';
import { toLocal } from '../../engine/world/origin';
import type { View } from '../../engine/view/View';
import { nearSunLoop, SKY_SHARE } from '../ground/NearShadow';
import { lightInNest } from '../nest/nestLight';
import { CAVE, DROPS, WET } from '../settings';
import { skyFor } from '../ground/shine';
import type { WorldPoint } from '../../engine/world/coords';
import type { FoodId } from './foods';
import { levelOf, type Offer } from './offers';

const LOOK: Readonly<Partial<Record<FoodId, { readonly colour: number; readonly thick: number }>>> = {
  dew: { colour: 0x8ecbee, thick: 0.5 }, pool: { colour: 0x7fc2ea, thick: 0.42 }, spring: { colour: 0x8ecbee, thick: 0.5 }, honeydew: { colour: 0xf2a83a, thick: 0.72 }, store: { colour: 0xf2a83a, thick: 0.78 }, sap: { colour: 0xc4691c, thick: 0.86 },
};

/** A drop to draw: an offer, and how big it is just now against when it is full. */
export interface Shown {
  readonly offer: Offer;
  readonly scale: number;
}

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), out = new THREE.Vector3(), at = new THREE.Vector3(), size = new THREE.Vector3(), colour = new THREE.Color();

export class DropsView {
  readonly mesh: THREE.InstancedMesh;
  private readonly thick = new THREE.InstancedBufferAttribute(new Float32Array(DROPS.most), 1);

  constructor() {
    const shape = new THREE.SphereGeometry(1, 24, 12), skin = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0xffffff, shininess: 140, transparent: true });
    shape.setAttribute('aThick', this.thick);
    skin.customProgramCacheKey = () => 'dominion:drop:2';
    skin.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aThick;\nvarying float vThick;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvThick = aThick;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vThick;')
        // Straight on one sees into it; toward its rim it is all light.
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
float dropRim = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 2.5 );
// Light that came in at the top stands in the lower part of the other side.
float dropDeep = pow( saturate( 0.55 - 0.75 * dot( normal, viewMatrix[ 1 ].xyz ) ), 2.0 );
diffuseColor.a = mix( vThick, 1.0, dropRim * 0.8 );
diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 1.0 ), dropRim * 0.6 ) * ( 0.8 + 0.75 * dropDeep );`)
        .replace('#include <lights_fragment_begin>', nearSunLoop('1.0'))
        // One small light of its own on its shoulder, or in the shade and down in a nest it would be a ball of clay.
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${SKY_SHARE}
float dropGlint = pow( saturate( dot( normal, normalize( normalize( vViewPosition ) + 1.1 * viewMatrix[ 1 ].xyz ) ) ), 90.0 );
diffuseColor.a = max( diffuseColor.a, dropGlint );
reflectedLight.indirectSpecular += vec3( dropGlint * 0.75 );
// With "Wet and shiny" the sky lies on it too, most round its rim.
if ( uWetShine.z > 0.0 ) {
  vec3 dropEye = normalize( vViewPosition );
  vec3 dropSky = skyIn( ( vec4( reflect( - dropEye, normal ), 0.0 ) * viewMatrix ).xyz, ${WET.rough.drop.toFixed(3)} ) * thrownBack( saturate( dot( normal, dropEye ) ), ${WET.rough.drop.toFixed(3)}, 0.02 ) * nest.y;
  diffuseColor.a = max( diffuseColor.a, dot( dropSky, vec3( 0.34 ) ) );
  reflectedLight.indirectSpecular += dropSky;
}`);
      lightInNest(shader, CAVE.ants);
      skyFor(shader);
    };
    this.mesh = new THREE.InstancedMesh(shape, skin, DROPS.most);
    this.mesh.name = 'drops';
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
  }

  /** Before the picture is taken: those of them that are in it, nearest to her first. */
  draw(drops: readonly Shown[], view: View): void {
    const { mesh, thick } = this;
    let n = 0;
    for (const { offer, scale } of drops) {
      if (n >= DROPS.most) break;
      const { food, at: p, out: o, round, squat = DROPS.flat } = offer, high = levelOf(offer, scale);
      const { lx, lz } = toLocal({ wx: p.x, wz: p.z } as WorldPoint), r = round * scale, look = LOOK[food];
      if (look === undefined || !view.sees(lx - view.eye.x, high - view.eye.y, lz - view.eye.z, r)) continue;
      // Lying or hanging, it is a little flatter along the way out of what it is on.
      m.compose(at.set(lx, high, lz), q.setFromUnitVectors(up, out.set(o.x, o.y, o.z)), size.set(r, r * (o.y < -0.5 ? 1.12 : squat), r));
      mesh.setMatrixAt(n, m);
      mesh.setColorAt(n, colour.setHex(look.colour));
      thick.setX(n, look.thick);
      n += 1;
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (n === 0) return;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true;
    thick.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
