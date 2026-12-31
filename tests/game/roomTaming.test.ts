/** Knocking an animal out in a room, feeding it together and winning it over: one animal has one owner and one name for ever, and nothing is given twice. And what somebody has won over is seen by all, and is there again after the room was closed. */
import { beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { fromPieces, toPieces } from '../../src/game/net/keeping';
import { Knocks } from '../../src/game/knock/Knocks';
import { takesOf } from '../../src/game/knock/numbers';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { Wilds } from '../../src/game/wild/Wilds';
import { beside, makeBodies, seatAt, YOUNG, type Field } from './roomBeastsRig';
import { asleep, claims, cropOf, feeds, FIELD, FIELD_SPOT, fills, ownIn, slowly, tames, writtenOf } from './roomTamingRig';

beforeAll(makeBodies);

describe('one that is knocked out by several', () => {
  it('sleeps for all, everybody’s food counts, and nobody is told who has done what by her own id', async () => {
    const { w, all: [anna, ben], name } = await asleep(2, 1), seen = (f: Field) => f.phone.link.drowsy.written(name)?.attempt;
    // Both have stung it, and it is nobody's yet.
    expect([seen(anna)?.mine, seen(ben)?.mine, seen(anna)?.whose, writtenOf(w, name)?.attempt?.by]).toEqual([true, true, undefined, undefined]);
    slowly(w);
    fills(w, ben);
    feeds(ben, name);
    await w.goes(300);
    expect([seen(anna)?.whose, seen(ben)?.whose, seen(anna)?.bag]).toEqual([ben.phone.link.me, ben.phone.link.me, seen(ben)?.bag]);
    expect(JSON.stringify([anna, ben].map((f) => f.phone.link.drowsy.written(name)))).not.toContain('p-player');
    expect(writtenOf(w, name)?.parts?.map(({ who, food, torpor }) => [who, food, (torpor ?? 0) > 0])).toEqual([['p-player0', undefined, true], ['p-player1', 1, true]].sort((x, y) => (writtenOf(w, name)!.parts![0].who === x[0] ? -1 : writtenOf(w, name)!.parts![0].who === y[0] ? 1 : 0)));
  }, 240_000);

  it('takes from nobody what it doesn’t get: whoever stands far off, or after it is full', async () => {
    const { w, all: [anna, ben], name } = await asleep(2, 0);
    fills(w, anna);
    fills(w, ben);
    w.puts(ben, beside(FIELD, 200));
    await w.goes(200);
    const had = cropOf(w, ben);
    feeds(ben, name);
    await w.goes(300);
    expect(cropOf(w, ben)).toBe(had);
    expect(ben.words).toContain('Get closer to it');
    slowly(w);
    for (let i = 0; i < 60; i += 1) { fills(w, anna); feeds(anna, name); await w.goes(60); }
    expect(writtenOf(w, name)!.parts!.filter(({ food = 0 }) => food > 0).map(({ who }) => who)).toEqual(['p-player0']);
    expect(anna.words).toContain('There is plenty of food before it');
  }, 120_000);

});

describe('two stings in the same moment', () => {
  it.each(['sting', 'word'])('of which the first was enough, or word of where it lies before the host has looked: it can be won over all the same (%s)', (by) => {
    const wild = new Wilds(), name = seatAt('ant-mimic', FIELD).name, settings = { ...DEFAULT_SETTINGS, ...YOUNG }, now = wild.who(name, settings)!, her = { kind: 'worker', growth: 1 } as const;
    const knocks = new Knocks({ wild, settings: () => settings, holds: () => null, given: () => {}, noRoom: () => '', tells: () => {}, sleeps: () => {}, won: () => true, leaves: () => {}, no: () => {}, whereIs: () => FIELD_SPOT });
    let ms = 1000;
    const { most } = takesOf(now, settings)!;
    // So many that what is coming on is enough by itself, and nobody looks at it until it has.
    while ((knocks.drowsy.written(name)?.torpor ?? 0) < most * 0.8) knocks.dosed('p-anna01', her, 'sting', name, FIELD_SPOT, ms += 200);
    expect(knocks.drowsy.written(name)?.slept).toBeUndefined();
    ms += 5000;
    expect(knocks.drowsy.of(name, ms, settings)?.asleep).toBe(true);
    // Another sting, or word of where it lies: whichever is first.
    if (by === 'sting') knocks.dosed('p-ben001', her, 'sting', name, FIELD_SPOT, ms);
    else knocks.lies(name, 0, { ...FIELD_SPOT, x: FIELD_SPOT.x + 3 }, ms);
    expect([knocks.drowsy.written(name)?.attempt?.trust, knocks.drowsy.written(name)?.parts?.map(({ who }) => who)]).toEqual([0, by === 'sting' ? ['p-anna01', 'p-ben001'] : ['p-anna01']]);
  });
});

describe('one that is somebody’s own', () => {
  it('is there again after the room was closed, with its number, its points and its owner, and nobody else has it', async () => {
    const { w, all: [anna, ben], name } = await asleep(2, 0);
    await tames(w, [anna], name);
    claims(anna, name);
    await w.goes(400);
    await w.goes(500);
    const [it] = ownIn(w), save = w.host.save(w.t)!;
    const back = fromPieces(new Map(Object.entries(toPieces(save, () => false, true))));
    w.restart(back);
    await w.goes(4000);
    expect(anna.phone.link.status.state).toBe('online');
    expect(anna.phone.link.hers.now?.map(({ id, points, life, name: called }) => [id, points, life.level, called])).toEqual([[it.id, it.points, it.life.level, it.name]]);
    expect(ben.phone.link.hers.now ?? []).toEqual([]);
    expect(ownIn(w)).toHaveLength(1);
    // Ben can neither name it nor spend its points nor let it go.
    ben.phone.link.ask({ ask: 'names', who: it.id, name: 'Mine' });
    ben.phone.link.ask({ ask: 'frees', who: it.id });
    ben.phone.link.ask({ ask: 'train', who: it.id, on: { health: 1 } });
    await w.goes(400);
    expect(ownIn(w)[0]).toMatchObject({ id: it.id, name: it.name, points: it.points, owner: 'p-player0' });
  }, 240_000);

  it('is seen by the others where its player has it, and is gone with her and there with her again', async () => {
    const { w, all: [anna, ben], name } = await asleep(2, 0);
    await tames(w, [anna], name);
    claims(anna, name);
    await w.goes(400);
    const [it] = ownIn(w), { link } = anna.phone, spot = { ...anna.body.at };
    // Her phone walks it: here round and round beside her, as `companions/` would.
    let t = 0;
    anna.also = () => {
      const at = beside(world(spot.wx, spot.wz), 6 * Math.cos(t), 6 * Math.sin(t));
      return [{ name: it.id, at, height: anna.body.height, up: { x: 0, y: 1, z: 0 }, forward: { x: -Math.sin(t), y: 0, z: Math.cos(t) }, speed: 6, act: 'walks', since: t % 5, weary: 0, after: null, holds: false, inWeb: false }];
    };
    const walks = (): void => { t += 1 / 60; };
    await w.goes(3000, walks);
    const seen = ben.of(it.id);
    expect(seen).not.toBeNull();
    expect(seen!.species).toBe('wolf-spider');
    expect(Math.hypot(seen!.at.wx - spot.wx, seen!.at.wz - spot.wz)).toBeCloseTo(6, 0);
    expect(ben.phone.link.beasts.ownOf(it.id)).toMatchObject({ name: it.name, by: link.me, seat: name });
    // He can't walk it.
    expect((w.host as unknown as { herd: { walkerOf(n: string): string | null } }).herd.walkerOf(it.id)).toBe(link.me);
    // Her phone is in her pocket for a while, and then she is back.
    anna.phone.asleep = true;
    await w.goes(4500);
    expect(ben.of(it.id)).toBeNull();
    anna.phone.asleep = false;
    await w.goes(6000, walks);
    expect(ben.of(it.id)).not.toBeNull();
  }, 240_000);
});
