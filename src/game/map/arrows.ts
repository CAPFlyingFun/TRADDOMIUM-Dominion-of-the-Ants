/**
 * HER ARROW on the maps (Joshua, 2026-12-28: "be creative and make patterns that match the ant's colors, and if it has wings … we add
 * wings to the arrows"). It points the way she goes, and it is hers: head, body and abdomen one after another from its tip to its tail,
 * each in the colour and with the marks they have on that ant, and the stripes run along its notch, so that they point ahead too.
 *
 *   Worker    orange-red, brown behind with tan stripes
 *   Soldier   broader and heavier, golden behind with the two black patches of hers
 *   Flyer     crimson, nearly black behind with cream stripes, and wings: folded on foot, spread in the air
 *
 * The colours were read off the models from straight above. What she wears goes over them by the same sum as over her skin (`ants/looks.ts`), so a
 * copper one has a copper arrow. A hatchling's is pale, and darkens as she does.
 */
import type { AntKindId } from '../ants/kinds';
import { lookOf, type LookId } from '../ants/looks';

type Ink = CanvasRenderingContext2D;

/** What there is to know of her for it. `pale`: 1 as just hatched .. 0 grown. `aloft`: she is on her wings. */
export interface Worn {
  readonly kind: AntKindId;
  readonly look: LookId;
  readonly pale: number;
  readonly aloft: boolean;
}

/** Room it takes either side of its middle with its wings spread, points. */
export const ARROW_ROOM = 20;

/** Where its tip, the ends of its tail and the notch between them are, points from its middle: up is ahead. */
const TIP = -13, TAIL = 10.5, NOTCH = 5.6;
/** Where her head ends and where her abdomen begins, along the middle. */
const NECK = -4.6, WAIST = -0.4;

interface Coat {
  /** Half as wide as it is at its tail. */
  readonly wide: number;
  readonly head: string;
  readonly body: string;
  readonly rear: string;
  readonly mark: string;
  /** Stripes across her abdomen: where each begins along the middle, and how thick it is. */
  readonly stripes: readonly (readonly [number, number])[];
}

const COATS: Readonly<Record<AntKindId, Coat>> = {
  worker: { wide: 8, head: '#a8360c', body: '#d2611a', rear: '#6d2a14', mark: '#d9a266', stripes: [[1.9, 1.05], [4.5, 1.05]] },
  soldier: { wide: 9.6, head: '#8f2f07', body: '#bd4d10', rear: '#dc9a35', mark: '#1f0d05', stripes: [] },
  flyer: { wide: 7, head: '#8c1c10', body: '#b42a17', rear: '#3d0d0b', mark: '#f0cda0', stripes: [[0.9, 0.95], [3.1, 0.95], [5.3, 0.95]] },
};

const light = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const shown = (v: number): number => Math.round(255 * Math.min(1, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));

/** How far a hatchling's colours have gone over to a young ant's cream. By the sum for her skin gold would turn yellow here, where no light falls on it. */
const YOUNG = [0xf5, 0xd8, 0xa8], SO_PALE = 0.42;

/** A colour of hers as it is with what she wears, whose skin lets so much of each light through, and as young as she is. */
export function worn(colour: string, look: LookId, pale: number): string {
  const { tint } = lookOf(look), of = (i: number): number => {
    const own = shown(light(parseInt(colour.slice(1 + i * 2, 3 + i * 2), 16) / 255) * tint[i]);
    return Math.round(own + (YOUNG[i] - own) * pale * SO_PALE);
  };
  return `rgb(${of(0)}, ${of(1)}, ${of(2)})`;
}

function outline(wide: number): Path2D {
  const p = new Path2D();
  p.moveTo(0, TIP);
  p.quadraticCurveTo(wide * 0.5, -2.5, wide, TAIL);
  p.lineTo(0, NOTCH);
  p.lineTo(-wide, TAIL);
  p.quadraticCurveTo(-wide * 0.5, -2.5, 0, TIP);
  p.closePath();
  return p;
}

