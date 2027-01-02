/**
 * For the tests of holding on (`fight/attach.ts`): two phones and their host as in `roomBeastsRig.ts`, with the animals that fight back alive on both, and on each phone the game's own fight and an ant who walks by her own feet over the ground and over them. What a stick and a button would do a test says (`wish`, `cockpit`).
 */
import * as THREE from 'three';
import { world } from '../../src/engine/world/coords';
import { setOrigin, toLocal } from '../../src/engine/world/origin';
import { STILL, type AntIntent } from '../../src/game/ants/body';
import { bodyLength } from '../../src/game/ants/kinds';
import { stepAnt } from '../../src/game/ants/motion';
import { SaysStands } from '../../src/game/control/Stands';
import { cockpit } from '../../src/game/controls/cockpit';
import { Fight } from '../../src/game/fight/Fight';
import { SolidList } from '../../src/game/ground/solidBox';
import { CombinedSurface } from '../../src/game/ground/surface';
import type { Jointed } from '../../src/game/hunters/bodies';
import { perchIn, type Perch } from '../../src/game/hunters/perches';
import { normalize, set, v3, type Vec3 } from '../../src/game/vec';
import { FRAME_MS, groundHeight, type PhoneOptions } from './netRig';
import { Field, Wilderness, YOUNG } from './roomBeastsRig';

const DT = FRAME_MS / 1000;
const NO_WORMS = { touch: () => null, placesOf: () => 0, seatOf: () => false, led: new Map(), gapTo: () => Infinity, jointsOf: () => null, lineOf: () => null };

export class Climber extends Field {
  readonly fight: Fight;
  /** What her thumb wants, and whether she has something in her jaws already. */
  thumb: AntIntent = STILL;
  hops = false;
  full = false;
  readonly told: string[] = [];
  readonly flungs: string[] = [];
  private readonly says = new SaysStands();
  private readonly list = new SolidList();
  private readonly ground: CombinedSurface;
  constructor(...args: ConstructorParameters<typeof Field>) {
    super(...args);
    const { beasts, list, phone: { link } } = this;
    this.ground = new CombinedSurface({ heightAt: groundHeight }, { solidsNear: (at, height, near) => {
      list.solids.length = list.boxes.length = 0;
      beasts.harden(at, height, near, list);
      return list.solids;
    } });
    this.fight = new Fight({
      insects: { worms: NO_WORMS, find: () => null, about: [] } as never, link, scene: new THREE.Scene(), baseHeight: groundHeight, detail: { heightAt: groundHeight, still: { solidsNear: () => [] } } as never, home: { nest: { under: () => true } } as never,
      carcasses: { remains: [], lay: () => undefined } as never, fighters: beasts,
    });
    this.phone.isOn = true;
    (beasts as unknown as { options: { strikes: unknown } }).options.strikes = (who: string, body: never, flung: Vec3 | null, by: string) => {
      this.flown.push({ who, flung });
      if (flung !== null) this.flungs.push(by);
      this.fight.struck(who, body, flung, by);
    };
  }

  /** She is put right there on it, as if she had climbed up. */
  putsOn(moves: Jointed, perch: Perch, faces = moves.frame.z): void {
    const { body } = this, at = perchIn(moves, perch, v3());
    setOrigin(body.at);
    // Or she is taken back to where she stood.
    (this.fight as unknown as { holds: { stands: Map<string, unknown> } }).holds.stands.delete(this.phone.link.me);
    Object.assign(body, { at: world(at.x, at.z), height: at.y, mode: 'surface', speed: 0, stamina: 1, spent: false });
    const hit = this.ground.nearest(body.at, body.height + 0.01, { distance: 0, normal: v3(), kind: 'soil' } as never);
    normalize(set(body.up, hit.normal.x, hit.normal.y, hit.normal.z));
    const d = faces.x * body.up.x + faces.y * body.up.y + faces.z * body.up.z;
    normalize(set(body.forward, faces.x - body.up.x * d, faces.y - body.up.y * d, faces.z - body.up.z * d));
  }

