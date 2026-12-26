/** The tutorial anthill as a place: a nest that nobody finds, with everything in it that there is to learn on, within reach of the smallest of them. */
import { beforeAll, describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { newBody, STILL } from '../../src/game/ants/body';
import { ANT_KIND_IDS, bodyLength, type AntKindId } from '../../src/game/ants/kinds';
import { stepAnt } from '../../src/game/ants/motion';
import { MARCH, RUSH } from '../../src/game/ants/paces';
import { mostFor } from '../../src/game/carry/weight';
import { folkOf } from '../../src/game/colony/contract';
import { placeOf, SPRING } from '../../src/game/forage/foods';
import { GroundDetail } from '../../src/game/ground/GroundDetail';
import { GroundLook } from '../../src/game/ground/look';
import { CombinedSurface, newHit, type Solid, type SolidSource } from '../../src/game/ground/surface';
import { NESTS, nestAround, nestNear, nestsIn, SCHOOL_BASE, siteAt, siteOf } from '../../src/game/nest/catalog';
import { dig, type Dug } from '../../src/game/nest/dig';
import { DESIGNS, planNest, roomOf, SCHOOL_DESIGN, type RoomName } from '../../src/game/nest/plan';
import { birthSpot, cleared, homeOf, moundAt, SCHOOL_SITE, wakeSpot } from '../../src/game/nest/site';
import { isOnTop } from '../../src/game/quest/quests';
import { SCHOOL } from '../../src/game/school/contract';
import { huskSpot, isInSchool, looseSeeds, roomIn, rootFoot, schoolNest, schoolPlan, soilTop } from '../../src/game/school/place';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { BEACONS } from '../../src/game/travel/beacons';
import { cross, normalize, tangent, v3, type Vec3 } from '../../src/game/vec';
import { REGIONS } from '../../src/game/world/regions';
import { testIsland, type TestIsland } from './groundIsland';
import { wayThrough } from './nestPlace';

const ROOMS: readonly RoomName[] = ['queen', 'food', 'spring', 'seeds', 'climb', 'practice', 'nursery'];
const { at: SITE } = SCHOOL_SITE, on = (p: { x: number; z: number }): WorldPoint => world(SITE.wx + p.x, SITE.wz + p.z);

let island: TestIsland, dug: Dug, surface: CombinedSurface;
beforeAll(() => {
  island = testIsland();
  const work = dig(SCHOOL_SITE, SCHOOL_DESIGN, { baseHeight: island.baseHeight, heightAt: island.baseHeight }, bodyLength('queen', DEFAULT_SETTINGS));
  for (let step = work.next(); ; step = work.next()) if (step.done === true) { dug = step.value; break; }
  const near: Solid[] = [], solids: SolidSource = { solidsNear: ({ wx, wz }, h, r) => { near.length = 0; dug.rooms.solids.touching(wx - r, h - r, wz - r, wx + r, h + r, wz + r, near); return near; } };
  surface = new CombinedSurface({ heightAt: island.baseHeight, nest: dug.nest }, solids);
}, 60_000);

describe('nobody finds it', () => {
  it('has a name, and is in no list of nests, no region and nowhere on the way to another', () => {
    expect([siteOf(SCHOOL)?.name, siteAt(SITE)?.name]).toEqual([SCHOOL, SCHOOL]);
    expect(NESTS.some((n) => n.name === SCHOOL)).toBe(false);
    expect(REGIONS.flatMap((r) => nestsIn(r.id)).some((n) => n.name === SCHOOL)).toBe(false);
    // Right over it there is no nest at all.
    expect(nestNear(SITE, 900)).toBeNull();
    expect(nestAround(SITE.wx, SITE.wz, 900)).toBeNull();
    expect(nestNear(SITE, Infinity)?.name).not.toBe(SCHOOL);
    // Nobody lives there: whoever says so has the first home.
    expect(homeOf(SCHOOL).name).toBe('n:0');
  });

  it('is closed: no way out, no mound, nothing cleared away, and far from every nest and beacon', () => {
    const plan = schoolPlan(), { mouths, mound } = schoolNest().plan;
    expect([mouths, mound.height]).toEqual([[], 0]);
    for (const [x, z] of [[0, 0], [10, -5], [25, 12]]) expect([moundAt(SITE.wx + x, SITE.wz + z), cleared(SITE.wx + x, SITE.wz + z)]).toEqual([0, false]);
    for (const { name, at } of [...NESTS, ...BEACONS]) expect(Math.hypot(at.wx - SITE.wx, at.wz - SITE.wz), name).toBeGreaterThan(900);
    expect(plan.root.points.length).toBeGreaterThan(10);
  });

  it('lies where the ground is as high as is written down, and nothing that grows there comes down to it', () => {
    expect(island.baseHeight(SITE)).toBeCloseTo(SCHOOL_BASE, 6);
    const detail = new GroundDetail({ baseHeight: island.baseHeight, habitatAt: island.habitatAt, look: new GroundLook() });
    for (const name of ROOMS) {
      const { at, height, wide } = roomIn(name);
      expect(detail.still.solidsNear(at, height + 1, wide + 1), name).toHaveLength(0);
    }
    const plan = schoolNest().plan;
    for (const r of plan.rooms) expect(r.at.y + r.high).toBeLessThan(-14);
    for (const t of plan.tunnels) t.points.forEach((p, i) => expect(p.y + t.radii[i]).toBeLessThan(-14));
  });

  it('is told from the ground over it by how deep somebody is', () => {
    const { at, height } = roomIn('food');
    expect([isInSchool(at, height), isInSchool(at, SCHOOL_BASE), isInSchool(world(at.wx + 200, at.wz), height)]).toEqual([true, false, false]);
  });
});

describe('its rooms', () => {
  it('are as wide and its tunnels as any other nest’s, with soil between them', () => {
    const { rooms, tunnels } = schoolNest().plan, others = DESIGNS.flatMap((_, i) => planNest(i + 1, 5, 0.3));
    expect(rooms.map((r) => r.name).sort()).toEqual([...ROOMS].sort());
    const least = (of: readonly { readonly radii: readonly number[] }[]): number => Math.min(...of.flatMap((t) => t.radii));
    expect(least(tunnels)).toBeGreaterThanOrEqual(least(others.flatMap((p) => p.tunnels)));
    for (const name of ['queen', 'food', 'nursery'] as const) for (const p of others) expect(roomOf(schoolNest().plan, name).wide, name).toBeGreaterThanOrEqual(roomOf(p, name).wide);
    rooms.forEach((a, i) => rooms.slice(i + 1).forEach((b) => expect(Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z) - a.wide - b.wide, `${a.name} and ${b.name}`).toBeGreaterThan(1)));
  });

  it('hold several new ants at once, each on the floor before the queen and none in another', () => {
    const spots = Array.from({ length: 8 }, (_, i) => birthSpot(i, 1, SCHOOL_SITE));
    spots.forEach((a, i) => {
      expect(Math.hypot(a.wx - roomIn('queen').at.wx, a.wz - roomIn('queen').at.wz)).toBeLessThan(roomIn('queen').wide);
      spots.slice(i + 1).forEach((b) => expect(Math.hypot(a.wx - b.wx, a.wz - b.wz)).toBeGreaterThan(0.5));
    });
    expect(Math.hypot(wakeSpot(0, 1, SCHOOL_SITE).wx - roomIn('nursery').at.wx, wakeSpot(0, 1, SCHOOL_SITE).wz - roomIn('nursery').at.wz)).toBeLessThan(roomIn('nursery').wide);
  });

  it('have a store and a spring with something to eat and drink in them, and grown ants who never go anywhere else', () => {
    const near = (name: string, room: RoomName): number => { const p = placeOf(name, 1)!, r = roomIn(room); return Math.hypot(p.wx - r.at.wx, p.wz - r.at.wz) - r.wide; };
    expect(near(SCHOOL, 'food')).toBeLessThan(0);
    expect(near(SPRING, 'spring')).toBeLessThan(0);
    expect([dug.rooms.honey.length > 3, dug.school!.water.length > 2, dug.school!.lamps.length > ROOMS.length]).toEqual([true, true, true]);
    const { kinds, may } = folkOf(SCHOOL);
    expect(kinds.length).toBe(4);
    for (const out of ['explores', 'seed', 'sweet', 'dew', 'meat', 'patrols', 'escorts'] as const) expect(may.has(out), out).toBe(false);
  });
});

