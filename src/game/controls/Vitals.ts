/**
 * WHO SHE IS: her face, what kind of ant she is, how grown and of what level, and whether she is out of breath. How she is
 * otherwise, her stamina first, is `Needs.ts`, right under it.
 *
 * And how much she can lift by herself (Joshua, 2026-12-29: “on top at the profile like ‘Carry: 10 mg’”), as a small tab on the rim of her plate.
 * While the player goes about as an animal it is that one's plate: its picture, its name, its kind and level (Joshua, 2026-12-31).
 *
 * The tab lies inside the box this piece has always had, so nothing had to make room for it, whichever layout she has made for herself.
 */
import type { AntBody } from '../ants/body';
import { ANT_KINDS, type AntKindId } from '../ants/kinds';
import { bearsWords, type Bears } from '../aim/words';
import { stageOf } from '../life/growth';
import { animal } from '../map/pictured';
import { CREATURES } from '../wild/species';
import type { ItsVitals } from './cockpit';
import { hexagon } from './icons';
import { PAINTED } from './painted';

/** Her portrait, taken of the model she is played with. */
export const faceOf = (kind: AntKindId): string => `${import.meta.env.BASE_URL}ui/${kind}.webp`;

/** How big it is on the screen, points: Joshua's own measure. */
const FACE = Object.freeze({ w: 44.5, h: 47.9 });
/** So many letters fit on her plate beside it. A longer line, from level 10 on, says Lv. */
const FITS = 20;

/** What kind it is and of what level, as much of that as fits. */
export const levelWords = (kind: string, level: number): string => [`${kind} · Level ${level}`, `${kind} · Lv ${level}`].find((words) => kind !== '' && words.length <= FITS) ?? `Level ${level}`;

export class Vitals {
  readonly element = document.createElement('div');
  private readonly face: HTMLImageElement;
  private readonly name: HTMLElement;
  private readonly tired: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly carry: HTMLElement;
  private limit = '';
  private grown = '';
  private kind: AntKindId | '' | null = null;
  private its = '';
  private spent = false;

  constructor() {
    const { element } = this;
    element.className = 'hud-vitals';
    element.innerHTML = `
      <div class="vitals-face"><img alt="" width="48" height="48" draggable="false"><svg viewBox="0 0 ${FACE.w} ${FACE.h}" aria-hidden="true"><path d="${hexagon(FACE.w, FACE.h)}"/></svg></div>
      <div class="vitals-plate"><strong></strong><div class="vitals-stage"></div><span class="hud-tired" hidden>Out of breath</span></div>
      <span class="vitals-carry" hidden></span>`;
    this.face = element.querySelector('img') as HTMLImageElement;
    this.name = element.querySelector('strong') as HTMLElement;
    this.tired = element.querySelector('.hud-tired') as HTMLElement;
    this.stage = element.querySelector('.vitals-stage') as HTMLElement;
    this.carry = element.querySelector('.vitals-carry') as HTMLElement;
  }

  /** Once a frame. Writes to the page only what changed. `lifts`: how much she can lift by herself, mg, or null: she doesn't want to see it. `bears`: what she has in her jaws and in her bag, mg. */
  show(body: AntBody, level = 1, lifts: number | null = null, bears?: Bears, it: { readonly name: string; readonly vitals: ItsVitals } | null = null): void {
    if (it !== null) return this.showsIt(it.name, it.vitals);
    if (this.its !== '') {
      this.its = this.grown = '';
      this.kind = null;
      this.element.classList.remove('is-its');
      this.face.hidden = false;
    }
    const limit = lifts === null ? '' : bearsWords(lifts, bears);
    if (limit !== this.limit) {
      this.carry.textContent = this.limit = limit;
      this.carry.hidden = limit === '';
    }
    const { name } = stageOf(body.growth), said = `${name} · Level ${level}`, grown = said.length > FITS ? `${name} · Lv ${level}` : said;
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
  }

  private showsIt(name: string, { species, level, spent }: ItsVitals): void {
    const its = `${name}|${species}|${level}`;
    if (its !== this.its) {
      this.its = its;
      this.kind = this.limit = '';
      this.carry.hidden = true;
      this.element.classList.add('is-its');
      this.name.textContent = name;
      this.stage.textContent = levelWords(CREATURES[species as keyof typeof CREATURES]?.name ?? '', level);
      const picture = animal(species);
      this.face.hidden = picture === null;
      if (picture !== null) this.face.src = PAINTED[picture];
    }
    if (spent === this.spent) return;
    this.spent = spent;
    this.tired.hidden = !spent;
    this.element.classList.toggle('is-spent', spent);
  }
}
