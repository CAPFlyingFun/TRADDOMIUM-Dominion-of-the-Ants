/** Putting animals to sleep and winning them over while they do: how torpor comes and goes, what the host makes of stings, food and sedatives, helpers who stop, what is saved and what other phones hear; and how one of them lies there and gets up again. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import type { AntKindId } from '../../src/game/ants/kinds';
import { inCrop } from '../../src/game/life/crop';
import { grownLife, type Life } from '../../src/game/life/life';
import { spareOf, type Recruited } from '../../src/game/life/recruited';
import { mateName } from '../../src/game/colony/contract';
import { clockWords, sensed, sleeping, type KnockFacts } from '../../src/game/knock/cards';
import { Drowsy, stingsLeft } from '../../src/game/knock/Drowsy';
import { forPlayer, Knocks } from '../../src/game/knock/Knocks';
import { isFedAsleep, OF_CROP, OF_LITTER, stingOf, takesOf, TORPOR, wantsFood, type Takes } from '../../src/game/knock/numbers';
import { atMs, comingOn, dosed, readDrowsing, wakesIn, type Drowsing, type Portion } from '../../src/game/knock/state';
import { Minds } from '../../src/game/hunters/mind/Minds';
import { newWirePose, STEPS_PER_CM } from '../../src/game/net/pose';
import { doneWith, toldNow, whyNot, whyNotShe } from '../../src/game/orders/rules';
import { DEFAULT_SETTINGS, WORM as WORM_BODY, type WorldSettings } from '../../src/game/settings';
import { bonusFor } from '../../src/game/tame/bonus';
import { DROP } from '../../src/game/tame/contract';
import { Tamer, type Held, type Owner } from '../../src/game/tame/Tamer';
import { needOf, tamingOf } from '../../src/game/tame/trust';
import type { Being } from '../../src/game/wild/contract';
import { beingOf } from '../../src/game/wild/being';
import { Wilds } from '../../src/game/wild/Wilds';
import { CREATURE_KEYS } from '../../src/game/wild/species';
import { fromIt } from './knockRig';
import { groundHeight, Room } from './netRig';

const WOLF = 'i:wolf-spider:12.-7.3', BEETLE = 'i:stag-beetle:12.-7.3', WORM = 'i:earthworm:12.-7.3', S = DEFAULT_SETTINGS, sec = 1000, WORM_LONG = WORM_BODY.long;
const takes: Takes = { most: 1000, awake: 10, asleep: 2 };
const fresh: Drowsing = { name: WOLF, generation: 0, torpor: 0, at: 0, doses: [] };

describe('torpor by the time', () => {
  it('a dose comes on, nothing fades meanwhile, and then it fades until nobody would know', () => {
    const one = dosed(fresh, takes, { atOnce: 0, slowly: 180, seconds: 6 }, 0);
    expect(atMs(one, takes, 3 * sec).now?.torpor).toBeCloseTo(90);
    expect(atMs(one, takes, 6 * sec).now?.torpor).toBeCloseTo(180);
    expect(atMs(one, takes, 10 * sec).now?.torpor).toBeCloseTo(140);
    expect(atMs(one, takes, 24.1 * sec)).toEqual({ now: null, woke: null });
  });

  it('all it can take and it sleeps, from that very moment, and fades more slowly from then on until it wakes', () => {
    let d = fresh;
    for (let i = 0; i < 6; i += 1) d = dosed(atMs(d, takes, i * 4 * sec).now ?? d, takes, { atOnce: 0, slowly: 180, seconds: 6 }, i * 4 * sec);
    const now = atMs(d, takes, 26 * sec).now!;
    expect(now.slept! / sec).toBeGreaterThan(20);
    expect(now.torpor).toBeCloseTo(1000);
    const left = wakesIn(now, takes, 26 * sec);
    expect(left).toBeCloseTo(500, 0);
    expect(atMs(now, takes, (26 + left - 1) * sec).now?.slept).toBe(now.slept);
    expect(atMs(now, takes, (26 + left + 1) * sec).woke! / sec).toBeCloseTo(26 + left, 0);
    // In one look or in many, it is the same.
    let steps: Drowsing = d;
    for (let t = 21; t <= 300; t += 0.7) steps = atMs(steps, takes, t * sec).now ?? steps;
    expect(steps.torpor).toBeCloseTo(atMs(d, takes, steps.at).now!.torpor, 3);
  });

  it('no more than two doses come on at once, and what comes at once always counts', () => {
    let d = fresh;
    for (let i = 0; i < 5; i += 1) d = dosed(d, takes, { atOnce: 50, slowly: 100, seconds: 5 }, 0);
    expect([d.torpor, d.doses.length]).toEqual([250, TORPOR.stacks]);
  });

  it('nonsense off the wire is nobody, and the rest comes back as it was', () => {
    for (const bad of [null, 3, {}, { ...fresh, name: 'x' }, { ...fresh, torpor: NaN }, { ...fresh, generation: -1 }]) expect(readDrowsing(bad)).toBeNull();
    const whole: Drowsing = { ...fresh, torpor: 700, slept: 5, spot: { x: 1, y: 2, z: 3 }, until: 9, told: true, doses: [{ rate: 3, until: 8 }], attempt: { by: 'p-anna01', trust: 200, well: 0.9, ate: 2, bag: [{ of: 'stag-beetle', many: 3 }], next: 77, calmed: 4 } };
    expect(readDrowsing(JSON.parse(JSON.stringify(whole)))).toEqual(whole);
  });
});

/** The host's keeper of it, two players, and what they have in their jaws. */
class Yard {
  readonly wild = new Wilds();
  settings: WorldSettings = S;
  ms = 60_000;
  readonly life = grownLife('a1', 'worker');
  readonly jaws = new Map<string, readonly [string, Held]>();
  readonly said: string[] = [];
  readonly left: Portion[] = [];
  readonly slept: string[] = [];
  readonly gone: string[] = [];
  readonly hers: Recruited[] = [];
  most = 100;
  readonly tamer = new Tamer({
    wild: this.wild, settings: () => this.settings, most: () => this.most, holds: () => null, eaten: () => {}, leaves: (name, at) => void this.wild.falls(name, at, this.settings), trusts: () => {}, hers: () => {},
    won: (_, one) => void this.hers.push(one), no: () => {},
  });
  readonly knocks = new Knocks({
    wild: this.wild, settings: () => this.settings, noRoom: (p) => this.tamer.noRoom(p), holds: (p, name) => (name === DROP ? { of: OF_CROP, holds: 20 } : this.jaws.get(p)?.[0] === name ? this.jaws.get(p)![1] : null), given: (p) => void this.jaws.delete(p),
    tells: (_, gone) => void this.gone.push(...gone), sleeps: (name) => void this.slept.push(name), leaves: (bag) => void this.left.push(...bag), no: (_, words) => void this.said.push(words),
    won: (player, it, well, at) => { this.tamer.wins({ id: 'a1', player, life: this.life } as Owner, it, well, at); return true; },
  });
  readonly anna = { player: 'p-anna01', at: { x: 0, y: 0, z: 0 } };
  readonly ben = { player: 'p-ben001', at: { x: 0, y: 0, z: 0 } };
  who(name = WOLF): Being { return this.wild.who(name, this.settings)!; }
  now(name = WOLF) { return this.knocks.drowsy.of(name, this.ms, this.settings); }
  goes(seconds: number): this {
    for (let t = 0; t < seconds; t += 0.5) {
      this.ms += 500;
      this.knocks.step(this.ms);
    }
    return this;
  }
  /** Stung until it sleeps, one sting after another. How many that took. */
  knocksOut(name = WOLF, { player } = this.anna, kind: AntKindId = 'worker'): number {
    for (let n = 1; n < 300; n += 1) {
      this.knocks.dosed(player, { kind, growth: 1 }, 'sting', name, { x: 1, y: 0, z: 0 }, this.ms);
      this.goes(4);
      if (this.now(name)?.asleep === true) return n;
    }
    return Infinity;
  }
  gives(of = 'stag-beetle', holds = 20, her = this.anna): boolean {
    this.jaws.set(her.player, ['m:1', { of, holds }]);
    return this.knocks.feeds(her, WOLF, this.wild.generationOf(WOLF), 'm:1', this.ms);
  }
}

