/**
 * THE ANIMALS THAT FIGHT BACK, OUT IN THE WORLD (step 6): the place where what moves them (`mind/`), what draws them (`Hunters.ts`), who they are (`wild/`) and the fight (`fight/`) meet. None of those knows of another.
 *
 *   WHO IS THERE       follows from the seed and the land (`mind/lairs.ts`), and which one sits there and how hurt it still is from `wild/`, as with every wild animal.
 *   WHOM THEY NOTICE   her, her guardians and her nestmates, all of them alike, and any other animal there is: flies, aphids, worms, and each other. Nobody is spared, for her age or her place (Joshua, 2026-12-28).
 *   WHO NOTICES THEM   small animals shy at them as at anything big that comes near (`stirs`), and don't always notice in time.
 *   A BLOW HAS LANDED  a mind says so, by where everybody stands at that moment. The host hears of it at once (`struck`) and takes it off her health. Here she only feels what can be seen: she comes off what she holds on to and is thrown.
 *                      Between two animals it is the same: the host takes it off the one, and hears when it was the last (`preyed`). Nobody learns anything from that. The dead one lies there for a while.
 *                      Of a small one that is caught the host hears that and nothing else. It goes along in the jaws of whoever has it (`carried`) until it is eaten
 *   IT IS BITTEN       through the fight, like a worm: it is a `Wounded` like any other (`mind/Wounds.ts`). What the bite comes to goes by the place (`feltAt`), here and at the host alike.
 *   IN ITS JAWS        she goes where they go until it bites or tosses her, which takes no longer than half a second.
 *   ONE THAT IS HERS   goes and fights like the others, by what `companions/` tells its mind (`BeastsOptions.own`). Nobody can bite it but another animal. Whoever it strikes near her is in her own fight from then on (`helps`), so what is left of that one is
 *                      hers to eat, and a worm, which has no mind, feels it there
 *
 * IN A ROOM one phone thinks for each of them (`net/BeastLine.ts`, `wild/Herd.ts`), and the others have it where that one does: here that is only another mind, one that is led (`Mind.isLed`). A blow is told by whoever thinks for it. The host holds
 * that against where both of them are, takes it off her health and has her thrown on her own phone (`flung`). Bites of others it hears of (`bit`), so that it turns on them as well, and that one is dead only the host says.
 *
 * IN A WORLD OF ONE'S OWN the phone walks them all, and the host believes it.
 */
import type * as THREE from 'three';
import { unitsOfMm, type WildCreatureId } from '../../engine/creatures/species';
import { headingOn } from '../../engine/creatures/surface';
import type { Disturbance } from '../../engine/creatures/world';
import { world, type WorldPoint } from '../../engine/world/coords';
import { cellAt } from '../../engine/world/objects/cells';
import { apartFrom, toNearer } from '../control/both';
import type { AntBody } from '../ants/body';
import { bodyLength, type Living } from '../ants/kinds';
import { isFlying } from '../ants/motion';
import { tossed } from '../ants/notes';
import type { Danger } from '../colony/danger';
import type { Fighters, Wounded } from '../fight/contract';
import type { SolidList } from '../ground/solidBox';
import type { IsLaidOut, SurfaceWorld } from '../ground/surface';
import type { Insects } from '../insects/Insects';
import { nameOf, seemsTo, SITTING, WILD_IDS, type InJaws } from '../insects/wild';
import { insectIdOf, insectName, sortOf } from '../life/names';
import type { Mine } from '../net/BeastLine';
import type { RemoteAnt, WorldLink } from '../net/link';
import { ORDERS } from '../orders/contract';
import { HARVEST, type WorldSettings } from '../settings';
import { isOwnName, type Mood } from '../tame/contract';
import { cross, normalize, set, v3, type Vec3 } from '../vec';
import { sheetOf } from '../webs/sheet';
import type { Line } from '../webs/WebsView';
import { habitsFor } from '../wildlife/habits';
import type { Pantry } from '../wildlife/pantry';
import type { Being } from '../wild/contract';
import { calledOf, statsOf } from '../wild/numbers';
import { isHunter, ramp } from './acts';
import { silkOf } from './blows';
import type { Act, HunterKey, Moved } from './contract';
import type { Hunters } from './Hunters';
import { Kept } from './Kept';
import { TRUNKS } from './kinds';
import type { Bar, Blow, HunterSeat, Somebody, Threat } from './mind/contract';
import type { Sitters } from './mind/lairs';
import type { Carried, Nears } from './mind/Mind';
import { Minds, type MindsOptions } from './mind/Minds';
import { countsFor, pointsOf } from './mind/numbers';
import type { Webbed } from './threads';

