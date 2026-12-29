/** All webs that are awake: who is in which, what tears there goes to the host and comes back, and what she has mended meanwhile is whole. */
import { describe, expect, it } from 'vitest';
import type { Ask } from '../../src/game/life/happenings';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { copy, v3, type Vec3 } from '../../src/game/vec';
import { antBody } from '../../src/game/webs/bodies';
import { threadsIn, type Web } from '../../src/game/webs/contract';
import { planWeb } from '../../src/game/webs/plan';
import type { Put } from '../../src/game/webs/larder';
import { Snares, whatOf, type Hung } from '../../src/game/webs/Snares';
import { SNARE } from '../../src/game/webs/snare';
import { MENDS, WebBook } from '../../src/game/webs/state';
import { AT, siteFor } from './websSites';
import { allOf, onThread } from './websTouch';

const DT = 1 / 60, MINUTE = 60_000, S = DEFAULT_SETTINGS, DAY = S.dayMinutes * MINUTE, NIGHT = (15 / 24) * DAY;
const WIDOW = 'i:black-widow:12.-7.0', OTHER = 'i:black-widow:12.-7.1', WORKER = antBody({ kind: 'worker', growth: 1 }, S), SOLDIER = antBody({ kind: 'soldier', growth: 1 }, S);
const web: Web = planWeb(siteFor('tangle', 3), 3)!, feet = allOf(web, 'foot');
/** The same web, 60 cm farther on. */
const beside: Web = { ...web, at: v3(AT.x + 60, AT.y, AT.z) };

/** A phone, and the host who keeps the book. */
class Field {
  near: Hung[] = [{ name: WIDOW, web }];
  readonly webs = new WebBook();
  readonly asks: (Ask & { ask: 'web' })[] = [];
  ms = NIGHT;
  readonly snares: Snares;
  /** What the clockwork says hangs there. */
  puts: readonly Put[] = [];
  meal: Put | null = null;
  /** Frames until the host's word is there. */
  late = 0;
  private readonly posts: { readonly ask: Ask & { ask: 'web' }; wait: number }[] = [];
  readonly folk = new Map<string, { at: Vec3; readonly body: typeof WORKER; readonly wants: number; readonly stands: boolean }>();
  constructor() {
    this.snares = new Snares({ near: () => this.near, stores: (name) => ({ meal: name === WIDOW ? this.meal : null, keeps: name === WIDOW ? this.puts : [] }), bodyOf: (who) => (who === 'a7' ? WORKER : null), link: { webs: this.webs, worldMs: () => this.ms, settings: { now: S } as never, ask: (ask) => {
      this.asks.push(ask as Ask & { ask: 'web' });
      this.posts.push({ ask: ask as Ask & { ask: 'web' }, wait: this.late });
    } } });
  }
  put(who: string, at: Vec3, body = WORKER, { wants = 0, stands = true } = {}): this {
    this.folk.set(who, { at: copy(v3(), at), body, wants, stands });
    return this;
  }
  runs(seconds: number, does: (s: number) => void = () => {}): this {
    for (let t = 0; t < seconds - 1e-9; t += DT) {
      this.ms += DT * 1000;
      for (const p of this.posts.splice(0)) if (p.wait-- <= 0) this.webs.tears(p.ask.web, p.ask.torn, this.ms);
      else this.posts.push(p);
      this.snares.begins(DT);
      for (const [who, { at, body, wants, stands }] of this.folk) this.snares.meets(who, body, at, { wants, stands: stands && this.snares.heldBy(who)?.hangs == null, flies: false }, DT);
      does(t);
      this.snares.ends(DT);
    }
    return this;
  }
}
const onHeart = (): Vec3 => v3(web.at.x + web.knots[3 * web.heart], web.at.y + web.knots[3 * web.heart + 1], web.at.z + web.knots[3 * web.heart + 2]);
/** Right at the sticky end of a foot. */
const at = (n: number, w = web): Vec3 => onThread(w, feet[n], 0.98);

