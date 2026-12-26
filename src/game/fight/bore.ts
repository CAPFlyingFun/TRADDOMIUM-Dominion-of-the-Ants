/**
 * THE WALLS OF A TUNNEL THAT IS STILL BEING DUG. All of them are worked out beforehand (`nest/skin.ts`), and shown only as far
 * as the worm has come: there they close in a dome before its head. So it grows as smoothly as the worm goes on, and a frame
 * moves only the few corners round that end.
 *
 * For that the corners are put in order by how far along they are, and the triangles by their farthest corner.
 *
 * Pure.
 */
import type { Skin } from '../nest/skin';
import type { Vec3 } from '../vec';

/** What of the walls has to be drawn anew after a step: corners from the one number to the other, and how many of each lump's numbers are shown. */
export interface Cut {
  readonly from: number;
  readonly to: number;
  readonly shown: readonly number[];
}

/** After so many corners or triangles it is time for a pause. */
const AT_ONCE = 250;

interface Made {
  readonly skin: Skin;
  readonly along: Float32Array;
  readonly reaches: readonly Float32Array[];
  readonly lengths: readonly number[];
}

export class Bore {
  readonly skin: Skin;
  /** By corner: how far along, cm, from where the tunnel's line begins. */
  private readonly along: Float32Array;
  /** As they are once all of it is dug. */
  private readonly position: Float32Array;
  private readonly normal: Float32Array;
  /** By lump and triangle: how far along its farthest corner is. */
  private readonly reaches: readonly Float32Array[];
  /** By point of the line: how far along that is. */
  private readonly lengths: readonly number[];
  private was = Infinity;

  private constructor({ skin, along, reaches, lengths }: Made, private readonly line: readonly Vec3[], private readonly radii: readonly number[]) {
    this.skin = skin;
    this.along = along;
    this.reaches = reaches;
    this.lengths = lengths;
    this.position = skin.position.slice();
    this.normal = skin.normal.slice();
  }

  /** Put in order, a little to a step. `line`: the middle of the tunnel, from out in the air on, and `radii`, half as wide as it is at each. */
  static *making(skin: Skin, line: readonly Vec3[], radii: readonly number[]): Generator<undefined, Bore> {
    const lengths: number[] = [0], count = skin.position.length / 3, far = new Float32Array(count);
    for (let i = 1; i < line.length; i += 1) lengths.push(lengths[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y, line[i].z - line[i - 1].z));
    for (let i = 0; i < count; i += 1) {
      far[i] = nearest(line, lengths, skin.position[i * 3], skin.position[i * 3 + 1], skin.position[i * 3 + 2]);
      if (i % AT_ONCE === 0) yield;
    }
    const order = inOrder(far), now = new Uint32Array(count), position = new Float32Array(count * 3), normal = new Float32Array(count * 3), open = new Float32Array(count), along = new Float32Array(count);
    yield;
    for (let i = 0; i < count; i += 1) {
      const was = order[i];
      now[was] = i;
      along[i] = far[was];
      open[i] = skin.open[was];
      for (let k = 0; k < 3; k += 1) {
        position[i * 3 + k] = skin.position[was * 3 + k];
        normal[i * 3 + k] = skin.normal[was * 3 + k];
      }
    }
    const reaches: Float32Array[] = [], lumps: Skin['lumps'][number][] = [];
    for (const { index, middle, radius } of skin.lumps) {
      yield;
      const farthest = new Float32Array(index.length / 3), out = new Uint32Array(index.length);
      for (let t = 0; t < farthest.length; t += 1) farthest[t] = Math.max(far[index[t * 3]], far[index[t * 3 + 1]], far[index[t * 3 + 2]]);
      const by = inOrder(farthest);
      by.forEach((t, i) => {
        for (let k = 0; k < 3; k += 1) out[i * 3 + k] = now[index[t * 3 + k]];
      });
      reaches.push(farthest.sort());
      lumps.push({ index: out, middle, radius });
    }
    yield;
    return new Bore({ skin: { position, normal, open, lumps }, along, reaches, lengths }, line, radii);
  }

  /** The point so far along the line, and which stretch that is. */
  private on(far: number, out: Vec3): number {
    const { line, lengths } = this;
    let i = 0;
    while (i + 2 < line.length && lengths[i + 1] < far) i += 1;
    const t = Math.min(1, Math.max(0, (far - lengths[i]) / (lengths[i + 1] - lengths[i]))), a = line[i], b = line[i + 1];
    out.x = a.x + (b.x - a.x) * t;
    out.y = a.y + (b.y - a.y) * t;
    out.z = a.z + (b.z - a.z) * t;
    return i;
  }

  private firstPast(far: number, list: Float32Array): number {
    let low = 0, high = list.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (list[middle] <= far) low = middle + 1;
      else high = middle;
    }
    return low;
  }

  /** It is dug so far along its line now, cm, and ends there in the round. `lap`: how long its triangles are. */
  cut(far: number, lap: number): Cut {
    const { along, position, normal, skin, reaches, was, line, lengths, radii } = this, end = { x: 0, y: 0, z: 0 }, i = this.on(far, end), wide = radii[i], past = far + wide + 3 * lap;
    const from = this.firstPast(Math.min(was, far), along), to = this.firstPast(past, along), a = line[i], b = line[i + 1], long = lengths[i + 1] - lengths[i], ux = (b.x - a.x) / long, uy = (b.y - a.y) / long, uz = (b.z - a.z) / long, at = { x: 0, y: 0, z: 0 };
    for (let k = from; k < to; k += 1) {
      const o = k * 3, t = Math.min(1, Math.max(0, (along[k] - far) / wide)), round = Math.sqrt(1 - t * t);
      // What is farther along than the dome's tip is gathered there, and nothing is seen of it.
      this.on(along[k], at);
      const on = Math.min(along[k] - far, wide), beyond = along[k] > far, cx = beyond ? end.x + ux * on : at.x, cy = beyond ? end.y + uy * on : at.y, cz = beyond ? end.z + uz * on : at.z;
      skin.position[o] = cx + (position[o] - at.x) * round;
      skin.position[o + 1] = cy + (position[o + 1] - at.y) * round;
      skin.position[o + 2] = cz + (position[o + 2] - at.z) * round;
      skin.normal[o] = normal[o] * round - ux * t;
      skin.normal[o + 1] = normal[o + 1] * round - uy * t;
      skin.normal[o + 2] = normal[o + 2] * round - uz * t;
    }
    this.was = far;
    return { from, to, shown: reaches.map((list) => this.firstPast(past, list) * 3) };
  }

  /** All of it, cm. */
  get long(): number {
    return this.lengths[this.lengths.length - 1];
  }
}

/** The numbers of a list, the smallest first. */
const inOrder = (list: Float32Array): Uint32Array => new Uint32Array(list.length).map((_, i) => i).sort((a, b) => list[a] - list[b]);

/** How far along a line the nearest of it to a point is, cm. */
function nearest(line: readonly Vec3[], lengths: readonly number[], x: number, y: number, z: number): number {
  let best = 0, least = Infinity;
  for (let i = 0; i + 1 < line.length; i += 1) {
    const a = line[i], b = line[i + 1], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, px = x - a.x, py = y - a.y, pz = z - a.z, t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
    const far = (px - dx * t) ** 2 + (py - dy * t) ** 2 + (pz - dz * t) ** 2;
    if (far >= least) continue;
    least = far;
    best = lengths[i] + (lengths[i + 1] - lengths[i]) * t;
  }
  return best;
}
