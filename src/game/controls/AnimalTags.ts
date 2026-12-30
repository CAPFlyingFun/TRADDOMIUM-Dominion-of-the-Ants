/**
 * THE LINES OVER THE ANIMALS NEAR HER, on the glass (`dev/AnimalWatch.ts` says whom and what), and the names over other players (`scene/Names.ts`). Under all the buttons, and no finger ever lands on one.
 *
 * WHO STANDS WHERE. Right over its animal, if there is room, and never on another one that has a line. Up in the picture is the compass, and aphids sit side by side on one stem: then it goes to the nearest free place above or below, and a
 * thin stem leads from it to its animal. The nearest animal is first. Whoever had a line a moment ago keeps its turn, so that two of them don't take it from each other all the time. Clear of what the screen itself says it goes as far as it must, but clear of other lines only a few
 * lines far: whoever finds no place by then has none until there is one, or a whole stem of aphids would write the picture full.
 */
import type { AnimalTag } from '../dev/AnimalWatch';

/** Part of the glass, points. */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface Placed extends Box {
  readonly tag: AnimalTag;
  /** From its middle to its animal, points: how far aside that is, how long the stem is, and whether it stands under it. */
  readonly aside: number;
  readonly stem: number;
  readonly under: boolean;
}

/** Points: a letter, a line, and what goes round the words aside, and above and below. */
const LETTER = 6.1, LINE = 14, ROUND = { wide: 14, high: 3 };
/** Points: how far from an animal its line is at least, and from each other, and from the edge of the glass. No farther than this out of the way of other lines, and no stem shorter than that. */
const ITS = 3, BETWEEN = 2, EDGE = 4, FAR = 72, SHORT = 4;
/** One that fills the picture takes no more of it than so many points to either side and down, or there would be no room for anything. */
const MOST = 70;

/** Two that are just so far apart as they are to be don't meet, whatever the last digit says: a line would be put to where it is already, for good. */
const HAIR = 1e-6, APART = BETWEEN - HAIR;
const meet = (a: Box, b: Box): boolean => a.left < b.right + APART && b.left < a.right + APART && a.top < b.bottom + APART && b.top < a.bottom + APART;
const NOBODY = { has: (): boolean => false };

/**
 * Where each of them comes to stand, the first of them first. `covered`: what of the glass is taken already. `had`: those that had a line in the last frame.
 *
 * Pure.
 */
export function spread(tags: readonly AnimalTag[], { wide, high }: { readonly wide: number; readonly high: number }, covered: readonly Box[] = [], had: { has(name: string): boolean } = NOBODY): readonly Placed[] {
  const out: Placed[] = [], spotOf = ({ x, y, round, low }: AnimalTag): Box => {
    const r = Math.max(ITS, Math.min(MOST, round * high));
    return { left: x * wide - r, right: x * wide + r, top: y * high - ITS, bottom: y * high + ITS + Math.min(MOST, low * high) };
  }, fixed = [...tags.map(spotOf), ...covered];
  for (const tag of [...tags.filter((t) => had.has(t.name)), ...tags.filter((t) => !had.has(t.name))]) {
    const lines = tag.words.split('\n'), { size = 1 } = tag.player ?? {}, w = (Math.max(...lines.map((l) => l.length)) * LETTER + ROUND.wide) * size, h = (lines.length * LINE + ROUND.high) * size, x = tag.x * wide, y = tag.y * high;
    const left = Math.max(EDGE, Math.min(wide - EDGE - w, x - w / 2)), right = left + w, itself = spotOf(tag);
    /** The free place that is nearest to there, up or down and no farther than so, or null. */
    const free = (from: number, boxes: readonly Box[], far: number): number | null => {
      const goes = (way: 1 | -1): number | null => {
        let top = Math.max(EDGE, Math.min(high - EDGE - h, from));
        while (top >= EDGE && top + h <= high - EDGE && Math.abs(top - from) <= far) {
          const hit = boxes.find((b) => meet(b, { left, right, top, bottom: top + h }));
          if (hit === undefined) return top;
          top = way < 0 ? hit.top - h - BETWEEN : hit.bottom + BETWEEN;
        }
        return null;
      };
      const up = goes(-1), down = goes(1);
      return up === null || (down !== null && Math.abs(down - from) < Math.abs(up - from)) ? down : up;
    };
    const own = free(itself.top - BETWEEN - h, fixed, high), top = own === null ? null : free(own, [...fixed, ...out], FAR);
    if (top === null) continue;
    const under = top > y, stem = under ? top - itself.bottom : itself.top - (top + h);
    out.push({ tag, left, right, top, bottom: top + h, aside: x - (left + right) / 2, stem: stem > SHORT ? stem : 0, under });
  }
  return out;
}

export class AnimalTags {
  readonly element = document.createElement('div');
  /** Those that have a line just now, by the animal's name. */
  private readonly lines = new Map<string, HTMLElement>();

  constructor() {
    this.element.className = 'animal-tags';
    this.element.setAttribute('aria-hidden', 'true');
  }

  /** Null, or nobody: there are none. `covered`: as above, asked for only when there are some. */
  put(tags: readonly AnimalTag[] | null, glass: { readonly wide: number; readonly high: number }, covered: () => readonly Box[]): void {
    const { lines, element } = this;
    if (tags === null || tags.length === 0) {
      if (lines.size === 0) return;
      lines.clear();
      element.replaceChildren();
      return;
    }
    const placed = spread(tags, glass, covered(), lines), names = new Set(placed.map(({ tag }) => tag.name));
    for (const [name, line] of lines) {
      if (names.has(name)) continue;
      lines.delete(name);
      line.remove();
    }
    for (const { tag: { name, words, strong, player }, left, right, top, aside, stem, under } of placed) {
      let line = lines.get(name);
      if (line === undefined) {
        lines.set(name, line = document.createElement('div'));
        element.append(line);
      }
      if (line.textContent !== words) line.textContent = words;
      const looks = `animal-tag${strong ? ' is-strong' : ''}${under ? ' is-under' : ''}${player === undefined ? '' : ' is-player'}`;
      if (line.className !== looks) line.className = looks;
      // The words are as wide as they are, and stand in the middle of what was kept for them.
      line.style.transform = `translate(${((left + right) / 2).toFixed(1)}px, ${top.toFixed(1)}px) translateX(-50%)${player === undefined ? '' : ` scale(${player.size.toFixed(2)})`}`;
      line.style.color = player?.color ?? '';
      line.style.opacity = player?.much.toFixed(2) ?? '';
      line.style.setProperty('--stem', `${stem.toFixed(1)}px`);
      line.style.setProperty('--aside', `${aside.toFixed(1)}px`);
    }
  }
}
