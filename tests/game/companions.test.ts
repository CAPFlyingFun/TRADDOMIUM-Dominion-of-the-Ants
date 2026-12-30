/** The animals that are hers, beside her: they come along, stay, go where they are sent, fight for her and eat by themselves; what the host hears of it, and that none is ever lost. Everything but the fight is real (`companionsRig.ts`). */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { CreatureState } from '../../src/engine/creatures/state';
import { world } from '../../src/engine/world/coords';
import { COMPANIONS } from '../../src/game/companions/contract';
import { nameOf, SITTING } from '../../src/game/insects/wild';
import { siteOf } from '../../src/game/nest/catalog';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { OWN } from '../../src/game/tame/trust';
import { BESIDE, clearInsects, DT, GROUND, makeBodies, pasture, spot, type Pasture } from './companionsRig';

beforeAll(makeBodies, 120_000);
afterEach(clearInsects);

const SPIDER = 'i:jumping-spider:12.-7.3', OTHER = 'i:jumping-spider:12.-7.5', BEETLE = 'i:stag-beetle:12.-7.3', WILD = 'i:stag-beetle:12.-7.8', LONG = 120_000;
const { beside, behind, fights, hunger, fly } = COMPANIONS;

/** One of these that was wild a moment ago, right there. */
const won = async (seat: string, x: number, z = 0, p?: Pasture, has = 0.4, eager = false): Promise<Pasture> => {
  const at = spot(x, z), it = p ?? (await pasture());
  it.brings(seat, at, { now: { at, hunger: has, heading: 1 }, eager });
  it.pass(0.2);
  it.wins(seat);
  return it;
};
/** A place where small ones live, and the nearest of them that sits there. */
const wild = async (species: 'housefly' | 'aphid'): Promise<{ readonly p: Pasture; readonly c: CreatureState }> => {
  const p = await pasture(true);
  // Nothing grows there, so no aphid lives there by itself.
  if (species === 'aphid') p.insects.puts({ id: 'aphid:12,-7:3', species, cellKey: '12,-7', at: spot(8), height: GROUND, heading: 0.5, phase: 0.3 });
  const sits = (): CreatureState | undefined => p.insects.about.filter((o) => o.species === species && SITTING.has(o.behaviour)).sort((a, b) => apart(a.at, p.her.at) - apart(b.at, p.her.at))[0];
  p.pass(20, () => sits() !== undefined);
  return { p, c: sits()! };
};
/** And that one is hers. */
const wonSmall = async (species: 'housefly' | 'aphid'): Promise<Pasture> => {
  const { p, c } = await wild(species);
  p.her.at = world(c.at.wx + 6, c.at.wz);
  p.wins(nameOf(c.id) as string);
  return p;
};
const apart = (a: { wx: number; wz: number }, b: { wx: number; wz: number }): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);
const spotAim = (x: number, z: number) => ({ sort: 'spot' as const, name: '', title: 'This spot', at: { x: spot(x, z).wx, y: GROUND, z: spot(x, z).wz } });
const foeAim = (name: string, x: number, z: number) => ({ sort: 'insect' as const, name, title: 'Stag beetle', at: { x: spot(x, z).wx, y: GROUND, z: spot(x, z).wz } });

describe('one that has just become hers', () => {
  it('is the very one it was: there, and that way round, and there is no other any more. It has just been fed', async () => {
    const p = await won(SPIDER, 9), { at, forward } = p.beasts.minds.find(SPIDER)!.moved, turn = Math.atan2(forward.x, forward.z);
    p.pass(DT);
    expect(apart(p.of().at, at)).toBeLessThan(0.3);
    expect(Math.cos(p.of().heading - turn)).toBeGreaterThan(0.9);
    expect(p.of().hunger).toBeLessThan(0.01);
    expect(p.beasts.about.map(({ name }) => name)).toEqual([p.last.id]);
    // And the host knows at once where it is, or she couldn't tell it anything.
    expect(p.last.at).toBeDefined();
  }, LONG);

  it('and so is a fly, which stays as it sits until she goes', async () => {
    const p = await wonSmall('housefly'), seat = p.last.born!.seat, { at, lengthMm } = p.insects.about.find((c) => nameOf(c.id) === seat)!;
    p.pass(DT);
    const its = p.insects.about.find((c) => c.id === p.last.id)!;
    expect(apart(its.at, at)).toBeLessThan(0.01);
    expect(its.lengthMm).toBe(lengthMm);
    expect(p.insects.about.some((c) => nameOf(c.id) === seat)).toBe(false);
  }, LONG);
});

