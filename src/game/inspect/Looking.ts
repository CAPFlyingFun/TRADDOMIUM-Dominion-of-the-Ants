/**
 * WHOSE CARD IS OPEN, and how far she has got with her feelers (`contract.ts`). There is one of these, in the `cockpit`. The words under the crosshair and a key say `press`, the card itself says `close`, the
 * world says once a frame how far off that one is (`step`) and now and then what there is to say about it, and the screen shows it.
 *
 * Pure.
 */
import type { Target } from '../aim/contract';
import { LOOK_CLOSE, type Card, type CardDoes, type Whom } from './contract';

/** Somebody alive can be looked at closely, and the web of a spider, and nothing else. */
export const isSomebody = (on: Pick<Target, 'sort'> | null): on is Whom => on !== null && (on.sort === 'insect' || on.sort === 'ant' || on.sort === 'player' || on.sort === 'web');

export class Looking {
  /** Written by the world: she can look at somebody now. Not in the tutorial anthill, nor asleep or on a journey. */
  isOn = false;
  whom: Whom | null = null;
  /** What there is to be read. Null: nothing yet, or no card is open. */
  card: Card | null = null;
  /** She has felt it, and knows all there is to know. And how far she is with that, 0..1. */
  known = false;
  felt = 0;
  /** Seconds it hasn't been there to be seen, or has been too far off, and why, in words. */
  lost = 0;
  gone = '';
  /** Track was pressed on the card: written by the thumbs, and read and taken back by the world, which says whether that one is marked (`map/waypoints.ts`). */
  marks = false;
  marked = false;
  /** One of the buttons on the card was pressed: written by the thumbs, read and taken back by the world. */
  does: CardDoes | null = null;
  /** It has opened by itself, and closes by itself: she takes that one in with her feelers, or it sleeps before her. And the one whose card she has put away, for as long as there is a reason to show it. */
  auto = false;
  private away = '';
  /** The pin beside the words under the crosshair was pressed, on this. The same as Track on the card, for anything that is lit. And whether what the crosshair is on is tracked. */
  pins: Target | null = null;
  tracked = false;

  /** The words were tapped, or the key was pressed, with the crosshair on this. On the one whose card is open already, or on nobody, it closes the card. */
  press(on: Target | null): void {
    if (!this.isOn || !isSomebody(on) || (this.whom?.name === on.name && this.whom.sort === on.sort)) return this.dismiss();
    this.close();
    // `Earthworm · level 12` is how it is called where there is no more to be read of it.
    this.whom = { sort: on.sort, name: on.name, title: on.title };
  }

  /** She has put the card away herself. */
  dismiss(): void {
    this.away = this.whom?.name ?? '';
    this.close();
  }

  /** There is a reason to show this one's card, or (null) none any more. One she has opened herself stays. */
  offers(whom: Whom | null): void {
    if (whom === null) {
      this.away = '';
      if (this.auto) this.close();
      return;
    }
    if (!this.isOn || whom.name === this.away || this.whom?.name === whom.name || (this.whom !== null && !this.auto)) return;
    this.close();
    this.whom = whom;
    this.auto = true;
  }

  close(): void {
    this.auto = false;
    if (this.whom === null) return;
    this.whom = this.card = null;
    this.known = false;
    this.felt = this.lost = 0;
    this.gone = '';
  }

  /** `gap`: from her to the nearest part of it, cm, or null: it isn't there to be seen. `touch`: so near her feelers get to it. `most`: farther off than this is too far. */
  step(dt: number, gap: number | null, touch: number, most: number): void {
    if (this.whom === null) return;
    if (gap === null || gap > most) {
      if ((this.lost += dt) > LOOK_CLOSE.stays) this.close();
      return;
    }
    this.lost = 0;
    this.gone = '';
    if (this.known) return;
    const { feels } = LOOK_CLOSE;
    this.felt = Math.min(1, Math.max(0, this.felt + (gap <= touch ? dt : -dt) / feels));
    this.known = this.felt >= 1;
  }
}
