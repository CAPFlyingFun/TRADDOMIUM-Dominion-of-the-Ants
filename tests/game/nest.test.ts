import { beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newBody, STILL } from '../../src/game/ants/body';
import { ANT_KIND_IDS, bodyLength, type AntKindId } from '../../src/game/ants/kinds';
import { stepAnt } from '../../src/game/ants/motion';
import { MARCH, RUSH } from '../../src/game/ants/paces';
import { newHit } from '../../src/game/ground/surface';
import { FAR, Hollow } from '../../src/game/nest/hollow';
import { birthPlace, DESIGNS, planNest, queenPlace, roomOf, wakePlace } from '../../src/game/nest/plan';
import { birthSpot, CLEARED, HOME, HOME_FACES, HOME_SEED, wakeSpot } from '../../src/game/nest/site';
import { Lookout } from '../../src/game/nest/lookout';
import { furnish } from '../../src/game/nest/rooms';
import { skinOf } from '../../src/game/nest/skin';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { cross, dot, normalize, tangent, v3, type Vec3 } from '../../src/game/vec';
import { testIsland } from './groundIsland';
import { lengthOf, nestPlace, wayThrough } from './nestPlace';

const KINDS = [1, 2, 3], SEEDS = Array.from({ length: 25 }, (_, i) => i * 7 + 1);
beforeAll(() => { testIsland(); }, 60_000);

describe('the plan of a nest', () => {
  it('is the same for the same seed, and never twice alike for another', () => {
    for (const d of KINDS) {
      expect(planNest(d, 5, 0.3)).toEqual(planNest(d, 5, 0.3));
      expect(planNest(d, 5, 0.3)).not.toEqual(planNest(d, 6, 0.3));
    }
    expect(DESIGNS).toHaveLength(3);
  });

  it('has a food store, a nursery and a queen, and a way from every mouth to each of them that is no march of a minute', () => {
    for (const d of KINDS) {
      for (const seed of SEEDS) {
        const plan = planNest(d, seed, HOME_FACES);
        for (const name of ['food', 'nursery', 'queen'] as const) {
          for (const mouth of plan.mouths) {
            const way = wayThrough(plan, mouth.at, roomOf(plan, name).at);
            expect(way.length, `${d}/${seed}: from the mouth to ${name}`).toBeGreaterThan(3);
            expect(lengthOf(way)).toBeLessThan(170);
          }
        }
      }
    }
  });

  it('has a basin for water in the store, level on the side she comes from and out of the way', () => {
    const n = v3();
    for (const d of KINDS) for (const seed of SEEDS) {
      const plan = planNest(d, seed, HOME_FACES), pool = plan.pool!, room = roomOf(plan, 'food'), hollow = new Hollow(plan), what = `${d}/${seed}`;
      const floor = (x: number, z: number): number => {
        let y = room.at.y;
        for (let i = 0; i < 80; i += 1) y += hollow.distance(x, y, z, n) * 0.9;
        return y - pool.at.y;
      };
      const x = room.at.x - pool.at.x, z = room.at.z - pool.at.z, turn = Math.atan2(z, x), at = (a: number, r: number): number => floor(pool.at.x + Math.cos(a) * r, pool.at.z + Math.sin(a) * r);
      expect(at(turn, 0), what).toBeCloseTo(-pool.deep, 1);
      for (const aside of [-0.7, 0, 0.7]) for (const past of [0.2, 0.35]) expect(Math.abs(at(turn + aside, pool.wide + past)), what).toBeLessThan(0.12);
      for (const { points } of plan.tunnels) for (const p of points) if (Math.abs(p.y - room.at.y) < 4) expect(Math.hypot(p.x - pool.at.x, p.z - pool.at.z), what).toBeGreaterThan(pool.wide + 0.9);
    }
  });

  it('keeps soil between its rooms, and between them and the open, wherever they fall', () => {
    for (const d of KINDS) {
      for (const seed of SEEDS) {
        const { rooms } = planNest(d, seed, HOME_FACES);
        rooms.forEach((a, i) => {
          // The slope takes a tenth of how far out a room lies, and bumps a centimetre.
          const out = Math.hypot(a.at.x, a.at.z) + a.wide;
          expect(a.at.y + a.high, `${d}/${seed}: ${a.name}`).toBeLessThan(-0.1 * out - 1);
          expect(out).toBeLessThan(CLEARED - 5);
          rooms.slice(i + 1).forEach((b) => {
            const flat = Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z) - a.wide - b.wide, high = Math.abs(a.at.y - b.at.y) - a.high - b.high;
            expect(Math.max(flat, high), `${d}/${seed}: ${a.name} and ${b.name}`).toBeGreaterThan(1.5);
          });
        });
      }
    }
  });
});

