/**
 * THE THINGS THAT WERE CARRIED OFF, DRAWN: in somebody's jaws, on their way down,
 * or where they were laid. They wear what they wore before (`thingMaterial`), and
 * are kept out of the long lists in `ThingsView.ts`, which are only written now
 * and then: these may move in every frame, and there are only a few of them.
 *
 * And the rim round the one thing she would take hold of now: pale round just anything, and gold, with a slow pulse, round
 * what the quest she is at asks for.
 */
import * as THREE from 'three';
import { world } from '../../engine/world/coords';
import { toLocal } from '../../engine/world/origin';
import { castInto } from './NearShadow';
import { outward, type Load, type Place } from './load';
import type { GroundPaint } from './paint';
import { SCRAPS } from './scraps';
import type { SeeThrough } from './SeeThrough';
import type { ThingStore } from './thingStore';
import { ballShape, scrapShade, scrapShape, stickShape, thingDepth, thingMaterial, upload, type ThingShape, type ThingUniforms } from './ThingsView';
import { AT_EXTRA, AT_FOOT, AT_LOOK, AT_SEEN, BALL, SCRAP, STICK, STICK_TAPER, STRIDE } from './things';
import { set, v3 } from '../vec';

/** Something that is not at rest: in jaws, or falling. */
export interface Mover {
  readonly load: Load;
  readonly place: Place;
}

/** Room for this many pieces of each shape: balls, sticks, and each of the scraps. */
const ROOM = Object.freeze({ ball: 256, stick: 224, scrap: 64 });
/** cm she may go before it is all written from where she is now. */
const REBASE = 40;
const RIM = Object.freeze({ wanted: new THREE.Color(0xffc247), other: new THREE.Color(0xffe9c4) });
/** Seconds a pulse takes. */
const PULSE = 1.25;

interface Stamp {
  readonly mesh: THREE.InstancedMesh;
  readonly thing: THREE.InstancedBufferAttribute;
  readonly turn: THREE.InstancedBufferAttribute;
}

const p = v3(), q = v3();
const basis = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
const now = new THREE.Quaternion(), first = new THREE.Quaternion();

/** Which way up a place is, as one rotation. */
export function quaternionOf({ up, forward }: Pick<Place, 'up' | 'forward'>, out: THREE.Quaternion): THREE.Quaternion {
  Y.set(up.x, up.y, up.z);
  Z.set(forward.x, forward.y, forward.z);
  return out.setFromRotationMatrix(basis.makeBasis(X.crossVectors(Y, Z), Y, Z));
}

export class MovedView {
  readonly group = new THREE.Group();
  /** The rim, apart, or it would be sorted and shaded with the rest. */
  readonly rim = new THREE.Group();
  private readonly stamps: Stamp[] = [];
  private readonly rims: THREE.InstancedMesh[] = [];
  private readonly worn: { mesh: THREE.InstancedMesh; whole: THREE.Material; thinned: THREE.Material }[] = [];
  private readonly made: { dispose(): void }[] = [];
  private readonly uniforms: ThingUniforms = { ant: { value: new THREE.Vector3() }, eye: { value: new THREE.Vector3() } };
  /** For all the rims: the colour, and how strong it is in the middle and at the edge. */
  private readonly shine = { uColor: { value: new THREE.Color() }, uGlow: { value: new THREE.Vector2() } };
  private readonly base = { wx: NaN, height: 0, wz: NaN };
  private wrote = { version: -1, moving: false };
  /** Goes up whenever the lists were written anew. */
  written = 0;

  constructor(private readonly store: ThingStore, paint: GroundPaint, see: SeeThrough['uniforms']) {
    this.group.name = 'moved-things';
    this.rim.name = 'reach';
    const depths = [thingDepth(false, this.uniforms), thingDepth(true, this.uniforms)];
    this.made.push(...depths);
    const wear = (kind: ThingShape): readonly [THREE.Material, THREE.Material] => {
      const pair = [thingMaterial(kind, paint, this.uniforms, undefined, true), thingMaterial(kind, paint, this.uniforms, see, true)] as const;
      this.made.push(...pair);
      return pair;
    };
    const ball = wear('ball'), stick = wear('stick'), scrap = wear('scrap'), ballShade = ballShape(2), stickShade = stickShape(5, false);
    this.made.push(ballShade, stickShade);
    this.stamp(ballShape(4), ball, ROOM.ball, ballShade, depths[0], 'ball');
    this.stamp(stickShape(8, true), stick, ROOM.stick, stickShade, depths[1], 'stick');
    for (const s of SCRAPS) {
      const shade = scrapShade(s);
      this.made.push(shade);
      this.stamp(scrapShape(s), scrap, ROOM.scrap, shade, depths[0], 'scrap');
    }
  }

