/**
 * WHAT BOTH MAPS OF ONE WORLD SHARE: the ground in pieces, the picture of the whole island, what she has discovered, what is
 * marked, and her waypoints. The world tells it once a frame how things are (`update`); the small map (`Minimap.ts`) and the
 * big one (`MapScreen.ts`) draw from it, each for itself.
 */
import { ISLAND_SPAN, world, type WorldPoint } from '../../engine/world/coords';
import type { Shelf } from '../app/shelf';
import type { AntBody } from '../ants/body';
import type { LookId } from '../ants/looks';
import { isFlying } from '../ants/motion';
import type { Offer } from '../forage/offers';
import type { Aim } from '../guide/aims';
import { shareAt } from '../life/growth';
import { MAPS } from '../settings';
import type { Worn } from './arrows';
import type { Known, MapMark, MapView, NestKnown } from './contract';
import { partOf, UNKNOWN, type Fog } from './Fog';
import { IslandPicture } from './islandPicture';
import { MapCost } from './MapCost';
import { Finds, foodShown, isWanted, movingMarks, placeMarks, runsLow, signature, type MapWishes, type Neighbour } from './marks';
import type { MapNest } from './nestMap';
import { ORDER, Sprites } from './Sprites';
import { COARSEST, Tiles, type TileLand } from './Tiles';
import { Waypoints } from './waypoints';

/** Under the ground: the nest that is dug, or a worm's tunnel, and what she knows of it. */
export interface Below extends MapNest {
  readonly known: NestKnown;
}

export interface MapsOptions {
  readonly land: TileLand;
  readonly known: Known;
  readonly shelf: Shelf;
  /** Where the game's files are. */
  readonly base: string;
  /** The colour she wears. */
  readonly look: LookId;
  /** What she is in, or null: she is outside. */
  readonly below: () => Below | null;
  /** Her own nest, by name, and which design the world's settings say. */
  readonly home: () => string | null;
  readonly design: () => number;
  /** The beacons she knows the way to, by name. */
  readonly beacons: () => readonly string[];
  readonly offers: () => Iterable<Offer>;
  /** The middle of the tree, stone or stick she is on, or null. */
  readonly on: () => WorldPoint | null;
  /** Which one of a wild animal's seat that is now (`wild/`), or undefined: it is no wild animal. */
  readonly which?: (name: string) => number | undefined;
  /** Is there anything left of this food or water? */
  readonly has: (name: string) => boolean;
  readonly neighbours: () => readonly Neighbour[];
  /** What she wants to see marked. */
  readonly wishes: () => MapWishes;
  /** Why she can't travel there just now, in words, or ''. */
  readonly noTravel: (to: string) => string;
}

export interface MapsFrame {
  readonly body: AntBody;
  /** Which way she looks, as on the compass, degrees. */
  readonly looks: number;
  readonly aims: readonly Aim[];
  /** How full her bars are, 0..1. */
  readonly needs: { readonly food: number; readonly water: number };
  /** One of the maps can be seen, or could be in a moment. */
  readonly shown: boolean;
}

/** The face of the small map, points a side, before anybody has made it larger. */
export const FACE = Object.freeze({ wide: 130.4, high: 104.9 });
/** The whole island is the same in every world, and is worked out once. */
let island: IslandPicture | null = null;
/** Straighter up or down than this she faces nowhere, and is shown as she stood before. */
const UPRIGHT = 0.2;
/** In so many steps her arrow darkens as she grows: it is drawn once for each. */
const PALES = 12;
/** Farther than this in one frame, cm, she didn't go there by herself. */
const JUMPED = 100;

export class Maps {
  readonly tiles: Tiles;
  readonly waypoints: Waypoints;
  readonly sprites = new Sprites();
  readonly known: Known;
  /** Where she is, which way she goes and which way she looks, degrees. `shown`: where her arrow is, which on a tree or a stone is the middle of it (Joshua, 2026-12-27). */
  readonly her = { at: world(0, 0), shown: world(0, 0), height: 0, facing: 0, looks: 0 };
  /** What her arrow is to look like (`arrows.ts`), and a number that counts its changes. */
  worn: Worn;
  dressed = 0;
  /** What she is in under the ground, or null. */
  within: Below | null = null;
  /** What is marked on the small map and on the big one, what lies on top of the rest last. The same lists until something in them changes, and a number that counts those changes. */
  small: readonly MapMark[] = [];
  big: readonly MapMark[] = [];
  marked = 0;
  /** How far the small one reaches over the ground, cm, to its corners. It says so itself. */
  range: number = Math.hypot(FACE.wide, FACE.high) * MAPS.small.ground / 2;
  /** What the small one takes. */
  readonly cost = new MapCost();
  private short = { food: false, water: false };
  private readonly finds = new Finds();
  private readonly island: IslandPicture;
  private signed = '';
  /** The marks that stay where they are, and what those were worked out from. */
  private places: readonly MapMark[] = [];
  private placesOf = '';
  private age = Infinity;
  private asked: readonly Aim[] | null = null;
  private waypointsWere = -1;
  private wished: MapWishes | null = null;
  /** What she is on, for how long she has been off it, and how far her arrow is from where she is, cm. */
  private on: WorldPoint | null = null;
  private off = 0;
  private readonly aside = { x: 0, z: 0 };
  private readonly stood = { x: 0, z: 0 };
  private lookedOn = Infinity;

