// @vitest-environment jsdom
/**
 * The sun's shafts and the haze: where the sun is in the picture, when there
 * are shafts and how strong, what gets their light; how far things fade with
 * haze, and that it is the sky's own fog and not a second one. And the setting.
 */
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { fogRangeFor, SMOOTHSTEP_AT_95 } from '../../src/engine/sky/SkyView';
import { SettingsScreen } from '../../src/game/controls/SettingsScreen';
import { MineBox, MY_DEFAULTS, readMine } from '../../src/game/mine';
import { finished, FILM_GLSL, type Rgb } from '../../src/game/scene/filmLook';
import { letsThrough, shaftShare, standsUp, sunInPicture, takesLight, TIGHT } from '../../src/game/scene/shaftLook';
import { HAZE, SettingsBox, SHAFTS } from '../../src/game/settings';
import { HAZED_GLSL, hazeShare, hazy } from '../../src/game/world/haze';

/** Joshua's phone held sideways, and the game's own field of view. */
const ASPECT = 932 / 430, HALF = Math.tan((30 * Math.PI) / 180);
/** The way to a sun so many degrees to the right of straight ahead and so many up. */
const way = (right: number, up: number): { x: number; y: number; z: number } => {
  const a = (right * Math.PI) / 180, b = (up * Math.PI) / 180;
  return { x: Math.sin(a) * Math.cos(b), y: Math.sin(b), z: -Math.cos(a) * Math.cos(b) };
};

describe('where the sun is in the picture', () => {
  it('is in the middle straight ahead, at the top edge half the field of view up, and out of it beyond', () => {
    expect(sunInPicture(way(0, 0), HALF, ASPECT)).toMatchObject({ ahead: true, x: 0.5, y: 0.5, out: 0 });
    const top = sunInPicture(way(0, 30), HALF, ASPECT);
    expect([top.x, top.y, top.out].map((v) => +v.toFixed(6))).toEqual([0.5, 1, 0]);
    expect(sunInPicture(way(0, 40), HALF, ASPECT).out).toBeCloseTo(Math.tan((40 * Math.PI) / 180) / HALF - 1, 6);
    // The picture is wider than high: 40 degrees to the side is still in it.
    expect(sunInPicture(way(40, 0), HALF, ASPECT).out).toBe(0);
    expect(sunInPicture(way(60, 0), HALF, ASPECT).out).toBeGreaterThan(0);
  });

  it('is nowhere when it is behind her or straight to the side', () => {
    for (const w of [way(180, 0), way(90, 0), way(120, 20), { x: 0, y: 1, z: 0 }]) expect(sunInPicture(w, HALF, ASPECT).ahead).toBe(false);
  });
});

