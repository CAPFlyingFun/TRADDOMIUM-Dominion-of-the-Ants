/** Nobody goes through one who stands in his way (`fight/inTheWay.ts`), what is after somebody (`fight/threat.ts`), and what counts of points between two players (`fight/fair.ts`): each by itself, on level ground. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { reachOf } from '../../src/game/abilities/table';
import { newBody, type AntBody } from '../../src/game/ants/body';
import { bodyLength } from '../../src/game/ants/kinds';
import { stepAnt } from '../../src/game/ants/motion';
import { RUSH } from '../../src/game/ants/paces';
import numbers from '../../src/game/data/fight.json';
import { between, bitesFor, trainedAgainst } from '../../src/game/fight/fair';
import { heldOff, roomFor, type Bar } from '../../src/game/fight/inTheWay';
import { biteOf } from '../../src/game/fight/prey';
import { Attackers, type SeenAnt } from '../../src/game/fight/threat';
import { GUARD_NUMBERS } from '../../src/game/guard/contract';
import { mostOf, statOf, trained } from '../../src/game/life/stats';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { OX, OZ, pebble, place, push, slab } from './antsWorlds';

const LONG = bodyLength('worker', DEFAULT_SETTINGS), ROOM = roomFor(LONG, LONG);
const spot = (x: number, z: number): AntBody['at'] => world(OX + x, OZ + z);
const bar = (x: number, z: number, height = 0, to: Bar['to'] = null): Bar => ({ at: spot(x, z), height, length: LONG, to });
const far = ({ at }: AntBody, { at: her }: Bar): number => Math.hypot(at.wx - her.wx, at.wz - her.wz);

/** He runs along z for so long, held off by these. */
function runs(from: number, x: number, bars: readonly Bar[], seconds = 2, dt = 1 / 60, ground = place([])): { body: AntBody; least: number; held: number } {
  const body = newBody('worker', spot(x, from), 0);
  let least = Infinity, held = 0;
  for (let t = 0; t < seconds; t += dt) {
    const was = { at: body.at, height: body.height };
    stepAnt(body, push(0, 1, { pace: RUSH }), ground.surface, DEFAULT_SETTINGS, dt);
    if (heldOff(body, was, LONG, bars, ground.surface)) held += 1;
    least = Math.min(least, ...bars.filter((b) => Math.abs(b.height - body.height) < 0.3).map((b) => far(body, b)));
  }
  return { body, least, held };
}

