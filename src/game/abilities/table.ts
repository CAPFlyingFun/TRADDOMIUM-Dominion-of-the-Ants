/**
 * WHAT AN ANT CAN DO, as a table (`data/abilities.json`): one entry for each ability, under the name everything knows it by. The buttons,
 * the keys, one day the slots of a hotbar, the fight and the host all go by that name and by nothing else.
 *
 * The table says only what an ability IS. Where she is with it just now is `Abilities.ts`, what comes of it is up to whoever carries it out
 * (`fight/`), and whether it was right the host says (`Referee.ts`).
 *
 * `ready: false`: the game can't do it yet. It shows nowhere, and the host turns it down. A number that is null hasn't been decided.
 *
 * Pure. The server runs this file.
 */
import { ANT_KINDS, type AntKindId, type Living } from '../ants/kinds';
import { abilitiesOf } from '../ants/species';
import table from '../data/abilities.json';
import { startOf, type StageId } from '../life/growth';
import type { WorldSettings } from '../settings';

/** What of her it is done with. */
export const CATEGORIES = ['mandibles', 'abdomen', 'antennae', 'legs', 'wings', 'special', 'communication', 'passive'] as const;
export type Category = (typeof CATEGORIES)[number];

/** `tap`: at once. `hold`: once it has been held long enough. `charge`: the longer, the stronger, when it is let go of. `toggle`: on, and off again. */
export const PRESSES = ['tap', 'hold', 'charge', 'toggle'] as const;
export type Press = (typeof PRESSES)[number];

export type AbilityId = keyof typeof table;

export interface Ability {
  /** What stands on its button, and what stands there while it goes on: the next press then stops it. Null: it doesn't go on. */
  readonly name: string;
  /** What it does, in plain words, for the Abilities page. */
  readonly says: string;
  readonly stop: string | null;
  readonly category: Category;
  /** Something a real ant can do, or something out of a story. */
  readonly nature: 'natural' | 'fantasy';
  /** Null: nobody presses it. A passive trait counts for as long as it is equipped, and lies in no slot. There is none yet. */
  readonly press: Press | null;
  /** A tap that is held does it again and again, as often as it can be done. */
  readonly repeats: boolean;
  /** Seconds it has to be held. For Grip the world has the last word (`gripTime` in `settings.ts`, which begins with this). */
  readonly hold: number;
  /** Does it work while she holds on to something? */
  readonly gripping: boolean;
  /**
   * What it takes each time, and what it takes a second for as long as it goes on, as shares of the 100 points of stamina every caste has: of a longer bar it is a smaller one
   * (`ants/stamina.ts`). And the least she needs for it, as a share of her own.
   */
  readonly stamina: number | null;
  readonly drain: number;
  readonly needs: number | null;
  /** Seconds until she can do it again. */
  readonly cooldown: number | null;
  /** How far it reaches: body lengths, and the least, cm. Null: it needs nothing in reach, or that isn't decided. */
  readonly range: number | null;
  readonly least: number;
  /** Points, for a grown worker, and how many seconds what it does goes on. */
  readonly damage: number | null;
  readonly duration: number | null;
  /** Who can do it, and from which stage of her life on. */
  readonly kinds: readonly AntKindId[];
  readonly from: StageId;
  /** She has to have learned it first; and only somebody with a stinger can. */
  readonly unlock: boolean;
  readonly stinger: boolean;
  readonly ready: boolean;
}

export const ABILITIES = table as Readonly<Record<AbilityId, Ability>>;
export const ABILITY_IDS = Object.freeze(Object.keys(ABILITIES)) as readonly AbilityId[];
export const isAbilityId = (value: unknown): value is AbilityId => typeof value === 'string' && Object.hasOwn(ABILITIES, value);

/** Is it hers to do, by her caste, her species and how grown she is? Nothing can be learned yet. */
export function isHers({ kind, growth, speciesId }: Living, id: AbilityId): boolean {
  const { ready, unlock, stinger, kinds, from, nature } = ABILITIES[id], { gives, lacks } = abilitiesOf(speciesId, nature);
  return ready && !unlock && (!stinger || ANT_KINDS[kind].stinger === true) && (kinds.includes(kind) || gives.includes(id)) && !lacks.includes(id) && growth >= startOf(from);
}

/** Is it something she does, so that a slot can hold it? */
export const isPressed = (id: AbilityId): boolean => ABILITIES[id].press !== null;

/** Does the world allow it? What a real ant can do it always does. */
export const isAllowed = (id: AbilityId, { fantasyAbilities }: Pick<WorldSettings, 'fantasyAbilities'>): boolean => ABILITIES[id].nature === 'natural' || fantasyAbilities > 0;

/** How near to her jaws it has to be, cm, for somebody so long. */
export const reachOf = (id: AbilityId, length: number): number => Math.max(ABILITIES[id].least, (ABILITIES[id].range ?? 0) * length);
