/**
 * WHAT HURTS HER, ON THE SCREEN. Three things, and none of them is there while nothing does:
 *
 *   THE EDGE GLOWS RED for a moment when she is struck, the more the more of her health that took, and a short arc says from which side it came. Settings, Controls: `hurtGlow`.
 *   A SIGN AT THE SIDE one is about to strike her from that isn't in the picture, or can't be seen there for the dark. It comes with the animal's own sign, so it leaves her as long to get out of the way as if she had seen it. Settings, Controls: `foeSign`.
 *   It keeps clear of the compass and of the line about what she is after, wherever she has put them, as long as there is room for it beside them (`roomFor`).
 *   WHAT A BLOW LEAVES WITH HER for a while stands under her portrait, or under her bars where those are there: venom, a hurt wing. Its ring runs out as it does (`AilStrip`).
 *
 * All of it is written into the cockpit by the world (`scene/Perils.ts`).
 */
import type { EffectId } from '../hunters/mind/numbers';
import type { Ail } from '../life/ails';
import { cockpit } from './cockpit';
import { ICONS } from './icons';
import { onTop, type Spot } from './room';

/** s the red edge takes to go, and the arc with it. What share of all her health it takes for the edge to glow as red as it can, and the least it glows. */
const GOES = 0.9, FULL = 0.3, LEAST = 0.35;
/** What the warning keeps clear of. */
const ABOVE = '.hud-compass, .hud-aim';
/** From its middle, points: its edge, with its beat at the widest, and the tip of its arrow (`.peril-coming` in the stylesheet). And it comes no nearer to the middle of the ring than this. */
const EDGE = 25.3, TIP = 38, NEAREST = 20;

/** How far out from the middle of the ring it can stand on that side before it comes to one of these, points. Infinity: none of them is in its way there, or there is no room for it before one, and then it stands over that. */
export function roomFor(turn: number, middle: { readonly x: number; readonly y: number }, others: readonly Spot[]): number {
  const dx = Math.sin(turn), dy = -Math.cos(turn), left = Math.min(-EDGE, TIP * dx), right = Math.max(EDGE, TIP * dx), up = Math.min(-EDGE, TIP * dy), down = Math.max(EDGE, TIP * dy);
  const isFree = (out: number): boolean => !others.some((o) => onTop({ x: middle.x + dx * out + (left + right) / 2, y: middle.y + dy * out + (up + down) / 2, w: right - left, h: down - up }, o));
  let out = NEAREST;
  // The ring is nowhere so wide that it gets to the edge of the glass.
  while (out < middle.y && isFree(out)) out += 1;
  return out >= middle.y || out === NEAREST ? Infinity : out - 1;
}

export class PerilView {
  readonly element = document.createElement('div');
  private readonly edge: HTMLElement;
  private readonly from: HTMLElement;
  private readonly coming: HTMLElement;
  private glow = 0;
  private turned = NaN;
  private isComing = false;
  /** The middle of the ring, and what the warning keeps clear of, as they were when it came. */
  private middle = { x: 0, y: 0 };
  private above: readonly Spot[] = [];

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
    const shows = signs && coming !== null, { style } = this.coming;
    if (shows !== this.isComing) {
      this.coming.classList.toggle('is-on', this.isComing = shows);
      if (shows) this.looks();
    }
    if (!shows || coming === null) return;
    if (Math.abs(coming.turn - this.turned) > 0.02 || Number.isNaN(this.turned)) {
      const room = roomFor(this.turned = coming.turn, this.middle, this.above);
      style.setProperty('--turn', `${coming.turn.toFixed(2)}rad`);
      style.setProperty('--room', room === Infinity ? '' : `${room.toFixed(0)}px`);
    }
    this.coming.classList.toggle('is-late', coming.along > 0.6);
  }

  /** Where everything is it reads off the page, and so only once for each warning. */
  private looks(): void {
    const { offsetLeft: x, offsetTop: y } = this.coming, there = this.element.parentElement?.querySelectorAll(ABOVE) ?? [];
    this.middle = { x, y };
    this.above = [...there].map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0).map((b) => ({ x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2, w: b.width, h: b.height }));
    this.turned = NaN;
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
