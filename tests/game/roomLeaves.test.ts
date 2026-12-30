/**
 * The room on the server says so when somebody has gone, also when she was the last one and her phone never said goodbye: her app was closed, or the phone put it away (Joshua, 2026-12-30).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOLD_MS, SILENT_MS } from '../../src/game/net/Host';
import { PROTOCOL } from '../../src/game/net/protocol';

type Listener = (event: { data: unknown }) => void;
class Socket {
  readonly on = new Map<string, Listener>();
  binaryType = '';
  accept(): void {}
  send(): void {}
  close(): void {}
  addEventListener(type: string, listener: Listener): void {
    this.on.set(type, listener);
  }
  tell(type: string, data: unknown = null): void {
    this.on.get(type)?.({ data });
  }
}

const told: string[] = [];
let sockets: Socket[] = [];

async function room(): Promise<{ readonly enter: (name: string) => Promise<Socket> }> {
  // The server's own types are not known here.
  const where = '../../worker/src/Room', { Room } = (await import(/* @vite-ignore */ where)) as { Room: new (state: unknown, env: unknown) => { fetch(r: unknown): Promise<unknown> } };
  const kept = new Map<string, unknown>(), state = {
    storage: { get: () => Promise.resolve(kept), put: () => Promise.resolve(), deleteAlarm: () => Promise.resolve(), setAlarm: () => Promise.resolve(), deleteAll: () => Promise.resolve() },
    blockConcurrencyWhile: (f: () => Promise<void>) => f(), waitUntil: () => {},
  };
  const it = new Room(state, { DISCORD_WORLD_WEBHOOK: `https://discord.com/api/webhooks/1/${'x'.repeat(8)}` });
  await vi.advanceTimersByTimeAsync(1);
  return {
    enter: async (name) => {
      await it.fetch(null).catch(() => {});
      const socket = sockets[sockets.length - 1];
      socket.tell('message', JSON.stringify({ kind: 'hello', protocol: PROTOCOL, player: `p-${name.toLowerCase()}`, name, ant: 'worker', settings: {}, again: false }));
      await vi.advanceTimersByTimeAsync(3000);
      return socket;
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  told.length = 0;
  sockets = [];
  vi.stubGlobal('WebSocketPair', class {
    0 = new Socket();
    1 = new Socket();
    constructor() {
      sockets.push(this[1]);
    }
  });
  vi.stubGlobal('Response', class {});
  vi.stubGlobal('fetch', (_: string, init: { body?: string }) => {
    if (init.body !== undefined) told.push((JSON.parse(init.body) as { content: string }).content);
    return Promise.resolve({ ok: true, status: 204, headers: new Map(), json: () => Promise.resolve(null) });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the last one in a room', () => {
  it('has left, and Discord hears of it, when her app was closed without a word', async () => {
    const { enter } = await room(), socket = await enter('Joshua');
    expect(told.join()).toContain('Joshua joined');
    socket.tell('close');
    await vi.advanceTimersByTimeAsync(HOLD_MS - 5000);
    // Her line may only have broken.
    expect(told.join()).not.toContain('left');
    await vi.advanceTimersByTimeAsync(15_000);
    expect(told.join()).toContain('Joshua left');
    // And then the room costs nothing any more.
    expect(vi.getTimerCount()).toBe(0);
  });

  it('has left as well when her phone just fell silent', async () => {
    const { enter } = await room();
    await enter('Joshua');
    await vi.advanceTimersByTimeAsync(SILENT_MS + HOLD_MS + 15_000);
    expect(told.join()).toContain('Joshua left');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('has not left when she is back in time', async () => {
    const { enter } = await room(), socket = await enter('Joshua');
    socket.tell('close');
    await vi.advanceTimersByTimeAsync(10_000);
    await enter('Joshua');
    await vi.advanceTimersByTimeAsync(5000);
    expect(told.join()).not.toContain('left');
  });
});
