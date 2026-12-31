/** Several players in one spider's web, in a room, each on a phone of her own, over real wires: who is held, by what, who bites whom free, what tears, what its spider throws, and what somebody finds who comes in later. */
import { describe, expect, it } from 'vitest';
import { cellAt } from '../../src/engine/world/objects/cells';
import type { AntBody } from '../../src/game/ants/body';
import { insectName } from '../../src/game/life/names';
import { spotOf } from '../../src/game/net/things';
import { STEPS_PER_CM } from '../../src/game/net/pose';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { copy, v3, type Vec3 } from '../../src/game/vec';
import { antBody } from '../../src/game/webs/bodies';
import type { Web } from '../../src/game/webs/contract';
import type { Put } from '../../src/game/webs/larder';
import { planWeb } from '../../src/game/webs/plan';
import { SNARE, type Held } from '../../src/game/webs/snare';
import { Snares } from '../../src/game/webs/Snares';
import { Room, type Phone } from './netRig';
import { siteFor } from './websSites';
import { allOf, onThread } from './websTouch';

const FRAME = 1000 / 30, DT = FRAME / 1000, WORKER = antBody({ kind: 'worker', growth: 1 }, DEFAULT_SETTINGS), PLAN: Web = planWeb(siteFor('tangle', 3), 3)!, FEET = allOf(PLAN, 'foot');
const ANT: Put = { what: 'ant', body: WORKER };

/** One phone and the webs on it. Her place in the web is the test's to say. */
class Side {
  readonly snares: Snares;
  /** Where she and whoever her phone walks are. */
  readonly folk = new Map<string, { at: Vec3; stands: boolean }>();
  /** She presses the button: a pull whenever one does all it can. */
  pulls = false;
  near = true;
  readonly shook: number[] = [];

  constructor(readonly phone: Phone, readonly name: string, readonly web: Web, keeps: readonly Put[]) {
    const { link } = phone;
    this.snares = new Snares({ near: () => (this.near ? [{ name, web }] : []), link, stores: () => ({ meal: null, keeps }), walks: (who) => (who.startsWith('i:') ? link.beasts.isMine(who) : who === link.me), bodyOf: () => WORKER });
  }
  get me(): string {
    return this.phone.link.me;
  }
  /** What holds somebody, as it is on this phone. */
  held(who = this.me): Held | null {
    return this.snares.heldBy(who);
  }
  get snare() {
    return this.snares.of(this.name)!;
  }
  /** She is put where that thread catches her. */
  into(thread: number, along = 0.97): void {
    this.folk.set(this.me, { at: copy(v3(), onThread(this.web, thread, along)), stands: true });
  }
  bitesFree(who: string, points: number): void {
    const { snare } = this, what = snare.nearestTo(who, snare.placed(who) ?? v3());
    if (what === 'silk') snare.bitesSilk(who, points, this.me);
    else if (what !== null) snare.bites(what, points, this.me);
  }
  frame(): void {
    const { snares, folk, phone: { asleep, over, body } } = this;
    if (asleep || over || body === null) return;
    snares.begins(DT);
    for (const { web, who, threads } of snares.takeThrown()) snares.winds(web, who, threads);
    this.shook.push(snares.of(this.name)?.shakes.filter(({ who }) => who !== this.me).length ?? 0);
    for (const [who, { at, stands }] of folk) snares.meets(who, WORKER, at, { wants: 0, stands: stands && snares.heldBy(who)?.hangs == null, flies: false }, DT);
    if (this.pulls) snares.webOf(this.me)?.pulls(this.me);
    snares.ends(DT);
  }
}

