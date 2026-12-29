/** The black widow in her web (`hunters/mind/WebMind.ts`): when she comes and when she doesn't, what goes before silk and bite, whom she leaves hanging, and how she gets back when she has fallen out of it. On a real web, with the real snare. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { BODIES } from '../../src/game/hunters/acts';
import { WIDOW, type WebNumbers, type WebWays } from '../../src/game/hunters/mind/numbers';
import { seatsIn } from '../../src/game/hunters/mind/seatsIn';
import { LONG } from '../../src/game/hunters/widow/plan';
import { set, v3 } from '../../src/game/vec';
import { sortOf } from '../../src/game/webs/contract';
import { placesIn } from '../../src/game/webs/larder';
import { waysOf } from '../../src/game/webs/ways';
import { CLOCK } from '../../src/game/wildlife/clock';
import { FLOOR, WebStage, WORKER, type Puppet, type WebStageOptions } from './webRig';

const N = WIDOW.mind, A = 'a1', DAY = 1, NIGHT = 0;
/** She pulls as a grown Worker does, but nothing of it tears: what the widow does about that goes on. */
const thrashes = (s: WebStage, her: Puppet, every = 0.6): (() => void) => {
  let next = 0;
  return () => {
    if (s.t < next) return;
    next = s.t + every;
    (s.snare.shakes as unknown[]).push({ web: s.snare.name, at: v3(her.seen.at.wx, her.seen.height, her.seen.at.wz), hard: 0.55, who: her.seen.name });
  };
};
/** She has been there for a while, and somebody hangs in a foot of her web. */
const caught = (options: WebStageOptions = {}, more = {}, which = 3): { s: WebStage; her: Puppet } => {
  const s = new WebStage(options).plays(3);
  return { s, her: s.trips(A, which, more) };
};
const from = (s: WebStage, x: number, y: number, z: number): number => Math.hypot(s.mind.moved.at.wx - s.web.at.x - x, s.mind.moved.height - s.web.at.y - y, s.mind.moved.at.wz - s.web.at.z - z);

describe('with nobody in her web', () => {
  it.each([1, 2, 3])('she sits in her tent by day, and out under the web by night, belly up (web %i)', (seed) => {
    const s = new WebStage({ seed, light: DAY }), { den, post } = seatsIn(s.web, N.lower, LONG)!, ways = waysOf(s.web), tent = ways.at(den.on, v3()), out = ways.at(post.on, v3());
    expect(Math.hypot(tent.x - out.x, tent.y - out.y, tent.z - out.z)).toBeGreaterThan(2);
    expect(out.y).toBeLessThan(tent.y);
    s.plays(2);
    expect(from(s, tent.x, tent.y, tent.z)).toBeLessThan(0.1);
    expect(s.mind.moved.up.y).toBeLessThan(-0.95);
    expect(s.mind.tells).toMatchObject({ doing: 'rests', on: null });
    s.light = NIGHT;
    s.plays(0.5);
    expect(s.mind.tells.doing).toBe('about');
    s.until(() => from(s, out.x, out.y, out.z) < 0.1, 20);
    s.plays(2);
    expect(s.mind.moved.up.y).toBeLessThan(-0.95);
    expect(s.act).toBe('hangs');
    expect(s.mind.isCalm).toBe(true);
    s.light = DAY;
    s.until(() => from(s, tent.x, tent.y, tent.z) < 0.1, 20);
  });

  it('minds nobody who touches nothing, however near and however hungry she is', () => {
    const s = new WebStage({ hunger: 1, temper: 100 }).plays(1), { at, height } = s.mind.moved;
    // Right under her on the ground, and one beside her in the air.
    s.puts('a1', v3(at.wx, FLOOR, at.wz));
    s.puts('a2', v3(at.wx + 2.6, height - 1.2, at.wz + 1), { flies: true, what: 'ant-winged' }, { pulls: 1, weighs: 9, wings: true, round: 0.1 });
    s.plays(20);
    expect(s.mind.after).toBeNull();
    expect(s.blows).toHaveLength(0);
  });
});

