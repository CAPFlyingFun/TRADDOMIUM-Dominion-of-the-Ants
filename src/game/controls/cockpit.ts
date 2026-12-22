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
  /** The pace she is really going at, 1 a creep .. 5 a rush. 0 while she stands or flies. */
  going: number;
  /** How fast she really is, cm/s, and what each pace comes to for her, in words. */
  speed: number;
  speeds: readonly string[];
  /** Written by the camera. Bearing in degrees: north is 0, east is 90. */
  firstPerson: boolean;
  bearing: number;
  /** Written by the screen: the menu panel is up, so nothing the thumbs do reaches her. */
  panelOpen: boolean;
  /** The panel has made way for arranging the controls. It still counts as open, and every control shows. */
  editing: boolean;
  /** Written by the lock: why it let go, in words, and until when to say so (`performance.now()`). */
  notice: string;
  noticeUntil: number;
}

const fresh = (): Cockpit => ({ flies: false, airborne: false, spent: false, going: 0, speed: 0, speeds: [], firstPerson: false, bearing: 180, panelOpen: false, editing: false, notice: '', noticeUntil: 0 });

export const cockpit: Cockpit = fresh();

export function clearCockpit(): void {
  Object.assign(cockpit, fresh());
}
