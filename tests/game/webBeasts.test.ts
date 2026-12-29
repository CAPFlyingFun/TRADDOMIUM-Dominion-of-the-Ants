/** The black widow out in the world (`hunters/Beasts.ts`): she is there as long as her web is, and what she does goes to the web and to the host as it belongs. Everything real but the host: her web, all webs that are awake, her mind and her body. */
import { beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { setOrigin } from '../../src/engine/world/origin';
import { newBody } from '../../src/game/ants/body';
import { Beasts } from '../../src/game/hunters/Beasts';
import type { HunterSeat } from '../../src/game/hunters/mind/contract';
import { statsOf } from '../../src/game/wild/numbers';
import { Hunters } from '../../src/game/hunters/Hunters';
import type { Ask } from '../../src/game/life/happenings';
import type { WorldLink } from '../../src/game/net/link';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3, type Vec3 } from '../../src/game/vec';
import { antBody } from '../../src/game/webs/bodies';
import { knotAt } from '../../src/game/webs/contract';
import { SNARE, type Shake } from '../../src/game/webs/snare';
import { Snares, type Hung } from '../../src/game/webs/Snares';
import { WebBook } from '../../src/game/webs/state';
import { Wilds } from '../../src/game/wild/Wilds';
import { floor, webOf } from './webRig';
import { AT } from './websSites';
import { allOf } from './websTouch';

const DT = 1 / 60, ME = 'a1', S = DEFAULT_SETTINGS, web = webOf('tangle', 1), ground = floor(), HIGH = 0.12;
let bodies: Hunters;
beforeAll(async () => {
  setOrigin(world(AT.x, AT.z));
  bodies = new Hunters({ still: ground, groundAt: () => 0, dotsAt: (length, distance) => (length * 640) / Math.max(0.1, distance) });
  await bodies.ready();
}, 120_000);

class Scene {
  readonly asked: Ask[] = [];
  readonly wild = new Wilds();
  near: Hung[] = [];
  /** A seat somebody sits in: whoever that is, she is of the mean size and hungry. */
  readonly seat: HunterSeat;
  readonly her;
  readonly beasts: Beasts;
  readonly snares: Snares;
  t = 0;
  pulls = false;
  constructor(foot = 3, off = 0) {
    let n = 0;
    while (this.wild.who(`i:black-widow:1.1.${n}`, S) === null && n < 40) n += 1;
    const name = `i:black-widow:1.1.${n}`, { health = 1, stamina = 1, bite = 1 } = statsOf(this.wild.who(name, S)!), at = world(web.at.x + off, web.at.z);
    this.seat = { name, species: 'black-widow', size: 1, at, stats: { health, stamina, bite }, now: { at, hunger: 0.8 } };
    const end = knotAt(web, web.to[allOf(web, 'foot')[foot]]);
    this.her = newBody('worker', world(end.x, end.z), end.y);
    const link = { me: ME, wild: this.wild, webs: new WebBook(), worldMs: () => this.t * 1000, settings: { now: S }, ask: (a: Ask) => this.asked.push(a) } as unknown as WorldLink;
    this.snares = new Snares({ link, near: () => this.near, bodyOf: (who) => (who === ME ? antBody(this.her, S) : null) });
    this.beasts = new Beasts({ link, bodies, ground, seats: () => () => [this.seat], bodyOf: () => null, strikes: () => {}, lodge: (seat) => this.snares.of(seat), winds: (seat, who, threads) => void this.snares.winds(seat, who, threads) });
  }
  hangs(): this {
    this.near = [{ name: this.seat.name, web }];
    return this;
  }
  pass(seconds: number, until?: () => boolean): this {
    const { her, snares, beasts } = this;
    for (let t = 0; t < seconds; t += DT) {
      this.t += DT;
      snares.begins(DT);
      const middle = v3(her.at.wx, her.height + HIGH, her.at.wz);
      snares.meets(ME, antBody(her, S), middle, { wants: 0, stands: snares.heldBy(ME)?.hangs == null, flies: false }, DT);
      her.at = world(middle.x, middle.z);
      her.height = middle.y - HIGH;
      // She throws herself about, and nothing of it gives: what the spider does about that goes on.
      const snare = snares.webOf(ME);
      if (this.pulls && snare !== null && Math.floor(this.t / SNARE.pull.holds) !== Math.floor((this.t - DT) / SNARE.pull.holds)) (snare.shakes as Shake[]).push({ web: snare.name, at: middle, hard: 0.55, who: ME });
      beasts.update({ her, isHere: true, folk: [], hangsOn: () => null, standsOn: () => null, light: 0, eye: world(AT.x, AT.z - 30), eyeHeight: AT.y, dt: DT });
      snares.ends(DT);
      if (until?.() === true) break;
    }
    return this;
  }
  /** The attacks the host has heard of. */
  get blows(): string[] { return this.asked.flatMap((a) => (a.ask === 'struck' ? [`${a.attack} ${a.whom}`] : [])); }
}