  constructor(readonly options: MapsOptions) {
    this.known = options.known;
    this.worn = { kind: 'worker', look: options.look, pale: 0, aloft: false };
    this.tiles = new Tiles(options.land);
    this.waypoints = new Waypoints(options.shelf);
    this.island = island ??= new IslandPicture(options.base);
  }

  /** Once a frame, however many maps there are to be seen. */
  update(f: MapsFrame, dt: number): void {
    const began = performance.now();
    this.gather(f, dt);
    this.cost.allMs += performance.now() - began;
  }

  private gather({ body, looks, aims, needs, shown }: MapsFrame, dt: number): void {
    const { her, options, short } = this, { x, z } = body.forward;
    her.at = body.at;
    her.height = body.height;
    her.looks = looks;
    if (Math.hypot(x, z) > UPRIGHT) her.facing = (180 - (Math.atan2(x, z) * 180) / Math.PI + 360) % 360;
    this.tiles.her = body.at;
    this.dress(body);
    this.settle(shown, dt);
    this.age += dt;
    const food = runsLow(short.food, needs.food), water = runsLow(short.water, needs.water);
    if (food !== short.food || water !== short.water) {
      this.short = { food, water };
      this.age = Infinity;
    }
    if (!shown) {
      // What she comes across is remembered all the same.
      if (this.age > 1) {
        this.age = 0;
        this.finds.look(options.offers(), (at) => this.known.ground(at));
      }
      return;
    }
    const now = options.below(), wishes = options.wishes();
    if (this.age < 1 / MAPS.marks && wishes === this.wished && aims === this.asked && now?.name === this.within?.name && this.waypoints.version === this.waypointsWere) return;
    this.age = 0;
    this.asked = aims;
    this.wished = wishes;
    this.within = now;
    this.waypointsWere = this.waypoints.version;
    this.finds.look(options.offers(), (at) => this.known.ground(at));
    const { known } = this, home = options.home(), design = options.design(), beacons = options.beacons(), of = `${known.versions.ground} ${home} ${design} ${beacons.length}`;
    if (of !== this.placesOf) {
      this.placesOf = of;
      this.places = placeMarks({ known, home, design, heightAt: options.land.heightAt, beacons });
      this.waypoints.recall(this.places);
    }
    const finds = this.finds.marks(options.has), small = foodShown(finds, wishes.foodSmall, this.short, her.at, this.range), big = foodShown(finds, wishes.foodBig, this.short, her.at, this.range);
    const moving = movingMarks({ within: now?.name ?? null, aims, neighbours: options.neighbours(), waypoints: this.waypoints }), { mapQuests, mapPins, mapFriends, mapShelters } = wishes;
    const signed = `${signature(moving)}|${signature(small)}|${signature(big)}|${mapQuests} ${mapPins} ${mapFriends} ${mapShelters} ${of} ${now?.name ?? ''} ${this.waypoints.active?.id ?? ''}`;
    if (signed === this.signed) return;
    this.signed = signed;
    const wanted = [...this.places, ...moving].filter((m) => isWanted(m, wishes)), under = new Set(wanted.map((m) => m.on)), rest = wanted.filter((m) => !under.has(m.id)), laid = (food: readonly MapMark[]): readonly MapMark[] => [...food.filter((m) => !under.has(m.id)), ...rest].sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
    this.small = laid(small);
    this.big = laid(big);
    this.marked += 1;
  }

  private dress(body: AntBody): void {
    const { worn: { kind, look, pale: was, aloft: up } } = this, pale = Math.round(shareAt(body.growth, 'pale') * PALES) / PALES, aloft = isFlying(body);
    if (kind === body.kind && was === pale && up === aloft) return;
    this.worn = { kind: body.kind, look, pale, aloft };
    this.dressed += 1;
  }

