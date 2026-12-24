/**
 * ONE ANIMAL IN SEVERAL DETAILS, for any animal with bones: ants now, spiders, beetles and flies as they come.
 *
 * A model from an artist has a hundred thousand triangles. Held close that is right, and the whole model is never touched.
 * A few centimetres off, most of them are smaller than a dot of the screen. `addDetail` works out lighter shapes for each
 * model once, while it loads: the same skin, the same bones, so each moves exactly as the whole one does and one can be
 * swapped for another between two frames. Whoever draws the animal, player or wild, takes them from `detailOf`.
 *
 * The way of doing it is Anthill Airways' (`creatures.ts`, `devRoom.ts`): lighter lists of triangles over the model's own
 * points, and telling the lightening which parts matter most. Two things are added, because an insect is mostly legs:
 *
 *   WHAT IS THIN COUNTS FOR MORE. A leg is a fiftieth as thick as its owner is long, so a leg squashed flat is, to a
 *   lightener, a hair's breadth of a mistake. Here each point also says how far it stands out from its own bone, and that
 *   counts as many times more as the part is thinner than the body. Nobody has to say which bones are legs or feelers: it
 *   is measured. Which bones a point follows counts as well, so what bends keeps its corners at the joints.
 *
 *   WIDTHS ARE PUT BACK. A round leg made of four sides is a tenth narrower than it was. So every thin part is measured
 *   across, in the whole model and in the light one, and pushed out round its bone until the two are alike.
 *
 * SHADOWS HAVE A SHAPE OF THEIR OWN, lighter still, whatever is on the screen (`castShade`): it lies in the same buffers,
 * after the shape that is seen, and is drawn instead of it into a shadow map.
 *
 * Nothing here is what an animal IS. Where she stands, what she bumps into and where her feet go is worked out from her
 * bones and her numbers, which are the same whichever shape is drawn.
 */
import * as THREE from 'three';

export interface DetailPlan {
  /** Triangles of each lighter shape, finest first, for the whole animal. Shapes the model is already lighter than are left out. */
  readonly steps: readonly number[];
  /** Triangles of the shape that throws the shadow. */
  readonly shade: number;
  /** From this shape on (1 the first lighter one) one that can't get as light as it should with its picture has its colours in its points instead. The lightest always has, for a still one without bones or pictures. */
  readonly plainFrom: number;
}

export interface Detail {
  /** 0 the whole model, as the file has it, and the lighter ones after it. */
  readonly levels: readonly THREE.BufferGeometry[];
}

/** What a shape has after the triangles that are seen: those that throw its shadow. */
interface Shade {
  readonly seen: number;
  readonly count: number;
}

export const detailOf = (geometry: THREE.BufferGeometry): Detail | null => (geometry.userData.detail as Detail | undefined) ?? null;
/** The shape for a level, or the lightest there is. */
export const shapeAt = (geometry: THREE.BufferGeometry, level: number): THREE.BufferGeometry => {
  const levels = detailOf(geometry)?.levels;
  return levels === undefined ? geometry : levels[Math.min(level, levels.length - 1)];
};
/** Whether the shape for a level has its colours in its points. */
export const isPlain = (geometry: THREE.BufferGeometry, level: number): boolean => shapeAt(geometry, level).userData.plain === true;

/** How much it counts when a surface would be lit differently, a spot of the skin land elsewhere, or a point follow another bone, beside the surface itself being elsewhere. */
const SHADING = 0.12, SKIN = 2, BENDS = 0.035;
/**
 * The biggest mistake a shape may have, as a share of the model's size: half a leg's thickness. A model that can't get as
 * light as it was asked to within that stays heavier. The housefly's feet, in many loose pieces, fell off past it.
 */
const STRAY = 0.0065;
/** The most a thin part may count for, beside the body. */
const MOST = 7;
/** A part is thin, and has its width put back, when it is under this share of the thickest round one. */
const THIN = 0.5;
/** Under this, thickness over breadth, a part is a sheet: a wing. */
const FLAT = 0.3;
/** The most a thin part is pushed out. */
const WIDEST = 1.7;
/** Where along a part it is measured across, and in how many directions. */
const STATIONS = [0.2, 0.35, 0.5, 0.65, 0.8], WAYS = 8;
/** On a light shape a point whose own direction is this far off its triangles' takes theirs (the cosine). */
const OFF = 0.55;
/** Side of the shrunken picture colours are read from. */
const PICTURE = 256;

