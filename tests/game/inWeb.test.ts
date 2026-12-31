/** Her own body in a spider's web: pulled up off her feet, held on them, out of the air, pulling, biting, dead, and put elsewhere. The world's frame as `World.ts` has it. */
import { beforeEach, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newBody, STILL, type AntBody } from '../../src/game/ants/body';
import { bodyLength, type AntKindId } from '../../src/game/ants/kinds';
import { isFlying, stepAnt } from '../../src/game/ants/motion';
import { MARCH } from '../../src/game/ants/paces';
import { clearCockpit, cockpit } from '../../src/game/controls/cockpit';
import { biteOf } from '../../src/game/fight/prey';
import { CombinedSurface } from '../../src/game/ground/surface';
import type { Ask } from '../../src/game/life/happenings';
import { readSpotOut } from '../../src/game/net/things';
import { InWeb } from '../../src/game/scene/InWeb';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { dot, set, v3, type Vec3 } from '../../src/game/vec';
import { sortOf, type Pattern, type Web } from '../../src/game/webs/contract';
import { planWeb } from '../../src/game/webs/plan';
import { antBody } from '../../src/game/webs/bodies';
import { Snares } from '../../src/game/webs/Snares';
import { SNARE } from '../../src/game/webs/snare';
import { WebBook } from '../../src/game/webs/state';
import { siteFor } from './websSites';
import { allOf, onThread } from './websTouch';

const DT = 1 / 60, S = DEFAULT_SETTINGS, ME = 'a1', NAME = 'i:black-widow:12.-7.0', WEBS = new Map<string, Web>();
const webOf = (pattern: Pattern, seed = 3): Web => {
  const key = `${pattern} ${seed}`, web = WEBS.get(key) ?? planWeb(siteFor(pattern, seed), seed)!;
  WEBS.set(key, web);
  return web;
};

interface Input { readonly x?: number; readonly y?: number; readonly pull?: boolean; readonly pulls?: boolean; readonly fly?: boolean; readonly jump?: boolean; readonly rest?: boolean; readonly lift?: number; readonly down?: boolean }

/** She, a flat ground, and one web over it. */
class Her {
  readonly body: AntBody;
  readonly snares: Snares;
  readonly inWeb: InWeb;
  readonly said: string[] = [];
  readonly shakes: number[] = [];
  readonly asks: Ask[] = [];
  readonly surface: CombinedSurface;
  readonly floor: number;
  /** What the spider of that web is at with her. */
  spider: Parameters<InWeb['hears']>[0] = null;
  s = 0;
  constructor(readonly web: Web, at: Pick<Vec3, 'x' | 'z'>, kind: AntKindId = 'worker', growth = 1, floor = web.at.y - 6.95) {
    this.floor = floor;
    this.surface = new CombinedSurface({ heightAt: () => floor }, { solidsNear: () => [] }, () => null);
    this.body = newBody(kind, world(at.x, at.z), floor);
    this.body.growth = growth;
    const link = { me: ME, webs: new WebBook(), worldMs: () => this.s * 1000, settings: { now: S } as never, ask: (ask: Ask) => void this.asks.push(ask) };
    this.snares = new Snares({ link, near: () => [{ name: NAME, web }] });
    this.inWeb = new InWeb(this.snares, link, this.surface, this.body);
  }
  get length(): number { return bodyLength(this.body, S); }
  /** Over the ground, cm. */
  get high(): number { return this.body.height - this.floor; }
  frame({ x = 0, y = 0, pull = false, pulls = false, fly = false, jump = false, rest = false, lift = 0, down = false }: Input = {}): this {
    const { body, inWeb, snares, surface } = this, look = v3(0, 0, 1), right = v3(-1, 0, 0), share = Math.min(1, Math.hypot(x, y));
    this.s += DT;
    snares.begins(DT);
    const { pace, held } = inWeb, isHeld = held !== null, unfolds = !inWeb.holdsWings;
    if (!down) inWeb.wishes(body, { pull: pull || (jump && isHeld), pulls, flies: fly, lies: rest, dt: DT });
    if (down) {
      if (!inWeb.carries(body, DT)) stepAnt(body, { ...STILL, fly: isFlying(body) }, surface, S, DT);
    } else if (!inWeb.carries(body, DT, x, fly)) stepAnt(body, { moveX: x * pace, moveY: y * pace, look, right, pace: MARCH, fly: fly && unfolds, lift, jump: jump && !isHeld, rest: rest && !isHeld, slowed: pace }, surface, S, DT);
    inWeb.meets(body, { wants: down ? 0 : share, way: set(v3(), look.x * y + right.x * x, 0, look.z * y + right.z * x), heavy: 0, dt: DT });
    inWeb.hears(this.spider, DT);
    const words = inWeb.news();
    if (words !== '') this.said.push(words);
    this.shakes.push(...snares.of(NAME)!.shakes.map((k) => k.hard));
    snares.ends(DT);
    inWeb.shows();
    return this;
  }
  runs(seconds: number, input: Input | ((s: number) => Input) = {}): this {
    for (let t = 0; t < seconds - 1e-9; t += DT) this.frame(typeof input === 'function' ? input(t) : input);
    return this;
  }
  /** s until nothing holds her any more, or as long as that. */
  until(most: number, input: Input | ((s: number) => Input)): number {
    let t = 0;
    for (; t < most && this.inWeb.held !== null; t += DT) this.frame(typeof input === 'function' ? input(t) : input);
    return t;
  }
}
/** Pulls every so many seconds. */
const taps = (every: number) => (s: number): Input => ({ pull: Math.floor((s + DT) / every) > Math.floor(s / every) });

