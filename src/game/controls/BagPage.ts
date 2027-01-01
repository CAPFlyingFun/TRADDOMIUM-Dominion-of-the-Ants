/**
 * HER INVENTORY, over the whole screen like the journal (Joshua, 2026-12-30: “more of a traditional inventory like ARK”, after the one in Beyond Extinction): what she has collected on the left with what it has room for, and on the right
 * whoever or whatever is near enough to give something to: an animal of hers, the store of her nest, a nestmate she looks at.
 *
 * THINGS OF ONE SORT LIE ON ONE HEAP. A tap on a heap chooses it, and then the buttons under it say what can be done with it: one of them, or all.
 * What she has in her jaws lies there as well, with a mark of its own, and has a bar of its own: that is another limit. What is in her two stomachs is only told, and given away.
 *
 * AN ANIMAL OF HERS has a second page here, its stats: a tap on + puts one of its points there at once (`Tamer.trains`). In a room it has a third, who else may do what with it (`AnimalShares.ts`). ONE OF SOMEBODY ELSE'S that she may use is here like her own, with the pages she may see. ONE THAT SLEEPS shows what lies before it.
 *
 * It shows what the host has said and asks for everything else. Nothing changes because it was tapped.
 */
import { weightWords } from '../aim/words';
import { BAG, bearsOf, heapsOf, liftsOf, mgOf, type Heap, type Item } from '../bag/bag';
import { wordOfLook } from '../ground/load';
import { pictureOfLook } from '../map/pictured';
import { CREATURES, isCreature } from '../wild/species';
import { foodWord, OF_CROP, TORPOR } from '../knock/numbers';
import { countOf, isStatId, sumOf, type StatId } from '../life/points';
import { gainedBy, spareOf, type Recruited } from '../life/recruited';
import { pointsWords } from '../life/spending';
import { spendable } from '../tame/bonus';
import { statsOfOwn } from '../tame/own';
import type { WorldSettings } from '../settings';
import { sharesPage, shareTaps, type ShareDoes, type Sharing } from './AnimalShares';
import { ICONS } from './icons';
import { numberWords } from './StatsPage';
import { PAINTED } from './painted';

/** Somebody or something she can give to. */
export interface BagOther {
  /** `o:…`, `n:…`, an ant's name, or a wild one's that sleeps. */
  readonly id: string;
  readonly title: string;
  readonly sort: 'creature' | 'store' | 'ant' | 'sleeper';
  readonly bag: readonly Item[];
  /** The most it bears, mg. Infinity: whatever there is room for. */
  readonly most: number;
  /** Why nothing can be given or taken just now, or ''. */
  readonly why: string;
  /** Of an animal of hers all there is to know. */
  readonly own?: Recruited;
  /** The store of the tutorial anthill: it takes food and nothing else, and there is nothing to be had from it. */
  readonly onlyFood?: true;
  /** Something more to say of it. */
  readonly says?: string;
  /** Of one of hers in a room: who else may do what. And of somebody else's: whose it is, and whether she may spend its points. */
  readonly sharing?: Sharing;
  readonly theirs?: { readonly by: string; readonly trains: boolean; readonly puts: boolean; readonly takes: boolean };
  /** Of one that sleeps: what is to be brought to it, in a word or two, whether it eats what lies on this heap, and whether it drinks out of her reserve. */
  readonly wants?: string;
  readonly eats?: (heap: Pick<Heap, 'look' | 'of'>) => boolean;
  readonly drinks?: boolean;
}

export interface BagNow {
  readonly bag: readonly Item[];
  readonly jaws: Item | null;
  /** What her inventory has room for, and what she lifts in her jaws, mg. */
  readonly most: number;
  readonly lifts: number;
  readonly food: number;
  readonly water: number;
  readonly others: readonly BagOther[];
  readonly settings: WorldSettings;
}

export type BagDoes =
  | { readonly does: 'collect' }
  | { readonly does: 'lays'; readonly with: string }
  | { readonly does: 'drop'; readonly names: readonly string[]; readonly with?: string }
  | { readonly does: 'gives' | 'takes'; readonly names: readonly string[]; readonly with: string }
  | { readonly does: 'train'; readonly stat: StatId; readonly with: string }
  /** All its points where the game thinks best, or back what was dealt to it by chance once. */
  | { readonly does: 'spreads' | 'anew'; readonly with: string }
  | { readonly does: 'share'; readonly what: 'honeydew' | 'water'; readonly with: string }
  | ShareDoes;

