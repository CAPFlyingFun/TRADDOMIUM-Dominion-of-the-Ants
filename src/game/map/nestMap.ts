/**
 * THE MAP OF A NEST, from above, as much of it as she knows. Its tunnels lie over one another, so the deepest are drawn first,
 * and whatever lies higher has a dark edge and a rim of gold where it crosses. What is on her own level is the brightest, and it shows
 * through where something lies over it: she must never be lost under a tunnel she isn't in.
 *
 * WHAT IS KEPT. Rooms and tunnels are drawn once, north up, on a canvas of their own, and from then on that one picture is
 * laid down turned and moved. It is made anew when she gets to know more of the nest, when the map is zoomed, and when she is a
 * centimetre higher or lower. Names, icons and marks stand upright however the map is turned, so they are drawn each time.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { stableHash } from '../../engine/world/random';
import { PAINTED, type Painted } from '../controls/painted';
import type { NestPlan, Room, RoomName } from '../nest/plan';
import { NEST_MAP } from '../settings';
import type { Vec3 } from '../vec';
import { onMap, type MapMark, type MapView, type NestKnown } from './contract';
import { isShown, partsOf, stubsOf, type Part } from './nestParts';

export interface MapNest {
  readonly name: string;
  readonly at: WorldPoint;
  readonly base: number;
  readonly plan: NestPlan;
}

/** `facing`: which way she looks, a bearing in degrees, where that is known better than from the way she goes. */
export interface MapHer {
  readonly at: WorldPoint;
  readonly height: number;
  readonly facing?: number;
}

type Colour = readonly [number, number, number];
const SOIL: Colour = [38, 25, 16], INK = '#f7ebd3', DARK = '#140b05';
/** The floor and the rim: on her own level, far over it and far under it. */
const FLOOR = { own: [218, 162, 100], over: [110, 86, 62], under: [82, 53, 33] } as const satisfies Record<string, Colour>;
const RIM = { own: [255, 205, 102], over: [156, 124, 84], under: [128, 88, 48] } as const satisfies Record<string, Colour>;
const FONT = '-apple-system, system-ui, sans-serif';
const NAMES: Readonly<Record<RoomName, string>> = { hall: 'Hall', food: 'Food store', nursery: 'Nursery', queen: 'Queen’s chamber', spring: 'Spring', seeds: 'Loose seeds', climb: 'High chamber', practice: 'Husks' };
/** Her feet are on the floor, and a tunnel's middle is so much higher, cm. */
const MIDDLE = 1.5;
/** One point of soil is about one of these, and it goes on again after so many. */
const GRAIN = 256;
/** A map higher and wider than this, points, has names on it and bigger signs. */
const BIG = 220;
/** How big a mark is, points from its middle to its rim. */
const MARK = Object.freeze({ big: 12, small: 7.5 });

const mix = (a: Colour, b: Colour, t: number): Colour => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = ([r, g, b]: Colour, alpha = 1): string => `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`;
/** 1 to `own`, 0 from `far` on, and soft between. */
const nearness = (over: number): number => {
  const t = Math.min(1, Math.max(0, (NEST_MAP.far - Math.abs(over)) / (NEST_MAP.far - NEST_MAP.own)));
  return t * t * (3 - 2 * t);
};
/** A colour for a height over her level. Without her everything is as if she were not far off, and the deeper the darker. */
const shade = ({ own, over, under }: typeof FLOOR | typeof RIM, y: number, level: number | null): Colour => {
  if (level === null) return mix(own, under, Math.min(0.85, Math.max(0.15, 0.25 - y / 45)));
  const d = y - level;
  return mix(d > 0 ? over : under, own, nearness(d));
};

