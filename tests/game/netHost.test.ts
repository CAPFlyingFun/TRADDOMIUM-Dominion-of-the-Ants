/** What the host lets in, what it refuses, and what it tells whom. Spoken to directly, without a phone. */
import { describe, expect, it } from 'vitest';
import { seededRandom } from '../../src/engine/net/seededRandom';
import { world } from '../../src/engine/world/coords';
import type { AntPose } from '../../src/game/ants/body';
import type { AntKindId } from '../../src/game/ants/kinds';
import { SPECIES_IDS, timesOf, type SpeciesId } from '../../src/game/ants/species';
import { AWAY_CREDIT_MS, HOLD_MS, Host, RETURN_MS, SEEN_WITHIN, SILENT_MS, type Connection } from '../../src/game/net/Host';
import { fromWire, newWirePose, readPose, toWire } from '../../src/game/net/pose';
import {
  CLOCK, CORRECTION, PROTOCOL, STEP_MS, VIEW, readFrame, readView, safeName, viewOf, writeClaim, writePing, type HostMessage, type Welcome,
} from '../../src/game/net/protocol';
import { type WorldSettings } from '../../src/game/settings';
import { birthSpot } from '../../src/game/nest/site';
import { START } from '../../src/game/world/start';
import { v3 } from '../../src/game/vec';
import { OUTSIDE } from './netRig';

/** A phone reduced to what it sends and what it is sent. */
class Caller {
  readonly heard: HostMessage[] = [];
  readonly corrections: { number: number; pose: AntPose }[] = [];
  /** Every pose this phone was sent, by seat. */
  readonly seen = new Map<number, AntPose[]>();
  /** Everything it was sent, as text or bytes. */
  readonly raw: (string | Uint8Array)[] = [];
  closed = false;
  clocks = 0;
  private correction = 0;
  readonly link: Connection;
  x = 0;
  z = 0;
  h = 200;

  constructor(readonly table: Table) {
    this.link = table.host.connect({
      send: (m) => {
        this.raw.push(m instanceof Uint8Array ? m : JSON.stringify(m));
        if (!(m instanceof Uint8Array)) {
          this.heard.push(JSON.parse(JSON.stringify(m)) as HostMessage);
          return;
        }
        const view = viewOf(m);
        if (m[0] === CORRECTION) {
          this.correction = m[1];
          this.corrections.push({ number: m[1], pose: fromWire(readPose(view, 2, newWirePose())) });
        } else if (m[0] === CLOCK) this.clocks += 1;
        else if (m[0] === VIEW) {
          readView(view, newWirePose(), (seat, _stamp, pose) => {
            const list = this.seen.get(seat) ?? [];
            if (pose.mode !== 3) list.push(fromWire(pose));
            else list.length = 0;
            this.seen.set(seat, list);
          });
        }
      },
      close: () => {
        this.closed = true;
      },
    }, table.t);
  }

  say(message: unknown): void {
    this.table.host.receive(this.link, message, this.table.t);
  }

  hello(player: string, more: { name?: unknown; ant?: AntKindId; speciesId?: SpeciesId; settings?: Partial<WorldSettings>; again?: boolean; protocol?: number } = {}): this {
    this.say({ kind: 'hello', protocol: PROTOCOL, player, name: player, ant: 'worker', settings: OUTSIDE, again: false, ...more });
    const w = this.welcome;
    if (w !== undefined) {
      this.x = w.at.wx;
      this.z = w.at.wz;
    }
    return this;
  }

  get welcome(): Welcome | undefined {
    return this.heard.filter((m) => m.kind === 'welcome').at(-1);
  }

  get sorry(): string | undefined {
    return this.heard.filter((m) => m.kind === 'sorry').at(-1)?.why;
  }

  get people(): string[] {
    const room = this.heard.filter((m) => m.kind === 'welcome' || m.kind === 'room').at(-1)?.room;
    return room?.people.map((p) => p.name) ?? [];
  }

