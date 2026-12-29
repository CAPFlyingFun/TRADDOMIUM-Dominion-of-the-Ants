/**
 * Two ways to hunt whose animals are still to come: running prey down (`RunnerMind.ts`), tried with the wolf spider's numbers, and lying in wait for it (`AmbushMind.ts`), tried with the cane spider's. What they share with the jumping spider,
 * hunger, the choice and the meal, is in `hunterHunger.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import next from '../../src/game/data/hunters-next.json';
import { LEAST_SIGN } from '../../src/game/hunters/acts';
import type { Act } from '../../src/game/hunters/contract';
import { AmbushMind } from '../../src/game/hunters/mind/AmbushMind';
import type { HunterSeat, Somebody } from '../../src/game/hunters/mind/contract';
import type { Mind } from '../../src/game/hunters/mind/Mind';
import { hunts, makeOf, type Make, type RunnerNumbers } from '../../src/game/hunters/mind/numbers';
import { RunnerMind } from '../../src/game/hunters/mind/RunnerMind';
import { v3 } from '../../src/game/vec';
import { habitsOf, type Habits } from '../../src/game/wildlife/habits';
import { at, seatOf, SPIDER, Stage, type StageOptions, type Told } from './hunterMindRig';

/** How long their bodies take over each act, s, as those are being made. When they are in the game this is in `data/hunters.json`. */
const ACTS: Readonly<Record<'spider.wolf' | 'spider.huntsman', Make['acts']>> = {
  'spider.wolf': { rears: 0.8, charges: 0.7, grabs: 0.3, bites: 0.55, shakes: 1.3, flinches: 0.3, dies: 1.8 },
  'spider.huntsman': { flattens: 0.95, darts: 0.35, grabs: 0.25, bites: 0.5, shakes: 1.2, flinches: 0.25, dies: 1.7 },
};
type Id = keyof typeof ACTS;
const IDS = Object.keys(ACTS) as readonly Id[], LONG = 2.5;
const makeFor = (id: Id): Make<RunnerNumbers> => makeOf<RunnerNumbers>(habitsOf(id) as Habits, next[id], ACTS[id], hunts);
const MAKE = { 'spider.wolf': makeFor('spider.wolf'), 'spider.huntsman': makeFor('spider.huntsman') }, WOLF = MAKE['spider.wolf'], CANE = MAKE['spider.huntsman'];
/** Points of one of level 1: a guess, for neither has any yet. */
const STATS = { health: 1200, stamina: 130, bite: 18 };

/** One of them at `at(0, 0)`, hungry, looking east, and at its own time of day. */
function stageOf(id: Id, options: StageOptions = {}, Kind: new (...of: ConstructorParameters<typeof RunnerMind>) => RunnerMind = RunnerMind): Stage {
  const stage = new Stage(SPIDER, { hunger: 0.6, ...options, mind: (seat: HunterSeat): Mind => new Kind({ ...seat, stats: STATS }, MAKE[id], LONG) as unknown as Mind });
  (stage.mind as unknown as { tread: { heading: number } }).tread.heading = Math.PI / 2;
  stage.light = 0.1;
  return stage;
}
/** Every number in there with the words beside it. */
function* told(o: unknown, path = ''): Generator<{ readonly path: string; readonly says: unknown }> {
  if (Array.isArray(o)) {
    if (o.length === 2 && typeof o[1] === 'string') yield { path, says: o[1] };
    else for (const [i, v] of o.entries()) yield* told(v, `${path}.${i}`);
  } else if (typeof o === 'object' && o !== null) {
    for (const [k, v] of Object.entries(o)) if (k !== 'says' && k !== 'id') yield* told(v, `${path}.${k}`);
  } else yield { path, says: null };
}
const order = (stage: Stage): Act[] => stage.acts.map(({ act }) => act);
/** Somebody is there and doesn't keep still, though she stays where she is: neither sees much of one who doesn't move. */
const fidgets = (stage: Stage, name: string, x: number, z: number, more: Partial<Somebody> = {}): Told => stage.puts(name, x, z, { going: v3(0, 0, 1.2), ...more });

describe('their numbers', () => {
  it('each have a plain line beside them, and every blow has its sign', () => {
    for (const id of IDS) {
      const all = [...told(next[id])], { acts, mind } = MAKE[id];
      expect(all.length).toBeGreaterThan(40);
      for (const { path, says } of all) {
        expect(typeof says, `${id}${path}`).toBe('string');
        expect(says, `${id}${path}`).not.toMatch(/ [-–—] /);
      }
      expect(acts[mind.sign], id).toBeGreaterThanOrEqual(LEAST_SIGN);
      expect(acts[mind.rush], id).toBeGreaterThan(0);
      expect((acts.shakes ?? 0) * mind.thrown, id).toBeGreaterThanOrEqual(LEAST_SIGN);
      // It gets as far in one rush as it gives its sign from.
      expect(mind.rushes * (acts[mind.rush] ?? 0), id).toBeGreaterThan(mind.strikes);
    }
  });
});

