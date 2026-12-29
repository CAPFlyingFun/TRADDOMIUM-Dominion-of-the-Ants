/**
 * WHO CARRIES WHAT, from the tap on Grab to the pebble lying on the ground again.
 *
 * The host says who has a thing and where it was let go of (`net/things.ts`).
 * This makes that visible, the same way for her and for everybody else:
 *
 *   GRAB   her head goes down to it with open jaws, they close, and it comes up
 *          into the way she holds it (`hold.ts`), which takes `CARRY.aim` and `lift`
 *   CARRY  it moves with her mouth, whatever she does and wherever she climbs
 *   DROP   it goes down to where it comes to rest (`ground/settle.ts`): put down
 *          gently when that is near, and falling as fast as it is heavy when not
 *
 * TOGETHER (`team.ts`): when several have hold of a thing it is carried between
 * them, and while they aren't strong enough it lies and they wait. Which of the
 * three it is follows from who they are and what it weighs, so nobody has to say.
 *
 * For her own ant it also looks for the thing she could take now, and asks the
 * host for it when she taps. Her head sets off at once; if the answer is no, she
 * lifts it again.
 *
 * CUT OFF A DEAD ANIMAL (`harvest/`): with her jaws at one, a tap takes a piece of it. Her head goes to it as to a pebble, and the host, who makes
 * the piece, says which it is.
 *
 * BROUGHT HOME: a seed or such a piece let go of in the food store of a nest is that nest's from
 * then on. Her phone sees where it came to lie, and tells the host, who decides.
 * It goes on lying there. She can pick it up and lay it down somewhere better, and it stays the nest's and counts once.
 *
 * ONCE A FRAME: `step` when she has moved and before anybody is drawn, `workOf`
 * and `poseOf` for each of them, and `update` when all of them are posed.
 */
import * as THREE from 'three';
import { local, world, type WorldPoint } from '../../engine/world/coords';
import type { Grabs } from '../aim/Highlight';
import { cockpit } from '../controls/cockpit';
import { toLocal, toWorld } from '../../engine/world/origin';
import type { AntView, JawWork } from '../ants/AntView';
import type { AntBody, AntPose } from '../ants/body';
import { bodyLength, type AntKindId, type Living } from '../ants/kinds';
import { square } from '../ants/turn';
import { isMate } from '../colony/contract';
import { placeOf } from '../forage/foods';
import type { GroundDetail } from '../ground/GroundDetail';
import { inward, nearestOn, newPlace, outward, wordOf, type Load, type Place } from '../ground/load';
import { quaternionOf, type Mover } from '../ground/MovedView';
import { fallen, fallSpeed, fallTime, turnOnto } from '../ground/settle';
import type { SurfaceWorld } from '../ground/surface';
import { BALL, LOOK } from '../ground/things';
import { siteAt } from '../nest/catalog';
import { roomOf } from '../nest/plan';
import type { RemoteAnt, WorldLink } from '../net/link';
import { holdFor, MOST_HANDS, readHoldOut, readSpotOut, spotOf, type Holder, type ThingState, type WireHold, type WireSpot } from '../net/things';
import { CARRY, type WorldSettings } from '../settings';
import { copy, dot, normalize, set, tangent, v3, type Vec3 } from '../vec';
import { holdOf, type Hold } from './hold';
import { findReach, type Found } from './reach';
import { carriedBy, headAt, newStand, standAt, stationFor, type Gauge, type Stand, type Station } from './team';
import type { Bite, Cutter } from '../harvest/contract';
import { isPiece } from '../harvest/contract';
import { pieceFor, pieceLoad } from '../harvest/piece';
import type { Ask } from '../life/happenings';
import { mostFor, speedOf, strengthOf } from './weight';

/** What the button can do. */
export type GrabState = 'none' | 'ready' | 'heavy' | 'full';

/** How somebody has hold of a thing. */
interface Member extends Living {
  readonly id: string;
  readonly kind: AntKindId;
  /** As it was when she took hold, and so are her points: everybody goes by the same. */
  readonly growth: number;
  readonly hold: Hold;
  /** Where in the hold her jaws are, in the thing's own frame, and how thick it is there, cm. */
  readonly grip: Vec3;
  readonly thick: number;
  readonly station: Station;
  readonly head: { readonly yaw: number; readonly roll: number };
  /** Seconds since she went for it. */
  t: number;
  /** Where she stood when she took her station, how far she has come round to it, 0..1, and where she is on the way. */
  from: Stand | null;
  come: number;
  readonly stand: Stand;
  /** Her own up, eased: over gravel the ground's changes with every step. */
  readonly up: Vec3;
}

/** `jaws`: one of them has it, by herself. `team`: it is carried between them. `lies`: they have hold of it and can't lift it. */
type Way = 'jaws' | 'team' | 'lies';

interface Carried {
  readonly load: Load;
  way: Way;
  /** Whoever steers comes first. */
  members: Member[];
  /** Where it was when it went over to this way, seconds since, and how many of those it waits for jaws to close. */
  from: Place;
  t: number;
  wait: number;
  /** Where it lies while it can't be lifted, and the order it was laid down in. */
  at: WireSpot | undefined;
  n: number;
  lies: Place;
  /** Where it is drawn, and whether it was drawn there in the last frame. */
  readonly place: Place;
  drawn: boolean;
}

interface Falling {
  readonly load: Load;
  readonly from: Place;
  readonly rest: Place;
  readonly place: Place;
  readonly lasts: number;
  readonly fastest: number;
  t: number;
}

/** What she has just asked the host for. */
interface Asked {
  readonly found: Found;
  readonly roll: number;
  t: number;
  /** It is to be cut off an animal, and has no name yet. */
  readonly cut?: true;
}

