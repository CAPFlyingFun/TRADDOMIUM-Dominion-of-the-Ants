// @vitest-environment jsdom
/**
 * Night Vision: what gets an outline and what doesn't, how strong each kind of thing is, and how it is set. What the chip runs is written from the same numbers.
 */
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { SettingsScreen } from '../../src/game/controls/SettingsScreen';
import { MineBox, MY_DEFAULTS, NIGHT_DIALS, nightKinds, readMine } from '../../src/game/mine';
import { fades, KINDS, kindOf, nearness, NEON, NIGHT_GLSL, ramp, spreads, standsOut, strengths } from '../../src/game/scene/nightLook';
import { NightVision } from '../../src/game/scene/NightVision';
import { NIGHT, SettingsBox } from '../../src/game/settings';

const { ends } = NIGHT;

describe('what an edge is', () => {
  /** One over how far off the floor is, seen `x` dots from the middle, for an eye 1 cm over it that looks `down`. */
  const floor = (x: number, down: number): number => down + x * 0.001;

  it('is nothing on a flat floor, however slantwise it is seen', () => {
    for (const down of [0.02, 0.1, 0.5, 1]) for (const x of [-9, 0, 9]) expect(ramp(standsOut(floor(x - 1, down), floor(x, down), floor(x + 1, down)), ends.low, ends.high)).toBe(0);
  });

  it('is where a pebble ends before the ground behind it, on the pebble and not on the ground', () => {
    const pebble = 1 / 5, behind = 1 / 6;
    expect(ramp(standsOut(pebble, pebble, behind), ends.low, ends.high)).toBe(1);
    expect(standsOut(pebble, behind, behind)).toBe(0);
  });

  it('reads how far off a dot is from what the chip keeps', () => {
    expect(1 / nearness(0, 0.1, 1200)).toBeCloseTo(0.1, 9);
    expect(1 / nearness(1, 0.1, 1200)).toBeCloseTo(1200, 3);
  });

  it('gets fainter with every step away, and never quite goes', () => {
    let before = 2;
    for (const far of [13, 30, 80, 200, 399]) {
      expect(fades(far)).toBeLessThan(before);
      before = fades(far);
    }
    expect(fades(1)).toBe(1);
    expect(fades(5000)).toBeCloseTo(NIGHT.fades.least, 9);
  });
});

describe('what kind of thing it is', () => {
  it('goes by its own name, then by what it belongs to, and whoever is unknown is alive', () => {
    expect(kindOf(['ball', '', 'ground-things', 'ground-detail'])).toBe('rock');
    expect(kindOf(['stick', '', 'ground-things', 'ground-detail'])).toBe('resource');
    expect(kindOf(['', 'terrain-ring-0', 'terrain'])).toBe('ground');
    expect(kindOf(['', 'tree', 'vegetation'])).toBe('stem');
    expect(kindOf(['', 'fern', 'vegetation'])).toBe('leaf');
    expect(kindOf(['web', '', 'webs'])).toBe('silk');
    expect(kindOf(['', 'drops', 'food and water'])).toBe('water');
    expect(kindOf(['', 'nest mound', 'nest'])).toBe('anthill');
    expect(kindOf(['Material_0', 'Mesh_0', 'hunters'])).toBe('insect');
    expect(kindOf(['toString', 'constructor'])).toBe('insect');
  });

  it('makes insects the strongest and webs next to nothing', () => {
    const { sky, silk, water, ground, leaf, stem, anthill, resource, rock, insect } = NIGHT.kinds;
    expect([insect, rock, resource, anthill, stem, leaf, ground, water, silk]).toEqual([...[insect, rock, resource, anthill, stem, leaf, ground, water, silk]].sort((a, b) => b - a));
    expect(silk).toBeLessThanOrEqual(15);
    expect(sky).toBeLessThan(100);
    expect(strengths('sky', 100)).toEqual([0, 0]);
  });

  it('draws a plant’s shape more than each leaf of it, and a hill’s edge more than what lies on it', () => {
    for (const kind of ['leaf', 'stem', 'ground'] as const) {
      const [small, whole] = strengths(kind, NIGHT.kinds[kind]);
      expect(small).toBeLessThan(whole);
      expect(whole).toBeLessThanOrEqual(1);
    }
    expect(strengths('insect', 100)).toEqual([1, 1]);
    for (const kind of KINDS) expect(strengths(kind, 0)).toEqual([0, 0]);
  });

  it('is written for the chip from the same numbers', () => {
    expect(NIGHT_GLSL).toContain(`#define SILK ${KINDS.indexOf('silk')}`);
    expect(NIGHT_GLSL).toContain(`uStrong[${KINDS.length}]`);
    expect(NIGHT_GLSL).not.toMatch(/undefined|NaN/);
  });
});

