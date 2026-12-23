/**
 * WHAT EACH PLAYER SETS FOR HERSELF: how fast she likes to go within what the
 * world allows, and how it looks. Kept on this phone. The world never hears of
 * any of it, so nothing here may let her do more than the world's own numbers
 * (`settings.ts`) let everybody do: her speed is one of the world's five.
 *
 * `dials` are the numbers with a slider; the rest are choices.
 */
import { isPaceId, PACES, type PaceId } from './ants/paces';
import { isTextureChoice, type TextureChoice } from './ground/materials';
import { isSharpness, type Sharpness } from './scene/sharpness';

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
  /** The rush of the ground, whatever speed is chosen: the real speeds it starts and is all there at, cm/s, and how strong that is, %. */
  readonly blurFrom: number;
  readonly blurFull: number;
  readonly blurStrength: number;
  /** How much she sees at once, degrees from the top of the picture to the bottom. */
  readonly fov: number;
  /** Frames a second that Auto sharpness holds. */
  readonly holdFps: number;
}

export interface MySettings extends MyDials {
  /** The pace the stick builds up to and no further. It changes when she picks another, and never otherwise. */
  readonly pace: PaceId;
  readonly blur: boolean;
  /** May the stick, and the L key, lock her going? */
  readonly lock: boolean;
  /** Which size of picture the island is dressed in, or none (`ground/materials.ts`). */
  readonly textures: TextureChoice;
  /** Do the pictures have their shapes with them: real depth close to, and light that falls on their bumps? */
  readonly depth: boolean;
  /** How many dots are drawn (`scene/sharpness.ts`). */
  readonly sharpness: Sharpness;
}

export type DialId = keyof MyDials;

export interface MyDial extends Dial {
  readonly id: DialId;
}

const dial = (id: DialId, label: string, unit: string, value: number, min: number, max: number, step: number): MyDial =>
  Object.freeze({ id, label, unit, value, min, max, step });

/** A phone, or a tablet. A computer has the strength for more frames. */
const PHONE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export const MY_DIALS: readonly MyDial[] = Object.freeze([
  dial('blurFrom', 'Blur starts at', 'cm/s', 6, 0, 40, 1),
  dial('blurFull', 'Blur is full at', 'cm/s', 12, 1, 80, 1),
  dial('blurStrength', 'Blur strength', '%', 100, 10, 100, 5),
  dial('fov', 'Field of view', '°', 60, 40, 90, 1),
  dial('holdFps', 'Frame rate to hold', 'FPS', PHONE ? 30 : 60, 20, 60, 5),
]);

export const MY_DEFAULTS: MySettings = Object.freeze({
  ...(Object.fromEntries(MY_DIALS.map((d) => [d.id, d.value])) as unknown as MyDials), pace: 'march', blur: true, lock: true, textures: 'medium',
  depth: true, sharpness: 'auto',
});

/** Anything at all turned into settings that are safe to use. */
export function readMine(raw: unknown, base: MySettings = MY_DEFAULTS): MySettings {
  const from = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const out: Record<string, unknown> = { ...base };
  for (const d of MY_DIALS) {
    const v = from[d.id];
    if (typeof v === 'number' && Number.isFinite(v)) out[d.id] = Math.min(d.max, Math.max(d.min, v));
  }
  if (isPaceId(from.pace)) out.pace = from.pace;
  if (isTextureChoice(from.textures)) out.textures = from.textures;
  if (isSharpness(from.sharpness)) out.sharpness = from.sharpness;
  if (typeof from.depth === 'boolean') out.depth = from.depth;
  if (typeof from.blur === 'boolean') out.blur = from.blur;
  if (typeof from.lock === 'boolean') out.lock = from.lock;
  return Object.freeze(out as unknown as MySettings);
}

const KEY = 'dominion.mine';

function load(): MySettings {
  try {
    const kept = localStorage.getItem(KEY);
    return kept === null ? MY_DEFAULTS : readMine(JSON.parse(kept));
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

  /** The next faster speed, and from the fastest round to the slowest. */
  nextPace(): void {
    this.change({ pace: PACES[(PACES.findIndex((p) => p.id === this.value.pace) + 1) % PACES.length].id });
  }

  onChange(cb: (s: MySettings) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }
}
