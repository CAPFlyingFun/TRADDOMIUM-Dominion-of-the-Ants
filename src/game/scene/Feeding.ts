/**
 * SHE SEES TO AN ANIMAL, OUT IN THE WORLD: this joins the rules of it (`tame/Tending.ts`) to where she and the animals are, to what she has with her, to her body and to the screen.
 *
 * SHE KEEPS STILL FOR A MEAL BY HERSELF. The thumb is still on the stick when she has come up to one and the other thumb feeds it, and that must not startle it: until the stick has been let go of it counts for nothing. Whoever pushes it
 * anew, or hops, wants to go, and goes.
 *
 * THROUGH A LEAF OR A STEM NOBODY STROKES AN APHID (`clear`): one that sits on the other side has to be walked round to.
 *
 * AND THE LAST BIT SHE GOES BY HERSELF (`nears`), until her mouth is at its mouth, or her feelers on its back. A fly is off as soon as an ant is a body length and a half from its middle, and the button is there from three on: no thumb
 * stops her in between. While she gives it something she may come nearer than anybody else, as long as she does it slowly.
 */
import { isRotting, type Item } from '../bag/bag';
import { clockWords } from '../knock/cards';
import { UNCLAIMED } from '../knock/Drowsy';
import { OF_LITTER, takesFood, wantsFood } from '../knock/numbers';
import type { CreatureKey } from '../wild/species';
import { NEAR as COMES } from '../quest/quests';
import * as THREE from 'three';
import { local, world } from '../../engine/world/coords';
import { toLocal, toWorld } from '../../engine/world/origin';
import type { Target } from '../aim/contract';
import { meets } from '../aim/Sight';
import type { AntView, JawWork } from '../ants/AntView';
import type { AntBody, AntIntent } from '../ants/body';
import { levelAt } from '../ants/paces';
import type { Loads } from '../carry/Loads';
import { cockpit } from '../controls/cockpit';
import type { Fight } from '../fight/Fight';
import { newHit, type SurfaceWorld } from '../ground/surface';
import type { Recruited } from '../life/recruited';
import type { WorldLink } from '../net/link';
import type { Eaters } from '../tame/eaters';
import type { WorldSettings } from '../settings';
import { Tending, type Beside, type InJaws } from '../tame/Tending';
import { MEAL } from '../tame/trust';
import { normalize, set, v3, type Vec3 } from '../vec';

export interface FeedingOptions {
  readonly link: WorldLink;
  readonly eaters: Eaters;
  /** Everybody alive round her who can be seen. */
  readonly alive: () => Iterable<Target>;
  readonly loads: Pick<Loads, 'held'>;
  readonly fight: () => Pick<Fight, 'facing' | 'hangs' | 'fought'> | null;
  /** The ground with everything that lies and grows on it. Left out: there is nothing that could be in the way. */
  readonly still?: Pick<SurfaceWorld, 'nearest'>;
  /** One of them is hers from now on. */
  readonly won: (it: Recruited) => void;
}

export interface FeedingFrame {
  readonly body: AntBody;
  readonly view: AntView;
  /** How long she is now, cm. */
  readonly length: number;
  readonly dt: number;
  /** Somebody is after her. */
  readonly hunted: boolean;
  /** She can't do anything of the kind just now. */
  readonly idle: boolean;
}

/** So long after a bite of hers she is still at it, s. */
const CALMS = 2;
/** cm. No farther off than this she could be about to give it something, and is told what it likes if she has nothing of the kind. */
const NEAR = 6;
/** s between two looks for an animal that could be won over; and she has come up to one gently when it hasn't taken fright at her for so long, s. */
const MEETS_EVERY = 0.5, CAME_GENTLY = 5;
/** Running past one is no coming close: she has to be there for so long without a break, s. */
const STOPS_BY = 2;
/** How far down her head is while she strokes one, rad, how far it goes up and down with it, and how often a second. */
const STROKES = Object.freeze({ head: 0.16, nods: 0.08, rate: 1.7 });
/** How wide her jaws are open for a drop, in her own lengths. */
const GAPE = 0.05;
/** So near, cm, her mouth is at its mouth, or her feelers are on its back. */
const THERE = { mouth: 0.12, feelers: 0.24 };
/** cm: from so high over her mouth it is felt for what is between her and the animal. From one of the two there is nothing if it is only a pebble. It ends so far off whatever the animal sits on or has its head at, and a little before that. */
const OVER = [0.25, 1], OFF = 0.12, ENDS = 0.05;
/** Steeper than this, by how far up its outside looks, it is a stem or a wall. */
const STEEP = 0.5;
const hit = newHit();

