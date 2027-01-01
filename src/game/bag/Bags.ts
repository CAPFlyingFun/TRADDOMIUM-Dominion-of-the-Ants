/**
 * THE HOST'S PART OF ALL BAGS (`bag.ts`): what goes into one, out of one, and from one into another, and why not. It is told nothing it could work out: how heavy something is that lies about by nature every phone knows and the host
 * doesn't, as everywhere else (`net/things.ts`), so that is taken from the phone, within bounds. What a piece of an animal weighs it knows itself.
 *
 *   HERS             in her life (`life/life.ts`), and saved with it
 *   AN ANIMAL'S      in its own record (`life/recruited.ts`). It eats out of that by itself (`Tamer.pass`)
 *   A NEST'S STORE   here, one for each nest. Whoever lives there gets at it, standing in the nest or right at it
 *
 * NOTHING IS EVER LOST OR DOUBLED: a thing is taken out of the one before it is put into the other, and whatever has no room stays where it was. When she dies all of hers falls out where she lies.
 *
 * Pure. The server runs this file.
 */
import type { Living } from '../ants/kinds';
import { packFor } from '../carry/weight';
import type { Life } from '../life/life';
import type { Recruited } from '../life/recruited';
import type { WorldSettings } from '../settings';
import { sumOf } from '../life/points';
import { isSchool } from '../school/contract';
import { BAG, bearsOf, EDGE, isFood, mgOf, parted, readBag, type Item } from './bag';

/** Whoever asks. */
export interface Bearer {
  readonly player: string;
  readonly life: Life;
  readonly ant: Living;
}

export interface BagsOptions {
  readonly settings: () => WorldSettings;
  /** An animal into whose inventory she may put something, or out of which she may take it, if it is near enough. Or why not, in words. */
  readonly own: (player: string, id: string, what: 'deposit' | 'withdraw') => Recruited | string;
  /** Does she get at the store of that nest just now? Why not, in words, or ''. */
  readonly atNest: (player: string, nest: string) => string;
  /** She brings this to the food store of that nest. False: it is nothing to eat after all. */
  readonly feeds: (player: string, item: Item, nest: string) => boolean;
  /** How much more one of hers may have in its inventory just now, mg, because it has somebody in its jaws (`control/hold.ts`). Left out, or Infinity: as much as there is room for. */
  readonly room?: (one: Recruited) => number;
  /** Its bag is another one now. */
  readonly tellOwn: (one: Recruited) => void;
  readonly tellStore: (nest: string, bag: readonly Item[]) => void;
  readonly no: (player: string, words: string) => void;
}

/** The tutorial anthill keeps nothing for anybody: whoever comes out of it never gets at that again. */
const ONLY_FOOD = 'Only food is kept here. Take the rest with you';
const some = (n: number): string => `${n} thing${n === 1 ? '' : 's'}`;

export class Bags {
  private readonly stores = new Map<string, Item[]>();

  constructor(private readonly options: BagsOptions) {}

  /** What is stored in that nest. */
  storeOf(nest: string): readonly Item[] {
    return this.stores.get(nest) ?? [];
  }

  /** Into her bag, from the ground or out of her jaws. Null: that went in. Else why not. */
  puts(her: Bearer, item: Item): string | null {
    const bag = her.life.bag ?? [], most = packFor(her.ant, this.options.settings());
    if (bag.length >= BAG.most) return 'Your inventory is full';
    if (mgOf(bag) + item.mg > most + EDGE) return 'Too heavy for your inventory';
    if (bag.some(({ name }) => name === item.name)) return 'You have that already';
    her.life.bag = [...bag, item];
    return null;
  }

  /** Out of her bag: these are nowhere now, and whoever asked puts them somewhere. */
  takes(her: Bearer, names: readonly string[]): Item[] {
    const { out, stay } = parted(her.life.bag ?? [], names);
    if (out.length > 0) this.keeps(her.life, stay);
    return out;
  }

  /** All of it falls out. */
  empties(life: Life): readonly Item[] {
    const all = life.bag ?? [];
    delete life.bag;
    return all;
  }

  private keeps(life: Life, bag: Item[]): void {
    if (bag.length > 0) life.bag = bag;
    else delete life.bag;
  }