/** A dead animal, and where on it her jaws are. */
export interface Carrion {
  readonly name: string;
  readonly species: string;
  /** Points of food that are left of it. */
  readonly left: number;
  readonly at: Bite;
}

/** What I have hold of with others, for whoever wants to help. */
export interface Task {
  readonly load: Load;
  readonly place: Place;
  readonly over: 1 | -1;
  readonly mg: number;
  readonly strength: number;
  readonly members: readonly { readonly id: string; readonly station: Station; readonly gauge: Gauge }[];
}

/** Seconds between two looks round for something to take, and how long the host has to answer. */
const LOOK_EVERY = 0.1, ANSWER_WITHIN = 3;
/** cm. Let go of from no higher than this, it is put down, not dropped. */
const PUT_DOWN = 1;
/** Seconds something has to be the likeliest before it is lit, and seconds the button stays lit after the last of them: running over gravel, both would flicker. */
const STEADY = 0.18, LINGER = 0.4;
/** With the crosshair on the ground this near to her jaws, cm, she means what is right there, and be it a crumb of soil. */
const AT_HER_FEET = 0.5;
/** What is handed in at the food store. */
const BELONGS: ReadonlySet<unknown> = new Set([LOOK.seed, LOOK.meat]);
/** How wide her jaws stand open on the way down to a thing, body lengths, and for how long after she has let go, s. */
const AGAPE = 0.2, RELEASED = 0.18;
/** cm/s. Faster than this nobody picks anything up. */
const TOO_FAST = 45;
/** Seconds she takes to come round to her station, and back to where her own phone says she is; and to follow a new slope. */
const COME_ROUND = 0.35, UP_EASE = 0.08;
/** cm over a floor. What lies on one is a hair's breadth in it, and is asked after from here. */
const OVER = 0.15;

/** What a piece is called before the host has named it. */
const LIKE_ANY = 'm:1';

const smooth = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

const matrix = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), at3 = new THREE.Vector3();
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
const a = v3(), b = v3();

/** Taking hold of a thing at a station: all that is said to the host about it. */
export function graspOf(load: Load, station: Station, place: Place, her: Pick<Place, 'up' | 'forward'>, g: Gauge): WireHold {
  return holdFor(holdOf(load, station.grip, place, her, g.height, g.length), station);
}

export class Loads {
  /** By the thing's name, and by who has hold of it. */
  private readonly carried = new Map<string, Carried>();
  private readonly holders = new Map<string, Carried>();
  private readonly falling = new Map<string, Falling>();
  /** Whose jaws have just let go, and how long ago. */
  private readonly released = new Map<string, number>();
  /** Those who are taken along just now, or have just been, and what is left of that, 1..0. */
  private readonly leaving = new Map<string, { readonly stand: Stand; left: number }>();
  private readonly led = new Map<string, AntPose>();
  private readonly movers: Mover[] = [];
  private readonly off: () => void;
  private asked: Asked | null = null;
  /** What her mouth is at, if that is something to cut a piece off, or null. Written by the world. */
  carrion: Carrion | null = null;
  /** The seed or the piece I have let go of, until it is heard where it lies. */
  private laying: string | null = null;
  private found: Found | null = null;
  private looked = LOOK_EVERY;
  /** Seconds the same thing has been the likeliest, and since there was anything she could lift. */
  private steady = 0;
  private since = Infinity;
  private words = '';
  /** A seed is what the quest she is at asks for: it comes before whatever else is in reach. Written by the world. */
  wantsSeed = false;
  /** The one that has the light round it: that is the one she gets. And the last one that had it, as long as the button is still lit for that. */
  private marked: string | null = null;
  private lately: string | null = null;
  /** The same, for whoever draws that (`aim/Highlight.ts`), or null. */
  lit: Grabs | null = null;
  /** Not looking for anything: the stress test is on. */
  resting = false;
  private here: WorldPoint;
  private others: readonly RemoteAnt[] = [];
  /** Where each ant's jaws reach to, drawn. Kept, so as not to make one every frame. */
  private readonly aims = new Map<string, THREE.Vector3>();

  constructor(
    private readonly detail: GroundDetail, private readonly link: WorldLink, private readonly me: { readonly body: AntBody; readonly view: AntView },
    private readonly viewOf: (id: string) => AntView | null,
  ) {
    this.here = me.body.at;
    for (const thing of link.things.values()) this.hear(thing, false);
    const offThing = link.onThing((thing, fresh) => this.hear(thing, fresh)), offNo = link.onNo(() => {
      if (this.asked?.cut === true) this.asked = null;
    });
    this.off = () => {
      offThing();
      offNo();
    };
  }

  /** It is a nest's already, brought home by somebody. She can still take it and lay it down somewhere better; it stays the nest's (Joshua, 2026-12-28). */
  private isStored(name: string): boolean {
    return this.link.things.get(name)?.in !== undefined;
  }

  /** What she carries was handed in before: she is only putting it somewhere else. */
  get moves(): boolean {
    return this.mine !== undefined && this.isStored(this.mine.load.name);
  }

  private get mine(): Carried | undefined {
    return this.holders.get(this.link.me);
  }

  /** What a tap on the button would do now. */
  get state(): GrabState {
    if (this.mine !== undefined) return 'full';
    if (this.asked !== null) return 'none';
    if (this.cuts) return 'ready';
    return this.since < LINGER ? 'ready' : this.found !== null && !this.canTake(this.found) ? 'heavy' : 'none';
  }

  /** What she carries, in a word, or ''. */
  get carrying(): string {
    return this.mine === undefined ? '' : wordOf(this.mine.load);
  }

