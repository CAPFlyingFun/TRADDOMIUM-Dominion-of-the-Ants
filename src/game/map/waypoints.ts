/**
 * HER WAYPOINTS: places she has marked on the map, kept on the character's own shelf. They stand on the maps and nowhere else,
 * and setting one moves nobody.
 *
 * WHERE THE AUTOPILOT WILL BE CONNECTED (Joshua's point 7, not there yet): `active` is the one place she has said she is going
 * to, or null. An autopilot reads it, steers her there through `ControlFrame` as a locked thumb does (`controls/course.ts`), so that
 * the host checks every step of it as it does her own, and calls `reach` when she is there. It must start only from a second,
 * deliberate press on the map's card (`MapScreen.ts`), never from setting a waypoint.
 */
import { ISLAND_SPAN, world, type WorldPoint } from '../../engine/world/coords';
import { looseShelf, type Shelf } from '../app/shelf';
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
}

const isPlace = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= ISLAND_SPAN / 2;

/** What was kept may be rubbish, or somebody else's. */
export function readWaypoints(raw: unknown): { readonly all: readonly Waypoint[]; readonly active: string | null } {
  const { all, active } = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>, out: Waypoint[] = [];
  for (const one of Array.isArray(all) ? (all as unknown[]) : []) {
    const { id, name, wx, wz, height } = (typeof one === 'object' && one !== null ? one : {}) as Record<string, unknown>;
    if (typeof id !== 'string' || !/^w:\d{1,6}$/.test(id) || out.some((w) => w.id === id) || !isPlace(wx) || !isPlace(wz) || out.length === MAPS.waypoints) continue;
    out.push({ id, name: typeof name === 'string' && name.trim() !== '' ? name.slice(0, 40) : 'Waypoint', at: world(wx, wz), height: isPlace(height) ? height : 0 });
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
  add(at: WorldPoint, height: number, name = ''): Waypoint | null {
    if (this.full || !isPlace(at.wx) || !isPlace(at.wz)) return null;
    // The lowest number that is free, so that the names stay short.
    let n = 1;
    while (this.list.some((w) => w.id === `w:${n}`)) n += 1;
    const made = { id: `w:${n}`, name: name === '' ? `Waypoint ${n}` : name, at: world(at.wx, at.wz), height: Number.isFinite(height) ? height : 0 };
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

  get marks(): readonly MapMark[] {
    return this.list.map(({ id, name, at, height }) => ({ id, kind: 'waypoint', at, height, name, tint: WAYPOINT_TINT, picture: null, within: null }));
  }

  private change(list: readonly Waypoint[], active: string | null): void {
    this.list = list;
    this.chosen = active;
    this.version += 1;
    this.shelf.write(KEPT_AS, { active, all: list.map(({ id, name, at, height }) => ({ id, name, wx: at.wx, wz: at.wz, height })) });
  }
}
