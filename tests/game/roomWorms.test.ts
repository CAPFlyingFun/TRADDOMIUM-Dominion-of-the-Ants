/** A worm in a room: it lies in the same place for both, goes by the fight of whoever has bitten it first, and both have bitten it dead. And one that is put to sleep lies there for both, whoever walks off, until it is somebody's, and then both see whose it is. */
import { describe, expect, it } from 'vitest';
import { nameOf as thingName, spanOf } from '../../src/game/ground/thingName';
import { BITS, LOOK } from '../../src/game/ground/things';
import { insectIdOf } from '../../src/game/life/names';
import { nameOf } from '../../src/game/insects/wild';
import { begin, FRAME, type Side } from './roomWormsRig';

describe('a worm in a room', () => {
  it('goes by the fight of whoever bites it first, dies of the bites of both, and both learn from it once', async () => {
    const { a, b, id, name, run } = await begin();
    expect(insectIdOf(name)).toBe(id);
    expect([a, b].filter((s) => s.phone.link.beasts.isMine(name))).toHaveLength(1);
    // In the very same moment.
    const place = 20, bites = (s: Side): void => { if (s.inner.foe !== null || s.inner.meet(id)) s.inner.bites(s.phone.body, { id, place }); };
    bites(a);
    bites(b);
    await run(1);
    const leading = [a, b].filter((s) => s.fight.isLeading(name)), other = leading[0] === a ? b : a;
    expect(leading).toHaveLength(1);
    expect(other.inner.foe?.guest).toBeDefined();
    const left = (s: Side): number => s.phone.link.wild.leftOf(name, s.phone.link.worldMs());
    expect(left(a)).toBeLessThan(1);
    expect(left(a)).toBeCloseTo(left(b), 2);
    let n = 1, t = 0;
    await run(60, () => {
      if ((t += FRAME / 1000) < 0.65 || left(a) <= 0) return;
      t = 0;
      n += 1;
      bites(a);
      bites(b);
    });
    expect(left(a)).toBe(0);
    expect(n).toBeGreaterThan(3);
    for (const s of [a, b]) {
      expect(s.happened.filter((h) => (h as { who: string }).who === s.phone.link.me)).toHaveLength(1);
      expect(s.phone.link.stock.left(name, s.phone.link.worldMs())).toBeGreaterThan(0);
    }
    expect(a.laid.length + b.laid.length).toBeGreaterThan(0);
  }, 120_000);

  it('is where the other phone has it, and goes on when that one leaves', async () => {
    const { a, b, id, name, run } = await begin();
    const walker = a.phone.link.beasts.isMine(name) ? a : b, other = walker === a ? b : a, far = (): number => Math.hypot(a.one(id)!.at.wx - b.one(id)!.at.wx, a.one(id)!.at.wz - b.one(id)!.at.wz);
    await run(2);
    expect(far()).toBeLessThan(0.5);
    walker.phone.link.close();
    await run(1);
    expect(other.phone.link.beasts.isMine(name)).toBe(true);
  }, 60_000);
});

