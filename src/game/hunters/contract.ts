/**
 * ANIMALS THAT FIGHT BACK (`hunters/`; step 6 of what Joshua and ChatGPT approved on 2026-12-28): the jumping spider and the stag beetle to begin with, and since v3.0.87 the wolf spider, the cane spider and the
 * ant-mimic. What moves one and what draws one know nothing of each other but this file.
 *
 *   THE MIND says once a frame where each of them is and what it is at (`Moved`). It goes by the same lengths as the body does (`acts` in `data/hunters.json`), so a leap ends when it looks as if it ends.
 *   THE BODY (`HunterBodies`) draws that, sets its feet on whatever is under it, and says where on it what is: the places to bite and to hold on to (`fight/quarry.ts`), which part of the animal each of them
 *   belongs to (`zoneOf`), where its own jaws are, and what of it is solid. One that is dead it draws as well (`harvest/contract.ts`), so it is eaten and cut up like a worm.
 *
 * NOTHING COMES WITHOUT A SIGN. Before every attack there is an act that says so, long enough to get out of its way: `crouches` before `leaps`, `rears` before `charges`. That, where somebody stands and how much
 * breath is left decide a fight, and no dice.
 *
 * A BODY CAN BE THERE BEFORE THE MIND IS. Whoever has only a body (`BodyKey`, and not `HunterKey`) nobody meets: it has no lair and no points, and is seen on the stage of `scripts/hunters.mjs` and nowhere else.
 *
 * WHO IT IS (its level, its points, its size) is `wild/`, by the name of its seat, for these as for any other wild animal. What somebody can be hurt by is a `Threat` (`fight/threat.ts`).
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { Quarry } from '../fight/quarry';
import type { SolidList } from '../ground/solidBox';
import type { BodyView } from '../harvest/contract';
import type { Vec3 } from '../vec';

/** Those that live out there. */
export type HunterKey = 'jumping-spider' | 'stag-beetle' | 'wolf-spider' | 'cane-spider' | 'ant-mimic' | 'black-widow' | 'orb-weaver' | 'cellar-spider' | 'grass-spider';
/** And all there is a body for. */
export type BodyKey = HunterKey;
/** And all that have parts to hold on to (`bodies.ts`). */
export type PartsKey = BodyKey | 'housefly';

/**
 * What one is at. Both: `stands` · `walks` · `watches` it has seen somebody and faces her · `shakes` somebody hangs on it and is to come off · `flinches` it was bitten · `staggers` out of breath, and slow ·
 * `dies` · `lies` dead · `sleeps` knocked out (step 9).
 * The spider: `creeps` nearer, low · `crouches` and is about to leap · `leaps` · `lands` · `bites`.
 * The beetle: `rears`, jaws wide, and is about to charge · `charges` head low · `clamps` its jaws on somebody · `tosses` her away.
 * The wolf spider: `creeps` nearer · `rears`, four legs up, and is about to charge · `charges` · `grabs` somebody with her front legs · `bites`.
 * The cane spider: `creeps` nearer · `flattens` herself, gets up high, and is about to dart · `darts` · `grabs` · `bites`.
 * The ant-mimic: `creeps` nearer · `crouches`, her feelers down and her abdomen up, and is about to lunge · `lunges` along the ground · `bites`.
 * The black widow: `hangs` under her web, and there `up` is down · `drums`, her legs drawn in, and is about to lunge · `lunges` · `bites`. Turned away, her ball toward somebody behind her: `combs` silk out of herself with her last legs, and is about to throw · `throws` it · `wraps` somebody who
 * hangs right behind her.
 * The orb weaver: `sits` in the middle of her web, head down, and there `up` is away from it · `rocks`, so that all of it swings, when she is frightened and when she is about to come · `runs` along a spoke · `wraps` what she has under her in silk · `rears` over it, and is about
 * to bite · `bites` · `hangs` on a thread of her own, head down, her legs drawn in: she has let herself down out of her web.
 * The grass spider: `sits` in the mouth of her funnel, her first legs out on the sheet · `drums` on it with them, faster and faster, and is about to rush out · `darts` · `grabs` · `bites` · `drags` what she has in her jaws back into her funnel · `creeps` backwards into it.
 * The cellar spider: `hangs` under her web, and there `up` is down · `whirls` when she is touched, and is about to throw · `throws` silk at somebody who is still far off, turned away as the widow is · `bites`.
 */
export type Act =
  | 'stands' | 'walks' | 'watches' | 'creeps' | 'crouches' | 'leaps' | 'lands' | 'bites' | 'rears' | 'charges' | 'clamps' | 'tosses' | 'shakes' | 'flinches' | 'staggers' | 'dies' | 'lies' | 'sleeps'
  | 'grabs' | 'flattens' | 'darts' | 'lunges' | 'drums' | 'hangs' | 'sits' | 'rocks' | 'runs' | 'wraps' | 'combs' | 'throws' | 'whirls' | 'drags';

/** One of them, as the mind has it now. The same object from frame to frame. */
export interface Moved<K extends BodyKey = HunterKey> {
  /** Its seat (`life/names.ts`): `i:jumping-spider:12.-7.3`. */
  readonly name: string;
  readonly species: K;
  /** How many times as long as the mean of its species. How big that is against its plan is for whoever draws it (`SCALES` in `kinds.ts`). */
  readonly size: number;
  /** The point under the middle of its body, on what it stands on. In a leap it is on its way through the air. */
  readonly at: WorldPoint;
  readonly height: number;
  /** Out of what it stands on, and the way it faces, square to that. */
  readonly up: Vec3;
  readonly forward: Vec3;
  /** cm/s along its way. The legs go by how far it has really come. */
  readonly speed: number;
  readonly act: Act;
  /** Seconds it has been at that, and how much of it is done, 0..1. Of one that has no end (`stands`, `walks`) that is 0. */
  readonly since: number;
  readonly along: number;
  /** What it looks at, x = wx, y = height, z = wz, or null. */
  readonly looks: Vec3 | null;
  /** How tired it is, 0..1. */
  readonly weary: number;
}

/** Part of the body, for what a bite there does (`zones` in `data/hunters.json`): `weak` is the one spot of its kind to learn. */
export type Zone = 'front' | 'middle' | 'back' | 'legs' | 'weak';

/** All of them that are near enough to be seen, drawn. Whatever asks for one asks by its name. */
export interface HunterBodies extends Quarry, BodyView {
  /** Those that live out there can be drawn. */
  ready(): Promise<void>;
  /** Once a frame. Whoever isn't in the list any more is gone. */
  update(all: readonly Moved<BodyKey>[], eye: WorldPoint, eyeHeight: number, dt: number): void;
  /** Which part of it that place is on. A place has the same number and the same part on every phone, always. */
  zoneOf(species: BodyKey, place: number): Zone;
  /** Where its own jaws are now, and how far they reach from there, cm. -1: it isn't there. */
  mouthOf(name: string, out: Vec3): number;
  /** Where a spider's silk comes from just now: the end of her ball. False: she isn't there, or lives in no web. */
  spinsAt(name: string, out: Vec3): boolean;
  /** What of them is so near to this point, cm, as solids to stand on and to walk round. How many of them that were. */
  harden(at: WorldPoint, height: number, near: number, into: SolidList): number;
  /** How one has come to lie, for the `line` of its `CarcassState` (`harvest/carcass.ts`), or null: it isn't there. */
  lineOf(name: string): readonly Vec3[] | null;
  dispose(): void;
}
