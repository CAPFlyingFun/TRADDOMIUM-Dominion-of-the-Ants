/**
 * THE BIG MAP, over the whole screen: from the whole island down to the blades of grass round her it is one view, moved with
 * one finger and brought nearer with two, or with the buttons. In a nest it is the nest's, and a button changes over.
 *
 * A TAP ONLY LOOKS (v0's `MapScreen.ts`). It puts a ring there and says what it is, how far and which way, and nobody goes
 * anywhere by it: a thumb that slid would send her over the island. A finger that moved was moving the map, even if it came back
 * to where it began. From the card she can set a waypoint, and travel where there is a way; for that she is asked once more.
 *
 * What she hasn't discovered can be tapped too. How far it is she may know, but not what is there.
 *
 * An autopilot is to have its button on this card beside "Set waypoint" one day, with a question of its own before it starts; what it needs
 * to know is in `waypoints.ts`.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { bearingTo, turnTo } from '../controls/QuestMarks';
import type { MineBox } from '../mine';
import { lengthWords } from '../quest/words';
import { MAPS } from '../settings';
import { beaconOf } from '../travel/beacons';
import { homeWords } from '../ui/placeNames';
import { REGIONS, regionAt } from '../world/regions';
import { offMap, onMap, type MapMark, type MapView } from './contract';
import { Fog } from './Fog';
import { MAP_ICONS } from './icons';
import type { Maps } from './Maps';
import { goesAbout, LAST_SEEN } from './waypoints';
import { NestPicture } from './nestMap';
import { ORDER, words } from './Sprites';
import { bearingWords, centred, isDrag, lookAt, panned, resized, scaleBar, widest, zoomed } from './view';

export interface MapScreenOptions {
  readonly maps: Maps;
  /** How she wants it: what is up, and how she herself is shown. */
  readonly mine: MineBox;
  /** Off she goes, to the place of this name. */
  readonly onTravel: (to: string) => void;
  /** Back to the game. */
  readonly onResume: () => void;
}

/** Where a name stands, points, and how wide it is. */
interface Name {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
}

/** One would lie on the other, or say it again. */
const overlaps = (a: Name, b: Name): boolean => a.name === b.name || (Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 6 && Math.abs(a.y - b.y) < 14);

/** What the card is about. */
interface Picked {
  readonly mark: MapMark | null;
  readonly at: WorldPoint;
  readonly height: number;
}

/** A tap means the nearest mark that is no farther from it than this, points. */
const REACH = 24;
/** The middle of a pin is so far over the place it stands on, points. */
const PIN_UP = 17;
/** The scale takes no more points than this. And it opens as near as this, cm to a point, outside and in a nest, where it can be so near and so far. */
const BAR = 130, OPENS = 5, NEST = Object.freeze({ opens: 0.16, closest: 0.03, widest: 0.5 });
/** From how far out, cm to a point: the names of nests and beacons are left off, and those of regions take their place; and other nests than her own aren't shown. */
const NAMED = 1_500, NESTS_TO = 320;
/** Beacons are so much smaller out there. */
const FAR = 0.6;
/** A quest nearer to her on the map than this, points, is where she is. */
const AT_HER = 18;
const FONT = '650 12px system-ui, sans-serif', REGION_FONT = '700 11.5px system-ui, sans-serif';
/** Seconds between two looks at whether she can travel. */
const ASKS = 0.25;
/** How quickly it goes round when something else is to be up, 1/s. */
const TURNS = 11;
/** What a waypoint is set on that is set on this: it stands in its place, and goes along with somebody who goes about (`waypoints.ts`). Of a quest it is the very thing that lies there. Null: the place alone. */
const held = (mark: MapMark | null): MapMark | null => (mark === null ? null : mark.of !== undefined ? { ...mark, id: mark.of } : ['home', 'nest', 'beacon', 'landmark', 'resource'].includes(mark.kind) || goesAbout(mark.id) ? mark : null);
const isHome = (id: string, home: string | null): boolean => home !== null && id.split(' ')[0] === home;
/** The most dots the canvas may have to a point. */
const sharpOf = (): number => Math.min(MAPS.dots.big, window.devicePixelRatio || 1);