/** Steered from place to place as a thumb would, and how that went. `to`: from the middle of the nest. */
function goes(kind: AntKindId, growth: number, way: readonly Vec3[], pace: typeof MARCH, near = 1.6): { readonly arrived: boolean; readonly seconds: number; readonly body: ReturnType<typeof newBody> } {
  const { nest } = dug, [first] = way, start = on(first), body = newBody(kind, start, surface.groundAt(start, nest.base + first.y)), ahead = v3(), right = v3(), off = v3();
  body.growth = growth;
  let next = 1, seconds = 0;
  for (; seconds < 60; seconds += 1 / 60) {
    const x = body.at.wx - SITE.wx, y = body.height - nest.base, z = body.at.wz - SITE.wz, d = (i: number): number => {
      const flat = tangent(off, v3(way[i].x - x, way[i].y - y, way[i].z - z), body.up);
      return Math.max(Math.hypot(flat.x, flat.y, flat.z), Math.hypot(way[i].x - x, way[i].y - y, way[i].z - z) - 3);
    };
    while (next < way.length - 1 && d(next) < near) next += 1;
    if (next === way.length - 1 && d(next) < near) return { arrived: true, seconds, body };
    const to = way[next];
    normalize(tangent(ahead, v3(to.x - x, to.y - y, to.z - z), body.up), body.forward);
    stepAnt(body, { ...STILL, moveX: 0, moveY: 1, look: ahead, right: normalize(cross(right, ahead, body.up)), pace }, surface, DEFAULT_SETTINGS, 1 / 60);
  }
  return { arrived: false, seconds, body };
}