describe('somebody hangs in it', () => {
  it('and keeps still: she turns to her and listens, and doesn’t come', () => {
    const { s } = caught({ hunger: 0.4 });
    s.plays(0.6);
    expect(s.mind.tells).toMatchObject({ doing: 'about', on: A });
    expect(s.mind.moved.looks).not.toBeNull();
    s.plays(20);
    expect(s.mind.after).toBeNull();
    expect(s.mind.tells).toMatchObject({ doing: 'rests', on: null });
    // One who is starving comes for that alone.
    const hungry = caught({ hunger: 1 });
    hungry.s.plays(1);
    expect(hungry.s.mind.after).toBe(A);
  });

  it('and struggles: she comes in some seconds, throws silk after a sign, and bites after another, and only when there is silk round her', () => {
    for (const seed of [1, 2, 3, 4]) {
      const { s, her } = caught({ seed, hunger: 0.6 }), began = s.t, does = thrashes(s, her);
      const came = s.until(() => s.gap(her) < N.flings + 0.35, 12, does);
      expect(came, `web ${seed}`).toBeGreaterThan(1);
      expect(came, `web ${seed}`).toBeLessThan(6);
      expect(s.mind.tells).toMatchObject({ doing: 'hunts', on: A });
      s.until(() => s.blows.some(({ attack }) => attack === 'bite'), 12, does);
      const at = (attack: string): number[] => s.blows.filter((b) => b.attack === attack).map(({ t }) => t);
      expect(at('silk')).toHaveLength(N.silks);
      expect(s.held(A)!.wound).toBeGreaterThan(0);
      // Nothing without a sign: as long as anybody needs to see it, and right before.
      for (const [sign, blow] of [['combs', at('silk')[0]], ['drums', at('bite')[0]]] as const) {
        const seen = Math.max(...s.acts.filter(({ act, t }) => act === sign && t < blow).map(({ t }) => t));
        expect(blow - seen).toBeGreaterThan(0.8);
        expect(blow - seen).toBeLessThan(2.2);
      }
      expect(at('bite')[0] - began).toBeGreaterThan(5);
      // Then she hangs back, out of reach of anybody's jaws.
      s.plays(1.8, does);
      expect(s.gap(her)).toBeGreaterThan(1.7);
      s.until(() => at('bite').length === 2, 9, does);
    }
  });

  it('turns her ball to her for the silk, and her fangs for the bite', () => {
    const { s, her } = caught({ hunger: 0.6 }), does = thrashes(s, her), ahead = (): number => {
      const { at, height, forward: f } = s.mind.moved, d = v3(her.seen.at.wx - at.wx, her.seen.height + 0.1 - height, her.seen.at.wz - at.wz);
      return (d.x * f.x + d.y * f.y + d.z * f.z) / Math.hypot(d.x, d.y, d.z);
    };
    s.until(() => s.act === 'throws', 15, does);
    expect(ahead()).toBeLessThan(-0.9);
    s.until(() => s.act === 'lunges', 15, does);
    expect(ahead()).toBeGreaterThan(0.9);
  });

  it('and grows quiet while she is on her way: she stops, listens, and turns back', () => {
    const { s, her } = caught({ hunger: 0.6 });
    // One pull, and then no more.
    s.plays(0.1, thrashes(s, her, 9));
    expect(s.mind.after).toBe(A);
    // What has come to her until then brings her a good part of the way. Then there is nothing more.
    const left = s.until(() => s.mind.after === null, 25);
    expect(left).toBeGreaterThan(N.plucks);
    expect(s.gap(her)).toBeGreaterThan(N.feels);
    expect(s.blows.length).toBe(0);
    s.until(() => s.mind.tells.doing === 'rests', 25);
  });

  it('and gets out before she is there: she follows nobody', () => {
    const { s, her } = caught({ hunger: 0.8 });
    s.plays(1.5, thrashes(s, her));
    expect(s.mind.after).toBe(A);
    s.snare.frees(A);
    her.seen.at = world(her.seen.at.wx + 9, her.seen.at.wz);
    s.plays(0.2);
    expect(s.mind.after).toBeNull();
    s.plays(15);
    expect(s.blows).toHaveLength(0);
    expect(s.mind.tells.doing).toBe('rests');
  });

  it('she isn’t hungry: she winds her up and leaves her hanging there, and comes back for her when she is', () => {
    const { s, her } = caught({ hunger: 0.05 }), does = thrashes(s, her, 0.4);
    s.until(() => (s.held(A)?.wound ?? 0) >= N.wraps, 40, does);
    s.until(() => s.mind.tells.doing === 'rests', 40);
    expect(s.blows.every(({ attack }) => attack === 'silk')).toBe(true);
    // Two throws, and then she turns her round and round.
    expect([s.many('throws'), s.many('wraps')]).toEqual([N.silks, 1]);
    // However she struggles now.
    s.plays(6, does);
    expect(s.blows.some(({ attack }) => attack === 'bite')).toBe(false);
    s.mind.hunger = 0.6;
    s.until(() => s.blows.some(({ attack }) => attack === 'bite'), 20, does);
  });

  it('is too strong for her, or in too much company: she gets into her tent and stays there', () => {
    const den = seatsIn(new WebStage().web, N.lower, LONG)!.den, tent = waysOf(new WebStage().web).at(den.on, v3());
    for (const others of [0, 5]) {
      const { s, her } = caught({ hunger: 0.6 }, others === 0 ? { counts: 2.4 } : {}), does = thrashes(s, her), mates = Array.from({ length: others }, (_, i) => s.puts(`b${i}`, v3(her.seen.at.wx + 0.8 * Math.cos(i), her.seen.height, her.seen.at.wz + 0.8 * Math.sin(i)))), all = mates.map((m) => thrashes(s, m));
      s.plays(10, () => { does(); for (const d of all) d(); });
      expect(s.blows, `${others} others`).toHaveLength(0);
      expect(from(s, tent.x, tent.y, tent.z), `${others} others`).toBeLessThan(0.15);
      expect(s.mind.tells.doing).toBe('flees');
    }
  });

  it('in a world without aggression she lets ants hang, and takes flies all the same', () => {
    const { s, her } = caught({ hunger: 0.8, temper: 0 });
    s.plays(12, thrashes(s, her));
    expect(s.blows).toHaveLength(0);
    const flies = caught({ hunger: 0.8, temper: 0 }, { what: 'housefly', length: 0.65, counts: 0 });
    flies.s.until(() => flies.s.taken.includes(A), 20, thrashes(flies.s, flies.her));
  });

  it('is somebody small: one throw of silk, one bite, and she takes it home and eats it there', () => {
    const { s, her } = caught({ hunger: 0.7 }, { what: 'housefly', length: 0.65, counts: 0 }), { den } = seatsIn(s.web, N.lower, LONG)!, tent = waysOf(s.web).at(den.on, v3());
    s.until(() => s.taken.includes(A), 20, thrashes(s, her));
    expect(s.blows.map(({ attack }) => attack)).toEqual(['silk']);
    expect(s.mind.carries).toMatchObject({ name: A, what: 'housefly' });
    expect(s.mind.tells).toMatchObject({ doing: 'eats', on: A });
    s.until(() => from(s, tent.x, tent.y, tent.z) < 0.1, 15);
    const was = s.mind.hunger;
    s.until(() => s.mind.carries === null, 60);
    expect(s.mind.hunger).toBeLessThan(was - 0.1);
  });

  it('dies of her bite: she eats there where she hangs', () => {
    const { s, her } = caught({ hunger: 0.7 });
    s.until(() => s.blows.some(({ attack }) => attack === 'bite'), 20, thrashes(s, her));
    s.plays(3);
    const { at, height } = her.seen;
    s.snare.frees(A);
    s.takes(A);
    s.plays(0.1);
    expect(s.mind.tells).toMatchObject({ doing: 'eats', on: A });
    s.plays(3);
    expect(Math.hypot(s.mind.moved.at.wx - at.wx, s.mind.moved.height - height, s.mind.moved.at.wz - at.wz)).toBeLessThan(1.2);
    s.until(() => s.mind.tells.doing === 'rests', 90);
  });
});

