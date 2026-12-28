/**
 * WHAT IS PUT ON A MAP over the ground: marks, names, and her. Every mark is drawn once as a small canvas and laid down as
 * that, for a phone draws a picture out of lines anew each time it is asked to.
 */
import { hexagon, PIN } from '../controls/icons';
import { PAINTED, type Painted } from '../controls/painted';
import type { HerShown } from '../mine';
import { ARROW_ROOM, drawArrow, type Worn } from './arrows';
import type { MapMark } from './contract';

type Ink = CanvasRenderingContext2D;

const PLATE = 'rgba(34, 22, 13, 0.95)', SHADE = 'rgba(13, 8, 3, 0.85)', CREAM = '#f7ebd3', GOLD = '#f6ae45', AMBER = '#ffbf5a';
const TAU = Math.PI * 2;

/** How wide each is on the big map, points. The small one has them at a share of that. */
const WIDE: Readonly<Record<MapMark['kind'], number>> = { home: 28, nest: 21, beacon: 22, quest: 26, resource: 15, colony: 11, ally: 11, waypoint: 34, landmark: 17, event: 30 };
/** What lies on top of what. */
export const ORDER: Readonly<Record<MapMark['kind'], number>> = { resource: 0, landmark: 1, nest: 2, beacon: 3, colony: 4, ally: 5, home: 6, quest: 7, waypoint: 8, event: 9 };
/** How wide the camera's cone is, degrees, and how far it reaches, points. */
const CONE = { wide: 62, far: 46 } as const;
/** Room round a mark for its shade, points. */
const ROOM = 3;

interface Sprite {
  readonly canvas: HTMLCanvasElement;
  readonly wide: number;
  /** Its middle, or a pin's tip: how far up from the middle of the canvas that lies, points. */
  readonly foot: number;
}

export class Sprites {
  /** Counts up when a picture has come that wasn't there before. */
  version = 0;
  private readonly made = new Map<string, Sprite>();
  private readonly images = new Map<Painted, HTMLImageElement>();

  /** `size`: 1 as on the big map. `chosen`: it is the one she is asked about, or on her way to. `flat`: a pin lies with its middle there, for it isn't there but that way. */
  mark(ink: Ink, mark: MapMark, x: number, y: number, sharp: number, size = 1, chosen = false, flat = false): void {
    const { kind, tint, picture } = mark, key = `${kind} ${tint} ${picture} ${sharp} ${size} ${chosen}`;
    let sprite = this.made.get(key);
    if (sprite === undefined) {
      const wide = WIDE[kind] * size, made = this.blank(wide, sharp);
      if (made === null) return;
      if (!this.draw(made.ink, mark, wide, chosen)) return;
      sprite = { canvas: made.canvas, wide: wide + ROOM * 2, foot: kind === 'waypoint' ? wide / 2 : 0 };
      this.made.set(key, sprite);
    }
    ink.drawImage(sprite.canvas, x - sprite.wide / 2, y - sprite.wide / 2 - (flat ? 0 : sprite.foot), sprite.wide, sprite.wide);
  }

  /**
   * She herself: the arrow in her own colours (`arrows.ts`) the way she goes, with a cone the way the camera looks or without; or a plain one that way.
   * `goes` and `looks`: degrees round from the top of the map.
   */
  her(ink: Ink, x: number, y: number, goes: number, looks: number, sharp: number, size: number, as: HerShown, worn: Worn): void {
    if (as === 'look') {
      this.dart(ink, x, y, looks, size);
      return;
    }
    if (as === 'ant') this.cone(ink, x, y, looks, size);
    const { kind, look, pale, aloft } = worn, key = `her ${kind} ${look} ${pale} ${aloft} ${sharp} ${size}`;
    let sprite = this.made.get(key);
    if (sprite === undefined) {
      // Twice as fine as the map: it is turned as it is laid down.
      const wide = ARROW_ROOM * 2 * size, made = this.blank(wide, sharp * 2);
      if (made === null) return;
      made.ink.scale(size, size);
      drawArrow(made.ink, worn);
      this.made.set(key, sprite = { canvas: made.canvas, wide: wide + ROOM * 2, foot: 0 });
    }
    ink.save();
    ink.translate(x, y);
    ink.rotate((goes * Math.PI) / 180);
    ink.drawImage(sprite.canvas, -sprite.wide / 2, -sprite.wide / 2, sprite.wide, sprite.wide);
    ink.restore();
  }

  /** What the camera sees of it, about: it looks this way. */
  private cone(ink: Ink, x: number, y: number, turn: number, size: number): void {
    const far = CONE.far * size, from = ((turn - 90) * Math.PI) / 180, half = (CONE.wide * Math.PI) / 360, light = ink.createRadialGradient(x, y, far * 0.12, x, y, far);
    light.addColorStop(0, 'rgba(255, 238, 190, 0.78)');
    light.addColorStop(0.55, 'rgba(255, 224, 150, 0.4)');
    light.addColorStop(1, 'rgba(255, 214, 130, 0)');
    ink.beginPath();
    ink.moveTo(x, y);
    ink.arc(x, y, far, from - half, from + half);
    ink.closePath();
    ink.fillStyle = light;
    ink.fill();
  }

  /** An arrow. v0's dart: the notch in its tail is what makes it one. */
  private dart(ink: Ink, x: number, y: number, turn: number, size: number): void {
    ink.save();
    ink.translate(x, y);
    ink.rotate((turn * Math.PI) / 180);
    ink.scale(size, size);
    ink.beginPath();
    ink.moveTo(0, -11);
    ink.lineTo(7.4, 8);
    ink.lineTo(0, 4);
    ink.lineTo(-7.4, 8);
    ink.closePath();
    ink.lineJoin = 'round';
    ink.lineWidth = 6;
    ink.strokeStyle = SHADE;
    ink.stroke();
    ink.lineWidth = 3.2;
    ink.strokeStyle = '#fff6e0';
    ink.stroke();
    ink.fillStyle = '#f0781c';
    ink.fill();
    ink.restore();
  }

