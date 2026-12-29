/** Getting caught in a web and out of it again: who is held by what, how fast she still is, what the feet of a black widow's web do, struggling and biting, and how hard each of it shakes the web. */
import { describe, expect, it } from 'vitest';
import raw from '../../src/game/data/webs.json';
import { ANT_KIND_IDS, type AntKindId, type Living } from '../../src/game/ants/kinds';
import { ABILITIES } from '../../src/game/abilities/table';
import { biteOf } from '../../src/game/fight/prey';
import { STAGES } from '../../src/game/life/growth';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { copy, v3, type Vec3 } from '../../src/game/vec';
import { beingOf } from '../../src/game/wild/being';
import type { CreatureKey } from '../../src/game/wild/species';
import { animalBody, antBody, type Body } from '../../src/game/webs/bodies';
import { knotAt, sortOf, SORTS, threadsIn, type Pattern, type Web } from '../../src/game/webs/contract';
import { planWeb } from '../../src/game/webs/plan';
import { SNARE, Snare, type Held, type Touch } from '../../src/game/webs/snare';
import { siteFor } from './websSites';
import { allOf, onThread, touch, touchesOf } from './websTouch';

const NAME = 'i:black-widow:12.-7.3', DT = 1 / 60, WEBS = new Map<string, Web>();
const webOf = (pattern: Pattern, seed = 3): Web => {
  const key = `${pattern} ${seed}`, web = WEBS.get(key) ?? planWeb(siteFor(pattern, seed), seed)!;
  WEBS.set(key, web);
  return web;
};
const grown = (id: string): number => STAGES.find((s) => s.id === id)!.from;
const ant = (kind: AntKindId = 'worker', stage = 'adult', more: Partial<Living> = {}): Living => ({ kind, growth: grown(stage), ...more });
const body = (kind: AntKindId = 'worker', stage = 'adult', more: Partial<Living> = {}): Body => antBody(ant(kind, stage, more), DEFAULT_SETTINGS);
const animal = (species: CreatureKey, size = 1, level = 1): Body => animalBody({ species, level, size, wild: {} });
const long = (web: Web, i: number): number => {
  const a = knotAt(web, web.from[i]), b = knotAt(web, web.to[i]);
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
};

/** One who stands at a web, frame by frame. */
class Stage {
  readonly at: Vec3;
  readonly shakes: { readonly hard: number; readonly s: number }[] = [];
  s = 0;
  constructor(readonly snare: Snare, readonly body: Body, at: Vec3, readonly who = 'a1') {
    this.at = copy(v3(), at);
  }
  /** So many seconds. `on`: what she touches, by itself or worked out. `wants`: how hard she goes on, that way. */
  runs(seconds: number, { on = [], wants = 0, way = v3(), stands = true, flies = false, does = () => {} }: { on?: readonly Touch[] | (() => readonly Touch[]); wants?: number; way?: Vec3; stands?: boolean; flies?: boolean; does?: (s: number) => void } = {}): Held | null {
    let held: Held | null = null;
    for (let t = 0; t < seconds - 1e-9; t += DT) {
      this.s += DT;
      this.snare.begins(DT);
      const pace = this.snare.of(this.who)?.pace ?? 1;
      this.at.x += way.x * pace * DT;
      this.at.y += way.y * pace * DT;
      this.at.z += way.z * pace * DT;
      held = this.snare.meets(this.who, this.body, { at: this.at, touching: typeof on === 'function' ? on() : on, wants, stands: stands && this.snare.of(this.who)?.hangs == null, flies }, DT);
      this.snare.keeps(this.who, this.at);
      does(this.s);
      this.snare.ends();
      for (const { hard } of this.snare.shakes) this.shakes.push({ hard, s: this.s });
      held = this.snare.of(this.who);
    }
    return held;
  }
}
const shaken = ({ shakes }: Stage, from = 0): number => shakes.filter(({ s }) => s >= from).reduce((sum, { hard }) => sum + hard, 0);
/** Several that don't lie side by side. */
const some = (all: readonly number[], many: number): number[] => Array.from({ length: many }, (_, i) => all[Math.floor((i * all.length) / many)]);

