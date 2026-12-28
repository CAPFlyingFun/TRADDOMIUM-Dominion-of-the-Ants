/**
 * WHO SHE CAN BE: her worlds, the characters in each, and which one she was last. The menu shows it and the game goes by it.
 *
 * A CHARACTER IS A PERSON IN A SAVE, known by her player id, and all that is true of her (level, growth, home, health) is in
 * there and nowhere else (`Host.save`). What is written here is only what a save doesn't know: the names of worlds, somebody
 * who has been made and hasn't hatched yet, what species each is of, and the characters she has in rooms, whose lives are kept
 * by the server.
 *
 * WHO WAS HERE BEFORE there was any of this (up to v3.0.50) had one ant in one world and wrote her name and kind on the start
 * screen. That world is the first one, and that ant is its first character. Nothing is moved or rewritten, so an older
 * version of the game would still find all of it.
 *
 * BEFORE THERE WERE SPECIES (up to v3.0.71) each had a colour, by character. Whoever has no species written down is of the one her colour has become
 * (`speciesOfColour`), and nothing else about her changes. Those colours are left as they are and go on being written for
 * new characters, so that an older version of the game shows them as they were.
 */
import { isAntKindId, type AntKindId } from '../ants/kinds';
import { isLook, type LookId } from '../ants/looks';
import { isSpeciesId, SPECIES, speciesOfColour, type SpeciesId } from '../ants/species';
import { FIRST_HOME, siteOf } from '../nest/catalog';
import type { Life } from '../life/life';
import type { RoomSave } from '../net/Host';
import { limitsOf, MOST_ROOMS, MOST_WORLDS, NAME_LONG } from './limits';
import { FIRST_WORLD, forgetGame, forgetPerson, peekGame } from './savedGame';
import { forgetWorldSettings } from './savedWorld';
import { clearShelf, phoneShelf, shelfOf } from './shelf';

const KEY = 'dominion.roster', PLAYER_KEY = 'dominion.player', START_KEY = 'dominion.menu';
const FORMAT = 1;
/** Where she plays: one of her own worlds, or a room. */
export type Place = { readonly mode: 'solo'; readonly world: string } | { readonly mode: 'room'; readonly room: string };

export interface OwnWorld {
  readonly id: string;
  readonly name: string;
}

export interface Character {
  /** Her player id: what the host knows her by. */
  readonly id: string;
  readonly name: string;
  /** Her caste. */
  readonly kind: AntKindId;
  readonly speciesId: SpeciesId;
  /** What she wears. For now always the colours of her species. */
  readonly look: LookId;
  /** The nest she lives in, or will come out in. */
  readonly nest: string;
  /** All that is true of her, or null: she hasn't hatched yet, or a server keeps it. */
  readonly life: Life | null;
  /** When she was played last, ms, or 0. */
  readonly seenAt: number;
  readonly favourite: boolean;
}

/** Somebody no save knows of. */
interface Made {
  readonly id: string;
  readonly name: string;
  readonly kind: AntKindId;
  readonly nest: string;
}

interface Kept {
  readonly name: string;
  readonly worlds: readonly OwnWorld[];
  /** By place (`placeKey`). */
  readonly made: Readonly<Record<string, readonly Made[]>>;
  /** By place and character (`herKey`): the same id can be one ant in a world and another in a room. */
  readonly species: Readonly<Record<string, SpeciesId>>;
  /** By character, from before there were species. */
  readonly looks: Readonly<Record<string, LookId>>;
  readonly rooms: readonly string[];
  /** By character. */
  readonly favourites: readonly string[];
  readonly last: { readonly place: Place; readonly id: string } | null;
}

/** How many characters she may have there. */
export const mostIn = (place: Place): number => limitsOf(place.mode === 'solo' ? 'own' : 'room').characters;
export const placeKey = (place: Place): string => (place.mode === 'solo' ? place.world : `room:${place.room}`);
const herKey = (place: Place, id: string): string => `${placeKey(place)}/${id}`;
export const samePlace = (a: Place, b: Place): boolean => placeKey(a) === placeKey(b);
/** The shelf on this phone that is hers there. */
export const shelfName = (place: Place, id: string): string => (place.mode === 'solo' ? id : `${id}@${place.room}`);

