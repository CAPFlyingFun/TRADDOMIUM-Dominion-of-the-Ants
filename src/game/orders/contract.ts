/**
 * WHAT SHE CAN TELL OTHERS TO DO (Joshua, 2026-12-28, after the whistles of ARK: Survival Ascended): what everybody who builds on it agrees on.
 *
 * FOUR THINGS ARE KEPT APART.
 *   WHO is meant   one of them, her guardians, the colony's ants near her, creatures of hers, or everybody who listens to her
 *   THE TARGET     what the crosshair was on as the wheel opened. It stays that one while the wheel is open
 *   A MODE         how they take fights: it lasts until she says another (`ModeId`)
 *   AN ORDER       what they are to do now. Follow and Stay are DUTIES, and last. Attack, Gather, Carry and Regroup are TASKS: once one is done, whoever did it goes back
 *                  to her duty, and who had none does as she thinks best
 *
 * WHO KEEPS WHAT. The HOST decides who hears it, whether that one is hers to command and what it comes to, and keeps it (`Told`): with a guardian it is saved.
 * Whichever phone walks an ant carries it out, and says when it is done. So a room can't be cheated by a phone that thinks everybody listens to it.
 *
 * CARRY (Joshua, 2026-12-29: "for heavy objects, there is no command to help assist carry item") is about one thing. No more of them come than it takes, and a few to spare. If she who says so has hold of it, they lift it with her and
 * go where she goes. If she only points at it, they lift it and wait, for her to take it or to say where to: "Move here" takes it there, "Gather" takes it home, if it is food (`Task.to`). `carry/help.ts` has what each of them does.
 *
 * HELP IS NO ORDER. It is the colony's emergency call (`colony/calls.ts`) and commands nobody.
 *
 * KNOCK OUT puts an animal to sleep (`knock/`): ants bite it for that and not to kill, let go of it as soon as it sleeps, and then stand guard round it. Told so of one that sleeps already they only do that.
 * GATHER with one that sleeps under the crosshair brings meat to it and not home.
 *
 * CREATURES are whatever she has won over (`tame/`). FOR LATER: a group of her own making is one more `WhoId`; what an order
 * does to a creature is up to whoever walks it, by the same `Told`.
 *
 * Pure. The server runs this file.
 */
import data from '../data/orders.json';
import type { Vec3 } from '../vec';

export const ORDERS = data;

export const ORDER_IDS = ['attack', 'mine', 'gather', 'carry', 'move', 'stay', 'follow', 'regroup', 'resume', 'knockout'] as const;
export type OrderId = (typeof ORDER_IDS)[number];
export const MODE_IDS = ['passive', 'defensive', 'assist', 'aggressive'] as const;
export type ModeId = (typeof MODE_IDS)[number];
export const WHO_IDS = ['one', 'guardians', 'colony', 'creatures', 'all'] as const;
export type WhoId = (typeof WHO_IDS)[number];
/** How far behind her they keep. */
export const FAR_IDS = ['close', 'normal', 'far'] as const;
export type FarId = (typeof FAR_IDS)[number];

/** What a crosshair can be on. `insect`: an animal. `ant`: a nestmate or somebody who goes with a player. `thing`: it lies about and can be carried. `spot`: the bare ground. */
export const AIM_SORTS = ['insect', 'ant', 'player', 'thing', 'food', 'spot'] as const;
export type AimSort = (typeof AIM_SORTS)[number];

/** What an order is about. `name`: its own name in the world, '' for a spot. `at`: x = wx, y = height, z = wz, cm. */
export interface AimAt {
  readonly sort: AimSort;
  readonly name: string;
  /** In words, for what is said about it. */
  readonly title: string;
  readonly at: Vec3;
}

/** What she says: an order, or a mode, or, with neither, only how far they are to keep. */
export interface Command {
  readonly who: WhoId;
  /** With `one`: whom, by name. */
  readonly one?: string;
  readonly order?: OrderId;
  readonly mode?: ModeId;
  readonly aim?: AimAt;
  /** What is to be carried weighs so much, mg, which only a phone knows; and it is something for the store of a nest. */
  readonly mg?: number;
  readonly food?: true;
  /** How far those who follow are to keep. */
  readonly far: FarId;
}

export type Duty = 'free' | 'follow' | 'stay';
export interface Task {
  readonly order: 'attack' | 'mine' | 'gather' | 'carry' | 'regroup' | 'knockout';
  readonly aim?: AimAt;
  /** Of what is to be carried: it is something for the store of a nest. And where to, once that has been said: there, or home. Left out: wherever she goes who said so. */
  readonly food?: true;
  readonly to?: Vec3 | 'home';
}