describe('her silk is round somebody', () => {
  it('and that one keeps still from then on: she finds her all the same', () => {
    const { s, her } = caught({ hunger: 0.6 }), does = thrashes(s, her);
    s.until(() => s.blows.length > 0, 15, does);
    s.until(() => s.blows.some(({ attack }) => attack === 'bite'), 12);
  });

  it('and the thread that had her tears: she lets herself down to her on a thread of her own, and climbs back up along it', () => {
    let lay = 0;
    for (const which of [1, 3, 5, 8]) {
      const { s, her } = caught({ hunger: 0.6 }, {}, which), does = thrashes(s, her);
      s.until(() => s.blows.filter(({ attack }) => attack === 'silk').length === N.silks, 20, does);
      for (const thread of [...s.held(A)!.threads]) s.snare.bites(thread, 1e4, null);
      // Wound up as she is she falls, and lies there.
      expect(s.held(A)).toMatchObject({ threads: [], hangs: null });
      s.until(() => s.blows.some(({ attack }) => attack === 'bite'), 15, () => { her.seen.height = Math.max(FLOOR, her.seen.height - 60 * s.dt); });
      expect(her.seen.height).toBe(FLOOR);
      const { line, moved: { at, height } } = s.mind;
      if (line === null) continue;
      lay += 1;
      expect(line.y).toBeGreaterThan(height + 1);
      expect(Math.hypot(line.x - at.wx, line.z - at.wz)).toBeLessThan(2.6);
      s.snare.frees(A);
      s.takes(A);
      s.mind.hunger = 0;
      s.until(() => s.mind.line === null && s.mind.tells.doing !== 'eats', 90);
    }
    expect(lay).toBeGreaterThan(1);
  });
});