  /** From her into one of hers or into a store, or (`back`) the other way. As many of them as there is room for. True: something has changed hands. */
  moves(her: Bearer, names: readonly string[], other: string, back: boolean): boolean {
    const { no } = this.options, there = this.placeOf(her, other, back ? 'withdraw' : 'deposit');
    if (typeof there === 'string') {
      no(her.player, there);
      return false;
    }
    const mine = her.life.bag ?? [], from = back ? there.bag : mine, { out, stay } = parted(from, names), into = [...(back ? mine : there.bag)];
    const most = back ? { mg: packFor(her.ant, this.options.settings()), many: BAG.most } : there.most;
    if (!back && there.onlyFood && !out.some(({ look }) => isFood(look))) {
      no(her.player, ONLY_FOOD);
      return false;
    }
    let mg = mgOf(into), left = 0;
    for (const item of out) {
      // Seeds and meat are eaten at home: they go where all food goes, and are no longer things.
      if (there.isStore && !back && isFood(item.look)) {
        if (this.options.feeds(her.player, item, other)) continue;
        stay.push(item);
        left += 1;
        continue;
      }
      if ((!back && there.onlyFood) || into.length >= most.many || mg + item.mg > most.mg + EDGE) {
        stay.push(item);
        left += 1;
        continue;
      }
      into.push(item);
      mg += item.mg;
    }
    if (left > 0) no(her.player, back ? `No room for ${some(left)}` : `${there.name} has no room for ${some(left)}`);
    if (left === out.length) return false;
    this.keeps(her.life, back ? into : stay);
    there.keep(back ? stay : into);
    return true;
  }

  /** Right out of her jaws into one of them. Null: that went in. Else why not. */
  lays(her: Bearer, item: Item, other: string): string | null {
    const there = this.placeOf(her, other);
    if (typeof there === 'string') return there;
    if (there.isStore && isFood(item.look)) return this.options.feeds(her.player, item, other) ? null : 'That can’t go in the food store';
    if (there.onlyFood) return ONLY_FOOD;
    if (there.bag.length >= there.most.many || mgOf(there.bag) + item.mg > there.most.mg + EDGE) return `${there.name} has no room for that`;
    there.keep([...there.bag, item]);
    return null;
  }

  /** These out of one of hers, to lie on the ground. */
  sheds(one: Recruited, names?: readonly string[]): Item[] {
    const { out, stay } = parted(one.bag ?? [], names ?? (one.bag ?? []).map(({ name }) => name));
    if (out.length > 0) this.setOwn(one, stay);
    return out;
  }

  private setOwn(one: Recruited, bag: readonly Item[]): void {
    if (bag.length > 0) one.bag = bag;
    else delete one.bag;
    this.options.tellOwn(one);
  }

  private placeOf(her: Bearer, other: string, what: 'deposit' | 'withdraw' = 'deposit'): { readonly name: string; readonly isStore: boolean; readonly onlyFood: boolean; readonly bag: readonly Item[]; readonly most: { readonly mg: number; readonly many: number }; readonly keep: (bag: readonly Item[]) => void } | string {
    if (other.startsWith('n:')) {
      const why = this.options.atNest(her.player, other);
      if (why !== '') return why;
      return { name: 'The store', isStore: true, onlyFood: isSchool(other), bag: this.storeOf(other), most: { mg: Infinity, many: BAG.stored }, keep: (bag) => this.setStore(other, [...bag]) };
    }
    const one = this.options.own(her.player, other, what);
    if (typeof one === 'string') return one;
    // With somebody in its jaws it takes no more than it can carry besides her.
    const mg = Math.min(bearsOf(one, sumOf(one.points.wild, one.points.bonus, one.points.earned), this.options.settings()), mgOf(one.bag) + (this.options.room?.(one) ?? Infinity));
    return mg <= 0 ? `${one.name} can’t carry anything` : { name: one.name, isStore: false, onlyFood: false, bag: one.bag ?? [], most: { mg, many: BAG.most }, keep: (bag) => this.setOwn(one, bag) };
  }

  private setStore(nest: string, bag: Item[]): void {
    if (bag.length > 0) this.stores.set(nest, bag);
    else this.stores.delete(nest);
    this.options.tellStore(nest, bag);
  }

  // ---- A save ----------------------------------------------------------------------------------------

  save(): readonly (readonly [string, readonly Item[]])[] {
    return [...this.stores];
  }

  open(raw: unknown): void {
    this.stores.clear();
    for (const one of Array.isArray(raw) ? (raw as unknown[]) : []) {
      if (!Array.isArray(one) || typeof one[0] !== 'string' || !/^n:\d{1,6}$/.test(one[0])) continue;
      const bag = readBag(one[1], BAG.stored);
      if (bag.length > 0) this.stores.set(one[0], bag);
    }
  }
}
