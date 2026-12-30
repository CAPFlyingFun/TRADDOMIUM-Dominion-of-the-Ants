/** The host's part of winning animals over: what can be given to whom and when, what it costs her, when one is hers and what it is from then on, how time goes by for it, what it is told; and all of that over the wire and over a save. */
import { describe, expect, it } from 'vitest';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { cropSpace, inCrop } from '../../src/game/life/crop';
import type { Ask } from '../../src/game/life/happenings';
import { grownLife, type Life } from '../../src/game/life/life';
import { countOf } from '../../src/game/life/points';
import { gainedBy, spareOf, type Recruited } from '../../src/game/life/recruited';
import { mostOf } from '../../src/game/life/stats';
import { Host, type RoomSave } from '../../src/game/net/Host';
import { fromPieces, toPieces } from '../../src/game/net/keeping';
import { MAX_TEXT, PROTOCOL, readHostMessage, type HostMessage } from '../../src/game/net/protocol';
import { Commander } from '../../src/game/orders/Commander';
import type { Command } from '../../src/game/orders/contract';
import { DEFAULT_SETTINGS, type WorldSettings } from '../../src/game/settings';
import { bonusFor } from '../../src/game/tame/bonus';
import { DROP, STROKE, type Gift, type OwnReport, type Trusting } from '../../src/game/tame/contract';
import { Hers } from '../../src/game/tame/Hers';
import { along, fightsAlong, statsOfOwn } from '../../src/game/tame/own';
import { Tamer, type Held, type Owner } from '../../src/game/tame/Tamer';
import { MEAL, needOf, OWN, tamingOf } from '../../src/game/tame/trust';
import { beingOf } from '../../src/game/wild/being';
import { statsOf } from '../../src/game/wild/numbers';
import { CREATURES } from '../../src/game/wild/species';
import { Wilds } from '../../src/game/wild/Wilds';
import { habitsFor } from '../../src/game/wildlife/habits';
import { OUTSIDE, Room } from './netRig';

const MINUTE = 60_000, FLY = 'i:housefly:12.-7.3', APHID = 'i:aphid:12.-7.3', BEETLE = 'i:stag-beetle:12.-7.3', SPIDER = 'i:jumping-spider:12.-7.3', WORM = 'i:earthworm:12.-7.3', MEAT = 'm:7';

/** The keeper of all that alone, two players, and whatever they have in their jaws. */
class Yard {
  readonly wild = new Wilds();
  readonly anna: Owner = { id: 'a1', player: 'p-anna01', life: grownLife('a1', 'worker') };
  readonly ben: Owner = { id: 'a2', player: 'p-ben001', life: grownLife('a2', 'soldier') };
  readonly jaws = new Map<string, readonly [string, Held]>();
  readonly trusts: Trusting[] = [];
  readonly hers: { readonly player: string; readonly all: readonly Recruited[]; readonly gone: readonly string[] }[] = [];
  readonly words: string[] = [];
  readonly won: string[] = [];
  settings: WorldSettings = DEFAULT_SETTINGS;
  most = 100;
  ms = 5 * MINUTE;
  readonly tamer = new Tamer({
    wild: this.wild, settings: () => this.settings, most: () => this.most, holds: ({ player }, name) => { const has = this.jaws.get(player); return has?.[0] === name ? has[1] : null; }, eaten: ({ player }) => void this.jaws.delete(player),
    leaves: (name, worldMs) => void this.wild.falls(name, worldMs, this.settings), trusts: (_, all) => void this.trusts.push(...all), hers: (player, all, gone) => void this.hers.push({ player, all, gone }), won: ({ id }, one, it) => void this.won.push(`${id} ${it.name} ${one.id}`), no: (_, words) => void this.words.push(words),
  });
  feeds(who: string, gives: Gift = DROP, { well = true, her = this.anna, generation = 0 } = {}): boolean {
    return this.tamer.feeds(her, { who, generation, gives, well }, this.ms);
  }
  drinks(points = 400, { life } = this.anna): this {
    life.crop.length = 0;
    if (points > 0) life.crop.push({ kind: 'honeydew', amount: points });
    return this;
  }
  /** Until it is hers. How many meals that took. */
  wins(who: string, gives: Gift = DROP): number {
    for (let n = 1; n < 60; n += 1) {
      if (gives === DROP) this.drinks();
      this.feeds(who, gives);
      this.ms += 60_000;
      if (this.won.at(-1)?.includes(who) === true) return n;
    }
    throw new Error(`${who} never trusted her`);
  }
  get last(): Trusting { return this.trusts.at(-1)!; }
}