/** Little pictures for the rooms, 20 by 20 with the middle at 0. */
const ICONS: Partial<Record<RoomName, string>> = {
  queen: 'M-8 6.5L-9.2-4.6-4.4-.6 0-7.6 4.4-.6 9.2-4.6 8 6.5Z',
  food: 'M0-8.8C4.4-3.6 6.6-.6 6.6 2.6A6.6 6.6 0 0 1-6.6 2.6C-6.6-.6-4.4-3.6 0-8.8Z',
  nursery: 'M-4.2-7.4C-1.2-7.4.4-3.4.4 0S-1.4 5.4-4.2 5.4-8.8 3.4-8.8 0-7.2-7.4-4.2-7.4ZM4.6-3.4C7.2-3.4 8.8.2 8.8 3.2S7.2 8 4.6 8 .8 6.2.8 3.2 2-3.4 4.6-3.4Z',
};

/** What was drawn once, and what of the nest it holds: from where on, cm from its middle, and how many of its dots there are to a cm. */
interface Kept {
  readonly canvas: HTMLCanvasElement;
  readonly x: number;
  readonly z: number;
  readonly wide: number;
  readonly high: number;
  readonly dots: number;
  /** All that it depends on. */
  readonly key: string;
  readonly known: NestKnown;
}

/** A way out as it stands on the map: which way the arrow points, radians from the right clockwise, and whether the mouth itself is `away` off the map. */
interface Out { readonly x: number; readonly y: number; readonly r: number; readonly turn: number; readonly away: boolean }
interface Box { readonly x: number; readonly y: number; readonly wide: number; readonly high: number }
const meet = (a: Box, b: Box): boolean => Math.abs(a.x - b.x) * 2 < a.wide + b.wide && Math.abs(a.y - b.y) * 2 < a.high + b.high;

export class NestPicture {
  private plan: NestPlan | null = null;
  private parts: readonly Part[] = [];
  /** The box all of it lies in, cm from its middle: x from, z from, x to, z to. */
  private box: readonly [number, number, number, number] = [0, 0, 0, 0];
  private kept: Kept | null = null;
  private readonly shapes = new Map<RoomName, Path2D>();
  /** Undefined until it was made, and null if it can't be. */
  private soil: CanvasPattern | null | undefined;
  private readonly pictures = new Map<Painted, HTMLImageElement>();
  /** Where she was when she last went anywhere, and which way that was. */
  private went: { at: WorldPoint; facing: number | null } | null = null;
  /** The map's own edge: a circle, or its four sides. Written by whoever shows it. What is past it is shown at it. */
  round = true;
  /** How often the kept picture was made, for tests and probes. */
  made = 0;

  draw(ctx: CanvasRenderingContext2D, view: MapView, nest: MapNest, known: NestKnown, her: MapHer | null, marks: readonly MapMark[], drawHer: ((x: number, y: number) => void) | null = null): void {
    const { plan, base } = nest;
    if (this.plan !== plan) this.begin(plan);
    const level = her === null ? null : Math.round((her.height - base + MIDDLE) / NEST_MAP.step) * NEST_MAP.step;
    ctx.save();
    this.ground(ctx, view, nest);
    this.lay(ctx, view, nest, known, level);
    const here = marks.filter((m) => m.within === nest.name);
    // Names keep clear of each other and of what is put on the map as a sign.
    const taken: Box[] = [], outs = this.mouths(view, nest, known, her);
    for (const { x, y, r } of outs) taken.push({ x, y, wide: r * 2 + 4, high: r * 2 + 4 });
    this.rooms(ctx, view, nest, known, level, her, here, taken);
    for (const out of outs) this.mouth(ctx, view, out, taken);
    for (const mark of here) this.mark(ctx, view, mark, her);
    if (her !== null) this.arrow(ctx, view, her, drawHer);
    ctx.restore();
  }

  private begin(plan: NestPlan): void {
    this.plan = plan;
    this.parts = partsOf(plan);
    this.kept = null;
    this.went = null;
    const wide = (p: Part): number => p.room?.wide ?? p.line[0].wide;
    const low = (of: 'x' | 'z'): number => Math.min(...this.parts.map((p) => Math.min(p.a[of], p.b[of]) - wide(p))) - 2;
    const high = (of: 'x' | 'z'): number => Math.max(...this.parts.map((p) => Math.max(p.a[of], p.b[of]) + wide(p))) + 2;
    this.box = [low('x'), low('z'), high('x'), high('z')];
  }

