/** The living colony: twelve nestmates on the real ground, over minutes of their lives. */
import { describe, expect, it } from 'vitest';
import type { AntBody } from '../../src/game/ants/body';
import { newBody } from '../../src/game/ants/body';
import { sprintSpeedOf } from '../../src/game/ants/kinds';
import { COLONY_NUMBERS } from '../../src/game/colony/mind';
import { guardPosts, isClear, patrolTo, restPlaces, wanderTo } from '../../src/game/colony/places';
import { Route, Trodden } from '../../src/game/colony/route';
import { Walker, type Grounds } from '../../src/game/colony/Walker';
import type { Hunt } from '../../src/game/fight/contract';
import type { Load } from '../../src/game/ground/load';
import { newHit, type Solid } from '../../src/game/ground/surface';
import type { Vec3 } from '../../src/game/vec';
import { squareMiddle, addressOf } from '../../src/game/ground/thingName';
import type { Harvest, Remains } from '../../src/game/harvest/contract';
import { planNest } from '../../src/game/nest/plan';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { from, gapOf, heightAt, holds, laid, Life, nest, offHome, path, site, surface, v3 } from './colonyRig';

const plan = nest.plan, floor = (name: string): { at: ReturnType<typeof offHome>; height: number } => {
  const r = plan.rooms.find((o) => o.name === name)!, at = offHome(r.at.x + 1.5, r.at.z);
  return { at, height: nest.floorUnder(at.wx, nest.base + r.at.y, at.wz, heightAt(at))! };
}, out = (dx: number, dz: number) => ({ at: offHome(dx, dz), height: heightAt(offHome(dx, dz)) });

const grounds = (others: () => readonly AntBody[] = () => []): Grounds => ({
  surface, path, settings: DEFAULT_SETTINGS, trodden: new Trodden(), holds, enough: () => false,
  near: (of) => others().filter((b) => b !== of.body && Math.hypot(b.at.wx - of.body.at.wx, b.at.wz - of.body.at.wz) < 2).map((body) => ({ body, length: 0.45 })),
});
/** Goes there, a frame at a time. Returns how long it took, s, or null: she gave up. */
function walk(w: Walker, to: Parameters<Walker['goes']>[0], close: boolean, each: () => void = () => undefined): number | null {
  const dt = close ? 1 / 60 : 0.2;
  let got: boolean | null = null, t = 0;
  w.comesNear(close);
  w.work = (function* () { got = yield* w.goes(to, 1); })();
  for (; got === null && t < 200; t += dt) {
    w.tick(dt);
    each();
  }
  return got === true ? t : null;
}

