/**
 * WORK THAT CAN STOP FOR A MOMENT. Making the shapes and the skins of the two takes about a second. So whoever makes one `yield`s now and then, and whoever has it made gives the page a breath there as often as it needs one: the game
 * goes on meanwhile, whenever that is.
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

/** So long it works at a stretch, ms: that is what a frame has to spare. */
const STRETCH = 6;

export async function bitByBit<T>(work: Steps<T>): Promise<T> {
  let since = performance.now();
  for (;;) {
    const step = work.next();
    if (step.done === true) return step.value;
    if (performance.now() - since < STRETCH) continue;
    await new Promise<void>((go) => { setTimeout(go, 0); });
    since = performance.now();
  }
}
