/**
 * WHO SHE IS: her face, what kind of ant she is, how grown and of what level, and whether she is out of breath. How she is
 * otherwise, her stamina first, is `Needs.ts`, right under it.
 */
import type { AntBody } from '../ants/body';
import { ANT_KINDS, type AntKindId } from '../ants/kinds';
import { stageOf } from '../life/growth';
import { hexagon } from './icons';

/** Her portrait, taken of the model she is played with. */
export const faceOf = (kind: AntKindId): string => `${import.meta.env.BASE_URL}ui/${kind}.webp`;

/** How big it is on the screen, points: Joshua's own measure. */
const FACE = Object.freeze({ w: 44.5, h: 47.9 });
/** So many letters fit on her plate beside it. A longer line, from level 10 on, says Lv. */
const FITS = 20;

export class Vitals {
  readonly element = document.createElement('div');
  private readonly face: HTMLImageElement;
  private readonly name: HTMLElement;
  private readonly tired: HTMLElement;
  private readonly stage: HTMLElement;
  private grown = '';
  private kind: AntKindId | null = null;
  private spent = false;

  constructor() {
    const { element } = this;
    element.className = 'hud-vitals';
    element.innerHTML = `
      <div class="vitals-face"><img alt="" width="48" height="48" draggable="false"><svg viewBox="0 0 ${FACE.w} ${FACE.h}" aria-hidden="true"><path d="${hexagon(FACE.w, FACE.h)}"/></svg></div>
      <div class="vitals-plate"><strong></strong><div class="vitals-stage"></div><span class="hud-tired" hidden>Out of breath</span></div>`;
    this.face = element.querySelector('img') as HTMLImageElement;
    this.name = element.querySelector('strong') as HTMLElement;
    this.tired = element.querySelector('.hud-tired') as HTMLElement;
    this.stage = element.querySelector('.vitals-stage') as HTMLElement;
  }

  /** Once a frame. Writes to the page only what changed. */
  show(body: AntBody, level = 1): void {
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
}
