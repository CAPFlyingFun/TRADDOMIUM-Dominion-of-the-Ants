/**
 * WHAT SHE CAN DO, over the whole screen like the journal: every ability the game has for her, by what of her it is done with, what it does in plain words, and
 * whether she has it equipped. What she puts away can't be used, wherever it lies. What the game can't do yet isn't here.
 *
 * She can always look, and is told why nothing can be changed just now. It asks the host (`Host.onEquip`) and shows what that says of her, and never what was tapped.
 */
import { isEquipped, isUnlocked, type Equipped } from '../abilities/loadout';
import { ABILITIES, ABILITY_IDS, CATEGORIES, isAllowed, isPressed, type AbilityId, type Category } from '../abilities/table';
import { isStingId, stingsOf } from '../knock/stings';
import { ANT_KINDS } from '../ants/kinds';
import { stageOf, startOf } from '../life/growth';
import type { WorldSettings } from '../settings';
import { heading, saying, Switch } from './widgets';

export interface LoadoutOptions {
  readonly her: () => Equipped;
  readonly world: () => Pick<WorldSettings, 'fantasyAbilities'>;
  /** Why she can't put one away (`on` false) or take one up just now, in words, or ''. */
  readonly whyKept: (on: boolean) => string;
  readonly onEquip: (id: AbilityId, on: boolean) => void;
}

const HEADINGS: Readonly<Record<Category, string>> = {
  mandibles: 'Mandibles', abdomen: 'Abdomen', antennae: 'Antennae', legs: 'Legs', wings: 'Wings', special: 'Special abilities', communication: 'Communication', passive: 'Passive traits',
};
const ABOUT = 'What you put away can’t be used until you equip it again. Which slot holds what can be changed anywhere but in a fight.';

/** Why it isn't hers, in words, or '': it is. Pure. */
export function lockedWords(her: Equipped, id: AbilityId, world: Pick<WorldSettings, 'fantasyAbilities'>): string {
  const { kinds, from } = ABILITIES[id];
  if (isUnlocked(her, id, world)) return '';
  if (!kinds.includes(her.kind)) return `Only for ${kinds.map((kind) => `${ANT_KINDS[kind].name}s`).join(' and ')}`;
  return her.growth < startOf(from) ? `From ${stageOf(startOf(from)).name} on` : 'You haven’t learned this yet';
}

export class AbilitiesPage {
  readonly element = document.createElement('section');
  private readonly page: HTMLElement;
  /** What it was last drawn from. */
  private shown = '';

  constructor(private readonly options: LoadoutOptions & { readonly onBack: () => void; readonly onResume: () => void }) {
    const { element } = this;
    element.className = 'set journal abilities';
    element.hidden = true;
    element.setAttribute('role', 'dialog');
    element.setAttribute('aria-modal', 'true');
    element.setAttribute('aria-label', 'Abilities');
    element.innerHTML = `
      <header class="set-head">
        <button type="button" class="set-back">Back</button>
        <h2>Abilities</h2>
        <button type="button" class="set-resume">Resume</button>
      </header>
      <div class="set-pages"><div class="set-page"></div></div>`;
    this.page = element.querySelector('.set-page') as HTMLElement;
    (element.querySelector('.set-back') as HTMLElement).addEventListener('click', () => options.onBack());
    (element.querySelector('.set-resume') as HTMLElement).addEventListener('click', () => options.onResume());
  }

  show(on: boolean): void {
    this.element.hidden = !on;
    this.shown = '';
    if (on) this.pass();
    else this.page.replaceChildren();
  }

  /** Now and then while the menu is open: the host has answered, or the fight has been over for long enough. */
  pass(): void {
    if (this.element.hidden) return;
    const { her: of, world: at, whyKept, onEquip } = this.options, her = of(), world = at(), puts = whyKept(false), takes = whyKept(true);
    // Of the stings only her own species' two: another ant's venom is nothing she could ever learn (`knock/stings.ts`).
    const there = ABILITY_IDS.filter((id) => isPressed(id) && ABILITIES[id].ready && isAllowed(id, world) && (!isStingId(id) || stingsOf(her.speciesId).includes(id))), shown = `${puts}|${takes}|${there.map((id) => `${lockedWords(her, id, world)},${isEquipped(her, id)}`).join('|')}`;
    if (shown === this.shown) return;
    this.shown = shown;
    // A switch that was just pressed keeps the keyboard.
    const had = [...this.page.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
    const row = (id: AbilityId): HTMLElement => {
      const { name, says } = ABILITIES[id], locked = lockedWords(her, id, world), on = locked === '' && isEquipped(her, id);
      const line = new Switch(name, (up) => onEquip(id, up), locked === '' ? says : `${locked}. ${says}`);
      line.element.dataset.ability = id;
      line.show(on);
      line.allow(locked === '' && (on ? puts : takes) === '');
      return line.element;
    };
    const why = takes !== '' ? takes : puts;
    const note = document.createElement('p');
    note.className = 'set-note';
    note.textContent = why;
    this.page.replaceChildren(
      ...(why === '' ? [] : [note]), saying(ABOUT),
      ...CATEGORIES.flatMap((category) => {
        const mine = there.filter((id) => ABILITIES[id].category === category);
        return mine.length === 0 ? [] : [heading(HEADINGS[category]), ...mine.map(row)];
      }),
    );
    if (had >= 0) this.page.querySelectorAll('button')[had]?.focus({ preventScroll: true });
  }

  dispose(): void {
    this.element.remove();
  }
}
