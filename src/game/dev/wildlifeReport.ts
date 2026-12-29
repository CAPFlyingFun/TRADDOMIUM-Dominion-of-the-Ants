/**
 * WHAT THE WILDLIFE TEST SAYS: "Can this phone hold what the creature sheet asks for, right here?" First the answer, in a sentence or two that need no table. Then the table, a column for each number of animals, and who they were and
 * where, so that two reports can be laid side by side.
 *
 * Pure.
 */
import type { HabitatKind } from '../../engine/world/habitat';
import { AWAKE } from '../wildlife/kinds';
import type { StressConditions } from './stressReport';
import { crowdOf, ROUND_HER, SORTS } from './wildlifeCrowd';
import { LEAST, PACE, TIMES, type Step, type WildlifeSteps } from './wildlifeSteps';

/** Frames a second at which it counts as held, and how far under that is still that: a screen that is held at 30 says 29.9 as often as 30.1. */
export const HOLDS = 30;
const NEARLY = 0.5;
/** The phone itself has got slower when without any it has less than this of what it had at first. */
const SLOWER = 0.85;

const holds = ({ fps }: Step): boolean => fps >= HOLDS - NEARLY;
const whole = (n: number): string => String(Math.round(n));

type Done = Pick<WildlifeSteps, 'asks' | 'done' | 'again' | 'stopped'>;

const at = ({ done }: Done, times: number): Step | undefined => done.find((s) => s.times === times);
/** The most of them it held, with nothing it didn't hold on the way there. */
function most(run: Done): Step | null {
  let held: Step | null = null;
  for (const step of run.done) {
    if (!holds(step)) break;
    held = step;
  }
  return held;
}

/** How it is getting on, in a line on the screen. `inView`: so many of them are in the picture. They stand all round her, and most of them are behind her or too far off to be made out. */
export function wildlifeProgress(run: WildlifeSteps, inView = 0): string {
  const { times, animals, isLastLook, counts, fps, left } = run, seconds = Math.ceil(left), time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const who = isLastLook ? 'Once more without animals' : animals === 0 ? 'Without animals' : `${animals} ${animals === 1 ? 'animal' : 'animals'} within ${ROUND_HER / 100} m${times === 1 ? ', as in the sheet' : ''}, ${inView} in view`;
  return `${who} · ${counts && fps > 0 ? `${whole(fps)} FPS` : 'settling'} · ${time}`;
}

/** The answer, in one line. */
export function wildlifeHeadline(run: Done): string {
  const { asks, done, stopped } = run, all = at(run, 1), held = most(run), last = done[done.length - 1];
  if (all === undefined) return stopped || last === undefined ? 'Stopped too early to say' : last.animals === 0 ? 'Too slow here even without animals' : `No: ${last.animals} of the ${asks} animals are too many here`;
  if (holds(all)) return `Yes: all ${asks} animals, at ${whole(all.fps)} FPS`;
  if (held === null) return 'Too slow here even without animals';
  return held.animals === 0 ? `No: ${asks} animals are too many here` : `No: it held ${held.animals} of the ${asks} animals`;
}

/** And in a sentence or two. `note`: what happened to this run in particular, or ''. */
export function wildlifeMeans(run: Done, note = ''): string {
  const { asks, done, again, stopped } = run, none = at(run, 0), all = at(run, 1), last = done[done.length - 1], held = most(run), said = [`This place asks for ${asks} animals within ${ROUND_HER / 100} m.`];
  if (none === undefined) said.push('The test was stopped before anything was timed.');
  else if (all === undefined) {
    const ran = last.animals === 0 ? `With none your phone ran at ${whole(none.fps)} FPS` : `With ${last.animals} your phone ran at ${whole(last.fps)} FPS, with none at ${whole(none.fps)}`;
    said.push(stopped ? `The test was stopped before all of them were there. ${ran}.` : `${ran}, and that is too slow to go on.`);
  } else {
    const next = held === null ? undefined : done[done.indexOf(held) + 1];
    said.push(`With them your phone ran at ${whole(all.fps)} FPS, with none at ${whole(none.fps)}.`);
    if (held === null) said.push(`It was under ${HOLDS} before the first one came, and that isn’t the animals’ doing.`);
    else if (held.animals === 0) said.push(`Even ${done[1].animals} were too many for ${HOLDS}.`);
    else if (held.times === TIMES[TIMES.length - 1]) said.push(`It held ${held.animals}, five times as many, at ${whole(held.fps)} FPS, and there may be room for more.`);
    else if (held.times !== 1) said.push(`It held ${held.animals} at ${whole(held.fps)} FPS.`);
    else if (next !== undefined) said.push(`${next.animals} were too many: ${whole(next.fps)} FPS.`);
  }
  if (none !== undefined && again !== null && again.fps < none.fps * SLOWER) said.push(`Without any at the end it ran at only ${whole(again.fps)}: your phone had got slower by itself, so a cool one holds more.`);
  if (note !== '') said.push(note);
  return said.join(' ');
}

