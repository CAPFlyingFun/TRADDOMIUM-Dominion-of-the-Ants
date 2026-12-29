/** How the jumping spider and the stag beetle get about: over real ground with everything on it, over what is low and round what isn't, never into water, through a wall or through the ground, without a jump, and with few questions. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import type { Solid, SurfaceWorld } from '../../src/game/ground/surface';
import { CombinedSurface, newHit } from '../../src/game/ground/surface';
import type { Act, HunterKey, Moved } from '../../src/game/hunters/contract';
import { mindOf } from '../../src/game/hunters/mind/make';
import { CANE as CANES, MIMIC as MIMICS, MINDS, WOLF as WOLVES } from '../../src/game/hunters/mind/numbers';
import { v3 } from '../../src/game/vec';
import { PLACES } from './groundIsland';
import { nestPlace, type NestPlace } from './nestPlace';
import { ALL, around, at, BEETLE, CANE, counted, decided, handMade, lightFor, OX, OZ, realGround, seatOf, somebody, SPIDER, Stage, type Told } from './hunterMindRig';

const TICK = 1 / 60, hit = newHit();
/** Something round that stands there: a stem, or, if it is low, a pebble. */
const stem = (x: number, z: number, r: number, high: number): Solid => ({ shape: 'capsule', kind: 'plant', ax: OX + x, ay: -1, az: OZ + z, bx: OX + x, by: high - r, bz: OZ + z, ra: r, rb: r });
const pebble = (x: number, z: number, r: number, high: number): Solid => ({ shape: 'ellipsoid', kind: 'rock', x: OX + x, y: 0, z: OZ + z, rx: r, ry: high, rz: r, up: v3(0, 1, 0), side: v3(1, 0, 0) });
/** Something flat that stands there, from one corner to the other. */
const wall = (x0: number, z0: number, x1: number, z1: number, high: number): Solid[] => {
  const many = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.3), out: Solid[] = [];
  for (let i = 0; i <= many; i += 1) out.push(stem(x0 + ((x1 - x0) * i) / many, z0 + ((z1 - z0) * i) / many, 0.25, high));
  return out;
};
const place = ({ at: { wx, wz } }: Pick<Moved, 'at'>): { readonly x: number; readonly z: number } => ({ x: wx - OX, z: wz - OZ });

/** What it did from one frame to the next, at the worst. */
class Watch {
  step = 0;
  up = 0;
  turn = 0;
  private was: { at: { wx: number; wz: number }; height: number; forward: { x: number; y: number; z: number } } | null = null;

  sees({ at: { wx, wz }, height, forward: { x, y, z } }: Moved, dt: number): void {
    const { was } = this;
    if (was !== null) {
      this.step = Math.max(this.step, Math.hypot(wx - was.at.wx, wz - was.at.wz) / dt);
      this.up = Math.max(this.up, Math.abs(height - was.height) / dt);
      this.turn = Math.max(this.turn, Math.acos(Math.min(1, x * was.forward.x + y * was.forward.y + z * was.forward.z)) / dt);
    }
    this.was = { at: { wx, wz }, height, forward: { x, y, z } };
  }
}