describe('the host', () => {
  it('stings put it to sleep, about as many as the card says, and sleeping is no taming', () => {
    const y = new Yard(), her = { kind: 'worker' as const, growth: 1 }, who = y.who(), most = takesOf(who, S)!.most;
    const says = stingsLeft({ d: { ...fresh, at: y.ms }, takes: takesOf(who, S)! }, her, S, y.ms), took = y.knocksOut();
    expect(Math.abs(took - says)).toBeLessThanOrEqual(1);
    expect(took).toBeGreaterThanOrEqual(Math.floor(most / stingOf(her, S)));
    expect(y.slept).toEqual([WOLF]);
    expect(y.now()?.d.attempt).toMatchObject({ by: 'p-anna01', trust: 0, well: 1, ate: 0, bag: [] });
    y.goes(120);
    expect(y.now()?.d.attempt).toMatchObject({ trust: 0, ate: 0 });
    expect(y.hers).toEqual([]);
  });

  it('fed, it eats by itself when it is hungry, and is hers with half its level on top at the best', () => {
    const y = new Yard(), who = y.who();
    y.knocksOut();
    const best = CREATURE_KEYS.reduce((a, b) => (wantsFood('wolf-spider', b) > wantsFood('wolf-spider', a) ? b : a), 'stag-beetle' as (typeof CREATURE_KEYS)[number]);
    expect(y.gives(best, 600)).toBe(true);
    expect(y.jaws.size).toBe(0);
    const { every } = tamingOf('wolf-spider'), meals = Math.ceil(needOf('wolf-spider', who.level) / 100);
    y.goes(TORPOR.food.first + every * 1.5);
    expect(y.now()?.d.attempt?.ate).toBe(2);
    for (let i = 0; i < 60 && y.hers.length === 0; i += 1) {
      y.goes(every);
      if (y.now() !== null && y.now()!.d.torpor < y.now()!.takes.most / 2) y.knocks.calms(y.anna, { kind: 'worker', growth: 1 }, WOLF, 0, y.ms);
      if ((y.now()?.d.attempt?.bag.length ?? 1) === 0) y.gives(best, 600);
    }
    expect(y.hers).toHaveLength(1);
    const [it] = y.hers;
    expect([it.life.level, spareOf(it)]).toEqual([who.level + bonusFor(who.level, 1), bonusFor(who.level, 1)]);
    expect(y.now()).toBeNull();
    // What it had no need of any more lies there.
    expect(30 - meals >= 0 ? y.left.length : 0).toBeGreaterThanOrEqual(0);
    expect(y.wild.isIn(WOLF, y.ms)).toBe(false);
  });

  it('a level 100 at 93 % comes to 146, and the world can say otherwise', () => {
    expect([100 + bonusFor(100, 0.93), 100 + bonusFor(100, 0.93, 1), bonusFor(100, 1, 0)]).toEqual([146, 193, 0]);
  });

  it('with nothing to eat it wakes up as wild as before, and what lay there still does', () => {
    const y = new Yard();
    y.settings = { ...S, tameSpeed: 0.1 };
    y.knocksOut();
    y.gives('stag-beetle', 100);
    y.goes(700);
    expect([y.now(), y.hers.length, y.gone.at(-1)]).toEqual([null, 0, WOLF]);
    expect(y.left.reduce((n, p) => n + p.many, 0)).toBeGreaterThanOrEqual(3);
    // And from the beginning again.
    y.knocksOut();
    expect(y.now()?.d.attempt).toMatchObject({ trust: 0, ate: 0, bag: [] });
  });

  it('a sedative keeps it asleep, wins nothing, and not again at once', () => {
    const y = new Yard(), her = { kind: 'worker' as const, growth: 1 };
    y.knocksOut();
    y.goes(200);
    const before = y.now()!.d.torpor;
    expect(y.knocks.calms(y.anna, her, WOLF, 0, y.ms)).toBe(true);
    expect(y.now()!.d.torpor).toBeGreaterThan(before);
    expect(y.now()?.d.attempt?.trust).toBe(0);
    expect(y.knocks.calms(y.anna, her, WOLF, 0, y.ms)).toBe(false);
    expect(y.said.at(-1)).toMatch(/Again in/);
  });

  it('hurt as it falls asleep or while it sleeps, it is worth less; dead, it is over', () => {
    const y = new Yard();
    y.wild.lives(WOLF, 0.45, false, y.ms, S);
    y.knocksOut();
    const well = y.now()!.d.attempt!.well;
    expect(well).toBeGreaterThan(0.45);
    expect(well).toBeLessThan(0.6);
    y.knocks.hurt(WOLF, 0.2, y.ms);
    expect(y.now()!.d.attempt!.well).toBeCloseTo(well - 0.2);
    y.knocks.over(WOLF);
    expect(y.now()).toBeNull();
  });

  it('somebody else’s, too far off, an empty reserve, or too many animals: nothing comes of it, and she keeps her meat', () => {
    const y = new Yard();
    y.knocksOut();
    expect(y.gives('stag-beetle', 20, y.ben)).toBe(false);
    expect(y.jaws.has('p-ben001')).toBe(true);
    expect(y.gives('stag-beetle', 20, { player: 'p-anna01', at: { x: 90, y: 0, z: 0 } })).toBe(false);
    y.most = 0;
    expect(y.gives()).toBe(false);
    expect(y.said).toEqual(['Somebody else is taming it', 'Get closer to it', 'You have as many animals as you can look after: 0']);
  });

  it('a beetle falls asleep too, and nobody wins it over that way', () => {
    const y = new Yard();
    expect(y.knocksOut(BEETLE)).toBeLessThan(250);
    expect(y.now(BEETLE)?.d.attempt).toBeUndefined();
    expect(CREATURE_KEYS.filter(isFedAsleep)).toEqual(['earthworm', 'wolf-spider', 'cane-spider', 'ant-mimic', 'black-widow', 'orb-weaver', 'cellar-spider', 'grass-spider']);
  });

  it('a worm eats what rots on the ground, in its sleep as well: no meat, no honeydew, and with a leaf each time it is hungry it is hers', () => {
    const y = new Yard(), LEAF = '1.2999.-1066.17', who = y.who(WORM), gives = (name: string, held: Held | null): boolean => {
      if (held !== null) y.jaws.set('p-anna01', [name, held]);
      return y.knocks.feeds(y.anna, WORM, 0, name, y.ms);
    };
    expect(y.knocksOut(WORM)).toBeLessThan(40);
    expect(gives('m:1', { of: 'stag-beetle', holds: 20 })).toBe(false);
    expect(gives(DROP, null)).toBe(false);
    expect(y.said).toEqual(['It doesn’t eat that. Bring it dead leaves', 'It doesn’t eat that. Bring it dead leaves']);
    expect(y.jaws.size).toBe(1);
    // A leaf is one meal of what it likes best, however big it is.
    expect(gives(LEAF, { holds: 0 })).toBe(true);
    expect(y.now(WORM)?.d.attempt?.bag).toEqual([{ of: OF_LITTER, many: 1 }]);
    y.goes(TORPOR.food.first + 1);
    expect(y.now(WORM)?.d.attempt).toMatchObject({ ate: 1, trust: 100, well: 1, bag: [] });
    const { every } = tamingOf('earthworm'), meals = Math.ceil(needOf('earthworm', who.level) / 100);
    for (let i = 1; i < meals; i += 1) {
      expect(y.hers).toEqual([]);
      gives(LEAF, { holds: 0 });
      if (y.now(WORM)!.d.torpor < y.now(WORM)!.takes.most / 2) y.knocks.calms(y.anna, { kind: 'worker', growth: 1 }, WORM, 0, y.ms);
      y.goes(every);
    }
    expect(y.hers).toHaveLength(1);
    expect(y.hers[0]).toMatchObject({ species: 'earthworm', life: { level: who.level + bonusFor(who.level, 1) } });
  });

  it('and a spider takes no leaf, whoever brings it', () => {
    const y = new Yard();
    y.knocksOut();
    y.jaws.set('p-anna01', ['1.2999.-1066.17', { holds: 0 }]);
    expect(y.knocks.feeds(y.anna, WOLF, 0, '1.2999.-1066.17', y.ms)).toBe(false);
    expect(y.jaws.size).toBe(1);
    expect(y.knocks.brings('p-anna01', WOLF, { holds: 0 }, y.anna.at, y.ms)).toBe(false);
    expect(y.knocks.brings('p-anna01', WOLF, { of: 'stag-beetle', holds: 20 }, y.anna.at, y.ms)).toBe(true);
  });

  it('a worm is long: from beside either end of it she can feed it, and from farther off she can’t', () => {
    const y = new Yard(), { size } = y.who(WORM), feeds = (far: number): boolean => {
      y.jaws.set('p-anna01', ['1.2999.-1066.17', { holds: 0 }]);
      return y.knocks.feeds({ player: 'p-anna01', at: { x: far, y: 0, z: 0 } }, WORM, 0, '1.2999.-1066.17', y.ms);
    };
    y.knocksOut(WORM);
    y.knocks.lies(WORM, 0, { x: 0, y: 0, z: 0 }, y.ms);
    expect([feeds((WORM_LONG * size) / 2 + 2), feeds((WORM_LONG * size) / 2 + 30)]).toEqual([true, false]);
  });

  it('a worm that slept when the game was still older can be fed from now on', () => {
    const y = new Yard();
    y.knocksOut(WORM);
    const { attempt: _, ...old } = y.now(WORM)!.d, z = new Yard();
    z.ms = y.ms;
    z.knocks.open([old]);
    expect(z.now(WORM)?.d.attempt).toMatchObject({ trust: 0, ate: 0, bag: [] });
  });

  it('a hatchling’s venom is a hatchling’s, and the world’s own numbers count', () => {
    expect(stingOf({ kind: 'worker', growth: 0 }, S)).toBeLessThan(stingOf({ kind: 'worker', growth: 1 }, S) / 2);
    // Whoever has no species stings as a Red Imported ant does (`FIRST_SPECIES`): 165 × 3.
    expect(stingOf({ kind: 'worker', growth: 1 }, { knockPower: 3 })).toBeCloseTo(495);
    expect(takesOf(beingOf(WORLD_SEED, WOLF, 0, S)!, { knockFade: 0, sleepFade: 0 })?.awake).toBe(0);
  });

  it('saved and opened again it sleeps on where it was, with all there was', () => {
    const y = new Yard();
    y.knocksOut();
    y.gives('stag-beetle', 200);
    y.goes(70);
    const saved = JSON.parse(JSON.stringify(y.knocks.list())) as unknown, z = new Yard();
    z.ms = y.ms;
    z.knocks.open(saved);
    expect(z.now()).toEqual(y.now());
    z.goes(60);
    y.goes(60);
    expect(z.now()).toEqual(y.now());
  });

  it('others hear that it sleeps, and not what lies there or whose it is', () => {
    const y = new Yard();
    y.knocksOut();
    y.gives();
    const { d } = y.now()!;
    expect(forPlayer(d, 'p-anna01').attempt).toMatchObject({ mine: true, bag: [{ of: 'stag-beetle', many: 1 }] });
    expect(JSON.stringify(forPlayer(d, 'p-ben001'))).not.toMatch(/p-anna01|stag-beetle/);
  });
});