  private stamp(shape: THREE.BufferGeometry, [whole, thinned]: readonly [THREE.Material, THREE.Material], room: number, shade: THREE.BufferGeometry, depth: THREE.Material, kind: ThingShape): void {
    const mesh = new THREE.InstancedMesh(shape, whole, room);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const thing = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const turn = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(THREE.DynamicDrawUsage);
    shape.setAttribute('aThing', thing);
    shape.setAttribute('aTurn', turn);
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 460);
    mesh.onBeforeRender = (_gl, _scene, camera) => { this.uniforms.eye.value.setFromMatrixPosition(camera.matrixWorld).sub(this.group.position); };
    mesh.receiveShadow = true;
    mesh.count = 0;
    mesh.visible = false;
    this.group.add(mesh);
    castInto('near', mesh, shade, depth);
    this.worn.push({ mesh, whole, thinned });
    this.stamps.push({ mesh, thing, turn });

    const line = new THREE.InstancedMesh(shape.clone(), rimMaterial(kind, this.shine), 4);
    line.geometry.setAttribute('aThing', new THREE.InstancedBufferAttribute(new Float32Array(16), 4));
    line.geometry.deleteAttribute('aTurn');
    line.count = 0;
    line.visible = false;
    line.frustumCulled = false;
    this.rim.add(line);
    this.rims.push(line);
    this.made.push(line.geometry, line.material as THREE.Material, line);
  }

  /** Put on the materials that can thin, or take them off. */
  thin(on: boolean): void {
    for (const w of this.worn) w.mesh.material = on ? w.thinned : w.whole;
  }

  /**
   * Once a frame, after everybody has moved. `movers`: what is not at rest. `version`: goes up when something lies elsewhere.
   * `reach`: what she could take hold of now, and whether her quest asks for it.
   */
  update(at: { readonly wx: number; readonly wz: number }, height: number, movers: readonly Mover[], version: number, reach: Mover | null, wanted = false): void {
    const { base, stamps } = this, moving = movers.length > 0;
    // Written not!(x < y), so that the first time counts.
    const far = !(Math.max(Math.abs(at.wx - base.wx), Math.abs(at.wz - base.wz), Math.abs(height - base.height)) < REBASE);
    if (moving || this.wrote.moving || version !== this.wrote.version || far) {
      this.wrote = { version, moving };
      if (far) {
        base.wx = Math.round(at.wx);
        base.wz = Math.round(at.wz);
        base.height = Math.round(height);
      }
      for (const s of stamps) s.mesh.count = 0;
      const busy = new Set(movers.map((m) => m.load.name));
      for (const { load, place } of movers) this.put(load, place);
      for (const l of this.store.lying.values()) if (!busy.has(l.load.name)) this.put(l.load, l.at, l.square.data);
      for (const s of stamps) {
        const { count } = s.mesh;
        s.mesh.visible = count > 0;
        upload(s.mesh.instanceMatrix, count * 16);
        upload(s.mesh.instanceColor as THREE.InstancedBufferAttribute, count * 3);
        upload(s.thing, count * 4);
        upload(s.turn, count * 4);
      }
      this.written += 1;
    }
    const l = toLocal(world(base.wx, base.wz));
    this.group.position.set(l.lx, base.height, l.lz);
    this.rim.position.copy(this.group.position);
    this.uniforms.ant.value.set(at.wx - base.wx, height - base.height, at.wz - base.wz);
    this.outline(reach);
    if (reach === null) return;
    const { uColor, uGlow } = this.shine, beat = wanted ? 0.5 + 0.5 * Math.sin((performance.now() / 1000 / PULSE) * 2 * Math.PI) : 0;
    uColor.value.copy(wanted ? RIM.wanted : RIM.other);
    if (wanted) uGlow.value.set(0.16 + 0.26 * beat, 1);
    else uGlow.value.set(0.05, 0.75);
  }

  /** One thing's matrix, piece by piece, from the base. */
  private pieces(load: Load, place: Place, into: (which: number, o: number, write: (m: Float32Array, k: number) => void) => void): void {
    const d = load.pieces, { base } = this;
    for (let i = 0, o = 0; i < load.count; i += 1, o += STRIDE) {
      const form = load.forms[i], from = o;
      into(form === BALL ? 0 : form === STICK ? 1 : 2 + form - SCRAP, o, (m, k) => {
        for (let e = 0; e < 4; e += 1) {
          outward(place, set(p, d[from + e * 3], d[from + e * 3 + 1], d[from + e * 3 + 2]), q);
          m[k + e * 4] = q.x;
          m[k + e * 4 + 1] = q.y;
          m[k + e * 4 + 2] = q.z;
          m[k + e * 4 + 3] = e === 3 ? 1 : 0;
        }
        m[k + 12] += place.wx - base.wx;
        m[k + 13] += place.height - base.height;
        m[k + 14] += place.wz - base.wz;
      });
    }
  }

  /** `lies`: its numbers where it lies, for the dark at its foot. In the air there is none. */
  private put(load: Load, place: Place, lies?: Float32Array): void {
    const d = load.pieces;
    // From the way it lay by nature to the way it is now.
    quaternionOf(place, now).multiply(quaternionOf(load.home, first).invert());
    this.pieces(load, place, (which, o, write) => {
      const { mesh, thing, turn } = this.stamps[which], i = mesh.count;
      if (i >= turn.count) return;
      write(mesh.instanceMatrix.array as Float32Array, i * 16);
      ((mesh.instanceColor as THREE.InstancedBufferAttribute).array as Float32Array).set(d.subarray(o + 12, o + 15), i * 3);
      (thing.array as Float32Array).set([d[o + AT_SEEN], d[o + AT_LOOK], lies?.[o + AT_FOOT] ?? -100, d[o + AT_EXTRA]], i * 4);
      (turn.array as Float32Array).set([now.x, now.y, now.z, now.w], i * 4);
      mesh.count = i + 1;
    });
  }

  private outline(reach: Mover | null): void {
    for (const r of this.rims) r.count = 0;
    if (reach !== null) {
      this.pieces(reach.load, reach.place, (which, o, write) => {
        const line = this.rims[which], i = line.count;
        if (i >= 4) return;
        write(line.instanceMatrix.array as Float32Array, i * 16);
        const thing = line.geometry.getAttribute('aThing') as THREE.InstancedBufferAttribute;
        thing.setW(i, reach.load.pieces[o + AT_EXTRA]);
        thing.needsUpdate = line.instanceMatrix.needsUpdate = true;
        line.count = i + 1;
      });
    }
    for (const r of this.rims) r.visible = r.count > 0;
  }

  dispose(): void {
    for (const s of this.stamps) {
      s.mesh.geometry.dispose();
      s.mesh.dispose();
    }
    for (const m of this.made) m.dispose();
    this.group.removeFromParent();
    this.rim.removeFromParent();
  }
}