describe('one that comes along on foot', () => {
  it('has its place beside her and behind, never ahead of her, keeps up with a player who marches, and stands when she does', async () => {
    const p = await won(SPIDER, 9);
    p.pass(4);
    expect(p.of().doing).toBe('follows');
    let farthest = 0, foremost = -Infinity;
    p.pass(2, undefined, { speed: 10 });
    p.pass(12, () => {
      farthest = Math.max(farthest, p.far());
      foremost = Math.max(foremost, p.ahead());
    }, { speed: 10 });
    expect(farthest).toBeLessThan(10);
    expect(foremost).toBeLessThan(0);
    p.pass(4);
    const { at } = p.of();
    p.pass(4);
    expect(apart(p.of().at, at)).toBeLessThan(0.2);
    expect(p.far()).toBeGreaterThan(beside.gap);
    expect(p.far()).toBeLessThan(beside.gap + 3);
  }, LONG);

  it('and a beetle, which is no runner, falls behind and comes after', async () => {
    const p = await won(BEETLE, 9);
    p.pass(4);
    p.pass(8, undefined, { speed: 10 });
    expect(p.far()).toBeGreaterThan(12);
    p.pass(12);
    expect(p.far()).toBeLessThan(beside.gap + 3);
  }, LONG);

  it('keeps out of the way of the picture and of whoever else goes with her', async () => {
    const p = await won(OTHER, -7, 3, await won(SPIDER, 9)), [a, b] = p.tamer.of('p-anna01').map(({ id }) => id);
    p.fellows = [{ at: spot(-4.5, -1.5), length: 0.5 }];
    p.pass(8);
    const [one, other] = [p.of(a), p.of(b)];
    expect(apart(one.at, other.at)).toBeGreaterThan((one.length + other.length) / 2 + beside.apart * 0.5);
    for (const { at, length } of [one, other]) {
      expect(apart(at, p.fellows[0].at)).toBeGreaterThan((length + 0.5) / 2);
      // The eye is right behind her, 3 cm off.
      expect(apart(at, spot(0, -1.5))).toBeGreaterThan(1.5);
    }
  }, LONG);

  it('stands still with her on its back', async () => {
    const p = await won(BEETLE, 6);
    p.pass(4);
    const { at } = p.of();
    p.standsOn = p.last.id;
    p.her.at = world(at.wx, at.wz);
    p.pass(6);
    expect(apart(p.of().at, at)).toBeLessThan(0.1);
  }, LONG);

  it('is set down behind her when she has gone too far, but only where nobody looks, and walks up to her', async () => {
    const p = await won(SPIDER, 9);
    p.pass(3);
    p.her.at = spot(3000, 200);
    p.pass(3);
    expect(p.walked).toEqual([]);
    p.sees = false;
    p.pass(1);
    expect(p.far()).toBeGreaterThan(behind.set[0] - 15);
    expect(p.far()).toBeLessThan(behind.set[1] + 5);
    expect(p.ahead()).toBeLessThan(0);
    p.pass(40);
    expect(p.far()).toBeLessThan(beside.gap + 3);
  }, LONG);
});

describe('two that are left behind together', () => {
  it('are set down beside each other, and not in each other', async () => {
    const p = await won(SPIDER, 9);
    await won(BEETLE, 9, 6, p);
    p.pass(3);
    p.her.at = world(p.her.at.wx + 900, p.her.at.wz);
    p.sees = false;
    const [spider, beetle] = p.tamer.of(p.owner.player).map(({ id }) => id);
    p.pass(1, () => p.walked.length === 2 && p.far(spider) < behind.far && p.far(beetle) < behind.far);
    const a = p.of(spider), b = p.of(beetle);
    expect([p.far(spider), p.far(beetle)].every((far) => far < behind.set[1] + 5)).toBe(true);
    expect(apart(a.at, b.at)).toBeGreaterThan((a.length + b.length) / 2);
  }, LONG);
});

