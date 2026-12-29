/**
 * How the jumping spider and the stag beetle move, what of them can be bitten, held on to and stood on, and what is left of a dead one. Their shapes and skins are in `hunterBodies.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import hunters from '../../src/game/data/hunters.json';
import { newSeat } from '../../src/game/fight/quarry';
import { DREGS, FOODS } from '../../src/game/forage/foods';
import { SolidList } from '../../src/game/ground/solidBox';
import { solidDistance } from '../../src/game/ground/surface';
import { packLine, readLine, unpackLine } from '../../src/game/harvest/carcass';
import { evenParts, isGone, partAt, PARTS, sharesOf, takeParts } from '../../src/game/harvest/parts';
import { HUNTERS, LEAST_SIGN, SIGNS } from '../../src/game/hunters/acts';
import type { Act, HunterKey, Zone } from '../../src/game/hunters/contract';
import { STANDS } from '../../src/game/hunters/feet';
import { KINDS } from '../../src/game/hunters/kinds';
import { Moves } from '../../src/game/hunters/moves';
import { hardenBody, isPlace, layPlaces, mouthAt, PLACES_ON, roomFor, seatAt, zoneOf } from '../../src/game/hunters/places';
import { AHEAD, LIES, NOD, RISE, TILT, WAG } from '../../src/game/hunters/posture';
import { heightOf, lieOf, lineOf, Remains } from '../../src/game/hunters/remains';
import { hipOf } from '../../src/game/hunters/rig';
import { v3 } from '../../src/game/vec';
import { BEETLE, BOTH, DOES, FLAT, LUMPY, One, SPIDER, TICK, X, Z, type Ground } from './huntersRig';

const settled = (species: HunterKey, ground: Ground = FLAT): One => new One(species, ground).play('stands', 0.6);
const far = (a: ArrayLike<number>, b: ArrayLike<number>): number => {
  let most = 0;
  for (let i = 0; i < a.length; i += 3) most = Math.max(most, Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]));
  return most;
};
/** How high each of its feet is over what it stands on, cm, as it is drawn. */
const heights = (one: One): number[] => one.moves.kind.legs.map((_, i) => {
  const p = one.foot(i, v3());
  return one.floor.gap(p.x, p.y, p.z);
});