describe('one who stands in his way', () => {
  it('is as long as the two of them, half of it each: legs and all', () => {
    expect(GUARD_NUMBERS.wards.room).toBe(0.5);
    expect(ROOM).toBeCloseTo(LONG, 6);
  });

  it('he doesn’t get through her, straight at her or a little to the side, on a slow phone either', () => {
    for (const dt of [1 / 60, 1 / 30, 0.05, 0.1]) for (const x of [0, 0.02, 0.3, -0.4]) {
      const { least, held, body } = runs(-4, x, [bar(0, 0)], 2.5, dt);
      expect(least, `${dt} ${x}`).toBeGreaterThan(ROOM - 1e-3);
      expect(held).toBeGreaterThan(0);
      // Straight at her he stays there. Ever so little to the side he slides round her, and on: one alone shuts nothing.
      expect(body.at.wz - OZ > 0, `${dt} ${x}`).toBe(x !== 0);
    }
  });

  it('two who stand close shut the way between them, and with room between them he goes through', () => {
    expect(runs(-4, 0.01, [bar(-0.8 * ROOM, 0), bar(0.8 * ROOM, 0)]).body.at.wz - OZ).toBeLessThan(0);
    expect(runs(-4, 0.01, [bar(-1.2 * ROOM, 0), bar(1.2 * ROOM, 0)]).body.at.wz - OZ).toBeGreaterThan(3);
  });

  it('she walks him off: he is set down beside her, however long he only stands there', () => {
    const { surface } = place([]), body = newBody('worker', spot(0.3, 0), 0);
    for (let z = -2; z < 2; z += 0.1) {
      heldOff(body, { at: body.at, height: body.height }, LONG, [bar(0.25, z)], surface);
      expect(far(body, bar(0.25, z))).toBeGreaterThan(ROOM - 1e-3);
    }
    expect(Math.abs(body.at.wz - OZ) + Math.abs(body.at.wx - OX - 0.3)).toBeGreaterThan(0.2);
    expect(body.height).toBe(0);
  });

  it('bars the way to somebody, and not the way from there: whoever has got through gets out again, and three are no cage', () => {
    const { surface } = place([]), her = { at: spot(0, 0), height: 0 }, all = [0, 145, 215].map((d) => bar(0.7 * Math.sin((d * Math.PI) / 180), 0.7 * Math.cos((d * Math.PI) / 180), 0, her)), body = newBody('worker', spot(0, -4), 0);
    const goes = (way: number, bars: readonly Bar[]): number => {
      for (let t = 0; t < 1; t += 1 / 60) {
        const was = { at: body.at, height: body.height };
        stepAnt(body, push(0, way, { pace: RUSH }), surface, DEFAULT_SETTINGS, 1 / 60);
        heldOff(body, was, LONG, bars, surface);
      }
      return body.at.wz - OZ;
    };
    // From outside he comes no nearer than between two of them.
    expect(goes(1, all)).toBeLessThan(-0.6);
    Object.assign(body, { at: spot(0, 0.2), height: 0 });
    // From inside he goes out right through the one who stands there, as soon as he turns away from her.
    expect(goes(1, all)).toBeGreaterThan(3);
    // And whoever walks him out pushes him, for she is nearer to her than he is.
    Object.assign(body, { at: spot(0, 0.5), height: 0 });
    for (let z = 0.1; z < 1; z += 0.05) heldOff(body, { at: body.at, height: 0 }, LONG, [bar(0, z, 0, her), all[0]], surface);
    expect(body.at.wz - OZ).toBeGreaterThan(0.95 + ROOM - 0.02);
  });

  it('is in nobody’s way who is far off, in the air, or on the other side of a leaf', () => {
    const { surface } = place([]), body = newBody('worker', spot(3, 0), 0), at = { ...body.at };
    expect(heldOff(body, { at: body.at, height: 0 }, LONG, [bar(0, 0)], surface)).toBe(false);
    expect(body.at).toEqual(at);
    Object.assign(body, { at: spot(0.1, 0), mode: 'air' });
    expect(heldOff(body, { at: spot(0.1, -0.2), height: 0 }, LONG, [bar(0, 0)], surface)).toBe(false);
    // She stands on a leaf as thick as she is high, he goes along under it on the ground.
    expect(runs(-4, 0, [bar(0, 0, 0.5)]).held).toBe(0);
  });

  it('sets him on what is really there: up against a stone he stands on the stone, and never in it', () => {
    const ground = place([pebble(0.9, 0.1, 0, 0.6, 0.5, 0.6)]), { body } = runs(-3, 0.35, [bar(-0.05, 0.1)], 1.5, 1 / 60, ground), hit = { distance: 0, normal: v3(), kind: 'soil' as const };
    expect(Math.abs(ground.surface.nearest(body.at, body.height, hit).distance)).toBeLessThan(0.02);
    const edge = place([slab(0, 1, 0, 1, 0.05, 6)]), on = newBody('worker', spot(0.8, 0), 1.05);
    heldOff(on, { at: spot(0.8, -0.1), height: 1.05 }, LONG, [bar(0.6, 0, 1.05)], edge.surface);
    expect(Math.abs(edge.surface.nearest(on.at, on.height, hit).distance)).toBeLessThan(0.06);
  });
});

