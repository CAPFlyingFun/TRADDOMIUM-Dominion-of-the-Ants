/** What an animal that fights back does to somebody: how the host takes it off her health, what of it stays with her for a while, and what she dies of (step 6; Joshua and ChatGPT, 2026-12-28). */
import { describe, expect, it } from 'vitest';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { biteOf, canBeFought, feltAt, PLACES } from '../../src/game/fight/prey';
import { mostIn, meatNameOf } from '../../src/game/harvest/carcass';
import { HUNTER_KEYS, HUNTERS } from '../../src/game/hunters/acts';
import { effectsOf, hasAttack, hitOf, isAttack } from '../../src/game/hunters/blows';
import { MINDS, type AttackId } from '../../src/game/hunters/mind/numbers';
import { PLACES_ON, zoneOf } from '../../src/game/hunters/places';
import { Ails } from '../../src/game/life/ails';
import { readAsk, readHappened, type Happened } from '../../src/game/life/happenings';
import type { Life } from '../../src/game/life/life';
import { mostOf } from '../../src/game/life/stats';
import { Host, type RoomSave } from '../../src/game/net/Host';
import { STEPS_PER_CM } from '../../src/game/net/pose';
import { PROTOCOL, readHostMessage, type HostMessage } from '../../src/game/net/protocol';
import { joins } from '../../src/game/orders/rules';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { beingOf } from '../../src/game/wild/being';
import { statsOf, xpOf } from '../../src/game/wild/numbers';
import { CREATURE_KEYS, CREATURES } from '../../src/game/wild/species';
import type { Wilds } from '../../src/game/wild/Wilds';
import { OUTSIDE } from './netRig';

const SPIDER = 'i:jumping-spider:9.-4.1', BEETLE = 'i:stag-beetle:9.-4.1', WORM = 'i:earthworm:9.-4.1', S = DEFAULT_SETTINGS;
const being = (name: string) => beingOf(WORLD_SEED, name, 0, S)!;

describe('what a blow leaves with her', () => {
  it('costs her so many points a second for so long, and then it is over', () => {
    const ails = new Ails(), bite = 20, { effects } = MINDS['jumping-spider'].attacks.bite!, venom = effects.find((e) => e.id === 'venom')!;
    expect(ails.take(effects, bite)).toBe(0);
    let costs = 0;
    for (let t = 0; t < 10; t += 0.1) costs += ails.pass(0.1);
    expect(costs).toBeCloseTo(venom.strong * bite * venom.lasts, 6);
    expect([ails.all.length, ails.of('slowed'), ails.pass(5)]).toEqual([0, 0, 0]);
    // However long a moment was: no more than there is.
    ails.take(effects, bite);
    expect(ails.pass(60)).toBeCloseTo(venom.strong * bite * venom.lasts, 6);
  });

  it('doesn’t add up: the same again begins anew, and the stronger counts', () => {
    const ails = new Ails(), venom = (strong: number, lasts: number) => [{ id: 'venom' as const, strong, lasts }];
    ails.take(venom(1, 3), 10);
    ails.pass(2);
    ails.take(venom(0.5, 3), 10);
    expect(ails.all).toEqual([{ id: 'venom', strong: 10, left: 3, lasts: 3 }]);
    ails.take(venom(1, 1), 10);
    expect(ails.all[0].left).toBe(3);
    ails.clear();
    expect(ails.of('venom')).toBe(0);
  });

  it('takes her breath at once, and that isn’t kept', () => {
    const ails = new Ails();
    expect(ails.take([{ id: 'winded', strong: 0.2, lasts: 0 }], 10)).toBeCloseTo(0.2);
    expect(ails.take([{ id: 'winded', strong: 0.7, lasts: 0 }, { id: 'winded', strong: 0.7, lasts: 0 }], 10)).toBe(1);
    expect(ails.all).toEqual([]);
  });
});

