/** Knocking an animal out in a room, feeding it together and winning it over: one animal has one owner and one name for ever, and nothing is given twice. And what somebody has won over is seen by all, and is there again after the room was closed. */
import { beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { START } from '../../src/game/world/start';
import type { Recruited } from '../../src/game/life/recruited';
import { fromPieces, toPieces } from '../../src/game/net/keeping';
import { HEIR, Knocks } from '../../src/game/knock/Knocks';
import { takesOf } from '../../src/game/knock/numbers';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { Wilds } from '../../src/game/wild/Wilds';
import { DROP } from '../../src/game/tame/contract';
import { beside, makeBodies, seatAt, Wilderness, YOUNG, type Field } from './roomBeastsRig';

const FIELD = world(START.wx + 700, START.wz + 700);
const FIELD_SPOT = { x: FIELD.wx, y: 200, z: FIELD.wz };
beforeAll(makeBodies);

/** So quick is it all here: a sting is worth a hundred, and it is hungry again at once. */
const QUICK = { knockPower: 5, tameSpeed: 10 };

interface Sleeper { readonly w: Wilderness; readonly all: readonly Field[]; readonly name: string }
/** Some players in a ring round one, and it sleeps by their stings: the last is by the one of this number. */
async function asleep(players = 2, last = 0, species: Parameters<typeof seatAt>[0] = 'wolf-spider'): Promise<Sleeper> {
  const w = new Wilderness(), seat = seatAt(species, beside(FIELD, 6)), all = Array.from({ length: players }, (_, i) => w.field(`p-player${i}`, { settings: QUICK }));
  w.lives.push(seat);
  await w.goes(600);
  all.forEach((f, i) => w.puts(f, beside(FIELD, i, 0)));
  await w.goes(1500);
  const { name } = seat, sleeps = (): boolean => all[0].phone.link.drowsy.depth(name, all[0].phone.link.worldMs(), all[0].phone.link.settings.now) === 2;
  for (let n = 0; n < 200 && !sleeps(); n += 1) {
    w.heals();
    // First everybody else, and then she whose it is to be: hers is the last of it.
    for (const f of [...all.filter((_, i) => i !== last), all[last]]) {
      const m = f.of(name);
      if (m === null) continue;
      w.puts(f, beside(m.at, 0.4, 0.3 * all.indexOf(f)));
      f.bites(name, 5, 'sting');
      await w.goes(60);
    }
    await w.goes(1200);
  }
  expect(sleeps()).toBe(true);
  await w.goes(900);
  for (const f of all) w.puts(f, beside(f.of(name)!.at, 1, 0.5 * all.indexOf(f)));
  await w.goes(200);
  return { w, all, name };
}
const attemptOf = (w: Wilderness, name: string) => (w.host as unknown as { knocks: { drowsy: { written(n: string): { attempt?: { by?: string; ate: number; trust: number; fed?: readonly (readonly [string, number])[] } } | null } } }).knocks.drowsy.written(name)?.attempt;
const ownIn = (w: Wilderness): readonly Recruited[] => (w.host.save(w.t)?.recruited ?? []);
/** She has as much in her second stomach as goes in. */
const fills = (w: Wilderness, f: Field, amount = 400): void => {
  const { crop } = w.member(f).life as unknown as { crop: { kind: string; amount: number }[] };
  crop.length = 0;
  crop.push({ kind: 'honeydew', amount });
};
const feeds = (f: Field, name: string): void => f.phone.link.ask({ ask: 'knock', who: name, generation: 0, does: 'food', gives: DROP });
const cropOf = (w: Wilderness, f: Field): number => (w.member(f).life as unknown as { crop: { amount: number }[] }).crop.reduce((n, { amount }) => n + amount, 0);

const slowly = (w: Wilderness): void => {
  const host = w.host as unknown as { settings: Record<string, number> };
  host.settings = { ...host.settings, tameSpeed: 0.01 };
};

describe('one that is knocked out by several', () => {
  it('will be whose dose put it to sleep, sleeps for all, and everybody’s food counts', async () => {
    const { w, all: [anna, ben], name } = await asleep(2, 1);
    expect(attemptOf(w, name)?.by).toBe('p-player1');
    // Each phone knows it only of itself, and nobody hears anybody's id.
    const seen = (f: Field) => f.phone.link.drowsy.written(name)?.attempt;
    expect([seen(anna)?.mine, seen(anna)?.helps]).toEqual([undefined, true]);
    expect([seen(ben)?.mine, seen(ben)?.helps]).toEqual([true, undefined]);
    expect(JSON.stringify(seen(anna))).not.toContain('p-player');
    fills(w, anna);
    fills(w, ben);
    // Both in the same moment, over and over, and more than it can take at once.
    let owned = ownIn(w);
    for (let n = 0; n < 400 && owned.length === 0; n += 1) {
      if (n % 5 === 0) fills(w, anna);
      if (n % 5 === 0) fills(w, ben);
      feeds(anna, name);
      feeds(ben, name);
      await w.goes(400);
      w.heals();
      owned = ownIn(w);
    }
    expect(owned).toHaveLength(1);
    expect(owned[0]).toMatchObject({ id: 'o:1', owner: 'p-player1', species: 'wolf-spider', born: { seat: name, generation: 0 } });
    await w.goes(500);
    expect(anna.phone.link.hers.now ?? []).toEqual([]);
    expect(ben.phone.link.hers.now).toHaveLength(1);
    // Nobody sits there any more, and nobody can win it over again, feed it or bite it.
    for (const f of [anna, ben]) expect(f.isUp(name)).toBe(false);
    const had = cropOf(w, anna);
    feeds(anna, name);
    feeds(ben, name);
    await w.goes(400);
    expect(ownIn(w)).toHaveLength(1);
    expect(cropOf(w, anna)).toBe(had);
    // Both saw it, and neither saw it die.
    expect([...anna.happened, ...ben.happened].some(({ what }) => what === 'felled')).toBe(false);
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
    const { fed } = attemptOf(w, name)!;
    expect(fed!.every(([who]) => who === 'p-player0')).toBe(true);
    expect(anna.words).toContain('There is plenty of food before it');
  }, 120_000);

  it('goes to whoever has fed it most when the one it was to be has left for good, and not a moment sooner', async () => {
    const { w, all: [anna, ben, cat], name } = await asleep(3, 0);
    for (const f of [anna, ben, cat]) fills(w, f);
    // Slowly now, so that there is time enough.
    slowly(w);
    feeds(ben, name);
    await w.goes(100);
    feeds(cat, name);
    await w.goes(100);
    feeds(ben, name);
    await w.goes(100);
    anna.phone.link.close();
    await w.goes(60_000);
    expect(attemptOf(w, name)?.by).toBe('p-player0');
    await w.goes(HEIR - 50_000);
    const attempt = attemptOf(w, name);
    if (attempt === undefined) throw new Error('it woke up');
    expect(attempt.by).toBe('p-player1');
    expect(ben.phone.link.drowsy.written(name)?.attempt?.mine).toBe(true);
  }, 240_000);
});

describe('two stings in the same moment', () => {
  it.each(['sting', 'word'])('of which the first was enough, or word of where it lies before the host has looked: it can be won over all the same, and by her whose that was (%s)', (by) => {
    const wild = new Wilds(), name = seatAt('ant-mimic', FIELD).name, settings = { ...DEFAULT_SETTINGS, ...YOUNG }, now = wild.who(name, settings)!, her = { kind: 'worker', growth: 1 } as const;
    const knocks = new Knocks({ wild, settings: () => settings, holds: () => null, given: () => {}, noRoom: () => '', tells: () => {}, sleeps: () => {}, won: () => true, leaves: () => {}, no: () => {}, isHere: () => true });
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
    expect(knocks.drowsy.written(name)?.attempt?.by).toBe('p-anna01');
  });
});

describe('one that is somebody’s own', () => {
  it('is there again after the room was closed, with its number, its points and its owner, and nobody else has it', async () => {
    const { w, all: [anna, ben], name } = await asleep(2, 0);
    for (let n = 0; n < 400 && ownIn(w).length === 0; n += 1) {
      fills(w, anna);
      feeds(anna, name);
      await w.goes(400);
      w.heals();
    }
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
    for (let n = 0; n < 400 && ownIn(w).length === 0; n += 1) {
      fills(w, anna);
      feeds(anna, name);
      await w.goes(400);
      w.heals();
    }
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
