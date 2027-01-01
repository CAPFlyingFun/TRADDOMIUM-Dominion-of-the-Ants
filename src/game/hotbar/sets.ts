/**
 * WHAT EACH CREATURE CAN DO WITH THE PLAYER'S THUMBS: which big buttons it has, what else each of them can be set to, what may lie in its hotbar and what lies there to begin with (Joshua and ChatGPT, 2026-12-31: “Each creature should have its
 * own action set, but reuse the same underlying HUD”). All of it is data. A creature that gets a button here has it on the screen, in the editor and on the keyboard.
 *
 * ONLY WHAT IT CAN REALLY DO IS HERE. What there is a button for isn't in the hotbar as well, so everything has one place.
 *
 *   A NEW CREATURE         is an entry in `SETS`, under the name of its species. Whoever has none has `BEAST`
 *   A SECOND STING         is one more choice in `STINGS`, beside the species it is for. The button has a submenu then by itself, and `cockpit.picks.sting` says which one she wants
 *
 * Where the buttons stand is `controls/places.ts`.
 *
 * Pure.
 */
import { ABILITY_IDS, isPressed, type AbilityId } from '../abilities/table';
import type { SpeciesId } from '../ants/species';
import { DEED_IDS, PAGE_IDS, SLOTS, type SlotUse } from './contract';

/** Her own ant, whatever species and caste: she has one bar and one design, on her feet and on her wings. */
export const ANT = 'ant';

/** Every big button there is. `grab` is Carry. In the air `hop` goes down and `fly` goes up. */
export const BIG_IDS = ['bite', 'sting', 'grip', 'grab', 'hop', 'fly', 'land'] as const;
export type BigId = (typeof BIG_IDS)[number];

/** One of several things a button can do. */
export interface Choice {
  readonly id: string;
  readonly word: string;
  /** For whoever can't see the picture. */
  readonly says: string;
}

export interface ActionSet {
  readonly buttons: readonly BigId[];
  /** Held for a moment, a button asks which of these it shall do. It is only asked where there are two or more. */
  readonly menus: Readonly<Partial<Record<BigId, readonly Choice[]>>>;
  /** What may lie in its slots, and whether her things may. */
  readonly may: readonly SlotUse[];
  readonly items: boolean;
  /** What lies there to begin with. */
  readonly first: readonly SlotUse[];
}

const VENOM: Choice = { id: 'venom', word: 'Sting', says: 'Her venom puts an animal to sleep' };
/** The stings of each species, the usual one first. So far they all have the same one. */
export const STINGS: Readonly<Record<SpeciesId, readonly Choice[]>> = {
  'solenopsis-invicta': [VENOM],
  'solenopsis-xyloni': [VENOM],
  'solenopsis-geminata': [VENOM],
  'solenopsis-richteri': [VENOM],
};
const stingsOf = (species: string | undefined): readonly Choice[] => (STINGS as Readonly<Partial<Record<string, readonly Choice[]>>>)[species ?? ''] ?? [VENOM];

/** Into her jaws, or into her inventory. What she has in her jaws a tap puts down either way. */
const LOADS: readonly Choice[] = [{ id: 'carry', word: 'Carry', says: 'Pick things up in your jaws' }, { id: 'collect', word: 'Collect', says: 'Put things in your inventory' }];

const HER_BUTTONS: readonly BigId[] = ['bite', 'sting', 'grip', 'grab', 'hop'];
const hasButton = (id: AbilityId): boolean => (HER_BUTTONS as readonly string[]).includes(id);
const HER_BAR: readonly SlotUse[] = [...ABILITY_IDS.filter((id) => isPressed(id) && !hasButton(id)), ...DEED_IDS, ...PAGE_IDS];

const HERS: ActionSet = {
  buttons: HER_BUTTONS, menus: { grab: LOADS }, may: HER_BAR, items: true,
  first: ['sense', 'call', 'reserve', 'rest', 'travel', 'bag', 'map', 'journal', 'stats'],
};

/** An animal of hers that has no entry of its own: its bite, and a leap if it leaps. Her orders, her inventory and the pages are there whoever she moves. */
const BEAST: ActionSet = { buttons: ['bite', 'hop'], menus: {}, may: ['call', 'bag', ...PAGE_IDS], items: false, first: ['call', 'bag', 'map', 'journal', 'stats'] };

/** By the species of the animal. What one of them can do besides comes with its buttons (v3.0.113). */
const SETS: Readonly<Partial<Record<string, ActionSet>>> = {};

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
  const beast = SETS[creature] ?? BEAST;
  const set: ActionSet = creature === ANT ? { ...HERS, buttons: wings ? [...HERS.buttons, 'fly', 'land'] : HERS.buttons, menus: { ...HERS.menus, sting: stingsOf(species) } } : leaps ? beast : { ...beast, buttons: beast.buttons.filter((id) => id !== 'hop') };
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