  get push(): Vec3 | null {
    const { thumb: { moveY, moveX, look, right } } = this, x = look.x * moveY + right.x * moveX, z = look.z * moveY + right.z * moveX, far = Math.hypot(x, z);
    return far < 0.02 ? null : v3(x / far, 0, z / far);
  }

  override frame(): void {
    const { phone: { body, link, over, asleep }, beasts, fight } = this;
    if (body === null || over || asleep || link.life.health <= 0) return super.frame();
    const settings = link.settings.now, length = bodyLength(body, settings), was = body.mode, jump = this.hops;
    this.hops = false;
    if (jump && fight.hangs) fight.drops(body);
    if (!beasts.carries(body, DT) && !fight.carry(body, DT, this.push)) stepAnt(body, { ...this.thumb, jump }, this.ground, settings, DT);
    if (jump && was === 'surface' && body.mode === 'air') fight.hops(body);
    const mouth = toLocal(world(body.at.wx + body.forward.x * length * 0.45, body.at.wz + body.forward.z * length * 0.45));
    const said = fight.update({ body, length, dt: DT, idle: this.full, full: this.full, view: { mouth: (m: THREE.Matrix4) => { m.makeTranslation(mouth.lx, body.height + body.forward.y * length * 0.45 + 0.05, mouth.lz); return true; } } as never });
    if (said !== '') this.told.push(said);
    const eye = body.at, hung = fight.dangling, on = hung === null ? fight.standsOn(link.me) : fight.attached.on, now = on !== null && link.others().length > 0 ? on : null;
    const word = this.says.step(now, now === null ? null : beasts.quarry.jointsOf(now), hung ?? body, link.worldMs(), hung !== null ? 'jaws' : fight.attached.is === 'both' ? 'both' : undefined);
    if (word !== undefined) link.ask({ ask: 'stands', now: word });
    beasts.update({
      her: body, isHere: true, folk: link.others(), hangsOn: (who) => (who === link.me ? fight.hangsOn(who) : link.beasts.holdOf(who)), standsOn: (who) => (who === link.me ? fight.standsOn(who) : link.beasts.standsOf(who, link.worldMs())?.on ?? null), light: 1,
      eye, eyeHeight: body.height + 1.5, dt: DT,
    });
    link.beasts.tell(() => beasts.mine());
  }

  /** As the others have it: how she is on it. */
  seenBy(other: Field): string {
    const { link } = other.phone, s = link.beasts.standsOf(this.phone.link.me, link.worldMs());
    return s === null ? 'off' : s.how ?? 'feet';
  }
}

export class Cliff extends Wilderness {
  /** Somebody who climbs by her own feet. */
  /** She is put on an animal, and the host is told so behind her phone's back, as after a journey. */
  onto(c: Climber, name: string, perch: Perch): void {
    const moves = c.beasts.quarry.jointsOf(name);
    if (moves === null) throw new Error(`${name} isn’t here`);
    c.putsOn(moves, perch);
    const { pose } = this.member(c), { at, height } = c.body;
    Object.assign(pose, { x: Math.round(at.wx * 512), z: Math.round(at.wz * 512), height: Math.round(height * 512) });
  }

  climber(player: string, options: PhoneOptions = {}): Climber {
    const c = new Climber(this.phone(player, { ...options, settings: { ...YOUNG, ...options.settings } }), () => this.lives);
    this.fields.push(c);
    return c;
  }
}

/** Nobody is pressing anything. */
export const quiet = (): void => {
  for (const id of ['bite', 'sting', 'grip'] as const) {
    cockpit.abilities.still(id);
    cockpit.abilities.ends(id);
  }
};
export const pushed = (x: number, z: number): AntIntent => ({ ...STILL, moveY: 1, look: normalize(v3(x, 0, z)), right: normalize(v3(-z, 0, x)) });
