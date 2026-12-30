/** Picking something up again right after it was put down, over a line that takes its time (Joshua, 2026-12-30: “Investigate the intermittent multiplayer pickup test”). */
import { describe, expect, it } from 'vitest';
import type { Host } from '../../src/game/net/Host';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { offHome, Room } from './carryRig';

/** Every word in either direction takes so many ms, and none overtakes another. */
function slowly(room: Room, ms: number): void {
  const { host } = room, queue: { at: number; does: () => void }[] = [], later = (does: () => void): void => void queue.push({ at: room.t + ms, does });
  const line = new Proxy(host, {
    get(on, key) {
      if (key === 'connect') return (port: { send(m: unknown): void; close(): void }, now: number) => on.connect({ send: (m: unknown) => later(() => port.send(m)), close: () => port.close() } as never, now);
      if (key === 'receive') return (end: never, raw: never) => later(() => on.receive(end, raw, room.t));
      if (key === 'step') return (now: number) => { while (queue.length > 0 && queue[0].at <= now) queue.shift()!.does(); on.step(now); };
      const v = Reflect.get(on, key) as unknown;
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(on) : v;
    },
  });
  room.host = line as Host;
}

describe('what was put down a moment ago', () => {
  it('can be taken up again whenever it can be reached, however slow the line is', async () => {
    const out: string[] = [];
    let tries = 0;
    for (const ms of [0, 60, 200]) {
      const room = new Room(false, 1);
      slowly(room, ms);
      const a = await room.join('p-anna01', { kind: 'worker' }), b = await room.join('p-ben001', { kind: 'worker', at: offHome(66, 20) }), S = DEFAULT_SETTINGS;
      await room.run(1);
      const all = a.things((l) => l.mg < 20 && l.mg > 3).slice(0, 5);
      for (const [n, load] of all.entries()) for (const wait of [0.03, 0.1, 0.25, 0.5, 1, 2]) {
        const has = (): string => a.loads.loadOf(a.link.me)?.name ?? '';
        await a.grab(load);
        await room.run(0.6);
        if (has() === '') continue;
        tries += 1;
        a.loads.press(S);
        await room.run(wait);
        // As a player does it: a tap when the button is there.
        let tapped = -1;
        for (let i = 0; i < 60 && tapped < 0; i += 1) { if (a.loads.state === 'ready' && a.loads.press(S) === '') tapped = i; else await room.run(0.033); }
        await room.run(1.2);
        if (tapped >= 0 && (has() === '' || !b.by(has()).includes(a.link.me))) out.push(`${ms} ${n} ${wait} tapped ${tapped} state ${a.loads.state} has ${has()} ${a.words.at(-1) ?? ''}`);
        if (a.loads.state === 'full') { a.loads.press(S); await room.run(1.5); }
      }
    }
    expect(out).toEqual([]);
    expect(tries).toBeGreaterThan(30);
  }, 240_000);
});