  /** Claim to be somewhere, moved by this much from the last place. */
  move(dx: number, dz = 0, dh = 0, mode: AntPose['mode'] = 'surface', speed = 10): void {
    this.x += dx;
    this.z += dz;
    this.h += dh;
    const wire = newWirePose();
    toWire({ at: world(this.x, this.z), height: this.h, up: v3(0, 1, 0), forward: v3(0, 0, 1), mode, speed }, 1, wire);
    this.say(writeClaim(this.correction, this.table.t, wire));
  }

  /** Walk for `ms` at `speed` cm/s, 15 claims a second. */
  walk(ms: number, speed: number, mode: AntPose['mode'] = 'surface', climb = 0): void {
    const ticks = Math.round(ms / 66);
    for (let i = 0; i < ticks; i += 1) {
      this.table.pass(66);
      this.move(0, (speed * 66) / 1000, (climb * 66) / 1000, mode, speed);
    }
  }

  last(seat: number): AntPose | undefined {
    return this.seen.get(seat)?.at(-1);
  }
}

class Table {
  t = 5000;
  constructor(readonly host = new Host(5000, { bornAs: 1 })) {}
  call(): Caller {
    return new Caller(this);
  }
  pass(ms: number): void {
    const until = this.t + ms;
    while (this.t < until) {
      this.t = Math.min(until, this.t + STEP_MS);
      this.host.step(this.t);
    }
  }
  /** Time goes by while these phones stay in touch. */
  wait(ms: number, ...callers: Caller[]): void {
    for (let gone = 0; gone < ms; gone += 2000) {
      this.pass(Math.min(2000, ms - gone));
      for (const c of callers) c.say(writePing(this.t));
    }
  }
}

describe('in the air without wings', () => {
  const start = (more: Partial<WorldSettings> = {}, ant: AntKindId = 'worker'): Caller => {
    const c = new Table().call().hello('p-anna', { ant, settings: { ...OUTSIDE, ...more } });
    c.move(0);
    c.walk(300, 5);
    return c;
  };
  const refused = (c: Caller): number => c.table.host.stats.refused;
  const up = (c: Caller, ms: number, climb: number): void => c.walk(ms, 0, 'air', climb);

  it('a hop is let through, and hanging about after it is not', () => {
    const c = start();
    // Up and down again in the time a hop takes.
    up(c, 180, 3.7);
    up(c, 350, -1.9);
    c.walk(200, 5);
    expect(refused(c)).toBe(0);
    up(c, 800, 0);
    expect(refused(c)).toBe(0);
    up(c, 600, 0);
    expect(refused(c)).toBeGreaterThan(0);
  });

  it('a phone that stops for a while in the middle of a hop isn’t taken for one that hovers', () => {
    for (const stall of [600, 1000, 2500]) {
      const c = start();
      up(c, 180, 3.7);
      c.table.pass(stall);
      up(c, 350, -1.9);
      c.walk(200, 5);
      expect(refused(c)).toBe(0);
    }
  });

  it('but saying next to nothing is no way to hover', () => {
    const c = start();
    up(c, 180, 3.7);
    for (let i = 0; i < 6; i += 1) {
      c.table.pass(3000);
      up(c, 70, 0);
    }
    expect(refused(c)).toBeGreaterThan(0);
  });

  it('she can’t climb on air: only as high as a hop goes', () => {
    const c = start();
    up(c, 700, 16);
    expect(refused(c)).toBeGreaterThan(0);
  });

  it('a world with longer hops allows longer ones, and one without doesn’t', () => {
    const long = start({ hopUp: 0.5, hopDown: 1.2 });
    up(long, 500, 1.3);
    up(long, 1200, -0.55);
    long.walk(200, 5);
    expect(refused(long)).toBe(0);
    const short = start();
    up(short, 500, 1.3);
    up(short, 1200, -0.55);
    expect(refused(short)).toBeGreaterThan(0);
  });

  it('falling may take as long as it likes, and wings are free', () => {
    const c = start();
    up(c, 4000, -150);
    expect(refused(c)).toBe(0);
    const f = start({}, 'flyer');
    up(f, 5000, 5);
    expect(refused(f)).toBe(0);
  });
});

