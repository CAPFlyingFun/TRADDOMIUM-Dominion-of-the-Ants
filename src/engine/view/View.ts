/**
 * WHAT THE CAMERA SEES: the four sides of its picture, as planes through the
 * eye. Whatever lies wholly outside one of them is not in the picture and need
 * not be drawn; it is still there, and she can still walk into it.
 *
 * A view is good for a while: it is held until the eye has moved `MOVE` or
 * turned `TURN`, and everything asked of it is given that much room. So what
 * stands at the edge is there before the picture reaches it, and holding still
 * costs nothing.
 */
import * as THREE from 'three';

/** World units the eye may move, and radians it may turn, before the view is taken anew. */
const MOVE = 3;
const TURN = (2.5 * Math.PI) / 180;

const side = new THREE.Vector3();

export class View {
  /** Goes up whenever the view was taken anew. */
  version = 0;
  readonly eye = new THREE.Vector3();
  /** The sides' normals, pointing in: x, y, z of each. */
  readonly sides = new Float64Array(12);
  private readonly turn = new THREE.Quaternion();
  private fov = 0;
  private aspect = 0;

  /** Once a frame, when the camera stands where the picture is taken from. */
  look(camera: THREE.PerspectiveCamera): void {
    const { eye, turn } = this;
    const still = this.version > 0 && this.fov === camera.fov && this.aspect === camera.aspect
      && eye.distanceToSquared(camera.position) < MOVE * MOVE && turn.angleTo(camera.quaternion) < TURN;
    if (still) return;
    this.version += 1;
    eye.copy(camera.position);
    turn.copy(camera.quaternion);
    this.fov = camera.fov;
    this.aspect = camera.aspect;
    const up = Math.tan((camera.fov * Math.PI) / 360), out = up * camera.aspect;
    // The camera looks along -z. A side's normal leans in by as much as the side leans out.
    [[1, 0, -out], [-1, 0, -out], [0, 1, -up], [0, -1, -up]].forEach(([x, y, z], i) => {
      side.set(x, y, z).normalize().applyQuaternion(turn).toArray(this.sides as unknown as number[], i * 3);
    });
  }

  /** Whether any of a ball may be in the picture while this view is held. The ball is given from the eye. */
  sees(x: number, y: number, z: number, radius: number): boolean {
    const { sides } = this;
    const room = radius + MOVE + TURN * Math.sqrt(x * x + y * y + z * z);
    for (let i = 0; i < 12; i += 3) if (sides[i] * x + sides[i + 1] * y + sides[i + 2] * z < -room) return false;
    return true;
  }
}
