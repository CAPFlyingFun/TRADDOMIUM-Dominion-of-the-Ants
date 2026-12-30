/**
 * HER STATS, over the whole screen like the journal and her abilities: who she is, what her species is better and worse at, how far it is to the next level, and the six stats she
 * can put her points into (Joshua and ChatGPT, 2026-12-28).
 *
 * A POINT IS ONLY LAID DOWN AT FIRST. + shows what it would make of the stat, `523 → 543`, and − takes it up again. Spend asks the host for all of them at once, and Undo takes all of
 * them up. What stands there afterwards is what the host says of her, and never what was tapped. Whoever leaves the page without Spend has spent nothing.
 *
 * WHAT CAN'T BE DONE is dimmed, by the very rule the host goes by (`life/spending.ts`), and says why when it is tapped all the same.
 *
 * All six numbers are asked of `life/stats.ts`, with the points that lie there and without.
 */
import { ANT_KINDS } from '../ants/kinds';
import { SPECIES } from '../ants/species';
import { strengthsHtml } from '../ants/strengths';
import { mostFor, packFor } from '../carry/weight';
import { biteOf } from '../fight/prey';
import { stageOf } from '../life/growth';
import { HIGHEST_LEVEL, pointsLeft, xpFor, type Life } from '../life/life';
import { countOf, STAT_IDS, type Points, type StatId } from '../life/points';
import { pointsWords, RESETS, whyNoReset, whyNotSpend, withPoints } from '../life/spending';
import { statOf } from '../life/stats';
import type { WorldSettings } from '../settings';
import { ICONS } from './icons';

export interface StatsOptions {
  readonly life: () => Life;
  /** What she can lift goes by how big ants are in this world. */
  readonly world: () => WorldSettings;
  /** She is in the tutorial anthill, where nothing is spent yet. */
  readonly learning: () => boolean;
  readonly onSpend: (on: Points) => void;
  readonly onReset: () => void;
}

const ROWS: Readonly<Record<StatId, { readonly name: string; readonly says: string; readonly icon: string; readonly unit?: string }>> = {
  health: { name: 'Health', says: 'How much you can take', icon: ICONS.heart },
  stamina: { name: 'Stamina', says: 'How long you run, fly and hold on', icon: ICONS.bolt },
  food: { name: 'Food', says: 'How much you can eat, and how long it lasts', icon: ICONS.food },
  water: { name: 'Water', says: 'How much you can drink, and how long it lasts', icon: ICONS.water },
  carry: { name: 'Carrying', says: 'How heavy a thing you can lift in your jaws', icon: ICONS.grab, unit: 'mg' },
  pack: { name: 'Inventory', says: 'How much you can collect and take along', icon: ICONS.bag, unit: 'mg' },
  bite: { name: 'Bite', says: 'How hard you bite and hold on', icon: ICONS.bite },
};
/** From above: what she lifts and what she bears belong together. */
const SHOWN: readonly StatId[] = ['health', 'stamina', 'food', 'water', 'carry', 'pack', 'bite'];
const LESS_AND_LESS = 'Each further point in the same stat gives a little less than the one before.';
const ASKS = 'Take all points back?';
/** ms the host has to answer. Then she may try again. */
const ANSWERS = 3000;

/** Two of a number, with as many digits after the point as it takes to tell them apart, two at the most: `523` and `543`, `41.2` and `42.3`. Pure. */
export function numberWords(now: number, then = now): readonly [string, string] {
  const say = (v: number, digits: number): string => String(Number(v.toFixed(digits)));
  let digits = now < 100 ? 1 : 0;
  while (digits < 2 && now !== then && say(now, digits) === say(then, digits)) digits += 1;
  return [say(now, digits), say(then, digits)];
}

/** What a stat of hers comes to in the game itself: points, what one bite does, and mg. Pure. */
export function amountOf(life: Life, id: StatId, world: WorldSettings): number {
  const { caste, speciesId, growth, points } = life, her = { kind: caste, speciesId, growth, points };
  return id === 'carry' ? mostFor(her, world) : id === 'pack' ? packFor(her, world) : id === 'bite' ? biteOf(her) : statOf(her, id);
}

const write = (e: Element, words: string): void => {
  if (e.textContent !== words) e.textContent = words;
};
const mark = (e: Element, name: string, value: string): void => {
  if (e.getAttribute(name) !== value) e.setAttribute(name, value);
};

