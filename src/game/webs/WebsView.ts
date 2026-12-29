/**
 * ALL WEBS NEAR HER, DRAWN AS THEY ARE JUST NOW (`Snares.ts` says that, `WebView.ts` draws one): what is torn swings down, whoever is in one draws its threads after her, and what shakes it runs through it as a wave. And the silk round whoever
 * is wrapped in it, alive or hung away for later (`BundlesView.ts`).
 *
 * WHOEVER IS IN ONE GOES ALONG WITH IT (`sways`). For all rules a web is as it was made; in the picture the wind, every jolt and every pull have it somewhere else, and with it its spider, whoever hangs in it, and what is put by.
 *
 * IT ONLY LOOKS. It asks each `Snare` once a frame, after everybody has moved, and changes nothing in it. Where somebody is in a web and what holds her is said there; how the rest of the web gives to that is worked out here for the eye alone
 * (`Yielding.ts`), a few rounds in every frame and only while somebody is in it.
 *
 * WHAT IT COSTS: one draw for each web that is near enough to be seen, and none for the others; and one more for all silk round anybody. One web is made in a frame at the most, and let go of when she is well away.
 */
import * as THREE from 'three';
import { local } from '../../engine/world/coords';
import { toWorld } from '../../engine/world/origin';
import { stableHash } from '../../engine/world/random';
import { normalize, set, tangent, v3, type Vec3 } from '../vec';
import { longOf, type Lies } from './bodies';
import { BundlesView, type Bundle } from './BundlesView';
import { knotAt, sortOf, threadsIn, type Web } from './contract';
import { Net } from './net';
import type { Hung } from './Snares';
import type { Held, Snare, Touch } from './snare';
import { touching } from './touching';
import { SPARES, WebView, type WebFrame } from './WebView';
import { Yielding, type Hold } from './Yielding';

/** A thread that isn't part of a web, from there to there, x = wx, y = height, z = wz: the one its spider lets herself down on, or one she winds round somebody. */
export interface Line {
  /** The seat of its spider. */
  readonly web: string;
  readonly from: Vec3;
  readonly to: Vec3;
  /** Whom it goes to, by name: then it ends at the middle of her, wherever she is drawn. */
  readonly who?: string;
}

export interface WebsViewOptions {
  readonly near: () => readonly Hung[];
  readonly of: (name: string) => Snare | null;
  readonly lines?: () => Iterable<Line>;
  /** How somebody with silk round her lies there, as she is drawn, or null: that isn't known, and then she lies as she hangs. */
  readonly lies?: (who: string) => Lies | null;
}
export interface WebsFrame extends WebFrame {
  /** How wet it is, 0..1. */
  readonly dew: number;
}

/** A web is drawn from so far off on, times how wide it is, and let go of from there on. */
const SEEN = 15, GONE = 18;
/** Rounds in a frame to come to where its threads hold one another again. */
const ROUNDS = 10;
/** One that is hung while she looks on is there after so long, s. */
const COMES = 0.7;
/** cm. Who has moved less than that hasn't moved. And so much of how far round she reaches is it from the middle of her to where a thread holds on to her. */
const STILL = 0.004, SKIN = 0.32;
/** A thread to the ground tears there. */
const LOW = 0.96;
/** cm: threads so near by have a say in how far somebody goes along with a web, the nearest the most. */
const ROUND = 1.5;
/** So many windings cover all but a third of whoever still pulls at them. What is put by has so many round it, and without any of them it is covered so far all the same. New silk is there after so long, s. */
const WINDS = 4, PUT_BY = 6, COVERED = 0.62, WRAPS = 0.12;
/** What is put by hangs under a thread that is no farther off than this, cm, by two threads that hold it so far from its middle, of its length, both ways and up. It lies along that thread, or askew by as much as this, rad. */
const HANGS = 1.7, BY = [0.3, 0.14] as const, ASKEW = 0.6;
const LOT = 0x5_a141, WHOLE = (): boolean => false;

