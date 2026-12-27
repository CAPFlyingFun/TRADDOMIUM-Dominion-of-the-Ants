/**
 * HER JAWS ON A HUSK, in the tutorial anthill: what a bite is, with nothing that bites back. It is the same Bite as in a fight (`abilities/`): a tap is one,
 * and held it goes on. The host counts them and the husk swings (`SchoolView.ts`), and that is all there is to it. There is nothing on it to hold on to.
 */
import * as THREE from 'three';
import { local, world } from '../../engine/world/coords';
import { toLocal, toWorld } from '../../engine/world/origin';
import { ABILITIES } from '../abilities/table';
import type { AntView, JawWork } from '../ants/AntView';
import type { AntBody } from '../ants/body';
import { cockpit } from '../controls/cockpit';
import school from '../data/school.json';
import type { HomeNest } from '../nest/HomeNest';
import type { WorldLink } from '../net/link';
import { v3 } from '../vec';

const { reach, least } = school.bite, every = ABILITIES.bite.cooldown ?? 1;
/** What it is called on the screen, and nearer than this she stands before it, cm. */
export const HUSK_NAME = 'Old husk';
const BESIDE = 4;
/** The button stays this long once she has moved away, s; her jaws are open this long before the next bite, and her head stays with it this long after one that isn't followed by another. */
const LINGERS = 0.35, OPENS = 0.26, STAYS = 0.3;

export class Practice {
  /** What her jaws are at, for `AntView.work`, or null. */
  work: JawWork | null = null;
  /** She stands before one of them, whichever way she looks. */
  beside = false;
  private since = Infinity;
  private snap = Infinity;
  private readonly head = new THREE.Matrix4();
  private readonly mouth = v3();
  private readonly at = new THREE.Vector3();
  private readonly jaws = { reach: this.at as THREE.Vector3 | null, gape: 0, yaw: 0, roll: 0 };

  constructor(private readonly home: HomeNest, private readonly link: WorldLink) {}

  /** Once a frame, in place of the fight. `idle`: she can do nothing just now. */
  update({ body, view, length, dt, idle }: { readonly body: AntBody; readonly view: AntView; readonly length: number; readonly dt: number; readonly idle: boolean }): void {
    const { home } = this, { school: things, nest } = home, { abilities } = cockpit;
    this.snap += dt;
    this.work = null;
    this.beside = false;
    abilities.offer('grip', false, false);
    if (things === null || idle || body.mode !== 'surface' || !view.mouth(this.head)) {
      this.since = Infinity;
      abilities.offer('bite', false, false);
      if (things !== null) abilities.still('bite');
      return;
    }
    const { elements: e } = this.head, at = toWorld(local(e[12], e[14])), { mouth } = this;
    mouth.x = at.wx - nest.at.wx;
    mouth.y = e[13] - nest.base;
    mouth.z = at.wz - nest.at.wz;
    const { i, far } = things.nearest(mouth), near = far < Math.max(least, reach * length);
    this.beside = far < BESIDE;
    this.since = this.beside ? 0 : this.since + dt;
    abilities.offer('bite', this.since < LINGERS, near);
    if (abilities.wish('bite') === 'does') {
      this.snap = 0;
      abilities.did('bite', { landed: near });
      if (near) {
        things.bitten(i, mouth);
        this.link.ask({ ask: 'practise' });
      }
    }
    const { left, down } = abilities.now('bite'), again = near && down && left < OPENS;
    if (!again && this.snap > STAYS) return;
    const spot = things.grip(i, mouth, this.at), { lx, lz } = toLocal(world(nest.at.wx + spot.x, nest.at.wz + spot.z)), open = again ? 1 - left / OPENS : Math.max(0, 1 - (this.snap / every) * 5);
    this.at.set(lx, nest.base + spot.y, lz);
    this.jaws.reach = near ? this.at : null;
    this.jaws.gape = length * (0.03 + 0.11 * open);
    this.work = this.jaws;
  }
}