export class StatsPage {
  readonly element = document.createElement('section');
  private readonly rows: Readonly<Record<StatId, HTMLElement>>;
  /** What she has laid down and not spent yet. */
  private on: Points = {};
  /** What she has asked for: how many points were spent before, how often she had taken them back, and until when the host is waited for, ms. */
  private asked: { readonly spent: number; readonly resets: number; readonly until: number } | null = null;
  /** What was last drawn. */
  private shown = '';
  /** Why something she tapped can't be done. */
  private why = '';

  constructor(private readonly options: StatsOptions & { readonly onBack: () => void; readonly onResume: () => void }) {
    const { element } = this;
    element.className = 'set journal stats';
    element.hidden = true;
    element.setAttribute('role', 'dialog');
    element.setAttribute('aria-modal', 'true');
    element.setAttribute('aria-label', 'Stats');
    element.innerHTML = `
      <header class="set-head">
        <button type="button" class="set-back">Back</button>
        <h2>Stats</h2>
        <button type="button" class="set-resume">Resume</button>
      </header>
      <div class="stats-body">
        <div class="stats-her">
          <h3></h3>
          <p class="stats-is"></p>
          <p class="stats-nature"></p>
          <div class="stats-xp"><i></i></div>
          <small></small>
          <p class="stats-left"></p>
          <p class="stats-why" role="status"></p>
          <div class="stats-do"><button type="button" class="stats-undo">Undo</button><button type="button" class="stats-spend">Spend</button></div>
          <button type="button" class="stats-reset">Take all points back</button>
        </div>
        <div class="stats-all">${SHOWN.map((id) => {
          const { name, says, icon } = ROWS[id];
          return `<div class="stat" data-stat="${id}">${icon}<div><b>${name}</b><i></i><small>${says}</small></div><output><b></b><span></span></output><button type="button" class="stat-less" aria-label="One point less in ${name}">−</button><button type="button" class="stat-more" aria-label="One point more in ${name}">+</button></div>`;
        }).join('')}<p>${LESS_AND_LESS}</p></div>
      </div>
      <div class="hud-ask" role="alertdialog" aria-label="${ASKS}" hidden><div><h2>${ASKS}</h2><p></p><button type="button" class="ask-stay">Keep them</button><button type="button" class="ask-go">Take them back</button></div></div>`;
    this.rows = Object.fromEntries(STAT_IDS.map((id) => [id, this.find(`[data-stat="${id}"]`)])) as unknown as Record<StatId, HTMLElement>;
    const tap = (what: string, does: () => void): void => this.find(what).addEventListener('click', does);
    tap('.set-back', () => options.onBack());
    tap('.set-resume', () => options.onResume());
    for (const id of STAT_IDS) {
      tap(`[data-stat="${id}"] .stat-more`, () => this.lay(id, 1));
      tap(`[data-stat="${id}"] .stat-less`, () => this.lay(id, -1));
    }
    tap('.stats-undo', () => {
      const none = countOf(this.on) === 0;
      if (this.asked === null) this.on = {};
      this.say(none ? 'There’s nothing to undo' : '');
    });
    tap('.stats-spend', () => this.spend());
    tap('.stats-reset', () => {
      const no = whyNoReset(options.life(), options.learning());
      if (no === '') this.ask(true);
      this.say(no);
    });
    tap('.ask-stay', () => this.ask(false));
    tap('.ask-go', () => {
      this.ask(false);
      this.waits();
      options.onReset();
      this.pass();
    });
  }

  private find(what: string): HTMLElement {
    return this.element.querySelector(what) as HTMLElement;
  }

  show(on: boolean): void {
    this.element.hidden = !on;
    this.on = {};
    this.asked = null;
    this.why = this.shown = '';
    this.ask(false);
    if (on) this.pass();
  }

  private ask(on: boolean): void {
    this.find('.hud-ask').hidden = !on;
    if (on) write(this.find('.hud-ask p'), `You get ${pointsWords(countOf(this.options.life().points))} to spend again. You can do this once.`);
  }

  /** One point more or one less in this stat, laid down only. */
  private lay(id: StatId, more: 1 | -1): void {
    const next = { ...this.on, [id]: (this.on[id] ?? 0) + more }, no = this.asked !== null ? '' : more > 0 ? whyNotSpend(this.options.life(), next, this.options.learning()) : '';
    if (this.asked === null && no === '' && (next[id] ?? 0) >= 0) this.on = next;
    this.say(no);
  }

