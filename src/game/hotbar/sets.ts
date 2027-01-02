/**
 * WHAT EACH CREATURE CAN DO WITH THE PLAYER'S THUMBS: which big buttons it has, what else each of them can be set to, what may lie in its hotbar and what lies there to begin with (Joshua and ChatGPT, 2026-12-31: “Each creature should have its
 * own action set, but reuse the same underlying HUD”). All of it is data. A creature that gets a button here has it on the screen, in the editor and on the keyboard.
 *
 * ONLY WHAT IT CAN REALLY DO IS HERE. What there is a button for isn't in the hotbar as well, so everything has one place.
 *
 *   A NEW CREATURE         is an entry in `SETS`, under the name of its species. Whoever has none has `BEAST`
 *   ITS OWN DEEDS          are its `deeds`: what the button in that place does, its word and its sign. The main one is always in the biggest place, where an ant has Bite
 *   ONE THAT CARRIES       has Carry as well, for the player's own ant: whoever can take her up by `control/hold.ts`, and nobody is named here for it
 *   ONE THAT FLIES         is built with `flies`: its main deed in the middle, and round it Ascend, Take off, Land and Descend in the same places for all of them (`FLYING` in `places.ts`)
 *   A SECOND STING         is one more choice in `STINGS`, beside the species it is for. The button has a submenu then by itself, and `cockpit.picks.sting` says which one she wants
 *
 * Where the buttons stand is `controls/places.ts`.
 *
 * Pure.
 */
import { ABILITY_IDS, isPressed, type AbilityId } from '../abilities/table';
import { SPECIES_IDS, type SpeciesId } from '../ants/species';
import { canHold } from '../control/hold';
import { isStingId, stingRow, stingsOf as stingsHers, type StingRow } from '../knock/stings';
import { DEED_IDS, PAGE_IDS, SLOTS, type SlotUse } from './contract';

/** Her own ant, whatever species and caste: she has one bar and one design, on her feet and on her wings. */
export const ANT = 'ant';

/** Every big button there is. `grab` is Carry. In the air `hop` goes down and `fly` goes up. */
export const BIG_IDS = ['bite', 'sting', 'grab', 'hop', 'fly', 'land'] as const;
export type BigId = (typeof BIG_IDS)[number];

/** One of several things a button can do. */
export interface Choice {
  readonly id: string;
  readonly word: string;
  /** For whoever can't see the picture. */
  readonly says: string;
  /** Its sign (`controls/icons.ts`) and its colour. Left out: the sign of the button it is under. */
  readonly icon?: string;
  readonly tint?: string;
}

/** What an animal the player goes about as does, with the button that stands there. */
export interface Deed {
  /** `main`: its own attack, or what it has instead of one. `shakes`: off with whoever is at its sides. */
  readonly does: 'main' | 'shakes';
  readonly word: string;
  /** For whoever can't see the picture, and for the editor. */
  readonly says: string;
  readonly icon: string;
}

export interface ActionSet {
  readonly buttons: readonly BigId[];
  /** What some of them do that isn't what they are called. Left out: an ant's own. */
  readonly deeds?: Readonly<Partial<Record<BigId, Deed>>>;
  /** It flies, and its buttons stand as those of all who do (`controls/places.ts`). The Flyer ant has her own places. */
  readonly flies?: true;
  /** Held for a moment, a button asks which of these it shall do. It is only asked where there are two or more. */
  readonly menus: Readonly<Partial<Record<BigId, readonly Choice[]>>>;
  /** What may lie in its slots, and whether her things may. */
  readonly may: readonly SlotUse[];
  readonly items: boolean;
  /** What lies there to begin with. */
  readonly first: readonly SlotUse[];
}

/** The stings of each species, her signature first, out of the one table there is for them (`knock/stings.ts`). */
export const STINGS: Readonly<Record<SpeciesId, readonly Choice[]>> = Object.freeze(Object.fromEntries(SPECIES_IDS.map((species) => [species, stingChoices(species)]))) as Readonly<Record<SpeciesId, readonly Choice[]>>;

function stingChoices(species: SpeciesId | undefined): readonly Choice[] {
  return stingsHers(species).map((id) => {
    const { name, word, says, icon, tint } = stingRow(species, id) as StingRow;
    // The button has room for a word; the whole name is what she hears and reads elsewhere.
    return { id, word, says: `${name}. ${says}`, icon, tint };
  });
}
const stingsOf = (species: string | undefined): readonly Choice[] => STINGS[species as SpeciesId] ?? stingChoices(undefined);

/** Into her jaws, or into her inventory. What she has in her jaws a tap puts down either way. */
const LOADS: readonly Choice[] = [{ id: 'carry', word: 'Carry', says: 'Pick things up in your jaws' }, { id: 'collect', word: 'Collect', says: 'Put things in your inventory' }];

/** Two for a fight and no third: holding on she does by herself (Joshua, 2027-01-01; `fight/attach.ts`). */
const HER_BUTTONS: readonly BigId[] = ['bite', 'sting', 'grab', 'hop'];
const hasButton = (id: AbilityId): boolean => (HER_BUTTONS as readonly string[]).includes(id);
const HER_BAR: readonly SlotUse[] = [...ABILITY_IDS.filter((id) => isPressed(id) && !hasButton(id)), ...DEED_IDS, ...PAGE_IDS];

