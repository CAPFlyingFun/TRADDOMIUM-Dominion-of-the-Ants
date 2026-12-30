/**
 * HER SIGNALS, ON HER OWN PHONE: what the crosshair is on, who would hear her, and what she has just said (`contract.ts` for what all of it means). The world writes what
 * there is to see and to hear (`scene/Pointer.ts`), the wheel shows it and picks (`controls/Wheel.ts`), and the world sends what was picked. There is one of these, in the cockpit.
 *
 * THE TARGET IS LOCKED WHEN THE WHEEL OPENS and stays that one until it closes, however the picture turns meanwhile.
 *
 * AN ALLY UNDER THE CROSSHAIR is whom she means, and not what she wants done: then the wheel is for that one alone. She stays picked for the next order too, so that she can
 * be pointed at first and the target after her. But whoever is carrying something with her is right before her all the time, and isn't meant by that.
 *
 * WHAT IS TO BE CARRIED (`load`) is a target of its own: what she has hold of comes before whatever the crosshair is on. Where it is too heavy for her a button on the screen asks everybody near for help with it
 * (`asks`, `controls/AskLine.ts`), without the wheel.
 *
 * Pure.
 */
import type { Target } from '../aim/contract';
import type { AntKindId } from '../ants/kinds';
import type { Lifting } from '../carry/weight';
import { MOST_HANDS } from '../net/things';
import type { Vec3 } from '../vec';
import { ORDERS, type AimAt, type Command, type FarId, type ModeId, type OrderId, type Told, type WhoId } from './contract';
import { NOBODY_TO_CARRY, whyNot, whyNotShe } from './rules';

/** What the crosshair is on, and what this phone knows of it that the host doesn't (`aim/contract.ts`). */
export type Aimed = Target;
/** What an order can be about: a web is the spot it hangs at. */
const asAim = (aim: Pick<Target, 'sort' | 'name' | 'title' | 'at'>): AimAt => {
  const { sort, name, title, at } = aim;
  return sort === 'web' ? { sort: 'spot', name: '', title: '', at } : { sort, name, title, at };
};

const asThing = ({ name, title, at }: Pick<Burden, 'name' | 'title' | 'at'>): AimAt => ({ sort: 'thing', name, title, at });

/** Somebody who might hear her. */
export interface Near {
  readonly name: string;
  readonly called: string;
  /** Null: an animal that was won over. */
  readonly kind: AntKindId | null;
  readonly group: 'guardians' | 'colony' | 'creatures';
  readonly told: Told | null;
  /** cm from her. */
  readonly far: number;
  /** As in `Ally` (`rules.ts`). */
  readonly cant?: (command: Pick<Command, 'order'>) => string;
}

/** Something to be carried, what it is called, and where it is. */
export interface Burden extends Lifting {
  readonly title: string;
  readonly at: Vec3;
}

/** What there is on the wheel, the call for help among it: from the top on round to the right. */
export const RING = ['help', 'attack', 'knockout', 'mine', 'gather', 'move', 'carry', 'stay', 'follow', 'regroup', 'resume'] as const;
export type RingId = (typeof RING)[number];

const { hears: HEARS, colony: COLONY } = ORDERS;
const GROUPS = ['guardians', 'creatures', 'colony', 'all'] as const satisfies readonly WhoId[];