export class Feeding {
  private readonly tending: Tending;
  private readonly head = new THREE.Matrix4();
  private readonly mouth = v3();
  private readonly aim = new THREE.Vector3();
  private readonly jaws: { reach: THREE.Vector3; gape: number; yaw: number; roll: number } = { reach: this.aim, gape: 0, yaw: 0, roll: 0 };
  private reaches: 'gives' | 'strokes' | null = null;
  /** Where her mouth or her feelers are to be. */
  private to: Vec3 | null = null;
  private age = 0;
  /** The stick was pushed when it began, and hasn't been let go of since. */
  private pushed = false;
  private walksOn = false;
  private readonly off: () => void;
  /** For the lesson about winning animals over (`quest/quests.ts`): one she could win over is about, and she stands before one that hasn't taken fright. Looked for now and then. */
  winnable = false;
  beside = false;
  private looked = 0;
  private keeps = 0;

  constructor(private readonly options: FeedingOptions) {
    const { link, eaters, won } = options;
    this.tending = new Tending({ eaters, wild: link.wild, isUnclaimed: (name) => link.drowsy.isUnclaimed(name), hers: link.hers, ask: (ask) => link.ask(ask) });
    this.off = link.happenings.on('won', ({ who, own }) => {
      const it = link.hers.of(own);
      if (who === link.me && it !== null) won(it);
    });
  }

  dispose(): void {
    this.off();
    cockpit.tends = null;
  }

  /** She is at it: nothing makes her run on by herself. */
  get isOn(): boolean {
    return this.tending.isOn;
  }

  /** Does she stand still, whatever the stick says? `push`: how far it is pushed. `acts`: she wants to hop, to fly or to lie down. */
  holds(push: number, acts: boolean): boolean {
    if (!this.tending.isOn) {
      this.pushed = push > 0;
      this.walksOn = false;
      return false;
    }
    this.pushed &&= push > 0;
    if (acts || (push > 0 && !this.pushed)) {
      this.walksOn = true;
      this.tending.goes();
    }
    return !this.walksOn;
  }

  /** Her next step on the last bit, in place of what the stick says. Nothing in it: she stands. Up a stem and down it as well, but not on the underside of anything. */
  nears(body: AntBody, settings: WorldSettings): Partial<AntIntent> {
    const { up } = body, { to, mouth } = this, stop = { moveX: 0, moveY: 0 }, x = (to?.x ?? 0) - mouth.x, y = (to?.y ?? 0) - mouth.y, z = (to?.z ?? 0) - mouth.z, isSteep = up.y < STEEP, lean = Math.hypot(up.x, up.z);
    if (to === null || Math.hypot(x, y, z) < (this.reaches === 'strokes' ? THERE.feelers : THERE.mouth) || (isSteep && lean < STEEP)) return stop;
    // Straight ahead of her is toward it, or into the stem: there, up on the stick is up it, and to the right is round it.
    const look = normalize(isSteep ? v3(-up.x, 0, -up.z) : v3(x, 0, z)), right = v3(-look.z, 0, look.x), aside = isSteep ? x * right.x + z * right.z : 0, on = isSteep ? y : Math.hypot(x, z), far = Math.hypot(aside, on);
    return far < 1e-3 ? stop : { moveX: aside / far, moveY: on / far, look, right, pace: levelAt(body, MEAL.nears, settings), slowed: 1 };
  }

  /** What her head is busy with, or null. */
  get work(): JawWork | null {
    return this.reaches === null ? null : this.jaws;
  }

  /** How far down it is over whom she strokes with her feelers, rad. 0: nobody. */
  get feels(): number {
    return this.reaches === 'strokes' ? STROKES.head + STROKES.nods * Math.sin(this.age * STROKES.rate * Math.PI * 2) : 0;
  }

  /** What she has with her that somebody could like, in the words of the prey tables. */
  get brings(): readonly string[] {
    return this.tending.brings(this.options.link.life, this.inJaws, this.packed);
  }

  /** What she could give to one of these that sleeps, as a thing: what is in her jaws, if it eats that, or of all in her inventory what it likes best. Null: she has nothing of the kind. */
  foodFor(species: CreatureKey): InJaws | null {
    const { inJaws } = this, eats = (it: InJaws): boolean => takesFood(species, it.of ?? OF_LITTER);
    if (inJaws !== null && eats(inJaws)) return inJaws;
    let best: InJaws | null = null, most = -1;
    for (const it of this.packed) {
      const wants = eats(it) ? wantsFood(species, it.of ?? OF_LITTER) : -1;
      if (wants <= most) continue;
      most = wants;
      best = it;
    }
    return best;
  }

