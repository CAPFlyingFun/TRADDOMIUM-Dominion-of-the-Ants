/**
 * THE MANIFEST OF THE ISLAND'S PICTURES: which materials there are, how big each
 * is laid in the world, and which size of picture is loaded.
 *
 * TO PUT IN NEW PICTURES (photographs, say): save them square, as WebP, under
 * the same names in `public/tex/env/<quality>/`, and raise `VERSION`. They must
 * tile. Nothing else has to change: their average colour is read from the
 * pictures themselves.
 *
 * EVERY PICTURE HAS A HEIGHT beside it, of the same name in `height/`: grey, black for
 * its lowest point and white for its highest. It says how the light falls on the
 * picture (`relief.ts`) and, close to, what stands before what. `docs/textures-v3/`
 * makes them.
 *
 * QUALITY IS ONLY PIXELS. How wide a picture is laid (`repeat`) is in cm and is
 * the same at every quality, as are the shapes, the bumps, the sharpening with
 * distance (mipmaps) and everything she walks on. 'original' is the look the
 * game had before it had pictures, and what it falls back to when they don't come.
 *
 * Pure.
 */
import { textureBytes, textureSize, type TextureTier } from '../../engine/assets/textureQuality';

export type TextureChoice = 'original' | 'ultra-low' | 'low' | 'medium' | 'high' | 'ultra';
export type PictureQuality = Exclude<TextureChoice, 'original'>;

/** Every choice, as the settings list them. The names of the last five are the folders. */
export const TEXTURE_CHOICES: readonly { readonly id: TextureChoice; readonly label: string }[] = Object.freeze([
  { id: 'original', label: 'Original' },
  { id: 'ultra-low', label: 'Ultra low' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'ultra', label: 'Ultra' },
]);

export const isTextureChoice = (v: unknown): v is TextureChoice => TEXTURE_CHOICES.some((c) => c.id === v);

/** The engine's ladder of sizes, by our names. */
const TIER: Readonly<Record<PictureQuality, TextureTier>> = Object.freeze({
  'ultra-low': 'ultra-low', low: 'low', medium: 'medium', high: 'high', ultra: 'ultra-high',
});

/**
 * The size the sea's ripples and foam come in: the same choice, except that
 * there is no 2048 of them, and that 'original' leaves them to the graphics
 * setting on the start screen, as they were.
 */
export const seaTier = (choice: TextureChoice, graphics: TextureTier): TextureTier => (choice === 'original' ? graphics : choice === 'ultra' ? 'high' : TIER[choice]);

export type MaterialName = 'soil' | 'dryLeaf' | 'greenLeaf' | 'bark' | 'sand' | 'lava' | 'grass' | 'foliage'
  | 'litter' | 'moss' | 'palm' | 'petal';

export interface MaterialSpec {
  /** File name, without the ending. */
  readonly file: string;
  /** How wide one picture is laid in the world, cm. A worker is 0.45 cm long. */
  readonly repeat: number;
  /** The same picture laid again, narrower, cm: for looking at from a few strides away, and from an ant's length. */
  readonly close?: readonly number[];
  /** Things that wear it at another width than the rest, cm. */
  readonly on?: Readonly<Record<string, number>>;
  /** How much of the picture's own colour is seen, 0..1. The rest is the colour the plant or the place already has. */
  readonly own: number;
  /** How bright it is laid on: the scene's lights are dim. */
  readonly lift: number;
  /** From its lowest to its highest, cm, laid at `repeat`. Laid narrower it is that much shallower. Only the light feels it, never her feet. */
  readonly tall: number;
}

export const MATERIALS: Readonly<Record<MaterialName, MaterialSpec>> = Object.freeze({
  soil: { file: 'forest-soil', repeat: 4, own: 1, lift: 1.7, tall: 0.03 },
  dryLeaf: { file: 'dry-leaf', repeat: 4, own: 0.7, lift: 0.95, tall: 0.03 },
  greenLeaf: { file: 'green-leaf', repeat: 7, own: 0.35, lift: 2.4, tall: 0.04 },
  bark: { file: 'tree-bark', repeat: 45, close: [9, 2.4], own: 0.6, lift: 2.8, tall: 1.2 },
  sand: { file: 'sand', repeat: 4, own: 0.35, lift: 1.1, tall: 0.117 },
  lava: { file: 'lava-rock', repeat: 24, close: [5], own: 0.6, lift: 1, tall: 0.24 },
  grass: { file: 'grass-blade', repeat: 2, own: 0.3, lift: 1.4, tall: 0.012 },
  // On crowns, and smaller on what grows smaller leaves.
  foliage: { file: 'tree-foliage', repeat: 60, on: { shrub: 30, coastal: 20 }, own: 0.5, lift: 2.5, tall: 2.5 },
  litter: { file: 'leaf-litter', repeat: 4, own: 1, lift: 1.35, tall: 0.099 },
  moss: { file: 'moss', repeat: 2, own: 0.88, lift: 0.95, tall: 0.139 },
  palm: { file: 'palm-bark', repeat: 40, own: 0.6, lift: 1.7, tall: 0.5 },
  petal: { file: 'flower-petal', repeat: 2, own: 0, lift: 1, tall: 0.006 },
});

export const MATERIAL_NAMES = Object.freeze(Object.keys(MATERIALS)) as readonly MaterialName[];

/** Raise it when the files change, or phones keep the old ones for a while. */
const VERSION = 3;

export function pictureUrl(name: MaterialName, quality: PictureQuality, base = '/'): string {
  return `${base}tex/env/${quality}/${MATERIALS[name].file}.webp?v=${VERSION}`;
}

/** The picture's height. */
export function heightUrl(name: MaterialName, quality: PictureQuality, base = '/'): string {
  return `${base}tex/env/${quality}/height/${MATERIALS[name].file}.webp?v=${VERSION}`;
}

/** Pixels along a side. */
export const pictureSide = (quality: PictureQuality): number => textureSize(TIER[quality]);

/** Of a height, pixels along a side. Light needs no finer shape than this: past it a point is smaller than one on the screen. */
export const heightSide = (quality: PictureQuality): number => Math.min(1024, pictureSide(quality));

/** What all the pictures of a quality take on the graphics chip, bytes, smaller copies included, with their shapes or without. */
export function pictureBytes(choice: TextureChoice, depth = true): number {
  if (choice === 'original') return 0;
  const colours = textureBytes(TIER[choice]);
  return (colours + (depth ? colours * (heightSide(choice) / pictureSide(choice)) ** 2 : 0)) * MATERIAL_NAMES.length;
}