describe('what it is told', () => {
  it('stays where it is, however far she goes, and is walked there when she comes back', async () => {
    const p = await won(SPIDER, 9);
    p.pass(4);
    expect(p.says({ who: 'creatures', order: 'stay' })).toMatchObject({ creatures: 1, one: p.last.name });
    const { at } = p.of();
    p.pass(1);
    p.her.at = spot(2500, 0);
    p.pass(5);
    expect(p.walked).toEqual([]);
    expect(p.last.told?.duty).toBe('stay');
    p.her.at = spot(20, 0);
    p.pass(1);
    expect(apart(p.of().at, at)).toBeLessThan(2);
    expect(p.of().doing).toBe('stays');
  }, LONG);

  it('goes where she points, waits there, and comes back when she calls them all together', async () => {
    const p = await won(SPIDER, 9);
    p.pass(3);
    p.says({ who: 'one', one: p.last.id, order: 'move', aim: spotAim(30, 20) });
    p.pass(1);
    expect(p.of().doing).toBe('goes');
    p.pass(8);
    expect(apart(p.of().at, spot(30, 20))).toBeLessThan(3);
    expect(p.of().doing).toBe('stays');
    p.says({ who: 'creatures', order: 'regroup' });
    p.pass(8);
    expect(p.far()).toBeLessThan(beside.gap + 3);
    // The host has heard that this is done, and from now on it comes along.
    expect(p.last.told).toMatchObject({ duty: 'follow' });
    expect(p.last.told?.task).toBeUndefined();
  }, LONG);

  it('goes about by itself near where it was let be, and comes along no more', async () => {
    const p = await won(SPIDER, 9);
    p.pass(3);
    p.says({ who: 'creatures', order: 'resume' });
    const { at } = p.of();
    let farthest = 0;
    p.pass(60, () => void (farthest = Math.max(farthest, apart(p.of().at, at))), { speed: 2 });
    expect(farthest).toBeGreaterThan(3);
    expect(farthest).toBeLessThan(60);
    expect(p.far()).toBeGreaterThan(50);
  }, LONG);

  it('no more come along than the world lets: who was told first does, and the others stay where they are', async () => {
    const p = await won(OTHER, 12, 0, await won(SPIDER, 9)), [a, b] = p.tamer.of('p-anna01').map(({ id }) => id);
    p.pass(4);
    p.settings = { ...DEFAULT_SETTINGS, companions: 1 };
    p.pass(12, undefined, { speed: 8 });
    expect(p.far(a)).toBeLessThan(12);
    expect(p.far(b)).toBeGreaterThan(80);
    expect([p.of(a).doing, p.of(b).doing]).toEqual(['follows', 'stays']);
  }, LONG);
});

