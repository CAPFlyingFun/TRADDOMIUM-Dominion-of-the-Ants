/**
 * THE SHEET WITH A FUNNEL of the grass spiders (Agelenidae): a close dry sheet, a little hollow, that lies on the grass or the stones, and at its edge a tube that goes down into a sheltered place. In its mouth she waits.
 * Over the sheet threads go up, and whoever flies into them falls.
 *
 * It is so close that it is more cloth than threads (`Web.cloth`): thin at its rim, close round the mouth, and closest of all in the tube.
 *
 * Pure.
 */
import { cross, dot, normalize, v3, type Vec3 } from '../vec';
import { spans } from './cloth';
import { PLANS, type Site } from './contract';
import { count, halves, type Net } from './net';
import { RINGS } from './sheet';
import type { Steps } from './steps';
import { seenFrom, turned } from './tangle';

const TAU = 2 * Math.PI, { funnel: PLAN } = PLANS;
/** The tube: `RINGS` rings of so many knots. A thread of the sheet is joined to the others so many times at the most. */
const ROUND = 16, JOINS = 7;
/** How hard the tube keeps its shape, the rim of the sheet, and the sheet with all its threads. The rim is no nearer to the middle of the mouth than this, in how wide that is. */
const STIFF = 2.5, RIM = 1, FLAT = 0.06, LIP = 1.9, STEEP = 0.9, CREASE = 0.6;

