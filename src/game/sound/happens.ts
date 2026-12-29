/**
 * WHAT IS TO BE HEARD FROM WHAT HAPPENS. Nothing in the game says "play this": the game goes its way, and here it is looked at and put into sounds. She walks, so
 * there is a patter, by how fast and on what. Her jaws shut, on something or on nothing. The host says she ate, was struck, grew. A worm near her moves, so it
 * slides. It is the same alone and in a room, for it goes by what a phone knows of everybody anyway, and no message is sent for any of it.
 *
 * What comes out is a list of `Cue`s; `ear.ts` says which of them reach her, and `Fx.ts` plays those.
 *
 * Pure.
 */
import type { MoveMode } from '../ants/body';
import table from '../data/sfx.json';
import type { Happened } from '../life/happenings';
import type { SfxId } from './sfx';
import type { Fall } from './calls';
import type { Cue, Spot } from './ear';

const { steps: STEPS, others: OTHERS, lands: LANDS, wings: WINGS, hops: HOPS } = table;
const RUSHES: ReadonlySet<string> = new Set(table.rushes);

/** Slower than this, cm/s, somebody is standing. */
export const STANDS = 0.1;

// ---- What she walks on --------------------------------------------------------------------

export const GROUNDS = ['soil', 'sand', 'stone', 'leaf', 'wood', 'tunnel'] as const;
export type Ground = (typeof GROUNDS)[number];

export const STEP_ON: Readonly<Record<Ground, SfxId>> = { soil: 'stepSoil', sand: 'stepSand', stone: 'stepStone', leaf: 'stepLeaf', wood: 'stepWood', tunnel: 'stepTunnel' };

/** What a plant or a stone is to her feet, by its family (`engine/world/objects/families.ts`). A blade, a stalk and a twig are stems; what is broad is a leaf. */
const FAMILIES: Readonly<Record<string, Ground>> = { stone: 'stone', rock: 'stone', tree: 'wood', twig: 'wood', grass: 'wood', reed: 'wood', leaf: 'leaf', fern: 'leaf', flower: 'leaf', shrub: 'leaf', broadleaf: 'leaf', coastal: 'leaf' };

export interface Footing {
  /** Under the ground, in a nest or a worm's tunnel. */
  readonly inside: boolean;
  /** The family of what she has her feet on, or null: the ground itself. */
  readonly on: string | null;
  /** The ground there: how far the sea is and how high it lies, m, and how bare and how wooded it is, 0..1. */
  readonly shore: number;
  readonly height: number;
  readonly bare: number;
  readonly forest: number;
}

/** A beach near the sea, rock where the land is bare, fallen leaves under trees, and soil everywhere else. */
export function groundOf({ inside, on, shore, height, bare, forest }: Footing): Ground {
  if (inside) return 'tunnel';
  if (on !== null) return FAMILIES[on] ?? 'soil';
  return shore < 150 && height < 15 ? 'sand' : bare > 0.6 ? 'stone' : forest > 0.65 ? 'leaf' : 'soil';
}

// ---- Feet ---------------------------------------------------------------------------------

/**
 * SIX LEGS, so she has no footsteps. Three feet come down together, then the other three, each time she has gone a good half of her own length, and at a run that
 * is some fifteen times a second: a patter. It is never quicker than `soonest`, or it would be a buzz, and one who creeps still makes one now and then.
 */
export class Feet {
  private gone = 0;
  private since = Infinity;

  /** Does a patter fall in this step of time? `stride`: how far she goes for one, cm. */
  step(speed: number, stride: number, dt: number, soonest = STEPS.soonest): boolean {
    this.since += dt;
    if (speed < STANDS) {
      // Standing, her next step is a whole one away.
      this.gone = 0;
      return false;
    }
    this.gone += speed * dt;
    if (this.since < soonest || (this.gone < stride && this.since < STEPS.latest)) return false;
    this.gone = 0;
    this.since = 0;
    return true;
  }
}

/** How loud and how high a patter is at this share of her fastest: softer and a little lower at a creep. */
const pace = (share: number): { readonly gain: number; readonly rate: number } => {
  const s = Math.min(1, Math.max(0, share));
  return { gain: STEPS.soft + (1 - STEPS.soft) * s, rate: STEPS.low + (STEPS.high - STEPS.low) * s };
};

// ---- Her own body -------------------------------------------------------------------------

export interface Her {
  readonly mode: MoveMode;
  /** On her wings, and not hopping or falling. */
  readonly flying: boolean;
  /** cm/s along her way, and how fast she rises (falling is less than nothing). */
  readonly speed: number;
  readonly climb: number;
  /** Her length, cm, and the fastest she can go as she is now, on foot or on her wings, cm/s. */
  readonly length: number;
  readonly top: number;
  readonly ground: Ground;
  /** Dead, asleep, or on her way somewhere: nothing of her is heard. */
  readonly still: boolean;
}

export class Moves {
  private readonly feet = new Feet();
  private was: { readonly mode: MoveMode; readonly flying: boolean; readonly climb: number } | null = null;
  private stroke = 0;
  /** Seconds since she left the ground without wings and it isn't known yet whether she hopped. Infinity: it is known. */
  private left = Infinity;