interface Holding extends Hold {
  readonly at: Vec3;
  loose: boolean;
  worn: number;
  seen: boolean;
}
/** Somebody with silk round her: how much of that is drawn by now, 0..1, a number of her own, and the thread she hangs under if she is put by. */
interface Silk {
  much: number;
  readonly lot: number;
  under: { readonly thread: number; readonly along: number } | null;
  looked: number;
  seen: boolean;
}
interface Shown {
  readonly web: Web;
  readonly view: WebView;
  readonly gives: Yielding;
  /** Which `Snare` it is drawn by, and what of that has been drawn. */
  snare: Snare | null;
  changes: number;
  readonly torn: Set<number>;
  readonly holds: Map<number, Holding>;
  readonly silks: Map<string, Silk>;
  spares: number;
}

const p = v3(), q = v3(), touches: Touch[] = [];

export class WebsView {
  readonly group = new THREE.Group();
  private readonly shown = new Map<Web, Shown>();
  private readonly bundles = new BundlesView();
  private readonly wrapped: Bundle[] = [];
  /** Shown to the chip once, and as long as it is there its shader is. */
  private tried: WebView | null = null;

  constructor(private readonly options: WebsViewOptions) {
    this.group.name = 'webs';
    this.group.add(this.bundles.mesh);
  }

  /** After everybody has moved, before the picture. */
  update(frame: WebsFrame): void {
    const { shown, group, wrapped, options: { near, of, lines } } = this, { eye, dt, dew } = frame, here = near();
    let made = false;
    this.tried?.mesh.removeFromParent();
    for (const { name, web } of here) {
      const far = Math.hypot(eye.x - web.at.x, eye.y - web.at.y, eye.z - web.at.z) / web.across, s = shown.get(web);
      if (s !== undefined) {
        if (far > GONE) this.drops(web, s);
        continue;
      }
      if (made || far > SEEN) continue;
      made = true;
      const view = new WebView(web), snare = of(name);
      // One she comes to has been there all along. One that has only just been hung, before her eyes, comes by and by.
      view.shown = far > 0.8 * SEEN ? 1 : 0;
      group.add(view.mesh);
      shown.set(web, { web, view, gives: new Yielding(web), snare, changes: -1, torn: new Set(), holds: new Map(), silks: new Map(), spares: 0 });
    }
    for (const [web, s] of shown) if (!here.some((h) => h.web === web)) this.drops(web, s);
    wrapped.length = 0;
    for (const { name, web } of here) {
      const s = shown.get(web), snare = of(name);
      if (s === undefined) continue;
      this.follows(s, snare);
      s.view.dew = dew;
      s.view.shown = Math.min(1, s.view.shown + dt / COMES);
      s.spares = 0;
      s.view.update(frame);
      // From here on it is known how far the web has moved.
      if (snare !== null) this.wraps(s, snare, dt);
    }
    if (lines !== undefined) for (const { web: name, from, to, who } of lines()) {
      const web = here.find((h) => h.name === name)?.web, s = web === undefined ? undefined : shown.get(web), her = who === undefined ? null : this.options.lies?.(who) ?? null;
      if (s !== undefined) this.spins(s, add(from, this.sways(s.web, from, p)), her?.at ?? add(to, this.sways(s.web, to, p, who === undefined)));
    }
    for (const { view, spares } of shown.values()) for (let i = spares; i < SPARES; i += 1) view.spare(i, null);
    this.bundles.draw(wrapped, frame);
  }

