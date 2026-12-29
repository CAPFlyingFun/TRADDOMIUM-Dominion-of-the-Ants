/**
 * A STAGE FOR ONE ANIMAL: a palm's width of ground under the game's own sun, sky and shadows, a few stones if they are wanted, and a camera that goes anywhere. `page.ts` puts the spider and the beetle on it.
 * It stands where the game does, far from the middle of the island, and is drawn round the same moving origin, or what goes wrong there would not be seen here.
 */
import * as THREE from 'three';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { originAt, setOrigin } from '../../src/engine/world/origin';
import { mulberry32, valueNoise } from '../../src/engine/world/random';
import { lightLikeGround } from '../../src/game/ants/antModel';
import { NearShadow } from '../../src/game/ground/NearShadow';
import { NEAR_SHADOW } from '../../src/game/ground/nearShadowSizes';
import { CombinedSurface, newHit, solidDistance, type Solid } from '../../src/game/ground/surface';
import { v3, type Vec3 } from '../../src/game/vec';
import { knotAt, threadsIn, type Hold, type Pattern, type Site, type Web } from '../../src/game/webs/contract';
import { planWeb } from '../../src/game/webs/plan';
import { WebView } from '../../src/game/webs/WebView';

type Spot = readonly [number, number, number];
export interface Look {
  /** Cm from the middle of the patch. */
  readonly from: Spot;
  readonly to: Spot;
  readonly fov?: number;
  readonly up?: Spot;
}

/** So far round where a spider sits in her web its threads can be held on to, cm, and so thick they are for that. */
const REACH = 12, THREAD = 0.003;
const TAU = Math.PI * 2;
/** How high over the ground the middle of a web is, how far across it goes, and how far off what it is fastened to is, cm. */
const WEBS: Readonly<Record<Pattern, { readonly high: number; readonly across: number; readonly far: number }>> = { wheel: { high: 34, across: 42, far: 30 }, tangle: { high: 7, across: 16, far: 11 }, loose: { high: 11, across: 23, far: 16 }, funnel: { high: 6, across: 24, far: 16 } };

/** Somewhere to hang one: things to fasten it to all round, nearer and farther, and the ground under it. */
function siteFor(pattern: Pattern, seed: number): Site {
  const r = mulberry32(seed * 77 + 5), { high, across, far } = WEBS[pattern], at = v3(MIDDLE.wx, high, MIDDLE.wz), holds: Hold[] = [], lean = 0.17;
  const hold = (x: number, y: number, z: number, out: Vec3): void => { holds.push({ at: v3(at.x + x, Math.max(0, at.y + y), at.z + z), out, strong: 0.5 + 0.5 * r() }); };
  if (pattern === 'wheel') for (let i = 0; i < 12; i += 1) {
    const a = ((i + 0.7 * r()) / 12) * TAU, d = far + 22 * r();
    hold(Math.cos(a) * d, Math.sin(a) * d * 0.95, 8 * (r() - 0.5) - Math.sin(a) * d * lean, v3(-Math.cos(a), -Math.sin(a), 0));
  }
  else {
    for (let i = 0; i < 46; i += 1) {
      const a = r() * TAU, d = far + 4 * r();
      hold(Math.cos(a) * d, -high + 1 + (high + 8) * r(), Math.sin(a) * d, v3(-Math.cos(a), 0.1, -Math.sin(a)));
    }
    if (pattern === 'tangle') for (let i = 0; i < 90; i += 1) {
      const a = r() * TAU, d = far * 0.8 * Math.sqrt(r());
      hold(Math.cos(a) * d, -high, Math.sin(a) * d, v3(0, 1, 0));
    }
  }
  return { pattern, at, faces: pattern === 'wheel' ? v3(0, lean, Math.sqrt(1 - lean * lean)) : v3(0, 1, 0), across, holds };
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
  /** The web that hangs there. */
  hung: { readonly web: Web; readonly view: WebView } | null = null;
  private wrapped: THREE.Object3D | null = null;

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
    this.hung?.view.dispose();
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

  /** A web of the game's own (`src/game/webs/`) over the middle, fastened to nothing one could see. Its threads are there to hold on to round where its spider is. */
  web(pattern: Pattern, seed = 4): Web {
    const web = planWeb(siteFor(pattern, seed), seed);
    if (web === null) throw new Error(`no ${pattern} to be made there`);
    const view = new WebView(web), heart = knotAt(web, web.heart);
    for (let i = 0; i < threadsIn(web); i += 1) {
      const a = knotAt(web, web.from[i]), b = knotAt(web, web.to[i]);
      if (solidDistance({ shape: 'capsule', kind: 'plant', ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, ra: 0, rb: 0 }, heart.x, heart.y, heart.z, v3()) < REACH) this.solids.push({ shape: 'capsule', kind: 'plant', ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, ra: THREAD, rb: THREAD });
    }
    this.hung = { web, view };
    this.scene.add(view.mesh);
    return web;
  }

  /** Something wrapped in silk, `r` half as big as it is, cm. There is never more than one. Null: none. */
  bundle(at: Vec3 | null, r: Vec3 = v3(0.15, 0.14, 0.24)): void {
    this.wrapped?.removeFromParent();
    this.wrapped = null;
    if (at === null) return;
    const skin = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(0.6, 0.6, 0.57), roughness: 0.6 }), mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), skin), { position } = mesh.geometry.attributes, [lx, lz] = local(at.x - MIDDLE.wx, at.z - MIDDLE.wz);
    // Whatever it was, there are legs under the silk.
    for (let i = 0; i < position.count; i += 1) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)], k = 0.86 + 0.3 * valueNoise(x * 3.1 + 7, z * 3.1 + y * 2, 21);
      position.setXYZ(i, x * k * r.x, y * k * r.y, z * k * r.z);
    }
    mesh.geometry.computeVertexNormals();
    lightLikeGround(skin);
    mesh.position.set(lx, at.y, lz);
    mesh.castShadow = mesh.receiveShadow = true;
    this.props.add(mesh);
    this.wrapped = mesh;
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
      this.hung?.view.update({ eye: v3(MIDDLE.wx + from[0], from[1], MIDDLE.wz + from[2]), dot: 2 / (camera.projectionMatrix.elements[5] * high), sharp: 1, wind: v3(), air: this.scene.background as THREE.Color, dt: 0 });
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
