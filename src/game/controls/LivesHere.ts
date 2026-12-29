/**
 * WHO LIVES HERE: a small table on the DEV page, for whoever wants to hold the workbook's numbers against what is to be seen. Which region it is and what land, and of every animal how many there are to 100 by 100 m, about how many of those
 * within 5 m of her, and how many are awake. It is what the game itself goes by (`wildlife/here.ts`), and it is brought up to date while one looks at it.
 */
import type { HabitatKind } from '../../engine/world/habitat';
import { hardnessOf } from '../ui/placeNames';
import { WITHIN, type Here } from '../wildlife/here';
import { heading, saying } from './widgets';

const LAND: Readonly<Record<HabitatKind, string>> = { sea: 'Sea', beach: 'Beach', grassland: 'Grassland', shrubland: 'Shrubs', forest: 'Forest', wetland: 'Wetland', rocky: 'Rocky ground', ridge: 'Ridge' };

/** `Keālia Strand (Easy). Shrubs.`, and near a border `Keālia Strand 60 % (Easy), Anahola Coast 40 % (Medium). Shrubs and grassland.` */
export function whereWords({ shares, lands }: Pick<Here, 'shares' | 'lands'>): string {
  const regions = shares.map(({ region, share }) => `${region.name}${shares.length === 1 ? '' : ` ${Math.max(1, Math.round(100 * share))} %`} (${hardnessOf(region)})`);
  return `${regions.join(', ')}. ${lands.map((l, i) => (i === 0 ? LAND[l] : LAND[l].toLowerCase())).join(' and ')}.`;
}

/** `4,800`, `38`, `0.6` */
export const manyWords = (n: number): string => (n === 0 || n >= 9.95 ? Math.round(n).toLocaleString('en-US') : n < 0.05 ? 'under 0.1' : n.toFixed(1).replace('.0', ''));

const NOWHERE = 'Only ants live in here. Go outside to see who lives there.';

/** Puts it on the page. `here`: null while she is where nobody lives. Returns what brings it up to date. */
export function buildLivesHere(into: HTMLElement, here: () => Here | null): () => void {
  const where = saying(''), table = document.createElement('table'), note = saying('');
  table.className = 'set-lives';
  let shown = '';
  const row = (head: boolean, name: string, ...cells: readonly string[]): HTMLElement => {
    const tr = document.createElement('tr');
    for (const [i, words] of [name, ...cells].entries()) {
      const cell = document.createElement(head || i === 0 ? 'th' : 'td');
      if (cell.tagName === 'TH') cell.setAttribute('scope', head ? 'col' : 'row');
      cell.textContent = words;
      tr.append(cell);
    }
    return tr;
  };
  const say = (): void => {
    const now = here(), words = now === null ? [] : now.rows.map(({ name, perHectare, near, awake }) => [name, manyWords(perHectare), manyWords(near), `${awake}`]);
    const first = now === null ? NOWHERE : whereWords(now), last = now === null ? '' : `Only the nearest are awake and move: ${now.awake} now, ${now.most} at the most. The others are there as well.`;
    const all = JSON.stringify([first, words, last]);
    if (all === shown) return;
    shown = all;
    where.textContent = first;
    note.textContent = last;
    table.hidden = now === null;
    const head = document.createElement('thead'), body = document.createElement('tbody');
    head.append(row(true, '', '100 × 100 m', `Within ${WITHIN} m`, 'Awake'));
    body.append(...words.map(([name, ...cells]) => row(false, name, ...cells)));
    table.replaceChildren(head, body);
  };
  into.append(heading('Who lives here'), where, table, note);
  say();
  return say;
}