describe('what they are at', () => {
  it('has a posture of its own for every act, and only for its own', () => {
    for (const species of BOTH) {
      const held = new Map<Act, Float64Array>();
      for (const act of DOES[species]) {
        const lasts = HUNTERS[species].acts[act];
        held.set(act, settled(species).play(act, lasts === undefined ? 1 : lasts * 0.5).moves.rig.p.slice());
      }
      for (const [a, p] of held) for (const [b, q] of held) if (a < b) expect(far(p, q), `${species}: ${a} is ${b}`).toBeGreaterThan(a === 'dies' && b === 'lies' ? 0.02 : 0.04);
    }
    // What only the other one does it doesn't know, and stands there.
    const one = settled(SPIDER).play('rears', 0.5);
    expect(one.moves.now[RISE]).toBeCloseTo(0, 2);
    expect([...one.moves.rig.p].every(Number.isFinite)).toBe(true);
  });

  it('lasts as long as data/hunters.json says, and comes to an end where the next thing can begin', () => {
    for (const species of BOTH) {
      expect(HUNTERS[species]).toEqual(hunters[species]);
      // What has a length is an act of its own, and what has none goes on.
      for (const act of Object.keys(hunters[species].acts)) expect(DOES[species]).toContain(act);
      for (const act of ['stands', 'walks', 'watches', 'staggers', 'lies', 'sleeps'] as const) expect(HUNTERS[species].acts[act]).toBeUndefined();
      for (const act of ['bites', 'clamps', 'tosses', 'lands', 'shakes', 'flinches'] as const) {
        if (!DOES[species].includes(act)) continue;
        const { now } = settled(species).play(act).moves;
        // It stands again, near enough.
        expect(Math.abs(now[RISE]), act).toBeLessThan(0.02);
        expect(Math.abs(now[AHEAD]), act).toBeLessThan(0.02);
        expect(Math.abs(now[NOD]), act).toBeLessThan(0.06);
        expect(Math.abs(now[WAG]), act).toBeLessThan(0.04);
      }
    }
    // Off its feet: a leap ends with all eight near the ground, and dying as one lies.
    expect(Math.max(...heights(settled(SPIDER).play('crouches').play('leaps')))).toBeLessThan(0.12);
    for (const species of BOTH) {
      const one = settled(species).play('dies'), was = one.moves.rig.p.slice();
      expect(one.moves.now[LIES]).toBeCloseTo(1, 3);
      expect(Math.abs(one.moves.now[TILT])).toBeGreaterThan(2.6);
      expect(far(one.play('lies', 0.5).moves.rig.p, was)).toBeLessThan(0.02);
    }
  });

  it('gives a sign before it strikes: long, big, and out of reach of anybody', () => {
    for (const species of BOTH) expect(HUNTERS[species].acts[SIGNS[species]]).toBeGreaterThanOrEqual(LEAST_SIGN);
    const jaws = (one: One): { ahead: number; high: number } => {
      const p = v3();
      mouthAt(one.moves, p);
      return { ahead: p.z - Z - one.z, high: p.y };
    };
    for (const species of BOTH) {
      const one = settled(species), stood = jaws(one), sign = SIGNS[species], shown: number[] = [];
      let nearest = -Infinity;
      one.play(sign, undefined, { each: () => {
        nearest = Math.max(nearest, jaws(one).ahead);
        // Both front feet are up in the air, well over its back.
        if (Math.min(heights(one)[0], heights(one)[1]) > 0.5) shown.push(one.moved.since);
      } });
      expect(nearest, species).toBeLessThan(stood.ahead + 0.05);
      expect(shown[0], species).toBeLessThan(0.3);
      expect(shown.length * TICK, species).toBeGreaterThan(0.45);
      if (species === BEETLE) expect(jaws(settled(species).play(sign, 0.55)).high).toBeGreaterThan(stood.high + 0.6);
    }
  });

  it('flows from one thing into the next, whichever comes after which', () => {
    // Nobody rises from the dead, and nobody lies dead who hasn't died.
    const happens = (a: Act, b: Act): boolean => a !== 'lies' && (a !== 'dies' || b === 'lies') && (b !== 'lies' || a === 'dies');
    for (const species of BOTH) {
      for (const a of DOES[species]) for (const b of DOES[species]) {
        if (!happens(a, b)) continue;
        const one = settled(species).play(a, a === 'dies' ? undefined : Math.min(0.6, HUNTERS[species].acts[a] ?? 0.6)), { p } = one.moves.rig, was = p.slice();
        let most = 0;
        one.play(b, Math.min(1.7, HUNTERS[species].acts[b] ?? 0.5), { each: () => {
          most = Math.max(most, far(p, was));
          was.set(p);
        } });
        // Her hind legs straighten in the frame she is off. Anything else goes no faster than a leg does.
        expect(most, `${species}: ${a}, then ${b}`).toBeLessThan(b === 'leaps' ? 0.45 : 0.42);
      }
    }
  });

  it('looks at whoever is there', () => {
    for (const species of BOTH) {
      const faces = (side: number): number => {
        const one = new One(species);
        one.target = v3(X + side * 2, 0.1, Z + 2.5);
        one.play('stands', 0.3).play('watches', 0.8);
        const head = species === SPIDER ? 0 : 2;
        return one.moves.rig.r[head * 9 + 6];
      };
      expect(faces(1)).toBeGreaterThan(0.25);
      expect(faces(-1)).toBeLessThan(-0.25);
    }
  });
});

