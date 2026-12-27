// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fullHeight } from '../../src/game/app/fullScreen';
import { isStale, settled, watchTurning, type Held } from '../../src/game/app/turning';
import { measureGlass } from '../../src/game/controls/glass';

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
    // Laid out as if it were upright and made to fit.
    expect(isStale(at(980, 452, true))).toBe(true);
    // Only as much too low as a status bar is high: having it laid out afresh doesn't mend that, its height is put right instead.
    expect(isStale(at(932, 371, true))).toBe(false);
  });
  it('leaves a page alone where the browser doesn’t say how it is held', () => expect(isStale(at(430, 932, null))).toBe(false));
});

describe('how high the screen is', () => {
  const app = (wide: number, high: number): number | null => fullHeight({ wide, high, screen: PLUS, app: true });
  it('is the phone’s own height where the page was laid out a status bar short of it', () => {
    expect([app(932, 430), app(932, 371), app(430, 932), app(430, 873)]).toEqual([430, 430, 932, 932]);
    // Safari's page zoom, which the game on the home screen takes from its website: 115 %.
    expect(app(810, 323)).toBe(374);
  });
  it('is what the browser says in a tab, in part of an iPad’s screen, and while the page still has its old shape', () => {
    expect(fullHeight({ wide: 932, high: 369, screen: PLUS, app: false })).toBeNull();
    expect([app(500, 430), app(932, 200)]).toEqual([null, null]);
  });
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
    for (const [key, value] of [['width', 430], ['height', 932]] as const) Object.defineProperty(window.screen, key, { value, configurable: true });
    Object.defineProperty(navigator, 'standalone', { value: false, configurable: true });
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

  it('writes the real height down for everybody, and says when it has come to rest', async () => {
    const root = document.documentElement, high = (): string => root.style.getPropertyValue('--app-h');
    expect(high()).toBe('932px');
    Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });
    // It is told of the turn before it has its new size.
    hold(430, 932, 'landscape-primary');
    window.dispatchEvent(new Event('orientationchange'));
    const rest = vi.fn();
    void settled().then(rest);
    await vi.advanceTimersByTimeAsync(600);
    expect(rest).not.toHaveBeenCalled();
    hold(932, 371, 'landscape-primary');
    await vi.advanceTimersByTimeAsync(700);
    expect(rest).toHaveBeenCalled();
    expect([high(), measureGlass().high, root.classList.contains('is-low')]).toEqual(['430px', 430, false]);
  });

  it('puts back a page that was left lying to one side', () => {
    Object.defineProperty(window, 'scrollX', { value: 40, configurable: true });
    vi.advanceTimersByTime(1000);
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
    Object.defineProperty(window, 'scrollX', { value: 0, configurable: true });
  });
});
