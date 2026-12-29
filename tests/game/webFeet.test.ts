/** Feet on the threads of a web (`hunters/threads.ts`): where a spider hangs in one, there is a whole thread under each foot that finds one, and she hangs there as low as she does. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newHit } from '../../src/game/ground/surface';
import { Floor, STANDS } from '../../src/game/hunters/feet';
import { KINDS } from '../../src/game/hunters/kinds';
import { Moves } from '../../src/game/hunters/moves';
import { threadBy } from '../../src/game/hunters/threads';
import { v3, type Vec3 } from '../../src/game/vec';
import { waysOf } from '../../src/game/webs/ways';
import { floor, WebStage } from './webRig';

const DT = 1 / 60;
/** Her body, moved along by her mind, on the threads. */
class Hangs {
  readonly s: WebStage;
  readonly moves = new Moves(KINDS['black-widow'], 'i:black-widow:0.0.0', 1);
  private readonly threads = new Floor({ nearest: (at, height, out) => threadBy(this.s.snare, this.s.mind.moved.up, at, height, out) }, true);
  private readonly ground = new Floor(floor());
  constructor(seed: number) {
    this.s = new WebStage({ seed, hunger: 0.02 });
  }
  plays(seconds: number, each: () => void = () => {}): this {
    return this.s.plays(seconds, () => {
      this.moves.step(this.s.mind.moved, this.ground, DT, this.threads);
      each();
    }), this;
  }
  /** How far each foot that stands is from the nearest whole thread, cm. */
  get off(): number[] {
    const { feet: { at, mode } } = this.moves, { web, isTorn } = this.s.snare, ways = waysOf(web), out: number[] = [];
    for (let i = 0; i < 8; i += 1) if (mode[i] === STANDS) out.push(ways.nearest(v3(at[i * 3] - web.at.x, at[i * 3 + 1] - web.at.y, at[i * 3 + 2] - web.at.z), 5, (t) => ways.bears(t) && !isTorn(t))?.off ?? 9);
    return out;
  }
}

describe('her feet in a web', () => {
  it('are on its threads, at rest and on her way, and don’t look for others all the time', () => {
    let on = 0, all = 0, going = 0, held = 0;
    for (const seed of [1, 2, 3, 4]) {
      const h = new Hangs(seed).plays(6), was = new Uint8Array(8);
      let steps = 0, here = 0, seen = 0;
      h.plays(4, () => {
        // Now and then she feels about with one, or there is nothing for it. All the others stand on a thread.
        for (const d of h.off) if (d < 0.03) here += 1;
        seen += 8;
        h.moves.feet.mode.forEach((m, k) => {
          if (m !== was[k] && was[k] === STANDS) steps += 1;
          was[k] = m;
        });
      });
      expect(here / seen, `web ${seed}`).toBeGreaterThan(0.5);
      on += here;
      all += seen;
      // She hangs quietly: a foot that has found something stays there.
      expect(steps, `web ${seed}`).toBeLessThan(8);
      // And home to her tent.
      h.s.light = 1;
      h.plays(3, () => { for (const d of h.off) { going += 1; if (d < 0.1) held += 1; } });
    }
    expect(on / all).toBeGreaterThan(0.75);
    expect(held / going).toBeGreaterThan(0.5);
  });

  it('take hold of the nearest that is whole, and rather of one she hangs from than of one beside her belly', () => {
    const { snare, web } = new WebStage({ seed: 1 }), ways = waysOf(web), up = v3(0, -1, 0), hit = newHit(), thread = Array.from({ length: web.from.length }, (_, i) => i).find((i) => ways.bears(i) && ways.long[i] > 2)!, p: Vec3 = ways.at({ thread, t: 0.5 }, v3()), at = world(web.at.x + p.x + 0.05, web.at.z + p.z);
    threadBy(snare, up, at, web.at.y + p.y, hit);
    expect(hit.distance).toBeLessThan(0.06);
    const was = hit.distance;
    snare.bites(thread, 1e5, null);
    threadBy(snare, up, at, web.at.y + p.y, hit);
    expect(hit.distance).toBeGreaterThan(was);
    // A long way from any there is nothing.
    expect(threadBy(snare, up, world(web.at.x + 90, web.at.z), web.at.y, hit).distance).toBe(Infinity);
  });
});
