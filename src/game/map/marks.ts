/**
 * WHAT IS MARKED ON THE MAPS: her home and the nests and beacons she knows, where her quests lead, food and water she has
 * found, her waypoints, and other ants, as far as she can know of them.
 *
 * NEVER WHO IS HIDING. Wild insects aren't on any map, and of the other ants only her friends are: her nestmates, and whoever is in her
 * group. Who else lies in wait outside a mouth she has to find out herself.
 *
 * WHAT IS SHOWN OF IT SHE SETS HERSELF (`mine.ts`): sort by sort, and food and water apart for the small map and the big one.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { Offer } from '../forage/offers';
import type { FoodShown, MySettings } from '../mine';
import { MAPS } from '../settings';
import { TINTS, type Aim } from '../guide/aims';
import { NESTS, type NestSite } from '../nest/catalog';
import { homeOf, planOf } from '../nest/site';
import { beaconOf } from '../travel/beacons';
import { beaconWords, homeWords } from '../ui/placeNames';
import type { Known, MapMark } from './contract';
import type { Waypoints } from './waypoints';

const GOLD = '#f6ae45', CREAM = '#e6d3ae', AMBER = '#ffbf5a', MATE = '#a6e07a', FRIEND = '#8fd0f0';
/** The most food and water that is remembered: what she found first is forgotten first. */
const FOUND = 300;

interface Find {
  readonly at: WorldPoint;
  readonly height: number;
  readonly what: 'water' | 'food';
  readonly name: string;
}

/** Which of the marks she wants to see. */
export type MapWishes = Pick<MySettings, 'mapQuests' | 'mapPins' | 'mapFriends' | 'mapShelters' | 'foodSmall' | 'foodBig'>;

/** What she runs low on, so that it is marked by itself. */
export type Short = Readonly<Record<'food' | 'water', boolean>>;

/** Does she run low on it? `share`: how full that bar is, 0..1. Between the two it stays as it was, or it would come and go with every drop. */
export const runsLow = (was: boolean, share: number): boolean => share < MAPS.smart.under || (was && share <= MAPS.smart.over);

/** Of the food and water she has found, what one of the maps is to show. `range`: how far the small map reaches just now, cm. */
export function foodShown(finds: readonly MapMark[], how: FoodShown, short: Short, her: WorldPoint, range: number): readonly MapMark[] {
  switch (how) {
    case 'off': return [];
    case 'smart': return short.food || short.water ? finds.filter(({ picture }) => short[picture as keyof Short]) : [];
    case 'nearby': return finds.filter(({ at }) => Math.hypot(at.wx - her.wx, at.wz - her.wz) <= range);
    case 'all': return finds;
  }
}

/** Is this sort wanted at all? Food and water are `foodShown`'s, and beacons and landmarks are always there. */
export function isWanted({ kind }: MapMark, wishes: MapWishes): boolean {
  switch (kind) {
    case 'quest': return wishes.mapQuests;
    case 'waypoint': return wishes.mapPins;
    case 'colony': case 'ally': return wishes.mapFriends;
    case 'home': case 'nest': return wishes.mapShelters;
    default: return true;
  }
}

/** Food and water she has come across since the game was opened. A seed head is on every seventh blade, so those are left out. */
export class Finds {
  private readonly all = new Map<string, Find>();

  /** `isKnown`: has she discovered that ground? */
  look(offers: Iterable<Offer>, isKnown: Known['ground']): void {
    for (const { name, food, at, inside } of offers) {
      if (inside || this.all.has(name) || !(food === 'dew' || food === 'nectar' || food === 'sap' || food === 'honeydew')) continue;
      const place = world(at.x, at.z);
      if (!isKnown(place)) continue;
      this.all.set(name, { at: place, height: at.y, what: food === 'dew' ? 'water' : 'food', name: NAMES[food] });
    }
    for (const name of this.all.keys()) {
      if (this.all.size <= FOUND) break;
      this.all.delete(name);
    }
  }