  /** What is lit and a tap on the button would pick up, in a word, or ''. */
  get offers(): string {
    if (this.cuts) return 'meat';
    // No lesson is about one that is in the store already.
    return this.marked === null || this.found === null || this.isStored(this.marked) ? '' : wordOf(this.found.load);
  }

  /** A tap would cut a piece off an animal. One that lies there cut already comes first. */
  get cuts(): boolean {
    return this.carrion !== null && this.found?.load.look !== LOOK.meat;
  }

  /** Let go of here, what she carries is handed in: a seed or a piece of meat, in the food store. */
  get stores(): boolean {
    const { mine, me: { body } } = this;
    return mine !== undefined && mine.way === 'jaws' && BELONGS.has(mine.load.look) && !this.isStored(mine.load.name) && this.storeAt(body.at.wx, body.height, body.at.wz) !== null;
  }

  /** What she has in her jaws by herself weighs so much, mg. */
  get heavy(): number {
    return this.mine?.way === 'jaws' ? this.mine.load.mg : 0;
  }

  /** She can't go on with the others: a web holds her. What she had hold of with them she lets go of. */
  leaves(): void {
    if (this.mine !== undefined && this.mine.way !== 'jaws') this.release(this.mine);
  }

  /** She has hold of something with others, or of something she can't lift: no hopping and no flying with that. */
  get bound(): boolean {
    return this.mine !== undefined && this.mine.way !== 'jaws';
  }

  /** The share of her speed she has left with what she carries. None at all when somebody else steers, or nobody can lift it. */
  speed(settings: WorldSettings): number {
    const { mine } = this;
    if (mine === undefined) return 1;
    if (mine.way === 'lies' || mine.members[0].id !== this.link.me) return 0;
    return speedOf(mine.load.mg, mine.members, settings);
  }

  /** The fastest she may turn, rad/s: those on the far side have to run round. */
  get turn(): number {
    return this.mine?.way === 'team' ? CARRY.turn : Infinity;
  }

  /** What has just come about and she should hear of, once, or ''. */
  news(): string {
    const { words } = this;
    this.words = '';
    return words;
  }

  /** Is there anybody else here at all? */
  private get company(): boolean {
    return this.link.status.players > 1;
  }

  /** The most she could lift with help, if there is anybody to help her, mg. */
  private together(settings: WorldSettings): number {
    return mostFor(this.me.body, settings) * (this.company ? MOST_HANDS : 1);
  }

  /** By herself, or with the help of others who are here. */
  private canTake({ heavy, load }: Found): boolean {
    return !heavy || this.lifts(load.mg);
  }

  /** Could she have something that weighs so much, alone or with whoever is here? */
  lifts(mg: number): boolean {
    return mg <= this.together(this.link.settings.now);
  }

  /** The button. Returns what there is to say about it, or ''. */
  press(settings: WorldSettings): string {
    if (this.mine !== undefined) {
      this.release(this.mine);
      return '';
    }
    if (this.asked !== null) return '';
    // What the button was lit for she gets, though she has gone on a step since. Pressed by itself, with nothing lit, it takes whatever there is, a crumb of soil too.
    const lit = this.state === 'ready';
    this.search(settings, lit ? this.lately : null);
    if (this.found === null && !lit) this.search(settings, null, false);
    if (this.cuts && this.carrion !== null) return this.cut(this.carrion, settings);
    const { found } = this, { body, view } = this.me, gauge = view.gauge(settings);
    if (found === null || gauge === null) return 'Nothing to grab here';
    if (!this.canTake(found)) return `Too heavy ${this.company ? `even for ${MOST_HANDS} ants` : 'for her'}: ${wordOf(found.load)}`;
    const others = this.carried.get(found.load.name);
    const station = stationFor(found.load, found.place, found.grip, body, others?.members[0].station.over), grasp = graspOf(found.load, station, found.place, body, gauge);
    this.asked = { found, roll: found.heavy || others !== undefined ? headAt(found.load, station).roll : readHoldOut(grasp).hold.roll, t: 0 };
    this.link.grab(found.load.name, grasp);
    return '';
  }

  /** A piece off this animal, there. Returns what there is to say about it, or ''. */
  cut(from: Carrion, settings: WorldSettings): string {
    const wants = this.mine !== undefined || this.asked !== null ? null : this.slice(from, this.me.body, this.me.body, this.me.view, settings);
    if (wants === null) return '';
    this.asked = { found: wants.found, roll: readHoldOut(wants.hold).hold.roll, t: 0, cut: true };
    this.link.ask({ ask: 'cut', from: from.name, along: from.at.along, hold: wants.hold });
    return '';
  }

  /** What the host is to be asked for when somebody else, a nestmate for one, cuts a piece off. Null: she isn't to be seen, or there is nothing. */
  cutBy(who: string, from: Carrion, settings: WorldSettings, as?: Cutter): Ask | null {
    const ant = this.others.find((o) => o.id === who), view = this.viewOf(who);
    let wants = ant === undefined || view === null ? null : this.slice(from, ant, ant.pose, view, settings);
    if (wants === null && as !== undefined && as.gauge !== null) {
      // Nobody sees her: her mouth is where it would be.
      const { body, gauge: { length: l, height, neck, jaw } } = as, { at, up, forward: f } = body, out = neck + jaw;
      wants = l > 0 ? this.sliceAt(from, body, body, as.gauge, set(b, at.wx + f.x * out + up.x * height, body.height + f.y * out + up.y * height, at.wz + f.z * out + up.z * height), settings) : null;
    }
    return wants === null ? null : { ask: 'cut', from: from.name, along: from.at.along, hold: wants.hold };
  }

