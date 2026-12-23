// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isStale, watchTurning, type Held } from '../../src/game/app/turning';

const PLUS: readonly [number, number] = [430, 932];

describe('is the page still the shape it had before the phone was turned?', () => {
  const at = (wide: number, high: number, sideways: boolean | null, app = true): Held => ({ wide, high, screen: PLUS, sideways, app });
  it('knows a page that is right, either way up', () => {
    expect(isStale(at(932, 430, true))).toBe(false);
    expect(isStale(at(430, 932, false))).toBe(false);
    // In a tab the browser's bars take some of the height, and nobody knows how much.
    expect(isStale(at(932, 369, true, false))).toBe(false);
  });
  it('knows one that was left behind', () => {
    expect(isStale(at(430, 932, true))).toBe(true);
    expect(isStale(at(430, 932, true, false))).toBe(true);
    // As wide as it should be and not as high, or laid out as if it were upright and made to fit.
    expect(isStale(at(932, 371, true))).toBe(true);
    expect(isStale(at(980, 452, true))).toBe(true);
  });
  it('leaves a page alone where the browser doesn’t say how it is held', () => expect(isStale(at(430, 932, null))).toBe(false));
});

describe('a turn', () => {
  const CONTENT = 'width=device-width, initial-scale=1.0, viewport-fit=cover';
  let stop = (): void => {};
  let written: string[] = [];
  const hold = (wide: number, high: number, type: string): void => {
    for (const [on, key, value] of [[window, 'innerWidth', wide], [window, 'innerHeight', high], [window.screen, 'orientation', { type }]] as const) Object.defineProperty(on, key, { value, configurable: true });
  };
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame'] });
    document.head.innerHTML = `<meta name="viewport" content="${CONTENT}">`;
    window.matchMedia = () => ({ addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList;
    window.scrollTo = vi.fn();
    written = [];
    hold(430, 932, 'portrait-primary');
    const meta = document.querySelector('meta')!, set = meta.setAttribute.bind(meta);
    meta.setAttribute = (k, v) => {
      written.push(v);
      set(k, v);
    };
    stop = watchTurning();
    vi.advanceTimersByTime(3000);
  });
  afterEach(() => {
    stop();
    vi.useRealTimers();
  });

  it('has the size worked out again until it is right, and leaves it at that', () => {
    expect(written).toEqual([]);
    hold(430, 932, 'landscape-primary');
    window.dispatchEvent(new Event('orientationchange'));
    vi.advanceTimersByTime(400);
    expect(written.length).toBeGreaterThanOrEqual(4);
    expect(written.at(-1)).toBe(CONTENT);
    hold(932, 430, 'landscape-primary');
    const before = written.length;
    vi.advanceTimersByTime(20_000);
    expect(written.length).toBe(before);
  });

  it('gives up on a page that never gets there, but not for the next turn', () => {
    hold(430, 932, 'landscape-primary');
    window.dispatchEvent(new Event('orientationchange'));
    vi.advanceTimersByTime(60_000);
    expect(written.length).toBe(12);
    window.dispatchEvent(new Event('orientationchange'));
    vi.advanceTimersByTime(60_000);
    expect(written.length).toBe(24);
  });

  it('tells everyone about a size that changed without a word, once', () => {
    const told = vi.fn();
    window.addEventListener('resize', told);
    hold(932, 430, 'landscape-primary');
    vi.advanceTimersByTime(5000);
    expect(told).toHaveBeenCalledTimes(1);
    window.removeEventListener('resize', told);
  });

  it('puts back a page that was left lying to one side', () => {
    Object.defineProperty(window, 'scrollX', { value: 40, configurable: true });
    vi.advanceTimersByTime(1000);
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
    Object.defineProperty(window, 'scrollX', { value: 0, configurable: true });
  });
});
