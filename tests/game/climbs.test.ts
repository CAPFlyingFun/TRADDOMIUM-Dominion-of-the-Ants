/** The way over an animal's body to her seat, on all nine of them, while they stand, walk and turn: along the skin, without a jump, and the same on every phone. */
import { describe, expect, it } from 'vitest';
import { COMPANIONS } from '../../src/game/companions/contract';
import { world } from '../../src/engine/world/coords';
import { Slips } from './climbRig';
import { canBoard, newAboard, Passenger, readSits } from '../../src/game/control/Passenger';
import { HUNTER_KEYS } from '../../src/game/hunters/acts';
import { seatsOn } from '../../src/game/hunters/climbs';
import type { Act, HunterKey, Moved } from '../../src/game/hunters/contract';
import { Floor } from '../../src/game/hunters/feet';
import { KINDS, SCALES } from '../../src/game/hunters/kinds';
import { Moves } from '../../src/game/hunters/moves';
import { bodyPartOf, partsOf, perchAt, perchIn, perchOn, skinGap, intoFrame, type Perch } from '../../src/game/hunters/perches';
import { BARS } from '../../src/game/hunters/places';
import { RIDE } from '../../src/game/control/ride';
import { saddleAt } from '../../src/game/hunters/saddles';
import { newSeat } from '../../src/game/fight/quarry';
import { dot, v3 } from '../../src/game/vec';

const DT = 1 / 60, WORKER = 0.45, FLAT = new Floor({ nearest: ({ wx: _ }, height, out) => { out.distance = height; out.normal.x = out.normal.z = 0; out.normal.y = 1; out.kind = 'soil'; return out; } });

/** One that goes so fast, cm/s, and turns so fast, rad/s. */
class Goer {
  readonly moves: Moves;
  private x = 0;
  private z = 0;
  private turn = 0;
  private since = 0;
  constructor(readonly key: HunterKey, readonly size = 1, name = 'o:1') {
    this.moves = new Moves(KINDS[key], name, SCALES[key] * size);
    for (let i = 0; i < 40; i += 1) this.step(0, 0);
  }
  step(speed: number, turns: number, act: Act = speed > 0 ? 'walks' : 'stands'): void {
    this.turn += turns * DT;
    this.x += Math.sin(this.turn) * speed * DT;
    this.z += Math.cos(this.turn) * speed * DT;
    this.since += DT;
    const m: Moved = { name: 'o:1', species: this.key, size: this.size, at: world(this.x, this.z), height: 0, up: v3(0, 1, 0), forward: v3(Math.sin(this.turn), 0, Math.cos(this.turn)), speed, act, since: this.since, along: 0, looks: null, weary: 0 };
    this.moves.step(m, FLAT, DT);
  }
}
/** On every leg low down and under it, on the head, the belly and the end of it. */
function starts(key: HunterKey): readonly Perch[] {
  const { eggs, legs } = KINDS[key], head = eggs[0], last = eggs.length - 1, end = eggs[last];
  return [
    ...legs.flatMap(({ long }, i) => [perchAt(eggs.length + i * 3 + 2, 0, -BARS[key][2][1], long[2] * 0.7), perchAt(eggs.length + i * 3 + 1, BARS[key][1][0], 0, long[1] * 0.4)]),
    perchAt(0, 0, head.at[1], head.at[2] + head.r[2]), perchAt(last, 0, end.at[1] - end.r[1], end.at[2]), perchAt(last, 0, end.at[1], end.at[2] - end.r[2]),
  ];
}
const far = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

interface Crawl {
  /** The most she gets on in one frame, and the farthest from its skin and the deepest in it she ever is, cm. And how long it takes, s. */
  readonly most: number;
  readonly off: number;
  readonly deep: number;
  readonly lasts: number;
  readonly out: ReturnType<typeof newAboard>;
  readonly it: Goer;
}
function crawl(key: HunterKey, from: Perch, to: Perch | null, speed: number, turns = 1.5): Crawl {
  const it = new Goer(key), { moves } = it, rider = new Passenger({ from, to, since: 0 }), out = newAboard(), slips = new Slips(), p = v3(), n = v3();
  let most = 0, off = -Infinity, deep = Infinity, t = 0;
  for (; t < 30 && !out.isThere; t += DT) {
    it.step(speed, speed > 0 ? Math.sin(t) * turns : 0);
    rider.step(moves, WORKER, t * 1000, DT, out);
    intoFrame(moves, out.at, p);
    most = Math.max(most, slips.of(moves, p));
    const gap = skinGap(moves, p, n) * moves.frame.size;
    off = Math.max(off, gap);
    deep = Math.min(deep, gap);
    expect(Math.abs(Math.hypot(out.up.x, out.up.y, out.up.z) - 1) + Math.abs(dot(out.up, out.forward)) + Math.abs(Math.hypot(out.forward.x, out.forward.y, out.forward.z) - 1)).toBeLessThan(1e-6);
  }
  return { most, off, deep, lasts: t, out, it };
}
const PACE = RIDE.rides.crawls * WORKER * DT, topOf = (key: HunterKey): number => (COMPANIONS.paces[key] as readonly [number, number])[1];