describe('a fight', () => {
  /** A spider of hers, and a wild beetle not far off that is after nobody. */
  const ring = async (seat = SPIDER): Promise<Pasture> => {
    const p = await won(seat, 9);
    p.pass(2);
    p.brings(WILD, spot(16, 6), { now: { at: spot(16, 6), hunger: 0, heading: 1 } });
    p.pass(0.5);
    return p;
  };
  const bites = (p: Pasture): number => p.asked.filter((a) => a.ask === 'struck' && a.by === p.last.id).length;

  it('it goes for whom she says, though nobody has bitten that one yet, and comes back when it has had enough', async () => {
    const p = await ring();
    p.says({ who: 'creatures', order: 'attack', aim: foeAim(WILD, 16, 6) });
    p.pass(15, () => bites(p) > 0);
    expect(p.sets).toEqual([WILD]);
    expect(p.of().doing).toBe('fights');
    // The host hears of the bite, and her own fight takes the animal over: what is left of it is to lie there for her.
    expect(p.asked).toContainEqual({ ask: 'struck', by: p.last.id, whom: WILD, attack: 'bite' });
    expect(p.helped[0]).toEqual({ name: WILD, points: 0, by: p.last.id });
    p.tamer.struck(p.last.id, 0.8 * p.beasts.minds.prey(p.last.id)!.most, p.t * 1000);
    // What the host says of its health counts again when nobody has touched it for a while; here a blow would be felt at once.
    p.beasts.minds.prey(p.last.id)!.bite(0.8 * p.beasts.minds.prey(p.last.id)!.most, 0, WILD);
    p.pass(1);
    expect(p.last.told?.task).toBeUndefined();
    p.prey = null;
    p.pass(25);
    expect(p.of().doing).toBe('follows');
  }, LONG);

  it('and by itself for what she fights, unless it is to be passive, and no longer than she is near', async () => {
    const p = await ring();
    p.says({ who: 'creatures', mode: 'passive' });
    p.prey = { name: WILD, why: 'hers' };
    p.pass(6);
    expect(p.of().doing).toBe('follows');
    p.says({ who: 'creatures', mode: 'assist' });
    p.pass(3);
    expect(p.of().doing).toBe('fights');
    // In the middle of a leap it does nothing else.
    p.her.at = spot(-fights.leash - 10, 0);
    p.pass(4);
    expect(p.of().doing).toBe('follows');
  }, LONG);

  it('no more go than the world lets, and whoever was told so by name goes first', async () => {
    const p = await ring();
    await won(OTHER, -9, 0, p);
    const [a, b] = p.tamer.of('p-anna01').map(({ id }) => id);
    p.pass(2);
    p.prey = { name: WILD, why: 'hers' };
    p.pass(0.5);
    expect([p.of(a).doing, p.of(b).doing]).toEqual(['fights', 'follows']);
    p.says({ who: 'one', one: b, order: 'attack', aim: foeAim(WILD, 16, 6) });
    p.pass(0.5);
    expect([p.of(a).doing, p.of(b).doing]).toEqual(['follows', 'fights']);
    p.settings = { ...DEFAULT_SETTINGS, companionsFight: 2 };
    p.pass(0.5);
    expect([p.of(a).doing, p.of(b).doing]).toEqual(['fights', 'fights']);
  }, LONG);

  it('a beetle walks up to whom she says and charges', async () => {
    const p = await ring(BEETLE);
    p.says({ who: 'creatures', order: 'attack', aim: foeAim(WILD, 16, 6) });
    p.pass(25, () => bites(p) > 0);
    expect(bites(p)).toBeGreaterThan(0);
  }, LONG);

  it('whoever strikes it is struck back, and none of hers goes for another of hers', async () => {
    const p = await won(SPIDER, 5, 0, undefined, 0.88);
    await won(OTHER, 8, 1, p, 0.88);
    p.settings = { ...DEFAULT_SETTINGS, companionsFight: 6, companions: 6 };
    p.pass(25);
    expect(p.asked.filter((a) => a.ask === 'struck')).toEqual([]);
    expect(p.companions.here.map(({ doing }) => doing)).toEqual(['follows', 'follows']);
  }, LONG);
});

describe('the seven that are won over in their sleep', () => {
  it.each(['wolf-spider', 'cane-spider', 'ant-mimic', 'grass-spider', 'black-widow', 'orb-weaver', 'cellar-spider'])('a %s comes along on foot, goes for whom she says, and comes back', async (species) => {
    const p = await won(`i:${species}:12.-7.3`, 9, 0, undefined, 0.4, true);
    p.pass(8, undefined, { speed: 3 });
    p.pass(12);
    expect(p.of().doing).toBe('follows');
    expect(p.far()).toBeLessThan(16);
    const { at } = p.her, x = at.wx - spot(0, 0).wx + 10, z = at.wz - spot(0, 0).wz;
    p.brings(WILD, spot(x, z), { now: { at: spot(x, z), hunger: 0, heading: 1 } });
    p.pass(0.5);
    p.says({ who: 'creatures', order: 'attack', aim: foeAim(WILD, x, z) });
    p.pass(40, () => p.asked.some((a) => a.ask === 'struck' && a.by === p.last.id));
    expect(p.asked.filter((a) => a.ask === 'struck' && a.by === p.last.id).length).toBeGreaterThan(0);
    p.out.length = 0;
    p.wild.falls(WILD, p.t * 1000, p.settings);
    p.prey = null;
    p.says({ who: 'creatures', order: 'follow' });
    p.pass(25);
    expect(p.of().doing).toBe('follows');
    expect(p.far()).toBeLessThan(16);
  }, LONG);
});