/** What is said of a place: how far, and which way. Never what is there, if she hasn't been there. */
export function howFar(from: WorldPoint, to: WorldPoint): string {
  const far = Math.hypot(to.wx - from.wx, to.wz - from.wz);
  return !Number.isFinite(far) ? '' : far < 1 ? 'Here' : `${lengthWords(far)} · ${bearingWords(bearingTo(from, to))}`;
}

/** Somebody walking about counts as so much farther off, points: five of them on her nest, and the nest could hardly be hit. */
const WALKER = 14;

/** The mark a tap means, or null: the place itself. */
export function meant(marks: readonly MapMark[], view: MapView, x: number, y: number): MapMark | null {
  let best: MapMark | null = null, least = REACH;
  for (const m of marks) {
    const p = onMap(view, m.at.wx, m.at.wz), off = Math.hypot(p.x - x, p.y - (m.kind === 'waypoint' ? PIN_UP : 0) - y), far = off > REACH || (m.kind !== 'colony' && m.kind !== 'ally') ? off : Math.min(REACH, off + WALKER);
    if (far > least || (far === least && best !== null && ORDER[m.kind] < ORDER[best.kind])) continue;
    best = m;
    least = far;
  }
  return best;
}

const capital = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);
const KINDS: Readonly<Record<MapMark['kind'], string>> = {
  home: 'Your nest', nest: 'Nest', beacon: 'Pheromone beacon', quest: 'Quest', resource: 'Found by you', colony: 'Nestmate', ally: 'In your group', waypoint: '', landmark: 'Landmark', event: 'Event',
};

export class MapScreen {
  readonly element = document.createElement('section');
  private readonly canvas = document.createElement('canvas');
  private readonly card: HTMLElement;
  private readonly where: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly swap: HTMLButtonElement;
  /** North up or the way she looks up, and the needle in it that shows where north is. */
  private readonly needle: HTMLButtonElement;
  private needled = NaN;
  private trackWas: boolean | null = null;
  private readonly fog = new Fog();
  private readonly nest = new NestPicture();
  private view: MapView = lookAt(world(0, 0), OPENS, 0, 0);
  /** She looks at the map of the nest she is in. */
  private below = false;
  private picked: Picked | null = null;
  /** She has pressed Travel, and is asked whether she means it. */
  private sure = false;
  private said = '';
  private asked = 0;
  private dirty = true;
  /** There is a picture of it, and nothing of the game to be seen behind it. */
  covers = false;
  private seen = '';
  /** Where the view is gliding to, how much of the way is left, and what it goes by. */
  private glide: { readonly by: number; readonly at: WorldPoint | null; left: number } | null = null;
  /** The fingers on it, where each was last, and whether any of them has moved since the first came down. */
  private readonly fingers = new Map<number, { x: number; y: number; readonly fromX: number; readonly fromY: number }>();
  private moved = false;