export class Signals {
  /** She can give signals at all: not in the tutorial anthill, nor while she is dead or on a journey. */
  isOn = false;
  /** This player, by name. */
  me = '';
  /** What the crosshair is on now, or null. The bare ground counts. */
  live: Aimed | null = null;
  /** What there is to be carried, and how many it takes, or null (`carry/Loads.ts`). While the wheel is open it is the same thing all the time. */
  load: Burden | null = null;
  near: readonly Near[] = [];
  /** Some animal is hers, near or not. */
  owns = false;
  /** Why nothing can be brought home from here, why there is no target of hers to go for, and why she can't call for help, in words, or ''. */
  noGather = '';
  noMine = '';
  noHelp = '';
  isOpen = false;
  /** What it was on when the wheel opened. */
  target: Aimed | null = null;
  who: WhoId = 'guardians';
  /** The one she has picked, by name. */
  one: string | null = null;
  far: FarId = 'normal';
  /** What came of the last thing she said while the wheel was open, in words, until the wheel has read it: it stands in the way of the line at the top. */
  heard = '';
  /** And what came of asking for help with what is too heavy for her, until the line that says so has read it (`controls/AskLine.ts`). */
  comes = '';
  private group: (typeof GROUPS)[number] = 'guardians';
  private said: Command[] = [];

  /** What she would be pointing at. */
  get aim(): Aimed | null {
    return this.isOpen ? this.target : this.live;
  }

  /** The one she has picked, as she is now, or null. */
  get chosen(): Near | null {
    return this.near.find(({ name }) => name === this.one) ?? null;
  }

  open(): void {
    if (this.isOpen || !this.isOn) return;
    this.isOpen = true;
    this.target = this.live;
    const ally = this.near.find(({ name }) => name === this.target?.name);
    if (ally !== undefined && !this.isAtIt(ally)) {
      this.one = ally.name;
      this.who = 'one';
    } else if (this.count(this.who) === 0) this.who = GROUPS.find((who) => this.count(who) > 0) ?? this.group;
  }

  close(): void {
    this.isOpen = false;
    this.target = null;
    this.heard = '';
  }

  /** Nothing of it is left: another world, or she can't just now. */
  still(): void {
    this.close();
    this.live = this.load = null;
    this.near = [];
    this.said = [];
    this.comes = '';
  }

  pick(who: WhoId): void {
    if (who === 'one' && this.chosen === null) return;
    this.who = who;
    if (who !== 'one') this.group = who;
  }

  /** Who would hear her, of these. */
  hearing(who: WhoId = this.who): readonly Near[] {
    const hears = this.near.filter(({ group, far }) => far <= (group === 'colony' ? HEARS.colony : HEARS.guardian));
    if (who === 'one') return hears.filter(({ name }) => name === this.one);
    const mates = hears.filter(({ group }) => group === 'colony').sort((a, b) => Number(b.told !== null) - Number(a.told !== null) || a.far - b.far).slice(0, COLONY.most);
    return who === 'colony' ? mates : [...hears.filter(({ group }) => group !== 'colony' && (who === 'all' || group === who)), ...(who === 'all' ? mates : [])];
  }

  /** Why none of her animals hears her. */
  get noCreatures(): string {
    return this.owns ? 'None of your creatures is near enough to hear you' : 'You have no creatures of your own yet';
  }

  count(who: WhoId): number {
    return this.hearing(who).length;
  }

  /** What all of those she means have been told alike, or null: each something else, or nobody. */
  get mode(): ModeId | null {
    const all = new Set(this.hearing().filter(({ group, told }) => group !== 'colony' || told !== null).map(({ told }) => told?.mode ?? 'assist'));
    return all.size === 1 ? [...all][0] : null;
  }

  /** She has hold of something that lies there, for with those who have hold of it already it can't be lifted. */
  get lacks(): Burden | null {
    const { load } = this;
    return load !== null && load.held && !load.up ? load : null;
  }

  /** She helps with what is to be carried. */
  private readonly isAtIt = ({ told }: Near): boolean => told?.task?.order === 'carry' && told.by === this.me && told.task.aim?.name === this.load?.name;

  /** Some of these have lifted food for her, and wait. */
  private haveFood(all: readonly Near[]): boolean {
    const { load, target } = this;
    return load !== null && load.up && !load.held && load.food && target?.sort !== 'food' && target?.sort !== 'thing' && all.some(this.isAtIt);
  }