describe('getting about', () => {
  it('leads through the tunnels and over the ground, on her own feet and by the clock alike', () => {
    for (const close of [true, false]) for (const [a, b] of [[floor('queen'), out(80, 50)], [out(-70, 60), floor('food')], [floor('nursery'), floor('food')], [out(60, 0), out(20, 90)]] as const) {
      const w = new Walker('c:n:0:1', 1, 'worker', grounds());
      w.put(a.at, a.height);
      let gap = 0;
      const took = walk(w, b, close, () => { gap = Math.max(gap, gapOf(w.body)); });
      expect(took, `${close} ${a.at.wx} ${b.at.wx} ${w.tale.join()}`).not.toBeNull();
      expect(Math.hypot(w.body.at.wx - b.at.wx, w.body.at.wz - b.at.wz)).toBeLessThan(1.2);
      // On her feet all the way, but for a pull or two over something she had got under.
      if (close) expect(gap).toBeLessThan(0.75);
      expect(w.inNest).toBe(holds(b.at, b.height + 0.3));
    }
  });

  it('goes over the rim of the nest on it, without a gap, and nobody goes across the hole in the air', () => {
    // Joshua, 2026-12-27: they hung in the middle of the opening.
    const [m] = nest.plan.mouths, l = Math.hypot(m.out.x, m.out.z), ox = m.out.x / l, oz = m.out.z / l, food = floor('food'), away = out(m.at.x + ox * 25, m.at.z + oz * 25);
    for (const [a, b, inside] of [[food, away, true], [away, food, false]] as const) {
      const route = new Route(a, b, { from: inside, to: !inside }, true, path, new Trodden());
      let was: Vec3 | null = null;
      for (let i = 0; i < 400 && !route.isOver; i += 1) {
        const at = v3(), up = v3(), forward = v3();
        route.grow(() => false);
        route.move(0.5, at, up, forward);
        const near = Math.hypot(at.x - nest.at.wx - m.at.x, at.z - nest.at.wz - m.at.z) < 6;
        // Where the two pieces of it meet, out on the ground, there may be a step or two between them.
        if (was !== null && near) expect(Math.hypot(at.x - was.x, at.z - was.z)).toBeLessThan(2.2);
        if (near) expect(Math.abs(surface.nearest({ wx: at.x, wz: at.z } as never, at.y, newHit()).distance)).toBeLessThan(0.4);
        was = at;
      }
      expect(route.isOver).toBe(true);
    }
    // Straight across, as somebody goes who keeps beside a player.
    const w = new Walker('c:n:0:1', 1, 'worker', grounds()), side = { x: -oz, z: ox };
    w.comesNear(true);
    const from = out(m.at.x + side.x * 5, m.at.z + side.z * 5), to = out(m.at.x - side.x * 5, m.at.z - side.z * 5);
    w.put(from.at, from.height);
    let gap = 0;
    for (let i = 0; i < 600; i += 1) {
      w.work = (function* () { w.across(to, 1); yield; })();
      w.tick(1 / 60);
      gap = Math.max(gap, gapOf(w.body));
    }
    expect(gap).toBeLessThan(0.3);
  });

  it('leads round what lies there, and over it without going round and round on its edge', () => {
    // A worm across the way that is too long to go round, and she begins and ends on it (Joshua, 2026-12-27: they spun on the edge of the food).
    const piece = (i: number): Solid => {
      const a = offHome(100, -30 + i * 3), b = offHome(100, -27 + i * 3);
      return { shape: 'capsule', kind: 'plant', ax: a.wx, ay: heightAt(a) + 0.35, az: a.wz, bx: b.wx, by: heightAt(b) + 0.35, bz: b.wz, ra: 0.45, rb: 0.45 };
    };
    laid.push(...Array.from({ length: 20 }, (_, i) => piece(i)));
    try {
      for (const [n, from, to] of [[1, out(99.5, 0), out(70, 4)], [2, out(100, 6), out(70, 0)], [3, out(100.4, -6), out(74, -20)], [4, out(120, 2), out(80, 0)]] as const) {
        const w = new Walker(`c:n:0:${n}`, n, 'worker', grounds());
        w.put(from.at, from.height + (Math.abs(from.at.wx - offHome(100, 0).wx) < 0.45 ? 0.8 : 0));
        let turned = 0, most = 0, way: number | null = null, spot = w.body.at;
        const took = walk(w, to, true, () => {
          const { at, forward } = w.body, now = Math.atan2(forward.z, forward.x);
          if (way !== null) turned += Math.atan2(Math.sin(now - way), Math.cos(now - way));
          way = now;
          if (Math.hypot(at.wx - spot.wx, at.wz - spot.wz) > 1) {
            spot = at;
            turned = 0;
          }
          most = Math.max(most, Math.abs(turned));
        });
        expect(took, w.tale.join()).not.toBeNull();
        expect(took).toBeLessThan(45);
        // Never all the way round within a centimetre.
        expect(most, `${n}`).toBeLessThan(6);
      }
    } finally {
      laid.length = 0;
    }
  });

  it('takes as long out of sight as in it, near enough', () => {
    const go = (close: boolean): number => {
      const w = new Walker('c:n:0:2', 2, 'worker', grounds());
      w.put(floor('nursery').at, floor('nursery').height);
      return walk(w, out(90, 20), close)!;
    }, near = go(true), far = go(false);
    expect(far / near).toBeGreaterThan(0.6);
    expect(far / near).toBeLessThan(1.6);
  });

  it('uses a way again, there and back', () => {
    const g = grounds(), w = new Walker('c:n:0:3', 3, 'soldier', g), a = out(60, 20), b = out(110, 60);
    w.put(a.at, a.height);
    walk(w, b, true);
    expect(g.trodden.find(a.at, b.at)).not.toBeNull();
    expect(g.trodden.find(b.at, a.at)!.steps[0].at.x).toBeCloseTo(g.trodden.find(a.at, b.at)!.steps.at(-1)!.at.x);
    expect(g.trodden.find(a.at, out(200, 0).at)).toBeNull();
    const back = new Route(b, a, { from: false, to: false }, false, path, g.trodden);
    expect(back.isLine).toBe(false);
  });

  it('two who meet in a tunnel pass each other, and nobody walks through the player', () => {
    const all: AntBody[] = [], g = grounds(() => all), one = new Walker('c:n:0:1', 1, 'worker', g), two = new Walker('c:n:0:5', 5, 'worker', g), her = newBody('worker', site.at, 0);
    const a = floor('queen'), b = floor('nursery');
    one.put(a.at, a.height);
    two.put(b.at, b.height);
    all.push(one.body, two.body);
    for (const w of [one, two]) w.comesNear(true);
    const done = [false, false];
    one.work = (function* () { done[0] = yield* one.goes(b, 1); })();
    two.work = (function* () { done[1] = yield* two.goes(a, 1); })();
    let least = Infinity;
    for (let t = 0; t < 60 && !(done[0] && done[1]); t += 1 / 60) {
      one.tick(1 / 60);
      two.tick(1 / 60);
      least = Math.min(least, one.farFrom(two.body));
    }
    expect(done).toEqual([true, true]);
    expect(least).toBeGreaterThan(0.2);
    // She stands in the middle of a tunnel. They go round her.
    const way = path.ways.between(v3(a.at.wx - site.at.wx, a.height + 1 - nest.base, a.at.wz - site.at.wz), v3(b.at.wx - site.at.wx, b.height + 1 - nest.base, b.at.wz - site.at.wz)), mid = way[way.length >> 1], at = offHome(mid.x, mid.z);
    her.at = at;
    her.height = nest.floorUnder(at.wx, nest.base + mid.y, at.wz, heightAt(at))!;
    all.length = 0;
    all.push(one.body, her);
    one.put(a.at, a.height);
    least = Infinity;
    expect(walk(one, b, true, () => { least = Math.min(least, one.farFrom(her)); })).not.toBeNull();
    expect(least).toBeGreaterThan(0.2);
    expect(least).toBeLessThan(3);
  });
});