async function begin(many: number, keeps: readonly Put[] = [], species = 'black-widow') {
  const room = new Room(), all: Side[] = [], run = async (seconds: number, each = (): void => {}): Promise<void> => {
    for (let t = 0; t < seconds; t += DT) {
      await room.run(FRAME);
      for (const s of all) s.frame();
      each();
    }
  };
  let name = '', web = PLAN;
  const joins = async (player: string): Promise<Side> => {
    const phone = room.phone(player);
    await room.run(1500);
    if (name === '') {
      const { at, height } = phone.body as AntBody, { cx, cz } = cellAt(at);
      name = insectName(species, cx, cz, 0);
      web = { ...PLAN, at: v3(at.wx + 40, height + 10, at.wz) };
    }
    const side = new Side(phone, name, web, keeps);
    all.push(side);
    return side;
  };
  for (let i = 0; i < many; i += 1) await joins(`p-player${i}`);
  await run(1);
  return { room, all, run, joins, name: () => name };
}
const hostOf = (s: Side): Room['host'] => (s.phone as unknown as { room: Room }).room.host;
const threadsOf = (h: Held | null): readonly number[] => [...h?.threads ?? []].sort((a, b) => a - b);

describe('two in one web', () => {
  it('hang there for both, each by her own threads, and each feels the other pull', async () => {
    const { all: [a, b], run } = await begin(2);
    a.into(FEET[0]);
    b.into(FEET[4]);
    await run(1.5);
    for (const s of [a, b]) expect([s.held()?.caught, s.held()?.hangs !== null], s.me).toEqual([true, true]);
    for (const [here, there] of [[a, b], [b, a]]) {
      expect(threadsOf(here.held(there.me))).toEqual(threadsOf(there.held()));
      expect(threadsOf(there.held()).length).toBeGreaterThan(0);
      expect(here.held(there.me)?.caught).toBe(true);
      const at = here.snare.placed(there.me)!, is = there.snare.placed(there.me)!;
      expect(Math.hypot(at.x - is.x, at.y - is.y, at.z - is.z)).toBeLessThan(0.3);
    }
    b.shook.length = 0;
    a.pulls = true;
    await run(2);
    expect(b.shook.reduce((n, m) => n + m, 0)).toBeGreaterThan(1);
  }, 60_000);

  it('struggle free each by herself, the other isn’t let go for it, and what both have torn stays torn', async () => {
    const { room, all: [a, b], run, name } = await begin(2);
    a.into(FEET[0]);
    b.into(FEET[4]);
    await run(1);
    const [his, hers] = [threadsOf(b.held()), threadsOf(a.held())];
    a.pulls = true;
    let s = 0;
    for (; s < 20 && a.held() !== null; s += 0.2) await run(0.2);
    a.folk.clear();
    expect(a.held()).toBeNull();
    await run(0.6);
    expect(b.held(a.me)).toBeNull();
    expect(threadsOf(b.held())).toEqual(his);
    b.pulls = true;
    for (s = 0; s < 20 && b.held() !== null; s += 0.2) await run(0.2);
    b.folk.clear();
    await run(1.6);
    expect(a.held(b.me)).toBeNull();
    for (const side of [a, b]) for (const thread of [...his, ...hers]) expect(side.snare.isTorn(thread), `${side.me} ${thread}`).toBe(true);
    const book = (room.host as unknown as { webs: { of(n: string): { torn: readonly number[] } | undefined } }).webs.of(name());
    for (const thread of [...his, ...hers]) expect(book?.torn).toContain(thread);
  }, 90_000);

  it('one bites the other free, and it takes both of them half as many bites as one', async () => {
    const { all: [a, b, c], run } = await begin(3);
    b.into(FEET[4]);
    await run(1.2);
    expect(a.held(b.me)?.caught).toBe(true);
    const [thread] = threadsOf(b.held()), tough = SNARE.tough.foot;
    a.bitesFree(b.me, tough * 0.6);
    await run(0.5);
    // Not through yet, for anybody, and as far as it is for all of them.
    for (const s of [a, b, c]) expect([s.snare.isTorn(thread), Math.round(s.snare.worn(thread) * 100)], s.me).toEqual([false, 60]);
    c.bitesFree(b.me, tough * 0.6);
    b.folk.clear();
    await run(0.8);
    for (const s of [a, b, c]) {
      expect(s.snare.isTorn(thread), s.me).toBe(true);
      expect(s.held(b.me), s.me).toBeNull();
    }
  }, 60_000);

  it('is said as it is now to whoever comes in later, and to one whose line was gone', async () => {
    const { all, run, joins, room } = await begin(2, [ANT]), [a, b] = all;
    a.into(FEET[0]);
    b.into(FEET[4]);
    await run(1.2);
    a.snare.bites(threadsOf(b.held())[0], SNARE.tough.foot * 0.5, a.me);
    a.snare.falls(allOf(PLAN, 'tangle')[3]);
    await run(1.5);
    const c = await joins('p-carla');
    await run(1.5);
    expect(threadsOf(c.held(a.me))).toEqual(threadsOf(a.held()));
    expect(threadsOf(c.held(b.me))).toEqual(threadsOf(b.held()));
    expect(c.snare.worn(threadsOf(b.held())[0])).toBeCloseTo(0.5, 2);
    expect(c.snare.isTorn(allOf(PLAN, 'tangle')[3])).toBe(true);
    // Her line is gone: she isn't held there for anybody any more. Then it is back, and she still is.
    b.phone.breakWire();
    await run(0.1);
    b.phone.cutOff = true;
    await run(1.5);
    expect(a.held(b.me)).toBeNull();
    b.phone.cutOff = false;
    await run(8);
    expect(b.phone.link.status.state).toBe('online');
    expect(threadsOf(a.held(b.me))).toEqual(threadsOf(b.held()));
    expect(threadsOf(b.held(a.me))).toEqual(threadsOf(a.held()));
    expect(threadsOf(b.held()).length).toBeGreaterThan(0);
    expect(room.phones.map((p) => p.link.status.refused)).toEqual([0, 0, 0]);
  }, 120_000);
});

