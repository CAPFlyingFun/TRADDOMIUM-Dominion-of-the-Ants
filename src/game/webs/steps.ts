/**
 * WORK IN SMALL STEPS. To find a place for a web, to build one and to pull it tight takes several times as long as a frame lasts. So whoever does such a thing stops after every small piece of it (`yield`) and goes on when there is time
 * again (`Spinners.ts`). However it is cut up, it comes to the same.
 *
 * Pure.
 */
export type Steps<T> = Generator<void, T, void>;

/** All of it at once, for whoever has the time: tests, scripts, and the look at one alone. */
export function atOnce<T>(steps: Steps<T>): T {
  for (;;) {
    const { done, value } = steps.next();
    if (done === true) return value as T;
  }
}