/** Brightest where the thing turns away from the eye, and a hair outside it, so it reads as a rim round it at any distance. */
function rimMaterial(kind: ThingShape, shine: Record<'uColor' | 'uGlow', THREE.IUniform>): THREE.ShaderMaterial {
  const stick = kind === 'stick';
  return new THREE.ShaderMaterial({
    uniforms: { ...shine }, transparent: true, depthWrite: false, side: kind === 'scrap' ? THREE.DoubleSide : THREE.FrontSide,
    vertexShader: /* glsl */ `
      attribute vec4 aThing;
      ${stick ? 'attribute vec2 aRoll;' : ''}
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vec3 at = position;
        ${stick ? `float far = position.y > 0.5 ? 1.0 : 0.0;
        float thin = mix(1.0, ${STICK_TAPER}, far);
        at = vec3(position.x * thin, far + aRoll.x * aThing.w * thin, position.z * thin);` : ''}
        mat3 turn = mat3(instanceMatrix);
        vec3 size = vec3(dot(turn[0], turn[0]), dot(turn[1], turn[1]), dot(turn[2], turn[2]));
        vN = normalize(normalMatrix * (turn * (${stick ? 'vec3(normal.x, normal.y / aThing.w, normal.z)' : 'normal'} / size)));
        vec4 seen = modelViewMatrix * instanceMatrix * vec4(at, 1.0);
        seen.xyz += vN * 0.0055 * -seen.z;
        vV = -seen.xyz;
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec2 uGlow;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float edge = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        gl_FragColor = vec4(uColor, mix(uGlow.x, uGlow.y, edge * edge));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
