/**
 * WHAT CAN LIE IN A SLOT, as it is to be seen: its picture, its word and how it is with it just now. Of an ability `cockpit.abilities` says that, of what
 * she does besides, of the pages and of her things (`hotbar/contract.ts`) the cockpit itself. Nothing is kept here.
 */
import type { AbilityState } from '../abilities/Abilities';
import { ABILITIES, isAbilityId, type AbilityId } from '../abilities/table';
import { isItem, isPage, itemOf } from '../hotbar/bar';
import type { DeedId, PageId, SlotUse } from '../hotbar/contract';
import { pictureOfLook } from '../map/pictured';
import { nameOfHeap } from './BagPage';
import { cockpit } from './cockpit';
import { ICONS } from './icons';
import { PAINTED } from './painted';

/** What the button that lies her down would do next. */
export const NEXT = { up: 'Rest', rest: 'Sleep', sleep: 'Get up' } as const;

/** A slot has room for one short word. Left out: the ability's own name. */
const SHORT: Partial<Record<AbilityId, string>> = { call: 'Help', sense: 'Sense' };
const PICTURES: Partial<Record<SlotUse, string>> = {
  bite: ICONS.jaws, grip: ICONS.clasp, sting: ICONS.sting, call: ICONS.signal, sense: ICONS.sense, reserve: ICONS.crop, rest: ICONS.rest, travel: ICONS.travel, bag: ICONS.bag,
  map: ICONS.map, journal: ICONS.book, stats: ICONS.stats, abilities: ICONS.points, chat: ICONS.chat, settings: ICONS.gear, edit: ICONS.arrange,
};
const WORDS: Readonly<Record<DeedId | PageId, string>> = { reserve: 'Reserve', rest: 'Rest', travel: 'Travel', bag: 'Inventory', map: 'Map', journal: 'Journal', stats: 'Stats', abilities: 'Abilities', chat: 'Chat', settings: 'Settings', edit: 'Controls' };

export const pictureOfUse = (use: SlotUse): string => {
  const item = itemOf(use);
  return item === null ? PICTURES[use] ?? ICONS.hexagon : `<img alt="" src="${PAINTED[pictureOfLook(item.look)]}" draggable="false">`;
};
/** The same as it stands on a slot. No word there may ever be cut off, so what is too long for one has a shorter word (`tests/game/slotWords.test.ts` measures them all). */
const ON_SLOT: Partial<Record<SlotUse, string>> = { bag: 'Items' };
export const slotWordOf = (use: SlotUse): string => ON_SLOT[use] ?? wordOfUse(use);
/** What it is called in full, in a message or read aloud. */
export const wordOfUse = (use: SlotUse): string => {
  const item = itemOf(use);
  return item !== null ? nameOfHeap(item) : isAbilityId(use) ? SHORT[use] ?? ABILITIES[use].name : WORDS[use as DeedId | PageId];
};

/** In the tutorial anthill there is no word of her inventory until its lesson comes: a slot with it looks empty. */
export const isHushed = (use: SlotUse): boolean => !cockpit.hasBag && (use === 'bag' || isItem(use));
/** Is there any use for it in this game, just now? There is no chat in a world of her own. */
export const isThere = (use: SlotUse): boolean => !isHushed(use) && (!isPage(use) || cockpit.pages.includes(use));

export interface UseNow {
  readonly state: AbilityState;
  /** What stands on it, and what is read aloud, if that is something else. */
  readonly word: string;
  readonly said?: string;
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
  /** So many of them she has, or null: that isn't counted. */
  readonly count: number | null;
}

/** Below this share of it her stamina is running out. Shorter waits than this, seconds, are over before one has read them. */
const LOW = 0.2, COUNTS = 1.5;

const deed = (word: string, state: AbilityState, count: number | null = null): UseNow => ({ state, word, ring: state === 'active' ? 1 : 0, lasts: 1, wait: 0, low: false, hot: false, landed: 0, failed: 0, count });

export function nowOf(use: SlotUse): UseNow {
  const { abilities, signals, stamina, repose, reserve, travel, flying } = cockpit;
  if (use === 'rest') return repose === 'up' ? deed(NEXT.up, flying ? 'busy' : 'ready') : deed(NEXT[repose], 'active');
  if (use === 'travel') return deed(WORDS.travel, travel ? 'ready' : 'far');
  if (use === 'bag') return { ...deed(slotWordOf('bag'), 'ready'), said: WORDS.bag };
  if (use === 'reserve') return deed(WORDS.reserve, reserve === null ? 'far' : 'ready');
  if (isPage(use)) return deed(WORDS[use], isThere(use) ? 'ready' : 'far');
  if (isItem(use)) {
    const count = cockpit.items.get(use) ?? 0;
    return deed(wordOfUse(use), count > 0 ? 'ready' : 'far', count);
  }
  // On an animal, or going about as one, it is that one that bites.
  if (use === 'bite' && cockpit.steers !== null) return deed(ABILITIES.bite.name, cockpit.steers.near ? 'ready' : 'far');
  // Out in the world that button opens the wheel, and the call for help is on it (`orders/`). In the tutorial anthill it calls for help.
  if (use === 'call' && signals.isOn) return { ...deed('Signal', signals.isOpen ? 'active' : 'ready'), hot: abilities.now('call').shown && !signals.isOpen };
  const id = use as AbilityId, { state, held, cooling, left, lasts, landed, failed } = abilities.now(id), { stop, drain, cooldown } = ABILITIES[id], on = state === 'active';
  return {
    state, word: on && stop !== null ? stop : wordOfUse(use), ring: state === 'holding' ? held : on ? (drain > 0 ? stamina : 1) : state === 'cooling' ? cooling : 0, lasts: on ? lasts : 1,
    wait: state === 'cooling' && (cooldown ?? 0) >= COUNTS ? Math.ceil(left) : 0, low: on && drain > 0 && stamina < LOW, hot: false, landed, failed, count: null,
  };
}
