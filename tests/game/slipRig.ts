/** Her feet slip, and the lot for her jaws comes out well, or badly: the moment near `worldMs` at which it does. */
import type { Living } from '../../src/game/ants/kinds';
import { chanceOf, lotOf, type Slip } from '../../src/game/fight/attach';
import { skinAt } from '../../src/game/fight/skins';
import { insectParts } from '../../src/game/life/names';
import { DEFAULT_SETTINGS } from '../../src/game/settings';

export function slipAt(who: string, on: string, place: number, worldMs: number, { wild = 0.45, catches = true, her = { kind: 'worker', growth: 1 } as Living } = {}): Slip {
  const chance = chanceOf(her, skinAt(insectParts(on)?.species ?? '', place), { wild, shut: false }, DEFAULT_SETTINGS);
  for (let at = Math.round(worldMs); ; at -= 1) if (lotOf(who, on, at) < chance === catches) return { at, wild, shut: false };
}