describe('where they stay', () => {
  it('is never in anybody’s way, in any design', () => {
    for (const design of [1, 2, 3]) for (const seed of [1, 41, 302]) {
      const p = planNest(design, seed, 0.4), all = guardPosts(p);
      expect(all.length).toBe(3 + p.mouths.length);
      expect(all.filter((o) => o.inside)).toHaveLength(3);
      for (let n = 1; n <= 12; n += 1) for (const piece of [0, 9, 77]) {
        const beds = restPlaces(p, seed, n, piece);
        expect(beds.length).toBeGreaterThan(3);
        for (const b of beds) expect(p.rooms.some((r) => Math.abs(r.floor - b.floor) < 1e-9 && isClear(p, r, b))).toBe(true);
      }
    }
  });

  it('and where they go is round the nest, near and far, never on its mound', () => {
    const { near, far, patrol } = COLONY_NUMBERS.ranges, away = (p: { wx: number; wz: number }): number => Math.hypot(p.wx - site.at.wx, p.wz - site.at.wz);
    const wander = Array.from({ length: 200 }, (_, i) => away(wanderTo(site, 1 + (i % 12), i >> 3, i % 6)));
    expect(Math.min(...wander)).toBeGreaterThanOrEqual(near);
    expect(Math.max(...wander)).toBeLessThanOrEqual(far + 1);
    expect(Math.max(...wander) - Math.min(...wander)).toBeGreaterThan(90);
    for (let i = 0; i < 50; i += 1) expect(away(patrolTo(site, 3, i, i % 7))).toBeGreaterThanOrEqual(patrol[0]);
  });
});

