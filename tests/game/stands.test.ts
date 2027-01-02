/** Somebody who has climbed onto an animal by herself, as the others see her (`control/Stands.ts`): at her place of it, and not trembling beside it. */
import { describe, expect, it } from 'vitest';
import { newAboard } from '../../src/game/control/Passenger';
import { readStands, SaysStands, Stander, type Stands } from '../../src/game/control/Stands';
import { HUNTER_KEYS } from '../../src/game/hunters/acts';
import { intoFrame, intoPart, limbsOf, partsOf, perchAt, perchIn, pointed } from '../../src/game/hunters/perches';
import { KINDS } from '../../src/game/hunters/kinds';
import { v3, type Vec3 } from '../../src/game/vec';
import { readAsk } from '../../src/game/life/happenings';
import { DT, far, Goer } from './climbRig';

const body = (p: Vec3, forward: Vec3) => ({ at: { wx: p.x, wz: p.z }, height: p.y, forward });

describe('somebody who stands on an animal', () => {
  it.each(HUNTER_KEYS)('a way of the world is the same one again once it has been told as a part of a %s has it', (key) => {
    const goer = new Goer(key), out = v3(), back = v3(), { x, y, z } = goer.moves.frame;
    for (let i = 0; i < 50; i += 1) goer.step(6, 2);
    for (let part = 0; part < partsOf(key); part += 1) {
      const way = v3(0.48, -0.6, 0.64);
      intoPart(goer.moves, part, way, out);
      pointed(goer.moves, part, out.x, out.y, out.z, back);
      const f = goer.moves.frame;
      expect(far(v3(f.x.x * back.x + f.y.x * back.y + f.z.x * back.z, f.x.y * back.x + f.y.y * back.y + f.z.y * back.z, f.x.z * back.x + f.y.z * back.y + f.z.z * back.z), way)).toBeLessThan(1e-3);
    }
    expect([x, y, z]).toHaveLength(3);
  });

  it('it is said at once, then only when she has gone farther on it, no more than four times a second, and every few seconds standing still', () => {
    const goer = new Goer('stag-beetle'), says = new SaysStands(), back = KINDS['stag-beetle'].eggs.at(-1)!, p = v3();
    let ms = 1e6;
    const run = (seconds: number, speed: number): number => {
      let said = 0;
      for (let t = 0; t < seconds; t += DT) {
        goer.step(5, 1);
        z += speed * DT;
        ms += DT * 1000;
        perchIn(goer.moves, perchAt(KINDS['stag-beetle'].eggs.length - 1, 0, back.at[1] + back.r[1], back.at[2] + z), p);
        if (says.step('o:1', goer.moves, body(p, goer.moves.frame.z), ms) !== undefined) said += 1;
      }
      return said;
    };
    let z = -0.4;
    expect(run(0.1, 0)).toBe(1);
    // The beetle goes and turns under her all the while: that is nothing new.
    expect(run(9, 0)).toBe(1);
    const walking = run(1, 0.6);
    expect(walking).toBeGreaterThanOrEqual(2);
    expect(walking).toBeLessThanOrEqual(4);
    expect(says.step(null, null, body(p, goer.moves.frame.z), ms)).toBeNull();
    expect(says.step(null, null, body(p, goer.moves.frame.z), ms)).toBeUndefined();
  });

  it('is drawn right at her place of it, whatever it does, on a leg as well, and goes from one place to the next without a jump', () => {
    const key = 'wolf-spider', goer = new Goer(key), one = new Stander(), is = newAboard(), q = v3(), was = v3(), leg = KINDS[key].eggs.length + 1, { long, r } = limbsOf(key)[0][1];
    let stands: Stands = { on: 'o:1', at: perchAt(leg, 0, r[0], long * 0.3), face: [0, 0, 1] }, most = 0, jump = 0;
    for (let i = 0; i < 600; i += 1) {
      goer.step(12, Math.sin(i / 40) * 2);
      if (i === 300) stands = { ...stands, at: perchAt(leg, 0, r[0], long * 0.3 + 0.15) };
      one.step(goer.moves, stands, false, DT, is);
      perchIn(goer.moves, stands.at, q);
      if (i < 300 || i > 400) most = Math.max(most, far(q, is.at));
      // Against the place she is on, for the leg itself goes.
      const off = v3(is.at.x - q.x, is.at.y - q.y, is.at.z - q.z);
      if (i > 300) jump = Math.max(jump, far(off, was));
      Object.assign(was, off);
    }
    expect(most).toBeLessThan(1e-3);
    expect(jump).toBeLessThan(0.04);
    expect(Math.hypot(is.up.x, is.up.y, is.up.z)).toBeCloseTo(1, 6);
    expect(Math.abs(is.up.x * is.forward.x + is.up.y * is.forward.y + is.up.z * is.forward.z)).toBeLessThan(1e-6);
    expect(intoFrame(goer.moves, is.at, q)).toBeDefined();
  });

  it('nothing but a place on somebody’s animal is read off the wire', () => {
    const good = { on: 'o:12', at: { part: 2, at: [0, 0.1, 0.2] }, face: [0, 0, 1] };
    expect(readAsk({ ask: 'stands', now: good })).toEqual({ ask: 'stands', now: good });
    expect(readAsk({ ask: 'stands', now: null })).toEqual({ ask: 'stands', now: null });
    for (const now of [{ ...good, on: 'i:ant:1.1:1' }, { ...good, at: { part: -1, at: [0, 0, 0] } }, { ...good, face: [0, 9, 0] }, { ...good, face: 'x' }, 7]) expect(readAsk({ ask: 'stands', now })).toBeNull();
    expect(readStands('o:12', null)).toBeNull();
  });
});
