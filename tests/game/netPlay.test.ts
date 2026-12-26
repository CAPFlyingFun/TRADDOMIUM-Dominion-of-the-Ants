/**
 * WHOLE GAMES OVER BAD NETWORKS: the real host and real phones, in simulated
 * time (`netRig.ts`). `MEASURE=1 npx vitest run tests/game/netPlay` prints the
 * numbers.
 */
import { describe, expect, it } from 'vitest';
import type { NetworkConditions } from '../../src/engine/net/NetworkConditions';
import type { AntPose } from '../../src/game/ants/body';
import { dot, length } from '../../src/game/vec';
import { Room, apart, offTrail, type Phone } from './netRig';

const say = (...words: unknown[]): void => {
  if (process.env.MEASURE !== undefined) console.log(...words);
};
const still = (p: AntPose): AntPose => structuredClone(p);
const p95 = (list: readonly number[]): number => [...list].sort((a, b) => a - b)[Math.floor(list.length * 0.95)];
const truth = (p: Phone): AntPose => p.trail[p.trail.length - 1].pose;
const seen = (who: Phone, other: Phone): AntPose => {
  const pose = who.sees(other);
  if (pose === undefined) throw new Error(`${who.name} can't see ${other.name}`);
  return pose;
};

/** Each way: 150 ms, up to 30 ms more at random, and one message in twenty held up or lost. */
const SLOW: Partial<NetworkConditions> = { latencyMs: 150, jitterMs: 30 };
const STALLING: Partial<NetworkConditions> = { ...SLOW, stallRate: 0.05, stallMs: 300 };
const LOSSY: Partial<NetworkConditions> = { ...SLOW, dropRate: 0.05 };

/** Two phones in a room; the first one is in before the second knocks. */
async function pair(net: Partial<NetworkConditions>): Promise<[Room, Phone, Phone]> {
  const room = new Room();
  const a = room.phone('p-anna', { net });
  await room.run(2500);
  const b = room.phone('p-ben', { net });
  await room.run(2500);
  expect(a.link.status.state).toBe('online');
  expect(b.link.status.state).toBe('online');
  return [room, a, b];
}

/** Sprint in curves, so directions change all the time. */
const weave = (room: Room, p: Phone, phase = 0): void => {
  p.drive.push = 1;
  p.drive.sprint = true;
  p.drive.heading = Math.sin(room.t / 900 + phase) * 1.5;
};

interface Watched {
  readonly off: number[];
  readonly ago: number[];
  /** How far she moved on screen in one frame. */
  readonly steps: number[];
}

/** Run `ms` with `move` driving, and note how `who` saw `other` in each frame. */
async function watch(room: Room, who: Phone, other: Phone, ms: number, move: () => void = () => {}): Promise<Watched> {
  const out: Watched = { off: [], ago: [], steps: [] };
  let last: AntPose | null = null;
  await room.run(ms, () => {
    move();
    const now = who.sees(other);
    if (now === undefined) return;
    expect(Math.abs(length(now.up) - 1)).toBeLessThan(1e-6);
    expect(Math.abs(length(now.forward) - 1)).toBeLessThan(1e-6);
    expect(Math.abs(dot(now.up, now.forward))).toBeLessThan(1e-6);
    const o = offTrail(now, other.trail, room.t);
    out.off.push(o.cm);
    out.ago.push(o.ago);
    if (last !== null) out.steps.push(apart(now, last));
    last = still(now);
  });
  return out;
}

