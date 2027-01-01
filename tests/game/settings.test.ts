import { beforeEach, describe, expect, it } from 'vitest';
import { ANT_KIND_IDS, sprintSpeedOf } from '../../src/game/ants/kinds';
import { keepWorldSettings, loadWorldSettings } from '../../src/game/app/savedWorld';
import { changedSettings, DEFAULT_SETTINGS, readSettings, SettingsBox, SETTING_SPECS } from '../../src/game/settings';

describe('settings', () => {
  it('starts from the numbers Joshua agreed to', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ creepSpeed: 0.5, forageSpeed: 2, scoutSpeed: 5, marchSpeed: 10, sprintSpeed: 16, territoryPopulation: 60, territoryMaxAnts: 120, worldMaxAnts: 400, maxPlayers: 16, maxGroup: 10, helpersPerPlayer: 6 });
  });

  it('keeps every default inside its own range', () => {
    for (const s of SETTING_SPECS) {
      expect(s.value).toBeGreaterThanOrEqual(s.min);
      expect(s.value).toBeLessThanOrEqual(s.max);
    }
  });

  it('has the weights of what animals carry switched off, in new worlds, in old saves and with an older phone', () => {
    const old = Object.fromEntries(Object.entries(DEFAULT_SETTINGS).filter(([id]) => id !== 'transportWeights'));
    expect([DEFAULT_SETTINGS.transportWeights, readSettings(old).transportWeights, readSettings({ transportWeights: 1 }).transportWeights, changedSettings(DEFAULT_SETTINGS)]).toEqual([0, 0, 1, {}]);
  });

  it('survives rubbish from a save or another phone', () => {
    expect(readSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(readSettings({ sprintSpeed: 'fast', maxPlayers: NaN })).toEqual(DEFAULT_SETTINGS);
    expect(readSettings({ sprintSpeed: 1e9 }).sprintSpeed).toBe(100);
    expect(readSettings({ hack: 1 })).not.toHaveProperty('hack');
  });

  it('tells everyone holding the box when a number changes', () => {
    const box = new SettingsBox();
    const heard: number[] = [];
    const off = box.onChange((s) => heard.push(s.sprintSpeed));
    box.set('sprintSpeed', 25);
    off();
    box.set('sprintSpeed', 30);
    expect(heard).toEqual([25]);
    expect(box.now.sprintSpeed).toBe(30);
  });
});

describe('each ant’s top speed', () => {
  it('is what it was, and can be set on its own', () => {
    expect(ANT_KIND_IDS.map((k) => sprintSpeedOf(k, DEFAULT_SETTINGS))).toEqual([16, 12.8, 11.2]);
    const s = readSettings({ soldierSpeed: 20 });
    expect(ANT_KIND_IDS.map((k) => sprintSpeedOf(k, s))).toEqual([16, 20, 11.2]);
  });
});

describe('the solo world', () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    kept.clear();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true, value: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) },
    });
  });

  it('comes back with the numbers she left it with', () => {
    expect(loadWorldSettings()).toEqual(DEFAULT_SETTINGS);
    const mine = readSettings({ hopWorker: 1.9, airDensity: 2, sprintSpeed: 25 });
    keepWorldSettings(mine);
    expect(loadWorldSettings()).toEqual(mine);
    keepWorldSettings(DEFAULT_SETTINGS);
    expect(loadWorldSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('writes down only what was changed, and survives rubbish', () => {
    expect(changedSettings(readSettings({ hopUp: 0.3 }))).toEqual({ hopUp: 0.3 });
    kept.set('dominion.world', '{oops');
    expect(loadWorldSettings()).toEqual(DEFAULT_SETTINGS);
    kept.set('dominion.world', '{"sprintSpeed":9999}');
    expect(loadWorldSettings().sprintSpeed).toBe(100);
  });
});
