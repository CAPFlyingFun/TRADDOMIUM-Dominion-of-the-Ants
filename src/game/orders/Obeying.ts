/**
 * HOW FAR ONE OF THEM HAS GOT with what she was told (`contract.ts`): kept by whoever walks her, a guardian (`guard/Guards.ts`) or a nestmate (`colony/Colony.ts`), so that
 * both take an order the same way. It says when a task is done, or that there is no doing it, once; the host then tells her what is left, and that is her duty.
 *
 * Pure.
 */
import type { Hunt } from '../fight/contract';
import { FIRST_MODE, ORDERS, type ModeId, type Task, type Told } from './contract';
import { isGame, joins } from './rules';

/** What it takes to know whether she is through with it. */
export interface Going {
  readonly dt: number;
  /** cm from her to the player she listens to. */
  readonly far: number;
  readonly hunt: Hunt | null;
  /** cm from that player to the animal. */
  readonly prey: () => number;
  /** She has had enough. */
  readonly hurt: boolean;
  /** They are to go for this animal, though nobody has bitten it. */
  readonly sets: (name: string) => void;
}

/** cm: from her to the player, from the player to the animal, and to the animal from where she was told to wait. */
export interface Apart {
  readonly far: number;
  readonly prey: () => number;
  readonly place: () => number;
}

export class Obeying {
  told: Told | null = null;
  /** She has just heard something new. */
  fresh = false;
  /** How many things she has been told. */
  news = 0;
  /** How often she has gone for something to bring home. */
  trips = 0;
  private word = '';
  private done = -1;
  private strayed = -1;
  /** Seconds she has been at it, and that there has been nothing to go for. */
  private busy = 0;
  private lacks = 0;
  private named = false;

  constructor(private readonly says: (no: number, strays: boolean) => void) {}

  /** What the host says she has been told. True: it is something new. */
  hears(told: Told | null): boolean {
    this.told = told;
    const word = told === null ? '' : `${told.no} ${told.task?.order ?? ''} ${told.duty} ${told.mode} ${told.far}`;
    if (word === this.word) return false;
    this.word = word;
    this.fresh = true;
    this.news += 1;
    this.named = false;
    this.busy = this.lacks = this.trips = 0;
    return true;
  }

  get mode(): ModeId {
    return this.told?.mode ?? FIRST_MODE;
  }

  /** What she is to do now, while it isn't done. */
  get task(): Task | undefined {
    const { told } = this;
    return told === null || told.no === this.done ? undefined : told.task;
  }

  /** It is done, or there is no doing it. */
  finishes(): void {
    const { told } = this;
    if (told === null || told.task === undefined || this.done === told.no) return;
    this.done = told.no;
    this.says(told.no, false);
  }

  step({ dt, far, hunt, prey, hurt, sets }: Going): void {
    const { told, task } = this;
    if (told === null) return;
    // She was to wait, and has been left behind for good: she comes after her.
    if (told.duty === 'stay' && far > ORDERS.strays && this.strayed !== told.no) {
      this.strayed = told.no;
      this.says(told.no, true);
    }
    if (task === undefined) return;
    this.busy += dt;
    // Back is where she stands when she follows: farther off, if she was told to keep farther off.
    if (task.order === 'regroup' && (far < ORDERS.regroup.near * Math.max(1, ORDERS.far[told.far]) || this.busy > ORDERS.regroup.most)) this.finishes();
    if (task.order !== 'attack' && task.order !== 'mine' && task.order !== 'knockout') return;
    // Once it has to be said what it is they go for. After that, when there is nothing left to go for, it is over.
    if (task.order !== 'mine' && !this.named) {
      this.named = true;
      sets(task.aim?.name ?? '');
      return;
    }
    const is = hunt !== null && (task.order === 'mine' || hunt.prey === task.aim?.name);
    this.lacks = is ? 0 : this.lacks + dt;
    if (this.lacks > ORDERS.attack.gives || hurt || (is && prey() > ORDERS.attack.leash)) this.finishes();
  }

  /** Does she go for what there is to bite? `told`: for a reason of her own. `hers`: because it is the player's fight. */
  wants({ prey: name, why }: Pick<Hunt, 'prey' | 'why'>, { far, prey, place }: Apart): 'told' | 'hers' | null {
    const { told, task } = this;
    // Her target and her fight as well: whoever bites a player does it alone.
    if (task?.order === 'regroup' || !isGame(name)) return null;
    if (task?.order === 'mine' || ((task?.order === 'attack' || task?.order === 'knockout') && name === task.aim?.name)) return 'told';
    if (!joins(this.mode, why)) return null;
    // Who waits somewhere sees to what comes near there, unless she is called.
    if (told?.duty === 'stay' && why !== 'called') return place() < ORDERS.stay.leash ? 'told' : null;
    if (why === 'prowls' || why === 'ordered' || why === 'struck') return far < ORDERS.prowls * 2 && prey() < ORDERS.prowls * 1.5 ? 'told' : null;
    return 'hers';
  }
}
