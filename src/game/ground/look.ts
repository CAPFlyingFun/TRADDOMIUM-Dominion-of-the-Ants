/**
 * HOW THE ISLAND'S GROUND IS PAINTED, and where it steps aside.
 *
 * Right around the ant, `GroundDetail` draws its own finer ground. The island's
 * big sheet must not show through it, so it is cut away inside a circle. Farther
 * out this adds the grain and colour a bare sheet lacks.
 *
 * FOUNDATION VERSION: only the seam. The Ground agent owns this file.
 */
import type { TerrainLook } from '../../engine/terrain/TerrainView';

export class GroundLook implements TerrainLook {
  readonly key = 'dominion:0';

  patch(_shader: Parameters<TerrainLook['patch']>[0]): void {}
}
