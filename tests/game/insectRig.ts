/** For the tests of the small animals near her: the ground is flat, nothing grows or lies there but what a test puts there, and everything else is real (`insects/Insects.ts`). */
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { setOrigin } from '../../src/engine/world/origin';
import type { WildCreatureId } from '../../src/engine/creatures/species';
import type { CreatureState } from '../../src/engine/creatures/state';
import type { Habitat } from '../../src/engine/world/habitat';
import { CombinedSurface, type Solid } from '../../src/game/ground/surface';
import { Insects, type InsectsFrame, type InsectsOptions } from '../../src/game/insects/Insects';
import type { Passer } from '../../src/game/insects/wild';
import type { Told } from '../../src/game/wildlife/clock';

export const NEST = { at: world(120_000, -80_000), radius: 30 }, BESIDE = world(NEST.at.wx + 60, NEST.at.wz), GROUND = 500;
const meadow = { kind: 'shrubland', lake: 0, channel: false, slopeDegrees: 4 } as unknown as Habitat, NOTHING: Solid[] = [];
export const spot = (x: number, z = 0): WorldPoint => world(BESIDE.wx + x, BESIDE.wz + z);

const made: Insects[] = [];
/** After each test. */
export const clearInsects = (): void => made.splice(0).forEach((i) => i.dispose());
export const live = async (more: Partial<InsectsOptions> = {}): Promise<Insects> => {
  // Whoever runs the tests wants to hear of them now and then.
  await new Promise((goOn) => { setTimeout(goOn, 0); });
  setOrigin(BESIDE);
  const insects = new Insects({
    seed: WORLD_SEED, rung: 'medium', loadModel: async (_path, standIn) => Object.assign(standIn(), { userData: { isPlaceholder: true } }),
    groundAt: () => GROUND, normalAt: () => ({ nx: 0, ny: 1, nz: 0 }), habitatAt: () => meadow, plantsOf: () => [], weather: () => ({ rainMmHr: 0, windX: 0, windZ: 0, night: false }),
    still: new CombinedSurface({ heightAt: () => GROUND }, { solidsNear: () => NOTHING }), lying: new CombinedSurface({ heightAt: () => -1e9 }, { solidsNear: () => NOTHING }), nest: () => NEST, dotsAt: () => 100, bump: () => undefined, ...more,
  });
  await insects.ready();
  made.push(insects);
  return insects;
};
export const her = (at: WorldPoint, speed = 0): Passer => ({ at, height: GROUND, length: 0.25, speed });
/** So many seconds go by, and something is looked at after each frame. Where a long time goes by there are fewer of those. */
const LONG = 60, frameIn = (seconds: number): number => (seconds > LONG ? 1 / 12 : 1 / 30);
export const pass = (insects: Insects, seconds: number, at = BESIDE, each: (dt: number) => void = () => undefined, speed = 0, more: Partial<InsectsFrame> = {}): void => {
  const dt = frameIn(seconds);
  for (let i = 0; i < seconds / dt - 1e-6; i += 1) {
    insects.update({ passers: [her(at, speed)], eye: at, eyeHeight: GROUND + 2, dt, ...more });
    each(dt);
  }
};
export const of = (insects: Insects, species: WildCreatureId): CreatureState[] => insects.about.filter((c) => c.species === species);
/** The clockwork says this of all flies, and of worms that they are full. */
export const says = (doing: Told['doing'], hunger: number, on: string | null = null): InsectsOptions['who'] => ({
  changes: 0, generationOf: () => 0, isIn: () => true, told: (name) => ({ name, doing: name.includes('housefly') ? doing : 'about', on, at: BESIDE, hunger: name.includes('housefly') ? hunger : 0 }),
});