  private spend(): void {
    const { options, on } = this, no = whyNotSpend(options.life(), on, options.learning());
    if (this.asked === null && no === '') {
      this.waits();
      options.onSpend(Object.fromEntries(STAT_IDS.filter((id) => (on[id] ?? 0) > 0).map((id) => [id, on[id]])));
    }
    this.say(no);
  }

  /** The host has been asked, and until it has answered nothing more is. */
  private waits(): void {
    const { points, resets = 0 } = this.options.life();
    this.asked = { spent: countOf(points), resets, until: performance.now() + ANSWERS };
  }

  private say(words: string): void {
    this.why = words;
    this.pass();
  }

  /** Now and then while the menu is open, and at every tap. Writes to the page only what has changed. */
  pass(): void {
    if (this.element.hidden) return;
    const { options, asked } = this, life = options.life(), world = options.world(), learning = options.learning(), { caste, speciesId, growth, level, points, resets = 0 } = life;
    if (asked !== null && (countOf(points) !== asked.spent || resets !== asked.resets)) {
      // It is hers now, and stands in her life.
      this.on = {};
      this.asked = null;
    } else if (asked !== null && performance.now() > asked.until) this.asked = null;
    const { on, why } = this, down = countOf(on), left = pointsLeft(life) - down, waits = this.asked !== null, xp = Math.floor(life.xp), stage = stageOf(growth);
    const shown = [speciesId, caste, growth, level, xp, resets, learning, life.health > 0, waits, why, world.antSize, ...STAT_IDS.flatMap((id) => [points[id], on[id]])].join();
    if (shown === this.shown) return;
    this.shown = shown;

    write(this.find('h3'), speciesId === undefined ? ANT_KINDS[caste].name : SPECIES[speciesId].name);
    write(this.find('.stats-is'), `${ANT_KINDS[caste].name} · ${stage.name} · Level ${level}`);
    // She is of one species as long as the page is open: this is written once.
    const nature = this.find('.stats-nature');
    if (nature.dataset.of !== speciesId) {
      nature.dataset.of = speciesId;
      nature.innerHTML = speciesId === undefined ? '' : strengthsHtml(speciesId);
    }
    const next = xpFor(level), highest = level >= HIGHEST_LEVEL;
    mark(this.find('.stats-xp i'), 'style', `transform: scaleX(${highest ? 1 : Math.min(1, xp / next).toFixed(3)})`);
    write(this.find('.stats-her small'), highest ? 'The highest level there is' : `${xp.toLocaleString('en-US')} of ${next.toLocaleString('en-US')} XP to level ${level + 1}`);
    write(this.find('.stats-left'), left <= 0 && down === 0 ? 'No points to spend' : `${pointsWords(left)} ${down > 0 ? 'left' : 'to spend'}`);
    this.find('.stats-left').classList.toggle('is-none', left <= 0);
    write(this.find('.stats-why'), why);
    // Any one more point is as good as any other: the rule asks how many there are and not what for.
    const dims = (what: string, no: boolean): void => mark(this.find(what), 'aria-disabled', String(no || waits)), more = whyNotSpend(life, { ...on, health: (on.health ?? 0) + 1 }, learning) !== '';
    for (const id of STAT_IDS) {
      const row = this.rows[id], { unit } = ROWS[id], has = points[id] ?? 0, lies = on[id] ?? 0, [now, then] = numberWords(amountOf(life, id, world), amountOf(withPoints(life, on), id, world));
      write(row.querySelector('i') as Element, has > 0 ? pointsWords(has) : '');
      write(row.querySelector('output b') as Element, unit === undefined || lies > 0 ? now : `${now} ${unit}`);
      write(row.querySelector('output span') as Element, lies > 0 ? `→ ${then}${unit === undefined ? '' : ` ${unit}`}` : '');
      row.classList.toggle('is-laid', lies > 0);
      dims(`[data-stat="${id}"] .stat-more`, more);
    }
    write(this.find('.stats-spend'), down > 0 ? `Spend ${pointsWords(down)}` : 'Spend');
    dims('.stats-spend', whyNotSpend(life, on, learning) !== '');
    dims('.stats-undo', down === 0);
    // Once it is used up there is nothing more to be said of it.
    this.find('.stats-reset').hidden = resets >= RESETS;
    dims('.stats-reset', whyNoReset(life, learning) !== '');
  }

  dispose(): void {
    this.element.remove();
  }
}
