/**
 * WHAT RUNS BEFORE THE GAME IS THERE. It is put into `index.html` itself (`vite.config.ts`), so it has to stay small and may use nothing but what is pure.
 *
 * It keeps the page as high as the screen until `game/app/turning.ts` does, and it fetches the game and counts what comes in, so that there is something true to
 * be seen on a slow connection. What was fetched here is in the browser's cache a moment later, when the game is started from the very same address.
 */
import { fullHeight, laidOut } from './game/app/fullScreen';
import { numbersOf } from './game/app/pace';
import { ARRIVED } from './game/app/shares';

const root = document.documentElement;
const fit = (): void => {
  if (root.dataset.fit !== undefined) return;
  const high = fullHeight(laidOut());
  if (high === null) root.style.removeProperty('--app-h');
  else root.style.setProperty('--app-h', `${high}px`);
};
/** An iPhone says it late. */
const soon = (): void => {
  fit();
  for (const ms of [100, 300, 700, 1300]) setTimeout(fit, ms);
};
addEventListener('resize', soon);
addEventListener('orientationchange', soon);
soon();

const find = (what: string): HTMLElement | null => document.querySelector(`#cover ${what}`);
function show(share: number, left: number | null, bytes: number, of: number, speed: number): void {
  const bar = find('.c-bar'), [far, come] = numbersOf(share, left, { bytes, of, speed }), numbers = find('.c-numbers'), line = find('.c-come');
  bar?.classList.remove('is-unknown');
  if (bar !== null) bar.style.width = `${share * 100}%`;
  if (numbers !== null) numbers.textContent = far;
  if (line !== null) line.textContent = come;
}

/** The game's looks come after the cover in the page, and it must not begin without them. */
const dressed = (): Promise<void> => new Promise((done) => {
  const look = (): void => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="stylesheet"]');
    if (link === null || link.sheet !== null) done();
    else for (const end of ['load', 'error']) link.addEventListener(end, () => done());
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', look);
  else look();
});

/** `size` as it is, and `packed` as it is sent, bytes. */
async function bring(address: string, size: number, packed: number): Promise<void> {
  const url = new URL(address, document.baseURI).href;
  try {
    const began = performance.now(), body = (await fetch(url)).body?.getReader();
    let got = 0, shownAt = 0;
    while (body !== undefined) {
      const { done, value } = await body.read();
      if (done) break;
      got += value.byteLength;
      const now = performance.now(), gone = (now - began) / 1000, share = Math.min(1, got / size);
      if (now - shownAt < 100) continue;
      shownAt = now;
      // In the first moment nobody knows how fast it is.
      show(share * ARRIVED, gone < 0.7 ? null : (gone * (1 - share)) / share, share * packed, packed, (share * packed) / Math.max(0.25, gone));
    }
  } catch {
    // Then it is up to the line below whether it can be had.
  }
  try {
    await dressed();
    await import(/* @vite-ignore */ url);
  } catch (error) {
    console.error(error);
    const words = find('.c-words');
    if (words !== null) words.textContent = 'The game didn’t load. Check your connection, then tap to try again.';
    document.getElementById('cover')?.addEventListener('click', () => location.reload());
  }
}
(window as unknown as { bringGame: typeof bring }).bringGame = bring;