/** One bone's part of the skin, in the shape's own frame. */
interface Part {
  readonly from: THREE.Vector3;
  readonly along: THREE.Vector3;
  readonly length: number;
  /** How far its skin is from its middle, usually. */
  radius: number;
  points: number;
  flat: boolean;
  readonly family: ReadonlySet<number>;
}

interface Source {
  readonly mesh: THREE.Mesh;
  readonly geometry: THREE.BufferGeometry;
  readonly count: number;
  readonly at: Float32Array;
  readonly parts: readonly Part[];
  /** Four bones and four weights a point, or none for a thing without bones. */
  readonly bones: Uint16Array | null;
  readonly weights: Float32Array | null;
  readonly told: Float32Array;
  readonly index: Uint32Array;
}

/** Numbers told to the lightening about every point: how it is lit, where on the skin it is, how it stands out from its bone, which bones it follows. */
const TOLD = 11;
const WEIGHTS = [SHADING, SHADING, SHADING, SKIN, SKIN, 1, 1, 1, BENDS, BENDS, BENDS];
/** For a shape that has its colours in its points: where on the skin a point was is no matter then. */
const PLAIN = [SHADING, SHADING, SHADING, 0, 0, 1, 1, 1, BENDS, BENDS, BENDS];
/** A shape keeps its picture if it gets this near the triangles it was asked to have, so many times as many. */
const NEAR = 1.5;

/** Give a model its lighter shapes. Where that can't be done it stays as it is, whole at any distance. */
export async function addDetail(root: THREE.Object3D, plan: DetailPlan): Promise<void> {
  const meshes: THREE.Mesh[] = [];
  let total = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh, { geometry } = mesh;
    if (mesh.isMesh !== true || geometry?.index == null || geometry.groups.length > 1) return;
    total += geometry.index.count / 3;
    if (detailOf(geometry) === null) meshes.push(mesh);
  });
  const steps = plan.steps.filter((n) => n < total * 0.8);
  if (meshes.length === 0 || steps.length === 0) return;
  const { MeshoptSimplifier } = await import('meshoptimizer/simplifier');
  if (!MeshoptSimplifier.supported) return;
  await MeshoptSimplifier.ready;
  const first = plan.steps.length - steps.length;
  for (const mesh of meshes) {
    const source = read(mesh), picture = readPicture(mesh);
    // What its picture cuts out, a fly's wing, is no shape without it.
    const plainFrom = cutOut(mesh) ? Infinity : plan.plainFrom;
    const share = source.index.length / 3 / total;
    const fewer = (from: Uint32Array, triangles: number, plain: boolean): Uint32Array => {
      const target = Math.max(4, Math.round(triangles * share)) * 3;
      if (target >= from.length) return from;
      // A model is cut into many pieces for its picture, and along the cuts little can be left out. Without its picture they
      // are no matter (`Permissive`); with it, a triangle across one would show a scrap of somewhere else.
      return MeshoptSimplifier.simplifyWithAttributes(from, source.at, 3, source.told, TOLD, plain ? PLAIN : WEIGHTS, null, target, STRAY, plain ? ['Permissive'] : [])[0];
    };
    const lists: Uint32Array[] = [];
    // Its picture goes when the picture's cuts are what keeps it heavy, and is gone for the lighter ones too.
    let last = source.index, plainAt = Infinity;
    steps.forEach((n, i) => {
      let list = fewer(last, n, plainAt < Infinity);
      const heavy = first + i + 1 >= plainFrom && list.length / 3 > n * share * NEAR;
      if (plainAt === Infinity && (heavy || (i === steps.length - 1 && plainFrom < Infinity))) {
        plainAt = i;
        list = fewer(last, n, true);
      }
      // Hardly lighter than the one before is not worth a shape of its own.
      lists.push(last = i !== plainAt && list.length > last.length * 0.8 ? last : list);
    });
    // From the lightest that still has more, which is quick, and no worse than from the whole.
    const shade = fewer([source.index, ...lists].filter((l) => l.length / 3 >= plan.shade * share).pop() ?? source.index, plan.shade, plainFrom < Infinity);
    const levels = [whole(source, shade)];
    // A step the model is already under is the model itself, so that a number means the same for every animal.
    for (let i = 0; i < first; i += 1) levels.push(levels[0]);
    lists.forEach((list, i) => levels.push(i > 0 && list === lists[i - 1] ? levels[levels.length - 1] : list === source.index ? levels[0] : light(source, list, shade, i >= plainAt ? picture : null)));
    const detail: Detail = Object.freeze({ levels: Object.freeze(levels) });
    for (const level of levels) level.userData.detail = detail;
    // When the model goes, so do they.
    levels[0].addEventListener('dispose', () => { for (const level of new Set(levels.slice(1))) if (level !== levels[0]) level.dispose(); });
  }
}

