/**
 * TAKING UP SOMEBODY ALIVE AND CARRYING HER (`docs/CREATURES.md`; Joshua, 2026-12-31). So far that is the player's own ant, in the jaws of the animal the player goes about as: how she is got out of where she is stuck. A phone asks here to say why not, and the
 * host asks the same again, for what counts is its answer.
 *
 * CARRY, DRAG AND RIDE ARE THREE THINGS, and only the first is here. Whoever rides sits somewhere else and never takes up the jaws. What she weighs is no part of what the jaws carry either: that has a rule of its own, for all of them together (`riddenLight`, `Riders.ts`).
 *
 * THE LOAD. All it has on it, in mg, against what it can carry: that share of its speed is gone (`loadedMaxSpeed = normalMaxSpeed × (1 − loadRatio)`). It is the most it can go, and no speed of its own: whoever goes slower than that anyway goes as
 * she did. It counts only with somebody in its jaws. What an inventory alone does to an animal is `bag/laden.ts`, as before there was any of this.
 *
 * WHETHER ANY OF THAT COUNTS is one setting of the world, `transportWeights`, and it is asked here and nowhere else (`weightCounts`). It is off for now (Joshua, 2027-01-01): nobody is too heavy or too long, and nothing is slower for what it carries. The sums
 * stay as they are, and can be asked for at any time.
 *
 * WHICH PART DOES WHAT is in the data as well (`data/hold.json`): with fangs full of ant nobody bites, and everything done with something else goes on.
 *
 * Pure. The server runs this file.
 */
import { isFlier } from '../ants/flight';
import type { Living } from '../ants/kinds';
import { mgOf } from '../bag/bag';
import data from '../data/hold.json';
import { sumOf } from '../life/points';
import { trained } from '../life/stats';
import type { Recruited } from '../life/recruited';
import type { WorldSettings } from '../settings';
import { plain } from '../told';
import { antBody, massOf } from '../webs/bodies';

/** What somebody can be held with. '': nothing. */
export type Part = 'fangs' | 'mandibles' | 'legs' | 'body' | '';
/** What an animal does with a button of its own. */
export type Does = 'main' | 'shakes' | 'leaps';

interface Numbers {
  readonly most: number;
  readonly jaws: Readonly<Partial<Record<string, { readonly holds: Part; readonly bears: number }>>>;
  readonly needs: { readonly main: Readonly<Partial<Record<Part, Part>>>; readonly shakes: Part; readonly leaps: Part };
  readonly calls: number;
  readonly ahead: number;
  readonly over: number;
  readonly takes: number;
  readonly waits: number;
  readonly draws: number;
  readonly hangs: readonly [number, number];
  readonly nears: number;
  readonly riders: { readonly each: number; readonly slows: number; readonly most: number; readonly air: { readonly bears: number; readonly slows: number } };
}
export const HOLD = plain(data) as unknown as Numbers;

/** What one of these would take hold with, or '': it can't. */
export const holdsWith = (species: string): Part => HOLD.jaws[species]?.holds ?? '';
/** Can one of these take up somebody at all? */
export const canHold = (species: string): boolean => holdsWith(species) !== '';
/** Does it need for that what it holds somebody with? Then that has to wait. */
export function isTaken(species: string, does: Does): boolean {
  const holds = holdsWith(species), needs = does === 'main' ? HOLD.needs.main[holds] : HOLD.needs[does];
  return holds !== '' && needs === holds;
}

/** What it carries, mg: in its jaws and in its inventory. Whoever holds on to it by herself is no part of that (`riddenLight`). */
export interface Load {
  readonly jaws: number;
  readonly bag: number;
}
type Beast = Pick<Recruited, 'species' | 'size' | 'points'>;

/** What it can carry, mg: its share of what it weighs itself, more with its points in carrying, and as the world has it (`carryTimes`). */
export const capacityOf = (it: Beast, { carryTimes }: Pick<WorldSettings, 'carryTimes'>): number =>
  (HOLD.jaws[it.species]?.bears ?? 0) * massOf(it.species, it.size) * carryTimes * trained({ points: sumOf(it.points.wild, it.points.bonus, it.points.earned) }, 'carry');

/** What of that it has on it, 0 nothing .. 1 all it can carry, and more. */
export function loadRatio(it: Beast, { jaws, bag }: Load, settings: Pick<WorldSettings, 'carryTimes'>): number {
  const mg = jaws + bag, can = capacityOf(it, settings);
  return mg <= 0 ? 0 : can > 0 ? mg / can : Infinity;
}
/** The share of its top speed, and of how far it leaps, that this leaves it. Should it have come to more than may be meanwhile, it creeps. */
export const leftBy = (ratio: number): number => 1 - Math.min(HOLD.most, Math.max(0, ratio));

