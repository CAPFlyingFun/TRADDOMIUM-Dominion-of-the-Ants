/**
 * WHAT HANGS UNDER THE QUESTS, a hint or the way out of the tutorial anthill, hangs where they are put and where the thumb's
 * buttons may be: then it stands beside those.
 */

/** The thumb's buttons that may be in the way. */
export const BUTTONS = ['fly', 'hop', 'land', 'grab', 'eat', 'bite', 'grip', 'rest', 'travel', 'main', 'act', 'other', 'more', 'hotbar'] as const;
/** It may reach so far over a button's box, points, which are hexagons mostly, and stands so far beside it otherwise. */
const OVER = 8, BESIDE = 6;

/** A control of the layout by its id. */
export type Piece = (id: string) => Element | null;
export const boxesOf = (piece: Piece, ids: readonly string[]): DOMRect[] => ids.flatMap((id) => piece(id)?.getBoundingClientRect() ?? []).filter((b) => b.width > 0);

export class Beside {
  /** How far it has moved to the left, points. */
  private aside = 0;

  constructor(private readonly element: HTMLElement, private readonly piece: Piece) {}

  /** Every now and then is enough: buttons come and go, but none of them runs about. */
  look(): void {
    const { element, aside } = this, own = element.getBoundingClientRect(), right = own.right + aside, left = own.left + aside;
    let by = 0;
    for (const b of boxesOf(this.piece, BUTTONS)) if (b.top + OVER < own.bottom && b.bottom > own.top && b.left < right && b.right > left) by = Math.max(by, right - b.left + BESIDE);
    if (left - by < 0) by = 0;
    if (Math.abs(by - aside) < 1) return;
    this.aside = by;
    element.style.transform = by === 0 ? '' : `translateX(${(-by * (element.offsetWidth / own.width)).toFixed(1)}px)`;
  }
}
