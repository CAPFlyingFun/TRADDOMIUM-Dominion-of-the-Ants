/**
 * HER WAYPOINTS: places she has marked on the map, kept on the character's own shelf. They stand on the maps, and the one she is on the way
 * to on the compass as well, with the same pin (Joshua, 2026-12-28). Setting one moves nobody.
 *
 * One that was set on something there already is, her nest or a beacon, has the picture of that in its head and stands in its place.
 *
 * ONE KIND OF MARK FOR EVERYTHING (Joshua, 2026-12-29: “use one that automatically locks to it regardless”). Set on somebody who goes about it is wherever that one is, in all three directions (`follow`); set on a place, or on a thing
 * that lies there, it stays there, and goes along when that thing is carried away. When this phone doesn't know where that one is, the mark stays where it was seen last and says so, and takes hold again as soon as it is seen again. Who
 * knows that is `scene/Whereabouts.ts`. Dead, or gone for good, it takes its mark with it.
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
import { sortOf, type NameSort } from '../life/names';
import { MAPS } from '../settings';
import type { MapMark } from './contract';

const KEPT_AS = 'waypoints';
/** None of hers is called that. */
export const SOUGHT = 'w:0';
/** Violet: no quest, no food and no water has that colour. */
export const WAYPOINT_TINT = '#71d5e5';

export interface Waypoint {
  /** `w:3` */
  readonly id: string;
  readonly name: string;
  readonly at: WorldPoint;
  /** cm over the sea. */
  readonly height: number;
  /** What it was set on, by its name in the world, or the mark there, by id, and what that shows. Null: it was set on the bare ground. */
  readonly on: string | null;
  readonly picture: Painted | null;
  /** Of a wild animal: which one of those who ever sat in its seat (`wild/`). Whoever comes after it is another one. */
  readonly one?: number;
  /** It is where that one was seen last, and nobody here knows where it is by now. */
  readonly lost?: true;
}

/** Where what a mark is on is by now. `still`: where it was. `unseen`: nobody here knows. `dead`, `gone`: it won't be there again. */
export type Whereabouts = { readonly at: WorldPoint; readonly height: number } | 'still' | 'unseen' | 'dead' | 'gone';
const GOES: ReadonlySet<NameSort | null> = new Set<NameSort>(['insect', 'own', 'mate', 'guard', 'player', 'ally', 'thing', 'piece']);
/** Can what goes by this name be somewhere else in a moment? */
export const goesAbout = (on: string | null | undefined): on is string => on != null && GOES.has(sortOf(on));
/** Less than this is no news, cm. And where it is by now is written down this often, s, for the next time the game is opened. */
const STIRS = 0.05, WRITTEN = 5;
/** What is said of one that nobody knows where it is. */
export const LAST_SEEN = 'last seen here';

/** What a mark shows. A beacon is drawn by itself on the map. */
const pictureOf = ({ kind, picture }: Pick<MapMark, 'kind' | 'picture'>): Painted | null => (kind === 'beacon' ? 'beacon' : picture);
/** Nearer than this, cm, a waypoint of an older version was set on it. */
const ON = 1;
const LASTING: readonly MapMark['kind'][] = ['home', 'nest', 'beacon', 'landmark'];

/** One as the compass is told of it. */
export const aimOf = ({ id, name, at, height, picture, lost }: Waypoint): Aim => ({ quest: id, sort: 'place', what: lost === true ? `${name}, ${LAST_SEEN}` : name, at, height, round: 0, shape: 'go', foot: null, pin: { picture } });

const isPlace = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= ISLAND_SPAN / 2;

/** What was kept may be rubbish, or somebody else's. */
export function readWaypoints(raw: unknown): { readonly all: readonly Waypoint[]; readonly active: string | null } {
  const { all, active } = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>, out: Waypoint[] = [];
  for (const one of Array.isArray(all) ? (all as unknown[]) : []) {
    const { id, name, wx, wz, height, on, picture, one: which } = (typeof one === 'object' && one !== null ? one : {}) as Record<string, unknown>;
    if (typeof id !== 'string' || !/^w:\d{1,6}$/.test(id) || out.some((w) => w.id === id) || !isPlace(wx) || !isPlace(wz) || out.length === MAPS.waypoints) continue;
    out.push({ id, name: typeof name === 'string' && name.trim() !== '' ? name.slice(0, 40) : 'Waypoint', at: world(wx, wz), height: isPlace(height) ? height : 0, on: typeof on === 'string' ? on.slice(0, 40) : null, picture: typeof picture === 'string' && Object.hasOwn(PAINTED, picture) ? picture as Painted : null, ...(Number.isSafeInteger(which) && (which as number) >= 0 ? { one: which as number } : {}) });
  }
  return { all: out, active: out.find((w) => w.id === active)?.id ?? null };
}

export class Waypoints {
  /** Counts up with every change, and this one whenever one of them has moved along with what it is on. */
  version = 0;
  moves = 0;
  private unwritten = 0;
  private list: readonly Waypoint[];
  /** One that is on nobody's shelf: where her own ant is, while the player is somebody else (`locate`). */
  private sought: Waypoint | null = null;
  private both: readonly Waypoint[] | null = null;
  private chosen: string | null;

  constructor(private readonly shelf: Shelf = looseShelf()) {
    const { all, active } = readWaypoints(shelf.read(KEPT_AS));
    this.list = all;
    this.chosen = active;
  }

  /** In the order they were set. */
  get all(): readonly Waypoint[] {
    return this.sought === null ? this.list : (this.both ??= [...this.list, this.sought]);
  }

  /** Is there one on somebody she has lost sight of? */
  get isSeeking(): boolean {
    return this.sought !== null;
  }