describe('hunger', () => {
  /** A fly sits there that doesn't stir, a few steps from a spider that has just become hers. */
  const larder = async (has: number): Promise<{ readonly p: Pasture; readonly sits: () => void }> => {
    const { p, c } = await wild('housefly'), { at, height } = c, sits = (): void => void Object.assign(c, { at, height, behaviour: 'idle', behaviourS: 0, behaviourUntilS: 99, hostId: null, target: null, alarm: 0, up: { x: 0, y: 1, z: 0 } });
    p.her.at = world(at.wx + 14, at.wz);
    p.brings(SPIDER, world(at.wx + 7, at.wz), { now: { at: world(at.wx + 7, at.wz), hunger: has, heading: -Math.PI / 2 } });
    p.pass(0.2);
    p.wins(SPIDER);
    // A spider that has just become hers has eaten its fill, says the host. This one hasn't.
    p.last.life.food = 1 - has;
    p.tamer.tellOf('p-anna01', new Set([p.last.id]), p.t * 1000);
    return { p, sits };
  };

  it('one that comes along sees to it only when it starves, one that was let be as any of its kind; and the host hears what it has eaten', async () => {
    const { p, sits } = await larder(0.7);
    p.pass(12, sits);
    expect(p.asked.filter((a) => a.ask === 'preyed')).toEqual([]);
    p.says({ who: 'creatures', order: 'resume' });
    const had = p.last.life.food;
    p.pass(170, () => {
      sits();
      return p.last.life.food > had + 0.1;
    });
    expect(p.asked.some((a) => a.ask === 'preyed' && a.by === p.last.id && a.prey.startsWith('i:housefly'))).toBe(true);
    expect(p.last.life.food).toBeGreaterThan(had + 0.1);
    expect(p.of().hunger).toBeCloseTo(1 - p.last.life.food, 1);
  }, 240_000);

  it('left alone for long, one that wasn’t to come along has found something meanwhile', async () => {
    const p = await won(SPIDER, 9);
    p.pass(1);
    p.says({ who: 'creatures', order: 'stay' });
    p.pass(0.5);
    const { at } = p.her;
    p.her.at = spot(5000, 0);
    p.pass(1);
    p.last.life.food = 0.02;
    p.tamer.tellOf('p-anna01', new Set([p.last.id]), p.t * 1000);
    p.t += hunger.alone + 60;
    p.her.at = at;
    p.pass(1.5);
    expect(p.of().hunger).toBeCloseTo(hunger.found, 1);
    expect(p.last.life.food).toBeCloseTo(1 - hunger.found, 1);
  }, LONG);
});

describe('without any health', () => {
  it('it lies there, nobody can tell it anything, and after five minutes it is at home beside the mound, and goes about there', async () => {
    const p = await won(SPIDER, 9);
    p.pass(2);
    const { id } = p.last;
    p.beasts.minds.prey(id)!.bite(1e6, 0, WILD);
    p.pass(3);
    expect(p.of().doing).toBe('lies');
    p.tamer.caught(id, p.t * 1000);
    p.pass(1);
    expect(p.beasts.about.find(({ name }) => name === id)?.act).toBe('lies');
    expect(p.companions.allies(p.her)).toHaveLength(0);
    const { at } = p.of(), home = siteOf(p.last.home as string)!;
    p.t += OWN.back * 60;
    p.pass(0.5);
    expect(p.last.until).toBeUndefined();
    // It is far from here, so nobody walks it; and beside its nest she finds it.
    expect(p.walked).toEqual([]);
    expect(apart(at, home.at)).toBeGreaterThan(1000);
    p.her.at = world(home.at.wx + 60, home.at.wz);
    p.pass(2);
    expect(apart(p.of().at, home.at)).toBeLessThan(60);
    expect(p.last.at).toBeDefined();
    expect(p.companions.allies(p.her)).toHaveLength(1);
  }, LONG);
});