describe('what hangs there for later', () => {
  const stage = (options: WebStageOptions, ...what: string[]): WebStage => new WebStage({ ...options, before: (s) => placesIn(s.web, s.snare.isTorn, what.length).forEach((at, i) => s.snare.stores(`x:${i}.${what[i]}`, WORKER, at, 6)) });

  it('is her meal when she is hungry: she goes there, sits before it and eats, one after the other', () => {
    const s = stage({ hunger: 0.02 }, 'ant', 'i:housefly:3.1.2').plays(5);
    expect(s.mind.tells.doing).toBe('rests');
    expect(s.snare.held).toHaveLength(2);
    s.mind.hunger = 0.9;
    s.plays(0.1);
    expect(s.mind.tells).toMatchObject({ doing: 'eats', on: 'ant' });
    s.plays(6);
    const at = s.snare.placed('x:0.ant')!, { moved: { at: { wx, wz }, height, forward: f } } = s.mind, d = v3(at.x - wx, at.y - height, at.z - wz), far = Math.hypot(d.x, d.y, d.z);
    expect(far).toBeLessThan(N.strikes + 0.3);
    expect((d.x * f.x + d.y * f.y + d.z * f.z) / far).toBeGreaterThan(0.9);
    s.until(() => s.snare.held.length === 1, 60);
    expect(s.mind.hunger).toBeLessThan(0.85);
    s.plays(0.1);
    expect(s.mind.tells).toMatchObject({ doing: 'eats', on: 'i:housefly:3.1.2' });
    // Somebody takes it from her.
    s.snare.frees('x:1.i:housefly:3.1.2');
    s.plays(0.1);
    expect(s.mind.tells.doing).not.toBe('eats');
    expect(s.mind.tells.on).toBeNull();
  });

  it('she is at already as she wakes up', () => {
    const s = stage({ hunger: 0.4, now: { doing: 'eats', on: 'ant' } }, 'i:housefly:3.1.2', 'ant').plays(0.1), at = s.snare.placed('x:1.ant')!, { at: { wx, wz }, height } = s.mind.moved;
    expect(s.mind.tells).toMatchObject({ doing: 'eats', on: 'ant' });
    expect(Math.hypot(at.x - wx, at.y - height, at.z - wz)).toBeLessThan(2.5);
    s.until(() => s.snare.of('x:1.ant') === null, 60);
  });

  it('is what runs into it while she is full: a fly is wound up, bitten and hung away, until there is enough of it', () => {
    const { s, her } = caught({ hunger: 0.02 }, { what: 'housefly', length: 0.65, counts: 0 }), does = thrashes(s, her, 0.4);
    s.until(() => s.snare.of(A)?.isStill === true, 60, does);
    expect(s.held(A)!.wound).toBeGreaterThanOrEqual(N.wraps);
    expect(s.mind.taken).toEqual([A]);
    expect(s.mind.carries).toBeNull();
    s.plays(5);
    expect(s.mind.tells.doing).not.toBe('eats');
    const full = stage({ hunger: 0.02 }, ...Array.from({ length: CLOCK.web.keeps }, () => 'ant')).plays(1), other = full.trips(A, 3, { what: 'housefly', length: 0.65, counts: 0 });
    full.plays(10, thrashes(full, other));
    expect(full.mind.after).toBeNull();
    expect(full.blows).toHaveLength(0);
  });
});