  /** How she would have it. Which piece it is the host says, and one is much like another: the hold fits them all. */
  private slice(from: Carrion, who: Living, her: Pick<AntPose, 'at' | 'height' | 'up' | 'forward'>, view: AntView, settings: WorldSettings): { readonly found: Found; readonly hold: WireHold } | null {
    const gauge = view.gauge(settings);
    return gauge === null || !this.mouthOf(view, b) ? null : this.sliceAt(from, who, her, gauge, b, settings);
  }

  /** `mouth`: where hers is. */
  private sliceAt({ species, left, at: { at, out } }: Carrion, who: Living, her: Pick<AntPose, 'at' | 'height' | 'up' | 'forward'>, gauge: Gauge, mouth: Vec3, settings: WorldSettings): { readonly found: Found; readonly hold: WireHold } | null {
    const cut = pieceFor(who, species, left, settings);
    if (cut === null) return null;
    const load = pieceLoad(LIKE_ANY, cut.piece), place = newPlace(), grip = v3();
    // It comes out of the body: half of it is still in there.
    set(place.up, out.x, out.y, out.z);
    square(copy(place.forward, her.forward), place.up, her.up);
    place.wx = at.x;
    place.height = at.y;
    place.wz = at.z;
    const thick = nearestOn(load, inward(place, set(a, mouth.x - place.wx, mouth.y - place.height, mouth.z - place.wz), a), grip), station = stationFor(load, place, grip, her);
    return { found: { load, place, grip, thick, heavy: false }, hold: graspOf(load, station, place, her, gauge) };
  }

  /** Down it goes, from where it is in her jaws; on the ground just far enough ahead of them that it doesn't land on her. */
  private release({ load, place, way }: Carried): void {
    this.laying = BELONGS.has(load.look) ? load.name : null;
    if (way === 'lies') {
      this.link.drop();
      return;
    }
    const { body } = this.me, ahead = v3();
    let shift = 0;
    if (way === 'jaws' && body.mode === 'surface' && body.up.y > 0.7) {
      normalize(tangent(ahead, body.forward, { x: 0, y: 1, z: 0 }), body.forward);
      const mouth = this.mouthOf(this.me.view, b) ? dot(set(b, b.x - place.wx, b.y - place.height, b.z - place.wz), ahead) : 0;
      // As it will lie: laid flat, a stone she held upright comes nearer to her.
      const flat = copyPlace(place);
      turnOnto(flat, { x: 0, y: 1, z: 0 });
      let nearest = Infinity;
      for (let i = 0; i < load.points.length; i += 3) nearest = Math.min(nearest, dot(outward(flat, set(a, load.points[i], load.points[i + 1], load.points[i + 2]), a), ahead));
      shift = Math.max(0, mouth - nearest);
    }
    set(a, place.wx + ahead.x * shift, place.height, place.wz + ahead.z * shift);
    this.offTheWall(a);
    this.link.drop(spotOf(a.x, a.y, a.z, place.up, place.forward));
  }

  /**
   * With her head to the wall of a nest she would let go of it in the soil, and it would come to lie on top of the mound. So
   * there it is as high as her middle, and as much nearer to her as it has to be.
   */
  private offTheWall(at: Vec3): void {
    const { detail: { nest }, me: { body } } = this, { up } = body, over = bodyLength(body, this.link.settings.now) * 0.3;
    const x = body.at.wx + up.x * over, y = body.height + up.y * over, z = body.at.wz + up.z * over, clear = over * 0.5;
    if (nest === null || !nest.holds(x, y, z, this.detail.heightAt(world(x, z))) || nest.outside(at.x, at.y, at.z) < -clear) return;
    at.y = Math.max(at.y, y);
    for (let k = 0; k < 10 && nest.outside(at.x, at.y, at.z) > -clear; k += 1) set(at, at.x + (x - at.x) * 0.2, at.y + (y - at.y) * 0.2, at.z + (z - at.z) * 0.2);
  }

  /** The seed I let go of lies here now. In a store it is brought home; anywhere else in a nest she hears where it belongs. */
  private bringHome(name: string, at: WireSpot, { wx, height, wz }: Place): void {
    const { detail, link } = this, { nest } = detail;
    if (nest === null || !nest.holds(wx, height + OVER, wz, detail.heightAt(world(wx, wz)))) return;
    // Where she let go of it is all the host knows. Where it lies is what everybody sees.
    const letGo = readSpotOut(at).at, to = this.storeAt(letGo.x, height, letGo.z) === null ? null : this.storeAt(wx, height, wz);
    if (to !== null) link.ask({ ask: 'deliver', thing: name, to });
    else this.words = 'Lay it down in the food store';
  }

  /** The nest whose food store this is in, by name, or null. */
  private storeAt(wx: number, height: number, wz: number): string | null {
    const { nest } = this.detail, to = nest === null ? null : siteAt(nest.at), store = to === null ? null : placeOf(to.name, this.link.settings.now.nestDesign);
    if (nest === null || to === null || store === null || Math.hypot(wx - store.wx, wz - store.wz) >= store.within) return null;
    const room = roomOf(nest.plan, 'food');
    return Math.abs(height - nest.base - room.at.y) < room.high ? to.name : null;
  }

