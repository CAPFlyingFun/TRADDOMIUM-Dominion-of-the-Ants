/**
 * AN ANIMAL THAT FLIES, AS WHOM THE PLAYER GOES ABOUT (`contract.ts`): the housefly, and whoever gets a row in `data/flight.json` after it. It is moved as her own ant is, by the very same code (`ants/motion.ts`): the stick, Up, Down, Fly and Land,
 * the lean into a turn, coming down on a wall or a stem and walking on from there. Only its numbers are its own, so a player who can fly a Flyer ant can fly this.
 *
 * THE ANIMAL MOVES ITSELF when its turn comes (`OnWings.ts`): here the wish of the thumbs is only kept for it. So it is drawn, fed and shared with the others like any of its kind.
 *
 * WITH HER ON IT (`Passenger.ts`) it flies as ever. It doesn't take off while somebody is on a wing of it, and before the player is back in her it lands by itself (Joshua, 2027-01-01).
 *
 * Pure.
 */
import { STILL, type AntBody, type AntIntent } from '../ants/body';
import type { OnWings } from '../companions/OnWings';
import type { Steered } from './contract';
import type { How } from './ride';

/** What a player who flies it wants of it. The same object for as long as that lasts. */
export interface Soars {
  /** Whom the camera and the stick go by: where it is and how it holds itself. */
  readonly body: AntBody;
  wish: AntIntent;
  /** It is to go to something to eat right here. False again when it has had enough, or the player wants to go on. */
  feeds: boolean;
  /** Why nothing came of that, in words, or ''. */
  says: string;
  /** It is to come down by itself, on the nearest good place, and stay there: the player wants to be back in her ant, and that one is on it. */
  lands: boolean;
  /** It has, or there is no such place in its reach. */
  hasLanded: boolean;
  hasNowhere: boolean;
  /** What whoever holds on to it leaves it of its speed and its climb, and whether it can take off with them (`hold.ts`). 1 and true as long as weight doesn't count. */
  light: number;
  rises: boolean;
}

export class Flown implements Steered {
  readonly reins: Soars;
  readonly how: How = 'steer';

  constructor(readonly animal: OnWings) {
    this.reins = { body: animal.asBody(), wish: STILL, feeds: false, says: '', lands: false, hasLanded: false, hasNowhere: false, light: 1, rises: true };
    animal.reins = this.reins;
  }

  get body(): AntBody {
    return this.reins.body;
  }

  get name(): string {
    return this.animal.name;
  }

  get length(): number {
    return this.animal.length;
  }

  step(wish: AntIntent): void {
    const { reins } = this;
    // It may not have had its turn since a button was pressed.
    reins.wish = { ...wish, fly: wish.fly || reins.wish.fly, jump: false, rest: false };
  }

  /** It is to come down, or may fly on. */
  set stays(on: boolean) {
    const { reins } = this;
    if (on === reins.lands) return;
    reins.lands = on;
    reins.hasLanded = reins.hasNowhere = false;
  }

  /** Its body is where it is. */
  follows(): void {}

  over(): void {
    if (this.animal.reins === this.reins) this.animal.reins = null;
    this.animal.isLetGo();
  }
}
