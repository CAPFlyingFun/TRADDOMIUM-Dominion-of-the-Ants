/**
 * WORK THAT CAN STOP FOR A MOMENT. Making the shapes of one kind and the skin it wears takes half a second. So whoever makes one `yield`s now and then, and whoever has it made (`Workshop.ts`) stops there as often as the page needs a breath.
 *
 * Pure.
 */
export type Steps<T> = Generator<void, T>;

/** All of it in one go, for tests and tools. */
export function atOnce<T>(work: Steps<T>): T {
  for (;;) {
    const step = work.next();
    if (step.done === true) return step.value;
  }
}

/** So much of it as there is time for, ms, and the step that is begun. True: that was all of it. */
export function forAWhile(work: Steps<unknown>, ms: number): boolean {
  const since = performance.now();
  do if (work.next().done === true) return true;
  while (performance.now() - since < ms);
  return false;
}