describe('one who dies in it', () => {
  it('hangs there until she wakes up at home, and then nobody has her in it any more', async () => {
    const { all: [a, b], run } = await begin(2);
    a.into(FEET[0]);
    await run(1.2);
    expect(b.held(a.me)).not.toBeNull();
    // Her phone hears of it a moment later, and may say nothing at all.
    const host = hostOf(a) as unknown as { members: Map<string, { id: string }>; isElsewhere(m: unknown, ms: number): void };
    host.isElsewhere([...host.members.values()].find(({ id }) => id === a.me), (a.phone as unknown as { room: Room }).room.t);
    await run(0.6);
    expect(b.held(a.me)).toBeNull();
  }, 60_000);
});

describe('the server', () => {
  it('lets her hang there for as long as something holds her, and nobody hang anywhere else', async () => {
    const { all: [a, b], run } = await begin(2);
    a.into(FEET[0]);
    await run(1);
    const at = copy(v3(), a.held()!.hangs!), hangs = (s: Side): void => void Object.assign(s.phone.body!, { at: { wx: at.x, wz: at.z }, height: at.y, mode: 'air', speed: 0, velocity: v3() });
    // As after a journey: the host has them there already.
    for (const m of (hostOf(a) as unknown as { members: Map<string, { pose: { x: number; z: number; height: number } }> }).members.values()) Object.assign(m.pose, { x: Math.round(at.x * STEPS_PER_CM), z: Math.round(at.z * STEPS_PER_CM), height: Math.round(at.y * STEPS_PER_CM) });
    const was = [a, b].map((s) => s.phone.corrections);
    await run(5, () => [a, b].forEach(hangs));
    expect(a.phone.corrections - was[0]).toBe(0);
    expect(b.phone.corrections - was[1]).toBeGreaterThan(0);
  }, 60_000);
});

