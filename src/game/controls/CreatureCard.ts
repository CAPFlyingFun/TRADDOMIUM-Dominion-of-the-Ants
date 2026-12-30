/**
 * THE CARD OF SOMEBODY SHE LOOKS AT CLOSELY (`inspect/`): beside the picture, while she goes on walking and looking about. What stands on it is worked out elsewhere (`inspect/cards.ts`), and where it stands
 * in `cardSpot.ts`. This only draws it, and writes to the page only what has changed.
 *
 * ALL OF IT BUT TRACK IS ONE BUTTON of the thumbs' own (`Controls.ts` hears it): a tap puts it away, and a finger that slides on it turns the view or has the stick, as if it weren't there.
 */
import type { Card, RowIcon } from '../inspect/contract';
import type { Looking } from '../inspect/Looking';
import { cardSpot, isClear, type CardRoom } from './cardSpot';
import { ICONS } from './icons';

/** What the words under the crosshair are pressed as, and the card. */
export const LOOK = 'look-closer', CARD = 'look-card', TRACK = 'look-track', PIN = 'look-pin';

const PICTURES: Readonly<Record<RowIcon, string>> = { size: ICONS.ruler, points: ICONS.points, keeps: ICONS.passive, defends: ICONS.defensive, hunts: ICONS.aggressive, can: ICONS.bite, later: ICONS.bond, doing: ICONS.ant, told: ICONS.signal };
/** A place is looked for for a card at least so high, points, and so much less of one without the line about its kind: it grows when she gets to know more, and is to stay where it is then. */
const TALL = 146, KIND = 36;
/** So many frames from one look whether anything has come up where it stands to the next. */
const LOOKS = 24;

const CLOSER = 'Get closer to learn more', FEELS = 'Your feelers are on it';

const make = (tag: string, name: string): HTMLElement => {
  const e = document.createElement(tag);
  e.className = name;
  return e;
};

export class CreatureCard {
  readonly element = make('div', 'creature');
  private readonly name = make('b', 'creature-name');
  private readonly beside = make('i', 'creature-beside');
  /** Marks that one, wherever it goes, on the compass and the maps. */
  private readonly track = make('span', 'creature-track');
  private readonly level = make('span', 'creature-level');
  private readonly what = make('span', 'creature-what');
  private readonly health = make('span', 'creature-health');
  private readonly bar = make('u', '');
  private readonly points = make('span', '');
  private readonly rows = make('div', 'creature-rows');
  private readonly says = make('p', 'creature-says');
  /** What there is still to learn, and how, or why there is nothing to be seen of it. */
  private readonly lastLine = make('p', 'creature-last');
  private readonly lastWords = make('span', '');
  private readonly feels = make('u', '');
  private card: Card | null = null;
  private of = '';
  private last = '';
  private filled = '';
  /** Whatever it stands beside has moved. */
  private moved = true;
  /** Where it was put it was over nothing. And frames since it was last looked whether that is still so. */
  private clear = false;
  private frames = 0;

  constructor() {
    const { element } = this, head = make('p', 'creature-head'), under = make('p', 'creature-under'), track = make('i', ''), line = make('i', '');
    element.hidden = true;
    element.dataset.button = CARD;
    element.setAttribute('role', 'button');
    element.setAttribute('aria-label', 'Close');
    head.append(this.name, this.beside);
    head.insertAdjacentHTML('beforeend', `<em>${ICONS.close}</em>`);
    this.track.dataset.button = TRACK;
    this.track.setAttribute('role', 'button');
    head.append(this.track);
    track.append(this.bar);
    this.health.innerHTML = ICONS.heart;
    this.health.append(track, this.points);
    // In one line with her level as long as there is room for it.
    under.append(this.level, this.what, this.health);
    this.lastLine.innerHTML = ICONS.sense;
    this.lastLine.hidden = true;
    line.append(this.feels);
    this.lastLine.append(this.lastWords, line);
    element.append(head, under, this.rows, this.lastLine, this.says);
  }

