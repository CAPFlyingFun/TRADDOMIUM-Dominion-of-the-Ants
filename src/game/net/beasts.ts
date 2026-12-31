/**
 * WHERE THE WILD ANIMALS ARE, in a room with others: a few bytes for each of them (docs/ARCHITECTURE.md, "Wild animals in a room").
 *
 * One phone near an animal thinks for it (`BeastLine.ts`), and says ten times a second where it is and what it is at. The host sees to it that it is only ever one phone (`wild/Herd.ts`), and passes on what it says to whoever is near.
 * Those that belong to somebody go the same way. The host and every phone read and write them here.
 *
 *   phone → host   [10] phone clock ms (4), then for each animal: 40 bytes
 *   host → phone   [11] host clock ms (4), the same
 *
 *   name           which kind, 255 being one that is somebody's own; the square its seat is in (4 + 4) and which one there (2)
 *   where          x, z, height (4 each, 1/512 cm), up and forward as one rotation (4), speed (2, 1/64 cm/s), as an ant's (`pose.ts`)
 *   what it is at  the act (1), for how long already (1, 1/50 s), how tired it is (1), flags (1)
 *   after whom     what sort of somebody (1), her number (4), and which of hers (2)
 *
 * Pure. The server runs this file.
 */
import type { Act } from '../hunters/contract';
import { guardPartsOf, guardName } from '../guard/contract';
import { matePartsOf, mateName } from '../colony/contract';
import { insectName, insectParts, nestName, sortOf } from '../life/names';
import { isOwnName, ownName } from '../tame/contract';
import { CREATURE_KEYS } from '../wild/species';

export const BEASTS = 10;
export const BEASTS_SEEN = 11;
export const BEASTS_HEAD_BYTES = 5;
export const BEAST_BYTES = 40;
/** So many are told of in one message. */
export const BEASTS_AT_ONCE = 40;

/** What they can be at, by number. THE ORDER STANDS FOR GOOD: whatever is new comes last. */
export const ACTS: readonly Act[] = Object.freeze<Act[]>([
  'stands', 'walks', 'watches', 'creeps', 'crouches', 'leaps', 'lands', 'bites', 'rears', 'charges', 'clamps', 'tosses', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps',
  'grabs', 'flattens', 'darts', 'lunges', 'drums', 'hangs', 'sits', 'rocks', 'runs', 'wraps', 'combs', 'throws', 'whirls', 'drags',
]);

/** One of them, as it goes over the wire. */
export interface Walked {
  readonly name: string;
  /** Whole steps, as in a `WirePose`. */
  readonly x: number;
  readonly z: number;
  readonly height: number;
  readonly turn: number;
  readonly speed: number;
  readonly act: Act;
  /** s it has been at that, 5 at the most. */
  readonly since: number;
  /** 0..1. Of a worm: how wildly it throws itself about. */
  readonly weary: number;
  /** Whom it is after, by name, or null. */
  readonly after: string | null;
  /** It has her in its jaws. */
  readonly holds: boolean;
  /** It hangs in its web, and not on the ground. */
  readonly inWeb: boolean;
  /** Nobody thinks for it any more: whoever is near may. */
  readonly free: boolean;
  /** Of a worm: it is in the ground, and it lies there without moving. */
  readonly under: boolean;
  readonly limp: boolean;
  /** Somebody fights it on that phone, and it goes by that: whoever only thinks for it gives it up to her. */
  readonly wants: boolean;
}

const HOLDS = 1, IN_WEB = 2, FREE = 4, UNDER = 8, LIMP = 16, WANTS = 32;
const OWN = 255, LONG = 5.1;
/** Sorts of somebody one can be after. */
const NOBODY = 0, PLAYER = 1, GUARD = 2, MATE = 3, OWNS = 4;

const byte = (v: number): number => Math.min(255, Math.max(0, Math.round(v)));
const numberIn = (name: string): number => Number(/\d+/.exec(name)?.[0] ?? 0);

function writeWhom(view: DataView, at: number, who: string | null): void {
  let sort = NOBODY, a = 0, b = 0;
  const guard = who === null ? null : guardPartsOf(who), mate = who === null || guard !== null ? null : matePartsOf(who);
  if (guard !== null) [sort, a, b] = [GUARD, numberIn(guard.owner), guard.n];
  else if (mate !== null) [sort, a, b] = [MATE, numberIn(mate.nest), mate.n];
  else if (who !== null && isOwnName(who)) [sort, a] = [OWNS, numberIn(who)];
  else if (who !== null && sortOf(who) === 'player') [sort, a] = [PLAYER, numberIn(who)];
  view.setUint8(at, sort);
  view.setUint32(at + 1, a, true);
  view.setUint16(at + 5, b, true);
}

