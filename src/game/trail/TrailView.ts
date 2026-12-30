/**
 * HOW SCENT LOOKS: small lights strewn along the ground, in the colour of what they lead to, with a little mist between them,
 * and a wave of brightness that runs through them toward where they lead. One draw for a trail, some two hundred small squares
 * that always face the eye.
 *
 * A trail can be any length: what lies far behind her makes room for what is laid ahead.
 */
import * as THREE from 'three';
import { keepsColour } from '../scene/ownColour';
import { stableHash } from '../../engine/world/random';
import { world, type WorldPoint } from '../../engine/world/coords';
import { toLocal } from '../../engine/world/origin';
import { TINTS } from '../guide/aims';
import { TRAIL } from '../settings';
import type { Step } from './path';
import type { Trail } from './Trails';

/** Room for all that is ahead of her, and some that she has passed. */
const ROOM = Math.ceil((TRAIL.reach + 25) * (TRAIL.dots + TRAIL.puffs));
/** Three that stay and three that are fading. */
const MOST = 6;
const SALT = 0x7a11;

const vertexShader = /* glsl */ `
attribute vec4 aAt;
attribute vec3 aUp;
attribute vec2 aHow;
uniform float uTime, uFrom, uTo;
uniform vec4 uSizes;
varying vec2 vAt;
varying float vPuff, vThere;
void main() {
  float seed = aHow.x, puff = aHow.y, turn = fract( uTime * ( 0.16 + 0.1 * seed ) + seed * 7.0 );
  vAt = position.xy;
  vPuff = puff;
  // Mist rises and thins out. A light only hovers.
  vec3 at = aAt.xyz + aUp * ( puff > 0.5 ? uSizes.y * turn * 1.3 : uSizes.x * sin( uTime * 1.7 + seed * 40.0 ) );
  vec4 eye = modelViewMatrix * vec4( at, 1.0 );
  float off = length( eye.xyz ), s = aAt.w;
  float wave = 0.5 + 0.5 * sin( s * 0.75 - uTime * 4.0 );
  vThere = smoothstep( uFrom + ${TRAIL.clear[0].toFixed(2)}, uFrom + ${TRAIL.clear[1].toFixed(2)}, s ) * ( 1.0 - smoothstep( uTo - ${TRAIL.fade.toFixed(1)}, uTo, s ) );
  // Right before the eye it would be a fog.
  vThere *= smoothstep( 0.6, 2.2, off );
  vThere *= puff > 0.5 ? sin( turn * 3.1416 ) * ( 0.5 + 0.5 * wave ) : 0.42 + 0.58 * wave * wave;
  float half_ = puff > 0.5 ? max( uSizes.y * ( 0.7 + 0.6 * turn ), uSizes.w * off ) : max( uSizes.x * ( 0.65 + 0.7 * fract( seed * 13.0 ) ), uSizes.z * off ) * ( 0.85 + 0.3 * wave );
  // A light is drawn wider than it is: what is round it glows.
  eye.xy += position.xy * half_ * ( puff > 0.5 ? 1.0 : 3.0 );
  gl_Position = vThere > 0.003 ? projectionMatrix * eye : vec4( 2.0, 2.0, 2.0, 1.0 );
}`;

const fragmentShader = /* glsl */ `
uniform vec3 uTint;
uniform float uThere;
varying vec2 vAt;
varying float vPuff, vThere;
void main() {
  float r2 = dot( vAt, vAt ), all = vThere * uThere;
  if ( r2 > 1.0 ) discard;
  float solid, light;
  if ( vPuff > 0.5 ) {
    float soft = ( 1.0 - r2 ) * ( 1.0 - r2 );
    solid = 0.1 * soft * all;
    light = 0.13 * soft * all;
  } else {
    solid = ( 1.0 - smoothstep( 0.07, 0.15, r2 ) ) * all;
    light = 0.5 * pow( 1.0 - r2, 3.0 ) * all;
  }
  // As on the marks: what is solid covers, so it is seen on bright sand, and what glows is seen in the dark.
  gl_FragColor = vec4( mix( uTint, vec3( 1.0 ), 0.35 ) * solid + uTint * light, solid * 0.95 + light * 0.4 );
  #include <colorspace_fragment>
}`;

interface Laid {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly at: THREE.InstancedBufferAttribute;
  readonly up: THREE.InstancedBufferAttribute;
  readonly how: THREE.InstancedBufferAttribute;
  trail: Trail | null;
  /** Its first place, in the world: everything is counted from there. */
  from: WorldPoint;
  high: number;
  /** How many of its steps have been strewn, and how many lights and puffs those came to. */
  steps: number;
  count: number;
  dots: number;
  puffs: number;
}

/** One small square: x and y from -1 to 1. */
function square(): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  g.instanceCount = 0;
  return g;
}

export class TrailView {
  readonly group = keepsColour(new THREE.Group());
  private readonly laid: readonly Laid[];
  private time = 0;

  constructor() {
    this.group.name = 'trails';
    this.laid = Array.from({ length: MOST }, () => this.one());
  }

