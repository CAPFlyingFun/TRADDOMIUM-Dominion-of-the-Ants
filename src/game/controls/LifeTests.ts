/**
 * TRYING OUT A LIFE: a small group on the DEV page, for her own world only. Growing up takes more than an hour, and nobody
 * can wait for that to see whether a stage looks right.
 *
 * It asks the host like everything else (`Keeper.tryOut`). None of it is kept as a setting: growing faster ends with the
 * next start of the game, since the host begins at 1x every time.
 */
import { HUNTER_KEYS } from '../hunters/acts';
import type { HunterKey } from '../hunters/contract';
import { STAGES, stageOf, startOf, type StageId } from '../life/growth';
import type { Life } from '../life/life';
import type { Trial } from '../net/protocol';
import { CREATURES } from '../wild/species';
import type { Here } from '../wildlife/here';
import { Choices, heading, Press } from './widgets';

export interface LifeTrials {
  readonly life: () => Life;
  readonly tryOut: (what: Trial) => void;
  /** One of these comes to live right before her. */
  readonly brings?: (species: HunterKey) => void;
  /** Who lives where she is (`LivesHere.ts`), or null: she is in a nest. */
  readonly livesHere?: () => Here | null;
}

const SPEEDS = [{ id: '1', label: '1x' }, { id: '20', label: '20x' }] as const;
const FILLS = [{ id: '1', label: 'Fill' }, { id: '0', label: 'Empty' }] as const;
const MORE = [{ id: '1', label: '+1' }, { id: '10', label: '+10' }] as const;

type Speed = (typeof SPEEDS)[number]['id'];
type Fill = (typeof FILLS)[number]['id'];
type More = (typeof MORE)[number]['id'];

/** Puts the group on the page. Returns what brings it up to date when the page is opened. */
export function buildLifeTests(into: HTMLElement, { life, tryOut, brings }: LifeTrials, onResume: () => void): () => void {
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
  // These are something to press and not something that stays chosen, so none of them is ever lit.
  const level = new Choices<More>('Level', MORE, (id) => tryOut({ levels: Number(id) }), 'Gives you points to try Stats with. Only Hatch anew takes the levels away again.');
  const bar = (what: 'food' | 'water', label: string): Choices<Fill> => new Choices<Fill>(label, FILLS, (id) => tryOut({ [what]: Number(id) }));
  const die = new Press('set-die', 'Die now', 'Die', () => {
    onResume();
    tryOut({ die: true });
  }, 'What happens then is the same as when her health runs out.');
  const near = new Choices<HunterKey>('Bring one near', HUNTER_KEYS.map((id) => ({ id, label: CREATURES[id].name })), (species) => {
    onResume();
    brings?.(species);
  }, 'It comes right in front of you, at about your own level, and it goes for you. A spider with a web stays in it, and you come to her. Stand outside.');
  speed.show('1');
  // Five words side by side. And of these there are more with every kind that comes to live here.
  stage.element.classList.add('set-stages');
  near.element.classList.add('set-many');
  into.append(heading('Life'), hatch.element, stage.element, speed.element, level.element, bar('food', 'Food').element, bar('water', 'Water').element, die.element, ...(brings === undefined ? [] : [near.element]));
  return () => stage.show(stageOf(life().growth).id);
}
