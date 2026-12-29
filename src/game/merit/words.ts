/** WHAT SHE IS TOLD when an animal is down: what she did for it, and what that was worth to her (`Merits.ts`). Pure. */
import type { Happened } from '../life/happenings';
import { insectParts } from '../life/names';
import { CREATURES, isCreature } from '../wild/species';
import type { DoerKind, Way } from './Merits';

const OTHERS: Readonly<Record<DoerKind, string>> = { nestmate: 'nestmates', guardian: 'guardians', player: 'friends', tamed: 'companions' };

/** The words, and what stands beside them. */
export function wordsFor({ prey, xp, why = '', beside = '' }: Happened & { readonly what: 'felled' }): { readonly words: string; readonly gain: string } {
  const species = insectParts(prey)?.species ?? '', name = isCreature(species) ? CREATURES[species].name : 'It', others = Object.hasOwn(OTHERS, beside) ? OTHERS[beside as DoerKind] : 'nestmates';
  const words: Readonly<Record<Way, string>> = {
    own: `${name} brought down`,
    beside: `Fought beside your ${others}`,
    held: `Held it for your ${others}`,
    helped: `Helped your ${others}`,
    called: 'You called for help',
    little: 'You did a little',
    others: `Your ${others} brought down the ${name.toLowerCase()}`,
  };
  return { words: Object.hasOwn(words, why) ? words[why as Way] : words.own, gain: xp > 0 ? `+${xp} XP` : '' };
}