describe('joining', () => {
  it('gives everyone the settings the first player chose, not their own', () => {
    const table = new Table();
    const a = table.call().hello('p-anna', { settings: { ...OUTSIDE, sprintSpeed: 30, dayMinutes: 60 } });
    const b = table.call().hello('p-ben', { settings: { ...OUTSIDE, sprintSpeed: 99 } });
    for (const c of [a, b]) expect(c.welcome?.room.settings).toMatchObject({ sprintSpeed: 30, dayMinutes: 60 });
    expect(b.welcome?.room.creator).toBe(a.welcome?.you);
  });

  it('puts everyone somewhere of their own at the start', () => {
    const table = new Table();
    const all = Array.from({ length: 16 }, (_, i) => table.call().hello(`p-${1000 + i}`));
    for (const a of all) {
      expect(Math.hypot(a.x - birthSpot(0, 1).wx, a.z - birthSpot(0, 1).wz)).toBeLessThan(5);
      for (const b of all) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1.39);
    }
    // Everyone here has a colour, and the first eight are all different.
    const colors = all[15].welcome?.room.people.map((p) => p.color) ?? [];
    expect(new Set(colors).size).toBe(8);
  });

  it('says a room is full, and lets the next one in when somebody leaves', () => {
    const table = new Table();
    const a = table.call().hello('p-anna', { settings: { ...OUTSIDE, maxPlayers: 2 } });
    const b = table.call().hello('p-ben');
    const c = table.call().hello('p-cara');
    expect(c.sorry).toBe('full');
    expect(c.closed).toBe(true);
    expect(a.people).toEqual(['p-anna', 'p-ben']);
    b.say({ kind: 'bye' });
    expect(a.people).toEqual(['p-anna']);
    expect(table.call().hello('p-cara').welcome).toBeDefined();
  });

  it('turns away a phone with another version of the game', () => {
    const c = new Table().call().hello('p-old', { protocol: PROTOCOL + 1 });
    expect(c.sorry).toBe('version');
    expect(c.welcome).toBeUndefined();
  });

  it('hands the seat to the same player on a newer connection, and tells the old one why', () => {
    const table = new Table();
    const first = table.call().hello('p-anna');
    const ben = table.call().hello('p-ben');
    first.move(0);
    first.walk(2000, 10);
    const second = table.call().hello('p-anna');
    expect(first.sorry).toBe('replaced');
    expect(first.closed).toBe(true);
    expect(second.welcome?.you).toBe(first.welcome?.you);
    expect(second.z).toBeCloseTo(first.z, 1);
    expect(ben.people).toEqual(['p-anna', 'p-ben']);
  });

  it('puts somebody back where they were within a few minutes, and at the start after that', () => {
    const table = new Table();
    const ben = table.call().hello('p-ben');
    const a = table.call().hello('p-anna');
    a.move(0);
    a.walk(20_000, 15);
    const left = a.z;
    a.say({ kind: 'bye' });
    table.wait(RETURN_MS - 1000, ben);
    const back = table.call().hello('p-anna');
    expect(back.z).toBeCloseTo(left, 1);
    back.say({ kind: 'bye' });
    table.wait(RETURN_MS + 1000, ben);
    const later = table.call().hello('p-anna');
    expect(Math.hypot(later.x - birthSpot(0, 1).wx, later.z - birthSpot(0, 1).wz)).toBeLessThan(5);
  });

  it('keeps a dropped player standing for a while, then lets her place go', () => {
    const table = new Table();
    const a = table.call().hello('p-anna');
    const b = table.call().hello('p-ben');
    table.host.disconnect(b.link, table.t);
    table.wait(HOLD_MS - 1000, a);
    expect(a.people).toEqual(['p-anna', 'p-ben']);
    table.wait(3000, a);
    expect(a.people).toEqual(['p-anna']);
  });

  it('notices a phone that died without saying so', () => {
    const table = new Table();
    const a = table.call().hello('p-anna');
    const b = table.call().hello('p-ben');
    table.wait(SILENT_MS + 2000, a);
    expect(b.closed).toBe(true);
    expect(a.closed).toBe(false);
  });

  it('never lets one phone learn another player’s id', () => {
    const table = new Table();
    const a = table.call().hello('p-anna-secret', { name: 'Anna' });
    const b = table.call().hello('p-ben-secret', { name: 'Ben' });
    a.move(0);
    b.move(0);
    table.wait(4000, a, b);
    a.say({ kind: 'settings', settings: { sprintSpeed: 20 } });
    b.say({ kind: 'who' });
    for (const text of [...a.raw, ...b.raw]) if (typeof text === 'string') expect(text).not.toContain('secret');
  });
});

