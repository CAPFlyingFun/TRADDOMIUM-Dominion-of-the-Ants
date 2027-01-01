/**
 * THOSE THAT WAIT WHERE THEIR PLAYER LEFT THEM, in a room (Joshua, 2027-01-01: “retain its real world position and state. Other players should see it”). A phone walks what belongs to its player only round her own ant. What she has gone away from,
 * or was let go of over there (`Companion.isLeft`), was nobody's to walk until v3.0.116, and so it was gone for everybody. Here the host keeps the book of these:
 *
 *   IT WAITS         as soon as her phone doesn't walk it any more and she is farther off than that. It has the place, the height and the heading it had last, and its health and its name as ever
 *   WHOEVER IS NEAR  hears once where it is, and the first of their phones walks it, as it would a wild one (`hunters/Kept.ts`): it stands there, looks about and bites back whoever goes for it, and goes nowhere. All others see it as that phone has it (`wild/Herd.ts`)
 *   NOBODY IS NEAR   nobody thinks for it, nothing is said of it, and it costs nothing
 *   SHE COMES BACK   and it is hers to walk again from where it is by then, and does what it was told
 *
 * When she has left the room or lost her connection it is gone with all the rest of hers, as ever.
 *
 * Pure. The server runs this file.
 */
import type { Recruited } from '../life/recruited';
import { directionsOf, packTurn, STEPS_PER_CM, unpackTurn } from '../net/pose';
import type { Tamer } from '../tame/Tamer';
import type { OwnSeen } from '../tame/contract';
import { v3 } from '../vec';
import type { Herd, One } from '../wild/Herd';

export interface WaitingOptions {
  readonly tamer: Pick<Tamer, 'out' | 'find' | 'walkerOf' | 'tellHow'>;
  readonly herd: Pick<Herd, 'find' | 'lies'>;
  /** The player of that name, if she is here with her phone: her id, and where her own ant is, cm. Null: she isn't. */
  readonly walker: (player: string) => { readonly id: string; readonly x: number; readonly z: number } | null;
  /** Somebody sits on it or goes about as it. */
  readonly isOut: (id: string) => boolean;
  readonly saves: () => void;
}

/** cm. Her phone begins to walk one that is nearer than the first (`awake` in `data/companions.json`), and by the second it surely does. */
const LEFT = 600, BACK = 570;
/** cm: when it has got on by so much on somebody else's phone its player is told. It mostly stands, so that is seldom, and she goes on with it from there. */
const STIRS = 3;
const GOLDEN = 2.399963, up = v3(), forward = v3(), q = { x: 0, y: 0, z: 0, w: 1 };

/** Which way that is over the ground, radians. */
function headingOf(turn: number): number {
  directionsOf(unpackTurn(turn, q), up, forward);
  return Math.atan2(forward.x, forward.z);
}

interface Left {
  readonly r: Recruited;
  /** Where its player knows it to be. */
  told: { readonly x: number; readonly z: number };
  /** What everybody near was told of it last. */
  seen: OwnSeen | null;
}

export class Waiting {
  private readonly all = new Map<string, Left>();

  constructor(private readonly o: WaitingOptions) {}

  has(id: string): boolean {
    return this.all.has(id);
  }

  ids(): Iterable<string> {
    return this.all.keys();
  }

  /** Where it waits, for whoever is near: cm, and which way it faces. Undefined: it doesn't. */
  spotOf({ id, at, faces = 0, told }: Recruited): OwnSeen['waits'] {
    const round = (v: number): number => Math.round(v * 100) / 100;
    return !this.all.has(id) || at === undefined ? undefined : [round(at.x), round(at.y), round(at.z), round(faces), told?.mode === 'passive' ? 1 : 0];
  }

  /** So everybody has been told of it: that it is over has to be said of one that is there no more, too. */
  wasSeen(seen: OwnSeen): void {
    const left = this.all.get(seen.id);
    if (left !== undefined) left.seen = seen;
  }

  /** How it is with all of them, now and then. `only`: that one has just been let go of, and is asked at once. Those that wait from now on, and those that don't any more, as they were seen last. */
  step(worldMs: number, only?: string): { readonly begun: readonly One[]; readonly over: readonly OwnSeen[] } {
    const { all, o: { tamer, saves } } = this, begun: One[] = [], over: OwnSeen[] = [], out = only === undefined ? tamer.out() : [tamer.find(only)].filter((r) => r !== null);
    for (const r of out) {
      const has = all.get(r.id), is = this.isLeft(r, has !== undefined);
      if (is && has === undefined) begun.push(this.begins(r));
      else if (is && has !== undefined) this.follows(has, worldMs);
    }
    for (const [id, { r, seen }] of all) if ((only === undefined || only === id) && (tamer.find(id) !== r || !this.isLeft(r, true))) {
      all.delete(id);
      if (seen !== null) over.push(seen);
    }
    if (begun.length > 0) saves();
    return { begun, over };
  }

  private isLeft(r: Recruited, was: boolean): boolean {
    const { o: { tamer, herd, walker, isOut } } = this, her = r.at === undefined || r.steered === 'away' || isOut(r.id) ? null : walker(tamer.walkerOf(r));
    return her !== null && r.at !== undefined && herd.find(r.id)?.by !== her.id && Math.hypot(r.at.x - her.x, r.at.z - her.z) > (was ? BACK : LEFT);
  }

  /** From where her phone had it last. After a while nobody has said anything of it, or with the room opened again, from what is written down. */
  private begins(r: Recruited): One {
    const { all, o: { herd } } = this, one = herd.find(r.id);
    if (one !== undefined) this.writes(r, one);
    const { x, y, z } = r.at as NonNullable<Recruited['at']>, faces = (r.faces ??= Number(r.id.slice(2)) * GOLDEN), to = (v: number): number => Math.round(v * STEPS_PER_CM);
    all.set(r.id, { r, told: { x, z }, seen: null });
    return one ?? herd.lies({
      name: r.id, x: to(x), z: to(z), height: to(y), turn: packTurn(v3(0, 1, 0), v3(Math.sin(faces), 0, Math.cos(faces))), speed: 0, act: r.until === undefined ? 'stands' : 'lies', since: 5, weary: 0, after: null, holds: false, inWeb: false, free: true, under: false, limp: false, wants: false,
    });
  }

  /** Somebody else's phone walks it just now: where that has it is where it is. */
  private follows(left: Left, worldMs: number): void {
    const { r, told } = left, one = this.o.herd.find(r.id);
    if (one === undefined || one.by === null) return;
    this.writes(r, one);
    const { x, z } = r.at as NonNullable<Recruited['at']>;
    if (Math.hypot(x - told.x, z - told.z) < STIRS) return;
    left.told = { x, z };
    this.o.tamer.tellHow(r, worldMs);
    this.o.saves();
  }

  private writes(r: Recruited, { now: { x, height, z, turn } }: One): void {
    r.at = v3(x / STEPS_PER_CM, height / STEPS_PER_CM, z / STEPS_PER_CM);
    r.faces = Math.round(headingOf(turn) * 100) / 100;
  }
}