export interface BagOptions {
  /** Null: she lies there without any health left. */
  /** `wants`: the animal of hers whose page is open. It is there however far off it is. */
  readonly now: (wants: string) => BagNow | null;
  readonly on: (what: BagDoes) => void;
}

const capital = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);
/** `Pebble`, `Spider meat`. */
export const nameOfHeap = ({ look, of }: Pick<Heap, 'look' | 'of'>): string => (of === '' ? capital(wordOfLook(look)) : CREATURES[of as keyof typeof CREATURES]?.meat?.name ?? 'Meat');
const keyOf = (where: string, { look, of }: Pick<Heap, 'look' | 'of'>): string => `${where}|${look}|${of}`;
const JAWS = 'jaws';

/** `12 / 40 mg · 30%`. Pure. */
export function loadedWords(has: number, most: number): string {
  const share = most > 0 ? Math.round((100 * Math.min(most, has)) / most) : 0, number = (mg: number): string => (mg < 9.95 ? String(Number(mg.toFixed(1))) : mg.toFixed(0));
  return `${number(has)} / ${number(most)} mg · ${share}%`;
}

export class BagPage {
  readonly element = document.createElement('section');
  private readonly body: HTMLElement;
  /** Which heap is chosen, and beside whom she stands. */
  private chosen = '';
  private other = '';
  /** Of an animal of hers its stats are to be seen, and not what it carries. */
  private stats = false;
  /** Or who else may do what with it, and for whom that is being said. */
  private sharing = false;
  private whom = '';
  private shown = '';

