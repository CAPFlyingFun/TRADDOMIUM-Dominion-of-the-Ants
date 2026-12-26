/**
 * HER JAWS ON A HUSK, in the tutorial anthill: what a bite is, with nothing that bites back. While Bite is held she bites,
 * as often as she would in a fight. The host counts them and the husk swings (`SchoolView.ts`), and that is all there is to it.
 */
import * as THREE from 'three';
import { local, world } from '../../engine/world/coords';
import { toLocal, toWorld } from '../../engine/world/origin';
import type { AntView, JawWork } from '../ants/AntView';
import type { AntBody } from '../ants/body';
import { cockpit } from '../controls/cockpit';
import school from '../data/school.json';
import type { HomeNest } from '../nest/HomeNest';
import type { WorldLink } from '../net/link';
import { v3 } from '../vec';

const { every, reach, least } = school.bite;
/** What it is called on the screen, and nearer than this she stands before it, cm. */
export const HUSK_NAME = 'Old husk';
const BESIDE = 4;
/** The button stays this long once she has moved off it, s, and her jaws are open this long before they close. */
const LINGERS = 0.35, OPENS = 0.26;

export class Practice {
  /** What her jaws are at, for `AntView.work`, or null. */
  work: JawWork | null = null;
  /** She stands before one of them, whichever way she looks. */
  beside = false;
  private wait = 0;
  private since = Infinity;
  private snap = Infinity;
  private readonly head = new THREE.Matrix4();
  private readonly mouth = v3();
  private readonly at = new THREE.Vector3();
  private readonly jaws = { reach: this.at, gape: 0, yaw: 0, roll: 0 };

  constructor(private readonly home: HomeNest, private readonly link: WorldLink) {}

  /** Once a frame, in place of the fight. `held`: the button is down. `idle`: she can do nothing just now. */
  update({ body, view, length, dt, held, idle }: { readonly body: AntBody; readonly view: AntView; readonly length: number; readonly dt: number; readonly held: boolean; readonly idle: boolean }): void {
    const { home } = this, { school: things, nest } = home;
    this.wait -= dt;
    this.snap += dt;
    this.work = null;
    this.beside = false;
    if (things === null || idle || body.mode !== 'surface' || !view.mouth(this.head)) {
      this.since = Infinity;
      cockpit.bite = false;
      return;
    }
    const { elements: e } = this.head, at = toWorld(local(e[12], e[14])), { mouth } = this;
    mouth.x = at.wx - nest.at.wx;
    mouth.y = e[13] - nest.base;
    mouth.z = at.wz - nest.at.wz;
    const { i, far } = things.nearest(mouth), near = far < Math.max(least, reach * length);
    this.beside = far < BESIDE;
    this.since = near ? 0 : this.since + dt;
    cockpit.bite = this.since < LINGERS;
    if (!near || !held) return;
    if (this.wait <= 0) {
      this.wait = every;
      this.snap = 0;
      cockpit.bites += 1;
      things.bitten(i, mouth);
      this.link.ask({ ask: 'practise' });
    }
    const spot = things.grip(i, mouth, this.at), { lx, lz } = toLocal(world(nest.at.wx + spot.x, nest.at.wz + spot.z)), open = this.wait < OPENS ? 1 - this.wait / OPENS : Math.max(0, 1 - (this.snap / every) * 5);
    this.at.set(lx, nest.base + spot.y, lz);
    this.jaws.gape = length * (0.03 + 0.11 * open);
    this.work = this.jaws;
  }
}