describe('the hollow', () => {
  it('tells how far the wall is and which way, everywhere the same way', () => {
    const n = v3(), m = v3(), e = 1e-4;
    for (const d of KINDS) {
      const hollow = new Hollow(planNest(d, HOME_SEED, HOME_FACES)), { low, high } = hollow;
      let inside = 0, worst = 0, steepest = 0;
      for (let i = 0; i < 6000; i += 1) {
        const t = (k: number): number => ((i + 0.5) * k) % 1, x = low.x + (high.x - low.x) * t(0.7548776662), y = low.y + (high.y - low.y) * t(0.5698402909), z = low.z + (high.z - low.z) * t(0.3819660113);
        const here = hollow.distance(x, y, z, n);
        expect(Math.hypot(n.x, n.y, n.z)).toBeCloseTo(1, 6);
        if (here < 0) inside += 1;
        if (Math.abs(here) > 0.8) continue;
        const g = v3((hollow.distance(x + e, y, z, m) - here) / e, (hollow.distance(x, y + e, z, m) - here) / e, (hollow.distance(x, y, z + e, m) - here) / e), steep = Math.hypot(g.x, g.y, g.z);
        steepest = Math.max(steepest, steep);
        worst = Math.max(worst, 1 - dot(normalize(g), n));
      }
      expect(inside).toBeGreaterThan(100);
      expect(worst).toBeLessThan(0.25);
      // No answer promises more room than there is by much, or she would step through a wall.
      expect(steepest).toBeLessThan(1.5);
    }
  });

  it('is nowhere else', () => {
    const hollow = new Hollow(planNest(1, 1, 0)), n = v3();
    expect(hollow.distance(200, 0, 0, n)).toBe(FAR);
    expect(hollow.distance(1e6, -1e6, 3, n)).toBe(FAR);
  });
});

/** Walk her along a way with the camera behind her, turned toward where she is going as a thumb would. */
function walkAlong(kind: AntKindId, design: number, back: boolean, pace: typeof MARCH, dt: number, from: typeof birthPlace): { readonly seconds: number; readonly arrived: boolean; readonly gap: number; readonly fell: number } {
  const { nest, surface } = nestPlace(design), { plan } = nest, L = bodyLength(kind, DEFAULT_SETTINGS), hit = newHit();
  const { at, out } = plan.mouths[0], outside = v3(at.x + out.x * 9, 0, at.z + out.z * 9), birth = from(plan, 0);
  const inner = wayThrough(plan, v3(birth.x, birth.floor + 1, birth.z), at), way: Vec3[] = back ? [outside, ...inner.reverse()] : [...inner, outside];
  const first = way[0], start = world(nest.at.wx + first.x, nest.at.wz + first.z);
  const body = newBody(kind, start, surface.groundAt(start, back ? undefined : nest.base + birth.floor + 1));
  let next = 1, seconds = 0, gap = 0, fell = 0;
  const ahead = v3(), right = v3();
  for (; seconds < 60; seconds += dt) {
    const x = body.at.wx - nest.at.wx, y = body.height - nest.base, z = body.at.wz - nest.at.wz;
    // How far to go along what she is on. The points of a way lie in the middle of the tunnel, over her head.
    const last = way.length - 1, off = v3(), far = (i: number): number => {
      if (i === last) return Math.hypot(way[i].x - x, way[i].z - z);
      const flat = tangent(off, v3(way[i].x - x, way[i].y - y, way[i].z - z), body.up);
      return Math.max(Math.hypot(flat.x, flat.y, flat.z), Math.hypot(way[i].x - x, way[i].y - y, way[i].z - z) - 3);
    };
    while (next < last && far(next) < 1.6) next += 1;
    if (next === last && far(last) < 1.5) return { seconds, arrived: true, gap, fell };
    const to = way[next], up = body.up;
    normalize(tangent(ahead, v3(to.x - x, (next === last ? y : to.y) - y, to.z - z), up), body.forward);
    cross(right, ahead, up);
    stepAnt(body, { ...STILL, moveX: 0, moveY: 1, look: ahead, right: normalize(right), pace }, surface, DEFAULT_SETTINGS, dt);
    if (body.mode !== 'surface') fell += 1;
    else gap = Math.max(gap, Math.abs(surface.nearest(body.at, body.height, hit).distance) / L);
  }
  return { seconds, arrived: false, gap, fell };
}