describe('while it is on', () => {
  it('leaves every material as it was once it is off again', () => {
    const night = new NightVision({} as THREE.WebGLRenderer), world = new THREE.Scene();
    const web = new THREE.ShaderMaterial({ name: 'web', transparent: true, depthWrite: false, blending: THREE.CustomBlending }), stone = new THREE.MeshBasicMaterial({ name: 'ball' }), glow = new THREE.MeshBasicMaterial({ depthWrite: false });
    for (const m of [web, [stone, glow]]) world.add(new THREE.Mesh(new THREE.BufferGeometry(), m));
    const look = (): unknown[] => [web, stone, glow].map((m) => [m.depthWrite, m.stencilWrite, m.stencilRef, m.stencilZPass, m.blending, m.version]), before = look();
    night.set(true, NEON, 1, 1.5);
    (night as unknown as { sort(world: THREE.Scene): void }).sort(world);
    expect([web.depthWrite, web.stencilRef, stone.stencilRef]).toEqual([true, KINDS.indexOf('silk'), KINDS.indexOf('rock')]);
    // What keeps no distance is left alone.
    expect(glow.stencilWrite).toBe(false);
    night.set(false, NEON, 1, 1.5);
    expect(look()).toEqual(before);
    night.dispose();
  });
});

describe('coming on', () => {
  it('spreads from her, faster and faster, and is everywhere in less than a second', () => {
    const { comes } = NIGHT;
    expect(spreads(0)).toBeCloseTo(comes.from, 9);
    expect(spreads(comes.in * 0.5)).toBeGreaterThan(spreads(comes.in * 0.25) * 2);
    expect(spreads(comes.in)).toBe(Infinity);
    expect(comes.in).toBeLessThan(1);
  });

  it('shows whoever has noticed her in another colour, and as an insect again once that is over', () => {
    const night = new NightVision({} as THREE.WebGLRenderer), world = new THREE.Scene(), skin = new THREE.MeshBasicMaterial(), spider = new THREE.Mesh(new THREE.BufferGeometry(), skin), sort = (): void => (night as unknown as { sort(world: THREE.Scene): void }).sort(world);
    world.add(spider);
    night.set(true, NEON, 1, 1.5);
    spider.userData.hunts = true;
    sort();
    expect(skin.stencilRef).toBe(KINDS.indexOf('hunter'));
    spider.userData.hunts = false;
    sort();
    expect(skin.stencilRef).toBe(KINDS.indexOf('insect'));
    night.dispose();
  });
});

describe('Night Vision as a setting', () => {
  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  it('is off, never comes on by itself, and is neon green until she says so', () => {
    expect(MY_DEFAULTS).toMatchObject({ night: false, nightAuto: false, nightColor: '#00ff00', nightStrength: 100, nightLine: 1.5 });
    expect(nightKinds(MY_DEFAULTS)).toEqual(NIGHT.kinds);
  });

  it('is kept on this device, and rubbish is left out', () => {
    new MineBox().change({ night: true, nightAuto: true, nightColor: '#5fd8ff', nightStrength: 60, nightLine: 2, nightSilk: 0 });
    expect(new MineBox().now).toMatchObject({ night: true, nightAuto: true, nightColor: '#5fd8ff', nightStrength: 60, nightLine: 2, nightSilk: 0 });
    expect(readMine({ night: 'yes', nightColor: 'green', nightStrength: 9000, nightLine: -1, nightRock: 400 })).toMatchObject({ night: false, nightColor: NEON, nightStrength: 200, nightLine: 0.5, nightRock: 100 });
  });

  it('has its lines on the graphics page and one for every kind on the DEV page, which one press puts back', () => {
    const mine = new MineBox();
    const s = new SettingsScreen({ settings: new SettingsBox(), mine, changeSetting: () => {}, onResume: () => {}, onBack: () => {}, onStress: () => {}, version: 'v' } as unknown as ConstructorParameters<typeof SettingsScreen>[0]);
    document.body.append(s.element);
    s.show(true);
    const names = (page: string): (string | null)[] => [...s.element.querySelectorAll(`${page} .set-name > :first-child`)].map((e) => e.textContent);
    expect(names('.set-graphics')).toEqual(expect.arrayContaining(['Night Vision', 'On by itself at night', 'Outline color', 'Outline intensity', 'Outline thickness']));
    expect(names('.set-dev')).toEqual(expect.arrayContaining(['Insects and spiders', 'Spider webs', 'Stars and moon']));
    mine.change({ night: true, nightSilk: 80, nightRock: 5 });
    (s.element.querySelector('.set-night') as HTMLElement).click();
    expect(NIGHT_DIALS.map((id) => mine.now[id])).toEqual(NIGHT_DIALS.map((id) => MY_DEFAULTS[id]));
    expect(mine.now.night).toBe(true);
    s.dispose();
  });
});
