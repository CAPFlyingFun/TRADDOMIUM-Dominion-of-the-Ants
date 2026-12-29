/**
 * WHAT COUNTS OF HER POINTS WHEN A PLAYER BITES A PLAYER: half of what they ADD (approved by Joshua and ChatGPT, 2026-12-28, after `balance/REPORT.md`, "Fair fights between players"). Two beginners are to be able
 * to stop one of level 150, who would have beaten them both nineteen times out of twenty.
 *
 *   HALF OF WHAT THE POINTS ADD, and of nothing else. Points that make her bite 1.4 times as hard make it 1.2 times as hard on another player. What she is without them counts in full, her caste, her species and
 *   how grown she is, and her level is only a number: it is never looked at, only what she has spent.
 *   ON BOTH SIDES: how hard she bites, and how much health she has. Otherwise an old hand would bite half as well and still be twice as hard to beat.
 *   ONE BAR OF HEALTH for everything. A life keeps its health as a share of the whole (`life/life.ts`), and nobody's bar gets shorter because it is a player who bites. The bite takes more of it, or less: `bitesFor`.
 *   HER BREATH IS HERS. Points in stamina count in full: nobody runs half as far because of who is behind her.
 *   WHOEVER GOES WITH A PLAYER stands for her: between players, their creatures and guardians the rule is the same. Against wild animals everything counts in full.
 *
 * NOTHING ASKS THIS YET. Players can't hurt each other (step 11), and nothing here lets them. Whoever builds that asks here, and nowhere else.
 *
 * Pure. The server runs this file.
 */
import numbers from '../data/fight.json';
import type { Life } from '../life/life';
import type { StatId } from '../life/points';
import { trained } from '../life/stats';

const { points: COUNTS } = numbers.between;

/** What points have made of a stat, as a multiple (`trained`, `grownBy`), as it counts between two players. 1, no points at all, stays 1. */
export const between = (times: number): number => 1 + (times - 1) * COUNTS;

type Who = Pick<Life, 'points'>;

/** What her points make of a stat against another player, as a multiple of what she has without any. */
export const trainedAgainst = (her: Who, id: Extract<StatId, 'health' | 'bite'>): number => between(trained(her, id));

/**
 * A player bites a player: what her bite takes, as a multiple of what it would take if all the points of both counted in full. The same for points of health and for shares of the bar.
 * It is more than 1 when the one who is bitten has more of his strength from points than she has.
 */
export const bitesFor = (her: Who, him: Who): number => (trainedAgainst(her, 'bite') / trained(her, 'bite')) * (trained(him, 'health') / trainedAgainst(him, 'health'));