describe('a fly of hers', () => {
  it('is up beside her while she goes, on foot or on her wings, and sits near her when she stands', async () => {
    const p = await wonSmall('housefly');
    p.pass(2);
    p.pass(2, undefined, { speed: 10 });
    const how = (): string => p.insects.about.find((c) => c.id === p.last.id)!.behaviour;
    let least = Infinity, farthest = 0;
    p.pass(6, () => {
      least = Math.min(least, p.of().height - GROUND);
      farthest = Math.max(farthest, p.far());
    }, { speed: 10 });
    expect(how()).toBe('fly');
    expect(least).toBeGreaterThan(1);
    expect(farthest).toBeLessThan(6);
    p.pass(1, undefined, { speed: 60, up: 20 });
    p.pass(4, undefined, { speed: 60 });
    expect(p.far()).toBeLessThan(6);
    expect(Math.abs(p.of().height - p.her.height)).toBeLessThan(2);
    p.her.height = GROUND;
    p.pass(6);
    expect(how()).toBe('idle');
    expect(p.of().height - GROUND).toBeLessThan(0.05);
    expect(p.far()).toBeLessThan(fly.lands[1] + 0.5);
    // Where she sees it, and not right before her, where the crosshair is.
    const aside = (Math.acos(p.ahead() / p.far()) * 180) / Math.PI;
    expect(aside).toBeGreaterThan(fly.sight[0] - 1);
    expect(aside).toBeLessThan(fly.sight[1] + 1);
    // And there it can be given something, by its own name.
    expect(p.insects.moodOf(p.last.id)?.calm).toBe(true);
    expect(p.insects.offers(p.last.id, 2)).toBe(true);
    p.pass(1.9);
    expect(p.of().doing).toBe('eats');
  }, LONG);

  it('waits for her when she comes up to it gently, or she could never give it anything; in a rush, or past it, she goes somewhere and it goes along', async () => {
    const p = await wonSmall('housefly'), how = (): string => p.insects.about.find((o) => o.id === p.last.id)!.behaviour, sits = (): void => void p.pass(30, () => SITTING.has(how()));
    const turn = (): number => Math.atan2(p.of().at.wx - p.her.at.wx, p.of().at.wz - p.her.at.wz);
    p.pass(2, undefined, { speed: 10 });
    sits();
    p.pass(0.5);
    // At a Scout's pace, until her mouth is as good as at it.
    p.pass(6, () => p.far() < 0.6, { speed: 5, turn: turn() });
    expect([SITTING.has(how()), p.far() < 0.6]).toEqual([true, true]);
    expect(p.insects.offers(p.last.id, 2)).toBe(true);
    p.pass(2.6);
    p.insects.had(p.last.id, 0.35);
    // On past it.
    p.pass(3, () => !SITTING.has(how()), { speed: 5, turn: turn() + Math.PI });
    expect(SITTING.has(how())).toBe(false);
    p.pass(2, undefined, { speed: 10, turn: 1 });
    sits();
    p.pass(0.5);
    // And marching up to it is no way to come to a fly.
    p.pass(3, () => !SITTING.has(how()) || p.far() < 0.6, { speed: 10, turn: turn() });
    p.pass(0.6, undefined, { speed: 10, turn: 1 });
    expect(SITTING.has(how())).toBe(false);
  }, LONG);

  it('is up as soon as somebody who hunts comes near it, and tells her of whoever has picked her', async () => {
    const p = await wonSmall('housefly');
    p.pass(5);
    expect(p.companions.warns).toBe(true);
    const { at } = p.of();
    p.brings(OTHER, world(at.wx + 6, at.wz), { now: { at: world(at.wx + 6, at.wz), hunger: 0, heading: 0 } });
    p.pass(1.5);
    expect(p.of().height - GROUND).toBeGreaterThan(1);
  }, LONG);

  it('isn’t afraid of a spider of hers: they rest side by side, and neither in the other’s place', async () => {
    const p = await wonSmall('housefly'), { id } = p.last, at = world(p.her.at.wx + 4, p.her.at.wz - 4);
    p.brings(SPIDER, at, { now: { at, hunger: 0, heading: 0 } });
    p.pass(0.2);
    p.wins(SPIDER);
    p.pass(3, undefined, { speed: 9 });
    p.pass(8);
    const spider = p.of();
    expect(p.insects.about.find((c) => c.id === id)!.behaviour).toBe('idle');
    expect(p.far()).toBeLessThan(7);
    let least = Infinity;
    p.pass(10, () => void (least = Math.min(least, apart(p.of(id).at, spider.at))));
    expect(least).toBeGreaterThan(spider.length / 2);
  }, LONG);

  it('there are two of them, and they are never in the same place, neither up in the air nor when they sit', async () => {
    const p = await wonSmall('housefly'), one = p.last.id, sits = (): CreatureState | undefined => p.insects.about.find((o) => o.species === 'housefly' && nameOf(o.id) !== null && SITTING.has(o.behaviour));
    p.pass(30, () => sits() !== undefined);
    p.wins(nameOf(sits()!.id) as string);
    const two = p.last.id, off = (): number => Math.hypot(apart(p.of(one).at, p.of(two).at), p.of(one).height - p.of(two).height);
    p.pass(5, undefined, { speed: 9 });
    let least = Infinity;
    // For longer than one of them takes to drift there and back.
    p.pass(fly.drifts * 1.2, () => void (least = Math.min(least, off())), { speed: 9 });
    expect(least).toBeGreaterThan(1.2);
    p.pass(8);
    for (const id of [one, two]) {
      expect(p.insects.about.find((c) => c.id === id)!.behaviour).toBe('idle');
      expect(p.far(id)).toBeLessThan(fly.lands[1] + 0.5);
    }
    expect(off()).toBeGreaterThan(0.9);
  }, LONG);

  it('caught by a wild one it isn’t carried off: it lies there on its back, and the host has heard of it', async () => {
    const p = await wonSmall('housefly');
    p.pass(5);
    const { id } = p.last, { at } = p.of();
    // As its mind says it, in the moment its fangs have gone in.
    p.beasts.update({ her: p.her, isHere: true, folk: [], hangsOn: () => null, standsOn: () => null, light: 1, eye: BESIDE, eyeHeight: GROUND + 2, dt: DT });
    p.beasts.minds.taken.push({ name: id, by: OTHER });
    p.companions.after();
    p.tamer.caught(id, p.t * 1000);
    p.pass(1);
    expect(p.of().doing).toBe('lies');
    expect(p.companions.lying).toHaveLength(1);
    expect(apart(p.companions.lying[0].at, at)).toBeLessThan(0.1);
    expect(p.companions.lying[0].up.y).toBeLessThan(-0.9);
    expect(p.insects.about.some((c) => c.id === id)).toBe(false);
  }, LONG);
});

