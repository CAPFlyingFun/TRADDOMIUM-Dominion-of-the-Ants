/**
 * THE NEST AND OUTSIDE. Automatic settings measure where she stands: deep in a nest that is kept as what the nest can do,
 * and on the ground outside as what outside can do. What she then plays with is ONE set of settings for both, or the picture
 * would jump each time she goes in or out: setting by setting the lower of the two. Outside is the harder place for a phone,
 * so that is nearly always what outside needs.
 *
 * ONLY THE NEST IS KNOWN: nothing is turned up by that. She would come out to more than the phone can do there.
 *
 * ONLY SHARPNESS may differ, and it does so where nobody sees it happen (`Sharper.ts`): once she has been deep in the nest for
 * a while it creeps up to what the nest was measured at, and it is back before she is at the mouth.
 *
 * What is said to the player about all that is here too. Pure.
 */
import type { MySettings } from '../mine';
import { fpsShort, higher, TUNED, withOne, wordOf, type Reach, type Tried, type TuneId, type TuneResult } from './autoRun';

export type TunePlace = 'nest' | 'outside';

/** What isn't in the picture deep in a nest: nothing outside is drawn, and no shade falls there. */
export const UNSEEN: Readonly<Record<TunePlace, readonly TuneId[]>> = Object.freeze({ nest: Object.freeze(['shadows', 'foliage', 'view', 'water'] as const), outside: Object.freeze([]) });

/** What came out in one of the two. */
export interface Measured {
  /** Frames a second: wanted, on average, and in the slowest two seconds. */
  readonly goal: number;
  readonly fps: number;
  readonly low: number;
  readonly reach: Reach;
  /** It wasn't enough, and there was nothing lower to be had. */
  readonly lowest: boolean;
  readonly settings: Tried;
  /** ms since 1970, and the game's version. */
  readonly when: number;
  readonly version: string;
}

/** All that is known, and what she was given for both. */
export interface Tuned {
  readonly nest: Measured | null;
  readonly outside: Measured | null;
  readonly used: Tried | null;
}
export const UNTUNED: Tuned = Object.freeze({ nest: null, outside: null, used: null });

const PLACES = ['nest', 'outside'] as const;

export const measuredOf = (r: TuneResult, when: number, version: string): Measured => ({ goal: r.goal, fps: 1000 / r.after, low: r.low, reach: r.reach, lowest: r.lowest, settings: r.settings, when, version });

/** Where she is, for this. `why`: in words, when she can't be measured there. */
export interface Spot {
  readonly place: TunePlace | null;
  readonly why: string;
}

/**
 * `within`: she is in a nest. `alone`: nothing outside it is drawn, and nobody works on what is out there. In between, in the
 * doorway, there is something of both to be seen, and what is measured holds for neither.
 */
export function spotOf(her: { readonly down: boolean; readonly inTunnel: boolean; readonly onGround: boolean; readonly within: boolean; readonly alone: boolean }): Spot {
  const no = (why: string): Spot => ({ place: null, why });
  if (her.down) return no('Not just now');
  if (her.inTunnel) return no('Go out of the tunnel first');
  if (!her.onGround) return no('Stand on the ground first');
  if (her.within !== her.alone) return no('Go deeper into the nest, or outside');
  return { place: her.within ? 'nest' : 'outside', why: '' };
}

/** Does what was measured there still say something: for these frames a second, and with nothing of hers locked higher since? */
const counts = (place: TunePlace, m: Measured | null, goal: number, had: Tried, keep: readonly TuneId[]): m is Measured =>
  m !== null && m.goal === goal && !keep.some((id) => !UNSEEN[place].includes(id) && higher(id, had, m.settings));

/** What was known, and now this as well. `had`: her settings before, `keep`: what she has locked. */
export function withMeasured(was: Tuned, place: TunePlace, m: Measured, had: Tried, keep: readonly TuneId[]): Tuned {
  const other = place === 'nest' ? 'outside' : 'nest', there = was[other], known = { ...was, [place]: m };
  const both = counts(other, there, m.goal, had, keep) ? there.settings : null;
  const outside = place === 'outside' ? m.settings : (both ?? had), nest = place === 'nest' ? m.settings : both;
  let used = had;
  for (const { id } of TUNED) {
    if (keep.includes(id)) continue;
    used = withOne(used, id, outside);
    if (nest === null || UNSEEN.nest.includes(id)) continue;
    if (id === 'reach') used = { ...used, textureReach: Math.min(used.textureReach, nest.textureReach), materialReach: Math.min(used.materialReach, nest.materialReach) };
    else if (used[id] !== 'auto' && nest[id] !== 'auto' && higher(id, used, nest)) used = withOne(used, id, nest);
  }
  return { ...known, used };
}

