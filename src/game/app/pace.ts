/**
 * HOW FAR A LOAD IS, AND HOW LONG IT WILL STILL TAKE (Joshua, 2026-12-27: "actually loading/ETA like PocketForge and TOTL").
 *
 * What loads says how far it is, 0..1, step by step, and no step takes as long as its share says. So the phone keeps how the last load went, moment by moment
 * (`Trace`), as Galaxy Defenders does. With that a share becomes a part of the time, the bar goes evenly, and what is left is what was left then, as much slower
 * or faster as this load has gone so far. The very first time there is only this load to go by, and nothing is said before it has gone on for a while.
 *
 * Pure: the clock is handed in.
 */
import { formatMegabytes } from '../../engine/assets/loadMeter';

/** Shares and the milliseconds after which they were reached, both going up, from (0, 0) to (1, all of it). */
export type Trace = readonly (readonly [share: number, ms: number])[];

/** Without a load to compare with: so many milliseconds and so much of it have to be over before a guess is worth anything. */
const FIRST = { after: 2000, share: 0.08 };
/** A load that has gone on for less than this, ms, says nothing yet about how fast it is, and more than so many times slower is a hitch. Faster it is mostly because
    there was less to fetch, and what is left is building, which takes as long as ever. */
const TELLS = 800, MOST = 4, LEAST = 0.75;
/** No more moments than this are kept, and none closer together than so much of the way. */
const APART = 0.01;

const isTrace = (v: unknown): v is Trace =>
  Array.isArray(v) && v.length >= 2 && v.length <= 200 && v.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0))
  && v.every((p, i) => i === 0 || (p[0] >= v[i - 1][0] && p[1] >= v[i - 1][1])) && v.at(-1)[0] === 1 && v.at(-1)[1] > 0;
/** What was kept, if it is any good. */
export const readTrace = (v: unknown): Trace | null => (isTrace(v) ? v : null);

/** After how many milliseconds that load was so far. */
function msAt(trace: Trace, share: number): number {
  const i = trace.findIndex(([s]) => s >= share);
  if (i <= 0) return i === 0 ? trace[0][1] : trace[trace.length - 1][1];
  const [a, from] = trace[i - 1], [b, to] = trace[i];
  return from + (to - from) * (b > a ? (share - a) / (b - a) : 1);
}

export class Pace {
  private readonly began: number;
  private readonly way: [number, number][] = [[0, 0]];
  private at = 0;

  constructor(private readonly last: Trace | null, private readonly now: () => number = () => performance.now()) {
    this.began = now();
  }

  private get gone(): number {
    return this.now() - this.began;
  }

  /** It never goes back. */
  tell(share: number): void {
    const s = Math.min(1, Math.max(0, share));
    if (s <= this.at) return;
    this.at = s;
    if (s === 1 || s - this.way[this.way.length - 1][0] >= APART) this.way.push([s, Math.round(this.gone)]);
  }

  /** How much of the time is over, 0..1: how wide the bar is. */
  get share(): number {
    const { last, at } = this;
    return last === null ? at : msAt(last, at) / msAt(last, 1);
  }

  /** Seconds, or null while nobody can say. */
  get left(): number | null {
    const { last, at, gone } = this;
    if (at >= 1) return 0;
    const since = gone - this.way[this.way.length - 1][1];
    if (last === null) return gone < FIRST.after || at < FIRST.share ? null : ((gone - since) * (1 - at)) / at / 1000 - since / 1000;
    const then = msAt(last, at), slower = then < TELLS && gone < TELLS ? 1 : Math.min(MOST, Math.max(LEAST, Math.max(TELLS, gone - since) / Math.max(TELLS, then)));
    return ((msAt(last, 1) - then) * slower - since) / 1000;
  }

  /** How it went, for the next one, or null when it didn't get there. */
  get trace(): Trace | null {
    return this.at === 1 ? this.way : null;
  }
}

/** What has come in over the net: bytes, of how many if that is known, and bytes a second. */
export interface Come {
  readonly bytes: number;
  readonly of?: number;
  readonly speed: number;
}

/** "about 12 s left", or '' where nobody can say. It is no promise: when the time is up and it is still going on, it is nearly there. */
export function leftWords(seconds: number | null): string {
  if (seconds === null) return '';
  if (seconds < 1.5) return 'almost there';
  const s = Math.round(seconds);
  if (s < 60) return `about ${s} s left`;
  return `about ${Math.floor(s / 60)} min${s < 600 && s % 60 >= 10 ? ` ${Math.floor((s % 60) / 10) * 10} s` : ''} left`;
}

/** "3.2 of 8.4 MB · 0.8 MB/s", or '' when nothing had to be fetched. */
export function comeWords({ bytes, of, speed }: Come): string {
  if (bytes < 50_000) return '';
  const got = of === undefined ? formatMegabytes(bytes) : `${(Math.min(bytes, of) / 1e6).toFixed(1)} of ${formatMegabytes(of)}`;
  return speed >= 50_000 ? `${got} · ${formatMegabytes(speed)}/s` : got;
}

/** The two lines under a bar. All of it only when it is all there. */
export const numbersOf = (share: number, left: number | null, come: Come | null): readonly [string, string] =>
  [[`${Math.min(share >= 1 ? 100 : 99, Math.floor(share * 100))}%`, share >= 1 ? '' : leftWords(left)].filter((w) => w !== '').join(' · '), come === null ? '' : comeWords(come)];
