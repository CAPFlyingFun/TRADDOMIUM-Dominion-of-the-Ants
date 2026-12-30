/**
 * THE LIGHT ROUND WHAT SHE COULD USE, and the words beside it (Joshua, 2026-12-28): a shining rim round a thing that lies about (`ground/MovedView.ts`), and a soft ring (`guide/AimRing.ts`).
 *
 *   WHAT A BUTTON IS FOR just now is lit, for that is what she gets: a thing with its rim and a ring, a mouthful with a ring. With a button for each it is the rim of the one and the ring of the other. It is bright, and
 *   brightest with the crosshair on it.
 *   WITH NOTHING IN REACH it is the one thing near her that is most worth it (`Seen.near`): the same, but faint, and somewhat more with the crosshair on it.
 *   NEVER ANYTHING ELSE, and nothing that is hidden from the eye (`Sight.ts`). A crumb of soil in her reach has only its rim.
 *
 * What her quest asks for shines gold, with a slow pulse. Everything else has the colour she chose.
 *
 * THE WORDS stand over it, or under it high up in the picture. With the crosshair on it the crosshair says them itself.
 */
import * as THREE from 'three';
import { world, type WorldPoint } from '../../engine/world/coords';
import { toLocal } from '../../engine/world/origin';
import type { Offer } from '../forage/offers';
import type { GroundDetail } from '../ground/GroundDetail';
import { wordOf, type Load, type Place } from '../ground/load';
import type { Mover } from '../ground/MovedView';
import { LOOK } from '../ground/things';
import { AimRing } from '../guide/AimRing';
import { antsFor } from '../carry/weight';
import type { MySettings } from '../mine';
import { set, v3, type Vec3 } from '../vec';
import { isPlenty } from './around';
import { PALE_GOLD } from './style';
import type { Seen, Target } from './contract';
import { heavyWords, tagWords } from './words';

/** What her jaws would close on. */
export interface Grabs {
  readonly load: Load;
  readonly place: Place;
  /** The middle of it, or, of a long or a flat one, where they would: x = wx, y = height, z = wz. And how far round that it goes, cm. */
  readonly at: Vec3;
  readonly round: number;
  /** Her quest asks for it. */
  readonly wanted: boolean;
}

/** What her mouth is at. */
export interface Tastes {
  readonly offer: Offer;
  readonly title: string;
  /** Where on it. */
  readonly touch: Vec3;
}

export interface HighlightFrame {
  readonly camera: THREE.PerspectiveCamera;
  readonly her: { readonly at: WorldPoint; readonly height: number };
  /** How long she is, cm, and how much she can lift by herself, mg. */
  readonly length: number;
  readonly most?: number;
  readonly sees: Seen;
  /** Each only while a button is for it. */
  readonly grabs: Grabs | null;
  readonly tastes: Tastes | null;
  /** Her quest asks for seeds. */
  readonly wantsSeed: boolean;
  readonly mine: MySettings;
}

/** Something to be said on the screen. `x`, `y`: where, 0..1 from its left and from its top. */
export interface Tag {
  readonly x: number;
  readonly y: number;
  /** It hangs from there, and doesn't stand on it. */
  readonly hangs: boolean;
  readonly words: string;
  /** The part of them that says it is too heavy for her alone. Left out, or '': none of it does. */
  readonly heavy?: string;
  /** She can have it now. */
  readonly strong: boolean;
}

/** How strong it is: all over a thing and at its edge, and a ring. Near her, near her with the crosshair on it, in reach, and in reach with the crosshair on it. */
const LEVELS = [{ over: 0.03, edge: 0.5, ring: 0.42 }, { over: 0.06, edge: 0.74, ring: 0.66 }, { over: 0.09, edge: 0.88, ring: 0.8 }, { over: 0.17, edge: 1, ring: 1 }] as const;
type Level = 0 | 1 | 2 | 3;
/** What the quest asks for: its colour, how long a pulse takes, s, and how much more there is of it at the height of one. */
const WANTED = new THREE.Color(0xffc247), PULSE = 1.25, BEATS = 0.26;
/** Seconds in which a light comes and goes over into a stronger one, and in which a ring moves along with where it is to be. */
const COMES = 0.07, MOVES = 0.05;
/**
 * How big a ring is, against what it goes round: that, and so much of her length, cm. On something bigger than she is it only shows the spot, and is so much of her length. Never smaller than so much of the way to it from
 * the eye, nor bigger: right before her eyes a seed fills half the picture. There the ring is fainter by as much as it is too small, and the rim has to do.
 */
