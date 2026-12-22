/**
 * WHICH PARTS OF THE ISLAND ARE AWAKE.
 *
 *   awake    a player is in it. Everything is simulated fully.
 *   drowsy   next door to a player. Simple steps, ready before you arrive.
 *   asleep   nobody near. Only numbers, caught up when somebody comes.
 *
 * FOUNDATION VERSION: says who is awake. The World agent owns this file and
 * adds wake and sleep events, catch-up time and activity spots.
 *
 * Pure. The host runs it.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { territoriesAround, territoryAt, territoryKey } from './grid';

export type TerritoryState = 'awake' | 'drowsy' | 'asleep';

export function territoryStates(players: readonly WorldPoint[]): Map<number, TerritoryState> {
  const out = new Map<number, TerritoryState>();
  for (const at of players) for (const t of territoriesAround(territoryAt(at), 1)) out.set(territoryKey(t), 'drowsy');
  for (const at of players) out.set(territoryKey(territoryAt(at)), 'awake');
  return out;
}
