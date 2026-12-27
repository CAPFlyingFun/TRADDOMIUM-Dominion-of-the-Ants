// @vitest-environment jsdom
/** From the first picture to the main menu, and what becomes of a newer version. */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { boot, WAITS } from '../../src/game/app/boot';
import { CHECK_GAP_MS, RECHECK_MS, watchForUpdates, type UpdateWatch, type UpdateWatchDeps, type Why } from '../../src/game/app/updateCheck';
import { Updates, updateWords } from '../../src/game/app/updates';
import { Cover } from '../../src/game/ui/Cover';

/** The page as it is before any of the game has arrived. */
const page = readFileSync('index.html', 'utf8').split('<body>')[1].split('<script')[0];
const cover = (): string => (document.getElementById('cover') as HTMLElement).className;
const words = (): string => document.querySelector('.c-words')?.textContent ?? '';

class Phone {
  matches = true;
  private readonly told: (() => void)[] = [];
  addEventListener(_: 'change', cb: () => void): void {
    this.told.push(cb);
  }
  turn(upright: boolean): void {
    this.matches = upright;
    for (const cb of this.told) cb();
  }
}
/** The page has its new size when `rests` is called. */
const made = (upright: boolean): { it: Cover; phone: Phone; rests: () => Promise<void> } => {
  const phone = new Phone(), waiting: (() => void)[] = [];
  phone.matches = upright;
  return {
    phone, it: new Cover(document.getElementById('cover'), phone, () => new Promise((done) => waiting.push(done))),
    rests: async () => { for (const done of waiting.splice(0)) done(); await vi.advanceTimersByTimeAsync(400); },
  };
};

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = page;
});
afterEach(() => { vi.useRealTimers(); });

describe('the cover', () => {
  it('is there from the first moment, and goes only when the page has its size', async () => {
    expect(cover()).toBe('is-up is-loading');
    const { it: over, rests } = made(false);
    void over.open();
    await vi.advanceTimersByTimeAsync(1000);
    expect(cover()).toBe('is-up is-loading');
    await rests();
    expect(cover()).toBe('is-begun');
  });

  it('is there for a world too, on its side as well as upright, and asks for a turn if she turns it as it goes', async () => {
    const { it: over, phone, rests } = made(false);
    void over.open();
    await rests();
    over.say(0, 'Getting ready');
    over.close();
    expect([cover(), words()]).toEqual(['is-begun is-loading is-up', 'Getting ready']);
    await rests();
    expect(cover()).toBe('is-begun is-loading is-up');
    void over.open();
    phone.turn(true);
    await rests();
    expect(cover()).toBe('is-begun is-up');
    phone.turn(false);
    await rests();
    expect(cover()).toBe('is-begun');
  });

  it('asks for the phone to be turned once everything is there, and not before', async () => {
    const { it: over, phone, rests } = made(true);
    over.say(0.4, 'Checking for updates');
    expect([cover(), words()]).toEqual(['is-up is-loading', 'Checking for updates']);
    await over.open();
    expect(cover()).toBe('is-up');
    phone.turn(false);
    expect(cover()).toBe('is-up');
    await rests();
    expect(cover()).toBe('is-begun');
    // Turned upright in the middle of the game, and back and forth faster than the page can follow.
    phone.turn(true);
    expect(cover()).toBe('is-begun is-up');
    phone.turn(false);
    phone.turn(true);
    await rests();
    expect(cover()).toBe('is-begun is-up');
    phone.turn(false);
    await rests();
    expect(cover()).toBe('is-begun');
  });

  it('may be turned while it loads, and stays until it has', async () => {
    const { it: over, phone, rests } = made(true);
    phone.turn(false);
    await rests();
    expect(cover()).toBe('is-up is-loading');
    void over.open();
    await rests();
    expect(cover()).toBe('is-begun');
    over.raise('Updating to v3.0.61');
    expect([cover(), words()]).toEqual(['is-begun is-up is-loading', 'Updating to v3.0.61']);
  });
});