describe('all webs that are awake', () => {
  it('hold whoever walks into them, each in one of them', () => {
    const f = new Field();
    f.near = [{ name: WIDOW, web }, { name: OTHER, web: beside }];
    f.put('a1', at(0)).put('a2', at(3, beside)).put('a3', v3(AT.x + 30, AT.y, AT.z)).runs(0.5);
    expect([f.snares.heldBy('a1')?.web, f.snares.heldBy('a2')?.web, f.snares.heldBy('a3')]).toEqual([WIDOW, OTHER, null]);
    expect([f.snares.webOf('a1'), f.snares.webOf('a3')]).toEqual([f.snares.of(WIDOW), null]);
    // She was put where she hangs.
    expect(f.folk.get('a1')!.at).toEqual(f.snares.heldBy('a1')!.hangs);
    expect(f.asks).toEqual([]);
    // Somebody goes away, and somebody is put elsewhere: both are out of it, and the thread that had her is gone.
    f.folk.delete('a2');
    f.folk.get('a1')!.at.x += 900;
    f.runs(DT);
    expect([f.snares.heldBy('a1'), f.snares.heldBy('a2'), f.snares.of(OTHER)!.held.length]).toEqual([null, null, 0]);
    expect(f.asks.map((a) => a.web).sort()).toEqual([WIDOW, OTHER]);
  });

  it('tell the host what has torn, all of it in the order it will be mended in, and not oftener than once a second', () => {
    const f = new Field();
    f.late = 5;
    f.put('a1', v3(AT.x + 100, AT.y, AT.z)).runs(DT);
    const { snares } = f, snare = snares.of(WIDOW)!, bites = (thread: number): void => { while (!snare.bites(thread, 30, 'a1')); };
    f.runs(DT, () => bites(feet[0]));
    expect(f.asks).toEqual([{ ask: 'web', web: WIDOW, torn: [feet[0]] }]);
    f.runs(0.5, (t) => { if (t === 0) { bites(feet[1]); bites(feet[2]); } });
    expect(f.asks).toHaveLength(1);
    f.runs(0.6);
    expect(f.asks).toHaveLength(2);
    expect(new Set(f.asks[1].torn)).toEqual(new Set(feet.slice(0, 3)));
    // Until the host's word is there nothing of it is whole again, nor after.
    f.runs(1);
    expect([...snare.torn].sort()).toEqual(feet.slice(0, 3).sort());
    expect(f.asks).toHaveLength(2);
    expect(f.webs.of(WIDOW)!.torn).toHaveLength(3);
  });

  it('are whole again as she mends them, one thread after another', () => {
    const f = new Field();
    f.runs(DT);
    const { snares } = f, snare = snares.of(WIDOW)!;
    f.runs(DT, () => { for (const thread of feet.slice(0, 4)) while (!snare.bites(thread, 30, null)); });
    f.runs(0.1);
    const { torn } = f.webs.of(WIDOW)!;
    expect(snare.torn.size).toBe(4);
    for (let n = 1; n <= 4; n += 1) {
      f.ms += MENDS.night * MINUTE;
      f.runs(DT);
      expect(new Set(snare.torn)).toEqual(new Set(torn.slice(n)));
      // And which she is at next, for that is where she walks.
      expect(snare.next).toBe(torn[n] ?? null);
    }
    // Something tears while she is still at the rest: what she had mended by then stays whole.
    f.runs(DT, () => { for (const thread of feet.slice(4, 7)) while (!snare.bites(thread, 30, null)); });
    f.runs(1.1);
    f.ms += 1.5 * MENDS.night * MINUTE;
    f.runs(DT);
    expect(snare.torn.size).toBe(2);
    f.runs(1.2, (t) => { if (t === 0) while (!snare.bites(feet[8], 30, null)); });
    expect(new Set(f.asks.at(-1)!.torn)).toEqual(new Set(snare.torn));
  });

  it('begin with what is torn by then, and stay awake as long as somebody is in them', () => {
    const f = new Field();
    f.webs.tears(WIDOW, feet.slice(0, 3), f.ms - 1.5 * MENDS.night * MINUTE);
    f.put('a1', at(5)).runs(0.5);
    expect([...f.snares.of(WIDOW)!.torn]).toEqual(feet.slice(1, 3));
    f.near = [];
    f.runs(0.2);
    expect([f.snares.of(WIDOW) !== null, f.snares.heldBy('a1') !== null]).toEqual([true, true]);
    f.snares.frees('a1');
    f.folk.clear();
    f.runs(DT * 2);
    expect(f.snares.of(WIDOW)).toBeNull();
    // It was told before it went to sleep.
    expect(f.asks.at(-1)!.torn).toContain(feet[5]);
  });

  it('fall to pieces when nobody lives there, which the host needn’t hear of', () => {
    const f = new Field();
    f.webs.sits(WIDOW, false, f.ms, S);
    f.put('a1', at(0)).runs(0.5);
    const snare = f.snares.of(WIDOW)!;
    f.ms += 0.5 * MENDS.falls * DAY;
    f.runs(DT);
    expect(snare.torn.size / threadsIn(web)).toBeCloseTo(0.5, 1);
    expect(snare.shakes).toEqual([]);
    f.runs(2);
    expect(f.asks).toEqual([]);
    f.ms += 0.6 * MENDS.falls * DAY;
    f.runs(DT);
    expect([snare.torn.size, f.snares.heldBy('a1')]).toEqual([threadsIn(web), null]);
    // Somebody new has come, and built it anew.
    f.webs.sits(WIDOW, true, f.ms, S);
    f.runs(DT);
    expect(snare.torn.size).toBe(0);
  });

  it('let everybody go when nothing outside is seen any more, and tell what there still was to tell', () => {
    const f = new Field();
    f.put('a1', at(0)).runs(0.5);
    f.snares.rest();
    expect([f.snares.of(WIDOW), f.snares.heldBy('a1'), f.asks]).toEqual([null, null, [{ ask: 'web', web: WIDOW, torn: [feet[0]] }]]);
    f.snares.rest();
    expect(f.asks).toHaveLength(1);
  });

  it('hold somebody the spider has thrown silk over, whether she touches a thread or not', () => {
    const f = new Field();
    f.put('a1', v3(AT.x + 1, AT.y - 4, AT.z)).runs(DT);
    if (f.snares.heldBy('a1') !== null) throw new Error('she touches a thread there');
    f.runs(DT, () => f.snares.of(WIDOW)!.winds('a1', WORKER, 5));
    f.runs(0.3);
    expect(f.snares.heldBy('a1')).toMatchObject({ wound: 5, threads: [], caught: true });
    expect(f.snares.webOf('a1')).toBe(f.snares.of(WIDOW));
    f.folk.get('a1')!.at.x += 900;
    f.runs(DT);
    expect(f.snares.heldBy('a1')).toBeNull();
    // By name: whoever is about, and somebody who hung on to the spider just now, so that no web was told of her. Of anybody else there is nothing to wind it round.
    expect([f.snares.winds(WIDOW, 'a1', 2), f.snares.winds(WIDOW, 'a7', 3), f.snares.winds(WIDOW, 'a9', 3), f.snares.winds(OTHER, 'a1', 3)]).toEqual([true, true, false, false]);
    expect([f.snares.heldBy('a1')?.wound, f.snares.heldBy('a7')]).toEqual([2, expect.objectContaining({ wound: 3, body: WORKER })]);
  });

  it('wake with what the spider has put by, near her and none on another, and it hangs there until somebody takes it', () => {
    const f = new Field(), small = { pulls: 0.2, weighs: 1, wings: false, round: 0.2 }, heart = onHeart();
    f.puts = [{ what: 'i:housefly:12.-7.3', body: small }, { what: 'ant', body: WORKER }, { what: 'ant', body: WORKER }];
    f.runs(1);
    const snare = f.snares.of(WIDOW)!, { held } = snare, at = held.map(({ who }) => snare.placed(who)!);
    expect(held.map(({ who }) => whatOf(who))).toEqual(['i:housefly:12.-7.3', 'ant', 'ant']);
    expect(held.every((h) => h.isStill && h.wound > 0 && h.threads.length === 0)).toBe(true);
    for (const p of at) expect(Math.hypot(p.x - heart.x, p.y - heart.y, p.z - heart.z)).toBeLessThan(6);
    expect(Math.min(...at.flatMap((p, i) => at.slice(i + 1).map((q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z))))).toBeGreaterThan(0.5);
    // Nothing shakes for that, and it is nobody to be helped.
    expect(snare.shakes).toEqual([]);
    expect(f.snares.nearestHeld(at[0], 9, 9, ({ isStill }) => !isStill)).toBeNull();
    // She eats one of them. Whoever comes back soon finds the others, and much later it is as the clockwork has it.
    snare.frees(held[0].who);
    f.near = [];
    f.runs(DT);
    f.near = [{ name: WIDOW, web }];
    f.runs(DT * 2);
    expect(f.snares.of(WIDOW)!.held.map(({ who }) => whatOf(who))).toEqual(['ant', 'ant']);
    f.snares.rest();
    f.puts = [];
    f.ms += 11 * MINUTE;
    f.runs(DT);
    expect(f.snares.of(WIDOW)!.held).toEqual([]);
    expect(f.snares.bundle(WIDOW, 'ant')).toBeNull();
    // What she is eating just then hangs there too, and once: she may have had it hanging there before.
    const fly = { what: 'i:housefly:12.-7.3', body: small };
    for (const [puts, there] of [[[], [fly.what]], [[{ what: 'ant', body: WORKER }, fly], [fly.what, 'ant']]] as const) {
      f.snares.rest();
      f.puts = puts;
      f.meal = fly;
      f.ms += 11 * MINUTE;
      f.runs(DT);
      expect(f.snares.of(WIDOW)!.held.map(({ who }) => whatOf(who))).toEqual(there);
      expect(f.snares.bundle(WIDOW, fly.what)).toBe(f.snares.of(WIDOW)!.held[0]);
    }
  });

  it('keep whoever the spider wraps and puts by, and the threads that had her are whole again but for the one to the ground', () => {
    const f = new Field();
    f.put('a1', at(0)).runs(0.5);
    const snare = f.snares.of(WIDOW)!, { hangs } = snare.of('a1')!;
    snare.stores('a1', WORKER, hangs!, 6);
    f.folk.clear();
    f.runs(1);
    expect(snare.of('a1')).toMatchObject({ isStill: true, wound: 6, threads: [], hangs });
    expect([...snare.torn]).toEqual([feet[0]]);
    // Its silk can be bitten through like any other. Then it falls.
    for (let n = 0; n < 30 && snare.of('a1') !== null; n += 1) snare.bitesSilk('a1', 12, 'a2');
    expect(snare.of('a1')).toBeNull();
  });

  it('are touched on the way, however fast somebody is', () => {
    const f = new Field(), foot = at(0), from = v3(foot.x - 3, foot.y, foot.z);
    f.put('a1', from, { ...SOLDIER, round: 0.2 }).runs(DT);
    f.folk.get('a1')!.at.x += 6;
    f.runs(DT);
    expect(f.snares.heldBy('a1')).not.toBeNull();
    expect(SNARE.caught).toBeGreaterThan(0);
  });
});
