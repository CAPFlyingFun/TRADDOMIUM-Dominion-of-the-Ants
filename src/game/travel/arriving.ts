/** HOW MUCH OF A PLACE HAS COME for somebody who is on her way there: first the ground, square by square, then what grows close round it. */
import type { WorldPoint } from '../../engine/world/coords';
import { HD_TILE_SPAN, hdTilesNear } from '../../engine/world/dem';
import { hasHdSquare } from '../../engine/world/hdSquares';
import { CELL_SPAN, cellsWithin } from '../../engine/world/objects/cells';
import type { Island } from '../world/Island';

/** The ground's share of the waiting: it is downloaded, the plants only grow. */
const GROUND = 0.7;

/** 0..1, and 1 only when she can be put down there. */
export function shareThere(island: Pick<Island, 'field' | 'objects' | 'readyAt'>, at: WorldPoint): number {
  const { field, objects } = island;
  if (!island.readyAt(at)) {
    const squares = hdTilesNear(at, HD_TILE_SPAN).filter((id) => hasHdSquare(id.col, id.row));
    return (GROUND * squares.filter((id) => field.hasTile(id)).length) / Math.max(1, squares.length);
  }
  const cells = cellsWithin(at, CELL_SPAN), grown = cells.filter((id) => objects.populationOf(id) !== null).length;
  return GROUND + ((1 - GROUND) * grown) / Math.max(1, cells.length);
}