describe('what somebody is to a web', () => {
  it('goes by caste, stage and points, counted in grown Workers', () => {
    const pulls = (kind: AntKindId): number[] => STAGES.map(({ id }) => Number(body(kind, id).pulls.toFixed(2)));
    expect([pulls('worker'), pulls('soldier'), pulls('flyer')]).toEqual([[0.3, 0.48, 0.67, 0.85, 1], [0.49, 0.79, 1.09, 1.39, 1.63], [0.29, 0.47, 0.65, 0.83, 0.97]]);
    expect(body('worker', 'adult', { points: { carry: 150 } }).pulls).toBeGreaterThan(1.3);
    // As with real ones: a Worker weighs little more than a milligram and a half.
    expect([body(), body('soldier'), body('flyer')].map((b) => Number(b.weighs.toFixed(1)))).toEqual([1.6, 3.9, 9.2]);
    expect([body('flyer').wings, body('flyer', 'juvenile').wings, body('soldier').wings]).toEqual([true, false, false]);
  });

  it('and for animals by how long and thick they are, and their level', () => {
    const all = (['aphid', 'housefly', 'jumping-spider', 'stag-beetle'] as const).map((k) => animal(k).pulls);
    expect(all).toEqual([...all].sort((a, b) => a - b));
    // A fly is longer than a Worker and weaker: she carries many times her own weight, and it doesn't.
    expect([animal('aphid').pulls < 0.2, animal('housefly').pulls > 0.5, animal('housefly').pulls < 1, animal('stag-beetle').pulls > 10]).toEqual([true, true, true, true]);
    const strong = [...Array(400).keys()].map((n) => beingOf(1, `i:jumping-spider:5.5.${n}`, 0, DEFAULT_SETTINGS)!).find((b) => (b.wild.bite ?? 0) > 30)!;
    expect(animalBody(strong, 10).pulls).toBeGreaterThan(animalBody({ ...strong, wild: {} }, 10).pulls * 1.5);
    expect([animal('housefly').wings, animal('jumping-spider').wings]).toEqual([true, false]);
  });
});

