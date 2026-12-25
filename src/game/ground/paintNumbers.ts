/** The numbers and names that both of the ground's shaders go by, the original (`paintOriginal.ts`) and the quick one (`paintFast.ts`). */
import * as THREE from 'three';
import { MATERIALS, type MaterialName } from './materials';
import { reads } from './Pictures';
import type { Laying, LAYINGS } from './shape';

/** The scene's sun and sky are dim for bare ground, so its colours are lifted by this. Set to 1 if the lights are turned up. */
export const LIGHT_GAIN = 2.9;

/** The ground's own pictures, each turned its own way: colour only, so nothing she walks on knows of them. */
export const PHOTOS = Object.freeze({
  soil: { size: MATERIALS.soil.repeat, turn: 0.4 },
  sand: { size: MATERIALS.sand.repeat, turn: 1.1 },
  lava: { size: MATERIALS.lava.repeat, turn: 0.7 },
  lavaClose: { size: (MATERIALS.lava.close as readonly number[])[0], turn: 2.2 },
  litter: { size: MATERIALS.litter.repeat, turn: 1.7 },
  moss: { size: MATERIALS.moss.repeat, turn: 0.9 },
}) satisfies Readonly<Record<string, Laying>>;
export const PHOTO_NAMES = Object.keys(PHOTOS) as (keyof typeof PHOTOS)[];
export const layerOf = (name: MaterialName): string => reads(name).split(', ')[1];
/**
 * How tall a picture stands before the eye, cm, laid `wide` cm across. Its sides are not in the picture and are drawn out of
 * its edges, so what has sheer ones stands less tall than it is: scraps of leaf most of all.
 */
export const STANDS: Readonly<Partial<Record<MaterialName, number>>> = Object.freeze({ litter: 0.36, sand: 0.72 });
export const photoLay = (name: keyof typeof PHOTOS): string => `uPhotoLay[${PHOTO_NAMES.indexOf(name)}]`;

export const ORDER = ['broadA', 'broadB', 'wind', 'midA', 'midB', 'fine', 'patch', 'far', 'tiny'] as const satisfies readonly (keyof typeof LAYINGS)[];

/** cm: past this a picture is only its average colour, which is what its smaller copies have come to anyway. */
export const PHOTO_FAR = 900;
/** Between these, cm away, the leafy floor's own picture gives way to the soil's. */
export const LITTER_FADE = [30, 130] as const;
/** Nearer than this, cm, what stands up in a picture stands before what lies behind it. */
export const DEEP_TO = 32;

/**
 * How bright plain ground is to be beside the grain it follows, whose small shadows it hasn't got: measured from pictures
 * of both. `near` is from a hand's breadth and `far` from an arm's length, where most of those shadows have run together.
 */
export const PLAIN = Object.freeze({ near: 0.57, far: 0.77, litter: 0.95, bareLitter: 0.77 });

export const colour = (hex: number): string => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)})`;
};
export const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));