  /** So that what is drawn from here on is in cm from the nest's middle, x east and y south. */
  private turnTo(ctx: CanvasRenderingContext2D, { at, scale, up, wide, high }: MapView, middle: WorldPoint): void {
    ctx.translate(wide / 2, high / 2);
    ctx.rotate((-up * Math.PI) / 180);
    ctx.scale(1 / scale, 1 / scale);
    ctx.translate(middle.wx - at.wx, middle.wz - at.wz);
  }

  /** Soil with a grain in it that lies still in the world, and where the mound over it all ends. */
  private ground(ctx: CanvasRenderingContext2D, view: MapView, { at, plan: { mound: { radius } } }: MapNest): void {
    const { wide, high, scale } = view, far = Math.hypot(wide, high) * scale;
    ctx.fillStyle = css(SOIL);
    ctx.fillRect(0, 0, wide, high);
    if (this.soil === undefined) this.soil = soilOf(ctx);
    ctx.save();
    this.turnTo(ctx, view, at);
    if (radius > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(196, 140, 84, 0.1)';
      ctx.fill();
      ctx.setLineDash([5 * scale, 5 * scale]);
      ctx.lineWidth = 1.2 * scale;
      ctx.strokeStyle = 'rgba(214, 164, 104, 0.4)';
      ctx.stroke();
    }
    if (this.soil !== null) {
      // As wide as its own dots are, whatever the zoom, or it would be mud or stripes.
      const grain = 2 ** Math.round(Math.log2(scale));
      ctx.translate(view.at.wx - at.wx, view.at.wz - at.wz);
      ctx.scale(grain, grain);
      const x = (view.at.wx / grain) % GRAIN, z = (view.at.wz / grain) % GRAIN;
      ctx.translate(-x, -z);
      ctx.fillStyle = this.soil;
      ctx.fillRect(x - far / grain, z - far / grain, (2 * far) / grain, (2 * far) / grain);
    }
    ctx.restore();
  }

  /** The kept picture in its place, made anew if it is no longer the right one. */
  private lay(ctx: CanvasRenderingContext2D, view: MapView, { at, plan }: MapNest, known: NestKnown, level: number | null): void {
    const { a, b } = ctx.getTransform(), kept = this.keep(view, at, plan, known, level, Math.hypot(a, b));
    if (kept === null) return;
    ctx.save();
    this.turnTo(ctx, view, at);
    ctx.drawImage(kept.canvas, 0, 0, kept.wide, kept.high, kept.x, kept.z, kept.wide / kept.dots, kept.high / kept.dots);
    ctx.restore();
  }

  private keep({ at, scale, wide, high }: MapView, middle: WorldPoint, plan: NestPlan, known: NestKnown, level: number | null, ratio: number): Kept | null {
    const [left, top, right, bottom] = this.box, reach = (Math.hypot(wide, high) / 2) * scale, x = at.wx - middle.wx, z = at.wz - middle.wz;
    const all = (right - left) * (bottom - top) * (ratio / scale) ** 2 <= NEST_MAP.dots, room = all ? Infinity : reach * 1.25;
    // Zoomed in so far that all of it would be too much, only what is round here.
    const need = [Math.max(left, x - reach), Math.max(top, z - reach), Math.min(right, x + reach), Math.min(bottom, z + reach)] as const;
    if (need[2] <= need[0] || need[3] <= need[1]) return null;
    const key = `${level} ${known.rooms.size} ${known.tunnels.size} ${(ratio / scale).toFixed(2)} ${all}`, { kept } = this;
    if (kept !== null && kept.known === known && kept.key === key && need[0] >= kept.x - 0.01 && need[1] >= kept.z - 0.01 && need[2] <= kept.x + kept.wide / kept.dots + 0.01 && need[3] <= kept.z + kept.high / kept.dots + 0.01) return kept;
    const x0 = Math.max(left, x - room), z0 = Math.max(top, z - room), across = Math.min(right, x + room) - x0, down = Math.min(bottom, z + room) - z0;
    const dots = Math.min(ratio / scale, Math.sqrt(NEST_MAP.dots / (across * down)));
    const canvas = kept?.canvas ?? document.createElement('canvas'), size = { wide: Math.ceil(across * dots), high: Math.ceil(down * dots) };
    if (canvas.width !== size.wide || canvas.height !== size.high) [canvas.width, canvas.height] = [size.wide, size.high];
    this.kept = { canvas, x: x0, z: z0, ...size, dots, key, known };
    this.paint(this.kept, plan, known, level, ratio / scale / dots);
    this.made += 1;
    return this.kept;
  }

