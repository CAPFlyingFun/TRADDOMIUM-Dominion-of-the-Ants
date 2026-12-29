/** A spider and a beetle that belong to somebody: they go where they are to be, go for whom they are told to and for nobody else, leave alone whoever is hers, and see to themselves when nobody needs them (`Serves` in `hunters/mind/contract.ts`). */
import { describe, expect, it } from 'vitest';
import type { WorldPoint } from '../../src/engine/world/coords';
import type { Serves } from '../../src/game/hunters/mind/contract';
import { mindOf } from '../../src/game/hunters/mind/make';
import { MINDS } from '../../src/game/hunters/mind/numbers';
import type { HunterKey } from '../../src/game/hunters/contract';
import type { Table } from '../../src/game/wildlife/pantry';
import { at, BEETLE, BOTH, handMade, somebody, SPIDER, Stage, type StageOptions } from './hunterMindRig';

type Told = { -readonly [K in keyof Serves]: Serves[K] };
const HERS = new Set(['a1', 'g:a1:1', 'c:n:0:3', 'o:9']);

/** One of hers. Its own place is wherever `place` is. */
function ofHers(species: HunterKey, options: StageOptions = {}): { s: Stage; told: Told; moves: (to: WorldPoint) => void } {
  const told: Told = { spares: (name) => HERS.has(name), foe: null, to: null, near: 1.5, pace: 6, faces: null, isFree: false, isMeek: false };
  let place = at(0, 0);
  const s = new Stage(species, { ...options, mind: (seat) => mindOf({ ...seat, get at() { return place; }, serves: told }) });
  return { s, told, moves: (to) => { place = to; } };
}
const farTo = (s: Stage, to: WorldPoint): number => s.far({ at: to });

describe('one that belongs to somebody', () => {
  it('goes to where it is to be, stands there, and sets off again when that place has moved away', () => {
    for (const species of BOTH) {
      const { s, told } = ofHers(species);
      told.to = at(12, 5);
      s.until(() => s.act === 'walks', 1);
      s.until(() => s.act === 'stands', 8);
      expect(farTo(s, told.to), species).toBeLessThanOrEqual(told.near);
      const was = s.mind.moved.at;
      s.plays(3);
      expect(farTo(s, was)).toBeLessThan(0.05);
      // A little farther off is near enough still.
      told.to = at(12.5, 5.5);
      s.plays(1);
      expect(s.act, species).toBe('stands');
      told.to = at(20, 5);
      s.plays(4);
      expect([s.act, farTo(s, told.to) <= told.near], species).toEqual(['stands', true]);
    }
  });

  it('keeps up with a place that moves as long as that isn’t faster than it goes, and goes round what stands in its way', () => {
    const stone = { shape: 'ellipsoid', kind: 'rock', x: at(8, 0).wx, y: 0, z: at(8, 0).wz, rx: 2.5, ry: 4, rz: 2.5, up: { x: 0, y: 1, z: 0 }, side: { x: 1, y: 0, z: 0 } } as const;
    for (const species of BOTH) {
      const { s, told } = ofHers(species, { ground: handMade([stone as never]) });
      let x = 0;
      s.plays(6, () => { told.to = at((x += 5 * s.dt), 0); });
      s.plays(4);
      expect(farTo(s, told.to!), species).toBeLessThan(2 * told.near);
    }
  });

  it('turns to where she wants it to look', () => {
    const { s, told } = ofHers(BEETLE);
    Object.assign(told, { to: at(0, 0), faces: 2 });
    s.plays(8);
    expect((s.mind as unknown as { tread: { heading: number } }).tread.heading).toBeCloseTo(2, 1);
  });

  it('has nothing to do with whoever is hers: it neither goes for them nor makes way for them, and doesn’t mind who stands on it', () => {
    for (const species of BOTH) {
      const { s, told } = ofHers(species, { hunger: 0.95 });
      Object.assign(told, { to: at(0, 0), isFree: true });
      for (const [i, name] of [...HERS].entries()) s.puts(name, 1.2 + i * 0.3, i - 1, name === 'o:9' ? { what: 'housefly', counts: 0, length: 0.6 } : { standsOn: i === 1 ? s.mind.seat.name : null });
      s.plays(20, () => expect([s.mind.after, s.mind.threat]).toEqual([null, null]));
      expect([s.many('shakes'), s.many('leaps'), s.many('rears'), s.blows.length, s.mind.taken.length], species).toEqual([0, 0, 0, 0, 0]);
      expect(farTo(s, at(0, 0)), species).toBeLessThan(told.near * 2);
    }
  });

  it('goes for whom it is told to, however far off, and with its whole sign first. Told nothing more it comes back', () => {
    for (const [species, sign] of [[SPIDER, 'crouches'], [BEETLE, 'rears']] as const) {
      const { s, told } = ofHers(species), foe = somebody('i:wolf-spider:1.1.1', at(45, 0), { what: 'wolf-spider', length: 1.5, counts: 1 });
      told.to = at(0, 0);
      s.plays(1);
      expect(s.mind.after).toBeNull();
      told.foe = foe;
      s.until(() => s.blows.length > 0, 40);
      expect(s.blows[0], species).toMatchObject({ by: s.mind.seat.name, on: foe.name });
      expect(s.many(sign), species).toBeGreaterThan(0);
      told.foe = null;
      s.until(() => s.mind.isCalm && farTo(s, at(0, 0)) <= told.near * 2, 40);
      s.plays(5);
      expect([s.mind.after, s.act], species).toEqual([null, 'stands']);
    }
  });

  it('begins with nobody by itself, whoever stands before it, but fights back when it is bitten, unless it has been told to keep out of it', () => {
    for (const species of BOTH) for (const isMeek of [false, true]) {
      const { s, told } = ofHers(species, { hunger: 0.9 });
      Object.assign(told, { to: at(0, 0), isMeek });
      const { heading } = (s.mind as unknown as { tread: { heading: number } }).tread;
      s.puts('a7', Math.sin(heading) * 2.4, Math.cos(heading) * 2.4);
      s.plays(15);
      expect([s.mind.after, s.blows.length], species).toEqual([null, 0]);
      s.mind.bitten('a7', 'middle', 0.01);
      s.plays(8);
      expect(s.blows.length > 0, `${species} ${isMeek}`).toBe(!isMeek);
    }
  });

  it('breaks off when she calls it away, and leaves whoever it has brought down to her', () => {
    const { s, told } = ofHers(SPIDER, { hunger: 0.9 }), foe = somebody('i:wolf-spider:1.1.1', at(6, 0), { what: 'wolf-spider', length: 1.5, counts: 1 });
    Object.assign(told, { to: at(0, 0), foe, isFree: true });
    s.until(() => s.blows.length > 0, 20);
    // It is no more.
    told.foe = null;
    s.plays(6);
    expect([s.mind.tells.doing === 'eats', farTo(s, at(0, 0)) < 3]).toEqual([false, true]);
  });
});

