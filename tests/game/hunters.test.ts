/**
 * How the animals that fight back move, what of them can be bitten, held on to and stood on, and what is left of a dead one. Their shapes and skins are in `hunterBodies.test.ts`.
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
import { BODIES, LEAST_SIGN, SIGNS } from '../../src/game/hunters/acts';
import type { Act, BodyKey, Zone } from '../../src/game/hunters/contract';
import { STANDS } from '../../src/game/hunters/feet';
import { KINDS } from '../../src/game/hunters/kinds';
import { Moves } from '../../src/game/hunters/moves';
import { hardenBody, isPlace, layPlaces, mouthAt, PLACES_ON, roomFor, seatAt, zoneOf } from '../../src/game/hunters/places';
import { AHEAD, LIES, NOD, RISE, TILT, WAG } from '../../src/game/hunters/posture';
import { heightOf, lieOf, lineOf, Remains } from '../../src/game/hunters/remains';
import { hipOf } from '../../src/game/hunters/rig';
import { ABDOMEN } from '../../src/game/hunters/spider/frame';
import { v3, type Vec3 } from '../../src/game/vec';
import { ALL, BEETLE, CANE, CELLAR, DOES, FLAT, GOES, GRASS, LIKE, LUMPY, MIMIC, One, ORB, SPIDER, TICK, WIDOW, WOLF, X, Z, type Ground } from './huntersRig';

const settled = (species: BodyKey, ground: Ground = FLAT): One => new One(species, ground).play('stands', 0.6);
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
    for (const species of ALL) {
      const held = new Map<Act, Float64Array>();
      for (const act of DOES[species]) {
        const lasts = BODIES[species].acts[act];
        held.set(act, settled(species).play(act, lasts === undefined ? 1 : lasts * 0.5).moves.rig.p.slice());
      }
      for (const [a, p] of held) for (const [b, q] of held) if (a < b) expect(far(p, q), `${species}: ${a} is ${b}`).toBeGreaterThan((a === 'dies' && b === 'lies' ? 0.02 : 0.04) * LIKE[species]);
    }
    // What only the other one does it doesn't know, and stands there.
    const one = settled(SPIDER).play('rears', 0.5);
    expect(one.moves.now[RISE]).toBeCloseTo(0, 2);
    expect([...one.moves.rig.p].every(Number.isFinite)).toBe(true);
  });

  it('lasts as long as data/hunters.json says, and comes to an end where the next thing can begin', () => {
    for (const species of ALL) {
      expect(BODIES[species]).toEqual(hunters[species]);
      // What has a length is an act of its own, and what has none goes on.
      for (const act of Object.keys(hunters[species].acts)) expect(DOES[species]).toContain(act);
      for (const act of ['stands', 'walks', 'watches', 'staggers', 'lies', 'sleeps'] as const) expect(BODIES[species].acts[act]).toBeUndefined();
      for (const act of ['bites', 'clamps', 'tosses', 'lands', 'shakes', 'flinches'] as const) {
        if (!DOES[species].includes(act)) continue;
        const { now } = settled(species).play(act).moves;
        // It stands again, near enough.
        expect(Math.abs(now[RISE]), act).toBeLessThan(0.02 * LIKE[species]);
        expect(Math.abs(now[AHEAD]), act).toBeLessThan(0.02 * LIKE[species]);
        expect(Math.abs(now[NOD]), act).toBeLessThan(0.06);
        expect(Math.abs(now[WAG]), act).toBeLessThan(0.04);
      }
    }
    // Off its feet: a leap ends with all eight near the ground, and dying as one lies.
    expect(Math.max(...heights(settled(SPIDER).play('crouches').play('leaps')))).toBeLessThan(0.12);
    for (const species of ALL) {
      const one = settled(species).play('dies'), was = one.moves.rig.p.slice();
      expect(one.moves.now[LIES]).toBeCloseTo(1, 3);
      expect(Math.abs(one.moves.now[TILT])).toBeGreaterThan(2.6);
      expect(far(one.play('lies', 0.5).moves.rig.p, was)).toBeLessThan(0.02 * LIKE[species]);
    }
  });

  it('gives a sign before it strikes: long, big, and out of reach of anybody', () => {
    for (const species of ALL) expect(BODIES[species].acts[SIGNS[species]]).toBeGreaterThanOrEqual(LEAST_SIGN);
    const jaws = (one: One): { ahead: number; high: number } => {
      const p = v3();
      mouthAt(one.moves, p);
      return { ahead: p.z - Z - one.z, high: p.y };
    };
    /** How high her shield is over the ground, cm: a spider's first joint is in the middle of her front, and the top of that a little over it. */
    const back = (one: One): number => one.moves.rig.p[1] + 0.2;
    /** And how high the end of her abdomen is. */
    const end = (one: One): number => {
      const { rig, kind: { long } } = one.moves, at = new Float64Array(3);
      rig.carry(1, 0, 0.1, -long / 2, at);
      return at[1];
    };
    /** How far apart two of its feet are, cm. */
    const apart = (one: One, i: number, k: number): number => {
      const a = one.foot(i, v3()), b = one.foot(k, v3());
      return Math.hypot(a.x - b.x, a.z - b.z);
    };
    /** What there is to be seen of it. */
    const shows: Readonly<Record<BodyKey, (one: One) => boolean>> = {
      // Both front feet are up in the air, well over its back.
      'jumping-spider': (one) => Math.min(...heights(one).slice(0, 2)) > 0.5,
      'stag-beetle': (one) => Math.min(...heights(one).slice(0, 2)) > 0.5,
      // Four of them, the first two as high as she is long.
      'wolf-spider': (one) => Math.min(...heights(one).slice(0, 2)) > 2.2 && Math.min(...heights(one).slice(2, 4)) > 1.2,
      // She is flat on the ground, or she has got up, twice as high as she stands.
      'cane-spider': (one) => back(one) < 0.6 || (back(one) > 1.2 && Math.min(...heights(one).slice(0, 2)) > 1.4),
      // Her abdomen stands up, three times as high as she is otherwise, and she has no feelers any more.
      'ant-mimic': (one) => end(one) > 0.29 && Math.max(...heights(one).slice(0, 2)) < 0.07,
      // She has got up on all her feet, close together, and her ball is tipped forward.
      'black-widow': (one) => one.moves.rig.p[1] > 0.5 && end(one) < one.moves.rig.p[1] - 0.05,
      // Her legs lie by twos, and she is thrown half a centimetre up and down again.
      'orb-weaver': (one) => one.moves.rig.p[1] > 0.34 && apart(one, 0, 2) < 0.6 && apart(one, 1, 3) < 0.6,
      // Her body goes round and round, half as far off her place as she is long.
      'cellar-spider': (one) => Math.hypot(one.moves.rig.p[0], one.moves.rig.p[2] - one.moves.kind.joints[0].at[2]) > 0.3,
      // One of her first feet is up off the sheet, and the other is about to be: they beat it in turn.
      'grass-spider': (one) => Math.max(...heights(one).slice(0, 2)) > 0.17,
    };
    for (const species of ALL) {
      const one = settled(species), stood = jaws(one), sign = SIGNS[species], shown: number[] = [];
      let nearest = -Infinity;
      one.play(sign, undefined, { each: () => {
        nearest = Math.max(nearest, jaws(one).ahead);
        if (shows[species](one)) shown.push(one.moved.since);
      } });
      expect(nearest, species).toBeLessThan(stood.ahead + 0.05 * LIKE[species]);
      expect(shown[0], species).toBeLessThan(0.3);
      expect(shown.length * TICK, species).toBeGreaterThan(0.45);
      if (species === BEETLE) expect(jaws(settled(species).play(sign, 0.55)).high).toBeGreaterThan(stood.high + 0.6);
    }
  });

  it('flows from one thing into the next, whichever comes after which', () => {
    // Nobody rises from the dead, and nobody lies dead who hasn't died.
    const happens = (a: Act, b: Act): boolean => a !== 'lies' && (a !== 'dies' || b === 'lies') && (b !== 'lies' || a === 'dies');
    for (const species of ALL) {
      for (const a of DOES[species]) for (const b of DOES[species]) {
        if (!happens(a, b)) continue;
        const one = settled(species).play(a, a === 'dies' ? undefined : Math.min(0.6, BODIES[species].acts[a] ?? 0.6)), { p } = one.moves.rig, was = p.slice();
        let most = 0;
        one.play(b, Math.min(1.7, BODIES[species].acts[b] ?? 0.5), { each: () => {
          most = Math.max(most, far(p, was));
          was.set(p);
        } });
        // Her hind legs straighten in the frame she is off. Anything else goes no faster than a leg does, and whoever runs has quick ones.
        expect(most, `${species}: ${a}, then ${b}`).toBeLessThan((b === 'leaps' ? 0.45 : 0.42) * LIKE[species] + Math.max(0, (GOES[species][a] ?? 0) - 14, (GOES[species][b] ?? 0) - 14) * TICK);
      }
    }
  });

  it('looks at whoever is there', () => {
    for (const species of ALL) {
      const faces = (side: number): number => {
        const one = new One(species);
        one.target = v3(X + side * 2 * LIKE[species], 0.1, Z + 2.5 * LIKE[species]);
        one.play('stands', 0.3).play('watches', 0.8);
        const head = species === BEETLE ? 2 : 0;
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
    for (const species of ALL) for (const [name, ground] of Object.entries(grounds)) for (const act of DOES[species]) {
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
      one.play('stands', 0.4, { each }).play(act, BODIES[species].acts[act] ?? 1.5, { each });
      // A thirtieth of a millimetre in a frame.
      expect(slid, `${species} ${act}, ${name}`).toBeLessThan(0.003 * LIKE[species]);
    }
  });

  it('stand on what is there: soil, a stone, a steep bank', () => {
    for (const species of ALL) for (const ground of Object.values(grounds)) {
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
    for (const species of ALL) {
      const one = settled(species), { mode, legs } = one.moves.feet, steps = new Int32Array(legs.length), was = mode.slice();
      let fewest = Infinity;
      one.play('walks', 3, { speed: GOES[species].walks, each: () => {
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
    for (const species of ALL) {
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

describe('one that hangs', () => {
  it('rolls over when it is told to in one go, and holds on to the threads over it with its belly to the sky', () => {
    const one = settled(WIDOW), { moves, floor } = one, { rig, frame, feet, kind } = moves, WEB = 2.5, belly = v3(), foot = v3();
    // The threads over her: two hundredths of a centimetre thick, and four to a centimetre.
    for (let i = -14; i <= 14; i += 1) one.solids.push({ shape: 'capsule', kind: 'plant', ax: X + i * 0.25, ay: WEB, az: Z - 6, bx: X + i * 0.25, by: WEB, bz: Z + 6, ra: 0.01, rb: 0.01 });
    const hangs = (seconds: number): void => {
      for (let i = 0; i < seconds * 60; i += 1) moves.step({ ...one.moved, act: 'hangs', since: i * TICK, along: 0, height: WEB, up: v3(0, -1, 0), forward: v3(0, 0, 1) }, floor, TICK);
    };
    hangs(0.05);
    // Not all at once.
    expect(frame.y.y).toBeGreaterThan(-0.9);
    hangs(2.5);
    expect(frame.y.y).toBeLessThan(-0.97);
    expect(frame.z.z).toBeGreaterThan(0.9);
    // The hourglass is on the under side of her ball, and that is up now. All of her is under the web.
    moves.way(rig.r, ABDOMEN * 9 + 3, belly);
    expect(-belly.y).toBeGreaterThan(0.85);
    expect(moves.world(rig.p, 0, foot).y).toBeLessThan(WEB - 0.3);
    for (let i = 0; i < kind.legs.length; i += 1) if (feet.mode[i] === STANDS) expect(Math.abs(floor.gap(feet.at[i * 3], feet.at[i * 3 + 1], feet.at[i * 3 + 2])), `foot ${i}`).toBeLessThan(0.02);
    expect(Array.from(feet.mode).filter((m) => m === STANDS).length).toBeGreaterThan(5);
  });

  /** One of them, the black widow if nobody else is named, under threads, at rest, and then at that. `each`: after every frame of it. */
  const WEB = 2.5, under = (act: Act, seconds?: number, each: (one: One, since: number) => void = () => undefined, species: BodyKey = WIDOW): One => {
    const one = settled(species), lasts = BODIES[species].acts[act] ?? 0;
    for (let i = -14; i <= 14; i += 1) one.solids.push({ shape: 'capsule', kind: 'plant', ax: X + i * 0.25, ay: WEB, az: Z - 6, bx: X + i * 0.25, by: WEB, bz: Z + 6, ra: 0.01, rb: 0.01 });
    const step = (at: Act, since: number, along: number): void => one.moves.step({ ...one.moved, act: at, since, along, height: WEB, up: v3(0, -1, 0), forward: v3(0, 0, 1) }, one.floor, TICK);
    for (let i = 1; i <= 90; i += 1) step('hangs', i * TICK, 0);
    for (let i = 1; i <= Math.round((seconds ?? (lasts || 1.2)) / TICK); i += 1) {
      step(act, i * TICK, lasts > 0 ? Math.min(1, (i * TICK) / lasts) : 0);
      each(one, i * TICK);
    }
    return one;
  };
  /** How low somebody's joint is under the threads and how far ahead of where she holds on, cm. */
  const from = (at: Readonly<Vec3>): readonly [low: number, ahead: number, aside: number] => [WEB - at.y, at.z - Z, at.x - X];

  it.each([[WIDOW, 0.4, 0.85], [CELLAR, 0.55, 1.15]] as const)('hangs as low in whatever she is at, by the feet she has on her threads: %s', (species, high, deep) => {
    for (const act of DOES[species].filter((a) => !['dies', 'lies', 'sleeps'].includes(a))) {
      const at = v3();
      let least = Infinity, most = -Infinity;
      const one = under(act, undefined, ({ moves }) => {
        const [low] = from(moves.world(moves.rig.p, 0, at));
        least = Math.min(least, low);
        most = Math.max(most, low);
      }, species);
      expect(least, act).toBeGreaterThan(high);
      expect(most, act).toBeLessThan(deep);
      const { feet, kind } = one.moves;
      for (let i = 0; i < kind.legs.length; i += 1) if (feet.mode[i] === STANDS) expect(Math.abs(one.floor.gap(feet.at[i * 3], feet.at[i * 3 + 1], feet.at[i * 3 + 2])), `${act}, foot ${i}`).toBeLessThan(0.02);
    }
  });

  it('combs its silk so that one sees it from under it: its last two legs go out by turns, as wide as it is long, round its ball and never through it', () => {
    const at = v3(), seen: [number, number][] = [], ends: number[][] = [];
    under('combs', undefined, (one, since) => {
      const { rig, kind: { eggs, legs } } = one.moves, { on, at: [x, y, z], r } = eggs[1], ball = new Float64Array(3), knee = new Float64Array(3);
      const feet = [6, 7].map((i) => from(one.foot(i, at)));
      // Behind her both of them, from a quarter of a second on. Till then they come there from her threads.
      if (since > 0.25) {
        for (const [, ahead] of feet) expect(ahead).toBeLessThan(-0.55);
        seen.push([feet[0][2], feet[1][2]]);
      }
      ends.splice(0, 1, [...feet[0], ...feet[1]]);
      rig.carry(on, x, y, z, ball);
      for (const i of [6, 7]) for (const piece of [0, 1, 2]) for (let s = piece === 0 ? 0.3 : 0; s <= 1; s += 0.1) {
        rig.spot(legs[i].joint + piece, 0, 0, s * legs[i].long[piece], knee);
        expect(Math.hypot((knee[0] - ball[0]) / r[0], (knee[1] - ball[1]) / r[1], (knee[2] - ball[2]) / r[2]), `${since}`).toBeGreaterThan(0.85);
      }
    });
    const wide = (i: 0 | 1): number[] => seen.flatMap((feet, k) => (Math.abs(feet[i]) > 0.85 ? [0.25 + k * TICK] : []));
    for (const i of [0, 1] as const) expect(wide(i).length * TICK).toBeGreaterThan(0.1);
    // Never both at once, and the first of them soon.
    expect(seen.some(([a, b]) => Math.abs(a) > 0.85 && Math.abs(b) > 0.85)).toBe(false);
    expect(Math.min(...wide(0), ...wide(1))).toBeLessThan(0.45);
    // At last she has it between them, close together, and flings it straight behind her.
    expect(Math.abs(ends[0][2] - ends[0][5])).toBeLessThan(0.75);
    let far = 0;
    under('throws', undefined, (one) => { far = Math.min(far, from(one.foot(6, at))[1]); });
    expect(far).toBeLessThan(-1.35);
  });

  it('wraps what hangs behind it, as low as it hangs itself', () => {
    const at = v3(), sum = [0, 0, 0];
    let n = 0;
    under('wraps', 2.4, (one, since) => {
      if (since < 0.4) return;
      for (const i of [6, 7]) {
        n += 1;
        from(one.foot(i, at)).forEach((v, k) => { sum[k] += v; });
      }
    });
    // Whoever tells the mind where to hang goes by this: `PREY` in scripts/hunters/page.ts.
    expect(sum[0] / n).toBeCloseTo(0.65, 1);
    expect(sum[1] / n).toBeCloseTo(-1.1, 1);
    expect(Math.abs(sum[2] / n)).toBeLessThan(0.05);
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
    const told = (species: BodyKey): string => {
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
    expect(PLACES_ON).toEqual({ 'jumping-spider': 64, 'stag-beetle': 65, 'wolf-spider': 77, 'cane-spider': 73, 'ant-mimic': 64, 'black-widow': 72, 'orb-weaver': 72, 'cellar-spider': 64, 'grass-spider': 70 });
    expect(told(SPIDER)).toBe('front 1-2, middle 3-4, back 5-8, weak 9-12, back 13-16, middle 17-18, front 19-22, middle 23-24, back 25-28, weak 29-30, legs 31-62');
    expect(told(BEETLE)).toBe('front 1-3, middle 4-6, weak 7-7, back 8-19, weak 20-20, middle 21-23, front 24-29, middle 30-32, weak 33-33, back 34-39, legs 40-63');
    expect(told(WOLF)).toBe('front 1-2, middle 3-5, back 6-19, middle 20-22, front 23-26, middle 27-29, back 30-39, weak 40-43, legs 44-75');
    expect(told(CANE)).toBe('front 1-2, middle 3-6, back 7-20, weak 21-21, middle 22-24, front 25-28, middle 29-32, back 33-39, legs 40-71');
    expect(told(MIMIC)).toBe('front 1-2, middle 3-4, weak 5-5, back 6-15, weak 16-16, middle 17-18, front 19-22, middle 23-24, weak 25-25, back 26-30, legs 31-62');
    // The orb weaver has as many, and in the same order.
    for (const species of [WIDOW, ORB] as const) expect(told(species)).toBe('front 1-2, middle 3-4, back 5-18, middle 19-20, front 21-24, middle 25-26, back 27-34, weak 35-37, back 38-38, legs 39-70');
    expect(told(CELLAR)).toBe('front 1-2, middle 3-3, back 4-8, weak 9-12, back 13-17, middle 18-18, front 19-22, middle 23-23, back 24-28, weak 29-30, legs 31-62');
    expect(told(GRASS)).toBe('front 1-2, middle 3-5, back 6-10, weak 11-14, back 15-19, middle 20-22, front 23-26, middle 27-29, back 30-34, weak 35-36, legs 37-68');
    for (const species of ALL) {
      expect(Object.keys(BODIES[species].zones).sort()).toEqual(['back', 'front', 'legs', 'middle', 'weak']);
      // The first number and the last are no places, as with a worm.
      for (const none of [0, PLACES_ON[species] - 1, -1, 2.5, NaN]) expect(isPlace(species, none)).toBe(false);
      expect(seatAt(settled(species).moves, roomFor(species), 0, newSeat())).toBe(false);
    }
  });

  it('goes with the body: a place on a leg goes where the leg goes', () => {
    for (const species of ALL) {
      const one = settled(species), before = laid(one), { length: many } = one.moves.kind.legs, front = Array.from({ length: 8 }, (_, i) => PLACES_ON[species] - 1 - many * 2 - 4 + i);
      const after = laid(one.play(SIGNS[species], BODIES[species].acts[SIGNS[species]]! * 0.6));
      for (const p of front) expect(zoneOf(species, p)).toBe('legs');
      // Up they go in the sign, but for the ant-mimic's: she lets her feelers drop. The feet of the two in their webs stay where they are, and only their knees go up and down.
      const [way, far] = species === MIMIC ? [-1, 0.2] : species === ORB || species === CELLAR ? [1, 0.05] : [1, 0.4];
      expect(Math.max(...front.map((p) => way * (after[(p - 1) * 4 + 1] - before[(p - 1) * 4 + 1]))), species).toBeGreaterThan(far * LIKE[species]);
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
    for (const species of ALL) {
      const p = laid(settled(species)), n = PLACES_ON[species] - 2;
      let many = 0;
      for (let i = 1; i < n; i += 1) if (Math.hypot(p[i * 4] - p[i * 4 - 4], p[i * 4 + 1] - p[i * 4 - 3], p[i * 4 + 2] - p[i * 4 - 2]) > 0.5 * LIKE[species]) many += 1;
      // Only from the foot of one leg to the hip of the next is it farther.
      expect(many).toBeLessThanOrEqual(KINDS[species].legs.length + 2);
    }
  });

  it('knows where its jaws are, and that they strike ahead', () => {
    for (const species of ALL) {
      const one = settled(species), p = v3(), stood = mouthAt(one.moves, p), ahead = p.z;
      let most = ahead;
      expect(stood).toBeGreaterThan(0.1 * Math.min(1, LIKE[species]));
      expect(p.z - Z).toBeGreaterThan(KINDS[species].long * 0.4);
      expect(Math.abs(p.x - X)).toBeLessThan(0.05);
      one.play(species === BEETLE ? 'clamps' : 'bites', undefined, { each: () => {
        mouthAt(one.moves, p);
        most = Math.max(most, p.z);
        expect(p.y).toBeGreaterThan(0);
      } });
      expect(most - ahead).toBeGreaterThan(0.08 * LIKE[species]);
    }
  });

  it('is solid where it is, for whoever climbs it or walks round it', () => {
    for (const species of ALL) {
      const one = settled(species), list = new SolidList(), { eggs, legs } = one.moves.kind, near = hardenBody(one.moves, X, 0.2, Z, 5, list);
      expect(near).toBe(eggs.length + legs.length * 3);
      expect(list.solids).toHaveLength(near);
      // Its places lie in what is solid, and its feet end on the ground.
      const p = laid(one), out = v3();
      for (let i = 0; i < p.length; i += 4) expect(Math.min(...list.solids.map((s) => solidDistance(s, p[i], p[i + 1], p[i + 2], out)))).toBeLessThan(0.02 * LIKE[species]);
      // Nothing of one that is far off.
      expect(hardenBody(one.moves, X + 20, 0, Z, 5, new SolidList())).toBe(0);
    }
  });
});

describe('one that is dead', () => {
  const dead = (species: BodyKey, ground: Ground = FLAT): One => settled(species, ground).play('dies').play('lies', 0.6);

  it('lies on the ground on its back, with nothing of it in the ground', () => {
    for (const species of ALL) for (const ground of [FLAT, LUMPY, ((x) => x * 0.6) as Ground]) {
      const one = dead(species, ground), { rig, kind, frame } = one.moves, p = v3();
      expect(rig.r[4] * frame.y.y).toBeLessThan(-0.6);
      let low = Infinity;
      for (const { on, at, r } of kind.eggs) {
        const s = new Float64Array(3);
        rig.carry(on, at[0], at[1], at[2], s);
        low = Math.min(low, s[1] - r[1]);
      }
      // Its back is on the ground, or no farther off than its own legs lift it.
      expect(low, species).toBeGreaterThan(-0.05 * LIKE[species]);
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
    for (const species of ALL) for (const ground of [FLAT, LUMPY, ((_x, z) => z * 0.5) as Ground]) {
      const one = new One(species, ground);
      one.heading = 1.1;
      one.x = 0.7;
      one.play('stands', 0.4).play('dies').play('lies', 1);
      const line = readLine(packLine(lineOf(one.moves)));
      expect(line).not.toBeNull();
      const { at, up, forward } = lieOf(unpackLine(line!), one.floor), other = new Moves(KINDS[species], one.moves.name, 1);
      other.step({ ...one.moved, act: 'lies', at: world(at.x, at.z), height: at.y, up, forward }, one.floor, 0);
      const a = v3(), b = v3();
      // Every joint within a millimetre, but on lumps, where it matters more which one is under it, and most for the knees of long legs, high over that.
      for (let j = 0; j < one.moves.rig.p.length; j += 3) {
        one.moves.world(one.moves.rig.p, j, a);
        other.world(other.rig.p, j, b);
        expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), one.moves.kind.joints[j / 3].name).toBeLessThan((ground === LUMPY ? 0.16 : 0.1) * LIKE[species] * (ground === LUMPY && LIKE[species] > 1 ? 1.5 : 1));
      }
    }
  });

  it('is eaten to the last bite, wherever somebody bites it', () => {
    const most = FOODS.meat.holds;
    for (const species of ALL) for (const way of ['one end first', 'the middle first', 'here and there', 'evenly']) {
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
          expect(at.y).toBeLessThan(0.75 * LIKE[species]);
          expect(round).toBeGreaterThan(0);
          expect(shares[partAt(along)]).toBeGreaterThan(0);
        }
        // What is left lies on the ground, and is no higher than there is of it.
        remains.left.forEach((high, p) => { if (isGone(shares[p])) expect(high).toBeLessThan(spots.length === 1 ? 0.1 * LIKE[species] : 0); });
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
      expect(solids[0]).toBeGreaterThan(solids[Math.floor(solids.length * 0.75)]);
    }
  });

  it('comes apart, and every piece of it lies on the ground', () => {
    for (const species of ALL) {
      const one = dead(species), remains = new Remains(one.moves), lowest = (from: number, to: number): number => Math.min(...remains.spots.filter((s) => s.along * PARTS > from && s.along * PARTS < to).map((s) => s.middle.y - s.round));
      remains.look();
      // Whole, its end is held up by the rest of it.
      expect(remains.sinks.every((v) => v === 0)).toBe(true);
      const held = species === MIMIC ? 0.007 : species === CELLAR ? 0.01 : 0.03;
      expect(lowest(14, 16)).toBeGreaterThan(held);
      remains.wear(Array.from({ length: PARTS }, (_, p) => (p > 8 && p < 14 ? 0 : 1)));
      one.play('lies', TICK);
      remains.look();
      for (const low of [lowest(0, 9), lowest(14, 16)]) {
        expect(low).toBeLessThan(0.02);
        expect(low).toBeGreaterThan(-0.01);
      }
      // Stiff as it is, that piece goes down as one.
      expect(remains.sinks[15]).toBeGreaterThan(held);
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
    for (const species of ALL) {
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