describe('ten minutes of their lives', () => {
  it('are twelve different ones: they look about, bring things home, guard, rest and get up again', async () => {
    const life = await new Life().begin(), { colony, link } = life, did = new Map<string, Set<string>>(), brought: string[] = [], quests = JSON.stringify(link.profile.quests);
    link.happenings.on('delivered', ({ who, thing }) => {
      expect(who).toMatch(/^c:n:0:/);
      brought.push(thing);
    });
    expect(colony.doings).toHaveLength(12);
    let few = Infinity, last = colony.doings.map((d) => d.at), jump = 0, lowest = Infinity, frame = 0, away = 0;
    const went = last.map(() => 0), speeds: number[] = [];
    await life.run(600, () => {
      if (frame % 30 === 0) for (const { pose } of colony.ants()) if (pose.speed > 0.1) speeds.push(pose.speed);
      const now = colony.doings;
      for (const d of now) did.set(d.name, (did.get(d.name) ?? new Set()).add(d.doing));
      if ((frame += 1) % 200 === 0) few = Math.min(few, new Set(now.map((d) => d.doing)).size);
      now.forEach((d, i) => {
        const far = from(d.at, last[i]);
        jump = Math.max(jump, far);
        went[i] += far;
        lowest = Math.min(lowest, d.at.y);
      });
      last = now.map((d) => d.at);
      away = Math.max(away, [...link.things.values()].filter((t) => t.in === undefined && t.by === undefined).length);
    });
    // Never all at one thing, and nobody at one thing only.
    expect(few).toBeGreaterThanOrEqual(3);
    for (const [name, all] of did) expect(all.size, `${name} ${[...all].join()}`).toBeGreaterThanOrEqual(2);
    expect([...did.values()].filter((all) => all.size >= 3).length).toBeGreaterThanOrEqual(10);
    expect([...did.values()].filter((all) => all.has('rests')).length).toBeGreaterThanOrEqual(8);
    expect(new Set([...did.values()].map((all) => [...all].sort().join())).size).toBeGreaterThan(5);
    // By the clock they are moved every sixth frame: no farther than they could have run, and over the rim of a mouth.
    expect(jump).toBeLessThan(sprintSpeedOf('worker', DEFAULT_SETTINGS) * 0.05 * 6 + 6);
    expect(Math.min(...went)).toBeGreaterThan(60);
    // A day in the colony goes at a walk (Joshua, 2026-12-27: they shot about like little missiles).
    speeds.sort((a, b) => a - b);
    expect(speeds[Math.floor(speeds.length * 0.5)]).toBeLessThan(2.4);
    expect(speeds[Math.floor(speeds.length * 0.98)]).toBeLessThan(5.2);
    expect(lowest).toBeGreaterThan(-60);
    // They brought seeds, none of them from right by the nest, and no more are gone than may be.
    expect(brought.length).toBeGreaterThan(3);
    for (const name of brought) {
      const { wx, wz } = squareMiddle(addressOf(name)!);
      expect(Math.hypot(wx - site.at.wx, wz - site.at.wz)).toBeGreaterThanOrEqual(COLONY_NUMBERS.takes.seedFrom);
    }
    expect([...link.things.values()].filter((t) => t.in !== undefined).length).toBeLessThanOrEqual(COLONY_NUMBERS.takes.seeds);
    expect(away).toBeLessThan(4);
    // Nothing of it is a quest of hers.
    expect(JSON.stringify(link.profile.quests)).toBe(quests);
    expect(colony.cost(0, 0)).toMatchObject({ population: 12, awake: 12 });
  }, 120_000);

  it('go on while she is away: later they are where their day has brought them, and not in a heap', async () => {
    const life = await new Life().begin(), { colony } = life;
    await life.run(20);
    const were = colony.doings.map((d) => d.at);
    life.her.at = offHome(1500, 0);
    await life.run(5);
    const left = colony.doings.map((d) => d.at);
    // Nobody stirs.
    await life.run(10);
    expect(colony.doings.map((d) => d.at)).toEqual(left);
    expect(colony.ants()).toEqual([]);
    await life.run(200);
    life.her.at = offHome(300, 0);
    await life.run(2);
    const now = colony.doings;
    expect(now.filter((d, i) => from(d.at, were[i]) > 5).length).toBeGreaterThan(5);
    expect(new Set(now.map((d) => d.doing)).size).toBeGreaterThanOrEqual(3);
    for (const d of now) expect(now.filter((o) => o !== d && from(o.at, d.at) < 0.4)).toEqual([]);
    // None of them came to be where she could have seen it.
    for (const d of now) if (!d.inside) expect(Math.hypot(d.at.x - 300, d.at.z)).toBeGreaterThan(60);
  }, 60_000);

  it('go on from where they were in a world that is opened again', async () => {
    const life = await new Life().begin();
    await life.run(90);
    const were = life.colony.doings.map((d) => d.at), saved = JSON.parse(JSON.stringify(life.host.save(life.t))) as unknown;
    const again = await new Life(saved).begin();
    again.colony.doings.forEach((d, i) => expect(from(d.at, were[i]), d.name).toBeLessThan(16));
  }, 60_000);
});

