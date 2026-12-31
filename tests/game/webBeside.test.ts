/** Who lives in a web beside a trunk (`hunters/mind/Beside.ts`): no part of her body is ever in it, and knocked out she stays up there, wherever that comes over her (Joshua, 2026-12-31). */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import type { SurfaceHit, SurfaceWorld } from '../../src/game/ground/surface';
import { newHit } from '../../src/game/ground/surface';
import type { HunterKey, Moved } from '../../src/game/hunters/contract';
import { KINDS, SCALES } from '../../src/game/hunters/kinds';
import { BALLS, Beside } from '../../src/game/hunters/mind/Beside';
import { mindOf } from '../../src/game/hunters/mind/make';
import { Moves } from '../../src/game/hunters/moves';
import { Floor } from '../../src/game/hunters/feet';
import { v3 } from '../../src/game/vec';
import { FLOOR, WebStage } from './webRig';

const SPECIES = Object.keys(BALLS) as HunterKey[];
/** Flat ground, and a trunk that fills everything east of there. */
const trunkFrom = (x: number, low = FLOOR): SurfaceWorld => ({
  groundAt: () => low, waterAt: () => null,
  nearest: ({ wx }, y, out: SurfaceHit) => (x - wx < y - low ? Object.assign(out, { distance: x - wx, normal: v3(-1, 0, 0), kind: 'wood' }) : Object.assign(out, { distance: y - low, normal: v3(0, 1, 0), kind: 'soil' })),
});
/** She is near, as a mind has it when somebody is. */
const near = (s: WebStage): WebStage => {
  s.mind.minds(true);
  return s;
};
const spot = (s: WebStage): readonly number[] => [s.mind.moved.at.wx, s.mind.moved.height, s.mind.moved.at.wz];
const between = (a: readonly number[], b: readonly number[]): number => Math.hypot(...a.map((v, i) => v - b[i]));

describe('beside a trunk', () => {
  it.each(SPECIES)('the balls stand for the body of the %s as it hangs or sits there', (species) => {
    const kind = KINDS[species], moves = new Moves(kind, 'i:x', SCALES[species]), up = species === 'orb-weaver' ? v3(0, 1, 0) : v3(0, -1, 0), empty = new Floor({ nearest: (_at, _h, out) => Object.assign(out, { distance: Infinity }) });
    const m: Moved = { name: 'i:x', species, size: 1, at: world(0, 0), height: 0, up, forward: v3(0, 0, 1), speed: 0, act: species === 'orb-weaver' ? 'sits' : 'hangs', since: 5, along: 0, looks: null, weary: 0 };
    for (let i = 0; i < 90; i += 1) moves.step(m, empty, 1 / 30, empty);
    const out = new Float64Array(3), { rig, frame: { size } } = moves;
    kind.eggs.forEach(({ on, at, r }) => {
      rig.carry(on, at[0], at[1], at[2], out);
      // Whatever is seen of her is in one of the balls, but for a little.
      const least = Math.min(...BALLS[species]!.map(([high, ahead, round]) => Math.hypot(out[0] * size, out[1] * size - high, out[2] * size - ahead) + Math.min(...r) * size - round));
      expect(least).toBeLessThan(0.2);
    });
  });

  it('is held off it as far as she is thick, whichever way she faces, and no farther than that', () => {
    const size = 1.2, beside = new Beside('black-widow', size), ground = trunkFrom(10, -100);
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1]]) {
      beside.leaves();
      const { x: off, y, z: aside } = beside.keeps(ground, v3(9.8, 0, 0), v3(0, -1, 0), v3(x, 0, z), true, 1 / 60);
      const nearest = Math.min(...BALLS['black-widow']!.map(([, ahead, round]) => 10 - (9.8 + off + x * ahead * size) - round * size));
      expect(nearest).toBeGreaterThan(0);
      expect(nearest).toBeLessThan(0.4);
      expect([y, aside]).toEqual([0, 0]);
    }
    // In the open, and with nobody near, nothing is done.
    beside.leaves();
    expect(beside.keeps(ground, v3(0, 0, 0), v3(0, -1, 0), v3(0, 0, 1), true, 1 / 60)).toEqual(v3());
    expect(new Beside('black-widow', size).keeps(ground, v3(9.8, 0, 0), v3(0, -1, 0), v3(1, 0, 0), false, 1 / 60)).toEqual(v3());
  });

  it('asks now and then while she stays where she is', () => {
    let asked = 0;
    const ground = trunkFrom(10, -100), counting: SurfaceWorld = { ...ground, nearest: (at, h, out) => { asked += 1; return ground.nearest(at, h, out); } }, beside = new Beside('black-widow', 1);
    for (let i = 0; i < 600; i += 1) beside.keeps(counting, v3(9.8, 0, 0), v3(0, -1, 0), v3(0, 0, 1), true, 1 / 60);
    expect(asked).toBeLessThan(60);
  });

  it('she who falls beside it comes down on the ground before it', () => {
    const s = near(new WebStage({ light: 1 })).plays(2), x = s.mind.moved.at.wx + 0.1;
    Object.assign(s, { ground: trunkFrom(x) });
    s.mind.dies();
    s.plays(3);
    expect(s.act).toBe('lies');
    expect(x - s.mind.moved.at.wx).toBeGreaterThan(0.3);
    expect(Math.abs(s.mind.moved.height - FLOOR)).toBeLessThan(0.1);
    expect(trunkFrom(x).nearest(s.mind.moved.at, s.mind.moved.height + 0.4, newHit()).distance).toBeGreaterThan(0.2);
  });
});

