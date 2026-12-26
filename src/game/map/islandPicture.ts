/**
 * THE WHOLE ISLAND, for the big map: worked out once and then only looked at (v0's `islandRelief.ts`). It is painted by the
 * same sum as every other piece of ground, and has the grain of the game's own pictures laid over it, soil and leaves, as
 * much of it as reads as ground from so far up: a third. Tiled straight it was only speckle (v0, 2026-08-31).
 *
 * First comes a small one, in a moment, and that is replaced when the fine one is through. The island never changes, so one
 * does for all worlds until the game is closed.
 */
import { ISLAND_SPAN } from '../../engine/world/coords';
import { pictureUrl, type MaterialName } from '../ground/materials';
import { GroundPainter, type Land } from './ground';

/** Dots along a side: the survey of the whole island has a height every 54.7 m, and this is as many. And of the quick one. */
const SIDE = 1024, QUICK = 128;
/** How many of its dots one of the game's pictures is laid over, how much of its grain is left, and how small it is read. */
const WEAVE = 160, MIX = 0.34, SWATCH = 128;

export class IslandPicture {
  /** What there is of it so far, or null: nobody has asked for it yet. */
  picture: HTMLCanvasElement | null = null;
  private work: Generator<void, void> | null = null;
  private weaves: { readonly soil: Float32Array | null; readonly leaves: Float32Array | null } = { soil: null, leaves: null };
  private asked = false;
  private done = false;

  /** `base`: where the game's files are. */
  constructor(private readonly base: string) {}

  /** Goes on with it until then, ms. True when there is another picture than before. */
  go(land: Land, until: number): boolean {
    if (this.done) return false;
    if (!this.asked) {
      this.asked = true;
      void this.fetch();
    }
    this.work ??= this.all(new GroundPainter(land));
    const was = this.picture;
    do {
      if (this.work.next().done === true) this.done = true;
    } while (!this.done && this.picture === was && performance.now() < until);
    return this.picture !== was;
  }

  private *all(painter: GroundPainter): Generator<void, void> {
    yield* this.one(painter, QUICK);
    // The pictures come along meanwhile. If they don't, it has no grain and is a map all the same.
    yield* this.one(painter, SIDE);
  }

  private *one(painter: GroundPainter, side: number): Generator<void, void> {
    const canvas = document.createElement('canvas'), ink = canvas.getContext('2d');
    if (ink === null) return;
    canvas.width = canvas.height = side;
    const data = ink.createImageData(side, side);
    yield* painter.paint({ wx: -ISLAND_SPAN / 2, wz: -ISLAND_SPAN / 2, side, dot: ISLAND_SPAN / side }, data.data, side === SIDE ? this.grain : undefined);
    ink.putImageData(data, 0, 0);
    this.picture = canvas;
  }

  /** What grows has the grain of leaves and bare ground that of soil. */
  private readonly grain = (x: number, y: number, cover: number): number => {
    const { soil, leaves } = this.weaves;
    if (soil === null || leaves === null) return 1;
    const o = Math.floor((y % WEAVE) * (SWATCH / WEAVE)) * SWATCH + Math.floor((x % WEAVE) * (SWATCH / WEAVE));
    return soil[o] + (leaves[o] - soil[o]) * cover;
  };

  private async fetch(): Promise<void> {
    const [soil, leaves] = await Promise.all([this.weave('soil'), this.weave('foliage')]);
    this.weaves = { soil, leaves };
  }

  /** How much lighter or darker each dot of a picture is than all of it together. */
  private async weave(name: MaterialName): Promise<Float32Array | null> {
    try {
      const image = new Image();
      image.src = pictureUrl(name, 'ultra-low', this.base);
      await image.decode();
      const canvas = document.createElement('canvas'), ink = canvas.getContext('2d', { willReadFrequently: true });
      canvas.width = canvas.height = SWATCH;
      if (ink === null) return null;
      ink.drawImage(image, 0, 0, SWATCH, SWATCH);
      const { data } = ink.getImageData(0, 0, SWATCH, SWATCH), out = new Float32Array(SWATCH * SWATCH);
      let sum = 0;
      for (let i = 0; i < out.length; i += 1) sum += out[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11;
      const mean = sum / out.length;
      return out.map((v) => 1 + (v / mean - 1) * MIX);
    } catch {
      return null;
    }
  }
}