describe('about its own place, on the island’s own ground', () => {
  it('goes over and round whatever lies there: never in it, never jumping, never spinning, and it gets somewhere', () => {
    const ground = realGround();
    for (const species of ALL) {
      // A hungry hunter looks for something to eat halfway to where it would turn back.
      const { walks, turns, climbs, roams: usual, leash } = MINDS[species].mind, roams = species === BEETLE ? usual : (usual + leash) / 2;
      for (const [name, p] of Object.entries(PLACES)) {
        const home = world(p.wx + 31, p.wz - 17), mind = mindOf(seatOf(species, home, 3)), watch = new Watch(), about = around(ground, [], lightFor(species));
        mind.minds(true);
        let way = 0, deepest = Infinity, farthest = 0, was = { ...home };
        for (let i = 0; i < 40 / TICK; i += 1) {
          mind.step(TICK, 1, about);
          const { moved } = mind;
          way += Math.hypot(moved.at.wx - was.wx, moved.at.wz - was.wz);
          was = { ...moved.at };
          farthest = Math.max(farthest, Math.hypot(moved.at.wx - home.wx, moved.at.wz - home.wz));
          if (i < 30) continue;
          watch.sees(moved, TICK);
          deepest = Math.min(deepest, ground.nearest(moved.at, moved.height, hit).distance);
          expect(Math.hypot(moved.up.x, moved.up.y, moved.up.z)).toBeCloseTo(1, 6);
          expect(moved.up.x * moved.forward.x + moved.up.y * moved.forward.y + moved.up.z * moved.forward.z).toBeCloseTo(0, 6);
        }
        const what = `${species} on ${name}`;
        // Stepping up onto something it is in that for a moment, and as deep as it can climb it.
        expect(deepest, what).toBeGreaterThan(-Math.max(0.25, 0.45 * climbs));
        // Pushed off something it goes a little faster than its legs.
        expect(watch.step, what).toBeLessThan(walks * 1.9);
        expect(watch.up, what).toBeLessThan(Math.max(6, walks * 1.3));
        expect(watch.turn, what).toBeLessThan(turns + 1.5);
        expect(way, what).toBeGreaterThan(walks * 5);
        expect(farthest, what).toBeLessThan(roams + 6);
      }
    }
  });

  it('asks the ground a few times a second while it stands, and never more than about 16 times in a frame while it fights, however fast it is off', () => {
    const ground = counted(realGround());
    for (const species of ALL) for (const p of [PLACES.forest, PLACES.grass]) {
      const home = world(p.wx + 11, p.wz + 23), mind = mindOf(seatOf(species, home, 1)), her: Told = { name: 'a1', what: 'ant', at: world(home.wx + 4, home.wz), height: 0, going: v3(), faces: v3(0, 0, 1), length: 0.45, counts: 1, flies: false, hangsOn: null, standsOn: null };
      mind.minds(true);
      her.height = ground.groundAt(her.at);
      let stood = 0, seconds = 0, most = 0, next = 0;
      for (let i = 0; i < 60 / TICK; i += 1) {
        // Half a minute it is by itself, and then she stands there and bites it whenever it is near.
        const fights = i * TICK > 30;
        ground.asked = 0;
        mind.step(TICK, 1, around(ground, fights ? [her] : [], lightFor(species)));
        expect(mind.asked).toBe(ground.asked);
        most = Math.max(most, ground.asked);
        if (!fights && mind.moved.act === 'stands') {
          stood += ground.asked;
          seconds += TICK;
        }
        if (fights && i * TICK > next) {
          next = i * TICK + 0.8;
          mind.bitten('a1', 'legs', 0.01);
        }
      }
      expect(seconds).toBeGreaterThan(3);
      expect(stood / seconds, species).toBeLessThan(8);
      expect(most, species).toBeLessThanOrEqual(species === CANE ? 16 : 12);
      expect(mind.moved.act).not.toBe('lies');
    }
  });
});

/** The spider does the walking here, for she goes where somebody is, and she has been told of her. */
function toHer(ground: SurfaceWorld, x: number, z: number, n = 0): { readonly stage: Stage; readonly her: Told } {
  const stage = new Stage(SPIDER, { ground, n }), her = stage.puts('a1', x, z);
  stage.step();
  stage.mind.bitten('a1', 'legs', 0);
  return { stage, her };
}

