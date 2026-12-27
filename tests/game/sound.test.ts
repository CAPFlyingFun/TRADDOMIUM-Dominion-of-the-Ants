/** What the island sounds like, place by place, and the one sound it is all played through: with the phone on silent, and with earphones in and out. */
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SEA_HABITAT, type HabitatKind } from '../../src/engine/world/habitat';
import { BED_IDS, BEDS, insideAt, joinLoop, LOOP_IN, mixAt, nightAt, type BedId, type Where } from '../../src/game/sound/ambience';
import { Sound, type SoundHost } from '../../src/game/sound/Sound';

const land = (kind: HabitatKind, more: Partial<Where['habitat']> = {}): Where['habitat'] => ({ kind, forest: 0, bare: 0, wet: 0, lake: 0, ...more });
const at = (more: Partial<Where>): Where => ({ habitat: land('grassland'), height: 60, shore: 3000, over: 0, night: 0, inside: 0, ...more });
const loudest = (where: Where): BedId => {
  const mix = mixAt(where);
  return BED_IDS.reduce((a, b) => (mix[b] > mix[a] ? b : a));
};

describe('what a place sounds like', () => {
  it('goes by the bands of Beyond Extinction: sea, beach, light jungle, deep jungle, highland, crags, summit', () => {
    expect(loudest(at({ habitat: SEA_HABITAT, height: 0, shore: 0 }))).toBe('ocean');
    expect(loudest(at({ habitat: land('beach'), height: 2, shore: 30 }))).toBe('beach');
    const forest = land('forest', { forest: 0.7 });
    for (const [height, bed] of [[60, 'jungleLight'], [250, 'jungleDeep'], [600, 'highland'], [1050, 'crags'], [1450, 'volcano']] as const) expect(loudest(at({ habitat: height < 100 ? land('shrubland') : forest, height }))).toBe(bed);
  });

  it('and by what really is there: a wood low down is a deep jungle, a bare cliff a crag, standing water a swamp', () => {
    expect(loudest(at({ habitat: land('forest', { forest: 1 }), height: 90 }))).toBe('jungleDeep');
    expect(loudest(at({ habitat: land('rocky', { bare: 0.95 }), height: 200 }))).toBe('crags');
    expect(loudest(at({ habitat: land('wetland', { wet: 1 }), height: 5 }))).toBe('swamp');
    expect(mixAt(at({ habitat: land('beach', { wet: 1 }), height: 2, shore: 20 })).swamp).toBe(0);
  });

  it('changes little by little on the way from one to the next, and is never louder there than at either end', () => {
    let was = mixAt(at({ habitat: land('beach'), height: 1, shore: 0 }));
    for (let i = 1; i <= 4000; i += 1) {
      const shore = i, now = mixAt(at({ habitat: land('forest', { forest: 0.6 }), height: i * 0.4, shore })), sum = BED_IDS.reduce((s, id) => s + (id === 'ocean' ? 0 : now[id] ** 2), 0);
      if (i > 1) for (const id of BED_IDS) expect(Math.abs(now[id] - was[id])).toBeLessThan(0.06);
      expect(sum).toBeLessThan(1.001);
      expect(sum).toBeGreaterThan(0.9);
      was = now;
    }
  });

  it('is the night over the land when it is dark, with the day’s sounds lower, and the sea the same as ever', () => {
    expect([nightAt(20), nightAt(-20)]).toEqual([0, 1]);
    const forest = at({ habitat: land('forest', { forest: 1 }), height: 200 }), day = mixAt(forest), night = mixAt({ ...forest, night: 1 });
    expect([day.night, night.night]).toEqual([0, 1]);
    expect(night.jungleDeep).toBeLessThan(0.5 * day.jungleDeep);
    const sea = at({ habitat: SEA_HABITAT, height: 0, shore: 0 });
    expect(mixAt({ ...sea, night: 1 })).toEqual(mixAt(sea));
  });

  it('gives way to the nest underground, all the more the deeper in, and thins out high in the air', () => {
    const near = mixAt(at({ inside: insideAt(5) })), deep = mixAt(at({ inside: insideAt(40) })), closed = mixAt(at({ inside: insideAt(Infinity) }));
    expect(near.tunnel).toBeGreaterThan(0);
    expect(near.jungleLight).toBeGreaterThan(0);
    for (const mix of [deep, closed]) expect(BED_IDS.filter((id) => mix[id] > 0)).toEqual(['tunnel']);
    expect(mixAt(at({ inside: insideAt(0) })).tunnel).toBe(0);
    const high = mixAt(at({ over: 300 })).jungleLight;
    expect(high).toBeLessThan(0.4);
    expect(high).toBeGreaterThan(0.3);
  });

  it('goes round without a tick, whatever the file is like at its joint', () => {
    const rate = 8000, loop = 1, begin = LOOP_IN * rate, end = begin + loop * rate, x = Float32Array.from({ length: end + 2000 }, (_, i) => Math.sin(i * 0.3) + 0.8 * Math.sin(i * i * 0.01)), was = x.slice();
    joinLoop(x, rate, loop);
    // The last of it is what comes just before its first, so the first follows as it does in the file.
    expect(x[end - 1]).toBeCloseTo(was[begin - 1], 6);
    expect(x.slice(0, end - 1300)).toEqual(was.slice(0, end - 1300));
    let jump = 0;
    for (let i = end - 1200; i < end - 1; i += 1) jump = Math.max(jump, Math.abs(x[i + 1] - x[i]));
    expect(Math.abs(x[begin] - x[end - 1])).toBeLessThan(jump * 1.01);
  });

  it('has a file for each, longer than its loop and small enough for a phone', () => {
    for (const id of BED_IDS) {
      const path = join(__dirname, '../../public/audio', `${BEDS[id].file}.mp3`);
      expect(existsSync(path), id).toBe(true);
      // 96 kbit a second: so long is it.
      const seconds = (statSync(path).size * 8) / 96_000;
      expect(seconds).toBeGreaterThan(LOOP_IN + BEDS[id].loop + 0.2);
      expect(statSync(path).size).toBeLessThan(400_000);
    }
  });
});

