/**
 * THE SMALL MAP on the screen: what lies round her at her own scale, a hand's breadth to a point, and in a nest the nest. A tap
 * opens the big one.
 *
 * IT COSTS NEXT TO NOTHING, and the ways it does are v0's (`Minimap.ts`), which ran on Joshua's phone. The ground, with what she
 * doesn't know laid over it, is drawn once onto a plate somewhat larger than the face, and as she goes only that plate moves
 * under her; it is laid anew when she has come to the end of it, or something on it has changed. And while nothing is to be seen that
 * wasn't there before, half a dot or a degree, nothing is drawn at all. There is no second picture of the world.
 */
import { world } from '../../engine/world/coords';
import type { MineBox } from '../mine';
import { MAPS } from '../settings';
import './map.css';
import { onMap, type MapView } from './contract';
import { Fog } from './Fog';
import { FACE, type Maps } from './Maps';
import { NestPicture } from './nestMap';
import { scaleBar, worthDrawing, type Frame } from './view';

/** Marks are so big beside those of the big map, and she herself. */
const MARKS = 0.68, HER = 0.72;
/** What she is on her way to waits at the rim, so far in, points. The letter for north is a little nearer to it. */
const RIM = 9, NORTH = 7;
/** The most points the scale may take. */
const BAR = 42;
/** ms: what comes one after another, pieces of ground and what she discovers, is laid down together, and a nest is drawn no more often than this. And a plate with something on it that hadn't grown yet is looked at again. */
const TOGETHER = 300, NEST = 66, UNRIPE = 2_000;
/** What she sees of it in the very first moment is made behind the loading screen, ms. */
const FIRST = 120;

export class Minimap {
  readonly element = document.createElement('button');
  private readonly canvas = document.createElement('canvas');
  private readonly plate = document.createElement('canvas');
  private readonly bar = document.createElement('i');
  private readonly long = document.createElement('b');
  private readonly fog = new Fog();
  private readonly nest = new NestPicture();
  /** What the plate shows, or null: nothing yet. */
  private laid: MapView | null = null;
  private laidOf = NaN;
  private laidAt = -Infinity;
  private shown: Frame | null = null;
  private drawnAt = -Infinity;
  private sharp = 0;
  private scale: number = MAPS.small.ground;
  private aloft = 0;
  private wore = '';
  /** What was marked when it was drawn last, and when it is to be drawn once more: the pictures in a nest come a moment after they are first asked for. */
  private markedWas = -1;
  private again = Infinity;

  /** `size`: how much larger she has made it. */
  constructor(private readonly maps: Maps, private readonly mine: MineBox, private readonly size: () => number, onOpen: () => void) {
    const { element, canvas, bar } = this;
    element.type = 'button';
    element.className = 'hud-map';
    element.setAttribute('aria-label', 'Map');
    bar.className = 'hud-map-bar';
    bar.append(this.long);
    element.append(canvas, bar);
    element.addEventListener('click', () => {
      element.blur();
      onOpen();
    });
    this.dress();
  }

  /** Before anybody sees it there is time for all of the ground round her. */
  warm(): void {
    const { maps } = this;
    if (this.laid !== null || !this.mine.now.minimap || maps.within !== null) return;
    this.lay(performance.now());
    maps.tiles.work(performance.now() + FIRST);
    this.laidOf = NaN;
  }

  /** Once a frame, after the maps were told where she is. `resting`: something lies over it, and nobody sees it. */
  update(flying: boolean, resting: boolean, dt: number): void {
    const began = performance.now(), { cost } = this.maps, seen = !resting && this.mine.now.minimap;
    this.dress();
    cost.pass(began, seen);
    if (!seen) return;
    this.go(flying, dt);
    cost.allMs += performance.now() - began;
  }