describe('its feet', () => {
  const slope = (deg: number, across = false): Ground => (x, z) => (across ? x : z) * Math.tan((deg * Math.PI) / 180);
  const grounds: Readonly<Record<string, Ground>> = { flat: FLAT, lumpy: LUMPY, 'up 40°': slope(40), 'down 60°': slope(-60), 'across 45°': slope(45, true) };

  it('stand where they stand: none slides, whatever it is at and whatever is under it', () => {
    const at = v3();
    for (const species of BOTH) for (const [name, ground] of Object.entries(grounds)) for (const act of DOES[species]) {
      const one = new One(species, ground), { legs } = one.moves.kind, was = new Float64Array(legs.length * 3).fill(NaN);
      if (name === 'lumpy') for (let k = 0; k < 6; k += 1) one.solids.push({ shape: 'ellipsoid', kind: 'rock', x: X + (k % 2 === 0 ? 0.4 : -0.4), y: 0, z: Z + 0.8 * k, rx: 0.3, ry: 0.2, rz: 0.3, up: v3(0, 1, 0), side: v3(1, 0, 0) });
      let slid = 0;
      const each = (): void => legs.forEach((_, i) => {
        one.foot(i, at);
        if (one.moves.feet.mode[i] !== STANDS) was[i * 3] = NaN;
        else {
          if (Number.isFinite(was[i * 3])) slid = Math.max(slid, Math.hypot(at.x - was[i * 3], at.y - was[i * 3 + 1], at.z - was[i * 3 + 2]));
          was.set([at.x, at.y, at.z], i * 3);
        }
      });
      one.play('stands', 0.4, { each }).play(act, HUNTERS[species].acts[act] ?? 1.5, { each });
      // A thirtieth of a millimetre in a frame.
      expect(slid, `${species} ${act}, ${name}`).toBeLessThan(0.003);
    }
  });

  it('stand on what is there: soil, a stone, a steep bank', () => {
    for (const species of BOTH) for (const ground of Object.values(grounds)) {
      const one = new One(species, ground), { sole } = one.moves.kind.gait;
      one.solids.push({ shape: 'ellipsoid', kind: 'rock', x: X + 0.5, y: ground(0.5, 0.5), z: Z + 0.5, rx: 0.35, ry: 0.22, rz: 0.4, up: v3(0, 1, 0), side: v3(1, 0, 0) });
      one.play('stands', 0.5);
      // Beside a stone it is nearer to that than to what it stands on.
      heights(one).forEach((h, i) => {
        if (one.moves.feet.mode[i] !== STANDS) return;
        expect(h).toBeGreaterThan(-0.002);
        expect(h).toBeLessThan(sole + 0.004);
      });
    }
  });

  it('take turns: it never hangs in the air at a walk, and every foot goes on', () => {
    for (const species of BOTH) {
      const one = settled(species), { mode, legs } = one.moves.feet, steps = new Int32Array(legs.length), was = mode.slice();
      let fewest = Infinity;
      one.play('walks', 3, { speed: 4, each: () => {
        fewest = Math.min(fewest, mode.reduce((n, m) => n + (m === STANDS ? 1 : 0), 0));
        mode.forEach((m, i) => { if (m !== was[i] && m === STANDS) steps[i] += 1; });
        was.set(mode);
      } });
      expect(fewest, species).toBeGreaterThanOrEqual(legs.length === 8 ? 3 : 2);
      expect(Math.min(...steps), species).toBeGreaterThan(5);
      expect(Math.max(...steps) - Math.min(...steps), species).toBeLessThan(6);
    }
  });

  it('has nothing in it that is no number, at any slope, on a wall, upside down, and put somewhere else', () => {
    for (const species of BOTH) {
      const one = new One(species), ways = [v3(0, 1, 0), v3(1, 0, 0), v3(0, 0, 1), v3(0, -1, 0), v3(0.5, 0.5, -Math.SQRT1_2), v3(0, 0.001, -1)];
      let n = 0;
      for (const up of ways) for (const act of DOES[species]) {
        const forward = Math.abs(up.z) < 0.9 ? v3(0, 0, 1) : v3(1, 0, 0);
        n += 1;
        // It faces along its own up as well: whoever says that is no help, and it mustn't matter.
        for (let k = 0; k < 6; k += 1) one.moves.step({ ...one.moved, at: world(X + n * (k === 3 ? 40 : 0.1), Z), up, forward: k === 5 ? up : forward, act, since: k * TICK, along: k / 6, looks: k === 2 ? v3(X, 0, Z) : null }, one.floor, k === 4 ? 0 : TICK);
        for (const list of [one.moves.rig.p, one.moves.rig.r, one.moves.now, one.moves.feet.at]) expect(list.every(Number.isFinite), `${species} ${act}`).toBe(true);
      }
    }
  });
});