describe('something dead lies near', () => {
  it('and they cut pieces off it and carry them to the store', async () => {
    const life = await new Life().begin(), cuts: string[] = [], asked: string[] = [], at = { at: v3(offHome(75, 0).wx, heightAt(offHome(75, 0)) + 0.3, offHome(75, 0).wz), out: v3(0, 1, 0), along: 0.5 };
    const remains: Remains = { name: 'i:earthworm:1593.-572.1', species: 'earthworm', left: 500, most: 900, bites: [at, { ...at, at: v3(at.at.x + 3, at.at.y, at.at.z), along: 0.7 }] };
    // With nobody to cut for them nobody goes there.
    await life.run(60);
    expect(life.colony.doings.some((d) => d.wish === 'meat')).toBe(false);
    life.harvest = { remains: [remains], cut: (who, name, bite) => {
      expect([name, bite.along >= 0.5]).toEqual([remains.name, true]);
      cuts.push(who);
      life.pieces.set(who, { name: `m:${cuts.length}`, mg: 20 } as Load);
    } } satisfies Harvest;
    const { mates } = life.link, ask = mates.ask.bind(mates);
    mates.ask = (who, what) => {
      if (what.ask !== 'deliver') return ask(who, what);
      if (what.thing.startsWith('m:')) {
        asked.push(what.thing);
        life.pieces.delete(who);
      } else ask(who, what);
      return undefined;
    };
    await life.run(330);
    expect(cuts.length).toBeGreaterThan(1);
    expect(asked.length).toBeGreaterThan(0);
    expect(asked[0]).toBe('m:1');
  }, 60_000);
});

