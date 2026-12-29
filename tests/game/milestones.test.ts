/** What adds up over somebody's whole time in a world, counted by the real host, and which of it is a milestone. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import type { Happened } from '../../src/game/life/happenings';
import { newLife } from '../../src/game/life/life';
import { HOME } from '../../src/game/nest/site';
import type { Passed, Quester } from '../../src/game/quest/deeds';
import { NESTS } from '../../src/game/nest/catalog';
import { amountOf, GROUPS, milestonesOf, newlyReached, SERIES } from '../../src/game/quest/milestones';
import { COUNTS, newProfile, readProfile, type Profile } from '../../src/game/quest/profile';
import { QuestKeeper } from '../../src/game/quest/QuestKeeper';
import { BEACONS } from '../../src/game/travel/beacons';
import { regionAt, REGIONS } from '../../src/game/world/regions';
import { Room } from './netRig';
import { beside, seed, sourceOf, Talk, type Player } from './questRig';

const DEW = sourceOf('dew'), NECTAR = sourceOf('nectar');
const tally = (p: Player): Profile['tally'] => p.own.profile.tally;
/** Room for so much, as a share of her stomach. */
const thirsty = (p: Player, by: number): void => { p.own.life.water = 1 - by; };

describe('drinks and meals', () => {
  it('five mouthfuls in a row are one drink, and all the water in them counts', () => {
    const w = new Talk({ bornAs: 1 }), a = w.join('p-anna');
    a.own.life.water = 0.001;
    for (let i = 0; i < 5; i += 1) {
      a.ask({ ask: 'drink', from: DEW });
      w.run(1);
    }
    expect(tally(a).drinks).toBe(1);
    // A grown Worker holds 500 points, and a mouthful is a fifth of that.
    expect(tally(a).drunk).toBeCloseTo(500, -1);
    expect(tally(a)).toMatchObject({ meals: 0, eaten: 0 });
  });

  it('five sittings are five, and one that goes on and on is still one', () => {
    const w = new Talk({ bornAs: 1 }), a = w.join('p-anna');
    for (let i = 0; i < 5; i += 1) {
      a.own.life.food = 0.5;
      a.ask({ ask: 'eat', from: 'n:0' });
      w.run(10.2);
    }
    expect(tally(a).meals).toBe(5);
    w.run(10);
    for (let i = 0; i < 12; i += 1) {
      a.own.life.food = 0.8;
      a.ask({ ask: 'eat', from: 'n:0' });
      w.run(9);
    }
    expect(tally(a).meals).toBe(6);
  });

  it('a sip isn’t one until it comes to a twentieth of what she can hold, and what only goes into her crop is none at all', () => {
    const w = new Talk({ bornAs: 1 }), a = w.join('p-anna');
    thirsty(a, 0.03);
    a.ask({ ask: 'drink', from: DEW });
    expect(tally(a).drunk).toBeCloseTo(15, 0);
    expect(tally(a).drinks).toBe(0);
    w.run(1);
    thirsty(a, 0.03);
    a.ask({ ask: 'drink', from: DEW });
    expect(tally(a).drinks).toBe(1);
    w.run(11);
    const drunk = tally(a).drunk;
    for (let i = 0; i < 3; i += 1) {
      a.own.life.water = 1;
      a.ask({ ask: 'drink', from: DEW });
      w.run(0.6);
    }
    expect(tally(a).drinks).toBe(1);
    expect(tally(a).drunk - drunk).toBeLessThan(1);
    // Out of the crop into her stomach it is drinking.
    w.run(11);
    thirsty(a, 0.2);
    a.ask({ ask: 'drink', from: a.own.life.name });
    expect(tally(a).drinks).toBe(2);
  });

  it('eating isn’t drinking: one within the other is one of each', () => {
    const w = new Talk({ bornAs: 1 }), a = w.join('p-anna');
    a.own.life.food = a.own.life.water = 0.3;
    for (let i = 0; i < 3; i += 1) {
      a.ask({ ask: 'eat', from: NECTAR });
      w.run(1);
      a.ask({ ask: 'drink', from: DEW });
      w.run(1);
    }
    expect(tally(a)).toMatchObject({ meals: 1, drinks: 1 });
  });
});