/** THE ONE SWITCH for all that carrying, dragging and riding have to do with weight and length. */
export const weightCounts = ({ transportWeights }: Pick<WorldSettings, 'transportWeights'>): boolean => transportWeights > 0;
/** What its load leaves an animal with somebody in its jaws of its top speed and its leap, 0..1, as this world has it. */
export const lightOf = (it: Beast, load: Load, settings: WorldSettings): number => (weightCounts(settings) ? leftBy(loadRatio(it, load, settings)) : 1);
/** What all who hold on to one of these by their own feet, `mg` together, leave it of its top speed and its leap, as Joshua has proposed it (2027-01-01) and not yet approved: as long as they weigh no more than the animal itself it costs nothing, and from there on a twentieth for each 10 mg, and the share of that for less than 10. */
export const riddenBy = ({ species, size }: Pick<Recruited, 'species' | 'size'>, mg: number): number => 1 - Math.min(HOLD.riders.most, Math.max(0, mg - massOf(species, size)) * (HOLD.riders.slows / HOLD.riders.each));
/** The same of one that flies: so much of its speed and its climb is left to it, and whether it can take off at all. Proposed as well, and not approved. */
export function flownBy({ species, size }: Pick<Recruited, 'species' | 'size'>, mg: number): { readonly light: number; readonly rises: boolean } {
  const { bears, slows } = HOLD.riders.air, can = bears * massOf(species, size);
  return { light: 1 - slows * Math.min(1, Math.max(0, mg) / can), rises: mg <= can };
}
/** And as this world has it. */
export const riddenLight = (it: Pick<Recruited, 'species' | 'size'>, mg: number, settings: Pick<WorldSettings, 'transportWeights'>): number => (!weightCounts(settings) ? 1 : isFlier(it.species) ? flownBy(it, mg).light : riddenBy(it, mg));
/** Can one that flies take off with all of them on it? */
export const canRise = (it: Pick<Recruited, 'species' | 'size'>, mg: number, settings: Pick<WorldSettings, 'transportWeights'>): boolean => !weightCounts(settings) || !isFlier(it.species) || flownBy(it, mg).rises;
/** So much of somebody on its back slows it, mg. */
export const ridesAs = (mg: number, settings: WorldSettings): number => (weightCounts(settings) ? mg : 0);

/** What an ant weighs, with what is in her inventory and in her jaws, mg. */
export const antWeighs = (who: Living, bag: number, jaws: number, settings: WorldSettings): number => antBody(who, settings).weighs + bag + jaws;

/** All there is to know of the two to say whether it can take her up. */
export interface Taking {
  /** The animal, and what it is called. */
  readonly it: Beast & Pick<Recruited, 'bag' | 'name'>;
  /** What she weighs with all she has on her, mg. */
  readonly mg: number;
  readonly settings: WorldSettings;
  /** Something has her, or she can't stand: in words, or ''. */
  readonly kept: string;
  /** Somebody is in its jaws already. */
  readonly isFull: boolean;
}

/** Why it can never take her up as the two are now, however near they come: in words a player can read, or '': it can. */
export function whyNotHold({ it, mg, settings, kept, isFull }: Taking): string {
  const { species, name, bag } = it;
  if (!canHold(species)) return `${name} can’t carry your ant`;
  if (isFull) return 'Its jaws are full';
  if (!weightCounts(settings)) return kept;
  if (loadRatio(it, { jaws: mg, bag: 0 }, settings) > HOLD.most) return `Your ant is too heavy for ${name}`;
  if (loadRatio(it, { jaws: mg, bag: mgOf(bag) }, settings) > HOLD.most) return `${name} carries too much already. Take something out of its inventory`;
  return kept;
}

/** How much more may go into the inventory of one with somebody in its jaws, mg. Infinity: that is no reason for less than ever. */
export const roomBeside = (it: Beast & Pick<Recruited, 'bag'>, jaws: number, settings: WorldSettings): number => (!weightCounts(settings) ? Infinity : Math.max(0, HOLD.most * capacityOf(it, settings) - jaws - mgOf(it.bag)));

/** Where she is from it, over the ground. `far`: from its jaws, cm. `turn`: from the way it faces, rad. `over`: how much higher she stands. */
export interface Apart {
  readonly far: number;
  readonly turn: number;
  readonly over: number;
}
interface Stands {
  readonly at: { readonly wx: number; readonly wz: number };
  readonly height: number;
}
/** `long`: how long it is, cm. `mouth`: where its jaws are, as it is drawn: x = wx, z = wz. Left out: where its body ends. */
export function apartFrom(it: Stands & { readonly heading: number; readonly long: number; readonly mouth?: { readonly x: number; readonly z: number } | null }, her: Stands): Apart {
  const { at, height, heading, long, mouth } = it, x = Math.sin(heading), z = Math.cos(heading), dx = her.at.wx - at.wx, dz = her.at.wz - at.wz;
  return { far: mouth == null ? Math.hypot(dx - x * long * 0.5, dz - z * long * 0.5) : Math.hypot(her.at.wx - mouth.x, her.at.wz - mouth.z), turn: Math.abs(Math.atan2(dx * z - dz * x, dx * x + dz * z)), over: her.height - height };
}
/** So near, and before it, that she can come the last bit by herself. */
export const isNearEnough = ({ far, turn, over }: Apart, more = 0): boolean => far <= HOLD.calls + more && (far <= HOLD.takes * 2 || turn <= HOLD.ahead) && Math.abs(over) <= HOLD.over + more;
