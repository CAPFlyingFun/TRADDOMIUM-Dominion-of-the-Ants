/**
 * WHICH SCREEN THIS IS (`data/devices.json`): one entry for each there is, whatever models have it, with what is cut out of it. So what stands on the screen can
 * keep out from under the camera and out of the round corners, and otherwise use all of the glass (Joshua, 2026-12-26).
 *
 * It is found by how big the phone says it is, how fine, and what it takes off its ends. Whoever knows better picks one (Settings, Controls, "Your screen").
 * A phone that isn't in the table is worked out from what it takes off its ends.
 *
 * Pure.
 */
import table from '../data/devices.json';
import type { Room } from './room';

/** What the camera looks out of. `from`: so far in from the end of the phone. `deep`: from there on. `long`: across it, half of it on either side of the middle. */
interface Hole {
  readonly kind: 'island' | 'notch';
  readonly from?: number;
  readonly deep?: number;
  readonly long: number;
}

/** Points, held sideways. What isn't known is left out. */
export interface Screen {
  readonly id: string;
  readonly name: string;
  readonly also?: string;
  readonly wide?: number;
  readonly high?: number;
  readonly ratio?: number;
  readonly inset?: number;
  readonly home?: number;
  readonly round?: number;
  readonly hole: Hole | null;
}

export const SCREENS = table.screens as readonly Screen[];
export const screenOf = (id: string): Screen | null => SCREENS.find((s) => s.id === id) ?? null;

/** What the phone tells of itself. `ends`: what it takes off the wider of its two ends. `fingers`: it knows touches. */
export interface Told {
  readonly wide: number;
  readonly high: number;
  readonly ratio: number;
  readonly ends: number;
  readonly fingers: boolean;
}

const NEAR = 2;
/** An end that takes less than this is only a border, and one that takes so much has an island: of all in the table the shallowest, and the notches less. */
const BORDER = 20, ISLAND = Math.min(...SCREENS.filter((s) => s.hole?.kind === 'island').map((s) => s.inset ?? Infinity));
const ROUNDEST = Math.max(...SCREENS.map((s) => s.round ?? 0));
const longest = (kind: Hole['kind']): number => Math.max(...SCREENS.map((s) => (s.hole?.kind === kind ? s.hole.long : 0)));
const deepest = (kind: Hole['kind']): number => Math.max(...SCREENS.map((s) => (s.hole?.kind === kind ? s.inset ?? 0 : 0)));

/** The screen this is, or null: it isn't in the table. Of two of one size the one that takes as much off its ends, or that nothing is known of there. */
export function findScreen({ wide, high, ratio, ends, fingers }: Told): Screen | null {
  if (!fingers) return screenOf('computer');
  const alike = SCREENS.filter((s) => s.wide === Math.max(wide, high) && s.high === Math.min(wide, high) && s.ratio === Math.round(ratio * 100) / 100 && (s.hole === null || ends >= BORDER));
  return alike.find((s) => s.inset !== undefined && Math.abs(s.inset - ends) <= NEAR) ?? alike.find((s) => s.inset === undefined) ?? (ends < BORDER ? screenOf('phone') : null);
}

/** What isn't there of the page: where the camera is, or null, and how round the corners of the glass are, points. `above`: so much of the glass is over the page. */
export interface Missing {
  readonly hole: (Room & { readonly pill: boolean }) | null;
  readonly round: number;
  readonly above: number;
}
export const NOTHING_MISSING: Missing = Object.freeze({ hole: null, round: 0, above: 0 });

/** `page`: how big it is. `camera`: on which side it is now. `ends`: what the phone takes off there. `above`: as `Missing` has it. */
export function missingOf(screen: Screen | null, page: { readonly wide: number; readonly high: number }, camera: 'left' | 'right', ends: number, above = 0): Missing {
  if (page.wide < page.high) return NOTHING_MISSING;
  const kind = ends >= ISLAND ? 'island' : 'notch', hole = screen !== null ? screen.hole : ends < BORDER ? null : { kind, long: longest(kind) } as Hole;
  const round = screen !== null ? screen.round ?? ROUNDEST : hole === null ? 0 : ROUNDEST;
  if (hole === null) return { hole, round, above };
  // The middle of the glass, not of the page.
  const { from = 0, deep, long } = hole, middle = (page.high - above) / 2, top = middle - long / 2, bottom = middle + long / 2;
  // An island lies somewhere in what the phone takes off its end. Where it isn't known where, all of that is kept free.
  const to = deep !== undefined && (hole.from !== undefined || hole.kind === 'notch') ? from + deep : screen?.inset ?? (ends < BORDER ? deepest(hole.kind) : ends);
  return { hole: { ...(camera === 'left' ? { left: from, right: to } : { left: page.wide - to, right: page.wide - from }), top, bottom, pill: hole.from !== undefined }, round, above };
}

/** `iPhone 15 Plus size`, for the settings and the test reports. */
export const screenWords = (screen: Screen | null): string => (screen === null ? 'a phone that isn’t in the list' : screen.wide === undefined ? screen.name : `${screen.name} size`);
