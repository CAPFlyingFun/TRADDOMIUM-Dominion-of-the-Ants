/**
 * THE EARTHWORMS AS THEY ARE SEEN, and as what she climbs. Its body is worked out (`body.ts`), its skin drawn (`skin.ts`) and
 * its joints laid along its way (`crawl.ts`); here they are put together. A joint is a place, a way it points, and how thick
 * the worm is there just now, so the thick and thin of its crawl is in the joints and is the same in the picture, in its
 * shadow and underfoot.
 *
 * One that comes into being or is forgotten rises out of the ground and sinks into it. It is never there or gone at once.
 */
import * as THREE from 'three';
import { castShade } from '../../../engine/fauna/detail';
import { hash01 } from '../../../engine/fauna/motion';
import { sizeRatio } from '../../../engine/creatures/species';
import type { CreatureState } from '../../../engine/creatures/state';
import type { WorldPoint } from '../../../engine/world/coords';
import { toLocal } from '../../../engine/world/origin';
import type { SolidList } from '../../ground/solidBox';
import { WORM } from '../../settings';
import { WILD } from '../wild';
import { wormShapes, type WormShapes } from './body';
import { Crawl } from './crawl';
import { wormSkin } from './skin';

interface Drawn {
  readonly mesh: THREE.SkinnedMesh;
  readonly bones: readonly THREE.Bone[];
  level: number;
}

interface Worm {
  readonly crawl: Crawl;
  readonly drawn: Drawn;
  at: WorldPoint;
  height: number;
  heading: number;
  alarmed: boolean;
  here: boolean;
}

/** A step to a finer shape only when it is so much nearer than it must be. */
const BACK = 1.15;
/** Every other joint is enough to stand on, but for this many at both ends, where it is rounded. */
const STRIDE = 2, ROUNDED = 4;

const along = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), last = new THREE.Vector3();

export class WormView {
  readonly group = new THREE.Group();
  private readonly shapes: WormShapes = wormShapes();
  private readonly skin = wormSkin();
  private readonly worms = new Map<string, Worm>();
  private readonly spare: Drawn[] = [];

  constructor(
    private readonly groundAt: (at: WorldPoint) => number,
    /** How many dots tall one so long comes out so far from the eye, cm. */
    private readonly dotsAt: (length: number, distance: number) => number,
    /** How far one so thick has to lift itself to lie on what is on the ground there, cm. */
    private readonly liftAt?: (at: WorldPoint, thick: number) => number,
  ) {
    this.group.name = 'earthworms';
  }

  /** Once a frame: every worm there is, near enough to be drawn. */
  update(all: readonly CreatureState[], eye: WorldPoint, eyeHeight: number, dt: number): void {
    const { worms, spare } = this;
    // Nobody wears these. One of them was only shown to the chip (`tryOn`), and lay in the air for good (Joshua, 2026-12-25).
    for (const { mesh } of spare) mesh.visible = false;
    for (const w of worms.values()) w.here = false;
    for (const c of all) {
      if (c.species !== 'earthworm' || c.tier === 'far') continue;
      let w = worms.get(c.id);
      if (w === undefined) {
        w = { crawl: new Crawl(sizeRatio(c, WILD.earthworm), hash01(c.phase * 1e6, 5), this.groundAt, this.liftAt), drawn: spare.pop() ?? this.make(), at: c.at, height: c.height, heading: c.heading, alarmed: false, here: true };
        worms.set(c.id, w);
      }
      w.at = c.at;
      w.height = c.height;
      w.heading = c.heading;
      w.alarmed = c.behaviour === 'flee';
      w.here = true;
    }
    for (const [id, w] of worms) {
      w.crawl.step(w, dt);
      if (!w.here && (w.crawl.shown <= 0 || !w.crawl.out)) {
        w.drawn.mesh.visible = false;
        spare.push(w.drawn);
        worms.delete(id);
        continue;
      }
      w.drawn.mesh.visible = w.crawl.out;
      if (w.crawl.out) this.lay(w, eye, eyeHeight);
    }
  }

