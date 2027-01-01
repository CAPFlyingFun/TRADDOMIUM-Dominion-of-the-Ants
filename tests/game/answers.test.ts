/**
 * NO WORD OF THE HOST'S IS LOST. Joshua, 2026-12-31: "Your reserve stomach is empty" sometimes never came. A page that had stood still for a while (a phone
 * in a pocket, a slow moment) sent what she asked for down its old connection, got itself a new one a moment later, and the answer went to the old one.
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { Room, type Phone } from './netRig';

const EMPTY = 'Your reserve stomach is empty';
async function one(): Promise<[Room, Phone, string[]]> {
  const room = new Room(), a = room.phone('p-anna', { settings: { ...DEFAULT_SETTINGS, requireTutorial: 0 }, net: { latencyMs: 60, jitterMs: 10 } }), words: string[] = [];
  room.phone('p-ben', {});
  await room.run(2500);
  a.link.onNo((w) => words.push(w));
  return [room, a, words];
}
const asks = (a: Phone): void => a.link.ask({ ask: 'share', what: 'honeydew', to: 'n:0' });

describe('what the host answers', () => {
  it('comes at once as long as all is well', async () => {
    const [room, a, words] = await one();
    asks(a);
    await room.run(1000);
    expect(words).toEqual([EMPTY]);
  });
  for (const seconds of [3, 8, 14, 16, 25]) {
    it(`comes too when the page stood still for ${seconds} s and she taps before anything else has happened`, async () => {
      const [room, a, words] = await one();
      a.asleep = true;
      await room.run(seconds * 1000);
      a.asleep = false;
      asks(a);
      await room.run(6000);
      expect(a.link.status.state).toBe('online');
      expect(words).toEqual([EMPTY]);
    });
  }
  it('comes when the old connection is dead and nobody has noticed yet, and when she taps while the next one is being made', async () => {
    const [room, a, words] = await one();
    a.asleep = true;
    await room.run(8000);
    // Nothing gets through on it any more, either way, and neither end has been told.
    const dead = a.wires.at(-1)!;
    dead.phone.pump = dead.far.pump = () => 0;
    a.asleep = false;
    asks(a);
    await room.run(6000);
    expect(words).toEqual([EMPTY]);
    a.breakWire();
    asks(a);
    await room.run(4000);
    expect(words).toEqual([EMPTY, EMPTY]);
    expect(a.link.status.state).toBe('online');
  });
  it('and what she asked for is done once, or after five seconds without a way out not at all', async () => {
    const [room, a, words] = await one(), got: string[] = [], host = room.host as unknown as { onGives(...of: unknown[]): void }, was = host.onGives.bind(host);
    host.onGives = (...of) => { got.push(String(of[1])); was(...of); };
    a.asleep = true;
    await room.run(20_000);
    a.asleep = false;
    asks(a);
    await room.run(6000);
    expect(got).toEqual(['honeydew']);
    a.cutOff = true;
    a.breakWire();
    await room.run(100);
    asks(a);
    await room.run(7000);
    a.cutOff = false;
    await room.run(20_000);
    expect(a.link.status.state).toBe('online');
    expect(got).toEqual(['honeydew']);
    expect(words).toEqual([EMPTY]);
  });
});
