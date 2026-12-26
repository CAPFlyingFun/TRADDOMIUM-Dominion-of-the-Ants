/**
 * WHAT THERE IS TO LEARN ON, DRAWN (`things.ts`): the root, the raised soil, the husks, the fungus that gives light, and the
 * water that runs down the wall. All of it is measured from the middle of the nest and hangs in the nest's own group.
 *
 * A husk gives way when it is bitten: it swings on its thread, a few flakes fall, and it opens a little more each time. Left
 * alone it closes again. That is only seen here, by her who bit it or stands beside her: there is nothing to be used up.
 */
import * as THREE from 'three';
import { lightLikeGround } from '../ants/antModel';
import { stableHash } from '../../engine/world/random';
import type { NestCoats } from '../nest/NestView';
import { v3, type Vec3 } from '../vec';
import type { Nest } from '../nest/Nest';
import { HUSK, STEEP, stemThick, type Equipped, type Husk, type Lamp } from './things';

const SALT = 0x5c01;
/** Corners round a root, and round and along a husk. */
const ROUND = 22, HUSK_ROUND = 26, HUSK_LONG = 14;
/** A husk on its thread: how hard it is pulled back, a second squared, how soon it is still, a second, how hard a bite pushes it, rad/s, and the farthest it swings, rad. */
const PULL = 46, STILL = 2.1, PUSH = 2.6, FARTHEST = 0.5;
/** How much farther open it is with each bite, how far it opens at the most, rad, seconds until it begins to close, and how fast it does, a second. */
const OPENS = 0.13, WIDEST = 0.34, WAITS = 3.5, CLOSES = 0.3;
/** Flakes that a bite breaks off, and seconds they are in the air. */
const FLAKES = 5, FALLS = 0.7;
/** Drops on their way down the wall, and seconds one takes. */
const RUNNING = 4, RUNS = 5;

const roll = (what: number, i: number): number => stableHash(what, i, SALT);
const shade = (hex: number, light: number, c = new THREE.Color()): THREE.Color => c.setHex(hex).multiplyScalar(light);

/** Points, normals, colours and squares between rings of points. */
class Skin {
  private readonly position: number[] = [];
  private readonly colour: number[] = [];
  private readonly index: number[] = [];

  /** `rows` rings of `round` points: `at` puts each in its place and says its colour. */
  sheet(rows: number, round: number, at: (row: number, a: number, out: THREE.Vector3) => THREE.Color): void {
    const first = this.position.length / 3, p = new THREE.Vector3();
    for (let r = 0; r < rows; r += 1) for (let k = 0; k <= round; k += 1) {
      const c = at(r, (k / round) * Math.PI * 2, p);
      this.position.push(p.x, p.y, p.z);
      this.colour.push(c.r, c.g, c.b);
      if (r + 1 === rows || k === round) continue;
      const a = first + r * (round + 1) + k, b = a + round + 1;
      this.index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colour, 3));
    g.setIndex(this.index);
    g.computeVertexNormals();
    return g;
  }
}

/** A round bar along some points, grooved along its length as roots are. `lit`: how much light comes to a place, 0..1. */
function tube(skin: Skin, points: readonly Vec3[], thick: (i: number) => number, hex: number, seed: number, round = ROUND, lit: (p: THREE.Vector3) => number = () => 1): void {
  const line = points.map((p) => new THREE.Vector3(p.x, p.y, p.z)), ahead = new THREE.Vector3(), u = new THREE.Vector3(1, 0, 0), v = new THREE.Vector3(), c = new THREE.Color();
  const frames = line.map((_, i) => {
    ahead.subVectors(line[Math.min(line.length - 1, i + 1)], line[Math.max(0, i - 1)]).normalize();
    // Carried on from one to the next, or it would be twisted.
    u.addScaledVector(ahead, -u.dot(ahead)).normalize();
    v.crossVectors(ahead, u);
    return { u: u.clone(), v: v.clone() };
  });
  skin.sheet(line.length, round, (i, a, out) => {
    const k = Math.round((a / (Math.PI * 2)) * round) % round, groove = Math.sin(a * 5 + seed + 0.6 * Math.sin(i * 0.55)) * 0.6 + Math.sin(a * 9 + i * 0.21 + seed) * 0.4, ring = roll(seed + Math.floor(i / 2), 2), speck = roll(seed + i * round + k, 1), r = thick(i) * (1 + 0.035 * groove);
    out.copy(line[i]).addScaledVector(frames[i].u, Math.cos(a) * r).addScaledVector(frames[i].v, Math.sin(a) * r);
    return shade(hex, (0.56 + 0.34 * groove + 0.22 * ring + 0.34 * speck) * lit(out), c);
  });
}