/** Under a black widow's web, right at the foot of the thread whose end is lowest. */
function atFoot(kind: AntKindId = 'worker', growth = 1): Her {
  const web = webOf('tangle'), foot = allOf(web, 'foot').map((i) => onThread(web, i, 1)).sort((a, b) => a.y - b.y)[0];
  return new Her(web, foot, kind, growth, foot.y);
}

beforeEach(() => clearCockpit());

describe('a thread to the ground', () => {
  it('pulls a Worker up off her feet, and there she hangs', () => {
    const her = atFoot().runs(1);
    expect(her.inWeb.hangs).toBe(true);
    expect([her.high > 0.6, her.high < 3.4, her.body.mode, isFlying(her.body)]).toEqual([true, true, 'air', false]);
    expect([cockpit.caught, cockpit.web]).toEqual([true, { threads: her.inWeb.held!.threads.length, wound: 0, along: 0 }]);
    expect(her.said).toEqual(['A thread has pulled you up! Struggle, or bite it']);
    // Wanting to go gets her nowhere, but she turns with it.
    const { at, height } = her.body, faced = { ...her.body.forward };
    her.runs(1, { x: 1, y: 1 });
    expect(Math.hypot(her.body.at.wx - at.wx, her.body.height - height, her.body.at.wz - at.wz)).toBeLessThan(0.4);
    expect(dot(her.body.forward, faced)).toBeLessThan(0.6);
    expect(Math.abs(dot(her.body.forward, her.body.up))).toBeLessThan(1e-9);
    expect(Math.hypot(her.body.up.x, her.body.up.y, her.body.up.z)).toBeCloseTo(1, 9);
    // A little of her always moves.
    expect(her.body.kicks).toBeGreaterThan(0.1);
  });

  it('lets her fall when it gives way to her pulls: each costs her breath, shakes the web and throws her about', () => {
    const her = atFoot().runs(1), had = her.body.stamina, quiet = her.shakes.length;
    let far = 0;
    const at = { ...her.body.at }, took = her.until(20, (s) => {
      far = Math.max(far, Math.hypot(her.body.at.wx - at.wx, her.body.at.wz - at.wz));
      return taps(0.45)(s);
    });
    const pulls = her.shakes.slice(quiet).filter((hard) => hard === SNARE.jolts.pull).length;
    expect([pulls >= 3, pulls <= 24, took > 1, took < 12]).toEqual([true, true, true, true]);
    expect(had - her.body.stamina).toBeLessThan((pulls * SNARE.pull.costs) / 100 + 0.01);
    expect(her.body.stamina).toBeLessThan(had);
    expect([far > 0.03, far < 0.6]).toEqual([true, true]);
    expect([cockpit.caught, cockpit.web, her.said.at(-1)]).toEqual([false, null, 'You’re free']);
    her.runs(1.5);
    // On her feet again, and nothing of it is left with her.
    expect([her.body.mode, her.body.kicks ?? 0]).toEqual(['surface', 0]);
    expect(her.high).toBeLessThan(0.05);
  });

  it('lets her feel what the spider is at: that she comes, stops and listens, and turns back, each once and never before the last word was read', () => {
    const her = atFoot(), [lifted, comes, listens, leaves] = ['A thread has pulled you up! Struggle, or bite it', 'The spider felt you. She’s coming!', 'She stops and listens. Keep still!', 'She turns back'];
    her.runs(0.5);
    her.spider = 'there';
    her.runs(1);
    her.spider = 'comes';
    her.runs(0.4);
    expect(her.said).toEqual([lifted]);
    her.runs(0.4);
    expect(her.said).toEqual([lifted, comes]);
    // She is there, throws, comes nearer: nothing new.
    for (const how of ['there', 'comes'] as const) { her.spider = how; her.runs(3); }
    expect(her.said).toHaveLength(2);
    her.spider = 'listens';
    her.runs(0.1);
    her.spider = null;
    her.runs(1.5);
    expect(her.said).toEqual([lifted, comes, listens]);
    her.runs(1);
    expect(her.said).toEqual([lifted, comes, listens, leaves]);
    her.runs(3);
    her.spider = 'comes';
    her.runs(0.1);
    expect(her.said.slice(4)).toEqual([comes]);
    // With silk round her she knows without that.
    her.snares.winds(NAME, ME, 3);
    her.spider = 'listens';
    her.runs(3);
    expect(her.said.slice(5)).toEqual(['She wraps you in silk!']);
  });

  it('shows how far it is through, and goes on for as long as the button is held', () => {
    const her = atFoot().runs(1);
    her.frame({ pull: true, pulls: true });
    expect(cockpit.web!.along).toBeGreaterThan(0.05);
    const quiet = her.shakes.length, took = her.until(30, { pulls: true }), pulls = her.shakes.slice(quiet).filter((hard) => hard === SNARE.jolts.pull).length;
    expect(took).toBeLessThan(30);
    expect(pulls / took).toBeCloseTo(1 / SNARE.pull.holds, 0);
  });

  it('she can’t pull at without any breath', () => {
    const her = atFoot().runs(1);
    her.body.stamina = 0.01;
    her.frame({ pull: true });
    expect(her.body.spent).toBe(true);
    const { along } = cockpit.web!;
    her.runs(0.6);
    her.frame({ pull: true });
    expect([cockpit.web!.along, her.said.at(-1)]).toEqual([along, 'Out of breath. Rest for a moment']);
    // Hanging still she gets it back.
    her.runs(8);
    expect(her.body.stamina).toBeGreaterThan(0.03);
  });

  it('is bitten through where it is nearest to her jaws', () => {
    const her = atFoot().runs(1), jaws = v3(her.body.at.wx, her.body.height, her.body.at.wz), quiet = her.shakes.length;
    let bites = 0;
    const took = her.until(20, (s) => {
      if (Math.floor((s + DT) / 0.6) > Math.floor(s / 0.6)) {
        const snag = her.inWeb.snagAt(jaws)!;
        expect(Math.hypot(snag.at.x - jaws.x, snag.at.y - jaws.y, snag.at.z - jaws.z)).toBeLessThan(4);
        snag.bites(biteOf(her.body));
        bites += 1;
      }
      return {};
    });
    expect([bites >= 4, bites <= 32, took < 20]).toEqual([true, true, true]);
    expect(her.inWeb.snagAt(jaws)).toBeNull();
    // But for the next thread to the ground, if she falls into one.
    expect(Math.max(...her.shakes.slice(quiet).filter((hard) => hard !== SNARE.jolts.lifted))).toBeLessThan(0.2);
  });

  it('lets go of nobody for being dead, but of whoever wakes up somewhere else', () => {
    const her = atFoot().runs(1), { height } = her.body;
    her.runs(2, { down: true });
    expect([her.inWeb.hangs, Math.abs(her.body.height - height) < 0.3]).toEqual([true, true]);
    her.body.at = world(her.body.at.wx + 4000, her.body.at.wz);
    her.body.height = her.floor;
    her.body.mode = 'surface';
    her.runs(0.5, { down: false });
    expect([her.inWeb.held, her.body.mode, cockpit.web]).toEqual([null, 'surface', null]);
    expect(her.body.at.wx).toBeCloseTo(her.web.at.x + 4000, -2);
  });
});