const cutOut = ({ material }: THREE.Mesh): boolean => (Array.isArray(material) ? material : [material]).some((m) => m.alphaTest > 0 || m.transparent);

// ─── reading a model ─────────────────────────────────────────────────

function read(mesh: THREE.Mesh): Source {
  const { geometry } = mesh, { position, normal, uv, skinIndex, skinWeight } = geometry.attributes, count = position.count;
  const at = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    at[i * 3] = position.getX(i);
    at[i * 3 + 1] = position.getY(i);
    at[i * 3 + 2] = position.getZ(i);
  }
  const skinned = (mesh as THREE.SkinnedMesh).isSkinnedMesh === true && skinIndex !== undefined;
  const bones = skinned ? new Uint16Array(count * 4) : null, weights = skinned ? new Float32Array(count * 4) : null;
  if (bones !== null && weights !== null) {
    for (let i = 0; i < count; i += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) {
        bones[i * 4 + k] = skinIndex.getComponent(i, k);
        sum += weights[i * 4 + k] = skinWeight.getComponent(i, k);
      }
      for (let k = 0; k < 4 && sum > 0; k += 1) weights[i * 4 + k] /= sum;
    }
  }
  const parts = bones === null ? [] : partsOf(mesh as THREE.SkinnedMesh, at, bones, weights!);
  let low = Infinity, high = -Infinity;
  const span = [0, 1, 2].map((c) => {
    low = Infinity;
    high = -Infinity;
    for (let i = c; i < at.length; i += 3) {
      low = Math.min(low, at[i]);
      high = Math.max(high, at[i]);
    }
    return high - low;
  });
  const extent = Math.max(...span, 1e-9), thickest = thickestOf(parts);
  const told = new Float32Array(count * TOLD), out = new THREE.Vector3();
  for (let i = 0; i < count; i += 1) {
    const o = i * TOLD;
    if (normal !== undefined) told.set([normal.getX(i), normal.getY(i), normal.getZ(i)], o);
    if (uv !== undefined) told.set([uv.getX(i), uv.getY(i)], o + 3);
    if (bones === null || weights === null) continue;
    for (let k = 0; k < 4; k += 1) {
      const w = weights[i * 4 + k], b = bones[i * 4 + k];
      if (w <= 0) continue;
      const more = (w * (Math.min(MOST, Math.max(1, thickest / Math.max(1e-9, parts[b].radius))) - 1)) / extent;
      offAxis(parts[b], at, i, out);
      told[o + 5] += out.x * more;
      told[o + 6] += out.y * more;
      told[o + 7] += out.z * more;
      // Each bone a direction of its own: two that are far apart in the list are far apart here.
      told[o + 8] += w * Math.cos(b * 2.399963) * Math.sqrt(1 - zOf(b) ** 2);
      told[o + 9] += w * Math.sin(b * 2.399963) * Math.sqrt(1 - zOf(b) ** 2);
      told[o + 10] += w * zOf(b);
    }
  }
  return { mesh, geometry, count, at, parts, bones, weights, told, index: Uint32Array.from((geometry.index as THREE.BufferAttribute).array) };
}

const zOf = (bone: number): number => 1 - 2 * ((bone * 0.618034 + 0.5) % 1);

/** How far a point is off the middle line of a bone's part, and which way. */
function offAxis(part: Part, at: ArrayLike<number>, i: number, out: THREE.Vector3): THREE.Vector3 {
  out.set(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]).sub(part.from);
  return out.addScaledVector(part.along, -Math.min(part.length, Math.max(0, out.dot(part.along))));
}