describe('the wolf spider', () => {
  it('runs straight at whoever she has picked, gives her sign, charges, takes hold and bites, and nothing without the one before', () => {
    const stage = stageOf('spider.wolf'), her = fidgets(stage, 'a1', 15, 3);
    let fastest = 0;
    stage.until(() => stage.blows.length > 0, 20, () => {
      // In her jaws she goes nowhere.
      if (stage.mind.holds === null) stage.goes(her, 2, 0);
      if (stage.act === 'walks') fastest = Math.max(fastest, stage.mind.moved.speed);
    });
    expect(fastest).toBeGreaterThan(0.9 * WOLF.mind.hurries);
    const did = order(stage), from = did.lastIndexOf('rears');
    expect(did.slice(from)).toEqual(['rears', 'charges', 'grabs', 'bites']);
    expect(did.indexOf('walks')).toBeLessThan(from);
    expect(stage.blows[0]).toMatchObject({ on: 'a1', attack: 'bite', flung: null });
    expect(stage.blows[0].effects.map(({ id }) => id)).toEqual(['bleeding']);
    expect(stage.blows[0].t - stage.acts[from].t).toBeGreaterThan(WOLF.acts.rears ?? 1);
    // She holds her until then, and lets go of her with the bite.
    expect(stage.mind.holds).toBeNull();
  });

  it('is somebody to be kept from her as long as she is after her', () => {
    const stage = stageOf('spider.wolf');
    fidgets(stage, 'a1', 16, 0);
    stage.until(() => stage.mind.after === 'a1', 5);
    stage.step();
    expect(stage.mind.threat).toMatchObject({ after: 'a1', reach: WOLF.mind.reach });
    expect(stage.mind.tells).toMatchObject({ doing: 'hunts', on: 'a1' });
  });

  it('bends after somebody who only walks aside while she charges, and misses who runs', () => {
    const caught = (speed: number): number => {
      let many = 0;
      for (let n = 0; n < 10; n += 1) {
        const stage = stageOf('spider.wolf', { n }), her = fidgets(stage, 'a1', 8, 0);
        stage.until(() => stage.act === 'rears', 10);
        const { forward: { x, z } } = stage.mind.moved;
        stage.until(() => stage.act !== 'rears' && stage.act !== 'charges', 5, () => { if (stage.act === 'charges') stage.goes(her, z * speed, -x * speed); });
        many += stage.act === 'grabs' ? 1 : 0;
      }
      return many;
    };
    expect(caught(0)).toBe(10);
    expect(caught(4)).toBeGreaterThan(6);
    expect(caught(16)).toBe(0);
  });

  it('stands there for a while when she has met nobody, and gets whoever steps in her way instead', () => {
    const missed = stageOf('spider.wolf'), gone = fidgets(missed, 'a1', 8, 0);
    missed.until(() => missed.act === 'charges', 10);
    gone.at = at(8, 20);
    missed.until(() => missed.act === 'stands', 3);
    expect(missed.blows).toHaveLength(0);
    missed.plays(WOLF.mind.misses[0] - 0.1);
    expect(missed.act).toBe('stands');
    const barred = stageOf('spider.wolf');
    fidgets(barred, 'a1', 8, 0);
    barred.until(() => barred.act === 'charges', 10);
    barred.puts('g1', 5, 0);
    barred.until(() => barred.blows.length > 0, 3);
    expect(barred.blows[0].on).toBe('g1');
  });

  it('gives up on whoever keeps running as fast as she does: out of breath, after so many seconds, or too far from home', () => {
    const stage = stageOf('spider.wolf'), her = fidgets(stage, 'a1', 12, 0);
    stage.until(() => stage.mind.after === 'a1', 5);
    const from = stage.t;
    stage.until(() => stage.mind.after === null, 30, () => stage.goes(her, WOLF.mind.hurries, 0));
    expect(stage.t - from).toBeLessThanOrEqual(WOLF.mind.patience + 0.2);
    expect(stage.blows).toHaveLength(0);
    // And leaves her alone for a while.
    const left = stage.t;
    her.at = at(stage.mind.moved.at.wx - at(0, 0).wx + 16, 0);
    stage.plays(10, () => expect(stage.mind.after).toBeNull());
    expect(stage.t - left).toBeLessThan(WOLF.mind.bored);
    // With little breath she begins with nobody, and her own place is where she turns back.
    const far = stageOf('spider.wolf', { away: habitsOf('spider.wolf')!.follows.leash - 5 });
    fidgets(far, 'a1', 14, 0);
    far.plays(6, () => expect(far.mind.after).toBeNull());
  });

  it('gets away from whoever has bitten her in three meetings of ten, and fights back in the others', () => {
    let fled = 0, fought = 0;
    for (let n = 0; n < 120; n += 1) {
      const stage = stageOf('spider.wolf', { n, hunger: 0.1, away: 40, fps: 30 });
      stage.temper = 0;
      fidgets(stage, 'a1', 2.5, 0);
      stage.plays(0.3);
      stage.mind.bitten('a1', 'legs', 0.001);
      stage.plays(1);
      if (stage.mind.tells.doing === 'flees') fled += 1;
      else if (stage.mind.after === 'a1' || stage.act === 'rears') fought += 1;
    }
    expect(fled + fought).toBe(120);
    expect(Math.abs(fled / 120 - habitsOf('spider.wolf')!.defends.runs)).toBeLessThan(0.13);
  });

  it('runs away when she is badly hurt, rests, and comes back', () => {
    const stage = stageOf('spider.wolf', { n: 2 }), her = fidgets(stage, 'a1', 6, 0);
    stage.plays(0.5);
    stage.health = 0.3;
    stage.mind.bitten('a1', 'middle', 0.05);
    stage.plays(3);
    expect(stage.far(her)).toBeGreaterThan(18);
    expect(stage.mind.tells.doing).toBe('flees');
    stage.until(() => stage.mind.tells.doing !== 'flees', 60);
    expect(stage.mind.breath).toBeGreaterThanOrEqual(WOLF.mind.rested - 0.05);
  });

  it('catches a fly on the ground and eats it', () => {
    const stage = stageOf('spider.wolf'), caught: string[] = [];
    fidgets(stage, 'i:housefly:0.0.1', 15, 3, { what: 'housefly', counts: 0, length: 0.65 });
    stage.until(() => { caught.push(...stage.mind.taken); return caught.length > 0; }, 30);
    stage.takes('i:housefly:0.0.1');
    stage.step();
    expect(caught).toEqual(['i:housefly:0.0.1']);
    expect(stage.blows).toHaveLength(0);
    stage.until(() => stage.mind.tells.doing === 'eats', 3);
  });

  it('shakes off whoever hangs on her, and is as good on a slow phone as on a fast one', () => {
    const stage = stageOf('spider.wolf'), her = fidgets(stage, 'a1', 0.3, 0);
    stage.mind.bitten('a1', 'back', 0.01);
    her.hangsOn = stage.mind.moved.name;
    stage.until(() => stage.blows.length > 0, 8);
    expect(stage.blows[0].attack).toBe('shake');
    for (const fps of [15, 30, 120]) {
      const slow = stageOf('spider.wolf', { fps });
      fidgets(slow, 'a1', 12, 0);
      slow.until(() => slow.blows.length > 0, 10);
      expect(slow.blows[0].t, `${fps}`).toBeLessThan(5);
    }
  });
});