  private go(flying: boolean, dt: number): void {
    const { maps, mine } = this, { her, within, tiles, known, sprites } = maps, now = performance.now();
    this.aloft = Math.min(MAPS.small.settles, Math.max(0, this.aloft + (flying ? dt : -dt)));
    // On her wings she sees farther. A short hop changes nothing.
    if (within !== null) this.zoom(MAPS.small.nest);
    else if (this.aloft === 0 || this.aloft === MAPS.small.settles || this.scale === MAPS.small.nest) this.zoom(this.aloft > 0 && flying ? MAPS.small.air : MAPS.small.ground);
    maps.scale = this.scale;
    if (within === null) maps.range = (this.round ? this.high : Math.hypot(this.wide, this.high)) / 2 * this.scale;

    if (within === null) {
      // Laying it and making more of it never fall into the same frame.
      if (this.needsLaying(now)) this.lay(now);
      else if (!tiles.settled) tiles.work(now + (tiles.bare ? MAPS.making.bare : MAPS.making.more));
    }
    if (now > this.again) {
      this.again = Infinity;
      this.shown = null;
    }
    const live = mine.now.herSmall === 'ant' ? maps.live?.version ?? 0 : 0;
    const next: Frame = {
      at: her.shown, bearing: her.facing, looks: her.looks, up: mine.now.mapUp === 'heading' ? her.looks : 0, scale: this.scale,
      rest: maps.marked + sprites.version + live + (within === null ? this.laidAt : known.versions.nests + Math.round(her.height) * 1e6),
    };
    if (!worthDrawing(this.shown, next, this.scale / this.sharp) || (within !== null && now - this.drawnAt < NEST)) return;
    this.shown = next;
    this.drawnAt = now;
    if (maps.marked !== this.markedWas && within !== null) this.again = now + TOGETHER;
    this.markedWas = maps.marked;
    const began = performance.now();
    this.draw(next);
    maps.cost.draws += 1;
    maps.cost.drawMs += performance.now() - began;
  }

  // ---- The plate ------------------------------------------------------------------

  /** Points along its side: it reaches past the corners of the face, however that is turned, and then some. */
  private get side(): number {
    return Math.ceil(Math.hypot(FACE.wide, FACE.high)) + 2 * MAPS.small.spare;
  }

  /** One number for all that is on it but the place. */
  private get plateOf(): number {
    const { tiles, known: { versions } } = this.maps;
    return tiles.version + versions.island + versions.ground;
  }

  private needsLaying(now: number): boolean {
    const { laid, maps: { her, tiles } } = this;
    if (laid === null || laid.scale !== this.scale) return true;
    if (Math.max(Math.abs(her.shown.wx - laid.at.wx), Math.abs(her.shown.wz - laid.at.wz)) > MAPS.small.spare * laid.scale) return true;
    return (this.plateOf !== this.laidOf && now - this.laidAt > TOGETHER) || (tiles.unripe && now - this.laidAt > UNRIPE);
  }

  private lay(now: number): void {
    const { plate, maps, sharp, side: wide } = this, { her } = maps, dots = Math.round(wide * sharp);
    if (plate.width !== dots) plate.width = plate.height = dots;
    const ink = plate.getContext('2d');
    if (ink === null) return;
    ink.setTransform(sharp, 0, 0, sharp, 0, 0);
    const view: MapView = { at: world(her.shown.wx, her.shown.wz), scale: this.scale, up: 0, wide, high: wide };
    maps.land(ink, view, sharp, this.fog, false);
    this.laid = view;
    this.laidAt = now;
    this.laidOf = this.plateOf;
  }

  // ---- The face -------------------------------------------------------------------