describe('touching a web', () => {
  it('that is dry only bends it, however many threads there are, and shakes it a little', () => {
    const web = webOf('tangle'), snare = new Snare(NAME, web), dry = some([...allOf(web, 'tangle'), ...allOf(web, 'sheet')], 12).map((i) => touch(web, i, 0.5)), her = new Stage(snare, body(), dry[0].at);
    expect(dry.some((t) => t.sticky)).toBe(false);
    expect(her.runs(2, { on: dry, wants: 1 })).toBeNull();
    expect([snare.held.length, snare.changes]).toEqual([0, 0]);
    // Two seconds are eight small jolts, on a fast phone and on a slow one.
    expect(her.shakes.length).toBeGreaterThanOrEqual(7);
    expect(her.shakes.length).toBeLessThanOrEqual(9);
    expect(Math.max(...her.shakes.map((s) => s.hard))).toBe(SNARE.jolts.brushes);
    // Standing in it she shakes nothing.
    const still = new Stage(new Snare(NAME, web), body(), dry[0].at);
    still.runs(2, { on: dry });
    expect(still.shakes).toEqual([]);
  });

  it('that is sticky holds her at once, and she is slower with each until she is caught', () => {
    const web = webOf('wheel'), turns = some(allOf(web, 'spiral'), 12);
    const by = (b: Body): number[] => {
      const paces: number[] = [];
      for (let n = 1; n <= 12; n += 1) {
        const on = turns.slice(0, n).map((i) => touch(web, i, 0.5)), held = new Stage(new Snare(NAME, web), b, on[0].at).runs(DT, { on })!;
        expect(held.threads).toHaveLength(n);
        expect(held.caught).toBe(held.pace === 0);
        paces.push(held.pace);
      }
      for (let n = 1; n < 12; n += 1) expect(paces[n]).toBeLessThanOrEqual(paces[n - 1]);
      return paces;
    };
    // How many it takes to hold somebody fast who stands on the ground.
    const many = (b: Body): number => by(b).findIndex((p) => p === 0) + 1;
    expect(ANT_KIND_IDS.map((kind) => STAGES.map(({ id }) => many(body(kind, id))))).toEqual([[1, 2, 2, 3, 3], [2, 3, 4, 4, 5], [1, 2, 2, 3, 3]]);
    expect([many(animal('aphid')), many(animal('housefly')), many(body('worker', 'adult', { points: { carry: 150 } }))]).toEqual([1, 3, 4]);
  });

  it('is nothing to a beetle: it goes right through and tears what is in its way', () => {
    const web = webOf('tangle'), snare = new Snare(NAME, web), foot = touch(web, allOf(web, 'foot')[0]), dry = touch(web, allOf(web, 'sheet')[0], 0.5), it_ = new Stage(snare, animal('stag-beetle'), foot.at);
    // It has to go there: a web that hangs in its face doesn't tear by itself.
    expect(it_.runs(0.1, { on: [dry] })).toBeNull();
    expect(snare.changes).toBe(0);
    expect(it_.runs(0.1, { on: [foot, dry], wants: 1 })).toBeNull();
    expect([snare.isTorn(foot.thread), snare.isTorn(dry.thread), snare.changes]).toEqual([true, true, 2]);
    expect(Math.max(...it_.shakes.map((s) => s.hard))).toBe(SNARE.jolts.through);
    // A spider of another kind isn't strong enough for that.
    const other = new Stage(new Snare(NAME, web), animal('jumping-spider'), foot.at);
    expect(other.runs(0.1, { on: [foot], wants: 1 })?.threads).toEqual([foot.thread]);
  });

  it('in flight fouls her wings with the second thread, and somebody without wings hangs by the first', () => {
    const web = webOf('wheel'), [a, b] = some(allOf(web, 'spiral'), 2).map((i) => touch(web, i, 0.5));
    const flies = (on: Touch[], who: Body): Held => new Stage(new Snare(NAME, web), who, a.at).runs(0.1, { on, stands: false, flies: true })!;
    for (const who of [body('flyer'), animal('housefly')]) {
      expect([flies([a], who).caught, flies([a], who).hangs]).toEqual([false, null]);
      expect(flies([a, b], who).caught).toBe(true);
      expect(flies([a, b], who).hangs).not.toBeNull();
    }
    const hops = new Stage(new Snare(NAME, web), body('soldier'), a.at).runs(0.1, { on: [a], stands: false })!;
    expect([hops.caught, hops.pace, hops.hangs]).toEqual([true, 0, a.at]);
  });

  it('lets whoever comes loose in the air fall clear of it, until she has something under her feet or her wings have carried her for a moment', () => {
    const web = webOf('wheel'), [first, next] = some(allOf(web, 'spiral'), 2).map((i) => touch(web, i, 0.5));
    // Up there, held by one; it gives way, and from then on another is at her in every frame.
    const loose = (): Stage => {
      const her = new Stage(new Snare(NAME, web), body('flyer'), first.at);
      expect(her.runs(DT, { on: [first], stands: false })?.hangs).not.toBeNull();
      her.runs(DT, { stands: false, does: () => { while (!her.snare.bites(first.thread, 30, null)); } });
      expect(her.snare.of('a1')).toBeNull();
      return her;
    };
    const falls = loose();
    expect(falls.runs(2, { on: [next], stands: false })).toBeNull();
    expect(falls.runs(DT, { on: [next] })?.threads).toEqual([next.thread]);
    const flies = loose();
    expect(flies.runs(SNARE.clear - 2 * DT, { on: [next], stands: false, flies: true, wants: 1 })).toBeNull();
    // It still feels her go through.
    expect(flies.shakes.at(-1)!.hard).toBe(SNARE.jolts.brushes);
    expect(flies.runs(4 * DT, { on: [next], stands: false, flies: true, wants: 1 })?.threads).toEqual([next.thread]);
    // Away from it for a frame, that is over; and on her feet it never was so.
    const away = loose();
    away.snare.begins(DT);
    away.snare.ends();
    expect(away.runs(DT, { on: [next], stands: false })?.threads).toEqual([next.thread]);
    const stands = new Stage(new Snare(NAME, web), body(), first.at);
    stands.runs(DT, { on: [first] });
    stands.runs(DT, { does: () => { while (!stands.snare.bites(first.thread, 30, null)); } });
    expect(stands.runs(DT, { on: [next] })?.threads).toEqual([next.thread]);
  });

  it('holds her back: she goes no farther than it gives, and tears it by going on', () => {
    const web = webOf('wheel'), thread = allOf(web, 'spiral').find((i) => long(web, i) > 1)!, on = [touch(web, thread, 0.5)], most = SNARE.gives.spiral! * long(web, thread), her = new Stage(new Snare(NAME, web), body(), on[0].at), way = v3(0, 0, 3);
    let farthest = 0;
    her.runs(1.2, { on, wants: 1, way, does: () => { if (her.snare.of('a1') !== null) farthest = Math.max(farthest, Math.hypot(her.at.x - on[0].at.x, her.at.y - on[0].at.y, her.at.z - on[0].at.z)); } });
    expect(farthest).toBeGreaterThan(0.8 * most);
    expect(farthest).toBeLessThan(most + 0.1);
    expect(her.snare.isTorn(thread)).toBe(false);
    // A grown Worker is through one of these in a second or so.
    her.runs(2.2, { on, wants: 1, way });
    expect([her.snare.isTorn(thread), her.snare.of('a1')]).toEqual([true, null]);
    expect(her.shakes.some((s) => s.hard === SNARE.jolts.tears)).toBe(true);
    // Whoever is thrown is torn off it.
    const thrown = new Stage(new Snare(NAME, web), body(), on[0].at);
    thrown.runs(0.1, { on });
    thrown.at.x += most + SNARE.snaps + 1;
    thrown.runs(DT);
    expect([thrown.snare.isTorn(thread), thrown.snare.held.length]).toEqual([true, 0]);
  });
});

