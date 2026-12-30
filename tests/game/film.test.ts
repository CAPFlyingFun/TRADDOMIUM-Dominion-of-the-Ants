// @vitest-environment jsdom
/**
 * The film finish: what it does to a colour, what it never does, and how it is
 * set. What the chip runs is written from the same numbers, so what holds here
 * holds on the screen.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { SettingsScreen } from '../../src/game/controls/SettingsScreen';
import { MineBox, MY_DEFAULTS, MY_DIALS, readMine } from '../../src/game/mine';
import { cornerLoss, curve, curveAt, FILM_GLSL, filmStrength, finished, GLOW_GLSL, glowShare, type Rgb } from '../../src/game/scene/filmLook';
import { FILM, SettingsBox } from '../../src/game/settings';

/** What is on the screen, 0 to 255, for a light. */
const shown = (light: number): number => Math.sqrt(light) * 255;
const STRENGTHS = MY_DIALS.filter((d) => d.id === 'filmStrength').flatMap((d) => [d.min / 100, 0.5, 1, d.max / 100]);

describe('the film’s curve', () => {
  it('leaves black black and grey grey, at every strength she can set', () => {
    for (const s of [0, ...STRENGTHS]) {
      expect(curve(0, s)).toBe(0);
      expect(curve(FILM.grey, s)).toBeCloseTo(FILM.grey, 6);
    }
  });

  it('never falls as the light grows, and never gets to white, however much glow is added', () => {
    for (const s of STRENGTHS) {
      let before = 0;
      for (let light = 0.001; light <= 4; light += 0.001) {
        const now = curve(light, s);
        expect(now).toBeGreaterThanOrEqual(before);
        // Under white for anything a screen can show with a glow on it, and never over it.
        expect(now).toBeLessThanOrEqual(1);
        if (light <= 1.5) expect(now).toBeLessThan(1);
        before = now;
      }
    }
  });

  it('makes the dark deeper and the bright brighter, bends the brightest over, and white comes out just under white', () => {
    expect(curve(0.005)).toBeLessThan(0.005 * 0.85);
    // But never by more than so much, so a nest and a night can still be played in: what was 40 of 255 on the screen is 37,
    expect(shown(curve((40 / 255) ** 2))).toBeGreaterThan(36.5);
    // nothing is darker than seven eighths of what the screen showed,
    for (const light of [1e-4, 0.001, 0.005, 0.02]) expect(Math.sqrt(curve(light) / light)).toBeGreaterThan(0.87);
    // and what is in the dark is told apart better than before, not worse.
    expect(curve(0.02) / curve(0.01)).toBeGreaterThan(2);
    expect(curve(0.08) / curve(0.04)).toBeGreaterThan(2);
    // Over grey it is brighter than it was, up to where it bends over.
    for (const light of [0.25, 0.4, 0.6]) expect(curve(light)).toBeGreaterThan(light * 1.005);
    for (const light of [0.1, 0.18, 0.3, 0.5]) expect(Math.abs(curve(light) / light - 1)).toBeLessThan(0.08);
    expect(shown(curve(1))).toBeGreaterThan(240);
    expect(shown(curve(1))).toBeLessThan(250);
    // Stronger is more of the same, and off is nothing at all.
    expect(curve(1, 1.5)).toBeLessThan(curve(1));
    expect(curve(0.05, 1.5)).toBeLessThan(curve(0.05));
    for (const light of [0, 0.01, 0.2, 0.7, 1]) expect(curve(light, 0)).toBeCloseTo(light, 6);
    expect(curveAt(0)).toEqual({ toe: 0, gain: 1, knee: 1 });
  });
});