describe.each(HUNTER_KEYS)('%s', (key) => {
  const [best] = seatsOn(key, WORKER, 1);

  it('standing there it lets her crawl from any leg, its head, its belly and its end to her seat: over the skin, and no frame takes her farther than she crawls', () => {
    for (const from of starts(key)) {
      const { most, off, deep, lasts, out, it } = crawl(key, from, best, 0), seat = perchIn(it.moves, best, v3());
      expect([key, from.part, most < PACE * 1.6, off < WORKER * 0.2, deep > -0.03, lasts < 8, far(out.at, seat) < 0.03]).toEqual([key, from.part, true, true, true, true, true]);
      // On its back, and looking the way it does.
      expect([key, from.part, out.up.y > 0.8, out.forward.z > 0.8]).toEqual([key, from.part, true, true]);
    }
  });

  it('it walks in curves meanwhile, and she goes on over it as before: with the leg she is on, and never far from its skin', () => {
    const speed = topOf(key) * 0.7;
    for (const from of starts(key)) {
      const { most, off, deep, lasts, out, it } = crawl(key, from, best, speed), seat = perchIn(it.moves, best, v3());
      // Where a leg goes into the trunk she is between the two, and the one swings: never so fast as it goes itself.
      expect([key, from.part, most < PACE * 2 + speed * DT * 0.7, off < WORKER * 0.25, deep > -0.12, lasts < 8, far(out.at, seat) < 0.06]).toEqual([key, from.part, true, true, true, true, true]);
    }
  });

  it('a Flyer gets down on it: to a foot, from wherever she is', () => {
    for (const from of starts(key)) {
      const { most, off, lasts, out } = crawl(key, from, null, 0), first = KINDS[key].eggs.length;
      // Where a leg bends sharply she is round the bend a little sooner. And some hold their first two legs up: whoever is on one of those drops off the end of it.
      expect([key, from.part, most < PACE * 4, off < WORKER * 0.2, lasts < 12, out.at.y < 0.06 || (from.part >= first && from.part < first + 6)]).toEqual([key, from.part, true, true, true, true]);
    }
  });

  it('whoever comes in late, and whoever’s clock stood still, has her at the same place as all others', () => {
    const [from] = starts(key), sits = { from, to: best, since: 5000 }, a = new Goer(key), b = new Goer(key), early = new Passenger(sits), sleepy = new Passenger(sits), one = newAboard(), two = newAboard(), three = newAboard();
    early.step(a.moves, WORKER, 5000, DT, one);
    sleepy.step(a.moves, WORKER, 5000, DT, three);
    for (let t = DT; t < 0.5; t += DT) early.step(a.moves, WORKER, 5000 + t * 1000, DT, one);
    new Passenger(sits).step(b.moves, WORKER, 5500, DT, two);
    expect(far(one.at, two.at)).toBeLessThan(0.02);
    // Half a second has gone by for that one in a single frame: she hurries, and doesn't jump there.
    const was = { ...three.at };
    sleepy.step(a.moves, WORKER, 5500, DT, three);
    expect(far(three.at, was)).toBeLessThan(PACE * 2.5);
    for (let t = 0; t < 1; t += DT) sleepy.step(a.moves, WORKER, 5500, DT, three);
    expect(far(three.at, one.at)).toBeLessThan(0.02);
  });

  it('her own place on it is found again where she is, and the best seat is where it was for riding', () => {
    const { moves } = new Goer(key), p = v3(), seat = newSeat();
    for (const from of starts(key)) {
      const at = perchIn(moves, from, v3()), there = perchOn(moves, at, 0.3);
      expect(there).not.toBeNull();
      expect(far(perchIn(moves, there as Perch, p), at)).toBeLessThan(0.02);
    }
    expect(perchOn(moves, v3(0, 9, 0), 0.3)).toBeNull();
    saddleAt(moves, (RIDE.seat[key] ?? RIDE.rides.seats[key]) as readonly [number, number], seat);
    expect(far(perchIn(moves, best, p), seat.at)).toBeLessThan(0.03);
  });

  it('there is a place for twenty Workers and more where one of them is no bigger than its back, never two in one place, and the best ones have the most room', () => {
    const { moves } = new Goer(key), all = seatsOn(key, WORKER, 1).map((perch) => perchIn(moves, perch, v3())), tight = Math.min(...all.flatMap((a, i) => all.slice(0, i).map((b) => far(a, b))), Infinity);
    expect(tight).toBeGreaterThan(WORKER * 0.2);
    if (!['ant-mimic', 'cellar-spider'].includes(key)) expect(far(all[0], all[1])).toBeGreaterThan(WORKER * 0.45);
    if (key === 'stag-beetle' || key === 'cane-spider') expect(all.length).toBeGreaterThanOrEqual(20);
  });

  it('each part has the name of the part of the body it is, the same always', () => {
    const { eggs, legs } = KINDS[key], names = Array.from({ length: partsOf(key) }, (_, i) => bodyPartOf(key, i));
    expect(names.slice(0, eggs.length)).toEqual(eggs.length === 3 ? ['head', 'body', 'abdomen'] : ['body', 'abdomen']);
    expect(new Set(names).size).toBe(eggs.length + legs.length);
    expect(names.slice(-3)).toEqual(Array(3).fill(`leg:${legs.length - 1}`));
  });
});

