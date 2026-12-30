/**
 * "HOUSEFLY TRUSTS YOU NOW": one quiet moment when an animal has become hers (step 8 of the approved direction), with the name it was given and what it does from now on. `Keep` leaves it at that, and so does whoever just walks on.
 * `Change` lets the player write another name. It stops nothing: she can go on under it.
 *
 * Time on it goes by the frames, so it waits while the menu is open, and it waits for whoever is writing. On a phone the keyboard takes the lower half of the glass: then only the name is left of it, right at the top.
 */
import { NAME_LONG } from '../app/limits';
import { spareOf, type Recruited } from '../life/recruited';
import { canFollow } from '../tame/own';
import { CREATURES, isCreature } from '../wild/species';
import { ICONS } from './icons';

/** Seconds it stays, and how long it takes to go. */
const STAYS = 14, GOING = 0.3;

/** What it does from now on, in a line. */
export const doesNow = ({ species, told }: Pick<Recruited, 'species' | 'told'>): string =>
  species === 'aphid' ? 'It stays where you set it down. Stroke it now and then, and it gives you honeydew' : told?.duty === 'follow' ? 'It comes along with you' : canFollow(species) ? 'It waits here. Call it with your signals' : 'It stays here';

export class WonCard {
  readonly element = document.createElement('section');
  private readonly waiting: Recruited[] = [];
  private readonly name: HTMLElement;
  private readonly box: HTMLInputElement;
  private now: Recruited | null = null;
  private left = 0;

  /** `onName`: the player calls it something else. */
  constructor(private readonly onName: (id: string, name: string) => void) {
    const { element } = this, find = <E extends HTMLElement>(what: string): E => element.querySelector(what) as E;
    element.className = 'hud-won';
    element.hidden = true;
    element.setAttribute('role', 'status');
    element.innerHTML = `<i>${ICONS.bond}</i><small></small><strong></strong><span></span><div class="won-keeps"><button type="button" class="won-keep">Keep</button><button type="button" class="won-change">Change</button></div>
      <div class="won-names"><input type="text" maxlength="${NAME_LONG}" aria-label="Its name" autocomplete="off" spellcheck="false" enterkeyhint="done"><button type="button" class="won-save">Save</button></div>`;
    this.name = find('strong');
    this.box = find<HTMLInputElement>('input');
    find('.won-keep').addEventListener('click', () => this.goes());
    find('.won-change').addEventListener('click', () => {
      element.classList.add('is-typing');
      this.box.value = this.now?.name ?? '';
      this.box.focus();
      this.box.select();
    });
    // The keyboard stays until the tap has landed: what it was on mustn't move from under it.
    find('.won-save').addEventListener('pointerdown', (e) => e.preventDefault());
    find('.won-save').addEventListener('click', () => this.save());
    this.box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) this.save();
      if (e.key === 'Escape') this.goes();
      e.stopPropagation();
    });
  }

  tell(it: Recruited): void {
    this.waiting.push(it);
  }

  private save(): void {
    const { now, box } = this, called = box.value.trim();
    if (now !== null && called !== '' && called !== now.name) this.onName(now.id, called);
    this.goes();
  }

  private goes(): void {
    this.box.blur();
    this.element.classList.remove('is-typing');
    this.left = Math.min(this.left, GOING);
  }

  /** Once a frame, while nothing is in front of it. True: it is on, and whatever else there is to say waits. */
  pass(seconds: number): boolean {
    const { element } = this;
    if (this.left <= 0) {
      const next = this.waiting.shift();
      if (next === undefined) return false;
      this.now = next;
      (element.querySelector('small') as HTMLElement).textContent = `${isCreature(next.species) ? CREATURES[next.species].name : 'It'} trusts you now`;
      this.name.textContent = next.name;
      const spare = spareOf(next);
      (element.querySelector('span') as HTMLElement).textContent = `${doesNow(next)}${spare > 0 ? `. Level ${next.life.level}, with ${spare} points to spend in its inventory` : ''}`;
      element.classList.remove('is-going', 'is-typing');
      element.hidden = false;
      this.left = STAYS + GOING;
      return true;
    }
    if (!element.classList.contains('is-typing')) this.left -= seconds;
    element.classList.toggle('is-going', this.left <= GOING);
    if (this.left <= 0) element.hidden = true;
    return true;
  }
}
