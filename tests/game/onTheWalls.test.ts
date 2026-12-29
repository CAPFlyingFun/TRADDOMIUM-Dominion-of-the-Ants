/**
 * THOSE WHO ARE LED WALK AS A PLAYER DOES: six feet on the soil at every step, over the rim of a mouth, down its wall, along floors, walls and ceilings, turning with what they
 * stand on, through nobody and through no soil (Joshua, 2026-12-29: "I saw the AI floating over the opening until it reached the bottom… need to let them crawl on the ceilings
 * like a player as they have sticky feet").
 *
 * The goal: her feet are never farther from the soil than a fifth of her length, and not for more than two frames.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { stableHash } from '../../src/engine/world/random';
import { poseOf } from '../../src/game/ants/body';
import { bodyLength, type AntKindId } from '../../src/game/ants/kinds';
import { apart } from '../../src/game/colony/passing';
import { Trodden } from '../../src/game/colony/route';
import { Walker, type Grounds } from '../../src/game/colony/Walker';
import { CombinedSurface, newHit, type Solid, type SolidSource, type SurfaceWorld } from '../../src/game/ground/surface';
import { dig } from '../../src/game/nest/dig';
import { Footways, footwaysOf } from '../../src/game/nest/footways';
import type { Nest } from '../../src/game/nest/Nest';
import { SCHOOL_DESIGN } from '../../src/game/nest/plan';
import { SCHOOL_SITE } from '../../src/game/nest/site';
import { NestWays } from '../../src/game/nest/ways';
import { Others } from '../../src/game/net/Others';
import { newWirePose, toWire } from '../../src/game/net/pose';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { dot, v3 } from '../../src/game/vec';
import { testIsland } from './groundIsland';
import { nestPlace } from './nestPlace';

interface Place {
  readonly nest: Nest;
  readonly surface: SurfaceWorld;
  /** The same without what stands in its rooms. */
  readonly bare: SurfaceWorld;
  readonly heightAt: (at: WorldPoint) => number;
}
const places = new Map<number, Place>(), hit = newHit(), out = v3();
/** The three designs at the first nest, and the tutorial anthill with all that stands in it. */
const placeOf = (design: number): Place => {
  let p = places.get(design);
  if (p !== undefined) return p;
  if (design === SCHOOL_DESIGN) {
    const island = testIsland(), work = dig(SCHOOL_SITE, SCHOOL_DESIGN, { baseHeight: island.baseHeight, heightAt: island.baseHeight }, bodyLength('queen', DEFAULT_SETTINGS));
    for (let step = work.next(); ; step = work.next()) if (step.done === true) {
      const { nest, rooms, bare } = step.value, near: Solid[] = [], solids: SolidSource = { solidsNear: ({ wx, wz }, h, r) => { near.length = 0; rooms.solids.touching(wx - r, h - r, wz - r, wx + r, h + r, wz + r, near); return near; } };
      p = { nest, bare, surface: new CombinedSurface({ heightAt: island.baseHeight, nest }, solids), heightAt: island.baseHeight };
      break;
    }
  } else {
    const { nest, surface, heightAt } = nestPlace(design);
    p = { nest, surface, bare: surface, heightAt: (at) => heightAt(at.wx, at.wz) };
  }
  places.set(design, p as Place);
  return p as Place;
};
const groundsOf = ({ nest, surface, heightAt }: Place, near: Grounds['near'] = () => []): Grounds => ({
  surface, settings: DEFAULT_SETTINGS, trodden: new Trodden(), near, enough: () => false,
  path: { surface, nest, ways: new NestWays(nest.plan, nest.hollow), heightAt },
  holds: (at, height) => nest.under(at.wx, at.wz) && nest.holds(at.wx, height, at.wz, heightAt(at)),
});
type Stand = { readonly at: WorldPoint; readonly height: number };
/** On the floor of a room, a little way from its middle. */
const inRoom = ({ nest, heightAt }: Place, r: number, turn = 0, far = 0): Stand => {
  const room = nest.plan.rooms[r % nest.plan.rooms.length], at = world(nest.at.wx + room.at.x + Math.cos(turn) * far * room.wide, nest.at.wz + room.at.z + Math.sin(turn) * far * room.wide);
  return { at, height: nest.floorUnder(at.wx, nest.base + room.at.y, at.wz, heightAt(at)) as number };
};
/** Out on the ground, so far from a mouth and so far round it from where it looks. */
const outside = ({ nest, heightAt }: Place, mouth: number, turn: number, far: number): Stand => {
  const m = nest.plan.mouths[mouth % nest.plan.mouths.length], a = Math.atan2(m.out.z, m.out.x) + turn, at = world(nest.at.wx + m.at.x + Math.cos(a) * far, nest.at.wz + m.at.z + Math.sin(a) * far);
  return { at, height: heightAt(at) };
};
const degrees = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number => (Math.acos(Math.min(1, Math.max(-1, dot(a, b)))) * 180) / Math.PI;

