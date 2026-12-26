/**
 * WHAT WAS MEASURED, on the page of automatic settings: what it comes to in a sentence or two, and a table with the nest, outside
 * and what she uses side by side. What it says is in `places.ts`.
 */
import type { MineBox } from '../mine';
import { inUse, sharperIn, tunedTable, tunedWords } from './places';

export class TunedPanel {
  readonly element = document.createElement('div');
  private readonly words = document.createElement('p');
  private readonly table = document.createElement('table');
  private readonly after = document.createElement('p');

  constructor(private readonly mine: MineBox) {
    this.element.className = 'tuned';
    this.words.className = 'tuned-words';
    this.after.className = 'set-say';
    this.element.append(this.words, this.table, this.after);
  }

  /** As it is now. */
  show(): void {
    const { mine: { now, tuned: { now: tuned } }, table } = this, none = tuned.nest === null && tuned.outside === null, sharper = sharperIn(tuned, now);
    this.words.textContent = tunedWords(tuned, now.holdFps);
    table.hidden = this.after.hidden = none;
    if (none) return;
    table.replaceChildren(...tunedTable(tuned, sharper).map((cells, i) => {
      const row = document.createElement('tr');
      row.append(...cells.map((words, c) => {
        const cell = document.createElement(i === 0 || c === 0 ? 'th' : 'td');
        if (cell.tagName === 'TH' && words !== '') cell.setAttribute('scope', i === 0 ? 'col' : 'row');
        cell.textContent = words;
        return cell;
      }));
      return row;
    }));
    this.after.textContent = inUse(tuned, now)
      ? `The same settings are used in the nest and outside, so nothing jumps when you go in or out.${sharper === null ? '' : ` Deep in the nest it slowly gets sharper, up to ${sharper}.`}`
      : 'You have changed some settings since, so “You use” is out of date.';
  }
}