export interface BeastsOptions {
  readonly link: Pick<WorldLink, 'me' | 'wild' | 'worldMs' | 'settings' | 'ask'> & Partial<Pick<WorldLink, 'drowsy' | 'beasts'>>;
  readonly bodies: Hunters;
  /** Those who live within so many cm of there and are about (`seatsBy`, with `sitters`). */
  readonly seats: (sitters: Sitters) => (at: WorldPoint, within: number) => readonly HunterSeat[];
  /** How many of a kind may be there at once (`MindsOptions.room`). Left out: all of them. */
  readonly room?: MindsOptions['room'];
  /** The ground with everything that lies and grows on it, and its water, but none of the animals. */
  readonly ground: SurfaceWorld;
  /** Is everything there that lies near a place? Left out: it always is. */
  readonly isLaidOut?: IsLaidOut;
  /** The small animals, as the engine has them. Left out: there are none. */
  readonly insects?: Pick<Insects, 'about' | 'away'>;
  /** Where there is something for them that is no animal. Left out: nowhere. */
  readonly pantry?: Pick<Pantry, 'finds'>;
  /** Is a player's fight with this one going on? Then that sees to it when it is dead (`Fight.ts`). Left out: with none. */
  readonly isFought?: (name: string) => boolean;
  /** Somebody else has bitten an animal without a mind here: a worm. Left out: nobody has to know. */
  readonly hears?: (name: string) => void;
  /** One that was brought down has lain there for so long that somebody should say how: nobody has. Only in a room. */
  readonly lays?: (name: string) => void;
  /** The body of one who goes with her, by name, or null: another phone walks that one. */
  readonly bodyOf: (name: string) => AntBody | null;
  /** Is that somebody who goes with her, or belongs to her? Left out: nobody does. */
  readonly goesWith?: (name: string) => boolean;
  /** Those that belong to her and are here just now, and what each has left of its health, 0..1. Left out: there are none. */
  readonly own?: { readonly seats: () => readonly HunterSeat[]; readonly leftOf: (name: string) => number };
  /** One of those has struck this animal near her. `points`: what it feels of that, if it is one without a mind here. Left out: nobody has to know. */
  readonly helps?: (name: string, points: number, by: string) => void;
  /** It has struck somebody: she comes off whatever she holds on to, and off she goes, so fast (cm/s), or (null) she stays where she is. */
  readonly strikes: (who: string, body: AntBody, flung: Vec3 | null, by: string) => void;
  /** The web one of them lives in, by its name, as long as that is awake. Null: it isn't, and then it isn't there either. Left out: none of them lives in one. */
  readonly lodge?: MindsOptions['lodge'];
  /** It has thrown silk round somebody, as much as so many threads of its web (`web`: its own name). Left out: none of them lives in one. */
  readonly winds?: (web: string, who: string, threads: number) => void;
}

export interface BeastsFrame {
  readonly her: AntBody;
  /** Round whom they are thought for, if that isn't her: whom the player goes about as (`control/`). Left out: her. */
  readonly about?: { readonly at: WorldPoint; readonly height: number };
  /** She is awake, here, and up on the ground. */
  readonly isHere: boolean;
  /** Everybody who goes with her, guardians and nestmates. */
  readonly folk: readonly RemoteAnt[];
  /** The animal somebody's jaws are in, and the one she stands on, by name, or null. */
  readonly hangsOn: (who: string) => string | null;
  readonly standsOn: (who: string) => string | null;
  /** Whoever bars their way: guardians who keep one of them off her, and she herself (`fight/inTheWay.ts`). Left out: nobody does. */
  readonly bars?: readonly Bar[];
  /** What she has to give away (`Somebody.brings`). Left out: nothing. */
  readonly brings?: readonly string[];
  /** 0 the darkest night .. 1 broad day. */
  readonly light: number;
  readonly eye: WorldPoint;
  readonly eyeHeight: number;
  readonly dt: number;
}

/** cm: whoever is farther from her than this they needn't know of. Beyond that none of them is about. */
const ABOUT = 750;
const NO_SEATS: readonly HunterSeat[] = Object.freeze([]);
/** s: over so long it is looked at how somebody gets on. cm: who is farther than that from where she was a frame ago was put there. */
const LOOKS = 0.07, PUT = 6;
/** s: so long it takes until she is right between its jaws, and of her length so much lower than they are her feet hang. */
const DRAWN = 0.12, HANGS = 0.14;
/** cm: so far from the silk of a sheet at the least is whoever is dragged over it. */
const OFF_SILK = 0.08;
/** cm/s: no quicker is she dragged there. */
const SLIDES = 45;
/** s: one that was let go of as dead isn't there any more, though the host may not have said so yet. And so long one lies there that another animal has brought down. */
const HEARS = 10, LIES = 40;
/** s: so much longer than it takes to come to lie somebody else has to say how it does. */
const WAITS = 1.5;
/** s: so long the host has to hear where one lies that sleeps before it is told again, and cm: when that is farther than this from where it has it. */
const SLEPT = 0.5, OFF = 1;
/** What comes next is a blow, unless she gets out of its way. */
const SIGNS: ReadonlySet<Act> = new Set<Act>(['crouches', 'rears', 'flattens', 'combs', 'drums']), COMES: ReadonlySet<Act> = new Set<Act>([...SIGNS, 'leaps', 'charges', 'darts', 'throws', 'lunges']);
/** How high over its feet the middle of a small one's body is, of its length. And they have it by the neck, so that its middle is so far ahead of the jaws, of its length, and it lies there on its back, but for so much, rad. */
const MIDDLE: Readonly<Record<WildCreatureId, number>> = { aphid: 0.35, housefly: 0.24, earthworm: 0 }, AHEAD = 0.38, ASKEW = 0.21;
/** And of whoever is wound up in silk. */
const MIDST = 0.2;
/** Those that are brought near for trying out get the last seats of a square, which nobody ever has there. So far from her, cm, each begins: she has to stalk, and it has to feel her. */
const GUESTS = 90, GUEST_OFF: Readonly<Record<HunterKey, number>> = { 'jumping-spider': 11, 'stag-beetle': 7, 'wolf-spider': 15, 'cane-spider': 18, 'ant-mimic': 6, 'black-widow': 12, 'orb-weaver': 12, 'cellar-spider': 9, 'grass-spider': 12 };