describe('what stands in its way', () => {
  it('is gone round when it is high, and she still gets there', () => {
    const solids = [stem(5, 0, 0.8, 9), stem(5, 2, 0.5, 9), stem(4.6, -1.8, 0.5, 9)], ground = handMade(solids), { stage, her } = toHer(ground, 11, 0);
    let least = Infinity;
    stage.until(() => stage.blows.length > 0, 60, () => {
      const { at: p, height } = stage.mind.moved;
      least = Math.min(least, ground.nearest(p, height + 0.3, hit).distance);
    });
    expect(her.at).toEqual(at(11, 0));
    // Its middle never comes nearer to a stem than half as wide as its trunk, but for a hair.
    expect(least).toBeGreaterThan(MINDS[SPIDER].mind.thick - 0.1);
  });

  it('is gone over when it is low, and it leans as the ground does', () => {
    const ground = handMade([pebble(3, 0, 1.6, 0.4)]), mind = mindOf(seatOf(SPIDER, at(0, 0), 0)), her = [{ name: 'a1', what: 'ant', at: at(12, 0), height: 0, going: v3(), faces: v3(1, 0, 0), length: 0.45, counts: 1, flies: false, hangsOn: null, standsOn: null }];
    mind.minds(true);
    let top = 0, leans = 0, aside = 0;
    for (let i = 0; i < 6 / TICK && place(mind.moved).x < 5.5; i += 1) {
      mind.step(TICK, 1, around(ground, her));
      const { moved } = mind, { x, z } = place(moved);
      top = Math.max(top, moved.height);
      if (x > 1 && x < 5) aside = Math.max(aside, Math.abs(z));
      leans = Math.max(leans, Math.acos(moved.up.y));
    }
    expect(place(mind.moved).x).toBeGreaterThan(5);
    expect(top).toBeGreaterThan(0.25);
    expect(aside).toBeLessThan(1.2);
    expect(leans).toBeGreaterThan(0.1);
  });

  it('leaves it a gap, and it finds that', () => {
    const { stage } = toHer(handMade([...wall(6, -40, 6, 1.2, 8), ...wall(6, 3.4, 6, 40, 8)]), 11, 0), side: number[] = [];
    stage.until(() => stage.blows.length > 0, 120, () => {
      const { x, z } = place(stage.mind.moved);
      if (Math.abs(x - 6) < 0.3) side.push(z);
    });
    // Nowhere else did it come through.
    expect(side.length).toBeGreaterThan(0);
    for (const z of side) expect(z).toBeGreaterThan(1.2);
    for (const z of side) expect(z).toBeLessThan(3.4);
  });

  it('can’t be leapt through: with a wall between them she doesn’t leap, and over a low thing she does', () => {
    const shut = toHer(handMade(wall(2, -14, 2, 14, 12)), 4, 0).stage;
    shut.plays(20, () => expect(place(shut.mind.moved).x).toBeLessThan(2));
    expect(shut.blows).toHaveLength(0);
    expect(shut.acts.filter(({ act }) => act === 'crouches').length).toBeLessThanOrEqual(1);
    const open = toHer(handMade([stem(2, -0.3, 0.2, 0.7), stem(2, 0, 0.2, 0.7), stem(2, 0.3, 0.2, 0.7)]), 4, 0).stage;
    open.until(() => open.blows.length > 0, 20);
  });

  it('is water, and it never sets a foot into it, however near she is', () => {
    const ground = handMade([], (x) => (x > 5 ? -3 : 0), (x) => (x > 5 ? -0.02 : null)), { stage } = toHer(ground, 12, 0);
    let farthest = -Infinity;
    stage.plays(40, () => { farthest = Math.max(farthest, place(stage.mind.moved).x); });
    expect(farthest).toBeLessThan(5);
    expect(farthest).toBeGreaterThan(2);
  });

  it('is a hole, and nobody falls in', () => {
    const ground = handMade([], (x, z) => (Math.hypot(x - 5, z) < 1.8 ? -6 : 0));
    for (const n of [0, 1, 2]) {
      const { stage } = toHer(ground, 10, 0, n);
      stage.until(() => stage.blows.length > 0, 60, () => expect(stage.mind.moved.height).toBeGreaterThan(-0.3));
    }
  });
});

