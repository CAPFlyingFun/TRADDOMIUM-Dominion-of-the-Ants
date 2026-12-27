// @vitest-environment jsdom
/** That she grows is to be seen (v3.0.65): the five bars, the card at each new stage, her colour, and how far off the camera stands. */
import { beforeEach, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newBody } from '../../src/game/ants/body';
import type { AntKindId } from '../../src/game/ants/kinds';
import { LOOKS, tintOf } from '../../src/game/ants/looks';
import { clearCockpit, cockpit } from '../../src/game/controls/cockpit';
import { READY } from '../../src/game/controls/design';
import { GrowthBar } from '../../src/game/controls/GrowthBar';
import { Hud, type HudFrame } from '../../src/game/controls/Hud';
import { LayoutBox } from '../../src/game/controls/layout';
import { gainsOf } from '../../src/game/life/grown';
import { shareAt, sizeAt, STAGES, startOf, stretchOf, type StageId } from '../../src/game/life/growth';
import { grownLife, newLife, type Life } from '../../src/game/life/life';
import { DEFAULT_SETTINGS, SettingsBox } from '../../src/game/settings';

const fed = { food: 1, water: 1 };
const widths = (bar: GrowthBar): number[] => [...bar.element.querySelectorAll('u')].map((u) => Number(/scaleX\(([\d.]+)\)/.exec(u.style.transform)?.[1]));
const words = (e: Element): string[] => [...e.querySelectorAll('b, span')].map((x) => x.textContent ?? '');

beforeEach(() => {
  localStorage.clear();
  clearCockpit();
  Object.defineProperty(window, 'innerWidth', { value: 932, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: 430, configurable: true });
});

describe('the growth bar', () => {
  it('goes from nothing to all in every stage, begins again in the next, and a grown one has none', () => {
    for (const [i, s] of STAGES.slice(0, -1).entries()) {
      const next = STAGES[i + 1];
      expect(stretchOf(s.from)).toMatchObject({ stage: s, next, share: 0 });
      expect(stretchOf(next.from - 1e-9)!.share).toBeCloseTo(1, 6);
    }
    expect(stretchOf(1)).toBeNull();
  });
  it('fills five bars one after another and says what she is and will be', () => {
    const bar = new GrowthBar();
    bar.show(startOf('juvenile') + 0.25 * 0.5, fed);
    expect(widths(bar)).toEqual([1, 1, 0.5, 0, 0]);
    expect(words(bar.element)).toEqual(['Juvenile', 'Adolescent next']);
    bar.show(startOf('adolescent'), fed);
    expect([widths(bar), words(bar.element)]).toEqual([[0, 0, 0, 0, 0], ['Adolescent', 'Sub-adult next']]);
    expect(bar.element.hidden).toBe(false);
    bar.show(1, fed);
    expect(bar.element.hidden).toBe(true);
    // To be moved about it is there for everybody.
    bar.sample(true);
    expect(bar.element.hidden).toBe(false);
    bar.sample(false);
    expect(bar.element.hidden).toBe(true);
  });
  it('says what would help when she is too hungry or thirsty to grow', () => {
    const bar = new GrowthBar(), said = (food: number, water: number): string => {
      bar.show(0.3, { food, water });
      return `${words(bar.element)[1]}${bar.element.classList.contains('is-paused') ? ' (paused)' : ''}`;
    };
    expect([said(1, 1), said(0.3, 1), said(1, 0.3), said(0.1, 0), said(0.5, 0.5)]).toEqual(['Adolescent next', 'Eat to grow (paused)', 'Drink to grow (paused)', 'Eat and drink to grow (paused)', 'Adolescent next']);
  });
});