type Known = { -readonly [K in keyof Somebody]: Somebody[K] } & { seen: boolean };
/** What of somebody is the same whatever kind she is: where she is, and which way she faces. */
type Placed = Pick<Somebody, 'at' | 'height' | 'faces'>;

/** One of them that is about to strike, for whoever has to be told: where it is, and how far its sign has come, 0..1. */
export interface Coming {
  readonly name: string;
  readonly at: Vec3;
  readonly along: number;
}

export class Beasts implements Fighters {
  readonly minds: Minds;
  /** Whoever comes for HER in this moment. The same list every time. */
  readonly coming: Coming[] = [];
  /** And who is after her but hasn't got so far yet: it stalks her, or is on its way. That she can't know by herself. The same list every time. */
  readonly nearing: Coming[] = [];
  /** What small animals shy at of them, once `update` is through: each as big as it seems to them, and bigger the faster it comes. Not one that is about to catch somebody who hasn't noticed. The same list every time. */
  readonly stirs: (Disturbance & { readonly name: string })[] = [];
  /** The small ones they have in their jaws, for whoever draws small animals, once `update` is through. The same list every time. */
  readonly carried: InJaws[] = [];
  /** ms their minds took in the last frame, and their bodies. */
  readonly cost = { think: 0, move: 0 };
  private readonly gone = new Map<string, number>();
  private readonly known = new Map<string, Known>();
  private readonly all: Somebody[] = [];
  /** Whom one of them has in its jaws, by her name: which one, how far from them she was at first, and how long ago that was. */
  private readonly held = new Map<string, { readonly by: string; readonly off: Vec3; since: number }>();
  private readonly guests: HunterSeat[] = [];
  /** Whose breath a Fatigue Sting has taken already, by name: when that sting was, ms of the world. */
  private readonly tired = new Map<string, number>();
  /** Those another animal has brought down, and until when they lie there, s. */
  private readonly lying = new Map<string, number>();
  private readonly mouth = v3();
  private readonly led = v3();
  private readonly faces = v3();
  private seconds = 0;
  private isOut = false;

  constructor(private readonly options: BeastsOptions) {
    const { link, seats } = options;
    const live = seats({ generationOf: (name) => link.wild.generationOf(name), isIn: (name) => this.isIn(name) });
    this.minds = new Minds({
      led: link.beasts === undefined ? undefined : { isOn: () => link.beasts?.isShared === true, of: link.beasts.of, seats: () => this.strangers() },
      ground: options.ground, room: options.room, lodge: options.lodge, isLaidOut: options.isLaidOut, isWatched: (name) => options.bodies.isWatched(name), waits: (name) => link.drowsy?.isUnclaimed(name) === true, own: () => this.served(),
      seats: (at, within) => [...live(at, within), ...this.guests.filter(({ name }) => this.isIn(name))].map((seat) => this.lies(seat)),
    });
  }

  /** Hers, and those of others that wait near her and that nobody walks. */
  private served(): readonly HunterSeat[] {
    const { options: { own, link: { beasts } }, here: { at, about } } = this, hers = own?.seats() ?? NO_SEATS;
    if (beasts?.isShared !== true) return hers;
    const kept = this.kept.now((p) => Math.min(Math.hypot(p.wx - at.wx, p.wz - at.wz), about === null ? Infinity : Math.hypot(p.wx - about.wx, p.wz - about.wz)));
    // One that somebody has just given up is hers to walk until the next has begun.
    return kept.length === 0 ? hers : [...hers, ...kept.filter(({ name }) => !hers.some((seat) => seat.name === name))];
  }
  private here: { at: WorldPoint; about: WorldPoint | null } = { at: world(0, 0), about: null };
  private readonly kept = new Kept({ waiting: () => this.options.link.beasts?.waiting() ?? [], of: (name) => this.options.link.beasts?.of(name) ?? null, moved: (name) => this.minds.find(name)?.moved ?? null });

  get group(): THREE.Object3D {
    return this.options.bodies.group;
  }

  /** What there is to keep somebody from (`fight/threat.ts`). */
  get threats(): readonly Threat[] {
    return this.isOut ? this.minds.threats : [];
  }

  /** All of them near her that are alive. */
  get about(): readonly Moved[] {
    return this.isOut ? this.minds.moved : [];
  }

  private isIn(name: string): boolean {
    const { link } = this.options, until = this.gone.get(name);
    if (until !== undefined && until > this.seconds && link.wild.isIn(name, link.worldMs())) return false;
    return link.wild.isIn(name, link.worldMs());
  }