/** Half a husk, open to one side, its thread at the origin. */
function half(sign: 1 | -1, drop: number): THREE.BufferGeometry {
  const skin = new Skin(), c = new THREE.Color();
  for (const inside of [false, true]) skin.sheet(HUSK_LONG + 1, HUSK_ROUND, (i, a, out) => {
    const t = (i / HUSK_LONG) * Math.PI, ridge = 1 + (inside ? -0.1 : 0.05 * Math.cos(a * 4.5)), r = Math.sin(t) * HUSK.wide * ridge * (1 - 0.18 * Math.cos(t)), turn = sign * (a / 2 - Math.PI / 2) * (inside ? -1 : 1);
    out.set(Math.cos(turn) * r * sign, -drop + Math.cos(t) * HUSK.high * (inside ? 0.94 : 1), Math.sin(turn) * r * sign);
    return shade(inside ? 0xe8cf97 : 0xb98a4b, inside ? 0.8 : 0.62 + 0.5 * (0.5 + 0.5 * Math.cos(a * 4.5)) * (0.8 + 0.2 * roll(i, 7)), c);
  });
  return skin.geometry();
}

/** Bright in the middle and nothing at the rim. */
const haloSkin = (): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  vertexShader: 'varying vec2 vAt;\nvoid main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying vec2 vAt;\nvoid main() { float r = min(1.0, length(vAt)); float k = (1.0 - r) * (1.0 - r); gl_FragColor = vec4(vec3(1.0, 0.72, 0.36) * k * 0.55, 1.0); }',
});

interface Hanging {
  readonly husk: Husk;
  readonly group: THREE.Group;
  readonly halves: readonly THREE.Mesh[];
  /** How far it hangs over to the side along x and z, rad, and how fast it swings. */
  x: number;
  z: number;
  dx: number;
  dz: number;
  open: number;
  /** Seconds since it was bitten. */
  since: number;
  /** Which way the flakes fly, and where they come from. */
  readonly from: THREE.Vector3;
  bites: number;
}

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), way = new THREE.Vector3(), e = new THREE.Euler();

export class SchoolView {
  readonly group = new THREE.Group();
  private readonly hanging: Hanging[];
  private readonly flakes: THREE.InstancedMesh;
  private readonly running: THREE.InstancedMesh;
  private readonly made: { dispose(): void }[] = [];
  private clock = 0;
  private halo!: THREE.InstancedMesh;