  /** All that she knows of it. `finer`: how many of the screen's dots one of these will cover. */
  private paint({ canvas, x, z, dots, wide, high }: Kept, plan: NestPlan, known: NestKnown, level: number | null, finer: number): void {
    const ctx = canvas.getContext('2d');
    if (ctx === null) return;
    const colours = new Map<Part, Colours>(), lay = (to: CanvasRenderingContext2D, bare: boolean, which: (p: Part) => boolean): void => {
      to.setTransform(1, 0, 0, 1, 0, 0);
      to.clearRect(0, 0, wide, high);
      to.setTransform(dots, 0, 0, dots, -x * dots, -z * dots);
      new Brush(to, 1 / (dots * finer), level, bare, colours).draw(this.parts, (p) => isShown(p, known) && which(p));
    };
    lay(ctx, false, () => true);
    // Where it goes on, under all the rest.
    ctx.globalCompositeOperation = 'destination-over';
    for (const stub of stubsOf(plan, known, NEST_MAP.stub)) fadeOut(ctx, stub.points, stub.wide, level);
    ctx.globalCompositeOperation = 'source-over';
    if (level === null) return;
    // Her own level once more by itself, laid thinly over what covers it.
    const own = scratch(wide, high);
    if (own === null) return;
    lay(own, true, ({ y }) => Math.abs(y - level) <= NEST_MAP.own * 1.5);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = NEST_MAP.through;
    ctx.drawImage(own.canvas, 0, 0, wide, high, 0, 0, wide, high);
    ctx.globalAlpha = 1;
  }