describe('a meal, as the host sees it', () => {
  it('is taken out of what she has, and it trusts her more. For the next one it has to be left in peace for a while', () => {
    const y = new Yard().drinks(50);
    expect(y.feeds(FLY)).toBe(true);
    expect([inCrop(y.anna.life), y.last]).toEqual([50 - MEAL.drop, { name: FLY, generation: 0, by: 'p-anna01', trust: 80, meals: 1, well: 1, at: y.ms }]);
    // Too soon: nothing is taken, and her phone hears how it is.
    y.ms += 20_000;
    expect([y.feeds(FLY), inCrop(y.anna.life), y.trusts.length, y.last.meals]).toEqual([false, 30, 2, 1]);
    y.ms += (tamingOf('housefly').every - 20) * 1000;
    expect([y.feeds(FLY), inCrop(y.anna.life), y.last.trust]).toEqual([true, 10, 160]);
    // Of what is left there is no drop any more.
    y.ms += MINUTE;
    expect([y.feeds(FLY), inCrop(y.anna.life), y.last.meals]).toEqual([false, 10, 2]);
  });

  it('of what is in her jaws is all of it, and what it doesn’t eat it doesn’t take', () => {
    const y = new Yard();
    y.jaws.set('p-anna01', [MEAT, { of: 'earthworm', holds: 90 }]);
    expect([y.feeds(BEETLE, MEAT), y.feeds(APHID, MEAT), y.feeds(FLY, 'm:8'), y.jaws.size]).toEqual([false, false, false, 1]);
    expect([y.feeds(FLY, MEAT), y.last.trust, y.jaws.size]).toEqual([true, 200, 0]);
    y.jaws.set('p-anna01', ['1.2999.-1066.17', { holds: 0 }]);
    expect([y.feeds(BEETLE, '1.2999.-1066.17'), y.last.trust]).toEqual([true, 90]);
    // Nobody strokes a beetle, or feeds an aphid.
    y.drinks();
    expect([y.feeds(BEETLE, STROKE), y.feeds(APHID, DROP), y.feeds(APHID, STROKE), y.last.trust]).toEqual([false, false, true, 100]);
  });

  it('that goes wrong costs one meal’s trust and nothing out of her crop', () => {
    const y = new Yard().drinks(400);
    for (let i = 0; i < 3; i += 1) { y.feeds(FLY); y.ms += MINUTE; }
    const had = inCrop(y.anna.life);
    expect([y.feeds(FLY, DROP, { well: false }), inCrop(y.anna.life), y.last]).toEqual([true, had, expect.objectContaining({ trust: 140, meals: 4, well: 3 })]);
  });

  it('is nothing for one that isn’t there, that nobody can win over, or for somebody else in its seat, and nothing from the dead', () => {
    const y = new Yard().drinks();
    expect([y.feeds(WORM), y.feeds('i:wolf-spider:1.1.1'), y.feeds(FLY, DROP, { generation: 1 }), y.feeds('i:mantis:1.1.1'), y.feeds('n:0')]).toEqual([false, false, false, false, false]);
    y.wild.falls(FLY, y.ms, y.settings);
    expect(y.feeds(FLY)).toBe(false);
    y.anna.life.health = 0;
    expect([y.feeds(BEETLE), y.trusts]).toEqual([false, []]);
  });

  it('counts for whoever gave it, and for nobody else', () => {
    const y = new Yard().drinks();
    y.drinks(400, y.ben);
    y.feeds(BEETLE);
    y.feeds(BEETLE, DROP, { her: y.ben });
    expect(y.trusts.map(({ by, trust }) => [by, trust])).toEqual([['p-anna01', 100], ['p-ben001', 100]]);
  });

  it('after a bite of hers it takes nothing for two minutes, and has lost a meal’s trust. Bite after bite is told now and then', () => {
    const y = new Yard().drinks();
    y.feeds(BEETLE);
    y.ms += MINUTE;
    y.feeds(BEETLE);
    y.ms += MINUTE;
    for (let i = 0; i < 20; i += 1) y.tamer.bitten(BEETLE, 0, 'p-anna01', y.ms += 600);
    expect(y.last).toMatchObject({ trust: 100, meals: 3, well: 2 });
    expect(y.trusts.length).toBeLessThan(8);
    y.ms += 100_000;
    expect(y.feeds(BEETLE)).toBe(false);
    y.ms += 25_000;
    expect([y.feeds(BEETLE), y.last.trust]).toEqual([true, 200]);
    // Dead, it trusts nobody.
    y.tamer.over(BEETLE, y.ms);
    expect([y.last, y.tamer.book.list(y.ms)]).toEqual([{ name: BEETLE, generation: 0, by: 'p-anna01', trust: 0, meals: 0, well: 0, at: y.ms }, []]);
  });
});

