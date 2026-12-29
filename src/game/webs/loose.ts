/**
 * THE CELLAR SPIDER'S (Pholcus): long, thin, dry threads that seem to go every which way, where hardly any wind comes. Some of them lie across one another as a flat dome, and under that she hangs.
 *
 *   the dome     straight threads right across, joined where they cross. It is held up from above, and drawn down a little here and there
 *   the rest     from wall to wall round it, few and long. Whoever flies through them ends up in the dome
 *
 * Nothing of it is sticky. It tangles, and then she throws more silk.
 *
 * Pure.
 */
import { v3, type Vec3 } from '../vec';
import { PLANS, type Site } from './contract';
import { count, halves, LATER, roundIt, tie, type Net } from './net';
import type { Steps } from './steps';
import { crowd, lines, seenFrom } from './tangle';

const TAU = 2 * Math.PI, { loose: PLAN } = PLANS;
/** Of the places where two threads of the dome cross so many are joined, a share. */
const JOINED = 0.7;

interface Chord {
  readonly ax: number;
  readonly az: number;
  readonly bx: number;
  readonly bz: number;
  readonly on: { readonly t: number; readonly knot: number }[];
}

export function* loose(net: Net, site: Site, random: () => number): Steps<number> {
  const wide = site.across / 2, walls = seenFrom(site);
  if (walls.length < 5) return -1;
  const picked = roundIt(walls, count(PLAN.holds, random)).map((k) => walls[k]), high = site.across * PLAN.dome, domeAt = (x: number, z: number): number => high * (0.35 - (x * x + z * z) / (wide * wide));
  const chords = Array.from({ length: count(PLAN.lines, random) }, (_, n): Chord => {
    // In all directions by turns, and more of them through the middle than past it.
    const way = (n * 0.618 + 0.12 * random()) * Math.PI, by = wide * 0.86 * (random() - random()), half = Math.sqrt(wide * wide - by * by) * (0.9 + 0.25 * random()), cx = -Math.sin(way) * by, cz = Math.cos(way) * by, slide = 0.15 * wide * (random() - 0.5);
    return { ax: cx + Math.cos(way) * (slide - half), az: cz + Math.sin(way) * (slide - half), bx: cx + Math.cos(way) * (slide + half), bz: cz + Math.sin(way) * (slide + half), on: [] };
  });
  chords.forEach((p, i) => chords.slice(i + 1).forEach((q) => {
    const px = p.bx - p.ax, pz = p.bz - p.az, qx = q.bx - q.ax, qz = q.bz - q.az, turns = px * qz - pz * qx;
    if (Math.abs(turns) < 1e-6 || random() > JOINED) return;
    const dx = q.ax - p.ax, dz = q.az - p.az, t = (dx * qz - dz * qx) / turns, s = (dx * pz - dz * px) / turns;
    if (t <= 0.02 || t >= 0.98 || s <= 0.02 || s >= 0.98) return;
    const x = p.ax + px * t, z = p.az + pz * t, knot = net.knot(x, domeAt(x, z) + 0.7 * (random() - 0.5), z);
    p.on.push({ t, knot });
    q.on.push({ t: s, knot });
  }));
  yield;
  const ends: Vec3[] = [];
  let heart = -1, least = Infinity;
  chords.forEach(({ ax, az, bx, bz, on }, n) => {
    const line = [...on].sort((a, b) => a.t - b.t).map(({ knot }) => knot);
    if (line.length === 0) return;
    // Its ends go on to whatever is there in that direction, and where there is nothing they are left at the last crossing.
    for (const [x, z, first] of [[ax, az, true], [bx, bz, false]] as const) {
      const far = Math.hypot(x, z) || 1, near = walls.flatMap(({ i, to }) => {
        const ahead = (to.x * x + to.z * z) / far, aside = Math.abs(to.x * z - to.z * x) / far, off = aside * 1.5 + Math.max(0, ahead - far) * 0.3 + Math.abs(to.y - domeAt(x, z)) * 0.35;
        return ahead > far * 0.7 && off < 9 ? [{ i, to, off }] : [];
      });
      if (near.length === 0) continue;
      // Not all of them to the same one.
      const { i, to } = near.map((h) => ({ ...h, cost: h.off + 6 * crowd(ends, h.to) + 2 * random() })).reduce((best, h) => (h.cost < best.cost ? h : best));
      ends.push(to);
      if (first) line.unshift(net.hold(i));
      else line.push(net.hold(i));
    }
    net.line(line, 'sheet', { pull: 0.8, slack: 0.01 * random(), apart: [1.6, 1.6], rank: halves(n + 1) });
    for (const knot of line) {
      const { x, y, z } = net.where(knot), off = Math.hypot(x, y, z);
      if (off < least && net.held[knot] < 0) [heart, least] = [knot, off];
    }
  });
  if (heart < 0) return -1;
  const above = walls.filter(({ to }) => to.y > high + 1.5), below = walls.filter(({ to }) => to.y < -2);
  /** From somewhere on the dome to one of these, none of them twice in a row. */
  const hang = (from: typeof walls, many: number, pull: number): void => {
    for (let n = 0; n < many && from.length > 0; n += 1) {
      const h = from[Math.floor(random() * from.length)], lean = 0.25 + 0.5 * random(), x = h.to.x * lean + 0.5 * wide * (random() - 0.5), z = h.to.z * lean + 0.5 * wide * (random() - 0.5), spot = net.nearest(v3(x, domeAt(x, z), z), 4, (thread) => net.sort[thread] === 'sheet');
      if (spot === null) continue;
      const own = pull * net.pull[spot.thread];
      net.thread(net.split(spot), net.hold(h.i), 'tangle', { pull: own, slack: 0.025 * random(), apart: [3, 3], rank: halves(n + 1) });
    }
  };
  yield;
  hang(above, count(PLAN.up, random), 1.5 * LATER);
  hang(below, count(PLAN.down, random), 0.8 * LATER);
  yield;
  lines(net, picked, Math.round(count(PLAN.stray, random) * 0.55), wide * 1.5, random, 'tangle', 0.045);
  for (let n = 0, many = count(PLAN.stray, random); n < many; n += 1) {
    if (n % 8 === 0) yield;
    const a = random() * TAU, r = wide * (0.5 + 0.7 * random()), way = random() * TAU, long = 4 + 9 * random(), y = high + 5 * random() - 1.5, x = r * Math.cos(a), z = r * Math.sin(a);
    tie(net, v3(x, y, z), v3(x + long * Math.cos(way), y + 5 * (random() - 0.4), z + long * Math.sin(way)), 6, 'tangle', 2, { slack: 0.04 * random(), apart: [3, 3], rank: halves(n + 1) });
  }
  yield* net.settles();
  return heart;
}