  /** What the rooms are: an icon, and a name where there is room for one. Those nearest to her level choose their place first. */
  private rooms(ctx: CanvasRenderingContext2D, view: MapView, { at, base, plan }: MapNest, known: NestKnown, level: number | null, her: MapHer | null, marks: readonly MapMark[], taken: Box[]): void {
    const here = her === null ? null : onMap(view, her.at.wx, her.at.wz);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const { room, over } of plan.rooms.flatMap((r, i) => (known.rooms.has(i) ? [{ room: r, over: level === null ? 0 : r.floor + MIDDLE - level }] : [])).sort((p, q) => Math.abs(p.over) - Math.abs(q.over))) {
      const { x, y } = onMap(view, at.wx + room.at.x, at.wz + room.at.z), wide = room.wide / view.scale;
      if (wide < 5 || x < -wide || y < -wide || x > view.wide + wide || y > view.high + wide) continue;
      const strong = 0.65 + 0.35 * (level === null ? 1 : nearness(over)), words = NAMES[room.name], named = wide > 21, shape = this.shapeOf(room.name);
      // A mark that lies in it says more than its icon, and stands in its middle.
      const marked = marks.some((m) => Math.hypot(m.at.wx - at.wx - room.at.x, m.at.wz - at.wz - room.at.z) < room.wide * 0.5 && Math.abs(m.height - base - room.floor) < room.high);
      const icon = marked ? MARK.big + 2 : Math.min(named ? 11 : 8, wide * 0.62), size = named ? 13 : 0;
      ctx.font = `650 ${size}px ${FONT}`;
      const tall = (shape === null ? 0 : icon * 2) + (named ? size + 5 : 0), box = { wide: Math.max(named ? ctx.measureText(words).width : 0, icon * 2) + 4, high: tall + 2 }, middle = marked ? y + tall / 2 - icon : y;
      // In its middle, or as little under or over that as there is room for it.
      const place = Array.from({ length: 1 + 2 * Math.ceil((wide + tall) / 8) }, (_, i) => ({ x, y: middle + Math.ceil(i / 2) * (i % 2 === 1 ? 4 : -4), ...box })).find((b) => !taken.some((t) => meet(t, b)));
      if (place === undefined) continue;
      taken.push(place);
      const top = place.y - tall / 2;
      if (shape !== null && !marked) {
        // She is right on top of it: her arrow counts for more.
        const clear = here === null ? 1 : Math.min(1, Math.max(0.2, (Math.hypot(here.x - x, here.y - (top + icon)) - 5) / 12));
        ctx.save();
        ctx.globalAlpha = strong * clear;
        ctx.translate(x, top + icon);
        ctx.scale(icon / 10, icon / 10);
        ctx.lineWidth = (named ? 3.4 : 2.6) * (10 / icon);
        ctx.strokeStyle = DARK;
        ctx.stroke(shape);
        ctx.fillStyle = INK;
        ctx.fill(shape);
        ctx.restore();
      }
      if (named) say(ctx, words, x, top + tall - size / 2, INK, strong);
    }
  }

  private shapeOf(name: RoomName): Path2D | null {
    const drawn = ICONS[name];
    if (drawn === undefined) return null;
    let shape = this.shapes.get(name);
    if (shape === undefined) this.shapes.set(name, shape = new Path2D(drawn));
    return shape;
  }

  /** Where it goes out, on the map. If none of them is on it, the nearest at the map's edge. */
  private mouths({ at: middle, wide, high, scale, up }: MapView, { at, base, plan }: MapNest, known: NestKnown, her: MapHer | null): readonly Out[] {
    const big = Math.min(wide, high) > BIG, inset = big ? 26 : 9, view = { at: middle, wide, high, scale, up };
    const found = plan.mouths.filter((_, i) => known.mouths.has(i)).map(({ at: m, out, radius }) => {
      const { x, y } = onMap(view, at.wx + m.x, at.wz + m.z), dx = x - wide / 2, dy = y - high / 2, u = Math.abs(dx) / (wide / 2 - inset), v = Math.abs(dy) / (high / 2 - inset);
      return {
        x, y, dx, dy, off: this.round && !big ? Math.hypot(u, v) : Math.max(u, v), far: her === null ? 0 : Math.hypot(at.wx + m.x - her.at.wx, base + m.y - her.height, at.wz + m.z - her.at.wz),
        turn: Math.atan2(out.z, out.x) - (up * Math.PI) / 180, r: Math.max(big ? 10 : 6.5, Math.min(16, (radius / scale) * 0.9)), away: false,
      };
    });
    const seen = found.filter((m) => m.off <= 1);
    if (seen.length > 0) return seen;
    return found.sort((p, q) => p.far - q.far).slice(0, 1).map((m) => ({ x: wide / 2 + m.dx / m.off, y: high / 2 + m.dy / m.off, turn: Math.atan2(m.dy, m.dx), r: m.r * 0.85, away: true }));
  }

  /** Daylight, and an arrow into it. */
  private mouth(ctx: CanvasRenderingContext2D, { wide, high }: MapView, { x, y, r, turn, away }: Out, taken: readonly Box[]): void {
    ctx.save();
    ctx.translate(x, y);
    const day = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    day.addColorStop(0, '#fffdf2');
    day.addColorStop(0.62, '#ffe9b4');
    day.addColorStop(1, '#ffc75e');
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.lineWidth = r * 0.5;
    ctx.strokeStyle = DARK;
    ctx.stroke();
    ctx.fillStyle = day;
    ctx.fill();
    ctx.rotate(turn);
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, 0);
    ctx.lineTo(r * 0.5, 0);
    ctx.moveTo(r * 0.05, -r * 0.45);
    ctx.lineTo(r * 0.55, 0);
    ctx.lineTo(r * 0.05, r * 0.45);
    ctx.lineWidth = r * 0.27;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = '#4a2708';
    ctx.stroke();
    ctx.restore();
    if (away || Math.min(wide, high) <= BIG) return;
    ctx.font = `650 13px ${FONT}`;
    const words = 'Way out', long = ctx.measureText(words).width, beside = r + 6 + long / 2;
    const place = [[0, r + 13], [0, -r - 13], [beside, 0], [-beside, 0]].map(([dx, dy]) => ({ x: x + dx, y: y + dy, wide: long + 2, high: 14 })).find((b) => !taken.some((t) => meet(t, b)));
    if (place !== undefined) say(ctx, words, place.x, place.y, '#ffe3a6', 1);
  }

  private mark(ctx: CanvasRenderingContext2D, view: MapView, { at, height, picture, tint, name }: MapMark, her: MapHer | null): void {
    const { x, y } = onMap(view, at.wx, at.wz), big = Math.min(view.wide, view.high) > BIG, r = big ? MARK.big : MARK.small;
    if (x < -r || y < -r || x > view.wide + r || y > view.high + r) return;
    const over = her === null ? 0 : height - her.height;
    ctx.save();
    ctx.globalAlpha = 0.6 + 0.4 * nearness(over);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30, 20, 12, 0.88)';
    ctx.fill();
    ctx.lineWidth = r * 0.26 + 2;
    ctx.strokeStyle = DARK;
    ctx.stroke();
    ctx.lineWidth = r * 0.26;
    ctx.strokeStyle = tint;
    ctx.stroke();
    const drawn = picture === null ? null : this.pictureOf(picture);
    if (drawn !== null) ctx.drawImage(drawn, x - r * 0.74, y - r * 0.74, r * 1.48, r * 1.48);
    else {
      ctx.beginPath();
      ctx.arc(x, y, r * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = tint;
      ctx.fill();
    }
    // On another floor: which way.
    if (Math.abs(over) > NEST_MAP.own * 1.5) {
      const s = over > 0 ? -1 : 1, w = r * 0.5, top = y + s * (r + 2.5);
      ctx.beginPath();
      ctx.moveTo(x - w, top);
      ctx.lineTo(x + w, top);
      ctx.lineTo(x, top + s * w * 1.2);
      ctx.closePath();
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = DARK;
      ctx.stroke();
      ctx.fillStyle = tint;
      ctx.fill();
    }
    ctx.font = `650 12.5px ${FONT}`;
    if (big && !Object.values(NAMES).includes(name)) say(ctx, name, x, y - r - 13, tint, 1);
    ctx.restore();
  }

  /** Null until it has been read, which is by the next time or the one after it. */
  private pictureOf(name: Painted): HTMLImageElement | null {
    let image = this.pictures.get(name);
    if (image === undefined) {
      image = new Image();
      image.src = PAINTED[name];
      this.pictures.set(name, image);
    }
    return image.complete && image.naturalWidth > 0 ? image : null;
  }

  /** `drawHer`: how she is shown on the map this is on, or null: the arrow. */
  private arrow(ctx: CanvasRenderingContext2D, view: MapView, { at, facing }: MapHer, drawHer: ((x: number, y: number) => void) | null): void {
    const { went } = this, x = went === null ? 0 : at.wx - went.at.wx, z = went === null ? 0 : at.wz - went.at.wz;
    if (went === null || Math.hypot(x, z) > 0.4) this.went = { at, facing: went === null || Math.hypot(x, z) > 20 ? went?.facing ?? null : (Math.atan2(x, -z) * 180) / Math.PI };
    // On a map that turns with her she always looks up.
    const looks = facing ?? (view.up !== 0 ? view.up : this.went?.facing ?? 0), spot = onMap(view, at.wx, at.wz), big = Math.min(view.wide, view.high) > BIG, s = big ? 1.35 : 1;
    ctx.save();
    ctx.translate(spot.x, spot.y);
    ctx.scale(s, s);
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 15);
    glow.addColorStop(0, 'rgba(255, 246, 220, 0.55)');
    glow.addColorStop(1, 'rgba(255, 246, 220, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-15, -15, 30, 30);
    if (drawHer !== null) {
      ctx.restore();
      drawHer(spot.x, spot.y);
      return;
    }
    ctx.rotate(((looks - view.up) * Math.PI) / 180);
    ctx.beginPath();
    ctx.moveTo(0, -8.5);
    ctx.lineTo(6.2, 6.6);
    ctx.lineTo(0, 3.4);
    ctx.lineTo(-6.2, 6.6);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = DARK;
    ctx.stroke();
    ctx.fillStyle = '#ff7a2b';
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = '#fff6e2';
    ctx.stroke();
    ctx.restore();
  }
}

