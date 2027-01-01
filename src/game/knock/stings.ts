/**
 * THE STINGS OF THE FOUR FIRE ANTS (Joshua, 2026-12-31: "species-specific venom profiles"; `data/stings.json`, `docs/STINGS.md`). Each species has two: her SIGNATURE, which keeps the name `sting` so that a hotbar
 * from an older game means what it meant, and a SECOND one of her own. What they do beyond putting an animal to sleep stays apart from the torpor, as health and torpor always have:
 *
 *   lingers   so many points a second for so long after the sting. It is the host that takes them, as a bite does, and it stops the moment the animal is unconscious (Joshua, 2026-12-31)
 *   drains    so much of the breath an animal has, at once. One that has none loses none
 *   slows     it does everything as slowly as a drowsy one does, for so long
 *   marks     scent on it: wherever it goes it leaves a trail that whoever can sense it may follow, faint by the end (`senses/`)
 *
 * WHAT THE WORLD HAS A SAY IN is the same for all of them: `knockPower` scales the torpor, as it always did. HER JAWS scale the torpor, what the prick hurts and what lingers,
 * so a hatchling's sting is a hatchling's.
 *
 * Pure. The server runs this file.
 */
import { type AbilityId } from '../abilities/table';
import { SPECIES_IDS, type SpeciesId } from '../ants/species';
import raw from '../data/stings.json';
import { plain } from '../told';

/** What one sting leaves in an animal beyond torpor. Each lasts for its own seconds (`Ail` in `state.ts`). */
export const AIL_IDS = ['venom', 'festering', 'tired', 'marked'] as const;
export type AilId = (typeof AIL_IDS)[number];

export interface StingRow {
  readonly name: string;
  /** What stands on the button, where there is room for a word and no more. */
  readonly word: string;
  readonly says: string;
  readonly icon: string;
  readonly tint: string;
  /** Points of torpor for a grown Worker's jaws, all of it over `seconds`. */
  readonly torpor: number;
  readonly seconds: number;
  /** Points the prick itself takes. */
  readonly hurts: number;
  readonly lingers?: { readonly points: number; readonly seconds: number };
  readonly drains?: number;
  readonly slows?: number;
  readonly marks?: number;
}

const data = plain(raw) as { readonly shown: { readonly was: number }; readonly stings: Readonly<Record<SpeciesId, Readonly<Record<string, StingRow>>>> };

/** The torpor of the one sting every ant had before there were species. Only her Stats page goes by it. */
export const WAS_WORTH = data.shown.was;

/** The id a species' signature sting has had since there were stings at all. A hotbar that holds it keeps it. */
export const SIGNATURE: AbilityId = 'sting';

const BY_SPECIES = data.stings;
/** Every sting id there is, the signature first. */
export const STING_IDS = Object.freeze([...new Set(SPECIES_IDS.flatMap((id) => Object.keys(BY_SPECIES[id])))]) as readonly AbilityId[];
export const isStingId = (id: string): id is AbilityId => (STING_IDS as readonly string[]).includes(id);

/** Which stings are hers, her signature first. Of a species only a newer version of the game knows: the signature alone. */
export function stingsOf(speciesId: SpeciesId | undefined): readonly AbilityId[] {
  const hers = speciesId === undefined ? undefined : BY_SPECIES[speciesId];
  return hers === undefined ? [SIGNATURE] : (Object.keys(hers) as AbilityId[]);
}

/** What that sting of hers is. Null: it isn't one of hers. */
export function stingRow(speciesId: SpeciesId | undefined, id: AbilityId): StingRow | null {
  return BY_SPECIES[speciesId ?? 'solenopsis-invicta']?.[id] ?? BY_SPECIES['solenopsis-invicta'][id] ?? null;
}

/** Her signature sting, whatever else she has. */
export const signatureOf = (speciesId: SpeciesId | undefined): StingRow => stingRow(speciesId, SIGNATURE) as StingRow;

/** Which of her stings a button is set to (`cockpit.picks.sting`, kept per creature in the hotbar). Whatever isn't one of hers is her signature. */
export const pickedSting = (speciesId: SpeciesId | undefined, picked: string | undefined): AbilityId => {
  const hers = stingsOf(speciesId);
  return hers.find((id) => id === picked) ?? hers[0];
};

/** What a sting that goes on taking from an animal leaves: a Black Imported ant's wound festers, every other one's burns with venom. */
export const woundOf = (id: AbilityId): AilId => (id === 'festerSting' ? 'festering' : 'venom');

/** Which species has it. For the second stings, which belong to one each. */
export const whoseSting = (id: AbilityId): SpeciesId | undefined => SPECIES_IDS.find((species) => Object.hasOwn(BY_SPECIES[species], id));

/**
 * HOW STRONG HER VENOM IS, as her Stats page says it: her signature sting's torpor against the one every ant had before.
 * It is read out of the sting table and stands nowhere else, so tuning a sting moves it by itself (`ants/strengths.ts`).
 */
export const venomTimes = (speciesId: SpeciesId | undefined): number => signatureOf(speciesId).torpor / WAS_WORTH;
