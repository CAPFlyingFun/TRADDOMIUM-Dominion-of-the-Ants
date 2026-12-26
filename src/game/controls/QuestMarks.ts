/**
 * WHERE TO, on the compass: a badge with the picture of each thing her quests ask for at its bearing (`guide/`), and under
 * the compass, in words, what the one she looks toward is and how far. That one is bigger. One that lies outside the piece of
 * compass there is to see waits at its edge, on the side to turn to. If all of them do, the words are about the first.
 *
 * In a nest the way isn't straight: there the badge stands where the tunnel leads next, and what is told is how far she still has to walk.
 *
 * What moves is as wide as the compass and moves by `transform`, so its own half is how far a mark may go.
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
/** Farther round than this, degrees, it isn't before her; and one is turned to when it is nearer the middle by so many. */
const BEFORE = 50, CLEARLY = 5;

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

const farWords = (here: Standing, aim: Aim, way: Way | null): string => (way === null ? rangeWords(here, nextOf(here, aim)) : way.left < 1 ? 'here' : lengthWords(way.left));

export class QuestMarks {
  private readonly marks: { readonly element: HTMLElement; shown: number; dressed: string; first: boolean }[] = [];
  /** The quest the words are about. */
  private quest = '';
  private what = '';
  private said = '';

  constructor(into: HTMLElement, private readonly line: HTMLElement) {
    for (let i = 0; i < MOST_SHOWN; i++) {
      const element = document.createElement('i');
      element.hidden = true;
      into.append(element);
      this.marks.push({ element, shown: NaN, dressed: '', first: false });
    }
    line.hidden = true;
  }

  /** Once a frame. `soon`: it is time to say how far it is again. `wayOf`: how to get there where the way isn't straight. */
  show(here: Standing, bearing: number, aims: readonly Aim[], soon: boolean, wayOf: (aim: Aim) => Way | null = straight): void {
    let facing: Aim | null = null, off = 0, least = BEFORE;
    for (let i = 0; i < this.marks.length; i++) {
      const mark = this.marks[i], aim = i < aims.length ? aims[i] : null;
      if (mark.element.hidden !== (aim === null)) mark.element.hidden = aim === null;
      if (aim === null) continue;
      const turn = turnTo(bearing, bearingTo(here.at, wayOf(aim)?.toward ?? nextOf(here, aim).at)), seems = Math.abs(turn) - (aim.quest === this.quest ? CLEARLY : 0);
      if (seems < least) {
        least = seems;
        facing = aim;
        off = turn;
      }
      this.dress(mark, aim);
      const at = turn * STRIP;
      if (Math.abs(at - mark.shown) < 0.4) continue;
      mark.shown = at;
      mark.element.style.transform = `translateX(clamp(-50%, ${at.toFixed(1)}px, 50%))`;
    }
    // What she is after in a fight comes before all else.
    if (aims.length > 0 && aims[0].sort === 'prey') facing = null;
    if (facing === null && aims.length > 0) {
      facing = aims[0];
      off = turnTo(bearing, bearingTo(here.at, wayOf(facing)?.toward ?? nextOf(here, facing).at));
    }
    for (let i = 0; i < this.marks.length; i++) {
      const mark = this.marks[i], first = facing !== null && aims[i] === facing;
      if (mark.first !== first) mark.element.classList.toggle('is-first', mark.first = first);
    }
    if (facing === null) this.say('');
    else if (soon || facing.quest !== this.quest || facing.what !== this.what || this.said === '') this.say(farWords(here, facing, wayOf(facing)), facing, Math.abs(off) <= BEFORE ? 0 : Math.sign(off));
    this.quest = facing?.quest ?? '';
    this.what = facing?.what ?? '';
  }

  /** While the controls are arranged it is there, with something in it. */
  sample(on: boolean): void {
    this.said = '';
    this.line.hidden = !on;
    if (on) this.write(SAMPLE, SAMPLE.what, SAMPLE.far, 0);
  }

  private dress(mark: { readonly element: HTMLElement; dressed: string }, aim: Aim): void {
    const now = `${aim.sort} ${pictureOf(aim)}`;
    if (now === mark.dressed) return;
    mark.dressed = now;
    mark.element.style.color = TINTS[aim.sort];
    mark.element.innerHTML = `<b>${PLATE}${painted(pictureOf(aim))}</b>`;
  }

  private say(far: string, aim?: Aim, side = 0): void {
    const now = aim === undefined ? '' : `${aim.sort} ${aim.shape} ${aim.what} ${far} ${side}`;
    if (now === this.said) return;
    this.said = now;
    this.line.hidden = aim === undefined;
    if (aim !== undefined) this.write(aim, aim.what, far, side);
  }

  private write(aim: Pick<Aim, 'sort' | 'shape'>, what: string, far: string, side: number): void {
    const { line } = this, words = document.createElement('span'), range = document.createElement('b');
    words.textContent = what;
    range.textContent = far;
    line.style.color = TINTS[aim.sort];
    line.innerHTML = `${side < 0 ? ICONS.caret : ''}${painted(pictureOf(aim))}${side > 0 ? ICONS.caret : ''}`;
    line.querySelector('img')?.after(words, range);
    line.classList.toggle('is-left', side < 0);
    line.classList.toggle('is-right', side > 0);
  }
}
