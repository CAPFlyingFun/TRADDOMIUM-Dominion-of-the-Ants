/**
 * THE HOST'S WORD ON ORDERS: who hears one, whether that one is hers to command, what each is told from now on, and until when the colony's ants go along
 * (`contract.ts`). Whoever has been told is changed right here (`tell`), and it is for the host to let the phones know.
 *
 * A GUARDIAN listens to the player she goes with and to nobody else, wherever she is within earshot, and keeps what she was told for good.
 * AN ANT OF THE COLONY listens to whoever is near her, one player at a time, no more than a few of them at once, so that no nest is ever led away as a whole. After a few minutes,
 * or when that player is gone or far off, she goes back to her own day.
 *
 * Pure. The server runs this file.
 */
import type { Vec3 } from '../vec';
import { ORDERS, type Command, type Obeyed, type Told } from './contract';
import { doneWith, reaches, toldNow, whyNot, whyNotShe, type Ally } from './rules';

const { hears: HEARS, colony: COLONY } = ORDERS;

/** Somebody who could be told, and how to tell her. */
export interface Hearer extends Ally {
  tell(told: Told | null): void;
}

const far = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** The first right there, the others round it, six to a ring. */
const besideIt = ({ x, y, z }: Vec3, i: number): Vec3 => {
  const ring = Math.ceil(i / 6) * ORDERS.stay.apart, turn = i * (Math.PI / 3) + Math.floor((i - 1) / 6) * 0.5;
  return { x: x + Math.cos(turn) * ring, y, z: z + Math.sin(turn) * ring };
};

export class Commander {
  private no = 0;
  /** Those of the colony who go along with somebody, and since when, ms. */
  private readonly led = new Map<string, { readonly by: string; readonly since: number }>();

  /** `by`: the player who says so, standing there. `all`: whoever might be meant, guardians of hers and nestmates, near or not. Returns what she is to hear of it, and who has been told. */
  give(by: string, at: Vec3, c: Command, all: readonly Hearer[], nowMs: number): { readonly obeyed: Obeyed; readonly told: readonly Hearer[] } {
    const { order, mode, aim } = c, title = aim?.title ?? '', what = order !== undefined ? { order } : mode !== undefined ? { mode } : { far: c.far }, nobody = (no: string): { obeyed: Obeyed; told: readonly Hearer[] } => ({
      obeyed: { ...what, guardians: 0, colony: 0, creatures: 0, title, no }, told: [],
    });
    if (c.who === 'creatures') return nobody('You have no creatures of your own yet');
    const why = whyNot(c);
    if (why !== '') return nobody(why);
    if (aim !== undefined && !reaches(at, aim)) return nobody('That’s too far away');
    const meant = all.filter((a) => (c.who === 'one' ? a.name === c.one : c.who === 'all' || a.group === c.who));
    if (meant.length === 0) return nobody(c.who === 'one' ? 'She doesn’t listen to you' : c.who === 'guardians' ? 'Nobody goes with you' : '');
    const near = meant.filter((a) => far(a.at, at) <= (a.group === 'colony' ? HEARS.colony : HEARS.guardian));
    if (near.length === 0) return nobody(c.who === 'one' ? 'She is too far away to hear you' : '');
    // Those of the colony who are with her already come before the rest, and then the nearest.
    const goes = near.map((a) => ({ a, no: whyNotShe(c, a, by) })), can = goes.filter(({ no }) => no === '').map(({ a }) => a);
    const mates = can.filter((a) => a.group === 'colony').sort((a, b) => Number(b.told !== null) - Number(a.told !== null) || far(a.at, at) - far(b.at, at)).slice(0, COLONY.most), told = [...can.filter((a) => a.group !== 'colony'), ...mates];
    if (told.length === 0) return nobody(goes[0].no);
    this.no += 1;
    for (const [i, a] of told.entries()) {
      // Sent somewhere, they don't all stand in one place.
      const now = toldNow(order === 'move' && aim !== undefined ? { ...c, aim: { ...aim, at: besideIt(aim.at, i) } } : c, a, by, this.no);
      a.tell(now);
      if (a.group !== 'colony') continue;
      if (now === null) this.led.delete(a.name);
      else this.led.set(a.name, { by, since: nowMs });
    }
    const count = (group: Ally['group']): number => told.filter((a) => a.group === group).length;
    return { obeyed: { ...what, guardians: count('guardians'), colony: count('colony'), creatures: count('creatures'), ...(told.length === 1 ? { one: told[0].called } : {}), title, no: '' }, told };
  }

  /** The phone that walks her says that this is done. Returns whether anything has changed. */
  done(a: Hearer, no: number, strays: boolean): boolean {
    const now = doneWith(a.told, no, a.group, strays);
    if (now === a.told) return false;
    a.tell(now);
    if (now === null) this.led.delete(a.name);
    return true;
  }

  /** Now and then: those of the colony who have gone along for long enough, or have lost whom they went with. `where`: she is here, alive, and stands there. Returns those who were let go. */
  tidy(nowMs: number, find: (name: string) => Hearer | null, where: (player: string) => Vec3 | null): readonly Hearer[] {
    const out: Hearer[] = [];
    for (const [name, { by, since }] of this.led) {
      const a = find(name), at = where(by);
      if (a !== null && a.told !== null && at !== null && nowMs - since < COLONY.lasts * 1000 && far(a.at, at) < COLONY.strays) continue;
      this.led.delete(name);
      if (a === null || a.told === null) continue;
      a.tell(null);
      out.push(a);
    }
    return out;
  }
}