  // ---- Once a frame ---------------------------------------------------------------------------

  /** When she and all of hers have moved. */
  update(f: BeastsFrame): void {
    const { minds, options: { bodies, link, pantry, hears } } = this, { her, dt, eye, eyeHeight, light } = f, settings = link.settings.now;
    this.seconds += dt;
    this.isOut = true;
    this.group.visible = true;
    const began = performance.now();
    // Those that have just become somebody's are gone from their seats, and haven't died.
    for (const seat of link.beasts?.takeTamed() ?? []) this.leave(seat);
    this.meets(f, settings);
    this.here.at = her.at;
    this.here.about = f.about?.at ?? null;
    minds.update({ at: f.about?.at ?? her.at, height: f.about?.height ?? her.height, also: f.about === undefined ? undefined : apartFrom(f.about.at, her), all: this.all, bars: f.bars, finds: pantry?.finds, light, temper: settings.wildAggression, dt, left: this.leftOf, depth: this.depthOf, tired: this.tiredOf });
    this.tires(link.worldMs());
    for (const { on, by, place, points } of link.beasts?.takeBits() ?? []) {
      minds.hears(on, points, place, by);
      if (minds.find(on) === null) hears?.(on);
    }
    for (const blow of minds.blows) this.lands(blow, her);
    this.throws(her);
    this.buries();
    if (link.beasts?.isShared === true) this.restsIn(dt);
    this.catches();
    this.holdsOn(dt, settings);
    const thought = performance.now();
    bodies.update(minds.moved, eye, eyeHeight, dt, this.isOnAll, this.webOf);
    this.feeds();
    this.cost.think = thought - began;
    this.cost.move = performance.now() - thought;
    this.coming.length = this.nearing.length = 0;
    for (const { name, species, act, along, at, height, size } of minds.moved) {
      const mind = minds.find(name);
      if (mind?.after !== link.me) continue;
      const { warns } = mind, comes = warns !== null || COMES.has(act);
      (comes ? this.coming : this.nearing).push({ name, at: v3(at.wx, height + TRUNKS[species].middle * size, at.wz), along: warns ?? (SIGNS.has(act) ? along : comes ? 1 : 0) });
    }
    this.stirs.length = 0;
    for (const { name, species, at, height, speed } of minds.moved) {
      const mind = minds.find(name), startles = habitsFor(species)?.startles ?? 0;
      if (mind === null || mind.isDead || mind.isUnheard || startles <= 0) continue;
      this.stirs.push({ name, at, height: height + mind.long * 0.25, radius: startles * seemsTo({ length: mind.long, speed }) });
    }
  }

  /** Nobody sees them just now, and for them no time goes by. */
  rest(): void {
    this.cost.think = this.cost.move = 0;
    this.isOut = false;
    this.group.visible = false;
    this.coming.length = this.nearing.length = this.stirs.length = this.carried.length = 0;
    this.held.clear();
  }

  /** Everybody they could notice, as they see them. Of each other they know by themselves (`Minds`). */
  private meets({ her, about, isHere, folk, hangsOn, standsOn, brings, dt }: BeastsFrame, settings: WorldSettings): void {
    const { known, all, faces, options: { link: { me }, insects } } = this;
    all.length = 0;
    for (const k of known.values()) k.seen = false;
    /** Somebody by this key is there. Null: too far off for any of them. */
    const sees = (key: string, name: string, { at, height, faces: { x, y, z } }: Placed): Known | null => {
      if (toNearer(at, her.at, about?.at) > ABOUT) return null;
      let k = known.get(key);
      if (k === undefined) known.set(key, k = { name, what: 'ant', at, height, going: v3(), faces: v3(), length: 1, counts: 0, flies: false, hangsOn: null, standsOn: null, seen: true });
      const { going: g } = k, dx = at.wx - k.at.wx, dy = height - k.height, dz = at.wz - k.at.wz, e = 1 - Math.exp(-dt / LOOKS);
      if (Math.hypot(dx, dy, dz) > PUT) set(g, 0, 0, 0);
      else if (dt > 0) set(g, g.x + (dx / dt - g.x) * e, g.y + (dy / dt - g.y) * e, g.z + (dz / dt - g.z) * e);
      k.at = world(at.wx, at.wz);
      k.height = height;
      set(k.faces, x, y, z);
      k.seen = true;
      all.push(k);
      return k;
    };
    const ant = (name: string, who: Living, { at, height, forward, mode }: Pick<AntBody, 'at' | 'height' | 'forward' | 'mode'>, falls: boolean): void => {
      const k = sees(name, name, { at, height, faces: forward });
      if (k === null) return;
      k.length = bodyLength(who, settings);
      k.counts = countsFor(who);
      k.flies = mode === 'air' && !falls;
      k.what = k.flies ? 'ant-winged' : 'ant';
      k.hangsOn = hangsOn(name);
      k.standsOn = standsOn(name);
      k.brings = name === me ? brings : undefined;
    };
    // Thrown or hopping she falls. Up on her wings she flies.
    if (isHere) ant(me, her, her, !isFlying(her));
    for (const { id, kind, growth, speciesId, pose } of folk) ant(id, { kind, growth, speciesId }, pose, pose.falling === true);
    for (const { id, species, at, height, heading, lengthMm, behaviour } of insects?.about ?? []) {
      const k = sees(id, known.get(id)?.name ?? nameOf(id) ?? id, { at, height, faces: set(faces, Math.sin(heading), 0, Math.cos(heading)) });
      if (k === null) continue;
      k.what = species;
      k.length = unitsOfMm(lengthMm);
      k.flies = species === 'housefly' && !SITTING.has(behaviour);
    }
    for (const [key, k] of known) if (!k.seen) known.delete(key);
  }