describe('crawling in and out', () => {
  for (const design of KINDS) {
    for (const kind of ANT_KIND_IDS) {
      it(`${DESIGNS[design - 1]}: a ${kind} gets from the queen and from the nursery out into the open and back again, on her feet all the way`, () => {
        for (const [pace, dt] of [[MARCH, 1 / 60], [RUSH, 1 / 20]] as const) {
          for (const back of [false, true]) {
            for (const from of [birthPlace, wakePlace]) {
              const went = walkAlong(kind, design, back, pace, dt, from), what = `${from.name}, ${back ? 'in' : 'out'} at pace ${pace}, ${Math.round(1 / dt)} frames`;
              expect(went.arrived, `${what}: arrived after ${went.seconds.toFixed(0)} s`).toBe(true);
              expect(went.fell, what).toBe(0);
              expect(went.gap, what).toBeLessThan(0.08);
            }
          }
        }
      }, 60_000);
    }
  }
});

describe('the nest in its place', () => {
  it('has its mouths open to the sky and soil everywhere else over it', () => {
    for (const design of KINDS) {
      const { nest, heightAt, surface } = nestPlace(design), hit = newHit();
      for (const { at } of nest.plan.mouths) {
        const wx = nest.at.wx + at.x, wz = nest.at.wz + at.z, ground = heightAt(wx, wz);
        expect(surface.nearest(world(wx, wz), ground - 0.7, hit).distance, 'open').toBeGreaterThan(0.5);
        expect(surface.groundAt(world(wx, wz), ground + 3)).toBeLessThan(ground - 1);
      }
      let open = 0, thin = Infinity;
      for (let x = -40; x <= 40; x += 1) {
        for (let z = -40; z <= 40; z += 1) {
          const wx = nest.at.wx + x, wz = nest.at.wz + z, ground = heightAt(wx, wz), near = Math.min(...nest.plan.mouths.map((m) => Math.hypot(m.at.x - x, m.at.z - z)));
          const d = nest.outside(wx, ground, wz);
          if (d < 0) open += 1;
          if (near > 7) thin = Math.min(thin, d);
        }
      }
      expect(open).toBeLessThan(45 * nest.plan.mouths.length);
      expect(thin, 'soil over the hollow away from its mouths').toBeGreaterThan(1.2);
    }
  });

  it('turns away within a few steps: from outside nobody looks into a room, and in the rooms nobody sees the sky', () => {
    for (const design of KINDS) {
      for (const seed of [HOME_SEED, 8, 29]) {
        const { nest } = nestPlace(design, seed), { plan, hollow } = nest, n = v3(), u = v3(), v = v3();
        for (const { at, out, radius } of plan.mouths) {
          normalize(tangent(u, v3(0, 1, 0), out));
          cross(v, out, u);
          let deepest = 0;
          for (let i = 0; i < 1600; i += 1) {
            const r = radius * Math.sqrt((i % 40) / 40), a = i * 2.4, lean = 0.75 * Math.sqrt(Math.floor(i / 40) / 40), b = i * 1.7;
            const cu = Math.cos(b) * Math.sin(lean), cv = Math.sin(b) * Math.sin(lean), c = -Math.cos(lean);
            const ray = v3(out.x * c + u.x * cu + v.x * cv, out.y * c + u.y * cu + v.y * cv, out.z * c + u.z * cu + v.z * cv);
            const from = v3(at.x + (u.x * Math.cos(a) + v.x * Math.sin(a)) * r, at.y + (u.y * Math.cos(a) + v.y * Math.sin(a)) * r, at.z + (u.z * Math.cos(a) + v.z * Math.sin(a)) * r);
            let t = 0;
            while (t < 80) {
              const room = -hollow.distance(from.x + ray.x * t, from.y + ray.y * t, from.z + ray.z * t, n);
              if (room < 0.02) break;
              t += room * 0.8;
            }
            const end = v3(from.x + ray.x * t, from.y + ray.y * t, from.z + ray.z * t);
            if (t > 1) deepest = Math.max(deepest, t);
            for (const room of plan.rooms) expect(Math.hypot((end.x - room.at.x) / room.wide, (end.y - room.at.y) / room.high, (end.z - room.at.z) / room.wide), `${design}/${seed}: into the ${room.name}`).toBeGreaterThan(1);
          }
          expect(deepest, `${design}/${seed}`).toBeLessThan(30);
        }
      }
    }
  });

  it('is where a life begins and goes on: on the floor before the queen and in the nursery, and nobody on top of anybody', () => {
    for (const design of KINDS) for (const [place, spot] of [[birthPlace, birthSpot], [wakePlace, wakeSpot]] as const) {
      const { nest, surface } = nestPlace(design), { floor } = place(nest.plan, 0), hit = newHit();
      const spots = Array.from({ length: 16 }, (_, i) => spot(i, design)), queen = queenPlace(nest.plan);
      spots.forEach((s, i) => {
        const height = surface.groundAt(s, nest.base + floor + 1);
        expect(Math.abs(height - nest.base - floor)).toBeLessThan(0.7);
        expect(Math.abs(surface.nearest(s, height, hit).distance)).toBeLessThan(0.02);
        expect(hit.normal.y).toBeGreaterThan(0.7);
        for (const t of spots.slice(0, i)) expect(Math.hypot(s.wx - t.wx, s.wz - t.wz)).toBeGreaterThan(0.95);
        const far = Math.hypot(s.wx - nest.at.wx - queen.x, s.wz - nest.at.wz - queen.z);
        if (place !== birthPlace) return void expect(far, 'not in her room').toBeGreaterThan(10);
        // Clear of her, and with her in plain sight: nothing of the nest is between them.
        expect(far).toBeGreaterThan(1.4);
        expect(far, 'in her room, as World tells it').toBeLessThan(6);
        for (let d = 0; d < far - 0.6; d += 0.1) {
          const k = d / far;
          expect(nest.outside(s.wx + (nest.at.wx + queen.x - s.wx) * k, height + 0.5, s.wz + (nest.at.wz + queen.z - s.wz) * k)).toBeLessThan(0);
        }
      });
    }
    expect(HOME.wx).toBeGreaterThan(0);
  });
});