/** The mouths of a nest: where each is, and the way out of it over the ground, one long. */
const mouthsOf = ({ nest }: NestPlace) => nest.plan.mouths.map(({ at: { x, z }, out }) => {
  const long = Math.hypot(out.x, out.z);
  return { wx: nest.at.wx + x, wz: nest.at.wz + z, x: out.x / long, z: out.z / long };
});
/** Is the ground gone there, seen from above? */
const isOpen = ({ nest, heightAt }: NestPlace, wx: number, wz: number): boolean => nest.outside(wx, heightAt(wx, wz), wz) < 0;

describe('a nest', () => {
  it('has holes in it, and it neither walks into one nor over it, nor leaps there, whoever is about and whether or not anybody is near', () => {
    let frames = 0, heads = 0;
    for (const design of [1, 2, 3]) {
      const place = nestPlace(design), { surface, heightAt } = place;
      // Beyond the mouth from where it lives, and right before the mouth, to and fro.
      const spots: readonly ((m: { readonly x: number; readonly z: number }, side: number, t: number) => number)[] = [(_m, side) => -7 * side, (_m, _side, t) => 4 + 3 * Math.sin(t * 0.5)];
      for (const m of mouthsOf(place)) for (const species of ALL) for (const near of [true, false]) for (const side of [1, -1]) for (const [i, spot] of spots.entries()) {
        const mind = mindOf(seatOf(species, world(m.wx + m.x * 9 * side + 2, m.wz + m.z * 9 * side - 1), i + side)), her = somebody('a1', world(m.wx, m.wz));
        mind.minds(near);
        for (let k = 0; k < 20 / TICK; k += 1) {
          const d = spot(m, side, k * TICK);
          her.at = world(m.wx + m.x * d, m.wz + m.z * d);
          her.height = heightAt(her.at.wx, her.at.wz);
          if (k % 60 === 30) mind.bitten('a1', 'legs', 0.005);
          mind.step(TICK, 1, around(surface, [her], lightFor(species)));
          const { act, at: { wx, wz }, forward: { x, z } } = mind.moved;
          if (act === 'leaps') continue;
          frames += 1;
          if (isOpen(place, wx, wz)) throw new Error(`${species} is over a mouth of design ${design}, at '${act}'`);
          if (isOpen(place, wx + x * 0.7, wz + z * 0.7)) heads += 1;
        }
      }
    }
    expect(frames).toBeGreaterThan(50_000);
    // It may look over the rim when it stands there and turns round.
    expect(heads / frames).toBeLessThan(0.01);
  }, 60_000);

  it('may have one living half a metre from its middle, who goes about on its mound and never over a mouth', () => {
    const place = nestPlace(3), { nest, surface } = place;
    for (const species of ALL) {
      let nearest = Infinity;
      for (const n of [0, 1, 2, 3]) {
        const mind = mindOf(seatOf(species, world(nest.at.wx + Math.cos(n * 1.6) * 50, nest.at.wz + Math.sin(n * 1.6) * 50), n)), about = around(surface, [], lightFor(species));
        let way = 0, was = mind.moved.at;
        for (let i = 0; i < 300 / 0.05; i += 1) {
          mind.step(0.05, 1, about);
          const { at: p } = mind.moved;
          way += Math.hypot(p.wx - was.wx, p.wz - was.wz);
          was = p;
          nearest = Math.min(nearest, Math.hypot(p.wx - nest.at.wx, p.wz - nest.at.wz));
          expect(isOpen(place, p.wx, p.wz)).toBe(false);
        }
        expect(way, `${species} ${n}`).toBeGreaterThan(80);
      }
      expect(nearest, species).toBeLessThan(40);
    }
  });

  it('keeps whoever goes into it safe: it stops before the mouth, waits there for a moment and turns back', () => {
    for (const design of [1, 3]) {
      const place = nestPlace(design), { surface, heightAt } = place;
      for (const m of mouthsOf(place)) for (const species of ALL) for (const near of [true, false]) {
        const from = species === BEETLE ? 9.5 : 15, mind = decided(mindOf(seatOf(species, world(m.wx + m.x * from, m.wz + m.z * from), 0))), her = somebody('a1', world(m.wx + m.x * 7, m.wz + m.z * 7)), what = `${species}, design ${design}, ${near ? 'near' : 'far'}`;
        mind.minds(near);
        let down = 0, waited = 0, least = Infinity;
        for (let t = 0; t < 45; t += TICK) {
          // After two seconds she goes in, at 5 cm/s, along the floor of the tunnel.
          const d = Math.max(-5, 7 - Math.max(0, t - 2) * 5);
          her.going.x = d > -5 && t > 2 ? -m.x * 5 : 0;
          her.going.z = d > -5 && t > 2 ? -m.z * 5 : 0;
          her.at = world(m.wx + m.x * d, m.wz + m.z * d);
          her.height = d > 1.5 ? heightAt(her.at.wx, her.at.wz) : surface.groundAt(her.at, her.height + 0.4);
          if (Math.abs(t - 0.5) < TICK / 2) mind.bitten('a1', 'legs', 0.005);
          mind.step(TICK, 1, around(surface, [her], lightFor(species)));
          if (her.height > heightAt(her.at.wx, her.at.wz) - 0.8) continue;
          const { act, at: { wx, wz } } = mind.moved, far = Math.hypot(wx - m.wx, wz - m.wz);
          down += TICK;
          if (down > 0.2) expect(mind.blows, what).toHaveLength(0);
          if (down > 3) expect(mind.after, what).toBeNull();
          if (waited < MINDS[species].mind.lingers - 0.1) {
            least = Math.min(least, far);
            if (act === 'watches' && mind.after === null) waited += TICK;
          }
        }
        // Before it, and not in it.
        expect(least, what).toBeGreaterThan(2);
        expect(least, what).toBeLessThan(species === SPIDER ? 6 : 9);
        expect(waited, what).toBeGreaterThan(MINDS[species].mind.lingers - 0.15);
      }
    }
  }, 60_000);

  it('may open under it, when it is dug anew: it walks out of there and is not caught', () => {
    const { nest, heightAt } = nestPlace(1), [m] = mouthsOf({ nest, heightAt } as NestPlace);
    for (const species of ALL) for (const near of [true, false]) {
      let isDug = false;
      const ground = new CombinedSurface({ heightAt: (p) => heightAt(p.wx, p.wz), get nest() { return isDug ? nest : null; } }, null), mind = mindOf(seatOf(species, world(m.wx, m.wz), 1));
      mind.minds(near);
      for (let i = 0; i < 40 / TICK; i += 1) {
        isDug = i > 60;
        mind.step(TICK, 1, around(ground, [], lightFor(species)));
        const { at: { wx, wz }, height } = mind.moved;
        if (i > 1) expect(height - heightAt(wx, wz), species).toBeGreaterThan(-Math.max(0.4, 0.5 * MINDS[species].mind.climbs));
      }
      expect(Math.hypot(mind.moved.at.wx - m.wx, mind.moved.at.wz - m.wz), `${species} ${near}`).toBeGreaterThan(4);
    }
  });
});