  constructor(private readonly options: BagOptions & { readonly onBack: () => void; readonly onResume: () => void }) {
    const { element } = this;
    element.className = 'set bag';
    element.hidden = true;
    element.setAttribute('role', 'dialog');
    element.setAttribute('aria-modal', 'true');
    element.setAttribute('aria-label', 'Inventory');
    element.innerHTML = `
      <header class="set-head"><button type="button" class="set-back">Back</button><h2>Inventory</h2><button type="button" class="set-resume">Resume</button></header>
      <div class="bag-body"></div>`;
    this.body = element.querySelector('.bag-body') as HTMLElement;
    (element.querySelector('.set-back') as HTMLElement).addEventListener('click', () => options.onBack());
    (element.querySelector('.set-resume') as HTMLElement).addEventListener('click', () => options.onResume());
    this.body.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-bag]');
      if (b !== null) this.press(b.dataset.bag as string);
    });
  }

  show(on: boolean): void {
    this.element.hidden = !on;
    this.shown = '';
    if (on) this.draw();
    else this.body.replaceChildren();
  }

  /** The next time it opens, on what this animal of hers can do, or on who else may do what with it. */
  turnTo(id: string, sharing = false): void {
    this.other = id;
    this.sharing = sharing;
    this.stats = !sharing;
  }

  /** A few times a second while it is open. */
  pass(): void {
    if (!this.element.hidden) this.draw();
  }

  dispose(): void {
    this.element.remove();
  }

  // ---- What it says ----------------------------------------------------------------------------------

  private draw(): void {
    const now = this.options.now(this.other), html = now === null ? '<p class="bag-none">You can’t do that now</p>' : this.page(now);
    if (html === this.shown) return;
    this.shown = html;
    const [mine, theirs] = [...this.body.querySelectorAll('.bag-heaps')].map((e) => e.scrollTop);
    this.body.innerHTML = html;
    const heaps = this.body.querySelectorAll('.bag-heaps');
    if (heaps[0]) heaps[0].scrollTop = mine ?? 0;
    if (heaps[1]) heaps[1].scrollTop = theirs ?? 0;
  }

  private beside({ others }: BagNow): BagOther | null {
    return others.find(({ id }) => id === this.other) ?? others[0] ?? null;
  }

  private page(now: BagNow): string {
    const { bag, jaws, most, lifts, food, water, others } = now, other = this.beside(now);
    const left = `
      <div class="bag-side">
        <h3>You<small>${bag.length} / ${BAG.most}</small></h3>
        <div class="bag-bars">${barOf('Inventory', mgOf(bag), most)}${barOf('Jaws', jaws?.mg ?? 0, lifts, 'is-jaws')}</div>
        <div class="bag-heaps">${jaws === null ? '' : tile({ look: jaws.look, of: jaws.piece?.of ?? '', mg: jaws.mg, names: [jaws.name] }, JAWS, this.chosen, 'Jaws')}${heapsOf(bag).map((h) => tile(h, 'me', this.chosen)).join('')}${bag.length === 0 && jaws === null ? '<p class="bag-none">Nothing yet. Tap Collect beside something that is small enough: a pebble, a twig, a seed, a piece of meat</p>' : ''}</div>
        ${this.mineDoes(now, other)}
        <p class="bag-reserve">${ICONS.crop}<span>Reserve stomach: ${Math.floor(food)} food, ${Math.floor(water)} water</span>${this.shares(now, other)}</p>
      </div>`;
    if (other === null) return `${left}<div class="bag-side"><p class="bag-none">Go up to an animal of yours, or to the food store at home, to give something</p></div>`;
    const tabs = others.length < 2 ? '' : `<div class="bag-tabs">${others.map(({ id, title }) => `<button type="button" data-bag="to ${id}" aria-pressed="${id === other.id}">${safe(title)}</button>`).join('')}</div>`, has = mgOf(other.bag);
    const page = this.sharing && other.sharing !== undefined ? 'share' : this.stats && other.own !== undefined && other.theirs?.trains !== false ? 'stats' : 'bag';
    if (page === 'share' && other.sharing !== undefined) return `${left}<div class="bag-side">${tabs}${headOf(other, page)}${sharesPage(other.sharing, this.whom, other.own?.species ?? '')}</div>`;
    if (page === 'stats' && other.own !== undefined) return `${left}<div class="bag-side">${tabs}${headOf(other, page)}${statsOf(other.own, now.settings)}</div>`;
    const bar = other.sort === 'sleeper' ? `<p class="bag-says"><span>${safe(other.says ?? '')}</span></p>` : other.sort === 'ant' || other.most === 0 ? '' : other.onlyFood === true ? '' : other.sort === 'store' ? `<p class="bag-says"><b>${other.bag.length} / ${BAG.stored} things</b><span>${has > 0 ? `${weightWords(has)} · ` : ''}${safe(other.says ?? '')}</span></p>`
      : `<div class="bag-bars">${barOf('Inventory', has, other.most)}</div>`;
    const none = other.sort === 'sleeper' ? `No food lies before it. Give it ${other.wants ?? 'meat'}, and it eats by itself` : other.sort === 'ant' ? 'She carries nothing. Give her food or water from your reserve' : other.most === 0 ? 'It can’t carry anything' : other.onlyFood === true ? 'Seeds go to your little sisters. Tap yours, then Store. What you keep goes out into the world with you' : other.sort === 'store' ? 'Nothing is stored here yet. Food goes straight into the colony’s food' : `It carries nothing. Give it ${ownWord(other.own)}, and it eats by itself when it is hungry`;
    return `${left}
      <div class="bag-side">
        ${tabs}${headOf(other, page)}
        ${bar}
        <div class="bag-heaps">${other.bag.length === 0 ? `<p class="bag-none">${none}</p>` : heapsOf(other.bag).map((h) => tile(h, other.id, this.chosen)).join('')}</div>
        ${other.why === '' ? this.theirsDoes(other) : `<p class="bag-none">${other.why}</p>`}
      </div>`;
  }

  private heap(where: string, bag: readonly Item[]): Heap | null {
    return heapsOf(bag).find((h) => keyOf(where, h) === this.chosen) ?? null;
  }

  private mineDoes({ bag, jaws }: BagNow, other: BagOther | null): string {
    const sleeps = other?.sort === 'sleeper', to = other !== null && other.why === '' && other.sort !== 'ant' && (sleeps || other.most > 0) && other.theirs?.puts !== false ? other : null, word = to?.sort === 'store' ? 'Store' : 'Give';
    if (jaws !== null && this.chosen.startsWith(`${JAWS}|`)) return does([['collect', 'Collect'], ...(to === null || (sleeps && to.eats?.({ look: jaws.look, of: jaws.piece?.of ?? '' }) !== true) ? [] : [['lays', word] as const])]);
    const heap = this.heap('me', bag);
    return heap === null ? does([]) : does([...both('drop', 'Drop', heap), ...(to === null || (sleeps && to.eats?.(heap) !== true) ? [] : both('gives', word, heap))]);
  }

  private theirsDoes(other: BagOther): string {
    const heap = this.heap(other.id, other.bag);
    if (heap === null || other.sort === 'sleeper' || other.theirs?.takes === false) return does([]);
    return does([...both('takes', 'Take', heap), ...(other.sort === 'creature' ? both('shed', 'Drop', heap) : [])]);
  }

  private shares({ food, water }: BagNow, other: BagOther | null): string {
    if (other === null || other.why !== '' || other.sort === 'creature' || other.onlyFood === true) return '';
    if (other.sort === 'sleeper') return food >= TORPOR.food.portion && other.drinks !== false ? '<button type="button" data-bag="share honeydew">Feed it</button>' : '';
    return `${food >= 1 ? '<button type="button" data-bag="share honeydew">Give food</button>' : ''}${water >= 1 ? '<button type="button" data-bag="share water">Give water</button>' : ''}`;
  }

  // ---- What is tapped --------------------------------------------------------------------------------

  private press(what: string): void {
    const now = this.options.now(this.other);
    if (now === null) return;
    const [verb, ...more] = what.split(' '), arg = more.join(' '), other = this.beside(now), { on } = this.options;
    if (verb === 'pick') this.chosen = this.chosen === arg ? '' : arg;
    else if (verb === 'to') this.other = arg;
    else if (verb === 'stats') {
      this.stats = arg === 'on';
      this.sharing = arg === 'share';
    } else if (verb === 'whom') this.whom = arg;
    else if (verb === 'turn' || verb === 'recalls' || verb === 'private') {
      if (other?.sharing !== undefined) for (const one of shareTaps(verb, arg, this.whom, other.id, other.sharing)) on(one);
    }
    else if (verb === 'train' && other !== null && isStatId(arg)) on({ does: 'train', stat: arg, with: other.id });
    else if ((verb === 'spreads' || verb === 'anew') && other !== null) on({ does: verb, with: other.id });
    else if (verb === 'collect') on({ does: 'collect' });
    else if (verb === 'lays' && other !== null) on({ does: 'lays', with: other.id });
    else if (verb === 'share' && other !== null) on({ does: 'share', what: arg === 'water' ? 'water' : 'honeydew', with: other.id });
    else {
      const theirs = verb === 'takes' || verb === 'shed', heap = theirs ? (other === null ? null : this.heap(other.id, other.bag)) : this.heap('me', now.bag);
      if (heap === null) return;
      // One of them: the lightest things aren't worth a choice, so it is the last that was put there.
      // No more at once than anybody has room for: a longer list the host wouldn't read.
      const names = arg === 'all' ? heap.names.slice(0, BAG.most) : heap.names.slice(-1);
      if (verb === 'drop') on({ does: 'drop', names });
      else if (verb === 'shed' && other !== null) on({ does: 'drop', names, with: other.id });
      else if ((verb === 'gives' || verb === 'takes') && other !== null) on({ does: verb, names, with: other.id });
    }
    this.draw();
  }
}

