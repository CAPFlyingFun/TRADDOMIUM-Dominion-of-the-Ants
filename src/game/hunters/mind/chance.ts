/**
 * HOW LIKELY ONE GOES FOR SOMEBODY in this meeting. Aggression is how likely one is to begin a fight (Joshua, 2026-12-28), and a meal is none. So there are two sorts of somebody:
 *
 * WHO CAN DO IT NO HARM is no fight but a meal: a fly, an aphid. There it goes by its hunger and its prey table alone (`takes`). As soon as it is hungry it takes what it likes best whenever it meets one, and of the rest the more the hungrier
 * it is, until starving it takes whatever it eats at all.
 *
 * WHO CAN DEFEND HERSELF, an ant, another hunter, a beetle, is a fight, and whether it begins one is what it is like (`aggression`). Everything else is times that (`begins` in `data/habits.json`, where every number has a line that says what
 * it does):
 *
 *   HUNGER      how hungry it is and how gladly it eats her. For somebody it would never eat that counts neither way
 *   THE MEAL    whether there is enough to eat of her
 *   HER         how strong she is against it. From a certain strength on it begins with nobody
 *   COMPANY     who is beside her, guardians and nestmates as well, and who of its own kind is beside itself
 *   ITS PLACE   whether she has come into its territory, and how far from home it would have to go for her
 *   ITSELF      how much of its health it has left
 *   THE CHASE   whether she is faster than it is, or up a slope
 *
 * And the world's own number (`wildAggression`) is times all of that, and of nothing else. With 0 there nobody ever begins a fight, and spiders catch flies all the same.
 *
 * THE LOT is another matter (`Mind.ts`): it is thrown once for a meeting. This here is only what it is held against, so nobody attacks because time goes by.
 *
 * Pure. The server runs this file.
 */
import type { Habits } from '../../wildlife/habits';
import { clamp } from '../acts';

/** What speaks for it and against it. */
export interface Case {
  /** 0 full .. 1 starving. */
  readonly hunger: number;
  /** How gladly it eats somebody like her, 0 never .. 1 best of all, and how much of its hunger she would take away, 0..1. */
  readonly likes: number;
  readonly fill: number;
  /** What she counts for, she together with those beside her, and it together with its own beside it. */
  readonly counts: number;
  readonly company: number;
  readonly own: number;
  /** She is in its territory. */
  readonly intrudes: boolean;
  /** cm from its home to her. */
  readonly far: number;
  /** What it has left of its own health, 0..1. */
  readonly health: number;
  /** She is going away faster than it runs. She is up a slope that rises more than it is long. */
  readonly isQuick: boolean;
  readonly isSteep: boolean;
}

/** From `a` to `b`, by how far `t` has got from 0 to 1. */
const between = (a: number, b: number, t: number): number => a + (b - a) * clamp(t, 0, 1);

/** The most somebody may count for that it still begins with her, and she with those beside her, times what it counts for itself. */
export const daresOf = ({ hunger: { risks }, begins: { dares, bold } }: Habits, hunger: number): number => dares * (hunger >= risks ? bold : 1);
export const daresAll = ({ hunger: { risks }, begins: { company, bold } }: Habits, hunger: number): number => company * (hunger >= risks ? bold : 1);

/** How hungry it is, and how gladly it eats her. */
function appetite({ hunger: { seeks }, begins: { full, best, starving } }: Habits, { hunger, likes }: Case): number {
  if (likes <= 0) return 1;
  if (hunger < seeks) return between(full, 1, hunger / seeks);
  return Math.max(1, best * likes) * (1 + (starving - 1) * likes * ((hunger - seeks) / Math.max(0.01, 1 - seeks)));
}

/** How likely it takes somebody who can do it no harm. */
const takes = ({ hunger: { seeks } }: Habits, { hunger, likes }: Case): number => (likes <= 0 || hunger < seeks ? 0 : between(likes, 1, (hunger - seeks) / Math.max(0.01, 1 - seeks)));

/** 0..1. `temper`: the world's number. */
export function chanceOf(habits: Habits, c: Case, temper = 1): number {
  if (c.counts <= 0) return takes(habits, c);
  const { aggression, hunger: { seeks }, begins: b, follows: { leash }, defends: { hurt } } = habits, dares = daresOf(habits, c.hunger), most = daresAll(habits, c.hunger) * c.own, strong = c.counts / c.own;
  if (strong > dares || c.company > most || c.health <= hurt) return 0;
  // Only who goes for a meal asks how much of one it is.
  const meal = c.likes > 0 && c.hunger >= seeks ? between(b.morsel, 1, c.fill / b.enough) : 1;
  const her = strong < b.fair ? between(b.weaker, 1, strong / b.fair) : between(1, 0, (strong - b.fair) / (dares - b.fair));
  const beside = c.company > c.counts ? between(1, b.guarded, (c.company - c.counts) / (most - c.counts)) : 1;
  const place = (c.intrudes ? b.intrudes : 1) * between(1, 0, (c.far / Math.max(1, leash) - b.far) / (1 - b.far));
  const itself = between(0, 1, (c.health - hurt) / Math.max(0.01, b.whole - hurt));
  const chase = (c.isQuick ? b.quick : 1) * (c.isSteep ? b.steep : 1);
  return clamp(aggression * temper * appetite(habits, c) * meal * her * beside * place * itself * chase, 0, 1);
}