describe('an aphid of hers', () => {
  it('stays where it is; she takes it up, it goes with her mouth, and stays where she sets it down', async () => {
    const p = await wonSmall('aphid');
    p.pass(3, undefined, { speed: 3 });
    const { at } = p.of();
    p.pass(3, undefined, { speed: 3 });
    expect(apart(p.of().at, at)).toBe(0);
    expect(p.companions.lifts).toBeNull();
    expect(p.companions.press()).toBe(false);
    p.her.at = world(at.wx - p.her.forward.x * 0.25, at.wz - p.her.forward.z * 0.25);
    p.her.height = p.of().height - 0.05;
    p.pass(DT);
    expect(p.companions.lifts).toBe(p.last.id);
    // While she strokes it she doesn't take it away from under her own feelers.
    expect(p.insects.offers(p.last.id, 0.5)).toBe(true);
    p.pass(DT);
    expect([p.companions.lifts, p.companions.press()]).toEqual([null, false]);
    p.insects.had(p.last.id, 0);
    p.pass(DT);
    expect(p.companions.press()).toBe(true);
    p.her.height = GROUND;
    p.pass(4, undefined, { speed: 8 });
    expect(p.of().doing).toBe('carried');
    expect(p.far()).toBeLessThan(0.6);
    expect(p.companions.press()).toBe(true);
    p.pass(0.5);
    const there = p.of().at;
    expect(p.of().height).toBeCloseTo(GROUND, 1);
    p.pass(4, undefined, { speed: 8 });
    expect(apart(p.of().at, there)).toBe(0);
    expect(apart(p.last.at!.x === undefined ? there : { wx: p.last.at!.x, wz: p.last.at!.z }, there)).toBeLessThan(0.02);
  }, LONG);

  it('drinks where a stem bleeds, and stays outside when she goes in with it', async () => {
    const p = await wonSmall('aphid');
    p.last.life.food = 0.3;
    p.tamer.tellOf('p-anna01', new Set([p.last.id]), 0);
    p.bleeds = true;
    p.pass(3);
    expect(p.last.life.food).toBeGreaterThan(0.95);
    p.her.at = world(p.of().at.wx - p.her.forward.x * 0.25, p.of().at.wz - p.her.forward.z * 0.25);
    p.her.height = p.of().height - 0.05;
    p.pass(DT);
    expect(p.companions.press()).toBe(true);
    p.pass(0.5);
    p.companions.rest();
    expect(p.companions.takeNews()).toBe(`${p.last.name} stays outside`);
    expect(p.companions.carries).toBeNull();
    expect(p.companions.lifts).toBeNull();
  }, LONG);
});

