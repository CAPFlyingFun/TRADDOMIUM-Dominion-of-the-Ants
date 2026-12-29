/** A hungry spider and the flies about her, with nothing made up: the engine's own flies, her mind and her body, and the host of a world of one's own. From the moment she notices one until there is nothing left of it. */
import { afterEach, describe, expect, it } from 'vitest';
import type { CreatureState } from '../../src/engine/creatures/state';
import { world } from '../../src/engine/world/coords';
import type { Habitat } from '../../src/engine/world/habitat';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { setOrigin } from '../../src/engine/world/origin';
import { CombinedSurface } from '../../src/game/ground/surface';
import { Beasts } from '../../src/game/hunters/Beasts';
import type { HunterSeat } from '../../src/game/hunters/mind/contract';
import { Hunters } from '../../src/game/hunters/Hunters';
import { Insects } from '../../src/game/insects/Insects';
import { nameOf, SITTING } from '../../src/game/insects/wild';
import type { Ask } from '../../src/game/life/happenings';
import { statsOf } from '../../src/game/wild/numbers';
import { groundHeight, Room } from './netRig';

const meadow = { kind: 'grassland', lake: 0, channel: false, slopeDegrees: 1 } as unknown as Habitat, bare = { solidsNear: () => [] }, FRAME = 1000 / 30;
const over: (() => void)[] = [];
afterEach(() => over.splice(0).forEach((end) => end()));

describe('a fly that is caught in front of her', () => {
  it('sits there, is crept up to, caught, carried aside and eaten; the host hears of it once, nobody gets anything for it, and its seat is empty', async () => {
    const room = new Room({ alone: true, bornAs: 1 }), her = room.phone('p-her', { settings: { wildFlies: 2 } });
    await room.run(2500);
    const { link } = her, home = her.body!.at, still = new CombinedSurface({ heightAt: groundHeight }, bare), asked: Ask[] = [], felled: string[] = [], ask = link.ask.bind(link), { xp, level } = link.life;
    link.ask = (a) => { asked.push(a); ask(a); };
    link.happenings.on('felled', (h) => felled.push(h.prey));
    setOrigin(home);
    const insects = new Insects({
      seed: WORLD_SEED, rung: 'medium', loadModel: async (_path, standIn) => Object.assign(standIn(), { userData: { isPlaceholder: true } }), groundAt: groundHeight, normalAt: () => ({ nx: 0, ny: 1, nz: 0 }), habitatAt: () => meadow, plantsOf: () => [],
      weather: () => ({ rainMmHr: 0, windX: 0, windZ: 0, night: false }), still, lying: new CombinedSurface({ heightAt: () => -1e9 }, bare), nest: () => ({ at: world(0, 0), radius: 30 }), dotsAt: () => 100, bump: () => {},
      who: { get changes() { return link.wild.changes; }, generationOf: (name) => link.wild.generationOf(name), isIn: (name) => link.wild.isIn(name, link.worldMs()) }, settings: () => link.settings.now,
    });
    const bodies = new Hunters({ still, groundAt: groundHeight, dotsAt: (length, distance) => (length * 640) / Math.max(0.1, distance) });
    await Promise.all([insects.ready(), bodies.ready()]);
    const seats: HunterSeat[] = [], beasts = new Beasts({ link, bodies, ground: still, insects, seats: () => () => seats, bodyOf: () => null, strikes: () => {} });
    over.push(() => { insects.dispose(); beasts.dispose(); });
    let spider = '', drawnDead = 0;
    /** So many seconds, or until that is so. She herself stands far enough off to be nobody's business. */
    const run = async (seconds: number, until: () => boolean = () => false): Promise<boolean> => {
      for (let t = 0; t < seconds; t += FRAME / 1000) {
        await room.run(FRAME);
        beasts.update({ her: her.body!, isHere: false, folk: [], hangsOn: () => null, standsOn: () => null, light: 1, eye: home, eyeHeight: groundHeight(home) + 5, dt: FRAME / 1000 });
        insects.update({ passers: [{ at: home, height: groundHeight(home), length: 0.25, speed: 0 }], stirs: beasts.stirs, carried: beasts.carried, eye: home, eyeHeight: groundHeight(home) + 5, dt: FRAME / 1000 });
        drawnDead += beasts.carried.length;
        if (until()) return true;
      }
      return false;
    };
    const flies = (): CreatureState[] => insects.about.filter((c) => c.species === 'housefly');
    // She comes to live beside one that sits there. Now and then one notices her in time: then she is off after the next.
    for (let i = 0; i < 12 && beasts.carried.length === 0; i += 1) {
      expect(await run(90, () => flies().some((c) => SITTING.has(c.behaviour) && c.behaviourUntilS - c.behaviourS > 14))).toBe(true);
      const fly = flies().filter((c) => SITTING.has(c.behaviour)).sort((a, b) => b.behaviourUntilS - b.behaviourS - a.behaviourUntilS + a.behaviourS)[0], at = world(fly.at.wx + 7, fly.at.wz), { health = 1, stamina = 1, bite = 1 } = statsOf({ species: 'jumping-spider', level: 1, size: 1, wild: {} });
      spider = `i:jumping-spider:0.0.${i}`;
      seats.splice(0, 1, { name: spider, species: 'jumping-spider', size: 1, at, stats: { health, stamina, bite }, now: { at, hunger: 0.8 } });
      await run(40, () => beasts.carried.length > 0);
    }
    expect(beasts.carried).toHaveLength(1);
    const preyed = asked.filter((a) => a.ask === 'preyed'), [{ id }] = beasts.carried, name = nameOf(id)!;
    expect(preyed).toEqual([{ ask: 'preyed', by: spider, prey: name, generation: 0 }]);
    await run(1);
    // Dead for everybody, and still to be seen: in her jaws, and as long as it was.
    expect([link.wild.isIn(name, link.worldMs()), insects.find(id), beasts.carried.map((c) => c.id)]).toEqual([false, null, [id]]);
    const { hunger } = beasts.minds.find(spider)!;
    expect(await run(60, () => beasts.carried.length === 0)).toBe(true);
    expect(beasts.minds.find(spider)!.hunger).toBeLessThan(hunger - 0.2);
    expect(drawnDead).toBeGreaterThan(5 / (FRAME / 1000));
    await run(12);
    expect([insects.find(id), asked.filter((a) => a.ask === 'preyed' && a.prey === name).length, asked.some((a) => a.ask === 'fell'), felled]).toEqual([null, 1, false, []]);
    expect([link.life.xp, link.life.level]).toEqual([xp, level]);
    // It is kept with the world, like any seat that is empty for a while.
    expect((JSON.parse(JSON.stringify(room.host.save(room.t))) as { wild: { name: string }[] }).wild.map((w) => w.name)).toContain(name);
  }, 240_000);
});