describe('she mends her web', () => {
  const knot = (s: WebStage, k: number): { x: number; y: number; z: number } => waysOf(s.web).knot(k, v3());

  it('by night: at the upper end of a thread to the ground, and then she lets herself down and fastens it there', () => {
    const s = new WebStage({ hunger: 0.02 }), foot = s.feet.find((i) => waysOf(s.web).placeAt(s.web.from[i], (t) => t === i) !== null)!, top = knot(s, s.web.from[foot]), { x, y, z } = knot(s, s.web.to[foot]);
    s.snare.bites(foot, 1e5, null);
    s.plays(8);
    s.next = foot;
    s.until(() => s.mind.mends === foot, 30);
    expect(s.act).toBe('wraps');
    expect(from(s, top.x, top.y, top.z)).toBeLessThan(0.1);
    expect(s.mind.line).toBeNull();
    s.until(() => s.mind.line !== null, 20);
    s.until(() => s.mind.mends === foot, 20);
    // Over that spot, head up and her ball down to it, and never in the ground.
    expect(from(s, x, y, z)).toBeGreaterThan(0.7);
    expect(from(s, x, y, z)).toBeLessThan(1.1);
    let low = Infinity;
    s.until(() => s.mind.mends === null, 10, () => { low = Math.min(low, s.mind.moved.height); });
    expect(s.mind.moved.forward.y).toBeGreaterThan(0.8);
    expect(low).toBeGreaterThan(FLOOR + 0.6);
    // It goes on like that until it is whole. Then she sits where she always does.
    s.until(() => s.mind.mends === foot, 60);
    s.snare.mends(foot);
    s.next = null;
    const { post } = seatsIn(s.web, N.lower, LONG)!, out = waysOf(s.web).at(post.on, v3());
    s.until(() => from(s, out.x, out.y, out.z) < 0.1, 30);
    expect(s.mind.mends).toBeNull();
  });

  it('from one end of a thread to the other, not by day, and not while somebody shakes it', () => {
    const s = new WebStage({ hunger: 0.6 }), ways = waysOf(s.web), long = Array.from({ length: s.web.from.length }, (_, i) => i).filter((i) => ways.bears(i) && s.web.held[s.web.from[i]] < 0 && s.web.held[s.web.to[i]] < 0 && ways.long[i] > 1.5), thread = long[Math.floor(long.length / 2)];
    s.snare.bites(thread, 1e5, null);
    s.plays(8);
    s.next = thread;
    const seen = new Set<string>();
    s.plays(45, () => {
      if (s.mind.mends === null) return;
      for (const [end, k] of [['from', s.web.from[thread]], ['to', s.web.to[thread]]] as const) if (from(s, knot(s, k).x, knot(s, k).y, knot(s, k).z) < 0.15) seen.add(end);
    });
    expect([...seen].sort()).toEqual(['from', 'to']);
    // Somebody is caught: that comes first.
    const her = s.trips(A, 3), does = thrashes(s, her);
    s.until(() => s.mind.after === A, 5, does);
    expect(s.mind.mends).toBeNull();
    s.until(() => s.blows.length > 0, 20, does);
    const day = new WebStage({ hunger: 0.02, light: DAY });
    day.next = thread;
    day.plays(20);
    expect(day.mind.mends).toBeNull();
    expect(day.mind.tells.doing).toBe('rests');
  });

  it('and leaves a thread alone that nothing leads to', () => {
    const s = new WebStage({ hunger: 0.02, seed: 3 }).plays(1), ways = waysOf(s.web), { den } = seatsIn(s.web, N.lower, LONG)!, far = ways.farFrom(s.web.from[den.on.thread], s.snare.isTorn, true), lost = Array.from({ length: s.web.from.length }, (_, i) => i).find((i) => ways.bears(i) && far[s.web.from[i]] === Infinity && far[s.web.to[i]] === Infinity);
    if (lost === undefined) return;
    s.next = lost;
    s.plays(10);
    expect(s.mind.mends).toBeNull();
    expect(s.mind.isCalm).toBe(true);
  });
});