describe('where on it what is', () => {
  const laid = (one: One): Float64Array => {
    const into = roomFor(one.species);
    layPlaces(one.moves, into);
    return into;
  };

  it('has places with the same number and the same part for everybody, always', () => {
    // Two phones and the host have to agree on these. Whoever changes one of them changes what an old bite meant.
    const told = (species: HunterKey): string => {
      const runs: string[] = [];
      for (let place = 1, zone: Zone | null = null, from = 1; place <= PLACES_ON[species] - 1; place += 1) {
        const now = place < PLACES_ON[species] - 1 ? zoneOf(species, place) : null;
        if (now === zone) continue;
        if (zone !== null) runs.push(`${zone} ${from}-${place - 1}`);
        zone = now;
        from = place;
      }
      return runs.join(', ');
    };
    expect(PLACES_ON).toEqual({ 'jumping-spider': 64, 'stag-beetle': 65 });
    expect(told(SPIDER)).toBe('front 1-2, middle 3-4, back 5-8, weak 9-12, back 13-16, middle 17-18, front 19-22, middle 23-24, back 25-28, weak 29-30, legs 31-62');
    expect(told(BEETLE)).toBe('front 1-3, middle 4-6, weak 7-7, back 8-19, weak 20-20, middle 21-23, front 24-29, middle 30-32, weak 33-33, back 34-39, legs 40-63');
    for (const species of BOTH) {
      expect(Object.keys(HUNTERS[species].zones).sort()).toEqual(['back', 'front', 'legs', 'middle', 'weak']);
      // The first number and the last are no places, as with a worm.
      for (const none of [0, PLACES_ON[species] - 1, -1, 2.5, NaN]) expect(isPlace(species, none)).toBe(false);
      expect(seatAt(settled(species).moves, roomFor(species), 0, newSeat())).toBe(false);
    }
  });

  it('goes with the body: a place on a leg goes where the leg goes', () => {
    for (const species of BOTH) {
      const one = settled(species), before = laid(one), { length: many } = one.moves.kind.legs, front = Array.from({ length: 8 }, (_, i) => PLACES_ON[species] - 1 - many * 2 - 4 + i);
      const after = laid(one.play(SIGNS[species], HUNTERS[species].acts[SIGNS[species]]! * 0.6));
      for (const p of front) expect(zoneOf(species, p)).toBe('legs');
      expect(Math.max(...front.map((p) => after[(p - 1) * 4 + 1] - before[(p - 1) * 4 + 1]))).toBeGreaterThan(0.4);
      // How a place lies is told in three ways square to each other, and it is the size of its owner.
      const seat = newSeat(), big = laid(new One(species, FLAT, `i:${species}:1.2.0`, 1.4).play('stands', 0.6));
      for (let p = 1; p <= PLACES_ON[species] - 2; p += 1) {
        expect(seatAt(one.moves, after, p, seat)).toBe(true);
        const { x, y, z } = seat;
        for (const [a, b] of [[x, y], [y, z], [z, x]]) expect(a.x * b.x + a.y * b.y + a.z * b.z).toBeCloseTo(0, 6);
        for (const a of [x, y, z]) expect(Math.hypot(a.x, a.y, a.z)).toBeCloseTo(1, 6);
        expect(big[(p - 1) * 4 + 3]).toBeCloseTo(before[(p - 1) * 4 + 3] * 1.4, 6);
      }
    }
  });

  it('has near together what is near by number, so that nobody holds on in the same spot as somebody else', () => {
    for (const species of BOTH) {
      const p = laid(settled(species)), n = PLACES_ON[species] - 2;
      let many = 0;
      for (let i = 1; i < n; i += 1) if (Math.hypot(p[i * 4] - p[i * 4 - 4], p[i * 4 + 1] - p[i * 4 - 3], p[i * 4 + 2] - p[i * 4 - 2]) > 0.5) many += 1;
      // Only from the foot of one leg to the hip of the next is it farther.
      expect(many).toBeLessThanOrEqual(KINDS[species].legs.length + 2);
    }
  });

  it('knows where its jaws are, and that they strike ahead', () => {
    const strikes = { 'jumping-spider': 'bites', 'stag-beetle': 'clamps' } as const;
    for (const species of BOTH) {
      const one = settled(species), p = v3(), stood = mouthAt(one.moves, p), ahead = p.z;
      let most = ahead;
      expect(stood).toBeGreaterThan(0.1);
      expect(p.z - Z).toBeGreaterThan(KINDS[species].long * 0.4);
      expect(Math.abs(p.x - X)).toBeLessThan(0.05);
      one.play(strikes[species], undefined, { each: () => {
        mouthAt(one.moves, p);
        most = Math.max(most, p.z);
        expect(p.y).toBeGreaterThan(0);
      } });
      expect(most - ahead).toBeGreaterThan(0.08);
    }
  });

  it('is solid where it is, for whoever climbs it or walks round it', () => {
    for (const species of BOTH) {
      const one = settled(species), list = new SolidList(), { eggs, legs } = one.moves.kind, near = hardenBody(one.moves, X, 0.2, Z, 5, list);
      expect(near).toBe(eggs.length + legs.length * 3);
      expect(list.solids).toHaveLength(near);
      // Its places lie in what is solid, and its feet end on the ground.
      const p = laid(one), out = v3();
      for (let i = 0; i < p.length; i += 4) expect(Math.min(...list.solids.map((s) => solidDistance(s, p[i], p[i + 1], p[i + 2], out)))).toBeLessThan(0.02);
      // Nothing of one that is far off.
      expect(hardenBody(one.moves, X + 20, 0, Z, 5, new SolidList())).toBe(0);
    }
  });
});