  /** What her body does in this step of time, added to `cues`. */
  step(her: Her, dt: number, cues: Cue[]): void {
    const { was } = this, { mode, flying, speed, climb, length, top, ground, still } = her;
    this.was = still ? null : { mode, flying, climb };
    if (still || was === null) return;
    const share = top > 0 ? speed / top : 0;
    if (flying !== was.flying) cues.push({ id: flying ? 'wingsOpen' : 'wingsFold', gain: 1, rate: 1 });
    // Off her feet without wings, and upward a moment later: she hopped. Over an edge she only falls, and that is silent until she lands.
    if (was.mode === 'surface' && mode === 'air' && !flying) this.left = 0;
    if (mode !== 'air' || flying || (this.left += dt) > HOPS.within) this.left = Infinity;
    else if (climb > HOPS.rises) {
      cues.push({ id: 'hop', gain: 1, rate: 1 });
      this.left = Infinity;
    }
    // Down again: the harder the faster she came. Set down from her wings she lands lightly.
    if (was.mode === 'air' && mode === 'surface') cues.push({ id: 'landing', gain: was.flying ? 0.5 : Math.min(1.3, 0.45 + Math.abs(Math.min(0, was.climb)) / 40), rate: 1 });
    if (mode === 'water') {
      this.stroke += dt * Math.min(1, 0.4 + share);
      if (was.mode !== 'water' || (speed >= STANDS && this.stroke >= STEPS.stroke)) {
        cues.push({ id: 'swim', gain: was.mode !== 'water' ? 1.2 : 0.6 + 0.4 * Math.min(1, share), rate: 1 });
        this.stroke = 0;
      }
    }
    if (mode === 'surface' && this.feet.step(speed, STEPS.stride * length, dt)) cues.push({ id: STEP_ON[ground], ...pace(share) });
  }

  /** Her wings, which go on for as long as she flies: louder and higher the faster. Null: they are still. */
  wings({ flying, speed, top, still }: Her): { readonly gain: number; readonly rate: number } | null {
    if (!flying || still) return null;
    const share = Math.min(1, top > 0 ? speed / top : 0);
    return { gain: WINGS.soft + (1 - WINGS.soft) * share, rate: WINGS.low + (WINGS.high - WINGS.low) * share };
  }
}

// ---- Her jaws, her feelers, her call ------------------------------------------------------

/** How it is with her abilities just now (`abilities/Abilities.ts`): what a phone shows on its buttons is all that is needed. */
export interface Jaws {
  /** Seconds until she can bite again, and how often a bite has come to something. */
  readonly biteLeft: number;
  readonly biteLanded: number;
  /** She hangs on to something with them. Her feelers are on the ground. How often she has called for help. */
  readonly grips: boolean;
  readonly senses: boolean;
  readonly calls: number;
}

const SOFT = table.soft;
/** Does a bite into this one give? A worm, an aphid, a grub. Everything else has a shell, and so has the husk she practises on. */
export const isSoft = (name: string): boolean => {
  const low = name.toLowerCase();
  return SOFT.some((word) => low.includes(word));
};

/** What her jaws, her feelers and her call have done since the last look. `foe`: what she is at, by its name, or null. */
export function jawsOf(was: Jaws, now: Jaws, foe: string | null, cues: Cue[]): void {
  const say = (id: SfxId): number => cues.push({ id, gain: 1, rate: 1 });
  // The wait before the next bite has begun anew: her jaws have shut.
  if (now.biteLeft > was.biteLeft + 0.05) say(now.biteLanded === was.biteLanded ? 'biteMiss' : foe !== null && isSoft(foe) ? 'biteSoft' : 'biteShell');
  if (now.grips !== was.grips) say(now.grips ? 'grip' : 'release');
  if (now.senses !== was.senses) say(now.senses ? 'senseOn' : 'senseOff');
  if (now.calls > was.calls) say('call');
}

// ---- What the host says happened ----------------------------------------------------------

/** The sound of something that happened to her, or null: it happened to somebody else, or it has none. What she takes from her own reserve is heard from the reserve (`Hearing.ts`). */
export function ofHappened(h: Happened, me: string): SfxId | null {
  if (h.who !== me) return null;
  switch (h.what) {
    case 'ate': return h.from === me ? null : 'eat';
    case 'drank': return h.from === me ? null : 'drink';
    case 'struck': return 'hurt';
    case 'died': return 'die';
    case 'woke': case 'hatched': return 'back';
    case 'grew': return 'grow';
    case 'levelled': return 'level';
    case 'finished': return 'quest';
    default: return null;
  }
}

// ---- Something comes to lie ---------------------------------------------------------------

const share = (x: number, from: number, to: number): number => Math.min(1, Math.max(0, Math.log(Math.max(x, 1e-9) / from) / Math.log(to / from)));