  /** The screen is another one, or pieces of it stand elsewhere. */
  look(): void {
    this.moved = true;
  }

  /** Once a frame. `still`: something else has the screen. `room`: what there is to stand beside, asked only when it is needed. */
  show({ card, whom, known, gone, felt, marked }: Looking, still: boolean, room: () => CardRoom): void {
    const { element } = this, there = card !== null && whom !== null && !still;
    if (element.hidden === there) element.hidden = !there;
    if (card === null || whom === null || still) return;
    const of = `${whom.sort} ${whom.name}`, last = gone !== '' ? gone : known ? '' : felt > 0 ? FEELS : CLOSER, filled = known ? '1' : felt.toFixed(3);
    let fits = of === this.of && !this.moved;
    if (card !== this.card) fits = !this.write(card) && fits;
    if (last !== this.last) {
      this.lastWords.textContent = last;
      this.lastLine.hidden = last === '';
      this.lastLine.classList.toggle('is-gone', gone !== '');
      fits = false;
    }
    const tracks = whom.sort === 'web' ? '' : marked ? 'Tracked' : 'Track';
    if (tracks !== this.track.textContent) {
      this.track.textContent = tracks;
      this.track.hidden = tracks === '';
      this.track.classList.toggle('is-on', marked);
    }
    if (filled !== this.filled) this.feels.style.transform = `scaleX(${filled})`;
    Object.assign(this, { card, of, last, filled, moved: false });
    if (!fits || (this.clear && (this.frames += 1) % LOOKS === 0 && !this.isClear(room()))) this.place(room());
  }

  private isClear(room: CardRoom): boolean {
    const { left, top, width: w, height: h } = this.element.getBoundingClientRect();
    return isClear({ x: left + w / 2, y: top + h / 2, w, h }, room);
  }

  /** What has changed on it. True: there is another number of lines than before. */
  private write({ name, beside, latin, level, what, health, rows, says }: Card): boolean {
    const was = this.card, say = (e: HTMLElement, words: string): void => {
      if (e.textContent !== words) e.textContent = words;
      if (e.hidden !== (words === '')) e.hidden = words === '';
    };
    say(this.name, name);
    say(this.beside, beside);
    this.beside.classList.toggle('is-latin', latin);
    say(this.level, level);
    say(this.what, what);
    say(this.says, says);
    this.health.hidden = health === null;
    if (health !== null) {
      this.bar.style.transform = `scaleX(${(health.most <= 0 ? 0 : Math.min(1, Math.max(0, health.left / health.most))).toFixed(3)})`;
      // Never more than there can be: most of them have so many points and a bit.
      const most = Math.round(health.most);
      say(this.points, `${Math.min(most, Math.ceil(health.left))} / ${most}`);
    }
    if (was !== null && was.rows.length === rows.length && was.rows.every((r, i) => r.icon === rows[i].icon && r.words === rows[i].words)) return (was.health === null) !== (health === null) || was.says !== says;
    this.rows.replaceChildren(...rows.map(({ icon, words }) => {
      const p = make('p', ''), span = make('span', '');
      p.innerHTML = PICTURES[icon];
      span.textContent = words;
      p.append(span);
      return p;
    }));
    return true;
  }

  private place(room: CardRoom): void {
    const { element } = this, { style } = element;
    const { left, top, wide, short } = cardSpot((w, isShort) => {
      style.width = `${w}px`;
      element.classList.toggle('is-short', isShort);
      return Math.max(isShort ? TALL - KIND : TALL, element.offsetHeight);
    }, room);
    style.width = `${wide}px`;
    element.classList.toggle('is-short', short);
    style.left = `${left.toFixed(1)}px`;
    style.top = `${top.toFixed(1)}px`;
    this.clear = this.isClear(room);
  }
}
