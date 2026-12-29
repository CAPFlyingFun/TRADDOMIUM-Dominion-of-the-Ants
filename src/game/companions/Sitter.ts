/**
 * AN APHID THAT IS HERS. It hardly walks at all. It sits where it was, or where she has set it down, on the ground or on whatever she stood at, and she can take it up and carry it somewhere else: to a stem that bleeds sap, where it drinks and
 * is never hungry. Her jaws hold it by the back and before her, as real ants carry theirs.
 *
 * Pure.
 */
import { newCreature, type CreatureState } from '../../engine/creatures/state';
import { headingOn } from '../../engine/creatures/surface';
import { world, type WorldPoint } from '../../engine/world/coords';
import { stableHash } from '../../engine/world/random';
import { newHit } from '../ground/surface';
import { WILD } from '../insects/wild';
import type { Recruited } from '../life/recruited';
import { copy, v3, type Vec3 } from '../vec';
import { Companion, type Begins, type Round } from './Companion';
import { COMPANIONS, type CompanionsOptions } from './contract';

const { aphid: APHID } = COMPANIONS, SALT = 0x0a94;
/** Of its own length: its middle is so far before her mouth, and its feet are so much lower. */
const AHEAD = 0.3, LOW = 0.42;
/** Carried it leans a little, so that nobody takes it for one that sits there. */
const LEANS = 0.12;
/** cm: what is as near as this to her mouth it is set down on, and otherwise on the ground. And whatever looks down more than this it would fall off. cm: nobody can see farther off than this how it sits. */
const REACH = 0.9, UNDER = -0.5, FLOOR = 0.95, SEEN = 50;
const DRINKS = 1.5, UP: Vec3 = Object.freeze({ x: 0, y: 1, z: 0 }), hit = newHit();

export class Sitter extends Companion {
  readonly c: CreatureState;
  readonly length: number;
  /** She has it in her jaws. */
  isCarried = false;
  /** Only where it is was known, when the game was opened, and not how it sits. */
  private isUnseated: boolean;
  /** s until it is looked at again whether there is sap for it. */
  private looks = 0;
  private drinks = false;

  constructor(r: Recruited, o: CompanionsOptions, begins: Begins, was: CreatureState | null) {
    super(r, o, begins);
    const n = Number(r.id.slice(2)), lengthMm = was?.lengthMm ?? WILD.aphid.lengthMm * r.size;
    this.length = lengthMm / 10;
    this.c = newCreature({ id: r.id, species: 'aphid', cellKey: '', at: this.at, height: this.height, heading: this.heading, lengthMm, phase: was?.phase ?? stableHash(n, 0, SALT) });
    if (was !== null) this.c.up = was.up;
    this.isUnseated = was === null;
  }

  get claims(): WorldPoint | null {
    return this.isCarried ? null : this.at;
  }

  protected override get finds(): boolean {
    return false;
  }

  protected wakes(): void {
    this.o.insects.table.begins(this.c, this.hunger);
    this.c.tier = 'near';
    this.looks = 0;
  }

  protected sleeps(): void {
    // It stays where it is.
  }

  protected isAs(hunger: number): void {
    this.o.insects.table.begins(this.c, hunger);
  }

  put({ at, height, heading = this.heading }: Begins): void {
    Object.assign(this, { at: world(at.wx, at.wz), height, heading });
    Object.assign(this.c, { at: this.at, height, heading, up: UP });
    this.looks = 0;
  }

  falls(): void {
    this.isDown = true;
    this.isCarried = false;
    this.doing = 'lies';
    this.height = this.o.insects.sitsOn(this.at);
  }

  step(round: Round): void {
    const { c, o: { insects: { table }, bleeds } } = this, { dt } = round;
    c.behaviourS += dt;
    c.tier = this.farFrom(round.her.at) < 90 ? 'full' : 'near';
    this.hunger = table.tells(c).hunger;
    if (this.isCarried) {
      this.carried(round);
      return;
    }
    if (table.isAtTable(c)) return;
    if (this.isUnseated && this.farFrom(round.her.at) < SEEN && this.o.isLaidOut?.(this.at, this.height, REACH, true) !== false) this.isSetDown();
    if ((this.looks -= dt) <= 0) {
      this.looks = DRINKS;
      this.drinks = bleeds?.(this.at, APHID.drinks) === true;
      // What it drinks there nobody has to give it.
      if (this.drinks) {
        this.ate += this.hunger;
        table.begins(c, 0);
      }
    }
    c.behaviour = this.drinks ? 'feed' : 'idle';
    this.doing = this.drinks ? 'eats' : 'stays';
  }

  /** She goes, and it goes with her mouth. */
  private carried({ her: { up, forward }, ...round }: Round): void {
    const { c, length } = this, mouth = round.mouth();
    this.doing = 'carried';
    if (mouth === null) return;
    const x = mouth.x + forward.x * length * AHEAD - up.x * length * LOW, y = mouth.y + forward.y * length * AHEAD - up.y * length * LOW, z = mouth.z + forward.z * length * AHEAD - up.z * length * LOW, l = Math.hypot(1, LEANS);
    c.up = { x: (up.x - forward.x * LEANS) / l, y: (up.y - forward.y * LEANS) / l, z: (up.z - forward.z * LEANS) / l };
    c.heading = headingOn(c.up, forward);
    c.behaviour = 'idle';
    this.goesTo(x, y, z);
  }

  private goesTo(x: number, y: number, z: number): void {
    const { c } = this;
    c.at = this.at = world(x, z);
    c.height = this.height = y;
    this.heading = c.heading;
  }

  /** She lets go of it: onto whatever is before her mouth, or onto the ground. */
  isSetDown(): void {
    const { c, o: { still, insects } } = this;
    this.isCarried = this.isUnseated = false;
    this.looks = 0;
    let at = this.at, height = this.height;
    for (let i = 0; i < 4; i += 1) {
      const { distance, normal: n } = still.nearest(at, height, hit);
      if (i === 0 && distance > REACH) break;
      at = world(at.wx - n.x * distance, at.wz - n.z * distance);
      height -= n.y * distance;
    }
    const { distance, normal: n } = still.nearest(at, height, hit), holds = Math.abs(distance) < 0.05 && n.y > UNDER;
    c.up = !holds || n.y > FLOOR ? UP : copy(v3(), n);
    this.goesTo(at.wx, holds && n.y <= FLOOR ? height : insects.sitsOn(at), at.wz);
    this.own = this.at;
  }
}