describe('one that is dead', () => {
  const dead = (species: HunterKey, ground: Ground = FLAT): One => settled(species, ground).play('dies').play('lies', 0.6);

  it('lies on the ground on its back, with nothing of it in the ground', () => {
    for (const species of BOTH) for (const ground of [FLAT, LUMPY, ((x) => x * 0.6) as Ground]) {
      const one = dead(species, ground), { rig, kind, frame } = one.moves, p = v3();
      expect(rig.r[4] * frame.y.y).toBeLessThan(-0.6);
      let low = Infinity;
      for (const { on, at, r } of kind.eggs) {
        const s = new Float64Array(3);
        rig.carry(on, at[0], at[1], at[2], s);
        low = Math.min(low, s[1] - r[1]);
      }
      // Its back is on the ground, or no farther off than its own legs lift it.
      expect(low, species).toBeGreaterThan(-0.05);
      expect(low, species).toBeLessThan(0.12);
      kind.legs.forEach((leg, i) => {
        for (const j of [leg.joint + 1, leg.joint + 2]) {
          one.moves.world(rig.p, j * 3, p);
          expect(one.floor.gap(p.x, p.y, p.z)).toBeGreaterThan(ground === LUMPY ? -0.1 : 0);
        }
        one.foot(i, p);
        expect(one.floor.gap(p.x, p.y, p.z)).toBeGreaterThan(ground === LUMPY ? -0.1 : -0.01);
      });
    }
  });

  it('is laid there again from two points, on any phone', () => {
    for (const species of BOTH) for (const ground of [FLAT, LUMPY, ((_x, z) => z * 0.5) as Ground]) {
      const one = new One(species, ground);
      one.heading = 1.1;
      one.x = 0.7;
      one.play('stands', 0.4).play('dies').play('lies', 1);
      const line = readLine(packLine(lineOf(one.moves)));
      expect(line).not.toBeNull();
      const { at, up, forward } = lieOf(unpackLine(line!), one.floor), other = new Moves(KINDS[species], one.moves.name, 1);
      other.step({ ...one.moved, act: 'lies', at: world(at.x, at.z), height: at.y, up, forward }, one.floor, 0);
      const a = v3(), b = v3();
      // Every joint within a millimetre, but on lumps, where it matters more which one is under it.
      for (let j = 0; j < one.moves.rig.p.length; j += 3) {
        one.moves.world(one.moves.rig.p, j, a);
        other.world(other.rig.p, j, b);
        expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), one.moves.kind.joints[j / 3].name).toBeLessThan(ground === LUMPY ? 0.16 : 0.1);
      }
    }
  });

  it('is eaten to the last bite, wherever somebody bites it', () => {
    const most = FOODS.meat.holds;
    for (const species of BOTH) for (const way of ['one end first', 'the middle first', 'here and there', 'evenly']) {
      const one = dead(species), remains = new Remains(one.moves), solids: number[] = [];
      let parts = evenParts(most), left = most, bites = 0, lastLegs = one.moves.kind.legs.length;
      remains.look();
      expect(remains.spots.length).toBeGreaterThanOrEqual(PARTS);
      while (left >= DREGS) {
        const { spots } = remains, shares = sharesOf(parts, most);
        // As long as there is anything of it there is a place to get at it.
        expect(spots.length, `${left} left`).toBeGreaterThan(0);
        expect(new Set(spots.map((s) => s.along)).size).toBe(spots.length);
        for (const { at, out, middle, round, along } of spots) {
          expect([at.x, at.y, at.z, out.x, out.y, out.z, middle.x, middle.y, middle.z, round].every(Number.isFinite)).toBe(true);
          expect(at.y).toBeGreaterThan(0);
          expect(at.y).toBeLessThan(0.75);
          expect(round).toBeGreaterThan(0);
          expect(shares[partAt(along)]).toBeGreaterThan(0);
        }
        // What is left lies on the ground, and is no higher than there is of it.
        remains.left.forEach((high, p) => { if (isGone(shares[p])) expect(high).toBeLessThan(spots.length === 1 ? 0.1 : 0); });
        const bite = way === 'one end first' ? spots[0] : way === 'the middle first' ? spots[spots.length >> 1] : spots[(bites * 7) % spots.length], takes = Math.min(left, 23);
        parts = way === 'evenly' ? evenParts(left - takes) : takeParts(parts, takes, bite.along);
        left = parts.reduce((s, v) => s + v, 0);
        bites += 1;
        remains.wear(sharesOf(parts, most));
        one.play('lies', TICK);
        remains.look();
        const legs = remains.legs.reduce((n, v) => n + v, 0), list = new SolidList();
        expect(legs).toBeLessThanOrEqual(lastLegs);
        lastLegs = legs;
        solids.push(hardenBody(one.moves, X, 0, Z, 5, list, remains));
        expect(bites).toBeLessThan(200);
      }
      expect(lastLegs).toBe(0);
      expect(solids[solids.length - 1]).toBe(0);
      expect(solids[0]).toBeGreaterThan(solids[solids.length >> 1]);
    }
  });

  it('comes apart, and every piece of it lies on the ground', () => {
    for (const species of BOTH) {
      const one = dead(species), remains = new Remains(one.moves), lowest = (from: number, to: number): number => Math.min(...remains.spots.filter((s) => s.along * PARTS > from && s.along * PARTS < to).map((s) => s.middle.y - s.round));
      remains.look();
      // Whole, its end is held up by the rest of it.
      expect(remains.sinks.every((v) => v === 0)).toBe(true);
      expect(lowest(14, 16)).toBeGreaterThan(0.03);
      remains.wear(Array.from({ length: PARTS }, (_, p) => (p > 8 && p < 14 ? 0 : 1)));
      one.play('lies', TICK);
      remains.look();
      for (const low of [lowest(0, 9), lowest(14, 16)]) {
        expect(low).toBeLessThan(0.02);
        expect(low).toBeGreaterThan(-0.01);
      }
      // Stiff as it is, that piece goes down as one.
      expect(remains.sinks[15]).toBeGreaterThan(0.03);
      expect(remains.sinks[14]).toBe(remains.sinks[15]);
    }
  });

  it('is as high as there is left of it', () => {
    expect(heightOf(1)).toBeCloseTo(1, 9);
    expect(heightOf(0.5)).toBeCloseTo(0.5, 9);
    expect(heightOf(0)).toBeCloseTo(0, 9);
    for (let s = 0; s < 1; s += 0.1) expect(heightOf(s + 0.1)).toBeGreaterThan(heightOf(s));
  });
});

