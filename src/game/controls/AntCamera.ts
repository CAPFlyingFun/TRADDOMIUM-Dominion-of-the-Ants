/**
 * THE CAMERA THAT FOLLOWS THE ANT.
 *
 * FOUNDATION VERSION: a plain third-person orbit. The Controls agent owns this
 * file and adds first person, climbing and not poking through the ground.
 */
import * as THREE from 'three';
import { toLocal } from '../../engine/world/origin';
import type { AntBody } from '../ants/body';
import type { SurfaceWorld } from '../ground/surface';
import type { Vec3 } from '../vec';
import type { ControlFrame } from './Controls';

export interface CameraAnswer {
  /** Unit vectors the movement code steers by. */
  readonly look: Vec3;
  readonly right: Vec3;
}

export class AntCamera {
  private yaw = 0;
  private pitch = 0.35;
  /** Body lengths from the eye to the ant. */
  private distance = 7;

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  /** Turn the view by this frame's drag, before the ant moves. */
  aim(input: ControlFrame): CameraAnswer {
    this.yaw -= input.turn;
    this.pitch = Math.min(1.45, Math.max(-0.2, this.pitch + input.tilt));
    this.distance = Math.min(40, Math.max(2.5, this.distance * input.zoom));
    const look = { x: Math.sin(this.yaw) * Math.cos(this.pitch), y: -Math.sin(this.pitch), z: Math.cos(this.yaw) * Math.cos(this.pitch) };
    return { look, right: { x: -Math.cos(this.yaw), y: 0, z: Math.sin(this.yaw) } };
  }

  /** Place the camera, after the ant has moved. */
  follow(body: AntBody, lengthCm: number, _ground: SurfaceWorld, _dt: number): void {
    const p = toLocal(body.at);
    const d = this.distance * lengthCm;
    const y = body.height + lengthCm * 0.35;
    this.camera.position.set(
      p.lx - Math.sin(this.yaw) * Math.cos(this.pitch) * d,
      y + Math.sin(this.pitch) * d + lengthCm * 0.1,
      p.lz - Math.cos(this.yaw) * Math.cos(this.pitch) * d,
    );
    this.camera.lookAt(p.lx, y, p.lz);
  }
}