describe('she is bitten', () => {
  it('by somebody from outside, and fights back or gets away into her tent, as is her way with that one; whoever hangs in her web may bite', () => {
    let fought = 0, fled = 0;
    for (let n = 0; n < 12; n += 1) {
      const { s, her } = caught({ n, hunger: 0.7 }), does = thrashes(s, her);
      s.until(() => s.act === 'combs', 15, does);
      s.mind.bitten(A, 'back', 0.02);
      s.plays(0.4, does);
      expect(s.mind.tells.doing).not.toBe('flees');
      const { at, height } = s.mind.moved, other = s.puts('b1', v3(at.wx + 0.7, height - 0.6, at.wz), { flies: true, what: 'ant-winged' }, { pulls: 1, weighs: 9, wings: true, round: 0.05 });
      s.plays(0.1, does);
      s.mind.bitten('b1', 'back', 0.02);
      s.plays(0.6, () => { does(); other.seen.at = world(at.wx + 0.7, at.wz); });
      if (s.mind.tells.doing === 'flees') fled += 1;
      else fought += 1;
    }
    expect(fled).toBeGreaterThan(3);
    expect(fought).toBeGreaterThan(1);
  });

  it('and badly hurt she always gets away, and doesn’t come again as long as she is', () => {
    const { s, her } = caught({ hunger: 0.7 }), does = thrashes(s, her);
    s.until(() => s.act === 'combs', 15, does);
    s.health = N.hurt - 0.02;
    s.plays(1.5, does);
    expect(s.mind.tells.doing).toBe('flees');
    // And as long as she is as badly hurt she doesn't come again.
    s.plays(40, does);
    expect(s.mind.after).toBeNull();
  });
});

