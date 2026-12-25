/**
 * WHAT A STRESS TEST SAYS WHEN IT IS OVER: plain text that can be pasted anywhere
 * and still be understood. Everything that could change the numbers is in it, so
 * two reports can be laid side by side.
 *
 * Pure.
 */
import { trianglesWords, type Triangles } from '../scene/triangles';
import { BREAK_HOLD_S, crossingSlack, MAX_CREATURES, MAX_RUN_S, RECOVERY_S, THRESHOLDS, type Crossing, type StressEnding, type StressResult } from '../../engine/lab/stressTest';

/** What the test was run under. Words, ready to print. */
export interface StressConditions {
  readonly version: string;
  readonly when: string;
  /** Such as `BJ22-b5`, and the island's clock. */
  readonly place: string;
  readonly clock: string;
  readonly ant: string;
  readonly graphics: string;
  readonly textures: string;
  /** How far the textures and the ground's own detail reach, and the ground's shader where it isn't the usual one. */
  readonly detail: readonly (readonly [string, string])[];
  readonly screen: string;
  readonly sharpness: string;
}

const LAST = THRESHOLDS[THRESHOLDS.length - 1];
const ENDINGS: Readonly<Record<StressEnding, string>> = Object.freeze({
  broke: `under ${LAST} FPS for ${BREAK_HOLD_S} seconds, the breaking point`,
  ceiling: `reached ${MAX_CREATURES} insects without breaking`,
  timeout: `ran for ${MAX_RUN_S / 60} minutes without breaking`,
  stopped: 'stopped by hand before it broke',
});

/** What the test is about, in one line. */
export function headline(result: StressResult): string {
  const c = result.crossings.find((x) => x.fps === 30);
  if (c === undefined) return `Still over 30 FPS with ${result.creatures} insects`;
  if (c.creatures === 0) return 'Under 30 FPS before the first insect came';
  return `Held 30 FPS up to about ${c.creatures} insects`;
}

const rate = (perS: number): string => `${Number.isInteger(perS) ? perS : perS.toFixed(1)} a second`;
const fps = (n: number): string => (n > 0 ? n.toFixed(1) : '-');
const ms = (n: number): string => `${n.toFixed(1)} ms`;
/** Kept to 75 letters across: what a phone held sideways shows without scrolling. */
const row = (name: string, value: string): string => `  ${name.padEnd(19)}${value}`;

function crossing(want: number, c: Crossing | undefined, windowS: number): string {
  const name = `below ${want} FPS`;
  if (c === undefined) return row(name, 'never');
  if (c.creatures === 0) return row(name, 'before the first insect came');
  const drawn = c.rigs === null ? '' : ` (${c.rigs} full, ${c.reduced ?? 0} plain, ${c.impostors ?? 0} simple)`;
  return row(name, `${c.creatures} ± ${crossingSlack(c.rate, windowS)} at ${rate(c.rate)}${drawn}`);
}

/** `alone`: FPS over the seconds before the first insect came, 0 if there weren't enough of them. `note`: anything that happened to this run in particular. `drawn`: the triangles of a picture before the first insect, and of the heaviest. */
export function stressReport(result: StressResult, conditions: StressConditions, alone: number, note = '', drawn: { readonly alone: Triangles | null; readonly most: Triangles | null } = { alone: null, most: null }): string {
  const out: string[] = [
    'STRESS TEST', `TRADDOMIUM: Dominion of the Ants ${conditions.version}`, '', headline(result).toUpperCase(), '',
    'INSECTS WHEN IT FELL',
    ...THRESHOLDS.map((want) => crossing(want, result.crossings.find((c) => c.fps === want), result.windowS)),
  ];
  const early = result.crossings.filter((c) => c.creatures === 0);
  if (early.length > 0) {
    out.push(`  This phone was already below ${early.map((c) => c.fps).join(' and ')} FPS with no insects, so`, '  those lines say nothing about insects. Low Power Mode holds an iPhone at 30.');
  }
  out.push('', 'THE WHOLE TEST', row('With no insects', alone > 0 ? `${fps(alone)} FPS, ${ms(1000 / alone)} a frame` : 'not measured'), row('Insects', String(result.creatures)));
  for (const id of Object.keys(result.bySpecies).sort()) out.push(row(`  ${id}`, String(result.bySpecies[id])));
  out.push(
    row('Lasted', `${result.durationS.toFixed(0)} seconds`),
    row('Average', `${fps(result.averageFps)} FPS, ${ms(result.averageFrameMs)} a frame`),
    row(`Slowest ${result.windowS} seconds`, `${fps(result.lowestFps)} FPS`),
    row('Longest frame', `${result.worstFrameMs.toFixed(0)} ms`),
    row('At the end', `${fps(result.finalFps)} FPS, and ${fps(result.recoveryFps)} after ${RECOVERY_S} seconds with no more`),
    row('It ended', ENDINGS[result.ending]),
  );
  if (note !== '') out.push(row('', note));
  if (result.finalRigs !== null) {
    out.push(
      '', 'HOW THEY WERE DRAWN AT THE END',
      row('Full model', String(result.finalRigs)), row('Plain, one color', String(result.finalReduced ?? 0)), row('Simple shape', String(result.finalImpostors ?? 0)),
      row('Not drawn', `${result.finalNotDrawn ?? 0}, of them ${result.finalHidden ?? 0} worms under the ground`),
    );
  }
  if (drawn.alone !== null && drawn.most !== null) out.push('', 'TRIANGLES IN A PICTURE', row('With no insects', trianglesWords(drawn.alone)), row('At the most', trianglesWords(drawn.most)));
  if (result.meanDrawMs !== null && result.meanAiMs !== null) {
    // The three are averages over slightly different frames, so the last can come out a hair below nothing.
    out.push(
      '', 'WHERE THE TIME WENT, A FRAME ON AVERAGE',
      row('Insects thinking', ms(result.meanAiMs)), row('Insects moving', ms(result.meanDrawMs)),
      row('Everything else', ms(Math.max(0, result.averageFrameMs - result.meanDrawMs - result.meanAiMs))),
    );
  }
  const c = conditions;
  out.push(
    '', 'WHERE AND HOW',
    row('When', c.when), row('Place', `${c.place}, ${c.clock} on the island`), row('Your ant', c.ant), row('Graphics', c.graphics), row('Textures', c.textures), ...c.detail.map(([name, value]) => row(name, value)), row('Screen', c.screen), row('Sharpness', c.sharpness),
    row('Insects', 'queens, workers, aphids, flies and earthworms, by lot'), row('', 'in the same order every time, in a circle 1 m across'),
    row('How fast', 'one a second, and one more a second every 10 seconds'), '',
    `FPS is the average of the last ${result.windowS} seconds. By the time it falls, more have`, 'come: that is the ± beside each count.',
  );
  return out.join('\n');
}
