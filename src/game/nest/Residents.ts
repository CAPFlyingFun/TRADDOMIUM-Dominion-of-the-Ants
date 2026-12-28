/**
 * WHOEVER LIVES IN THE NEST, drawn: the queen, breathing and feeling about her, the
 * larvae turning in their sleep, and what lies in the rooms (`rooms.ts`).
 */
import * as THREE from 'three';
import { isPlain, plainSkin, shapeAt } from '../../engine/fauna/detail';
import { insectModel } from '../../engine/fauna/insects';
import { toLocal } from '../../engine/world/origin';
import type { AntPose } from '../ants/body';
import { lightLikeGround } from '../ants/antModel';
import { AntView, prepareAnt } from '../ants/AntView';
import type { SurfaceWorld } from '../ground/surface';
import { INSECT_DETAIL, type WorldSettings } from '../settings';
import { EGG_THICK, LARVA_THICK, SEED_THICK, type Furnished, type Lying } from './rooms';

const EGG = 0xf1e6cf;
const SEED_COLOURS = [0x9a7440, 0x5d3c22, 0xc0a066, 0x7a5a34] as const;
/** How far a larva turns about its own length, rad, and how fast, rad/s. */
const TURNS = 0.5, STIRS = 0.55;

/** How far outside a room, cm, it can still be looked into through its tunnel. */
const LOOKS_IN = 14;

/** The queen's model didn't come: it is asked for again after so many seconds. */
const AGAIN = 10;

const larvaModel = (): Promise<THREE.Object3D> => insectModel('models/larva.glb', () => new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 9), new THREE.MeshLambertMaterial({ color: EGG })), INSECT_DETAIL);

/**
 * The queen and the larvae, fetched and made behind the loading screen. They used to come when they came, and whoever went on
 * with a world where the phone was slow to get them found an empty room (Joshua, 2026-12-25: "I had to restart for the queen
 * to show").
 */
export async function prepareResidents(): Promise<void> {
  await Promise.all([prepareAnt('queen'), larvaModel()]);
}

const near = (eye: THREE.Vector3, at: THREE.Vector3, from: THREE.Vector3): number => Math.hypot(from.x + at.x - eye.x, from.y + at.y - eye.y, from.z + at.z - eye.z);

/** The middle of the nest. */
interface Middle {
  readonly wx: number;
  readonly height: number;
  readonly wz: number;
}

/** What there is many of looks like. */
interface Heaped {
  readonly shape: THREE.BufferGeometry;
  readonly skin: THREE.Material;
}

/** A ball that holds all of these, however they turn, measured from the middle of the nest. */
function ballRound(list: readonly Lying[], middle: Middle): THREE.Sphere {
  const ball = new THREE.Sphere().setFromPoints(list.map((l) => new THREE.Vector3(l.at.wx - middle.wx, l.height - middle.height, l.at.wz - middle.wz)));
  ball.radius += 0.5;
  return ball;
}

const X = new THREE.Vector3();
const Y = new THREE.Vector3();
const Z = new THREE.Vector3();
const place = new THREE.Matrix4();
const roll = new THREE.Matrix4();
const size = new THREE.Vector3();

export class Residents {
  readonly group = new THREE.Group();
  private queen = new AntView('queen', true);
  /** What holds her, whichever model that is. Drawn in the scene's own place, and not from the middle of the nest. */
  readonly her = new THREE.Group();
  /** Another try at her model, and how long it is until there is one, s. */
  private another: AntView | null = null;
  private patience = AGAIN;
  private in_!: Furnished;
  /** The middle of the nest: everything is placed from there, and the group is moved with it. */
  private middle!: Middle;
  /** Where the queen stands. */
  pose!: AntPose;
  private readonly egg: Heaped = { shape: new THREE.IcosahedronGeometry(0.5, 1), skin: this.skin(new THREE.MeshLambertMaterial({ color: 0xffffff })) };
  private readonly seed: Heaped = { shape: new THREE.SphereGeometry(0.5, 14, 9), skin: this.skin(new THREE.MeshLambertMaterial({ color: 0xffffff })) };
  private eggs: THREE.InstancedMesh | null = null;
  private seeds: THREE.InstancedMesh | null = null;
  /** The larva's model, once it is here: its shape and skin, how it is turned and how thick it is for its length. */
  private larva: (Heaped & { readonly own: THREE.Matrix4; readonly thick: number }) | null = null;
  private larvae: THREE.InstancedMesh | null = null;
  private clock = 0;
  private gone = false;