describe('what she holds on to tears', () => {
  it('and she takes hold of the next thread; with none left she falls, gets up slowly and goes back up her web', () => {
    const s = new WebStage({ seed: 2 }).plays(1), { at, height } = s.mind.moved, ways = waysOf(s.web), near = (): number[] => {
      const p = v3(s.mind.moved.at.wx - s.web.at.x, s.mind.moved.height - s.web.at.y, s.mind.moved.at.wz - s.web.at.z), out: number[] = [];
      for (;;) {
        const on = ways.nearest(p, 1.6, (i) => !s.snare.isTorn(i) && !out.includes(i));
        if (on === null) return out;
        out.push(on.thread);
      }
    };
    const first = near();
    expect(first.length).toBeGreaterThan(3);
    s.snare.bites(first[0], 1e4, null);
    s.plays(0.3);
    expect(s.mind.moved.height).toBeGreaterThan(height - 1.5);
    for (const thread of near()) s.snare.bites(thread, 1e4, null);
    s.until(() => s.mind.moved.height < FLOOR + 0.3, 2);
    s.plays(0.4);
    expect(s.mind.moved.up.y).toBeGreaterThan(0.9);
    expect(Math.hypot(s.mind.moved.at.wx - at.wx, s.mind.moved.at.wz - at.wz)).toBeLessThan(2);
    // Slowly, and up a thread.
    let quickest = 0;
    s.until(() => s.mind.moved.height > FLOOR + 1, 30, () => { if (s.act === 'walks') quickest = Math.max(quickest, s.mind.moved.speed); });
    expect(quickest).toBeLessThan(4.5);
    s.until(() => s.mind.tells.doing === 'rests', 40);
    s.plays(1.5);
    expect(s.mind.moved.up.y).toBeLessThan(-0.9);
  });

  it('while she is on her way to somebody: she finds another way, and gets there', () => {
    let torn = 0;
    for (const which of [1, 3, 5, 8]) {
      const { s, her } = caught({ hunger: 0.8 }, {}, which), does = thrashes(s, her), ways = waysOf(s.web), { at: o } = s.web;
      let next = 0, times = 0;
      s.until(() => s.blows.some(({ attack }) => attack === 'bite'), 25, () => {
        does();
        const { at, height, speed } = s.mind.moved;
        if (times === 3 || s.t < next || speed < 1 || s.mind.after !== A) return;
        const on = ways.nearest(v3(at.wx - o.x, height - o.y, at.wz - o.z), 0.6, (i) => !s.snare.isTorn(i));
        if (on === null || s.held(A)?.threads.includes(on.thread) === true) return;
        s.snare.bites(on.thread, 1e4, null);
        next = s.t + 0.4;
        times += 1;
      });
      torn += times;
    }
    expect(torn).toBeGreaterThan(8);
  });

  it('killed in it, whatever she is at, she falls first, turns over on her way down, and dies on the ground', () => {
    const at = (n: number): WebStage => {
      if (n === 0) return new WebStage({ seed: 1 }).plays(2);
      if (n === 1) return new WebStage({ seed: 2, light: DAY }).plays(2);
      const { s, her } = caught({ seed: 3, hunger: 0.7 });
      s.until(() => s.act === (n === 2 ? 'combs' : 'drums'), 20, thrashes(s, her));
      return s;
    };
    for (let n = 0; n < 4; n += 1) {
      const s = at(n), high = s.mind.moved.height;
      expect(high, `${n}`).toBeGreaterThan(FLOOR + 1.5);
      s.mind.dies();
      s.until(() => s.act === 'dies', 2, () => { if (s.act === 'dies') expect(s.mind.moved.height).toBeLessThan(FLOOR + 0.1); });
      expect(s.mind.moved.height, `${n}`).toBeLessThan(FLOOR + 0.1);
      expect(s.mind.moved.up.y, `${n}`).toBeGreaterThan(0.9);
      s.until(() => s.act === 'lies', 4);
      s.plays(1);
      expect(s.mind.moved.height, `${n}`).toBeLessThan(FLOOR + 0.1);
      expect(s.mind.web).toBeNull();
    }
  });

  it('on the ground she has to do only with whoever bites her, and gives her sign there as well', () => {
    const lands = (n: number): WebStage => {
      const s = new WebStage({ seed: 2, n });
      for (const thread of Array.from({ length: s.web.from.length }, (_, i) => i)) s.snare.bites(thread, 1e5, null);
      return s.plays(2.5);
    };
    const s = lands(0), { at } = s.mind.moved;
    // All of her web is gone. She sits there.
    expect(s.mind.moved.height).toBeLessThan(FLOOR + 0.3);
    s.puts('b1', v3(at.wx + 6, FLOOR, at.wz));
    s.plays(6);
    expect(s.blows).toHaveLength(0);
    for (let n = 0; n < 12; n += 1) {
      const t = lands(n), { at: { wx, wz } } = t.mind.moved, her = t.puts(A, v3(wx + 0.9, FLOOR, wz));
      t.plays(0.1);
      t.mind.bitten(A, 'legs', 0.01);
      // She flinches first.
      t.plays(0.6);
      if (t.mind.after !== A) continue;
      t.until(() => t.blows.length > 0, 8, () => { her.seen.at = world(wx + 0.9, wz); });
      expect(t.blows[0].attack).toBe('bite');
      expect(t.blows[0].t - t.acts.filter(({ act }) => act === 'drums')[0].t).toBeGreaterThan(0.8);
      return;
    }
    throw new Error('not one of twelve fought back');
  });
});

describe('however many frames there are in a second', () => {
  it('she comes as quickly, never jumps, and hangs as anybody holds on', () => {
    const took: number[] = [];
    for (const fps of [20, 60]) {
      const { s, her } = caught({ fps, hunger: 0.7 }), does = thrashes(s, her), was = v3();
      let most = 0;
      const step = (): void => {
        const { at, height, up, forward } = s.mind.moved, here = v3(at.wx, height, at.wz);
        if (was.x !== 0) most = Math.max(most, Math.hypot(here.x - was.x, here.y - was.y, here.z - was.z) * fps);
        set(was, here.x, here.y, here.z);
        expect(Math.abs(up.x * forward.x + up.y * forward.y + up.z * forward.z)).toBeLessThan(1e-6);
        does();
      };
      took.push(s.until(() => s.blows.some(({ attack }) => attack === 'bite'), 20, step));
      expect(most).toBeLessThan(N.comes * 1.35);
    }
    expect(Math.abs(took[0] - took[1])).toBeLessThan(1.2);
  });
});

