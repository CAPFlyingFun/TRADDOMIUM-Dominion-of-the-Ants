/**
 * WHERE THE CHAT'S PANEL STANDS: at the left, beside its button and under her portrait, and no lower than the joystick begins, or on a small phone than the middle of that, so that she can go on walking with it open.
 * With the phone's keyboard up it is what fits between that and her portrait: the line she writes right over the keys, and over it the last of what was said.
 *
 * Pure.
 */
import type { Room } from './room';

/** As wide as this share of the glass, and never less or more than these, points. */
const WIDE = { share: 0.37, least: 262, most: 372 };
/** With less than this under her portrait it goes on over the stick. And it is never higher than this. Of the stick the middle is as wide as this share of all of it. */
const ENOUGH = 176, HIGHEST = 430, MIDDLE = 0.38;
/** From the edge of the glass, from the camera, and from whatever it stands beside. */
const EDGE = 10, APART = 5;
/** Its button counts as one at the edge when it ends no farther in than this. */
const AT_EDGE = 90;
/** Over the keys: as high as that, or lower where it would lie on her portrait, but no less than this. So far from them, and from the top. */
const LIFTED = 122, LOWEST = 86, OVER = 3;
/** What stands beside it at the top is no wider than that, needs this much, and is about so high. */
const BESIDE = { most: 350, least: 150, high: 110 };

export interface ChatRoom {
  readonly glass: { readonly wide: number; readonly high: number };
  /** So far in from the left the camera reaches, or 0. */
  readonly camera: number;
  /** What is on the glass just now. Null: it isn't. */
  readonly button: Room | null;
  readonly portrait: Room | null;
  readonly stick: Room | null;
  /** The bars, the hotbar, the speed: whatever stands along the lower edge. */
  readonly low: readonly Room[];
}

/** Without a keyboard. */
export function chatRoom({ glass: { wide, high }, camera, button, portrait, stick, low }: ChatRoom): Room {
  const isBeside = button !== null && button.right <= AT_EDGE && button.top < high * 0.7;
  const left = Math.max(EDGE, camera + APART, isBeside ? button.right + APART : 0), right = left + Math.min(WIDE.most, Math.max(WIDE.least, wide * WIDE.share), wide - left - EDGE);
  const top = portrait !== null && portrait.left < right && portrait.bottom < high * 0.3 ? portrait.bottom + APART : EDGE;
  const over = (room: Room): boolean => room.left < right && room.right > left && room.top > top + ENOUGH;
  const free = Math.min(high - EDGE, ...low.filter(over).map((r) => r.top - APART)), ends = [free];
  if (stick !== null && stick.left < right && stick.right > left) ends.unshift(stick.top - APART, (stick.top + stick.bottom - (stick.bottom - stick.top) * MIDDLE) / 2 - APART);
  return { left, top, right, bottom: Math.min(top + HIGHEST, free, ends.find((end) => end - top >= ENOUGH) ?? free) };
}

/** With the keyboard up: `top` and `bottom` of what is left of the glass. */
export function overKeys({ left, right, top: under }: Room, top: number, bottom: number): Room {
  const end = bottom - OVER;
  return { left, right, top: Math.max(top + OVER, Math.min(end - LOWEST, Math.max(top + under, end - LIFTED))), bottom: end };
}

/**
 * Where what comes up at the top in the middle (the Queen's words, what is done, a warning) stands while the chat is open: right beside it, from `left` on and no wider than `wide`.
 * Null: it doesn't reach the chat, or there is no room for it beside that either. `half`: so far it reaches to either side of the middle. `others`: whatever else is on the glass.
 */
export function besideChat(chat: Room, glass: { readonly wide: number }, half: number, others: readonly Room[]): { readonly left: number; readonly wide: number } | null {
  const left = chat.right + APART;
  if (glass.wide / 2 - half >= left) return null;
  const end = Math.min(glass.wide - EDGE, ...others.filter((o) => o.left > chat.right && o.top < chat.top + BESIDE.high && o.bottom > chat.top).map((o) => o.left - APART));
  return end - left < BESIDE.least ? null : { left, wide: Math.min(BESIDE.most, end - left) };
}