describe('two players see each other walk', () => {
  /** Off her path (95% and worst, cm), how long ago (95%, ms), the biggest step in a frame (cm). A sprinting worker covers 0.3 cm a frame. */
  const cases: [string, Partial<NetworkConditions>, { off: number; worst: number; ago: number; step: number }][] = [
    ['next to the server', { latencyMs: 10, jitterMs: 5 }, { off: 0.03, worst: 0.05, ago: 160, step: 0.32 }],
    ['far away, 150 ms each way and uneven', SLOW, { off: 0.05, worst: 0.15, ago: 460, step: 0.4 }],
    // Now and then two in a row are held up. The worst of eight throws of these dice was 1.1.
    ['and with one message in twenty held up 300 ms', STALLING, { off: 0.4, worst: 1.2, ago: 700, step: 1.5 }],
    ['and with one message in twenty lost', LOSSY, { off: 0.1, worst: 0.3, ago: 480, step: 0.5 }],
  ];
  for (const [words, net, most] of cases) {
    it(words, async () => {
      const [room, a, b] = await pair(net);
      await room.run(1500, () => weave(room, a));
      const w = await watch(room, b, a, 20_000, () => weave(room, a));
      const off = p95(w.off), worst = Math.max(...w.off), ago = p95(w.ago), step = Math.max(...w.steps);
      say(`${words}: off path ${off.toFixed(3)} cm (worst ${worst.toFixed(3)}), ${ago.toFixed(0)} ms ago, biggest step ${step.toFixed(2)} cm`);
      expect(w.off.length).toBeGreaterThan(1000);
      expect(off).toBeLessThan(most.off);
      expect(worst).toBeLessThan(most.worst);
      expect(ago).toBeLessThan(most.ago);
      expect(step).toBeLessThan(most.step);
      expect(a.link.status.refused).toBe(0);
      expect(Math.hypot(truth(a).at.wx - a.link.spawn.wx, truth(a).at.wz - a.link.spawn.wz)).toBeGreaterThan(100);
      // She stops, and soon both agree to the hundredth of a millimetre.
      a.drive.push = 0;
      await room.run(3000);
      expect(apart(seen(b, a), truth(a))).toBeLessThan(0.005);
      expect(seen(b, a).speed).toBe(0);
    });
  }

  it('and setting off after standing still is a start, not a jump', async () => {
    const [room, a, b] = await pair(SLOW);
    for (let i = 0; i < 4; i += 1) {
      a.drive.push = 0;
      await room.run(4000 + i * 13);
      const w = await watch(room, b, a, 1500, () => weave(room, a));
      expect(Math.max(...w.steps)).toBeLessThan(0.36);
      expect(Math.max(...w.off)).toBeLessThan(0.1);
    }
  });

  it('and an ant whose phone goes dead mid-stride stops within a step or two, instead of sliding away', async () => {
    const [room, a, b] = await pair(SLOW);
    await room.run(3000, () => weave(room, a));
    a.asleep = true;
    await room.run(1200);
    const there = still(seen(b, a));
    expect(apart(there, truth(a))).toBeLessThan(3);
    const w = await watch(room, b, a, 5000);
    expect(apart(seen(b, a), there)).toBeLessThan(0.1);
    expect(Math.max(...w.steps)).toBeLessThan(0.05);
    expect(seen(b, a).speed).toBeLessThan(0.01);
  });
});

describe('the host has the last word', () => {
  it('a jump is undone on her own phone and never appears on anybody else’s', async () => {
    const [room, a, b] = await pair(SLOW);
    await room.run(2000, () => weave(room, a));
    a.drive.push = 0;
    await room.run(1500);
    const before = truth(a);
    if (a.body !== null) a.body.at = { ...a.body.at, wx: a.body.at.wx + 300 };
    const w = await watch(room, b, a, 2000);
    expect(a.link.status.refused).toBe(1);
    expect(a.corrections).toBe(1);
    expect(apart(truth(a), before)).toBeLessThan(0.01);
    expect(Math.max(...w.steps)).toBeLessThan(0.05);
    // And she can walk on afterwards.
    await room.run(2000, () => weave(room, a));
    expect(a.link.status.refused).toBe(1);
  });

  it('the room’s speed is everyone’s speed, and changing it changes it for all at once', async () => {
    const room = new Room();
    const a = room.phone('p-anna', { net: SLOW, settings: { sprintSpeed: 24 } });
    await room.run(2000);
    const b = room.phone('p-ben', { net: SLOW, settings: { sprintSpeed: 90 } });
    await room.run(2000);
    expect(b.link.settings.now.sprintSpeed).toBe(24);
    expect(a.link.status.mayChangeSettings).toBe(true);
    expect(b.link.status.mayChangeSettings).toBe(false);
    b.link.requestSettings({ sprintSpeed: 90 });
    await room.run(1000);
    expect(a.link.settings.now.sprintSpeed).toBe(24);
    const speeds: number[] = [];
    for (const speed of [24, 50, 12]) {
      a.link.requestSettings({ sprintSpeed: speed });
      await room.run(1000, () => weave(room, b));
      expect(b.link.settings.now.sprintSpeed).toBe(speed);
      // Rested, or she would be too tired to sprint by the second number.
      if (b.body !== null) Object.assign(b.body, { stamina: 1, spent: false });
      await room.run(6000, () => weave(room, b));
      speeds.push(b.body?.speed ?? 0);
      expect(b.link.status.refused).toBe(0);
    }
    // Her own legs used the room's number, whatever share of it her movement code allows.
    expect(speeds[1]).toBeGreaterThan(speeds[0] * 1.8);
    expect(speeds[2]).toBeLessThan(speeds[0] * 0.6);
  });
});