/** Where each bone runs through the skin as the file has it, and how thick the skin is round it. */
function partsOf(mesh: THREE.SkinnedMesh, at: Float32Array, bones: Uint16Array, weights: Float32Array): Part[] {
  const { skeleton, bindMatrix } = mesh, matrix = new THREE.Matrix4();
  const places = skeleton.bones.map((_, b) => new THREE.Vector3().setFromMatrixPosition(matrix.multiplyMatrices(skeleton.boneInverses[b], bindMatrix).invert()));
  const number = new Map(skeleton.bones.map((bone, b) => [bone as THREE.Object3D, b]));
  const parts = skeleton.bones.map((bone, b): Part => {
    const kids = bone.children.map((c) => number.get(c)).filter((k): k is number => k !== undefined), up = bone.parent === null ? undefined : number.get(bone.parent);
    // A bone that branches runs nowhere in particular: it is a body, and is measured from its own place.
    const along = new THREE.Vector3();
    if (kids.length === 1) along.copy(places[kids[0]]).sub(places[b]);
    else if (kids.length === 0 && up !== undefined) along.copy(places[b]).sub(places[up]);
    const length = kids.length <= 1 ? along.length() : 0;
    return { from: places[b], along: length > 0 ? along.divideScalar(length) : along.set(0, 0, 0), length, radius: 0, points: 0, flat: false, family: new Set([b, ...kids, ...(up === undefined ? [] : [up])]) };
  });
  const off: number[][] = parts.map(() => []), out = new THREE.Vector3();
  // How the skin round each bone is spread out: sums of xx, xy, xz, yy, yz and zz.
  const spread = parts.map(() => new Float64Array(6));
  for (let i = 0; i < at.length / 3; i += 1) {
    const b = mainBone(bones, weights, i), { x, y, z } = offAxis(parts[b], at, i, out), s = spread[b];
    off[b].push(out.length());
    s[0] += x * x;
    s[1] += x * y;
    s[2] += x * z;
    s[3] += y * y;
    s[4] += y * z;
    s[5] += z * z;
  }
  parts.forEach((p, b) => {
    p.points = off[b].length;
    p.radius = off[b].sort((x, y) => x - y)[off[b].length >> 1] ?? 0;
    p.flat = p.length > 0 && flatness(p.along, spread[b]) < FLAT;
  });
  // A bone with no skin of its own is as thick as what it hangs on.
  const thickest = thickestOf(parts);
  for (const p of parts) if (p.points === 0) p.radius = thickest;
  return parts;
}

/** Round about a bone, how thick its skin is beside how broad. */
function flatness(along: THREE.Vector3, [xx, xy, xz, yy, yz, zz]: Float64Array): number {
  const u = new THREE.Vector3(Math.abs(along.x) > 0.8 ? 0 : 1, Math.abs(along.x) > 0.8 ? 1 : 0, 0), v = new THREE.Vector3();
  u.addScaledVector(along, -u.dot(along)).normalize();
  v.crossVectors(along, u);
  const by = (p: THREE.Vector3, q: THREE.Vector3): number => p.x * (xx * q.x + xy * q.y + xz * q.z) + p.y * (xy * q.x + yy * q.y + yz * q.z) + p.z * (xz * q.x + yz * q.y + zz * q.z);
  const a = by(u, u), b = by(u, v), c = by(v, v), root = Math.hypot((a - c) / 2, b), most = (a + c) / 2 + root;
  return most <= 0 ? 1 : Math.sqrt(Math.max(0, (a + c) / 2 - root) / most);
}

/** The body: the thickest round part with a fair share of the skin. */
const thickestOf = (parts: readonly Part[]): number => {
  const all = parts.reduce((n, p) => n + p.points, 0);
  return Math.max(1e-9, ...parts.filter((p) => !p.flat && p.points > all * 0.01).map((p) => p.radius));
};

function mainBone(bones: Uint16Array, weights: Float32Array, i: number): number {
  let best = 0;
  for (let k = 1; k < 4; k += 1) if (weights[i * 4 + k] > weights[i * 4 + best]) best = k;
  return bones[i * 4 + best];
}

// ─── widths ──────────────────────────────────────────────────────────

