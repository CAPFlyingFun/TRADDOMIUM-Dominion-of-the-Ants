/**
 * HOW THE ISLAND'S BIG SHEET IS PAINTED, and where it steps aside.
 *
 * Right around the ant `GroundMesh` draws finer ground. The big sheet is cut
 * away inside that circle and painted with the same code outside it, so there
 * is no edge to see. `GroundDetail` hands over the paint; until then the sheet
 * is drawn the engine's way.
 */
import type { TerrainLook } from '../../engine/terrain/TerrainView';
import type { GroundPaint } from './paint';

export class GroundLook implements TerrainLook {
  paint: GroundPaint | null = null;

  get key(): string {
    return `dominion:ground:11:${this.paint?.shader ?? ''}`;
  }

  patch(shader: Parameters<TerrainLook['patch']>[0]): void {
    if (this.paint === null) return;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uCentre;\nvarying vec2 vGroundXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGroundXZ = (modelMatrix * vec4(position, 1.0)).xz - uCentre;');
    this.paint.patch(shader, false);
  }
}