describe('shafts of sunlight', () => {
  const ahead = sunInPicture(way(10, 8), HALF, ASPECT);

  it('are all there with a low sun ahead in a clear sky', () => {
    expect(shaftShare(ahead, 8, 1)).toBe(1);
    expect(shaftShare(ahead, SHAFTS.rises[1], 1)).toBe(1);
  });

  it('are gone while the sun is down, behind her, behind cloud or well out of the picture', () => {
    expect(shaftShare(ahead, SHAFTS.rises[0], 1)).toBe(0);
    expect(shaftShare(ahead, -20, 1)).toBe(0);
    expect(shaftShare(sunInPicture(way(170, 8), HALF, ASPECT), 8, 1)).toBe(0);
    expect(shaftShare(ahead, 8, 0)).toBe(0);
    // Out of the top of the picture by more than `outside` halves of its height.
    expect(shaftShare(sunInPicture(way(0, 50), HALF, ASPECT), 50, 1)).toBe(0);
  });

  it('thin out as the sun gets high or leaves the picture, and under cloud', () => {
    expect(shaftShare(ahead, 70, 1)).toBeCloseTo(SHAFTS.highShare, 6);
    expect(shaftShare(ahead, 45, 1)).toBeLessThan(1);
    expect(shaftShare(ahead, 45, 1)).toBeGreaterThan(SHAFTS.highShare);
    const leaving = shaftShare(sunInPicture(way(0, 34), HALF, ASPECT), 34, 1);
    expect(leaving).toBeGreaterThan(0);
    expect(leaving).toBeLessThan(shaftShare(sunInPicture(way(0, 29), HALF, ASPECT), 29, 1));
    expect(shaftShare(ahead, 8, 0.4)).toBeCloseTo(0.4, 6);
  });

  it('come through what is bright near the sun, and half as much comes from so far off it', () => {
    // A leaf against the light is about 60 of 255 on the screen, the sky near a low sun 190 and more.
    expect(letsThrough((60 / 255) ** 2)).toBe(0);
    expect(letsThrough((100 / 255) ** 2)).toBe(0);
    expect(letsThrough((190 / 255) ** 2)).toBe(1);
    expect(Math.cos((SHAFTS.round * Math.PI) / 180) ** TIGHT).toBeCloseTo(0.5, 9);
  });

  it('light what is dark and stands up, and leave sky, sand and the ground before her as they are', () => {
    // As light: a leaf against the sun 0.03 to 0.06, sand at sunset 0.3, an evening sky 0.3 and more.
    expect(takesLight((50 / 255) ** 2)).toBe(1);
    expect(takesLight((140 / 255) ** 2)).toBe(0);
    expect(takesLight(0.3)).toBe(0);
    // Level with the eye and above it, all of it; seven degrees down and lower, none.
    expect([standsUp(0.02), standsUp(0.5), standsUp(Math.tan((-7 * Math.PI) / 180)), standsUp(-1)]).toEqual([1, 1, 0, 0]);
    const leaf: Rgb = [0.2, 0.26, 0.12], sky: Rgb = [0.95, 0.8, 0.7], dusk: Rgb = [0.72, 0.5, 0.62], sand: Rgb = [0.62, 0.52, 0.4], sunlight: Rgb = [0.3, 0.26, 0.2];
    for (const s of [0, 1]) {
      const lit = finished(leaf, s, [0, 0, 0], 0.5, 0.5, sunlight), unlit = finished(leaf, s);
      lit.forEach((c, i) => expect(c).toBeGreaterThan(unlit[i] + 0.2));
      for (const bright of [sky, dusk, sand]) expect(finished(bright, s, [0, 0, 0], 0.5, 0.5, sunlight)).toEqual(finished(bright, s));
    }
    // Without the finish it is the picture as it was, and the light.
    finished(leaf, 0, [0, 0, 0], 0.5, 0.5, sunlight).forEach((c, i) => expect(c).toBeCloseTo(Math.sqrt(leaf[i] ** 2 + sunlight[i]), 6));
    // With it, not even all the sunlight there can be gets something dark near white.
    const most: Rgb = [SHAFTS.strength, SHAFTS.strength, SHAFTS.strength];
    for (const c of finished([0.2, 0.2, 0.2], 1, [0, 0, 0], 0.5, 0.5, most)) expect(c).toBeLessThan(0.7);
    expect(FILM_GLSL).toContain('uShaft * (open * open) * takesLight(');
  });
});