/** How wide each thin part is, looked at from all round: the mean over a few places along it. 0 where it can't be told. */
export function widthsOf(parts: readonly Part[], at: ArrayLike<number>, bones: Uint16Array, weights: Float32Array, index: ArrayLike<number>): number[][] {
  const thickest = thickestOf(parts), main = new Int32Array(bones.length / 4).fill(-1);
  const mainOf = (i: number): number => (main[i] === -1 ? (main[i] = mainBone(bones, weights, i)) : main[i]);
  const lists: number[][] = parts.map(() => []);
  for (let t = 0; t < index.length; t += 3) {
    const a = mainOf(index[t]), b = mainOf(index[t + 1]), c = mainOf(index[t + 2]);
    for (const p of new Set([a, b, c])) if (parts[p].family.has(a) && parts[p].family.has(b) && parts[p].family.has(c)) lists[p].push(t);
    // A long triangle may cross a part none of its corners belong to.
    for (const p of parts[a].family) if (p !== a && p !== b && p !== c && parts[p].family.has(b) && parts[p].family.has(c)) lists[p].push(t);
  }
  const u = new THREE.Vector3(), v = new THREE.Vector3();
  const cos = Array.from({ length: WAYS }, (_, q) => Math.cos((q * Math.PI) / WAYS)), sin = Array.from({ length: WAYS }, (_, q) => Math.sin((q * Math.PI) / WAYS));
  // Each corner of a triangle as how far along the bone it is, and where across it.
  const n = [0, 0, 0], x = [0, 0, 0], y = [0, 0, 0];
  return parts.map((part, b) => {
    if (part.length <= 0 || part.flat || part.radius >= thickest * THIN || part.points === 0) return STATIONS.map(() => 0);
    const { from: o, along: a } = part;
    u.set(Math.abs(a.x) > 0.8 ? 0 : 1, Math.abs(a.x) > 0.8 ? 1 : 0, 0);
    u.addScaledVector(a, -u.dot(a)).normalize();
    v.crossVectors(a, u);
    const low = STATIONS.map(() => new Array<number>(WAYS).fill(Infinity)), high = STATIONS.map(() => new Array<number>(WAYS).fill(-Infinity));
    for (const t of lists[b]) {
      for (let k = 0; k < 3; k += 1) {
        const i = index[t + k] * 3, px = at[i] - o.x, py = at[i + 1] - o.y, pz = at[i + 2] - o.z;
        n[k] = px * a.x + py * a.y + pz * a.z;
        x[k] = px * u.x + py * u.y + pz * u.z;
        y[k] = px * v.x + py * v.y + pz * v.z;
      }
      const least = Math.min(n[0], n[1], n[2]), most = Math.max(n[0], n[1], n[2]);
      for (let s = 0; s < STATIONS.length; s += 1) {
        const here = part.length * STATIONS[s];
        if (here < least || here > most) continue;
        for (let k = 0; k < 3; k += 1) {
          const m = (k + 1) % 3, d = n[k] - here, e = n[m] - here;
          if (d * e > 0 || d === e) continue;
          const f = d / (d - e), cx = x[k] + (x[m] - x[k]) * f, cy = y[k] + (y[m] - y[k]) * f;
          for (let q = 0; q < WAYS; q += 1) {
            const w = cx * cos[q] + cy * sin[q];
            if (w < low[s][q]) low[s][q] = w;
            if (w > high[s][q]) high[s][q] = w;
          }
        }
      }
    }
    return low.map((l, s) => (l[0] === Infinity ? 0 : l.reduce((sum, w, q) => sum + high[s][q] - w, 0) / WAYS));
  });
}

/** By how much each part of a light shape has to grow round its bone to be as wide as the whole model's. */
function growth(full: readonly (readonly number[])[], now: readonly (readonly number[])[]): number[] {
  return full.map((stations, b) => {
    const ratios = stations.map((w, s) => (w > 0 && now[b][s] > 0 ? w / now[b][s] : 0)).filter((r) => r > 0).sort((p, q) => p - q);
    return ratios.length === 0 ? 1 : ratios[ratios.length >> 1];
  });
}

const widths = new WeakMap<Source, number[][]>();

/** The points of a list of triangles where they belong, once each thin part is as wide again as it was. */
function widened(source: Source, list: Uint32Array): Float32Array {
  const { at, parts, bones, weights } = source, to = Float32Array.from(at);
  if (bones === null || weights === null) return to;
  let full = widths.get(source);
  if (full === undefined) widths.set(source, full = widthsOf(parts, at, bones, weights, source.index));
  const by = parts.map(() => 1), used = new Set(list), out = new THREE.Vector3();
  // More than once: where two parts meet, the one moves the other's points a little.
  for (let round = 0; round < 3; round += 1) {
    growth(full, widthsOf(parts, to, bones, weights, list)).forEach((g, b) => { by[b] = Math.min(WIDEST, Math.max(1, by[b] * g)); });
    for (const i of used) {
      let x = at[i * 3], y = at[i * 3 + 1], z = at[i * 3 + 2];
      for (let k = 0; k < 4; k += 1) {
        const w = weights[i * 4 + k], b = bones[i * 4 + k];
        if (w <= 0 || by[b] === 1) continue;
        offAxis(parts[b], at, i, out).multiplyScalar(w * (by[b] - 1));
        x += out.x;
        y += out.y;
        z += out.z;
      }
      to.set([x, y, z], i * 3);
    }
  }
  return to;
}

