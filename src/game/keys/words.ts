/**
 * WHAT EVERY ACTION IS CALLED where the player says which key does it, and in what order. Everything in `contract.ts` is in here once.
 *
 * Pure.
 */
import type { ActionId } from './contract';

export const ACTION_WORDS: Readonly<Record<ActionId, string>> = {
  ahead: 'Go ahead', back: 'Go back', left: 'Go left', right: 'Go right', up: 'Up, in the air', down: 'Down, in the air',
  hop: 'Hop', fly: 'Fly and land', faster: 'Faster', slower: 'Slower', cruise: 'Movement lock', rest: 'Rest, sleep, get up',
  main: 'Bite', sting: 'Sting', grip: 'Grip, held', act: 'Eat, drink, collect and so on', other: 'Carry or drop', travel: 'Travel', bag: 'Inventory', more: 'More actions', view: 'View', inspect: 'Look closer', map: 'Map', chat: 'Chat, in a room', menu: 'Menu',
  'slot-1': 'Slot 1', 'slot-2': 'Slot 2', 'slot-3': 'Slot 3', 'slot-4': 'Slot 4', 'slot-5': 'Slot 5', 'slot-6': 'Slot 6', 'slot-7': 'Slot 7', 'slot-8': 'Slot 8', 'slot-9': 'Slot 9', 'slot-10': 'Slot 10',
};

export const ACTION_GROUPS: readonly { readonly label: string; readonly actions: readonly ActionId[] }[] = [
  { label: 'Moving', actions: ['ahead', 'back', 'left', 'right', 'hop', 'fly', 'up', 'down', 'faster', 'slower', 'cruise', 'rest'] },
  { label: 'Doing', actions: ['main', 'sting', 'grip', 'act', 'other', 'travel', 'bag', 'more', 'view', 'inspect', 'map', 'chat', 'menu'] },
  { label: 'Hotbar', actions: ['slot-1', 'slot-2', 'slot-3', 'slot-4', 'slot-5', 'slot-6', 'slot-7', 'slot-8', 'slot-9', 'slot-10'] },
];