  /** Why this can't be said just now, in words, or ''. */
  whyNot(what: RingId | ModeId | 'far'): string {
    if (what === 'help') return this.noHelp;
    const order = (what in ORDERS.orders ? what : undefined) as OrderId | undefined, { load } = this, aim = order === 'carry' ? load === null ? null : { ...asThing(load), foe: '', food: '' } : this.target;
    // What they have lifted already they bring home from wherever they are.
    if (order === 'gather' && this.haveFood(this.hearing())) return '';
    if (order !== undefined) {
      const no = whyNot({ order, ...(aim === null ? {} : { aim: asAim(aim) }) });
      if (no !== '') return no;
      if (order === 'carry' && load !== null && load.needs > MOST_HANDS) return `Too heavy even for ${MOST_HANDS} ants`;
      if ((order === 'attack' || order === 'knockout') && aim !== null && aim.foe !== '') return aim.foe;
      if (order === 'mine' && this.noMine !== '') return this.noMine;
      // Pointed at something that can't be brought home, she has to hear so. The bare ground, or somebody, is no such thing.
      if (order === 'gather' && this.noGather !== '' && this.target?.stance !== 'asleep') return this.noGather;
      if (order === 'gather' && aim !== null && (aim.sort === 'food' || aim.sort === 'thing') && aim.food !== '') return aim.food;
    }
    const all = this.hearing();
    if (all.length === 0) return this.who === 'guardians' ? 'Nobody goes with you' : this.who === 'creatures' ? this.noCreatures : 'Nobody is near enough to hear you';
    const nos = all.map((a) => whyNotShe({ order }, a, this.me));
    return nos.some((no) => no === '') ? '' : nos[0];
  }

  /** She says it. The world hears it in `take`. */
  say(what: Exclude<RingId, 'help'> | ModeId | 'far'): void {
    const { who, one, far, target } = this, base = { who, far, ...(who === 'one' && one !== null ? { one } : {}) };
    if (what === 'far') this.said.push(base);
    else if (what in ORDERS.modes) this.said.push({ ...base, mode: what as ModeId });
    else this.said.push({ ...base, order: what as OrderId, ...this.about(what as OrderId, target) });
    // An order for one alone is that. The next is for all of them again, unless she is picked once more.
    if (who === 'one' && what !== 'far' && !(what in ORDERS.modes)) this.who = this.group;
  }

  /** The button under the line that says what it takes: everybody near is asked to help with what she has hold of. Returns why nobody can, or ''. */
  asks(): string {
    if (this.lacks === null) return '';
    if (this.lacks.needs > MOST_HANDS) return `Too heavy even for ${MOST_HANDS} ants`;
    if (!this.hearing('all').some((a) => whyNotShe({ order: 'carry' }, a, this.me) === '')) return NOBODY_TO_CARRY;
    this.said.push({ who: 'all', far: this.far, order: 'carry', ...this.about('carry', null) });
    return '';
  }

  private about(order: OrderId, target: Aimed | null): Pick<Command, 'aim' | 'mg' | 'food'> {
    const { load } = this;
    if (order === 'carry') return load === null ? {} : { aim: asThing(load), mg: load.mg, ...(load.food ? { food: true } : {}) };
    if (target === null || (order !== 'attack' && order !== 'knockout' && order !== 'gather' && order !== 'move')) return {};
    const { sort, name, title, at } = target;
    if (order === 'move') return { aim: { sort: 'spot', name: '', title: '', at } };
    // For one that sleeps they bring what it eats.
    if (order === 'gather' && target.stance !== 'asleep' && ((sort !== 'food' && sort !== 'thing') || target.food !== '')) return {};
    return { aim: asAim({ sort, name, title, at }) };
  }

  take(): readonly Command[] {
    if (this.said.length === 0) return NOTHING;
    const { said } = this;
    this.said = [];
    return said;
  }
}
const NOTHING: readonly Command[] = Object.freeze([]);