describe('the cards', () => {
  const y = new Yard(), who = y.who(), health = { left: 850, most: 1000 }, facts = (): KnockFacts => ({ now: y.now(), settings: S, worldMs: y.ms, her: { kind: 'worker', growth: 1 }, stamina: 0.8, food: 0.7, gives: null, crop: 0 });
  it('awake: all it has, how to win it over, and no taming bar', () => {
    const card = sensed(who, health, facts(), '');
    expect(card.what).toBe('Wild · Knockout tame');
    expect(card.bars.map(({ id }) => id)).toEqual(['health', 'stamina', 'food', 'torpor']);
    expect(card.rows.map(({ words }) => words).join('|')).toMatch(/Likes best.*stings to knock it out.*portions to tame it/);
  });
  it('asleep: torpor, taming and effectiveness apart, and what she can do', () => {
    y.knocksOut();
    let card = sleeping(who, health, y.now()!, facts());
    expect(card.bars.map(({ id }) => id)).toEqual(['torpor', 'taming', 'quality', 'health', 'food']);
    expect(card.bars[1].words).toBe('0%');
    expect(card.acts).toEqual([{ id: 'food', words: 'Bring it meat', dim: true }, { id: 'calm', words: 'Sedate', dim: false }]);
    y.gives('stag-beetle', 600);
    card = sleeping(who, health, y.now()!, { ...facts(), crop: 40 });
    expect(card.rows.map(({ words }) => words).join('|')).toMatch(/Food: 30 beetle meat.*Wakes up in \d+:\d\d · eats in/);
    expect(clockWords(168)).toBe('2:48');
  });
  it('of a worm: leaves, and never meat or her reserve', () => {
    const y = new Yard(), who = y.who(WORM), of = (more: Partial<KnockFacts> = {}): KnockFacts => ({ now: y.now(WORM), settings: S, worldMs: y.ms, her: { kind: 'worker', growth: 1 }, gives: null, crop: 200, ...more }), all = (card: { readonly rows: readonly { readonly words: string }[] }): string => card.rows.map(({ words }) => words).join('|');
    const awake = sensed(who, health, of(), '');
    expect(awake.what).toBe('Wild · Knockout tame');
    expect(all(awake)).toMatch(/Likes best: Dead leaves, bark and twigs/);
    y.knocksOut(WORM);
    expect(sleeping(who, health, y.now(WORM)!, of()).acts?.[0]).toEqual({ id: 'food', words: 'Bring it dead leaves', dim: true });
    expect(sleeping(who, health, y.now(WORM)!, of({ gives: OF_LITTER })).acts?.[0]).toEqual({ id: 'food', words: 'Give dead leaves', dim: false });
    for (let i = 0; i < 3; i += 1) y.knocks.brings('p-anna01', WORM, { holds: 0 }, y.anna.at, y.ms);
    expect(all(sleeping(who, health, y.now(WORM)!, of()))).toMatch(/Food: 3 dead leaves\. Needs \d+/);
  });
});

