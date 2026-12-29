/**
 * ALL THE SOUNDS OF AN ANT THERE ARE, as a table: `data/sfx.json` says which, how many takes of each, how loud, how far it carries, and how much each time differs
 * from the last. The sounds themselves are files, `public/audio/sfx/<name>-<n>.mp3`, n from 1 (Joshua's ElevenLabs made them from `scripts/sounds.json`, and
 * `scripts/sfx.py` cut them and made them as loud as their row says). A sound whose files aren't there makes no sound, and nothing else goes wrong.
 *
 * `loud` is how loud a sound's loudest moment is as it is played with Effects all the way up, dB under full (the loudest 30 ms of it): one column to read down and
 * compare. Steps stand far below a bite, a bite below a blow.
 *
 * Pure.
 */
import table from '../data/sfx.json';

export type SfxId = keyof typeof table.sounds;

export interface Sfx {
  /** As it is called in Settings → Sound → Sound test, and under which heading. */
  readonly name: string;
  readonly group: string;
  readonly takes: number;
  readonly loud: number;
  /** From how far off somebody else's is heard at all, cm. 0: it is only ever her own. */
  readonly reach: number;
  /** Each time it is a little higher or lower, by up to this share, and louder or softer by up to so many dB. */
  readonly tune: number;
  readonly sway: number;
  /** It goes round and round for as long as it is wanted, and is the same again after so many seconds. */
  readonly loop?: number;
}

/** One sound as numbers. With `right` it has two sides. */
export interface Made {
  readonly rate: number;
  readonly left: Float32Array;
  readonly right?: Float32Array;
}

export const SFX = table.sounds as Readonly<Record<SfxId, Sfx>>;
export const SFX_IDS = Object.freeze(Object.keys(SFX)) as readonly SfxId[];
/** No more than this many sounds at once, the beds apart. And no sound's highest point is over this share of full. */
export const VOICES = table.voices, PEAK = table.peak;
/** A sound's name in its files: `stepSoil` is `step-soil`. */
export const fileOf = (id: SfxId): string => id.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
/** Its files, one for each take. */
export const filesOf = (id: SfxId): readonly string[] => Array.from({ length: SFX[id].takes }, (_, i) => `audio/sfx/${fileOf(id)}-${i + 1}.mp3`);
