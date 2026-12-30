/**
 * WHAT AN ORDER COMES TO: who may be told, what that makes of what she was told before, and what is said about it. Everything here is decided from what it is handed,
 * so that the host, the wheel on the screen and the tests come to the same.
 *
 * Pure. The server runs this file.
 */
import type { AntKindId } from '../ants/kinds';
import type { Cause } from '../fight/contract';
import { sortOf } from '../life/names';
import type { Vec3 } from '../vec';
import { FIRST_MODE, ORDERS, type AimAt, type Command, type FarId, type ModeId, type Obeyed, type OrderId, type Told } from './contract';

/** Does she go for an animal by herself, in this mode, when it is about that? What she has been TOLD to attack she goes for in any. */
export function joins(mode: ModeId, why: Cause): boolean {
  if (mode === 'passive') return false;
  if (mode === 'defensive') return why === 'called' || why === 'attacked';
  return mode === 'aggressive' || why === 'called' || why === 'attacked' || why === 'hers';
}

/**
 * Only an animal is gone for because somebody says so, whatever whoever says it calls it: never a player, nor one who goes with a player (Joshua, 2026-12-28: guardians are no free army). Which players guardians may go
 * for the host says, and nobody else (`guard/rules.ts`).
 */
export const isGame = (name: string): boolean => sortOf(name) === 'insect';

/** One who may be meant. */
export interface Ally {
  readonly name: string;
  readonly called: string;
  /** Null: she is no ant, but an animal that was won over. */
  readonly kind: AntKindId | null;
  readonly group: 'guardians' | 'colony' | 'creatures';
  readonly told: Told | null;
  readonly at: Vec3;
  /** Why this very one can't, for a reason of its own (`tame/own.ts`), or ''. Left out: there is none. */
  readonly cant?: (command: Pick<Command, 'order'>) => string;
  /** What she can lift, mg. Left out: nothing. */
  readonly lifts?: number;
  /** She carries something for whoever says this, who has no hold of it herself. */
  readonly carries?: boolean;
}

export const NOTHING_TO_CARRY = 'Take hold of something first, or point at it';
/** Nobody comes, and where there are some who would. */
export const NOBODY_TO_CARRY = 'Nobody is near enough to help. Look for nestmates round the nest, and ask them close by';

/** Why a whole order comes to nothing, whoever is told, or ''. */
export function whyNot({ order, aim }: Pick<Command, 'order' | 'aim'>): string {
  if (order === undefined) return '';
  const { ready, aims, name } = ORDERS.orders[order];
  if (!ready) return `${name} isn’t in the game yet`;
  if (aims === 'spot' && aim === undefined) return 'Point at the ground where they should go';
  if (aims === 'thing') return aim?.sort === 'thing' ? '' : NOTHING_TO_CARRY;
  if (aims !== 'foe') return '';
  if (aim === undefined || aim.sort === 'spot') return 'Point at what they should attack';
  if (aim.sort === 'player') return 'Players can’t be attacked yet';
  if (aim.sort === 'ant') return 'That’s an ant of a colony, not a target';
  return aim.sort === 'insect' && isGame(aim.name) ? '' : 'That can’t be attacked';
}

/** Why this one doesn't do it, or ''. */
export function whyNotShe({ order }: Pick<Command, 'order'>, { kind, told, group, cant, carries }: Pick<Ally, 'kind' | 'told' | 'group' | 'cant' | 'carries'>, by: string): string {
  // Her guardians listen to her alone, whatever she was called when they last heard her. An ant of the colony goes along with one player at a time.
  if (group === 'colony' && told !== null && told.by !== by) return 'She is with somebody else';
  // What she helps to carry already she brings home as well as anybody.
  if (order === 'gather' && kind !== 'worker' && !(carries === true && told?.task?.food === true)) return 'Only workers carry things home';
  // Whatever of hers bites bites to kill.
  if (order === 'knockout' && kind === null) return 'It would only kill it';
  if (order === 'carry' && kind === null) return cant?.({ order }) || 'It can’t carry anything';
  if (group === 'colony' && told === null && (order === 'resume' || order === undefined)) return 'She goes about her own day';
  return cant?.({ order }) ?? '';
}