/** Words with a dark edge, for they lie on anything. */
function say(ctx: CanvasRenderingContext2D, words: string, x: number, y: number, colour: string, alpha: number): void {
  const was = ctx.globalAlpha;
  ctx.globalAlpha = was * alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.6;
  ctx.strokeStyle = 'rgba(20, 11, 5, 0.85)';
  ctx.strokeText(words, x, y);
  ctx.fillStyle = colour;
  ctx.fillText(words, x, y);
  ctx.globalAlpha = was;
}

/** What a room's or a piece's floor is filled with, and the worn line along a tunnel. */
interface Colours { readonly floor: string | CanvasGradient; readonly path: string | CanvasGradient }

/** Draws rooms and tunnels in cm. `point`: how many cm one of the screen's own dots is. `bare`: without the dark round them. `colours`: those that were made already for this picture. */
class Brush {
  private readonly edge: number;
  private readonly rim: number;

  constructor(private readonly ctx: CanvasRenderingContext2D, point: number, private readonly level: number | null, private readonly bare: boolean, private readonly colours: Map<Part, Colours>) {
    // Never thinner than can be seen on a small map.
    this.rim = Math.max(0.2, point * 2.7);
    this.edge = Math.max(0.14, point * 2);
  }

  draw(parts: readonly Part[], shown: (p: Part) => boolean): void {
    const done = new Set<number>();
    parts.forEach((p, i) => {
      if (!shown(p)) return;
      this.casing(p);
      // The casing lies across whatever this one opens into, and there the way must be free.
      const open = p.across.filter((k) => done.has(k)).map((k) => parts[k]);
      for (const o of [...open, p]) this.floor(o);
      for (const o of [...open, p]) this.path(o);
      done.add(i);
    });
  }