  /** What of them she can stand on within `near` of there. */
  harden(at: WorldPoint, height: number, near: number, into: SolidList): number {
    let laid = 0;
    for (const { crawl: { x, y, z, r }, drawn } of this.worms.values()) {
      if (!drawn.mesh.visible) continue;
      const end = x.length - 1;
      for (let i = 0, j = 0; i < end; i = j) {
        j = Math.min(end, i + (i < ROUNDED || i >= end - ROUNDED - 1 ? 1 : STRIDE));
        if (Math.hypot((x[i] + x[j]) / 2 - at.wx, (y[i] + y[j]) / 2 - height, (z[i] + z[j]) / 2 - at.wz) > near) continue;
        into.add({ shape: 'capsule', kind: 'plant', ax: x[i], ay: y[i], az: z[i], bx: x[j], by: y[j], bz: z[j], ra: r[i], rb: r[j] });
        laid += 1;
      }
    }
    return laid;
  }

  /** One before the eye, for the chip to build what it is drawn with. The next `update` takes it away again. */
  tryOn(eye: WorldPoint, eyeHeight: number): void {
    const drawn = this.spare.pop() ?? this.make(), at = toLocal(eye);
    drawn.bones.forEach((bone, i) => bone.matrixWorld.makeTranslation(at.lx, eyeHeight, at.lz + i * 0.1));
    drawn.mesh.boundingSphere?.set(along.set(at.lx, eyeHeight, at.lz), 10);
    drawn.mesh.visible = true;
    this.spare.push(drawn);
  }

  private make(): Drawn {
    const bones = this.shapes.inverses.map(() => {
      const bone = new THREE.Bone();
      bone.matrixAutoUpdate = bone.matrixWorldAutoUpdate = false;
      return bone;
    });
    const mesh = new THREE.SkinnedMesh(this.shapes.levels[0], this.skin);
    // The joints stand in the world by themselves, and the mesh nowhere in particular.
    mesh.bind(new THREE.Skeleton(bones, [...this.shapes.inverses]), new THREE.Matrix4());
    mesh.boundingSphere = new THREE.Sphere();
    mesh.receiveShadow = true;
    mesh.visible = false;
    castShade(mesh);
    this.group.add(mesh);
    return { mesh, bones, level: 0 };
  }

  private lay({ crawl, drawn }: Worm, eye: WorldPoint, eyeHeight: number): void {
    const { x, y, z, swell, size } = crawl, n = x.length, here = toLocal({ wx: x[0], wz: z[0] } as unknown as WorldPoint), ox = here.lx - x[0], oz = here.lz - z[0];
    let near = Infinity;
    last.set(0, 0, 0);
    for (let i = 0; i < n; i += 1) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), wide = swell[i] * size;
      along.set(x[b] - x[a], y[b] - y[a], z[b] - z[a]).normalize();
      // Its back stays up. Where it goes straight down it keeps the side it had.
      side.set(along.z, 0, -along.x);
      if (side.lengthSq() < 0.04) side.copy(last).addScaledVector(along, -last.dot(along));
      if (side.lengthSq() < 1e-9) side.set(1, 0, 0);
      side.normalize();
      last.copy(side);
      up.crossVectors(along, side);
      drawn.bones[i].matrixWorld.set(
        side.x * wide, up.x * wide, along.x * size, x[i] + ox,
        side.y * wide, up.y * wide, along.y * size, y[i],
        side.z * wide, up.z * wide, along.z * size, z[i] + oz,
        0, 0, 0, 1,
      );
      near = Math.min(near, Math.hypot(x[i] - eye.wx, y[i] - eyeHeight, z[i] - eye.wz));
    }
    const mid = n >> 1;
    drawn.mesh.boundingSphere?.set(along.set(x[mid] + ox, y[mid], z[mid] + oz), crawl.length * 0.75);
    const dots = this.dotsAt((WORM.long * size) / WORM.segments, Math.max(1e-3, near)), fits = (level: number, room: number): boolean => dots >= WORM.dots[level] * room;
    let { level } = drawn;
    while (level < WORM.dots.length && !fits(level, 1)) level += 1;
    while (level > 0 && fits(level - 1, BACK)) level -= 1;
    drawn.level = level;
    drawn.mesh.geometry = this.shapes.levels[level];
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const mesh of this.group.children) (mesh as THREE.SkinnedMesh).skeleton.dispose();
    for (const level of this.shapes.levels) level.dispose();
    this.skin.map?.dispose();
    this.skin.normalMap?.dispose();
    this.skin.dispose();
    this.worms.clear();
  }
}
