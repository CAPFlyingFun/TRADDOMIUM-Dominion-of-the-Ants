/**
 * WHAT ONE ANT TELLS THE OTHERS BY SCENT: here is food, here is water, and there is more than I could carry (Joshua, 2026-12-28: "place markers or waypoints
 * down other AI ants can use to keep collecting"). After Thronemound's `PheromoneField`, and as fire ants really do it: whoever comes home with something lays the
 * trail, whoever finds it goes there too and lays it anew, and when nothing is left nobody does and it is gone.
 *
 * A mark says what there is and where. It gets weaker by itself, by half every `fades` seconds, unless somebody has been there again. A dead animal smells for as long as there is anything of it.
 * Whoever chooses what to do next goes for what is marked much sooner (`mind.ts`), and for the strong and the near before the weak and the far.
 *
 * It is kept by the phone that walks the ants, for them to go by. Nobody sees it, and nothing of it is in a save: the next who comes that way lays it again.
 *
 * Pure.
 */
import type { Place } from '../trail/path';
import numbers from '../data/colony.json';

const { scent } = numbers;

export const SMELLS = ['meat', 'seed', 'sweet', 'dew'] as const;
export type Smell = (typeof SMELLS)[number];

export interface Mark {
  readonly what: Smell;
  /** Of what lies there: an animal, a piece, a source. Of seeds: of the patch (`patchOf`). */
  readonly name: string;
  readonly at: Place;
  /** 0..1 as it was laid, and when that was, s. */
  readonly strong: number;
  readonly laid: number;
  /** How often somebody has come home from there. */
  readonly trips: number;
}

const far = ({ at, height }: Place, to: Place): number => Math.hypot(at.wx - to.at.wx, height - to.height, at.wz - to.at.wz);

/** Seeds lie about in patches: what is near together is one mark. */
export const patchOf = ({ at }: Place): string => `seeds:${Math.round(at.wx / scent.patch)}.${Math.round(at.wz / scent.patch)}`;

export class Scents {
  private readonly marks = new Map<string, Mark>();

  /** There is some here. `home`: she has brought some of it home, or only seen it. */
  lay(what: Smell, name: string, at: Place, now: number, home = true): void {
    const was = this.marks.get(name);
    this.marks.delete(name);
    this.marks.set(name, { what, name, at: { at: at.at, height: at.height }, strong: 1, laid: now, trips: (was?.trips ?? 0) + (home ? 1 : 0) });
    while (this.marks.size > scent.most) {
      const weakest = [...this.marks.values()].sort((a, b) => this.now(a, now) - this.now(b, now))[0];
      this.marks.delete(weakest.name);
    }
  }

  /** There is nothing left there. */
  wipe(name: string): void {
    this.marks.delete(name);
  }

  clear(): void {
    this.marks.clear();
  }

  has(name: string): boolean {
    return this.marks.has(name);
  }

  /** How strong it still is, 0..1. */
  now({ strong, laid }: Mark, now: number): number {
    return strong * 0.5 ** (Math.max(0, now - laid) / scent.fades);
  }

  /** All that can still be smelled of this, the strongest and nearest to there first. */
  of(what: Smell, from: Place, now: number): readonly Mark[] {
    const here = [...this.marks.values()].filter((m) => m.what === what && (this.now(m, now) >= scent.least || !this.marks.delete(m.name)));
    const worth = (m: Mark): number => this.now(m, now) / (1 + far(m.at, from) / scent.near);
    return here.sort((a, b) => worth(b) - worth(a));
  }

  /** How strong the strongest of them is, 0: there is none. */
  smells(what: Smell, now: number): number {
    let most = 0;
    for (const m of this.marks.values()) if (m.what === what) most = Math.max(most, this.now(m, now));
    return most >= scent.least ? most : 0;
  }

  /** For the DEV page and the tests. */
  lines(now: number): readonly string[] {
    return [...this.marks.values()].map((m) => `${m.what} · ${m.name} · ${Math.round(this.now(m, now) * 100)}% · ${m.trips} trips`);
  }
}
