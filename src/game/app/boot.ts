/**
 * FROM THE FIRST PICTURE TO THE MAIN MENU, one after the other, as in TOTL (`src/pwa/boot.ts`): is there a newer version, the menu's picture, and then the page
 * is measured once more and uncovered. A newer version is loaded at once, for nothing has been begun yet. Whatever doesn't answer is waited for so long and no
 * longer: without a signal the game opens all the same.
 */
import type { Cover } from '../ui/Cover';
import { ARRIVED, ASKED } from './shares';
import type { UpdateWatch } from './updateCheck';

/** Milliseconds: for the server's answer, for the picture, and until a newer version that was asked for should have taken over. */
export const WAITS = { answer: 5000, picture: 15_000, takeover: 20_000 };

const wait = (ms: number): Promise<null> => new Promise((done) => setTimeout(() => done(null), ms));
const within = <T>(what: Promise<T>, ms: number): Promise<T | null> => Promise.race([what.catch(() => null), wait(ms)]);

export async function boot(cover: Cover, watch: UpdateWatch | null, picture: Promise<unknown>): Promise<void> {
  // It may fail before anybody waits for it.
  const drawn = picture.catch(() => null);
  if (watch !== null) {
    cover.say(ARRIVED, 'Checking for updates');
    const plan = await within(watch.check('start'), WAITS.answer);
    // It says so itself, and this page is about to go. If it doesn't, she plays the one she has.
    if (plan?.kind === 'reload') await wait(WAITS.takeover);
  }
  cover.say(ASKED, 'Getting the main menu ready');
  await within(drawn, WAITS.picture);
  cover.say(1, 'Ready');
  await cover.open();
}

/** A picture, fetched and ready to be drawn. */
export function pictured(url: string): Promise<void> {
  const image = new Image();
  image.src = url;
  return image.decode();
}