describe('a new stage', () => {
  const her = (kind: AntKindId): Life => newLife('a1', kind), gains = (kind: AntKindId, stage: StageId, more = {}) => gainsOf(her(kind), stage, { ...DEFAULT_SETTINGS, ...more });
  it('says how much more health that is, how long and how strong she is, as it really is', () => {
    expect(gains('worker', 'juvenile')).toMatchObject({ stage: 'Juvenile', words: 'Bigger, darker, and 80 more health', more: '3.1 mm long · 230 health · 50% of an adult’s strength' });
    expect(gains('worker', 'adolescent')).toMatchObject({ words: 'Bigger, darker, and 60 more health', gifts: [] });
    expect(gains('soldier', 'adult')).toMatchObject({ stage: 'Adult', words: 'Fully grown, and 75 more health', gifts: [] });
    expect(gains('worker', 'hatchling')).toBeNull();
  });
  it('calls something new only if she couldn’t do it before and can now, in this world', () => {
    expect(gains('flyer', 'subadult')!.gifts.map((g) => g.name)).toEqual(['New ability: Fly']);
    expect(gains('worker', 'subadult')!.gifts).toEqual([]);
    expect(gains('worker', 'juvenile')!.gifts).toEqual([{ what: 'helpers', name: 'New: helper ants', words: 'Three nestmates go with you until you’re a Sub-adult' }]);
    expect(gains('worker', 'juvenile', { guardWorkers: 1, guardMajors: 0, guardUntil: 4 })!.gifts[0].words).toBe('One nestmate goes with you until you’re an Adult');
    expect(gains('worker', 'juvenile', { guardWorkers: 0, guardMajors: 0 })!.gifts).toEqual([]);
  });
  it('shows on a card that goes by itself or at a tap, and waits while the menu is open', () => {
    let now = 0;
    const clock = performance.now;
    performance.now = () => now;
    const hud = new Hud({ settings: new SettingsBox(DEFAULT_SETTINGS), changeSetting: () => {}, onLeave: () => {}, version: '' } as unknown as ConstructorParameters<typeof Hud>[0]), card = hud.element.querySelector<HTMLElement>('.hud-grown')!;
    const life = { ...grownLife('a1', 'worker'), growth: 0.5 }, body = newBody('worker', world(0, 0), 0);
    body.growth = 0.5;
    const frame: HudFrame = { body, life, end: null, topSpeed: 1, place: '', clock: '', link: { state: 'solo', players: 1, roundTripMs: null, refused: 0 }, fps: 60, slowest: 60, sharpness: '', triangles: { seen: 0, shade: 0 }, loadingSquares: 0, arrived: 1 } as unknown as HudFrame;
    const pass = (seconds: number): void => {
      for (let t = 0; t < seconds; t += 0.1) {
        now += 100;
        hud.update(frame);
      }
    };
    pass(0.5);
    expect(card.hidden).toBe(true);
    hud.grew(gains('worker', 'adolescent')!);
    hud.grew(gains('worker', 'subadult')!);
    pass(0.2);
    expect([card.hidden, card.querySelector('strong')?.textContent]).toEqual([false, 'Adolescent']);
    cockpit.panelOpen = true;
    pass(20);
    expect(card.hidden).toBe(false);
    cockpit.panelOpen = false;
    card.click();
    pass(0.5);
    pass(0.2);
    expect([card.hidden, card.querySelector('strong')?.textContent]).toEqual([false, 'Sub-adult']);
    pass(7);
    expect(card.hidden).toBe(true);
    hud.dispose();
    performance.now = clock;
  });
});

describe('how she looks', () => {
  it('is as pale as any other just hatched, darker with every step, and grown the very colour she has', () => {
    for (const { id, tint } of LOOKS) {
      expect(tintOf(id, shareAt(1, 'pale'))).toEqual(tint);
      expect(tintOf(id, shareAt(0, 'pale'))).toEqual(tintOf('natural', 1));
      const light = Array.from({ length: 101 }, (_, i) => tintOf(id, shareAt(i / 100, 'pale')).reduce((a, b) => a + b));
      for (const [i, v] of light.entries()) if (i > 0) expect(v).toBeLessThan(light[i - 1]);
    }
  });
  it('gets bigger on the screen all the time, though the camera goes by her own length', () => {
    const seen = Array.from({ length: 101 }, (_, i) => 1 / shareAt(i / 100, 'away'));
    for (const [i, v] of seen.entries()) if (i > 0) expect(v).toBeGreaterThan(seen[i - 1]);
    expect(seen[0]).toBeLessThan(0.65);
    expect(seen[100]).toBe(1);
    // And it is never farther from her, in centimetres, than from a grown one.
    for (let g = 0; g <= 1; g += 0.05) expect(sizeAt(g) * shareAt(g, 'away')).toBeLessThanOrEqual(1.02);
  });
});

describe('the bars at the bottom', () => {
  it('are one of the ready-made designs, and what she had moved herself comes back whole', () => {
    const layout = new LayoutBox(), design = READY.hotbar.find((d) => d.name === 'Bars at the bottom')!;
    layout.suit({ buttons: 'hotbar', slots: 5, wings: false, screen: 'auto' });
    const usual = layout.point('hotbar')!;
    layout.put('map', { x: 300, y: 200 }, 1.2);
    layout.keep();
    const mine = layout.now('Mine'), before = layout.text();
    layout.use(design);
    expect(layout.look('needs').wide).toBe(true);
    const [needs, growth, hotbar] = ['needs', 'growth', 'hotbar'].map((id) => layout.point(id)!);
    expect(needs.y).toBeGreaterThan(growth.y);
    expect(growth.y).toBeGreaterThan(hotbar.y);
    expect([needs.x, hotbar.x]).toEqual([growth.x, growth.x]);
    // Grown she needs no room for it.
    layout.suit({ buttons: 'hotbar', slots: 5, wings: false, grown: true, screen: 'auto' });
    expect(layout.point('hotbar')!.y).toBeCloseTo(hotbar.y + 20, 1);
    // Kept, and worn again by the next one who asks.
    expect(new LayoutBox().look('needs').wide).toBe(true);
    layout.use(mine);
    expect(layout.text('')).toBe(before);
    expect(layout.look('needs').wide).toBeUndefined();
    expect(layout.point('hotbar')).toEqual(usual);
  });
});
