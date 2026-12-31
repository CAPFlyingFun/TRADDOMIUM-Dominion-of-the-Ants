/** The grass spider at her funnel (`hunters/mind/FunnelMind.ts`, her row in `data/hunters.json`): she waits in its mouth, feels every step on her sheet, drums, rushes out, bites and drags her catch in, and backs away down her tube and out of its back door when it gets too much for her. On a real funnel web, with the real snare. */
import { describe, expect, it } from 'vitest';
import { HUNTERS, LEAST_SIGN, SIGNS } from '../../src/game/hunters/acts';
import { mindOf } from '../../src/game/hunters/mind/make';
import { FunnelMind } from '../../src/game/hunters/mind/FunnelMind';
import { v3 } from '../../src/game/vec';
import { SHEET } from '../../src/game/webs/sheet';
import { FunnelStage, N, walks, type Walker } from './funnelRig';
import { AT } from './websSites';

const A = 'a1', FLY = { pulls: 0.73, weighs: 4.9, wings: true, round: 0.36 }, SOLDIER = { pulls: 1.63, weighs: 3.9, wings: false, round: 0.33 };
/** A grown Worker on the sheet as far from the funnel as it goes, who walks toward its middle at a Worker's pace on silk. */
const visitor = (s: FunnelStage, pace = 4.4): Walker => {
  const from = s.far, one = s.puts(A, from);
  walks(one, AT.x - from.x, AT.z - from.z, pace);
  return one;
};
const far = (s: FunnelStage, { seen }: Walker): number => Math.hypot(seen.at.wx - s.sheet.mouth.x, seen.at.wz - s.sheet.mouth.z);