describe('the walls as they are drawn', () => {
  it('lie where she walks, all in one piece, facing into the hollow, and are few enough for a phone', () => {
    for (const design of KINDS) {
      const { nest, heightAt, surface } = nestPlace(design), began = performance.now();
      const skin = skinOf(nest.hollow, (x, z) => heightAt(nest.at.wx + x, nest.at.wz + z) - nest.base), took = performance.now() - began;
      const { position: p, normal, open, lumps } = skin, hit = newHit(), edges = new Map<string, number>();
      let triangles = 0, worst = 0, backward = 0;
      for (const { index, middle, radius } of lumps) {
        triangles += index.length / 3;
        for (let i = 0; i < index.length; i += 3) {
          const [a, b, c] = [index[i], index[i + 1], index[i + 2]], at = (k: number): Vec3 => v3(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]), A = at(a), B = at(b), C = at(c);
          const face = cross(v3(), v3(B.x - A.x, B.y - A.y, B.z - A.z), v3(C.x - A.x, C.y - A.y, C.z - A.z));
          if (face.x * normal[a * 3] + face.y * normal[a * 3 + 1] + face.z * normal[a * 3 + 2] < -1e-6) backward += 1;
          expect(Math.hypot(A.x - middle.x, A.y - middle.y, A.z - middle.z)).toBeLessThan(radius + 1e-3);
          for (const [q, r] of [[a, b], [b, c], [c, a]]) edges.set(`${Math.min(q, r)},${Math.max(q, r)}`, (edges.get(`${Math.min(q, r)},${Math.max(q, r)}`) ?? 0) + 1);
        }
        for (let i = 0; i < index.length; i += 17) {
          const k = index[i];
          if (nest.outside(nest.at.wx + p[k * 3], nest.base + p[k * 3 + 1], nest.at.wz + p[k * 3 + 2]) > 0.4) continue;
          worst = Math.max(worst, Math.abs(surface.nearest(world(nest.at.wx + p[k * 3], nest.at.wz + p[k * 3 + 2]), nest.base + p[k * 3 + 1], hit).distance));
        }
      }
      expect(worst, 'cm between what is drawn and what she walks on').toBeLessThan(0.12);
      expect(backward / triangles).toBeLessThan(0.002);
      // Every edge has two sides, but for the rims under the ground round the mouths.
      const loose = [...edges].filter(([, n]) => n % 2 === 1).map(([k]) => k.split(',').map(Number));
      for (const [k] of loose) expect(Math.min(...nest.plan.mouths.map((m) => Math.hypot(m.at.x - p[k * 3], m.at.y - p[k * 3 + 1], m.at.z - p[k * 3 + 2]))), 'a hole away from the mouths').toBeLessThan(8);
      expect(Math.min(...open)).toBeGreaterThan(0.2);
      expect(triangles).toBeLessThan(42_000);
      console.log(DESIGNS[design - 1], Math.round(triangles), 'triangles', lumps.length, 'lumps', Math.round(took), 'ms', p.length / 3, 'corners', loose.length, 'loose');
    }
  });
});

