/**
 * WHOM THE PLAYER MOVES (Joshua, 2026-12-31: “prepare the architecture for creature-specific movement, mounting, dismounting and … directly controlling tamed creatures”). By itself that is her own ant. The stick, the camera, the crosshair and
 * the big buttons go by whoever it is, and know no more of that one than what is here. Everything else in the game goes by HER ANT, always: her life, her hunger, her jaws, her inventory, her quests, and the place other players see her at. She
 * is a body in the world whatever the player moves, and never taken out of it.
 *
 * Pure.
 */
import type { AntBody, AntIntent } from '../ants/body';

export interface Steered {
  /** Her own id, or an animal's (`o:7`). */
  readonly name: string;
  /** cm: how far off the camera is goes by that. */
  readonly length: number;
  /** Where that one is and how it stands. Of an animal only what a camera and a stick ask for means anything. */
  readonly body: AntBody;
  /** What the thumbs want, for one frame: the same wish for whoever it is. */
  step(wish: AntIntent, dt: number): void;
}
