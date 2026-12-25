/**
 * THE QUIET SCREEN when she has died: what happened, and that she wakes at home. It stays until she does. The way home
 * and the ground there coming into place are behind it.
 */
export class DeathCard {
  readonly element = document.createElement('section');
  private readonly what: HTMLElement;
  private shown: string | null = null;

  constructor() {
    const { element } = this;
    element.className = 'hud-end';
    element.hidden = true;
    element.setAttribute('role', 'status');
    element.innerHTML = '<h2></h2><p>You wake up at home, in the nest.</p><small>You keep your level and your size. You lose a little of what you had learned toward the next level, and what you carried stays where you fell.</small>';
    this.what = element.querySelector('h2') as HTMLElement;
  }

  /** Once a frame. `end`: what happened, or null while she is up and about. */
  show(end: string | null): void {
    if (end === this.shown) return;
    this.shown = end;
    if (end !== null) this.what.textContent = end;
    this.element.hidden = end === null;
  }
}