  /** `has`: is there anything left of it? */
  marks(has: (name: string) => boolean): MapMark[] {
    return [...this.all].filter(([name]) => has(name)).map(([id, { at, height, what, name }]) => ({ id, kind: 'resource', at, height, name, tint: TINTS[what], picture: what, within: null }));
  }
}

const NAMES = { dew: 'Dew', nectar: 'Nectar', sap: 'Tree sap', honeydew: 'Honeydew' } as const;

/** Another ant. */
export interface Neighbour {
  readonly id: string;
  readonly name: string;
  readonly at: WorldPoint;
  readonly height: number;
  /** A nestmate, or in her group (there are none yet). Left out: neither, and so she isn't on any map. */
  readonly friend?: 'nest' | 'group';
}

/** What stays where it is. */
export interface PlaceSources {
  readonly known: Known;
  /** Her own nest, by name, and which design the world's settings say. */
  readonly home: string | null;
  readonly design: number;
  readonly heightAt: (at: WorldPoint) => number;
  /** The beacons she knows the way to, by name. */
  readonly beacons: readonly string[];
}

/** What comes, goes and moves. */
export interface MovingSources {
  /** The nest she is in, or null. */
  readonly within: string | null;
  readonly aims: readonly Aim[];
  readonly neighbours: readonly Neighbour[];
  readonly waypoints: Pick<Waypoints, 'marks'>;
}

/** One for each mouth: that is where one goes in. The first has the nest's own name for its id. */
function mouthsOf(site: NestSite, home: boolean, { design, heightAt }: PlaceSources): MapMark[] {
  return planOf(site, design).mouths.map(({ at: { x, z } }, i) => {
    const at = world(site.at.wx + x, site.at.wz + z);
    return { id: i === 0 ? site.name : `${site.name} ${i}`, kind: home ? 'home' : 'nest', at, height: heightAt(at), name: home ? 'Home' : homeWords(site.name), tint: home ? GOLD : CREAM, picture: 'mouth', within: null };
  });
}

export function placeMarks(from: PlaceSources): MapMark[] {
  const { known, heightAt } = from, own = homeOf(from.home), out: MapMark[] = [];
  for (const site of NESTS) {
    if (site !== own && !known.ground(site.at)) continue;
    out.push(...mouthsOf(site, site === own, from));
    const { landmark } = site;
    if (landmark !== null && known.ground(landmark.at)) out.push({ id: landmark.name, kind: 'landmark', at: landmark.at, height: landmark.height, name: `Tall ${landmark.what}`, tint: TINTS.climb, picture: 'climb', within: null });
  }
  for (const name of from.beacons) {
    const beacon = beaconOf(name);
    if (beacon !== null) out.push({ id: name, kind: 'beacon', at: beacon.at, height: heightAt(beacon.at), name: beaconWords(name), tint: AMBER, picture: null, within: null });
  }
  return out;
}

export function movingMarks(from: MovingSources): MapMark[] {
  const { within } = from, out: MapMark[] = [];
  for (const { id, name, at, height, friend } of from.neighbours) if (friend !== undefined) out.push({ id, kind: friend === 'nest' ? 'colony' : 'ally', at, height, name, tint: friend === 'nest' ? MATE : FRIEND, picture: null, within });
  for (const { quest, sort, shape, what, at, height, of } of from.aims) {
    // Whom she fights is before her eyes. Only the hole it went into is a place.
    if (quest === 'prey' && shape !== 'mouth') continue;
    out.push({ id: `q:${quest} ${what}`, kind: 'quest', at, height, name: what, tint: TINTS[sort], picture: shape === 'mouth' ? 'mouth' : sort, within, ...(of === undefined ? {} : { of }) });
  }
  out.push(...from.waypoints.marks);
  return out;
}

/** Another number for another picture: nothing is drawn anew for the same marks. */
export function signature(marks: readonly MapMark[]): string {
  let out = '';
  for (const { id, at, tint, lost } of marks) out += `${id},${Math.round(at.wx * 4)},${Math.round(at.wz * 4)},${tint}${lost === true ? '?' : ''};`;
  return out;
}