/** A server that has `live`, or doesn't answer. */
const watching = (live: () => string | null, may: (why: Why) => boolean = (why) => why === 'start', href = 'https://ants.test/game/'): { watch: UpdateWatch; went: string[]; held: string[]; back: () => void; tick: () => void; clock: { now: number } } => {
  const went: string[] = [], held: string[] = [], clock = { now: 1_000_000 };
  let back = (): void => {}, tick = (): void => {};
  const deps: UpdateWatchDeps = {
    running: 'aaaaaaa', href: () => href, mayReload: may, now: () => clock.now, navigate: (to) => went.push(to), rewrite: () => {}, onHeld: ({ version }) => held.push(version),
    fetchJson: async () => { const commit = live(); if (commit === null) throw new Error('offline'); return { commit, version: `of ${commit}` }; },
    onVisible: (cb) => { back = cb; return () => {}; }, every: (ms, cb) => { expect(ms).toBe(RECHECK_MS); tick = cb; return () => {}; },
  };
  return { watch: watchForUpdates(deps), went, held, back: () => back(), tick: () => tick(), clock };
};

describe('a newer version', () => {
  it('is simply loaded when the game starts, and once only', async () => {
    const { watch, went, held } = watching(() => 'bbbbbbb');
    expect((await watch.check('start'))?.kind).toBe('reload');
    expect([went, held]).toEqual([['https://ants.test/game/?update=bbbbbbb'], []]);
    // The server still had the old page for it.
    const again = watching(() => 'bbbbbbb', undefined, went[0]);
    expect((await again.watch.check('start'))?.kind).toBe('stuck');
    expect(again.went).toEqual([]);
  });

  it('is told of in the middle of something, and loaded when she says so', async () => {
    let live = 'aaaaaaa';
    const { watch, went, held, tick, back, clock } = watching(() => live);
    expect((await watch.check('start'))?.kind).toBe('current');
    live = 'bbbbbbb';
    // Too soon after the last look.
    back();
    await vi.advanceTimersByTimeAsync(0);
    expect(held).toEqual([]);
    clock.now += CHECK_GAP_MS;
    tick();
    await vi.advanceTimersByTimeAsync(0);
    expect([went, held]).toEqual([[], ['of bbbbbbb']]);
    watch.install();
    expect(went).toEqual(['https://ants.test/game/?update=bbbbbbb']);
  });

  it('is asked for by hand at any time', async () => {
    let live: string | null = 'aaaaaaa';
    const { watch, went } = watching(() => live), updates = new Updates();
    expect(updates.can).toBe(false);
    updates.serve({ ask: () => watch.check('asked'), install: () => watch.install() });
    const asked = async (): Promise<string> => { await updates.ask(); return updateWords(updates); };
    expect(updateWords(updates)).toBe('Check for updates');
    expect(await asked()).toBe('You have the newest');
    live = null;
    expect(await asked()).toBe('No answer. Try again');
    updates.found({ commit: 'bbbbbbb', version: '3.0.61' });
    expect(await asked()).toBe('Update to v3.0.61');
    updates.putOff();
    updates.found({ commit: 'bbbbbbb', version: '3.0.61' });
    expect(updates.later).toBe(true);
    updates.found({ commit: 'ccccccc', version: '3.0.62' });
    expect([updates.later, went]).toEqual([false, []]);
  });
});

describe('the start', () => {
  it('looks for a newer version, waits for the picture, and opens', async () => {
    const { it: over, rests } = made(false), { watch } = watching(() => 'aaaaaaa');
    let drawn = (): void => {};
    void boot(over, watch, new Promise<void>((done) => { drawn = done; }));
    expect(words()).toBe('Checking for updates');
    await vi.advanceTimersByTimeAsync(10);
    expect([words(), cover()]).toEqual(['Getting the main menu ready', 'is-up is-loading']);
    drawn();
    await vi.advanceTimersByTimeAsync(10);
    await rests();
    expect(cover()).toBe('is-begun');
  });

  it('opens without a signal and without a picture', async () => {
    const { it: over, rests } = made(false), never = { check: () => new Promise(() => {}) } as unknown as UpdateWatch;
    void boot(over, never, Promise.reject(new Error('no picture')));
    await vi.advanceTimersByTimeAsync(WAITS.answer + 10);
    await rests();
    expect(cover()).toBe('is-begun');
  });

  it('stays covered while a newer version takes over', async () => {
    const { it: over, rests } = made(false), { watch, went } = watching(() => 'bbbbbbb');
    void boot(over, watch, Promise.resolve());
    await vi.advanceTimersByTimeAsync(WAITS.answer + 1000);
    await rests();
    expect([went.length, cover()]).toEqual([1, 'is-up is-loading']);
  });
});