describe('a slope', () => {
  it('is gone up and down and along, with its back to the sky side of it', () => {
    const rise = 0.7, ground = handMade([], (x) => x * rise);
    for (const [x, z] of [[9, 0], [-9, 0], [0, 9]]) {
      const { stage } = toHer(ground, x, z);
      stage.until(() => stage.blows.length > 0, 40, () => {
        const { height } = stage.mind.moved, p = place(stage.mind.moved);
        if (stage.act !== 'leaps') expect(Math.abs(height - p.x * rise), `${stage.act}`).toBeLessThan(0.35);
      });
      const { up } = stage.mind.moved, long = Math.hypot(rise, 1);
      expect(Math.abs(up.x + rise / long)).toBeLessThan(0.1);
      expect(Math.abs(up.y - 1 / long)).toBeLessThan(0.1);
    }
  });
});

describe('ground that isn’t what it was', () => {
  it('comes with a finer survey, higher or lower than before, and it is on it at once and never under it', () => {
    for (const species of ALL) for (const jumps of [14, -9]) {
      let high = 0;
      const ground = handMade([], () => high), stage = new Stage(species, { ground });
      stage.plays(6);
      expect(stage.mind.moved.height).toBeCloseTo(0, 3);
      high = jumps;
      stage.step();
      expect(stage.mind.moved.height, species).toBeCloseTo(jumps, 2);
      stage.plays(2);
      expect(stage.mind.moved.height, species).toBeCloseTo(jumps, 2);
    }
    // In the middle of a leap it comes down on what there is then.
    let high = 0;
    const stage = new Stage(SPIDER, { ground: handMade([], () => high) });
    stage.puts('a1', 3.4, 0);
    stage.until(() => stage.act === 'leaps', 40);
    high = -6;
    stage.until(() => stage.act !== 'leaps', 1);
    stage.plays(0.1);
    expect(stage.mind.moved.height).toBeCloseTo(-6, 2);
  });

  it('isn’t there yet, and it waits for it', () => {
    let isThere = false;
    const stage = new Stage(SPIDER, { ground: handMade([], () => (isThere ? 5 : NaN)) });
    stage.plays(1);
    expect(stage.mind.moved.height).toBe(0);
    isThere = true;
    stage.plays(0.1);
    expect(stage.mind.moved.height).toBeCloseTo(5, 3);
  });
});

