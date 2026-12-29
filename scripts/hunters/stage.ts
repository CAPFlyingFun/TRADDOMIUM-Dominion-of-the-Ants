/**
 * A STAGE FOR ONE ANIMAL: a palm's width of ground under the game's own sun, sky and shadows, a few stones if they are wanted, and a camera that goes anywhere. `page.ts` puts the spider and the beetle on it.
 * It stands where the game does, far from the middle of the island, and is drawn round the same moving origin, or what goes wrong there would not be seen here.
 */
import * as THREE from 'three';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { originAt, setOrigin } from '../../src/engine/world/origin';
import { stableHash, valueNoise } from '../../src/engine/world/random';
import { lightLikeGround } from '../../src/game/ants/antModel';
import { NearShadow } from '../../src/game/ground/NearShadow';
import { NEAR_SHADOW } from '../../src/game/ground/nearShadowSizes';
import { CombinedSurface, newHit, type Solid } from '../../src/game/ground/surface';

type Spot = readonly [number, number, number];
export interface Look {
  /** Cm from the middle of the patch. */
  readonly from: Spot;
  readonly to: Spot;
  readonly fov?: number;
  readonly up?: Spot;
}

/** The middle of the patch: near the first nest. */
export const MIDDLE = world(2_551_167, -914_672);
setOrigin(MIDDLE);