  /** The host has spoken. */
  private hear({ name, n, by = [], at, in: stored, piece }: ThingState, fresh: boolean): void {
    const { detail, link } = this, { me } = link;
    const load = !isPiece(name) ? detail.lying.load(name) : piece !== undefined ? pieceLoad(name, piece) : this.carried.get(name)?.load ?? detail.lying.lying.get(name)?.load ?? null;
    if (this.asked?.found.load.name === name && !by.some((h) => h.id === me)) this.asked = null;
    if (load === null) return;
    let c = this.carried.get(name);
    const was = this.whereIs(name), seen = c !== undefined && c.way !== 'lies' && c.drawn;
    for (const m of c?.members ?? []) {
      if (by.some((h) => h.id === m.id)) continue;
      this.holders.delete(m.id);
      this.released.set(m.id, 0);
      this.goBack(m);
    }
    this.found = null;
    if (by.length === 0) {
      const down = this.falling.get(name), mine = this.laying === name;
      this.carried.delete(name);
      this.falling.delete(name);
      if (mine) this.laying = null;
      if (at === undefined) {
        detail.goHome(name);
        return;
      }
      const rest = this.layDown(load, n, at, seen && fresh ? was : null);
      // Word that it is in the store comes while it is still on its way down.
      if (stored !== undefined && down !== undefined) this.falling.set(name, { ...down, rest });
      else if (mine && stored === undefined) this.bringHome(name, at, rest);
      return;
    }
    // Somebody else still has hold of it: it is she who will bring it home.
    if (this.laying === name && !by.some((h) => h.id === me)) this.laying = null;
    const joined = by.some((h) => !(c?.members ?? []).some((m) => m.id === h.id)), asked = this.asked;
    const members = by.map((h) => c?.members.find((m) => m.id === h.id) ?? this.join(load, h, h.id === me && asked !== null ? Math.min(asked.t, CARRY.aim) : fresh ? 0 : Infinity));
    if (by.some((h) => h.id === me)) this.asked = null;
    if (c === undefined) {
      const from = copyPlace(was ?? (isPiece(name) ? this.cutFrom(by[0].id, asked) : load.home));
      c = { load, way: 'lies', members, from, t: Infinity, wait: 0, at, n, lies: from, place: copyPlace(from), drawn: false };
      this.carried.set(name, c);
      this.turnTo(c, this.wayOf(c), true, fresh);
    } else {
      Object.assign(c, { members, at, n });
      this.turnTo(c, this.wayOf(c), joined, fresh);
    }
    for (const m of members) this.holders.set(m.id, c);
    if (fresh && members.some((m) => m.id === me)) this.tell(c, joined);
  }

  /** Where a piece comes from that nobody has seen before: off the animal where she asked for it, or right at the jaws of whoever has it. */
  private cutFrom(id: string, asked: Asked | null): Place {
    const place = newPlace(), view = id === this.link.me ? this.me.view : this.viewOf(id);
    if (id === this.link.me && asked?.cut === true) return asked.found.place;
    if (view !== null && this.mouthOf(view, b)) {
      place.wx = b.x;
      place.height = b.y;
      place.wz = b.z;
    }
    return place;
  }

  /** What she should know about those who have hold of it with her. */
  private tell(c: Carried, joined: boolean): void {
    const { length } = c.members, settings = this.link.settings.now;
    if (c.way === 'lies') {
      const more = Math.ceil((c.load.mg - strengthOf(c.members, settings)) / mostFor(this.me.body, settings));
      this.words = length === 1 ? `Too heavy alone: it takes ${length + more} ants` : `${length} of ${length + more} ants have it`;
    } else if (c.way === 'team' && joined) this.words = c.members[0].id === this.link.me ? `${length} ants carry it. You steer` : `${length} ants carry it`;
  }

  private wayOf({ members, load }: Pick<Carried, 'members' | 'load'>): Way {
    return strengthOf(members, this.link.settings.now) < load.mg ? 'lies' : members.length === 1 ? 'jaws' : 'team';
  }

  private join(load: Load, { id, ant, speciesId, grown, carry, hold: wire }: Holder, t: number): Member {
    const { hold, station } = readHoldOut(wire), grip = v3();
    // Her mouth is where the hold is measured from: the nearest of the thing to there is what she has.
    const thick = nearestOn(load, inward(hold, set(a, -hold.at.x, -hold.at.y, -hold.at.z), a), grip);
    this.leaving.delete(id);
    return { id, kind: ant, speciesId, growth: grown ?? 1, points: { carry }, hold, station, grip, thick, head: headAt(load, station), t, from: null, come: t === Infinity ? 1 : 0, stand: newStand(), up: v3() };
  }

  /** From now on it is carried this way. `joined`: jaws have yet to close on it. */
  private turnTo(c: Carried, way: Way, joined: boolean, fresh: boolean): void {
    const { detail } = this, { load } = c, { name } = load, was = this.whereIs(name), before = c.way, first = c.t === Infinity;
    if (way === 'lies') {
      const seen = !first && before !== 'lies' && c.drawn && fresh;
      c.way = way;
      if (c.at !== undefined) c.lies = this.layDown(load, c.n, c.at, seen ? was : null);
      else if (isPiece(name)) c.lies = copyPlace(was ?? c.from);
      else {
        if (before !== 'lies') detail.goHome(name);
        c.lies = load.home;
      }
      c.t = 0;
      return;
    }
    if (way === before && !first) return;
    // In somebody's jaws on the way down to it, it stays where it is until they have closed.
    c.from = copyPlace(was ?? (isPiece(name) ? c.from : load.home));
    const t = Math.min(...c.members.map((m) => m.t));
    c.t = t === Infinity ? Infinity : joined ? Math.min(t, CARRY.aim) : 0;
    c.wait = joined ? CARRY.aim : 0;
    c.way = way;
    this.falling.delete(name);
    detail.pickUp(name);
  }

