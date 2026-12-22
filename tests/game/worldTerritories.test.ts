import { describe, expect, it } from 'vitest';
import { translate, world, type WorldPoint } from '../../src/engine/world/coords';
import { seededRandom } from '../../src/engine/net/seededRandom';
import { territoriesAround, territoryAt, territoryCentre, territoryKey, territoryKeyAt, TERRITORY_SPAN } from '../../src/game/world/grid';
import { START } from '../../src/game/world/start';
import { HOLD_MS, Territories, territoryStates, type TerritoryState, type Visitor } from '../../src/game/world/territories';

const HOME = territoryCentre(territoryAt(START));
const home = territoryKeyAt(HOME);
const ant = (id: string, at: WorldPoint): Visitor => ({ id, at });
const east = (territories: number): WorldPoint => translate(HOME, territories * TERRITORY_SPAN, 0);

describe('territories around one ant', () => {
  it('wakes the one she is in and stirs the eight around it, all at once', () => {
    const t = new Territories();
    const changes = t.step([ant('a', HOME)], 60_000);
    expect(changes).toHaveLength(9);
    expect(changes.filter((c) => c.to === 'awake').map((c) => c.key)).toEqual([home]);
    expect(changes.filter((c) => c.to === 'drowsy')).toHaveLength(8);
    // Nobody had ever been here: it slept since the world began.
    for (const c of changes) expect(c).toMatchObject({ from: 'asleep', sleptMs: 60_000 });
    expect(t.up.size).toBe(9);
    expect(t.stateOf(home)).toBe('awake');
    expect(t.stateOf(territoryKeyAt(east(2)))).toBe('asleep');
  });

  it('says nothing while she stays in it', () => {
    const t = new Territories();
    t.step([ant('a', HOME)], 0);
    for (let ms = 50; ms < 60_000; ms += 50) {
      expect(t.step([ant('a', translate(HOME, Math.sin(ms) * 5_000, Math.cos(ms) * 5_000))], ms)).toHaveLength(0);
    }
  });

  it('does not flap when she paces over a border every second', () => {
    const t = new Territories();
    const heard: string[] = [];
    const border = translate(HOME, TERRITORY_SPAN / 2, 0);
    for (let ms = 0; ms < 120_000; ms += 50) {
      const side = Math.floor(ms / 1000) % 2 === 0 ? -30 : 30;
      for (const c of t.step([ant('a', translate(border, side, 0))], ms)) heard.push(`${c.from}>${c.to}`);
    }
    // Two awake and ten drowsy came up, once each, and stayed.
    expect(heard).toHaveLength(13);
    expect(heard.filter((h) => h === 'asleep>awake')).toHaveLength(1);
    expect(heard.filter((h) => h === 'drowsy>awake')).toHaveLength(1);
    expect(t.stateOf(home)).toBe('awake');
    expect(t.stateOf(territoryKeyAt(east(1)))).toBe('awake');
  });

  it('lets go after the hold, one step at a time as she walks away, and not a moment before', () => {
    const t = new Territories();
    t.step([ant('a', HOME)], 0);
    // Next door: home is held awake, then only drowsy.
    t.step([ant('a', east(1))], 10_000);
    expect(t.playersIn(home)).toHaveLength(0);
    expect(t.stateOf(home)).toBe('awake');
    expect(t.step([ant('a', east(1))], 10_000 + HOLD_MS - 1)).toHaveLength(0);
    const down = t.step([ant('a', east(1))], 10_000 + HOLD_MS);
    expect(down).toContainEqual({ key: home, from: 'awake', to: 'drowsy', sleptMs: 0 });
    // The three on the far side have nobody near any more.
    expect(down.filter((c) => c.to === 'asleep')).toHaveLength(3);
    expect(t.up.size).toBe(9);
    // Two along: home is held drowsy, then sleeps.
    t.step([ant('a', east(2))], 30_000);
    expect(t.stateOf(home)).toBe('drowsy');
    t.step([ant('a', east(2))], 30_000 + HOLD_MS);
    expect(t.stateOf(home)).toBe('asleep');
  });

  it('tells how long a place slept when somebody comes back', () => {
    const t = new Territories();
    t.step([ant('a', HOME)], 0);
    t.step([ant('a', east(40))], 100_000); // died, and woke in a nest far away
    t.step([ant('a', east(40))], 107_000);
    expect(t.stateOf(home)).toBe('asleep');
    const back = t.step([ant('a', east(1))], 3_707_000);
    expect(back.find((c) => c.key === home)).toEqual({ key: home, from: 'asleep', to: 'drowsy', sleptMs: 3_600_000 });
    // Waking the rest of the way is not another sleep.
    expect(t.step([ant('a', HOME)], 3_708_000)).toContainEqual({ key: home, from: 'drowsy', to: 'awake', sleptMs: 0 });
  });

  it('keeps to the map at its corners and ignores a position that is not one', () => {
    const t = new Territories();
    expect(t.step([ant('a', world(-2_799_999, -2_799_999))], 0)).toHaveLength(4);
    t.step([ant('a', world(Number.NaN, 0))], 1_000);
    expect(t.playersIn(0)).toEqual([]);
    t.step([], 1_000 + HOLD_MS);
    expect(t.up.size).toBe(0);
  });

  it('is not confused by a clock that steps back', () => {
    const t = new Territories();
    t.step([ant('a', HOME)], 50_000);
    t.step([], 40_000);
    t.step([], 50_000 + HOLD_MS);
    expect(t.stateOf(home)).toBe('asleep');
    for (const c of t.step([ant('a', HOME)], 10_000)) expect(c.sleptMs).toBe(0);
  });
});

