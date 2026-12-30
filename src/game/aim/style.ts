/**
 * HOW THE CROSSHAIR LOOKS, as she likes it (Joshua, 2026-12-28): five shapes, any colour, its size, how clearly it shows, how thick its lines are and how thick the dark edge round them. And the colour it takes from
 * what it is on, if she wants that.
 *
 * It is drawn from these numbers in one place, for the game and for the preview in Settings alike.
 *
 * Pure.
 */
import type { MySettings } from '../mine';
import type { Stance } from './contract';

export const CROSS_STYLES = [{ id: 'cross', label: 'Cross' }, { id: 'dot', label: 'Dot' }, { id: 'circle', label: 'Circle' }, { id: 'both', label: 'Cross + Dot' }, { id: 'brackets', label: 'Brackets' }] as const;
export type CrossStyle = (typeof CROSS_STYLES)[number]['id'];

/** Joshua's six. The last is for one that is knocked out, and is the colour of torpor wherever that is shown. */
export const TONES: Readonly<Record<Stance, string>> = Object.freeze({ friend: '#74dc6c', neutral: '#f6e05a', foe: '#ff5d49', use: '#ffb02e', water: '#5fc0ff', asleep: '#a779ec' });

/** To pick from at once. Any other can be mixed. */
export const COLORS: readonly { readonly id: string; readonly label: string }[] = [
  { id: '#e9b872', label: 'Amber' }, { id: '#ffffff', label: 'White' }, { id: '#ffd23f', label: 'Yellow' }, { id: '#7ee06f', label: 'Green' }, { id: '#5fd8ff', label: 'Light blue' }, { id: '#ff7ab8', label: 'Pink' }, { id: '#ff5a46', label: 'Red' },
];
export const AMBER = COLORS[0].id;
/** The light round what is near her: the pale gold it has always had. */
export const PALE_GOLD = '#ffe9c4';

const HEX = /^#[0-9a-f]{6}$/;
/** `#rrggbb` in small letters, or null: that is no colour. */
export function readColor(raw: unknown): string | null {
  const c = typeof raw === 'string' ? raw.toLowerCase() : '';
  return HEX.test(c) ? c : null;
}

/** It is drawn in a square of this many points, which is how big it is at 100 %. */
export const SQUARE = 30;
/** The strokes of each shape in that square, but for the dot. */
const STROKES: Readonly<Record<CrossStyle, string>> = {
  cross: 'M15 3v7.4M15 19.6V27M3 15h7.4M19.6 15H27', both: 'M15 3v7.4M15 19.6V27M3 15h7.4M19.6 15H27', dot: '',
  circle: 'M15 5.6a9.4 9.4 0 1 1 0 18.8a9.4 9.4 0 1 1 0-18.8', brackets: 'M4.6 10V4.6H10M20 4.6h5.4V10M25.4 20v5.4H20M10 25.4H4.6V20',
};
/** How wide the dot is against a line: alone it has to be seen, between the strokes it is one more of them. */
const DOTS: Readonly<Partial<Record<CrossStyle, number>>> = { dot: 2.4, both: 1.25 };

export type CrossLook = Pick<MySettings, 'crossStyle' | 'crossColor' | 'crossSize' | 'crossOpacity' | 'crossLine' | 'crossEdge'>;

/** The picture of it, coloured with the text's colour. */
export function crossSvg({ crossStyle, crossSize, crossLine, crossEdge }: CrossLook): string {
  // A line is as thick as she said, however big all of it is.
  const k = 100 / crossSize, line = crossLine * k, edge = crossEdge * 2 * k, strokes = STROKES[crossStyle], dot = DOTS[crossStyle], cap = crossStyle === 'brackets' ? 'square' : 'round';
  const draw = (color: string, more: number): string => {
    const lines = strokes === '' ? '' : `<path d="${strokes}" stroke="${color}" stroke-width="${(line + more).toFixed(2)}" stroke-linecap="${cap}"/>`;
    return lines + (dot === undefined ? '' : `<path d="M15 15h.01" stroke="${color}" stroke-width="${(line * dot + more).toFixed(2)}" stroke-linecap="round"/>`);
  };
  return `<svg viewBox="0 0 ${SQUARE} ${SQUARE}" fill="none">${crossEdge > 0 ? draw('rgba(20, 12, 6, 0.8)', edge) : ''}${draw('currentColor', 0)}</svg>`;
}

/** How clearly it shows, 0..1: on something more than on nothing. */
export const clearness = (opacity: number, isOn: boolean): number => Math.min(1, (opacity / 100) * (isOn ? 1.5 : 1));

/** Its colour on this, or on nothing. */
export const toneOf = ({ crossColor, crossTones }: Pick<MySettings, 'crossColor' | 'crossTones'>, stance: Stance | undefined): string => (crossTones && stance !== undefined ? TONES[stance] : crossColor);
