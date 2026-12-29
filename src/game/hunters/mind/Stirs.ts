/**
 * WHAT ONE WHO LIVES IN A WEB FEELS THROUGH ITS THREADS, and by that alone she knows that somebody is there, who and where. Every jolt that comes to her (`webs/felt.ts`) is added to what is left of the ones before it, for each who shakes by
 * herself, and dies away again: so one that only bites at a thread now and then is hardly there for her, and one that throws herself about more and more.
 *
 * Pure. The server runs this file.
 */
import { copy, v3, type Vec3 } from '../../vec';
import { Feeling } from '../../webs/felt';
import type { Lodge } from './contract';

/** Somebody has shaken the web. */
export interface Stir {
  /** By name. '': nobody she could know of. */
  readonly who: string;
  /** Where that was last, x = wx, y = height, z = wz. */
  readonly at: Vec3;
  /** What of it is still in her threads: 1 is the hardest jolt there is, right beside her. And s since the last. */
  readonly much: number;
  readonly ago: number;
}
type Written = { -readonly [K in keyof Stir]: Stir[K] };

/** However long somebody throws herself about, more than this is never in it. With so little, and so long after the last jolt, s, it is forgotten. */
const MOST = 2, NOTHING = 0.01, FORGETS = 4;

export class Stirs {
  private readonly all = new Map<string, Written>();
  private readonly feeling: Feeling;

  constructor(private readonly lodge: Lodge) {
    this.feeling = new Feeling(lodge.web, lodge);
  }

  /** Once a frame: what was there dies away, to a third in `fades` seconds, and this frame's jolts come to it. What she does herself says nothing to her. */
  hears(own: string, fades: number, dt: number): void {
    const { all, lodge, feeling } = this, k = Math.exp(-dt / fades);
    for (const [who, s] of all) {
      s.much *= k;
      s.ago += dt;
      if (s.much < NOTHING && s.ago > FORGETS) all.delete(who);
    }
    for (const shake of lodge.shakes) {
      const { who, at } = shake, name = who ?? '';
      if (name === own) continue;
      const comes = feeling.of(shake);
      if (comes <= 0) continue;
      let s = all.get(name);
      if (s === undefined) all.set(name, s = { who: name, at: v3(), much: 0, ago: 0 });
      copy(s.at, at);
      s.much = Math.min(MOST, s.much + comes);
      s.ago = 0;
    }
  }

  of(who: string): Stir | null {
    return this.all.get(who) ?? null;
  }

  /** Whoever shakes it most just now, or null: nobody does. */
  get loudest(): Stir | null {
    let best: Stir | null = null;
    for (const s of this.all.values()) if (best === null || s.much > best.much) best = s;
    return best;
  }
}
