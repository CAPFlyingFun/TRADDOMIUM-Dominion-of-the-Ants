/**
 * WHAT EACH PLAYER SETS FOR HERSELF: how fast she likes to go within what the
 * world allows, and how it looks. Kept on this phone. The world never hears of
 * any of it, so nothing here may let her do more than the world's own numbers
 * (`settings.ts`) let everybody do: every speed is a share of those, 100% at most.
 *
 * `dials` are the numbers with a slider; the rest are choices.
 */
export type SpeedMode = 'adaptive' | 'slow' | 'normal';
export const SPEED_MODES: readonly SpeedMode[] = Object.freeze(['adaptive', 'slow', 'normal']);
export const MODE_NAMES: Readonly<Record<SpeedMode, string>> = Object.freeze({ adaptive: 'Adaptive', slow: 'Slow', normal: 'Normal' });

/** A number that can be moved: everything a slider needs to know about it. */
export interface Dial {
  readonly id: string;
  readonly label: string;
  readonly unit: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

export interface MyDials {
  /** Adaptive: her speed to begin with and at full travel, % of her top speeds. */
  readonly precision: number;
  readonly travel: number;
  /** Seconds of steady sprinting before she speeds up, and seconds it then takes. */
  readonly delay: number;
  readonly change: number;
  /** Slow: % of her top speeds. */
  readonly slow: number;
  /** The rush of the ground, in every mode: the real speeds it starts and is all there at, cm/s, and how strong that is, %. */
  readonly blurFrom: number;
  readonly blurFull: number;
  readonly blurStrength: number;
}

export interface MySettings extends MyDials {
  readonly mode: SpeedMode;
  readonly blur: boolean;
  /** May the stick, and the L key, lock her going? */
  readonly lock: boolean;
}

export type DialId = keyof MyDials;

export interface MyDial extends Dial {
  readonly id: DialId;
  readonly group: 'speed' | 'blur';
}

const dial = (group: MyDial['group'], id: DialId, label: string, unit: string, value: number, min: number, max: number, step: number): MyDial =>
  Object.freeze({ group, id, label, unit, value, min, max, step });

export const MY_DIALS: readonly MyDial[] = Object.freeze([
  dial('speed', 'precision', 'Adaptive: precision speed', '%', 50, 20, 100, 5),
  dial('speed', 'travel', 'Adaptive: travel speed', '%', 100, 50, 100, 5),
  dial('speed', 'delay', 'Adaptive: wait before speeding up', 's', 5, 0, 15, 0.5),
  dial('speed', 'change', 'Adaptive: time to speed up', 's', 2, 0.25, 6, 0.25),
  dial('speed', 'slow', 'Slow: speed', '%', 50, 20, 90, 5),
  dial('blur', 'blurFrom', 'Blur starts at', 'cm/s', 6, 0, 40, 1),
  dial('blur', 'blurFull', 'Blur is full at', 'cm/s', 12, 1, 80, 1),
  dial('blur', 'blurStrength', 'Blur strength', '%', 100, 10, 100, 5),
]);

export const MY_DEFAULTS: MySettings = Object.freeze({
  ...(Object.fromEntries(MY_DIALS.map((d) => [d.id, d.value])) as unknown as MyDials), mode: 'adaptive', blur: true, lock: true,
});

/** Anything at all turned into settings that are safe to use. */
export function readMine(raw: unknown, base: MySettings = MY_DEFAULTS): MySettings {
  const from = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const out: Record<string, unknown> = { ...base };
  for (const d of MY_DIALS) {
    const v = from[d.id];
    if (typeof v === 'number' && Number.isFinite(v)) out[d.id] = Math.min(d.max, Math.max(d.min, v));
  }
  if ((SPEED_MODES as readonly unknown[]).includes(from.mode)) out.mode = from.mode;
  if (typeof from.blur === 'boolean') out.blur = from.blur;
  if (typeof from.lock === 'boolean') out.lock = from.lock;
  return Object.freeze(out as unknown as MySettings);
}

const KEY = 'dominion.mine';
/** v3.0.1 kept only whether Slow was on. */
const OLD_KEY = 'dominion.slow';

function load(): MySettings {
  try {
    const kept = localStorage.getItem(KEY);
    if (kept !== null) return readMine(JSON.parse(kept));
    return readMine({ mode: localStorage.getItem(OLD_KEY) === '1' ? 'slow' : undefined });
  } catch {
    // Storage can be off, full or holding rubbish.
    return MY_DEFAULTS;
  }
}

/** Her settings, shared by the thumbs, the panel and the picture, and written down whenever one changes. */
export class MineBox {
  private value = load();
  private readonly listeners = new Set<(s: MySettings) => void>();

  get now(): MySettings {
    return this.value;
  }

  change(next: Partial<MySettings>): void {
    this.value = readMine(next, this.value);
    try {
      // Only what she changed: a default that is improved later still reaches everyone who left it alone.
      const changed = Object.entries(this.value).filter(([id, v]) => v !== MY_DEFAULTS[id as keyof MySettings]);
      localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(changed)));
    } catch {
      // It works until the game is closed.
    }
    for (const cb of [...this.listeners]) cb(this.value);
  }

  /** Adaptive, Slow, Normal, and round again. */
  nextMode(): void {
    this.change({ mode: SPEED_MODES[(SPEED_MODES.indexOf(this.value.mode) + 1) % SPEED_MODES.length] });
  }

  onChange(cb: (s: MySettings) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }
}