interface Went {
  arrived: boolean;
  /** Feet from the soil at the worst, in her lengths, and how many frames in a row it was over a fifth. */
  worst: number;
  row: number;
  /** The sharpest turn in one frame, of her back and of her nose, degrees. */
  up: number;
  nose: number;
  /** Frames not on her feet. */
  air: number;
  secs: number;
}
/** One of them goes from here to there, thirty frames a second on her feet or five by the clock. */
function goes(place: Place, from: Stand, to: Stand, kind: AntKindId, growth: number, n: number, close = true, weighs = 0, only: ((w: Walker) => boolean) | null = null): Went {
  const w = new Walker('c:n:0:1', n, kind, groundsOf(place)), went: Went = { arrived: false, worst: 0, row: 0, up: 0, nose: 0, air: 0, secs: 0 }, dt = close ? 1 / 30 : 0.2;
  w.body.growth = growth;
  w.put(from.at, from.height);
  w.comesNear(close);
  if (weighs > 0) w.weighs = weighs;
  let got: boolean | null = null, row = 0;
  w.work = (function* () { got = yield* w.goes(to, 1); })();
  const up = v3(), nose = v3();
  for (let k = 0; got === null && went.secs < 150; went.secs += dt, k += 1) {
    Object.assign(up, w.body.up);
    Object.assign(nose, w.body.forward);
    w.tick(dt);
    if (only !== null && !only(w)) continue;
    const gap = Math.abs(place.surface.nearest(w.body.at, w.body.height, hit).distance) / w.length;
    went.worst = Math.max(went.worst, gap);
    went.row = Math.max(went.row, row = gap > 0.2 ? row + 1 : 0);
    if (w.body.mode !== 'surface') went.air += 1;
    if (k > 0 && close) {
      went.up = Math.max(went.up, degrees(up, w.body.up));
      went.nose = Math.max(went.nose, degrees(nose, w.body.forward));
    }
  }
  went.arrived = got === true;
  return went;
}
const KINDS: readonly (readonly [AntKindId, number])[] = [['worker', 1], ['worker', 0], ['soldier', 1], ['soldier', 0], ['flyer', 1]];

beforeAll(() => { for (const d of [1, 2, 3, SCHOOL_DESIGN]) placeOf(d); }, 120_000);