describe('it is hers', () => {
  it('as soon as there is trust enough: a number, a name, what it was and points on top, and its seat is free', () => {
    const y = new Yard(), it = beingOf(WORLD_SEED, BEETLE, 0, DEFAULT_SETTINGS)!, meals = y.wins(BEETLE);
    expect(meals).toBe(Math.ceil(needOf('stag-beetle', it.level) / 100));
    expect(y.won).toEqual([`a1 ${BEETLE} o:1`]);
    const [one] = y.tamer.of('p-anna01');
    expect(one).toMatchObject({ id: 'o:1', owner: 'p-anna01', species: 'stag-beetle', born: { seat: BEETLE, generation: 0 }, home: y.anna.life.home, steered: 'itself', told: { duty: 'follow', by: 'a1' }, life: { health: 1, food: 1, xp: 0 } });
    expect([one.points.wild, spareOf(one), one.points.earned, one.life.level]).toEqual([it.wild, bonusFor(it.level, 1), {}, it.level + bonusFor(it.level, 1)]);
    // As strong as it was, until its points are spent.
    expect([one.points.bonus, gainedBy(one), statsOfOwn(one)!.bite, statsOfOwn(one)!.stamina]).toEqual([{}, 0, statsOf(it).bite, statsOf(it).stamina]);
    expect(statsOfOwn(one)!.health).toBeCloseTo(statsOf(it).health!, 0);
    expect(one.name).toMatch(/^[A-Z][a-z]+$/);
    // Nobody sits there now, and nobody is winning it over any more.
    expect([y.wild.isIn(BEETLE, y.ms), y.tamer.book.among(BEETLE), y.last.meals]).toEqual([false, [], 0]);
    expect(y.hers.at(-1)).toEqual({ player: 'p-anna01', all: [expect.objectContaining({ id: 'o:1' })], gone: [] });
    // Somebody new comes there after the usual time.
    y.wild.renew(y.ms + (CREATURES['stag-beetle'].wait + 1) * MINUTE, () => false);
    expect([y.wild.generationOf(BEETLE), y.wild.isIn(BEETLE, y.ms + 99 * MINUTE)]).toEqual([1, true]);
  });

  it('with fewer points on top when some meals went wrong', () => {
    const y = new Yard();
    for (let i = 0; i < 4; i += 1) { y.drinks().feeds(BEETLE, DROP, { well: false }); y.ms += MINUTE; }
    const more = y.wins(BEETLE), [one] = y.tamer.of('p-anna01'), level = 1 + countOf(one.points.wild);
    expect(spareOf(one)).toBe(bonusFor(level, more / (more + 4)));
  });

  it('comes along if there is room, and an aphid stays where it is. More than she may own she can’t win', () => {
    const y = new Yard();
    y.settings = { ...DEFAULT_SETTINGS, companions: 1 };
    y.most = 3;
    y.wins(FLY);
    y.wins(BEETLE);
    y.wins(APHID, STROKE);
    const hers = y.tamer.of('p-anna01');
    expect(hers.map(({ id, told }) => [id, told?.duty])).toEqual([['o:1', 'follow'], ['o:2', 'stay'], ['o:3', 'stay']]);
    y.ms += MINUTE;
    expect([y.drinks().feeds(SPIDER), y.words, inCrop(y.anna.life)]).toEqual([false, ['You have as many animals as you can look after: 3'], 400]);
    // Who fights beside her: only one that comes along and can.
    hers[1].told = { ...hers[1].told!, duty: 'follow', no: 1 };
    expect([along(hers).map(({ id }) => id), fightsAlong(hers, 'o:2', 1), fightsAlong(hers, 'o:1', 5), fightsAlong(hers, 'o:2', 0)]).toEqual([['o:1', 'o:2'], true, false, false]);
  });
});