describe('the grass spider at her funnel', () => {
  it('has a mind of her own, for hers is a web she runs on', () => {
    const s = new FunnelStage();
    expect(s.mind).toBeInstanceOf(FunnelMind);
    expect(mindOf({ ...s.mind.seat, lodge: undefined })).toBeInstanceOf(FunnelMind);
    expect(SIGNS['grass-spider']).toBe('drums');
    expect(HUNTERS['grass-spider'].acts.drums).toBeGreaterThanOrEqual(LEAST_SIGN);
  });

  it.each([1, 2, 3, 5])('waits in the mouth of her funnel, a little way down it and facing out, by day and by night: web %i', (seed) => {
    const s = new FunnelStage({ seed }).plays(3), { at, height, forward, act } = s.mind.moved, { mouth, out, wide } = s.sheet;
    expect(act).toBe('sits');
    expect(s.mind.tells.doing).toBe('rests');
    // In the mouth: no farther from its middle than it is wide, and under the sheet there, but no deeper than she is long.
    expect(Math.hypot(at.wx - mouth.x, at.wz - mouth.z)).toBeLessThan(1.1 * wide[0]);
    expect(height).toBeLessThan(mouth.y + 0.1);
    expect(height).toBeGreaterThan(mouth.y - 1.4);
    expect(forward.x * out.x + forward.z * out.z).toBeGreaterThan(0);
    expect(forward.y).toBeGreaterThan(0);
    expect(s.mind.isCalm).toBe(true);
    expect(s.mind.threat).toBeNull();
  });

  it('has nothing to do with whoever passes under her sheet or beside it', () => {
    // Under it on the side away from the funnel: whoever walks in at its back door is in her tube.
    const s = new FunnelStage({ hunger: 1 }), { out } = s.sheet, under = s.puts('u', v3(AT.x + out.x * 4 - out.z * 12, s.low, AT.z + out.z * 4 + out.x * 12)), beside = s.puts('b', v3(AT.x + out.x * s.web.across - out.z * 20, s.low, AT.z + out.z * s.web.across + out.x * 20));
    walks(under, out.z, -out.x, 8);
    walks(beside, out.z, -out.x, 8);
    s.plays(4);
    // She may turn to what brushes the threads her sheet is pegged with. No more.
    expect(s.acts.map(({ act }) => act).filter((act) => act !== 'sits' && act !== 'watches')).toEqual([]);
    expect(s.mind.after).toBeNull();
    expect(s.blows).toEqual([]);
  });

  it('feels steps on her sheet: she turns to them, comes up, drums for all to see, and only then rushes out', () => {
    for (const seed of [1, 2, 3]) {
      const s = new FunnelStage({ seed }), her = visitor(s);
      expect(s.until(() => s.mind.moved.act === 'watches', 3)).toBe(true);
      expect(s.until(() => s.mind.moved.act === 'drums', 6)).toBe(true);
      const signed = s.t;
      expect(s.mind.after).toBe(A);
      expect(s.mind.threat?.after).toBe(A);
      expect(s.until(() => s.mind.moved.act === 'darts', 2)).toBe(true);
      expect(s.t - signed).toBeGreaterThanOrEqual(HUNTERS['grass-spider'].acts.drums! - 0.02);
      // Before that nothing of hers has touched anybody, and she hasn't left her funnel.
      expect(s.blows).toEqual([]);
      expect(far(s, her)).toBeGreaterThan(2);
      expect(s.until(() => s.blows.length > 0, 2)).toBe(true);
      expect(s.blows[0]).toMatchObject({ on: A, attack: 'bite' });
      expect(s.blows[0].t - signed).toBeGreaterThan(1.2);
    }
  });

  it('doesn’t come for one who creeps, nor for a hatchling’s light feet unless she is starving', () => {
    const creeps = new FunnelStage({ hunger: 0.7 });
    visitor(creeps, 4.4 * 0.3);
    // Snare.meets is told how hard she goes on: of one who creeps, a third.
    const real = creeps.snare.meets.bind(creeps.snare);
    creeps.snare.meets = (who, body, moment, dt) => real(who, body, { ...moment, wants: moment.wants * 0.3 }, dt);
    creeps.plays(12);
    expect(creeps.mind.after).toBeNull();
    expect(creeps.acts.some(({ act }) => act === 'drums')).toBe(false);
    const light = { pulls: 0.3, weighs: 0.27, wings: false, round: 0.14 };
    for (const [hunger, comes] of [[0.5, false], [1, true]] as const) {
      const s = new FunnelStage({ hunger }), from = s.far, one = s.puts(A, from, { length: 0.25, counts: 0.3 }, light);
      walks(one, AT.x - from.x, AT.z - from.z, 2.4);
      expect(s.until(() => s.mind.moved.act === 'drums', 6), String(hunger)).toBe(comes);
    }
  });

  it('listens when it has grown quiet out there, and goes back in after a while', () => {
    const s = new FunnelStage(), her = visitor(s);
    expect(s.until(() => s.mind.after === A, 5)).toBe(true);
    her.pace = 0;
    s.plays(0.8);
    expect(s.mind.nears).toBe('listens');
    s.plays(N.plucks + 1.5);
    expect(s.mind.after).toBeNull();
    expect(s.acts.some(({ act }) => act === 'drums')).toBe(false);
    expect(s.blows).toEqual([]);
    expect(s.until(() => s.mind.moved.act === 'sits', 3)).toBe(true);
    // And leaves her alone for a while, though she goes on.
    her.pace = 4.4;
    s.plays(2.5);
    expect(s.mind.after).toBeNull();
  });

  it('rushes to where somebody will be if she goes on as she goes: one who walks on is caught, and one who steps aside in time is missed', () => {
    let caught = 0, missed = 0;
    for (const seed of [1, 2, 3, 5, 8]) {
      const on = new FunnelStage({ seed });
      visitor(on);
      on.until(() => on.blows.length > 0 || on.mind.moved.act === 'stands', 12);
      if (on.blows.length > 0) caught += 1;
      const s = new FunnelStage({ seed }), her = visitor(s);
      s.until(() => s.mind.moved.act === 'darts', 12);
      // Square to the line from the funnel to her, as fast as a Worker runs on silk, and back the way she came rather than on.
      const { mouth } = s.sheet, x = her.seen.at.wx - mouth.x, z = her.seen.at.wz - mouth.z, side = z * her.way[0] - x * her.way[1] >= 0 ? -1 : 1;
      walks(her, z * side, -x * side, 8.8);
      s.until(() => s.blows.length > 0 || s.mind.moved.act === 'stands', 3);
      if (s.blows.length === 0) {
        missed += 1;
        // After a miss she stands out there on her sheet, open, and then goes home.
        const stood = s.t;
        expect(s.mind.moved.act).toBe('stands');
        s.until(() => s.mind.moved.act !== 'stands', 3);
        expect(s.t - stood).toBeGreaterThan(N.misses[0] - 0.05);
      }
      expect(s.farthest).toBeGreaterThan(2);
    }
    expect(caught).toBeGreaterThanOrEqual(4);
    expect(missed).toBeGreaterThanOrEqual(4);
  });

  it('never leaves her sheet for anybody: past its rim she doesn’t go', () => {
    for (const seed of [1, 2, 3]) {
      const s = new FunnelStage({ seed, hunger: 1 }), from = s.far, her = s.puts(A, from);
      // Round and round near the rim, and then off it.
      walks(her, AT.x - from.x, AT.z - from.z, 4.4);
      s.plays(1.2);
      walks(her, from.x - AT.x, from.z - AT.z, 8.8);
      let always = true;
      s.plays(8, () => { always &&= s.isOnHerWeb; });
      expect(always, String(seed)).toBe(true);
      expect(s.mind.moved.height).toBeGreaterThan(s.low + 1);
    }
  });

  it('bites, drags whom she has caught into her funnel, lets go of her there and backs away while her venom works', () => {
    const s = new FunnelStage({ seed: 2 }), her = visitor(s);
    expect(s.until(() => s.blows.length > 0, 12)).toBe(true);
    const bitten = s.t, [blow] = s.blows;
    expect(blow.effects.map(({ id }) => id).sort()).toEqual(['slowed', 'venom']);
    expect(blow.flung).toBeNull();
    her.pace = 0;
    expect(s.until(() => s.mind.moved.act === 'drags', 1)).toBe(true);
    expect(s.mind.holds).toBe(A);
    expect(s.until(() => s.mind.holds === null, N.hauls + 0.5)).toBe(true);
    // She is in the mouth of the funnel now, where the spider has dragged her.
    expect(far(s, her)).toBeLessThan(1.6 * s.sheet.wide[0]);
    expect(her.seen.height).toBeLessThan(s.sheet.mouth.y + 0.2);
    expect(s.until(() => s.mind.moved.act === 'creeps', 0.5)).toBe(true);
    // For so long she is left alone: no second bite before that, and none without a second sign.
    s.until(() => s.blows.length > 1, 12);
    if (s.blows.length > 1) {
      expect(s.blows[1].t - bitten).toBeGreaterThan(N.after[0] + HUNTERS['grass-spider'].acts.drums!);
      expect(s.acts.filter(({ act, t }) => act === 'drums' && t > bitten).length).toBeGreaterThan(0);
    }
  });

  it('takes a fly that has come down on her sheet, carries it into her funnel and eats it there', () => {
    const s = new FunnelStage({ hunger: 0.8 }), at = s.far, hunger = s.mind.hunger;
    s.puts('i:housefly:1.1.0', at, { what: 'housefly', counts: 0, length: 0.65 }, FLY);
    // It has come down there, and buzzes.
    const fly = s.all[0];
    walks(fly, 1, 0, 0.6);
    expect(s.until(() => s.taken.length > 0, 10)).toBe(true);
    expect(s.blows).toEqual([]);
    expect(s.mind.carries?.what).toBe('housefly');
    expect(s.until(() => s.mind.moved.act === 'drags', 1)).toBe(true);
    expect(s.until(() => s.mind.tells.doing === 'eats' && s.mind.moved.act === 'stands', 4)).toBe(true);
    expect(s.sheet.downAt(s.mind.moved.at.wx, s.mind.moved.height + 0.3, s.mind.moved.at.wz)).not.toBeNull();
    s.plays(30);
    expect(s.mind.hunger).toBeLessThan(hunger - 0.1);
  });

  it('lets a fly sit there when she is full', () => {
    const s = new FunnelStage({ hunger: 0.05 }), fly = s.puts('i:housefly:1.1.0', s.far, { what: 'housefly', counts: 0, length: 0.65 }, FLY);
    walks(fly, 1, 0, 0.6);
    s.plays(8);
    expect(s.taken).toEqual([]);
  });

  it('begins with no ant when the world says that nobody begins a fight, and takes a fly all the same', () => {
    const s = new FunnelStage({ temper: 0, hunger: 0.9 });
    visitor(s);
    s.plays(8);
    expect(s.blows).toEqual([]);
    expect(s.acts.some(({ act }) => act === 'drums')).toBe(false);
    const fly = s.puts('i:housefly:1.1.0', s.far, { what: 'housefly', counts: 0, length: 0.65 }, FLY);
    walks(fly, 1, 0, 0.6);
    expect(s.until(() => s.taken.length > 0, 10)).toBe(true);
  });

  it('keeps deep in her tube from somebody who is too strong for her, or in too strong company', () => {
    const s = new FunnelStage({ hunger: 0.6 }), from = s.far;
    for (let i = 0; i < 4; i += 1) walks(s.puts(`s${i}`, v3(from.x + 0.6 * i, from.y, from.z), { counts: 1.9, length: 0.6 }, SOLDIER), AT.x - from.x, AT.z - from.z, 0.5);
    s.plays(6);
    expect(s.blows).toEqual([]);
    expect(s.acts.some(({ act }) => act === 'drums')).toBe(false);
    expect(s.mind.tells.doing).toBe('flees');
    expect(s.sheet.downAt(s.mind.moved.at.wx, s.mind.moved.height + 0.3, s.mind.moved.at.wz)).toBeGreaterThan(N.lurks + 1);
  });

  it('badly hurt she backs away down her tube, her fangs toward its mouth, and out of its back door onto the ground', () => {
    const s = new FunnelStage({ seed: 2 }), { sheet } = s, [door] = sheet.tube.slice(-1);
    visitor(s);
    s.until(() => s.mind.moved.act === 'watches', 5);
    s.health = 0.3;
    expect(s.until(() => s.mind.moved.act === 'creeps', 1)).toBe(true);
    const { forward, at } = s.mind.moved;
    s.plays(0.1);
    // Backwards: she faces up the tube and goes down it.
    expect(forward.x * sheet.out.x + forward.z * sheet.out.z).toBeGreaterThan(0);
    expect((s.mind.moved.at.wx - at.wx) * sheet.out.x + (s.mind.moved.at.wz - at.wz) * sheet.out.z).toBeLessThan(0);
    expect(s.mind.tells.doing).toBe('flees');
    expect(s.until(() => Math.abs(s.mind.moved.height - s.low) < 0.3 && s.mind.moved.up.y > 0.97, 3)).toBe(true);
    expect(s.isOnHerWeb).toBe(false);
    expect(Math.hypot(s.mind.moved.at.wx - door.x, s.mind.moved.at.wz - door.z)).toBeLessThan(2.5);
    expect(s.blows).toEqual([]);
    // When it is quiet she climbs in again, and waits where she waited.
    s.all.length = 0;
    s.health = 0.6;
    expect(s.until(() => s.mind.moved.act === 'sits', N.pauses + 12)).toBe(true);
    expect(s.mind.moved.height).toBeGreaterThan(s.low + 2);
  });

  it('bitten by somebody she doesn’t fight, or can’t get at, she gets away the same way', () => {
    let away = 0, back = 0;
    for (let n = 0; n < 12; n += 1) {
      const s = new FunnelStage({ n, hunger: 0.2 }), her = s.puts(A, s.sheet.lip, {});
      s.plays(0.5);
      s.mind.bitten(A, 'front', 0.02);
      her.seen.at = her.seen.at;
      s.plays(0.4, () => { if (s.mind.tells.doing === 'defends' || s.mind.after === A) back += 0; });
      if (s.mind.tells.doing === 'flees') away += 1;
      else if (s.until(() => s.mind.moved.act === 'drums', 3)) back += 1;
    }
    // Some fight back and most get away, by what each of them is like (`defends` in her row of `data/habits.json`).
    expect(away).toBeGreaterThanOrEqual(5);
    expect(back).toBeGreaterThanOrEqual(2);
    expect(away + back).toBe(12);
    // And one who bites her from the air she can't get at: off she is.
    const s = new FunnelStage({ n: 3 }), { at, height } = s.mind.moved;
    s.puts(A, v3(at.wx, height + 1.2, at.wz), { flies: true, what: 'ant-winged' });
    s.plays(0.5);
    s.mind.bitten(A, 'front', 0.02);
    s.plays(0.3);
    expect(s.mind.tells.doing).toBe('flees');
  });

  it('off her sheet she is after nobody, and slow', () => {
    const s = new FunnelStage({ seed: 2, hunger: 1 });
    s.health = 0.3;
    expect(s.until(() => Math.abs(s.mind.moved.height - s.low) < 0.3 && s.mind.moved.up.y > 0.97, 6)).toBe(true);
    s.plays(0.2);
    s.health = 0.5;
    const { at } = s.mind.moved, by = s.puts(A, v3(at.wx + 3, s.low, at.wz));
    walks(by, -1, 0, 1);
    let fastest = 0;
    s.plays(3, () => { fastest = Math.max(fastest, s.mind.moved.speed); });
    expect(s.blows).toEqual([]);
    expect(s.mind.after).toBeNull();
    expect(fastest).toBeLessThan(N.walks * 1.3);
  });

  it('knocked out she lies where it came over her, in her funnel or out on her sheet, until she wakes up, and is there again for whoever comes back', () => {
    const spot = ({ mind: { moved: { at, height } } }: FunnelStage): readonly number[] => [at.wx, height, at.wz], off = (a: readonly number[], b: readonly number[]): number => Math.hypot(...a.map((v, i) => v - b[i]));
    for (const isOut of [false, true]) {
      const s = new FunnelStage({ hunger: 1 }).plays(2);
      if (isOut) {
        visitor(s);
        expect(s.until(() => s.mind.moved.act === 'darts', 12)).toBe(true);
        s.plays(0.25);
      }
      const was = spot(s);
      s.mind.knocked();
      s.plays(40);
      expect([s.mind.moved.act, s.mind.after]).toEqual(['sleeps', null]);
      expect(off(spot(s), was)).toBeLessThan(0.6);
      expect(s.mind.moved.height).toBeGreaterThan(s.low + 0.5);
      const t = new FunnelStage(), mind = mindOf({ ...s.mind.seat, now: { at: s.mind.moved.at, height: s.mind.moved.height } });
      Object.assign(t, { mind });
      mind.knocked();
      t.plays(3);
      expect(t.mind.moved.act).toBe('sleeps');
      expect(off(spot(t), spot(s))).toBeLessThan(0.8);
      s.mind.rouses();
      s.plays(1);
      expect(s.mind.moved.act).not.toBe('sleeps');
    }
  });

  it('killed on her sheet she comes down, and lies dead on the ground under it', () => {
    const s = new FunnelStage({ seed: 3 });
    visitor(s);
    s.until(() => s.mind.moved.act === 'darts', 12);
    s.plays(0.15);
    s.health = 0;
    s.mind.dies();
    s.plays(3);
    expect(s.mind.isDead).toBe(true);
    expect(s.mind.moved.act).toBe('lies');
    expect(s.mind.moved.height).toBeCloseTo(s.low, 1);
    expect(s.mind.holds).toBeNull();
  });

  it('is slower than nobody on her sheet: no ant there is a third as fast', () => {
    expect(N.rushes).toBe(39);
    expect(16 * (1 - SHEET.slows)).toBeLessThan(N.rushes / 3);
    expect(N.walks).toBeLessThan(N.rushes / 5);
  });
});
