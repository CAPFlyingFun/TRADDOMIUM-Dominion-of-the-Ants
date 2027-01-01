/**
 * WHAT A SPECIES IS BETTER AND WORSE AT, in words: for the page where an ant is made and for her Stats page. All of it is read out of her modifiers (`data/species.json`), so
 * it says what is so and changes with them.
 *
 * HER VENOM is her own since v3.0.113: how strong it is follows from her signature sting (`venomTimes` in `knock/stings.ts`), and stands in no second place. Her two stings are named beside it (`stingWords`).
 * What the game doesn't know yet, `armor`, isn't spoken of. Nobody is promised something that does nothing.
 *
 * Pure.
 */
import { signatureOf, stingsOf, stingRow, venomTimes } from '../knock/stings';
import { MODIFIERS, timesOf, type Modifier, type SpeciesId } from './species';

/** What each is called on the screen. Null: there is nothing in the game it changes. */
const CALLED: Readonly<Record<Modifier, string | null>> = {
  health: 'Health', bite: 'Bite', speed: 'Speed', stamina: 'Stamina', carry: 'Carrying', foodUse: 'Food use', waterUse: 'Water use', armor: null, venom: 'Venom',
};
/** Of these less is the better. */
const IS_USED_UP: readonly Modifier[] = ['foodUse', 'waterUse'];

export interface Strength {
  readonly what: Modifier;
  readonly name: string;
  /** Against others of her caste: `+10%`, `−5%`. */
  readonly by: string;
  readonly better: boolean;
}

/** `+2.5%`, with a minus as wide as the plus. */
export const percentWords = (times: number): string => {
  const percent = Number(((times - 1) * 100).toFixed(1));
  return `${percent < 0 ? '−' : '+'}${Math.abs(percent)}%`;
};

/** What she is best at comes first, and what she pays most with last. None: she is like any other of her caste. */
export function strengthsOf(id: SpeciesId): readonly Strength[] {
  const all = MODIFIERS.flatMap((what) => {
    // Her venom is the one that isn't a modifier: it is how much her own sting is worth against the sting every ant had before there were species.
    const name = CALLED[what], times = what === 'venom' ? venomTimes(id) : timesOf(id, what), more = Math.round((times - 1) * 1000) / 1000;
    return name === null || more === 0 ? [] : [{ what, name, by: percentWords(times), better: IS_USED_UP.includes(what) ? more < 0 : more > 0, much: Math.abs(more) }];
  });
  return all.sort((a, b) => Number(b.better) - Number(a.better) || (a.better ? b.much - a.much : a.much - b.much)).map(({ much: _much, ...strength }) => strength);
}

/** Her stings by name, her signature first: `Venom Sting · Tranquilizing Sting`. */
export const stingWords = (id: SpeciesId): string => stingsOf(id).map((sting) => (stingRow(id, sting) ?? signatureOf(id)).name).join(' · ');

/** All of them in one line, for a page: what she is better at is `is-better`, the rest `is-worse`, and her two stings by name at the end. */
export const strengthsHtml = (id: SpeciesId): string =>
  `${strengthsOf(id).map(({ name, by, better }) => `<span class="${better ? 'is-better' : 'is-worse'}">${name} ${by}</span>`).join('')}<span class="is-sting">${stingWords(id)}</span>`;