describe('a loose web', () => {
  const web = webOf('loose'), dry = [...allOf(web, 'tangle'), ...allOf(web, 'sheet')], way = v3(1, 0, 0);
  /** She goes on that way, and every thread on her way is one she touches as she passes it. */
  const through = (her: Stage, threads: readonly number[], speed: number, seconds: number, flies = false): Held | null => her.runs(seconds, { on: () => threads.map((i) => touch(web, i, 0.5)), wants: 1, way: v3(way.x * speed, 0, 0), stands: !flies, flies });

  it('has nothing sticky in it, and the first thread somebody brushes only bends', () => {
    expect(dry.length).toBe(threadsIn(web));
    for (let i = 0; i < threadsIn(web); i += 1) expect(web.glue[2 * i + 1]).toBe(0);
    const her = new Stage(new Snare(NAME, web), body(), onThread(web, dry[0], 0.5));
    // A cm and a half among them is not enough.
    expect(through(her, [dry[0]], 3, 0.5)).toBeNull();
  });

  it('tangles whoever goes on among its threads: after some cm one of them is round a leg, holds her back, and doesn’t tear by going on', () => {
    const from = onThread(web, dry[0], 0.5), snare = new Snare(NAME, web), her = new Stage(snare, body(), from), held = through(her, dry.slice(0, 6), 3, 6)!;
    expect(held.threads).toHaveLength(1);
    expect(snare.changes).toBe(0);
    // She would be 18 cm on by now, and is no farther from where it has her than it gives. It makes her slower, and somebody small is caught by one.
    expect(Math.abs(her.at.x - from.x)).toBeLessThan(4);
    expect(held.pace).toBeLessThan(1);
    expect(held.caught).toBe(false);
    const many = new Stage(new Snare(NAME, web), body('worker', 'hatchling'), onThread(web, dry[0], 0.5)), small = through(many, dry.slice(0, 6), 3, 3)!;
    expect(small.caught).toBe(true);
    // Whoever keeps still gets into nothing.
    const still = new Stage(new Snare(NAME, web), body(), onThread(web, dry[0], 0.5));
    expect(still.runs(5, { on: dry.slice(0, 6).map((i) => touch(web, i, 0.5)) })).toBeNull();
  });

  it('lets her out by pulling and by biting, as glue does', () => {
    const snare = new Snare(NAME, web), her = new Stage(snare, body(), onThread(web, dry[0], 0.5));
    through(her, dry.slice(0, 2), 3, 2.5);
    const [thread] = snare.of('a1')!.threads;
    for (let i = 0; i < 8 && snare.of('a1')?.threads.includes(thread) === true; i += 1) snare.bites(thread, biteOf(ant()), 'a1');
    expect(snare.isTorn(thread)).toBe(true);
  });

  it('is nothing of the sort in any other web: dry threads there only bend, however far somebody goes among them', () => {
    const tangle = webOf('tangle'), threads = some([...allOf(tangle, 'tangle'), ...allOf(tangle, 'sheet')], 6), her = new Stage(new Snare(NAME, tangle), body(), onThread(tangle, threads[0], 0.5));
    expect(her.runs(6, { on: () => threads.map((i) => touch(tangle, i, 0.5)), wants: 1, way: v3(3, 0, 0) })).toBeNull();
  });
});

