/**
 * WHAT CAN LIE IN A SLOT, as it is to be seen: its picture, its word and how it is with it just now. Of an ability `cockpit.abilities` says that, of what
 * she does besides (`hotbar/contract.ts`) the cockpit itself. Nothing is kept here.
 */
import type { AbilityState } from '../abilities/Abilities';
import { ABILITIES, isAbilityId, type AbilityId } from '../abilities/table';
import type { DeedId, SlotUse } from '../hotbar/contract';
import { cockpit } from './cockpit';
import { ICONS } from './icons';

/** What the button that lies her down would do next. */
export const NEXT = { up: 'Rest', rest: 'Sleep', sleep: 'Get up' } as const;

/** A slot has room for one short word. Left out: the ability's own name. */
const SHORT: Partial<Record<AbilityId, string>> = { call: 'Help', sense: 'Sense' };
const PICTURES: Partial<Record<SlotUse, string>> = { bite: ICONS.bite, grip: ICONS.grip, sting: ICONS.sting, call: ICONS.signal, sense: ICONS.sense, reserve: ICONS.crop, rest: ICONS.rest, travel: ICONS.travel, bag: ICONS.bag };
const DEEDS: Readonly<Record<DeedId, string>> = { reserve: 'Reserve', rest: 'Rest', travel: 'Travel', bag: 'Items' };

export const pictureOfUse = (use: SlotUse): string => PICTURES[use] ?? ICONS.hexagon;
export const wordOfUse = (use: SlotUse): string => (isAbilityId(use) ? SHORT[use] ?? ABILITIES[use].name : DEEDS[use]);

export interface UseNow {
  readonly state: AbilityState;
  readonly word: string;
  /** How much of the ring shows, 0..1: held, left of what she has to wait, or of her stamina while it goes on. */
  readonly ring: number;
  /** How much longer it lasts by itself, 0..1. */
  readonly lasts: number;
  /** Seconds until she can do it again, for one where that is worth counting, or 0. */
  readonly wait: number;
  /** While it goes on her stamina runs out with it, and there isn't much left. */
  readonly low: boolean;
  /** It is what she needs just now. */
  readonly hot: boolean;
  readonly landed: number;
  readonly failed: number;
}

/** Below this share of it her stamina is running out. Shorter waits than this, seconds, are over before one has read them. */
const LOW = 0.2, COUNTS = 1.5;

const deed = (word: string, state: AbilityState): UseNow => ({ state, word, ring: state === 'active' ? 1 : 0, lasts: 1, wait: 0, low: false, hot: false, landed: 0, failed: 0 });

export function nowOf(use: SlotUse): UseNow {
  const { abilities, signals, stamina, repose, reserve, travel, flying } = cockpit;
  if (use === 'rest') return repose === 'up' ? deed(NEXT.up, flying ? 'busy' : 'ready') : deed(NEXT[repose], 'active');
  if (use === 'travel') return deed(DEEDS.travel, travel ? 'ready' : 'far');
  if (use === 'bag') return deed(DEEDS.bag, 'ready');
  if (use === 'reserve') return deed(DEEDS.reserve, reserve === null ? 'far' : 'ready');
  // Out in the world that button opens the wheel, and the call for help is on it (`orders/`). In the tutorial anthill it calls for help.
  if (use === 'call' && signals.isOn) return { ...deed('Signal', signals.isOpen ? 'active' : 'ready'), hot: abilities.now('call').shown && !signals.isOpen };
  const { state, held, cooling, left, lasts, landed, failed } = abilities.now(use), { stop, drain, cooldown } = ABILITIES[use], on = state === 'active';
  return {
    state, word: on && stop !== null ? stop : wordOfUse(use), ring: state === 'holding' ? held : on ? (drain > 0 ? stamina : 1) : state === 'cooling' ? cooling : 0, lasts: on ? lasts : 1,
    wait: state === 'cooling' && (cooldown ?? 0) >= COUNTS ? Math.ceil(left) : 0, low: on && drain > 0 && stamina < LOW, hot: false, landed, failed,
  };
}