  private draw({ at, bearing, looks, up }: Frame): void {
    const { canvas, maps, sharp, scale, laid } = this, { within, small: marks, sprites, her } = maps, ink = canvas.getContext('2d'), halfX = this.wide / 2, halfY = this.high / 2;
    if (ink === null) return;
    const view: MapView = { at, scale, up, wide: this.wide, high: this.high };
    ink.setTransform(sharp, 0, 0, sharp, 0, 0);
    if (within !== null) this.nest.draw(ink, view, within, within.known, her, marks, (x, y) => sprites.her(ink, x, y, bearing - up, looks - up, HER, this.mine.now.herSmall, maps.live?.picture ?? null));
    else if (laid !== null) {
      const x = (laid.at.wx - at.wx) / scale, y = (laid.at.wz - at.wz) / scale, wide = laid.wide;
      ink.save();
      ink.translate(halfX, halfY);
      if (up !== 0) ink.rotate((-up * Math.PI) / 180);
      // With north up it comes to lie dot on dot, and stays as sharp as it is.
      const snap = (v: number): number => (up === 0 ? Math.round(v * sharp) / sharp : v);
      ink.drawImage(this.plate, snap(x - wide / 2 + halfX) - halfX, snap(y - wide / 2 + halfY) - halfY, wide, wide);
      ink.restore();
      this.mark(ink, view);
      sprites.her(ink, halfX, halfY, bearing - up, looks - up, HER, this.mine.now.herSmall, maps.live?.picture ?? null);
    }
    const a = (-up * Math.PI) / 180;
    sprites.north(ink, ...this.toRim(Math.sin(a), -Math.cos(a), NORTH), sharp);
  }

  private mark(ink: CanvasRenderingContext2D, view: MapView): void {
    const { maps: { small: marks, sprites, waypoints }, sharp } = this, halfX = this.wide / 2, halfY = this.high / 2, active = waypoints.active?.id;
    for (const m of marks) {
      if (m.within !== null) continue;
      const { x, y } = onMap(view, m.at.wx, m.at.wz), wanted = m.kind === 'quest' || m.kind === 'event' || m.id === active;
      if (this.isOn(x - halfX, y - halfY, wanted ? RIM : -6)) sprites.mark(ink, m, x, y, sharp, MARKS);
      else if (wanted) {
        const long = Math.hypot(x - halfX, y - halfY) || 1, [rx, ry] = this.toRim((x - halfX) / long, (y - halfY) / long, RIM);
        sprites.mark(ink, m, rx, ry, sharp, MARKS * 0.8, false, true);
      }
    }
  }

  private get round(): boolean {
    return this.mine.now.mapShape === 'round';
  }

  /** How big its face is, points. A round one is as high as the other. */
  private get wide(): number {
    return this.round ? FACE.high : FACE.wide;
  }
  private get high(): number {
    return FACE.high;
  }

  /** On the face, and no nearer to its edge than this? `x`, `y`: from the middle. */
  private isOn(x: number, y: number, rim: number): boolean {
    return this.round ? Math.hypot(x, y) <= this.high / 2 - rim : Math.abs(x) <= this.wide / 2 - rim && Math.abs(y) <= this.high / 2 - rim;
  }

  /** The point so far in from the edge that lies this way from the middle. */
  private toRim(x: number, y: number, rim: number): [number, number] {
    const halfX = this.wide / 2, halfY = this.high / 2, out = this.round ? halfY - rim : Math.min((halfX - rim) / Math.max(1e-6, Math.abs(x)), (halfY - rim) / Math.max(1e-6, Math.abs(y)));
    return [halfX + x * out, halfY + y * out];
  }

  // ---- How it is worn ----------------------------------------------------------------

  private zoom(scale: number): void {
    if (scale === this.scale && this.long.textContent !== '') return;
    this.scale = scale;
    const { points, words } = scaleBar(scale, BAR);
    this.long.textContent = words;
    this.bar.style.width = `${points.toFixed(1)}px`;
  }

  private dress(): void {
    const { minimap, mapShape, mapUp } = this.mine.now, sharp = Math.min(MAPS.dots.small, window.devicePixelRatio || 1) * Math.min(1.5, Math.max(1, this.size())), now = `${minimap} ${mapShape} ${mapUp} ${sharp}`;
    if (now === this.wore) return;
    this.wore = now;
    this.element.hidden = !minimap;
    this.element.classList.toggle('is-round', mapShape === 'round');
    this.sharp = sharp;
    this.nest.round = mapShape === 'round';
    // Setting its size empties it.
    this.canvas.width = Math.round(this.wide * sharp);
    this.canvas.height = Math.round(this.high * sharp);
    this.laid = this.shown = null;
  }
}