describe('whoever else lives in a web', () => {
  /** The same mind with acts of her own, on a body so many times as long as the widow's. */
  const other = (species: 'orb-weaver' | 'cellar-spider', long: number, ways: WebWays, more: Partial<WebNumbers> = {}): Pick<WebStageOptions, 'make' | 'long'> => {
    const by = long / LONG, longer = Object.fromEntries((['keeps', 'flings', 'spans', 'strikes', 'jaws', 'grasp', 'draws'] as const).map((key) => [key, N[key] * by]));
    return { long, make: { ...WIDOW, acts: BODIES[species].acts, mind: { ...N, ...longer, ...more, ways } } };
  };

  it('a garden spider sits in the middle of her wheel, rocks it before she sets out, runs, and has somebody wrapped before she bites', () => {
    const s = new WebStage({ pattern: 'wheel', hunger: 0.6, ...other('orb-weaver', 1.5, { rests: 'sits', goes: 'runs', stirs: 'rocks', silk: { sign: null, does: 'wraps', away: false }, winds: 'wraps', bite: { sign: 'wraps', nears: null, does: 'bites' } }, { comes: 14, lower: 0, flings: 1 }) }).plays(2);
    expect(s.act).toBe('sits');
    // Head down, on the side her web leans over to.
    expect(s.mind.moved.forward.y).toBeLessThan(-0.9);
    const spiral = Array.from({ length: s.web.from.length }, (_, i) => i).filter((i) => sortOf(s.web, i) === 'spiral'), thread = spiral[Math.floor(spiral.length * 0.7)], { x, y, z } = waysOf(s.web).at({ thread, t: 0.5 }, v3());
    const her = s.puts(A, v3(s.web.at.x + x, s.web.at.y + y - 0.12, s.web.at.z + z), { flies: true, what: 'ant-winged' }, { pulls: 0.9, weighs: 9, wings: true, round: 0.45 }), does = thrashes(s, her);
    s.until(() => s.blows.some(({ attack }) => attack === 'bite'), 25, does);
    const acts = s.acts.map(({ act }) => act).filter((act, i, all) => act !== all[i - 1] && act !== 'sits');
    expect(acts.slice(0, 3)).toEqual(['rocks', 'runs', 'wraps']);
    expect(acts[acts.length - 1]).toBe('bites');
    // Nobody is wrapped or bitten who couldn't see it coming.
    const silk = s.blows.find(({ attack }) => attack === 'silk')!.t, bite = s.blows.find(({ attack }) => attack === 'bite')!.t, seen = (act: string, before: number): number => Math.max(...s.acts.filter((a) => a.act === act && a.t < before).map((a) => a.t));
    expect(silk - seen('wraps', silk)).toBeGreaterThan(0.8);
    expect(bite - seen('wraps', bite)).toBeGreaterThan(0.8);
  });

  it('a cellar spider whirls, and flings her silk from farther off', () => {
    const s = new WebStage({ pattern: 'loose', hunger: 0.6, ...other('cellar-spider', 0.6, { rests: 'hangs', goes: 'hangs', stirs: null, silk: { sign: 'whirls', does: 'throws', away: true }, winds: 'throws', bite: { sign: 'whirls', nears: null, does: 'bites' } }, { flings: 2.2, spans: 2.6 }) }).plays(2), ways = waysOf(s.web);
    expect(s.act).toBe('hangs');
    const heart = ways.knot(s.web.heart, v3()), thread = Array.from({ length: s.web.from.length }, (_, i) => i).filter((i) => ways.bears(i) && ways.long[i] > 1).sort((a, b) => Math.abs(ways.at({ thread: a, t: 0.5 }, v3()).x - heart.x - 6) - Math.abs(ways.at({ thread: b, t: 0.5 }, v3()).x - heart.x - 6))[0], { x, y, z } = ways.at({ thread, t: 0.5 }, v3());
    // Nothing in her web is sticky: what holds somebody there is her silk.
    const her = s.puts(A, v3(s.web.at.x + x, s.web.at.y + y - 0.4, s.web.at.z + z), {}, WORKER);
    s.snare.winds(A, WORKER, 1);
    const does = thrashes(s, her);
    s.until(() => s.blows.some(({ attack }) => attack === 'silk'), 25, does);
    expect(s.gap(her)).toBeGreaterThan(1.5);
    s.until(() => s.blows.some(({ attack }) => attack === 'bite'), 25, does);
    expect(s.many('whirls')).toBeGreaterThan(1);
    expect(s.acts.some(({ act }) => act === 'combs' || act === 'drums')).toBe(false);
  });
});
