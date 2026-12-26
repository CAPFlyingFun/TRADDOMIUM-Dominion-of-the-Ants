/** A world of one's own is there again the next time, as it was left. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { arrive } from '../../src/game/ants/arrive';
import { newBody, type AntPose } from '../../src/game/ants/body';
import type { RoomSave } from '../../src/game/net/Host';
import { Host } from '../../src/game/net/Host';
import { KEEP_MS, openLocalWorld, type Identity, type WorldLink } from '../../src/game/net/link';
import { spotOf } from '../../src/game/net/things';
import { newHit } from '../../src/game/ground/surface';
import { LAY } from '../../src/game/ground/things';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { birthSpot } from '../../src/game/nest/site';
import { START } from '../../src/game/world/start';
import { OX, OZ, pebble, place, rod } from './antsWorlds';

const me: Identity = { playerId: 'p-anna', name: 'Anna', kind: 'flyer' };
const breathe = async (): Promise<void> => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};
let clock = 0, day = 0;
beforeEach(() => {
  clock = 1000;
  day = 1_800_000_000_000;
  vi.stubGlobal('performance', { now: () => clock });
  vi.spyOn(Date, 'now').mockImplementation(() => day + clock);
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const HOLD = [0, 0, 512, 0, 0, 0, 0, 0, 0, 0, 1];
const PEBBLE = '2.9999.-3580.3';
/** On a trunk, 40 cm up, head to the sky. */
const onTrunk: AntPose = { at: world(START.wx + 700, START.wz - 300), height: 240, up: v3(1, 0, 0), forward: v3(0, 1, 0), mode: 'surface', speed: 0 };

async function play(link: WorldLink, pose: AntPose, seconds: number): Promise<void> {
  for (let i = 0; i < seconds * 20; i += 1) {
    clock += 50;
    link.update(pose, 1);
    await breathe();
  }
}

/** Closed for `hours`, with the page and its clock started afresh. */
function later(hours: number): void {
  day += hours * 3_600_000 + clock;
  clock = 500;
}