describe('a blow', () => {
  it('comes to so many times the bite of that very one, for every attack there is', () => {
    for (const species of HUNTER_KEYS) for (const [attack, { times, effects }] of Object.entries(MINDS[species].attacks)) {
      const who = being(`i:${species}:9.-4.1`), hit = hitOf(who, attack)!;
      expect(isAttack(attack) && hasAttack(species, attack)).toBe(true);
      expect(hit.points).toBeCloseTo(times * statsOf(who).bite!, 6);
      expect(hit.effects).toEqual(effects);
      expect(effectsOf(who.name, attack)).toEqual(effects);
    }
    expect([hitOf(being(WORM), 'bite'), hitOf(being(BEETLE), 'bite'), hitOf(being(SPIDER), 'toss')]).toEqual([null, null, null]);
    expect([isAttack('kick'), isAttack(3), effectsOf('i:earthworm:9.-4.1', 'bite'), effectsOf('nobody', 'bite')]).toEqual([false, false, [], []]);
  });

  it('back at it goes by the place: a leg feels little, its weak spot more, and at a worm it is all the same', () => {
    for (const species of HUNTER_KEYS) {
      const { zones } = HUNTERS[species], places = Array.from({ length: PLACES_ON[species] - 2 }, (_, i) => i + 1);
      expect(PLACES[species]).toBe(PLACES_ON[species]);
      for (const place of places) expect(feltAt(species, place, 12)).toBeCloseTo(12 * zones[zoneOf(species, place)], 9);
      expect(Math.max(...places.map((p) => feltAt(species, p, 12)))).toBeCloseTo(12 * zones.weak, 9);
      expect(zones.weak).toBeGreaterThan(zones.legs);
    }
    for (let place = 0; place < PLACES.earthworm; place += 1) expect(feltAt('earthworm', place, 12)).toBe(12);
  });

  it('is told in words that can be checked', () => {
    const struck = { ask: 'struck', by: SPIDER, whom: 'a1', attack: 'bite' };
    expect(readAsk(struck)).toEqual(struck);
    for (const whom of ['g:a1:2', 'c:n:0:1', BEETLE]) expect(readAsk({ ...struck, whom })).toMatchObject({ whom });
    const preyed = { ask: 'preyed', by: SPIDER, prey: BEETLE, generation: 2 };
    expect(readAsk(preyed)).toEqual(preyed);
    expect(readAsk({ ...preyed, generation: undefined })).toMatchObject({ generation: 0 });
    for (const wrong of [{ by: 'a1' }, { prey: 'a1' }, { prey: SPIDER }, { generation: -1 }, { generation: 0.5 }]) expect(readAsk({ ...preyed, ...wrong })).toBeNull();
    for (const wrong of [{ by: 'a2' }, { by: 7 }, { whom: SPIDER }, { whom: 'i:nobody' }, { whom: 'n:0' }, { attack: 'kick' }, { attack: undefined }]) expect(readAsk({ ...struck, ...wrong })).toBeNull();
    const heard = { what: 'struck', who: 'a1', by: SPIDER, attack: 'bite', points: 12.5, bite: 3 };
    expect(readHappened(heard)).toEqual(heard);
    expect(readHappened({ ...heard, points: 'many' })).toBeNull();
    expect([readHappened({ what: 'died', who: 'a1', at: 'x' }), readHappened({ what: 'died', who: 'a1', at: 'x', by: SPIDER })]).toEqual([{ what: 'died', who: 'a1', at: 'x' }, { what: 'died', who: 'a1', at: 'x', by: SPIDER }]);
  });
});

describe('what there is to get for one', () => {
  it('is there for each that can be fought, and for no other', () => {
    for (const key of CREATURE_KEYS) {
      const { xp, meat, ready } = CREATURES[key], fought = canBeFought(key);
      expect([key, ready, xp !== null, meat !== undefined]).toEqual([key, true, fought, fought]);
      expect(mostIn(`i:${key}:1.2.0`, 1) > 0).toBe(fought);
    }
    expect([meatNameOf(SPIDER), meatNameOf(BEETLE), meatNameOf(WORM), meatNameOf('i:aphid:1.2.0')]).toEqual(['Spider meat', 'Beetle meat', 'Worm meat', 'Meat']);
    for (const key of ['wolf-spider', 'cane-spider', 'ant-mimic']) expect(meatNameOf(`i:${key}:1.2.0`)).toBe('Spider meat');
  });
});

describe('those who go with her', () => {
  it('go for whatever attacks her, but for those who keep out of every fight', () => {
    expect((['passive', 'defensive', 'assist', 'aggressive'] as const).map((mode) => joins(mode, 'attacked'))).toEqual([false, true, true, true]);
    // What SHE has begun is not what the defensive ones are for.
    expect(joins('defensive', 'hers')).toBe(false);
  });
});

