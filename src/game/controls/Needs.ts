/**
 * HOW IT IS WITH HER, all of it in one panel under her portrait: her stamina, for that is what she watches in a fight, then health, food and water, and
 * last what she carries inside her for later.
 *
 * The number beside a bar is points, what she has of it now, so it goes up as she grows even while the bar stays full.
 *
 * A bar that is too low for her to mend or grow by looks it.
 *
 * WHILE THE PLAYER GOES ABOUT AS AN ANIMAL (Joshua, 2026-12-31) the bars are its own: its health, its stamina, and how full it is. Where her water is there is her own ant instead, her health, small, and it blinks when that falls. What she
 * carries inside her nobody asks for then.
 *
 * At the bottom of the screen (`isLow` in `design.ts`), where it is unless she wants it in the corner, the same rows are one block: health with its number in it, stamina and what she carries inside under
 * it, and food and water a circle each that empties from the top. All of that is the style sheet’s (`is-wide`); it has the shares from `--full`.
 */
import { cropSpace, inCrop } from '../life/crop';
import type { Life } from '../life/life';
import { ENOUGH } from '../life/needs';
import { mostOf } from '../life/stats';
import type { ItsVitals } from './cockpit';
import { ICONS } from './icons';

/** Her stamina is her body's, on this phone, and the others are her life's, as the host has them. */
const BARS = [
  { id: 'health', label: 'Health', icon: ICONS.heart },
  { id: 'food', label: 'Food', icon: ICONS.food },
  { id: 'water', label: 'Water', icon: ICONS.water },
] as const;

interface Row {
  readonly element: HTMLElement;
  readonly bars: readonly HTMLElement[];
  readonly words: HTMLElement;
  readonly shown: number[];
  said: string;
}

export class Needs {
  readonly element = document.createElement('div');
  private readonly rows = new Map<string, Row>();
  private spent = false;
  private most = 0;
  /** Those of an animal are shown, and how much health her ant had then. */
  private isIts = false;
  private hers = 1;
  /** And she rides on it: that stands at her health. */
  private rides = false;

  constructor() {
    this.element.className = 'hud-needs';
    this.add('stamina', 'Stamina', ICONS.bolt, 1);
    for (const { id, label, icon } of BARS) this.add(id, label, icon, 1);
    this.add('crop', 'Carried inside you', ICONS.crop, 2);
  }

  private add(id: string, label: string, icon: string, bars: number): void {
    const element = document.createElement('div');
    element.className = `vital vital-${id}`;
    element.setAttribute('role', 'img');
    element.setAttribute('aria-label', label);
    element.innerHTML = `<i>${icon}</i><div class="vital-track">${'<div class="vital-bar"></div>'.repeat(bars)}</div><span class="vital-words"></span>`;
    this.element.append(element);
    this.rows.set(id, { element, bars: [...element.querySelectorAll<HTMLElement>('.vital-bar')], words: element.querySelector('.vital-words') as HTMLElement, shown: Array.from({ length: bars }, () => NaN), said: '' });
  }

  /** Once a frame. Writes to the page only what changed. */
  show(life: Life, { stamina, spent }: { readonly stamina: number; readonly spent: boolean }, it: ItsVitals | null = null, rides = false): void {
    if (rides !== this.rides) this.element.classList.toggle('is-aboard', this.rides = rides);
    if ((it !== null) !== this.isIts) this.turns(it !== null, life.health);
    if (it !== null) return this.showsIt(it, life);
    this.write('stamina', [stamina], stamina * mostOf(life, 'stamina'));
    if (spent !== this.spent) this.element.classList.toggle('is-spent', this.spent = spent);
    for (const { id } of BARS) {
      const share = life[id], { element } = this.rows.get(id) as Row;
      const most = mostOf(life, id);
      this.write(id, [share], share * most);
      if (id === 'health') this.outOf(Math.round(most));
      element.classList.toggle('is-low', share <= ENOUGH);
      element.classList.toggle('is-empty', share <= 0);
    }
    const space = cropSpace(life), honey = inCrop(life, 'honeydew') / space, water = inCrop(life, 'water') / space;
    // The one begins where the other ends.
    this.write('crop', [honey, honey + water], inCrop(life));
  }

  /** From her to an animal, or back. */
  private turns(isIts: boolean, health: number): void {
    this.isIts = isIts;
    this.hers = health;
    this.element.classList.toggle('is-its', isIts);
    const { element } = this.rows.get('water') as Row;
    element.classList.remove('is-hit');
    element.setAttribute('aria-label', isIts ? 'Your ant’s health' : 'Water');
    (element.querySelector('i') as HTMLElement).innerHTML = isIts ? ICONS.ant : ICONS.water;
  }

  private showsIt({ health, most, stamina, breath, food, spent }: ItsVitals, hers: Life): void {
    this.write('stamina', [breath], breath * stamina);
    if (spent !== this.spent) this.element.classList.toggle('is-spent', this.spent = spent);
    this.write('health', [health], health * most);
    this.outOf(Math.round(most));
    this.write('food', [food], food * 100);
    this.write('water', [hers.health], hers.health * mostOf(hers, 'health'));
    for (const [id, share] of [['health', health], ['food', food], ['water', hers.health]] as const) {
      const { element } = this.rows.get(id) as Row;
      element.classList.toggle('is-low', share <= ENOUGH);
      element.classList.toggle('is-empty', share <= 0);
    }
    if (hers.health < this.hers - 1e-3) {
      // Begun anew with every blow.
      const { element } = this.rows.get('water') as Row;
      element.classList.remove('is-hit');
      void element.offsetWidth;
      element.classList.add('is-hit');
    }
    this.hers = hers.health;
  }

  /** The most health there is, for the form that has room for it. */
  private outOf(most: number): void {
    if (most === this.most) return;
    this.most = most;
    (this.rows.get('health') as Row).words.dataset.most = String(most);
  }

  private write(id: string, shares: readonly number[], points: number): void {
    const row = this.rows.get(id) as Row;
    shares.forEach((s, i) => {
      const share = Math.min(1, Math.max(0, s));
      if (share === row.shown[i] || (Math.abs(share - row.shown[i]) < 0.004 && share !== 0 && share !== 1)) return;
      row.shown[i] = share;
      row.bars[i].style.transform = `scaleX(${share.toFixed(3)})`;
      row.bars[i].style.setProperty('--full', share.toFixed(3));
    });
    // Nearly nothing is still something.
    const said = String(points > 0 ? Math.max(1, Math.round(points)) : 0);
    if (said !== row.said) row.words.textContent = row.said = said;
  }
}