describe('the way she goes', () => {
  it('is what she walked, and being put somewhere is no way at all', async () => {
    const room = new Room(), a = room.phone('p-anna');
    await room.run(1500);
    a.drive.push = 1;
    await room.run(20_000);
    a.drive.push = 0;
    await room.run(12_000);
    let went = 0;
    for (let i = 1; i < a.trail.length; i += 1) went += Math.hypot(a.trail[i].pose.at.wx - a.trail[i - 1].pose.at.wx, a.trail[i].pose.at.wz - a.trail[i - 1].pose.at.wz);
    expect(went).toBeGreaterThan(100);
    expect(a.link.profile.tally.walked / went).toBeGreaterThan(0.97);
    expect(a.link.profile.tally.walked / went).toBeLessThan(1.05);
    expect(a.link.profile.tally.flown).toBe(0);
    const was = a.link.profile.tally.walked, her = (room.host as unknown as { members: Map<string, { life: { health: number } }> }).members.get('p-anna')!;
    her.life.health = 0;
    await room.run(20_000);
    expect(a.link.life.health).toBeGreaterThan(0);
    expect(a.link.profile.tally).toMatchObject({ deaths: 1 });
    expect(a.link.profile.tally.walked - was).toBeLessThan(1);
  });
});

describe('time', () => {
  it('is played while she does something, and not with the phone put down; her life goes on, and begins anew when she dies', () => {
    const w = new Talk({ bornAs: 1 }), a = w.join('p-anna');
    // Always enough of both, or she would starve in all that time.
    const fed = (): void => { a.own.life.food = a.own.life.water = 1; };
    w.run(120, fed);
    expect(tally(a).played).toBeCloseTo(120, 0);
    // Five minutes after she last did anything it stops.
    w.run(900, fed);
    expect(tally(a).played).toBeCloseTo(300, -1);
    expect(tally(a).longest).toBeCloseTo(1020, 0);
    a.say({ kind: 'rest', on: true });
    w.run(100, fed);
    expect(tally(a).longest).toBeCloseTo(1020, 0);
    a.say({ kind: 'rest', on: false });
    a.own.life.health = 0;
    w.run(200, fed);
    a.put(HOME);
    expect(a.own.life.lived).toBeLessThan(200);
    expect(tally(a).longest).toBeCloseTo(1020, 0);
    w.run(1100, fed);
    expect(tally(a).longest).toBeGreaterThan(1080);
  });

  it('alone is no news: her phone is told nothing for a minute of standing still, and soon of what she did', () => {
    const w = new Talk(), a = w.join('p-anna');
    w.run(20);
    a.say({ kind: 'who' });
    const told = a.told;
    w.run(60);
    expect(a.told).toBe(told);
    // Five minutes are a milestone, though.
    w.run(230);
    expect(a.told).toBe(told + 1);
    expect(a.profile.tally.played).toBeGreaterThanOrEqual(300);
    a.bring(seed(0));
    a.bring(seed(1));
    a.bring(seed(2));
    w.run(0.1);
    const quick = a.told;
    expect(a.profile.tally.delivered).toBe(3);
    a.bring(seed(3));
    w.run(5);
    expect(a.told).toBe(quick);
    w.run(6);
    expect(a.told).toBe(quick + 1);
    expect(a.profile.tally.delivered).toBe(4);
    // The fifth is one, and is told at once.
    a.bring(seed(4));
    w.run(0.1);
    expect(a.profile.tally.delivered).toBe(5);
  });
});