describe('something dead lies down a worm’s tunnel', () => {
  it('and they go in by its hole and come out by it again, and nowhere through the ground', async () => {
    const life = await new Life().begin(), hole = offHome(75, 0), top = heightAt(hole), way = Array.from({ length: 11 }, (_, i) => v3(hole.wx + i * 1.2, top - i * 0.6, hole.wz)), end = way.at(-1)!, cuts: string[] = [];
    // So far off that they are moved by the clock: there is nothing here for feet to stand on.
    life.her.at = offHome(-500, 0);
    life.her.height = heightAt(life.her.at);
    life.tunnel = {
      wayDown: (to) => (Math.hypot(to.x - end.x, to.z - end.z) < 1 ? way : []),
      wayOut: (body) => (body.height < heightAt(body.at) - 1 && Math.abs(body.at.wz - hole.wz) < 2 && body.at.wx > hole.wx - 2 && body.at.wx < end.x + 2 ? way.filter((p) => p.y >= body.height - 0.3).reverse() : []),
    };
    life.harvest = { remains: [{ name: 'i:earthworm:1593.-572.1', species: 'earthworm', left: 500, most: 900, bites: [{ at: end, out: v3(0, 1, 0), along: 0.5 }] }], cut: (who) => {
      cuts.push(who);
      life.pieces.set(who, { name: `m:${cuts.length}`, mg: 20 } as Load);
    } } satisfies Harvest;
    let deepest = 0, stray = 0, out = 0;
    await life.run(260, () => {
      for (const d of life.colony.doings) {
        if (d.inside) continue;
        const at = offHome(d.at.x, d.at.z), deep = heightAt(at) - d.at.y - nest.base;
        if (d.wish !== 'meat' || deep < 1) {
          if (d.holds?.startsWith('m:') === true) out += 1;
          continue;
        }
        deepest = Math.max(deepest, deep);
        stray = Math.max(stray, Math.min(...way.map((p) => Math.hypot(p.x - at.wx, p.y - d.at.y - nest.base, p.z - at.wz))));
      }
    });
    expect(cuts.length).toBeGreaterThan(0);
    expect(deepest).toBeGreaterThan(4.5);
    expect(stray).toBeLessThan(2.5);
    expect(out).toBeGreaterThan(0);
  }, 60_000);
});

