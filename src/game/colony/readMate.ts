/** How it is with one nestmate, off the wire or out of a save, rebuilt from checked parts. Pure. The server runs this file. */
import { readLife } from '../life/life';
import { newWirePose, type WirePose } from '../net/pose';
import { ACTIVITIES, COLONY, type Activity, type MateState } from './contract';
import { readTold } from '../orders/contract';

const isWhole = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);

export function readMate(raw: unknown): MateState | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { n, life: own, doing, at, told: said } = raw as Record<string, unknown>, life = readLife(own), told = said === undefined ? null : readTold(said);
  if (!isWhole(n) || n < 1 || n > COLONY.length || life === null || !ACTIVITIES.includes(doing as Activity)) return null;
  const pose = at === undefined ? null : readWirePose(at);
  return { n, life, doing: doing as Activity, ...(pose === null ? {} : { at: pose }), ...(told === null ? {} : { told }) };
}

export function readWirePose(raw: unknown): WirePose | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const out = newWirePose() as unknown as Record<string, number>, from = raw as Record<string, unknown>;
  for (const id of Object.keys(out)) {
    if (!isWhole(from[id])) return null;
    out[id] = from[id] as number;
  }
  return out as unknown as WirePose;
}
