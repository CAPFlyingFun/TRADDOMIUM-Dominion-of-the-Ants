/**
 * Those who strike along the ground (`RunnerMind.ts`): the wolf spider, who runs down what she meets, the cane spider, who sits still and is on somebody in a dart, and the ant-mimic, who walks up like an ant and only defends herself against
 * ants. And one way to hunt that nobody in the game has yet: lying in wait (`AmbushMind.ts`), tried with the cane spider's numbers. What they share with the jumping spider, hunger, the choice and the meal, is in `hunterHunger.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import hunters from '../../src/game/data/hunters.json';
import { LEAST_SIGN, RUSHES, SIGNS } from '../../src/game/hunters/acts';
import type { Act } from '../../src/game/hunters/contract';
import { longOf } from '../../src/game/hunters/kinds';
import { AmbushMind } from '../../src/game/hunters/mind/AmbushMind';
import type { HunterSeat, Somebody } from '../../src/game/hunters/mind/contract';
import type { Mind } from '../../src/game/hunters/mind/Mind';
import { mindOf } from '../../src/game/hunters/mind/make';
import { CANE as CANES, MIMIC as MIMICS, WOLF as WOLVES } from '../../src/game/hunters/mind/numbers';
import { v3 } from '../../src/game/vec';
import { habitsFor } from '../../src/game/wildlife/habits';
import type { Solid } from '../../src/game/ground/surface';
import { at, CANE, decided, handMade, lightFor, MIMIC, Stage, WOLF, type StageOptions, type Told } from './hunterMindRig';

const RUNNERS = [WOLF, CANE, MIMIC] as const;
type Runner = (typeof RUNNERS)[number];
const NUMBERS = { [WOLF]: WOLVES, [CANE]: CANES, [MIMIC]: MIMICS } as const;

/** One of them at `at(0, 0)`, hungry, looking east, and at its own time of day. */
function stageOf(species: Runner, options: StageOptions = {}): Stage {
  const stage = new Stage(species, { hunger: 0.6, ...options });
  (stage.mind as unknown as { tread: { heading: number } }).tread.heading = Math.PI / 2;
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
/** Somebody is there and doesn't keep still, though she stays where she is: none of them sees much of one who doesn't move. */
const fidgets = (stage: Stage, name: string, x: number, z: number, more: Partial<Somebody> = {}): Told => stage.puts(name, x, z, { going: v3(0, 0, 1.2), ...more });
const fly = { what: 'housefly', counts: 0, length: 0.65 } as const;

describe('their numbers', () => {
  it('each have a plain line beside them, and every blow has its sign', () => {
    for (const species of RUNNERS) {
      const { mind: lines, attacks } = hunters[species], all = [...told({ mind: lines, attacks })], { acts, mind } = NUMBERS[species];
      expect(all.length).toBeGreaterThan(40);
      for (const { path, says } of all) {
        expect(typeof says, `${species}${path}`).toBe('string');
        expect(says, `${species}${path}`).not.toMatch(/ [-–—] /);
      }
      expect(acts[SIGNS[species]], species).toBeGreaterThanOrEqual(LEAST_SIGN);
      expect((acts.shakes ?? 0) * mind.thrown, species).toBeGreaterThanOrEqual(LEAST_SIGN);
      // It gets as far in one rush as it gives its sign from, with its jaws before it.
      expect(mind.rushes * (acts[RUSHES[species]] ?? 0) + mind.jaws, species).toBeGreaterThan(mind.strikes);
      // And its jaws are where a body of that length has them, not where its middle is.
      expect(mind.jaws / longOf(species), species).toBeCloseTo(0.5, 1);
    }
  });

  it('make three animals of them: one is faster than a Worker on foot and one much faster, for a shorter while, and one doesn’t run after anybody', () => {
    const RUSH = 16, MARCH = 10;
    expect(WOLVES.mind.hurries).toBeGreaterThan(RUSH);
    expect(CANES.mind.hurries).toBeGreaterThan(WOLVES.mind.hurries);
    expect(MIMICS.mind.hurries).toBeLessThan(MARCH / 2);
    expect(CANES.mind.tires).toBeGreaterThan(WOLVES.mind.tires);
    expect(CANES.mind.rushes).toBeGreaterThan(1.5 * WOLVES.mind.rushes);
    expect(CANES.mind.stays[0]).toBeGreaterThan(WOLVES.mind.stays[0]);
    expect(MIMICS.mind.stays[1]).toBeLessThan(WOLVES.mind.stays[1]);
    expect([longOf(WOLF), longOf(CANE), longOf(MIMIC)]).toEqual([1.5, 2.5, 0.6]);
  });
});

describe('the wolf spider', () => {
  const { mind: N, acts: ACTS } = WOLVES, { follows: { leash, patience }, defends } = habitsFor(WOLF)!;

  it('runs straight at whoever she has picked, gives her sign, charges, takes hold and bites, and nothing without the one before', () => {
    const stage = stageOf(WOLF), her = fidgets(stage, 'a1', 15, 3);
    let fastest = 0;
    stage.until(() => stage.blows.length > 0, 20, () => {
      // In her jaws she goes nowhere.
      if (stage.mind.holds === null) stage.goes(her, 2, 0);
      if (stage.act === 'walks') fastest = Math.max(fastest, stage.mind.moved.speed);
    });
    expect(fastest).toBeGreaterThan(0.9 * N.hurries);
    const did = order(stage), from = did.lastIndexOf('rears');
    expect(did.slice(from)).toEqual(['rears', 'charges', 'grabs', 'bites']);
    expect(did.indexOf('walks')).toBeLessThan(from);
    expect(stage.blows[0]).toMatchObject({ on: 'a1', attack: 'bite', flung: null });
    expect(stage.blows[0].effects.map(({ id }) => id)).toEqual(['bleeding']);
    expect(stage.blows[0].t - stage.acts[from].t).toBeGreaterThan(ACTS.rears ?? 1);
    // She holds her until then, and lets go of her with the bite.
    expect(stage.mind.holds).toBeNull();
  });

  it('is somebody to be kept from her as long as she is after her', () => {
    const stage = stageOf(WOLF);
    fidgets(stage, 'a1', 16, 0);
    stage.until(() => stage.mind.after === 'a1', 5);
    stage.step();
    expect(stage.mind.threat).toMatchObject({ after: 'a1', reach: N.reach, length: 1.5 });
    expect(stage.mind.tells).toMatchObject({ doing: 'hunts', on: 'a1' });
  });

  it('bends after somebody who only walks aside while she charges, and misses who runs', () => {
    const caught = (speed: number): number => {
      let many = 0;
      for (let n = 0; n < 10; n += 1) {
        const stage = stageOf(WOLF, { n }), her = fidgets(stage, 'a1', 6.5, 0);
        stage.until(() => stage.act === 'rears', 10);
        const { forward: { x, z } } = stage.mind.moved;
        stage.until(() => stage.act !== 'rears' && stage.act !== 'charges', 5, () => { if (stage.act === 'charges') stage.goes(her, z * speed, -x * speed); });
        many += stage.act === 'grabs' ? 1 : 0;
      }
      return many;
    };
    expect(caught(0)).toBe(10);
    expect(caught(3)).toBeGreaterThan(6);
    expect(caught(16)).toBe(0);
  });

  it('stands there for a while when she has met nobody, and gets whoever steps in her way instead', () => {
    const missed = stageOf(WOLF), gone = fidgets(missed, 'a1', 6, 0);
    missed.until(() => missed.act === 'charges', 10);
    gone.at = at(8, 20);
    missed.until(() => missed.act === 'stands', 3);
    expect(missed.blows).toHaveLength(0);
    missed.plays(N.misses[0] - 0.1);
    expect(missed.act).toBe('stands');
    const barred = stageOf(WOLF);
    fidgets(barred, 'a1', 6.5, 0);
    barred.until(() => barred.act === 'charges', 10);
    barred.puts('g1', 4, 0);
    barred.until(() => barred.blows.length > 0, 3);
    expect(barred.blows[0].on).toBe('g1');
  });

  it('gives up on whoever keeps running as fast as she does: out of breath, after so many seconds, or too far from home', () => {
    const stage = stageOf(WOLF), her = fidgets(stage, 'a1', 12, 0);
    stage.until(() => stage.mind.after === 'a1', 5);
    const from = stage.t;
    stage.until(() => stage.mind.after === null, 30, () => stage.goes(her, N.hurries, 0));
    expect(stage.t - from).toBeLessThanOrEqual(patience + 0.2);
    expect(stage.blows).toHaveLength(0);
    // And leaves her alone for a while.
    const left = stage.t;
    her.at = at(stage.mind.moved.at.wx - at(0, 0).wx + 16, 0);
    stage.plays(10, () => expect(stage.mind.after).toBeNull());
    expect(stage.t - left).toBeLessThan(N.bored);
    // With little breath she begins with nobody, and her own place is where she turns back.
    const far = stageOf(WOLF, { away: leash - 5 });
    fidgets(far, 'a1', 14, 0);
    far.plays(6, () => expect(far.mind.after).toBeNull());
  });

  it('lets somebody be whom she has charged at in vain a few times, if that one has done nothing to her, and waits between two charges', () => {
    const stage = stageOf(WOLF, { n: 3 }), her = fidgets(stage, 'a1', 6, 0);
    stage.until(() => stage.mind.after === null && stage.many('charges') > 0, 60, () => {
      if (stage.act === 'charges') her.at = at(stage.mind.moved.at.wx - at(0, 0).wx - 3, stage.mind.moved.at.wz - at(0, 0).wz - 5);
    });
    const signs = stage.acts.filter(({ act }) => act === 'rears').map(({ t }) => t);
    expect(stage.many('charges')).toBe(N.tries);
    expect(stage.blows).toHaveLength(0);
    // What she has missed for, and what she goes round her for besides.
    for (let i = 1; i < signs.length; i += 1) expect(signs[i] - signs[i - 1]).toBeGreaterThan((ACTS.rears ?? 0) + N.misses[0] + N.ready[0]);
  });

  it('isn’t beaten by whoever only goes round and round her: she strikes all the same, or gets clear of that one first', () => {
    for (const pace of [8, 11, 14]) for (const n of [1, 2, 3]) {
      const stage = stageOf(WOLF, { n }), her = fidgets(stage, 'a1', 1.3, 0);
      let round = 0, clear = 0, was = 0;
      stage.plays(20, () => {
        const { at: p } = stage.mind.moved, near = stage.far(her);
        if (near > 4 && was <= 4) clear += 1;
        was = near;
        if (near < 1.6) round += (pace / 1.3) * stage.dt;
        else round = Math.atan2(her.at.wx - p.wx, her.at.wz - p.wz);
        const x = p.wx + Math.sin(round) * 1.3 - her.at.wx, z = p.wz + Math.cos(round) * 1.3 - her.at.wz, long = Math.hypot(x, z) || 1, speed = Math.min(pace, long / stage.dt);
        if (stage.mind.holds === null) stage.goes(her, (x / long) * speed, (z / long) * speed);
      });
      expect(stage.blows.length + clear, `${pace} ${n}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('gets away from whoever has bitten her in three meetings of ten, and fights back in the others', () => {
    let fled = 0, fought = 0;
    for (let n = 0; n < 120; n += 1) {
      const stage = stageOf(WOLF, { n, hunger: 0.1, away: 40, fps: 30 });
      stage.temper = 0;
      fidgets(stage, 'a1', 1.5, 0);
      stage.plays(0.3);
      stage.mind.bitten('a1', 'legs', 0.001);
      stage.plays(1);
      if (stage.mind.tells.doing === 'flees') fled += 1;
      else if (stage.mind.after === 'a1' || stage.act === 'rears') fought += 1;
    }
    expect(fled + fought).toBe(120);
    expect(Math.abs(fled / 120 - defends.runs)).toBeLessThan(0.13);
  });

  it('runs away when she is badly hurt, rests, and comes back', () => {
    const stage = stageOf(WOLF, { n: 2 }), her = fidgets(stage, 'a1', 6, 0);
    stage.plays(0.5);
    stage.health = 0.3;
    stage.mind.bitten('a1', 'middle', 0.05);
    stage.plays(3);
    expect(stage.far(her)).toBeGreaterThan(18);
    expect(stage.mind.tells.doing).toBe('flees');
    stage.until(() => stage.mind.tells.doing !== 'flees', 60);
    expect(stage.mind.breath).toBeGreaterThanOrEqual(N.rested - 0.05);
  });

  it('catches a fly on the ground and eats it', () => {
    const stage = stageOf(WOLF), caught: string[] = [];
    fidgets(stage, 'i:housefly:0.0.1', 15, 3, fly);
    stage.until(() => { caught.push(...stage.mind.taken); return caught.length > 0; }, 30);
    stage.takes('i:housefly:0.0.1');
    stage.step();
    expect(caught).toEqual(['i:housefly:0.0.1']);
    expect(stage.blows).toHaveLength(0);
    stage.until(() => stage.mind.tells.doing === 'eats', 3);
  });

  it('shakes off whoever hangs on her, and is as good on a slow phone as on a fast one', () => {
    const stage = stageOf(WOLF), her = fidgets(stage, 'a1', 0.3, 0);
    stage.mind.bitten('a1', 'back', 0.01);
    her.hangsOn = stage.mind.moved.name;
    stage.until(() => stage.blows.length > 0, 8);
    expect(stage.blows[0].attack).toBe('shake');
    for (const fps of [15, 30, 120]) {
      const slow = stageOf(WOLF, { fps });
      fidgets(slow, 'a1', 12, 0);
      slow.until(() => slow.blows.length > 0, 10);
      expect(slow.blows[0].t, `${fps}`).toBeLessThan(5);
    }
  });
});

describe('all three of them', () => {
  /** Whoever bites it is answered, and it looks at her. */
  const angry = (species: Runner, options: StageOptions = {}): Stage => {
    const stage = stageOf(species, options);
    decided(stage.mind);
    return stage;
  };

  it('are off past whoever steps aside at the sign, and then they stand open', () => {
    for (const species of RUNNERS) for (const n of [0, 1, 2, 3, 4]) {
      const { mind: { strikes, misses }, acts } = NUMBERS[species], stage = angry(species, { n }), her = fidgets(stage, 'a1', strikes * 0.8, 0), sign = SIGNS[species], rush = RUSHES[species];
      stage.step();
      stage.mind.bitten('a1', 'legs', 0);
      stage.until(() => stage.act === sign, 10);
      const seen = stage.t;
      // It turns after her for as long as it gives its sign. After 0.4 s she keeps out of the line it looks along, two centimetres to one side of that.
      const steps = (): void => {
        const { at: p, forward: { x, z } } = stage.mind.moved, off = (her.at.wx - p.wx) * z - (her.at.wz - p.wz) * x;
        if (stage.t - seen > 0.4 && off < 2) stage.goes(her, z * 16, -x * 16);
      };
      stage.until(() => stage.act !== sign, 3, steps);
      expect(stage.act, `${species} ${n}`).toBe(rush);
      stage.until(() => stage.act !== rush, 1, steps);
      expect([stage.act, stage.blows.length], `${species} ${n}`).toEqual(['stands', 0]);
      stage.plays(misses[0] - 0.1);
      expect(['stands', 'flinches'], `${species} ${n}`).toContain(stage.act);
      expect(acts[sign]).toBeGreaterThanOrEqual(LEAST_SIGN);
    }
  });

  it('can’t run away for ever: that takes breath, and whoever stays behind them they turn on before it is gone', () => {
    for (const species of RUNNERS) {
      const { mind: { rested, flees } } = NUMBERS[species], stage = angry(species, { n: 2 }), her = fidgets(stage, 'a1', 2, 0);
      // As fast as it is, she keeps right behind it.
      const follows = (): void => {
        const { at: p } = stage.mind.moved, far = stage.far(her);
        if (far > 1.2) stage.goes(her, ((p.wx - her.at.wx) / far) * flees, ((p.wz - her.at.wz) / far) * flees);
      };
      stage.plays(0.3);
      stage.health = 0.2;
      stage.mind.bitten('a1', 'middle', 0.05);
      stage.until(() => stage.mind.tells.doing === 'flees', 3, follows);
      const from = stage.t;
      let least = 1;
      stage.until(() => stage.mind.after === 'a1', 60, () => {
        follows();
        least = Math.min(least, stage.mind.breath);
        // She bites it whenever it stops.
        if (stage.act !== 'walks' && Math.floor(stage.t) !== Math.floor(stage.t - stage.dt)) stage.mind.bitten('a1', 'legs', 0.001);
      });
      expect(stage.t - from, species).toBeGreaterThan(2);
      expect(least, species).toBeGreaterThan(rested - 0.05);
      expect(stage.many('staggers'), species).toBe(0);
    }
  });

  it('answer whoever bites them wherever that is, though they go after nobody that far from home', () => {
    for (const species of RUNNERS) {
      const { follows: { leash } } = habitsFor(species)!, stage = angry(species, { away: leash + 15 }), her = fidgets(stage, 'a1', 4, 0);
      stage.temper = 100;
      stage.plays(0.5);
      expect(stage.mind.after, species).toBeNull();
      her.at = at(stage.mind.moved.at.wx - at(0, 0).wx + 1.2, stage.mind.moved.at.wz - at(0, 0).wz);
      stage.mind.bitten('a1', 'legs', 0.002);
      stage.plays(0.5);
      expect(stage.mind.after, species).toBe('a1');
    }
  });

  it('don’t get at whoever hides where the stems stand too close for them', () => {
    // A clump of grass, 4 cm to each side of her, with half a centimetre between two stems. The mimic is as slim as an ant and gets in anywhere, but she hunts no ants.
    const stems: Solid[] = [];
    for (let i = 0; i < 40; i += 1) for (const r of [3.4, 4]) {
      const a = ((i + (r === 4 ? 0.5 : 0)) / 40) * Math.PI * 2, x = at(20, 0).wx + Math.cos(a) * r, z = at(20, 0).wz + Math.sin(a) * r;
      stems.push({ shape: 'capsule', kind: 'plant', ax: x, ay: -1, az: z, bx: x, by: 9, bz: z, ra: 0.06, rb: 0.06 });
    }
    for (const species of [WOLF, CANE] as const) for (const n of [0, 1, 2]) {
      const stage = angry(species, { n, ground: handMade(stems) }), her = fidgets(stage, 'a1', 20, 0);
      let nearest = Infinity;
      stage.plays(40, () => {
        // It minds her all the while.
        if (Math.floor(stage.t / 3) !== Math.floor((stage.t - stage.dt) / 3)) stage.mind.bitten('a1', 'legs', 0);
        nearest = Math.min(nearest, stage.far(her));
      });
      expect(nearest, `${species} ${n}`).toBeLessThan(9);
      expect(nearest, `${species} ${n}`).toBeGreaterThan(3.4);
      expect(stage.blows, `${species} ${n}`).toHaveLength(0);
    }
  });
});

describe('the cane spider', () => {
  const { mind: N, acts: ACTS } = CANES;

  it('goes hunting when she is hungry, and else sits where she is', () => {
    const goes = (hunger: number): boolean => {
      const stage = stageOf(CANE, { hunger, away: 60 });
      fidgets(stage, 'a1', 20, 0);
      let after = false;
      stage.plays(4, () => { after ||= stage.mind.after === 'a1'; });
      return after;
    };
    expect(goes(0.2)).toBe(false);
    expect(goes(0.7)).toBe(true);
    // Most of the time she doesn't move a leg.
    let still = 0;
    for (let n = 0; n < 20; n += 1) {
      const stage = stageOf(CANE, { hunger: 0.2, n, fps: 20 }), { at: from } = stage.mind.moved;
      stage.plays(8);
      if (Math.hypot(stage.mind.moved.at.wx - from.wx, stage.mind.moved.at.wz - from.wz) < 0.05) still += 1;
    }
    expect(still).toBeGreaterThan(10);
  });

  it('is on somebody in one dart from more than ten of her lengths away, and who steps aside at the sign isn’t there any more', () => {
    const stage = stageOf(CANE), her = fidgets(stage, 'a1', 13, 0);
    stage.until(() => stage.act === 'darts', 10);
    const from = stage.t;
    stage.until(() => stage.act === 'grabs', 1);
    expect(stage.t - from).toBeLessThan(0.3);
    expect(her.length * 10).toBeLessThan(13);
    let caught = 0;
    for (let n = 0; n < 10; n += 1) {
      const dodged = stageOf(CANE, { n }), quick = fidgets(dodged, 'a1', 12, 0);
      dodged.until(() => dodged.act === 'flattens', 10);
      const seen = dodged.t, { forward: { x, z } } = dodged.mind.moved;
      // She needs half a second to see it, and then she runs aside.
      dodged.until(() => dodged.act !== 'flattens' && dodged.act !== 'darts', 5, () => { if (dodged.t - seen > 0.5) dodged.goes(quick, z * 16, -x * 16); });
      caught += dodged.act === 'grabs' ? 1 : 0;
    }
    expect(caught).toBe(0);
    expect(ACTS.flattens).toBeGreaterThan(0.9);
    expect(N.strikes).toBeGreaterThan(12);
  });
});

describe('the ant-mimic', () => {
  const { mind: N } = MIMICS;

  it('lets ants be, however hungry she is and however near they come by, and makes way for them', () => {
    for (let n = 0; n < 12; n += 1) {
      const stage = stageOf(MIMIC, { n, hunger: 0.95 }), her = fidgets(stage, 'a1', 9, 1.6);
      // Straight on past her, as ants go.
      stage.plays(4, () => {
        stage.goes(her, -5, 0);
        expect(stage.mind.after).toBeNull();
      });
      expect(stage.many('crouches')).toBe(0);
    }
  });

  it('lunges at whoever keeps right beside her for too long, and only after her sign', () => {
    let lunged = 0;
    for (let n = 0; n < 10; n += 1) {
      const stage = stageOf(MIMIC, { n, hunger: 0.2 }), her = fidgets(stage, 'a1', 0.9, 0);
      // Whichever way she goes, that one is at her side.
      const follows = (): void => {
        const { at: p } = stage.mind.moved, near = stage.far(her);
        if (near > 0.9 && stage.mind.holds === null) stage.goes(her, ((p.wx - her.at.wx) / near) * 9, ((p.wz - her.at.wz) / near) * 9);
      };
      stage.plays(8, follows);
      if (stage.blows.length === 0) continue;
      lunged += 1;
      const did = order(stage), from = did.indexOf('lunges');
      expect(did[from - 1]).toBe('crouches');
      expect(did[from + 1]).toBe('bites');
      expect(stage.blows[0]).toMatchObject({ on: 'a1', attack: 'bite' });
      expect(stage.blows[0].t).toBeGreaterThan(1.5 + (MIMICS.acts.crouches ?? 1));
    }
    expect(lunged).toBeGreaterThan(7);
  });

  it('walks up to a fly like an ant, creeps the last of the way, and lunges from close by', () => {
    const stage = stageOf(MIMIC), caught: string[] = [];
    fidgets(stage, 'i:housefly:0.0.1', 9, 1, fly);
    let from = 0;
    stage.until(() => { caught.push(...stage.mind.taken); return caught.length > 0; }, 40, () => { if (stage.act === 'crouches' && stage.mind.moved.since < 0.02) from = stage.far(stage.all[0]); });
    const did = order(stage);
    expect(did.indexOf('walks')).toBeLessThan(did.indexOf('creeps'));
    expect(did.indexOf('creeps')).toBeLessThan(did.indexOf('crouches'));
    expect(from).toBeLessThanOrEqual(N.strikes + 0.05);
    expect(Math.max(...stage.acts.map(() => 0), N.hurries)).toBeLessThan(6);
  });

  it('gets away from most of those who bite her', () => {
    let fled = 0;
    for (let n = 0; n < 60; n += 1) {
      const stage = stageOf(MIMIC, { n, hunger: 0.1, fps: 30 });
      fidgets(stage, 'a1', 0.9, 0);
      stage.plays(0.2);
      stage.mind.bitten('a1', 'legs', 0.01);
      stage.plays(1);
      if (stage.mind.tells.doing === 'flees') fled += 1;
    }
    expect(Math.abs(fled / 60 - habitsFor(MIMIC)!.defends.runs)).toBeLessThan(0.15);
  });
});

describe('one that lies in wait', () => {
  const ambush = (options: StageOptions = {}): Stage => stageOf(CANE, { ...options, mind: (seat: HunterSeat): Mind => new AmbushMind(seat, CANES, longOf(CANE)) as unknown as Mind });

  it('sits at its own place and lets everybody be who isn’t within its reach, for as long as it takes, and nobody can see that it is after her', () => {
    const stage = ambush(), her = fidgets(stage, 'a1', 24, 0);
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
    const stage = ambush(), her = fidgets(stage, 'a1', 24, 0);
    stage.until(() => stage.act === 'flattens', 20, () => stage.goes(her, -3, 0));
    expect(stage.far(her)).toBeLessThanOrEqual(CANES.mind.strikes + 0.2);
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
    const stage = ambush(), her = fidgets(stage, 'a1', 13, 0);
    stage.until(() => stage.act === 'darts', 10);
    her.at = at(60, 10);
    stage.plays(20);
    expect(stage.blows).toHaveLength(0);
    expect(stage.far({ at: at(0, 0) })).toBeLessThan(2);
  });
});

it('everybody has the mind that goes with how it hunts and strikes', () => {
  const kindOf = (species: Parameters<typeof lightFor>[0]): string => mindOf(new Stage(species).mind.seat).constructor.name;
  expect((['jumping-spider', 'stag-beetle', WOLF, CANE, MIMIC] as const).map(kindOf)).toEqual(['SpiderMind', 'BeetleMind', 'RunnerMind', 'RunnerMind', 'RunnerMind']);
});