  /** One more, for as long as somebody wants to know where that one is: it is kept nowhere, and comes before the one she is on the way to. Null: nobody does any more. */
  locate(who: { readonly name: string; readonly on: string; readonly at: WorldPoint; readonly height: number; readonly picture: Painted | null } | null): void {
    const was = this.sought;
    if (who === null ? was === null : was !== null && was.on === who.on && Math.hypot(was.at.wx - who.at.wx, was.height - who.height, was.at.wz - who.at.wz) < STIRS) return;
    this.sought = who === null ? null : { ...who, id: SOUGHT, at: world(who.at.wx, who.at.wz) };
    this.both = null;
    if (was === null || who === null) this.version += 1;
    else this.moves += 1;
  }

  /** Where she has said she is going: the last one she set or chose. */
  get active(): Waypoint | null {
    return this.sought ?? this.list.find((w) => w.id === this.chosen) ?? null;
  }

  get full(): boolean {
    return this.list.length >= MAPS.waypoints;
  }

  /** What is on something and has no picture yet gets one: those of before v3.0.99, and somebody whom nobody here knew yet. */
  paint(picture: (on: string) => Painted | null): void {
    if (this.list.every((w) => w.on === null || w.picture !== null)) return;
    const next = this.list.map((w) => (w.on === null || w.picture !== null ? w : { ...w, picture: picture(w.on) }));
    if (next.some((w, i) => w.picture !== this.list[i].picture)) this.change(next, this.chosen);
  }

  /** One of this name right there that is on nothing: what lies dead has no name of its own to be found by. */
  at(name: string, { wx, wz }: WorldPoint): Waypoint | null {
    return this.list.find((w) => w.on === null && w.name === name && Math.hypot(w.at.wx - wx, w.at.wz - wz) < ON) ?? null;
  }

  /** The one that is on this, if there is one. */
  onto(name: string): Waypoint | null {
    return this.list.find((w) => w.on === name) ?? null;
  }

  /** Null: there is room for no more, or that is no place. `mark`: what it is set on. `one`: which one of a wild animal's seat. */
  add(at: WorldPoint, height: number, name = '', mark: (Pick<MapMark, 'kind' | 'picture'> & { readonly id: string | null }) | null = null, one?: number): Waypoint | null {
    if (this.full || !isPlace(at.wx) || !isPlace(at.wz)) return null;
    // The lowest number that is free, so that the names stay short.
    let n = 1;
    while (this.list.some((w) => w.id === `w:${n}`)) n += 1;
    const made = { id: `w:${n}`, name: name === '' ? `Waypoint ${n}` : name, at: world(at.wx, at.wz), height: Number.isFinite(height) ? height : 0, on: mark?.id ?? null, picture: mark === null ? null : pictureOf(mark), ...(one === undefined ? {} : { one }) };
    this.change([...this.list, made], made.id);
    return made;
  }

  choose(id: string | null): void {
    if (id !== this.chosen && (id === null || this.list.some((w) => w.id === id))) this.change(this.list, id);
  }

  remove(id: string): void {
    if (id === SOUGHT) this.locate(null);
    if (this.list.some((w) => w.id === id)) this.change(this.list.filter((w) => w.id !== id), this.chosen === id ? null : this.chosen);
  }

  /** She is there: it stays on the map, and nobody is on the way to it any more. For the autopilot. */
  reach(id: string): void {
    if (this.chosen === id) this.choose(null);
  }

  /**
   * Once a frame: every one of them goes where what it is on is by now. Whoever is dead or gone for good takes its mark along, and is returned, for one line about it.
   * That is no change of what she has marked: the maps gather their marks anew as often as for anybody who goes about.
   */
  follow(where: (on: string, one: number | undefined) => Whereabouts, dt: number): readonly { readonly name: string; readonly how: 'dead' | 'gone' }[] {
    const over: { name: string; how: 'dead' | 'gone' }[] = [], ended = new Set<string>();
    let moved = false;
    const list = this.list.map((w): Waypoint => {
      if (!goesAbout(w.on)) return w;
      const now = where(w.on, w.one);
      if (now === 'dead' || now === 'gone') {
        over.push({ name: w.name, how: now });
        ended.add(w.id);
        return w;
      }
      const lost = now === 'unseen', { at, height } = now === 'unseen' || now === 'still' ? w : now;
      if (lost === (w.lost === true) && Math.hypot(at.wx - w.at.wx, height - w.height, at.wz - w.at.wz) < STIRS) return w;
      moved = true;
      const { lost: _, ...rest } = w;
      return { ...rest, at: world(at.wx, at.wz), height, ...(lost ? { lost } : {}) };
    });
    if (moved) {
      this.both = null;
      this.list = list;
      this.moves += 1;
    }
    this.unwritten = moved || this.unwritten > 0 ? this.unwritten + dt : 0;
    if (ended.size > 0) this.change(this.list.filter((w) => !ended.has(w.id)), this.chosen !== null && ended.has(this.chosen) ? null : this.chosen);
    else if (this.unwritten > WRITTEN) this.write();
    return over;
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
    return this.all.map(({ id, name, at, height, on, picture, lost }) => ({ id, kind: 'waypoint', at, height, name, tint: WAYPOINT_TINT, picture, within: null, on, ...(lost === true ? { lost } : {}) }));
  }

  private change(list: readonly Waypoint[], active: string | null): void {
    this.list = list;
    this.both = null;
    this.chosen = active;
    this.version += 1;
    this.write();
  }

  private write(): void {
    this.unwritten = 0;
    this.shelf.write(KEPT_AS, { active: this.chosen, all: this.list.map(({ id, name, at, height, on, picture, one }) => ({ id, name, wx: at.wx, wz: at.wz, height, on, picture, ...(one === undefined ? {} : { one }) })) });
  }
}