describe('when nobody needs it', () => {
  const fly = (s: Stage, x: number): ReturnType<Stage['puts']> => s.puts('i:housefly:1.1.1', x, 0, { what: 'housefly', counts: 0, length: 0.64 });

  it('a hungry spider catches a fly near her place and eats it, and doesn’t as long as she is needed, or isn’t hungry', () => {
    const taken = (isFree: boolean, hunger: number): number => {
      const { s, told } = ofHers(SPIDER, { hunger });
      Object.assign(told, { to: at(0, 0), isFree });
      fly(s, 9);
      let n = 0;
      s.plays(30, () => {
        n += s.mind.taken.length;
        if (s.mind.taken.length > 0) s.takes('i:housefly:1.1.1');
      });
      if (n > 0) expect(s.mind.hunger).toBeLessThan(hunger);
      if (n > 0) expect(farTo(s, at(0, 0))).toBeLessThan(14);
      return n;
    };
    expect([taken(true, 0.7), taken(false, 0.7), taken(true, 0.2)]).toEqual([1, 0, 0]);
  });

  it('she never goes for anybody who could mind it, however hungry she is', () => {
    const { s, told } = ofHers(SPIDER, { hunger: 1 });
    Object.assign(told, { isFree: true });
    s.puts('a7', 7, 0);
    s.puts('i:ant-mimic:1.1.1', 0, 7, { what: 'ant-mimic', counts: 0.4, length: 0.5 });
    s.plays(40);
    expect(s.blows).toEqual([]);
  });

  it('leaves its meal when she needs it somewhere else', () => {
    const { s, told } = ofHers(SPIDER, { hunger: 0.7 });
    Object.assign(told, { to: at(0, 0), isFree: true });
    fly(s, 6);
    s.until(() => s.mind.taken.length > 0, 20);
    s.takes('i:housefly:1.1.1');
    s.plays(1);
    expect(s.mind.carries).not.toBeNull();
    Object.assign(told, { to: at(60, 0), isFree: false });
    s.plays(1);
    expect([s.mind.carries, s.act]).toEqual([null, 'walks']);
  });

  it('a hungry beetle goes to the nearest sap near its place, by day as well, eats until it is full and comes back', () => {
    const { s, told } = ofHers(BEETLE, { hunger: 0.6 }), sap = { what: 'sap', at: at(14, 0), round: 0.5 } as unknown as Table;
    s.light = 1;
    s.finds = (what) => (what === 'sap' ? sap : null);
    Object.assign(told, { to: at(0, 0), isFree: true });
    s.until(() => s.mind.tells.doing === 'eats', 30);
    expect(farTo(s, sap.at)).toBeLessThan(2);
    s.until(() => s.mind.hunger <= 0, MINDS[BEETLE].habits.hunger.takes);
    s.plays(15);
    expect(farTo(s, at(0, 0))).toBeLessThan(told.near * 2);
    // With something else to do it doesn't go there at all.
    const busy = ofHers(BEETLE, { hunger: 0.6 });
    busy.s.finds = s.finds;
    busy.told.to = at(0, 0);
    busy.s.plays(10);
    expect(farTo(busy.s, at(0, 0))).toBeLessThan(0.1);
  });
});