describe('its legs', () => {
  it('are never longer or shorter than they are', () => {
    for (const species of BOTH) {
      const one = settled(species), { rig, kind } = one.moves, hip = new Float64Array(3), tip = new Float64Array(3);
      for (const act of DOES[species]) one.play(act, 0.3, { each: () => kind.legs.forEach((leg) => {
        const { joint: j, long: [a, b, c] } = leg, d = (p: number, q: number): number => Math.hypot(rig.p[p * 3] - rig.p[q * 3], rig.p[p * 3 + 1] - rig.p[q * 3 + 1], rig.p[p * 3 + 2] - rig.p[q * 3 + 2]);
        expect(d(j, j + 1)).toBeCloseTo(a, 6);
        expect(d(j + 1, j + 2)).toBeCloseTo(b, 6);
        rig.spot(j + 2, 0, 0, c, tip);
        expect(Math.hypot(tip[0] - rig.p[j * 3 + 6], tip[1] - rig.p[j * 3 + 7], tip[2] - rig.p[j * 3 + 8])).toBeCloseTo(c, 6);
        // And hang on its body where they always do, but for one that rolls over its legs and is lifted by them.
        hipOf(rig, leg, hip);
        expect(Math.hypot(hip[0] - rig.p[j * 3], hip[1] - rig.p[j * 3 + 1], hip[2] - rig.p[j * 3 + 2])).toBeLessThan(1e-9);
      }) });
    }
  });
});