  constructor() {
    this.group.name = 'nest residents';
    this.her.name = 'queen';
    this.her.add(this.queen.group);
    void larvaModel().then((root) => {
      if (!this.gone) this.meetLarva(root);
    });
  }

  /** They live here now. What they look like stays from one nest to the next, or the chip would build it anew. */
  moveInto(rooms: Furnished, middle: Middle): void {
    const { queen, eggs, seeds } = rooms;
    this.in_ = rooms;
    this.middle = middle;
    this.pose = { at: queen.at, height: queen.height, up: queen.up, forward: queen.forward, mode: 'surface', speed: 0 };
    for (const mesh of [this.eggs, this.seeds, this.larvae]) this.clearOut(mesh);
    this.eggs = this.many(eggs, this.egg, () => EGG, EGG_THICK, 0.5);
    this.seeds = this.many(seeds, this.seed, (l) => SEED_COLOURS[Math.floor(l.dice * SEED_COLOURS.length)], SEED_THICK, 0.42);
    this.group.add(this.eggs, this.seeds);
    this.layLarvae();
  }

  private clearOut(mesh: THREE.InstancedMesh | null): void {
    mesh?.removeFromParent();
    mesh?.dispose();
  }

  private skin(material: THREE.Material): THREE.Material {
    lightLikeGround(material);
    return material;
  }

  private many(list: readonly Lying[], { shape, skin }: Heaped, colour: (l: Lying) => number, thick: number, over: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(shape, skin, list.length), c = new THREE.Color();
    list.forEach((l, i) => {
      this.frame(l, l.long * thick * over);
      place.scale(size.set(l.long * thick, l.long * thick, l.long));
      mesh.setMatrixAt(i, place);
      mesh.setColorAt(i, c.setHex(colour(l)).multiplyScalar(0.8 + 0.4 * ((l.dice * 7) % 1)));
    });
    mesh.computeBoundingSphere();
    return mesh;
  }

  /** `place`: standing at a thing's middle, `up` cm over the floor. */
  private frame(l: Lying, up: number): void {
    const { middle } = this;
    Y.set(l.up.x, l.up.y, l.up.z);
    Z.set(l.forward.x, l.forward.y, l.forward.z);
    X.crossVectors(Y, Z);
    place.makeBasis(X, Y, Z).setPosition(l.at.wx - middle.wx + Y.x * up, l.height - middle.height + Y.y * up, l.at.wz - middle.wz + Y.z * up);
  }

  /** The model, its longest side along the way a larva lies. */
  private meetLarva(root: THREE.Object3D): void {
    let found: THREE.Mesh | null = null;
    root.updateMatrixWorld(true);
    root.traverse((o) => { if ((o as THREE.Mesh).isMesh) found ??= o as THREE.Mesh; });
    if (found === null) return;
    const mesh = found as THREE.Mesh, box = new THREE.Box3().setFromObject(mesh, true), wide = box.getSize(new THREE.Vector3()), middle = box.getCenter(new THREE.Vector3());
    const own = new THREE.Matrix4().makeTranslation(-middle.x, -middle.y, -middle.z).multiply(mesh.matrixWorld);
    // The longest side becomes z.
    if (wide.x >= wide.y && wide.x >= wide.z) own.premultiply(roll.makeRotationY(-Math.PI / 2));
    else if (wide.y >= wide.z) own.premultiply(roll.makeRotationX(Math.PI / 2));
    const long = Math.max(wide.x, wide.y, wide.z), [, second] = [wide.x, wide.y, wide.z].sort((a, b) => b - a);
    own.premultiply(roll.makeScale(1 / long, 1 / long, 1 / long));
    // Small as they are, their lightest shape is all that can be made out.
    const shape = shapeAt(mesh.geometry, INSECT_DETAIL.steps.length), skin = this.skin((isPlain(mesh.geometry, INSECT_DETAIL.steps.length) ? plainSkin(mesh.material as THREE.Material) : mesh.material as THREE.Material).clone());
    this.larva = { shape, skin, own, thick: second / long };
    this.layLarvae();
  }

