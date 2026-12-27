/**
 * HOW FAST SHE MAY GO, AND HOW FAST SHE IS GOING: the pill at the bottom of the
 * screen. On the left the pace that was picked, on the right her real speed. A tap
 * opens the five paces over it, each with what it is for this ant in this world; a
 * tap on one picks it and closes them again.
 *
 * It is only a picture. `Controls.ts` hears the taps, as it does every button's, so
 * it works with the other thumb on the stick, and while she is locked: a pace is
 * all it changes, never which way she goes.
 */
import { PACES, type PaceId } from '../ants/paces';
import { measureGlass } from './glass';
import { ICONS } from './icons';

export interface PickerState {
  readonly pace: PaceId;
  /** The pace she is really going at, 1 a creep .. 5 a rush, or 0. */
  readonly going: number;
  /** cm/s. */
  readonly speed: number;
  /** What each pace comes to for her, in words. */
  readonly speeds: readonly string[];
  /** The pace her breath lets her go at just now: faster ones are dimmed. */
  readonly most: number;
  /** On her wings: her feet's paces mean nothing there. */
  readonly flying: boolean;
}

/** Points between the pill and the paces over it, and from the paces to the edge of the glass. */
const GAP = 6;
const EDGE = 6;
/** Frames between two readings of her speed: fifteen a second, which reads as steady. */
const EVERY = 4;

/** Her speed as it is shown: tenths while they mean something. Pure. */
export function speedWords(speed: number): string {
  return speed < 0.05 ? '0 cm/s' : `${speed.toFixed(speed < 19.95 ? 1 : 0)} cm/s`;
}

export class PacePicker {
  readonly element = document.createElement('div');
  isOpen = false;
  private readonly tray: HTMLElement;
  private readonly pill: HTMLElement;
  private readonly name: HTMLElement;
  private readonly speed: HTMLElement;
  private readonly paces = new Map<PaceId, { button: HTMLElement; speed: HTMLElement }>();
  private shown = '';
  private speedShown = '';
  private frames = 0;

  /** `onOpen`: told where the open paces lie, or null once they are away. */
  constructor(private readonly onOpen: (tray: DOMRect | null) => void = () => {}) {
    const { element } = this;
    element.className = 'picker';
    element.innerHTML = `
      <div class="picker-tray" role="radiogroup" aria-label="Speed" hidden></div>
      <button type="button" class="picker-pill" data-button="pace-menu" tabindex="-1" aria-haspopup="true" aria-expanded="false">
        <i class="picker-ant">${ICONS.ant}${ICONS.fly}</i><span class="picker-name"></span><i class="picker-caret">${ICONS.caret}</i><b></b><span class="picker-speed">0 cm/s</span>
      </button>`;
    const find = (name: string): HTMLElement => element.querySelector(`.picker-${name}`) as HTMLElement;
    this.tray = find('tray');
    this.pill = find('pill');
    this.name = find('name');
    this.speed = find('speed');
    for (const { id, name } of PACES) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'pace';
      button.dataset.button = `pace-${id}`;
      button.tabIndex = -1;
      button.setAttribute('role', 'radio');
      button.innerHTML = `<span>${name}</span><small></small>`;
      this.paces.set(id, { button, speed: button.querySelector('small') as HTMLElement });
      this.tray.append(button);
    }
  }

  open(on: boolean): void {
    if (on === this.isOpen) return;
    this.isOpen = on;
    this.tray.hidden = !on;
    this.pill.setAttribute('aria-expanded', String(on));
    this.element.classList.toggle('is-open', on);
    if (on) this.place();
    this.onOpen(on ? this.tray.getBoundingClientRect() : null);
  }

  /** Over the pill, or under it where there is no room, and all of it on the glass wherever the pill was put. */
  private place(): void {
    const glass = measureGlass(), pill = this.element.getBoundingClientRect(), { tray } = this;
    const scale = pill.width / Math.max(1, this.element.offsetWidth) || 1;
    // Made very big, it still has to fit.
    tray.style.maxWidth = `${((glass.wide - glass.left - glass.right - 2 * EDGE) / scale).toFixed(1)}px`;
    const half = (tray.offsetWidth * scale) / 2, middle = pill.left + pill.width / 2;
    const low = glass.left + EDGE + half, high = glass.wide - glass.right - EDGE - half;
    const to = low > high ? glass.wide / 2 : Math.min(high, Math.max(low, middle));
    tray.style.setProperty('--aside', `${((to - middle) / scale).toFixed(1)}px`);
    this.element.classList.toggle('is-under', pill.top - glass.top < tray.offsetHeight * scale + GAP + EDGE);
  }

  /** Once a frame. Writes to the page only what changed. */
  show(s: PickerState): void {
    if (this.frames++ % EVERY === 0) {
      const words = speedWords(s.speed);
      if (words !== this.speedShown) this.speed.textContent = this.speedShown = words;
    }
    const now = `${s.pace} ${s.going} ${Math.ceil(s.most)} ${s.flying} ${s.speeds.join()}`;
    if (now === this.shown) return;
    this.shown = now;
    if (s.flying) this.open(false);
    this.element.classList.toggle('is-flying', s.flying);
    this.name.textContent = s.flying ? 'Flying' : (PACES.find((p) => p.id === s.pace)?.name ?? '');
    this.element.classList.toggle('is-resting', !s.flying && PACES.findIndex((p) => p.id === s.pace) + 1 > Math.ceil(s.most));
    PACES.forEach(({ id }, i) => {
      const { button, speed } = this.paces.get(id) as { button: HTMLElement; speed: HTMLElement };
      button.classList.toggle('is-on', id === s.pace);
      button.classList.toggle('is-now', s.going === i + 1);
      button.classList.toggle('is-resting', i + 1 > Math.ceil(s.most));
      button.setAttribute('aria-checked', String(id === s.pace));
      speed.textContent = s.speeds[i] ?? '';
    });
  }
}