describe('knocked out in her web', () => {
  it.each(['black-widow', 'cellar-spider', 'orb-weaver'] as const)('the %s stays where she hangs until she wakes up, and goes on as before', (species) => {
    const s = near(new WebStage({ species, pattern: species === 'black-widow' ? 'tangle' : species === 'orb-weaver' ? 'wheel' : 'loose', light: 0 })).plays(3), was = spot(s);
    s.mind.knocked();
    s.plays(60);
    expect(s.act).toBe('sleeps');
    expect(between(spot(s), was)).toBeLessThan(0.3);
    expect(s.mind.web).not.toBeNull();
    s.mind.rouses();
    s.plays(4);
    expect(s.act).not.toBe('sleeps');
    expect(s.mind.web).not.toBeNull();
  });

  it('in the middle of coming for somebody she lets her be, and hangs there', () => {
    const s = near(new WebStage({ hunger: 0.9 })).plays(3), her = s.trips('a1', 3);
    s.until(() => s.mind.nears === 'comes', 40, () => { (s.snare.shakes as unknown[]).push({ web: s.snare.name, at: v3(her.seen.at.wx, her.seen.height, her.seen.at.wz), hard: 0.55, who: 'a1' }); });
    s.plays(0.4);
    const was = spot(s), blows = s.blows.length;
    s.mind.knocked();
    s.plays(30);
    expect([s.act, s.mind.after, s.blows.length]).toEqual(['sleeps', null, blows]);
    expect(between(spot(s), was)).toBeLessThan(0.5);
  });

  it('falls to the ground when all that holds her is torn', () => {
    const s = near(new WebStage()).plays(2);
    s.mind.knocked();
    s.plays(2);
    for (let i = 0; i < s.web.from.length; i += 1) s.snare.falls(i);
    s.plays(3);
    expect(s.act).toBe('sleeps');
    expect(s.mind.web).toBeNull();
    expect(Math.abs(s.mind.moved.height - FLOOR)).toBeLessThan(0.1);
  });

  it('is where it came over her when somebody comes back: up in her web, or on the ground', () => {
    const s = near(new WebStage()).plays(3), [x, y, z] = spot(s), back = (height: number, wx = x): WebStage => {
      const t = new WebStage(), mind = mindOf({ ...s.mind.seat, now: { at: world(wx, z), height } });
      Object.assign(t, { mind });
      mind.minds(true);
      mind.knocked();
      return t.plays(5);
    };
    const up = back(y), down = back(FLOOR, x + 30);
    expect(up.act).toBe('sleeps');
    expect(between(spot(up), [x, y, z])).toBeLessThan(0.5);
    expect(up.mind.web).not.toBeNull();
    expect(down.act).toBe('sleeps');
    expect(between(spot(down), [x + 30, FLOOR, z])).toBeLessThan(0.3);
  });
});