describe('getting in', () => {
  it('a full room says so in words', async () => {
    const room = new Room();
    room.phone('p-anna', { settings: { maxPlayers: 1 } });
    await room.run(500);
    const b = room.phone('p-ben');
    const words = b.link.ready.then(() => 'in', (e: Error) => e.message);
    await room.run(500);
    expect(await words).toMatch(/full \(1 of 1\)/);
    expect(b.link.status.state).toBe('full');
    expect(b.over).toBe(true);
  });

  it('no server at all is given up on after a while, in words', async () => {
    const room = new Room();
    const a = room.phone('p-anna');
    a.cutOff = true;
    let words = '';
    a.link.ready.catch((e: Error) => {
      words = e.message;
    });
    await room.run(10_000);
    expect(a.link.status.state).toBe('connecting');
    await room.run(12_000);
    expect(a.link.status.state).toBe('failed');
    expect(words).toMatch(/connection/);
  });

  it('a shaky start still gets there', async () => {
    const room = new Room();
    const a = room.phone('p-anna', { net: { latencyMs: 150, jitterMs: 30, dropRate: 0.5 } });
    // With half of everything lost she may well drop out again later. Getting in is what this is about.
    let gotIn = false;
    await room.run(14_000, () => { gotIn ||= a.link.status.state === 'online'; });
    expect(gotIn).toBe(true);
  });
});

describe('losing the connection', () => {
  it('she gets her own seat back, and nobody sees her jump', async () => {
    const [room, a, b] = await pair(SLOW);
    await room.run(3000, () => weave(room, a));
    const id = b.link.others()[0].id;
    a.breakWire();
    const states = new Set<string>();
    // She never stopped walking, so while she was away Ben saw her stand still; then she catches up quickly but without teleporting.
    const w = await watch(room, b, a, 6000, () => {
      weave(room, a);
      states.add(a.link.status.state);
    });
    expect([...states]).toEqual(['reconnecting', 'online']);
    expect(b.link.others().map((o) => o.id)).toEqual([id]);
    expect(b.link.status.players).toBe(2);
    expect(a.link.status.refused).toBe(0);
    say(`reconnecting: biggest step ${Math.max(...w.steps).toFixed(2)} cm in a frame, worst off path ${Math.max(...w.off).toFixed(2)} cm`);
    expect(Math.max(...w.steps)).toBeLessThan(4);
    expect(p95(w.off.slice(-120))).toBeLessThan(0.1);
  });

  it('ten seconds in a tunnel, still walking, costs nothing', async () => {
    const [room, a, b] = await pair(SLOW);
    await room.run(2000, () => weave(room, a));
    a.cutOff = true;
    await room.run(10_000, () => weave(room, a));
    expect(a.link.status.state).toBe('reconnecting');
    expect(b.link.status.players).toBe(2);
    a.cutOff = false;
    await room.run(8000, () => weave(room, a));
    expect(a.link.status.state).toBe('online');
    a.drive.push = 0;
    await room.run(2500);
    expect(a.link.status.refused).toBe(0);
    expect(apart(seen(b, a), truth(a))).toBeLessThan(0.01);
    expect(a.sees(b)).toBeDefined();
  });

  it('a phone put in a pocket for ten minutes carries on where it was', async () => {
    const [room, a, b] = await pair(SLOW);
    await room.run(3000, () => weave(room, a));
    a.drive.push = 0;
    await room.run(1000);
    const there = truth(a);
    a.asleep = true;
    await room.run(60_000);
    expect(b.link.others().length).toBe(0);
    room.t += 9 * 60_000;
    await room.run(1000);
    a.asleep = false;
    a.link.wake();
    await room.run(3000);
    expect(a.link.status.state).toBe('online');
    expect(a.link.status.refused).toBe(0);
    expect(apart(truth(a), there)).toBeLessThan(0.01);
    expect(b.link.status.state).toBe('online');
    expect(apart(seen(b, a), there)).toBeLessThan(0.01);
  });

  it('the server restarting puts everyone back where they were, a minute-old save and all', async () => {
    const [room, a, b] = await pair(SLOW);
    await room.run(2000, () => weave(room, a));
    const saved = room.host.save(room.t);
    // Half a minute of walking the save knows nothing about.
    await room.run(30_000, () => weave(room, a));
    room.restart(saved);
    await room.run(8000, () => weave(room, a));
    a.drive.push = 0;
    await room.run(2500);
    for (const p of [a, b]) {
      expect(p.link.status).toMatchObject({ state: 'online', players: 2, refused: 0 });
    }
    expect(apart(seen(b, a), truth(a))).toBeLessThan(0.01);
    expect(a.link.status.mayChangeSettings).toBe(true);
  });

  it('somebody who walked off while we were away isn’t left behind as a statue', async () => {
    const [room, a, b] = await pair({});
    expect(b.sees(a)).toBeDefined();
    b.breakWire();
    b.cutOff = true;
    a.link.close();
    b.cutOff = false;
    await room.run(4000);
    expect(b.link.status).toMatchObject({ state: 'online', players: 1 });
    expect(b.link.others().length).toBe(0);
  });

  it('opening the room a second time from the same phone ends the first one, without a tug of war', async () => {
    const [room, a, b] = await pair({});
    const again = room.phone('p-anna');
    await room.run(10_000);
    expect(a.link.status.state).toBe('left');
    expect(a.link.status.words).toMatch(/somewhere else/);
    expect(again.link.status.state).toBe('online');
    expect(b.link.status.players).toBe(2);
    expect(a.wires.length).toBe(1);
  });

  it('leaving is seen at once', async () => {
    const [room, a, b] = await pair({ latencyMs: 50 });
    a.link.close();
    await room.run(200);
    expect(b.link.others().length).toBe(0);
    expect(b.link.status.players).toBe(1);
    expect(a.link.status.state).toBe('left');
  });
});

