/**
 * WHAT THE THUMBS, THE CAMERA AND THE SCREEN TELL EACH OTHER.
 *
 * `scene/World.ts` joins each of the three to the game. This joins them to one
 * another: the buttons need to know whether she can fly, the compass needs the
 * camera's bearing, and an open panel has to still the thumbs. One world is
 * played at a time, so there is one of these; `Controls` clears it when a world
 * opens.
 *
 * Pure.
 */
export interface Cockpit {
  /** Written by the screen, from her body. */
  flies: boolean;
  airborne: boolean;
  spent: boolean;
  /** Written by the camera. Bearing in degrees: north is 0, east is 90. */
  firstPerson: boolean;
  bearing: number;
  /** Written by the screen: the menu panel is up, so nothing the thumbs do reaches her. */
  panelOpen: boolean;
  /** Written by the lock: why it let go, in words, and until when to say so (`performance.now()`). */
  notice: string;
  noticeUntil: number;
}

const fresh = (): Cockpit => ({ flies: false, airborne: false, spent: false, firstPerson: false, bearing: 180, panelOpen: false, notice: '', noticeUntil: 0 });

export const cockpit: Cockpit = fresh();

export function clearCockpit(): void {
  Object.assign(cockpit, fresh());
}