export function* funnel(net: Net, site: Site, random: () => number): Steps<number> {
  const wide = site.across / 2, all = seenFrom(site), near = all.filter(({ to }) => to.y < wide * 0.35), above = all.filter(({ to }) => to.y > 3);
  if (near.length < 6) return -1;
  // Down into the lowest of what is near its edge.
  const hole = near.reduce((best, h) => (h.to.y - 0.15 * h.far + 2 * h.strong < best.to.y - 0.15 * best.far + 2 * best.strong ? h : best)), mx = Math.cos(hole.angle) * wide * 0.74, mz = Math.sin(hole.angle) * wide * 0.74, sinks = site.across * PLAN.hollow;
  const sheetAt = (x: number, z: number): number => {
    const r = Math.hypot(x, z) / wide, to = Math.hypot(x - mx, z - mz) / PLAN.mouth;
    return -sinks * (1 - r * r) - 1.4 * Math.exp(-(to * to) / 3);
  };
  // ---- The tube -----------------------------------------------------------------------------
  const toward = normalize(v3(Math.cos(hole.angle) * 0.75, -0.8, Math.sin(hole.angle) * 0.75)), side = normalize(cross(v3(), v3(0, 1, 0), toward)), other = cross(v3(), toward, side), tube: number[][] = [], my = sheetAt(mx, mz);
  for (let i = 0; i < RINGS; i += 1) {
    const s = i / (RINGS - 1), r = PLAN.mouth * (1.15 - 0.62 * Math.sqrt(s)), far = PLAN.deep * s;
    tube.push(Array.from({ length: ROUND }, (_, k) => {
      // Its mouth lies in the sheet, and farther in it is round.
      const a = ((k + 0.5 * i + 0.3 * (random() - 0.5)) / ROUND) * TAU, q = r * (0.92 + 0.16 * random()), c = q * Math.cos(a), d = q * Math.sin(a), x = mx + side.x * c + other.x * d + toward.x * far, y = my + side.y * c + other.y * d + toward.y * far, z = mz + side.z * c + other.z * d + toward.z * far;
      return net.knot(x, i === 0 ? sheetAt(x, z) : y, z, i === RINGS - 1 ? hole.i : -1, STIFF);
    }));
  }
  const close = { apart: [0.45, 0.45] as const, pull: 0.25 };
  tube.forEach((ring, i) => ring.forEach((knot, k) => {
    net.thread(knot, ring[(k + 1) % ROUND], 'sheet', { ...close, rank: k % 2 });
    const in_ = tube[i + 1];
    if (in_ === undefined) return;
    net.thread(knot, in_[k], 'sheet', { ...close, rank: 2 });
    net.thread(knot, in_[(k + ROUND - 1) % ROUND], 'sheet', { ...close, rank: 1 });
    if (random() < 0.6) net.thread(knot, in_[(k + 2) % ROUND], 'sheet', { ...close, rank: 0 });
  }));

  yield;
  // ---- The sheet ----------------------------------------------------------------------------
  const toMouth = (a: number, r: number): number => Math.hypot(r * Math.cos(a) - mx, r * Math.sin(a) - mz) / PLAN.mouth;
  // Where the mouth is it goes round that, and the thick silk there keeps it from being drawn in over it.
  const edge = (a: number): number => {
    let r = wide * (0.92 + 0.08 * Math.sin(3 * a + 2) + 0.05 * Math.sin(5 * a));
    for (let i = 0; i < 12 && toMouth(a, r) < LIP; i += 1) r += 0.3;
    return r;
  };
  const round = Array.from({ length: 40 }, (_, k) => {
    const a = (k / 40) * TAU, r = edge(a);
    return net.knot(r * Math.cos(a), sheetAt(r * Math.cos(a), r * Math.sin(a)) + 0.5 * random(), r * Math.sin(a), -1, toMouth(a, r) < LIP + 0.7 ? STIFF : RIM);
  });
  net.line([...round, round[0]], 'frame', { pull: 1.5 });
  round.forEach((knot, k) => {
    // Drawn out to what is beside it, and rather to something farther round than to something over it: the rim lies flat, and goes up and down in no peaks.
    const a = (k / 40) * TAU, at = net.where(knot), cost = ({ angle, to }: (typeof near)[number]): number => 0.5 * turned(angle, a) * wide + 2 * Math.abs(to.y - at.y) + 0.3 * Math.hypot(to.x - at.x, to.z - at.z), h = near.reduce((best, o) => (cost(o) < cost(best) ? o : best));
    if (k % 2 === 0 && turned(h.angle, a) < 0.9) net.thread(knot, net.hold(h.i), 'tangle', { pull: 0.45, apart: [3, 3] });
  });
  const lines = Array.from({ length: count(PLAN.lines, random) }, (_, n) => {
    // Every fourth of them runs to the mouth: that is her way in and out. And so does whatever else would go over it: it stays open.
    const a = random() * TAU, b = a + TAU * (0.25 + 0.5 * random()), ax = edge(a) * Math.cos(a), az = edge(a) * Math.sin(a), ex = edge(b) * Math.cos(b), ez = edge(b) * Math.sin(b), off = Math.abs((ex - ax) * (mz - az) - (ez - az) * (mx - ax)) / Math.max(1e-6, Math.hypot(ex - ax, ez - az));
    const home = n % 4 === 0 || off < PLAN.mouth * 1.4, to = Math.hypot(mx - ax, mz - az) || 1;
    return { ax, az, bx: home ? mx - ((mx - ax) / to) * PLAN.mouth * 1.15 : ex, bz: home ? mz - ((mz - az) / to) * PLAN.mouth * 1.15 : ez, on: [] as { t: number; knot: number }[], home };
  });
  lines.forEach((p) => {
    for (let k = 0; k < 40 && p.on.length < JOINS; k += 1) {
      const q = lines[Math.floor(random() * lines.length)], px = p.bx - p.ax, pz = p.bz - p.az, qx = q.bx - q.ax, qz = q.bz - q.az, turns = px * qz - pz * qx;
      if (q === p || q.on.length >= JOINS + 2 || Math.abs(turns) < 1e-6) continue;
      const dx = q.ax - p.ax, dz = q.az - p.az, t = (dx * qz - dz * qx) / turns, s = (dx * pz - dz * px) / turns, x = p.ax + px * t, z = p.az + pz * t;
      if (t < 0.03 || t > 0.97 || s < 0.03 || s > 0.97 || Math.hypot(x - mx, z - mz) < PLAN.mouth * 1.2) continue;
      const knot = net.knot(x, sheetAt(x, z) + 0.12 * (random() - 0.5), z, -1, FLAT);
      p.on.push({ t, knot });
      q.on.push({ t: s, knot });
    }
  });
  yield;
  const nearestOf = (ring: readonly number[], x: number, z: number): number => ring.reduce((best, k) => (Math.hypot(net.x[k] - x, net.z[k] - z) < Math.hypot(net.x[best] - x, net.z[best] - z) ? k : best));
  lines.forEach(({ ax, az, bx, bz, on, home }, n) => {
    const inner = on.sort((a, b) => a.t - b.t).map(({ knot }) => knot);
    net.line([nearestOf(round, ax, az), ...inner, nearestOf(home ? tube[0] : round, bx, bz)], 'sheet', { pull: 0.12, apart: [0.35, 0.35], rank: halves(n + 1), slack: 0.004 * random() });
  });

  yield;
  // ---- Over it --------------------------------------------------------------------------------
  for (let n = 0, many = count(PLAN.over, random); n < many && above.length > 0; n += 1) {
    const h = above[Math.floor(random() * above.length)], x = h.to.x * 0.55 + 0.7 * wide * (random() - 0.5), z = h.to.z * 0.55 + 0.7 * wide * (random() - 0.5), spot = net.nearest(v3(x, sheetAt(x, z), z), 3, (thread) => net.sort[thread] === 'sheet');
    if (spot !== null) net.thread(net.split(spot), net.hold(h.i), 'tangle', { pull: 0.06, slack: 0.02 * random(), apart: [3, 3], rank: halves(n + 1) });
  }
  yield* net.settles();
  yield* clothes(net, tube, round, lines.flatMap(({ on }) => on.map(({ knot }) => knot)));
  return tube[1][0];
}

