/** A MIND FOR ONE OF THEM, by its species. A third species would be a mind of its own in this folder, its numbers in `data/hunters.json`, and a line here. Pure. */
import { BeetleMind } from './BeetleMind';
import type { HunterSeat } from './contract';
import type { Mind } from './Mind';
import { SpiderMind } from './SpiderMind';

export const mindOf = (seat: HunterSeat): Mind => (seat.species === 'jumping-spider' ? new SpiderMind(seat) : new BeetleMind(seat)) as unknown as Mind;