describe('names', () => {
  it('are made safe to show', () => {
    expect(safeName('  Queen   Bee \n')).toBe('Queen Bee');
    expect(safeName('x'.repeat(500))).toBe('x'.repeat(24));
    expect(safeName('<img src=x onerror=alert(1)>')).not.toMatch(/[<>]/);
    expect(safeName('a\u202Eb\u200Bc\u0000')).toBe('abc');
    expect(safeName('🐜'.repeat(40))).toBe('🐜'.repeat(24));
    expect([...safeName(`e${'\u0301'.repeat(50)}`)].length).toBeLessThan(5);
    for (const nothing of ['', '   ', '\u200B', undefined, 7, {}, null]) expect(safeName(nothing)).toBe('Ant');
  });
});

describe('settings', () => {
  it('are changed only by whoever made the room, and reach everyone at once', () => {
    const table = new Table();
    const a = table.call().hello('p-anna');
    const b = table.call().hello('p-ben');
    b.say({ kind: 'settings', settings: { sprintSpeed: 100 } });
    expect(table.host.rules.sprintSpeed).toBe(16);
    expect(b.heard.at(-1)).toMatchObject({ kind: 'room', room: { settings: { sprintSpeed: 16 } } });
    a.say({ kind: 'settings', settings: { sprintSpeed: 25 } });
    for (const c of [a, b]) expect(c.heard.at(-1)).toMatchObject({ kind: 'room', room: { settings: { sprintSpeed: 25, dayMinutes: 180 } } });
    a.say({ kind: 'settings', settings: { sprintSpeed: 1e9 } });
    expect(table.host.rules.sprintSpeed).toBe(100);
  });

  it('decide how fast an ant may go, up and down', () => {
    const table = new Table();
    const a = table.call().hello('p-anna');
    a.move(0);
    a.walk(6000, 18);
    expect(a.corrections.length).toBe(0);
    a.walk(6000, 36);
    expect(a.corrections.length).toBeGreaterThan(0);
    a.say({ kind: 'settings', settings: { sprintSpeed: 36 } });
    const before = a.corrections.length;
    const wasAt = a.corrections.at(-1) as { pose: AntPose };
    a.z = wasAt.pose.at.wz;
    a.walk(6000, 36);
    expect(a.corrections.length).toBe(before);
    a.say({ kind: 'settings', settings: { sprintSpeed: 16 } });
    // Her phone needs a moment to hear about it. Then the old speed is too fast.
    a.walk(1000, 36);
    expect(a.corrections.length).toBe(before);
    a.walk(8000, 36);
    expect(a.corrections.length).toBeGreaterThan(before);
  });
});

