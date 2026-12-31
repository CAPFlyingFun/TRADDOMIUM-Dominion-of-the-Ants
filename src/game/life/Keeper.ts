/**
 * WHO KEEPS EVERYBODY'S LIFE: the part of the host that lets time go by for them, serves what they ask for and says what
 * came of it. Where somebody is, and who hears of anything, is the host's own business (`net/Host.ts`).
 *
 * WHAT IS EATEN IS EATEN ONCE. Whoever asks first is served first, out of the one `Stock` there is; the next one gets what
 * is left. Nothing is made here: what goes into a bar or a crop has come out of a source, or out of her crop.
 *
 * Pure. The server runs this file.
 */
import { BITE, BITE_SECONDS, DREGS, FOODS, foodOf } from '../forage/foods';
import { Stock, type SourceState } from '../forage/Stock';
import type { Repose } from '../ants/repose';
import { canBeFought } from '../fight/prey';
import { mostIn } from '../harvest/carcass';
import type { Trial } from '../net/protocol';
import type { CropKind } from './crop';
import { stageOf, type Stage } from './growth';
import type { Ask, Happened } from './happenings';
import { HIGHEST_LEVEL, learn, type Life } from './life';
import type { Being } from '../wild/contract';
import { xpOf } from '../wild/numbers';
import { firstTime, fromCrop, isDead, live, takeIn, xpOfStage, XP_NEW } from './needs';
import { mostOf } from './stats';

/** Somebody the host looks after. */
export interface Kept {
  readonly id: string;
  life: Life;
  /** She is in a menu or has put the game away: time doesn't go by for her. */
  resting: boolean;
  /** Dead, and when she wakes, host time ms. */
  wakeAt: number | null;
  /** When she last took a mouthful, host time ms. */
  ateAt: number;
}

export interface KeeperOut {
  /** Everybody is to hear of this. `own`: of what she ate or drank, how much went into her own stomach, points. */
  happened(h: Happened, own?: number): void;
  /** Her own phone is to hear how it is with her. */
  tell(her: Kept): void;
  /** And how it is with a source: everybody, or only somebody who got it wrong. */
  source(state: SourceState, only?: Kept): void;
}

/** Mouthfuls may come this much sooner than they should: word of them travels unevenly. */
const EARLY = 0.7;

export class Keeper {
  readonly stock = new Stock();
  /** How many times as fast everybody grows. For trying it out, and back to 1 with the next start. */
  growing = 1;

  constructor(private readonly out: KeeperOut) {}

  /** So many seconds go by for her, on her feet, lying down or asleep. `grows`: how many times as fast she grows where she is. */
  pass(her: Kept, seconds: number, repose: Repose, grows = 1): void {
    const { life } = her, was = stageOf(life.growth);
    live(life, seconds, this.growing * grows, repose);
    if (stageOf(life.growth) === was) return;
    this.stageUp(her, was);
    this.out.tell(her);
  }

  /** `near`: can she be at the source of this name? `leaves`: so many points of it she lets be. */
  serve(her: Kept, ask: Ask, nowMs: number, worldMs: number, near: (name: string) => boolean, leaves = 0): void {
    if ((ask.ask !== 'eat' && ask.ask !== 'drink') || isDead(her.life) || nowMs - her.ateAt < BITE_SECONDS * 1000 * EARLY) return;
    // The bigger she is, the bigger her mouthfuls: it takes her as many to be full at any age.
    const { from } = ask, bar = ask.ask === 'eat' ? 'food' : 'water', what = ask.ask === 'eat' ? 'ate' : 'drank', mouthful = BITE * mostOf(her.life, bar);
    if (from === her.id) {
      const kind: CropKind = bar === 'food' ? 'honeydew' : 'water', amount = fromCrop(her.life, kind, mouthful);
      if (amount <= 0) return;
      her.ateAt = nowMs;
      this.out.happened({ what, who: her.id, from, amount }, amount);
      this.out.tell(her);
      return;
    }
    const id = foodOf(from);
    if (id === null || FOODS[id].fills !== bar || !near(from)) return;
    const { stock } = this, had = her.life[bar], there = stock.left(from, worldMs) - leaves, amount = there < DREGS ? 0 : takeIn(her.life, bar, Math.min(mouthful, there), FOODS[id].keeps);
    if (amount <= 0) {
      // Somebody was quicker, or she is full. Say how it really is with it.
      this.out.source(stock.now(from, worldMs), her);
      return;
    }
    her.ateAt = nowMs;
    this.out.source(stock.take(from, amount, worldMs, ask.along));
    this.out.happened({ what, who: her.id, from, amount }, (her.life[bar] - had) * mostOf(her.life, bar));
    this.learns(her, `${ask.ask}:${id === 'store' ? 'honeydew' : id}`, XP_NEW[ask.ask]);
    this.out.tell(her);
  }

  /** This one has been brought down, and there is something to eat. Once for each. Returns the XP there is in it, or null: that can't be. Who gets how much of that is `merit/`. `her`: whose word that is. Left out: the host has seen it itself. */
  fell(her: Kept | undefined, who: Being, worldMs: number): number | null {
    const { name, species, size } = who;
    if ((her !== undefined && isDead(her.life)) || !canBeFought(species) || foodOf(name) !== 'meat' || this.stock.has(name, worldMs)) return null;
    this.out.source(this.stock.add(name, mostIn(name, size), worldMs));
    return xpOf(who);
  }

  private learns(her: Kept, what: string, xp: number): void {
    const levels = firstTime(her.life, what, xp);
    if (levels !== null && levels > 0) this.out.happened({ what: 'levelled', who: her.id, level: her.life.level });
  }

  /** What a quest pays: so much to learn from, and so much of growing up (0..1). */
  reward(her: Kept, xp: number, growth: number): void {
    const { life } = her, was = stageOf(life.growth), levels = learn(life, xp);
    if (levels > 0) this.out.happened({ what: 'levelled', who: her.id, level: life.level });
    if (growth > 0 && !isDead(life)) {
      life.growth = Math.min(1, life.growth + growth);
      this.stageUp(her, was);
    }
    this.out.tell(her);
  }

  private stageUp(her: Kept, was: Stage): void {
    const now = stageOf(her.life.growth);
    if (now === was) return;
    this.out.happened({ what: 'grew', who: her.id, stage: now.id });
    this.learns(her, `stage:${now.id}`, xpOfStage(her.life.growth));
  }

  /** In a world of one's own. What is set like that teaches her nothing. */
  tryOut(her: Kept, { growth, food, water, growing, levels = 0, die }: Trial): void {
    const { life } = her;
    if (growing !== undefined) this.growing = growing;
    if (isDead(life)) return;
    const was = stageOf(life.growth);
    life.growth = growth ?? life.growth;
    // What a stage brings she hears of all the same.
    if (stageOf(life.growth).from > was.from) this.out.happened({ what: 'grew', who: her.id, stage: stageOf(life.growth).id });
    life.food = food ?? life.food;
    life.water = water ?? life.water;
    if (levels > 0 && life.level < HIGHEST_LEVEL) {
      life.level = Math.min(HIGHEST_LEVEL, life.level + levels);
      this.out.happened({ what: 'levelled', who: her.id, level: life.level });
    }
    if (die === true) life.health = 0;
    this.out.tell(her);
  }
}
