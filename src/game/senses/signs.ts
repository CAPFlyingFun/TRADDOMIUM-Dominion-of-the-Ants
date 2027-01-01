/**
 * THE SMALL PICTURES IN HER SENSE, all of them side by side for the graphics chip: what something is shows by its shape and not only by its colour. They are the game's own, white with a dark edge round them,
 * so that they can be read on pale sand and at night alike. What colour each takes the picture itself says (`SenseView.ts`).
 */
import * as THREE from 'three';
import type { Stance } from '../aim/contract';
import { ICONS } from '../controls/icons';
import type { Smells } from './contract';

/** Dots to one of them, both ways. */
const DOTS = 64;
const box = (inside: string): string => `<svg viewBox="0 0 24 24">${inside}</svg>`, line = (d: string, wide: number): string => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${wide}" stroke-linecap="round" stroke-linejoin="round"/>`;
const PICTURES = {
  friend: box(line('M4.200 12.800 9.600 18.200 20 6.600', 3.6)),
  unknown: box(`${line('M7.800 8.200c0-2.900 1.900-4.700 4.400-4.700s4.300 1.700 4.300 4.100c0 3.200-4.200 3.400-4.200 7.200', 3.200)}<circle cx="12.200" cy="20" r="2.100" fill="currentColor"/>`),
  foe: box(`${line('M12 3.200v10.400', 4)}<circle cx="12" cy="19.600" r="2.400" fill="currentColor"/>`),
  food: ICONS.food,
  water: ICONS.water,
  home: box('<path d="M1.600 19.800C5.400 10.600 8.800 5.600 12 5.600s6.600 5 10.400 14.200Zm7.600 0h5.600a2.800 2.800 0 0 0-5.600 0Z" fill="currentColor" fill-rule="evenodd"/>'),
  alarm: ICONS.help,
  mark: ICONS.pin,
  hole: box(`<ellipse cx="12" cy="14.600" rx="6.400" ry="3.700" fill="currentColor"/>${line('M2.400 11.600C4.200 7.600 7.800 5.400 12 5.400s7.800 2.200 9.600 6.200', 2.200)}`),
} as const;
export type Sign = keyof typeof PICTURES;
const SIGNS = Object.keys(PICTURES) as readonly Sign[];
export const MANY = SIGNS.length;
/** Which of them it is, from the left. */
export const placeOf = (sign: Sign): number => SIGNS.indexOf(sign);
export const signOf = (stance: Stance): Sign => (stance === 'friend' ? 'friend' : stance === 'foe' ? 'foe' : 'unknown');
export const signOfSmell = (smells: Smells): Sign => smells;

/** What an image needs to be drawn by itself: a name space, a size, and white for its colour. */
const alone = (svg: string): string => `data:image/svg+xml,${encodeURIComponent(svg.replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${DOTS}" height="${DOTS}" color="#fff" `))}`;

export function signs(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
  canvas.width = DOTS * MANY;
  canvas.height = DOTS;
  const texture = new THREE.CanvasTexture(canvas);
  // Only how white it is and how much of it is there is read.
  texture.colorSpace = THREE.NoColorSpace;
  if (c !== null) SIGNS.forEach((sign, i) => {
    const size = DOTS * 0.7, at = (DOTS - size) / 2, image = new Image();
    image.onload = () => {
      c.save();
      c.beginPath();
      c.rect(i * DOTS, 0, DOTS, DOTS);
      c.clip();
      c.shadowColor = 'rgba(0, 0, 0, 0.9)';
      c.shadowBlur = DOTS * 0.09;
      for (let k = 0; k < 3; k += 1) c.drawImage(image, i * DOTS + at, at, size, size);
      c.shadowBlur = 0;
      c.shadowColor = 'transparent';
      c.drawImage(image, i * DOTS + at, at, size, size);
      c.restore();
      texture.needsUpdate = true;
    };
    image.src = alone(PICTURES[sign]);
  });
  return texture;
}