  /** A piece of tunnel, `share` as wide as it is and `more` cm on either side, and so much longer at both ends that no seam shows. */
  private piece({ line }: Part, share: number, more: number, longer: number): void {
    const { ctx } = this, last = line.length - 1;
    ctx.beginPath();
    for (const side of [1, -1]) for (let k = 0; k <= last; k += 1) {
      const i = side > 0 ? k : last - k, { at, sideX, sideZ, wide } = line[i], out = side * (wide * share + more), on = i === 0 ? -longer : i === last ? longer : 0;
      ctx.lineTo(at.x + sideX * out + sideZ * on, at.z + sideZ * out - sideX * on);
    }
    ctx.closePath();
    ctx.fill();
  }

  /** Its shade on what lies under it, a dark edge and a rim. */
  private casing(p: Part): void {
    const { ctx, rim, edge, level } = this, layers = [[rim + edge + 0.65, 'rgba(12, 6, 2, 0.34)', 0], [rim + edge, DARK, 0.04], [rim, css(shade(RIM, p.y, level)), 0.06]] as const;
    for (const [more, colour, longer] of this.bare ? layers.slice(2) : layers) {
      ctx.fillStyle = colour;
      if (p.room === null) this.piece(p, 1, more, longer);
      else this.disc(p.room, more);
    }
  }

  private disc({ at, wide }: Room, more: number): void {
    const { ctx } = this;
    ctx.beginPath();
    ctx.arc(at.x, at.z, wide + more, 0, Math.PI * 2);
    ctx.fill();
  }