describe('regions', () => {
  const [one, other] = [regionAt(HOME), REGIONS.find((r) => r.id === 'wailua') ?? REGIONS[0]];
  /** On the straight line from the one middle to the other, where the one ends. */
  const border = (() => {
    const at = (k: number) => world(one.at.wx + (other.at.wx - one.at.wx) * k, one.at.wz + (other.at.wz - one.at.wz) * k);
    let in_ = 0, out = 1;
    while (out - in_ > 1e-9) regionAt(at((in_ + out) / 2)) === one ? (in_ = (in_ + out) / 2) : (out = (in_ + out) / 2);
    return { here: at(in_ - 1e-7), there: at(out + 1e-7) };
  })();

  it('are the ones she has been in for a few seconds, each once', () => {
    const w = new Talk(), a = w.join('p-anna');
    w.run(5);
    expect(a.own.profile.regions).toEqual(['kealia']);
    a.put(REGIONS[0].at);
    w.run(2);
    expect(a.own.profile.regions).toEqual(['kealia']);
    w.run(3);
    expect(a.own.profile.regions).toEqual(['kealia', REGIONS[0].id]);
    expect(a.profile.regions).toEqual(['kealia', REGIONS[0].id]);
    a.put(HOME);
    w.run(6);
    expect(a.own.profile.regions).toHaveLength(2);
  });
  it('stepping to and fro over a border is no visit', () => {
    const w = new Talk(), a = w.join('p-anna');
    a.put(border.here);
    w.run(6);
    for (let i = 0; i < 20; i += 1) {
      a.put(border.there);
      w.run(2);
      a.put(border.here);
      w.run(1);
    }
    expect(a.own.profile.regions).toEqual([one.id]);
    a.put(border.there);
    w.run(5);
    expect(a.own.profile.regions).toHaveLength(2);
  });
});