describe('nobody near', () => {
  it('and it goes by the bare ground alone and asks nothing dear; near again it comes out of whatever it is in on its own feet', () => {
    // Its place is in the middle of a stone.
    const ground = counted(handMade([pebble(0, 0, 3, 2.5)]));
    for (const species of ALL) {
      const mind = mindOf(seatOf(species, at(0, 0), 5)), about = around(ground, [], lightFor(species)), watch = new Watch();
      ground.asked = 0;
      for (let i = 0; i < 3 / TICK; i += 1) mind.step(TICK, 1, about);
      expect(ground.asked).toBe(0);
      expect(mind.moved.height).toBeCloseTo(0, 3);
      mind.minds(true);
      let free = Infinity;
      for (let i = 0; i < 60 / TICK; i += 1) {
        mind.step(TICK, 1, about);
        watch.sees(mind.moved, TICK);
        if (ground.nearest(mind.moved.at, mind.moved.height + 0.2, hit).distance > 0.05) free = Math.min(free, i * TICK);
      }
      expect(free, species).toBeLessThan(60);
      expect(watch.step, species).toBeLessThan(MINDS[species].mind.walks * 2);
      expect(watch.up, species).toBeLessThan(Math.max(6, MINDS[species].mind.walks * 2));
      // And from then on it stays out.
      const { x, z } = place(mind.moved);
      expect(Math.hypot(x, z)).toBeGreaterThan(2.4);
    }
  });
});

