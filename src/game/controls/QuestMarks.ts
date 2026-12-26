/**
 * WHERE TO, on the compass: a badge with the picture of each thing her quests ask for at its bearing (`guide/`). The one she
 * looks toward is bigger and has a tag, which hangs from the compass under it and says what it is and how far. One that lies
 * outside the piece of compass there is to see waits at its edge, on the side to turn to, and the one with the tag has an
 * arrow there. If all of them do, the tag is the first one's.
 *
 * In a nest the way isn't straight: there the badge stands where the tunnel leads next, and what is told is how far she still has to walk.
 *
 * What moves is as wide as the compass and moves by `transform`, so its own half is how far a mark may go. The tag stays
 * under its badge as far as it can, but never sticks out past an end of the compass (`--half` in the stylesheet, half of it).
 */
import type { WorldPoint } from '../../engine/world/coords';
import { nextOf, rangeWords, TINTS, type Aim, type Standing } from '../guide/aims';
import { lengthWords } from '../quest/words';
import type { Way } from '../trail/Trails';
import { hexagon, ICONS } from './icons';
import { painted, type Painted } from './painted';
import { MOST_SHOWN } from './pins';

/** Points of compass strip to a degree. */
export const STRIP = 1.9;
/** So many points of the tag hang out under the compass (`.hud-aim` in the stylesheet). */
export const TAG = 25;
/** Farther round than this, degrees, it isn't before her; and one is turned to when it is nearer the middle by so many. */
const BEFORE = 50, CLEARLY = 5;
/** Farther round than this it is behind her, and stays at the end of the compass where it is: it would jump to and fro. */
const BEHIND = 165;

/** Which way something is, degrees: north is 0, east is 90. North is toward −wz. */
export const bearingTo = (from: WorldPoint, to: WorldPoint): number => ((Math.atan2(to.wx - from.wx, from.wz - to.wz) * 180) / Math.PI + 360) % 360;

/** From one bearing to another the short way round, −180..180. */
export const turnTo = (from: number, to: number): number => ((((to - from) % 360) + 540) % 360) - 180;

/** Something to see while the controls are arranged. */
const SAMPLE = { sort: 'water', shape: 'take', what: 'Dew', far: '85 cm' } as const;

/** What a badge is drawn on. */
const PLATE = `<svg viewBox="0 0 24 26" aria-hidden="true"><path d="${hexagon(24, 26)}"/></svg>`;
/** What stands for it: a way in or out looks like one, whatever lies behind it. */
const pictureOf = ({ sort, shape }: Pick<Aim, 'sort' | 'shape'>): Painted => (shape === 'mouth' ? 'mouth' : sort);
const straight = (): null => null;
/** The room that is kept for how far it is, in digits, so that the tag stays as wide while she walks: `85 cm`, `12.3 m`, and what is said behind it. */
const roomFor = (far: string): number => (far.endsWith(' up') ? 7.4 : far.endsWith(' down') ? 9.3 : 5.4);

const farWords = (here: Standing, aim: Aim, way: Way | null): string => (way === null ? rangeWords(here, nextOf(here, aim)) : way.left < 1 ? 'here' : lengthWords(way.left));

interface Mark {
  readonly element: HTMLElement;
  /** How far she would have to turn for it, degrees, and where it was last put for that, points. */
  turn: number;
  shown: number;
  dressed: string;
  /** With the tag. And the side its arrow is on, −1 or 1, or 0 without one. */
  first: boolean;
  side: number;
}

export class QuestMarks {
  private readonly marks: Mark[] = [];
  private readonly name = document.createElement('span');
  private readonly range = document.createElement('b');
  /** The quest the tag is about, and where the tag is. */
  private quest = '';
  private what = '';
  private said = '';
  private side = 0;
  private hangs = NaN;

  constructor(into: HTMLElement, private readonly tag: HTMLElement) {
    for (let i = 0; i < MOST_SHOWN; i++) {
      const element = document.createElement('i');
      element.hidden = true;
      into.append(element);
      this.marks.push({ element, turn: 0, shown: NaN, dressed: '', first: false, side: 0 });
    }
    tag.append(this.name, this.range);
    tag.hidden = true;
  }

