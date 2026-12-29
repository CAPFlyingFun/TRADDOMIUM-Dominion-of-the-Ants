/** Hatchlings up the real plants with honeydew round the first nest (Joshua, 2026-12-29: "for a few seconds after getting up the plant I wasn't able to crawl around the leaves"). */
import { beforeAll, describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { setOrigin } from '../../src/engine/world/origin';
import { newBody, STILL, type AntBody } from '../../src/game/ants/body';
import { bodyLength, sprintSpeedOf, type AntKindId } from '../../src/game/ants/kinds';
import { stepAnt } from '../../src/game/ants/motion';
import { notesOf } from '../../src/game/ants/notes';
import { BALL } from '../../src/game/ants/walk';
import { GroundDetail } from '../../src/game/ground/GroundDetail';
import { GroundLook } from '../../src/game/ground/look';
import { plantShapes } from '../../src/game/ground/plantShapes';
import { PlantSolids, type Growing } from '../../src/game/ground/plantSolids';
import { GroundShape } from '../../src/game/ground/shape';
import { SolidIndex } from '../../src/game/ground/SolidIndex';
import { CombinedSurface } from '../../src/game/ground/surface';
import { ThingStore } from '../../src/game/ground/thingStore';
import { ThingMaker } from '../../src/game/ground/things';
import { siteOf } from '../../src/game/nest/catalog';
import { cleared, moundAt } from '../../src/game/nest/site';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { cross, normalize, v3 } from '../../src/game/vec';
import { testIsland } from './groundIsland';

const home = siteOf('n:0')!.at;
let heightAt: (p: WorldPoint) => number, surface: CombinedSurface, bushes: Growing[];
beforeAll(() => {
  const island = testIsland(), shape = new GroundShape(island.habitatAt), high = (wx: number, wz: number): number => island.baseHeight(world(wx, wz)) + shape.rise(wx, wz) + moundAt(wx, wz);
  const plants = new PlantSolids({ seed: WORLD_SEED, habitatAt: island.habitatAt, baseHeight: island.baseHeight, groundAt: high, cleared, shapes: plantShapes() });
  const store = new ThingStore(new ThingMaker(shape, high, (x, z) => plants.under(x, z)), (_size, x, z) => cleared(x, z));
  heightAt = (p) => high(p.wx, p.wz);
  surface = new CombinedSurface({ heightAt }, new SolidIndex(store, plants));
  bushes = plants.growing(home, 420, new Set(['broadleaf', 'shrub'])).sort((a, b) => Math.hypot(a.source.at.wx - home.wx, a.source.at.wz - home.wz) - Math.hypot(b.source.at.wx - home.wx, b.source.at.wz - home.wz)).slice(0, 9);
}, 60_000);

const levelAt = (x: number, z: number): { look: ReturnType<typeof v3>; right: ReturnType<typeof v3> } => {
  const l = Math.hypot(x, z) || 1, look = v3((x / l) * 0.94, -0.34, (z / l) * 0.94);
  return { look, right: normalize(cross(v3(), look, v3(0, 1, 0))) };
};

/** Up it from one side with the thumb held on, and about up there for as long as it lasts. How long she stood at the longest although she wanted to go, s, and how high she got, cm. */
function climbs(g: Growing, side: number, kind: AntKindId, growth: number, seconds: number): { readonly stands: number; readonly high: number; readonly bend: number } {
  const { at: foot } = g.source, a = (side / 6) * Math.PI * 2, body: AntBody = newBody(kind, world(foot.wx + Math.cos(a) * 2.5, foot.wz + Math.sin(a) * 2.5), 0), way = levelAt(foot.wx - body.at.wx, foot.wz - body.at.wz);
  body.growth = growth;
  body.height = heightAt(body.at);
  const long = bodyLength(body, DEFAULT_SETTINGS), top = sprintSpeedOf(body, DEFAULT_SETTINGS), dt = 1 / 30;
  let stands = 0, slow = 0, high = 0, bend = 0;
  for (let t = 0; t < seconds; t += dt) {
    stepAnt(body, { ...STILL, moveY: 1, ...way, pace: 3 }, surface, DEFAULT_SETTINGS, dt);
    const n = notesOf(body);
    high = Math.max(high, body.height - heightAt(body.at));
    bend = Math.max(bend, n.bendRate * BALL * long * n.slim);
    slow = n.pace > top * 0.15 && body.speed < n.pace * 0.35 ? slow + dt : 0;
    stands = Math.max(stands, slow);
  }
  return { stands, high, bend };
}

describe('up a plant and about on it', () => {
  for (const [kind, growth] of [['soldier', 0], ['worker', 0], ['worker', 1]] as const) {
    it(`a ${growth === 0 ? 'hatchling' : 'grown'} ${kind} is never held up on a stem or a leaf`, () => {
      let up = 0;
      for (const [k, g] of bushes.entries()) for (let side = 0; side < 6; side += 1) {
        const { stands, high, bend } = climbs(g, side, kind, growth, 24), what = `${g.source.family} ${k} from side ${side}`;
        // It was up to thirteen seconds.
        expect(stands, what).toBeLessThan(0.3);
        // Nothing can be rounder than an edge is to the ball she rolls on.
        expect(bend, what).toBeLessThan(1.0001 / 0.24);
        if (high > 4) up += 1;
      }
      expect(up).toBeGreaterThan(bushes.length * 6 * 0.75);
    }, 60_000);
  }
});

describe('what stands before her', () => {
  it('is ready to be climbed before she gets there, the nearest first and no more than one plant a frame', () => {
    setOrigin(home);
    const island = testIsland(), detail = new GroundDetail({ baseHeight: island.baseHeight, habitatAt: island.habitatAt, look: new GroundLook() }), { plants } = detail as unknown as { plants: { late: number; unfold(p: unknown): unknown } };
    let made = 0, most = 0;
    const { unfold } = plants;
    plants.unfold = (p) => {
      made += 1;
      return unfold.call(plants, p);
    };
    const { at } = bushes[0].source, far = Math.hypot(at.wx - home.wx, at.wz - home.wz), ground = new CombinedSurface(detail, detail), on = (s: number): WorldPoint => world(at.wx + ((home.wx - at.wx) / far) * s, at.wz + ((home.wz - at.wz) / far) * s), hit = { distance: 0, normal: v3(), kind: 'soil' as const };
    // She has been there for a moment, and then runs up to it as fast as the fastest: 16 cm/s at 30 frames.
    for (let i = 0; i < 120; i += 1) detail.update(on(75), detail.heightAt(on(75)), 1 / 30, 0.33);
    plants.late = 0;
    for (let s = 75; s > 0; s -= 16 / 30) {
      made = 0;
      detail.update(on(s), detail.heightAt(on(s)), 1 / 30, 0.33);
      for (let k = 0; k < 6; k += 1) ground.nearest(on(s - k * 0.2), detail.heightAt(on(s)) + 0.1, hit);
      most = Math.max(most, made);
    }
    console.log('unfolded by a question', plants.late, 'at the most in a frame', most);
    expect(plants.late).toBe(0);
    expect(most).toBe(1);
    detail.dispose();
  }, 60_000);
});
