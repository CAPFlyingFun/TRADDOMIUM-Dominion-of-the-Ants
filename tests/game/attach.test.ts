/** How she is on an animal: five words for it, what her feet hold on what skin, and whether her jaws catch hold (`fight/attach.ts`, `skins.ts`). */
import { describe, expect, it } from 'vitest';
import { ATTACHED, chanceOf, feetOf, FeetHold, lotOf, next, readSlip, restrains, type Ground, type Turn } from '../../src/game/fight/attach';
import { skinAt, SKINNED, skinOn, SKINS, SURFACES, type SkinId } from '../../src/game/fight/skins';
import { PLACES } from '../../src/game/fight/prey';
import { HUNTER_KEYS } from '../../src/game/hunters/acts';
import { zoneOf } from '../../src/game/hunters/places';
import { DEFAULT_SETTINGS, GRIP } from '../../src/game/settings';

const S = DEFAULT_SETTINGS, worker = { kind: 'worker', growth: 1 } as const, soldier = { kind: 'soldier', growth: 1 } as const, young = { kind: 'worker', growth: 0 } as const;
const lasts = (who: Parameters<typeof feetOf>[0], on: Ground, stamina = 1): number => {
  const feet = new FeetHold();
  for (let t = 0; t < 60; t += 1 / 60) {
    feet.step(who, stamina, on, S, 1 / 60);
    if (feet.isGone) return t;
  }
  return Infinity;
};
const on = (skin: SkinId, wild = 1, size = 1): Ground => ({ skin, wild, size });

describe('how she is on an animal', () => {
  it('goes from one to the other only by what happens to her', () => {
    const go = (...turns: Turn[]): string[] => turns.reduce<string[]>((all, t) => [...all, next(all[all.length - 1] as 'off', t)], ['off']);
    expect(go('stands', 'slips', 'catches', 'climbs', 'leaves')).toEqual(['off', 'feet', 'slips', 'jaws', 'feet', 'off']);
    expect(go('stands', 'slips', 'misses')).toEqual(['off', 'feet', 'slips', 'off']);
    // A sting leaves her as she was.
    expect(go('stands', 'shuts', 'opens')).toEqual(['off', 'feet', 'both', 'feet']);
    expect(go('stands', 'slips', 'catches', 'shuts', 'opens')).toEqual(['off', 'feet', 'slips', 'jaws', 'jaws', 'jaws']);
    // And what makes no sense changes nothing.
    expect([next('off', 'slips'), next('off', 'climbs'), next('feet', 'misses')]).toEqual(['off', 'off', 'feet']);
  });

  it('holds no animal back, whichever it is', () => {
    expect(ATTACHED.map(restrains)).toEqual(ATTACHED.map(() => false));
  });
});

describe('what there is to hold on to', () => {
  it('is known for every part of every kind that can be bitten', () => {
    for (const key of [...HUNTER_KEYS, 'earthworm', 'housefly', 'aphid']) expect(SKINNED, key).toContain(key);
    for (const key of HUNTER_KEYS) for (let place = 1; place < PLACES[key] - 1; place += 1) expect(SKINS[skinAt(key, place)], `${key} ${place}`).toBeDefined();
    for (const row of SKINNED) for (const skin of Object.values(SURFACES.kinds[row])) expect(SKINS[skin], row).toBeDefined();
  });

  it('is poor on a beetle’s shell and good at its waist, and the other way round for feet on a spider', () => {
    const at = (key: 'stag-beetle' | 'wolf-spider', zone: string): SkinId => skinAt(key, Array.from({ length: PLACES[key] - 2 }, (_, i) => i + 1).find((p) => zoneOf(key, p) === zone) as number);
    expect([at('stag-beetle', 'back'), at('stag-beetle', 'weak'), at('stag-beetle', 'legs'), at('wolf-spider', 'back')]).toEqual(['smooth', 'joint', 'leg', 'hairy']);
    expect([skinAt('earthworm', 20), skinOn('housefly', 'wing:1'), skinOn('housefly', 'leg:3'), skinOn('housefly', 'body'), skinAt('nobody', 1)]).toEqual(['moist', 'wing', 'leg', 'hairy', 'plain']);
    const { smooth, joint, moist, dry, hairy } = SKINS;
    expect([smooth.feet, smooth.jaws].every((n) => n < 0.7)).toBe(true);
    expect([joint.jaws, moist.jaws, dry.jaws].every((n) => n > 1)).toBe(true);
    expect(moist.feet).toBeLessThan(moist.jaws);
    expect(hairy.feet).toBeGreaterThan(1);
  });
});

