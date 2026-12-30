/** "Move here" and "Stay" where the ground isn't what it seems: at the mouth of a nest, whose hole the height of the land knows nothing of, and on a tall stone. Whoever is told so stands there as near as she gets, and the phone goes on
 * (Joshua, 2026-12-29: the game stood still for good after he had carried a twig with six ants). */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { clearCockpit } from '../../src/game/controls/cockpit';
import { LOOK, STICK } from '../../src/game/ground/things';
import { v3 } from '../../src/game/vec';
import { HELPED, Room, type Phone } from './carryRig';

vi.setConfig({ testTimeout: 90_000 });
beforeAll(() => clearCockpit());
afterEach(() => clearCockpit());

const moveTo = (p: Phone, at: WorldPoint, over = 0): Promise<string> => p.tells({ order: 'move', aim: { sort: 'spot', name: '', title: '', at: v3(at.wx, p.detail.heightAt(at) + over, at.wz) } });
/** Round the mouth of her nest, and on the tallest stones about. */
function spots(p: Phone): WorldPoint[] {
  const { at, plan: { mouths: [m] } } = p.nest, out: WorldPoint[] = [];
  for (const r of [0.4, 1.2, 2, 2.8]) for (let k = 0; k < 6; k += 1) out.push(world(at.wx + m.at.x + r * Math.sin(k * 1.05 + r), at.wz + m.at.z + r * Math.cos(k * 1.05 + r)));
  return [...out, ...p.things((l) => l.look === LOOK.stone && l.size > 1).slice(0, 8).map(({ home: { wx, wz } }) => world(wx, wz))];
}

describe('told to be where the ground is not what it seems', () => {
  it('nestmates get as near as they can and stay there', async () => {
    const r = new Room(false), p = await r.join('p-anna');
    await r.run(2);
    for (const at of spots(p)) {
      await moveTo(p, at);
      await r.run(9);
    }
    expect(p.colony.ants()).toHaveLength(6);
  });

  it('and so do guardians', async () => {
    const r = new Room(false, 0.3), p = await r.join('p-anna', { settings: { ...HELPED, colonyWorkers: 0, guardWorkers: 2, guardMajors: 1 } });
    await r.run(2);
    for (const at of spots(p)) {
      await moveTo(p, at);
      await r.run(9);
    }
    expect(p.guards.ants()).toHaveLength(3);
  });

  it('told to stay, then called to a twig that takes six, which is let go of by the opening while she climbs on top: as Joshua did', async () => {
    const r = new Room(false), p = await r.join('p-anna');
    await r.run(2);
    const { at, plan: { mouths: [m] } } = p.nest, mouth = world(at.wx + m.at.x, at.wz + m.at.z), away = 1.6;
    for (const [i, twig] of p.things((l) => l.form === STICK && l.mg > 90 && l.mg < 200, mouth, 60).slice(0, 4).entries()) {
      const round = i * 1.6, by = (far: number): WorldPoint => world(mouth.wx + Math.sin(round) * far, mouth.wz + Math.cos(round) * far);
      p.stand(by(away));
      await p.tells({ order: 'follow' });
      await r.run(7);
      await p.tells({ order: 'stay' });
      await p.grab(twig);
      await p.carry(twig);
      await r.until(() => p.loads.lacks === null, 20);
      p.stand(by(2.2), round + Math.PI);
      await r.run(1);
      p.loads.press(p.link.settings.now);
      p.goes = { x: -Math.sin(round), z: -Math.cos(round) };
      await r.run(6);
      p.goes = null;
      await r.run(8);
      expect(p.colony.ants()).toHaveLength(6);
    }
  });

  it('told to stay just where they are, round the opening', async () => {
    const r = new Room(false), p = await r.join('p-anna');
    await r.run(2);
    const { at, plan: { mouths: [m] } } = p.nest;
    for (let i = 0; i < 12; i += 1) {
      const a = i * 2.4, far = 0.5 + (i % 7) * 0.7;
      p.stand(world(at.wx + m.at.x + Math.sin(a) * far, at.wz + m.at.z + Math.cos(a) * far), a);
      await p.tells({ order: 'follow' });
      await r.run(6);
      await p.tells({ order: 'stay' });
      await r.run(8);
    }
    expect(p.colony.ants()).toHaveLength(6);
  });
});
