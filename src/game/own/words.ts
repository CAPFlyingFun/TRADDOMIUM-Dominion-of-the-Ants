/** What the rights are called where somebody reads them (`contract.ts`). Pure. The server runs this file. */
import { TAKEN_BACK, type Right, type Until } from './contract';

const WORDS: Readonly<Record<Right, string>> = { command: 'command', feed: 'feed', heal: 'heal', deposit: 'put things in', withdraw: 'take things out', ride: 'ride', steer: 'control', train: 'spend points', name: 'rename', free: 'release', share: 'share' };
const ORDER = Object.keys(WORDS) as Right[];
/** `command, feed and inventory`. */
export function rightsWords(all: readonly Right[]): string {
  // Always in the same order, whichever of them came first.
  const words = ORDER.filter((w) => all.includes(w)).map((w) => WORDS[w]);
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}
/** `8 min`, `40 s`. */
export const leftWords = (ms: number): string => (ms >= 90_000 ? `${Math.ceil(ms / 60_000)} min` : `${Math.max(1, Math.ceil(ms / 1000))} s`);
/** How long something is lent yet: `for 8 min more`, `until you leave`. `leaves`: how the one is named who has it. */
export const lentWords = (until: Until, worldMs: number, leaves: string): string => (until === TAKEN_BACK ? `until ${leaves === 'you' ? 'its owner takes' : 'you take'} it back` : until === null ? `until ${leaves} leave` : `for ${leftWords(until - worldMs)} more`);