/**
 * A THING THAT LANDS. Set down out of her jaws it only touches (`put`). Fallen, it thuds: louder the faster it came, and lower the heavier it is, from a seed's
 * husk to a pebble. `what` is not asked yet: one day a leaf may land as a leaf.
 */
export function landsAs({ grams, speed, at, height }: Fall): Cue {
  const weight = share(grams, LANDS.light, LANDS.heavy), rate = LANDS.high + (LANDS.low - LANDS.high) * weight, where = { x: at.wx, y: height, z: at.wz };
  if (speed < LANDS.slow) return { id: 'put', gain: 0.7 + 0.3 * weight, rate, at: where };
  return { id: 'lands', gain: 0.35 + 0.85 * share(speed, LANDS.slow, LANDS.fast), rate, at: where };
}

// ---- Everybody else -----------------------------------------------------------------------

/** Somebody near her, as the phone has them: an ant (`ant`), or an animal by its kind (`earthworm`, `housefly`, `stag-beetle` …). */
export interface Mover {
  readonly id: string;
  readonly sort: string;
  readonly at: Spot;
  /** cm/s, and its length, cm. */
  readonly speed: number;
  readonly length: number;
  /** On its wings. And, of an animal that fights back, what it is at (`hunters/contract.ts`). */
  readonly air?: boolean;
  readonly act?: string;
  /** It has something in its jaws. The way in for the jaws of others: nobody says it yet. */
  readonly holds?: boolean;
}

interface Known {
  readonly feet: Feet;
  act: string;
  holds: boolean;
  wait: number;
  seen: number;
}

/** Something that goes on for as long as somebody near her flies: where the nearest of them is, and how fast. */
export interface Hum {
  readonly at: Spot;
  readonly share: number;
}

interface Walks {
  readonly sound: string;
  readonly stride?: number;
  readonly soonest?: number;
  readonly every?: number;
  readonly from?: number;
}

/** An ant goes some dozen of her own lengths a second at her fastest: against that a step of somebody else's is loud or soft. */
const LENGTHS = 12;

export class Crowd {
  private readonly all = new Map<string, Known>();
  private turn = 0;
  /** The nearest fly on its wings, and the nearest ant on hers, or null. */
  fly: Hum | null = null;
  flyer: Hum | null = null;

  /** What all of them do in this step of time, added to `cues`. `her`: where she is. `ground`: what the ants among them walk on, which is taken to be what she does. */
  step(movers: readonly Mover[], her: Spot, ground: Ground, dt: number, cues: Cue[]): void {
    this.turn += 1;
    this.fly = this.flyer = null;
    let fly = Infinity, flyer = Infinity;
    for (const m of movers) {
      let k = this.all.get(m.id);
      if (k === undefined) this.all.set(m.id, k = { feet: new Feet(), act: m.act ?? '', holds: m.holds === true, wait: 0, seen: 0 });
      k.seen = this.turn;
      k.wait -= dt;
      const far = Math.hypot(m.at.x - her.x, m.at.y - her.y, m.at.z - her.z), swift = Math.min(1, m.speed / (m.length * LENGTHS));
      if (m.sort === 'housefly' || (m.sort === 'ant' && m.air === true)) {
        // Only one that is going somewhere hums.
        if (m.speed < STANDS) continue;
        if (m.sort === 'ant' && far < flyer) [flyer, this.flyer] = [far, { at: m.at, share: swift }];
        if (m.sort !== 'ant' && far < fly) [fly, this.fly] = [far, { at: m.at, share: Math.min(1, m.speed / 40) }];
        continue;
      }
      if (m.holds !== undefined && m.holds !== k.holds) cues.push({ id: m.holds ? 'take' : 'put', gain: 1, rate: 1, at: m.at });
      k.holds = m.holds === true;
      if (m.act !== undefined && m.act !== k.act) {
        if (RUSHES.has(m.act)) cues.push({ id: 'spiderRush', gain: m.act === 'lands' ? 0.7 : 1, rate: 1, at: m.at });
        k.act = m.act;
      }
      if (m.sort === 'ant') {
        if (k.feet.step(m.speed, STEPS.stride * m.length, dt)) cues.push({ id: STEP_ON[ground], ...pace(swift), at: m.at });
        continue;
      }
      const walks = (OTHERS as Readonly<Record<string, Walks>>)[m.sort];
      if (walks === undefined) continue;
      if (walks.every !== undefined) {
        // A worm has no feet: while it moves it slides, one stretch of that after another.
        if (m.speed < (walks.from ?? STANDS) || k.wait > 0) continue;
        k.wait = walks.every;
        cues.push({ id: walks.sound as SfxId, gain: 1, rate: 1, at: m.at });
      } else if (k.feet.step(m.speed, (walks.stride ?? STEPS.stride) * m.length, dt, walks.soonest)) cues.push({ id: walks.sound as SfxId, gain: 0.6 + 0.4 * swift, rate: 1, at: m.at });
    }
    // Whoever hasn't been about for a while is forgotten.
    if (this.turn % 64 === 0) for (const [id, k] of this.all) if (this.turn - k.seen > 32) this.all.delete(id);
  }
}
