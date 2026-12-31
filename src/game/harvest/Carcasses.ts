/**
 * THE DEAD ANIMALS THAT LIE ABOUT, on my own phone: where each lies, how much is left of it and where, what my ant can eat of it or cut off it, and
 * when it is gone. It knows no animal by sight. Whoever draws that sort does (`BodyView`), so a worm and whatever comes after it are harvested alike.
 *
 * WHAT IS LEFT is the host's number and nothing else (`forage/Stock.ts`). This looks at it once a frame, and when it is another
 * one, the body is made to fit: what is drawn, stood on, bitten and cut are the same places.
 *
 * TO CUT A PIECE OFF, the button is Grab: with her jaws at an animal she gets a piece of that, as big as she can carry, and it is hers
 * like anything else she picks up (`carry/Loads.ts`).
 */
import type { Loads } from '../carry/Loads';
import { FOODS } from '../forage/foods';
import type { Offer } from '../forage/offers';
import type { SourceState } from '../forage/Stock';
import { insectParts } from '../life/names';
import type { Ask } from '../life/happenings';
import type { WorldLink } from '../net/link';
import type { Vec3 } from '../vec';
import { mostIn, type CarcassState } from './carcass';
import type { Bite, BodyView, Cutter, Harvest, Remains } from './contract';
import { evenParts, sharesOf } from './parts';

export interface CarcassesOptions {
  readonly link: WorldLink;
  readonly loads: Loads;
  /** Whoever draws this sort of animal, or null: nobody does. */
  readonly viewOf: (species: string) => BodyView | null;
  /** Ask the host for something in the name of one of these ants: mine, or a nestmate. */
  readonly ask: (who: string, ask: Ask) => void;
}

interface Lying {
  readonly state: CarcassState;
  readonly view: BodyView;
  readonly most: number;
  /** What was heard of it last, and seconds since it was laid here. */
  known: SourceState | undefined;
  age: number;
  remains: Remains;
  offers: readonly Offer[];
}

const UP: Vec3 = Object.freeze({ x: 0, y: 1, z: 0 });
/** Seconds the host has to say how much there is of one. */
const HEARS = 10;

export class Carcasses implements Harvest {
  private readonly all = new Map<string, Lying>();
  /** The same lists until something in them changes. */
  remains: readonly Remains[] = [];
  /** Where there is something to eat of any of them, for `Forage`. */
  offers: readonly Offer[] = [];

  constructor(private readonly options: CarcassesOptions) {
    for (const carcass of options.link.remains?.carcasses ?? []) this.put(carcass);
  }

  /** One was brought down, and lies like this now. `was`: the living one, by its id among the insects. */
  lay(carcass: CarcassState, was?: string): void {
    this.put(carcass, was);
    this.options.link.ask({ ask: 'lies', carcass });
  }

  /** Somebody else has said how one lies that was brought down in this room. False: it lies here already. */
  hears(carcass: CarcassState, was?: string): boolean {
    if (this.all.has(carcass.name)) return false;
    this.put(carcass, was);
    return true;
  }

  private put(state: CarcassState, was?: string): void {
    const species = insectParts(state.name)?.species ?? '', view = this.options.viewOf(species), most = mostIn(state.name, state.size);
    if (view === null) return;
    view.lay(state, was);
    this.all.set(state.name, { state, view, most, known: undefined, age: 0, remains: { name: state.name, species, left: 0, most, bites: [] }, offers: [] });
  }

  /** Once a frame. */
  update(dt: number): void {
    const { stock } = this.options.link, now = this.options.link.worldMs();
    let changed = false;
    for (const [name, l] of this.all) {
      l.age += dt;
      const known = stock.known(name), left = stock.left(name, now);
      if (!stock.has(name, now)) {
        if (known === undefined && l.age < HEARS) continue;
        l.view.leave(name);
        this.all.delete(name);
        changed = true;
        continue;
      }
      if (known === l.known) continue;
      l.known = known;
      this.fit(l, left, known?.parts);
      changed = true;
    }
    if (!changed) return;
    this.remains = [...this.all.values()].map((l) => l.remains);
    this.offers = [...this.all.values()].flatMap((l) => l.offers);
  }

  /** So much is left of it, and here. */
  private fit(l: Lying, left: number, parts: readonly number[] | undefined): void {
    const { view, most, state: { name }, remains: { species } } = l;
    view.wear(name, sharesOf(parts ?? evenParts(left), most));
    const spots = view.spots(name);
    l.remains = { name, species, left, most, bites: spots.map(({ at, out, along }) => ({ at, out, along })) };
    l.offers = spots.map(({ middle, round, along }) => ({ name, food: FOOD, at: middle, out: UP, round, flat: false, falls: 0, drop: false, inside: false, along }));
  }

  /** What Grab would cut something off, with her mouth at this: for `Loads.carrion`. */
  carrionAt(offer: Offer | null): Loads['carrion'] {
    const l = offer?.along === undefined ? undefined : this.all.get(offer.name), at = l?.remains.bites.find((b) => b.along === offer?.along);
    return l === undefined || at === undefined ? null : { name: l.state.name, species: l.remains.species, left: l.remains.left, at };
  }

  cut(who: string, name: string, at: Bite, as?: Cutter): void {
    const l = this.all.get(name), { link, loads, ask } = this.options, from = l === undefined ? null : { name, species: l.remains.species, left: l.remains.left, at };
    if (from === null) return;
    if (who === link.me) loads.cut(from, link.settings.now);
    else {
      const wants = loads.cutBy(who, from, link.settings.now, as);
      if (wants !== null) ask(who, wants);
    }
  }
}

const FOOD = 'meat' satisfies keyof typeof FOODS;