describe('one that lies in wait', () => {
  const HOME = { away: 0 } as const;

  it('sits at its own place and lets everybody be who isn’t within its reach, for as long as it takes, and nobody can see that it is after her', () => {
    const stage = stageOf('spider.huntsman', HOME, AmbushMind), her = fidgets(stage, 'a1', 24, 0);
    stage.plays(90, () => {
      // She goes to and fro out there.
      stage.goes(her, 0, 4 * Math.sin(stage.t * 0.5));
      expect(stage.mind.after).toBeNull();
      expect(stage.mind.threat).toBeNull();
      expect(stage.far({ at: at(0, 0) })).toBeLessThan(0.01);
    });
    expect(new Set(order(stage))).toEqual(new Set(['stands', 'watches'].filter((act) => order(stage).includes(act as Act))));
  });

  it('gives its sign as soon as somebody has come near enough, darts at her, and goes back to its place', () => {
    const stage = stageOf('spider.huntsman', HOME, AmbushMind), her = fidgets(stage, 'a1', 24, 0);
    stage.until(() => stage.act === 'flattens', 20, () => stage.goes(her, -3, 0));
    expect(stage.far(her)).toBeLessThanOrEqual(CANE.mind.strikes + 0.2);
    stage.until(() => stage.blows.length > 0, 4);
    const did = order(stage);
    expect(did.slice(did.lastIndexOf('flattens'))).toEqual(['flattens', 'darts', 'grabs', 'bites']);
    expect(stage.blows[0].effects.map(({ id }) => id)).toEqual(['venom', 'slowed']);
    const { at: { wx } } = stage.mind.moved;
    expect(wx - at(0, 0).wx).toBeGreaterThan(5);
    stage.takes('a1');
    stage.until(() => stage.far({ at: at(0, 0) }) < 2 && stage.act === 'stands', 60);
  });

  it('never follows anybody who has got away', () => {
    const stage = stageOf('spider.huntsman', HOME, AmbushMind), her = fidgets(stage, 'a1', 13, 0);
    stage.until(() => stage.act === 'darts', 10);
    her.at = at(60, 10);
    stage.plays(20);
    expect(stage.blows).toHaveLength(0);
    expect(stage.far({ at: at(0, 0) })).toBeLessThan(2);
  });
});

describe('the cane spider', () => {
  it('goes hunting when she is hungry, and else sits where she is', () => {
    const goes = (hunger: number): boolean => {
      const stage = stageOf('spider.huntsman', { hunger, away: 60 });
      fidgets(stage, 'a1', 20, 0);
      let after = false;
      stage.plays(4, () => { after ||= stage.mind.after === 'a1'; });
      return after;
    };
    expect(goes(0.2)).toBe(false);
    expect(goes(0.7)).toBe(true);
  });
});

it('a seat of theirs is one like any other', () => {
  expect(seatOf(SPIDER, at(0, 0)).now?.hunger).toBeDefined();
});
