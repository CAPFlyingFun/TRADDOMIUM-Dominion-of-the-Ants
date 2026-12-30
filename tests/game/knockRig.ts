/** One of those that fight back on flat ground, with a grown Worker right before it, a frame at a time. `frame(depth)`: how deep it sleeps (`Drowsy.depth`). */
import type { HunterKey } from '../../src/game/hunters/contract';
import { Minds } from '../../src/game/hunters/mind/Minds';
import { at, handMade, seatOf, somebody } from './hunterMindRig';

export function fromIt(species: HunterKey): { readonly minds: Minds; readonly name: string; readonly frame: (depth: 0 | 1 | 2) => void } {
  const seat = { ...seatOf(species, at(0, 0)), eager: true }, minds = new Minds({ seats: () => [seat], ground: handMade() }), her = somebody('a1', at(5, 0));
  return { minds, name: seat.name, frame: (depth) => minds.update({ at: her.at, height: 0, all: [her], light: 1, dt: 1 / 60, left: () => 1, depth: () => depth }) };
}