  private readonly isOnAll = (name: string): boolean => this.minds.isOnAll(name);
  private readonly webOf = (name: string): Webbed | null => this.minds.webOf(name);
  private readonly leftOf = (name: string): number => {
    const { link, own } = this.options;
    const theirs = isOwnName(name) ? link.beasts?.ownOf(name) ?? null : null;
    if (theirs !== null) return theirs.left;
    return isOwnName(name) ? own?.leftOf(name) ?? 0 : link.wild.leftOf(name, link.worldMs());
  };

  /** What is left of its breath, and how full it is, 0..1, or null: it isn't here. */
  tells(name: string): { readonly stamina: number; readonly food: number } | null {
    const mind = this.minds.find(name);
    return mind === null || mind.isDead ? null : { stamina: mind.breath, food: 1 - mind.hunger };
  }

  /** A Southern ant's Fatigue Sting takes an animal's breath, once for each sting, and then it is slow for a while (`knock/stings.ts`). Whoever walks it does it, from what the host has told everybody. */
  private tires(worldMs: number): void {
    const { drowsy } = this.options.link;
    if (drowsy === undefined || drowsy.size === 0) return;
    for (const { name, ail } of drowsy.tiring(worldMs)) {
      if (this.tired.get(name) === ail.from) continue;
      this.tired.set(name, ail.from);
      // One that has no breath at all in the game loses none (Joshua, 2026-12-31).
      if (ail.strong > 0 && this.minds.find(name) !== null) this.minds.tires(name, ail.strong);
    }
    for (const name of [...this.tired.keys()]) if (drowsy.ailAt(name, 'tired', worldMs) === null) this.tired.delete(name);
  }

  private readonly tiredOf = (name: string): boolean => this.options.link.drowsy?.isTired(name, this.options.link.worldMs()) === true;

  private readonly depthOf = (name: string): 0 | 1 | 2 => this.options.link.drowsy?.depth(name, this.options.link.worldMs(), this.options.link.settings.now) ?? 0;

  /** One that sleeps is where it fell asleep, however long nobody has been there. */
  private lies(seat: HunterSeat): HunterSeat {
    const { link } = this.options, { drowsy } = link, now = drowsy === undefined || drowsy.size === 0 ? null : drowsy.of(seat.name, link.worldMs(), link.settings.now), spot = now?.d.spot;
    return (now?.asleep === true || now?.d.claim !== undefined) && spot !== undefined ? { ...seat, now: { ...seat.now, at: world(spot.x, spot.z), height: spot.y } } : seat;
  }

  /** Those that lie asleep somewhere else than the host has it, for it to be told. The same not said twice before it can have heard. */
  slept(): readonly { readonly name: string; readonly generation: number; readonly spot: Vec3 }[] {
    const { minds, seconds, options: { link } } = this, { drowsy } = link;
    if (drowsy === undefined || drowsy.size === 0 || seconds < this.sleptAt) return [];
    const all = drowsy.names().flatMap((name) => {
      const now = drowsy.of(name, link.worldMs(), link.settings.now), mind = minds.find(name);
      if ((now?.asleep !== true && now?.d.claim === undefined) || mind === null || !mind.isAsleep) return [];
      const { at: { wx, wz }, height } = mind.moved, was = now.d.spot;
      return was !== undefined && Math.hypot(was.x - wx, was.y - height, was.z - wz) < OFF ? [] : [{ name, generation: now.d.generation, spot: v3(wx, height, wz) }];
    });
    if (all.length > 0) this.sleptAt = seconds + SLEPT;
    return all;
  }
  private sleptAt = 0;

  /** One of those in whom somebody has begun to take an interest while it sleeps: whoever goes for it is somebody to keep off. Null: nobody does. */
  after(isGuarded: (name: string) => boolean): string | null {
    for (const { name, after } of this.threats) if (after !== null && isGuarded(after)) return name;
    return null;
  }

  // ---- In a room (`net/BeastLine.ts`) ---------------------------------------------------------

  /** Those that another phone thinks for, as seats: who they are follows from their names, as everywhere. */
  private strangers(): readonly HunterSeat[] {
    const { link } = this.options, out: HunterSeat[] = [];
    for (const name of link.beasts?.names() ?? []) {
      const theirs = isOwnName(name) ? link.beasts?.ownOf(name) ?? null : null;
      if (theirs !== null) {
        const { species, size, stats: [health, stamina, bite] } = theirs, spot = isHunter(species) && this.minds.find(name) === null ? link.beasts?.of(name) ?? null : null;
        if (spot !== null && isHunter(species)) out.push({ name, species, size, at: spot.at, stats: { health, stamina, bite } });
        continue;
      }
      const led = isOwnName(name) || this.minds.find(name) !== null || !this.isIn(name) ? null : link.beasts?.of(name) ?? null, who = led === null ? null : link.wild.who(name, link.settings.now);
      if (led === null || who === null || !isHunter(who.species)) continue;
      const { health = 1, stamina = 1, bite = 1 } = statsOf(who);
      out.push({ name, species: who.species, size: who.size, at: led.at, stats: { health, stamina, bite } });
    }
    return out;
  }