/** What one of them has been told, as the host keeps it. */
export interface Told {
  /** Another number for every order: whoever says that one is done names it. */
  readonly no: number;
  /** The player who said so. */
  readonly by: string;
  readonly mode: ModeId;
  readonly duty: Duty;
  /** Where she is to stay. Left out: wherever she is. */
  readonly at?: Vec3;
  readonly task?: Task;
  readonly far: FarId;
}

/** What has come of it: how many of each will do it, and why nobody or not everybody does. */
export interface Obeyed {
  readonly order?: OrderId;
  readonly mode?: ModeId;
  /** With neither: how far they keep from now on. */
  readonly far?: FarId;
  readonly guardians: number;
  readonly colony: number;
  readonly creatures: number;
  /** With one of them alone: what she is called. */
  readonly one?: string;
  /** What it was about, in words. */
  readonly title: string;
  readonly no: string;
}

/** Whoever goes with a player does this until she is told otherwise. */
export const FIRST_MODE: ModeId = 'assist';

const isOne = <T extends string>(ids: readonly T[], v: unknown): v is T => (ids as readonly unknown[]).includes(v);
const isCm = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e7;
const isWord = (v: unknown, most = 64): v is string => typeof v === 'string' && v.length <= most;

function readVec(raw: unknown): Vec3 | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { x, y, z } = raw as Record<string, unknown>;
  return isCm(x) && isCm(y) && isCm(z) ? { x, y, z } : null;
}

export function readAim(raw: unknown): AimAt | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { sort, name, title, at: where } = raw as Record<string, unknown>, at = readVec(where);
  return isOne(AIM_SORTS, sort) && isWord(name) && isWord(title, 40) && at !== null ? { sort, name, title, at } : null;
}

/** Off the wire, or null: it makes no sense. */
export function readCommand(raw: unknown): Command | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { who, one, order, mode, aim: about, mg, food, far } = raw as Record<string, unknown>, aim = about === undefined ? undefined : readAim(about);
  if (!isOne(WHO_IDS, who) || (who === 'one') !== isWord(one) || aim === null || (order !== undefined && !isOne(ORDER_IDS, order)) || (mode !== undefined && (!isOne(MODE_IDS, mode) || order !== undefined)) || (order === undefined && mode === undefined && !isOne(FAR_IDS, far))) return null;
  return {
    who, ...(who === 'one' ? { one: one as string } : {}), ...(order === undefined ? {} : { order }), ...(mode === undefined ? {} : { mode }), ...(aim === undefined ? {} : { aim }),
    ...(typeof mg === 'number' && mg > 0 && mg < 1e6 ? { mg } : {}), ...(food === true ? { food } : {}), far: isOne(FAR_IDS, far) ? far : 'normal',
  };
}

const TASKS = ['attack', 'mine', 'gather', 'carry', 'regroup', 'knockout'] as const;
/** Off the wire or out of a save, or null. */
export function readTold(raw: unknown): Told | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { no, by, mode, duty, at: where, task: doing, far } = raw as Record<string, unknown>, at = where === undefined ? null : readVec(where);
  if (typeof no !== 'number' || !Number.isSafeInteger(no) || no < 0 || !isWord(by, 16) || !isOne(MODE_IDS, mode) || !isOne(['free', 'follow', 'stay'] as const, duty)) return null;
  const { order, aim: about, food, to } = (typeof doing === 'object' && doing !== null ? doing : {}) as Record<string, unknown>, aim = about === undefined ? null : readAim(about), goes = to === 'home' ? to : readVec(to);
  return {
    no, by, mode, duty, ...(duty === 'stay' && at !== null ? { at } : {}), ...(isOne(TASKS, order) ? { task: { order, ...(aim === null ? {} : { aim }), ...(food === true ? { food } : {}), ...(goes === null ? {} : { to: goes }) } } : {}), far: isOne(FAR_IDS, far) ? far : 'normal',
  };
}

export function readObeyed(raw: unknown): Obeyed | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { order, mode, far, guardians, colony, creatures, one, title, no } = raw as Record<string, unknown>, many = (v: unknown): number => (typeof v === 'number' && v > 0 ? Math.min(99, Math.floor(v)) : 0);
  if ([isOne(ORDER_IDS, order), isOne(MODE_IDS, mode), isOne(FAR_IDS, far)].filter(Boolean).length !== 1) return null;
  return {
    ...(isOne(ORDER_IDS, order) ? { order } : isOne(MODE_IDS, mode) ? { mode } : { far: far as FarId }), guardians: many(guardians), colony: many(colony), creatures: many(creatures), ...(isWord(one, 32) ? { one } : {}), title: isWord(title, 40) ? title : '', no: isWord(no, 120) ? no : '',
  };
}