describe('getting about in it', () => {
  const middle = (name: RoomName): Vec3 => { const { at, floor } = roomOf(dug.nest.plan, name); return v3(at.x, floor + 1, at.z); };

  it('is a walk from each lesson to the next, for every kind, as a hatchling and grown', () => {
    // Not through the middle of the high chamber: there stands the root.
    const beside = (name: RoomName): Vec3 => { const p = middle(name); return name === 'climb' ? v3(p.x - 2.5, p.y, p.z - 1) : p; };
    const lessons: readonly RoomName[] = ['queen', 'food', 'spring', 'seeds', 'food', 'climb', 'practice', 'nursery', 'queen'];
    for (const kind of ANT_KIND_IDS) for (const [growth, pace] of [[0, MARCH], [1, RUSH]] as const) for (let i = 1; i < lessons.length; i += 1) {
      const from = beside(lessons[i - 1]), to = beside(lessons[i]), { arrived, seconds } = goes(kind, growth, [from, ...wayThrough(dug.nest.plan, from, to), to], pace, 2.2);
      expect(arrived, `${kind} ${growth}: ${lessons[i - 1]} to ${lessons[i]}`).toBe(true);
      expect(seconds).toBeLessThan(25);
    }
  }, 120_000);

  it('leads up the root: whoever walks straight at it from the seeds gets to the top, on her feet', () => {
    const { top } = schoolPlan(), foot = rootFoot(), f = v3(foot.at.wx - SITE.wx, foot.height - dug.nest.base, foot.at.wz - SITE.wz), from = v3(f.x - 3.4, f.y + 1, f.z - 1.6), landmark = SCHOOL_SITE.landmark!;
    for (const kind of ANT_KIND_IDS) for (const growth of [0, 0.15]) {
      const { arrived, seconds, body } = goes(kind, growth, [from, f, top], MARCH, 0.75);
      expect(arrived, kind).toBe(true);
      expect(seconds).toBeLessThan(6);
      expect(isOnTop(landmark, body.at, body.height), kind).toBe(true);
      expect(body.mode).toBe('surface');
    }
  });

  it('and with a hop onto the raised soil', () => {
    const top = soilTop(), hit = newHit(), t = v3(top.at.wx - SITE.wx, 0, top.at.wz - SITE.wz);
    for (const kind of ANT_KIND_IDS) {
      const start = world(top.at.wx - top.wide - 0.9, top.at.wz), body = newBody(kind, start, surface.groundAt(start, dug.nest.base + roomOf(dug.nest.plan, 'climb').at.y));
      body.growth = 0;
      expect(top.height - body.height, 'it is a step').toBeGreaterThan(0.15);
      let flew = false, landed = false;
      for (let f = 0; f < 240 && !landed; f += 1) {
        const x = t.x - (body.at.wx - SITE.wx), z = t.z - (body.at.wz - SITE.wz), l = Math.hypot(x, z) || 1, look = { x: x / l, y: 0, z: z / l };
        stepAnt(body, { ...STILL, moveX: 0, moveY: 1, look, right: { x: -look.z, y: 0, z: look.x }, pace: MARCH, jump: f > 8 && !flew }, surface, DEFAULT_SETTINGS, 1 / 60);
        flew ||= body.mode === 'air';
        landed = flew && body.mode === 'surface';
      }
      expect([flew, landed], kind).toEqual([true, true]);
      expect(Math.hypot(body.at.wx - top.at.wx, body.at.wz - top.at.wz), kind).toBeLessThan(top.wide);
      expect(surface.nearest(body.at, body.height, hit).distance).toBeLessThan(0.1);
    }
  });

  it('brings her jaws to a husk, however small she is', () => {
    const [husk] = dug.school!.husks, room = roomOf(dug.nest.plan, 'practice'), spot = huskSpot(), from = v3(room.at.x, room.floor + 1, room.at.z), to = v3(husk.at.x, room.floor + 0.1, husk.at.z);
    expect(Math.hypot(spot.at.wx - SITE.wx - husk.at.x, spot.at.wz - SITE.wz - husk.at.z)).toBeLessThan(0.01);
    for (const kind of ANT_KIND_IDS) {
      const { arrived } = goes(kind, 0, [from, to], MARCH, 0.45 + bodyLength({ kind, growth: 0 }, DEFAULT_SETTINGS));
      expect(arrived, kind).toBe(true);
    }
  });
});