describe('the glow', () => {
  it('is only round what is really bright', () => {
    // The brightest cloud the sky draws is 236 of 255, sand in the sun about 200.
    const cloud = (236 / 255) ** 2, sand = (200 / 255) ** 2;
    expect(glowShare(sand)).toBe(0);
    expect(glowShare(FILM.glow.from)).toBe(0);
    expect(glowShare(cloud)).toBeLessThan(0.15);
    expect(glowShare(1)).toBe(1);
    expect(glowShare(7)).toBe(1);
  });

  it('never takes the sky to white, not even a white cloud with all of its own glow on it', () => {
    const cloud: Rgb = [236 / 255, 236 / 255, 236 / 255], own = glowShare(cloud[0] ** 2) * cloud[0] ** 2;
    for (const s of STRENGTHS) for (const c of finished(cloud, s, [own, own, own])) expect(c * 255).toBeLessThan(246);
    // And white itself, with white all round it, is as near as anything gets: a warm white, not a hole in the picture.
    for (const s of STRENGTHS) expect(Math.min(...finished([1, 1, 1], s, [1, 1, 1]))).toBeLessThan(1);
    expect(Math.min(...finished([1, 1, 1], 1, [1, 1, 1])) * 255).toBeGreaterThan(245);
  });
});

describe('a colour through the film finish', () => {
  const grey = (v: number): Rgb => [v, v, v];

  it('is cooler in the dark and warmer in the bright, gently', () => {
    const dark = finished(grey(0.2)), bright = finished(grey(0.9)), between = finished(grey(0.54));
    expect(dark[2]).toBeGreaterThan(dark[0]);
    expect(bright[0]).toBeGreaterThan(bright[2]);
    // No more than a sixteenth between red and blue on the screen.
    for (const c of [dark, bright]) expect(Math.abs(c[0] - c[2]) / c[1]).toBeLessThan(0.0625);
    // Where the one ends and the other begins there is next to none of either.
    expect(Math.abs(between[0] - between[2])).toBeLessThan(0.004);
    expect(finished(grey(0))).toEqual([0, 0, 0]);
  });

  /** How far a colour is from grey, against how bright it is. */
  const colourful = (c: Rgb): number => (Math.max(...c) - Math.min(...c)) / Math.max(...c);
  const of255 = (r: number, g: number, b: number): Rgb => [r / 255, g / 255, b / 255];

  it('leaves no grey veil: the sky keeps its blue, and leaves, sand and soil are richer than they were', () => {
    const sky = of255(150, 172, 216), pale = of255(196, 208, 232), leaf = of255(92, 128, 52), sand = of255(204, 176, 128), soil = of255(96, 62, 38), pink = of255(236, 150, 140);
    for (const c of [sky, pale, leaf, sand, soil, pink]) expect(colourful(finished(c))).toBeGreaterThan(colourful(c));
    // Blue over red in the sky is what it was or more: the warmth is for what the sun lights, not for the sky.
    for (const c of [sky, pale]) expect(finished(c)[2] / finished(c)[0]).toBeGreaterThanOrEqual(c[2] / c[0]);
    // And what the sun lights is warmer: more red against blue than before.
    for (const c of [sand, pink]) expect(finished(c)[0] / finished(c)[2]).toBeGreaterThan((c[0] / c[2]) * 1.04);
    // A leaf stays green.
    const green = finished(leaf);
    expect(green[1]).toBeGreaterThan(green[0]);
    expect(green[1]).toBeGreaterThan(green[2]);
  });

  it('is what it was when the finish is off', () => {
    for (const c of [[0.1, 0.5, 0.9], [1, 1, 1], [0, 0.02, 0.4]] as Rgb[]) finished(c, 0, [0.5, 0.5, 0.5], 0, 0).forEach((v, i) => expect(v).toBeCloseTo(c[i], 6));
  });

  it('loses a little light toward the corners and none in the middle', () => {
    expect(cornerLoss(0.5, 0.5)).toBe(0);
    expect(cornerLoss(0.5, 0.2)).toBe(0);
    expect(cornerLoss(0, 0)).toBeCloseTo(FILM.corners.dark, 6);
    expect(cornerLoss(1, 1, 0.5)).toBeCloseTo(FILM.corners.dark / 2, 6);
    // The middle of an edge, where the map and the bars are: under a tenth.
    expect(cornerLoss(0, 0.5)).toBeLessThan(0.1);
    expect(finished(grey(0.6), 1, [0, 0, 0], 0, 0)[1]).toBeLessThan(finished(grey(0.6))[1]);
    // Light it is: the very corner keeps nine tenths of what the screen showed.
    expect(finished(grey(0.6), 1, [0, 0, 0], 0, 0)[1] / finished(grey(0.6))[1]).toBeGreaterThan(0.9);
  });

  it('is written for the chip from the same numbers', () => {
    expect(FILM_GLSL).toContain(`uCurve.x * ${FILM.toe.slope}`);
    expect(FILM_GLSL).toContain(`(1.0 + ${FILM.rich} * uFilm * smoothstep(0.0, ${FILM.richFrom}, l))`);
    expect(FILM_GLSL).toContain(`${FILM.corners.dark} * smoothstep(${FILM.corners.from}, 1.0`);
    expect(FILM_GLSL).toContain(`(${FILM.glow.strength} * uFilm)`);
    expect(GLOW_GLSL).toContain(`- ${FILM.glow.from})`);
    expect(FILM_GLSL).not.toMatch(/undefined|NaN/);
  });
});

