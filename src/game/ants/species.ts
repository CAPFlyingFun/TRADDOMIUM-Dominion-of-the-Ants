/**
 * WHAT SPECIES OF ANT THERE ARE, and what is particular to each. This is the one place for it: the character page, her numbers, what she can do and
 * how she looks all ask here. A new species is an entry in `data/species.json` and nothing else.
 *
 * FOUR THINGS SAY WHO SHE IS, and none of them follows from another (Joshua, 2026-12-28):
 *
 *   species   `speciesId`, this file. She has it for life, and it belongs to a group of related ones
 *   caste     `AntKindId` in `kinds.ts`: Worker, Soldier or Flyer. Called `kind` nearly everywhere
 *   stage     how grown she is, `life/growth.ts`
 *   look      the colours she wears, `looks.ts`. A species has colours of its own, which she wears as long as there is nothing else to choose
 *
 * HOW HER NUMBERS COME ABOUT: what her caste has at her stage, times her species' modifier, times what her level points have made of it (`life/stats.ts`). A modifier
 * of 1 changes nothing. The four sets are the ones that came out even in the balance study: any two of them are a match for each other, and each has something she is
 * best at and something she pays for (`balance/REPORT.md`; approved by Joshua and ChatGPT, 2026-12-28). Changed, they are fought out there again first. `armor` and
 * `venom` have nothing to change yet: the game knows neither, and nothing on the screen speaks of them.
 *
 * Pure. The server runs this file.
 */
import type { AbilityId } from '../abilities/table';
import data from '../data/species.json';
import type { AntKindId } from './kinds';
import type { LookId } from './looks';

export type GroupId = keyof typeof data.groups;
/** Genus and species, as science has them. It stands in saves, so one that has been given is never changed. */
export type SpeciesId = keyof typeof data.species;

/** What a species can be better or worse at. `foodUse`, `waterUse`: how fast she uses up what is in her, so less than 1 is the better. */
export const MODIFIERS = ['health', 'armor', 'bite', 'venom', 'speed', 'stamina', 'carry', 'foodUse', 'waterUse'] as const;
export type Modifier = (typeof MODIFIERS)[number];

/** Over and above what her caste can do, and what she can't although her caste can. */
export interface OwnAbilities {
  readonly gives: readonly AbilityId[];
  readonly lacks: readonly AbilityId[];
}

export interface Species {
  readonly group: GroupId;
  readonly name: string;
  /** Without what all of its group are called. */
  readonly short: string;
  readonly latin: string;
  readonly says: string;
  /** She lives there in truth. The others came to this island in the game alone. */
  readonly inHawaii: boolean;
  readonly castes: readonly AntKindId[];
  /** The colours that are hers by nature. */
  readonly look: LookId;
  readonly modifiers: Readonly<Partial<Record<Modifier, number>>>;
  readonly abilities: Readonly<Record<'natural' | 'fantasy', OwnAbilities>>;
}

/** `one`: what a single one of them is called, whose species nobody has said. */
export const GROUPS: Readonly<Record<GroupId, { readonly name: string; readonly one: string; readonly says: string }>> = Object.freeze(data.groups);
export const GROUP_IDS = Object.freeze(Object.keys(GROUPS)) as readonly GroupId[];
export const SPECIES = Object.freeze(data.species) as Readonly<Record<SpeciesId, Species>>;
export const SPECIES_IDS = Object.freeze(Object.keys(SPECIES)) as readonly SpeciesId[];

/** Whoever nobody has said it of: every ant from before there were species, and the one a new character begins with. */
export const FIRST_SPECIES: SpeciesId = 'solenopsis-invicta';

export const isSpeciesId = (v: unknown): v is SpeciesId => typeof v === 'string' && Object.hasOwn(SPECIES, v);
export const speciesIn = (group: GroupId): readonly SpeciesId[] => SPECIES_IDS.filter((id) => SPECIES[id].group === group);

/** How many times what others of her caste have. 1 for whoever nobody has said it of. Her numbers are put together in `life/stats.ts`; besides that only her speed (`kinds.ts`) and what she uses up (`life/needs.ts`) ask here. */
export const timesOf = (speciesId: SpeciesId | undefined, what: Modifier): number => (speciesId === undefined ? 1 : SPECIES[speciesId].modifiers[what] ?? 1);

const NOTHING_OF_HER_OWN: OwnAbilities = Object.freeze({ gives: Object.freeze([]), lacks: Object.freeze([]) });
export const abilitiesOf = (speciesId: SpeciesId | undefined, nature: 'natural' | 'fantasy'): OwnAbilities => (speciesId === undefined ? NOTHING_OF_HER_OWN : SPECIES[speciesId].abilities[nature]);

/** Up to v3.0.71 there was a colour to choose and no species. Each of the four has become one, and this is which. For good: old saves are read by it. */
const ONCE_A_COLOUR: Readonly<Record<LookId, SpeciesId>> = Object.freeze({
  natural: 'solenopsis-invicta', copper: 'solenopsis-xyloni', mahogany: 'solenopsis-geminata', dark: 'solenopsis-richteri',
});
export const speciesOfColour = (colour: LookId | undefined): SpeciesId => (colour === undefined ? FIRST_SPECIES : ONCE_A_COLOUR[colour]);