/** A phone, as far as sound goes. */
function phone(session: boolean): { host: SoundHost; made: FakeContext[]; session: { type: string } | null; quiet: { plays: number; on: boolean }; tick(ms: number): void; hide(on: boolean): void; stubborn: boolean } {
  const waiting: { at: number; then: () => void }[] = [], quiet = { plays: 0, on: false }, kept = session ? { type: 'auto' } : null;
  let now = 0, hidden = false;
  const p = {
    made: [] as FakeContext[], session: kept, quiet, stubborn: false,
    tick(ms: number) {
      now += ms;
      for (const w of waiting.splice(0)) if (w.at <= now) w.then(); else waiting.push(w);
    },
    hide(on: boolean) { hidden = on; },
    host: {} as SoundHost,
  };
  const listeners: (() => void)[] = [];
  p.host = {
    makeContext: () => {
      const made = new FakeContext(() => p.stubborn);
      p.made.push(made);
      return made as unknown as AudioContext;
    },
    session: kept,
    makeSilence: () => ({ addEventListener: (_: string, cb: () => void) => listeners.push(cb), play: () => { quiet.plays += 1; quiet.on = true; return Promise.resolve(); }, pause: () => { quiet.on = false; for (const cb of listeners) cb(); } }) as unknown as HTMLAudioElement,
    hidden: () => hidden,
    after: (ms, then) => { waiting.push({ at: now + ms, then }); },
  };
  return p;
}

class FakeContext {
  state = 'suspended';
  onstatechange: (() => void) | null = null;
  constructor(private readonly stubborn: () => boolean) {}
  resume(): Promise<void> {
    if (!this.stubborn() && this.state !== 'closed') this.state = 'running';
    return Promise.resolve();
  }
  suspend(): Promise<void> { this.state = 'suspended'; return Promise.resolve(); }
  close(): Promise<void> { this.state = 'closed'; return Promise.resolve(); }
  /** iOS takes it away: the earphones came out. */
  interrupt(): void { this.state = 'interrupted'; this.onstatechange?.(); }
}
const settled = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe('the one sound', () => {
  it('begins at the first touch and tells iOS that it is media, so that it plays with the phone on silent', () => {
    const p = phone(true), sound = new Sound(p.host);
    expect(sound.state).toBe('asleep');
    sound.look();
    expect(p.made).toHaveLength(0);
    sound.touched();
    expect([sound.state, p.session?.type, p.quiet.plays]).toEqual(['on', 'playback', 0]);
  });

  it('on an older iPhone plays a silent file for that, and starts it again when the phone has stopped it', async () => {
    const p = phone(false), sound = new Sound(p.host);
    sound.touched();
    await settled();
    sound.touched();
    expect(p.quiet.plays).toBe(1);
    p.made[0].interrupt();
    await settled();
    expect(p.quiet.plays).toBe(2);
    expect(sound.state).toBe('on');
  });

  it('wakes by itself when earphones come out, on what the phone plays through now', () => {
    const p = phone(true), sound = new Sound(p.host);
    sound.touched();
    for (let i = 0; i < 3; i += 1) {
      p.made[0].interrupt();
      expect(sound.state).toBe('on');
      p.tick(1000);
    }
    expect(p.made).toHaveLength(1);
    // Something nobody told of: the look every two seconds finds it.
    p.made[0].state = 'suspended';
    sound.look();
    expect(sound.state).toBe('on');
  });

  it('is made anew, once, if it won’t wake, and again at the next touch', () => {
    const p = phone(true), sound = new Sound(p.host), first = (sound.touched(), sound.context);
    p.stubborn = true;
    p.made[0].interrupt();
    p.tick(1000);
    expect(p.made).toHaveLength(2);
    expect(sound.context).not.toBe(first);
    for (let i = 0; i < 5; i += 1) {
      sound.look();
      p.tick(1000);
    }
    expect([p.made.length, sound.state]).toEqual([2, 'stopped']);
    p.stubborn = false;
    sound.touched();
    expect(sound.state).toBe('on');
  });

  it('claims nothing with her sounds turned all the way down, so that her own music goes on, and begins at once when they are turned up', () => {
    const p = phone(true), sound = new Sound(p.host);
    sound.want(false);
    sound.touched();
    expect([sound.state, p.made.length, p.session?.type]).toEqual(['off', 0, 'auto']);
    sound.want(true);
    expect([sound.state, p.session?.type]).toEqual(['on', 'playback']);
    sound.want(false);
    p.made[0].onstatechange?.();
    sound.look();
    p.tick(1000);
    expect([p.made[0].state, p.session?.type, p.made.length]).toEqual(['suspended', 'auto', 1]);
  });

  it('is quiet behind another app, stays so, and comes back with the game', () => {
    const p = phone(true), sound = new Sound(p.host);
    sound.touched();
    p.hide(true);
    sound.goAway(true);
    p.made[0].onstatechange?.();
    sound.look();
    expect(p.made[0].state).toBe('suspended');
    p.hide(false);
    sound.goAway(false);
    p.tick(300);
    expect(sound.state).toBe('on');
  });
});
