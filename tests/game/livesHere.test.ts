// @vitest-environment jsdom
/** The small table on the DEV page that says who lives where she stands: its numbers, its words, and that it follows her. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { cellAt } from '../../src/engine/world/objects/cells';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { buildLivesHere, manyWords, whereWords } from '../../src/game/controls/LivesHere';
import { SettingsScreen } from '../../src/game/controls/SettingsScreen';
import { MineBox } from '../../src/game/mine';
import { DEFAULT_SETTINGS, SettingsBox } from '../../src/game/settings';
import { Budget } from '../../src/game/wildlife/budget';
import { whoLivesHere, WITHIN, type Here } from '../../src/game/wildlife/here';
import { kindFor, LIVE } from '../../src/game/wildlife/kinds';
import { Wildlife } from '../../src/game/wildlife/Wildlife';
import { REGIONS } from '../../src/game/world/regions';
import { PLACES, testIsland } from './groundIsland';

const { habitatAt } = testIsland(), wildlife = new Wildlife({ seed: WORLD_SEED, habitatAt, settings: () => DEFAULT_SETTINGS });
const middle = (id: string) => REGIONS.find((r) => r.id === id)!;
const cellsOf = (into: HTMLElement): string[][] => [...into.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => c.textContent ?? ''));

afterEach(() => document.body.replaceChildren());

describe('who lives where she stands', () => {
  it('is told in the numbers the game goes by', () => {
    const budget = new Budget(), spider = kindFor('jumping-spider');
    budget.room(spider, [30, 200]);
    budget.room(kindFor('aphid'), Array.from({ length: 14 }, (_, i) => i));
    const here = whoLivesHere(PLACES.grass, wildlife, budget);
    expect(here.rows.map((r) => r.name)).toEqual(['Aphid', 'Earthworm', 'Housefly', 'Jumping spider', 'Stag beetle', 'Wolf spider', 'Cane spider', 'Ant mimic', 'Black widow', 'Orb weaver', 'Cellar spider', 'Grass spider']);
    expect(here.rows).toHaveLength(LIVE.length);
    for (const { kind, perHectare, near } of here.rows) {
      expect(perHectare).toBeCloseTo(wildlife.expected(kind, cellAt(PLACES.grass)) / 0.0256, 9);
      expect(near).toBeCloseTo(perHectare * ((Math.PI * WITHIN * WITHIN) / 10_000), 9);
    }
    expect(here.rows.map((r) => r.awake)).toEqual([14, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect([here.awake, here.most]).toEqual([16, 64]);
    expect(here.lands[0]).toBe('grassland');
  });

  it('is said in plain words', () => {
    expect([0, 0.02, 0.44, 7.96, 9.97, 38.2, 4800].map(manyWords)).toEqual(['0', 'under 0.1', '0.4', '8', '10', '38', '4,800']);
    expect(whereWords({ shares: [{ region: middle('kealia'), share: 1 }], lands: ['shrubland'] })).toBe('Keālia Strand (Easy). Shrubs.');
    expect(whereWords({ shares: [{ region: middle('kealia'), share: 0.6 }, { region: middle('kokee'), share: 0.4 }], lands: ['forest', 'rocky'] })).toMatch(/^Keālia Strand 60 % \(Easy\), .+ 40 % \((Medium|Hard)\)\. Forest and rocky ground\.$/);
  });

  it('is a table that follows her, and says so where nobody lives', () => {
    const into = document.createElement('div'), budget = new Budget();
    let here: Here | null = whoLivesHere(PLACES.forest, wildlife, budget);
    const say = buildLivesHere(into, () => here);
    expect(cellsOf(into)[0]).toEqual(['', '100 × 100 m', 'Within 5 m', 'Awake']);
    expect(cellsOf(into)).toHaveLength(1 + LIVE.length);
    expect(into.querySelectorAll('tbody th[scope=row]')).toHaveLength(LIVE.length);
    const forest = cellsOf(into), row = into.querySelector('tbody tr');
    // Nothing is written anew as long as it is the same.
    say();
    expect(into.querySelector('tbody tr')).toBe(row);
    here = whoLivesHere(PLACES.beach, wildlife, budget);
    say();
    expect(cellsOf(into)).not.toEqual(forest);
    expect(cellsOf(into)[2].slice(0, 2)).toEqual(['Earthworm', '0']);
    here = null;
    say();
    expect(into.querySelector('table')?.hidden).toBe(true);
    expect(into.textContent).toContain('Go outside');
    expect(into.textContent).not.toMatch(/ [-–—] /);
  });
});

describe('the DEV page', () => {
  it('has it in a world of her own, up to date while she looks at it and quiet once the settings are closed', () => {
    vi.useFakeTimers();
    let at = PLACES.forest, asked = 0;
    const page = new SettingsScreen({
      mine: new MineBox(), settings: new SettingsBox(), changeSetting: () => {}, version: 'v3 · test', onBack: () => {}, onResume: () => {}, onArrange: () => {}, onStress: () => {},
      trials: { life: () => ({ growth: 1 }) as never, tryOut: () => {}, livesHere: () => { asked += 1; return whoLivesHere(at, wildlife, new Budget()); } },
    } as never);
    document.body.append(page.element);
    page.show(true);
    page.element.querySelector<HTMLElement>('[data-page=dev]')?.click();
    const table = page.element.querySelector('.set-lives') as HTMLElement, was = table.textContent;
    expect(was).toContain('Jumping spider');
    at = world(PLACES.beach.wx, PLACES.beach.wz);
    vi.advanceTimersByTime(600);
    expect(table.textContent).not.toBe(was);
    page.show(false);
    asked = 0;
    vi.advanceTimersByTime(5000);
    expect(asked).toBe(0);
    page.dispose();
    vi.useRealTimers();
  });
});