/** What she has been told from now on. Null: nothing any more, she does as she thinks best. */
export function toldNow({ order, mode, aim, food, far }: Command, { group, told, at, carries = false }: Pick<Ally, 'group' | 'told' | 'at' | 'carries'>, by: string, no: number): Told | null {
  const was: Told = told ?? { no, by, mode: FIRST_MODE, duty: 'free', far }, { task: _, ...keeps } = was, base = { ...keeps, no, by, far };
  if (order === undefined) return { ...was, no, by, far, ...(mode === undefined ? {} : { mode }) };
  const free = ({ at: __, ...rest }: Omit<Told, 'task'>, duty: 'free' | 'follow'): Told => ({ ...rest, duty });
  // What she has lifted already goes along: there, or home.
  if (carries && was.task?.order === 'carry' && (order === 'move' ? aim !== undefined : order === 'gather' && was.task.food === true && (aim === undefined || aim.name === was.task.aim?.name))) return { ...base, task: { ...was.task, to: order === 'move' ? (aim as AimAt).at : 'home' } };
  switch (order) {
    case 'follow': return free(base, 'follow');
    case 'stay': return { ...base, duty: 'stay', at };
    case 'move': return { ...base, duty: 'stay', ...(aim === undefined ? { at } : { at: aim.at }) };
    case 'attack': return { ...base, task: { order, ...(aim === undefined ? {} : { aim }) } };
    case 'mine': return { ...base, task: { order } };
    case 'knockout': return { ...base, task: { order, ...(aim === undefined ? {} : { aim }) } };
    case 'gather': return { ...base, task: { order, ...(aim === undefined || aim.sort === 'spot' ? {} : { aim }) } };
    case 'carry': return { ...base, task: { order, ...(aim === undefined ? {} : { aim }), ...(food === true ? { food } : {}) } };
    // Whoever stayed somewhere comes along again after this.
    case 'regroup': return { ...free(base, 'follow'), task: { order } };
    // A guardian keeps how she takes fights. One of the colony has her own day again.
    case 'resume': return group === 'colony' ? null : free(base, 'free');
    default: return told;
  }
}

/** The task of this number is done: she goes back to her duty. `strays`: she was left too far behind where she was to stay. Whoever has put an animal to sleep stands guard there: `place`, where it lies by now. Null: there is nothing left of it. */
export function doneWith(told: Told | null, no: number, group: Ally['group'], strays = false, place: Vec3 | null = null): Told | null {
  if (told === null || told.no !== no) return told;
  const { task, at: was, ...rest } = told, guards = task?.order === 'knockout' && !strays && task.aim !== undefined, duty = strays ? 'free' : guards ? 'stay' : rest.duty, at = guards ? place ?? task.aim?.at : was;
  if (group === 'colony' && duty === 'free') return null;
  return { ...rest, duty, ...(duty === 'stay' && at !== undefined ? { at } : {}) };
}

const DOING: Readonly<Record<OrderId, readonly [string, string]>> = {
  attack: ['is attacking', 'attacking'], mine: ['goes for your target', 'going for your target'], gather: ['is gathering', 'gathering'], carry: ['comes to help carry', 'coming to help carry'], move: ['is on her way there', 'on their way there'], stay: ['stays here', 'staying here'],
  follow: ['follows you', 'following you'], regroup: ['comes back to you', 'coming back to you'], resume: ['does as she thinks best', 'doing as they think best'], knockout: ['is knocking out', 'knocking out'],
};
const DISTANCE: Readonly<Record<FarId, string>> = { close: 'close behind you', normal: 'a little way behind you', far: 'farther behind you' };
const some = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

/** What the screen says to it: `3 guardians attacking Earthworm`. */
export function wordsOf({ order, mode, far, guardians, colony, creatures, one, title, no }: Obeyed): string {
  const all = guardians + colony + creatures;
  if (all === 0) return no !== '' ? no : order === 'carry' ? NOBODY_TO_CARRY : 'Nobody near enough to hear you';
  const who = all === 1 && one !== undefined ? one : [guardians > 0 ? some(guardians, 'guardian') : '', colony > 0 ? some(colony, 'nestmate') : '', creatures > 0 ? some(creatures, 'creature') : ''].filter((s) => s !== '').join(' and ');
  if (mode !== undefined) return `${who}: ${ORDERS.modes[mode].name}. ${ORDERS.modes[mode].says}`;
  if (far !== undefined) return `${who}: ${DISTANCE[far]}`;
  // How strong it is (`Earthworm · level 12`) she has just read in the wheel. Here it would only take a second line.
  const does = DOING[order as OrderId][all === 1 ? 0 : 1], about = title !== '' && (order === 'attack' || order === 'gather' || order === 'carry' || order === 'knockout') ? ` ${order === 'carry' || order === 'knockout' ? `the ${title.split(' · ')[0].toLowerCase()}` : title.split(' · ')[0]}` : '';
  return `${who} ${all === 1 && creatures === 1 ? does.replace(' her ', ' its ').replace(' she ', ' it ') : does}${about}`;
}

/** What one of hers is at by order, in a word or two, or ''. `fights`: it can, so how it takes a fight is worth a word. */
export function toldWords(told: Told | null, fights = true): string {
  if (told === null) return '';
  const { task, duty, mode } = told, does = task !== undefined ? ORDERS.orders[task.order].name : duty === 'stay' ? ORDERS.orders.stay.name : duty === 'follow' ? ORDERS.orders.follow.name : '';
  return [does, fights ? ORDERS.modes[mode].name : ''].filter((w) => w !== '').join(' · ');
}

/** Is that near enough for her to point at, for the host: `slack` more than her phone lets her. */
export function reaches(from: Vec3, { sort, at }: AimAt): boolean {
  return Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z) <= ORDERS.aim[sort] + ORDERS.aim.slack;
}