export class Stage {
  readonly canvas = document.getElementById('c') as HTMLCanvasElement;
  readonly gl: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 1.5, 0.05, 400);
  readonly solids: Solid[] = [];
  readonly surface: CombinedSurface;
  private readonly sun = new THREE.DirectionalLight(0xffffff, 1.15);
  private readonly sky = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  private readonly near = new NearShadow({ ...NEAR_SHADOW.medium, every: 1 });
  private readonly toSun = new THREE.Vector3();
  private readonly props = new THREE.Group();
  /** How high the ground is, cm from the middle of the patch. */
  heightAt: (x: number, z: number) => number = () => 0;
  /** How high over that threads are stretched, cm, or null: there are none. */
  hung: number | null = null;

  constructor() {
    this.gl = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, preserveDrawingBuffer: true });
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(256, 256);
    Object.assign(this.sun.shadow.camera, { left: -250, right: 250, top: 250, bottom: -250, near: 1, far: 2500 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.scene.add(this.sun, this.sun.target, this.sky, this.near.light, this.near.light.target, this.props);
    this.surface = new CombinedSurface({ heightAt: (at) => this.heightAt(at.wx - MIDDLE.wx, at.wz - MIDDLE.wz) }, { solidsNear: () => this.solids });
    this.day();
  }

  /** How bright it is, as the game has it: `high` is how high the sun stands, degrees, and `dim` how much light there is. */
  day(high = 34, around = 65, dim = 1): void {
    const e = (high * Math.PI) / 180, a = (around * Math.PI) / 180, noon = Math.min(1, high / 60);
    this.sun.color.setRGB(1, 0.905 + 0.05 * noon, 0.745 + 0.15 * noon);
    this.sun.intensity = 1.15 * dim;
    this.sky.color.setRGB(0.3375 * dim, 0.4682 * dim, 0.5639 * dim);
    this.sky.groundColor.setRGB(0.0684 * dim, 0.0562 * dim, 0.0357 * dim);
    this.toSun.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
    this.scene.background = new THREE.Color().setRGB(0.42 * dim, 0.5 * dim, 0.52 * dim);
  }

  /** New ground, `span` cm wide, and nothing on it. */
  ground(heightAt: (x: number, z: number) => number = () => 0, span = 22, cells = 300): void {
    this.props.clear();
    this.solids.length = 0;
    this.hung = null;
    this.heightAt = heightAt;
    const [ox, oz] = local(0, 0), shape = new THREE.PlaneGeometry(span, span, cells, cells).rotateX(-Math.PI / 2), { position } = shape.attributes, colour = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i), z = position.getZ(i), grain = 0.45 + 0.75 * (valueNoise(x * 9, z * 9, 3) * 0.5 + valueNoise(x * 23, z * 23, 4) * 0.5), broad = valueNoise(x * 0.7, z * 0.7, 5);
      position.setXYZ(i, x + ox, heightAt(x, z) + (valueNoise(x * 16, z * 16, 8) - 0.5) * 0.02, z + oz);
      colour.set([0.105 * grain + 0.03 * broad, 0.062 * grain + 0.018 * broad, 0.034 * grain + 0.01 * broad], i * 3);
    }
    shape.setAttribute('color', new THREE.BufferAttribute(colour, 3));
    shape.computeVertexNormals();
    const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), mesh = new THREE.Mesh(shape, skin);
    lightLikeGround(skin);
    mesh.receiveShadow = true;
    this.props.add(mesh);
  }

  /** A stone to stand on. */
  stone(x: number, z: number, rx: number, ry: number, rz: number, turn = 0): void {
    const y = this.heightAt(x, z), skin = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(0.11, 0.075, 0.05), roughness: 0.9 }), mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), skin), [lx, lz] = local(x, z);
    this.solids.push({ shape: 'ellipsoid', kind: 'rock', x: MIDDLE.wx + x, y, z: MIDDLE.wz + z, rx, ry, rz, up: { x: 0, y: 1, z: 0 }, side: { x: Math.cos(turn), y: 0, z: Math.sin(turn) } });
    lightLikeGround(skin);
    mesh.scale.set(rx, ry, rz);
    mesh.rotation.y = -turn;
    mesh.position.set(lx, y, lz);
    mesh.castShadow = mesh.receiveShadow = true;
    this.props.add(mesh);
  }

  /** Threads so high over the middle, to every side and none like the other, as a widow spins them. She holds on to the nearest. */
  web(high: number, wide = 5, many = 64): void {
    const skin = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(0.5, 0.52, 0.55), roughness: 0.35 }), thick = 0.003, own = (i: number, what: number): number => stableHash(i, what, 0x3eb) - 0.5;
    this.hung = high;
    for (let i = 0; i < many; i += 1) {
      const a = own(i, 0) * Math.PI * 2, off = own(i, 1) * wide * 1.1, c = Math.cos(a), s = Math.sin(a), ends = [1, -1].map((e) => new THREE.Vector3(-s * off + c * wide * e, high + own(i, 3 + e) * 0.22, c * off + s * wide * e));
      const [p, q] = ends, along = q.clone().sub(p), mesh = new THREE.Mesh(new THREE.CylinderGeometry(thick, thick, along.length(), 5, 1), skin), mid = p.clone().add(q).multiplyScalar(0.5), [lx, lz] = local(mid.x, mid.z);
      this.solids.push({ shape: 'capsule', kind: 'plant', ax: MIDDLE.wx + p.x, ay: p.y, az: MIDDLE.wz + p.z, bx: MIDDLE.wx + q.x, by: q.y, bz: MIDDLE.wz + q.z, ra: thick, rb: thick });
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize());
      mesh.position.set(lx, mid.y, lz);
      this.props.add(mesh);
    }
  }

  /** The way out of the ground there. */
  normalAt(x: number, z: number): { x: number; y: number; z: number } {
    const { normal } = this.surface.nearest(pointAt(x, z), this.heightAt(x, z), newHit());
    return { x: normal.x, y: normal.y, z: normal.z };
  }

  /** Several looks on one sheet, each `wide` by `high` dots, so many beside one another. */
  sheet(looks: readonly (Look & { readonly before?: () => void })[], across: number, wide: number, high: number): void {
    const { gl, camera } = this, down = Math.ceil(looks.length / across);
    gl.setSize(across * wide, down * high, false);
    gl.setScissorTest(true);
    looks.forEach((look, i) => {
      look.before?.();
      const { from, to, fov = 50, up = [0, 1, 0] } = look, [fx, fz] = local(from[0], from[2]), [tx, tz] = local(to[0], to[2]), at = new THREE.Vector3(tx, to[1], tz), x = (i % across) * wide, y = (down - 1 - Math.floor(i / across)) * high;
      camera.aspect = wide / high;
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.up.set(...(up as [number, number, number]));
      camera.position.set(fx, from[1], fz);
      camera.lookAt(at);
      camera.updateMatrixWorld(true);
      this.sun.position.copy(at).addScaledVector(this.toSun, 1000);
      this.sun.target.position.copy(at);
      this.sun.target.updateMatrixWorld();
      this.near.update(this.sun, this.toSun, at, 1);
      gl.setViewport(x, y, wide, high);
      gl.setScissor(x, y, wide, high);
      gl.render(this.scene, camera);
    });
    gl.setScissorTest(false);
  }

  /** How tall something so long comes out so far off, dots, as the game asks it. */
  readonly dotsAt = (length: number, distance: number): number => (this.camera.projectionMatrix.elements[5] * DOTS_HIGH * length) / (2 * distance);
}

/** So tall is the picture on Joshua's phone, dots: his 430 points at three to a point. */
const DOTS_HIGH = 1290;

export const pointAt = (x: number, z: number): WorldPoint => world(MIDDLE.wx + x, MIDDLE.wz + z);
/** From cm round the middle to where that is drawn. */
export function local(x: number, z: number): [number, number] {
  const origin = originAt();
  return [MIDDLE.wx + x - origin.wx, MIDDLE.wz + z - origin.wz];
}