// ─── making the shapes ───────────────────────────────────────────────

/** The model as it came. Only its list of triangles is longer, by those of its shadow. */
function whole(source: Source, shade: Uint32Array): THREE.BufferGeometry {
  const { geometry, index, count } = source;
  geometry.setIndex(indexOf(count, index, shade));
  return ranged(geometry, index.length, shade.length);
}

function light(source: Source, list: Uint32Array, shade: Uint32Array, picture: Picture | null | undefined): THREE.BufferGeometry {
  const { geometry, bones } = source, plain = picture !== null;
  const seenAt = widened(source, list), shadeAt = widened(source, shade);
  // Its own points and no others, in the order they are first met.
  const pick: number[] = [], places: number[] = [];
  const renumber = (from: Uint32Array, at: Float32Array): Uint32Array => {
    const now = new Map<number, number>();
    return from.map((i) => {
      let n = now.get(i);
      if (n === undefined) {
        now.set(i, n = pick.length);
        pick.push(i);
        places.push(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]);
      }
      return n;
    });
  };
  const seenList = renumber(list, seenAt), seenPoints = pick.length, shadeList = renumber(shade, shadeAt);
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    if (name === 'position' || (plain && (name === 'uv' || name === 'tangent')) || (bones !== null && name === 'color')) continue;
    out.setAttribute(name, taken(attribute, pick));
  }
  if (geometry.attributes.normal !== undefined) out.setAttribute('normal', facing(out, seenList, seenPoints));
  if (plain) {
    out.setAttribute('color', coloursOf(source, picture, pick, seenList, seenPoints));
    out.userData.plain = true;
  }
  out.setIndex(indexOf(pick.length, seenList, shadeList));
  out.boundingBox = geometry.boundingBox;
  out.boundingSphere = geometry.boundingSphere;
  return ranged(out, seenList.length, shadeList.length);
}

function ranged(geometry: THREE.BufferGeometry, seen: number, count: number): THREE.BufferGeometry {
  geometry.setDrawRange(0, seen);
  geometry.userData.shade = { seen, count } satisfies Shade;
  return geometry;
}

function indexOf(points: number, ...lists: readonly Uint32Array[]): THREE.BufferAttribute {
  const all = new (points > 65_535 ? Uint32Array : Uint16Array)(lists.reduce((n, l) => n + l.length, 0));
  let o = 0;
  for (const list of lists) {
    all.set(list, o);
    o += list.length;
  }
  return new THREE.BufferAttribute(all, 1);
}

/** Some of an attribute's rows, as they are stored. */
function taken(from: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, rows: readonly number[]): THREE.BufferAttribute {
  const mixed = (from as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute === true ? (from as THREE.InterleavedBufferAttribute) : null;
  const stride = mixed === null ? from.itemSize : mixed.data.stride, offset = mixed === null ? 0 : mixed.offset, array = from.array as THREE.TypedArray, size = from.itemSize;
  const to = new (array.constructor as new (n: number) => THREE.TypedArray)(rows.length * size);
  rows.forEach((row, i) => { for (let c = 0; c < size; c += 1) to[i * size + c] = array[row * stride + offset + c]; });
  return new THREE.BufferAttribute(to, size, from.normalized);
}

/**
 * Which way each point faces: as in the whole model, which hides big flat triangles best, except where the triangles left at
 * it face quite another way. Points in one place face one way, or the cuts in the skin would show.
 */
function facing(geometry: THREE.BufferGeometry, list: Uint32Array, points: number): THREE.BufferAttribute {
  const { position, normal } = geometry.attributes, to = new Float32Array(position.count * 3);
  const sums = new Map<string, THREE.Vector3>(), keys: string[] = [];
  for (let i = 0; i < points; i += 1) {
    keys.push(`${position.getX(i).toFixed(6)},${position.getY(i).toFixed(6)},${position.getZ(i).toFixed(6)}`);
    if (!sums.has(keys[i])) sums.set(keys[i], new THREE.Vector3());
  }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < list.length; t += 3) {
    a.fromBufferAttribute(position, list[t]);
    b.fromBufferAttribute(position, list[t + 1]).sub(a);
    c.fromBufferAttribute(position, list[t + 2]).sub(a);
    b.cross(c);
    for (let k = 0; k < 3; k += 1) sums.get(keys[list[t + k]])!.add(b);
  }
  for (const v of sums.values()) v.normalize();
  for (let i = 0; i < position.count; i += 1) {
    a.fromBufferAttribute(normal, i).normalize();
    const own = i < points ? sums.get(keys[i])! : a;
    (own.lengthSq() > 0 && own.dot(a) < OFF ? own : a).toArray(to, i * 3);
  }
  return new THREE.BufferAttribute(to, 3);
}