describe('moving', () => {
  it('refuses a teleport, says where she really is, and never shows it to anyone', () => {
    const table = new Table();
    const a = table.call().hello('p-anna');
    const b = table.call().hello('p-ben');
    a.move(0);
    b.move(0);
    a.walk(3000, 15);
    const truth = { x: a.x, z: a.z };
    a.move(500);
    table.pass(200);
    expect(a.corrections.length).toBe(1);
    expect(a.corrections[0].pose.at.wx).toBeCloseTo(truth.x, 1);
    expect(a.corrections[0].pose.at.wz).toBeCloseTo(truth.z, 1);
    for (const p of b.seen.get(0) ?? []) expect(Math.abs(p.at.wx - truth.x)).toBeLessThan(1);
    a.x = truth.x;
    a.walk(1000, 15);
    table.pass(100);
    expect(a.corrections.length).toBe(1);
    expect(b.last(0)?.at.wz).toBeCloseTo(a.z, 1);
  });

  it('answers a run of claims from before the refusal just once', () => {
    const table = new Table();
    const a = table.call().hello('p-anna');
    a.move(0);
    const wire = newWirePose();
    toWire({ at: world(a.x + 900, a.z), height: 200, up: v3(0, 1, 0), forward: v3(0, 0, 1), mode: 'surface', speed: 5 }, 1, wire);
    for (let i = 0; i < 8; i += 1) {
      table.pass(66);
      a.say(writeClaim(0, table.t, wire));
    }
    expect(a.corrections.length).toBe(1);
    expect(table.host.stats.refused).toBe(1);
  });

  it('forgives a second of silence followed by everything at once', () => {
    const table = new Table();
    const a = table.call().hello('p-anna');
    a.move(0);
    a.walk(2000, 18);
    table.pass(1200);
    for (let i = 0; i < 18; i += 1) a.move(0, 1.2);
    expect(a.corrections.length).toBe(0);
  });

  it('does not let a patient cheat save up for a long jump', () => {
    const table = new Table();
    const a = table.call().hello('p-anna');
    a.move(0);
    for (let i = 0; i < 60; i += 1) {
      table.pass(1000);
      a.move(0);
    }
    a.move(0, 40);
    expect(a.corrections.length).toBe(1);
  });

  it('owes a phone that was cut off the distance she could have walked, and no more', () => {
    const table = new Table();
    const make = (player: string): Caller => {
      const first = table.call().hello(player);
      first.move(0);
      first.walk(1000, 18);
      table.host.disconnect(first.link, table.t);
      table.pass(10_000);
      const again = table.call().hello(player, { again: true });
      again.h = first.h;
      return again;
    };
    const honest = make('p-anna');
    honest.move(0, 170);
    expect(honest.corrections.length).toBe(0);
    const greedy = make('p-ben');
    greedy.move(0, 300);
    expect(greedy.corrections.length).toBe(1);
    expect(AWAY_CREDIT_MS).toBeGreaterThan(60_000);
  });

  it('lets each kind go as fast as it really goes', () => {
    const fast = (ant: AntKindId, speed: number, mode: AntPose['mode'], speciesId?: SpeciesId): number => {
      const table = new Table();
      const c = table.call().hello('p-anna', { ant, speciesId });
      c.move(0);
      c.walk(12_000, speed, mode);
      return c.corrections.length;
    };
    expect(fast('worker', 18, 'surface')).toBe(0);
    expect(fast('soldier', 14.4, 'surface')).toBe(0);
    expect(fast('soldier', 21, 'surface')).toBeGreaterThan(0);
    expect(fast('flyer', 94, 'air')).toBe(0);
    expect(fast('flyer', 140, 'air')).toBeGreaterThan(0);
    // And each species, by as much as it is faster or slower than others.
    for (const speciesId of SPECIES_IDS) {
      const times = timesOf(speciesId, 'speed');
      expect([fast('worker', 18 * times, 'surface', speciesId), fast('soldier', 14.4 * times, 'surface', speciesId), fast('flyer', 94 * times, 'air', speciesId)], speciesId).toEqual([0, 0, 0]);
      for (const much of [fast('soldier', 21 * times, 'surface', speciesId), fast('flyer', 140 * times, 'air', speciesId)]) expect(much, speciesId).toBeGreaterThan(0);
    }
  });

  it('lets a worker fall but not fly', () => {
    const table = new Table();
    const a = table.call().hello('p-anna');
    a.h = 900;
    a.move(0);
    a.walk(1000, 10);
    // Off a tree: seven metres down at two metres a second.
    a.walk(3500, 5, 'air', -200);
    a.walk(1000, 10);
    expect(a.corrections.length).toBe(0);
    const ground = a.h;
    a.walk(3000, 10, 'air', 5);
    expect(a.corrections.length).toBeGreaterThan(0);
    // Put back on her feet, not left in the sky.
    expect(a.corrections[0].pose.mode).toBe('surface');
    expect(a.corrections[0].pose.height).toBeCloseTo(ground, 1);

    const flyer = table.call().hello('p-fay', { ant: 'flyer' });
    flyer.move(0);
    flyer.walk(10_000, 40, 'air', 20);
    expect(flyer.corrections.length).toBe(0);
  });

  it('lets her bob up through the sea, but not use that to climb a hill', () => {
    const table = new Table();
    const a = table.call().hello('p-anna');
    a.h = -900;
    a.move(0);
    a.walk(1000, 1, 'water');
    a.walk(5000, 3, 'water', 80);
    expect(a.corrections.length).toBe(0);
    a.h = 3000;
    const b = table.call().hello('p-bea');
    b.h = 3000;
    b.move(0);
    b.walk(3000, 3, 'water', 80);
    expect(b.corrections.length).toBeGreaterThan(0);
  });

  it('wakes the land around whoever is in the room', () => {
    const table = new Table();
    const a = table.call().hello('p-anna');
    a.move(0);
    table.pass(200);
    expect([...table.host.territories.up.values()].filter((t) => t.state === 'awake')).toHaveLength(1);
    expect(table.host.territories.up.size).toBe(9);
  });

  it('keeps everybody on the island', () => {
    const table = new Table();
    const a = table.call().hello('p-anna');
    a.move(0);
    const wire = newWirePose();
    toWire({ at: world(2_900_000, 0), height: 0, up: v3(0, 1, 0), forward: v3(0, 0, 1), mode: 'surface', speed: 0 }, 1, wire);
    a.say(writeClaim(0, table.t, wire));
    expect(a.corrections.length).toBe(1);
  });
});