const text = (v: unknown, long = NAME_LONG): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim().slice(0, long) : null);
const isPlayer = (v: unknown): v is string => typeof v === 'string' && /^p-[a-z0-9]{4,20}$/.test(v);
const isRoom = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{1,22}[a-z0-9]$/.test(v);
const freshId = (): string => `p-${crypto.getRandomValues(new Uint32Array(2)).reduce((s, n) => s + n.toString(36).padStart(3, '0'), '')}`;

function stored(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as unknown;
  } catch {
    // Storage can be off or holding rubbish.
    return null;
  }
}

const readMade = (v: unknown): Made | null => {
  const { id, name, kind, nest } = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
  return isPlayer(id) && isAntKindId(kind) ? { id, name: text(name) ?? 'Ant', kind, nest: siteOf(String(nest))?.name ?? FIRST_HOME } : null;
};

const readPlace = (v: unknown): Place | null => {
  const { mode, world, room } = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
  return mode === 'solo' && typeof world === 'string' ? { mode, world } : mode === 'room' && isRoom(room) ? { mode, room } : null;
};

export class Roster {
  private kept: Kept;
  /** The ant there was before there were several: whatever the phone knew of the one ant on it is about her. */
  private readonly eldest: string;

  constructor() {
    this.eldest = this.eldestId();
    this.kept = this.read();
  }

  // ---- What there is ------------------------------------------------------------------

  /** What the player calls herself: the name a new character starts with. */
  get name(): string {
    return this.kept.name;
  }

  set name(name: string) {
    this.write({ name: text(name) ?? 'Ant' });
  }

  get worlds(): readonly OwnWorld[] {
    return this.kept.worlds;
  }

  get rooms(): readonly string[] {
    return this.kept.rooms;
  }

  /** Who there is in that place, whoever was played last first. */
  charactersIn(place: Place): readonly Character[] {
    const made = this.kept.made[placeKey(place)] ?? [], born = place.mode === 'solo' ? peekGame(place.world)?.people ?? [] : [];
    const out = born.filter((p) => isPlayer(p.player)).map((p): Character => ({
      id: p.player, name: made.find((m) => m.id === p.player)?.name ?? p.name, kind: p.ant, ...this.natureOf(place, p.player), nest: p.life?.home ?? FIRST_HOME, life: this.lifeOf(place, p), seenAt: p.seenAt, favourite: this.isFavourite(p.player),
    })).sort((a, b) => b.seenAt - a.seenAt);
    return [...made.filter((m) => !out.some((c) => c.id === m.id)).map((m): Character => ({ ...m, ...this.natureOf(place, m.id), life: null, seenAt: 0, favourite: this.isFavourite(m.id) })), ...out];
  }

  characterIn(place: Place, id: string): Character | null {
    return this.charactersIn(place).find((c) => c.id === id) ?? null;
  }

  private speciesOf(place: Place, id: string): SpeciesId {
    return this.kept.species[herKey(place, id)] ?? speciesOfColour(this.kept.looks[id]);
  }

  private natureOf(place: Place, id: string): Pick<Character, 'speciesId' | 'look'> {
    const speciesId = this.speciesOf(place, id);
    return { speciesId, look: SPECIES[speciesId].look };
  }

  /** Her life as a save has it, whichever version of the game wrote that. */
  private lifeOf(place: Place, { player, ant, life }: RoomSave['people'][number]): Life | null {
    return life === undefined || life === null ? null : { ...life, caste: ant, speciesId: this.speciesOf(place, player) };
  }

  private isFavourite(id: string): boolean {
    return this.kept.favourites.includes(id);
  }

  favour(id: string, on: boolean): void {
    const others = this.kept.favourites.filter((f) => f !== id);
    this.write({ favourites: on ? [...others, id] : others });
  }

  /** Whom Continue goes on with, or null: there is nobody. */
  get last(): { readonly place: Place; readonly character: Character } | null {
    const { last } = this.kept, character = last === null ? null : this.characterIn(last.place, last.id);
    if (last !== null && character !== null) return { place: last.place, character };
    // She was let go of, or nothing was ever written down: whoever was here last in any of her own worlds.
    let best: { place: Place; character: Character } | null = null;
    for (const { id } of this.worlds) {
      const place: Place = { mode: 'solo', world: id };
      for (const character of this.charactersIn(place)) if (best === null || character.seenAt > best.character.seenAt) best = { place, character };
    }
    return best;
  }

