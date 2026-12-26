/** Lying down and sleeping: what the button does, what gets her up, what it is worth, and what others see of it. */
import { describe, expect, it } from 'vitest';
import { rateOf } from '../../src/game/ants/stamina';
import { MARCH, RUSH } from '../../src/game/ants/paces';
import type { Life } from '../../src/game/life/life';
import { numberOf } from '../../src/game/life/stats';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { fromWire, newWirePose, readPose, toWire, writePose } from '../../src/game/net/pose';
import { place, push, rod, Walker } from './antsWorlds';
import { Room } from './netRig';

const DT = 1 / 60;
const press = push(0, 0, { rest: true }), nothing = push(0, 0);

describe('the button', () => {
  it('goes from standing to lying down, to sleeping, and up again', () => {
    const w = new Walker(place([])), all: string[] = [];
    for (let i = 0; i < 4; i += 1) {
      w.step(press, DT);
      all.push(w.body.repose);
      w.run(nothing, 1, DT);
    }
    expect(all).toEqual(['rest', 'sleep', 'up', 'rest']);
    expect([w.x, w.z]).toEqual([0, 0]);
  });

  it('works wherever her feet hold, and not in the air', () => {
    const up = new Walker(place([rod(0, 0, 1, 0, 40, 1, 0.3)]), 'worker', 0, 0, 0);
    up.run(push(0, 1, { pace: MARCH }), 1.5, DT);
    expect(up.y).toBeGreaterThan(3);
    const at = up.y;
    up.step(press, DT);
    up.run(nothing, 5, DT);
    expect(up.body.repose).toBe('rest');
    expect(up.y).toBeCloseTo(at, 0);
    const high = new Walker(place([]), 'flyer', 0, 30, 0);
    high.body.mode = 'air';
    high.step(press, DT);
    expect(high.body.repose).toBe('up');
  });
});

describe('getting up', () => {
  it('is at once from lying down, for anything she needs her feet or wings for', () => {
    for (const intent of [push(0, 1, { pace: RUSH }), push(0, 0, { jump: true }), push(0, 0, { fly: true })]) {
      const w = new Walker(place([]), 'flyer');
      w.step(press, DT);
      w.step(intent, DT);
      expect(w.body.repose).toBe('up');
      expect(w.body.speed > 0 || w.body.mode === 'air').toBe(true);
    }
  });

  it('takes her most of a second out of her sleep, and then she goes on', () => {
    const w = new Walker(place([]));
    w.step(press, DT);
    w.step(press, DT);
    expect(w.body.repose).toBe('sleep');
    w.run(push(0, 1, { pace: RUSH }), 0.6, DT);
    expect([w.body.repose, w.z]).toEqual(['up', 0]);
    w.run(push(0, 1, { pace: RUSH }), 0.4, DT);
    expect(w.z).toBeGreaterThan(1);
  });
});

describe('what it is worth', () => {
  it('her breath comes back three and five times as fast, for every kind at every age', () => {
    for (const kind of ['worker', 'soldier', 'flyer'] as const) for (const growth of [0, 0.4, 1]) {
      const w = new Walker(place([]), kind);
      Object.assign(w.body, { growth, stamina: 0.1 });
      const inASecond = (): number => {
        const had = w.body.stamina;
        w.run(nothing, 1, DT);
        return (w.body.stamina - had) * 100;
      };
      const standing = inASecond();
      expect(standing).toBeCloseTo(numberOf(kind, 'recovers', growth), 6);
      w.step(press, 1e-9);
      expect(inASecond()).toBeCloseTo(standing * 3, 5);
      w.step(press, 1e-9);
      expect(inASecond()).toBeCloseTo(standing * 5, 5);
      expect(rateOf(w.body, 'none', DEFAULT_SETTINGS)).toBe(0);
    }
  });
});

describe('to others', () => {
  const lifeOf = (r: Room, player: string): Life => (r.host as unknown as { members: Map<string, { life: Life }> }).members.get(player)!.life;

  it('is sent with her pose, and doesn’t get in the way of anything else in it', () => {
    const w = new Walker(place([])), wire = newWirePose(), view = new DataView(new ArrayBuffer(20));
    for (const repose of ['up', 'rest', 'sleep'] as const) for (const mode of ['surface', 'air', 'water'] as const) {
      toWire({ ...w.body, repose, mode }, 0.3, wire);
      writePose(view, 0, wire);
      const back = readPose(view, 0, newWirePose());
      expect(back).toEqual(wire);
      expect(fromWire(back)).toMatchObject({ mode, ...(repose === 'up' ? {} : { repose }) });
    }
  });

  it('they see her lie down, and she mends quicker asleep; but nobody sleeps on her feet', async () => {
    const r = new Room({ bornAs: 1 }), a = r.phone('p-anna'), b = r.phone('p-ben');
    await r.run(1500);
    a.body!.repose = 'sleep';
    await r.run(1000);
    expect(b.sees(a)?.repose).toBe('sleep');
    expect(a.corrections).toBe(0);
    const mends = async (): Promise<number> => {
      Object.assign(lifeOf(r, 'p-anna'), { health: 0.2, food: 1, water: 1 });
      await r.run(20_000);
      return lifeOf(r, 'p-anna').health - 0.2;
    };
    const asleep = await mends();
    a.body!.repose = 'up';
    await r.run(1000);
    expect(b.sees(a)?.repose).toBe('up');
    const standing = await mends();
    expect(asleep / standing).toBeCloseTo(1.5, 1);
    // A phone that says it sleeps while it runs isn't believed.
    a.drive.push = 1;
    await r.run(3000, () => { a.body!.repose = 'sleep'; a.body!.speed = Math.max(1, a.body!.speed); });
    expect(b.sees(a)?.repose).toBe('up');
  });
});