/** A phone held sideways shows 75 letters without scrolling: twenty for what it is, and six for each number. */
const LABEL = 20, CELL = 6;
const line = (label: string, cells: readonly string[]): string => `  ${label}`.padEnd(LABEL) + cells.map((c) => c.padStart(CELL)).join('');
const named = (times: number): string => (times === 0 ? 'none' : times === 0.25 ? '¼' : times === 0.5 ? '½' : times === 1 ? 'all' : `${times}x`);
const ms = (n: number): string => Math.max(0, n).toFixed(1);
const row = (name: string, value: string): string => `  ${name.padEnd(19)}${value}`;

export interface WildlifeConditions extends StressConditions {
  readonly land: HabitatKind;
}

/** What comes first in the file: the answer. On the card it stands over the table already. */
export const wildlifeHead = (run: Done, { version }: WildlifeConditions, note = ''): string =>
  ['WILDLIFE TEST', `TRADDOMIUM: Dominion of the Ants ${version}`, '', wildlifeHeadline(run).toUpperCase(), ...folded(wildlifeMeans(run, note)), '', ''].join('\n');

/** And all the rest. */
export function wildlifeTable(run: Done, conditions: WildlifeConditions): string {
  const { asks, done, again } = run, { land } = conditions, none = at(run, 0), steps = again === null ? done : [...done, again], all = (what: (s: Step) => string): string[] => steps.map(what), out: string[] = [];
  if (none !== undefined) {
    out.push(
      line('', all((s) => named(s.times))),
      line('Animals', all((s) => String(s.animals))), line('  active', all((s) => whole(s.active))), line('  in view', all((s) => whole(s.inView))),
      line('FPS', all((s) => s.fps.toFixed(1))), line('Low', all((s) => whole(s.low))), line('Longest frame, ms', all((s) => whole(s.longest))),
      '', line('Game’s code, ms', all((s) => ms(s.code))), line('  they think', all((s) => ms(s.think))), line('  they move', all((s) => ms(s.move))), line('  they are drawn', all((s) => (s.times === 0 ? '-' : ms(s.draw - none.draw)))),
      '', line('Triangles, 1000s', all((s) => whole((s.seen + s.shade) / 1000))), line('Draw calls', all((s) => whole(s.draws))),
    );
    if (Math.abs(none.fps - HOLDS) < 1.5) out.push('', ...folded('It ran at 30 FPS without any animals. Low Power Mode holds an iPhone at 30: if it is on, turn it off and run this again.'));
  }
  const crowd = crowdOf(land, asks);
  if (out.length > 0) out.push('');
  out.push(`WHO THEY WERE, ALL ${asks}`);
  for (const { body, called, stands, kinds } of SORTS) {
    const n = crowd.filter((b) => b === body).length;
    if (n > 0) out.push(`  ${String(n).padStart(2)} ${called[n === 1 ? 0 : 1].padEnd(9)}for ${kinds} kinds: ${stands}`);
  }
  const c = conditions, held = most(run);
  out.push('', 'WHAT IT MEANS FOR THE GAME', row('Now', `the ${AWAKE} animals nearest to you are awake, no more`));
  if (held !== null && held.animals > 0) out.push(row('Room here', `for ${held.animals}${held.times === TIMES[TIMES.length - 1] ? ' or more' : ''}, by this test`));
  out.push(
    '', 'WHERE AND HOW',
    row('When', c.when), row('Place', `${c.place}, ${land}, ${c.clock} on the island`), row('Asked for by', 'the creature sheet v0.4, animals to a hectare,'), row('', 'without what it makes of a region'), row('Your ant', c.ant), row('Graphics', c.graphics), row('Textures', c.textures),
    ...c.detail.map(([name, value]) => row(name, value)), row('Screen', c.screen), row('Sharpness', c.sharpness), '',
    ...folded(`Held is ${HOLDS} FPS and more. Each number of animals had ${PACE.settles} seconds to settle and was then timed for ${PACE.counts}. FPS is the average, Low the longest frame in two seconds, as the FPS display shows it. Active are those that think and move; the others are too far off to be seen and are only there, as in the game. Both count as awake. In view are those in the picture and big enough on it to be made out. More than the sheet asks for came only while there were ${LEAST} FPS. The last column is without any again: where it is much slower than the first, the phone itself got slower.`),
  );
  return out.join('\n');
}

/** Words in lines of 75 letters at the most. */
function folded(words: string): string[] {
  const out: string[] = [];
  let now = '';
  for (const word of words.split(' ')) {
    if (now !== '' && now.length + 1 + word.length > 75) {
      out.push(now);
      now = word;
    } else now = now === '' ? word : `${now} ${word}`;
  }
  return [...out, now];
}