  worldName(place: Place): string {
    return place.mode === 'room' ? place.room : this.worlds.find((w) => w.id === place.world)?.name ?? 'Kauaʻi';
  }

  // ---- What changes ---------------------------------------------------------------------

  /** Null: there is no room for another. */
  addWorld(name: string): OwnWorld | null {
    if (this.worlds.length >= MOST_WORLDS) return null;
    const world = { id: freshId().slice(2), name: text(name) ?? 'New colony' };
    this.write({ worlds: [...this.worlds, world] });
    return world;
  }

  nameWorld(id: string, name: string): void {
    this.write({ worlds: this.worlds.map((w) => (w.id === id ? { ...w, name: text(name) ?? w.name } : w)) });
  }

  /** With everybody in it, for good. */
  forgetWorld(id: string): void {
    const place: Place = { mode: 'solo', world: id };
    for (const c of this.charactersIn(place)) this.forgetHer(place, c.id);
    forgetGame(id);
    forgetWorldSettings(id);
    const { [id]: _gone, ...made } = this.kept.made, worlds = this.worlds.filter((w) => w.id !== id);
    // There is always one to begin in.
    this.write({ made, worlds: worlds.length > 0 ? worlds : [{ id: FIRST_WORLD, name: 'Kauaʻi' }] });
  }

  /** Somebody new, who hatches when she is first played. Null: there is no room for another. */
  add(place: Place, { name, kind, speciesId, nest }: { readonly name: string; readonly kind: AntKindId; readonly speciesId: SpeciesId; readonly nest: string }): Character | null {
    const there = this.charactersIn(place);
    if (there.length >= mostIn(place)) return null;
    // The first in a room is whoever this phone always was there: the server may know her already.
    const id = place.mode === 'room' && there.length === 0 && !this.isTaken(this.eldest, place) ? this.eldest : freshId(), key = placeKey(place);
    const made: Made = { id, name: text(name) ?? 'Ant', kind, nest: siteOf(nest)?.name ?? FIRST_HOME };
    const { look } = SPECIES[speciesId];
    this.write({
      made: { ...this.kept.made, [key]: [...(this.kept.made[key] ?? []), made] }, species: { ...this.kept.species, [herKey(place, id)]: speciesId },
      // The eldest may be in several places, and in each an ant of her own: what one of them wears mustn't make something else of another.
      looks: id === this.eldest ? this.kept.looks : { ...this.kept.looks, [id]: look },
    });
    return { ...made, speciesId, look, life: null, seenAt: 0, favourite: false };
  }

  /** Another name. A save hears of it when she is next played (`Host.onHello`). What she is, she is for life. */
  change(place: Place, id: string, { name }: { readonly name: string }): void {
    const key = placeKey(place), her = this.characterIn(place, id);
    if (her === null) return;
    const made: Made = { id, name: text(name) ?? her.name, kind: her.kind, nest: her.nest }, others = (this.kept.made[key] ?? []).filter((m) => m.id !== id);
    this.write({ made: { ...this.kept.made, [key]: [...others, made] } });
  }

  /** The name she goes by when she is played now. */
  nameOf(place: Place, id: string): string | null {
    return this.kept.made[placeKey(place)]?.find((m) => m.id === id)?.name ?? this.characterIn(place, id)?.name ?? null;
  }

  /** One of them, for good. The world and the others stay. */
  forget(place: Place, id: string): void {
    this.forgetHer(place, id);
    if (place.mode === 'solo') forgetPerson(id, place.world);
  }

  private forgetHer(place: Place, id: string): void {
    const key = placeKey(place), { [id]: _look, ...looks } = this.kept.looks, { [herKey(place, id)]: _species, ...species } = this.kept.species;
    clearShelf(shelfName(place, id));
    this.write({
      made: { ...this.kept.made, [key]: (this.kept.made[key] ?? []).filter((m) => m.id !== id) }, species, looks: id === this.eldest ? this.kept.looks : looks, favourites: this.kept.favourites.filter((f) => f !== id),
      last: this.kept.last?.id === id && samePlace(this.kept.last.place, place) ? null : this.kept.last,
    });
  }