it('one that is twice as big has more room for them, and a small ant finds more of it than a grown Soldier', () => {
  expect(seatsOn('stag-beetle', WORKER, 2).length).toBeGreaterThan(20);
  expect(seatsOn('stag-beetle', 0.2, 1).length).toBeGreaterThan(seatsOn('stag-beetle', 0.6, 1).length);
});

it('twenty Workers crawl to twenty seats on one stag beetle while it walks, and that takes next to no time', () => {
  const key = 'stag-beetle' as const, it1 = new Goer(key), { moves } = it1, seats = seatsOn(key, WORKER, 1), froms = starts(key), out = newAboard(), all = seats.slice(0, 20).map((to, i) => new Passenger({ from: froms[i % froms.length], to, since: 0 }));
  expect(all).toHaveLength(20);
  let ms = 0, frames = 0, there = 0, first = 0;
  for (let t = 0; t < 8; t += DT) {
    it1.step(5, Math.sin(t));
    const began = performance.now();
    there = 0;
    for (const rider of all) {
      rider.step(moves, WORKER, t * 1000, DT, out);
      if (out.isThere) there += 1;
    }
    if (frames === 0) first = performance.now() - began;
    else ms += performance.now() - began;
    frames += 1;
  }
  console.log(`20 on a stag beetle: ${(ms / (frames - 1)).toFixed(3)} ms a frame, and ${first.toFixed(0)} ms once to find all their ways`);
  expect(there).toBe(20);
  expect(ms / (frames - 1)).toBeLessThan(4);
});

it('what the wire says of her is read safely', () => {
  const sits = { from: perchAt(5, 0.1, 0.2, 0.3), to: perchAt(0, 0, 0.5, 0.1), since: 12 };
  expect(readSits(JSON.parse(JSON.stringify(sits)))).toEqual(sits);
  expect(readSits({ ...sits, to: null })).toEqual({ ...sits, to: null });
  for (const bad of [null, 7, {}, { ...sits, since: 'x' }, { ...sits, from: null }, { ...sits, to: undefined }, { ...sits, from: { part: -1, at: [0, 0, 0] } }, { ...sits, from: { part: 1.5, at: [0, 0, 0] } }, { ...sits, from: { part: 1, at: [0, 99, 0] } }, { ...sits, from: { part: 1, at: [0, 0] } }]) expect(readSits(bad)).toBeNull();
  expect([canBoard('stag-beetle', sits), canBoard('stag-beetle', { ...sits, from: perchAt(21, 0, 0, 0) })]).toEqual([true, false]);
});