describe('on her feet', () => {
  it('a Soldier who trips over it keeps her breath, gets it back, and pulls herself loose', () => {
    const her = atFoot('soldier').runs(0.2);
    expect(her.inWeb.pace).toBe(0);
    her.body.stamina = 0.5;
    her.runs(3);
    expect(her.body.stamina).toBeGreaterThan(0.5);
    expect(her.until(30, taps(0.7))).toBeLessThan(30);
    expect(her.body.stamina).toBeGreaterThan(0);
  });

  it('a Soldier only loses her footing: she is slower, and by going on she tears it', () => {
    const her = atFoot('soldier').runs(0.2);
    expect([her.inWeb.held?.threads.length, her.inWeb.hangs, her.body.mode]).toEqual([1, false, 'surface']);
    her.runs(0.7);
    expect([her.inWeb.isCaught, her.said]).toEqual([false, ['A sticky thread has hold of you']]);
    const from = { ...her.body.at }, took = her.until(20, { y: 1 });
    expect(took).toBeLessThan(6);
    expect(Math.hypot(her.body.at.wx - from.wx, her.body.at.wz - from.wz)).toBeLessThan(4);
    // Nobody tells her that she is free who never was caught.
    expect(her.said).toHaveLength(1);
    const at = { ...her.body.at };
    her.runs(1, { y: 1 });
    expect(Math.hypot(her.body.at.wx - at.wx, her.body.at.wz - at.wz)).toBeGreaterThan(1.5);
  });

  it('she can’t hop, lie down or sleep there: a hop is a pull', () => {
    const her = atFoot('soldier').runs(0.8), quiet = her.shakes.length;
    her.frame({ jump: true });
    expect(her.shakes.slice(quiet).some((hard) => hard > 0.5)).toBe(true);
    expect(her.body.mode).toBe('surface');
    if (her.inWeb.held !== null) {
      her.runs(0.2, { rest: true });
      expect([her.body.repose, her.said.at(-1)]).toEqual(['up', 'Not in a web']);
    }
  });

  it('wrapped in silk she turns on the spot and stays there', () => {
    const her = atFoot('soldier').runs(0.8), snare = her.snares.of(NAME)!;
    snare.winds(ME, antBody(her.body, S), 7);
    her.runs(0.3);
    expect([cockpit.web, cockpit.caught, her.inWeb.hangs, her.said.at(-1)]).toEqual([{ threads: 1, wound: 7, along: 0 }, true, false, 'She wraps you in silk!']);
    const { at } = her.body, faced = { ...her.body.forward };
    her.runs(1.5, { x: 1, y: -1 });
    expect(dot(her.body.forward, faced)).toBeLessThan(0);
    expect(Math.hypot(her.body.at.wx - at.wx, her.body.at.wz - at.wz)).toBeLessThan(1);
    // It comes off before the thread does, one winding after another.
    her.body.stamina = 1;
    for (let n = 0; n < 40 && her.inWeb.held!.wound > 3; n += 1) her.runs(0.5, (s) => ({ pull: s === 0 }));
    expect(her.inWeb.held!.wound).toBeLessThanOrEqual(3);
    expect(her.inWeb.held!.threads).toHaveLength(1);
    expect(her.inWeb.snagAt(v3(her.body.at.wx, her.body.height, her.body.at.wz))).not.toBeNull();
  });
});