describe('the feet of a black widow’s web', () => {
  const web = webOf('tangle'), foot = allOf(web, 'foot').sort((a, b) => long(web, b) - long(web, a))[0], on = [touch(web, foot)], ground = knotAt(web, web.to[foot]).y;
  const lifted = (b: Body, seconds = 0.6): { readonly held: Held; readonly high: number; readonly stage: Stage } => {
    const stage = new Stage(new Snare(NAME, web), b, on[0].at), held = stage.runs(seconds, { on, wants: 1 })!;
    return { held, high: held.hangs === null ? 0 : held.hangs.y - ground, stage };
  };

  it('are sticky only at their lowest end', () => {
    expect([touch(web, foot, 0.98).sticky, touch(web, foot, 0.3).sticky]).toEqual([true, false]);
    expect(new Stage(new Snare(NAME, web), body(), on[0].at).runs(0.5, { on: [touch(web, foot, 0.3)], wants: 1 })).toBeNull();
  });

  it('pull her up one to three centimetres if she is light enough, the lighter the higher, and there she hangs', () => {
    const all = STAGES.map(({ id }) => lifted(body('worker', id)));
    for (const { held, high } of all) {
      expect([held.caught, held.pace]).toEqual([true, 0]);
      expect(high).toBeGreaterThanOrEqual(1);
      expect(high).toBeLessThanOrEqual(3);
    }
    for (let i = 1; i < all.length; i += 1) expect(all[i].high).toBeLessThanOrEqual(all[i - 1].high + 1e-9);
    expect(all[4].high).toBeGreaterThan(1.3);
    // Not by a jump: up there within a third of a second and some, and never faster than that.
    const { stage } = lifted(body(), DT);
    let last = stage.at.y, most = 0;
    stage.runs(0.5, { on, does: () => { most = Math.max(most, (stage.snare.of('a1')!.hangs!.y - last) / DT); last = stage.snare.of('a1')!.hangs!.y; } });
    expect(most).toBeLessThan(2.2 * (all[4].high / SNARE.lifts.takes));
    expect(stage.at.y - ground).toBeCloseTo(all[4].high, 1);
  });

  it('only trip up whoever is heavier than that, and she pulls herself off', () => {
    const { held, stage } = lifted(body('soldier'), 0.3);
    expect([held.hangs, held.caught, held.pace]).toEqual([null, false, 0]);
    const later = stage.runs(0.4, { on })!;
    expect(later.pace).toBeGreaterThan(0.6);
    expect(stage.runs(3, { on, wants: 1, way: v3(4, 0, 0) })).toBeNull();
    expect(stage.snare.isTorn(foot)).toBe(true);
    // A young one goes up like a Worker.
    expect(lifted(body('soldier', 'hatchling')).high).toBeGreaterThan(1.5);
  });

  it('let her fall when they are through, and swing her over to nothing else', () => {
    const { stage } = lifted(body());
    while (!stage.snare.bites(foot, 12, 'a1'));
    expect([stage.snare.of('a1'), stage.snare.held.length, stage.snare.isTorn(foot)]).toEqual([null, 0, true]);
    // Carried off, dead or gone she is out of it, and what had pulled her up is no longer on the ground.
    const other = lifted(body()).stage;
    other.snare.frees('a1');
    expect([other.snare.held.length, other.snare.isTorn(foot)]).toEqual([0, true]);
  });

  it('are found by walking there: most who cross under it are caught, but not all', () => {
    let caught = 0;
    const many = 40;
    for (let n = 0; n < many; n += 1) {
      const snare = new Snare(NAME, web), a = (n / many) * Math.PI * 2, r = 8, her = new Stage(snare, body(), v3(web.at.x + Math.cos(a) * r, ground + 0.12, web.at.z + Math.sin(a) * r)), way = v3(-Math.cos(a + 0.4) * 4, 0, -Math.sin(a + 0.4) * 4);
      her.runs(4, { on: () => touchesOf(web, her.at, her.body.round, snare.isTorn), wants: 1, way });
      if (snare.held.length > 0) caught += 1;
    }
    expect(caught / many).toBeGreaterThan(0.4);
    expect(caught / many).toBeLessThan(1);
  });
});