  /** How far a web has moved at that place, x = wx, y = height, z = wz, from where it was made, cm: so far whoever is on it there goes along with it. `given` false: without what it gives, for whoever it gives to. For the eye alone. */
  readonly sways = (web: Web, at: Vec3, out: Vec3, given = true): Vec3 => {
    const s = this.shown.get(web);
    set(out, 0, 0, 0);
    if (s === undefined || !s.view.mesh.visible) return out;
    let all = 0, x = 0, y = 0, z = 0, nearest = ROUND;
    for (const t of touching(web, s.snare?.isTorn ?? WHOLE, { at, round: ROUND }, touches)) {
      nearest = Math.min(nearest, t.near);
      const much = (1 - t.near / ROUND) ** 2, by = s.view.moved(t, given, q);
      all += much;
      x += by.x * much;
      y += by.y * much;
      z += by.z * much;
    }
    // Whoever lets herself down from it is off it by and by.
    const k = all > 1e-6 ? Math.min(1, 2 * (1 - nearest / ROUND)) / all : 0;
    return set(out, x * k, y * k, z * k);
  };

  /** One thread that isn't part of the web, as it is drawn: from there to there. */
  private spins(s: Shown, from: Vec3, to: Vec3): void {
    if (s.spares >= SPARES) return;
    const { x, y, z } = s.web.at;
    s.view.spare(s.spares++, v3(from.x - x, from.y - y, from.z - z), v3(to.x - x, to.y - y, to.z - z));
  }

  // ---- Silk round somebody ---------------------------------------------------------------------

  private wraps(s: Shown, snare: Snare, dt: number): void {
    const { silks, web } = s;
    for (const one of silks.values()) one.seen = false;
    for (const held of snare.held) {
      const { who, wound, isStill } = held, covers = isStill ? COVERED + (1 - COVERED) * Math.min(1, wound / PUT_BY) : 1 - Math.exp(-wound / WINDS);
      if (wound <= 0) continue;
      let one = silks.get(who);
      // What hung there when she came is there at once.
      if (one === undefined) silks.set(who, one = { much: isStill ? covers : 0, lot: stableHash(web.seed, silks.size + s.changes, LOT), under: null, looked: -1, seen: true });
      one.seen = true;
      one.much += (covers - one.much) * (1 - Math.exp(-dt / WRAPS));
      const lies = isStill ? this.hangs(s, snare, held, one) : this.options.lies?.(who) ?? this.dangles(snare, held);
      if (lies !== null) this.wrapped.push({ ...lies, lot: one.lot, much: one.much, isShut: isStill });
    }
    for (const [who, { seen }] of silks) if (!seen) silks.delete(who);
  }

  /** Somebody of whom nothing else is known. */
  private dangles(snare: Snare, { who, body }: Held): Lies | null {
    const at = snare.placed(who);
    return at === null ? null : { at, up: v3(0, 1, 0), ahead: v3(0, 0, 1), long: longOf(body) };
  }

  /** What is put by hangs under a thread, along it more or less, by two of its own. */
  private hangs(s: Shown, snare: Snare, { who, body }: Held, one: Silk): Lies | null {
    const { web, view } = s, at = snare.placed(who), long = longOf(body);
    if (at === null) return null;
    if (one.looked !== snare.changes) {
      one.looked = snare.changes;
      if (one.under === null || snare.isTorn(one.under.thread)) one.under = overIt(web, snare.isTorn, at);
    }
    if (one.under === null) return { at, up: v3(0, 1, 0), ahead: normalize(v3(Math.sin(7 * one.lot), 0, Math.cos(7 * one.lot))), long };
    const { thread, along } = one.under, a = knotAt(web, web.from[thread]), b = knotAt(web, web.to[thread]), far = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1, turn = ASKEW * (2 * one.lot - 1), leans = ASKEW * (2 * ((one.lot * 7.3) % 1) - 1);
    // Along the thread, turned a little aside, and one end lower.
    const flat = normalize(v3(b.x - a.x, 0.4 * (b.y - a.y), b.z - a.z), v3(1, 0, 0)), c = Math.cos(turn), n = Math.sin(turn), ahead = normalize(v3(flat.x * c + flat.z * n, flat.y + leans, flat.z * c - flat.x * n)), up = normalize(tangent(v3(), v3(0, 1, 0), ahead), v3(1, 0, 0));
    const here = add(at, this.sways(web, at, p)), [aside, over] = BY;
    for (const side of [-1, 1]) {
      const t = Math.min(0.98, Math.max(0.02, along + (side * aside * long) / far)), by = view.moved({ thread, along: t }, true, p), k = side * aside * long * Math.sign(ahead.x * (b.x - a.x) + ahead.y * (b.y - a.y) + ahead.z * (b.z - a.z) || 1);
      this.spins(s, v3(a.x + (b.x - a.x) * t + by.x, a.y + (b.y - a.y) * t + by.y, a.z + (b.z - a.z) * t + by.z), v3(here.x + ahead.x * k + up.x * over * long, here.y + ahead.y * k + up.y * over * long, here.z + ahead.z * k + up.z * over * long));
    }
    return { at: here, up, ahead, long };
  }