const RING = { round: 1.18, her: 0.05, spot: 0.22, near: 1.3, most: 1.6, least: 0.034, widest: 0.25 };
/**
 * The words begin so much farther out than the ring. In the uppermost part of the picture they hang under it, for there is the compass, and they are never lower than so far down, for there are the slots. Of what is outside the
 * picture, or as near to its edge as this, nothing is said, but for what she has in reach. Shares of the screen's height and width.
 */
const OUT = 1.12, UP_THERE = 0.24, LOW = 0.665, EDGE = 0.03, ASIDE = 0.1;

const NOTHING: Seen['near'] = null;
const at = new THREE.Vector3(), middle = new THREE.Vector3(), up = new THREE.Vector3(), capital = (w: string): string => w.charAt(0).toUpperCase() + w.slice(1);

/** What the ring goes round and the words are about. */
interface About {
  readonly name: string;
  readonly title: string;
  readonly mg?: number;
  readonly needs?: number;
  /** Where the ring is to be and how big, and how far round that the thing itself goes, cm. */
  readonly at: Vec3;
  readonly out: number;
  readonly round: number;
  /** She can have it now. */
  readonly has: boolean;
}

/** One of the two lights: how strong it is just now, and for what. */
class Light {
  name = '';
  over = 0;
  edge = 0;
  ring = 0;

  /** Toward so strong, from nothing if it is for another one now. */
  to(name: string, level: Level, k: number): void {
    if (name !== this.name) {
      this.name = name;
      this.over = this.edge = this.ring = 0;
    }
    const { over, edge, ring } = LEVELS[level];
    this.over += (over - this.over) * k;
    this.edge += (edge - this.edge) * k;
    this.ring += (ring - this.ring) * k;
  }
}

export class Highlight {
  private readonly ring = new AimRing(PALE_GOLD);
  /** Round a thing that lies there it lies on the ground as well. */
  private readonly under = new AimRing(PALE_GOLD, true);
  private readonly rim = new Light();
  private readonly round = new Light();
  /** Where the ring is, x = wx, y = height, z = wz, and how big. */
  private readonly spot = v3();
  private wide = 0;
  private readonly color = new THREE.Color();
  private last = 0;

  constructor(private readonly detail: Pick<GroundDetail, 'lightUp'> & Partial<Pick<GroundDetail, 'heightAt'>>, scene: THREE.Object3D) {
    scene.add(this.ring.mesh, this.under.mesh);
  }

  /** Before the picture is taken, when the camera is in its place. Returns what there is to say on the screen. */
  look(f: HighlightFrame): Tag | null {
    const { sees, mine, camera } = f, now = performance.now() / 1000, dt = Math.min(0.1, now - this.last), k = 1 - Math.exp(-dt / COMES), beat = 0.5 + 0.5 * Math.sin((now / PULSE) * 2 * Math.PI);
    this.last = now;
    const lit = mine.glow !== 'off', grabs = lit ? f.grabs : null, tastes = lit ? f.tastes : null, near = mine.glow === 'near' && grabs === null && tastes === null ? sees.near : NOTHING, on = sees.on?.name ?? '';
    const lifts: Mover | null = grabs ?? near?.thing ?? null, more = mine.glowStrength / 100, { rim, round, ring, detail } = this;
    this.color.set(mine.glowColor);
    // A thing has its rim.
    let gold = false;
    if (lifts === null) {
      rim.name = '';
      detail.lightUp(null, { color: this.color, over: 0, edge: 0 });
    } else {
      const { name, look } = lifts.load;
      gold = grabs?.wanted ?? (f.wantsSeed && look === LOOK.seed && near?.food === '');
      rim.to(name, levelOf(grabs !== null, name === on), k);
      detail.lightUp(lifts, { color: gold ? WANTED : this.color, over: Math.min(1, (rim.over + (gold ? BEATS * beat * rim.edge : 0)) * more), edge: Math.min(1, rim.edge * more) });
    }
    // And one thing has the ring.
    const about = this.aboutOf(f, tastes, grabs, near);
    if (about === null) {
      round.name = '';
      ring.look(null, 0, camera);
      this.under.look(null, 0, camera);
      return null;
    }
    const { name, at: to, out } = about, moves = name === round.name ? 1 - Math.exp(-dt / MOVES) : 1, { spot } = this, widest = farFrom(camera, to) * RING.widest;
    set(spot, spot.x + (to.x - spot.x) * moves, spot.y + (to.y - spot.y) * moves, spot.z + (to.z - spot.z) * moves);
    this.wide += (Math.min(out, widest) - this.wide) * moves;
    round.to(name, levelOf(about.has, name === on), k);
    const flat = lifts !== null && lifts.load.name === name ? this.groundUnder(spot, lifts) : null, shows = flat === null ? ring : this.under, strong = Math.min(1, round.ring * more) * Math.min(1, widest / out) ** 2;
    (flat === null ? this.under : ring).look(null, 0, camera);
    shows.color = gold && tastes === null ? WANTED : this.color;
    shows.look(flat?.at ?? spot, this.wide, camera, strong, flat?.up);
    return name === on && mine.crosshair !== 'off' ? null : this.say(f, about);
  }