  /** Those this phone thinks for, for the host and for whoever is near. */
  *mine(): Generator<Mine> {
    const { minds } = this;
    if (!this.isOut) return;
    const threads = new Map([...minds.lines()].map(({ web, from }) => [web, from]));
    for (const m of minds.moved) {
      const mind = minds.find(m.name);
      // One of hers that lies there without any health the others see lie.
      if (mind === null || !(minds.isMine(m.name) || mind.seat.serves !== undefined)) continue;
      // Only what is drawn in its jaws, and what a message can say.
      const spun = mind.holds === null ? mind.spins : null, line = threads.get(m.name), small = mind.carries !== null && WILD_IDS.some((id) => id === mind.carries?.what) && (sortOf(mind.carries.name) === 'insect' || isOwnName(mind.carries.name));
      yield {
        name: m.name, at: m.at, height: m.height, up: m.up, forward: m.forward, speed: m.speed, act: m.act, since: m.since, weary: m.weary, after: mind.holds ?? spun?.who.name ?? mind.after, holds: mind.holds !== null, inWeb: mind.web !== null,
        ...(spun === null ? {} : { spins: true }), ...(small ? { carries: mind.carries as Carried } : {}), ...(line === undefined ? {} : { line }),
      };
    }
  }

  /** Those that lie dead here, and for how long, s. */
  private readonly dead = new Map<string, number>();

  /** Whoever fought it says how it has come to lie. If nobody has after a while, whoever sees it does. */
  private restsIn(dt: number): void {
    const { dead, minds, options: { isFought, lays } } = this, here = new Set<string>();
    for (const { name } of minds.moved) {
      if (minds.find(name)?.isDead !== true || isOwnName(name)) continue;
      const since = (dead.get(name) ?? 0) + dt;
      here.add(name);
      dead.set(name, since);
      if (since < HARVEST.rests + WAITS || isFought?.(name) === true) continue;
      lays?.(name);
      this.leave(name);
    }
    for (const name of dead.keys()) if (!here.has(name)) dead.delete(name);
  }

  /** An animal on somebody else's phone has struck her, or one of those this phone walks, and the host has found that right. */
  private throws(her: AntBody): void {
    const { link, strikes, bodyOf } = this.options;
    for (const { who, by, way } of link.beasts?.takeFlungs() ?? []) {
      const body = who === link.me ? her : bodyOf(who), stays = way.x === 0 && way.y === 0 && way.z === 0;
      if (!stays) this.held.delete(who);
      if (body !== null) strikes(who, body, stays ? null : way, by);
    }
  }

  // ---- What they do to somebody ---------------------------------------------------------------

  /** Those that another animal has brought down. The host hears of it once, and what is left lies there for a while. */
  private buries(): void {
    const { minds, lying, seconds, options: { link, isFought } } = this;
    for (const { name, by } of minds.fallen) {
      if (isFought?.(name) === true) continue;
      link.ask({ ask: 'preyed', by, prey: name, generation: isOwnName(name) ? 0 : link.wild.generationOf(name) });
      // One that is hers lies there for as long as the host says.
      if (!isOwnName(name)) lying.set(name, seconds + LIES);
    }
    for (const [name, until] of lying) {
      if (seconds < until) continue;
      lying.delete(name);
      this.leave(name);
    }
  }

  /** Those small ones that one of them has caught. The host hears of it once, and nobody else meets them any more. */
  private catches(): void {
    const { minds, options: { link, insects } } = this;
    for (const { name, by } of minds.taken) {
      link.ask({ ask: 'preyed', by, prey: name, generation: isOwnName(name) ? 0 : link.wild.generationOf(name) });
      if (!isOwnName(name)) insects?.away(insectIdOf(name) ?? '');
    }
  }

  /** Whom they carry is where their jaws are now: held by the neck, on her back, and all the rest of her before them. By the middle half of her would be in their own head, and on her side she would go into the ground. */
  private feeds(): void {
    const { minds, carried, mouth, options: { bodies } } = this;
    carried.length = 0;
    for (const { name, up, forward } of minds.moved) {
      const prey = minds.find(name)?.carries ?? null, species = WILD_IDS.find((id) => id === prey?.what);
      if (prey === null || species === undefined || bodies.mouthOf(name, mouth) < 0) continue;
      const side = normalize(cross(v3(), up, forward)), low = MIDDLE[species] * prey.length, on = AHEAD * prey.length, c = Math.cos(ASKEW), s = Math.sin(ASKEW);
      const back = v3(side.x * s - up.x * c, side.y * s - up.y * c, side.z * s - up.z * c);
      carried.push({
        id: insectIdOf(prey.name) ?? prey.name, species, lengthMm: prey.length * 10, heading: headingOn(back, v3(-forward.x, -forward.y, -forward.z)), up: back,
        at: world(mouth.x + forward.x * on - back.x * low, mouth.z + forward.z * on - back.z * low), height: mouth.y + forward.y * on - back.y * low,
      });
    }
  }

