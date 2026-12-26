/**
 * WHAT IS MARKED ON THE MAPS: her home and the nests and beacons she knows, where her quests lead, food and water she has
 * found, her waypoints, and other ants, as far as she can know of them.
 *
 * NEVER WHO IS HIDING. Wild insects aren't on any map. Another player is on it only as long as she could see her too: no farther
 * off than ants are drawn, and only on the same side of the ground. Who lies in wait outside a mouth she has to find out herself.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { Offer } from '../forage/offers';
import { TINTS, type Aim } from '../guide/aims';
import { NESTS, type NestSite } from '../nest/catalog';
import { homeOf, planOf } from '../nest/site';
import { beaconOf } from '../travel/beacons';
import { beaconWords, homeWords } from '../ui/placeNames';
import type { Known, MapMark } from './contract';
import type { Waypoints } from './waypoints';

const GOLD = '#f6ae45', CREAM = '#e6d3ae', AMBER = '#ffbf5a', MATE = '#a6e07a', PLAYER = '#8fd0f0';
/** The most food and water that is remembered: what she found first is forgotten first. */
const FOUND = 300;

interface Find {
  readonly at: WorldPoint;
  readonly height: number;
  readonly what: 'water' | 'food';
  readonly name: string;
}

/** Food and water she has come across since the game was opened. A seed head is on every seventh blade, so those are left out. */
export class Finds {
  private readonly all = new Map<string, Find>();

  look(offers: Iterable<Offer>): void {
    for (const { name, food, at, inside } of offers) {
      if (inside || this.all.has(name) || !(food === 'dew' || food === 'nectar' || food === 'sap' || food === 'honeydew')) continue;
      this.all.set(name, { at: world(at.x, at.z), height: at.y, what: food === 'dew' ? 'water' : 'food', name: NAMES[food] });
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

/** Another ant near her. `mate`: of her own household. */
export interface Neighbour {
  readonly id: string;
  readonly name: string;
  readonly at: WorldPoint;
  readonly height: number;
  readonly mate: boolean;
  /** She could see her: near enough, and with no ground between them. */
  readonly seen: boolean;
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
  readonly finds: readonly MapMark[];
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
  const { within } = from, out: MapMark[] = [...from.finds];
  for (const { id, name, at, height, mate, seen } of from.neighbours) if (mate || seen) out.push({ id, kind: mate ? 'colony' : 'ally', at, height, name, tint: mate ? MATE : PLAYER, picture: null, within });
  for (const { quest, sort, shape, what, at, height } of from.aims) {
    // Whom she fights is before her eyes. Only the hole it went into is a place.
    if (sort === 'prey' && shape !== 'mouth') continue;
    out.push({ id: `q:${quest} ${what}`, kind: 'quest', at, height, name: what, tint: TINTS[sort], picture: shape === 'mouth' ? 'mouth' : sort, within });
  }
  out.push(...from.waypoints.marks);
  return out;
}

/** Another number for another picture: nothing is drawn anew for the same marks. */
export function signature(marks: readonly MapMark[]): string {
  let out = '';
  for (const { id, at, tint } of marks) out += `${id},${Math.round(at.wx * 4)},${Math.round(at.wz * 4)},${tint};`;
  return out;
}