describe('haze', () => {
  /** A clear day: 21.6 km of visibility, and the far edge of what is drawn 60 km off. */
  const SIGHT = 2_160_000, { near, far } = fogRangeFor(SIGHT, 6_000_000);
  const at = (depth: number, eye = 200, high = 0, on = true): number => hazeShare(depth, eye, high, near, far, on);

  it('is the sky’s own fog when it is off', () => {
    expect(at(near, 200, 0, false)).toBe(0);
    expect(at(near * 0.9, 200, 0, false)).toBe(0);
    expect(at(SIGHT, 200, 0, false)).toBeCloseTo(0.95, 6);
    expect(at(far, 200, 0, false)).toBe(1);
  });

  it('leaves a twentieth at the visibility, as the fog does: one fog, not two', () => {
    expect(near + (far - near) * SMOOTHSTEP_AT_95).toBeCloseTo(SIGHT, 3);
    expect(at(SIGHT, 0)).toBeCloseTo(0.95, 6);
    expect(HAZE.share).toBe(1);
  });

  it('fades from the eye on, where the fog alone left everything crisp for six kilometres', () => {
    // Next to nothing among the grass and across a beach,
    expect(at(100)).toBeLessThan(0.0002);
    expect(at(10_000)).toBeLessThan(0.02);
    // a little on trees a kilometre off, and a good deal on a ridge.
    expect(at(100_000)).toBeGreaterThan(0.1);
    expect(at(100_000)).toBeLessThan(0.15);
    expect(at(500_000)).toBeGreaterThan(0.45);
    expect(at(500_000, 200, 0, false)).toBe(0);
  });

  it('is never less than the fog was, never more than all, and whole where the fog is', () => {
    let before = 0;
    for (let d = 0; d <= far * 1.2; d += far / 400) {
      const now = at(d, 200, 30_000);
      expect(now).toBeGreaterThanOrEqual(at(d, 200, 30_000, false));
      expect(now).toBeGreaterThanOrEqual(before);
      expect(now).toBeLessThanOrEqual(1);
      before = now;
    }
    expect(at(far)).toBe(1);
  });

  it('is thinner higher up: a ridge’s top fades less than its foot, and from the air less than from the ground', () => {
    const foot = at(800_000, 200, 0), top = at(800_000, 200, 120_000);
    expect(top).toBeLessThan(foot - 0.1);
    expect(at(300_000, 100_000, 0)).toBeLessThan(at(300_000, 200, 0));
    // Under the sea's level the air is no thicker than at it.
    expect(at(300_000, -500, 0)).toBe(at(300_000, 0, 0));
  });

  it('is switched by the fog’s first distance, which the sky sets anew each frame', () => {
    const fog = new THREE.Fog(0xffffff, near, far);
    hazy(fog, true);
    expect([fog.near, fog.far]).toEqual([-near, far]);
    hazy(fog, true);
    expect(fog.near).toBe(-near);
    hazy(fog, false);
    expect(fog.near).toBe(near);
    // Every shader that fogs asks the one place.
    expect(THREE.ShaderChunk.fog_fragment).toContain(HAZED_GLSL);
    expect(THREE.ShaderChunk.fog_pars_fragment).toContain('if ( fogNear < 0.0 )');
    expect(THREE.ShaderChunk.fog_pars_fragment).toContain(`/ ${HAZE.high}.0 )`);
    expect(THREE.ShaderChunk.fog_vertex).toContain('vFogHigh');
  });
});

describe('sun shafts as a setting', () => {
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  it('is off until she turns it on, is kept, and settings from before load as they were', () => {
    expect(MY_DEFAULTS.shafts).toBe(false);
    localStorage.setItem('dominion.mine', JSON.stringify({ pace: 'march', shadows: 'high', film: true }));
    const box = new MineBox();
    expect(box.now).toMatchObject({ shafts: false, film: true, shadows: 'high' });
    box.change({ shafts: true });
    expect(JSON.parse(localStorage.getItem('dominion.mine') ?? '{}')).toMatchObject({ shafts: true, film: true });
    expect(new MineBox().now.shafts).toBe(true);
    expect([readMine({ shafts: 'on' }).shafts, readMine({ shafts: 1 }).shafts]).toEqual([false, false]);
  });

  it('has a switch after the film finish on the graphics page, and Reset turns it off again', () => {
    const mine = new MineBox();
    const s = new SettingsScreen({ settings: new SettingsBox(), mine, changeSetting: () => {}, onResume: () => {}, onBack: () => {}, version: 'v' } as unknown as ConstructorParameters<typeof SettingsScreen>[0]);
    document.body.append(s.element);
    s.show(true);
    const page = s.element.querySelector('.set-graphics') as HTMLElement;
    const row = [...page.querySelectorAll<HTMLElement>('.set-row')].find((r) => r.querySelector('.set-name > :first-child')?.textContent === 'Sun shafts') as HTMLElement;
    const lines = [...page.querySelectorAll<HTMLElement>('.set-row')], film = lines.findIndex((r) => r.querySelector('.set-name > :first-child')?.textContent === 'Film finish');
    expect(lines.indexOf(row)).toBeGreaterThan(film);
    (row.querySelector('[role=switch]') as HTMLElement).click();
    expect([mine.now.shafts, row.querySelector('[role=switch]')?.getAttribute('aria-checked')]).toEqual([true, 'true']);
    (s.element.querySelector('.set-reset') as HTMLElement).click();
    expect(mine.now.shafts).toBe(false);
    s.dispose();
  });
});