  /** Silk of theirs that is out besides their webs (`webs/WebsView.ts`): the thread one of them has let herself down on, and what she flings at somebody or winds round her, from the end of her ball. */
  *lines(): Generator<Line> {
    const { minds, options: { bodies } } = this;
    if (!this.isOut) return;
    for (const { web, from, to } of minds.lines()) {
      // Head first down it she has it behind her, at the end of her ball. The other way round she holds on to it with her first legs.
      const f = minds.find(web)?.moved.forward ?? v3(), x = from.x - to.x, y = from.y - to.y, z = from.z - to.z, behind = ramp(-0.3, 0.3, -(f.x * x + f.y * y + f.z * z) / (Math.hypot(x, y, z) || 1)), end = v3();
      yield behind > 0 && bodies.spinsAt(web, end) ? { web, from, to: v3(to.x + (end.x - to.x) * behind, to.y + (end.y - to.y) * behind, to.z + (end.z - to.z) * behind) } : { web, from, to };
    }
    for (const { name: web } of minds.moved) {
      const spun = minds.find(web)?.spins ?? null, from = v3();
      if (spun === null || spun.far <= 0 || !bodies.spinsAt(web, from)) continue;
      const { far, who: { name: who, at, height, length } } = spun, to = v3(from.x + (at.wx - from.x) * far, from.y + (height + MIDST * length - from.y) * far, from.z + (at.wz - from.z) * far);
      yield far < 1 ? { web, from, to } : { web, from, to, who };
    }
  }

  private lands({ by, on, attack, flung }: Blow, her: AntBody): void {
    const { minds, options: { link, strikes, winds, bodyOf, helps } } = this, mind = isOwnName(by) ? minds.find(by) : null, silk = silkOf(by, attack);
    // Silk hurts nobody. It is the web's to hold her with it.
    if (silk > 0) {
      winds?.(by, on, silk);
      return;
    }
    link.ask({ ask: 'struck', by, whom: on, attack });
    if (mind !== null) {
      const { seat: { species, stats: { bite } }, moved: { at } } = mind;
      if (Math.hypot(at.wx - her.at.wx, at.wz - her.at.wz) < ORDERS.attack.leash) helps?.(on, minds.find(on) === null ? pointsOf(species, attack, bite) : 0, by);
    }
    if (flung !== null) this.held.delete(on);
    const body = on === link.me ? her : bodyOf(on);
    if (body !== null) strikes(on, body, flung, by);
  }

  /** It has somebody in its jaws, and she goes along with them. */
  private holdsOn(dt: number, settings: WorldSettings): void {
    const { held, minds, options: { link, bodyOf } } = this;
    for (const { name } of minds.moved) {
      const who = minds.find(name)?.holds ?? null;
      if (who === null || who === link.me) continue;
      const body = bodyOf(who);
      if (body !== null) this.leads(who, name, body, dt, settings);
    }
    for (const [who, { by }] of held) if (minds.find(by)?.holds !== who) held.delete(who);
  }

  /** One of them has HER in its jaws: she goes nowhere by herself. Once a frame, instead of her own step. False: none has. */
  carries(body: AntBody, dt: number): boolean {
    const { minds, options: { link } } = this;
    if (!this.isOut) return false;
    for (const { name } of minds.moved) if (minds.find(name)?.holds === link.me) return this.leads(link.me, name, body, dt, link.settings.now);
    return false;
  }

  /** Has one of them somebody of this name in its jaws just now? */
  readonly hasIn = (who: string): boolean => this.held.has(who);

  private leads(who: string, by: string, body: AntBody, dt: number, settings: WorldSettings): boolean {
    const { held, mouth, options: { bodies, ground } } = this;
    if (bodies.mouthOf(by, mouth) < 0) return false;
    let h = held.get(who);
    if (h === undefined || h.by !== by) held.set(who, h = { by, off: v3(body.at.wx - mouth.x, body.height - mouth.y, body.at.wz - mouth.z), since: 0 });
    h.since += dt;
    const k = Math.max(0, 1 - h.since / DRAWN), hangs = HANGS * bodyLength(body, settings);
    const at = set(this.led, mouth.x + h.off.x * k, mouth.y - hangs * (1 - k) + h.off.y * k, mouth.z + h.off.z * k), web = this.minds.find(by)?.seat.lodge?.web;
    // Over a sheet and into its funnel she isn't dragged through the silk, or let go she would fall out underneath.
    const sheet = web === undefined ? null : sheetOf(web);
    if (sheet !== null) {
      sheet.keepsIn(at, OFF_SILK);
      // From the jaws to the mouth of the tube she slides, and doesn't jump.
      const dx = at.x - body.at.wx, dy = at.y - body.height, dz = at.z - body.at.wz, far = Math.hypot(dx, dy, dz), most = SLIDES * dt;
      if (h.since > DRAWN && far > most) set(at, body.at.wx + (dx / far) * most, body.height + (dy / far) * most, body.at.wz + (dz / far) * most);
    }
    body.at = world(at.x, at.z);
    body.height = Math.max(ground.groundAt(body.at, body.height), at.y);
    body.speed = 0;
    set(body.velocity, 0, 0, 0);
    tossed(body);
    return true;
  }