  private follows(s: Shown, snare: Snare | null): void {
    if (snare === null) return;
    const { web, view, gives, holds } = s, { at: mid } = web, isNew = snare !== s.snare || s.changes < 0;
    let isOther = false;
    if (snare.changes !== s.changes || isNew) isOther = this.tears(s, snare, isNew);
    s.snare = snare;
    for (const h of holds.values()) h.seen = false;
    for (const { who, body, hangs, threads, isStill } of snare.held) {
      const at = isStill ? null : hangs ?? snare.placed(who);
      if (at === null) continue;
      for (const thread of threads) {
        if (thread >= threadsIn(web)) continue;
        let h = holds.get(thread);
        // The middle of her, cm from the middle of the web.
        set(p, at.x - mid.x, at.y - mid.y, at.z - mid.z);
        if (h === undefined) {
          holds.set(thread, h = { thread, along: alongOf(web, thread, p), at: v3(NaN, 0, 0), loose: false, worn: 0, seen: true });
          s.torn.delete(thread);
        }
        const loose = hangs !== null && sortOf(web, thread) === 'foot', worn = snare.worn(thread);
        h.seen = true;
        reaches(p, web, thread, h.along, loose, SKIN * body.round);
        const moved = !(Math.hypot(p.x - h.at.x, p.y - h.at.y, p.z - h.at.z) < STILL) || loose !== h.loose;
        if (!moved && Math.abs(worn - h.worn) < 0.02) continue;
        isOther ||= moved;
        set(h.at, p.x, p.y, p.z);
        h.loose = loose;
        h.worn = worn;
        view.hold(thread, h.at, h.along, loose, worn);
      }
    }
    for (const [thread, h] of holds) if (!h.seen) {
      holds.delete(thread);
      isOther = true;
      if (snare.isTorn(thread)) this.tearsOne(s, thread, h, true);
      else view.hold(thread, null);
    }
    if (isOther) gives.sets(snare.isTorn, [...holds.values()]);
    if (!gives.isStill) {
      gives.goes(ROUNDS);
      view.hang(gives.knots);
    }
    for (const { at, hard } of snare.shakes) view.jolt(set(p, at.x - mid.x, at.y - mid.y, at.z - mid.z), hard);
  }

  /** What has torn or has been mended since it was looked at last. True: something has. */
  private tears(s: Shown, snare: Snare, isNew: boolean): boolean {
    const { torn, view, holds } = s;
    let isOther = false;
    s.changes = snare.changes;
    for (const thread of torn) if (!snare.isTorn(thread)) {
      torn.delete(thread);
      view.tear(thread, 0);
      isOther = true;
    }
    for (const thread of snare.torn) if (!torn.has(thread)) {
      this.tearsOne(s, thread, holds.get(thread) ?? null, !isNew);
      holds.delete(thread);
      isOther = true;
    }
    return isOther;
  }

  private tearsOne({ web, view, torn }: Shown, thread: number, h: Holding | null, isNew: boolean): void {
    torn.add(thread);
    // Where somebody held it, or somewhere: at the same place whenever that thread tears.
    view.tear(thread, sortOf(web, thread) === 'foot' ? LOW : h?.along ?? 0.2 + 0.6 * stableHash(web.seed, thread, 0x7ea5), isNew);
  }

  private drops(web: Web, { view }: Shown): void {
    view.dispose();
    this.shown.delete(web);
  }