describe('she calls', () => {
  const near = (life: Life, name: string): number => {
    const d = life.colony.doings.find((o) => o.name === name)!, { her } = life;
    return from(d.at, { x: her.at.wx - site.at.wx, y: her.height - nest.base, z: her.at.wz - site.at.wz });
  };

  it('and those who are near enough come on their own feet, soldiers and workers, and go back when nothing comes of it', async () => {
    const life = await new Life().begin(), { link, colony, her } = life;
    await life.run(30);
    const were = new Map(colony.doings.map((d) => [d.name, near(life, d.name)])), before = new Map(colony.doings.map((d) => [d.name, d.wish]));
    link.mates.call(v3(her.at.wx, her.height, her.at.wz), '');
    await life.run(0.3);
    expect(link.mates.callNow.state).toBe('coming');
    const team = colony.doings.filter((d) => d.doing === 'answers').map((d) => d.name);
    expect(team.length).toBe(link.mates.callNow.coming);
    expect(team.length).toBeGreaterThan(1);
    expect(team.length).toBeLessThanOrEqual(COLONY_NUMBERS.call.most);
    expect(colony.cost(0, 0).answering).toBe(team.length);
    // Nobody is there sooner than she could have run.
    let t = 0;
    const came = new Map<string, number>();
    await life.run(40, () => {
      t += 0.05;
      for (const name of team) if (!came.has(name) && near(life, name) < 7) came.set(name, t);
    });
    expect(came.size).toBeGreaterThan(1);
    for (const [name, when] of came) expect(when).toBeGreaterThanOrEqual((were.get(name)! - 7) / 16 - 0.3);
    expect(link.mates.callNow.state).toBe('there');
    expect(link.mates.callNow.there).toBe(came.size);
    await life.run(70);
    expect(link.mates.callNow.state).toBe('quiet');
    expect(colony.doings.some((d) => d.doing === 'answers')).toBe(false);
    expect(team.some((name) => colony.doings.find((d) => d.name === name)!.wish === before.get(name))).toBe(true);
  }, 60_000);

  it('and once there is something to bite they are at it, as many as find a place, until it is over', async () => {
    const life = await new Life().begin(), { link, colony, her } = life, clung = new Set<string>(), let_ = new Set<string>();
    const prey = { x: her.at.wx + 4, y: her.height, z: her.at.wz };
    life.hunt = {
      prey: 'i:earthworm:1.1.1', why: 'called', most: 3, leave: (who) => { let_.add(who); }, toward: () => v3(prey.x, prey.y, prey.z),
      cling: (body, who) => {
        if (Math.hypot(body.at.wx - prey.x, body.at.wz - prey.z) > 1.5) return false;
        clung.add(who);
        return true;
      },
    } satisfies Hunt;
    link.mates.call(v3(her.at.wx, her.height, her.at.wz), 'i:earthworm:1.1.1');
    await life.run(30);
    expect(clung.size).toBeGreaterThan(1);
    expect(clung.size).toBeLessThanOrEqual(3);
    expect(colony.doings.filter((d) => d.doing === 'fights').length).toBeGreaterThan(1);
    life.hunt = null;
    await life.run(COLONY_NUMBERS.call.stays + 1);
    expect(link.mates.callNow.state).toBe('quiet');
    expect(colony.doings.some((d) => d.doing === 'fights')).toBe(false);
    expect(let_.size).toBeLessThanOrEqual(12);
  }, 60_000);

  it('or a spider has struck one of them out there: her nest’s soldiers go for it without being called, and for nothing else', async () => {
    for (const isIt of [true, false]) {
      const life = await new Life().begin(), { link, colony } = life, clung = new Set<string>(), SPIDER = 'i:jumping-spider:1.1.1';
      const outside = (): (typeof colony.doings)[number] | undefined => colony.doings.find((d) => !d.inside && d.kind === 'worker');
      let struck = outside();
      for (let i = 0; i < 40 && struck === undefined; i += 1) {
        await life.run(10);
        struck = outside();
      }
      const { name, at } = struck!, place = offHome(at.x + 3, at.z), { wx: x, wz: z } = place, y = heightAt(place);
      life.hunt = {
        prey: isIt ? SPIDER : 'i:jumping-spider:2.2.2', why: 'struck', most: 5, leave: () => undefined, toward: () => v3(x, y, z),
        cling: (body, who) => {
          if (Math.hypot(body.at.wx - x, body.at.wz - z) > 1.5) return false;
          clung.add(who);
          return true;
        },
      } satisfies Hunt;
      // She stands by and sees it.
      life.her.at = offHome(at.x + 9, at.z + 4);
      life.her.height = heightAt(life.her.at);
      colony.struck(name, SPIDER);
      // It strikes on, and that is no new alarm.
      colony.struck(name, SPIDER);
      await life.run(0.3);
      const team = colony.doings.filter((d) => d.doing === 'answers' || d.doing === 'fights');
      expect(team.length).toBeGreaterThan(0);
      for (const d of team) expect(d.kind).toBe('soldier');
      expect(link.mates.callNow.state).toBe('quiet');
      await life.run(45);
      expect(clung.size > 0, `${isIt}`).toBe(isIt);
      for (const who of clung) expect(colony.doings.find((d) => d.name === who)?.kind).toBe('soldier');
      life.hunt = null;
      await life.run(COLONY_NUMBERS.call.within + COLONY_NUMBERS.call.waits + 5);
      expect(colony.doings.some((d) => d.doing === 'answers' || d.doing === 'fights')).toBe(false);
    }
  }, 120_000);

  it('which is over when she is put into another nest: they stay behind', async () => {
    const life = await new Life().begin(), { link, her } = life;
    link.mates.call(v3(her.at.wx, her.height, her.at.wz), '');
    await life.run(0.5);
    expect(link.mates.callNow.state).toBe('coming');
    link.mates.offer('n:1');
    expect(link.mates.callNow.state).toBe('quiet');
  }, 30_000);

  it('and far from the nest nobody can come, and she is told so', async () => {
    const life = await new Life().begin(), { link, her } = life;
    her.at = offHome(1200, 0);
    her.height = heightAt(her.at);
    await life.run(1);
    link.mates.call(v3(her.at.wx, her.height, her.at.wz), '');
    await life.run(0.5);
    expect(link.mates.callNow).toMatchObject({ state: 'none', coming: 0 });
  }, 30_000);
});
