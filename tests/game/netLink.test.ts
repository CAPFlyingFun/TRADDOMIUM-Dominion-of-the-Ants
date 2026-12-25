/** The game's own door (`link.ts`): solo through a real host in this phone, rooms through a socket. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AntPose } from '../../src/game/ants/body';
import { world } from '../../src/engine/world/coords';
import { Host, type Connection } from '../../src/game/net/Host';
import { onlineReady, openLocalWorld, openRoom, type Identity } from '../../src/game/net/link';
import { STEP_MS, readFrame } from '../../src/game/net/protocol';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { birthSpot } from '../../src/game/nest/site';
import { START } from '../../src/game/world/start';
import { v3 } from '../../src/game/vec';
import { mayConnect } from '../../worker/src/origins';

const me: Identity = { playerId: 'p-anna', name: 'Anna', kind: 'worker' };
const poseAt = (wx: number, speed: number, wz = START.wz): AntPose => ({ at: world(wx, wz), height: 200, up: v3(0, 1, 0), forward: v3(1, 0, 0), mode: 'surface', speed });
const breathe = async (): Promise<void> => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

/** The phone's clock, moved by hand. Timers only fire when told to, as in a page that is asleep. */
let clock = 0;
beforeEach(() => {
  clock = 1000;
  vi.stubGlobal('performance', { now: () => clock });
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('playing solo', () => {
  it('goes through the same host: it lets you in, keeps the time, and takes your word for where you are', async () => {
    const link = openLocalWorld({ identity: me, settings: { ...DEFAULT_SETTINGS, sprintSpeed: 25 } });
    await link.ready;
    expect(link.status).toMatchObject({ state: 'solo', players: 1, refused: 0, mayChangeSettings: true });
    expect(link.settings.now.sprintSpeed).toBe(25);
    expect(Math.hypot(link.spawn.wx - birthSpot(0, 1).wx, link.spawn.wz - birthSpot(0, 1).wz), 'before the queen').toBeLessThan(0.05);
    const corrected: AntPose[] = [];
    let x = START.wx;
    link.onCorrection((p) => {
      corrected.push(p);
      x = p.at.wx;
    });
    const frames = async (n: number, speed: number): Promise<void> => {
      for (let i = 0; i < n; i += 1) {
        clock += 1000 / 60;
        x += speed / 60;
        link.update(poseAt(x, speed), 1);
        await breathe();
      }
    };
    await frames(300, 25);
    expect(corrected.length).toBe(0);
    expect(link.worldMs()).toBeGreaterThan(4900);
    expect(link.worldMs()).toBeLessThan(5100);
    await frames(10, 0);
    // Nobody to cheat here, so nothing she does is ever undone, however odd it looks.
    x += 400;
    await frames(5, 0);
    expect(link.status.refused).toBe(0);
    expect(corrected.length).toBe(0);
    link.requestSettings({ sprintSpeed: 40 });
    await breathe();
    expect(link.settings.now).toMatchObject({ sprintSpeed: 40, dayMinutes: DEFAULT_SETTINGS.dayMinutes });
    // The phone sleeps for an hour, and the game is simply still there.
    clock += 3_600_000;
    await frames(300, 30);
    expect(link.status).toMatchObject({ state: 'solo', players: 1, refused: 0 });
    expect(link.worldMs()).toBeGreaterThan(3_600_000);
    link.close();
    expect(link.status.state).toBe('left');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('costs next to nothing', async () => {
    const link = openLocalWorld({ identity: me, settings: DEFAULT_SETTINGS });
    await link.ready;
    let x = START.wx;
    let spent = 0n;
    const frames = 20_000;
    for (let i = 0; i < frames; i += 1) {
      clock += 1000 / 60;
      x += 18 / 60;
      const pose = poseAt(x, 18);
      const began = process.hrtime.bigint();
      link.update(pose, 1);
      link.others();
      link.worldMs();
      await Promise.resolve();
      await Promise.resolve();
      spent += process.hrtime.bigint() - began;
    }
    const each = Number(spent) / frames / 1000;
    if (process.env.MEASURE !== undefined) console.log(`solo: ${each.toFixed(1)} µs a frame, of 16,667`);
    expect(link.status.refused).toBe(0);
    expect(each).toBeLessThan(200);
    link.close();
  });
});

/** A socket to a host in this test, behaving as a browser's does. */
class FakeSocket {
  static host: Host;
  static urls: string[] = [];
  onopen: ((e: unknown) => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  binaryType = 'blob';
  private readonly link: Connection;

  constructor(url: string) {
    FakeSocket.urls.push(url);
    this.link = FakeSocket.host.connect({
      send: (m) => {
        const data = m instanceof Uint8Array ? (this.binaryType === 'arraybuffer' ? m.slice().buffer : new Blob([])) : JSON.stringify(m);
        queueMicrotask(() => this.onmessage?.({ data }));
      },
      close: () => queueMicrotask(() => this.onclose?.({ code: 1000 })),
    }, performance.now());
    queueMicrotask(() => this.onopen?.({}));
  }

  send(data: string | Uint8Array): void {
    const frame = typeof data === 'string' ? data : data.slice().buffer;
    queueMicrotask(() => FakeSocket.host.receive(this.link, readFrame(frame), performance.now()));
  }

  close(): void {
    FakeSocket.host.disconnect(this.link, performance.now());
  }
}

describe('playing in a room', () => {
  it('is offered only when there is a server to go to', () => {
    expect(onlineReady()).toBe(false);
    expect(() => openRoom({ identity: me, settings: DEFAULT_SETTINGS, room: 'red-ant-7' })).toThrow(/aren’t set up/);
    vi.stubGlobal('location', { search: '?debug&relay=ws://127.0.0.1:8787' });
    expect(onlineReady()).toBe(true);
    expect(() => openRoom({ identity: me, settings: DEFAULT_SETTINGS, room: 'no' })).toThrow(/3–24/);
  });

  it('opens a socket to that room and plays through it, packed messages and all', async () => {
    vi.stubGlobal('location', { search: '?relay=https://dominion.example' });
    vi.stubGlobal('WebSocket', FakeSocket);
    FakeSocket.host = new Host(performance.now(), { bornAs: 1 });
    const open = (playerId: string, name: string) => openRoom({ identity: { ...me, playerId, name }, settings: DEFAULT_SETTINGS, room: 'Red-Ant-7' });
    const anna = open('p-anna', 'Anna');
    const ben = open('p-ben', 'Ben');
    await Promise.all([anna.ready, ben.ready]);
    expect(FakeSocket.urls).toEqual(Array(2).fill('wss://dominion.example/room/red-ant-7'));
    let x = anna.spawn.wx;
    for (let i = 0; i < 180; i += 1) {
      clock += 1000 / 60;
      if (i % 3 === 0) FakeSocket.host.step(performance.now());
      x += 0.25;
      anna.update(poseAt(x, 15, anna.spawn.wz), 1);
      ben.update(poseAt(ben.spawn.wx, 0, ben.spawn.wz), 1);
      await breathe();
    }
    expect(STEP_MS).toBe(50);
    const [her] = ben.others();
    expect(her).toMatchObject({ name: 'Anna', kind: 'worker', growth: 1 });
    expect(Math.abs(her.pose.at.wx - x)).toBeLessThan(3);
    expect(anna.status).toMatchObject({ state: 'online', players: 2, refused: 0 });
    anna.close();
    ben.close();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('who may connect to the server', () => {
  const site = 'https://capflyingfun.github.io';
  it('is the game’s own page, and pages on this machine', () => {
    for (const ok of [site, 'http://localhost:5173', 'http://127.0.0.1:4300', 'http://[::1]:80']) expect(mayConnect(ok, site)).toBe(true);
    for (const no of [null, '', 'null', 'https://evil.example', `${site}.evil.example`, 'https://localhost.evil.example', 'http://capflyingfun.github.io', 'file://', 'x']) {
      expect(mayConnect(no, site)).toBe(false);
    }
  });
});