describe('her own world', () => {
  it('is kept every few seconds and when it is left, and goes on from there after any time at all', async () => {
    const kept: RoomSave[] = [], keep = (w: RoomSave): void => void kept.push(JSON.parse(JSON.stringify(w)) as RoomSave);
    const first = openLocalWorld({ identity: me, settings: DEFAULT_SETTINGS, saved: null, keep });
    await first.ready;
    expect(first.stood).toBeNull();
    expect(Math.hypot(first.spawn.wx - birthSpot(0, 1).wx, first.spawn.wz - birthSpot(0, 1).wz), 'before the queen').toBeLessThan(0.05);
    await play(first, onTrunk, 12);
    expect(kept.length).toBe(Math.floor(12_000 / KEEP_MS));
    first.grab(PEBBLE, HOLD);
    await breathe();
    first.drop(spotOf(START.wx + 705, 200, START.wz - 300, v3(0, 1, 0), v3(0, 0, 1)));
    await breathe();
    expect(first.things.get(PEBBLE)?.at).toBeDefined();
    const age = first.worldMs();
    first.close();
    const n = kept.length;
    first.close();
    expect(kept.length).toBe(n);

    later(50);
    const again = openLocalWorld({ identity: { ...me, kind: 'worker' }, settings: { ...DEFAULT_SETTINGS, sprintSpeed: 30 }, saved: kept.at(-1), keep });
    await again.ready;
    await breathe();
    expect(again.spawn.wx).toBeCloseTo(onTrunk.at.wx, 2);
    expect(again.stood?.at.y).toBeCloseTo(240, 2);
    expect(again.stood?.up.x).toBeCloseTo(1, 2);
    expect(again.stood?.forward.y).toBeCloseTo(1, 2);
    expect(again.things.get(PEBBLE)?.at?.[1]).toBe(200 * 512);
    // The sun is where it was: her world waited for her.
    expect(Math.abs(again.worldMs() - age)).toBeLessThan(200);
    // Settings are kept apart, so what she comes with counts and not what the world was saved with.
    expect(again.settings.now.sprintSpeed).toBe(30);
    expect(again.status).toMatchObject({ state: 'solo', mayChangeSettings: true });
    again.close();
  });

  it('puts her on the ground if she was flying, and does not remember the test helpers', async () => {
    let kept: RoomSave | null = null;
    const link = openLocalWorld({ identity: me, settings: DEFAULT_SETTINGS, keep: (w) => { kept = w; } });
    await link.ready;
    const friend = link.guest?.({ playerId: 'helper-1', name: 'Helper', kind: 'flyer' }) as WorldLink;
    await friend.ready;
    await play(link, { ...onTrunk, mode: 'air', height: 900 }, 1);
    link.close();
    expect((kept as unknown as RoomSave).people.map((p) => p.player)).toEqual(['p-anna']);
    later(1);
    const again = openLocalWorld({ identity: me, settings: DEFAULT_SETTINGS, saved: kept });
    await again.ready;
    expect(again.stood).toBeNull();
    expect(again.spawn.wx).toBeCloseTo(onTrunk.at.wx, 2);
    again.close();
  });

  it('has room for several of hers, one at a time, each with her own place and life', async () => {
    let kept: RoomSave | null = null;
    const open = async (id: string, name: string): Promise<WorldLink> => {
      const link = openLocalWorld({ identity: { ...me, playerId: id, name }, settings: DEFAULT_SETTINGS, saved: kept, keep: (w) => { kept = JSON.parse(JSON.stringify(w)) as RoomSave; } });
      await link.ready;
      await breathe();
      return link;
    };
    const anna = await open('p-anna', 'Anna');
    await play(anna, onTrunk, 1);
    anna.close();
    const age = (kept as unknown as RoomSave).at;
    later(3);
    // Another of hers begins before the queen, and the first is not in the world meanwhile.
    const brick = await open('p-brick', 'Brick');
    expect([brick.stood, brick.others().length]).toEqual([null, 0]);
    await play(brick, { ...onTrunk, at: START, height: 10 }, 1);
    brick.close();
    expect((kept as unknown as RoomSave).people.map((p) => p.player).sort()).toEqual(['p-anna', 'p-brick']);
    expect((kept as unknown as RoomSave).at ?? 0).toBeGreaterThan(age ?? 0);
    later(3);
    const again = await open('p-anna', 'Cinder');
    expect(again.stood?.at.y).toBeCloseTo(240, 2);
    again.close();
    expect((kept as unknown as RoomSave).people.find((p) => p.player === 'p-anna')?.name).toBe('Cinder');
  });

  it('is a new one when what was kept is rubbish, and forgets what was moved if the ground is laid out anew', async () => {
    for (const saved of [undefined, null, 7, 'x', {}, { format: 9, people: [] }]) {
      const link = openLocalWorld({ identity: me, settings: DEFAULT_SETTINGS, saved });
      await link.ready;
      expect(Math.hypot(link.spawn.wx - birthSpot(0, 1).wx, link.spawn.wz - birthSpot(0, 1).wz), 'before the queen').toBeLessThan(0.05);
      link.close();
    }
    const host = new Host(0, { alone: true });
    const base = { format: 1, at: 5, bornAt: 0, creator: 'p-anna', settings: DEFAULT_SETTINGS, joined: 1, people: [], things: [{ name: PEBBLE, n: 1, at: [0, 0, 0, 0] }] };
    expect(host.save(1)).toBeNull();
    expect(new Host(9, { alone: true, saved: { ...base, lay: LAY } }).save(9)?.things).toHaveLength(1);
    expect(new Host(9, { alone: true, saved: { ...base, lay: LAY + 1 } }).save(9)?.things).toHaveLength(0);
  });
});

describe('arriving', () => {
  const hit = newHit();
  it('stands where she stood, and on the ground when that is gone', () => {
    const { surface } = place([rod(0, 0, 0, 0, 30, 0, 2)]);
    const stood = { at: v3(OX + 2, 12, OZ), up: v3(1, 0, 0), forward: v3(0, 1, 0) };
    const she = newBody('worker', world(OX + 2, OZ), 0);
    arrive(she, stood, surface);
    expect(she).toMatchObject({ height: 12, up: { x: 1 }, forward: { y: 1 }, mode: 'surface' });
    const bare = place([]).surface, other = newBody('worker', world(OX + 2, OZ), 0);
    arrive(other, stood, bare);
    expect(other).toMatchObject({ height: 0, up: { y: 1 } });
  });
  it('is never put inside anything', () => {
    const { surface } = place([rod(0, -1, 0, 0, 80, 0, 6), pebble(7, 0, 0, 3, 3, 3)]);
    const she = newBody('flyer', world(OX, OZ), 0);
    arrive(she, null, surface);
    expect(surface.nearest(she.at, she.height, hit).distance).toBeGreaterThan(-0.06);
    expect(Math.hypot(she.at.wx - OX, she.at.wz - OZ)).toBeLessThan(8);
  });
});
