/**
 * WHOEVER BARS ITS WAY is solid for it. Ants go through one another and so does it, all but one sort: a guardian who wards somebody off, and the one she does it for. After every step on foot it is set down beside them again, as near as two bodies
 * come to each other, and what was left of its step takes it along her side. It is never moved farther by that than its own step was long, so that it is pushed and not put.
 *
 * NOBODY IS KEPT IN: she bars the way to somebody, and not the way from there. WHO LEAPS OR CHARGES isn't asked. The leap goes over her or comes down on her, and whoever stands before the beetle's jaws then is in them.
 *
 * The rules are those of `heldOff` in `fight/inTheWay.ts`, which comes with the guardians and is for ants: here is what is left of them for something that has a middle and a heading and no feet.
 *
 * Pure. The server runs this file.
 */
import { world, type WorldPoint } from '../../../engine/world/coords';
import guards from '../../data/guards.json';
import type { Bar } from './contract';

/** As near as this two of them come to each other, from middle to middle, against both their lengths; and one who is higher or lower by so many of her own lengths isn't in its way. `wards.room` and `wards.over` in `data/guards.json`. */
const { room: ROOM, over: OVER } = guards.wards;
/** cm: less deep than this it isn't in her. */
const HAIR = 1e-4;
/** Cosine: when the way out of her leads no farther off than this from where the one is whom she guards, it has got past her. */
const PAST = 0.5;
/** So often it is put out of one of them and into the next. */
const TRIES = 3;

/** A step so long has brought one so long to that place, at that height. Where it stands then beside whoever bars its way, or null: nobody does, there. */
export function besideThem(at: WorldPoint, height: number, long: number, step: number, bars: readonly Bar[]): WorldPoint | null {
  let { wx, wz } = at, moved = false;
  for (let k = 0, again = true; again && k < TRIES; k += 1) {
    again = false;
    for (const { at: her, height: hers, length, to } of bars) {
      const x = wx - her.wx, z = wz - her.wz, far = Math.hypot(x, z), deep = ROOM * (long + length) - far;
      if (deep < HAIR || far < HAIR || Math.abs(height - hers) > OVER * length) continue;
      if (to !== null) {
        const tx = to.at.wx - wx, tz = to.at.wz - wz;
        if (x * tx + z * tz > PAST * far * Math.hypot(tx, tz)) continue;
      }
      const by = Math.min(deep, step) / far;
      wx += x * by;
      wz += z * by;
      again = moved = true;
    }
  }
  return moved ? world(wx, wz) : null;
}