describe('how long her feet hold', () => {
  it('is for good on a calm animal, whatever its skin and whoever she is', () => {
    for (const skin of Object.keys(SKINS) as SkinId[]) for (const who of [worker, soldier, young]) expect(lasts(who, on(skin, GRIP.calm), 0)).toBe(Infinity);
  });

  it('goes by the skin, her caste, how grown she is, her breath, and how wild and how big it is', () => {
    const usual = lasts(worker, on('plain'));
    expect(usual).toBeCloseTo(SURFACES.feet.lasts, 1);
    expect(lasts(worker, on('hairy'))).toBeGreaterThan(usual);
    expect(lasts(worker, on('smooth'))).toBeLessThan(usual);
    expect(lasts(soldier, on('plain'))).toBeGreaterThan(usual);
    expect(lasts(young, on('plain'))).toBeLessThan(usual);
    expect(lasts(worker, on('plain'), 0.2)).toBeLessThan(usual);
    expect(lasts(worker, on('plain', 0.5))).toBeGreaterThan(usual);
    expect(lasts(worker, on('plain', 1, 1.5))).toBeLessThan(usual);
  });

  it('is mostly over with one throw on a shell, and not in a spider’s hair', () => {
    const left = (who: typeof worker | typeof soldier, skin: SkinId, times = 1): number => {
      const feet = new FeetHold();
      for (let i = 0; i < times; i += 1) feet.jolt(who, 1, on(skin), S);
      return feet.left;
    };
    expect([left(worker, 'smooth'), left(worker, 'leg'), left(worker, 'plain'), left(soldier, 'smooth')]).toEqual([0, 0, 0, 0]);
    expect(left(worker, 'hairy')).toBeGreaterThan(0);
    expect(left(worker, 'hairy')).toBeLessThan(0.15);
    expect(left(soldier, 'hairy')).toBeGreaterThan(left(worker, 'hairy'));
    expect(left(worker, 'hairy', 2)).toBe(0);
  });
});

describe('whether her jaws catch hold', () => {
  const chance = (who: Parameters<typeof chanceOf>[0], skin: SkinId, wild = 0.45, shut = false): number => chanceOf(who, skin, { wild, shut }, S);

  it('is never certain and never hopeless, and goes by the skin, her jaws and how wild it is', () => {
    for (const skin of Object.keys(SKINS) as SkinId[]) for (const who of [worker, soldier, young]) for (const wild of [0, 0.45, 1]) for (const shut of [false, true]) {
      expect(chance(who, skin, wild, shut)).toBeGreaterThanOrEqual(SURFACES.jaws.least);
      expect(chance(who, skin, wild, shut)).toBeLessThanOrEqual(SURFACES.jaws.most);
    }
    expect(chance(worker, 'joint')).toBeGreaterThan(2 * chance(worker, 'smooth'));
    expect(chance(soldier, 'smooth')).toBeGreaterThan(chance(worker, 'smooth'));
    expect(chance(young, 'moist')).toBeLessThan(chance(worker, 'moist'));
    expect(chance(worker, 'moist', 1)).toBeLessThan(chance(worker, 'moist', 0.3));
    expect(chance(worker, 'smooth', 0.45, true)).toBeGreaterThan(chance(worker, 'smooth'));
  });

  it('is drawn alike by everybody who knows who, on what and when, and comes out as often as it should', () => {
    expect(lotOf('a3', 'i:stag-beetle:1.2.0', 1_700_000_000_123)).toBe(lotOf('a3', 'i:stag-beetle:1.2.0', 1_700_000_000_123.9));
    let under = 0;
    for (let i = 0; i < 4000; i += 1) if (lotOf(`a${i % 7}`, 'i:stag-beetle:1.2.0', 1_700_000_000_000 + i * 1371) < 0.3) under += 1;
    expect(under / 4000).toBeGreaterThan(0.27);
    expect(under / 4000).toBeLessThan(0.33);
  });

  it('is read off the wire only when it makes sense', () => {
    expect(readSlip({ at: 5, wild: 0.5, shut: false, more: 1 })).toEqual({ at: 5, wild: 0.5, shut: false });
    for (const bad of [null, {}, { at: 1.5, wild: 0, shut: true }, { at: 1, wild: 2, shut: true }, { at: 1, wild: 0 }, { at: Infinity, wild: 0, shut: true }]) expect(readSlip(bad)).toBeNull();
  });
});