  /** Her arrow goes to the middle of what she is on, and back to her once she is off it. It turns as she does all the while. */
  private settle(shown: boolean, dt: number): void {
    const { her, aside, stood } = this, { looks, glides, stays } = MAPS.on, jumped = Math.hypot(her.at.wx - stood.x, her.at.wz - stood.z) > JUMPED, first = jumped || this.lookedOn === Infinity;
    Object.assign(stood, { x: her.at.wx, z: her.at.wz });
    // She was put somewhere else, and what she was on is far away.
    if (jumped) this.lookedOn = Infinity;
    if (!shown) {
      this.lookedOn = Infinity;
      this.on = null;
      her.shown = her.at;
      return;
    }
    this.lookedOn += dt;
    this.off += dt;
    if (this.lookedOn > 1 / looks) {
      this.lookedOn = 0;
      const on = this.options.below() === null ? this.options.on() : null;
      if (on !== null) this.off = 0;
      if (on !== null || first || this.off > stays) this.on = on;
    }
    const x = this.on === null ? 0 : this.on.wx - her.at.wx, z = this.on === null ? 0 : this.on.wz - her.at.wz, share = first ? 1 : 1 - Math.exp(-glides * dt);
    aside.x += (x - aside.x) * share;
    aside.z += (z - aside.z) * share;
    if (Math.hypot(x - aside.x, z - aside.z) < 0.05) Object.assign(aside, { x, z });
    her.shown = aside.x === 0 && aside.z === 0 ? her.at : world(her.at.wx + aside.x, her.at.wz + aside.z);
  }

  /**
   * The land in a view, with what she doesn't know laid over it. `sharp`: dots of the canvas to a point. What is missing of it is
   * made by `work`. `whole`: it fills the screen, and the island's coast shows through what she doesn't know, as it does wherever she chooses a place on it.
   */
  land(ink: CanvasRenderingContext2D, view: MapView, sharp: number, fog: Fog, whole: boolean): void {
    if (view.up === 0) {
      this.flat(ink, view, sharp, fog, whole, null);
      return;
    }
    // Turned, a larger piece of it is laid with north up on a sheet that is turned.
    const side = Math.ceil(Math.hypot(view.wide, view.high));
    ink.save();
    ink.translate(view.wide / 2, view.high / 2);
    ink.rotate((-view.up * Math.PI) / 180);
    ink.translate(-side / 2, -side / 2);
    this.flat(ink, { ...view, up: 0, wide: side, high: side }, sharp, fog, whole, view);
    ink.restore();
  }

  /** `turned`: the view this is for, if that has another way up. */
  private flat(ink: CanvasRenderingContext2D, view: MapView, sharp: number, fog: Fog, whole: boolean, turned: MapView | null): void {
    ink.fillStyle = `rgb(${UNKNOWN.join(', ')})`;
    ink.fillRect(0, 0, view.wide, view.high);
    const { picture } = this.island;
    if (picture !== null) {
      const cell = ISLAND_SPAN / picture.width, half = ISLAND_SPAN / 2, part = partOf({ wx: -half, wz: -half, wide: picture.width, high: picture.height, cell }, view), size = cell / view.scale;
      ink.imageSmoothingEnabled = true;
      if (part !== null) ink.drawImage(picture, part.x, part.y, part.w, part.h, (part.x * cell - half - view.at.wx) / view.scale + view.wide / 2, (part.y * cell - half - view.at.wz) / view.scale + view.high / 2, part.w * size, part.h * size);
    }
    // From so far up the picture of the whole island is as fine as any piece of it.
    if (view.scale <= COARSEST) this.tiles.lay(ink, view, sharp, whole, turned);
    const [from, to] = MAPS.veiled, thin = Math.min(1, Math.max(0, (Math.log(to) - Math.log(view.scale)) / (Math.log(to) - Math.log(from))));
    fog.lay(ink, view, this.known, (whole ? MAPS.veil.big : MAPS.veil.small) * thin);
    if (whole) fog.coast(ink, view);
  }

  /** Makes some of what is missing. `all`: the whole island too. True when there is more to be seen than before. */
  work(until: number, all: boolean): boolean {
    // The first picture of the island is there in a moment, and until then there is nothing at all.
    const first = all && this.island.picture === null && this.island.go(this.options.land, until), fresh = this.tiles.work(until);
    return (all && performance.now() < until && this.island.go(this.options.land, until)) || fresh || first;
  }

  dispose(): void {
    this.tiles.most = 0;
    this.tiles.tidy();
    this.tiles.giveBack(true);
  }
}
