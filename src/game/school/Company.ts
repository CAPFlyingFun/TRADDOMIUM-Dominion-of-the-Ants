/**
 * THE GROWN ANTS of the tutorial anthill, there for company and to show how big one gets. They stand in their places, look
 * round at a little one who comes near, and one of them sleeps. They have no life of their own, unlike nestmates (`colony/`):
 * the host knows nothing of them.
 */
import * as THREE from 'three';
import { toLocal } from '../../engine/world/origin';
import { AntView } from '../ants/AntView';
import type { AntPose } from '../ants/body';
import type { SurfaceWorld } from '../ground/surface';
import type { WorldSettings } from '../settings';
import { normalize, set, tangent, v3, type Vec3 } from '../vec';
import type { Companion } from './things';

/** One farther off than this, cm, is in another room, or as good as. */
const SIGHT = 26;
/** So near, cm, she looks at her, turning so fast, rad/s, and by no more than this from where she stands, rad. */
const NOTICES = 6, TURNS = 1.1, FARTHEST = 1.1;

interface One {
  readonly companion: Companion;
  readonly view: AntView;
  readonly pose: AntPose & { readonly forward: Vec3 };
  /** How far round she has turned. */
  turned: number;
}

const ahead = v3();

export class Company {
  readonly group = new THREE.Group();
  private readonly all: readonly One[];

  constructor(company: readonly Companion[]) {
    this.group.name = 'company';
    this.all = company.map((companion): One => {
      const { at, height, up, kind, sleeps } = companion, view = new AntView(kind, true);
      this.group.add(view.group);
      return { companion, view, turned: 0, pose: { at, height, up, forward: v3(0, 0, 1), mode: 'surface', speed: 0, ...(sleeps ? { repose: 'sleep' as const } : {}) } };
    });
  }

  /** Once a frame while the eye is in there. `her`: her feet, in the scene. */
  update(her: THREE.Vector3, finest: number, settings: WorldSettings, dt: number, ground: SurfaceWorld): void {
    for (const one of this.all) {
      const { companion: { turn, sleeps }, view, pose } = one, { lx, lz } = toLocal(pose.at), x = her.x - lx, z = her.z - lz, far = Math.hypot(x, her.y - pose.height, z);
      view.group.visible = far < SIGHT;
      if (!view.group.visible) continue;
      const off = Math.atan2(Math.sin(Math.atan2(x, z) - turn), Math.cos(Math.atan2(x, z) - turn)), to = sleeps || far > NOTICES ? 0 : Math.min(FARTHEST, Math.max(-FARTHEST, off)), step = TURNS * dt;
      one.turned += Math.min(step, Math.max(-step, to - one.turned));
      normalize(tangent(pose.forward, set(ahead, Math.sin(turn + one.turned), 0, Math.cos(turn + one.turned)), pose.up));
      view.finest = finest;
      view.update(pose, 0, settings, dt, undefined, ground);
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const { view } of this.all) view.dispose();
  }
}