  /** The ground it lies on, or null: it lies on something else, or in a nest, or is on its way. */
  private groundUnder({ x, y, z }: Vec3, { load }: Mover): { readonly at: Vec3; readonly up: Vec3 } | null {
    const { heightAt } = this.detail;
    if (heightAt === undefined) return null;
    const h = (dx: number, dz: number): number => this.detail.heightAt?.(world(x + dx, z + dz)) ?? 0, here = h(0, 0), d = Math.max(0.2, load.size * 0.5);
    if (Math.abs(y - here) > load.size + 0.4) return null;
    const sx = (h(d, 0) - h(-d, 0)) / (2 * d), sz = (h(0, d) - h(0, -d)) / (2 * d), k = 1 / Math.hypot(sx, 1, sz);
    return { at: v3(x, here, z), up: v3(-sx * k, k, -sz * k) };
  }

  /** What the ring and the words are for. A mouthful comes before something to pick up: that is what the big button does then (`controls/interact.ts`). */
  private aboutOf({ camera, length, most = Infinity }: HighlightFrame, tastes: Tastes | null, grabs: Grabs | null, near: Target | null): About | null {
    if (tastes !== null) {
      // Round the whole of a drop. On something bigger, and on an animal, it only shows the spot.
      const { offer, title, touch } = tastes, whole = !offer.flat && offer.round < length && offer.along === undefined;
      return { name: offer.name, title, at: whole ? offer.at : touch, round: offer.round, out: whole ? offer.round * RING.round + length * RING.her : length * RING.spot, has: true };
    }
    const outOf = (at: Vec3, round: number): number => Math.max(farFrom(camera, at) * RING.least, Math.min(RING.most * length, round * RING.near));
    // Of a crumb of soil there is nothing to say.
    if (grabs !== null) return isPlenty(grabs.load.look) ? null : { name: grabs.load.name, title: capital(wordOf(grabs.load)), at: grabs.at, round: grabs.round, out: outOf(grabs.at, grabs.round), mg: grabs.load.mg, needs: antsFor(grabs.load.mg, most), has: true };
    return near === null ? null : { ...near, out: outOf(near.at, near.round), has: false };
  }

  private say({ camera, her, mine }: HighlightFrame, about: About): Tag | null {
    const { x, y, z } = this.spot, words = tagWords(about, Math.hypot(x - her.at.wx, y - her.height, z - her.at.wz) - about.round, mine);
    if (words === '') return null;
    const { lx, lz } = toLocal(world(x, z));
    middle.set(lx, y, lz);
    up.set(0, this.wide * OUT, 0).applyQuaternion(camera.quaternion);
    at.copy(middle).add(up).project(camera);
    const hangs = (1 - at.y) / 2 < UP_THERE;
    if (hangs) at.copy(middle).sub(up).project(camera);
    const left = (at.x + 1) / 2, top = (1 - at.y) / 2, isIn = left > EDGE && left < 1 - EDGE && top > EDGE && top < 1 - EDGE;
    return at.z > 1 || !(isIn || about.has) ? null : { x: Math.min(1 - ASIDE, Math.max(ASIDE, left)), y: Math.min(LOW, Math.max(EDGE, top)), hangs, words, heavy: heavyWords(about, mine), strong: about.has };
  }

  dispose(): void {
    this.ring.dispose();
    this.under.dispose();
  }
}

function farFrom({ position }: THREE.Camera, { x, y, z }: Vec3): number {
  const { lx, lz } = toLocal(world(x, z));
  return Math.hypot(lx - position.x, y - position.y, lz - position.z);
}

const levelOf = (reach: boolean, on: boolean): Level => (reach ? (on ? 3 : 2) : on ? 1 : 0);