const HERS: ActionSet = {
  buttons: HER_BUTTONS, menus: { grab: LOADS }, may: HER_BAR, items: true,
  first: ['sense', 'call', 'reserve', 'rest', 'travel', 'bag', 'map', 'journal', 'stats'],
};

/** An animal of hers that has no entry of its own: its bite, and a leap if it leaps. Her orders, her inventory and the pages are there whoever she moves. */
const BEAST: ActionSet = { buttons: ['bite', 'hop'], menus: {}, may: ['call', 'bag', ...PAGE_IDS], items: false, first: ['call', 'bag', 'map', 'journal', 'stats'] };

/** On foot, with an attack of its own: as it really goes for somebody (`RUSHES` in `hunters/acts.ts`, `ways` in `data/hunters.json`). */
const attacks = (word: string, says: string, icon: string, more: Readonly<Partial<Record<BigId, Deed>>> = {}): ActionSet => ({ ...BEAST, buttons: ['bite', ...(Object.keys(more) as BigId[]), 'hop'], deeds: { bite: { does: 'main', word, says, icon }, ...more } });
const flies = (main: Deed): ActionSet => ({ ...BEAST, buttons: ['bite', 'fly', 'land'], deeds: { bite: main }, flies: true });

/**
 * By the species of the animal. ONLY WHAT IT REALLY DOES (Joshua, 2026-12-31). So none of them has Silk: one that is somebody's has no web, and a spider has silk for whoever hangs in hers. And only the beetle can shake somebody off: it throws
 * whoever stands right at its sides. On a spider's back there is never anybody but ants, and those are her own.
 */
const SETS: Readonly<Partial<Record<string, ActionSet>>> = {
  'jumping-spider': attacks('Pounce', 'Leap and bite', 'pounce'),
  'stag-beetle': attacks('Charge', 'Charge and toss', 'charge', { sting: { does: 'shakes', word: 'Shake off', says: 'Shake off whoever is at its sides', icon: 'shake' } }),
  'wolf-spider': attacks('Charge', 'Charge and bite', 'charge'),
  'cane-spider': attacks('Dart', 'Dart and bite', 'dart'),
  // She darts only over her own sheet. Away from it she walks up to somebody.
  'grass-spider': attacks('Bite', 'Drum and bite', 'jaws'),
  'ant-mimic': attacks('Lunge', 'Lunge and bite', 'lunge'),
  'black-widow': attacks('Lunge', 'Lunge and bite', 'lunge'),
  'orb-weaver': attacks('Bite', 'Rear up and bite', 'jaws'),
  'cellar-spider': attacks('Bite', 'Whirl and bite', 'jaws'),
  housefly: flies({ does: 'main', word: 'Feed', says: 'Go to something to eat right here', icon: 'feed' }),
};

/** What there is to know of whoever the player moves. `wings`: she has some, whether they carry her yet or not. `leaps`: it does when it is asked to. */
export interface Creature {
  readonly creature: string;
  readonly species?: string;
  readonly wings?: boolean;
  readonly leaps?: boolean;
}

const known = new Map<string, ActionSet>();

/** Everything about whoever it is. The same object as long as nothing about her changes. */
export function setOf({ creature, species = '', wings = false, leaps = false }: Creature): ActionSet {
  const key = creature === ANT ? `${ANT} ${species} ${wings}` : `${creature} ${leaps}`, was = known.get(key);
  if (was !== undefined) return was;
  const its = SETS[creature] ?? BEAST, beast: ActionSet = canHold(creature) && !its.buttons.includes('grab') ? { ...its, buttons: [...its.buttons.filter((id) => id !== 'hop'), 'grab', ...its.buttons.filter((id) => id === 'hop')] } : its;
  // Of the stings only her own may lie in a slot: another species' venom is nothing she has.
  const hers: ActionSet = { ...HERS, may: HERS.may.filter((use) => !isStingId(use as AbilityId) || stingsHers(species as SpeciesId).includes(use as AbilityId)) };
  const set: ActionSet = creature === ANT ? { ...hers, buttons: wings ? [...hers.buttons, 'fly', 'land'] : HERS.buttons, menus: { ...HERS.menus, sting: stingsOf(species) } } : leaps ? beast : { ...beast, buttons: beast.buttons.filter((id) => id !== 'hop') };
  known.set(key, set);
  return set;
}

/** What this button can be set to, or null: it does one thing. */
export function menuOf({ menus }: ActionSet, button: string): readonly Choice[] | null {
  const all = menus[button as BigId];
  return all === undefined || all.length < 2 ? null : all;
}
/** Which of them it is set to. */
export const pickOf = (set: ActionSet, picks: Readonly<Record<string, string>>, button: BigId): string => {
  const all = set.menus[button] ?? [];
  return (all.find(({ id }) => id === picks[button]) ?? all[0])?.id ?? '';
};

/** All ten slots of it to begin with. */
export const firstSlots = ({ first }: ActionSet): readonly (SlotUse | null)[] => Object.freeze(Array.from({ length: SLOTS }, (_, i) => first[i] ?? null));
