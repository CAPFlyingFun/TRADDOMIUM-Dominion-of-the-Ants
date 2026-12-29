/**
 * WHAT HURTS HER, ON THE SCREEN. Three things, and none of them is there while nothing does:
 *
 *   THE EDGE GLOWS RED for a moment when she is struck, the more the more of her health that took, and a short arc says from which side it came. Settings, Controls: `hurtGlow`.
 *   A SIGN AT THE SIDE one is about to strike her from that isn't in the picture. It comes with the animal's own sign, so it leaves her as long to get out of the way as if she had seen it. Settings, Controls: `foeSign`.
 *   WHAT A BLOW LEAVES WITH HER for a while stands under her portrait, or under her bars where those are there: venom, a hurt wing. Its ring runs out as it does (`AilStrip`).
 *
 * All of it is written into the cockpit by the world (`scene/Perils.ts`).
 */
import type { EffectId } from '../hunters/mind/numbers';
import type { Ail } from '../life/ails';
import { cockpit } from './cockpit';
import { ICONS } from './icons';

/** s the red edge takes to go, and the arc with it. What share of all her health it takes for the edge to glow as red as it can, and the least it glows. */
const GOES = 0.9, FULL = 0.3, LEAST = 0.35;

export class PerilView {
  readonly element = document.createElement('div');
  private readonly edge: HTMLElement;
  private readonly from: HTMLElement;
  private readonly coming: HTMLElement;
  private glow = 0;
  private turned = NaN;
  private isComing = false;

  constructor() {
    const { element } = this;
    element.className = 'hud-peril';
    element.setAttribute('aria-hidden', 'true');
    element.innerHTML = `<div class="peril-edge"></div><div class="peril-from"><svg viewBox="0 0 120 26"><path d="M6 22Q60-6 114 22" /></svg></div><div class="peril-coming"><i>${ICONS.danger}</i></div>`;
    [this.edge, this.from, this.coming] = [...element.children] as HTMLElement[];
  }

  /** Once a frame. */
  show({ glows, signs }: { readonly glows: boolean; readonly signs: boolean }): void {
    const { perils: { hurt, from, coming } } = cockpit, glow = !glows || hurt === null || hurt.ago > GOES ? 0 : Math.min(1, LEAST + hurt.share / FULL) * (1 - hurt.ago / GOES) ** 1.5;
    if (Math.abs(glow - this.glow) > 0.01 || (glow === 0 && this.glow !== 0)) {
      this.glow = glow;
      this.edge.style.opacity = this.from.style.opacity = glow.toFixed(2);
    }
    if (glow > 0 && from !== null) this.from.style.setProperty('--turn', `${from.toFixed(2)}rad`);
    const shows = signs && coming !== null;
    if (shows !== this.isComing) this.coming.classList.toggle('is-on', this.isComing = shows);
    if (!shows || coming === null) return;
    if (Math.abs(coming.turn - this.turned) > 0.02 || Number.isNaN(this.turned)) this.coming.style.setProperty('--turn', `${(this.turned = coming.turn).toFixed(2)}rad`);
    this.coming.classList.toggle('is-late', coming.along > 0.6);
  }
}

const SAYS: Readonly<Record<EffectId, readonly [icon: string, words: string]>> = {
  venom: [ICONS.venom, 'Venom'], bleeding: [ICONS.blood, 'Bleeding'], slowed: [ICONS.slow, 'Slowed'], wingHurt: [ICONS.wingHurt, 'Wings hurt'], winded: [ICONS.bolt, 'Winded'],
};

/** What she has of a blow, and how long yet. */
export class AilStrip {
  readonly element = document.createElement('div');
  private readonly rows = new Map<EffectId, HTMLElement>();
  private count = 0;

  constructor() {
    this.element.className = 'hud-ails';
    this.element.setAttribute('role', 'status');
  }

  /** Once a frame. `under`: the piece of the screen it hangs from. */
  show(ails: readonly Ail[], under: HTMLElement): void {
    if (ails.length === 0 && this.count === 0) return;
    this.count = ails.length;
    if (this.element.parentElement !== under) under.append(this.element);
    for (const [id, row] of this.rows) if (!ails.some((a) => a.id === id)) {
      row.remove();
      this.rows.delete(id);
    }
    for (const { id, left, lasts } of ails) {
      let row = this.rows.get(id);
      if (row === undefined) {
        row = document.createElement('span');
        row.className = `ail ail-${id}`;
        row.innerHTML = `<i>${SAYS[id][0]}</i>${SAYS[id][1]}`;
        this.rows.set(id, row);
        this.element.append(row);
      }
      row.style.setProperty('--left', Math.max(0, left / lasts).toFixed(2));
    }
  }
}