  /** Whatever is food for somebody in her inventory: meat, and what rots. */
  private get packed(): readonly InJaws[] {
    const { bag } = this.options.link.life;
    if (bag !== this.bag) {
      this.bag = bag;
      this.foods = (bag ?? []).flatMap(({ name, piece, look }): InJaws[] => (piece !== undefined ? [{ name, of: piece.of, holds: piece.worth }] : isRotting(look) ? [{ name, holds: 0 }] : []));
    }
    return this.foods;
  }
  /** The inventory that was worked out for last. */
  private bag: readonly Item[] | undefined = undefined;
  private foods: readonly InJaws[] = [];

  /** Food for somebody that is in her jaws, or null. */
  get inJaws(): InJaws | null {
    const { loads, link } = this.options, { held } = loads;
    if (held === null) return null;
    const piece = link.things.get(held.name)?.piece;
    return piece !== undefined ? { name: held.name, of: piece.of, holds: piece.worth } : isRotting(held.look) ? { name: held.name, holds: 0 } : null;
  }

  /** Is there nothing solid between her, who stands with this side up, and that place? */
  private clear(to: Vec3, up: Vec3): boolean {
    const { still } = this.options, { mouth } = this;
    if (still === undefined) return true;
    const { distance, normal: n } = still.nearest(world(to.x, to.z), to.y, hit), off = Math.max(0, OFF - distance), end = v3(to.x + n.x * off, to.y + n.y * off, to.z + n.z * off);
    return OVER.some((high) => {
      const from = v3(mouth.x + up.x * high, mouth.y + up.y * high, mouth.z + up.z * high), x = end.x - from.x, y = end.y - from.y, z = end.z - from.z, far = Math.hypot(x, y, z);
      return far <= ENDS || meets(still, from, v3(x / far, y / far, z / far), far - ENDS) === null;
    });
  }

  /** Once a frame, after the Pointer. Returns what there is to say, or ''. */
  update({ body, view, length, dt, hunted, idle }: FeedingFrame): string {
    const { tending, mouth, options: { link, alive, fight } } = this, { sees } = cockpit, { gives } = cockpit, jaws = fight(), on = sees.on?.sort === 'insect' ? sees.on : null, has = view.mouth(this.head), { elements: e } = this.head;
    cockpit.gives = false;
    this.age += dt;
    if (has) {
      const at = toWorld(local(e[12], e[14]));
      set(mouth, at.wx, e[13], at.wz);
    }
    const now = { life: link.life, jaws: this.inJaws, packed: this.packed, worldMs: link.worldMs(), settings: link.settings.now };
    const words = tending.update({
      ...now, dt, mouth, speed: body.speed, near: () => insects(alive()), clear: (at) => this.clear(at, body.up), on: on?.name ?? null, foe: jaws?.facing ?? null, fights: hunted || jaws?.hangs === true || (jaws?.fought ?? Infinity) < CALMS,
      // Up in the air or lying down nobody feeds anybody.
      idle: idle || !has || body.mode !== 'surface' || body.repose !== 'up', gives,
    });
    cockpit.tends = tending.now;
    if ((this.looked -= dt) <= 0) {
      this.looked = MEETS_EVERY;
      // What is after her isn't won over now, and whoever tells her to walk up to it would do her no good.
      this.winnable = !idle && !hunted && tending.isNear({ near: () => insects(alive()), clear: (at) => this.clear(at, body.up), mouth, settings: now.settings, on: on?.name ?? null }, COMES.tameable);
    }
    const before = tending.beside, mood = before === null ? null : this.options.eaters.moodOf(before);
    this.keeps = mood !== null && mood.calm && mood.fright > CAME_GENTLY ? this.keeps + dt : 0;
    this.beside = this.keeps >= STOPS_BY;
    const claim = on === null ? null : this.options.link.drowsy.claimOf(on.name);
    sees.says = claim !== null ? `${UNCLAIMED} · ${clockWords((claim.until - this.options.link.worldMs()) / 1000)}` : on === null || idle ? '' : tending.says(on.name, now, sees.far < NEAR);
    const { reaches } = tending;
    this.reaches = reaches === null ? null : reaches.strokes ? 'strokes' : 'gives';
    this.to = reaches?.at ?? null;
    if (reaches !== null) {
      const { lx, lz } = toLocal(world(reaches.at.x, reaches.at.z));
      this.aim.set(lx, reaches.at.y, lz);
      this.jaws.gape = reaches.strokes ? 0 : GAPE * length;
    }
    return words;
  }
}

function* insects(all: Iterable<Target>): Generator<Beside> {
  for (const one of all) if (one.sort === 'insect') yield one;
}
