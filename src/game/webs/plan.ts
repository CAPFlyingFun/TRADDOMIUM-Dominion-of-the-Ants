/**
 * A WEB OUT OF ITS SITE AND A SEED: the graph everything else goes by (`contract.ts`). One file for each pattern says how it is built.
 *
 * Pure.
 */
import { mulberry32, stableSeed } from '../../engine/world/random';
import { PATTERNS, type Pattern, type Site, type Web } from './contract';
import { funnel } from './funnel';
import { loose } from './loose';
import { Net } from './net';
import { atOnce, type Steps } from './steps';
import { tangle } from './tangle';
import { wheel } from './wheel';

/** Builds it, and says which knot its spider sits on, or -1: there it can't hang. */
type Builder = (net: Net, site: Site, random: () => number) => Steps<number>;
const BUILDERS: Readonly<Record<Pattern, Builder>> = { wheel, tangle, loose, funnel };

/** Step by step. Null: with these holds there is none to be made. */
export function* plansWeb(site: Site, seed: number): Steps<Web | null> {
  const net = new Net(site), heart = yield* BUILDERS[site.pattern](net, site, mulberry32(stableSeed(seed, PATTERNS.indexOf(site.pattern), 86)));
  yield;
  return heart < 0 ? null : net.done(seed, heart);
}
/** All of it at once. */
export const planWeb = (site: Site, seed: number): Web | null => atOnce(plansWeb(site, seed));