/** One phone's world, spoken to directly. */
class One {
  readonly heard: HostMessage[] = [];
  readonly host: Host;
  private readonly link: ReturnType<Host['connect']>;
  constructor(saved?: RoomSave, public t = 0, alone = true) {
    this.host = new Host(t, { alone, bornAs: 1, ...(saved === undefined ? {} : { saved }) });
    this.link = this.host.connect({ send: (m) => { const read = m instanceof Uint8Array ? null : readHostMessage(JSON.parse(JSON.stringify(m))); if (read !== null) this.heard.push(read); }, close: () => {} }, t);
    this.host.receive(this.link, { kind: 'hello', protocol: PROTOCOL, player: 'p-anna', name: 'Anna', ant: 'worker', settings: OUTSIDE, again: false } as never, (this.t += 100));
    this.host.receive(this.link, { kind: 'try', what: { growth: 1 } } as never, (this.t += 100));
    // As if her phone had said where she stands: this is about blows and not about steps.
    Object.assign(this.member, { placed: true, hasPlace: true });
  }
  ask(ask: unknown): this {
    this.host.receive(this.link, { kind: 'ask', ask } as never, (this.t += 20));
    return this;
  }
  /** Her phone stays in touch meanwhile. */
  pass(seconds: number): this {
    for (let t = 0; t < seconds; t += 0.1) {
      this.host.receive(this.link, { kind: 'rest', on: false } as never, this.t);
      this.host.step((this.t += 100));
    }
    return this;
  }
  struck(by = SPIDER, attack: AttackId | string = 'bite', whom = this.me): this { return this.ask({ ask: 'struck', by, whom, attack }); }
  get me(): string { return (this.host as unknown as { seats: ({ id: string } | null)[] }).seats.find((m) => m !== null)!.id; }
  get member(): { life: Pick<Life, 'health' | 'xp' | 'level' | 'growth' | 'speciesId' | 'points'>; ails: Ails; foughtAt: number; placed: boolean; pose: { x: number; height: number; z: number } } { return (this.host as unknown as { seats: (never | null)[] }).seats.find((m) => m !== null)!; }
  get wild(): Wilds { return (this.host as unknown as { wild: Wilds }).wild; }
  points(): number { return this.member.life.health * mostOf(this.member.life as never, 'health'); }
  told<W extends Happened['what']>(what: W): (Happened & { readonly what: W })[] { return this.heard.flatMap((m) => (m.kind === 'happened' && m.happened.what === what ? [m.happened as Happened & { readonly what: W }] : [])); }
}