describe('milestones', () => {
  const with_ = (change: Partial<Profile['tally']>, regions: string[] = []): Profile => ({ ...newProfile(), tally: { ...newProfile().tally, ...change }, regions });

  it('rise, count something that is counted, and are in groups. Those of a group that isn’t ready show nowhere', () => {
    const last = (id: string): number => SERIES.find((s) => s.id === id)!.at.at(-1)!, lists: readonly string[] = ['regions', 'lookouts', 'beacons'];
    expect(GROUPS.map((g) => g.title)).toEqual(['Survival', 'Food and water', 'Harvesting', 'Travel', 'Discovery', 'The colony', 'Combat', 'Taming']);
    // Those from before are all still there, and nothing that anybody has reached is lost.
    expect(SERIES.map((s) => s.id)).toEqual(expect.arrayContaining(['drinks', 'meals', 'drunk', 'eaten', 'walked', 'flown', 'played', 'longest', 'delivered', 'regions']));
    for (const { id, count, at, says } of GROUPS.flatMap((g) => g.series)) {
      expect(lists.includes(count) || (COUNTS as readonly string[]).includes(count), id).toBe(true);
      expect(at.every((n, i) => n > (at[i - 1] ?? 0)), id).toBe(true);
      expect(says, id).toContain('{n}');
    }
    // The last of each list is all there is of it.
    expect([last('regions'), last('lookouts'), last('beacons')]).toEqual([REGIONS.length, NESTS.length, BEACONS.filter((b) => !b.main).length]);
    // Nobody can win anything over yet, so nobody is told that she could.
    expect(SERIES.some((s) => s.id === 'tamed')).toBe(false);
    expect(milestonesOf(newProfile()).map((m) => m.group)).not.toContain('Taming');
    expect(new Set(SERIES.map((s) => s.id)).size).toBe(SERIES.length);
  });

  it('lookouts and hidden beacons are told apart among what she has found', () => {
    const found = [NESTS[0].landmark!.name, NESTS[1].landmark!.name, BEACONS.find((b) => !b.main)!.name], p = { ...newProfile(), found };
    const of = (id: string): number => amountOf(p, SERIES.find((s) => s.id === id)!);
    expect([of('lookouts'), of('beacons')]).toEqual([2, 1]);
  });

  it('a phone sees by itself that one was reached: once, and the last of several', () => {
    const words = (a: Profile, b: Profile): string[] => newlyReached(a, b).map((r) => r.words);
    expect(words(with_({ drinks: 24 }), with_({ drinks: 25 }))).toEqual(['25 drinks']);
    expect(words(with_({ drinks: 25 }), with_({ drinks: 26 }))).toEqual([]);
    expect(words(with_({ drinks: 4, walked: 99 }), with_({ drinks: 5, walked: 1_000 }))).toEqual(['5 drinks', '10 m on foot']);
    expect(words(with_({ played: 299.9 }), with_({ played: 300 }))).toEqual(['5 min played']);
    expect(words(with_({ longest: 0, flown: 1e6 - 1 }), with_({ longest: 86_400, flown: 1e6 }))).toEqual(['24 h without dying', '10 km in the air']);
    expect(words(with_({}, ['kealia']), with_({}, ['kealia', 'poipu']))).toEqual(['2 regions explored']);
    expect(words(with_({ drinks: 9e9 }), with_({ drinks: 9e9 + 1 }))).toEqual([]);
  });

  it('say what is next and how far it is', () => {
    const row = (p: Profile, id: string) => milestonesOf(p).find((m) => m.id === id);
    expect(row(newProfile(), 'drinks')).toEqual({ id: 'drinks', title: 'Drinks', group: 'Food and water', now: '0', next: '5', share: 0, reached: 0, of: 11 });
    expect(row(with_({ drinks: 15 }), 'drinks')).toEqual({ id: 'drinks', title: 'Drinks', group: 'Food and water', now: '15', next: '25', share: 0.5, reached: 1, of: 11 });
    expect(row(with_({ walked: 124 }), 'walked')).toMatchObject({ now: '1.2 m', next: '10 m', reached: 1 });
    expect(row(with_({ drinks: 1_000_000 }), 'drinks')).toEqual({ id: 'drinks', title: 'Drinks', group: 'Food and water', now: '1,000,000', next: '', share: 1, reached: 11, of: 11 });
    expect(row(with_({}, REGIONS.map((r) => r.id)), 'regions')).toMatchObject({ next: '', reached: 5 });
  });

  it('come back out of a save as they were', () => {
    const w = new Talk({ bornAs: 1 }), a = w.join('p-anna');
    for (let i = 0; i < 5; i += 1) a.bring(seed(i));
    w.run(200);
    a.say({ kind: 'who' });
    w.run(101);
    const had = JSON.parse(JSON.stringify(a.own.profile)) as Profile;
    expect(newlyReached(newProfile(), had).map((r) => r.id)).toEqual(expect.arrayContaining(['played', 'delivered']));
    w.restart(w.save());
    expect(newlyReached(had, a.own.profile)).toEqual([]);
    expect(readProfile(had)).toEqual(had);
  });
});

it('costs next to nothing: 32 players, twenty times a second', () => {
  const heard: Happened[] = [], keeper = new QuestKeeper({ reward: () => {}, happened: (_, h) => heard.push(h), hungry: () => {}, changed: () => {}, counted: () => {} });
  const all = Array.from({ length: 32 }, (_, i): Quester => ({ id: `a${i}`, life: newLife(`a${i}`, 'worker', null, 'n:0'), profile: newProfile() }));
  for (const her of all) keeper.greet(her, 'n:0');
  const passed: Passed = { seconds: 0.05, worldMs: 0, at: beside(HOME, 90), height: 200, region: 'kealia', mode: 'surface', lying: false, holds: false, asleep: false, active: true, walked: 0.4, flown: 0 };
  const second = (): void => { for (let i = 0; i < 20; i += 1) for (const her of all) keeper.pass(her, passed); };
  for (let i = 0; i < 100; i += 1) second();
  const began = performance.now();
  for (let i = 0; i < 500; i += 1) second();
  // ms for a second of everybody's time. It took 0.2 until v3.0.89 and takes 0.5 since the first quests at home and the lessons
  // that come forward. On a busy machine it has been 1.2, so the line is drawn at 3: a third of a hundredth of the second.
  expect((performance.now() - began) / 500).toBeLessThan(3);
  expect(all[31].profile.tally.walked).toBeCloseTo(600 * 20 * 0.4, 3);
});