  /** The one north is at. */
  north(ink: Ink, x: number, y: number, sharp: number): void {
    const key = `N ${sharp}`;
    let sprite = this.made.get(key);
    if (sprite === undefined) {
      const made = this.blank(12, sharp);
      if (made === null) return;
      words(made.ink, 'N', 0, 0, '750 11px system-ui, sans-serif', GOLD);
      this.made.set(key, sprite = { canvas: made.canvas, wide: 12 + ROOM * 2, foot: 0 });
    }
    ink.drawImage(sprite.canvas, x - sprite.wide / 2, y - sprite.wide / 2, sprite.wide, sprite.wide);
  }

  /** An empty one with the middle of it at 0, 0. */
  private blank(wide: number, sharp: number): { readonly canvas: HTMLCanvasElement; readonly ink: Ink } | null {
    const canvas = document.createElement('canvas'), ink = canvas.getContext('2d'), all = wide + ROOM * 2;
    if (ink === null) return null;
    canvas.width = canvas.height = Math.ceil(all * sharp);
    ink.setTransform(canvas.width / all, 0, 0, canvas.width / all, canvas.width / 2, canvas.width / 2);
    return { canvas, ink };
  }

  /** False: its picture hasn't come yet. */
  private draw(ink: Ink, { kind, tint, picture }: MapMark, wide: number, chosen: boolean): boolean {
    const r = wide / 2, image = picture === null ? null : this.image(picture);
    if (picture !== null && image === null) return false;
    const inside = (share: number): void => {
      if (image !== null) ink.drawImage(image, -r * share, -r * share, wide * share, wide * share);
    };
    ink.shadowColor = SHADE;
    ink.shadowBlur = 3;
    switch (kind) {
      case 'quest': case 'event': {
        // As on the compass.
        const face = new Path2D(hexagon(24, 26));
        ink.save();
        ink.scale(wide / 26, wide / 26);
        ink.translate(-12, -13);
        ink.fillStyle = PLATE;
        ink.fill(face);
        ink.shadowBlur = 0;
        ink.lineWidth = chosen ? 2.8 : 1.9;
        ink.strokeStyle = tint;
        ink.stroke(face);
        ink.restore();
        inside(0.64);
        return true;
      }
      case 'home': case 'nest':
        ring(ink, r - 1, PLATE, tint, chosen ? 2.8 : kind === 'home' ? 2.2 : 1.6);
        ink.shadowBlur = 0;
        inside(0.7);
        return true;
      case 'beacon':
        // A stone with a drop of resin on it, and the scent that rises from it.
        ring(ink, r - 1, PLATE, tint, chosen ? 2.8 : 1.6);
        ink.shadowBlur = 0;
        ink.fillStyle = AMBER;
        ink.beginPath();
        ink.arc(0, r * 0.3, r * 0.26, 0, TAU);
        ink.fill();
        ink.strokeStyle = AMBER;
        ink.lineCap = 'round';
        ink.lineWidth = Math.max(1, wide * 0.075);
        for (const far of [0.52, 0.86]) {
          ink.beginPath();
          ink.arc(0, r * 0.3, r * far, -Math.PI * 0.8, -Math.PI * 0.2);
          ink.stroke();
        }
        return true;
      case 'waypoint': {
        // Its tip is the place, and in its head is what is there.
        const by = wide / PIN.high;
        ink.save();
        ink.scale(by, by);
        ink.translate(-PIN.x, -PIN.high / 2);
        const pin = new Path2D(PIN.path);
        ink.fillStyle = tint;
        ink.fill(pin);
        ink.shadowBlur = 0;
        ink.lineWidth = chosen ? 2.2 : 1.3;
        ink.strokeStyle = chosen ? '#fff6e0' : PIN.edge;
        ink.stroke(pin);
        ink.fillStyle = PIN.edge;
        ink.beginPath();
        ink.arc(PIN.x, PIN.y, image === null ? PIN.dot : PIN.hole, 0, TAU);
        ink.fill();
        if (image !== null) ink.drawImage(image, PIN.x - PIN.hole * 0.86, PIN.y - PIN.hole * 0.86, PIN.hole * 1.72, PIN.hole * 1.72);
        ink.restore();
        return true;
      }
      case 'colony': case 'ally':
        ring(ink, r - 1.5, tint, 'rgba(24, 14, 6, 0.95)', 1.5);
        return true;
      default:
        inside(1);
        return true;
    }
  }

  private image(name: Painted): HTMLImageElement | null {
    let image = this.images.get(name);
    if (image === undefined) {
      this.images.set(name, image = new Image());
      image.onload = () => {
        this.version += 1;
      };
      image.src = PAINTED[name];
    }
    return image.complete && image.naturalWidth > 0 ? image : null;
  }
}

function ring(ink: Ink, r: number, fill: string, edge: string, wide: number): void {
  ink.beginPath();
  ink.arc(0, 0, r - wide / 2, 0, TAU);
  ink.fillStyle = fill;
  ink.fill();
  ink.lineWidth = wide;
  ink.strokeStyle = edge;
  ink.stroke();
}

/** Words on a map, with a dark edge so that they can be read on sand. */
export function words(ink: Ink, text: string, x: number, y: number, font: string, colour = CREAM, wide = 3): void {
  ink.font = font;
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  ink.lineJoin = 'round';
  ink.lineWidth = wide;
  ink.strokeStyle = SHADE;
  ink.strokeText(text, x, y);
  ink.fillStyle = colour;
  ink.fillText(text, x, y);
}