// ─── colours in the points ───────────────────────────────────────────

/** The skin's picture, small, as numbers to read a colour from. */
type Picture = { readonly pixels: Uint8ClampedArray } | undefined;

/** Undefined where there is no picture, or no canvas to draw it on. */
function readPicture(mesh: THREE.Mesh): Picture {
  const skin = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial, image = skin.map?.image as CanvasImageSource | undefined;
  if (image === undefined || typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PICTURE;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  if (pen === null) return undefined;
  pen.drawImage(image, 0, 0, PICTURE, PICTURE);
  return { pixels: pen.getImageData(0, 0, PICTURE, PICTURE).data };
}

/** The colour of the skin where each point is, 0 to 1. Nothing where there is no picture. */
function spotsOf({ geometry: { attributes: { uv } }, count }: Source, picture: Picture): Float32Array | null {
  if (picture === undefined || uv === undefined) return null;
  const to = new Float32Array(count * 4), { pixels } = picture, wrap = (v: number): number => v - Math.floor(v);
  for (let i = 0; i < count; i += 1) {
    const o = (Math.floor(wrap(uv.getY(i)) * PICTURE) * PICTURE + Math.floor(wrap(uv.getX(i)) * PICTURE)) * 4;
    for (let c = 0; c < 4; c += 1) to[i * 4 + c] = pixels[o + c] / 255;
  }
  return to;
}

/**
 * Each point's colour: the mean of all the skin that is nearer to it, or to one it shares a triangle with, than to any other
 * point left. The one spot it stands on might be a hair or a pale stripe, and would be smeared over all its triangles.
 */
function coloursOf(source: Source, picture: Picture, rows: readonly number[], list: Uint32Array, seen: number): THREE.BufferAttribute {
  const to = new Float32Array(rows.length * 4).fill(1), spots = spotsOf(source, picture), { count } = source;
  if (spots === null) return new THREE.BufferAttribute(to, 4);
  const { place, first, next } = neighboursOf(source), owner = new Int32Array(count).fill(-1);
  let edge = [...new Set(rows.slice(0, seen).map((row) => place[row]))];
  for (const p of edge) owner[p] = p;
  while (edge.length > 0) {
    const beyond: number[] = [];
    for (const p of edge) {
      for (let k = first[p]; k < first[p + 1]; k += 1) {
        const q = next[k];
        if (owner[q] !== -1) continue;
        owner[q] = owner[p];
        beyond.push(q);
      }
    }
    edge = beyond;
  }
  const sums = new Float32Array(count * 5), colour = new THREE.Color(), skin = skinOf(source);
  for (let i = 0; i < count; i += 1) {
    const mine = owner[place[i]], much = skin[i];
    if (mine === -1 || much === 0) continue;
    colour.setRGB(spots[i * 4], spots[i * 4 + 1], spots[i * 4 + 2], THREE.SRGBColorSpace);
    sums[mine * 5] += colour.r * much;
    sums[mine * 5 + 1] += colour.g * much;
    sums[mine * 5 + 2] += colour.b * much;
    sums[mine * 5 + 3] += spots[i * 4 + 3] * much;
    sums[mine * 5 + 4] += much;
  }
  // Every other corner of a triangle is met twice, once from each side.
  const wide = sums.map((v) => v * 2);
  for (let t = 0; t < list.length; t += 3) {
    for (let k = 0; k < 3; k += 1) {
      const p = place[rows[list[t + k]]] * 5, a = place[rows[list[t + ((k + 1) % 3)]]] * 5, b = place[rows[list[t + ((k + 2) % 3)]]] * 5;
      for (let c = 0; c < 5; c += 1) wide[p + c] += sums[a + c] + sums[b + c];
    }
  }
  for (let i = 0; i < seen; i += 1) for (let c = 0, p = place[rows[i]] * 5; c < 4; c += 1) to[i * 4 + c] = wide[p + c] / Math.max(1e-30, wide[p + 4]);
  return new THREE.BufferAttribute(to, 4);
}

/** How much skin belongs to each point. The artist's points crowd together in creases, and a crease is not half the animal. */
function skinOf({ at, index, count }: Source): Float32Array {
  const much = new Float32Array(count), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < index.length; t += 3) {
    a.fromArray(at, index[t] * 3);
    b.fromArray(at, index[t + 1] * 3).sub(a);
    c.fromArray(at, index[t + 2] * 3).sub(a);
    const third = b.cross(c).length();
    for (let k = 0; k < 3; k += 1) much[index[t + k]] += third;
  }
  return much;
}

