/**
 * A MIND FOR ONE OF THEM, by its species. Which one it gets goes by how its kind hunts (`hunts` in `data/habits.json`):
 *
 *   stalks     `SpiderMind.ts`: the jumping spider
 *   null       `BeetleMind.ts`: it hunts nobody and wants to be left alone
 *   runs       `RunnerMind.ts`: the wolf spider, and the cane spider. They have no body in the game yet
 *   ambush     `AmbushMind.ts`: nobody so far
 *   web, together   are only names so far. Each gets a mind when the first animal comes that hunts like that: from `HunterMind.ts`, which has the hunger, the choice and the meal
 *
 * A NEW ONE gets its numbers in `data/hunters.json` (those for the first two are in `data/hunters-next.json` already), a line in `MINDS` (`numbers.ts`) and one here.
 *
 * Pure. The server runs this file.
 */
import { BeetleMind } from './BeetleMind';
import type { HunterSeat } from './contract';
import type { Mind } from './Mind';
import { SpiderMind } from './SpiderMind';

export const mindOf = (seat: HunterSeat): Mind => (seat.species === 'jumping-spider' ? new SpiderMind(seat) : new BeetleMind(seat)) as unknown as Mind;