describe('out of it again', () => {
  // As if the lower ends of as many of them stood on one spot.
  const web = webOf('tangle'), feet = some(allOf(web, 'foot'), 5), on = (n: number): Touch[] => feet.slice(0, n).map((i) => ({ ...touch(web, i), at: touch(web, feet[0]).at }));
  const held = (who: Living, n = 1): Stage => {
    const stage = new Stage(new Snare(NAME, web), antBody(who, DEFAULT_SETTINGS), on(1)[0].at);
    stage.runs(0.5, { on: on(n) });
    expect(stage.snare.of('a1')!.threads).toHaveLength(n);
    return stage;
  };
  /** s until she is out of it, doing that every so many seconds. */
  const out = (stage: Stage, every: number, does: (snare: Snare) => void, most = 60): number => {
    const from = stage.s;
    let next = 0;
    while (stage.snare.of('a1') !== null && stage.s - from < most) stage.runs(DT, { on: [], does: (s) => { if (s - from >= next && stage.snare.of('a1') !== null) { does(stage.snare); next += every; } } });
    return stage.s - from;
  };
  const bite = (who: Living) => (snare: Snare): void => {
    const what = snare.nearestTo('a1', v3());
    if (what === 'silk') snare.bitesSilk('a1', biteOf(who), 'a1');
    else if (what !== null) snare.bites(what, biteOf(who), 'a1');
  };
  const EVERY = ABILITIES.bite.cooldown!;

  it('by biting is slow and hardly shakes it', () => {
    const times = (who: Living): number[] => [1, 3].map((n) => Number(out(held(who, n), EVERY, bite(who)).toFixed(1)));
    // One thread and three. Every 0.6 s a bite, as with everything else she bites. The widow's own time for coming goes by these.
    const [worker, soldier, flyer, hatchling] = [ant(), ant('soldier'), ant('flyer'), ant('worker', 'hatchling')].map(times);
    expect([worker[0] > 2, worker[0] < 6, worker[1] > 2.5 * worker[0], worker[1] < 4 * worker[0]]).toEqual([true, true, true, true]);
    expect([soldier[0] < worker[0], soldier[1] < worker[1], flyer[0] > worker[0], flyer[1] > worker[1], hatchling[0] > 2 * worker[0]]).toEqual([true, true, true, true, true]);
    const calm = held(ant(), 3), from = calm.s;
    out(calm, EVERY, bite(ant()));
    expect(Math.max(...calm.shakes.filter((s) => s.s > from).map((s) => s.hard))).toBeLessThanOrEqual(SNARE.jolts.parts);
    // Three threads bitten through shake it less than one is worth that she struggles with.
    const loud = held(ant()), since = loud.s;
    out(loud, SNARE.pull.holds, (snare) => void snare.pulls('a1'));
    expect(shaken(calm, from + DT)).toBeLessThan(shaken(loud, since + DT));
  });

  it('by struggling is quicker, and shakes it hard: calmly, for whoever hammers at it is out later', () => {
    const pulls = (who: Living, n = 1, every = SNARE.pull.holds): { readonly pulls: number; readonly s: number; readonly shaken: number } => {
      const stage = held(who, n), from = stage.s;
      let many = 0;
      const s = out(stage, every, (snare) => { if (snare.pulls('a1')) many += 1; });
      return { pulls: many, s: Number(s.toFixed(1)), shaken: Number(shaken(stage, from + DT).toFixed(1)) };
    };
    const [worker, three, soldier, hatchling] = [pulls(ant()), pulls(ant(), 3), pulls(ant('soldier')), pulls(ant('worker', 'hatchling'))];
    expect([worker.pulls > 3, worker.pulls < 12, three.pulls]).toEqual([true, true, 3 * worker.pulls]);
    expect([soldier.pulls < worker.pulls, hatchling.pulls > 2 * worker.pulls]).toEqual([true, true]);
    // It costs her: more than a third of her breath for three. And the spider would have to be asleep not to feel it.
    expect(three.pulls * SNARE.pull.costs).toBeGreaterThan(35);
    expect(worker.shaken).toBeGreaterThan(2);
    // Twice as often is far more breath, and it takes her longer.
    const wild = pulls(ant(), 1, SNARE.pull.holds / 2);
    expect([wild.pulls > 3 * worker.pulls, wild.s > 1.5 * worker.s]).toEqual([true, true]);
    const calm = held(ant()), from = calm.s, s = out(calm, EVERY, bite(ant()));
    expect([worker.s < s, worker.shaken > 5 * shaken(calm, from + DT)]).toEqual([true, true]);
    // The more points she has put into what she lifts, the fewer.
    expect(pulls(ant('worker', 'adult', { points: { carry: 100 } })).pulls).toBeLessThan(pulls(ant()).pulls);
  });

  it('no quicker than she can, and whoever throws herself about sticks to more', () => {
    const quick = held(ant('worker', 'hatchling')), near = on(5).map((t) => ({ ...t, near: 1 }));
    let pulled = 0, most = 0;
    quick.runs(3, { does: () => { if (quick.snare.pulls('a1', near)) pulled += 1; most = Math.max(most, quick.snare.of('a1')?.threads.length ?? 0); } });
    expect(pulled).toBeLessThanOrEqual(3 / SNARE.pull.every + 1);
    expect(most).toBeGreaterThan(1);
    // The same again comes to the same, and calmly nobody sticks to more.
    const again = held(ant('worker', 'hatchling'));
    again.runs(3, { does: () => void again.snare.pulls('a1', near) });
    expect(again.snare.held.map((h) => h.threads)).toEqual(quick.snare.held.map((h) => h.threads));
    const calm = held(ant('worker', 'hatchling'));
    out(calm, SNARE.pull.wild + 0.05, (snare) => { snare.pulls('a1', near); expect(snare.of('a1')?.threads.length ?? 0).toBeLessThanOrEqual(1); });
    // What is too far off she can't swing into.
    const far = held(ant('worker', 'hatchling'));
    far.runs(3, { does: () => void far.snare.pulls('a1', near.map((t) => ({ ...t, near: SNARE.pull.swings + 0.1 }))) });
    expect(far.snare.of('a1')?.threads.length ?? 0).toBeLessThanOrEqual(1);
  });

  it('with somebody’s help is quicker: two bite, and it is one thread that parts', () => {
    const alone = out(held(ant(), 3), EVERY, bite(ant())), helped = held(ant(), 3);
    const both = out(helped, EVERY, (snare) => {
      bite(ant())(snare);
      const other = snare.of('a1')?.threads.at(-1);
      if (other !== undefined) snare.bites(other, biteOf(ant()), 'g:a1:1');
    });
    expect(both).toBeLessThan(0.7 * alone);
    // What is torn can't be bitten, and there is no thread by a number nobody has.
    expect([helped.snare.bites(feet[0], 12, null), helped.snare.bites(-1, 12, null), helped.snare.bites(threadsIn(web), 12, null), helped.snare.bites(NaN, 12, null)]).toEqual([false, false, false, false]);
  });

  it('of the spider’s silk as well: it holds like threads, whoever was free until then, and comes off first', () => {
    const snare = new Snare(NAME, web), her = new Stage(snare, body(), web.at);
    snare.winds('a1', body(), 2);
    expect([her.runs(DT)!.wound, her.runs(DT)!.caught]).toEqual([2, false]);
    snare.winds('a1', body(), 3);
    expect([snare.of('a1')!.wound, snare.of('a1')!.caught, snare.nearestTo('a1', web.at)]).toEqual([5, true, 'silk']);
    const calm = out(her, EVERY, bite(ant()));
    expect(calm).toBeGreaterThan(4);
    expect(snare.held).toEqual([]);
    // Up in the air it is the thread that keeps her there: with that bitten through from outside she falls, wound up as she is.
    const up = held(ant());
    up.snare.winds('a1', body(), 5);
    while (!up.snare.bites(feet[0], 12, 'g:a1:1'));
    expect([up.snare.of('a1')!.hangs, up.snare.of('a1')!.caught, up.snare.of('a1')!.threads]).toEqual([null, true, []]);
    // Struggling gets it off too.
    expect(out(up, SNARE.pull.holds, (s) => void s.pulls('a1'))).toBeLessThan(15);
  });
});