describe('the net of footings', () => {
  for (const [name, design] of [['Winding', 1], ['Branches', 2], ['Ring', 3], ['the tutorial anthill', SCHOOL_DESIGN]] as const) {
    it(`lies on the soil all over the inside, is one piece, and is the same whoever makes it: ${name}`, () => {
      const place = placeOf(design), { nest, bare, heightAt } = place;
      type Inside = { readonly at: number[]; readonly up: number[]; readonly first: number[]; readonly next: number[]; readonly size: number };
      const net = footwaysOf(nest, heightAt) as unknown as Inside, again = new Footways(nest, heightAt), work = again.make();
      let steps = 0, longest = 0;
      for (;;) {
        const began = performance.now(), { done } = work.next();
        longest = Math.max(longest, performance.now() - began);
        steps += 1;
        if (done === true) break;
      }
      // Cheap enough for a phone: a few thousand, made a little at a time.
      expect(net.size).toBeGreaterThan(1500);
      expect(net.size).toBeLessThan(12_000);
      expect(steps).toBeGreaterThan(50);
      // Worked out from where it is, with no chance in it: every phone has the same.
      if (design !== SCHOOL_DESIGN) {
        expect((again as unknown as Inside).size).toBe(net.size);
        expect((again as unknown as Inside).at).toEqual(net.at);
        expect((again as unknown as Inside).next).toEqual(net.next);
      }
      let off = 0;
      for (let i = 0; i < net.size; i += 1) off = Math.max(off, Math.abs(bare.nearest(world(nest.at.wx + net.at[i * 3], nest.at.wz + net.at[i * 3 + 2]), nest.base + net.at[i * 3 + 1], hit).distance));
      expect(off).toBeLessThan(0.15);
      const seen = new Uint8Array(net.size), todo = [0];
      let reached = 1;
      seen[0] = 1;
      while (todo.length > 0) {
        const o = todo.pop() as number;
        for (let l = net.first[o]; l < net.first[o + 1]; l += 1) if (seen[net.next[l]] === 0) {
          seen[net.next[l]] = 1;
          reached += 1;
          todo.push(net.next[l]);
        }
      }
      expect(reached).toBe(net.size);
      // Floors, walls and ceilings are all in it.
      let floor = 0, wall = 0, roof = 0;
      for (let i = 0; i < net.size; i += 1) {
        const y = net.up[i * 3 + 1];
        if (y > 0.7) floor += 1;
        else if (y < -0.7) roof += 1;
        else wall += 1;
      }
      expect(Math.min(floor, wall, roof)).toBeGreaterThan(net.size * 0.08);
      console.log(`${name}: ${net.size} footings (floor ${floor}, wall ${wall}, ceiling ${roof}), ${off.toFixed(2)} cm from the soil at the most, made in ${steps} steps, the longest ${longest.toFixed(1)} ms`);
    }, 60_000);
  }
});

describe('in and out of a nest on her feet', () => {
  for (const [name, design] of [['Winding', 1], ['Branches', 2], ['Ring', 3]] as const) {
    it(`six feet on the soil all the way, from every side of the mouth, at every size, with something in her jaws too: ${name}`, () => {
      const place = placeOf(design), all: Went[] = [];
      for (let i = 0; i < 20; i += 1) {
        const [kind, growth] = KINDS[i % KINDS.length], c = (q: number): number => stableHash(i, q, design * 77 + 5);
        // From all round the mouth, from right behind it too: there the way used to lead across the opening.
        const a = inRoom(place, Math.floor(c(1) * 9), c(3) * Math.PI * 2, c(4) * 0.5), b = outside(place, Math.floor(c(2) * 2), (i / 20) * Math.PI * 2, 10 + c(5) * 4), [from, to] = i % 2 === 0 ? [a, b] : [b, a];
        all.push(goes(place, from, to, kind, growth, 1 + (i % 7), true, i % 5 === 3 ? 20 : 0));
      }
      const most = (of: (w: Went) => number): number => Math.max(...all.map(of));
      console.log(`${name}: ${all.filter((w) => w.arrived).length} of ${all.length} arrived, ${(all.reduce((s, w) => s + w.secs, 0) / all.length).toFixed(1)} s each; feet ${most((w) => w.worst).toFixed(2)} of her length from the soil at the worst, ${most((w) => w.row)} frames in a row over a fifth; her back turns ${most((w) => w.up).toFixed(0)}° in a frame at the most, her nose ${most((w) => w.nose).toFixed(0)}°`);
      expect(all.filter((w) => !w.arrived).length).toBe(0);
      // Up to v3.0.89: 1.72 lengths at the Ring, for 75 frames in a row.
      expect(most((w) => w.worst)).toBeLessThan(0.2);
      expect(most((w) => w.row)).toBeLessThanOrEqual(2);
      expect(most((w) => w.air)).toBe(0);
      // No turning in the air: it was 69° and 81° in one frame.
      expect(most((w) => w.up)).toBeLessThan(50);
      expect(most((w) => w.nose)).toBeLessThan(50);
    }, 120_000);
  }

  it('from room to room in the tutorial anthill, the smallest and the biggest', () => {
    const place = placeOf(SCHOOL_DESIGN), all: Went[] = [], rooms = place.nest.plan.rooms.length;
    for (let i = 0; i < 12; i += 1) {
      const [kind, growth] = KINDS[i % KINDS.length];
      all.push(goes(place, inRoom(place, i), inRoom(place, i + 1 + (i % (rooms - 1))), kind, growth, 1 + i));
    }
    const most = (of: (w: Went) => number): number => Math.max(...all.map(of));
    console.log(`the tutorial anthill: ${all.filter((w) => w.arrived).length} of ${all.length} arrived, ${(all.reduce((s, w) => s + w.secs, 0) / all.length).toFixed(1)} s each; feet ${most((w) => w.worst).toFixed(2)} of her length from the soil at the worst, ${most((w) => w.row)} frames in a row over a fifth; her back turns ${most((w) => w.up).toFixed(0)}°, her nose ${most((w) => w.nose).toFixed(0)}°`);
    expect(all.filter((w) => !w.arrived).length).toBe(0);
    expect(most((w) => w.worst)).toBeLessThan(0.2);
    expect(most((w) => w.row)).toBeLessThanOrEqual(2);
    expect(most((w) => w.air)).toBe(0);
  }, 120_000);
});