const barOf = (what: string, has: number, most: number, look = ''): string =>
  `<p class="bag-bar"><span>${what}</span><i class="bag-load"><i class="${look}" style="width:${(100 * (most > 0 ? Math.min(1, has / most) : 0)).toFixed(1)}%"></i></i><b>${loadedWords(has, most)}</b></p>`;

/** What the way to each of its pages is pressed as. */
const PAGES = { bag: 'stats off', stats: 'stats on', share: 'stats share' } as const;

/** Who it is. Of an animal of hers with its level and how many points it has to spend, and the way to its other page. */
function headOf({ title, sort, bag, most, own, sharing, theirs }: BagOther, now: 'bag' | 'stats' | 'share'): string {
  if (own === undefined) return `<h3>${safe(title)}</h3>`;
  const spare = spareOf(own), page = (to: typeof now, words: string): string => `<button type="button" data-bag="${PAGES[to]}" aria-pressed="${to === now}">${words}</button>`;
  return `<h3>${safe(title)}<small>${theirs === undefined ? '' : `${safe(theirs.by)}’s · `}Level ${own.life.level}${sort === 'creature' && most > 0 && now === 'bag' ? ` · ${bag.length} / ${BAG.most}` : ''}</small></h3><div class="bag-tabs">${page('bag', 'Inventory')}${theirs?.trains === false ? '' : page('stats', spare > 0 ? `Stats · ${pointsWords(spare)}` : countOf(own.points.bonus) > 0 ? 'Stats · free reset' : 'Stats')}${sharing === undefined ? '' : page('share', 'Share')}</div>`;
}