/** From one place along the middle to another, both ends running back as the notch does. */
function across(ink: Ink, from: number, to: number, wide: number, colour: string): void {
  const w = wide + 2, back = ((TAIL - NOTCH) / wide) * w;
  ink.beginPath();
  ink.moveTo(-w, from + back);
  ink.lineTo(0, from);
  ink.lineTo(w, from + back);
  ink.lineTo(w, to + back);
  ink.lineTo(0, to);
  ink.lineTo(-w, to + back);
  ink.closePath();
  ink.fillStyle = colour;
  ink.fill();
}

/** One side's two wings, the fore one over the hind one: how far each is held from straight back, degrees, how long it is and how wide. */
const WINGS = { spread: [[92, 18, 6.4], [62, 14, 5.4]], folded: [[43, 18.5, 5.6], [27, 17.5, 4.6]] } as const;

function wings(ink: Ink, aloft: boolean): void {
  const blade = (side: number, [out, long, wide]: readonly [number, number, number]): void => {
    ink.save();
    ink.translate(side * 1.6, -3);
    // Lying along its own +y, toward the tail.
    ink.rotate((-side * out * Math.PI) / 180);
    const p = new Path2D();
    p.moveTo(0, 0);
    p.bezierCurveTo(side * wide * 0.75, long * 0.3, side * wide * 0.75, long * 0.98, 0, long);
    p.bezierCurveTo(-side * wide * 0.3, long * 0.96, -side * wide * 0.28, long * 0.35, 0, 0);
    ink.lineJoin = 'round';
    ink.lineWidth = 2.6;
    ink.strokeStyle = 'rgba(24, 14, 8, 0.8)';
    ink.stroke(p);
    ink.fillStyle = '#f3f6ee';
    ink.fill(p);
    ink.lineWidth = 0.7;
    ink.strokeStyle = 'rgba(122, 98, 76, 0.85)';
    ink.beginPath();
    ink.moveTo(0, 1);
    ink.quadraticCurveTo(side * wide * 0.32, long * 0.45, side * wide * 0.12, long * 0.9);
    ink.stroke();
    ink.restore();
  };
  const [fore, hind] = aloft ? WINGS.spread : WINGS.folded;
  for (const which of [hind, fore]) for (const side of [-1, 1]) blade(side, which);
}

/** Its middle at 0, 0, straight up, in points. */
export function drawArrow(ink: Ink, { kind, look, pale, aloft }: Worn): void {
  const { wide, head, body, rear, mark, stripes } = COATS[kind], shape = outline(wide), as = (colour: string): string => worn(colour, look, pale);
  ink.lineJoin = 'round';
  if (kind === 'flyer') wings(ink, aloft);
  ink.lineWidth = 5.6;
  ink.strokeStyle = 'rgba(13, 8, 3, 0.85)';
  ink.stroke(shape);
  ink.lineWidth = 3;
  ink.strokeStyle = '#fff6e0';
  ink.stroke(shape);
  ink.save();
  ink.clip(shape);
  ink.fillStyle = as(body);
  ink.fillRect(-20, -20, 40, 40);
  across(ink, -30, NECK, wide, as(head));
  across(ink, WAIST, 30, wide, as(rear));
  for (const [from, thick] of stripes) across(ink, from, from + thick, wide, as(mark));
  // Where head, body and abdomen meet she is narrow, and that is dark.
  for (const at of [NECK, WAIST]) across(ink, at - 0.35, at + 0.35, wide, 'rgba(20, 8, 3, 0.6)');
  // The light falls on one side of the ridge along it.
  ink.fillStyle = 'rgba(255, 240, 214, 0.16)';
  ink.fillRect(-20, -20, 20, 40);
  ink.fillStyle = 'rgba(16, 4, 0, 0.16)';
  ink.fillRect(0, -20, 20, 40);
  if (kind === 'soldier') {
    ink.fillStyle = as(mark);
    for (const side of [-1, 1]) {
      ink.beginPath();
      ink.ellipse(side * 4.5, 5.9, 2.7, 1.9, side * 0.75, 0, Math.PI * 2);
      ink.fill();
    }
  }
  ink.restore();
}