  /** It was let go of here, and comes to rest. `was`: where it is drawn, if it is seen going down. */
  private layDown(load: Load, n: number, at: WireSpot, was: Place | null): Place {
    const spot = readSpotOut(at), start = newPlace();
    this.falling.delete(load.name);
    start.wx = spot.at.x;
    start.height = spot.at.y;
    start.wz = spot.at.z;
    copy(start.up, spot.up);
    copy(start.forward, spot.forward);
    const rest = this.detail.letGo(load, n, start, this.here);
    if (rest !== null && was !== null) {
      const drop = was.height - rest.height, fastest = fallSpeed(load, this.link.settings.now.airDensity);
      this.falling.set(load.name, { load, from: copyPlace(was), rest, place: copyPlace(was), fastest, lasts: drop < PUT_DOWN ? CARRY.lay : Math.max(CARRY.lay, fallTime(drop, fastest)), t: 0 });
    }
    return rest ?? start;
  }

  /** Where a thing is drawn just now. */
  private whereIs(name: string): Place | null {
    const c = this.carried.get(name);
    if (c !== undefined && c.way !== 'lies') return c.place;
    return this.falling.get(name)?.place ?? this.detail.lying.lying.get(name)?.at ?? null;
  }

  /** She is nobody's any more: from her station she goes back to where her own phone has her. */
  private goBack(m: Member): void {
    if (m.come > 0 && m.id !== this.link.me) this.leaving.set(m.id, { stand: copyStand(m.stand), left: m.come });
    this.led.delete(m.id);
  }

  /** What my ant has hold of, for others who might help, or null. */
  task(settings: WorldSettings): Task | null {
    const c = this.mine;
    if (c === undefined) return null;
    const members = c.members.flatMap((m) => {
      const gauge = this.viewOf(m.id)?.gauge(settings) ?? null;
      return gauge === null ? [] : [{ id: m.id, station: m.station, gauge }];
    });
    const place = c.way === 'jaws' ? this.asTeam(c, settings) : c.place;
    return place === null ? null : { load: c.load, place, over: c.members[0].station.over, mg: c.load.mg, strength: strengthOf(c.members, settings), members };
  }

  /** Does somebody of this id have hold of what my ant has hold of, or of anything? */
  holds(id: string): 'mine' | 'other' | null {
    const c = this.holders.get(id);
    return c === undefined ? null : c === this.mine ? 'mine' : 'other';
  }

  /** What somebody has in her jaws, or null. */
  loadOf(id: string): Load | null {
    return this.holders.get(id)?.load ?? null;
  }

  /** Where it would be if somebody joined whoever has it by herself. */
  private asTeam(c: Carried, settings: WorldSettings): Place | null {
    const [first] = c.members, her = this.standOf(first.id), gauge = this.viewOf(first.id)?.gauge(settings) ?? null;
    return her === null || gauge === null ? null : carriedBy(c.load, first.station, her, gauge, newPlace());
  }

  /** Where somebody is, as far as she goes by herself. */
  private standOf(id: string): Pick<AntPose, 'at' | 'height' | 'up' | 'forward' | 'mode'> | null {
    if (id === this.link.me) return this.me.body;
    const pose = this.others.find((o) => o.id === id)?.pose, back = this.leaving.get(id);
    if (pose === undefined || back === undefined) return pose ?? null;
    return poseFrom(mixStand(standFrom(pose), back.stand, smooth(back.left), newStand()), pose.mode);
  }

  /** When she has moved, and before anybody is drawn: where everything is that is carried between several, and where they stand for it. */
  step(dt: number, settings: WorldSettings, others: readonly RemoteAnt[], ground: SurfaceWorld): void {
    const { me } = this.link;
    this.others = others;
    this.led.clear();
    for (const [id, back] of this.leaving) if ((back.left -= dt / COME_ROUND) <= 0) this.leaving.delete(id);
    for (const c of this.carried.values()) {
      c.t += dt;
      for (const m of c.members) m.t += dt;
      // The world's ants may have been made bigger, and with that stronger.
      const way = this.wayOf(c);
      if (way !== c.way) this.turnTo(c, way, false, true);
      if (c.way === 'jaws') {
        for (const m of c.members) if (m.come > 0) this.settleHer(m);
        continue;
      }
      const [first] = c.members, { over } = first.station;
      let on: SurfaceWorld | null = ground;
      if (c.way === 'team') {
        const her = this.standOf(first.id), gauge = this.viewOf(first.id)?.gauge(settings) ?? null;
        c.drawn = her !== null && gauge !== null;
        if (her === null || gauge === null) continue;
        if (first.come > 0) this.settleHer(first);
        carriedBy(c.load, first.station, her, gauge, target);
        mix(c.from, target, smooth((c.t - c.wait) / CARRY.lift), c.place);
        if (her.mode !== 'surface') on = null;
      } else {
        const lies = this.falling.get(c.load.name)?.rest ?? this.detail.lying.lying.get(c.load.name)?.at ?? c.lies;
        copyInto(c.place, lies);
        copyInto(target, lies);
        c.drawn = true;
      }
      for (const m of c.members) {
        if (c.way === 'team' && m === first) continue;
        const reported = this.standOf(m.id), gauge = this.viewOf(m.id)?.gauge(settings) ?? null;
        if (reported === null || gauge === null) continue;
        standAt(c.load, m.station, target, over, gauge, on, there);
        if (m.from === null) {
          m.from = standFrom(reported);
          copy(m.up, m.from.up);
        }
        const k = 1 - Math.exp(-dt / UP_EASE);
        normalize(set(m.up, m.up.x + (there.up.x - m.up.x) * k, m.up.y + (there.up.y - m.up.y) * k, m.up.z + (there.up.z - m.up.z) * k), there.up);
        copy(there.up, m.up);
        square(there.forward, there.up, reported.forward);
        m.come = Math.min(1, m.come + dt / COME_ROUND);
        mixStand(m.from, there, smooth(m.come), m.stand);
        this.led.set(m.id, poseFrom(m.stand, 'surface'));
        if (m.id === me) this.takeAlong(m.stand, dt);
      }
    }
  }

