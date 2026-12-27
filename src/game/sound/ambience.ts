/**
 * WHAT A PLACE SOUNDS LIKE: how loud each of the sounds of the island is where she is (Joshua, 2026-12-26: "ambient sounds like TRADDOMIUM or Beyond Extinction by terrain").
 *
 * The sounds and where they belong are Beyond Extinction's: the sea and its beach, light jungle up to 120 m, deep jungle to 400, highland to 850, crags to 1,250 and
 * the summit above, and a swamp where fresh water stands. There one sound played at a time and the height decided nearly all of it. Here two neighbours are heard
 * together while she goes from one to the other, and what really grows there counts too (`engine/world/habitat.ts`): a wood by the shore is a deep jungle and a bare cliff a crag at
 * any height. At night TRADDOMIUM's night lies over the land, and underground Thronemound's tunnel takes the place of all of it.
 *
 * Pure.
 */
import type { Habitat } from '../../engine/world/habitat';
import table from '../data/sounds.json';

export type BedId = keyof typeof table.beds;
export interface Bed {
  readonly name: string;
  readonly file: string;
  /** Seconds after which it is the same again, and how loud it is at its loudest, 0..1. */
  readonly loop: number;
  readonly level: number;
}

export const BEDS = table.beds as Readonly<Record<BedId, Bed>>;
export const BED_IDS = Object.freeze(Object.keys(BEDS)) as readonly BedId[];
/** Where in a file its loop begins, s: past the silence an MP3 comes with (`scripts/ambience.py`). */
export const LOOP_IN = table.in;

/** Seconds before the end of a loop in which it becomes what comes before its beginning. */
const JOINT = 0.15;

/**
 * The end of a loop made to run into its beginning. The file is the same there already, but for what an MP3 leaves out of it, and in the voices of birds that is
 * enough to be heard as a tick. `rate`: samples a second. Changes `samples`.
 */
export function joinLoop(samples: Float32Array, rate: number, loop: number): void {
  const begin = Math.round(LOOP_IN * rate), end = Math.min(samples.length, begin + Math.round(loop * rate)), n = Math.min(begin, Math.round(JOINT * rate));
  for (let i = 1; i <= n; i += 1) {
    const w = i / n, to = end - n + i - 1;
    samples[to] = samples[to] * (1 - w) + samples[begin - n + i - 1] * w;
  }
}

/** What counts for it. Lengths in metres. */
export interface Where {
  readonly habitat: Pick<Habitat, 'kind' | 'forest' | 'bare' | 'wet' | 'lake'>;
  /** The ground's height over the sea, how far off the sea is, and how high over the ground she is. */
  readonly height: number;
  readonly shore: number;
  readonly over: number;
  /** 0 by day .. 1 at night, and 0 under the sky .. 1 deep underground. */
  readonly night: number;
  readonly inside: number;
}

export type Mix = Readonly<Record<BedId, number>>;

const ramp = (from: number, to: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Under this a sound isn't worth playing. */
const FAINT = 0.03;
/** So much is left by day's sounds at night, and of any sound of the ground when she is high over it. */
const AT_NIGHT = 0.45, FAR_BELOW = 0.35;

/** How loud each of them is, 0..1. */
export function mixAt({ habitat, height, shore, over, night, inside }: Where): Mix {
  const sea = habitat.kind === 'sea' ? 1 : 0, land = 1 - sea;
  const summit = ramp(1_220, 1_290, height), crag = Math.max(ramp(820, 890, height), ramp(0.45, 0.8, habitat.bare) * ramp(20, 60, height)), high = ramp(380, 450, height);
  const deep = ramp(0.35, 0.7, 0.55 * habitat.forest + 0.45 * ramp(60, 180, height));
  const sand = (1 - ramp(80, 350, shore)) * (1 - ramp(12, 30, height)), wet = ramp(0.45, 0.85, Math.max(habitat.wet, habitat.lake)) * (1 - sand);
  // Each takes its share of what the ones before it have left.
  const share: Record<BedId, number> = { ocean: 0, beach: 0, jungleLight: 0, jungleDeep: 0, highland: 0, crags: 0, swamp: 0, volcano: 0, night: 0, tunnel: 0 };
  let left = land;
  const take = (id: BedId, part: number): void => {
    share[id] = left * part;
    left -= share[id];
  };
  take('beach', sand);
  take('volcano', summit);
  take('crags', crag);
  take('swamp', wet);
  take('highland', high);
  take('jungleDeep', deep);
  take('jungleLight', 1);
  share.ocean = Math.max(sea, 0.35 * land * (1 - ramp(10, 150, shore)) * (1 - ramp(20, 60, height)));
  // Two that meet are together as loud as either alone.
  const outside = (1 - inside) ** 2 * Math.max(FAR_BELOW, 1 / (1 + over / 60)), day = 1 - (1 - AT_NIGHT) * night, out = {} as Record<BedId, number>;
  for (const id of BED_IDS) out[id] = Math.sqrt(share[id]) * outside * (id === 'ocean' || id === 'crags' || id === 'volcano' ? 1 : day);
  out.night = night * land * (1 - 0.5 * Math.sqrt(share.beach)) * (1 - Math.max(summit, 0.6 * crag)) * outside;
  out.tunnel = inside;
  for (const id of BED_IDS) if (out[id] < FAINT) out[id] = 0;
  return out;
}

/** How dark it is, by how high the sun stands, degrees. */
export const nightAt = (sun: number): number => 1 - ramp(-7, 3, sun);

/** How far underground she is, by the way to the nearest way out, cm. A nest without one is underground all through. */
export const insideAt = (toMouth: number): number => ramp(0, 16, toMouth);