/** What lies between the threads: down in the tube from ring to ring, the deepest first, and then the sheet round its mouth. */
function* clothes(net: Net, tube: readonly (readonly number[])[], rim: readonly number[], inner: readonly number[]): Steps<void> {
  const middle = (knots: readonly number[]): Vec3 => knots.reduce((m, k) => v3(m.x + net.x[k] / knots.length, m.y + net.y[k] / knots.length, m.z + net.z[k] / knots.length), v3()), [mouth] = tube, m = middle(mouth), wide = Math.max(...rim.map((k) => Math.hypot(net.x[k], net.z[k])));
  /** With that side up that looks there. */
  const covers = (a: number, b: number, c: number, to: Vec3): void => {
    const p = net.where(a), q = net.where(b), r = net.where(c), out = cross(v3(), v3(q.x - p.x, q.y - p.y, q.z - p.z), v3(r.x - p.x, r.y - p.y, r.z - p.z));
    if (dot(out, v3(to.x - p.x, to.y - p.y, to.z - p.z)) >= 0) net.covers(a, b, c);
    else net.covers(a, c, b);
  };
  for (let i = RINGS - 2; i >= 0; i -= 1) {
    const [ring, in_] = [tube[i], tube[i + 1]], axis = middle([...ring, ...in_]);
    for (let k = 0; k < ROUND; k += 1) {
      const next = (k + 1) % ROUND;
      covers(ring[k], ring[next], in_[k], axis);
      covers(ring[next], in_[next], in_[k], axis);
    }
  }
  tube.forEach((ring, i) => { for (const k of ring) net.weaves(k, i / (RINGS - 1), 1); });
  yield;
  // Not every knot of it: of two that are nearly on one another one will do, or the cloth would be all creases.
  const all = [...mouth, ...rim], first = mouth.length;
  for (const k of new Set(inner)) if (all.every((o) => Math.hypot(net.x[o] - net.x[k], net.z[o] - net.z[k]) > CREASE)) all.push(k);
  const isRim = (n: number): boolean => n >= first && n < first + rim.length, of = yield* spans(all.map((k) => net.x[k]), all.map((k) => net.z[k]));
  for (let i = 0; i < of.length; i += 3) {
    const three = [of[i], of[i + 1], of[i + 2]];
    // Nothing over the mouth, and nothing past the rim, where that bends in.
    if (three.every((n) => n < first) || three.every(isRim)) continue;
    const [a, b, c] = three.map((n) => net.where(all[n])), flat = Math.max(Math.hypot(a.x - b.x, a.z - b.z), Math.hypot(b.x - c.x, b.z - c.z), Math.hypot(c.x - a.x, c.z - a.z)), high = Math.max(a.y, b.y, c.y) - Math.min(a.y, b.y, c.y);
    // Nor where a thread that goes up has drawn a knot out of it: that would stand there like a splinter. Only down to the mouth it is steep.
    if (high > STEEP * flat && Math.hypot((a.x + b.x + c.x) / 3 - m.x, (a.z + b.z + c.z) / 3 - m.z) > 2.2 * PLAN.mouth) continue;
    net.covers(all[three[0]], all[three[1]], all[three[2]]);
  }
  for (const k of all.slice(first)) {
    const out = Math.hypot(net.x[k], net.z[k]) / wide, to = Math.hypot(net.x[k] - m.x, net.z[k] - m.z) / wide;
    net.weaves(k, 0, Math.max(0.12, 0.62 * (1 - out ** 4)) + 0.38 * Math.exp(-((to / 0.4) ** 2)));
  }
}