  /** One of the model for each of them. */
  private layLarvae(): void {
    const { larva, in_, middle } = this;
    if (larva === null) return;
    const copies = new THREE.InstancedMesh(larva.shape, larva.skin, in_.larvae.length);
    copies.name = 'larvae';
    copies.boundingSphere = ballRound(in_.larvae, middle);
    this.larvae = copies;
    this.group.add(copies);
    this.stir();
  }

  private stir(): void {
    const { larvae: mesh, larva } = this;
    if (mesh === null || larva === null) return;
    const { own, thick } = larva;
    this.in_.larvae.forEach((l, i) => {
      const t = this.clock * STIRS * (0.7 + 0.6 * l.dice) + l.dice * 40;
      this.frame(l, l.long * Math.max(thick, LARVA_THICK) * 0.42);
      // Mostly still, and then it turns over a little.
      place.multiply(roll.makeRotationZ(TURNS * Math.sin(t) * Math.abs(Math.sin(t * 0.37))));
      place.multiply(roll.makeRotationY(0.12 * Math.sin(t * 1.7)));
      place.scale(size.setScalar(l.long)).multiply(own);
      mesh.setMatrixAt(i, place);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  /** Once a frame. `seen`: the eye is in the nest. */
  update(settings: WorldSettings, dt: number, surface: SurfaceWorld, seen: boolean, eye: THREE.Vector3): void {
    this.group.visible = seen;
    this.queen.group.visible = false;
    if (!seen) return;
    const { lx, lz } = toLocal({ wx: this.middle.wx, wz: this.middle.wz } as AntPose['at']);
    this.group.position.set(lx, this.middle.height, lz);
    this.clock += dt;
    // What lies in a room is behind its walls from anywhere else in the nest.
    for (const mesh of [this.eggs, this.seeds, this.larvae]) {
      const ball = mesh?.boundingSphere ?? null;
      if (mesh !== null && ball !== null) mesh.visible = near(eye, ball.center, this.group.position) < ball.radius + LOOKS_IN;
    }
    if (this.larvae?.visible === true) this.stir();
    this.askAgain(dt);
    // The queen is always there, from wherever in the nest: one ant costs nothing where nobody looks at her.
    this.queen.group.visible = true;
    this.queen.update(this.pose, 0, settings, dt, undefined, surface);
  }

  /** Something plain stands there for the queen: is her own model to be had by now? */
  private askAgain(dt: number): void {
    const { another, queen, her } = this;
    if (another === null) {
      if (!queen.standIn) return;
      this.patience -= dt;
      if (this.patience > 0) return;
      this.patience = AGAIN;
      this.another = new AntView('queen', true);
    } else if (another.ready) {
      this.another = null;
      if (another.standIn) another.dispose();
      else {
        her.remove(queen.group);
        queen.dispose();
        her.add(another.group);
        this.queen = another;
      }
    }
  }

  /** The drops in the store. */
  get honey(): readonly Lying[] {
    return this.in_.honey;
  }

  /** The water in it, or null. */
  get pool(): Lying | null {
    return this.in_.pool;
  }

  /** The seeds in it. */
  get grain(): readonly Lying[] {
    return this.in_.seeds;
  }

  dispose(): void {
    this.gone = true;
    this.queen.dispose();
    this.another?.dispose();
    this.group.removeFromParent();
    this.her.removeFromParent();
    for (const mesh of [this.eggs, this.seeds, this.larvae]) this.clearOut(mesh);
    for (const { shape } of [this.egg, this.seed]) shape.dispose();
    for (const kind of [this.egg, this.seed, this.larva]) kind?.skin.dispose();
  }
}
