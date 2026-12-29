/** The sounds are fetched behind the loading bar, and the player of sounds is handed each file once (Joshua, 2026-12-29). */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Fetched, soundFiles } from '../../src/game/sound/fetched';

const bytesOf = (n: number): ArrayBuffer => new Uint8Array([n]).buffer;
const first = async (bytes: Promise<ArrayBuffer | null>): Promise<number | null> => { const b = await bytes; return b === null ? null : new Uint8Array(b)[0]; };

describe('the sounds behind the loading bar', () => {
  it('are every file of every sound, and each of them is there to be fetched', () => {
    const files = soundFiles();
    expect(files.length).toBeGreaterThan(100);
    expect(new Set(files).size).toBe(files.length);
    for (const path of files) expect(existsSync(join('public', path)), path).toBe(true);
  });

  it('come a few at a time, and the bar is told after each how far it is', async () => {
    let atOnce = 0, most = 0;
    const asked: string[] = [], told: number[] = [];
    const store = new Fetched(async (path) => {
      asked.push(path);
      most = Math.max(most, atOnce += 1);
      await new Promise((done) => setTimeout(done, 1));
      atOnce -= 1;
      return bytesOf(asked.length);
    });
    const files = Array.from({ length: 10 }, (_, i) => `audio/sfx/x-${i + 1}.mp3`);
    await store.fetch(files, (share) => told.push(share));
    expect(asked.sort()).toEqual([...files].sort());
    expect(most).toBeLessThanOrEqual(4);
    expect(most).toBeGreaterThan(1);
    expect(told).toHaveLength(10);
    expect(told.at(-1)).toBe(1);
    expect([...told].sort((a, b) => a - b)).toEqual(told);
    expect(store.kept).toBe(10);
  });

  it('hands each file over once, and after that it comes over the net again', async () => {
    let reads = 0;
    const store = new Fetched(async () => bytesOf(reads += 1));
    await store.fetch(['a', 'b']);
    expect(reads).toBe(2);
    expect(await first(store.bytes('a'))).not.toBeNull();
    expect(reads).toBe(2);
    expect(store.kept).toBe(1);
    await first(store.bytes('a'));
    expect(reads).toBe(3);
    // What was never fetched behind the bar is fetched when it is asked for.
    await first(store.bytes('never'));
    expect(reads).toBe(4);
  });

  it('lets whoever asks early wait for the fetching there is, and starts no second one', async () => {
    let reads = 0;
    const let_go: (() => void)[] = [];
    const store = new Fetched((path) => new Promise((done) => { reads += 1; let_go.push(() => done(bytesOf(path.length))); }));
    const all = store.fetch(['one', 'three']);
    const early = first(store.bytes('three'));
    expect(reads).toBe(2);
    for (const go of let_go) go();
    await all;
    expect(await early).toBe(5);
    expect(reads).toBe(2);
  });

  it('takes a file that is not there, or a net that fails, as silence and goes on', async () => {
    const told: number[] = [];
    const store = new Fetched(async (path) => { if (path === 'broken') throw new Error('no net'); return path === 'missing' ? null : bytesOf(7); });
    await store.fetch(['broken', 'missing', 'fine'], (share) => told.push(share));
    expect(told.at(-1)).toBe(1);
    expect(await first(store.bytes('broken'))).toBeNull();
    expect(await first(store.bytes('missing'))).toBeNull();
    expect(await first(store.bytes('fine'))).toBe(7);
  });

  it('fetches nothing a second time, and with nothing to fetch it is over at once', async () => {
    let reads = 0;
    const store = new Fetched(async () => bytesOf(reads += 1));
    await store.fetch(['a', 'b']);
    const told: number[] = [];
    await store.fetch(['a', 'b'], (share) => told.push(share));
    expect(reads).toBe(2);
    expect(told).toEqual([1]);
  });
});
