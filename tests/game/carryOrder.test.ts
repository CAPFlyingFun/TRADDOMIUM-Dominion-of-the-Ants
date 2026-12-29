/** "Help me carry" (Joshua, 2026-12-29), for real: nestmates and guardians round a hatchling, the real ground with what lies on it, the host, and in a room two phones. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { mostFor } from '../../src/game/carry/weight';
import { clearCockpit } from '../../src/game/controls/cockpit';
import type { Hunt } from '../../src/game/fight/contract';
import type { Load } from '../../src/game/ground/load';
import { LOOK } from '../../src/game/ground/things';
import type { AimAt } from '../../src/game/orders/contract';
import { NOBODY_TO_CARRY } from '../../src/game/orders/rules';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { gapOf, HELPED, offHome, Room, site, type Phone } from './carryRig';

vi.setConfig({ testTimeout: 90_000 });
beforeAll(() => clearCockpit());
afterEach(() => clearCockpit());

/** What a hatchling Soldier lifts, and what one of her nestmates does. */
const HERS = mostFor({ kind: 'soldier', growth: 0 }, DEFAULT_SETTINGS), THEIRS = mostFor('worker', DEFAULT_SETTINGS);
const COMES = 40;
/** A scrap of leaf that takes two workers, or her and two of them. */
const leafFor = (p: Phone): Load => p.things((l) => l.look === LOOK.leaf && l.mg > THEIRS * 1.5 && l.mg < THEIRS * 1.9 && l.mg > HERS + THEIRS)[0];
const far = (a: { wx: number; wz: number }, b: { wx: number; wz: number }): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);
const isUp = (p: Phone, load: Load): boolean => p.loads.liftingOf(load)?.up === true && p.by(load.name).length > 0;
const spotAt = (p: Phone, at: WorldPoint): AimAt => ({ sort: 'spot', name: '', title: '', at: v3(at.wx, p.detail.heightAt(at), at.wz) });
const helping = (p: Phone): number => p.colony.hands.helping.size;
const go = async (p: Phone, x: number, z: number, seconds: number): Promise<void> => {
  p.goes = { x, z };
  await p.world.run(seconds);
  p.goes = null;
};

/** She is alone with six of her nestmates. */
async function alone(): Promise<{ r: Room; p: Phone; leaf: Load }> {
  const r = new Room(true), p = await r.join('p-anna');
  await r.run(2);
  expect(p.colony.ants()).toHaveLength(6);
  return { r, p, leaf: leafFor(p) };
}