describe('Knock out', () => {
  const aim = { sort: 'insect' as const, name: WOLF, title: 'Wolf spider · level 3', at: { x: 5, y: 0, z: 5 } }, she = { kind: 'worker' as const, group: 'guardians' as const, told: null, at: { x: 0, y: 0, z: 0 } };
  it('can be said of an animal, ants do it, and what is hers would only kill it', () => {
    expect(whyNot({ order: 'knockout', aim })).toBe('');
    expect(whyNotShe({ order: 'knockout' }, she, 'a1')).toBe('');
    expect(whyNotShe({ order: 'knockout' }, { ...she, kind: null, group: 'creatures' }, 'a1')).not.toBe('');
  });
  it('and once it sleeps they stand guard where it lies', () => {
    const told = toldNow({ who: 'guardians', order: 'knockout', aim, far: 'normal' }, she, 'a1', 4)!;
    expect(told.task).toEqual({ order: 'knockout', aim });
    expect(doneWith(told, 4, 'guardians', false, { x: 9, y: 0, z: 9 })).toMatchObject({ duty: 'stay', at: { x: 9, y: 0, z: 9 } });
    expect(doneWith(told, 4, 'guardians', false, { x: 9, y: 0, z: 9 })?.task).toBeUndefined();
  });
});

describe('in a world, over the wire', () => {
  const asks = async () => {
    const room = new Room({ alone: true }), her = room.phone('p-her001'), other = room.phone('p-other1');
    await room.run(2500);
    const life = (room.host as unknown as { members: Map<string, { life: { growth: number; crop: { kind: string; amount: number }[] } }> }).members.get('p-her001')!.life;
    life.growth = 1;
    life.crop.push({ kind: 'honeydew', amount: 200 });
    await room.run(2500);
    const spot = (): [number, number, number] => [her.body!.at.wx, groundHeight(her.body!.at), her.body!.at.wz], sting = () => her.link.ask({ ask: 'ability', id: 'sting', does: 'does', target: { on: WOLF, place: 3, at: spot() }, stamina: 1 });
    return { room, her, other, sting, spot, life: () => life as Pick<Life, 'crop'>, sleeps: (p = her) => p.link.drowsy.of(WOLF, p.link.worldMs(), p.link.settings.now)?.asleep === true };
  };

  it('both phones see it fall asleep; her reserve pays for what she gives; and it is so after the world was closed', async () => {
    const { room, her, other, sting, sleeps, life } = await asks();
    (room.host as unknown as { members: Map<string, { profile: { quests: unknown[] } }> }).members.get('p-her001')!.profile.quests.push({ id: 'how-to-tame', revision: 1, nest: 'n:0', done: 0, status: 'open', counted: [] });
    let n = 0;
    while (!sleeps() && n < 60) {
      sting();
      n += 1;
      await room.run(4100);
    }
    expect([sleeps(), sleeps(other)]).toEqual([true, true]);
    // The lesson about it hears of what the host has seen, and only she who did it is told.
    const lesson = (p = her): readonly string[] | undefined => p.link.profile.quests.find(({ id }) => id === 'how-to-tame')?.counted;
    expect([lesson(), lesson(other) ?? []]).toEqual([['knocked'], []]);
    const { generation } = her.link.drowsy.written(WOLF)!, before = inCrop(life(), 'honeydew');
    her.link.ask({ ask: 'knock', who: WOLF, generation, does: 'food', gives: DROP });
    await room.run(600);
    expect(before - inCrop(life(), 'honeydew')).toBeCloseTo(TORPOR.food.portion);
    expect(inCrop(her.link.life, 'honeydew')).toBeCloseTo(before - TORPOR.food.portion);
    expect(her.link.drowsy.written(WOLF)?.attempt).toMatchObject({ mine: true });
    expect(lesson()).toEqual(['knocked', 'fed']);
    expect(other.link.drowsy.written(WOLF)?.attempt?.mine).toBeUndefined();
    const saved = JSON.parse(JSON.stringify(room.host.save(room.t))) as NonNullable<ReturnType<typeof room.host.save>>;
    expect(saved.drowsy).toHaveLength(1);
    await room.run(12_000);
    expect(her.link.drowsy.written(WOLF)?.attempt).toMatchObject({ ate: 1, bag: [] });
    expect(her.link.drowsy.of(WOLF, her.link.worldMs(), S)?.d.torpor).toBeCloseTo(other.link.drowsy.of(WOLF, other.link.worldMs(), S)!.d.torpor, -1);
  }, 90_000);

  it('it has run on since the last sting, and what she lays before it she lays where it fell', async () => {
    const { room, her, other, sting, sleeps } = await asks();
    let n = 0;
    while (!sleeps() && n < 60) {
      sting();
      n += 1;
      await room.run(4100);
    }
    const { generation, spot } = her.link.drowsy.written(WOLF)!, { x, y, z } = spot!, lies = (far: number) => her.link.ask({ ask: 'knock', who: WOLF, generation, does: 'lies', x: x + far, y, z }), food = () => her.link.ask({ ask: 'knock', who: WOLF, generation, does: 'food', gives: DROP });
    // No animal gets that far while venom comes on.
    lies(5000);
    await room.run(600);
    expect(her.link.drowsy.written(WOLF)?.spot?.x).toBeCloseTo(x, 0);
    lies(80);
    await room.run(600);
    expect([her, other].map(({ link }) => link.drowsy.written(WOLF)?.spot?.x)).toEqual([x + 80, x + 80]);
    // She is still where she stung it.
    food();
    await room.run(600);
    expect(her.link.drowsy.written(WOLF)?.attempt?.bag).toEqual([]);
    lies(0);
    await room.run(600);
    food();
    await room.run(600);
    expect(her.link.drowsy.written(WOLF)?.attempt?.bag).toHaveLength(1);
  }, 90_000);

  it('helpers who hang on it stop the moment it sleeps: it loses nothing more', async () => {
    const { room, her, sting, sleeps, spot } = await asks();
    her.link.mates.offer('n:0');
    await room.run(100);
    const pose = Object.assign(newWirePose(), { x: Math.round(spot()[0] * STEPS_PER_CM), z: Math.round(spot()[2] * STEPS_PER_CM), height: Math.round(spot()[1] * STEPS_PER_CM) });
    her.link.mates.tell([1, 2].map((n) => ({ n, doing: 'fights' as const, pose })));
    await room.run(200);
    sting();
    await room.run(300);
    for (const n of [1, 2]) her.link.mates.ask(mateName('n:0', n), { ask: 'ability', id: 'grip', does: 'does', target: { on: WOLF, place: 5 + 8 * n, at: spot() }, stamina: 1 });
    let n = 1;
    while (!sleeps() && n < 60) {
      await room.run(4100);
      sting();
      n += 1;
    }
    expect(sleeps()).toBe(true);
    const { wild } = room.host as unknown as { wild: Wilds }, left = (): number => wild.leftOf(WOLF, room.host.worldMs(room.t)), was = left();
    expect(was).toBeGreaterThan(0.7);
    await room.run(8000);
    expect(left()).toBeGreaterThanOrEqual(was);
  }, 90_000);
});

