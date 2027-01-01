/**
 * WHICH KEY DOES WHAT, as everybody agrees on it. Nothing in the game asks for a key by its own name: it asks for one of these, and the player says which keys, mouse
 * buttons and, one day, buttons of a controller that is. Kept on this device (`keys/keys.ts`).
 *
 * Pure.
 */
export const ACTION_IDS = [
  'ahead', 'back', 'left', 'right', 'up', 'down',
  'main', 'sting', 'grip', 'act', 'other', 'hop', 'fly', 'rest', 'travel', 'bag', 'more', 'view', 'inspect', 'faster', 'slower', 'cruise', 'map', 'chat', 'menu',
  'slot-1', 'slot-2', 'slot-3', 'slot-4', 'slot-5', 'slot-6', 'slot-7', 'slot-8', 'slot-9', 'slot-10',
] as const;
export type ActionId = (typeof ACTION_IDS)[number];

/** A `KeyboardEvent.code`, `Mouse0` to `Mouse4`, `WheelUp`, `WheelDown`, or `Pad0` and on for a controller's buttons, as the browser counts them. */
export type KeyCode = string;

export interface KeysBox {
  /** Up to two for each. Empty: none. */
  readonly now: Readonly<Record<ActionId, readonly KeyCode[]>>;
  /** `nth`: the first or the second. Whatever had that key loses it, and is what comes back. */
  bind(action: ActionId, nth: 0 | 1, key: KeyCode | null): ActionId | null;
  /** What this key does, or null. */
  actionOf(key: KeyCode): ActionId | null;
  /** What is written on it: `H`, `Space`, `Right mouse`. '' for none. */
  wordsFor(action: ActionId): string;
  reset(): void;
  onChange(cb: () => void): () => void;
}

/** What the player has in her hands just now. It follows what was used last, unless she said which (`Settings`, Controls). */
export type Hands = 'touch' | 'keys';
