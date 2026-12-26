/**
 * WHERE TO, on the compass: a dot in its own colour at the bearing of each thing her quests ask for (`guide/`), and under
 * the compass, in words, what the one she looks toward is and how far. One that lies outside the piece of compass there is
 * to see waits at its edge, on the side to turn to. If all of them do, the words are about the first.
 *
 * What moves is as wide as the compass and moves by `transform`, so its own half is how far a mark may go.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { rangeWords, TINTS, type Aim, type Standing } from '../guide/aims';
import { ICONS } from './icons';
import { MOST_PINNED } from './pins';

/** Points of compass strip to a degree. */
export const STRIP = 1.9;
/** Farther round than this, degrees, it isn't before her; and one is turned to when it is nearer the middle by so many. */
const BEFORE = 50, CLEARLY = 5;

/** Which way something is, degrees: north is 0, east is 90. North is toward −wz. */
export const bearingTo = (from: WorldPoint, to: WorldPoint): number => ((Math.atan2(to.wx - from.wx, from.wz - to.wz) * 180) / Math.PI + 360) % 360;

/** From one bearing to another the short way round, −180..180. */
export const turnTo = (from: number, to: number): number => ((((to - from) % 360) + 540) % 360) - 180;

/** Something to see while the controls are arranged. */
const SAMPLE = { sort: 'water', what: 'Dew', far: '85 cm' } as const;

export class QuestMarks {
  private readonly marks: { readonly element: HTMLElement; shown: number; tint: string }[] = [];
  /** The quest the words are about. */
  private quest = '';
  private said = '';

  constructor(into: HTMLElement, private readonly line: HTMLElement) {
    for (let i = 0; i < MOST_PINNED; i++) {
      const element = document.createElement('i');
      element.hidden = true;
      into.append(element);
      this.marks.push({ element, shown: NaN, tint: '' });
    }
    line.hidden = true;
  }

  /** Once a frame. `soon`: it is time to say how far it is again. */
  show(here: Standing, bearing: number, aims: readonly Aim[], soon: boolean): void {
    let facing: Aim | null = null, off = 0, least = BEFORE;
    for (let i = 0; i < this.marks.length; i++) {
      const mark = this.marks[i], aim = i < aims.length ? aims[i] : null;
      if (mark.element.hidden !== (aim === null)) mark.element.hidden = aim === null;
      if (aim === null) continue;
      const turn = turnTo(bearing, bearingTo(here.at, aim.at)), seems = Math.abs(turn) - (aim.quest === this.quest ? CLEARLY : 0);
      if (seems < least) {
        least = seems;
        facing = aim;
        off = turn;
      }
      if (mark.tint !== TINTS[aim.sort]) mark.element.style.color = mark.tint = TINTS[aim.sort];
      const at = turn * STRIP;
      if (Math.abs(at - mark.shown) < 0.4) continue;
      mark.shown = at;
      mark.element.style.transform = `translateX(clamp(-50%, ${at.toFixed(1)}px, 50%))`;
    }
    if (facing === null && aims.length > 0) {
      facing = aims[0];
      off = turnTo(bearing, bearingTo(here.at, facing.at));
    }
    if (facing === null) this.say('');
    else if (soon || facing.quest !== this.quest || this.said === '') this.say(rangeWords(here, facing), facing, Math.abs(off) <= BEFORE ? 0 : Math.sign(off));
    this.quest = facing?.quest ?? '';
  }

  /** While the controls are arranged it is there, with something in it. */
  sample(on: boolean): void {
    this.said = '';
    this.line.hidden = !on;
    if (on) this.write(SAMPLE.sort, SAMPLE.what, SAMPLE.far, 0);
  }

  private say(far: string, aim?: Aim, side = 0): void {
    const now = aim === undefined ? '' : `${aim.sort} ${aim.what} ${far} ${side}`;
    if (now === this.said) return;
    this.said = now;
    this.line.hidden = aim === undefined;
    if (aim !== undefined) this.write(aim.sort, aim.what, far, side);
  }

  private write(sort: Aim['sort'], what: string, far: string, side: number): void {
    const { line } = this, icon = ICONS[sort], words = document.createElement('span'), range = document.createElement('b');
    words.textContent = what;
    range.textContent = far;
    line.style.color = TINTS[sort];
    line.innerHTML = `${side < 0 ? ICONS.caret : ''}${icon}${side > 0 ? ICONS.caret : ''}`;
    line.querySelector(`svg:nth-child(${side < 0 ? 2 : 1})`)?.after(words, range);
    line.classList.toggle('is-left', side < 0);
    line.classList.toggle('is-right', side > 0);
  }
}
