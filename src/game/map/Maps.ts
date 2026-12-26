/**
 * WHAT BOTH MAPS OF ONE WORLD SHARE: the ground in pieces, the picture of the whole island, what she has discovered, what is
 * marked, and her waypoints. The world tells it once a frame how things are (`update`); the small map (`Minimap.ts`) and the
 * big one (`MapScreen.ts`) draw from it, each for itself.
 */
import { ISLAND_SPAN, world, type WorldPoint } from '../../engine/world/coords';
import type { Shelf } from '../app/shelf';
import type { AntBody } from '../ants/body';
import type { Offer } from '../forage/offers';
import type { Aim } from '../guide/aims';
import type { NestPlan } from '../nest/plan';
import { MAPS } from '../settings';
import type { Known, MapMark, MapView } from './contract';
import { partOf, UNKNOWN, type Fog } from './Fog';
import { IslandPicture } from './islandPicture';
import { Finds, movingMarks, placeMarks, signature, type Neighbour } from './marks';
import { NestPicture } from './nestMapStandIn';
import { ORDER, Sprites } from './Sprites';
import { dotOf, levelFor, Tiles, type TileLand } from './Tiles';
import { Waypoints } from './waypoints';

/** The nest that is dug. */
export interface DugNest {
  readonly name: string;
  readonly at: WorldPoint;
  readonly base: number;
  readonly plan: NestPlan;
}

export interface MapsOptions {
  readonly land: TileLand;
  readonly known: Known;
  readonly shelf: Shelf;
  /** Where the game's files are. */
  readonly base: string;
  readonly nest: () => DugNest;
  /** Her own nest, by name, and which design the world's settings say. */
  readonly home: () => string | null;
  readonly design: () => number;
  /** The beacons she knows the way to, by name. */
  readonly beacons: () => readonly string[];
  readonly offers: () => Iterable<Offer>;
  /** Is there anything left of this food or water? */
  readonly has: (name: string) => boolean;
  readonly neighbours: () => readonly Neighbour[];
  /** Why she can't travel there just now, in words, or ''. */
  readonly noTravel: (to: string) => string;
}

export interface MapsFrame {
  readonly body: AntBody;
  /** Which way she looks, as on the compass, degrees. */
  readonly looks: number;
  readonly aims: readonly Aim[];
  /** She is in the nest that is dug. */
  readonly within: boolean;
  /** One of the maps can be seen, or could be in a moment. */
  readonly shown: boolean;
}

/** The whole island is the same in every world, and is worked out once. */
let island: IslandPicture | null = null;
/** Straighter up or down than this she faces nowhere, and is shown as she stood before. */
const UPRIGHT = 0.2;

export class Maps {
  readonly tiles: Tiles;
  readonly waypoints: Waypoints;
  readonly sprites = new Sprites();
  readonly nestPicture = new NestPicture();
  readonly known: Known;
  /** Where she is, which way she goes and which way she looks, degrees. */
  readonly her = { at: world(0, 0), height: 0, goes: 0, looks: 0 };
  /** The nest she is in, or null. */
  within: DugNest | null = null;
  /** What is marked, what lies on top of the rest last. The same list until something in it changes, and a number that counts those changes. */
  marks: readonly MapMark[] = [];
  marked = 0;
  private readonly finds = new Finds();
  private readonly island: IslandPicture;
  private signed = '';
  /** The marks that stay where they are, and what those were worked out from. */
  private places: readonly MapMark[] = [];
  private placesOf = '';
  private age = Infinity;
  private asked: readonly Aim[] | null = null;
  private waypointsWere = -1;

  constructor(readonly options: MapsOptions) {
    this.known = options.known;
    this.tiles = new Tiles(options.land);
    this.waypoints = new Waypoints(options.shelf);
    this.island = island ??= new IslandPicture(options.base);
  }

  /** Once a frame, however many maps there are to be seen. */
  update({ body, looks, aims, within, shown }: MapsFrame, dt: number): void {
    const { her, options } = this, { x, z } = body.forward;
    her.at = body.at;
    her.height = body.height;
    her.looks = looks;
    if (Math.hypot(x, z) > UPRIGHT) her.goes = (180 - (Math.atan2(x, z) * 180) / Math.PI + 360) % 360;
    this.tiles.her = body.at;
    this.age += dt;
    if (!shown) {
      // What she comes across is remembered all the same.
      if (this.age > 1) {
        this.age = 0;
        this.finds.look(options.offers());
      }
      return;
    }
    const now = within ? options.nest() : null;
    if (this.age < 1 / MAPS.marks && aims === this.asked && now?.name === this.within?.name && this.waypoints.version === this.waypointsWere) return;
    this.age = 0;
    this.asked = aims;
    this.within = now;
    this.waypointsWere = this.waypoints.version;
    this.finds.look(options.offers());
    const { known } = this, home = options.home(), design = options.design(), beacons = options.beacons(), of = `${known.versions.ground} ${home} ${design} ${beacons.length}`;
    if (of !== this.placesOf) {
      this.placesOf = of;
      this.places = placeMarks({ known, home, design, heightAt: options.land.heightAt, beacons });
    }
    const moving = movingMarks({ within: now?.name ?? null, aims, neighbours: options.neighbours(), waypoints: this.waypoints, finds: this.finds.marks(options.has) }), signed = `${signature(moving)}${of} ${now?.name ?? ''} ${this.waypoints.active?.id ?? ''}`;
    if (signed === this.signed) return;
    this.signed = signed;
    this.marks = [...this.places, ...moving].sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
    this.marked += 1;
  }

  /**
   * The land in a view with north up, with what she doesn't know laid over it. `sharp`: dots of the canvas to a point. What is missing of it is
   * made by `work`. `whole`: it fills the screen, and the island's coast shows through what she doesn't know, as it does wherever she chooses a place on it.
   */
  land(ink: CanvasRenderingContext2D, view: MapView, sharp: number, fog: Fog, whole: boolean): void {
    ink.fillStyle = `rgb(${UNKNOWN.join(', ')})`;
    ink.fillRect(0, 0, view.wide, view.high);
    const { picture } = this.island;
    if (picture !== null) {
      const cell = ISLAND_SPAN / picture.width, half = ISLAND_SPAN / 2, part = partOf({ wx: -half, wz: -half, wide: picture.width, high: picture.height, cell }, view), size = cell / view.scale;
      ink.imageSmoothingEnabled = true;
      if (part !== null) ink.drawImage(picture, part.x, part.y, part.w, part.h, (part.x * cell - half - view.at.wx) / view.scale + view.wide / 2, (part.y * cell - half - view.at.wz) / view.scale + view.high / 2, part.w * size, part.h * size);
    }
    // From so far up the picture of the whole island is as fine as any piece of it.
    if (view.scale <= dotOf(levelFor(Infinity))) this.tiles.lay(ink, view, sharp, whole);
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
  }
}