describe('a worm that is put to sleep in a room', () => {
  const LEAVES = Array.from({ length: 40 }, (_, i) => i);
  const asleep = (s: Side, name: string): boolean => s.phone.link.drowsy.depth(name, s.phone.link.worldMs(), s.phone.link.settings.now) === 2;
  /** One of them stings it until it sleeps. */
  const put = async () => {
    const all = await begin({ knockPower: 10, tameSpeed: 10, wildHighest: 1 }), { a, id, name, run } = all, sting = (): void => a.phone.link.ask({ ask: 'ability', id: 'sting', does: 'does', target: { on: name, place: 32, at: spotOn(a, id, 32) }, stamina: 1 });
    if (a.inner.foe !== null || a.inner.meet(id)) a.inner.bites(a.phone.body, { id, place: 32 });
    await run(0.5);
    for (let i = 0; i < 5 && !asleep(a, name); i += 1) {
      sting();
      await run(4.2);
    }
    expect(asleep(a, name)).toBe(true);
    await run(2);
    return all;
  };
  const spotOn = ({ insects }: Side, id: string, place: number): [number, number, number] => {
    const { x, y, z } = insects.worms.jointsOf(id)!;
    return [x[place], y[place], z[place]];
  };
  const head = (s: Side, id: string): readonly number[] => spotOn(s, id, 1);
  const far = (p: readonly number[], q: readonly number[]): number => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  /** Dead leaves out of the ground right round her, into her inventory. */
  const collects = async (s: Side, run: (seconds: number) => Promise<void>, from: number, many: number): Promise<string[]> => {
    const span = spanOf(BITS), { wx, wz } = s.phone.body!.at, names = LEAVES.slice(from, from + many).map((i) => thingName(BITS, Math.floor(wx / span), Math.floor(wz / span), i));
    for (const thing of names) s.phone.link.ask({ ask: 'bag', does: 'in', thing, mg: 1, look: LOOK.leaf });
    await run(0.6);
    return names.filter((n) => s.phone.link.life.bag?.some((i) => i.name === n));
  };
  const feeds = (s: Side, name: string, gives: string): void => s.phone.link.ask({ ask: 'knock', who: name, generation: 0, does: 'food', gives });

  it('lies still in the same place for both, whoever leaves it alone, and the other one goes on with it when she is gone', async () => {
    const { a, b, id, name, run } = await put();
    expect(asleep(b, name)).toBe(true);
    const lay = [head(a, id), head(b, id)];
    expect(far(lay[0], lay[1])).toBeLessThan(1);
    // The host has heard where it lies: by its middle.
    const spot = a.phone.link.drowsy.written(name)!.spot!;
    expect(far([spot.x, spot.y, spot.z], spotOn(a, id, 32))).toBeLessThan(3);
    // Her fight has nothing more to do with it, and it lies there all the same.
    (a.fight as unknown as { leave(): void }).leave();
    await run(3);
    expect(a.inner.foe).toBeNull();
    for (const [i, s] of [a, b].entries()) expect(far(head(s, id), lay[i])).toBeLessThan(0.5);
    for (const s of [a, b]) expect(s.insects.worms.led.get(id)?.limp).toBe(true);
    expect(a.phone.link.wild.isIn(name, a.phone.link.worldMs())).toBe(true);
    const walker = a.phone.link.beasts.isMine(name) ? a : b, other = walker === a ? b : a, was = head(other, id);
    walker.phone.link.close();
    await run(6);
    expect(other.phone.link.beasts.isMine(name)).toBe(true);
    expect(asleep(other, name)).toBe(true);
    expect(far(head(other, id), was)).toBeLessThan(0.5);
  }, 120_000);

  it('is fed with leaves by both, no pebble and no honeydew, and lies there awake until she who fed it first claims it. Then both see it, and nobody can bite it', async () => {
    const { a, b, id, name, run, room } = await put();
    feeds(a, name, 'drop');
    await run(0.5);
    expect(a.phone.link.drowsy.written(name)?.attempt?.bag ?? []).toEqual([]);
    const own = () => room.host.save(room.t)?.recruited ?? [];
    const waits = () => a.phone.link.drowsy.isUnclaimed(name);
    for (let i = 0; i < 12 && !waits(); i += 1) {
      const s = i % 2 === 0 ? a : b, [leaf] = await collects(s, run, i, 1);
      expect(leaf, `leaf ${i}`).toBeDefined();
      feeds(s, name, leaf);
      await run(4.6);
      // What has been given is gone out of her inventory, and lies where nature had it.
      expect(s.phone.link.life.bag ?? []).toEqual([]);
      expect(s.phone.link.things.get(leaf)?.off).toBeUndefined();
    }
    await run(1);
    // Nobody's yet. On both phones it lies where it lay, and isn't limp any more.
    const where = (s: typeof a) => { const j = s.insects.worms.jointsOf(id)!; return [j.x[20], j.z[20]]; }, was = [where(a), where(b)];
    await run(4);
    expect([own(), a.insects.worms.led.get(id)?.limp, b.insects.worms.led.get(id)?.limp]).toEqual([[], false, false]);
    [where(a), where(b)].forEach(([x, z], i) => expect(Math.hypot(x - was[i][0], z - was[i][1])).toBeLessThan(0.6));
    expect([a, b].map((s) => s.phone.link.drowsy.claimOf(name)?.mine === true)).toEqual([true, false]);
    a.phone.link.ask({ ask: 'knock', who: name, generation: 0, does: 'claim' });
    await run(1);
    expect(own()).toHaveLength(1);
    expect(own()[0]).toMatchObject({ species: 'earthworm', born: { seat: name, generation: 0 } });
    const it = a.phone.link.hers.now?.[0];
    expect([it?.species, b.phone.link.hers.now?.length ?? 0]).toEqual(['earthworm', 0]);
    // Nobody has killed it, and no fight goes on with it.
    expect([a.laid, b.laid, a.inner.foe, b.inner.foe]).toEqual([[], [], null, null]);
    // Her phone walks it from now on.
    const at = { ...a.phone.body!.at }, ownId = it!.id;
    let t = 0;
    a.own = () => [{ name: ownId, at: { wx: at.wx + 3 + t, wz: at.wz } as never, height: a.phone.body!.height, up: { x: 0, y: 1, z: 0 }, forward: { x: 1, y: 0, z: 0 }, speed: 1, act: 'walks', since: 0, weary: 0, after: null, holds: false, inWeb: false }];
    for (let i = 0; i < 90; i += 1) {
      t += FRAME / 1000;
      await run(FRAME / 1000);
    }
    const seen = b.insects.worms.jointsOf(ownId);
    expect(seen?.shown).toBe(1);
    expect(Math.abs(seen!.x[0] - (at.wx + 3 + t))).toBeLessThan(1.2);
    expect(b.insects.worms.touch({ wx: seen!.x[20], wz: seen!.z[20] } as never, seen!.y[20], 1)).toBeNull();
    expect(b.insects.about.some((c) => nameOf(c.id) === name)).toBe(false);
    expect(insectIdOf(name)).toBe(id);
  }, 240_000);

  it('wakes up as wild as before when nobody feeds it, and goes about again', async () => {
    const { a, name, run } = await put();
    (a.fight as unknown as { leave(): void }).leave();
    a.phone.link.requestSettings({ sleepFade: 5 });
    await run(200);
    expect(asleep(a, name)).toBe(false);
    const id = insectIdOf(name)!;
    expect(a.insects.worms.led.get(id)?.limp ?? false).toBe(false);
    expect(a.phone.link.wild.leftOf(name, a.phone.link.worldMs())).toBeGreaterThan(0.5);
  }, 240_000);
});