  constructor(private readonly options: MapScreenOptions) {
    const { element, canvas } = this;
    element.className = 'bigmap';
    element.hidden = true;
    element.setAttribute('role', 'dialog');
    element.setAttribute('aria-modal', 'true');
    element.setAttribute('aria-label', 'Map');
    const button = (name: string, label: string, icon: string): string => `<button type="button" class="bigmap-round bigmap-${name}" aria-label="${label}">${icon}</button>`;
    element.innerHTML = `
      <header>${button('close', 'Close the map', MAP_ICONS.close)}<p class="bigmap-where" role="status"></p></header>
      <div class="bigmap-tools">${button('nearer', 'Nearer', MAP_ICONS.nearer)}${button('farther', 'Farther', MAP_ICONS.farther)}${button('me', 'Where you are', MAP_ICONS.me)}${button('up', '', MAP_ICONS.compass)}${button('swap', '', '')}</div>
      <p class="bigmap-scale"><b></b><i></i></p>
      <div class="bigmap-card" hidden></div>`;
    element.prepend(canvas);
    const find = <E extends HTMLElement>(name: string): E => element.querySelector(`.bigmap-${name}`) as E;
    this.card = find('card');
    this.where = find('where');
    this.bar = find('scale');
    this.swap = find('swap');
    this.needle = find('up');
    this.needle.addEventListener('click', () => options.mine.change({ bigUp: this.tracks ? 'north' : 'heading' }));
    find('close').addEventListener('click', () => options.onResume());
    find('nearer').addEventListener('click', () => this.go(1 / MAPS.step));
    find('farther').addEventListener('click', () => this.go(MAPS.step));
    find('me').addEventListener('click', () => this.go(1, options.maps.her.shown));
    this.swap.addEventListener('click', () => this.turn(!this.below));
    this.card.addEventListener('click', (e) => this.press((e.target as Element).closest('button')?.dataset.do ?? ''));
    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.move);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.gone);
    canvas.addEventListener('wheel', this.wheel, { passive: false });
  }

  show(on: boolean): void {
    const { maps } = this.options;
    if (on === !this.element.hidden) return;
    this.element.hidden = !on;
    this.covers = false;
    maps.tiles.most = on ? MAPS.kept.big : MAPS.kept.small;
    if (!on) {
      maps.tiles.tidy();
      // A canvas this big is given back while nobody looks at it.
      this.canvas.width = this.canvas.height = 0;
      this.fingers.clear();
      return;
    }
    this.pick(null);
    this.glide = null;
    this.view = { ...this.view, wide: 0, high: 0 };
    this.turn(maps.within !== null);
  }

  /** Once a frame, while the menu is open. */
  pass(dt: number): void {
    if (this.element.hidden) return;
    const { maps } = this.options;
    if (this.below && maps.within === null) this.turn(false);
    if (this.swap.hidden !== (maps.within === null)) this.swap.hidden = maps.within === null;
    this.fit();
    this.slide(dt);
    this.rotate(dt);
    this.asked += dt;
    if (this.picked !== null && this.asked > ASKS) this.tell();
    const { bare, still, moving } = MAPS.open, may = maps.tiles.bare ? bare : this.fingers.size > 0 || this.glide !== null ? moving : still;
    if (!this.below && (maps.work(performance.now() + may, true) || maps.tiles.coming)) this.dirty = true;
    const { her: { shown: at, facing, looks } } = maps, now = `${maps.marked} ${maps.sprites.version} ${maps.known.versions.island} ${maps.known.versions.ground} ${maps.known.versions.nests} ${Math.round(at.wx / this.view.scale)} ${Math.round(at.wz / this.view.scale)} ${Math.round(facing)} ${Math.round(looks)} ${maps.dressed} ${this.options.mine.now.herBig}`;
    if (!this.dirty && now === this.seen) return;
    this.seen = now;
    this.dirty = false;
    this.draw();
    this.covers = true;
  }

  dispose(): void {
    this.element.remove();
  }

  // ---- Where it looks ----------------------------------------------------------------

  private get tracks(): boolean {
    return this.options.mine.now.bigUp === 'heading';
  }

  /** The top of it goes round to where it should be, quickly but so that the eye can follow. */
  private rotate(dt: number): void {
    const { tracks, view, needle } = this, to = tracks ? this.options.maps.her.looks : 0, left = turnTo(view.up, to);
    if (left !== 0) {
      const up = Math.abs(left) < 0.3 ? to : (view.up + left * (1 - Math.exp(-dt * TURNS)) + 360) % 360;
      this.look({ ...view, up });
    }
    if (this.trackWas !== tracks) {
      this.trackWas = tracks;
      needle.setAttribute('aria-label', tracks ? 'Track up. Turn north up' : 'North up. Turn the way you look up');
      needle.classList.toggle('is-on', tracks);
    }
    if (this.view.up === this.needled) return;
    this.needled = this.view.up;
    (needle.firstElementChild as SVGElement).style.transform = `rotate(${(-this.view.up).toFixed(1)}deg)`;
  }

  /** How many cm a point has to be for whoever she looks for to be on it, `reach` points from the middle: her own ant may be far behind. 0: she looks for nobody. */
  private toSee(reach: number): number {
    const { waypoints, her } = this.options.maps, { active } = waypoints;
    return !waypoints.isSeeking || active === null ? 0 : (Math.hypot(active.at.wx - her.at.wx, active.at.wz - her.at.wz) * 1.3) / reach;
  }

  /** The nest, or the land over it. */
  private turn(below: boolean): void {
    const { maps } = this.options, { within, her } = maps;
    this.below = below && within !== null;
    this.pick(null);
    this.glide = null;
    this.fit();
    const { wide, high } = this.view, { within: nest } = maps, up = this.tracks ? her.looks : 0;
    this.view = this.below && nest !== null ? { at: nest.at, scale: NEST.opens, up, wide, high } : lookAt(her.shown, Math.max(OPENS, this.toSee(Math.min(wide, high) / 2)), wide, high, up);
    this.swap.innerHTML = this.below ? MAP_ICONS.land : MAP_ICONS.nest;
    this.swap.setAttribute('aria-label', this.below ? 'The land outside' : 'The nest');
    this.dirty = true;
  }

  /** As large as the page has made it. */
  private fit(): void {
    const { clientWidth: wide, clientHeight: high } = this.element, sharp = sharpOf();
    if (wide === this.view.wide && high === this.view.high && this.canvas.width === Math.round(wide * sharp)) return;
    this.canvas.width = Math.round(wide * sharp);
    this.canvas.height = Math.round(high * sharp);
    this.view = this.below ? { ...this.view, wide, high } : resized(this.view, wide, high);
    this.dirty = true;
  }

  private look(view: MapView): void {
    this.view = view;
    this.dirty = true;
  }

  /** So many times as far, round a point. In a nest it has limits of its own. */
  private zoom(by: number, x?: number, y?: number): void {
    const { view } = this;
    if (!this.below) {
      this.look(zoomed(view, by, x, y));
      return;
    }
    const scale = Math.min(NEST.widest, Math.max(NEST.closest, view.scale * by)), px = x ?? view.wide / 2, py = y ?? view.high / 2, was = offMap(view, px, py), next = { ...view, scale }, now = offMap(next, px, py);
    this.look(centred(next, world(view.at.wx + was.wx - now.wx, view.at.wz + was.wz - now.wz)));
  }

  /** So many times as far, and to a place if one is given, in a moment and not at once: the eye must be able to follow. */
  private go(by: number, at: WorldPoint | null = null): void {
    this.glide = { by, at, left: 1 };
  }

  private slide(dt: number): void {
    const { glide, view } = this;
    if (glide === null) return;
    const was = glide.left, left = Math.max(0, was - dt / MAPS.glide), ease = (t: number): number => t * t * (3 - 2 * t), step = ease(1 - left) - ease(1 - was), rest = 1 - ease(1 - was);
    if (glide.at !== null) {
      const share = left === 0 || rest < 1e-6 ? 1 : step / rest;
      this.look(centred(view, world(view.at.wx + (glide.at.wx - view.at.wx) * share, view.at.wz + (glide.at.wz - view.at.wz) * share)));
    }
    if (glide.by !== 1) this.zoom(glide.by ** step);
    glide.left = left;
    if (left === 0) this.glide = null;
  }

  // ---- The fingers -------------------------------------------------------------------

  private readonly down = (e: PointerEvent): void => {
    const x = e.offsetX, y = e.offsetY;
    if (this.fingers.size === 0) this.moved = false;
    this.fingers.set(e.pointerId, { x, y, fromX: x, fromY: y });
    // Two are never a tap.
    if (this.fingers.size > 1) this.moved = true;
    this.canvas.setPointerCapture?.(e.pointerId);
    this.glide = null;
  };

  private readonly move = (e: PointerEvent): void => {
    const f = this.fingers.get(e.pointerId);
    if (f === undefined) return;
    const x = e.offsetX, y = e.offsetY;
    if (this.fingers.size === 1 && !this.moved) {
      if (!isDrag(x - f.fromX, y - f.fromY)) return;
      this.moved = true;
      // From here on, or the map would jump by what it took to be sure.
      f.x = x;
      f.y = y;
      return;
    }
    const [a, b] = [...this.fingers.values()], was = b === undefined ? null : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.hypot(a.x - b.x, a.y - b.y) }, dx = x - f.x, dy = y - f.y;
    f.x = x;
    f.y = y;
    if (was === null || b === undefined) {
      this.look(panned(this.view, dx, dy));
      return;
    }
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, gap = Math.hypot(a.x - b.x, a.y - b.y);
    this.look(panned(this.view, mx - was.x, my - was.y));
    if (gap > 1 && was.gap > 1) this.zoom(was.gap / gap, mx, my);
  };

  private readonly up = (e: PointerEvent): void => {
    const f = this.fingers.get(e.pointerId), tapped = f !== undefined && this.fingers.size === 1 && !this.moved;
    this.gone(e);
    if (tapped) this.tap(e.offsetX, e.offsetY);
  };

  private readonly gone = (e: PointerEvent): void => {
    this.fingers.delete(e.pointerId);
  };

  private readonly wheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.zoom(Math.exp(e.deltaY * 0.0016), e.offsetX, e.offsetY);
  };

  private tap(x: number, y: number): void {
    const { maps } = this.options, mark = meant(this.marks, this.view, x, y);
    // Down in a nest there is nothing to mark but what is marked: a place there has no height of its own on a map.
    if (mark === null && this.below) {
      this.pick(null);
      return;
    }
    const at = mark?.at ?? offMap(this.view, x, y);
    if (Number.isFinite(at.wx) && Number.isFinite(at.wz)) this.pick({ mark, at, height: mark?.height ?? maps.options.land.heightAt(at) });
  }

  // ---- The card ----------------------------------------------------------------------

  private pick(picked: Picked | null): void {
    this.picked = picked;
    this.sure = false;
    this.dirty = true;
    this.tell();
  }

  private press(what: string): void {
    const { options: { maps, onTravel, onResume }, picked } = this, { waypoints } = maps, id = picked?.mark?.id ?? '';
    if (picked === null) return;
    switch (what) {
      case 'close': this.pick(null); break;
      case 'set': {
        const on = held(picked.mark), made = waypoints.add(picked.at, picked.height, picked.mark === null || (picked.mark.kind === 'quest' && on === null) ? '' : picked.mark.name, on, on === null ? undefined : maps.options.which?.(on.id)), mark = waypoints.marks.find((m) => m.id === made?.id);
        if (mark !== undefined) this.pick({ mark, at: mark.at, height: mark.height });
        break;
      }
      case 'remove':
        waypoints.remove(id);
        this.pick(null);
        break;
      case 'track': waypoints.choose(waypoints.active?.id === id ? null : id); break;
      case 'travel': this.sure = true; break;
      case 'stay': this.sure = false; break;
      case 'go': {
        const to = this.goal;
        // It may have changed while she thought about it.
        if (!this.sure || to === null || maps.options.noTravel(to) !== '') break;
        onResume();
        onTravel(to);
        return;
      }
      default: return;
    }
    this.dirty = true;
    this.tell();
  }

  /** Where the picked mark would take her, by name, or null: nobody travels there. */
  private get goal(): string | null {
    const { mark } = this.picked ?? {};
    if (mark === null || mark === undefined) return null;
    // A waypoint on her nest or a beacon stands in its place, and she can go there all the same.
    if (mark.kind === 'waypoint') return mark.on == null ? null : beaconOf(mark.on) !== null ? mark.on : isHome(mark.on, this.options.maps.options.home()) ? mark.on.split(' ')[0] : null;
    if (mark.kind === 'beacon' && beaconOf(mark.id) !== null) return mark.id;
    return mark.kind === 'home' ? mark.id.split(' ')[0] : null;
  }

  /** Whoever goes about is somewhere else by now, and the card is about where that is. */
  private keepUp(): void {
    const { picked, options: { maps } } = this, id = picked?.mark?.id;
    if (picked === null || id === undefined || (picked.mark?.kind !== 'waypoint' && !goesAbout(id))) return;
    const now = maps.waypoints.marks.find((m) => m.id === id) ?? maps.big.find((m) => m.id === id);
    if (now === undefined) {
      // Its waypoint went with it. Of anybody else the card stays as it was.
      if (picked.mark?.kind === 'waypoint') this.picked = null;
    } else if (now.at.wx !== picked.at.wx || now.at.wz !== picked.at.wz || now.lost !== picked.mark?.lost) {
      this.picked = { mark: now, at: now.at, height: now.height };
      this.dirty = true;
    }
  }

  /** Says it anew if it is another thing to say. */
  private tell(): void {
    this.keepUp();
    const { picked, sure, options: { maps } } = this, { waypoints, known } = maps;
    this.asked = 0;
    if (picked === null) {
      this.said = '';
      this.card.hidden = true;
      return;
    }
    const { mark, at } = picked, { goal } = this, why = goal === null ? '' : maps.options.noTravel(goal), region = regionAt(at);
    const name = mark?.name ?? (known.island(at) && known.region(region.id) ? region.name : 'Unexplored land'), kind = mark === null ? '' : mark.lost === true ? capital(LAST_SEEN) : KINDS[mark.kind], far = howFar(maps.her.at, at);
    const button = (what: string, label: string, look = '', off = false): string => `<button type="button" data-do="${what}" class="${look}"${off ? ' disabled' : ''}>${label}</button>`;
    const own = mark?.kind === 'waypoint', active = own && waypoints.active?.id === mark.id;
    const presses = sure ? [button('stay', 'Stay here'), button('go', 'Travel now', 'is-main', why !== '')]
      : [own ? button('remove', 'Remove') : button('set', waypoints.full ? 'No room for more waypoints' : 'Set waypoint', '', waypoints.full), ...(own ? [button('track', active ? 'Tracked' : 'Track', active ? 'is-on' : '')] : []), ...(goal === null ? [] : [button('travel', 'Travel', 'is-main', why !== '')])];
    const now = `${name}|${kind}|${far}|${why}|${presses.join('')}`;
    this.card.hidden = false;
    if (now === this.said) return;
    this.said = now;
    this.card.innerHTML = `<div class="bigmap-about"><h3></h3><p></p><small></small></div><div class="bigmap-presses">${presses.join('')}</div><button type="button" data-do="close" class="bigmap-away" aria-label="Close">${MAP_ICONS.close}</button>`;
    const say = (what: string, words: string): void => {
      (this.card.querySelector(what) as HTMLElement).textContent = words;
    };
    say('h3', sure ? `Travel to ${mark?.kind === 'home' ? 'your nest' : name}?` : name);
    say('p', [kind, far].filter((s) => s !== '').join(' · '));
    say('small', why !== '' ? why : sure ? 'You leave at once, along the scent.' : '');
  }

  // ---- The picture -------------------------------------------------------------------

  private get marks(): readonly MapMark[] {
    const { maps: { big: marks, within, her } } = this.options, { below, view: { scale } } = this, nest = below ? within?.name : null;
    return marks.filter(({ kind, at, within: there }) => {
      if (there !== nest || below) return there === nest;
      if (kind === 'resource' || kind === 'landmark') return scale < MAPS.resources;
      if (kind === 'nest') return scale < NESTS_TO;
      return kind !== 'quest' || scale < MAPS.resources || Math.hypot(at.wx - her.at.wx, at.wz - her.at.wz) > AT_HER * scale;
    });
  }

  private draw(): void {
    const { options: { maps }, view, canvas } = this, { her, within, sprites, waypoints } = maps, ink = canvas.getContext('2d'), sharp = sharpOf();
    if (ink === null || view.wide === 0) return;
    ink.setTransform(sharp, 0, 0, sharp, 0, 0);
    const marks = this.marks, id = this.picked?.mark?.id;
    if (this.below && within !== null) this.nest.draw(ink, view, within, within.known, her, marks, (x, y) => this.drawHer(ink, x, y));
    else {
      maps.land(ink, view, sharp, this.fog, true);
      const here = onMap(view, her.shown.wx, her.shown.wz), sorted = [...marks].sort((a, b) => Number(a.id === id) - Number(b.id === id) || ORDER[a.kind] - ORDER[b.kind]);
      if (this.picked !== null) this.lineTo(ink, here, onMap(view, this.picked.at.wx, this.picked.at.wz));
      // One on another, the same sort of thing is drawn once: from far up all the drops of a meadow are one.
      const taken = new Set<string>(), names: { mark: MapMark; x: number; y: number }[] = [];
      for (const mark of sorted.reverse()) {
        const { x, y } = onMap(view, mark.at.wx, mark.at.wz), spot = `${mark.kind} ${Math.round(x / 9)} ${Math.round(y / 9)}`;
        if (x < -20 || y < -20 || x > view.wide + 20 || y > view.high + 40 || (taken.has(spot) && mark.id !== id)) continue;
        taken.add(spot);
        names.push({ mark, x, y });
      }
      const size = view.scale < NAMED ? 1 : FAR;
      for (const { mark, x, y } of [...names].reverse()) sprites.mark(ink, mark, x, y, sharp, mark.kind === 'beacon' && mark.id !== id ? size : 1, mark.id === id || mark.id === waypoints.active?.id);
      const named = this.nameRegions(ink);
      if (this.picked !== null && this.picked.mark === null) this.ring(ink, onMap(view, this.picked.at.wx, this.picked.at.wz));
      this.name(ink, names, id, named);
      // Over the names too: she is what one looks for first.
      this.drawHer(ink, here.x, here.y);
    }
    this.place();
  }

  private drawHer(ink: CanvasRenderingContext2D, x: number, y: number): void {
    const { maps: { her, worn, sprites }, mine } = this.options, { up } = this.view;
    sprites.her(ink, x, y, her.facing - up, her.looks - up, sharpOf(), 1, mine.now.herBig, worn);
  }

  /** The names of regions she has been in, each over its beacon. Where two would lie on one another the one nearer to her is said. */
  private nameRegions(ink: CanvasRenderingContext2D): Name[] {
    const { view, options: { maps: { known, her } } } = this, done: Name[] = [];
    if (view.scale < NAMED) return done;
    ink.font = REGION_FONT;
    const far = (at: WorldPoint): number => Math.hypot(at.wx - her.at.wx, at.wz - her.at.wz);
    for (const { name, at } of REGIONS.filter((r) => known.region(r.id)).sort((a, b) => far(a.at) - far(b.at))) {
      const p = onMap(view, at.wx, at.wz), to = { name, x: p.x, y: p.y - 15, w: ink.measureText(name).width };
      if (to.x < -60 || to.y < -20 || to.x > view.wide + 60 || to.y > view.high + 20 || done.some((o) => overlaps(o, to))) continue;
      done.push(to);
      words(ink, name, to.x, to.y, REGION_FONT, '#f3dfb4', 3.4);
    }
    return done;
  }

  /** Names under their marks, the ones that matter first, and none over another. */
  private name(ink: CanvasRenderingContext2D, at: readonly { readonly mark: MapMark; readonly x: number; readonly y: number }[], picked: string | undefined, done: Name[]): void {
    const { view } = this;
    const named = at.filter(({ mark: { id, kind } }) => id === picked || kind === 'home' || kind === 'quest' || kind === 'waypoint' || (view.scale < NAMED && kind !== 'resource'));
    ink.font = FONT;
    for (const { mark, x, y } of named) {
      const to = { name: mark.name, x, y: y + (mark.kind === 'waypoint' ? 11 : 22), w: ink.measureText(mark.name).width };
      if (done.some((o) => overlaps(o, to))) continue;
      done.push(to);
      words(ink, mark.name, x, to.y, FONT);
    }
  }

  /** Dashed, for nobody has planned that way: it only says where it is. */
  private lineTo(ink: CanvasRenderingContext2D, from: { x: number; y: number }, to: { x: number; y: number }): void {
    ink.save();
    ink.setLineDash([7, 7]);
    ink.lineWidth = 2;
    ink.strokeStyle = 'rgba(255, 236, 196, 0.6)';
    ink.beginPath();
    ink.moveTo(from.x, from.y);
    ink.lineTo(to.x, to.y);
    ink.stroke();
    ink.restore();
  }

  /** Hollow: a place she looks at. What she has set is filled. */
  private ring(ink: CanvasRenderingContext2D, { x, y }: { x: number; y: number }): void {
    for (const [wide, colour] of [[5.5, 'rgba(13, 8, 3, 0.8)'], [2.6, '#ffe2a6']] as const) {
      ink.beginPath();
      ink.arc(x, y, 10, 0, Math.PI * 2);
      ink.lineWidth = wide;
      ink.strokeStyle = colour;
      ink.stroke();
    }
  }

  /** What part of the island this is, and how long a centimetre is on it. */
  private place(): void {
    const { view, options: { maps: { known, within } } } = this, region = regionAt(view.at), whole = !this.below && view.scale > widest(view.wide, view.high) * 0.6;
    const now = this.below ? within?.name === 'tunnel' ? 'A worm’s tunnel' : within === null ? '' : homeWords(within.name) : whole ? 'Kauaʻi' : known.island(view.at) && known.region(region.id) ? region.name : 'Unexplored';
    if (this.where.textContent !== now) this.where.textContent = now;
    const { points, words: long } = scaleBar(view.scale, BAR), [text, bar] = [this.bar.querySelector('b') as HTMLElement, this.bar.querySelector('i') as HTMLElement];
    if (text.textContent !== long) text.textContent = long;
    bar.style.width = `${points.toFixed(1)}px`;
  }
}
