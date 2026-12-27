/** WHAT COMES IN OVER THE NET from here on, as the browser itself counts it: whole files, packed as they are sent. What it had already isn't in it. */
import type { Come } from './pace';

/** Nothing has come for so long, ms: then there is no speed. */
const QUIET = 1500;

export class Traffic {
  private bytes = 0;
  private from = Infinity;
  private to = 0;
  private readonly watch: PerformanceObserver | null;

  constructor(private readonly began = performance.now()) {
    try {
      this.watch = new PerformanceObserver((list) => {
        for (const e of list.getEntries() as PerformanceResourceTiming[]) this.add(e);
      });
      this.watch.observe({ type: 'resource' });
    } catch {
      // An old browser: then nothing is said about it.
      this.watch = null;
    }
  }

  private add({ transferSize, encodedBodySize, requestStart, responseEnd }: PerformanceResourceTiming): void {
    if (!(transferSize > 0) || requestStart < this.began) return;
    this.bytes += encodedBodySize || transferSize;
    this.from = Math.min(this.from, requestStart);
    this.to = Math.max(this.to, responseEnd);
  }

  /** `coming`: so much is there of one that isn't all there yet. */
  come(coming = 0): Come {
    const { bytes, from, to } = this, now = performance.now(), until = coming > 0 ? now : to, since = Math.min(from, this.began);
    return { bytes: bytes + coming, speed: until > since && now - until < QUIET ? ((bytes + coming) / Math.max(250, until - since)) * 1000 : 0 };
  }

  stop(): void {
    this.watch?.disconnect();
  }
}