describe('what a phone is sent', () => {
  it('is nothing at all while nobody moves', () => {
    const table = new Table();
    const a = table.call().hello('p-anna');
    const b = table.call().hello('p-ben');
    a.move(0);
    b.move(0);
    table.wait(4000, a, b);
    const sent = b.raw.length - b.clocks;
    table.wait(10_000, a, b);
    expect(b.raw.length - b.clocks).toBe(sent);
    expect(b.last(0)).toBeDefined();
  });

  it('is everything nearby, less from far away, and nothing from out of sight', () => {
    const rate = (distance: number): number => {
      const table = new Table();
      const a = table.call().hello('p-anna', { ant: 'flyer', settings: { ...OUTSIDE, flightSpeed: 300 } });
      const b = table.call().hello('p-ben');
      a.move(0);
      b.move(0);
      for (let left = (distance / 380) * 1000; left > 0; left -= 5000) {
        a.walk(Math.min(left, 5000), 380, 'air');
        b.say(writePing(table.t));
      }
      const before = b.seen.get(0)?.length ?? 0;
      a.walk(5000, 5, 'air');
      expect(a.corrections.length).toBe(0);
      return ((b.seen.get(0)?.length ?? 0) - before) / 5;
    };
    expect(rate(100)).toBeGreaterThan(13);
    expect(rate(5000)).toBeGreaterThan(3);
    expect(rate(5000)).toBeLessThan(6);
    expect(rate(15_000)).toBeLessThan(1.5);
    expect(rate(15_000)).toBeGreaterThan(0.5);
    expect(rate(SEEN_WITHIN * 1.2)).toBe(0);
  });
});