describe('the warning on the way out', () => {
  it('comes once as she nears the mouth, only when somebody is close outside, and again when more come', () => {
    const plan = planNest(1, HOME_SEED, HOME_FACES), { at, out } = plan.mouths[0], look = new Lookout();
    const inside = (cm: number): Vec3 => v3(at.x - out.x * cm, at.y - out.y * cm, at.z - out.z * cm), friend = v3(at.x + 40, 0, at.z), far = v3(at.x + 400, 0, at.z);
    expect(look.update(plan, inside(30), [friend])).toBe('');
    expect(look.update(plan, inside(9), [far])).toBe('');
    expect(look.update(plan, inside(8), [far, friend])).toBe('Somebody is close outside');
    expect(look.update(plan, inside(7), [far, friend])).toBe('');
    expect(look.update(plan, inside(7), [friend, friend, friend])).toBe('3 players are close outside');
    // Going out and coming in again is no news. Going down and coming up is.
    expect(look.update(plan, null, [])).toBe('');
    expect(look.update(plan, inside(5), [friend])).toBe('');
    expect(look.update(plan, inside(25), [friend])).toBe('');
    expect(look.update(plan, inside(6), [friend])).toBe('Somebody is close outside');
  });
});

describe('what is in the rooms', () => {
  it('leaves every way through clear, lies on the floor, and is the same on every phone', () => {
    for (const design of KINDS) {
      const { nest, surface } = nestPlace(design), rooms = furnish(nest, surface, 0.95), again = furnish(nestPlace(design).nest, surface, 0.95), hit = newHit();
      expect(rooms.larvae).toEqual(again.larvae);
      expect(rooms.larvae.length).toBeGreaterThan(14);
      expect(rooms.seeds.length).toBeGreaterThan(30);
      expect(rooms.eggs.length).toBeGreaterThan(60);
      for (const l of [rooms.queen, ...rooms.larvae]) {
        expect(Math.abs(surface.nearest(l.at, l.height, hit).distance)).toBeLessThan(0.02);
        expect(l.up.y).toBeGreaterThan(0.5);
      }
      for (const l of [...rooms.larvae, ...rooms.seeds]) {
        for (const p of nest.plan.tunnels.flatMap((t) => t.points)) {
          const off = Math.hypot(p.x + nest.at.wx - l.at.wx, p.z + nest.at.wz - l.at.wz);
          if (Math.abs(p.y + nest.base - l.height) < 3) expect(off).toBeGreaterThan(1);
        }
      }
    }
  });
});