describe('the world’s clock', () => {
  it('says the same on both phones, within a frame or two, and never runs backwards', async () => {
    const room = new Room();
    const a = room.phone('p-anna', { net: SLOW });
    await room.run(20_000);
    const b = room.phone('p-ben', { net: STALLING });
    await room.run(3000);
    let last = 0;
    let worst = 0;
    await room.run(30_000, () => {
      const [ta, tb] = [a.link.worldMs(), b.link.worldMs()];
      worst = Math.max(worst, Math.abs(ta - tb), Math.abs(ta - room.host.worldMs(room.t)));
      expect(ta).toBeGreaterThan(last);
      last = ta;
    });
    say(`world clock: never more than ${worst.toFixed(0)} ms apart`);
    expect(worst).toBeLessThan(35);
    expect(last).toBeGreaterThan(50_000);
  });
});

describe('what it costs', () => {
  for (const [players, most] of [[2, { down: 700, up: 600 }], [16, { down: 7000, up: 600 }]] as const) {
    it(`${players} players walking together for a minute`, async () => {
      const room = new Room();
      const phones = Array.from({ length: players }, (_, i) => room.phone(`p-${1000 + i}`, { net: SLOW }));
      await room.run(3000);
      const before = phones.map((p) => [p.bytes('down'), p.bytes('up'), p.messages('down'), p.messages('up')]);
      room.hostMs = 0;
      room.steps = 0;
      const seconds = 60;
      await room.run(seconds * 1000, () => phones.forEach((p, i) => weave(room, p, i * 0.02)));
      const per = phones.map((p, i) => [p.bytes('down'), p.bytes('up'), p.messages('down'), p.messages('up')].map((v, k) => (v - before[i][k]) / seconds));
      const mean = [0, 1, 2, 3].map((k) => per.reduce((n, row) => n + row[k], 0) / players);
      say(`${players} players, each phone: ${mean[0].toFixed(0)} B/s down in ${mean[2].toFixed(1)} messages, ${mean[1].toFixed(0)} B/s up in ${mean[3].toFixed(1)}; `
        + `host step ${(room.hostMs / room.steps).toFixed(3)} ms`);
      expect(mean[0]).toBeLessThan(most.down);
      expect(mean[1]).toBeLessThan(most.up);
      expect(mean[0]).toBeGreaterThan((players - 1) * 15 * 20);
      // Far inside the 50 ms between steps, even on a slow machine running other things.
      expect(room.hostMs / room.steps).toBeLessThan(5);
      for (const p of phones) {
        expect(p.link.status.refused).toBe(0);
        expect(p.link.others().length).toBe(players - 1);
      }
      const last = phones[players - 1];
      for (const p of phones) p.drive.push = 0;
      await room.run(3000);
      for (const p of phones) if (p !== last) expect(apart(seen(last, p), truth(p))).toBeLessThan(0.005);
    }, 60_000);
  }
});