describe('the host', () => {
  it('takes a blow off her health, by how strong that very one is, and says so', () => {
    const w = new One(), most = w.points(), hit = hitOf(being(SPIDER), 'bite')!;
    expect(w.member.placed && most > 400).toBe(true);
    w.struck();
    expect(most - w.points()).toBeCloseTo(hit.points, 3);
    expect(w.told('struck')).toEqual([{ what: 'struck', who: w.me, by: SPIDER, attack: 'bite', points: hit.points, bite: hit.bite }]);
    // And then the venom, second by second.
    const after = w.points(), venom = hit.effects.find((e) => e.id === 'venom')!;
    w.pass(venom.lasts + 1);
    // She mends a little meanwhile.
    const heals = w.points() - (after - venom.strong * hit.bite * venom.lasts);
    expect(heals).toBeGreaterThanOrEqual(0);
    expect(heals).toBeLessThan(0.4 * venom.strong * hit.bite * venom.lasts);
    expect(w.member.ails.all).toEqual([]);
  });

  it('believes no blow that can’t have been', () => {
    const w = new One(), had = w.points();
    w.struck(WORM).struck(SPIDER, 'toss').struck(BEETLE, 'bite').struck(SPIDER, 'bite', 'a7').struck(SPIDER, 'bite', 'c:n:0:1').struck(SPIDER, 'bite', 'g:a7:1');
    // One that lies dead strikes nobody.
    w.wild.falls(BEETLE, w.host.worldMs(w.t), S);
    w.struck(BEETLE, 'toss');
    expect([w.points(), w.told('struck')]).toEqual([had, []]);
    // In a room the phones don't walk the animals, and nobody believes one of them.
    const room = new One(undefined, 0, false), whole = room.points();
    room.struck();
    expect(room.points()).toBe(whole);
  });

  it('takes a blow between two animals off the one that was struck, and off nobody else', () => {
    const w = new One(), had = w.points(), most = statsOf(being(BEETLE)).health!, hit = hitOf(being(SPIDER), 'bite')!;
    w.struck(SPIDER, 'bite', BEETLE);
    const left = w.wild.leftOf(BEETLE, w.host.worldMs(w.t));
    expect(Math.abs((1 - left) * most - hit.points * HUNTERS['stag-beetle'].zones.middle)).toBeLessThan(most / 1e3);
    expect([w.points(), w.told('struck'), w.member.foughtAt]).toEqual([had, [], -Infinity]);
    // A worm has nothing a blow could come to.
    w.struck(SPIDER, 'bite', WORM);
    expect(w.wild.leftOf(WORM, w.host.worldMs(w.t))).toBe(1);
  });

  it('has a seat empty when another animal has brought down whoever sat there, and nobody learns anything from it', () => {
    const w = new One(), FLY = 'i:housefly:9.-4.1', isIn = (name: string): boolean => w.wild.isIn(name, w.host.worldMs(w.t)), xp = w.member.life.xp;
    // Not by a worm, not by one that isn't there, and not somebody who sat there once.
    w.ask({ ask: 'preyed', by: WORM, prey: FLY }).ask({ ask: 'preyed', by: SPIDER, prey: FLY, generation: 3 });
    expect(isIn(FLY)).toBe(true);
    w.ask({ ask: 'preyed', by: SPIDER, prey: FLY }).ask({ ask: 'preyed', by: BEETLE, prey: SPIDER, generation: 0 }).ask({ ask: 'preyed', by: SPIDER, prey: BEETLE });
    expect([FLY, SPIDER, BEETLE].map(isIn)).toEqual([false, false, true]);
    expect([w.told('felled'), w.member.life.xp]).toEqual([[], xp]);
    // After its time somebody new sits there.
    expect(w.wild.generationOf(FLY)).toBe(0);
    w.t += CREATURES.housefly.wait * 60_000;
    w.pass(3);
    expect([isIn(FLY), w.wild.generationOf(FLY)]).toEqual([true, 1]);
    const room = new One(undefined, 0, false);
    room.ask({ ask: 'preyed', by: SPIDER, prey: FLY });
    expect(room.wild.isIn(FLY, room.host.worldMs(room.t))).toBe(true);
  });

  it('counts it as a fight: there is no getting out of it by travelling, and it keeps her from nothing for ever', () => {
    const w = new One();
    expect(w.member.foughtAt).toBe(-Infinity);
    w.struck();
    expect(w.t - w.member.foughtAt).toBeLessThan(200);
  });

  it('says what has brought her down, once, and she wakes with nothing of it left', () => {
    const w = new One();
    w.member.life.xp = 50;
    for (let i = 0; i < 9 && w.member.life.health > 0; i += 1) w.struck();
    expect(w.member.life.health).toBe(0);
    w.pass(0.5);
    expect(w.told('died')).toEqual([{ what: 'died', who: w.me, at: expect.any(String), by: SPIDER }]);
    // Another blow does the dead no harm.
    const struck = w.told('struck').length;
    w.struck();
    expect(w.told('struck')).toHaveLength(struck);
    expect(w.member.ails.all).toEqual([]);
    expect(w.member.life.xp).toBeCloseTo(45);
    w.pass(12);
    expect(w.told('woke')).toHaveLength(1);
    expect(w.member.life.health).toBeGreaterThan(0);
  });

  it('says so too when venom was the last of it, and never that it was an animal when she starved', () => {
    const w = new One();
    w.struck();
    w.member.life.health = 1e-4;
    w.pass(0.5);
    expect(w.told('died')).toMatchObject([{ by: SPIDER }]);
    const hungry = new One();
    hungry.struck();
    hungry.pass(5);
    Object.assign(hungry.member.life, { health: 1e-5, food: 0, water: 0 });
    hungry.pass(0.5);
    expect(hungry.told('died')).toHaveLength(1);
    expect(hungry.told('died')[0].by).toBeUndefined();
  });

  it('reckons a bite at one by the place it was at, and pays for one that was brought down, whoever of them it is', () => {
    for (const key of HUNTER_KEYS) {
      const one = `i:${key}:9.-4.1`, w = new One(), who = being(one), leg = Array.from({ length: PLACES_ON[key] - 2 }, (_, i) => i + 1).find((p) => zoneOf(key, p) === 'legs')!;
      const { pose } = w.member, spot = [pose.x / STEPS_PER_CM, pose.height / STEPS_PER_CM, pose.z / STEPS_PER_CM];
      w.ask({ ask: 'ability', id: 'bite', does: 'does', target: { on: one, place: leg, at: spot }, stamina: 1 });
      // Her own bite, that of her species: what is left of an animal is kept to the ten thousandth.
      const most = statsOf(who).health!, left = w.wild.leftOf(one, w.host.worldMs(w.t)), { growth, speciesId, points } = w.member.life;
      expect(Math.abs((1 - left) * most - feltAt(key, leg, biteOf({ kind: 'worker', growth, speciesId, points }))), key).toBeLessThan(most / 1e4);
      w.ask({ ask: 'fell', prey: one, generation: 0 });
      expect(w.told('felled'), key).toMatchObject([{ prey: one, xp: Math.round(xpOf(who)), why: 'own' }]);
      expect(w.wild.isIn(one, w.host.worldMs(w.t)), key).toBe(false);
    }
  });

  it('takes a bite of each of the spiders off her, and leaves what it leaves', () => {
    for (const [key, left] of [['jumping-spider', ['venom', 'slowed']], ['wolf-spider', ['bleeding']], ['cane-spider', ['venom', 'slowed']], ['ant-mimic', ['venom']]] as const) {
      const one = `i:${key}:9.-4.1`, w = new One(), most = w.points(), hit = hitOf(being(one), 'bite')!;
      w.struck(one);
      expect(most - w.points(), key).toBeCloseTo(Math.min(most, hit.points), 3);
      if (w.points() > 0) expect(w.member.ails.all.map(({ id }) => id).sort(), key).toEqual([...left].sort());
    }
  });
});