  constructor(private readonly equipped: Equipped, nest: Nest, coats: NestCoats) {
    const { plan, soil, husks, lamps } = equipped, { group } = this;
    group.name = 'tutorial anthill';
    const wood = new THREE.MeshLambertMaterial({ vertexColors: true }), shell = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    lightLikeGround(wood);
    lightLikeGround(shell);
    const glow = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), wet = new THREE.MeshPhongMaterial({ color: 0x9fd4f0, specular: 0xffffff, shininess: 120, transparent: true, opacity: 0.62 });
    lightLikeGround(wet);
    const damp = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false });
    this.made.push(wood, shell, glow, wet, damp);

    const roots = new Skin(), { points, radii } = plan.root;
    // Darker where it comes out of the soil.
    const out3 = v3(), lit = (p: THREE.Vector3): number => 0.35 + 0.65 * Math.min(1, Math.max(0, -nest.hollow.distance(p.x, p.y, p.z, out3)) / 0.6);
    tube(roots, points, (i) => radii[i], 0x8f6a48, 1, ROUND, lit);
    // Hairs of it that hang down, too thin to stand on.
    for (let h = 0; h < 5; h += 1) {
      const from = points[Math.floor(points.length * (0.45 + 0.1 * h))], long = 0.5 + 0.8 * roll(h, 11), lean = roll(h, 12) * Math.PI * 2;
      tube(roots, Array.from({ length: 5 }, (_, i) => ({ x: from.x + Math.cos(lean) * 0.12 * i * i * 0.3, y: from.y - (long * i) / 4, z: from.z + Math.sin(lean) * 0.12 * i * i * 0.3 })), (i) => 0.035 * (1 - i / 5), 0xa98258, 40 + h, 5);
    }
    husks.forEach(({ stem }, i) => tube(roots, stem, (k) => stemThick(k / (stem.length - 1)), 0x8f6a48, 60 + i * 10, 9, lit));
    this.add(roots.geometry(), wood, 'roots');

    // In the walls' own coat, so that it is the same soil.
    for (const { at: { x, y, z }, wide, high } of soil) {
      const clod = new THREE.SphereGeometry(1, 48, 24), at3 = clod.getAttribute('position');
      // Straight down from where it is widest, or it would seem to lie on the floor and not to belong to it.
      for (let i = 0; i < at3.count; i += 1) {
        const px = at3.getX(i), py = at3.getY(i), pz = at3.getZ(i), r = Math.hypot(px, pz);
        if (py < 0 && r > 0.05) at3.setXYZ(i, (px / r) * (1 - 0.08 * py), py, (pz / r) * (1 - 0.08 * py));
      }
      clod.scale(wide, high * (1 - STEEP), wide).translate(x, y + high * STEEP, z).computeVertexNormals();
      // Dried out on top and so a little paler, and dark at its foot.
      clod.setAttribute('aOpen', new THREE.BufferAttribute(new Float32Array(at3.count * 2).map((_, i) => (i % 2 === 1 ? 99 : 0.3 + 1.5 * Math.min(1, Math.max(0, (at3.getY(i / 2) - y) / high)))), 2));
      this.add(clod, coats.wall, 'raised soil');
    }

    this.hanging = husks.map((husk): Hanging => {
      const hung = new THREE.Group(), drop = husk.tied.y - husk.at.y, thread = new THREE.CylinderGeometry(0.018, 0.018, drop - HUSK.high * 0.9, 5).translate(0, -(drop - HUSK.high * 0.9) / 2, 0), halves = ([1, -1] as const).map((side) => new THREE.Mesh(half(side, drop), shell));
      const colours = new Float32Array(thread.getAttribute('position').count * 3).map((_, i) => [0.3, 0.19, 0.1][i % 3]);
      thread.setAttribute('color', new THREE.BufferAttribute(colours, 3));
      hung.position.set(husk.tied.x, husk.tied.y, husk.tied.z);
      hung.add(...halves, new THREE.Mesh(thread, wood));
      hung.name = 'husk';
      group.add(hung);
      this.made.push(thread, ...halves.map((h) => h.geometry));
      return { husk, group: hung, halves, x: 0, z: 0, dx: 0, dz: 0, open: 0, since: Infinity, from: new THREE.Vector3(), bites: 0 };
    });

    this.fungus(lamps, glow);

    // Where it is always wet.
    const { seep, water } = equipped, streak = new THREE.BufferGeometry(), strip: number[] = [], tint: number[] = [], index: number[] = [], ACROSS = [-1, -0.55, 0, 0.55, 1];
    seep.forEach(({ at: p, out }, i) => {
      way.set(out.x, out.y, out.z).cross(up).normalize();
      const t = i / (seep.length - 1), wide = 0.2 + 0.32 * t + 0.1 * roll(i, 20), aside = 0.08 * (roll(i, 21) - 0.5);
      ACROSS.forEach((s) => {
        strip.push(p.x + out.x * 0.025 + way.x * (wide * s + aside), p.y + out.y * 0.025 + way.y * wide * s, p.z + out.z * 0.025 + way.z * (wide * s + aside));
        tint.push(0.045, 0.026, 0.012, 0.72 * (1 - s * s) * Math.min(1, t * 4));
      });
      if (i > 0) for (let k = 0; k + 1 < ACROSS.length; k += 1) {
        const o = (i - 1) * ACROSS.length + k, u = o + ACROSS.length;
        index.push(o, o + 1, u, u, o + 1, u + 1);
      }
    });
    streak.setAttribute('position', new THREE.Float32BufferAttribute(strip, 3));
    streak.setAttribute('color', new THREE.Float32BufferAttribute(tint, 4));
    streak.setIndex(index);
    damp.side = THREE.DoubleSide;
    this.add(streak, damp, 'wet wall');
    // And it gathers round the drops.
    const [pool] = water, puddle = new THREE.SphereGeometry(1, 28, 10).scale(1.25, 0.075, 0.95).rotateY(-Math.atan2(seep[0].out.z, seep[0].out.x) + Math.PI / 2);
    puddle.applyQuaternion(q.setFromUnitVectors(up, way.set(pool.up.x, pool.up.y, pool.up.z)));
    puddle.translate(pool.at.wx - nest.at.wx, pool.height - nest.base, pool.at.wz - nest.at.wz);
    const still = wet.clone();
    lightLikeGround(still);
    still.opacity = 0.3;
    this.made.push(still);
    this.add(puddle, still, 'puddle');

    const drop = new THREE.SphereGeometry(1, 12, 8), flake = new THREE.CircleGeometry(1, 5);
    flake.setAttribute('color', new THREE.BufferAttribute(new Float32Array(flake.getAttribute('position').count * 3).fill(0.6), 3));
    this.running = new THREE.InstancedMesh(drop, wet, RUNNING);
    this.flakes = new THREE.InstancedMesh(flake, shell, FLAKES * husks.length);
    for (const mesh of [this.running, this.flakes]) mesh.frustumCulled = false;
    this.flakes.visible = false;
    group.add(this.running, this.flakes);
    this.made.push(drop, flake, this.running, this.flakes);
  }

  private add(geometry: THREE.BufferGeometry, skin: THREE.Material, name: string): void {
    const mesh = new THREE.Mesh(geometry, skin);
    mesh.name = name;
    this.group.add(mesh);
    this.made.push(geometry);
  }

  /** A few caps on the wall for each lamp. They are as bright as what they light. */
  private fungus(lamps: readonly Lamp[], glow: THREE.Material): void {
    const skin = new Skin(), c = new THREE.Color();
    // Stalk, gills and cap in one line from the wall outward: how far out, and how wide.
    const outline = [[0, 0.2, 0x8a5a2a], [0.5, 0.15, 0xc98d48], [0.98, 0.17, 0xffc46a], [1.0, 0.55, 0xffd888], [0.94, 0.96, 0xffcf78], [1.02, 1.02, 0xb9762e], [1.2, 0.9, 0xd9983f], [1.42, 0.58, 0xffd98a], [1.52, 0.26, 0xfff2c4], [1.55, 0, 0xfffbe6]] as const;
    skin.sheet(outline.length, 14, (i, a, out) => {
      const [y, r, hex] = outline[i];
      out.set(Math.cos(a) * r, y, Math.sin(a) * r);
      return shade(hex, i === 3 || i === 4 ? 0.82 + 0.18 * Math.cos(a * 14) : 1, c);
    });
    const caps = 6, shape = skin.geometry(), mesh = new THREE.InstancedMesh(shape, glow, lamps.length * caps), side = new THREE.Vector3(), other = new THREE.Vector3();
    // A little haze of light round each cluster.
    const halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), haloSkin(), lamps.length);
    halo.name = 'glow';
    this.halo = halo;
    this.made.push(halo.geometry, halo.material as THREE.Material, halo);
    lamps.forEach(({ at: p, out, strong }, l) => {
      way.set(out.x, out.y, out.z);
      side.crossVectors(way, up).normalize();
      other.crossVectors(side, way);
      for (let i = 0; i < caps; i += 1) {
        const a = i * 2.4 + l, r = i === 0 ? 0 : 0.2 + 0.16 * i * (0.7 + 0.5 * roll(l * 10 + i, 30)), big = (i === 0 ? 0.3 : 0.1 + 0.13 * roll(l * 10 + i, 31)) * (0.75 + 0.3 * strong);
        at.set(p.x, p.y, p.z).addScaledVector(side, Math.cos(a) * r).addScaledVector(other, Math.sin(a) * r).addScaledVector(way, -0.1);
        // They grow out of the wall and up.
        q.setFromUnitVectors(up, side.clone().multiplyScalar(0.45 * Math.cos(a)).add(way).addScaledVector(up, 0.75).normalize());
        mesh.setMatrixAt(l * caps + i, m.compose(at, q, size.set(big, big, big)));
      }
    });
    mesh.computeBoundingSphere();
    mesh.name = 'glowing fungus';
    halo.frustumCulled = false;
    this.group.add(mesh, halo);
    this.made.push(shape, mesh);
  }

  /** The husk nearest to a point, by its place in the list, and how far its skin is from there, cm. From the middle of the nest. */
  nearest(p: Vec3): { readonly i: number; readonly far: number } {
    let best = 0, least = Infinity;
    this.equipped.husks.forEach(({ at: h }, i) => {
      const x = (p.x - h.x) / HUSK.wide, y = (p.y - h.y) / HUSK.high, z = (p.z - h.z) / HUSK.wide, k = Math.hypot(x, y, z), far = k < 1e-6 ? 0 : (Math.hypot(p.x - h.x, p.y - h.y, p.z - h.z) * (k - 1)) / k;
      if (far >= least) return;
      least = far;
      best = i;
    });
    return { i: best, far: least };
  }

  /** Where jaws at this point close on it, as it hangs now. From the middle of the nest. */
  grip(i: number, p: Vec3, out: THREE.Vector3): THREE.Vector3 {
    const { husk: { at: h }, group: { position, quaternion } } = this.hanging[i], x = (p.x - h.x) / HUSK.wide, y = (p.y - h.y) / HUSK.high, z = (p.z - h.z) / HUSK.wide, k = Math.max(1e-6, Math.hypot(x, y, z)) / 0.94;
    return out.set(h.x + (x / k) * HUSK.wide, h.y + (y / k) * HUSK.high, h.z + (z / k) * HUSK.wide).sub(position).applyQuaternion(quaternion).add(position);
  }

  /** Somebody at this point has bitten it. */
  bitten(i: number, p: Vec3): void {
    const h = this.hanging[i], x = h.husk.at.x - p.x, z = h.husk.at.z - p.z, far = Math.hypot(x, z) || 1;
    // Away from her, and a little round.
    h.dx += (x / far) * PUSH;
    h.dz += (z / far) * PUSH;
    h.open = Math.min(1, h.open + OPENS);
    h.since = 0;
    h.bites += 1;
    this.grip(i, p, h.from);
  }

  /** Once a frame while the eye is in there. */
  update(dt: number, eye: THREE.Camera): void {
    this.clock += dt;
    this.equipped.lamps.forEach(({ at: p, out, strong }, i) => {
      // Always turned to the eye, and breathing a little.
      const big = (1.5 + 0.12 * Math.sin(this.clock * 1.3 + i)) * strong;
      this.halo.setMatrixAt(i, m.compose(at.set(p.x + out.x * 0.35, p.y + out.y * 0.35, p.z + out.z * 0.35), eye.quaternion, size.setScalar(big)));
    });
    this.halo.instanceMatrix.needsUpdate = true;
    let flies = false;
    this.hanging.forEach((h, k) => {
      h.since += dt;
      if (h.since > WAITS) h.open = Math.max(0, h.open - CLOSES * dt);
      const slow = Math.exp(-STILL * dt);
      h.dx = (h.dx - PULL * h.x * dt) * slow;
      h.dz = (h.dz - PULL * h.z * dt) * slow;
      h.x = Math.min(FARTHEST, Math.max(-FARTHEST, h.x + h.dx * dt));
      h.z = Math.min(FARTHEST, Math.max(-FARTHEST, h.z + h.dz * dt));
      h.group.rotation.set(-h.z, 0, h.x);
      h.halves.forEach((mesh, i) => {
        mesh.rotation.z = (i === 0 ? 1 : -1) * h.open * WIDEST;
      });
      const falls = h.since < FALLS;
      flies ||= falls;
      for (let i = 0; i < FLAKES; i += 1) {
        const n = h.bites * 10 + i, a = roll(n, 50) * Math.PI * 2, out = 0.5 + 0.9 * roll(n, 51), t = h.since;
        at.copy(h.from).add(way.set(Math.cos(a) * out * t, 0.7 * t - 2.6 * t * t, Math.sin(a) * out * t));
        q.setFromEuler(e.set(a + t * 9, t * 7 * out, 0));
        this.flakes.setMatrixAt(k * FLAKES + i, m.compose(at, q, size.setScalar(falls ? 0.035 + 0.03 * roll(n, 52) : 0)));
      }
    });
    this.flakes.visible = flies;
    if (flies) this.flakes.instanceMatrix.needsUpdate = true;
    this.trickle();
  }

  /** Down the wall, slowly where it gathers and quicker as it gets heavy. */
  private trickle(): void {
    const { seep } = this.equipped, last = seep.length - 1;
    for (let i = 0; i < RUNNING; i += 1) {
      const t = (this.clock / RUNS + i / RUNNING + 0.13 * roll(i, 60)) % 1, along = t * t * last, k = Math.min(last - 1, Math.floor(along)), f = along - k, a = seep[k], b = seep[k + 1], big = 0.07 * Math.min(1, t * 5) * (1 - Math.max(0, t - 0.93) / 0.07);
      at.set(a.at.x + (b.at.x - a.at.x) * f + a.out.x * 0.03, a.at.y + (b.at.y - a.at.y) * f + a.out.y * 0.03, a.at.z + (b.at.z - a.at.z) * f + a.out.z * 0.03);
      this.running.setMatrixAt(i, m.compose(at, q.identity(), size.set(big, big * (1.2 + 0.5 * t), big)));
    }
    this.running.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const one of this.made) one.dispose();
  }
}