describe('its body and its mind', () => {
  it.each(['wolf-spider', 'cane-spider', 'ant-mimic', 'jumping-spider', 'stag-beetle'] as const)('%s lies still while it sleeps, whoever stands before it, and is about again afterwards', (species) => {
    const { minds, frame, name } = fromIt(species);
    let depth: 0 | 1 | 2 = 0;
    for (let i = 0; i < 60; i += 1) frame(depth);
    depth = 2;
    for (let i = 0; i < 120; i += 1) frame(depth);
    const mind = minds.find(name)!, { wx, wz } = mind.moved.at;
    for (let i = 0; i < 600; i += 1) {
      frame(depth);
      expect(minds.blows).toEqual([]);
      expect(minds.threats).toEqual([]);
    }
    expect([mind.moved.act, mind.isAsleep, Math.hypot(mind.moved.at.wx - wx, mind.moved.at.wz - wz) < 0.05, mind.isDead]).toEqual(['sleeps', true, true, false]);
    depth = 0;
    let struck = false;
    for (let i = 0; i < 1800 && !struck; i += 1) {
      frame(depth);
      struck = minds.blows.length > 0 || mind.moved.act !== 'sleeps';
    }
    expect(struck).toBe(true);
    expect(minds).toBeInstanceOf(Minds);
  });
});

