/**
 * A MIND FOR ONE OF THEM, by its species. Which one it gets goes by how its kind hunts (`hunts` in `data/habits.json`):
 *
 *   null       `BeetleMind.ts`: it hunts nobody and wants to be left alone. The stag beetle
 *   stalks     `SpiderMind.ts`, if its body leaps: the jumping spider. And else `RunnerMind.ts`, which can creep as well: the ant-mimic, who lunges along the ground
 *   runs       `RunnerMind.ts`: the wolf spider and the cane spider
 *   ambush     `AmbushMind.ts`: nobody so far
 *   web        `WebMind.ts`: the black widow, the orb weaver and the cellar spider. What sets one apart from the other is her numbers, and which act stands for what (`ways`). And `FunnelMind.ts` for one whose web is a sheet she runs on: the
 *              grass spider. Which of the two it is says the web she spins (`spinners` in `data/webs.json`)
 *   together   is only a name so far. It gets a mind when the first animal comes that hunts like that: from `HunterMind.ts`, which has the hunger, the choice and the meal
 *
 * A NEW ONE gets its numbers in `data/hunters.json` and a line in `MINDS` (`numbers.ts`), and one here only if it hunts in a way of its own.
 *
 * Pure. The server runs this file.
 */
import { RUSHES } from '../acts';
import { longOf } from '../kinds';
import { AmbushMind } from './AmbushMind';
import { BeetleMind } from './BeetleMind';
import data from '../../data/webs.json';
import type { HunterSeat } from './contract';
import { FunnelMind } from './FunnelMind';
import type { Mind } from './Mind';
import { MINDS, type FunnelNumbers, type Make, type RunnerNumbers, type WebNumbers } from './numbers';
import { RunnerMind } from './RunnerMind';
import { SpiderMind } from './SpiderMind';
import { WebMind } from './WebMind';

/** Those whose web is a sheet with a funnel. */
const FUNNELS: ReadonlySet<string> = new Set((data.spinners.all as unknown as readonly (readonly [string, string])[]).filter(([, pattern]) => pattern === 'funnel').map(([species]) => species));

export function mindOf(seat: HunterSeat): Mind {
  const { species } = seat, make = MINDS[species], { hunts } = make.habits;
  if (hunts === null) return new BeetleMind(seat) as unknown as Mind;
  if (hunts === 'web' && FUNNELS.has(species)) return new FunnelMind(seat, make as Make<FunnelNumbers>, longOf(species)) as unknown as Mind;
  if (hunts === 'web') return new WebMind(seat, make as Make<WebNumbers>, longOf(species)) as unknown as Mind;
  if (RUSHES[species] === 'leaps') return new SpiderMind(seat) as unknown as Mind;
  return new (hunts === 'ambush' ? AmbushMind : RunnerMind)(seat, make as Make<RunnerNumbers>, longOf(species)) as unknown as Mind;
}
