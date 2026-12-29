/**
 * WHOEVER TAKES SOMETHING FROM HER, and whoever knows how that one is just now: flies and aphids the engine has (`insects/Meals.ts`), spiders and beetles have a mind of their own (`hunters/mind/`), and what is hers goes with her (`companions/`).
 * Whoever sees to the meal asks here, by the animal's name, and needn't know which of them it is.
 *
 *   BEFORE IT   how it is, whether she or somebody who goes with her has startled it, and where its mouth is (`moodOf`)
 *   THE MEAL    from when she holds something out to it (`offers`) it stays as it is, turned to her, and eats. As long as she keeps still nothing about her startles it. If she moves it is off, and so it is when anybody else frightens it
 *   AFTER IT    so much of its hunger is gone (`had`), and it isn't as likely to go for anybody. Nothing, if it came to nothing
 *
 * How it went is for whoever sees to it to say, by the mood in between: with `fright` shorter than the meal has gone on she has startled it, with `calm` gone and no fright of hers it was somebody else.
 *
 * Pure.
 */
import type { Mood, Moods } from './contract';

export interface Eaters extends Moods {
  /** She holds something out to it, or strokes it, for so long from now on, s. False: not just now, or it isn't there. */
  offers(name: string, seconds: number): boolean;
  /** That is over: so much of its hunger is gone, 0..1 (`fillsOf` in `own.ts`). 0: she has broken it off, or it went wrong. */
  had(name: string, fills: number): void;
}

/** All of them as one. Each animal is known to one of them. */
export const eatersOf = (all: readonly (Eaters | null)[]): Eaters => ({
  moodOf: (name): Mood | null => {
    for (const one of all) {
      const mood = one?.moodOf(name) ?? null;
      if (mood !== null) return mood;
    }
    return null;
  },
  offers: (name, seconds) => all.some((one) => one?.offers(name, seconds) === true),
  had: (name, fills) => all.forEach((one) => one?.had(name, fills)),
});
