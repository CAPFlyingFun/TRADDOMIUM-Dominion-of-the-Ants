// @vitest-environment jsdom
/** How far a load is, and how long it will still take. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { comeWords, leftWords, numbersOf, Pace, readTrace, type Trace } from '../../src/game/app/pace';
import { looseShelf } from '../../src/game/app/shelf';
import { Loading } from '../../src/game/ui/Loading';

/** Half of the way took two seconds, and the other half eight. */
const LAST: Trace = [[0, 0], [0.5, 2000], [1, 10_000]];
const at = (last: Trace | null): { pace: Pace; to: (ms: number, share?: number) => void } => {
  let now = 5000;
  const pace = new Pace(last, () => now);
  return { pace, to: (ms, share) => { now = 5000 + ms; if (share !== undefined) pace.tell(share); } };
};

describe('the time a load takes', () => {
  it('goes by the last one: the bar is as far as the time is', () => {
    const { pace, to } = at(LAST);
    expect([pace.share, pace.left]).toEqual([0, 10]);
    to(2000, 0.5);
    expect([pace.share, pace.left]).toEqual([0.2, 8]);
    // It goes on counting while nothing new is said.
    to(5000);
    expect([pace.share, pace.left]).toEqual([0.2, 5]);
    to(6000, 0.75);
    expect([pace.share, pace.left]).toEqual([0.6, 4]);
  });

  it('goes slower when this one is slower, but what was only fetched faster doesn’t make the building of it faster', () => {
    const slow = at(LAST), quick = at(LAST);
    slow.to(4000, 0.5);
    expect(slow.pace.left).toBe(16);
    quick.to(300, 0.5);
    expect(quick.pace.left).toBeGreaterThanOrEqual(6);
  });

  it('says nothing the first time until there is something to go by, and keeps how it went', () => {
    const { pace, to } = at(null);
    to(1000, 0.2);
    expect(pace.left).toBeNull();
    to(4000, 0.4);
    expect(pace.left).toBeCloseTo(6);
    expect(pace.trace).toBeNull();
    // Back it never goes.
    to(5000, 0.1);
    expect(pace.share).toBe(0.4);
    to(9000, 1);
    expect(pace.left).toBe(0);
    expect(readTrace(JSON.parse(JSON.stringify(pace.trace)))).toEqual([[0, 0], [0.2, 1000], [0.4, 4000], [1, 9000]]);
  });

  it('is said in words, and rubbish on the phone is let go of', () => {
    expect([null, 0.4, 12.3, 75, 754].map(leftWords)).toEqual(['', 'almost there', 'about 12 s left', 'about 1 min 10 s left', 'about 12 min left']);
    expect(comeWords({ bytes: 3_200_000, of: 8_400_000, speed: 800_000 })).toBe('3.2 of 8.4 MB · 0.8 MB/s');
    expect(comeWords({ bytes: 3_200_000, speed: 0 })).toBe('3.2 MB');
    expect(comeWords({ bytes: 200, speed: 9e9 })).toBe('');
    expect(numbersOf(0.999, 3, null)).toEqual(['99% · about 3 s left', '']);
    expect(numbersOf(1, 0, null)).toEqual(['100%', '']);
    for (const bad of [null, 'x', [], [[0, 0]], [[0, 0], [1, 0]], [[0, 0], [0.5, 900], [1, 100]], [[0, 0], [0.9, 100]]]) expect(readTrace(bad)).toBeNull();
  });
});

describe('the loading screen of a world', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const screen = (): { cover: ConstructorParameters<typeof Loading>[0]; said: unknown[] } => {
    const said: unknown[] = [];
    return { said, cover: { close: () => said.push('closed'), say: (_share, words, numbers) => said.push(words, numbers), open: async () => { said.push('open'); } } };
  };

  it('is the cover, and knows the next time how long it takes', async () => {
    const shelf = looseShelf(), { said, cover } = screen(), first = new Loading(cover, shelf);
    // Nothing of the last one is on it when it is seen.
    expect(said).toEqual(['Getting ready', ['0%', ''], 'closed']);
    first.show(0.4, 'Mapping the island');
    expect(said.slice(-2)).toEqual(['Mapping the island', ['40%', '']]);
    await vi.advanceTimersByTimeAsync(4000);
    first.show(0.8, 'Opening your eyes');
    await vi.advanceTimersByTimeAsync(4000);
    first.leave();
    expect(said.at(-1)).toBe('open');
    const again = screen(), next = new Loading(again.cover, shelf);
    expect(again.said[1]).toEqual(['0% · about 8 s left', '']);
    // It didn't come about, and it is said only once.
    next.dispose();
    next.dispose();
    expect(again.said.filter((s) => s === 'open').length).toBe(1);
  });

  it('doesn’t learn from one that was put away in between, or didn’t get there', async () => {
    const shelf = looseShelf(), away = new Loading(screen().cover, shelf);
    away.show(0.5, 'x');
    document.dispatchEvent(new Event('visibilitychange'));
    away.leave();
    const failed = new Loading(screen().cover, shelf);
    failed.show(0.5, 'x');
    failed.dispose();
    expect(shelf.read('loading')).toBeNull();
  });
});