  /** She steers, or has it to herself: nobody takes her along any more. */
  private settleHer(m: Member): void {
    this.goBack(m);
    m.come = 0;
    m.from = null;
  }

  /** My own ant goes where the thing goes. */
  private takeAlong(to: Stand, dt: number): void {
    const { body } = this.me;
    body.speed = dt > 0 ? Math.hypot(to.wx - body.at.wx, to.height - body.height, to.wz - body.at.wz) / dt : 0;
    body.at = world(to.wx, to.wz);
    body.height = to.height;
    copy(body.up, to.up);
    copy(body.forward, to.forward);
    body.mode = 'surface';
  }

  /** How she is to be drawn: where the thing takes her, or as she says herself. */
  poseOf(ant: RemoteAnt): AntPose {
    const led = this.led.get(ant.id);
    if (led !== undefined) return led;
    return this.leaving.has(ant.id) ? { ...ant.pose, ...this.standOf(ant.id), led: true } : ant.pose;
  }

  /** Where the thing takes somebody just now, or null when she goes by herself. */
  takenTo(id: string): AntPose | null {
    return this.led.get(id) ?? null;
  }

  /** Where somebody lets go of what she has: here, or `undefined` for where it lies. */
  dropSpot(id: string): WireSpot | undefined {
    const c = this.holders.get(id);
    return c === undefined || c.way === 'lies' ? undefined : spotOf(c.place.wx, c.place.height, c.place.wz, c.place.up, c.place.forward);
  }

  /** Is my own ant taken along just now? */
  get taken(): boolean {
    return this.led.has(this.link.me);
  }

  /** Before anyone is posed: what her jaws, or somebody else's, are busy with. */
  workOf(id: string, settings: WorldSettings, view: AntView): JawWork | null {
    const c = this.holders.get(id), m = c?.members.find((o) => o.id === id), open = AGAPE * bodyLength(view, settings);
    if (c !== undefined && m !== undefined) {
      const gape = m.t < CARRY.aim ? Math.max(open, m.thick) : m.thick;
      if (c.way !== 'jaws') return { reach: this.aimAt(id, c.place, m.station.grip), gape, yaw: 0, roll: m.head.roll };
      const { yaw, roll } = m.hold;
      return c.t < c.wait ? { reach: this.aimAt(id, c.from, m.grip), gape, yaw, roll } : { reach: null, gape, yaw, roll };
    }
    if (id === this.link.me && this.asked !== null) {
      const { found: { place, grip, thick }, roll } = this.asked;
      return { reach: this.aimAt(id, place, grip), gape: Math.max(open, thick), yaw: 0, roll };
    }
    return this.released.has(id) ? { reach: null, gape: open, yaw: 0, roll: 0 } : null;
  }

  /** The spot she takes a thing at, where it is drawn. */
  private aimAt(id: string, place: Place, grip: Vec3): THREE.Vector3 {
    let to = this.aims.get(id);
    if (to === undefined) this.aims.set(id, (to = new THREE.Vector3()));
    outward(place, grip, a);
    const l = toLocal(world(place.wx + a.x, place.wz + a.z));
    return to.set(l.lx, place.height + a.y, l.lz);
  }

  /** Where an ant's mouth is, on the island. Leaves which way it points in X, Y, Z. */
  private mouthOf(view: AntView, out: Vec3): boolean {
    if (!view.mouth(matrix)) return false;
    matrix.extractBasis(X, Y, Z);
    at3.setFromMatrixPosition(matrix);
    const w = toWorld(local(at3.x, at3.z));
    set(out, w.wx, at3.y, w.wz);
    return true;
  }

  /** After everybody is posed. */
  update(dt: number, settings: WorldSettings, seesOwn: boolean): void {
    const { body } = this.me, { movers, link } = this;
    this.here = body.at;
    movers.length = 0;
    for (const [id, t] of this.released) {
      if (t + dt > RELEASED) this.released.delete(id);
      else this.released.set(id, t + dt);
    }
    if (this.asked !== null && (this.asked.t += dt) > ANSWER_WITHIN) this.asked = null;
    for (const c of this.carried.values()) {
      if (c.way === 'jaws') {
        const [{ id, hold }] = c.members, view = this.viewOf(id);
        c.drawn = view !== null && this.carryAlong(c, hold, view);
        // From behind her own eyes what she holds up would fill the picture.
        if (c.drawn && (id !== link.me || seesOwn)) movers.push(c);
      } else if (c.way === 'team' && c.drawn) movers.push(c);
    }
    for (const [name, f] of this.falling) {
      f.t += dt;
      if (f.t >= f.lasts) {
        this.falling.delete(name);
        continue;
      }
      const k = smooth(f.t / Math.min(f.lasts, CARRY.lay)), drop = f.from.height - f.rest.height;
      mix(f.from, f.rest, k, f.place);
      if (drop >= PUT_DOWN) f.place.height = Math.max(f.rest.height, f.from.height - fallen(f.t, f.fastest));
      movers.push(f);
    }
    this.looked += dt;
    if (this.mine !== undefined || this.asked !== null || this.resting) this.found = null;
    else if (this.looked >= LOOK_EVERY) this.search(settings);
    const { found } = this, takes = found !== null && this.canTake(found);
    this.since = takes ? 0 : this.mine !== undefined ? Infinity : this.since + dt;
    this.steady += dt;
    const mark = takes && !this.cuts && this.steady >= STEADY ? found : null;
    this.marked = mark?.load.name ?? null;
    if (takes && found !== null) this.lately = mark?.load.name ?? found.load.name;
    if (mark === null) this.lit = null;
    else {
      const { load, place, grip, thick } = mark, whole = load.form === BALL;
      outward(place, whole ? set(a, 0, 0, 0) : grip, a);
      this.lit = { load, place, at: v3(place.wx + a.x, place.height + a.y, place.wz + a.z), round: whole ? load.size : thick / 2, wanted: this.wantsSeed && load.look === LOOK.seed && !this.isStored(load.name) };
    }
    this.detail.showMoved(body.at, body.height, movers);
  }