describe('alone in a world, with her nestmates', () => {
  it('too heavy for her: as many as it takes and one to spare come, lift it with her, go where she goes and let go when she does', async () => {
    const { r, p, leaf } = await alone();
    await p.grab(leaf);
    expect(p.loads.lacks).toEqual({ has: 1, needs: 3 });
    // The line at the top with its button says so, and nothing else does.
    expect(p.words).toEqual([]);
    expect(await p.carry(leaf)).toBe('3 nestmates coming to help carry the leaf scrap');
    expect(await r.until(() => p.loads.lacks === null, COMES)).toBeLessThan(COMES);
    expect([p.by(leaf.name)[0], p.loads.bound, isUp(p, leaf)]).toEqual([p.link.me, true, true]);
    const from = { ...p.placeOf(leaf.name)! };
    await go(p, 1, 0.3, 6);
    const now = { ...p.placeOf(leaf.name)! };
    expect(far(from, now)).toBeGreaterThan(20);
    // All of them are round it, each at her own place.
    const at = p.others.filter(({ id }) => p.by(leaf.name).includes(id)).map((o) => p.loads.poseOf(o).at);
    expect(at.length).toBeGreaterThanOrEqual(2);
    for (const a of at) expect(far(a, now)).toBeLessThan(leaf.size + 1.6);
    for (const [i, a] of at.entries()) for (const b of at.slice(i + 1)) expect(far(a, b)).toBeGreaterThan(0.3);
    // She lets go of it, and after a moment so do they, and it lies there.
    p.loads.press(p.link.settings.now);
    expect(await r.until(() => p.by(leaf.name).length === 0, 8)).toBeLessThan(8);
    await r.run(3);
    expect([helping(p), p.colony.ants().some(({ id }) => p.loads.loadOf(id) !== null)]).toEqual([0, false]);
    expect(far(p.placeOf(leaf.name)!, now)).toBeLessThan(3);
    expect(Math.abs(gapOf(p, leaf, p.placeOf(leaf.name)!))).toBeLessThan(0.05);
  });

  it('only pointed at, they lift it and wait: for her to take it, and from then on she steers', async () => {
    const { r, p, leaf } = await alone(), was = leaf.home;
    await p.carry(leaf);
    expect(await r.until(() => isUp(p, leaf), COMES)).toBeLessThan(COMES);
    await r.run(6);
    expect(far(p.placeOf(leaf.name)!, was)).toBeLessThan(0.5);
    expect([p.link.things.get(leaf.name)?.for, p.by(leaf.name).includes(p.link.me)]).toEqual([p.link.me, false]);
    await p.grab(leaf);
    expect(p.by(leaf.name)[0]).toBe(p.link.me);
    expect(p.words.at(-1)).toMatch(/ants carry it\. You steer/);
    const from = { ...p.placeOf(leaf.name)! };
    await go(p, -1, 1, 5);
    expect(far(p.placeOf(leaf.name)!, from)).toBeGreaterThan(14);
  });

  it('or for her to say where to: there, and then they have their own day again', async () => {
    const { r, p, leaf } = await alone();
    await p.carry(leaf);
    expect(await r.until(() => isUp(p, leaf), COMES)).toBeLessThan(COMES);
    const to = world(leaf.home.wx + 20, leaf.home.wz - 12);
    expect(await p.tells({ order: 'move', aim: spotAt(p, to) })).toMatch(/on their way there/);
    expect(await r.until(() => p.by(leaf.name).length === 0, 30)).toBeLessThan(30);
    await r.run(3);
    const lies = p.placeOf(leaf.name)!;
    expect(far(lies, to)).toBeLessThan(5);
    expect(Math.abs(gapOf(p, leaf, lies))).toBeLessThan(0.05);
    expect(helping(p)).toBe(0);
  });

  it('or home: food they bring into the store, and there it counts', async () => {
    const { r, p } = await alone(), [seed] = p.things((l) => l.look === LOOK.seed && l.mg > 2);
    await p.carry(seed, { food: true });
    expect(await r.until(() => isUp(p, seed), COMES)).toBeLessThan(COMES);
    await p.tells({ order: 'gather' });
    expect(await r.until(() => p.link.things.get(seed.name)?.in === site.name && p.by(seed.name).length === 0, 90)).toBeLessThan(90);
  });

  it('they let go when they are told something else, when nobody takes it, and when one is called to a fight', async () => {
    const { r, p, leaf } = await alone();
    await p.carry(leaf);
    expect(await r.until(() => isUp(p, leaf), COMES)).toBeLessThan(COMES);
    await p.tells({ order: 'follow' });
    await r.run(1);
    expect([p.by(leaf.name), helping(p)]).toEqual([[], 0]);
    // Who comes along with her comes at once.
    await p.carry(leaf);
    expect(await r.until(() => isUp(p, leaf), COMES)).toBeLessThan(COMES);
    // Something is to be bitten, and whoever goes along with her goes for it.
    const on = new Set<string>(), at = offHome(45, -10);
    const hunt: Hunt = {
      prey: 'i:earthworm:1.1.1', why: 'called', most: 6, cling: (body, who) => far(body.at, at) < 0.6 && on.add(who).size > 0, toward: () => v3(at.wx, p.detail.heightAt(at), at.wz), leave: (who) => void on.delete(who),
    };
    p.hunt = hunt;
    expect(await r.until(() => p.by(leaf.name).length === 0, 5)).toBeLessThan(5);
    expect(await r.until(() => on.size > 0, 25)).toBeLessThan(25);
    // It is over, and what they were told is still to be done.
    p.hunt = null;
    expect(await r.until(() => isUp(p, leaf), COMES)).toBeLessThan(COMES);
    expect(await r.until(() => p.by(leaf.name).length === 0, 75)).toBeLessThan(75);
    await r.run(2);
    expect(helping(p)).toBe(0);
  });

  it('a pebble they carry on the side of the anthill rolls down it when the last of them lets go', async () => {
    const { r, p } = await alone(), stones = p.things((l) => l.look === LOOK.stone && l.mg > HERS * 1.5 && l.mg < HERS + THEIRS && l.size < 0.4);
    let went = 0;
    for (const stone of stones.slice(0, 3)) {
      p.stand(world(stone.home.wx + 2, stone.home.wz));
      await p.grab(stone);
      if (p.by(stone.name).length === 0) continue;
      await p.carry(stone);
      expect(await r.until(() => p.loads.lacks === null, COMES), stone.name).toBeLessThan(COMES);
      p.stand(offHome(13, 3), Math.PI / 2);
      await r.run(1);
      p.loads.press(p.link.settings.now);
      await r.run(1);
      const from = { ...p.placeOf(stone.name)! };
      expect(await r.until(() => p.by(stone.name).length === 0, 8)).toBeLessThan(8);
      expect(await r.until(() => p.link.things.get(stone.name)?.lies === true, 6)).toBeLessThan(6);
      await r.run(0.5);
      const lies = p.placeOf(stone.name)!;
      expect(Math.abs(gapOf(p, stone, lies)), stone.name).toBeLessThan(0.05);
      went = Math.max(went, far(from, lies));
    }
    expect(went).toBeGreaterThan(1.5);
  });

  it('nobody comes when nobody is near, and she hears where there are some', async () => {
    const { r, p } = await alone(), away = offHome(240, 60);
    p.stand(away);
    await r.run(1);
    let it: Load | null = null;
    for (const load of p.things((l) => l.mg > HERS * 1.5 && l.mg < HERS * 8, away, 60).slice(0, 6)) {
      it ??= (await p.grab(load), p.loads.lacks !== null) ? load : null;
    }
    expect(it).not.toBeNull();
    expect(await p.carry(it!)).toBe(NOBODY_TO_CARRY);
  });
});

