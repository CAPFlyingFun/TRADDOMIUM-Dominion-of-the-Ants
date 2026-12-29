/** THE TWO THERE ARE TO MOVE, by name (`moves.ts`). A third would be a plan, a body, a skin and its postures in a folder of its own, a line in `data/hunters.json`, one here and one in `Hunters.ts`, and where on it what is in `places.ts`. Pure. */
import { BEETLE } from './beetle/pose';
import type { HunterKey } from './contract';
import type { Kind } from './moves';
import { SPIDER } from './spider/pose';

export const KINDS: Readonly<Record<HunterKey, Kind>> = Object.freeze({ 'jumping-spider': SPIDER, 'stag-beetle': BEETLE });