  /** One thread before the eye, and a bundle, for the chip to build what they are drawn with. The next `update` takes them away again. */
  tryOn({ x, y, z }: THREE.Vector3): void {
    this.tried ??= new WebView(thread());
    this.tried.mesh.position.set(x, y, z);
    this.group.add(this.tried.mesh);
    const at = toWorld(local(x, z)), eye = v3(at.wx, y, at.wz);
    this.bundles.draw([{ at: eye, up: v3(0, 1, 0), ahead: v3(0, 0, 1), long: 1, lot: 0, much: 1, isShut: true }], { eye, dot: 0, air: NO_AIR });
  }

  /** What is drawn just now. */
  get triangles(): number {
    let sum = this.bundles.triangles;
    for (const { view } of this.shown.values()) sum += view.triangles;
    return sum;
  }
  get many(): number {
    return this.shown.size;
  }

  dispose(): void {
    for (const [web, s] of this.shown) this.drops(web, s);
    this.tried?.dispose();
    this.bundles.dispose();
    this.group.removeFromParent();
  }
}

/** A web of one thread. */
function thread(): Web {
  const net = new Net({ pattern: 'tangle', at: v3(), faces: v3(0, 1, 0), across: 1, holds: [v3(-0.5, 0, 0), v3(0.5, 0, 0)].map((at) => ({ at, out: v3(0, 1, 0), strong: 1 })) });
  net.thread(net.hold(0), net.hold(1), 'frame');
  net.settle();
  return net.done(1, 0);
}

const NO_AIR = new THREE.Color();
/** Both together, as a new one. */
const add = (a: Vec3, b: Vec3): Vec3 => v3(a.x + b.x, a.y + b.y, a.z + b.z);

/** The thread that somebody put by there hangs under: one that carries, the nearest, and rather one over it than one beside it. Null: there is none near by. */
function overIt(web: Web, isTorn: (thread: number) => boolean, at: Vec3): { readonly thread: number; readonly along: number } | null {
  let best: { readonly thread: number; readonly along: number } | null = null, least = Infinity;
  for (const { thread, along, at: { x, y, z } } of touching(web, isTorn, { at, round: HANGS }, touches)) {
    const sort = sortOf(web, thread), far = Math.hypot(x - at.x, z - at.z, y > at.y ? 0.5 * (y - at.y) : 2 * (at.y - y) + 0.3);
    if (far >= least || sort === 'spiral' || sort === 'ribbon' || sort === 'foot') continue;
    least = far;
    best = { thread, along };
  }
  return best;
}

/** Where on a thread, as it was built, somebody is nearest to it, 0..1. */
function alongOf({ from, to, knots }: Web, thread: number, { x, y, z }: Vec3): number {
  const a = from[thread] * 3, b = to[thread] * 3, dx = knots[b] - knots[a], dy = knots[b + 1] - knots[a + 1], dz = knots[b + 2] - knots[a + 2], long2 = dx * dx + dy * dy + dz * dz;
  return long2 < 1e-9 ? 0.5 : Math.min(0.94, Math.max(0.06, ((x - knots[a]) * dx + (y - knots[a + 1]) * dy + (z - knots[a + 2]) * dz) / long2));
}

/** From the middle of her out to her skin, toward where that thread comes from. Into `at`. */
function reaches(at: Vec3, { from, to, knots }: Web, thread: number, along: number, loose: boolean, round: number): void {
  const a = from[thread] * 3, b = to[thread] * 3, t = loose ? 0 : along, x = knots[a] + (knots[b] - knots[a]) * t - at.x, y = knots[a + 1] + (knots[b + 1] - knots[a + 1]) * t - at.y, z = knots[a + 2] + (knots[b + 2] - knots[a + 2]) * t - at.z, far = Math.hypot(x, y, z);
  if (far < 1e-6) return;
  const k = Math.min(1, round / far);
  set(at, at.x + x * k, at.y + y * k, at.z + z * k);
}