describe('whoever bars its way', () => {
  /** Guardians in a line between it and her. */
  const line = (stage: Stage, her: Told, x: number, zs: readonly number[]): void => { for (const z of zs) stage.bars.push({ at: at(x, z), height: 0, length: 0.45, to: her }); };

  it('is solid for it on foot: it goes round them, and never through', () => {
    const stage = new Stage(SPIDER), her = stage.puts('a1', 13, 0);
    line(stage, her, 5, [-1.6, -0.8, 0, 0.8, 1.6]);
    let least = Infinity;
    stage.until(() => place(stage.mind.moved).x > 6, 40, () => {
      if (stage.act === 'leaps' || stage.act === 'lands') return;
      const { x, z } = place(stage.mind.moved);
      for (const b of stage.bars) least = Math.min(least, Math.hypot(x - (b.at.wx - OX), z - (b.at.wz - OZ)));
    });
    // As near as two so long come to each other: half of both their lengths.
    expect(least).toBeGreaterThan(0.5 * (1.05 + 0.45) - 0.12);
    expect(stage.blows).toHaveLength(0);
  });

  it('keeps nobody in: one who has got past them walks away from them freely', () => {
    const stage = new Stage(SPIDER, { hunger: 0.1, n: 1 }), her = stage.puts('a1', -16, 0);
    // It stands right behind them, on her side, and lets her be.
    line(stage, her, 0.5, [-0.8, 0, 0.8]);
    const free = new Stage(SPIDER, { hunger: 0.1, n: 1 });
    free.puts('a1', -16, 0);
    stage.temper = free.temper = 0;
    stage.plays(30);
    free.plays(30);
    // Once outside it is nudged on by a hair, for that way they do bar it.
    const { x, z } = place(stage.mind.moved), without = place(free.mind.moved);
    expect(Math.hypot(without.x, without.z)).toBeGreaterThan(5);
    expect(Math.hypot(x - without.x, z - without.z)).toBeLessThan(0.1);
  });

  it('is leapt over or come down on, and stops no charge', () => {
    const stage = new Stage(SPIDER), her = stage.puts('a1', 4.2, 0);
    stage.puts('g1', 2.4, 0);
    line(stage, her, 2.4, [0]);
    stage.until(() => stage.blows.length > 0, 20);
    expect(['g1', 'a1']).toContain(stage.blows[0].on);
    const beetle = new Stage(BEETLE);
    beetle.step();
    const { x, z } = beetle.mind.moved.forward, foe = beetle.puts('a1', x * 5, z * 5);
    beetle.puts('g1', x * 3, z * 3);
    beetle.bars.push({ at: at(x * 3, z * 3), height: 0, length: 0.45, to: foe });
    beetle.mind.bitten('a1', 'legs', 0.01);
    beetle.until(() => beetle.blows.length > 0, 6);
    expect(beetle.blows[0]).toMatchObject({ on: 'g1', attack: 'clamp' });
  });
});

describe('how fast it goes', () => {
  it('is never more than its legs can do', () => {
    // More than about 12 cm/s and most of the jumping spider's feet are in the air at once, and the beetle's at 8.8 (`hunters/moves.ts`). Those who run have a gait for it, and nothing but their rush is faster than they get away.
    const most: Readonly<Record<HunterKey, number>> = { 'jumping-spider': 12, 'stag-beetle': 9, 'wolf-spider': WOLVES.mind.flees + 0.5, 'cane-spider': CANES.mind.flees + 0.5, 'ant-mimic': MIMICS.mind.flees + 0.5 }, rushes: readonly Act[] = ['leaps', 'lands', 'darts', 'lunges'];
    for (const species of ALL) for (const n of [0, 1]) {
      const stage = new Stage(species, { n }), her = stage.puts('a1', 10, 0);
      let fastest = 0, a = 0;
      stage.plays(40, () => {
        // She comes and goes, and bites it now and then.
        a += stage.dt * 0.7;
        const { wx, wz } = stage.mind.moved.at, r = 3 + 2.5 * Math.sin(a * 0.9);
        her.at = at(wx - OX + Math.cos(a) * r, wz - OZ + Math.sin(a) * r);
        if (Math.floor(stage.t) !== Math.floor(stage.t - stage.dt)) stage.mind.bitten('a1', 'legs', 0.01);
        // In the frame in which it meets somebody it is still as fast as it came.
        if (!rushes.includes(stage.act) && (species === BEETLE || stage.act !== 'charges') && stage.mind.moved.since > 0.05) fastest = Math.max(fastest, stage.mind.moved.speed);
      });
      expect(fastest, species).toBeGreaterThan(2);
      expect(fastest, species).toBeLessThan(most[species]);
    }
  });
});