describe('one of hers', () => {
  const own = (who = FLY, gives: Gift = DROP): { readonly y: Yard; readonly one: Recruited } => {
    const y = new Yard();
    y.wins(who, gives);
    return { y, one: y.tamer.of('p-anna01')[0] };
  };

  it('gets hungry like any of its kind, and is fed by her. Starving it doesn’t mend, and doesn’t die of it either', () => {
    const { y, one } = own(), { lasts } = habitsFor('housefly')!.hunger, pass = (minutes: number): void => { for (let i = 0; i < minutes; i += 1) y.tamer.pass(y.anna, 60, y.ms += MINUTE); };
    one.life.health = 0.5;
    pass(lasts / 2);
    expect(one.life.food).toBeCloseTo(0.5, 2);
    expect(one.life.health).toBe(1);
    pass(lasts);
    one.life.health = 0.5;
    pass(10);
    expect([one.life.food, one.life.health]).toEqual([0, 0.5]);
    // A drop does it good, by how gladly it eats that. It takes one at any time.
    y.drinks(100);
    expect([y.feeds('o:1'), y.feeds('o:1')]).toEqual([true, true]);
    expect(one.life.food).toBeCloseTo(2 * OWN.fills * 0.8, 6);
    expect(inCrop(y.anna.life)).toBe(60);
    expect([y.feeds('o:1', STROKE), y.feeds('o:9'), y.feeds('o:1', DROP, { her: y.ben })]).toEqual([false, false, false]);
    // What it has found for itself her phone says, and where it is.
    y.tamer.walked(y.anna, [{ id: 'o:1', at: { x: 5, y: 6, z: 7 }, doing: 'eats', stamina: 0.4, ate: 0.2 }, { id: 'o:9', at: { x: 0, y: 0, z: 0 }, doing: 'rests', stamina: 1 }]);
    expect([one.life.food > 0.75, one.at, one.life.stamina]).toEqual([true, { x: 5, y: 6, z: 7 }, 0.4]);
  });

  it('an aphid gives her a mouthful of honeydew, every ten minutes', () => {
    const { y } = own(APHID, STROKE), { life } = y.anna;
    life.food = 0.5;
    life.crop.length = 0;
    expect([y.feeds('o:1', STROKE), y.feeds('o:1', STROKE)]).toEqual([true, false]);
    expect(life.food).toBeCloseTo(0.7, 6);
    y.ms += OWN.honeydew * MINUTE;
    life.food = 1;
    expect(y.feeds('o:1', STROKE)).toBe(true);
    expect(inCrop(life)).toBeCloseTo(0.2 * mostOf(life, 'food'), 6);
    // With no room left anywhere she hears why nothing comes of it, and the aphid keeps what it has.
    y.ms += OWN.honeydew * MINUTE;
    y.drinks(cropSpace(life));
    expect([y.feeds('o:1', STROKE), y.words.at(-1)]).toEqual([false, 'You’re full, and so is your reserve']);
    y.drinks(0);
    expect(y.feeds('o:1', STROKE)).toBe(true);
  });

  it('is never lost: without any health it lies there, and after five minutes it is back in the nest', () => {
    const { y, one } = own(BEETLE), most = statsOfOwn(one)!.health!;
    y.tamer.walked(y.anna, [{ id: 'o:1', at: { x: 5, y: 6, z: 7 }, doing: 'fights', stamina: 1 }]);
    expect([y.tamer.struck('o:1', most * 0.4, y.ms), y.tamer.struck('o:9', 5, y.ms)]).toEqual([false, null]);
    expect(one.life.health).toBeCloseTo(0.6, 6);
    expect(y.tamer.struck('o:1', most, y.ms)).toBe(true);
    expect([one.life.health, one.until, y.tamer.fighter('o:1', 'p-anna01'), y.tamer.hearers(y.anna), y.drinks().feeds('o:1')]).toEqual([0, y.ms + OWN.back * MINUTE, null, [], false]);
    expect(y.tamer.pass(y.anna, 60, y.ms + MINUTE)).toBe(false);
    expect([y.tamer.pass(y.anna, 60, y.ms += OWN.back * MINUTE), one.until, one.at, one.life.health, one.told?.duty]).toEqual([true, undefined, undefined, OWN.begins, 'free']);
  });

  it('listens to her alone, does what it can, and no more of them come along than the world lets', () => {
    const y = new Yard();
    y.settings = { ...DEFAULT_SETTINGS, companions: 2 };
    for (const [who, gives] of [[FLY, DROP], [BEETLE, DROP], [APHID, STROKE], [SPIDER, DROP]] as const) y.wins(who, gives);
    const hers = y.tamer.of('p-anna01'), at = { x: 0, y: 0, z: 0 }, commander = new Commander(), say = (command: Partial<Command>, her = y.anna) => commander.give(her.id, at, { who: 'creatures', far: 'normal', ...command }, y.tamer.hearers(her), 0).obeyed;
    // Until her phone has said where they are nobody knows whether they hear her.
    expect(say({ order: 'stay' }).no).toBe('You have no creatures of your own yet');
    y.tamer.walked(y.anna, hers.map(({ id }) => ({ id, at, doing: 'follows' as const, stamina: 1 })));
    expect(say({ order: 'stay' })).toMatchObject({ creatures: 4, no: '' });
    expect(along(hers)).toEqual([]);
    // Two of the three that can walk.
    expect(say({ order: 'follow' })).toMatchObject({ creatures: 2, no: '' });
    expect(along(hers).map(({ id }) => id)).toEqual(['o:1', 'o:2']);
    expect(say({ who: 'one', one: 'o:4', order: 'follow' }).no).toBe('No more than 2 can come along');
    expect(say({ who: 'one', one: 'o:3', order: 'follow' }).no).toBe(`${hers[2].name} hardly walks at all. Carry it`);
    expect(say({ who: 'one', one: 'o:1', order: 'mine' }).no).toBe(`${hers[0].name} is no fighter`);
    expect(say({ who: 'one', one: 'o:2', order: 'mine' })).toMatchObject({ creatures: 1, one: hers[1].name });
    expect(say({ order: 'gather' }).no).toBe('Only workers carry things home');
    expect(say({ order: 'knockout' }).no).toMatch(/Point at/);
    expect(say({ order: 'stay' }, y.ben).no).toBe('You have no creatures of your own yet');
    // An ant is a she, and an animal is not.
    expect([say({ who: 'one', one: 'o:1', order: 'stay' }, y.ben).no, say({ who: 'one', one: 'g:a9:1', order: 'stay' }).no]).toEqual(['It doesn’t listen to you', 'She doesn’t listen to you']);
    y.tamer.walked(y.anna, [{ id: 'o:1', at: { x: 5000, y: 0, z: 0 }, doing: 'stays', stamina: 1 }]);
    expect(say({ who: 'one', one: 'o:1', order: 'stay' }).no).toBe('It is too far away to hear you');
    expect(hers[1].told).toMatchObject({ duty: 'follow', task: { order: 'mine' } });
  });

  it('is called what she likes, and is let go of for good. Its number is never given again', () => {
    const { y, one } = own();
    expect([y.tamer.names(y.anna, 'o:1', '  Sir Buzzalot ', y.ms), one.name, y.tamer.names(y.anna, 'o:1', ' ', y.ms), y.tamer.names(y.ben, 'o:1', 'Mine', y.ms)]).toEqual([true, 'Sir Buzzalot', false, false]);
    expect([y.tamer.frees(y.ben, 'o:1', y.ms), y.tamer.frees(y.anna, 'o:1', y.ms), y.tamer.of('p-anna01'), y.hers.at(-1)]).toEqual([false, true, [], { player: 'p-anna01', all: [], gone: ['o:1'] }]);
    const saved = JSON.parse(JSON.stringify(y.tamer.save(y.ms))) as Record<string, unknown>;
    expect(saved).toEqual({ won: 1 });
    const next = new Yard();
    next.tamer.open(saved);
    next.wins(BEETLE);
    expect(next.won).toEqual([`a1 ${BEETLE} o:2`]);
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
    this.host.receive(this.link, { kind: 'hello', protocol: PROTOCOL, player: 'p-anna01', name: 'Anna', ant: 'worker', settings: OUTSIDE, again: false } as never, (this.t += 100));
  }
  get life(): Life { return (this.host as unknown as { members: Map<string, { life: Life }> }).members.get('p-anna01')!.life; }
  ask(ask: Ask | Record<string, unknown>): this {
    this.host.receive(this.link, { kind: 'ask', ask } as never, (this.t += 100));
    return this;
  }
  pass(minutes: number): this {
    const until = this.t + minutes * MINUTE;
    while (this.t < until) this.host.step((this.t = Math.min(until, this.t + 6000)));
    return this;
  }
  strokes(times: number): this {
    for (let i = 0; i < times; i += 1) this.ask({ ask: 'feeds', who: APHID, generation: 0, gives: 'stroke', well: true }).pass(0.6);
    return this;
  }
  save(): RoomSave { return JSON.parse(JSON.stringify(this.host.save(this.t))) as RoomSave; }
  /** What her phone knows by now. */
  get trust(): readonly Trusting[] { return this.heard.flatMap((m) => (m.kind === 'trusts' ? m.trusts : [])); }
  get hers(): readonly Recruited[] { return this.heard.flatMap((m) => (m.kind === 'hers' ? m.hers : [])); }
}

describe('over the wire and over a save', () => {
  const level = beingOf(WORLD_SEED, APHID, 0, OUTSIDE)!.level, meals = Math.ceil(needOf('aphid', level) / 100);

  it('an aphid that is stroked often enough is hers, and all of it is still so when the world is opened again', () => {
    const w = new One();
    expect(w.save()).not.toHaveProperty('trusting');
    w.strokes(meals - 1);
    expect(w.trust.at(-1)).toMatchObject({ name: APHID, trust: (meals - 1) * 100, meals: meals - 1 });
    // What a phone hears says of nobody who that is.
    const half = new One(w.save(), 9e9);
    expect(half.trust).toEqual([expect.objectContaining({ name: APHID, trust: (meals - 1) * 100 })]);
    half.strokes(1);
    expect(half.heard.filter((m) => m.kind === 'happened' && m.happened.what === 'won')).toEqual([{ kind: 'happened', happened: { what: 'won', who: 'a1', prey: APHID, generation: 0, own: 'o:1' } }]);
    expect([half.hers.at(-1)?.id, half.trust.at(-1)?.meals]).toEqual(['o:1', 0]);
    const saved = half.save();
    expect(saved).toMatchObject({ won: 1, recruited: [{ id: 'o:1', species: 'aphid' }] });
    expect([saved.trusting, saved.wild]).toEqual([undefined, [expect.objectContaining({ name: APHID, dead: true })]]);
    const again = new One(saved, 9.5e9);
    expect(again.hers).toEqual([expect.objectContaining({ id: 'o:1', name: half.hers.at(-1)!.name, points: half.hers.at(-1)!.points })]);
    // Cut in pieces for a server it stays whole.
    expect(fromPieces(new Map(Object.entries(toPieces(saved, () => true, true))))).toMatchObject({ recruited: saved.recruited, won: 1 });
    again.ask({ ask: 'names', who: 'o:1', name: 'Dewdrop<b>' });
    expect(again.hers.at(-1)?.name).toBe('Dewdropb');
    again.ask({ ask: 'frees', who: 'o:1' });
    expect([again.heard.at(-1), again.save().recruited]).toEqual([{ kind: 'hers', hers: [], gone: ['o:1'] }, undefined]);
  });

  it('a drop out of her crop is gone from there, and her phone hears of it', () => {
    const w = new One();
    w.life.crop.push({ kind: 'honeydew', amount: 25 });
    w.ask({ ask: 'feeds', who: FLY, generation: 0, gives: 'drop', well: true });
    expect(w.heard.flatMap((m) => (m.kind === 'life' ? [m.life.crop] : [])).at(-1)).toEqual([{ kind: 'honeydew', amount: 5 }]);
  });

  it('rubbish comes to nothing, and so does all of it in a room with others, or in a save from before', () => {
    const w = new One(), feeds = { ask: 'feeds', who: APHID, generation: 0, gives: 'stroke', well: true };
    for (const ask of [{ ...feeds, who: 'a1' }, { ...feeds, gives: 'love' }, { ...feeds, gives: undefined }, { ...feeds, generation: -1 }, { ask: 'names', who: 'o:1', name: '  ' }, { ask: 'names', who: APHID, name: 'x' }, { ask: 'frees' }, { ask: 'walked', all: 5 }, { ask: 'walked', all: [null, { id: 'o:1' }, 7] }]) w.ask(ask);
    expect([w.trust, w.hers]).toEqual([[], []]);
    expect(new One(undefined, 0, false).ask(feeds).trust).toEqual([]);
    const { trusting: _, recruited: __, won: ___, ...before } = new One().strokes(2).save() as RoomSave & Record<string, unknown>;
    expect(new One(before as RoomSave, 5e6).trust).toEqual([]);
    for (const bad of [null, 5, 'x', { a: 1 }, [null, 7, { name: APHID }]]) {
      const broken = new One({ ...before, trusting: bad, recruited: bad, won: bad } as unknown as RoomSave, 5e6);
      expect([broken.trust, broken.hers]).toEqual([[], []]);
      expect(broken.strokes(1).trust).toHaveLength(1);
    }
  });

  it('a hundred of them are told in parts that fit', () => {
    const w = new One().strokes(meals), [one] = w.save().recruited!, many = Array.from({ length: 100 }, (_, i) => ({ ...one, id: `o:${i + 1}`, name: 'W'.repeat(24) })), all = new One({ ...w.save(), recruited: many }, 5e6);
    const parts = all.heard.filter((m) => m.kind === 'hers');
    expect([parts.length > 5, parts.flatMap((m) => m.hers).map(({ id }) => id)]).toEqual([true, many.map(({ id }) => id)]);
    for (const m of parts) expect(JSON.stringify(m).length).toBeLessThan(MAX_TEXT);
  });

  it('her phone has the same as the host, and one of hers strikes and is struck by its own strength', async () => {
    const room = new Room({ alone: true, bornAs: 1 }), her = room.phone('p-anna01');
    await room.run(2500);
    const { link } = her, tamer = (room.host as unknown as { tamer: Tamer }).tamer, won: string[] = [];
    link.happenings.on('won', ({ own }) => won.push(own));
    for (let i = 0; i < 40 && won.length === 0; i += 1) {
      const [life] = [...(room.host as unknown as { members: Map<string, { life: Life }> }).members.values()].map((m) => m.life);
      life.crop.splice(0, 9, { kind: 'honeydew', amount: 100 });
      link.ask({ ask: 'feeds', who: BEETLE, generation: 0, gives: DROP, well: true });
      await room.run(400);
      room.t += 60_000;
      room.host.step(room.t);
      await room.run(200);
    }
    expect([won, link.hers.now?.map(({ id, species }) => [id, species]), link.hers.trust.list(link.worldMs())]).toEqual([['o:1'], [['o:1', 'stag-beetle']], []]);
    const health = (): number => tamer.of('p-anna01')[0].life.health;
    link.ask({ ask: 'struck', by: SPIDER, whom: 'o:1', attack: 'bite' });
    await room.run(300);
    expect([health() < 1, health() > 0.5]).toEqual([true, true]);
    expect(link.hers.now![0].life.health).toBeCloseTo(health(), 2);
    // It strikes back, and nobody but a wild one.
    link.ask({ ask: 'struck', by: 'o:1', whom: SPIDER, attack: 'clamp' });
    link.ask({ ask: 'struck', by: 'o:1', whom: 'a1', attack: 'clamp' });
    link.ask({ ask: 'struck', by: 'o:2', whom: SPIDER, attack: 'clamp' });
    await room.run(300);
    const { wild } = room.host as unknown as { wild: Wilds };
    expect([wild.leftOf(SPIDER, link.worldMs()) < 1, link.life.health]).toEqual([true, 1]);
    // Whoever is hers has done that, so it is a while until the spider would take anything from her.
    expect(link.hers.trust.of(SPIDER, 0, link.worldMs())?.bitten).toBeGreaterThan(0);
    // It helps her with a worm, and takes a small one whole.
    link.ask({ ask: 'struck', by: 'o:1', whom: WORM, attack: 'clamp' });
    link.ask({ ask: 'preyed', by: 'o:1', prey: FLY, generation: 0 });
    link.ask({ ask: 'preyed', by: 'o:2', prey: APHID, generation: 0 });
    await room.run(300);
    expect([wild.leftOf(WORM, link.worldMs()) < 1, wild.isIn(FLY, link.worldMs()), wild.isIn(APHID, link.worldMs())]).toEqual([true, false, true]);
    // What it has bitten off counts beside whatever she and her guardians do.
    const { merits } = room.host as unknown as { merits: { books: Map<string, { parts: Map<string, { kind: string; points: number }> }> } };
    expect([...merits.books.get(`${WORM}~0`)!.parts].map(([id, { kind, points }]) => [id, kind, points > 0])).toEqual([['o:1', 'tamed', true]]);
    // What it was told is done when her phone says so.
    const { at: { wx: x, wz: z }, height: y } = her.body!, told = (): unknown => tamer.of('p-anna01')[0].told?.task ?? null;
    link.hers.tell([{ id: 'o:1', at: { x, y, z }, doing: 'follows', stamina: 1 }], true);
    await room.run(300);
    link.order({ who: 'creatures', order: 'regroup', far: 'normal' });
    await room.run(300);
    expect(told()).toMatchObject({ order: 'regroup' });
    link.hers.done('o:1', link.hers.now![0].told!.no);
    await room.run(300);
    expect([told(), link.hers.now![0].told?.duty]).toEqual([null, 'follow']);
    // A wild one that catches it finishes it off: it lies there, and is back home after a while.
    link.ask({ ask: 'preyed', by: SPIDER, prey: 'o:1' });
    await room.run(300);
    expect([health(), link.hers.now![0].life.health, link.hers.now![0].until]).toEqual([0, 0, expect.any(Number)]);
  });

  it('what her phone says of them goes now and then, when there is something new, and what they have eaten in between adds up', () => {
    const sent: OwnReport[][] = [];
    let now = 0;
    const hers = new Hers({ alone: true, now: () => now, send: (m) => { if (!(m instanceof Uint8Array) && m.kind === 'ask' && m.ask.ask === 'walked') sent.push([...m.ask.all]); } }), at = { x: 1.23456, y: 0.5, z: -2 }, one: OwnReport = { id: 'o:1', at, doing: 'follows', stamina: 1 };
    hers.tell([one, { ...one, id: 'o:2' }]);
    expect(sent).toEqual([[{ ...one, at: { ...at, x: 1.23 } }, { ...one, id: 'o:2', at: { ...at, x: 1.23 } }]]);
    for (now = 100; now < 1000; now += 100) hers.tell([{ ...one, ate: 0.01 }, { ...one, id: 'o:2' }]);
    expect(sent).toHaveLength(1);
    now = 1100;
    // Only of the one there is something to say of.
    hers.tell([{ ...one, ate: 0.01 }, { ...one, id: 'o:2' }]);
    expect(sent[1]).toEqual([{ ...one, at: { ...at, x: 1.23 }, ate: 0.1 }]);
    now = 9000;
    hers.tell([one]);
    expect(sent).toHaveLength(2);
    hers.tell([{ ...one, doing: 'fights' }]);
    hers.tell([{ ...one, doing: 'rests' }]);
    hers.tell([{ ...one, doing: 'rests' }], true);
    expect(sent.slice(2).map(([r]) => r.doing)).toEqual(['fights', 'rests']);
    // Many go in parts that fit.
    now = 20_000;
    hers.tell(Array.from({ length: 50 }, (_, i) => ({ id: `o:${100000 + i}`, at: { x: -1234567.891, y: 12345.678, z: -1234567.891 }, doing: 'follows' as const, stamina: 0.123, ate: 0.12345 })));
    expect([sent.length, sent.slice(4).every((all) => JSON.stringify({ kind: 'ask', ask: { ask: 'walked', all } }).length < MAX_TEXT)]).toEqual([7, true]);
  });

  it('as long as the host hasn’t spoken of any, her phone knows of none', () => {
    const hers = new Hers();
    expect([hers.now, hers.of('o:1')]).toEqual([null, null]);
    hers.hears([]);
    expect(hers.now).toEqual([]);
    hers.clear();
    expect(hers.now).toBeNull();
  });
});