  /** Once a frame. `soon`: it is time to say how far it is again. `wayOf`: how to get there where the way isn't straight. */
  show(here: Standing, bearing: number, aims: readonly Aim[], soon: boolean, wayOf: (aim: Aim) => Way | null = straight): void {
    let facing = -1, least = BEFORE;
    for (let i = 0; i < this.marks.length; i++) {
      const mark = this.marks[i], aim = i < aims.length ? aims[i] : null;
      if (mark.element.hidden !== (aim === null)) mark.element.hidden = aim === null;
      if (aim === null) {
        mark.turn = 0;
        continue;
      }
      let turn = turnTo(bearing, bearingTo(here.at, wayOf(aim)?.toward ?? nextOf(here, aim).at));
      const seems = Math.abs(turn) - (aim.quest === this.quest ? CLEARLY : 0);
      if (seems < least) {
        least = seems;
        facing = i;
      }
      if (Math.abs(turn) > BEHIND && turn * mark.turn < 0) turn -= Math.sign(turn) * 360;
      mark.turn = turn;
      this.dress(mark, aim);
      const at = turn * STRIP;
      if (Math.abs(at - mark.shown) < 0.4) continue;
      mark.shown = at;
      mark.element.style.transform = `translateX(clamp(-50%, ${at.toFixed(1)}px, 50%))`;
    }
    // What she is after in a fight comes before all else.
    if (aims.length > 0 && (facing < 0 || aims[0].sort === 'prey')) facing = 0;
    const aim = facing < 0 ? null : aims[facing];
    if (aim === null) this.say('');
    else {
      const { turn, shown } = this.marks[facing];
      if (soon || aim.quest !== this.quest || aim.what !== this.what || this.said === '') {
        this.side = Math.abs(turn) <= BEFORE ? 0 : Math.sign(turn);
        this.say(farWords(here, aim, wayOf(aim)), aim);
      }
      this.hang(shown);
    }
    for (let i = 0; i < this.marks.length; i++) this.point(this.marks[i], i === facing, i === facing ? this.side : 0);
    this.quest = aim?.quest ?? '';
    this.what = aim?.what ?? '';
  }

  /** While the controls are arranged it is there, with something in it. */
  sample(on: boolean): void {
    const [mark] = this.marks;
    this.said = '';
    this.tag.hidden = mark.element.hidden = !on;
    for (const other of this.marks.slice(1)) other.element.hidden = true;
    if (!on) return;
    this.write(SAMPLE, SAMPLE.what, SAMPLE.far);
    this.dress(mark, SAMPLE);
    this.point(mark, true, 0);
    mark.element.style.transform = 'none';
    mark.shown = NaN;
    this.hang(0);
  }

  private dress(mark: Mark, aim: Pick<Aim, 'sort' | 'shape'>): void {
    const now = `${aim.sort} ${pictureOf(aim)}`;
    if (now === mark.dressed) return;
    mark.dressed = now;
    mark.element.style.color = TINTS[aim.sort];
    mark.element.innerHTML = `<b>${PLATE}${painted(pictureOf(aim))}</b>${ICONS.caret}`;
  }

  /** The one with the tag is bigger, and has an arrow to the side she has to turn to. */
  private point(mark: Mark, first: boolean, side: number): void {
    if (mark.first === first && mark.side === side) return;
    mark.first = first;
    mark.side = side;
    mark.element.className = first ? `is-first${side < 0 ? ' is-left' : side > 0 ? ' is-right' : ''}` : '';
  }

  /** Under its badge, but no farther than to the end of the compass. */
  private hang(at: number): void {
    if (Math.abs(at - this.hangs) < 0.4) return;
    this.hangs = at;
    this.tag.style.transform = `translateX(clamp(-1 * var(--half), ${at.toFixed(1)}px - 50%, var(--half) - 100%))`;
  }

  private say(far: string, aim?: Aim): void {
    const now = aim === undefined ? '' : `${aim.sort} ${aim.what} ${far}`;
    if (now === this.said) return;
    this.said = now;
    this.tag.hidden = aim === undefined;
    if (aim !== undefined) this.write(aim, aim.what, far);
  }

  private write({ sort }: Pick<Aim, 'sort'>, what: string, far: string): void {
    const { name, range, tag } = this;
    tag.style.color = TINTS[sort];
    name.textContent = what;
    range.textContent = far;
    range.style.minWidth = `${roomFor(far)}ch`;
  }
}
