import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, readSettings, SettingsBox, SETTING_SPECS } from '../../src/game/settings';

describe('settings', () => {
  it('starts from the numbers Joshua agreed to', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ sprintSpeed: 18, territoryPopulation: 60, territoryMaxAnts: 120, worldMaxAnts: 400, maxPlayers: 16, maxGroup: 10, helpersPerPlayer: 6 });
  });

  it('keeps every default inside its own range', () => {
    for (const s of SETTING_SPECS) {
      expect(s.value).toBeGreaterThanOrEqual(s.min);
      expect(s.value).toBeLessThanOrEqual(s.max);
    }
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
