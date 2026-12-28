/**
 * HER WAYPOINTS: places she has marked on the map, kept on the character's own shelf. They stand on the maps, and the one she is on the way
 * to on the compass as well, with the same pin (Joshua, 2026-12-28). Setting one moves nobody.
 *
 * One that was set on something there already is, her nest or a beacon, has the picture of that in its head and stands in its place.
 *
 * WHERE THE AUTOPILOT WILL BE CONNECTED (Joshua's point 7, not there yet): `active` is the one place she has said she is going
 * to, or null. An autopilot reads it, steers her there through `ControlFrame` as a locked thumb does (`controls/course.ts`), so that
 * the host checks every step of it as it does her own, and calls `reach` when she is there. It must start only from a second,
 * deliberate press on the map's card (`MapScreen.ts`), never from setting a waypoint.
 */
import { ISLAND_SPAN, world, type WorldPoint } from '../../engine/world/coords';
import { looseShelf, type Shelf } from '../app/shelf';
import type { Painted } from '../controls/painted';
import { PAINTED } from '../controls/painted';
import type { Aim } from '../guide/aims';
import { MAPS } from '../settings';
import type { MapMark } from './contract';

const KEPT_AS = 'waypoints';
/** Violet: no quest, no food and no water has that colour. */
export const WAYPOINT_TINT = '#d9a4ff';

export interface Waypoint {
  /** `w:3` */
  readonly id: string;
  readonly name: string;
  readonly at: WorldPoint;
  /** cm over the sea. */
  readonly height: number;
  /** The mark it was set on, by id, and what that shows. Null: it was set on the bare ground. */
  readonly on: string | null;
  readonly picture: Painted | null;
}

/** What a mark shows. A beacon is drawn by itself on the map. */
const pictureOf = ({ kind, picture }: MapMark): Painted | null => (kind === 'beacon' ? 'beacon' : picture);
/** Nearer than this, cm, a waypoint of an older version was set on it. */
const ON = 1;
const LASTING: readonly MapMark['kind'][] = ['home', 'nest', 'beacon', 'landmark'];

/** One as the compass is told of it. */
export const aimOf = ({ id, name, at, height, picture }: Waypoint): Aim => ({ quest: id, sort: 'place', what: name, at, height, round: 0, shape: 'go', foot: null, pin: { picture } });

const isPlace = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= ISLAND_SPAN / 2;

/** What was kept may be rubbish, or somebody else's. */
export function readWaypoints(raw: unknown): { readonly all: readonly Waypoint[]; readonly active: string | null } {
  const { all, active } = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>, out: Waypoint[] = [];
  for (const one of Array.isArray(all) ? (all as unknown[]) : []) {
    const { id, name, wx, wz, height, on, picture } = (typeof one === 'object' && one !== null ? one : {}) as Record<string, unknown>;
    if (typeof id !== 'string' || !/^w:\d{1,6}$/.test(id) || out.some((w) => w.id === id) || !isPlace(wx) || !isPlace(wz) || out.length === MAPS.waypoints) continue;
    out.push({ id, name: typeof name === 'string' && name.trim() !== '' ? name.slice(0, 40) : 'Waypoint', at: world(wx, wz), height: isPlace(height) ? height : 0, on: typeof on === 'string' ? on.slice(0, 40) : null, picture: typeof picture === 'string' && Object.hasOwn(PAINTED, picture) ? picture as Painted : null });
  }
  return { all: out, active: out.find((w) => w.id === active)?.id ?? null };
}

export class Waypoints {
  /** Counts up with every change. */
  version = 0;
  private list: readonly Waypoint[];
  private chosen: string | null;

  constructor(private readonly shelf: Shelf = looseShelf()) {
    const { all, active } = readWaypoints(shelf.read(KEPT_AS));
    this.list = all;
    this.chosen = active;
  }

  /** In the order they were set. */
  get all(): readonly Waypoint[] {
    return this.list;
  }

  /** Where she has said she is going: the last one she set or chose. */
  get active(): Waypoint | null {
    return this.list.find((w) => w.id === this.chosen) ?? null;
  }

  get full(): boolean {
    return this.list.length >= MAPS.waypoints;
  }

  /** Null: there is room for no more, or that is no place. */
  add(at: WorldPoint, height: number, name = '', mark: MapMark | null = null): Waypoint | null {
    if (this.full || !isPlace(at.wx) || !isPlace(at.wz)) return null;
    // The lowest number that is free, so that the names stay short.
    let n = 1;
    while (this.list.some((w) => w.id === `w:${n}`)) n += 1;
    const made = { id: `w:${n}`, name: name === '' ? `Waypoint ${n}` : name, at: world(at.wx, at.wz), height: Number.isFinite(height) ? height : 0, on: mark?.id ?? null, picture: mark === null ? null : pictureOf(mark) };
    this.change([...this.list, made], made.id);
    return made;
  }

  choose(id: string | null): void {
    if (id !== this.chosen && (id === null || this.list.some((w) => w.id === id))) this.change(this.list, id);
  }

  remove(id: string): void {
    if (this.list.some((w) => w.id === id)) this.change(this.list.filter((w) => w.id !== id), this.chosen === id ? null : this.chosen);
  }

  /** She is there: it stays on the map, and nobody is on the way to it any more. For the autopilot. */
  reach(id: string): void {
    if (this.chosen === id) this.choose(null);
  }

  /** Before v3.0.69 nobody noted what one was set on. These are the marks that stay where they are. */
  recall(places: readonly MapMark[]): void {
    const next = this.list.map((w) => {
      if (w.on !== null || w.picture !== null) return w;
      const mark = places.find(({ kind, at }) => LASTING.includes(kind) && Math.hypot(at.wx - w.at.wx, at.wz - w.at.wz) < ON);
      return mark === undefined ? w : { ...w, on: mark.id, picture: pictureOf(mark) };
    });
    if (next.some((w, i) => w !== this.list[i])) this.change(next, this.chosen);
  }

  get marks(): readonly MapMark[] {
    return this.list.map(({ id, name, at, height, on, picture }) => ({ id, kind: 'waypoint', at, height, name, tint: WAYPOINT_TINT, picture, within: null, on }));
  }

  private change(list: readonly Waypoint[], active: string | null): void {
    this.list = list;
    this.chosen = active;
    this.version += 1;
    this.shelf.write(KEPT_AS, { active, all: list.map(({ id, name, at, height, on, picture }) => ({ id, name, wx: at.wx, wz: at.wz, height, on, picture })) });
  }
}