describe('its spider, on one of the phones', () => {
  const walks = (room: Room, name: string, id: string): void => {
    const { herd } = room.host as unknown as { herd: { walkerOf(n: string): string | null } }, was = herd.walkerOf.bind(herd);
    herd.walkerOf = (n) => (n === name ? id : was(n));
  };

  it('winds silk round one whose phone is another, it is there for everybody, and others bite it off her', async () => {
    const { room, all: [a, b, c], run, name } = await begin(3);
    walks(room, name(), a.me);
    b.into(FEET[4]);
    await run(1.2);
    expect(a.snares.winds(name(), b.me, 3)).toBe(true);
    await run(0.8);
    for (const s of [a, b, c]) expect(s.held(b.me)?.wound, s.me).toBe(3);
    const each = SNARE.wound.tough;
    a.bitesFree(b.me, each * 1.01);
    c.bitesFree(b.me, each * 1.01);
    await run(0.8);
    for (const s of [a, b, c]) expect(s.held(b.me)?.wound, s.me).toBe(1);
    // And nobody else than the phone that walks her throws any.
    c.snares.winds(name(), b.me, 5);
    await run(2.2);
    expect(b.held()?.wound).toBe(1);
  }, 60_000);

  it('catches one who hasn’t touched anything with it, and one it can’t have caught is let go of again', async () => {
    const { room, all: [a, b], run, name } = await begin(2);
    walks(room, name(), a.me);
    b.folk.set(b.me, { at: v3(b.web.at.x + 90, b.web.at.y, b.web.at.z), stands: true });
    await run(0.5);
    a.snares.winds(name(), b.me, 2);
    await run(0.6);
    expect(b.held()?.wound).toBe(2);
    expect(a.held(b.me)?.wound).toBe(2);
    // The web isn't awake on her phone at all.
    b.snare.frees(b.me);
    b.folk.clear();
    b.near = false;
    await run(1);
    expect(a.held(b.me)).toBeNull();
    a.snares.winds(name(), b.me, 2);
    expect(a.held(b.me)).not.toBeNull();
    await run(3);
    expect(a.held(b.me)).toBeNull();
  }, 60_000);

  it('keeps the same for later on every phone, and what one bites loose nobody else gets', async () => {
    const { room, all: [a, b], run, joins, name } = await begin(2, [ANT]), still = (s: Side): number => s.snare.held.filter(({ isStill }) => isStill).length;
    walks(room, name(), a.me);
    await run(0.5);
    expect([still(a), still(b)]).toEqual([1, 1]);
    const at = a.snare.held.find(({ isStill }) => isStill)!, where = a.snare.placed(at.who)!;
    // Both are beside it, and bite: it is one winding after the other for both together.
    for (const s of [a, b]) Object.assign(s.phone.body!, { at: { wx: where.x, wz: where.z } });
    const pose = (room.host as unknown as { members: Map<string, { pose: { x: number; z: number } }> }).members;
    for (const m of pose.values()) Object.assign(m.pose, { x: Math.round(where.x * STEPS_PER_CM), z: Math.round(where.z * STEPS_PER_CM) });
    for (let i = 0; i < 40 && still(a) + still(b) > 0; i += 1) {
      a.bitesFree(at.who, SNARE.wound.tough * 0.5);
      b.bitesFree(at.who, SNARE.wound.tough * 0.5);
      await run(0.2);
    }
    expect([still(a), still(b)]).toEqual([0, 0]);
    for (const s of [a, b]) s.phone.link.ask({ ask: 'steals', web: name(), what: 'ant', at: spotOf(where.x, where.y, where.z, v3(0, 1, 0), v3(0, 0, 1)) });
    await run(0.8);
    expect([...a.phone.link.things.values()].filter((t) => t.name.startsWith('p:') || t.piece !== undefined).length).toBe(1);
    const c = await joins('p-carla');
    await run(1.2);
    expect(still(c)).toBe(0);
  }, 90_000);
});
