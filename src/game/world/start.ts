/**
 * WHERE THE RAFT COMES ASHORE: Keālia Strand, on Kauaʻi's east coast. About
 * two metres above the sea and forty from it, with beach plants, flowers, a few
 * rocks and trees. Found by searching the real survey, not placed by eye.
 *
 * Territory BJ22-b5, the first one built by hand.
 */
import { world, type WorldPoint } from '../../engine/world/coords';

export const START: WorldPoint = world(2_551_015, -914_692);

/** Players arrive a little apart, in a loose ring, so nobody hatches inside anybody. */
export function startSpot(index: number): WorldPoint {
  const angle = index * 2.399963;
  const out = index === 0 ? 0 : 3 + Math.sqrt(index) * 3;
  return world(START.wx + Math.cos(angle) * out, START.wz + Math.sin(angle) * out);
}