  // ---- For the fight (`fight/contract.ts`) ----------------------------------------------------

  get quarry(): Hunters {
    return this.options.bodies;
  }

  prey(name: string): Wounded | null {
    // Nobody can bite one that is hers.
    return this.isOut && !isOwnName(name) && this.isIn(name) ? this.minds.prey(name) : null;
  }

  lineOf(name: string): readonly Vec3[] | null {
    return this.options.bodies.lineOf(name);
  }

  leave(name: string): void {
    this.gone.set(name, this.seconds + HEARS);
    this.minds.leave(name);
    const i = this.guests.findIndex((g) => g.name === name);
    if (i >= 0) this.guests.splice(i, 1);
  }

  // ---- What she gives them (`tame/eaters.ts`) -------------------------------------------------

  moodOf(name: string): Mood | null {
    const { mouth, options: { bodies, link, goesWith } } = this, mind = this.isOut ? this.minds.find(name) : null;
    if (mind === null || mind.isDead || bodies.mouthOf(name, mouth) < 0) return null;
    return { calm: mind.isAtEase, fright: mind.frightBy((who) => who === link.me || goesWith?.(who) === true), at: { ...mouth } };
  }

  offers(name: string, seconds: number): boolean {
    return this.isOut && this.minds.find(name)?.offers(this.options.link.me, seconds) === true;
  }

  had(name: string, fills: number): void {
    this.minds.find(name)?.had(fills);
  }

  // ---- For everybody else ---------------------------------------------------------------------

  /** The nearest of them that is alive, for whoever may call for help: no farther from her than this, cm. */
  nearest(at: WorldPoint, height: number, within: number): Danger | null {
    if (!this.isOut) return null;
    const { minds, options: { link } } = this;
    let best: Danger | null = null, least = within;
    for (const { name, species, at: there, height: y, size, act } of minds.moved) {
      if (act === 'dies' || act === 'lies' || act === 'sleeps') continue;
      const { middle, round } = TRUNKS[species], far = Math.max(0, Math.hypot(there.wx - at.wx, y - height, there.wz - at.wz) - round * size), who = far < least ? link.wild.who(name, link.settings.now) : null;
      if (who === null) continue;
      least = far;
      best = { name, what: calledOf(who), at: { at: world(there.wx, there.wz), height: y + middle * size }, far };
    }
    return best;
  }

  /** Is one of them after her, or has it struck her only just now? By name, or ''. */
  get hunter(): string {
    if (!this.isOut) return '';
    for (const { name } of this.minds.moved) if (this.minds.find(name)?.after === this.options.link.me) return name;
    return '';
  }

  /** How the spider of this web takes it that she hangs there: she comes, has stopped on her way and listens, or is at something else that has to do with her (`there`). Null: she has nothing to do with her. */
  towards(web: string): Nears | 'there' | null {
    const mind = this.isOut ? this.minds.find(web) : null;
    return mind === null || mind.after !== this.options.link.me ? null : mind.nears ?? 'there';
  }

  /** Where its middle is, as it is drawn. */
  middleOf(name: string): Vec3 | null {
    return this.options.bodies.jointsOf(name)?.frame.at ?? null;
  }

  /** What of them is near this can be stood on and walked round. */
  harden(at: WorldPoint, height: number, near: number, into: SolidList): number {
    return this.isOut ? this.options.bodies.harden(at, height, near, into) : 0;
  }

  /** For trying it out (Settings, DEV): one of these comes to live right before her. Of the ten who have a seat kept there it is the one whose level is nearest to `level`, hers: strong and weak ones she meets by walking about. It goes for her whatever its lot would be. */
  brings(species: HunterKey, { at, forward }: Pick<AntBody, 'at' | 'forward'>, level = 1): void {
    const { link } = this.options, k = GUEST_OFF[species] / (Math.hypot(forward.x, forward.z) || 1), there = world(at.wx + forward.x * k, at.wz + forward.z * k), { cx, cz } = cellAt(there);
    let guest: Being | null = null;
    for (let n = GUESTS; n < GUESTS + 10; n += 1) {
      const name = insectName(species, cx, cz, n), who = this.minds.find(name) === null && !this.guests.some((g) => g.name === name) && this.isIn(name) ? link.wild.who(name, link.settings.now) : null;
      if (who !== null && (guest === null || Math.abs(who.level - level) < Math.abs(guest.level - level))) guest = who;
    }
    if (guest === null) return;
    const { name, size } = guest, { health = 1, stamina = 1, bite = 1 } = statsOf(guest);
    this.guests.push({ name, species, size, at: there, stats: { health, stamina, bite }, eager: true });
    this.minds.leave(name);
  }

  dispose(): void {
    this.rest();
    this.group.removeFromParent();
    this.options.bodies.dispose();
  }
}
