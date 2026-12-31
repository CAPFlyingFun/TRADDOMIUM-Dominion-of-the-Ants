/**
 * WEBS IN A ROOM, FROM THE PHONE'S SIDE of the wire (`webWords.ts`): what the host has said of each web near her. Whoever keeps the webs (`webs/Snares.ts`) takes what is new once a frame, and all there is when one of them wakes up here.
 *
 * Pure.
 */
import type { HeldThere } from '../webs/snare';
import type { WebWord } from './webWords';

/** One web as others have it: who of theirs hangs there, what is put by, and how far threads are through. */
export interface WebThere {
  readonly held: Map<string, HeldThere>;
  keeps: readonly HeldThere[] | null;
  readonly wear: Map<number, number>;
}

/** So many words wait for one web at the most, and so many webs are remembered. */
const WAIT = 60, KEPT = 24;

export class WebLine {
  private readonly all = new Map<string, WebThere>();
  private readonly news = new Map<string, WebWord[]>();
  /** In a world of one's own there is nobody to tell, and nothing of this is said. */
  isShared = false;
  /** Goes up whenever she is let in, for the first time or again: then everything has to be said once more. */
  visits = 0;

  constructor(private readonly sends: (word: WebWord) => void) {}

  send(word: WebWord): void {
    if (this.isShared) this.sends(word);
  }

  hear(word: WebWord): void {
    const { all, news } = this;
    let there = all.get(word.web);
    if (there === undefined || word.whole) {
      all.delete(word.web);
      all.set(word.web, there = { held: new Map(), keeps: null, wear: new Map() });
      if (all.size > KEPT) this.forgets(all.keys().next().value as string);
    }
    for (const h of word.held) there.held.set(h.who, h);
    for (const who of word.free) there.held.delete(who);
    if (word.keeps !== undefined) there.keeps = word.keeps;
    for (const [thread, by] of word.wear) there.wear.set(thread, (there.wear.get(thread) ?? 0) + by);
    const wait = news.get(word.web) ?? [];
    if (word.whole) wait.length = 0;
    wait.push(word);
    if (wait.length > WAIT) wait.shift();
    news.set(word.web, wait);
  }

  /** What was said of it since the last time. */
  takes(web: string): readonly WebWord[] {
    const wait = this.news.get(web);
    if (wait === undefined) return NONE;
    this.news.delete(web);
    return wait;
  }

  /** All there is to know of it, or null: nobody has said anything. */
  of(web: string): WebThere | null {
    return this.all.get(web) ?? null;
  }

  private forgets(web: string): void {
    this.all.delete(web);
    this.news.delete(web);
  }

  welcomed(isShared: boolean): void {
    this.isShared = isShared;
    this.visits += 1;
    this.all.clear();
    this.news.clear();
  }
}

const NONE: readonly WebWord[] = Object.freeze([]);