  /** Where a thing is that one of them has to herself: on its way up, or in her jaws. */
  private carryAlong(c: Carried, hold: Hold, view: AntView): boolean {
    if (!this.mouthOf(view, b)) return false;
    const { at, up, forward } = hold, held = kept;
    held.wx = b.x + X.x * at.x + Y.x * at.y + Z.x * at.z;
    held.height = b.y + X.y * at.x + Y.y * at.y + Z.y * at.z;
    held.wz = b.z + X.z * at.x + Y.z * at.y + Z.z * at.z;
    set(held.up, X.x * up.x + Y.x * up.y + Z.x * up.z, X.y * up.x + Y.y * up.y + Z.y * up.z, X.z * up.x + Y.z * up.y + Z.z * up.z);
    set(held.forward, X.x * forward.x + Y.x * forward.y + Z.x * forward.z, X.y * forward.x + Y.y * forward.y + Z.y * forward.z, X.z * forward.x + Y.z * forward.y + Z.z * forward.z);
    mix(c.from, held, smooth((c.t - c.wait) / CARRY.lift), c.place);
    return true;
  }

  /** `marked`: that one before all others, by name. `picky`: no crumbs of soil, for there is something better close by. */
  private search(settings: WorldSettings, marked: string | null = null, picky = cockpit.sees.near !== null): void {
    const { body, view } = this.me, { sees: { line, on } } = cockpit;
    const was = this.found?.load.name;
    this.looked = 0;
    this.found = body.mode !== 'water' && body.speed < TOO_FAST && this.mouthOf(view, b) ? findReach(this.detail.lying, body, b, bodyLength(body, settings), mostFor(body, settings), this.shareable(settings), this.together(settings), {
      look: this.carrion !== null ? LOOK.meat : this.wantsSeed ? LOOK.seed : null, name: marked, last: (name) => this.isStored(name), line, on: on?.name ?? null, better: picky && !(on?.sort === 'spot' && Math.hypot(on.at.x - b.x, on.at.y - b.y, on.at.z - b.z) < AT_HER_FEET),
    }) : null;
    if (this.found?.load.name !== was) this.steady = 0;
  }

  /** What others are carrying near her, where it would be with her. */
  private shareable(settings: WorldSettings): { load: Load; place: Place }[] {
    const out: { load: Load; place: Place }[] = [];
    for (const c of this.carried.values()) {
      // What a nestmate has she takes home by herself: whoever took hold of it would only be dragged along.
      if (c.way === 'lies' || !c.drawn || c.members.length >= MOST_HANDS || isMate(c.members[0].id)) continue;
      const place = c.way === 'jaws' ? this.asTeam(c, settings) : c.place;
      if (place !== null) out.push({ load: c.load, place });
    }
    return out;
  }

  dispose(): void {
    this.off();
  }
}

const target = newPlace(), there = newStand();

const standFrom = (p: Pick<AntPose, 'at' | 'height' | 'up' | 'forward'>): Stand => ({ wx: p.at.wx, height: p.height, wz: p.at.wz, up: { ...p.up }, forward: { ...p.forward } });
const copyStand = (s: Stand): Stand => ({ ...s, up: { ...s.up }, forward: { ...s.forward } });

const poseFrom = (s: Stand, mode: AntPose['mode']): AntPose =>
  ({ at: world(s.wx, s.wz), height: s.height, up: { ...s.up }, forward: { ...s.forward }, mode, speed: 0, led: true });

/** Part of the way from where she stood to where she is to stand. */
function mixStand(from: Stand, to: Stand, k: number, out: Stand): Stand {
  out.wx = from.wx + (to.wx - from.wx) * k;
  out.height = from.height + (to.height - from.height) * k;
  out.wz = from.wz + (to.wz - from.wz) * k;
  const lean = (x: Vec3, y: Vec3, o: Vec3): Vec3 => normalize(set(o, x.x + (y.x - x.x) * k, x.y + (y.y - x.y) * k, x.z + (y.z - x.z) * k), y);
  lean(from.up, to.up, out.up);
  square(lean(from.forward, to.forward, out.forward), out.up, to.forward);
  return out;
}

function copyInto(out: Place, p: Place): void {
  out.wx = p.wx;
  out.height = p.height;
  out.wz = p.wz;
  copy(out.up, p.up);
  copy(out.forward, p.forward);
}

const kept = newPlace();

const copyPlace = (p: Place): Place => ({ wx: p.wx, height: p.height, wz: p.wz, up: { ...p.up }, forward: { ...p.forward } });

/** Part of the way from one place to another. `out` may be neither. */
function mix(from: Place, to: Place, k: number, out: Place): void {
  out.wx = from.wx + (to.wx - from.wx) * k;
  out.height = from.height + (to.height - from.height) * k;
  out.wz = from.wz + (to.wz - from.wz) * k;
  if (k <= 0 || k >= 1) {
    copy(out.up, k <= 0 ? from.up : to.up);
    copy(out.forward, k <= 0 ? from.forward : to.forward);
    return;
  }
  quaternionOf(from, q0).slerp(quaternionOf(to, q1), k);
  at3.set(0, 1, 0).applyQuaternion(q0);
  set(out.up, at3.x, at3.y, at3.z);
  at3.set(0, 0, 1).applyQuaternion(q0);
  set(out.forward, at3.x, at3.y, at3.z);
}
