/**
 * WHAT THE GROUND LOOKS LIKE UP CLOSE.
 *
 * The island's height survey has a point every 14 metres, so between points the
 * ground is smooth. This adds everything smaller: bumps, crumbs, pebbles, twigs,
 * fallen leaves, stems. The same place always has the same things, on every
 * phone, because they are worked out from the position and never from chance.
 *
 * FOUNDATION VERSION: adds nothing. The Ground agent owns this folder.
 */
import * as THREE from 'three';
import type { WorldPoint } from '../../engine/world/coords';
import type { Habitat } from '../../engine/world/habitat';
import type { GroundLook } from './look';
import type { Solid, SolidSource, SurfaceKind } from './surface';

export interface GroundDetailOptions {
  /** The survey's own height. */
  readonly baseHeight: (at: WorldPoint) => number;
  readonly habitatAt: (at: WorldPoint) => Habitat;
  readonly quality: 'low' | 'medium' | 'high';
  /** The big sheet's paint: tell it where to step aside. */
  readonly look: GroundLook;
}

export class GroundDetail implements SolidSource {
  readonly group = new THREE.Group();

  constructor(private readonly options: GroundDetailOptions) {}

  /** The walkable ground: survey plus small bumps. What feet and drawing both use. */
  heightAt(at: WorldPoint): number {
    return this.options.baseHeight(at);
  }

  kindAt(_at: WorldPoint): SurfaceKind {
    return 'soil';
  }

  solidsNear(_at: WorldPoint, _height: number, _reach: number): readonly Solid[] {
    return [];
  }

  /** Once a frame, around the ant being watched. */
  update(_at: WorldPoint, _height: number, _dt: number): void {}

  dispose(): void {
    this.group.removeFromParent();
  }
}