describe('before her', () => {
  /** Bites, one a frame, until there is nothing there any more to bite. How many, and what she was told. */
  const bitesOn = (her: Her, jaws: Vec3): number => {
    let bites = 0;
    for (; bites < 60; bites += 1) {
      const snag = her.inWeb.snagAt(jaws);
      if (snag === null) break;
      snag.bites(biteOf(her.body));
      her.frame();
    }
    return bites;
  };

  it('she bites a nestmate free, and then what the spider has put by: that falls, and is food', () => {
    const web = webOf('tangle'), her = new Her(web, { x: web.at.x + 40, z: web.at.z }), snare = her.runs(0.1).snares.of(NAME)!, own = antBody({ kind: 'worker', growth: 1 }, S), jaws = v3(web.at.x, web.at.y, web.at.z), aside = (x: number, y: number): Vec3 => v3(jaws.x + x, jaws.y + y, jaws.z);
    expect(her.inWeb.snagAt(jaws)).toBeNull();
    // A bundle out of reach, one over her, and beside that somebody who is alive.
    snare.stores('x:0.ant', own, aside(2, 0), 2);
    snare.stores('x:1.i:housefly:12.-7.3', own, aside(0.3, 2), 2);
    snare.stores('m:0:3', own, aside(0.8, 1), 1);
    Object.assign(snare.of('m:0:3')!, { isStill: false });
    const meets = her.frame.bind(her);
    her.frame = (input) => {
      if (snare.of('m:0:3') !== null) snare.winds('m:0:3', own, 0);
      return meets(input);
    };
    let first = her.inWeb.snagAt(jaws)!;
    her.frame();
    expect([first.at.x - jaws.x, her.said.at(-1)]).toEqual([expect.closeTo(0.8, 6), 'She’s caught here. Bite her free']);
    while (snare.of('m:0:3') !== null) first.bites(biteOf(her.body));
    her.frame();
    expect(her.asks).toEqual([]);
    first = her.inWeb.snagAt(jaws)!;
    her.frame();
    expect([first.at.y - jaws.y, her.said.at(-1)]).toEqual([expect.closeTo(2, 6), 'Food in silk. Bite it loose']);
    expect(bitesOn(her, jaws)).toBeGreaterThan(2);
    expect(snare.held.map(({ who }) => who)).toEqual(['x:0.ant']);
    // It lies where it hung, until it has fallen.
    expect(her.asks).toEqual([{ ask: 'steals', web: NAME, what: 'i:housefly:12.-7.3', at: expect.any(Array) }]);
    const { at } = readSpotOut((her.asks[0] as Ask & { ask: 'steals' }).at);
    expect(Math.hypot(at.x - jaws.x - 0.3, at.y - jaws.y - 2, at.z - jaws.z)).toBeLessThan(0.01);
  });
});