  /** She is played now. */
  play(place: Place, id: string): void {
    const rooms = place.mode === 'room' ? [place.room, ...this.kept.rooms.filter((r) => r !== place.room)].slice(0, MOST_ROOMS) : this.kept.rooms;
    this.write({ last: { place, id }, rooms });
    // What the tutorial had taught, and which quests were tracked, was the phone's while there was one ant on it.
    if (id !== this.eldest) return;
    const hers = shelfOf(shelfName(place, id));
    for (const what of ['lessons', 'quests']) {
      const was = phoneShelf.read(what);
      if (hers.read(what) === null && was !== null) hers.write(what, was);
    }
  }

  // ---- Keeping ----------------------------------------------------------------------------

  private isTaken(id: string, place: Place): boolean {
    return this.charactersIn(place).some((c) => c.id === id);
  }

  /** The same on every visit from this phone. */
  private eldestId(): string {
    try {
      const kept = localStorage.getItem(PLAYER_KEY);
      if (isPlayer(kept)) return kept;
      const made = freshId();
      localStorage.setItem(PLAYER_KEY, made);
      return made;
    } catch {
      return freshId();
    }
  }

  private read(): Kept {
    const { format, name, worlds, made, species, looks, rooms, favourites, last } = (stored(KEY) ?? {}) as Record<string, unknown>;
    if (format !== FORMAT) return this.before();
    const own = (Array.isArray(worlds) ? worlds : []).flatMap((w: Record<string, unknown>): OwnWorld[] => (typeof w?.id === 'string' && /^[a-z0-9]{1,24}$/.test(w.id) ? [{ id: w.id, name: text(w.name) ?? 'Kauaʻi' }] : []));
    // A world whose name got lost is still a world.
    const lost = !own.some((w) => w.id === FIRST_WORLD) && peekGame() !== null;
    const place = readPlace((last as Record<string, unknown> | null)?.place), id = (last as Record<string, unknown> | null)?.id;
    return {
      name: text(name) ?? 'Ant',
      worlds: own.length === 0 || lost ? [{ id: FIRST_WORLD, name: 'Kauaʻi' }, ...own] : own,
      made: Object.fromEntries(Object.entries((made ?? {}) as Record<string, unknown>).map(([key, list]) => [key, (Array.isArray(list) ? list : []).flatMap((m) => readMade(m) ?? [])])),
      species: Object.fromEntries(Object.entries((species ?? {}) as Record<string, unknown>).filter((e): e is [string, SpeciesId] => isSpeciesId(e[1]))),
      looks: Object.fromEntries(Object.entries((looks ?? {}) as Record<string, unknown>).filter((e): e is [string, LookId] => isLook(e[1]))),
      rooms: (Array.isArray(rooms) ? rooms : []).filter(isRoom).slice(0, MOST_ROOMS),
      favourites: (Array.isArray(favourites) ? favourites : []).filter(isPlayer),
      last: place !== null && isPlayer(id) ? { place, id } : null,
    };
  }

  /** The first time: what the start screen of older versions had written down. */
  private before(): Kept {
    const { name, kind, nest, room, rooms } = (stored(START_KEY) ?? {}) as Record<string, unknown>;
    const mine = text(name) ?? 'Ant', all = [...(Array.isArray(rooms) ? rooms : []), room].filter(isRoom), known = [...new Set(all)].slice(0, MOST_ROOMS);
    const her: Made = { id: this.eldest, name: mine, kind: isAntKindId(kind) ? kind : 'worker', nest: siteOf(String(nest))?.name ?? FIRST_HOME };
    return { name: mine, worlds: [{ id: FIRST_WORLD, name: 'Kauaʻi' }], made: Object.fromEntries(known.map((r) => [`room:${r}`, [her]])), species: {}, looks: {}, rooms: known, favourites: [], last: null };
  }

  private write(change: Partial<Kept>): void {
    this.kept = { ...this.kept, ...change };
    try {
      localStorage.setItem(KEY, JSON.stringify({ format: FORMAT, ...this.kept }));
    } catch {
      // It holds until the game is closed.
    }
  }
}
