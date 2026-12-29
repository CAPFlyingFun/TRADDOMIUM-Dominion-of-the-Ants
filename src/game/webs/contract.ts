/**
 * SPIDER WEBS (`docs/WEBS.md`): what a web is, for everybody who has to do with one.
 *
 * A WEB IS A GRAPH: knots, and threads from knot to knot. It follows from a seed, a size and the places it hangs on, so it is the same on every phone and on the server, and none is like another. Everything goes by that
 * graph and by nothing else: how it looks (`WebView.ts`), and later who has touched which thread, which are torn, how it shakes and how somebody walks on it. A thread's number is its name.
 *
 * IT IS BUILT AS THE SPIDER BUILDS IT and then pulled tight (`net.ts`): every knot comes to where its threads hold one another. That is why a frame is bent inward at each spoke, and why threads meet at the angles they do.
 *
 *   wheel    the garden spider's: a frame, spokes at uneven angles, a hub with a free zone round it, and a sticky spiral with more of it below the hub than above. White zigzags of silk by the hub
 *   tangle   the black widow's: a close, tangled sheet under a stone with a tent to sit in, and from it straight threads down to the ground, sticky only at their lowest end
 *   loose    the cellar spider's: long, thin, dry threads every which way, some of them a flat dome that she hangs under
 *   funnel   a grass spider's: a close dry sheet with a tube at its edge, and threads over it that trip up whoever flies
 *
 * All of it is cm, and so thin in truth that the picture has to make it wider (`WebView.ts`).
 *
 * Pure.
 */
import data from '../data/webs.json';
import type { Vec3 } from '../vec';

export const PATTERNS = ['wheel', 'tangle', 'loose', 'funnel'] as const;
export type Pattern = (typeof PATTERNS)[number];

/**
 * What a thread is there for, and by that how it is made.
 *
 *   frame    carries all of it, from a hold to a corner and from corner to corner
 *   spoke    from the hub to the frame. Dry: on these the spider walks
 *   hub      the fine dry net she sits on, and the tight turns round it
 *   spiral   what catches. Glue all along
 *   ribbon   a white band of many threads side by side, in zigzags from spoke to spoke
 *   tangle   crisscross, dry
 *   foot     straight down to the ground and pulled tight. Its lowest end is sticky, and it comes loose there as soon as somebody touches it
 *   sheet    one of the many of a close sheet, or of the tent a black widow sits in
 */
export const SORTS = ['frame', 'spoke', 'hub', 'spiral', 'ribbon', 'tangle', 'foot', 'sheet'] as const;
export type Sort = (typeof SORTS)[number];

/** `thick`: how thick it is in truth, cm. `pull`: how hard it is pulled tight, one against the other. */
export const SILK = Object.freeze(data.silk) as Readonly<Record<Sort, { readonly thick: number; readonly pull: number }>>;
/** The small drops of glue on a sticky thread: one every so many cm, so thick, cm. */
export const GLUE = Object.freeze(data.glue);
/** What a grown worker weighs, in the measure of `pull`: she is two or three thousandths of a gram, and a spoke pulls half a dozen times as hard. */
export const WEIGHT = data.weight;
/** By pattern, what is written down of it: cm, and how many from .. to. */
export const PLANS = Object.freeze({ wheel: data.wheel, tangle: data.tangle, loose: data.loose, funnel: data.funnel });

/** Somewhere a thread can be fastened. */
export interface Hold {
  /** x = wx, y = height, z = wz. */
  readonly at: Vec3;
  /** The way off what is there, unit. */
  readonly out: Vec3;
  /** How much it bears, 0..1: a stone all of it, a blade of grass little. */
  readonly strong: number;
}

/** Where one is to hang, as it was found in the world (`places.ts`) or made up. */
export interface Site {
  readonly pattern: Pattern;
  /** Its middle: the hub of a wheel, the middle of a sheet. x = wx, y = height, z = wz. */
  readonly at: Vec3;
  /** The way it faces, unit: of a wheel, square to it. Of the others, up. */
  readonly faces: Vec3;
  /** How far across what catches is to be, cm. */
  readonly across: number;
  readonly holds: readonly Hold[];
}

export interface Web {
  readonly pattern: Pattern;
  readonly seed: number;
  readonly across: number;
  /** What all knots are counted from: x = wx, y = height, z = wz. */
  readonly at: Vec3;
  readonly faces: Vec3;
  /** Three numbers to a knot, cm from `at`. */
  readonly knots: Float32Array;
  /** How far each gives when all of it is pushed, against the one that gives most, 0..1. One that is fastened to something: 0. */
  readonly give: Float32Array;
  /** Which of the site's holds a knot is fastened to, or -1. And how hard it keeps to where it is by itself: thick silk of many threads has a shape of its own. */
  readonly held: Int16Array;
  readonly stays: Float32Array;
  readonly from: Uint16Array;
  readonly to: Uint16Array;
  /** By number in `SORTS`. */
  readonly sort: Uint8Array;
  /** How hard it draws its two knots together for every cm they are apart: with that it can be worked out how all of the web gives (`tight.ts`). */
  readonly taut: Float32Array;
  /** From where to where along it a thread is sticky, two numbers to each, 0..1. Dry: 0 and 0. */
  readonly glue: Float32Array;
  /** How far the middle of it hangs under the straight way, a share of its length. */
  readonly slack: Float32Array;
  /** How far along its line it begins, cm: a spoke is many threads one after the other, and drops sit in a row along all of it. */
  readonly along: Float32Array;
  /** How far it is to the next one beside it, at either end, cm. Whoever is thinner than that slips through. */
  readonly apart: Float32Array;
  /** Which are left out first when the web is far off: of threads side by side every second one has 0, every second one of the rest 1, and so on. */
  readonly rank: Uint8Array;
  /** Where its spider sits: a knot. */
  readonly heart: number;
  /**
   * Where it is more cloth than threads, as a sheet with a funnel is. `of`: its triangles, three knots to each, their upper side the one she walks on, and what lies deepest first. `how`: two numbers to a knot, how deep down in the tube it is and
   * how close the cloth is there, 0..1. Left out: it is threads and nothing else. Only for the eye: nobody touches it, and it holds nobody.
   */
  readonly cloth?: { readonly of: Uint16Array; readonly how: Float32Array };
}

export const sortOf = ({ sort }: Pick<Web, 'sort'>, thread: number): Sort => SORTS[sort[thread]];
/** Where a knot is, x = wx, y = height, z = wz. */
export const knotAt = ({ at, knots }: Pick<Web, 'at' | 'knots'>, knot: number): Vec3 => ({ x: at.x + knots[knot * 3], y: at.y + knots[knot * 3 + 1], z: at.z + knots[knot * 3 + 2] });
export const threadsIn = ({ from }: Pick<Web, 'from'>): number => from.length;