describe('all of it', () => {
  it('is the same on a fast phone and on a slow one, but for a frame', () => {
    const web = webOf('tangle'), foot = allOf(web, 'foot')[0], on = [touch(web, foot)];
    const plays = (dt: number): { readonly jolts: number; readonly out: number } => {
      const snare = new Snare(NAME, web), at = copy(v3(), on[0].at);
      let s = 0, jolts = 0, next = 0.6, out = 0;
      while (out === 0 && s < 20) {
        s += dt;
        snare.begins(dt);
        snare.meets('a1', body('soldier'), { at, touching: on, wants: 0, stands: true, flies: false }, dt);
        if (s >= next) {
          snare.pulls('a1');
          next += 0.6;
        }
        snare.ends();
        jolts += snare.shakes.reduce((sum, { hard }) => sum + hard, 0);
        if (s > 0.6 && snare.held.length === 0) out = s;
      }
      return { jolts, out };
    };
    const fast = plays(1 / 120), slow = plays(1 / 15);
    expect(slow.jolts).toBeCloseTo(fast.jolts, 5);
    expect(Math.abs(slow.out - fast.out)).toBeLessThan(0.1);
  });

  it('is told in the data, every number with a line beside it, and there is one for every sort of thread', () => {
    const bare: string[] = [], look = (what: unknown, path: string): void => {
      if (Array.isArray(what)) {
        if (what.length !== 2 || typeof what[1] !== 'string' || what[1].length < 3) bare.push(path);
      } else if (typeof what === 'object' && what !== null) for (const [k, v] of Object.entries(what)) if (k !== 'says') look(v, `${path}.${k}`);
      else if (typeof what === 'number') bare.push(path);
    };
    look(raw.snare, 'snare');
    expect(bare).toEqual([]);
    for (const sort of SORTS) expect([SNARE.bears[sort] > 0, SNARE.tough[sort] > 0], sort).toEqual([true, true]);
    // Whatever has glue on it holds and gives, and nothing else does.
    for (const pattern of ['wheel', 'tangle', 'loose', 'funnel'] as const) {
      const web = webOf(pattern);
      for (let i = 0; i < threadsIn(web); i += 1) expect(web.glue[2 * i + 1] > web.glue[2 * i]).toBe(SNARE.sticks[sortOf(web, i)] !== undefined);
    }
  });

  it('costs next to nothing', () => {
    const web = webOf('tangle'), snare = new Snare(NAME, web), feet = allOf(web, 'foot'), all = Array.from({ length: 30 }, (_, i) => ({ who: `g:a1:${i}`, at: onThread(web, feet[i % feet.length], 0.98), on: [touch(web, feet[i % feet.length])] })), one = body();
    const from = process.cpuUsage().user;
    for (let f = 0; f < 3000; f += 1) {
      snare.begins(DT);
      for (const { who, at, on } of all) snare.meets(who, one, { at, touching: on, wants: 1, stands: true, flies: false }, DT);
      snare.ends();
    }
    // Thirty bodies, a frame, in ms.
    expect((process.cpuUsage().user - from) / 1000 / 3000).toBeLessThan(0.15);
  });
});
