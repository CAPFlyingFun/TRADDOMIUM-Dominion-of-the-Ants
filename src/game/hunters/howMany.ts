/**
 * HOW MANY OF EITHER there are against the table (`lives` in `data/hunters.json`), by the world's settings. Three of those stand by themselves (Joshua, 2026-12-28): how much wildlife there is at all, how much of it hunts, and how
 * likely one is to begin a fight. The first two are numbers of animals and come together here, with a slider for each kind besides. The third has nothing to do with how many there are: the minds ask for it.
 *
 * Pure. The server runs this file.
 */
import type { WorldSettings } from '../settings';
import type { HunterKey } from './contract';
import { MINDS } from './mind/numbers';

export type HowManyHunters = Pick<WorldSettings, 'wildMany' | 'wildPredators' | 'wildSpiders' | 'wildBeetles'>;

const OWN: Readonly<Record<HunterKey, 'wildSpiders' | 'wildBeetles'>> = { 'jumping-spider': 'wildSpiders', 'stag-beetle': 'wildBeetles' };
/** From this danger tier on an animal hunts: 2 small insects, 3 grown ants. */
const HUNTS = 2;

export const huntersOf = (species: HunterKey, settings: HowManyHunters): number => settings.wildMany * (MINDS[species].lives.danger >= HUNTS ? settings.wildPredators : 1) * settings[OWN[species]];
