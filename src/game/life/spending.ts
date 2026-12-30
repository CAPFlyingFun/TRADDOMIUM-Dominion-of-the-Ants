/**
 * SPENDING THE POINTS SHE HAS EARNED (Joshua and ChatGPT, 2026-12-28). Each level gives her one, and she puts them into whichever of the six stats she likes, as many at once
 * as she wants. There they stay. Once in her life she can take all of them back and spend them anew: that is `resets` in `data/growth.json`, and how often she has is kept
 * with her (`Life.resets`). Every ant from before points could be spent has that before her too.
 *
 * ONE RULE FOR THE BUTTON AND FOR THE HOST. `whyNotSpend` and `whyNoReset` say what is in the way, in words. Her page dims its buttons by them (`controls/StatsPage.ts`),
 * and the host asks the same before anything is done (`Host.onSpend`).
 *
 * NOTHING ABOUT HOW SHE IS CHANGES BY IT. Health, stamina, food and water are kept as shares of the most she can have, so half full stays half full. Only what she carries in
 * her crop is counted in points, and of that what no longer fits is gone.
 *
 * Pure. The server runs this file.
 */
import growth from '../data/growth.json';
import { fitCrop } from './crop';
import { pointsLeft, type Life } from './life';
import { isDead } from './needs';
import { countOf, isStatId, STAT_IDS, type Points } from './points';

/** How often she can take them back. */
export const RESETS = growth.points.resets;

/** What she is told when she comes to a new level. */
export function levelWords(life: Life, learning = false): string {
  const left = pointsLeft(life), said = `Level ${life.level}`;
  return learning || left <= 0 ? said : `${said} · ${pointsWords(left)} to spend`;
}
export const pointsWords = (n: number): string => `${n} ${n === 1 ? 'point' : 'points'}`;

/** As she is now with these on top: for the page, before she has decided. */
export const withPoints = (life: Life, on: Points): Life => ({ ...life, points: Object.fromEntries(STAT_IDS.map((id) => [id, (life.points[id] ?? 0) + (on[id] ?? 0)])) });

/** What keeps her from either, whatever she wants. `learning`: she is in the tutorial anthill, where one thing is taught at a time, and the turn of the lesson about this hasn't come (`hasCome` in `quest/quests.ts`). */
const kept = (life: Life, learning: boolean): string => (isDead(life) ? 'You can’t do that now' : learning ? 'The Queen will tell you about your points a little later' : '');

/** Why she can't put these in, or ''. */
export function whyNotSpend(life: Life, on: Points, learning = false): string {
  const no = kept(life, learning), left = pointsLeft(life), many = countOf(on);
  if (no !== '') return no;
  if (left <= 0) return 'No points left. Every new level gives you one';
  return many > left ? `You have only ${pointsWords(left)} to spend` : many === 0 ? 'Choose a stat first' : '';
}

/** Why she can't take all of them back, or ''. */
export function whyNoReset(life: Life, learning = false): string {
  const no = kept(life, learning);
  if (no !== '') return no;
  if ((life.resets ?? 0) >= RESETS) return 'You’ve taken your points back before';
  return countOf(life.points) === 0 ? 'You haven’t spent any points yet' : '';
}

/** She puts them in. Whoever calls this has asked `whyNotSpend`. */
export function spendPoints(life: Life, on: Points): void {
  for (const id of STAT_IDS) if ((on[id] ?? 0) > 0) life.points[id] = (life.points[id] ?? 0) + (on[id] as number);
}

/** She takes all of them back, and that was one of the times she can. Whoever calls this has asked `whyNoReset`. */
export function takeBack(life: Life): void {
  for (const id of STAT_IDS) delete life.points[id];
  life.resets = (life.resets ?? 0) + 1;
  fitCrop(life);
}

/** What a phone wants to spend, off the wire. Null: that makes no sense. Unlike what is read from a save nothing is made right here, or she would have other points spent than she chose. */
export function readSpending(raw: unknown): Points | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const all = Object.entries(raw);
  return all.length > 0 && all.every(([id, n]) => isStatId(id) && Number.isSafeInteger(n) && (n as number) > 0) ? (Object.fromEntries(all) as Points) : null;
}
