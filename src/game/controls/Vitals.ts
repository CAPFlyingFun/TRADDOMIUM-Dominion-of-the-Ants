/**
 * WHO SHE IS: her face, what kind of ant she is, how grown and of what level, and how
 * much breath she has. How she is besides (health, food, water) is `Needs.ts`, right
 * under it.
 *
 * A stat of her body is one row in `VITALS`, on the day `AntBody` holds the number.
 * Never a made-up one.
 */
import type { AntBody } from '../ants/body';
import { ANT_KINDS, type AntKindId } from '../ants/kinds';
import { stageOf } from '../life/growth';
import { STAMINA } from '../life/stats';
import { ICONS } from './icons';

interface Vital {
  readonly id: string;
  readonly label: string;
  readonly icon: string;
  /** How full it is, 0 .. 1, and how many points a full one has. */
  readonly share: (body: AntBody) => number;
  readonly most: number;
}

const VITALS: readonly Vital[] = Object.freeze([
  { id: 'stamina', label: 'Stamina', icon: ICONS.bolt, share: (b) => b.stamina, most: STAMINA },
]);

/** Her portrait, taken of the model she is played with. */
export const faceOf = (kind: AntKindId): string => `${import.meta.env.BASE_URL}ui/${kind}.webp`;

export class Vitals {
  readonly element = document.createElement('div');
  private readonly face: HTMLImageElement;
  private readonly name: HTMLElement;
  private readonly tired: HTMLElement;
  private readonly stage: HTMLElement;
  private grown = '';
  private readonly rows: { vital: Vital; bar: HTMLElement; words: HTMLElement; shown: number; said: string }[] = [];
  private kind: AntKindId | null = null;
  private spent = false;

  constructor() {
    const { element } = this;
    element.className = 'hud-vitals';
    element.innerHTML = `
      <div class="vitals-face"><img alt="" width="58" height="58" draggable="false"></div>
      <div class="vitals-plate"><div class="vitals-head"><strong></strong><span class="hud-tired" hidden>Out of breath</span></div><div class="vitals-stage"></div></div>`;
    this.face = element.querySelector('img') as HTMLImageElement;
    this.name = element.querySelector('strong') as HTMLElement;
    this.tired = element.querySelector('.hud-tired') as HTMLElement;
    this.stage = element.querySelector('.vitals-stage') as HTMLElement;
    const plate = element.querySelector('.vitals-plate') as HTMLElement;
    for (const vital of VITALS) {
      const row = document.createElement('div');
      row.className = `vital vital-${vital.id}`;
      row.setAttribute('role', 'img');
      row.setAttribute('aria-label', vital.label);
      row.innerHTML = `<i>${vital.icon}</i><div class="vital-track"><div class="vital-bar"></div></div><span class="vital-words"></span>`;
      plate.append(row);
      this.rows.push({ vital, bar: row.querySelector('.vital-bar') as HTMLElement, words: row.querySelector('.vital-words') as HTMLElement, shown: NaN, said: '' });
    }
  }

  /** Once a frame. Writes to the page only what changed. */
  show(body: AntBody, level = 1): void {
    const grown = `${stageOf(body.growth).name} · Level ${level}`;
    if (grown !== this.grown) this.stage.textContent = this.grown = grown;
    if (body.kind !== this.kind) {
      this.kind = body.kind;
      this.face.src = faceOf(body.kind);
      this.name.textContent = ANT_KINDS[body.kind].name;
    }
    if (body.spent !== this.spent) {
      this.spent = body.spent;
      this.tired.hidden = !body.spent;
      this.element.classList.toggle('is-spent', body.spent);
    }
    for (const row of this.rows) {
      const share = Math.min(1, Math.max(0, row.vital.share(body)));
      if (Math.abs(share - row.shown) < 0.004 && share !== 0 && share !== 1) continue;
      if (share === row.shown) continue;
      row.shown = share;
      row.bar.style.transform = `scaleX(${share.toFixed(3)})`;
      const said = String(Math.round(share * row.vital.most));
      if (said !== row.said) row.words.textContent = row.said = said;
    }
  }
}