describe('out of the air', () => {
  /** A Flyer who comes at the wheel of a garden spider from before it. */
  const flies = (seconds = 3): Her => {
    const web = webOf('wheel'), { faces } = web, spiral = allOf(web, 'spiral').map((i) => onThread(web, i, 0.5)), to = spiral[Math.floor(spiral.length / 2)], from = v3(to.x - faces.x * 9, to.y, to.z - faces.z * 9), her = new Her(web, from, 'flyer', 1, web.at.y - 40);
    her.body.height = to.y;
    her.body.mode = 'air';
    set(her.body.forward, faces.x, 0, faces.z);
    // Toward it, whichever way the camera looks.
    const y = faces.z, x = -faces.x;
    her.runs(0.1, { fly: true, x, y });
    expect(isFlying(her.body)).toBe(true);
    return her.runs(seconds, (t) => ({ x, y, lift: Math.max(-1, Math.min(1, (to.y - her.body.height) * 2)), pull: t < 0 }));
  };

  it('a Flyer hangs where she flew into it, and her wings don’t open', () => {
    const her = flies(), { threads } = her.inWeb.held!;
    expect([her.inWeb.hangs, isFlying(her.body), cockpit.caught]).toEqual([true, false, true]);
    expect(threads.length).toBeGreaterThanOrEqual(SNARE.wings);
    expect(threads.every((i) => sortOf(her.web, i) === 'spiral')).toBe(true);
    expect(her.said).toContain('Caught in a web! Struggle, or bite the threads');
    const { height } = her.body;
    her.runs(0.5, { fly: true });
    expect([her.said.at(-1), isFlying(her.body)]).toEqual(['The web holds your wings', false]);
    expect(Math.abs(her.body.height - height)).toBeLessThan(0.5);
    // She struggles free, and falls: into the next one, or until she opens her wings.
    her.body.stamina = 1;
    // Holding the button she is out of all of them before she is out of breath.
    const took = her.until(60, () => ({ pulls: true }));
    expect([took > 1, took < 20, her.body.stamina > 0.2]).toEqual([true, true, true]);
    expect([her.body.mode, isFlying(her.body)]).toEqual(['air', false]);
    // The next turns of it are right below her. She falls past them until she opens her wings, and is off.
    her.runs(0.15);
    expect(her.inWeb.held).toBeNull();
    const { faces } = her.web, out = { x: faces.x, y: -faces.z };
    her.frame({ fly: true, ...out });
    her.runs(1, out);
    expect([isFlying(her.body), her.inWeb.held, her.said.at(-1)]).toEqual([true, null, 'You’re free']);
  });

  it('with a single thread on her she hangs, and can fly off with it until it tears', () => {
    const web = webOf('wheel'), spiral = allOf(web, 'spiral'), at = onThread(web, spiral[400], 0.5), her = new Her(web, at, 'flyer', 1, web.at.y - 60), snare = (): NonNullable<ReturnType<Snares['of']>> => her.snares.of(NAME)!;
    her.body.height = at.y - 0.18 * her.length;
    her.body.mode = 'air';
    her.runs(0.2);
    // All but one are bitten through.
    for (const i of her.inWeb.held!.threads.slice(1)) while (!snare().bites(i, 30, null));
    her.frame();
    const { threads } = her.inWeb.held!;
    expect(threads).toHaveLength(1);
    expect([her.inWeb.hangs, cockpit.caught, her.inWeb.holdsWings]).toEqual([true, false, false]);
    const { faces } = web, y = -faces.z, x = faces.x, [thread] = threads;
    her.frame({ fly: true, x, y });
    expect([isFlying(her.body), her.inWeb.hangs]).toEqual([true, false]);
    let far = 0;
    const took = her.until(20, () => {
      far = Math.max(far, Math.hypot(her.body.at.wx - at.x, her.body.height - at.y, her.body.at.wz - at.z));
      return { x, y };
    });
    expect([snare().isTorn(thread), took > 0.2, took < 20]).toEqual([true, true, true]);
    expect(far).toBeLessThan(6);
  });
});