const STATS: Readonly<Partial<Record<StatId, readonly [string, string]>>> = { health: ['Health', ICONS.heart], stamina: ['Stamina', ICONS.bolt], bite: ['Bite', ICONS.bite], carry: ['Carrying', ICONS.grab], pack: ['Inventory', ICONS.bag] };

/** What it can do, what a point more would make of that, and where its points came from. */
function statsOf(own: Recruited, settings: WorldSettings): string {
  const { species, points } = own, spare = spareOf(own);
  if (!isCreature(species)) return '';
  const at = (it: Recruited, id: StatId): number => (id === 'pack' || id === 'carry' ? (id === 'pack' ? bearsOf : liftsOf)(it, sumOf(it.points.wild, it.points.bonus, it.points.earned), settings) : statsOfOwn(it)?.[id] ?? 0), all = sumOf(points.wild, points.bonus, points.earned);
  const rows = spendable(species).map((id) => {
    const more = { ...own, points: { ...points, earned: sumOf(points.earned, { [id]: 1 }) } }, [now, then] = numberWords(at(own, id), at(more, id)), [name, icon] = STATS[id] ?? [id, ''], unit = id === 'pack' || id === 'carry' ? ' mg' : '';
    return `<div class="stat">${icon}<div><b>${name}</b><i>${(all[id] ?? 0) > 0 ? pointsWords(all[id] as number) : ''}</i></div><output><b>${now}${unit}</b>${spare > 0 ? `<span>→ ${then}</span>` : ''}</output><span></span>${spare > 0 ? `<button type="button" class="stat-more" data-bag="train ${id}" aria-label="One point more in ${name}">+</button>` : '<span></span>'}</div>`;
  }).join('');
  const wild = countOf(points.wild), given = countOf(points.bonus) + (own.given ?? 0), gained = gainedBy(own);
  const dealt = countOf(points.bonus), again = dealt === 0 ? '' : `<p class="bag-spare"><span>${pointsWords(dealt)} went where chance put them when you tamed it. Take them back once, for free, and place them yourself</span><button type="button" data-bag="anew">Take back</button></p>`;
  const auto = spare === 0 ? '' : `<p class="bag-spare"><span>${pointsWords(spare)} to spend. Tap + yourself, or leave it to what a ${CREATURES[species].name.toLowerCase()} is good at</span><button type="button" data-bag="spreads">Auto-allocate</button></p>`;
  return `<div class="bag-heaps is-stats">${auto}${again}${rows}<p class="bag-none">Level ${wild + 1} in the wild${given > 0 ? `, ${given} more for how well you tamed it` : ''}${gained > 0 ? `, ${gained} gained with you` : ''}. What it was born with stays as it is</p></div>`;
}

/** What one of hers eats out of its inventory, in a word or two. */
const ownWord = (own: Recruited | undefined): string => (own !== undefined && isCreature(own.species) ? foodWord(own.species) : 'meat');
const safe = (words: string): string => words.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const both = (verb: string, word: string, { names }: Heap): (readonly [string, string])[] => (names.length === 1 ? [[`${verb} all`, word]] : [[`${verb} one`, `${word} 1`], [`${verb} all`, `${word} all`]]);
/** There is always room for them, or everything would jump at each tap. */
const does = (all: readonly (readonly [string, string])[]): string => `<div class="bag-does">${all.map(([verb, words]) => `<button type="button" data-bag="${verb}">${words}</button>`).join('')}</div>`;

function tile(heap: Heap, where: string, chosen: string, mark = ''): string {
  const key = keyOf(where, heap), { names, mg } = heap, name = heap.of === OF_CROP ? 'Your reserve' : nameOfHeap(heap);
  return `<button type="button" class="bag-heap" data-bag="pick ${key}" aria-pressed="${key === chosen}"><img alt="" src="${PAINTED[pictureOfLook(heap.look)]}" draggable="false"><b>${name}</b><small>${weightWords(mg)}</small>${names.length > 1 ? `<em>×${names.length}</em>` : ''}${mark === '' ? '' : `<u>${mark}</u>`}</button>`;
}