describe('a black widow in the world', () => {
  it('is there as long as her web is awake, in it and belly up, and nowhere without one', () => {
    const s = new Scene(0).pass(1);
    expect(s.beasts.about).toHaveLength(0);
    s.her.at = world(web.at.x + 40, web.at.z);
    s.hangs().pass(5, () => s.beasts.about.length > 0).pass(0.5);
    const [{ name, up, act, at, height }] = s.beasts.about;
    expect([name, act]).toEqual([s.seat.name, 'hangs']);
    expect(up.y).toBeLessThan(-0.9);
    expect(Math.hypot(at.wx - web.at.x, height - web.at.y, at.wz - web.at.z)).toBeLessThan(web.across * 0.75);
    // It has gone to sleep, and she with it; and with the next one she is there again.
    s.near = [];
    s.pass(0.1);
    expect(s.beasts.about).toHaveLength(0);
    s.hangs().pass(5, () => s.beasts.about.length > 0);
    expect(s.beasts.about).toHaveLength(1);
  }, 60_000);

  it('is there though her home is seven metres off her web: she goes by where that hangs', () => {
    const s = new Scene(0, 700).hangs();
    s.pass(5, () => s.beasts.about.length > 0).pass(0.5);
    const [{ at, height }] = s.beasts.about;
    expect(Math.hypot(at.wx - web.at.x, height - web.at.y, at.wz - web.at.z)).toBeLessThan(web.across * 0.75);
    s.pass(6);
    expect(s.beasts.about).toHaveLength(1);
  }, 60_000);

  it('comes for whoever pulls at it: the web hears of her silk and the host of her bite, and the screen is warned of both', () => {
    const s = new Scene().hangs();
    s.pulls = true;
    const warned = new Set<string>(), name = s.seat.name;
    s.pass(30, () => {
      const act = s.beasts.about[0]?.act ?? '';
      if (s.beasts.coming.some((c) => c.name === name)) warned.add(act);
      return s.blows.length > 0;
    });
    expect(s.snares.heldBy(ME)?.wound).toBeGreaterThan(0);
    expect(s.blows).toEqual([`bite ${ME}`]);
    for (const act of ['combs', 'throws', 'drums', 'lunges']) expect([...warned], act).toContain(act);
    expect(s.beasts.hunter).toBe(name);
  }, 60_000);

  it('whoever hangs there hears that she comes, that she stops when it grows quiet, and that she turns back', () => {
    const hears = (s: Scene, until: string | null): (string | null)[] => {
      const heard: (string | null)[] = [];
      s.pass(20, () => {
        const how = s.beasts.towards(s.seat.name);
        if (how !== (heard.at(-1) ?? null)) heard.push(how);
        return heard.at(-1) === until;
      });
      return heard;
    };
    const s = new Scene().hangs(), other = new Scene().hangs();
    expect(s.beasts.towards(s.seat.name)).toBeNull();
    s.pulls = other.pulls = true;
    expect(hears(s, 'comes')).toEqual(['there', 'comes']);
    expect(hears(other, 'there')).toEqual(['there']);
    // Before she has set out it grows quiet.
    other.pulls = false;
    expect(hears(other, null).slice(-2)).toEqual(['listens', null]);
    expect(s.beasts.towards('i:black-widow:9.9.9')).toBeNull();
  }, 60_000);

  it('flings her silk from the end of her ball: one sees it on its way, and it has got there when it holds', () => {
    const s = new Scene().hangs(), flown: number[] = [], acts = new Set<string>();
    s.pulls = true;
    let wound = 0, isThere = false, down = 0, up = 0;
    s.pass(30, () => {
      const [{ act, at, height, forward }] = s.beasts.about.length > 0 ? s.beasts.about : [{ act: '', at: s.her.at, height: 0, forward: v3() }];
      const all = [...s.beasts.lines()], own = [...s.beasts.minds.lines()][0]?.from ?? null, isOwn = ({ from: { x, y, z } }: { readonly from: Vec3 }): boolean => own !== null && x === own.x && y === own.y && z === own.z, silk = all.filter((line) => !isOwn(line));
      // The other one is the thread she has let herself down on. Head first down it she has it at the end of her ball, and to throw she holds on to it with her legs.
      for (const { to } of all.filter(isOwn)) {
        const off = v3(to.x - at.wx, to.y - height, to.z - at.wz), long = Math.hypot(off.x, off.y, off.z);
        if (forward.y < -0.9) down = Math.max(down, off.x * -forward.x + off.y * -forward.y + off.z * -forward.z);
        if (forward.y > 0.9) up = Math.max(up, long);
      }
      wound = s.snares.heldBy(ME)?.wound ?? 0;
      expect(silk.length).toBeLessThan(2);
      for (const { web: whose, from, to, who } of silk) {
        acts.add(act);
        expect(whose).toBe(s.seat.name);
        // Behind her, for she has turned her ball to whoever that is.
        const off = v3(from.x - at.wx, from.y - height, from.z - at.wz);
        expect(off.x * forward.x + off.y * forward.y + off.z * forward.z).toBeLessThan(-0.3);
        const all = Math.hypot(s.her.at.wx - from.x, s.her.height + HIGH - from.y, s.her.at.wz - from.z);
        flown.push(Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) / all);
        if (who === undefined) expect(wound).toBe(0);
        else [isThere] = [true, expect(who).toBe(ME)];
      }
      return wound > 0 && act !== 'throws';
    });
    expect([...acts]).toEqual(['throws']);
    expect([isThere, wound > 0]).toEqual([true, true]);
    expect([down > 0.3, up]).toEqual([true, 0]);
    // Nearer and nearer, over a few frames, and there it stays.
    expect(flown.filter((far) => far < 0.95).length).toBeGreaterThan(3);
    for (let i = 1; i < flown.length; i += 1) expect(flown[i]).toBeGreaterThan(flown[i - 1] - 0.05);
    expect(flown[flown.length - 1]).toBeCloseTo(1, 1);
  }, 60_000);
});