describe('the loose seeds', () => {
  it('are real ones from the grass overhead that every hatchling can lift, and lie on the floor of their room, apart from each other', () => {
    const { lying } = new GroundDetail({ baseHeight: island.baseHeight, habitatAt: island.habitatAt, look: new GroundLook() }), seeds = looseSeeds(), room = roomIn('seeds');
    expect(seeds.length).toBeGreaterThanOrEqual(12);
    expect(new Set(seeds.map((s) => s.name)).size).toBe(seeds.length);
    const least = Math.min(...ANT_KIND_IDS.map((kind) => mostFor({ kind, growth: 0 }, DEFAULT_SETTINGS)));
    seeds.forEach(({ name, at: [x, y, z] }, i) => {
      const load = lying.load(name);
      // Whoever lays the ground out anew (`LAY`) has to pick others for `data/school.json`.
      expect(load?.look, name).toBe(3);
      expect(load!.mg, name).toBeLessThan(least);
      expect(Math.hypot(x / 512 - room.at.wx, z / 512 - room.at.wz)).toBeLessThan(room.wide - 0.4);
      expect(Math.abs(y / 512 - surface.groundAt(world(x / 512, z / 512), dug.nest.base + roomOf(dug.nest.plan, 'seeds').at.y))).toBeLessThan(0.5);
      for (const other of seeds.slice(i + 1)) expect(Math.hypot(x - other.at[0], z - other.at[2]) / 512).toBeGreaterThan(0.7);
    });
  });
});