describe('when the game is opened again', () => {
  it('a fly that was up in the air doesn’t sit there, but comes down beside her', async () => {
    const p = await wonSmall('housefly');
    p.pass(3, undefined, { speed: 9 });
    expect(p.of().height).toBeGreaterThan(GROUND + 1);
    p.opens();
    const sits = (): boolean => SITTING.has(p.insects.about.find((c) => c.id === p.last.id)!.behaviour);
    p.pass(6, () => { if (sits()) expect(p.of().height).toBeLessThan(GROUND + 0.05); });
    expect(sits()).toBe(true);
    expect(p.far()).toBeLessThan(fly.lands[1] + 0.5);
  }, LONG);

  it('an aphid sits on the side of a stone as it did, though the host only knows where, and one she had in her jaws is on the ground', async () => {
    const p = (await wonSmall('aphid')).pass(0.2), c = (): CreatureState => p.insects.about.find((o) => o.id === p.last.id)!, { at } = p.of();
    p.solids.push({ shape: 'ellipsoid', kind: 'rock', x: at.wx + 12, y: GROUND, z: at.wz, rx: 3, ry: 4, rz: 3, up: { x: 0, y: 1, z: 0 }, side: { x: 1, y: 0, z: 0 } });
    p.her.at = world(at.wx - p.her.forward.x * 0.25, at.wz - p.her.forward.z * 0.25);
    p.her.height = p.of().height - 0.05;
    p.pass(DT);
    expect(p.companions.press()).toBe(true);
    // Up at the flank of that stone, with her mouth right before it.
    Object.assign(p.her.forward, { x: 1, y: 0, z: 0 });
    p.her.at = world(at.wx + 12 - 2.9 - 0.25, at.wz);
    p.her.height = GROUND + 1.5;
    p.pass(DT);
    expect(p.companions.press()).toBe(true);
    p.pass(0.2);
    const { up, height } = c(), there = c().at;
    expect(up.x).toBeLessThan(-0.7);
    p.opens();
    p.pass(0.2);
    expect(apart(c().at, there)).toBeLessThan(0.02);
    expect(c().height).toBeCloseTo(height, 1);
    expect(c().up.x).toBeCloseTo(up.x, 1);
    // And again, with it in her jaws out in the open.
    p.companions.press();
    p.her.at = world(at.wx - 5, at.wz);
    p.her.height = GROUND;
    p.pass(1.2, undefined, { speed: 3 });
    expect(p.of().doing).toBe('carried');
    p.opens();
    p.pass(0.2);
    expect(p.of().doing).toBe('stays');
    expect(c().height).toBeCloseTo(GROUND, 1);
  }, LONG);
});

describe('one she lets go', () => {
  it('walks away from her and is gone when nobody sees it', async () => {
    const p = await won(SPIDER, 9);
    p.pass(3);
    const { id } = p.last, far = p.far();
    p.tamer.frees(p.owner, id, p.t * 1000);
    p.pass(3);
    expect(p.walked).toEqual([]);
    const seen = p.beasts.about.find(({ name }) => name === id)!;
    expect(apart(seen.at, p.her.at)).toBeGreaterThan(far + 5);
    p.sees = false;
    p.pass(0.2);
    expect(p.beasts.about).toHaveLength(0);
  }, LONG);
});