describe('moved by the clock, where nobody looks', () => {
  it('is on the soil all through the nest and over the rim of its mouth, whichever side she comes from: nobody crosses the opening on the ground that isn\'t there', () => {
    for (const design of [1, 2, 3]) {
      const place = placeOf(design), { nest } = place;
      /** In the nest, or within a hand's breadth of a mouth. */
      const there = (w: Walker): boolean => {
        const { at, height } = w.body, x = at.wx - nest.at.wx, z = at.wz - nest.at.wz;
        return nest.plan.mouths.some((m) => Math.hypot(x - m.at.x, z - m.at.z) < 4) || (nest.under(at.wx, at.wz) && nest.holds(at.wx, height, at.wz, place.heightAt(at)));
      };
      let worst = 0;
      for (let i = 0; i < 12; i += 1) {
        const a = inRoom(place, i), b = outside(place, i, (i / 12) * Math.PI * 2, 14), [from, to] = i % 2 === 0 ? [a, b] : [b, a], went = goes(place, from, to, 'worker', 1, 1 + i, false, 0, there);
        expect(went.arrived, `design ${design}, trip ${i}`).toBe(true);
        worst = Math.max(worst, went.worst);
      }
      // Up to v3.0.89: 2.2 cm over the floor of the opening, four lengths of a worker and more.
      expect(worst, `design ${design}`).toBeLessThan(0.2);
    }
  }, 120_000);
});

