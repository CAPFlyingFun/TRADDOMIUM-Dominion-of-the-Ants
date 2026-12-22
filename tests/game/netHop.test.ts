import { describe, expect, it } from 'vitest';
import type { WorldSettings } from '../../src/game/settings';
import { FRAME_MS, Room } from './netRig';

/** Sprints and presses Jump every `gap` frames, with a real host judging every move. */
async function hopping(kind: 'worker' | 'soldier', gap: number, seconds: number, settings: Partial<WorldSettings> = {}): Promise<{ refused: number; hops: number }> {
  const room = new Room();
  const phone = room.phone('p-hop', { kind, settings });
  await room.run(2000);
  let hops = 0, frame = 0, was = 'surface';
  Object.assign(phone.drive, { push: 1, sprint: true });
  await room.run(seconds * 1000, () => {
    const body = phone.body!;
    if (was !== 'air' && body.mode === 'air') hops += 1;
    was = body.mode;
    Object.assign(body, { stamina: 1, spent: false });
    phone.drive.jump = frame++ % gap === 0;
  });
  return { refused: phone.link.status.refused, hops };
}

describe('hopping in a room', () => {
  it('is never taken for cheating, however often she hops', async () => {
    for (const kind of ['worker', 'soldier'] as const) {
      const now = await hopping(kind, Math.round(1000 / FRAME_MS), 6);
      expect(now.hops).toBeGreaterThan(4);
      expect(now.refused).toBe(0);
      const always = await hopping(kind, 1, 12);
      expect(always.hops).toBeGreaterThan(15);
      expect(always.refused).toBe(0);
    }
  });

  it('isn’t with the longest, highest hops the sliders allow either', async () => {
    const most = await hopping('worker', 1, 14, { hopWorker: 2, hopUp: 0.5, hopDown: 1.2, hopReach: 40 });
    expect(most.hops).toBeGreaterThan(5);
    expect(most.refused).toBe(0);
  });
});
