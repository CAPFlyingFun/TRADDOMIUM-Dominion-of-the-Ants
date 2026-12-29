/**
 * WHAT CAN HURT HER, for the world (`World.ts`): the animals that fight back (`hunters/Beasts.ts`), what their blows leave with her for a while (`life/ails.ts`), and what of all that is told to the screen (`cockpit.perils`).
 *
 * HOW MUCH A BLOW COSTS HER THE HOST SAYS (`struck`). That she is thrown she feels at once, and what it leaves with her as soon as the host has said that it was so.
 *
 * WHAT COMES FROM WHERE SHE ISN'T LOOKING she has to be told: nobody dodges what he can't see. So for one that is about to strike her and isn't in the picture there is a sign at its edge, on the side it comes from, for as long as its own sign lasts.
 * By night, when hardly anything can be made out on the ground, for one that is in the picture as well: some hunt by night. With a fly of hers beside her, which sees all round, it comes from when one of them has picked her (`warned`).
 */
import * as THREE from 'three';
import { local, world, type WorldPoint } from '../../engine/world/coords';
import { toLocal, toWorld } from '../../engine/world/origin';
import type { AntBody } from '../ants/body';
import { ANT_KINDS } from '../ants/kinds';
import { spend } from '../ants/stamina';
import { cockpit } from '../controls/cockpit';
import { effectsOf } from '../hunters/blows';
import type { Beasts, BeastsFrame } from '../hunters/Beasts';
import { Ails } from '../life/ails';
import { mostOf } from '../life/stats';
import type { WorldLink } from '../net/link';

export interface PerilsFrame extends Omit<BeastsFrame, 'eye' | 'eyeHeight'> {
  readonly camera: THREE.PerspectiveCamera;
  /** Somebody with better eyes than hers is near (`companions/`): the sign comes as soon as one of them has picked her. Left out: nobody is. */
  readonly warned?: boolean;
}

/** So much of the picture, from its middle to its edge, is where she sees something: farther out than that a sign tells her of it. */
const SEEN = 0.9;
/** With less light than this, 0 by night and 1 by day, it is too dark to see one coming. */
const DIM = 0.35;
const p = new THREE.Vector3();

export class Perils {
  private readonly ails = new Ails();
  private readonly offs: (() => void)[] = [];
  /** Where whoever has struck her was, x = wx, z = wz, or null. */
  private from: WorldPoint | null = null;

  constructor(readonly beasts: Beasts, link: WorldLink, private readonly her: AntBody) {
    const { happenings } = link, over = ({ who }: { readonly who: string }): void => {
      if (who === link.me) this.heals();
    };
    this.offs.push(
      happenings.on('struck', ({ who, by, attack, points, bite }) => {
        if (who !== link.me) return;
        // Without wings none can be hurt.
        const { perils } = cockpit, winded = this.ails.take(effectsOf(by, attack).filter(({ id }) => id !== 'wingHurt' || ANT_KINDS[her.kind].fliesFrom !== null), bite);
        if (winded > 0) spend(her, winded);
        // So much of all her health that was. A scratch glows less than a blow that took half of it.
        perils.hurt = { ago: 0, share: Math.min(1, points / mostOf(link.life, 'health')) };
        this.from = beasts.minds.find(by)?.moved.at ?? null;
      }),
      happenings.on('died', over), happenings.on('woke', over), happenings.on('hatched', over),
    );
  }

  /** What is left of her pace on foot, 0..1. */
  get pace(): number {
    return 1 - Math.min(0.9, this.ails.of('slowed'));
  }

  /** Her wings won't carry her just now. */
  get grounded(): boolean {
    return this.ails.of('wingHurt') > 0;
  }

  /** An animal has her in its jaws, and she goes nowhere by herself: once a frame, instead of her own step. */
  carries(body: AntBody, dt: number): boolean {
    return this.beasts.carries(body, dt);
  }

  private heals(): void {
    this.ails.clear();
    cockpit.perils.ails = [];
  }

  /** Once a frame, when everybody has moved. */
  update({ camera, warned = false, ...f }: PerilsFrame): void {
    const { ails, beasts } = this, { perils } = cockpit, { x, y, z } = camera.position;
    beasts.update({ ...f, eye: toWorld(local(x, z)), eyeHeight: y });
    if (perils.hurt !== null) perils.hurt.ago += f.dt;
    ails.pass(f.dt);
    if (perils.ails.length !== ails.all.length || ails.all.length > 0) perils.ails = ails.all;
    let next: { turn: number; along: number } | null = null;
    for (const some of warned ? [beasts.coming, beasts.nearing] : [beasts.coming]) for (const { at, along } of some) {
      const turn = this.turnTo(camera, world(at.x, at.z), at.y, f.light < DIM);
      if (turn !== null && (next === null || along > next.along)) next = { turn, along };
    }
    perils.coming = next;
    perils.from = this.from === null ? null : this.turnTo(camera, this.from, this.her.height, true);
  }

  /** Which way that is from the middle of the picture, clockwise from straight ahead, radians: right is a quarter turn, behind her half of one. Null: it is in the picture. `always`: also when it is. */
  private turnTo(camera: THREE.PerspectiveCamera, at: WorldPoint, height: number, always = false): number | null {
    const { lx, lz } = toLocal(at);
    p.set(lx, height, lz).applyMatrix4(camera.matrixWorldInverse);
    const { x, z } = p;
    if (!always && z < 0) {
      p.applyMatrix4(camera.projectionMatrix);
      if (Math.abs(p.x) < SEEN && Math.abs(p.y) < SEEN) return null;
    }
    return Math.atan2(x, -z);
  }

  /** Nobody can do anything to her just now, and nobody is seen. What she has of a blow goes on. */
  rest(dt: number): void {
    const { ails, beasts } = this, { perils } = cockpit;
    beasts.rest();
    ails.pass(dt);
    perils.ails = ails.all;
    perils.coming = null;
  }

  dispose(): void {
    for (const off of this.offs) off();
    this.heals();
    cockpit.perils.coming = cockpit.perils.hurt = null;
    this.beasts.dispose();
  }
}