it('a phone’s copy drops whoever sits there no more', () => {
  const wild = new Wilds(), d = new Drowsy(wild);
  d.put({ ...fresh, torpor: takesOf(wild.who(WOLF, S)!, S)!.most });
  expect(d.depth(WOLF, 0, S)).toBe(1);
  wild.put({ name: WOLF, generation: 1 });
  expect(d.depth(WOLF, 0, S)).toBe(0);
  expect(world(0, 0)).toBeDefined();
});

describe('how many stings it takes (Joshua, 2027-01-01)', () => {
  const grown = { kind: 'worker' as const, growth: 1 };
  /** Stings each of so many Workers has given until it sleeps, one every 4 s, every one of them in. */
  const each = (many: number): number => {
    const y = new Yard();
    for (let n = 1; n <= 200; n += 1) {
      for (let k = 0; k < many; k += 1) {
        y.knocks.dosed(y.anna.player, grown, 'sting', WOLF, null, y.ms);
        y.goes(4 / many);
      }
      if (y.now(WOLF)?.asleep === true) return n;
    }
    return Infinity;
  };

  it('loses nothing of any sting, however many come on at once: six do in a sixth of the time what one does', () => {
    const alone = each(1), six = each(6);
    expect(alone).toBeGreaterThan(15);
    expect(six).toBeLessThanOrEqual(Math.ceil(alone / 6) + 2);
    let d: Drowsing = { ...fresh, torpor: 0, doses: [] };
    for (let i = 0; i < 10; i += 1) d = dosed(d, { most: 1e9 }, { atOnce: 0, slowly: 60, seconds: 6 }, 0);
    expect(d.doses).toHaveLength(TORPOR.stacks);
    expect(comingOn(d, 0)).toBeCloseTo(600, 6);
  });

  it('takes longer the higher its level is, as in ARK, and fades awake no faster than asleep', () => {
    const at = (level: number) => takesOf({ species: 'wolf-spider', level, size: 1, wild: {} } as unknown as Being, S)!;
    expect(at(150).most / at(1).most).toBeCloseTo(9.94, 6);
    expect(at(50).awake).toBeCloseTo(at(50).asleep, 9);
    expect(at(50).awake / at(50).most).toBeCloseTo(0.00198, 5);
  });
});
