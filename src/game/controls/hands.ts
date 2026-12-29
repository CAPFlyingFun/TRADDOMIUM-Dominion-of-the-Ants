/**
 * THUMBS OR KEYS: what the player has in her hands just now, so that a screen without fingers on it isn't full of buttons for them.
 *
 * It goes by what was used last: a key or a controller, or a finger on the glass. A mouse alone changes nothing, for with a mouse the thumbs' own
 * buttons can be pressed too. Or she says which (`touchShown` in `mine.ts`), and then that is it.
 */
import type { Hands } from '../keys/contract';

export const TOUCH_SHOWN = [{ id: 'auto', label: 'Automatic' }, { id: 'always', label: 'Always' }, { id: 'never', label: 'Never' }] as const;
export type TouchShown = (typeof TOUCH_SHOWN)[number]['id'];

export const handsOf = (shown: TouchShown, used: Hands): Hands => (shown === 'auto' ? used : shown === 'always' ? 'touch' : 'keys');

/** Before anything was used: a screen that knows no fingers is a computer's. */
export const firstHands = (): Hands => (navigator.maxTouchPoints === 0 ? 'keys' : 'touch');

/** She is writing something, and a letter is a letter. */
export const isTyping = ({ target }: Event): boolean => target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
/** A button waits for this very key, and Enter presses it. */
export const isOnButton = ({ target }: Event): boolean => target instanceof HTMLButtonElement;
