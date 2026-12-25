/**
 * TRYING OUT A LIFE: a small group on the DEV page, for her own world only. Growing up takes more than an hour, and nobody
 * can wait for that to see whether a stage looks right.
 *
 * It asks the host like everything else (`Keeper.tryOut`). None of it is kept as a setting: growing faster ends with the
 * next start of the game, since the host begins at 1x every time.
 */
import { STAGES, stageOf, startOf, type StageId } from '../life/growth';
import type { Life } from '../life/life';
import type { Trial } from '../net/protocol';
import { Choices, heading, Press } from './widgets';

export interface LifeTrials {
  readonly life: () => Life;
  readonly tryOut: (what: Trial) => void;
}

const SPEEDS = [{ id: '1', label: '1x' }, { id: '20', label: '20x' }] as const;
const FILLS = [{ id: '1', label: 'Fill' }, { id: '0', label: 'Empty' }] as const;

type Speed = (typeof SPEEDS)[number]['id'];
type Fill = (typeof FILLS)[number]['id'];

/** Puts the group on the page. Returns what brings it up to date when the page is opened. */
export function buildLifeTests(into: HTMLElement, { life, tryOut }: LifeTrials, onResume: () => void): () => void {
  const hatch = new Press('set-hatch', 'Hatch anew', 'Hatch', () => {
    onResume();
    tryOut({ hatch: true });
  }, 'Begins again as a hatchling beside the queen, at level 1. Your world stays as it is. Adult, below, makes her big again.');
  const stage = new Choices<StageId>('Stage', STAGES.map(({ id, name }) => ({ id, label: name })), (id) => {
    tryOut({ growth: startOf(id) });
    stage.show(id);
  }, 'She is as big as when this stage begins. She grows into it over a second or two.');
  const speed = new Choices<Speed>('Growing', SPEEDS, (id) => {
    tryOut({ growing: Number(id) });
    speed.show(id);
  }, 'Only while she has more than a third of food and water. Back to 1x with the next start of the game.');
  // Something to press and not something that stays chosen, so neither is ever lit.
  const bar = (what: 'food' | 'water', label: string): Choices<Fill> => new Choices<Fill>(label, FILLS, (id) => tryOut({ [what]: Number(id) }));
  const die = new Press('set-die', 'Die now', 'Die', () => {
    onResume();
    tryOut({ die: true });
  }, 'What happens then is the same as when her health runs out.');
  speed.show('1');
  // Five words side by side.
  stage.element.classList.add('set-stages');
  into.append(heading('Life'), hatch.element, stage.element, speed.element, bar('food', 'Food').element, bar('water', 'Water').element, die.element);
  return () => stage.show(stageOf(life().growth).id);
}