describe('rubbish', () => {
  it('neither breaks the room nor gets through', () => {
    const table = new Table();
    const a = table.call().hello('p-anna');
    const b = table.call().hello('p-ben');
    a.move(0);
    b.move(0);
    const random = seededRandom(99);
    const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
    const odd = [null, undefined, 0, -1, 1e308, Number.NaN, '', 'hello', [], {}, true, 'x'.repeat(5000), { kind: 'hello' }, [[[]]]];
    const junk = (): unknown => {
      const r = random();
      if (r < 0.3) {
        const bytes = new Uint8Array(Math.floor(random() * 64));
        for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(random() * 256);
        if (random() < 0.7 && bytes.length > 0) bytes[0] = 1 + Math.floor(random() * 5);
        return bytes;
      }
      // The right length and kind, with nonsense inside.
      if (r < 0.6) {
        const bytes = new Uint8Array(26);
        for (let i = 0; i < 26; i += 1) bytes[i] = Math.floor(random() * 256);
        bytes[0] = 1;
        bytes[1] = 0;
        return bytes;
      }
      if (r < 0.7) return readFrame(pick(['{', '{"kind":', '[]', 'null', '"', '{"kind":"hello","player":{}}', `{"kind":"settings","settings":"${'y'.repeat(9000)}"}`]));
      return { kind: pick(['hello', 'settings', 'who', 'welcome', 'room', '__proto__', 7]), protocol: pick(odd), player: pick(odd), name: pick(odd), ant: pick(odd), settings: pick(odd), again: pick(odd) };
    };
    for (let n = 0; n < 40; n += 1) {
      const pest = table.call();
      if (n % 2 === 0) pest.hello(`p-pest${n}`);
      for (let i = 0; i < 500; i += 1) {
        pest.say(junk());
        if (i % 20 === 0) table.pass(STEP_MS);
      }
      pest.say({ kind: 'bye' });
      a.say(writePing(table.t));
      b.say(writePing(table.t));
    }
    // The two honest players never noticed.
    a.walk(1000, 15);
    table.pass(100);
    expect(a.corrections.length).toBe(0);
    expect(b.last(0)?.at.wz).toBeCloseTo(a.z, 1);
    for (const poses of [...a.seen.values(), ...b.seen.values()]) {
      for (const p of poses) expect(Math.hypot(p.at.wx - START.wx, p.at.wz - START.wz)).toBeLessThan(500);
    }
    expect(table.host.rules.sprintSpeed).toBe(16);
  });

  it('gets a phone that sends nothing else hung up on', () => {
    const table = new Table();
    const pest = table.call().hello('p-pest');
    for (let i = 0; i < 600; i += 1) pest.say({ nonsense: i });
    expect(pest.closed).toBe(true);
    expect(pest.sorry).toBe('rubbish');
  });

  it('cannot be made to work harder by sending faster', () => {
    const table = new Table();
    const a = table.call().hello('p-anna');
    a.move(0);
    const before = table.host.stats.accepted;
    for (let second = 0; second < 3; second += 1) {
      for (let i = 0; i < 100; i += 1) a.move(0);
      table.pass(1000);
    }
    // 90 saved up, then 40 a second.
    expect(table.host.stats.accepted - before).toBeLessThanOrEqual(90 + 40 * 3);
    expect(table.host.stats.dropped).toBeGreaterThan(100);
  });
});

describe('a room that was written down', () => {
  it('comes back with its maker, its settings, its age, and people where they were', () => {
    const table = new Table();
    const a = table.call().hello('p-anna', { settings: { ...OUTSIDE, sprintSpeed: 30 } });
    a.move(0);
    a.walk(4000, 25);
    const kept = JSON.parse(JSON.stringify(table.host.save(table.t))) as unknown;
    const age = table.host.worldMs(table.t);

    const later = new Table(new Host(table.t + 60_000, { saved: kept }));
    later.t = table.t + 60_000;
    const b = later.call().hello('p-ben', { settings: { ...OUTSIDE, sprintSpeed: 99 } });
    expect(b.welcome?.room.settings).toMatchObject({ sprintSpeed: 30 });
    expect(b.welcome?.worldMs).toBeCloseTo(age + 60_000, 0);
    b.say({ kind: 'settings', settings: { sprintSpeed: 50 } });
    expect(later.host.rules.sprintSpeed).toBe(30);
    const back = later.call().hello('p-anna');
    expect(back.z).toBeCloseTo(a.z, 1);
    expect(back.welcome?.you).toBe(a.welcome?.you);
    back.say({ kind: 'settings', settings: { sprintSpeed: 50 } });
    expect(later.host.rules.sprintSpeed).toBe(50);
  });

  it('is a new room when what was kept makes no sense', () => {
    for (const saved of [null, 7, 'x', {}, { format: 2 }, { format: 1 }]) expect(new Host(0, { saved }).players).toBe(0);
  });
});
