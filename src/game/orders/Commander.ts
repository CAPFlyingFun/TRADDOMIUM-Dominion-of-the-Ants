/**
 * THE HOST'S WORD ON ORDERS: who hears one, whether that one is hers to command, what each is told from now on, and until when the colony's ants go along
 * (`contract.ts`). Whoever has been told is changed right here (`tell`), and it is for the host to let the phones know.
 *
 * A GUARDIAN listens to the player she goes with and to nobody else, wherever she is within earshot, and keeps what she was told for good.
 * AN ANT OF THE COLONY listens to whoever is near her, one player at a time, no more than a few of them at once, so that no nest is ever led away as a whole. After a few minutes,
 * or when that player is gone or far off, she goes back to her own day.
 *
 * TO CARRY SOMETHING no more are told than it takes to lift it, and a few to spare: the nearest to it. Whoever is at it already isn't told again.
 *
 * Pure. The server runs this file.
 */
import { MOST_HANDS } from '../net/things';
import { isOwnName } from '../tame/contract';
import type { Vec3 } from '../vec';
import { ORDERS, type Command, type Obeyed, type Told } from './contract';
import { doneWith, reaches, toldNow, whyNot, whyNotShe, type Ally } from './rules';

const { hears: HEARS, colony: COLONY, carry: CARRY } = ORDERS;

/** Somebody who could be told, and how to tell her. */
export interface Hearer extends Ally {
  tell(told: Told | null): void;
}

/** Who has hold of a thing already, by name, and what all of them can lift, mg. */
export interface Lifted {
  readonly by: readonly string[];
  readonly mg: number;
}
const NOBODY_YET: Lifted = Object.freeze({ by: Object.freeze([]) as readonly string[], mg: 0 });

const far = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** The first right there, the others round it, six to a ring. */
const besideIt = ({ x, y, z }: Vec3, i: number): Vec3 => {
  const ring = Math.ceil(i / 6) * ORDERS.stay.apart, turn = i * (Math.PI / 3) + Math.floor((i - 1) / 6) * 0.5;
  return { x: x + Math.cos(turn) * ring, y, z: z + Math.sin(turn) * ring };
};

/** Is she at that already, for this player? */
const isAt = ({ told }: Hearer, by: string, name: string): boolean => told?.by === by && told.task?.order === 'carry' && told.task.aim?.name === name;

/** Who of these is to come and lift it, and who is at it already. */
function hands(can: readonly Hearer[], { aim, mg = 0 }: Command, by: string, lifted: Lifted): { readonly told: readonly Hearer[]; readonly at: readonly Hearer[] } {
  if (aim === undefined) return { told: [], at: [] };
  const at = can.filter((a) => isAt(a, by, aim.name)), told: Hearer[] = [], comes = at.filter(({ name }) => !lifted.by.includes(name));
  let has = lifted.mg + comes.reduce((sum, { lifts = 0 }) => sum + lifts, 0), many = lifted.by.length + comes.length, mates = at.filter(({ group }) => group === 'colony').length;
  for (const a of can.filter((o) => !at.includes(o) && (o.lifts ?? 0) > 0).sort((a, b) => far(a.at, aim.at) - far(b.at, aim.at))) {
    if (many >= MOST_HANDS || (has >= mg * CARRY.eager && at.length + told.length > 0)) break;
    if (a.group === 'colony' && (mates += 1) > COLONY.most) continue;
    told.push(a);
    has += a.lifts ?? 0;
    many += 1;
  }
  return { told, at };
}

export class Commander {
  private no = 0;
  /** Those of the colony who go along with somebody, and since when, ms. */
  private readonly led = new Map<string, { readonly by: string; readonly since: number }>();

  /** `by`: the player who says so, standing there. `all`: whoever might be meant, guardians of hers and nestmates, near or not. `lifted`: who has hold already of what is to be carried. Returns what she is to hear of it, and who has been told. */
  give(by: string, at: Vec3, c: Command, all: readonly Hearer[], nowMs: number, lifted = NOBODY_YET): { readonly obeyed: Obeyed; readonly told: readonly Hearer[] } {
    const { order, mode, aim } = c, title = aim?.title ?? '', what = order !== undefined ? { order } : mode !== undefined ? { mode } : { far: c.far }, nobody = (no: string): { obeyed: Obeyed; told: readonly Hearer[] } => ({
      obeyed: { ...what, guardians: 0, colony: 0, creatures: 0, title, no }, told: [],
    });
    const why = whyNot(c);
    if (why !== '') return nobody(why);
    if (aim !== undefined && !reaches(at, aim)) return nobody('That’s too far away');
    const meant = all.filter((a) => (c.who === 'one' ? a.name === c.one : c.who === 'all' || a.group === c.who));
    const she = c.one !== undefined && isOwnName(c.one) ? 'It' : 'She';
    if (meant.length === 0) return nobody(c.who === 'one' ? `${she} doesn’t listen to you` : c.who === 'guardians' ? 'Nobody goes with you' : c.who === 'creatures' ? 'You have no creatures of your own yet' : '');
    const near = meant.filter((a) => far(a.at, at) <= (a.group === 'colony' ? HEARS.colony : HEARS.guardian));
    if (near.length === 0) return nobody(c.who === 'one' ? `${she} is too far away to hear you` : '');
    // Those of the colony who are with her already come before the rest, and then the nearest.
    const goes = near.map((a) => ({ a, no: whyNotShe(c, a, by) })), can = goes.filter(({ no }) => no === '').map(({ a }) => a);
    const lifts = order === 'carry' ? hands(can, c, by, lifted) : null, mates = can.filter((a) => a.group === 'colony').sort((a, b) => Number(b.told !== null) - Number(a.told !== null) || far(a.at, at) - far(b.at, at)).slice(0, COLONY.most), told = lifts?.told ?? [...can.filter((a) => a.group !== 'colony'), ...mates], heard = [...told, ...(lifts?.at ?? [])];
    if (heard.length === 0) return nobody(goes[0].no);
    this.no += 1;
    for (const [i, a] of told.entries()) {
      // Sent somewhere, they don't all stand in one place, but what several carry goes to one.
      const now = toldNow(order === 'move' && aim !== undefined && a.carries !== true ? { ...c, aim: { ...aim, at: besideIt(aim.at, i) } } : c, a, by, this.no);
      a.tell(now);
      if (a.group !== 'colony') continue;
      if (now === null) this.led.delete(a.name);
      else this.led.set(a.name, { by, since: nowMs });
    }
    const count = (group: Ally['group']): number => heard.filter((a) => a.group === group).length;
    return { obeyed: { ...what, guardians: count('guardians'), colony: count('colony'), creatures: count('creatures'), ...(heard.length === 1 ? { one: heard[0].called } : {}), title, no: '' }, told };
  }

  /** The phone that walks her says that this is done. `place`: where one lies that was put to sleep. Returns whether anything has changed. */
  done(a: Hearer, no: number, strays: boolean, place: Vec3 | null = null): boolean {
    const now = doneWith(a.told, no, a.group, strays, place);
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
      // Nobody lets go of what she helps to carry because it takes long: that has an end of its own.
      if (a !== null && a.told !== null && at !== null && (nowMs - since < COLONY.lasts * 1000 || a.told.task?.order === 'carry') && far(a.at, at) < COLONY.strays) continue;
      this.led.delete(name);
      if (a === null || a.told === null) continue;
      a.tell(null);
      out.push(a);
    }
    return out;
  }
}