describe('territories and a full room', () => {
  it('knows who is in a territory, so world ants can give places up to them', () => {
    const t = new Territories();
    const near = translate(HOME, 500, 500);
    t.step([ant('a', HOME), ant('b', near), ant('c', east(1))], 0);
    expect(t.playersIn(home)).toEqual(['a', 'b']);
    expect(t.playersIn(territoryKeyAt(east(1)))).toEqual(['c']);
    expect(t.playersIn(territoryKeyAt(east(-1)))).toEqual([]);
    t.step([ant('b', near), ant('c', near)], 100);
    expect(t.playersIn(home)).toEqual(['b', 'c']);
    // Two swap places: the same numbers, different people.
    t.step([ant('c', near), ant('b', east(1))], 200);
    expect(t.playersIn(home)).toEqual(['c']);
    expect(t.playersIn(territoryKeyAt(east(1)))).toEqual(['b']);
  });

  it('is always exactly what the rules say, with sixteen ants wandering, flying, joining and leaving for half an hour', () => {
    const random = seededRandom(7);
    const t = new Territories();
    const ants = Array.from({ length: 16 }, (_, i) => ({ id: `p${i}`, at: translate(HOME, random() * 40_000, random() * 40_000), here: true, h: 0 }));
    // The rules, done the slow way: when was each place last visited, last next door to somebody?
    const inside = new Map<number, number>();
    const near = new Map<number, number>();
    const slept = new Map<number, number>();
    const states = new Map<number, TerritoryState>();
    let biggest = 0;
    let woke = 0;
    for (let ms = 0; ms < 1_800_000; ms += 500) {
      for (const a of ants) {
        if (random() < 0.05) a.h = random() * 7;
        if (random() < 0.0004) a.here = !a.here;
        if (random() < 0.0002) a.at = translate(HOME, (random() - 0.5) * 900_000, (random() - 0.5) * 900_000);
        a.at = translate(a.at, Math.sin(a.h) * 150, Math.cos(a.h) * 150);
      }
      const players = ants.filter((a) => a.here);
      const changes = t.step(players, ms);
      const now = territoryStates(players.map((p) => p.at));
      // The last moment it was held up is the step before the one that finds it empty.
      for (const [key, s] of now) {
        near.set(key, Infinity);
        if (s === 'awake') inside.set(key, Infinity);
      }
      for (const [key, until] of near) if (until === Infinity && !now.has(key)) near.set(key, ms + HOLD_MS);
      for (const [key, until] of inside) if (until === Infinity && now.get(key) !== 'awake') inside.set(key, ms + HOLD_MS);
      const should = (key: number): TerritoryState => (ms < (inside.get(key) ?? -1) ? 'awake' : ms < (near.get(key) ?? -1) ? 'drowsy' : 'asleep');
      const told = new Map(changes.map((c) => [c.key, c]));
      expect(told.size).toBe(changes.length);
      let up = 0;
      for (const key of near.keys()) {
        const is = should(key);
        if (is !== 'asleep') up += 1;
        if (t.stateOf(key) !== is) throw new Error(`${ms} ms: ${key} is ${t.stateOf(key)}, should be ${is}`);
        const was = states.get(key) ?? 'asleep';
        const change = told.get(key);
        if (was === is) {
          if (change !== undefined) throw new Error(`${ms} ms: ${key} didn't change, but a change was reported`);
        } else {
          expect(change).toEqual({ key, from: was, to: is, sleptMs: was === 'asleep' ? ms - (slept.get(key) ?? 0) : 0 });
          if (was === 'asleep') woke += 1;
          if (is === 'asleep') slept.set(key, ms);
        }
        states.set(key, is);
      }
      expect(t.up.size).toBe(up);
      expect(now.size).toBeLessThanOrEqual(9 * players.length);
      biggest = Math.max(biggest, up);
      for (const p of players) expect(t.playersIn(territoryKeyAt(p.at))).toContain(p.id);
    }
    expect(woke).toBeGreaterThan(200);
    expect(biggest).toBeGreaterThan(80);
  }, 60_000);

  it('makes nothing and does next to nothing while nobody crosses a border', () => {
    const t = new Territories();
    const players = Array.from({ length: 16 }, (_, i) => ant(`p${i}`, east(-i * 3)));
    t.step(players, 0);
    expect(t.up.size).toBe(16 * 9);
    // The very same empty answer, every time: nothing was built to say "nothing".
    const nothing = t.step(players, 50);
    for (let i = 2; i < 200; i += 1) expect(t.step(players, i * 50)).toBe(nothing);
    const began = performance.now();
    for (let i = 200; i < 20_200; i += 1) t.step(players, i * 50);
    // A thousand seconds of a room of sixteen at 20 ticks a second. It takes a few milliseconds.
    expect(performance.now() - began).toBeLessThan(500);
  });

  it('gives the plain answer for positions alone', () => {
    const states = territoryStates([HOME]);
    expect(states.size).toBe(9);
    expect(states.get(home)).toBe('awake');
    expect([...states.keys()].sort()).toEqual(territoriesAround(territoryAt(HOME), 1).map(territoryKey).sort());
  });
});
