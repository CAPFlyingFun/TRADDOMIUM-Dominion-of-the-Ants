/**
 * WHAT PLACES ARE CALLED ON THE SCREEN. A nest's own name (`n:42`) is for saves; a player reads `Keālia Strand · Nest 2`.
 *
 * Pure.
 */
import type { Environment } from '../../engine/world/spawn';
import { FIRST_HOME, siteOf } from '../nest/catalog';
import { isSchool } from '../school/contract';
import { beaconOf } from '../travel/beacons';
import { regionOf, type Region } from '../world/regions';

export const LANDS: readonly { readonly id: Environment; readonly label: string }[] = [
  { id: 'coast', label: 'Coast' }, { id: 'grass', label: 'Grassland' }, { id: 'jungle', label: 'Jungle' }, { id: 'foothill', label: 'Foothills' }, { id: 'mountain', label: 'Mountains' },
];

export const landOf = ({ environment }: Region): string => LANDS.find((l) => l.id === environment)?.label ?? '';
export const hardnessOf = ({ difficulty }: Region): string => (difficulty <= 1 ? 'Easy' : difficulty === 2 ? 'Medium' : 'Hard');

/** `1 nest`, `3 players`. */
export const counted = (n: number, one: string): string => `${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`;

/** A nest in its region: the last figure of its number says which. */
export const nestLabel = (name: string): string => (name === FIRST_HOME ? 'First nest' : `Nest ${Number(name.slice(2)) % 10}`);

/** Where somebody lives, or '' when there is no such nest. */
export function homeWords(name: string | null): string {
  if (isSchool(name)) return 'Tutorial anthill';
  const site = name === null ? null : siteOf(name), region = site === null ? null : regionOf(site.region);
  return site === null || region === null ? '' : `${region.name} · ${nestLabel(site.name)}`;
}

/** A beacon: the one in the middle of a region goes by the region's name, the others are told apart. Or '' when there is no such beacon. */
export function beaconWords(name: string): string {
  const beacon = beaconOf(name), region = beacon === null ? null : regionOf(beacon.region);
  return beacon === null || region === null ? '' : beacon.main ? region.name : `${region.name} · Beacon ${Number(name.slice(-1)) + 1}`;
}

/** `Līhuʻe Plain`, or `home` for her own nest: what she is on the way to. */
export const wayWords = (to: string): string => {
  const words = beaconWords(to);
  return words === '' ? 'On the way home' : `On the way to ${words}`;
};

/** How far, for a journey: `340 m`, `14.2 km`. */
export const farWords = (cm: number): string => (cm < 99_500 ? `${Math.max(1, Math.round(cm / 100))} m` : `${(cm / 100_000).toFixed(1)} km`);