interface Neighbours {
  /** The first point in the same place as each: a cut in the skin is two rows of points in one. */
  readonly place: Uint32Array;
  /** Where each place's list begins in `next`. */
  readonly first: Uint32Array;
  readonly next: Uint32Array;
}

const neighbours = new WeakMap<Source, Neighbours>();

function neighboursOf(source: Source): Neighbours {
  let found = neighbours.get(source);
  if (found !== undefined) return found;
  const { at, count, index } = source, place = new Uint32Array(count), seen = new Map<string, number>(), first = new Uint32Array(count + 2);
  for (let i = 0; i < count; i += 1) {
    const key = `${at[i * 3]},${at[i * 3 + 1]},${at[i * 3 + 2]}`, p = seen.get(key);
    if (p === undefined) seen.set(key, i);
    place[i] = p ?? i;
  }
  for (const i of index) first[place[i] + 2] += 2;
  for (let i = 2; i < first.length; i += 1) first[i] += first[i - 1];
  const next = new Uint32Array(index.length * 2);
  for (let t = 0; t < index.length; t += 3) {
    for (let k = 0; k < 3; k += 1) {
      const a = place[index[t + k]], b = place[index[t + ((k + 1) % 3)]];
      next[first[a + 1]++] = b;
      next[first[b + 1]++] = a;
    }
  }
  neighbours.set(source, found = { place, first, next });
  return found;
}

const plains = new WeakMap<THREE.Material, THREE.Material>();

/** One of its own. */
export const plainCopy = (skin: THREE.Material): THREE.Material => Object.assign(skin.clone(), { map: null, normalMap: null, bumpMap: null, vertexColors: true });

/** The skin for the shapes that have their colours in their points: the same, without its pictures. `prepare` is whatever else is done to the skin's shader. */
export function plainSkin(skin: THREE.Material, prepare?: (material: THREE.Material) => void): THREE.Material {
  let plain = plains.get(skin);
  if (plain === undefined) {
    plain = plainCopy(skin);
    prepare?.(plain);
    plains.set(skin, plain);
  }
  return plain;
}

// ─── shadows ─────────────────────────────────────────────────────────

/** Have a mesh throw its light shadow, whatever shape it wears. */
export function castShade(mesh: THREE.Mesh): void {
  mesh.castShadow = true;
  mesh.onBeforeShadow = (_gl, _mesh, _camera, _map, geometry) => {
    const shade = geometry.userData.shade as Shade | undefined;
    if (shade !== undefined) geometry.setDrawRange(shade.seen, shade.count);
  };
  mesh.onAfterShadow = (_gl, _mesh, _camera, _map, geometry) => {
    geometry.setDrawRange(0, (geometry.userData.shade as Shade | undefined)?.seen ?? Infinity);
  };
}

/** What a shape draws into the picture and into a shadow map, triangles. */
export function trianglesIn(geometry: THREE.BufferGeometry): { readonly seen: number; readonly shade: number } {
  const all = (geometry.index?.count ?? geometry.attributes.position.count) / 3, shade = geometry.userData.shade as Shade | undefined;
  return shade === undefined ? { seen: all, shade: all } : { seen: shade.seen / 3, shade: shade.count / 3 };
}