  private coloursOf(p: Part): Colours {
    const made = this.colours.get(p);
    if (made !== undefined) return made;
    const { level, ctx } = this;
    let floor: Colours['floor'], path: Colours['path'] = '';
    if (p.room === null) {
      floor = this.along(p, (y) => shade(FLOOR, y, level));
      path = this.along(p, (y) => mix(shade(FLOOR, y, level), [255, 238, 205], 0.26));
    } else {
      const own = shade(FLOOR, p.y, level), { at: { x, z }, wide } = p.room;
      floor = ctx.createRadialGradient(x, z, 0, x, z, wide);
      floor.addColorStop(0, css(mix(own, [255, 236, 200], 0.2)));
      floor.addColorStop(0.7, css(own));
      floor.addColorStop(1, css(mix(own, [30, 16, 8], 0.22)));
    }
    const colours = { floor, path };
    this.colours.set(p, colours);
    return colours;
  }

  private floor(p: Part): void {
    this.ctx.fillStyle = this.coloursOf(p).floor;
    if (p.room === null) this.piece(p, 1, 0, 0.12);
    else this.disc(p.room, 0);
  }

  /** The middle of a tunnel is worn by all who walk there, and that shows which way it goes. */
  private path(p: Part): void {
    if (p.room !== null) return;
    this.ctx.fillStyle = this.coloursOf(p).path;
    this.piece(p, 0.34, 0, 0.12);
  }

  /** One colour from end to end, or from the one into the other. */
  private along({ a, b }: Part, of: (y: number) => Colour): string | CanvasGradient {
    if (Math.abs(a.y - b.y) < 0.15) return css(of((a.y + b.y) / 2));
    const light = this.ctx.createLinearGradient(a.x, a.z, b.x, b.z);
    light.addColorStop(0, css(of(a.y)));
    light.addColorStop(1, css(of(b.y)));
    return light;
  }
}

/** A tunnel that goes on into the dark. */
function fadeOut(ctx: CanvasRenderingContext2D, points: readonly Vec3[], wide: number, level: number | null): void {
  const a = points[0], b = points[points.length - 1], far = Math.hypot(b.x - a.x, b.z - a.z), light = ctx.createRadialGradient(a.x, a.z, 0, a.x, a.z, Math.max(0.1, far)), floor = shade(FLOOR, a.y, level);
  for (const [at, alpha] of [[0, 0.62], [0.45, 0.32], [1, 0]] as const) light.addColorStop(at, css(floor, alpha));
  ctx.strokeStyle = light;
  ctx.lineWidth = wide * 2;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.z) : ctx.lineTo(p.x, p.z)));
  ctx.stroke();
}

let spare: CanvasRenderingContext2D | null = null;
/** Somewhere to draw what is needed only for a moment. One for all of them. */
function scratch(wide: number, high: number): CanvasRenderingContext2D | null {
  spare ??= document.createElement('canvas').getContext('2d');
  if (spare !== null && (spare.canvas.width < wide || spare.canvas.height < high)) [spare.canvas.width, spare.canvas.height] = [Math.max(wide, spare.canvas.width), Math.max(high, spare.canvas.height)];
  return spare;
}

/** Crumbs and small stones, the same on every phone. */
function soilOf(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const canvas = document.createElement('canvas'), to = canvas.getContext('2d');
  canvas.width = canvas.height = GRAIN;
  if (to === null) return null;
  const roll = (i: number, what: number): number => stableHash(i, what, 0x5011);
  for (let i = 0; i < 1100; i += 1) {
    const x = roll(i, 1) * GRAIN, y = roll(i, 2) * GRAIN, r = 0.5 + 2.1 * roll(i, 3) ** 4, light = roll(i, 4) > 0.45;
    to.fillStyle = light ? `rgba(214, 160, 104, ${0.04 + 0.1 * roll(i, 5)})` : `rgba(8, 4, 1, ${0.12 + 0.2 * roll(i, 5)})`;
    // Over its edge it comes in again at the other side.
    for (const dx of [0, GRAIN, -GRAIN]) for (const dy of [0, GRAIN, -GRAIN]) {
      to.beginPath();
      to.ellipse(x + dx, y + dy, r * 1.25, r, roll(i, 6) * 3, 0, Math.PI * 2);
      to.fill();
    }
  }
  return ctx.createPattern(canvas, 'repeat');
}