describe('those who go with her while she is young', () => {
  it('do the same, and are back with her when it is done', async () => {
    const r = new Room(true, 0.3), p = await r.join('p-anna', { settings: { ...HELPED, colonyWorkers: 0, guardWorkers: 2, guardMajors: 1 } });
    await r.run(2);
    expect(p.guards.ants()).toHaveLength(3);
    const leaf = p.things((l) => l.look === LOOK.leaf && l.mg > mostFor(p.her, DEFAULT_SETTINGS) + THEIRS * 0.5 && l.mg < THEIRS * 1.9)[0];
    await p.grab(leaf);
    expect(p.loads.lacks).not.toBeNull();
    expect(await p.carry(leaf, { who: 'guardians' })).toMatch(/guardian.* help carry/);
    expect(await r.until(() => p.loads.lacks === null, 15)).toBeLessThan(15);
    const from = { ...p.placeOf(leaf.name)! };
    await go(p, 1, 0, 5);
    expect(far(p.placeOf(leaf.name)!, from)).toBeGreaterThan(18);
    p.loads.press(p.link.settings.now);
    expect(await r.until(() => p.by(leaf.name).length === 0, 8)).toBeLessThan(8);
    await r.run(3);
    for (const { doing } of p.guards.doings) expect(['follows', 'escorts']).toContain(doing);
    for (const { body } of p.guards.doings) expect(far(body.at, p.her.at)).toBeLessThan(12);
  });
});

describe('in a room', () => {
  it('nestmates that another phone walks help her all the same, and both see it in one place', async () => {
    const r = new Room(false), walks = await r.join('p-anna'), p = await r.join('p-ben', { at: offHome(58, 26) });
    await r.run(2);
    expect([walks.colony.ants().length, p.colony.ants().length, p.link.matesAbout().length]).toEqual([6, 0, 6]);
    const leaf = leafFor(p);
    await p.grab(leaf);
    expect(await p.carry(leaf)).toMatch(/nestmates coming to help/);
    expect(await r.until(() => p.loads.lacks === null, COMES)).toBeLessThan(COMES);
    // Whoever asked steers, on both phones.
    expect([p.by(leaf.name)[0], walks.by(leaf.name)[0]]).toEqual([p.link.me, p.link.me]);
    const from = { ...p.placeOf(leaf.name)! };
    await go(p, 1, 0.4, 5);
    expect(far(p.placeOf(leaf.name)!, from)).toBeGreaterThan(14);
    await r.run(1);
    expect(far(p.placeOf(leaf.name)!, walks.placeOf(leaf.name)!)).toBeLessThan(0.05);
    p.loads.press(p.link.settings.now);
    expect(await r.until(() => p.by(leaf.name).length === 0, 8)).toBeLessThan(8);
    await r.run(4);
    expect(helping(walks)).toBe(0);
    const [a, b] = [p, walks].map((q) => q.placeOf(leaf.name)!);
    expect(Math.hypot(a.wx - b.wx, a.height - b.height, a.wz - b.wz)).toBeLessThan(0.01);
    expect(Math.abs(gapOf(p, leaf, a))).toBeLessThan(0.05);
  });
});
