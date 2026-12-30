/**
 * Wet and shiny: how wet a spot is by where the water ends and by the rain, that nothing of it has a hard edge, what it
 * puts into the shaders that are there, and that the setting is read and written like the others.
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { FRONT_DEEPEST, FRONT_HIGH, FRONT_LEAST, FRONT_LOW, frontAt } from '../../src/engine/sea/front';
import { RAIN_DARKEN, RAIN_WET_MAX, WET_DARKEN } from '../../src/engine/terrain/TerrainView';
import { DRY_TAU_S, WET_TAU_S } from '../../src/engine/terrain/wetness';
import { world } from '../../src/engine/world/coords';
import { SeaSwell } from '../../src/engine/world/sea/swell';
import { lightLikeGround, shellLight } from '../../src/game/ants/antModel';
import { presetOf, PRESETS } from '../../src/game/graphics';
import { GroundMesh, MESH_SIZES } from '../../src/game/ground/GroundMesh';
import { GroundPaint } from '../../src/game/ground/paint';
import { GroundShape } from '../../src/game/ground/shape';
import { setShine, shines, shinesAsSkin, shineUniforms, skyFor } from '../../src/game/ground/shine';
import { thingMaterial } from '../../src/game/ground/ThingsView';
import { dampAt, dampGlsl, filmAt, filmGlsl, rainOf, wetAt, Wetness } from '../../src/game/ground/wet';
import { MY_DEFAULTS, readMine } from '../../src/game/mine';
import { WET, WET_SAND } from '../../src/game/settings';
import { parseSettings, settingsText } from '../../src/game/settingsFile';
import { PLACES, testIsland, type TestIsland } from './groundIsland';

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };
const lit = (material: THREE.Material, lib: 'lambert' | 'standard' | 'phong' = 'lambert'): Shader => {
  const shader: Shader = { uniforms: {}, vertexShader: THREE.ShaderLib[lib].vertexShader, fragmentShader: THREE.ShaderLib[lib].fragmentShader };
  material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  return shader;
};
const count = (text: string, piece: string): number => text.split(piece).length - 1;

describe('how wet a spot is by the sea', () => {
  it('is soaked up to the tide line and dry a little higher, as it always was', () => {
    expect(dampAt(-50)).toBe(1);
    expect(dampAt(WET_SAND.top)).toBe(1);
    expect(dampAt(WET_SAND.top + WET_SAND.fade / 2)).toBeCloseTo(0.5, 5);
    expect(dampAt(WET_SAND.top + WET_SAND.fade)).toBe(0);
    expect(dampAt(200)).toBe(0);
  });

  it('is a mirror right behind where the water ends, on under its edge, and not far up the sand', () => {
    // A trough draws the water lower than its edge, and the sand between is wet; deeper down the water's own light counts.
    expect(filmAt(-0.5, -1.2)).toBe(1);
    expect(filmAt(-WET.film.drowned[1], -WET.film.drowned[1])).toBe(0);
    expect(filmAt(0.01, -0.5)).toBe(1);
    expect(filmAt(WET.film.high, -0.5)).toBe(1);
    expect(filmAt(WET.film.high + WET.film.fade / 2, -0.5)).toBeCloseTo(0.5, 5);
    expect(filmAt(WET.film.high + WET.film.fade, -0.5)).toBe(0);
    // No tongue of a crest gets so high over the sea.
    expect(filmAt(0.1, WET.film.top + WET.film.topFade)).toBe(0);
  });

  it('follows the water up the sand under a crest and back down after it', () => {
    const here = world(2553745, -914732), reaches = (crest: number): number => {
      for (let height = 2; height > -3; height -= 0.01) if (filmAt(height + frontAt(crest, here.wx, here.wz), height) > 0.5) return height;
      return NaN;
    };
    const trough = reaches(-1), crest = reaches(1);
    expect(crest).toBeGreaterThan(trough + 0.2);
    // Always over the edge of the water, and never far over it.
    for (const c of [-1, 0, 1]) {
      const over = reaches(c) + frontAt(c, here.wx, here.wz);
      expect(over).toBeGreaterThan(0);
      expect(over).toBeLessThan(1);
    }
  });

  it('has no hard line anywhere: a tenth of a millimetre on is never much wetter or drier', () => {
    const step = 0.01;
    for (const rain of [0, 0.4, 1]) for (const front of [FRONT_LEAST, FRONT_HIGH, FRONT_LOW, FRONT_DEEPEST]) {
      let before = wetAt({ height: -2, over: -2 + front, rain });
      for (let height = -2 + step; height < 6; height += step) {
        const now = wetAt({ height, over: height + front, rain });
        expect(Math.abs(now.wet - before.wet)).toBeLessThan(0.02);
        expect(Math.abs(now.film - before.film)).toBeLessThan(0.06);
        expect(Math.abs(now.rough - before.rough)).toBeLessThan(0.04);
        before = now;
      }
    }
  });

  it('fades out landward, and dry ground far from the sea is dry', () => {
    let last = 2;
    for (let height = 0; height <= 4; height += 0.2) {
      const { wet } = wetAt({ height, over: height + FRONT_LOW });
      expect(wet).toBeLessThanOrEqual(last);
      last = wet;
    }
    expect(last).toBe(0);
    expect(wetAt({ height: 235 })).toEqual({ wet: 0, film: 0, rough: WET.rough.rain });
  });
});

describe('how wet the rain makes things', () => {
  it('goes by how hard it rains, and no drizzle is a flood', () => {
    expect(rainOf(0)).toBe(0);
    expect(rainOf(WET.rain / 2)).toBeCloseTo(0.5, 6);
    expect(rainOf(WET.rain)).toBe(1);
    expect(rainOf(50)).toBe(1);
    expect(rainOf(-3)).toBe(0);
    expect(rainOf(NaN)).toBe(0);
  });

  it('makes ground far from the sea wet, but never wetter than a wave does', () => {
    expect(wetAt({ height: 235, rain: 1 }).wet).toBe(WET.rainMost);
    expect(wetAt({ height: 235, rain: 0.5 }).wet).toBeCloseTo(WET.rainMost / 2, 6);
    expect(wetAt({ height: 0, rain: 1 }).wet).toBe(1);
    // What rain has wet is duller than the film, and sand that is only damp duller still.
    expect(wetAt({ height: 235, rain: 1 }).rough).toBe(WET.rough.rain);
    expect(wetAt({ height: 0 }).rough).toBe(WET.rough.damp);
    expect(wetAt({ height: -0.5, over: 0.1 }).rough).toBeCloseTo(WET.rough.film, 6);
  });

  it('darkens the fine ground by as much as the island’s big sheet, so no ring shows where they meet', () => {
    expect(WET.rainMost).toBe(RAIN_WET_MAX);
    const paint = new GroundPaint(new GroundShape(() => ({ kind: 'grass', moisture: 0.5 } as never)));
    expect(paint.wetGround).toContain(`vec3(${WET_DARKEN.r}, ${WET_DARKEN.g}, ${WET_DARKEN.b})`);
    expect(paint.wetGround).toContain(`vec3(${RAIN_DARKEN.r}, ${RAIN_DARKEN.g}, ${RAIN_DARKEN.b})`);
    // Darker, and no bluer: brown soil stays brown.
    expect(RAIN_DARKEN.b).toBeLessThanOrEqual(RAIN_DARKEN.r);
    paint.dispose();
  });

  it('comes on in half a minute, stays for minutes after, and whoever arrives in a shower finds it wet', () => {
    const arrives = new Wetness();
    expect(arrives.update(10, 1 / 60)).toBe(1);
    const ground = new Wetness();
    expect(ground.update(0, 1 / 60)).toBe(0);
    for (let t = 0; t < WET_TAU_S; t += 0.5) ground.update(10, 0.5);
    expect(ground.rain).toBeGreaterThan(0.6);
    for (let t = 0; t < 2 * WET_TAU_S; t += 0.5) ground.update(10, 0.5);
    expect(ground.rain).toBeGreaterThan(0.93);
    // It has stopped: a minute later it is still plainly wet, ten minutes later nearly dry.
    for (let t = 0; t < 60; t += 0.5) ground.update(0, 0.5);
    expect(ground.rain).toBeGreaterThan(0.6);
    for (let t = 0; t < 3 * DRY_TAU_S; t += 0.5) ground.update(0, 0.5);
    expect(ground.rain).toBeLessThan(0.05);
  });

  it('is the same at any frame rate', () => {
    const fast = new Wetness(), slow = new Wetness();
    fast.update(0, 1);
    slow.update(0, 1);
    for (let i = 0; i < 600; i += 1) fast.update(3, 1 / 60);
    for (let i = 0; i < 10; i += 1) slow.update(3, 1);
    expect(fast.rain).toBeCloseTo(slow.rain, 6);
  });
});

describe('what goes into the shaders', () => {
  it('is the same sum as the one that is tested here', () => {
    expect(dampGlsl('y')).toBe(`(1.0 - smoothstep(${WET_SAND.top}, ${WET_SAND.top + WET_SAND.fade}, y))`);
    const { drowned: [from, to], high, fade, top, topFade } = WET.film, n = (x: number): string => String(Number(x.toFixed(4)));
    expect(filmGlsl('o', 'y')).toBe(`(smoothstep(-${to}.0, -${from}.0, y) * (1.0 - smoothstep(${n(high)}, ${n(high + fade)}, o)) * (1.0 - smoothstep(${n(top)}, ${n(top + topFade)}, y)))`);
  });

  it('says off with one number, and nothing shines then', () => {
    setShine(false, 1, 1);
    expect(shineUniforms.uWetShine.value.toArray()).toEqual([0, 0, 0, 0]);
    setShine(true, 0.5, 0.25);
    expect(shineUniforms.uWetShine.value.toArray()).toEqual([1, 0.5, WET.sky, 0.25]);
    setShine(false, 0, 0);
  });

  describe('of the fine ground', () => {
    let island: TestIsland;
    beforeAll(() => { island = testIsland(); }, 60_000);
    const groundOf = (paint: GroundPaint): Shader => {
      const mesh = new GroundMesh(MESH_SIZES.medium, paint, (wx, wz) => island.baseHeight(world(wx, wz)), island.baseHeight);
      mesh.update(PLACES.start, 0, 0);
      const shader = lit((mesh.group.children[0] as THREE.Mesh).material as THREE.Material);
      mesh.dispose();
      return shader;
    };

    it('asks the sea’s own waves where the water ends, and without a sea has no film', () => {
      const swell = new SeaSwell({ groundAt: () => -100 });
      const withSea = new GroundPaint(new GroundShape(island.habitatAt), undefined, swell), without = new GroundPaint(new GroundShape(island.habitatAt));
      const wet = groundOf(withSea), dry = groundOf(without);
      // The swell's table, wave for wave, and the front's tongues.
      expect(count(wet.fragmentShader, 'cos(ph')).toBe(swell.activeWaves().length);
      expect(wet.fragmentShader).toContain('uniform float uSeaAmp[');
      expect(wet.fragmentShader).toContain('float front = max(');
      expect(wet.fragmentShader).not.toContain('uWaveAmp');
      expect(wet.fragmentShader).not.toMatch(/\buTime\b/);
      expect(wet.uniforms.uSeaAmp).toBe(swell.ampUniform);
      expect(dry.fragmentShader).not.toContain('uSeaAt');
      // Either way the old dark below the tide line is there, and the wet look after three's own light.
      for (const { fragmentShader: code, uniforms } of [wet, dry]) {
        expect(code).toContain('diffuseColor.rgb = ground.colour * wetDark;');
        expect(code.indexOf('if ( uWetShine.x > 0.0 )')).toBeGreaterThan(code.indexOf('#include <lights_fragment_end>'));
        expect(code.indexOf('if ( uWetShine.x > 0.0 )')).toBeLessThan(code.indexOf('#include <aomap_fragment>'));
        expect(count(code, 'uniform vec4 uWetShine;')).toBe(1);
        expect(uniforms.uWetShine).toBe(shineUniforms.uWetShine);
        expect(uniforms.uShineSky).toBe(shineUniforms.uShineSky);
      }
      // Where the sea is just now is told before each picture.
      swell.tick(1.25);
      withSea.moveTo(world(2553745, -914732), 0);
      withSea.seaNow();
      expect((wet.uniforms.uSeaAt.value as THREE.Vector3).z).toBe(swell.now());
      expect(wet.uniforms.uSeaPhase.value).toEqual(swell.centrePhases(2553745, -914732));
      withSea.dispose();
      without.dispose();
    });

    it('reads no more pictures in one shader than a phone’s chip takes, which is sixteen', () => {
      const paint = new GroundPaint(new GroundShape(island.habitatAt), undefined, new SeaSwell({ groundAt: () => -100 }));
      const mesh = new GroundMesh(MESH_SIZES.medium, paint, (wx, wz) => island.baseHeight(world(wx, wz)), island.baseHeight);
      mesh.update(PLACES.start, 0, 0);
      for (const style of paint.styles) {
        // The style that goes from one way of painting to the other has all there is.
        mesh.tryOn({ cuts: 'mouths', style });
        const { fragmentShader: code } = lit((mesh.group.children[0] as THREE.Mesh).material as THREE.Material);
        const pictures = new Set([...code.matchAll(/^\s*uniform\s+(?:highp\s+|lowp\s+|mediump\s+)?sampler\w+\s+(\w+)/gm)].map((m) => m[1]));
        expect(pictures).toContain('uShineSky');
        // And the sun's two shadow maps, which three declares itself.
        expect(pictures.size + 2).toBeLessThanOrEqual(16);
      }
      mesh.dispose();
      paint.dispose();
    });

    it('is no part of what is painted onto the sheets: they are kept while what is wet changes', () => {
      expect(readFileSync('src/game/ground/paintFast.ts', 'utf8')).not.toMatch(/uWetShine|wetDamp|wetFilm/);
    });
  });

  it('gives a pebble a shine when it is wet and a crumb of soil next to none', () => {
    const paint = new GroundPaint(new GroundShape(() => ({ kind: 'grass', moisture: 0.5 } as never)));
    const own = { ant: { value: new THREE.Vector3() }, eye: { value: new THREE.Vector3() } };
    const ball = lit(thingMaterial('ball', paint, own)).fragmentShader, stick = lit(thingMaterial('stick', paint, own)).fragmentShader;
    expect(ball).toContain(`( what == 1 || what == 2 ? 1.0 : 0.25 )`);
    expect(ball).toContain(`( what == 1 || what == 2 ? ${WET.rough.pebble.toFixed(3)} : 0.6 )`);
    // Rain gets into no nest, nor does the sky.
    expect(ball).toContain('float shineSky = nest.y');
    expect(stick).toContain('wetOn * ( 0.25 )');
    paint.dispose();
  });

  it('puts the sky on an insect’s shell without touching its colours, and leaves other skins alone', () => {
    const shell = new THREE.MeshStandardMaterial(), plain = new THREE.MeshStandardMaterial(), far = new THREE.MeshLambertMaterial();
    shellLight(shell);
    lightLikeGround(plain);
    shellLight(far);
    const a = lit(shell, 'standard').fragmentShader, b = lit(plain, 'standard').fragmentShader, c = lit(far).fragmentShader;
    expect(a).toContain('skyIn(');
    expect(a).toContain(`roughnessFactor *= mix( 1.0, ${WET.rough.shell}, uWetShine.x );`);
    expect(b).not.toContain('uWetShine');
    // The sky's light on her is in her own colour, not the sky's.
    expect(a).toContain('shineHue * dot( shineFrom');
    // The light one she wears far off is no shell: it has nothing to be smooth with.
    expect(c).not.toContain('uWetShine');
    // What her colour is made of is the same line for line.
    const colours = (code: string): string[] => code.split('\n').filter((line) => /diffuseColor(\.rgb)?\s*[*+]?=/.test(line));
    expect(colours(a)).toEqual(colours(b));
    expect(shell.customProgramCacheKey()).not.toBe(plain.customProgramCacheKey());
  });

  it('calls nothing by a name a hunter’s skin has for something of its own', () => {
    const theirs = [...readFileSync('src/game/hunters/skin.ts', 'utf8').matchAll(/^uniform \w+ (\w+);/gm)].map((m) => m[1]);
    expect(theirs).toContain('uShine');
    const shader: Shader = { uniforms: {}, vertexShader: '', fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    skyFor(shader);
    skyFor(shader);
    const ours = [...shader.fragmentShader.matchAll(/^uniform \w+ (\w+);/gm)].map((m) => m[1]).filter((name) => name in shineUniforms);
    expect(ours.sort()).toEqual(Object.keys(shineUniforms).sort());
    for (const name of ours) expect(theirs).not.toContain(name);
  });

  it('refuses a material whose light it can’t go by, and passes by a skin that isn’t one', () => {
    expect(() => shines({ uniforms: {}, fragmentShader: THREE.ShaderLib.lambert.fragmentShader }, { rough: 0.3 })).toThrow();
    const basic = { uniforms: {}, fragmentShader: THREE.ShaderLib.basic.fragmentShader };
    shinesAsSkin(basic);
    expect(basic.fragmentShader).toBe(THREE.ShaderLib.basic.fragmentShader);
  });
});

describe('the setting', () => {
  it('is on unless she turns it off, and no part of a preset', () => {
    expect(MY_DEFAULTS.wetShine).toBe(true);
    expect(readMine({ wetShine: false }).wetShine).toBe(false);
    expect(readMine({ wetShine: true }, readMine({ wetShine: false })).wetShine).toBe(true);
    for (const id of ['low', 'medium', 'high'] as const) {
      expect(PRESETS[id]).not.toHaveProperty('wetShine');
      expect(presetOf({ ...MY_DEFAULTS, ...PRESETS[id], wetShine: false } as typeof MY_DEFAULTS)).toBe(id);
    }
  });

  it('lets nothing through but on and off', () => {
    for (const rubbish of ['on', 1, null, {}, 'false']) expect(readMine({ wetShine: rubbish }).wetShine).toBe(true);
    expect(readMine({ wetShine: 'yes' }, readMine({ wetShine: false })).wetShine).toBe(false);
  });

  it('goes out and comes in with her other settings, and a file from before it loads as it did', () => {
    const off = readMine({ wetShine: false, shadows: 'high' });
    const text = settingsText(off, '3.0.91');
    expect(JSON.parse(text)).toMatchObject({ wetShine: false, shadows: 'high' });
    expect(parseSettings(text, MY_DEFAULTS)).toMatchObject({ wetShine: false, shadows: 'high' });
    // A file written by v3.0.90 says nothing of it: everything in it is taken, and this stays as she has it.
    const { wetShine: _, ...old } = JSON.parse(settingsText(readMine({ shadows: 'low', fov: 75, textures: 'high' }), '3.0.90')) as Record<string, unknown>;
    expect(old).not.toHaveProperty('wetShine');
    expect(parseSettings(JSON.stringify(old), MY_DEFAULTS)).toMatchObject({ shadows: 'low', fov: 75, textures: 'high', wetShine: true });
    expect(parseSettings(JSON.stringify(old), off)?.wetShine).toBe(false);
  });
});