function readWhom(view: DataView, at: number): string | null {
  const a = view.getUint32(at + 1, true), b = view.getUint16(at + 5, true);
  switch (view.getUint8(at)) {
    case PLAYER: return `a${a}`;
    case GUARD: return guardName(`a${a}`, b);
    case MATE: return mateName(nestName(a), b);
    case OWNS: return a > 0 ? ownName(a) : null;
    default: return null;
  }
}

/** Those whose names no message could hold are left out: there are none. */
export function writeBeasts(what: typeof BEASTS | typeof BEASTS_SEEN, ms: number, all: readonly Walked[]): Uint8Array {
  const out = new Uint8Array(BEASTS_HEAD_BYTES + all.length * BEAST_BYTES), view = new DataView(out.buffer);
  view.setUint8(0, what);
  view.setUint32(1, Math.max(0, Math.floor(ms)) % 0x100000000, true);
  let at = BEASTS_HEAD_BYTES;
  for (const w of all) {
    const parts = insectParts(w.name), kind = parts === null ? OWN : (CREATURE_KEYS as readonly string[]).indexOf(parts.species);
    view.setUint8(at, kind);
    view.setInt32(at + 1, parts?.cx ?? numberIn(w.name), true);
    view.setInt32(at + 5, parts?.cz ?? 0, true);
    view.setUint16(at + 9, parts?.n ?? 0, true);
    view.setInt32(at + 11, w.x, true);
    view.setInt32(at + 15, w.z, true);
    view.setInt32(at + 19, w.height, true);
    view.setUint32(at + 23, w.turn, true);
    view.setUint16(at + 27, Math.min(65535, Math.max(0, w.speed)), true);
    view.setUint8(at + 29, Math.max(0, ACTS.indexOf(w.act)));
    view.setUint8(at + 30, byte(Math.min(LONG, w.since) * 50));
    view.setUint8(at + 31, byte(w.weary * 255));
    view.setUint8(at + 32, (w.holds ? HOLDS : 0) | (w.inWeb ? IN_WEB : 0) | (w.free ? FREE : 0) | (w.under ? UNDER : 0) | (w.limp ? LIMP : 0) | (w.wants ? WANTS : 0));
    writeWhom(view, at + 33, w.after);
    at += BEAST_BYTES;
  }
  return out;
}

/** What it says, or null: it makes no sense. An animal of a kind only a newer version knows is left out. */
export function readBeasts(bytes: Uint8Array): { readonly ms: number; readonly all: readonly Walked[] } | null {
  const many = (bytes.byteLength - BEASTS_HEAD_BYTES) / BEAST_BYTES;
  if (!Number.isInteger(many) || many < 0 || many > BEASTS_AT_ONCE) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), all: Walked[] = [];
  for (let i = 0, at = BEASTS_HEAD_BYTES; i < many; i += 1, at += BEAST_BYTES) {
    const kind = view.getUint8(at), cx = view.getInt32(at + 1, true), cz = view.getInt32(at + 5, true), species = CREATURE_KEYS[kind], act = ACTS[view.getUint8(at + 29)], flags = view.getUint8(at + 32);
    const name = kind === OWN ? ownName(cx) : species === undefined ? '' : insectName(species, cx, cz, view.getUint16(at + 9, true));
    if (act === undefined || (kind === OWN ? !isOwnName(name) : insectParts(name) === null)) continue;
    all.push({
      name, x: view.getInt32(at + 11, true), z: view.getInt32(at + 15, true), height: view.getInt32(at + 19, true), turn: view.getUint32(at + 23, true), speed: view.getUint16(at + 27, true), act, since: view.getUint8(at + 30) / 50,
      weary: view.getUint8(at + 31) / 255, after: readWhom(view, at + 33), holds: (flags & HOLDS) !== 0, inWeb: (flags & IN_WEB) !== 0, free: (flags & FREE) !== 0, under: (flags & UNDER) !== 0, limp: (flags & LIMP) !== 0, wants: (flags & WANTS) !== 0,
    });
  }
  return { ms: view.getUint32(1, true), all };
}
