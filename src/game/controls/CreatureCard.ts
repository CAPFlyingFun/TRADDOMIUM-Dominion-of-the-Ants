/**
 * THE CARD OF SOMEBODY SHE LOOKS AT CLOSELY (`inspect/`): beside the picture, while she goes on walking and looking about. What stands on it is worked out elsewhere (`inspect/cards.ts`), and where it stands
 * in `cardSpot.ts`. This only draws it, and writes to the page only what has changed.
 *
 * ALL OF IT BUT TRACK IS ONE BUTTON of the thumbs' own (`Controls.ts` hears it): a tap puts it away, and a finger that slides on it turns the view or has the stick, as if it weren't there.
 */
import type { Card, CardAct, CardBar, RowIcon } from '../inspect/contract';
import type { Looking } from '../inspect/Looking';
import { cardSpot, isClear, type CardRoom } from './cardSpot';
import { ICONS } from './icons';

/** What the words under the crosshair are pressed as, and the card. */
export const LOOK = 'look-closer', CARD = 'look-card', TRACK = 'look-track', PIN = 'look-pin';
/** What one of the buttons on it is pressed as, before its own name (`CardDoes`). */
export const ACT = 'look-do-';

const PICTURES: Readonly<Record<RowIcon, string>> = { size: ICONS.ruler, points: ICONS.points, keeps: ICONS.passive, defends: ICONS.defensive, hunts: ICONS.aggressive, can: ICONS.bite, later: ICONS.bond, doing: ICONS.ant, told: ICONS.signal, sleeps: ICONS.sleeps, food: ICONS.food, ails: ICONS.venom };
const BARS: Readonly<Record<CardBar['id'], readonly [icon: string, name: string]>> = { torpor: [ICONS.sleeps, 'Torpor'], taming: [ICONS.bond, 'Taming'], quality: [ICONS.points, 'Effectiveness'], health: [ICONS.heart, 'Health'], stamina: [ICONS.stamina, 'Stamina'], food: [ICONS.food, 'Food'] };
/** A place is looked for for a card at least so high, points, and so much less of one without the line about its kind: it grows when she gets to know more, and is to stay where it is then. */
const TALL = 146, KIND = 36;
/** So many frames from one look whether anything has come up where it stands to the next. */
const LOOKS = 24;

const NONE: readonly never[] = [];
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
  private readonly bars = make('div', 'creature-bars');
  private readonly acts = make('div', 'creature-acts');
  private barred = '';
  private acting = '';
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
    element.append(head, under, this.bars, this.rows, this.lastLine, this.says, this.acts);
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
  private write({ name, beside, latin, level, what, health, rows, says, bars = NONE, acts = NONE }: Card): boolean {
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
    const other = this.draws(bars, acts);
    if (was !== null && was.rows.length === rows.length && was.rows.every((r, i) => r.icon === rows[i].icon && r.words === rows[i].words)) return other || (was.health === null) !== (health === null) || was.says !== says;
    // Of a line that is there already only the words are others: it keeps its place.
    if (was !== null && was.rows.length === rows.length && was.rows.every((r, i) => r.icon === rows[i].icon && Math.abs(r.words.length - rows[i].words.length) < 3)) {
      rows.forEach(({ words }, i) => say(this.rows.children[i].querySelector('span') as HTMLElement, words));
      return other;
    }
    this.rows.replaceChildren(...rows.map(({ icon, words }) => {
      const p = make('p', ''), span = make('span', '');
      p.innerHTML = PICTURES[icon];
      span.textContent = words;
      p.append(span);
      return p;
    }));
    return true;
  }

  /** Its bars, and what she can do about it. True: there are others than before. */
  private draws(bars: readonly CardBar[], acts: readonly CardAct[]): boolean {
    const barred = bars.map(({ id }) => id).join(' '), acting = acts.map(({ id }) => id).join(' '), isOther = barred !== this.barred || acting !== this.acting;
    this.element.classList.toggle('has-bars', bars.length > 0);
    if (isOther) {
      this.barred = barred;
      this.acting = acting;
      this.bars.replaceChildren(...bars.map(({ id }) => {
        const p = make('p', `is-${id}`), [icon, name] = BARS[id];
        p.innerHTML = `${icon}<span>${name}</span><i><u></u></i><b></b>`;
        return p;
      }));
      this.acts.replaceChildren(...acts.map(({ id }) => {
        const b = make('span', `is-${id}`);
        b.dataset.button = ACT + id;
        b.setAttribute('role', 'button');
        return b;
      }));
    }
    bars.forEach(({ share, words }, i) => {
      const line = this.bars.children[i], has = line.querySelector('b') as HTMLElement, to = `scaleX(${Math.min(1, Math.max(0, share)).toFixed(3)})`, bar = line.querySelector('u') as HTMLElement;
      if (has.textContent !== words) has.textContent = words;
      if (bar.style.transform !== to) bar.style.transform = to;
    });
    acts.forEach(({ words, dim }, i) => {
      const b = this.acts.children[i] as HTMLElement;
      if (b.textContent !== words) b.textContent = words;
      b.classList.toggle('is-dim', dim);
    });
    return isOther;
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
