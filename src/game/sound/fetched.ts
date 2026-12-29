/**
 * THE SOUNDS, FETCHED BEHIND THE LOADING BAR. Joshua, 2026-12-29: "loading bar for sounds or anything new." Until then they came in quietly after her first
 * touch, and the first step, bite or drink of a new player could be silent.
 *
 * A phone lets nothing sound before a finger has touched it, but it lets a file be fetched. So the files of every sound in `data/sfx.json` are fetched while the
 * bar is up, a few at a time, and kept as they came. The player of sounds (`Fx.ts`) asks here first and is handed each file once: making a sound of it takes the
 * file away. What was never fetched here, or is asked for a second time, comes over the net as before, out of the phone's own store by then.
 *
 * The beds of a place (`Beds.ts`: the sea, the forest, the night) are not fetched here. Each is a big file for one kind of place, and she is in one place.
 */
import { filesOf, SFX_IDS } from './sfx';

export type ReadsBytes = (path: string) => Promise<ArrayBuffer | null>;

/** So many files are on their way at a time. */
const AT_ONCE = 4;

export const fromTheNet: ReadsBytes = async (path) => {
  const answer = await fetch(`${import.meta.env.BASE_URL}${path}`);
  // A server that has no such file may hand out the game's own page instead, and say all is well.
  return answer.ok && !(answer.headers.get('content-type') ?? '').startsWith('text/') ? answer.arrayBuffer() : null;
};

/** Every file there is of every sound. */
export const soundFiles = (): readonly string[] => SFX_IDS.flatMap((id) => filesOf(id));

export class Fetched {
  /** Each file as it will come, or has come. Null: it isn't there, and that is no more than silence. */
  private readonly have = new Map<string, Promise<ArrayBuffer | null>>();

  constructor(private readonly read: ReadsBytes = fromTheNet) {}

  /**
   * Fetches them all, and says after each how far it is, 0 to 1. It is over when the last has come or failed. Asked a second time it fetches only what isn't
   * here, and with nothing left to fetch it is over at once.
   */
  async fetch(files: readonly string[], tell: (share: number) => void = () => {}): Promise<void> {
    const left = files.filter((path) => !this.have.has(path)), all = left.length;
    if (all === 0) return tell(1);
    // Whoever asks for one that hasn't come yet waits for this fetching of it, and doesn't start another.
    const come = new Map<string, (bytes: ArrayBuffer | null) => void>();
    for (const path of left) this.have.set(path, new Promise((done) => come.set(path, done)));
    let done = 0;
    const one = async (): Promise<void> => {
      for (let path = left.shift(); path !== undefined; path = left.shift()) {
        let bytes: ArrayBuffer | null = null;
        try {
          bytes = await this.read(path);
        } catch {
          // No net for a moment, or no such file: a sound less.
        }
        come.get(path)?.(bytes);
        done += 1;
        tell(done / all);
      }
    };
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, all) }, one));
  }

  /** One file, once: from behind the bar if it was fetched there, over the net if not. */
  readonly bytes: ReadsBytes = (path) => {
    const here = this.have.get(path);
    if (here === undefined) return this.read(path);
    this.have.delete(path);
    return here;
  };

  /** How many are kept here, waiting to be asked for. */
  get kept(): number {
    return this.have.size;
  }
}

/** The one the game uses. */
export const fetched = new Fetched();