describe('those who meet', () => {
  it('pass each other in a tunnel by its wall and its ceiling, one of them with a load, and nobody goes through anybody', () => {
    for (const design of [1, 2, 3]) {
      const place = placeOf(design), all: Walker[] = [], done: boolean[] = [];
      const grounds = groundsOf(place, (of) => all.filter((o) => o !== of && of.farFrom(o.body) < 2).map((o) => ({ body: o.body, length: o.length })));
      for (let i = 0; i < 6; i += 1) {
        const w = new Walker(`c:n:0:${i + 1}`, i + 1, i % 3 === 2 ? 'soldier' : 'worker', grounds), a = inRoom(place, i % 2 === 0 ? 0 : 99, i, 0.3), b = outside(place, 0, (i - 2.5) * 0.4, 8 + i), [from, to] = i % 2 === 0 ? [a, b] : [b, a];
        w.put(from.at, from.height);
        w.comesNear(true);
        if (i === 1) w.weighs = 20;
        done.push(false);
        all.push(w);
        w.work = (function* () { for (const p of [to, from]) if (!(yield* w.goes(p, 1.6))) return; done[i] = true; })();
      }
      let deepest = 0, met = 0, feet = 0;
      for (let t = 0; t < 400 && done.some((d) => !d); t += 1 / 30) {
        for (const w of all) {
          w.tick(1 / 30);
          feet = Math.max(feet, Math.abs(place.surface.nearest(w.body.at, w.body.height, hit).distance) / w.length);
        }
        for (let i = 0; i < all.length; i += 1) for (let j = i + 1; j < all.length; j += 1) {
          if (done[i] || done[j] || all[i].farFrom(all[j].body) > 1.5 * (all[i].length + all[j].length)) continue;
          const far = apart(all[i].body, all[i].length, all[j].body, all[j].length, out) / ((all[i].length + all[j].length) / 2);
          if (far < 0.5) met += 1;
          deepest = Math.max(deepest, -far);
        }
      }
      console.log(`design ${design}: ${done.filter(Boolean).length} of 6 there and back, ${met} frames within half a length of each other, ${deepest.toFixed(2)} of a length in each other at the deepest, feet ${feet.toFixed(2)} from the soil`);
      expect(done.every(Boolean), `design ${design}`).toBe(true);
      expect(met, `design ${design}`).toBeGreaterThan(10);
      // Up to v3.0.89 they went right through each other: 0.26 of a length, which is all there is of them.
      expect(deepest, `design ${design}`).toBeLessThan(0.1);
      expect(feet, `design ${design}`).toBeLessThan(0.2);
    }
  }, 180_000);
});

describe('on another phone', () => {
  it('whoever is drawn from what was sent, ten times a second and late, stands on the soil too, at a run', () => {
    let worst = 0, frames = 0;
    for (const design of [1, 2, 3]) {
      const place = placeOf(design), { surface } = place;
      for (let i = 0; i < 3; i += 1) {
        const w = new Walker('x', 1 + i, 'worker', groundsOf(place)), others = new Others(), a = outside(place, 0, i * 2.1, 12), b = inRoom(place, i);
        others.feet = { nearest: (at, height, hitOut) => surface.nearest(at, height, hitOut), isNear: () => true };
        others.setPeople([{ id: 'x', name: 'x', ant: 'worker', color: '#fff' }]);
        w.put(a.at, a.height);
        w.comesNear(true);
        let on = true, t = 1000, next = 1000;
        const late: { at: number; t: number; pose: ReturnType<typeof newWirePose> }[] = [];
        w.work = (function* () { yield* w.goes(b, 1, () => 4); yield* w.goes(a, 1, () => 4); on = false; })();
        for (let k = 0; on && k < 60 * 200; k += 1) {
          t += 1000 / 60;
          w.tick(1 / 60);
          if (t >= next) {
            const pose = newWirePose();
            toWire(poseOf(w.body), 1, pose);
            late.push({ at: t + 45 + 40 * stableHash(k, i, 3), t, pose });
            next = t + 100;
          }
          while (late.length > 0 && late[0].at <= t) {
            const r = late.shift() as (typeof late)[number];
            others.hear('x', r.t, r.pose, t);
          }
          const [d] = others.draw(t);
          if (d === undefined || d.pose.mode !== 'surface') continue;
          worst = Math.max(worst, Math.abs(surface.nearest(d.pose.at, d.pose.height, hit).distance) / w.length);
          frames += 1;
        }
      }
    }
    console.log(`drawn elsewhere: ${frames} frames, feet ${worst.toFixed(2)} of her length from the soil at the worst`);
    expect(frames).toBeGreaterThan(5000);
    // Up to v3.0.89: 0.57, and over a fifth in every twelfth frame.
    expect(worst).toBeLessThan(0.2);
  }, 120_000);
});
