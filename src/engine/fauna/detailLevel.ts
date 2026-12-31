/**
 * WHICH OF AN ANIMAL'S DETAILS TO DRAW (`detail.ts`): by how many dots tall she comes out on this screen, and by how far
 * off she is in her own lengths. The dots are what the eye gets: the same ant is finer on a big sharp screen than on a small
 * soft one, and a beetle farther off than an ant. The lengths are a lid on it, so that a huge screen doesn't draw a crowd whole.
 *
 * On the line between two she would go to and fro with every step, so the way back to a finer one is `BACK` longer. Pure.
 */

export interface DetailRule {
  /** Fewest dots, tail to jaws, for the whole model, for the first lighter shape, and so on. Under the last of them she is a still one. */
  readonly dots: readonly number[];
  /** The farthest each may be, in her own lengths. */
  readonly lengths: readonly number[];
  /** A phone that can't keep up has them lighter sooner, but not still sooner: the last step is the last that moves, and that isn't what costs. */
  readonly moves?: boolean;
}

/** So much bigger, or nearer, before she goes back to a finer one. */
export const BACK = 1.18;

/**
 * What to draw one as. `was` is what she was drawn as; `detail` under 1 has everybody simpler sooner, on a phone that can't keep up;
 * and `finest` is the most she may ever be drawn as, however near: 0 the whole model.
 */
export function detailLevel(was: number, dots: number, lengths: number, rule: DetailRule, detail = 1, finest = 0): number {
  const last = rule.dots.length, fits = (level: number, room: number): boolean => {
    const less = rule.moves === true && level === last - 1 ? 1 : detail;
    return dots * less >= rule.dots[level] * room && lengths * room <= rule.lengths[level] * less;
  };
  let level = Math.min(last, Math.max(finest, was));
  while (level < last && !fits(level, 1)) level += 1;
  while (level > finest && fits(level - 1, BACK)) level -= 1;
  return level;
}