  private one(): Laid {
    const geometry = square(), { share } = TRAIL;
    const list = (size: number): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(ROOM * size), size).setUsage(THREE.DynamicDrawUsage);
    const at = list(4), up = list(3), how = list(2);
    geometry.setAttribute('aAt', at);
    geometry.setAttribute('aUp', up);
    geometry.setAttribute('aHow', how);
    const material = new THREE.ShaderMaterial({
      name: 'scent', vertexShader, fragmentShader, transparent: true, depthWrite: false, fog: false,
      uniforms: { uTint: { value: new THREE.Color() }, uTime: { value: 0 }, uThere: { value: 0 }, uFrom: { value: 0 }, uTo: { value: 0 }, uSizes: { value: new THREE.Vector4(0, 0, share.dot, share.puff) } },
      // The colours come with their share already in them.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'trail';
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 2;
    this.group.add(mesh);
    return { mesh, at, up, how, trail: null, from: world(0, 0), high: 0, steps: 0, count: 0, dots: 0, puffs: 0 };
  }

  /** Once a frame, when the drawing origin is in its place. `length`: hers, cm. All of it is as big as suits her. */
  update(trails: readonly Trail[], length: number, dt: number): void {
    this.time = (this.time + dt) % 3600;
    for (const l of this.laid) if (l.trail !== null && !trails.includes(l.trail)) {
      l.trail = null;
      l.mesh.visible = false;
    }
    for (const trail of trails) {
      const l = this.laid.find((o) => o.trail === trail) ?? this.laid.find((o) => o.trail === null);
      if (l === undefined || trail.path.steps.length === 0) continue;
      if (l.trail !== trail) this.begin(l, trail);
      this.strew(l, length);
      const { mesh, from } = l, { uniforms: u } = mesh.material, { lx, lz } = toLocal(from);
      mesh.position.set(lx, l.high, lz);
      mesh.visible = trail.there > 0;
      u.uTime.value = this.time;
      u.uSizes.value.x = TRAIL.dot * length;
      u.uSizes.value.y = TRAIL.puff * length;
      u.uThere.value = trail.there;
      u.uFrom.value = trail.along;
      // Where it ends for good it doesn't thin out.
      u.uTo.value = trail.path.done && trail.shown >= trail.path.end ? trail.shown + TRAIL.fade : trail.shown;
    }
  }

  private begin(l: Laid, trail: Trail): void {
    const [{ at }] = trail.path.steps;
    l.trail = trail;
    l.from = world(at.x, at.z);
    l.high = at.y;
    l.steps = 1;
    l.count = l.dots = l.puffs = 0;
    l.mesh.geometry.instanceCount = 0;
    l.mesh.material.uniforms.uTint.value.set(TINTS[trail.sort]);
  }

  /** Lights and mist on what has been laid since. */
  private strew(l: Laid, length: number): void {
    const { steps } = (l.trail as Trail).path, first = l.count;
    for (; l.steps < steps.length; l.steps += 1) {
      const a = steps[l.steps - 1], b = steps[l.steps];
      for (; l.dots / TRAIL.dots < b.along; l.dots += 1) this.put(l, a, b, l.dots / TRAIL.dots, false, length);
      for (; l.puffs / TRAIL.puffs < b.along; l.puffs += 1) this.put(l, a, b, l.puffs / TRAIL.puffs, true, length);
    }
    if (l.count === first) return;
    for (const list of [l.at, l.up, l.how]) list.needsUpdate = true;
    l.mesh.geometry.instanceCount = Math.min(ROOM, l.count);
  }

  private put(l: Laid, a: Step, b: Step, along: number, puff: boolean, length: number): void {
    const k = l.count, i = k % ROOM, h = (q: number): number => stableHash(k, q, SALT), t = Math.min(1, Math.max(0, (along - a.along) / Math.max(1e-6, b.along - a.along)));
    // Beside the line, on the ground: across the way it goes and across what is up.
    const { x: ux, y: uy, z: uz } = b.up, dx = b.at.x - a.at.x, dy = b.at.y - a.at.y, dz = b.at.z - a.at.z;
    let sx = uy * dz - uz * dy, sy = uz * dx - ux * dz, sz = ux * dy - uy * dx;
    const long = Math.hypot(sx, sy, sz) || 1, side = (((h(1) + h(2) - 1) * TRAIL.side + (l.trail as Trail).lane * TRAIL.lane) * length) / long;
    sx *= side;
    sy *= side;
    sz *= side;
    const lift = (TRAIL.lift + (puff ? 0.15 : 0.08 * h(3))) * length;
    l.at.setXYZW(i, a.at.x + dx * t + sx + ux * lift - l.from.wx, a.at.y + dy * t + sy + uy * lift - l.high, a.at.z + dz * t + sz + uz * lift - l.from.wz, along);
    l.up.setXYZ(i, ux, uy, uz);
    l.how.setXY(i, h(4), puff ? 1 : 0);
    l.count += 1;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const { mesh } of this.laid) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