describe('the film finish as a setting', () => {
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  it('is off until she turns it on, and settings from before there was one load as they were', () => {
    expect(MY_DEFAULTS).toMatchObject({ film: false, filmStrength: 100 });
    expect(filmStrength(MY_DEFAULTS)).toBe(0);
    localStorage.setItem('dominion.mine', JSON.stringify({ pace: 'march', sharpness: '2x', fov: 70, blur: false, shadows: 'low' }));
    expect(new MineBox().now).toMatchObject({ film: false, filmStrength: 100, sharpness: '2x', fov: 70, blur: false, shadows: 'low' });
  });

  it('is kept, read back, and rubbish is left out', () => {
    const box = new MineBox();
    box.change({ film: true, filmStrength: 60 });
    expect(JSON.parse(localStorage.getItem('dominion.mine') ?? '{}')).toMatchObject({ film: true, filmStrength: 60 });
    expect(filmStrength(new MineBox().now)).toBe(0.6);
    expect(readMine({ film: 'yes', filmStrength: 9000 })).toMatchObject({ film: false, filmStrength: 150 });
    expect(readMine({ film: true, filmStrength: -3 })).toMatchObject({ film: true, filmStrength: 25 });
    // Off, its strength is remembered for when it is on again.
    box.change({ film: false });
    expect([filmStrength(box.now), box.now.filmStrength]).toEqual([0, 60]);
  });

  it('has a switch on the graphics page, a strength that shows only while it is on, and Reset puts both back', () => {
    const mine = new MineBox();
    const s = new SettingsScreen({ settings: new SettingsBox(), mine, changeSetting: () => {}, onResume: () => {}, onBack: () => {}, version: 'v' } as unknown as ConstructorParameters<typeof SettingsScreen>[0]);
    document.body.append(s.element);
    s.show(true);
    const page = s.element.querySelector('.set-graphics') as HTMLElement;
    const row = (label: string): HTMLElement => [...page.querySelectorAll<HTMLElement>('.set-row')].find((r) => r.querySelector('.set-name > :first-child')?.textContent === label) as HTMLElement;
    const film = row('Film finish'), strength = row('Film finish strength');
    // After everything that was there before, so nothing has moved.
    const lines = [...page.children];
    expect(lines.indexOf(film)).toBeGreaterThan(lines.indexOf(page.querySelector('.set-open-detail') as HTMLElement));
    expect(strength.hidden).toBe(true);
    (film.querySelector('[role=switch]') as HTMLElement).click();
    expect([mine.now.film, film.querySelector('[role=switch]')?.getAttribute('aria-checked'), strength.hidden]).toEqual([true, 'true', false]);
    mine.change({ filmStrength: 140 });
    (s.element.querySelector('.set-reset') as HTMLElement).click();
    expect(mine.now).toMatchObject({ film: false, filmStrength: 100 });
    s.dispose();
  });
});