/** Are her settings still what she was given? */
export const inUse = ({ used }: Tuned, now: Tried): boolean => used !== null && TUNED.every(({ id }) => wordOf(id, used) === wordOf(id, now));

/** How sharp it may get deep in the nest, or null: no sharper than outside. */
export function sharperIn(tuned: Tuned, now: MySettings): Tried['sharpness'] | null {
  const { nest } = tuned;
  if (nest?.reach !== 'yes' || nest.goal !== now.holdFps || now.autoLocks.includes('sharpness') || now.sharpness === 'auto' || nest.settings.sharpness === 'auto' || !inUse(tuned, now)) return null;
  // It was that quick with what it was measured with, and says nothing about more.
  if (TUNED.some(({ id }) => id !== 'sharpness' && !UNSEEN.nest.includes(id) && higher(id, now, nest.settings))) return null;
  return higher('sharpness', nest.settings, now) ? nest.settings.sharpness : null;
}

const about = (m: Measured): string => `about ${m.reach === 'no' ? fpsShort(m.fps, m.goal) : m.fps.toFixed(0)}`;

/** What all of it comes to, in a sentence or three. `goal`: the frames a second she wants now. */
export function tunedWords(tuned: Tuned, goal: number): string {
  const [nest, outside] = PLACES.map((p) => (tuned[p]?.goal === goal ? tuned[p] : null)), old = tuned.nest ?? tuned.outside;
  if (nest === null && outside === null) return old === null ? 'Nothing measured yet. Do it once in a nest and once outside.' : `This was measured for ${old.goal} FPS. You want ${goal} now, so measure again.`;
  const just = (m: Measured): string => (m.reach === 'just' ? 'only just works' : 'works');
  if (outside === null) {
    const m = nest as Measured, first = m.reach === 'no' ? `In the nest you get ${about(m)} FPS, not ${goal}.` : `${goal} FPS ${just(m)} in the nest.`;
    return `${first} Outside is mostly harder for a phone, so measure there too. Until then nothing is turned up.`;
  }
  if (nest === null) return outside.reach === 'no' ? `Outside you get ${about(outside)} FPS, not ${goal}. The nest isn’t measured yet.` : `${goal} FPS ${just(outside)} outside. The nest is mostly easier. Measure there too, and it may get sharper in there.`;
  if (nest.reach === 'no' && outside.reach === 'no') return `${goal} FPS isn’t ${nest.lowest && outside.lowest ? 'possible on this phone, even at the lowest quality' : 'reached'}: you get ${about(nest)} in the nest and ${about(outside)} outside.`;
  if (outside.reach === 'no') return `${goal} FPS ${just(nest)} in the nest, but not outside. There you get ${about(outside)}.`;
  if (nest.reach === 'no') return `${goal} FPS ${just(outside)} outside, but not in the nest. There you get ${about(nest)}.`;
  if (nest.reach === outside.reach) return `${goal} FPS ${just(nest)} in the nest and outside.`;
  return `${goal} FPS works in the nest and outside, but only just ${nest.reach === 'just' ? 'in the nest' : 'outside'}.`;
}

const timeOf = (when: number): string => new Date(when).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** One short table: a line for each thing, and what it was in the nest, outside, and what she uses. The first line says so. `sharper`: how sharp the nest may get. */
export function tunedTable(tuned: Tuned, sharper: string | null = null): readonly (readonly string[])[] {
  const { used } = tuned, line = (label: string, of: (m: Measured) => string, last = ''): readonly string[] => [label, ...PLACES.map((p) => { const m = tuned[p]; return m === null ? '–' : of(m); }), last];
  return [
    ['', 'In the nest', 'Outside', 'You use'],
    line('FPS', (m) => `${m.reach === 'no' ? fpsShort(m.fps, m.goal) : m.fps.toFixed(0)}, wanted ${m.goal}`),
    line('Slowest 2 seconds', (m) => m.low.toFixed(0)),
    line('Measured', (m) => timeOf(m.when)),
    ...TUNED.map(({ id, label }) => [
      label, tuned.nest === null || UNSEEN.nest.includes(id) ? '–' : wordOf(id, tuned.nest.settings), tuned.outside === null ? '–' : wordOf(id, tuned.outside.settings),
      used === null ? '–' : `${wordOf(id, used)}${id === 'sharpness' && sharper !== null ? `, nest ${sharper}` : ''}`,
    ]),
  ];
}

/** The same in letters that are all as wide. */
export function tableText(rows: readonly (readonly string[])[]): string {
  const wide = rows[0].map((_, c) => Math.max(...rows.map((r) => r[c].length)));
  return rows.map((r) => r.map((cell, c) => cell.padEnd(wide[c])).join('   ').trimEnd()).join('\n');
}