describe('what is after somebody', () => {
  const seen = (id: string, x: number, more: Partial<SeenAnt> = {}): SeenAnt => ({ id, kind: 'worker', growth: 1, pose: { at: spot(x, 0), height: 0, up: v3(0, 1, 0), forward: v3(1, 0, 0), mode: 'surface', speed: 16 }, ...more });

  it('is whoever the host has named and is there, with how far he reaches and how hard he bites', () => {
    const a = new Attackers(), look = (names: readonly string[], ants: readonly SeenAnt[]) => a.look(names, ants, 'a1', 0.12, DEFAULT_SETTINGS, 0.05);
    expect(look([], [seen('a2', 1)])).toHaveLength(0);
    const [one, ...more] = look(['a2', 'g:a2:1', 'a9'], [seen('a2', 1), seen('a3', 2), seen('g:a2:1', 3, { kind: 'soldier' })]);
    expect(more.map((t) => t.name)).toEqual(['g:a2:1']);
    expect(one).toMatchObject({ name: 'a2', after: 'a1', length: LONG, reach: reachOf('bite', LONG), danger: 1, late: 0.12 });
    expect(more[0].danger).toBeCloseTo(statOf('soldier', 'bite'), 6);
    // By her species too, and by how grown she is.
    expect(look(['a2'], [seen('a2', 1, { speciesId: 'solenopsis-invicta', growth: 0.3 })])[0].danger).toBeCloseTo(statOf({ kind: 'worker', growth: 0.3, speciesId: 'solenopsis-invicta' }, 'bite'), 6);
    expect(look(['a2'], [])).toHaveLength(0);
  });

  it('how he gets on is seen, and not taken from his legs: one who is held off runs and stays where he is', () => {
    const a = new Attackers(), dt = 1 / 60;
    let x = 0;
    for (let i = 0; i < 60; i += 1) a.look(['a2'], [seen('a2', x += 8 * dt)], 'a1', 0, DEFAULT_SETTINGS, dt);
    expect(a.look(['a2'], [seen('a2', x += 8 * dt)], 'a1', 0, DEFAULT_SETTINGS, dt)[0].going.x).toBeCloseTo(8, 1);
    for (let i = 0; i < 60; i += 1) a.look(['a2'], [seen('a2', x)], 'a1', 0, DEFAULT_SETTINGS, dt);
    expect(Math.abs(a.look(['a2'], [seen('a2', x)], 'a1', 0, DEFAULT_SETTINGS, dt)[0].going.x)).toBeLessThan(0.01);
    // Put somewhere else he hasn't run there.
    expect(a.look(['a2'], [seen('a2', x + 100)], 'a1', 0, DEFAULT_SETTINGS, dt)[0].going.x).toBe(0);
  });
});

describe('between two players', () => {
  const WORKER = { health: 550, bite: 12 }, points = { health: 74, bite: 50, stamina: 25 };

  it('half of what points add counts, and nothing else is touched', () => {
    expect(numbers.between.points).toBe(0.5);
    expect([between(1), between(1.5), between(2)]).toEqual([1, 1.25, 1.5]);
    for (const id of ['health', 'bite'] as const) {
      expect(trainedAgainst({ points: {} }, id)).toBe(1);
      expect(trainedAgainst({ points }, id) - 1).toBeCloseTo((trained({ points }, id) - 1) / 2, 10);
      // It asks for points and for nothing besides: not for a level, a caste, a species or how grown she is.
      expect(trainedAgainst({ points, level: 150, caste: 'soldier', growth: 0.3, speciesId: 'solenopsis-richteri' } as never, id)).toBe(trainedAgainst({ points }, id));
    }
  });

  it('comes to one number for a bite: with it, on the one bar of health there is, she dies as late as if half of both had counted', () => {
    expect(bitesFor({ points: {} }, { points: {} })).toBe(1);
    for (const [her, him] of [[points, {}], [{}, points], [points, points], [points, { health: 10 }]] as const) {
      const bite = biteOf({ kind: 'worker', growth: 1, points: her }), health = mostOf({ caste: 'worker', growth: 1, points: him }, 'health');
      const share = (bite * bitesFor({ points: her }, { points: him })) / health, half = (WORKER.bite * trainedAgainst({ points: her }, 'bite')) / (WORKER.health * trainedAgainst({ points: him }, 'health'));
      expect(share).toBeCloseTo(half, 10);
    }
  });
});
