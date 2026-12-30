/**
 * The drawn sky: it follows the real sun and the weather without a jump, meets
 * the fog, is drawn in the far picture alone, and downloads nothing.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SkyView, sunVector } from '../../src/engine/sky/SkyView';
import { skyLook } from '../../src/engine/sky/skyLook';
import type { SunPosition } from '../../src/engine/world/weather/solar';
import { FAIR, type WeatherNow } from '../../src/engine/world/weather/weather';
import { FROM_FLAT_SKY_GLSL } from '../../src/engine/sky/flatSky';
import { cloudsFor, DrawnSky, stormOf } from '../../src/game/world/drawnSky';

const DEG = Math.PI / 180;
const sun = (elevation: number, azimuth = 250): SunPosition => ({ elevation: elevation * DEG, azimuth: azimuth * DEG, declination: 0, equationOfTimeMinutes: 0 });
const weather = (over: Partial<WeatherNow> = {}): WeatherNow => ({ ...FAIR, cloud: 0.3, rainMmHr: 0, ...over });
const light = (c: THREE.Color): number => c.r * 0.21 + c.g * 0.72 + c.b * 0.07;

describe('the drawn sky', () => {
  it('puts its sun where the real one is, and the moon over the other horizon', () => {
    const sky = new DrawnSky();
    for (const [up, round] of [[44, 180], [2, 245], [-30, 300]]) {
      sky.update(sun(up, round), weather(), 0);
      expect(sky.uniforms.uSunDir.value.distanceTo(sunVector(round * DEG, up * DEG))).toBeLessThan(1e-6);
      expect(sky.uniforms.uMoonDir.value.dot(sky.uniforms.uSunDir.value)).toBeLessThan(-0.9);
    }
  });

  it('never jumps, all the way through a day', () => {
    const sky = new DrawnSky(), u = sky.uniforms;
    const read = (): number[] => [u.uZenith, u.uHorizon, u.uRim, u.uGlow, u.uCloudLit, u.uCloudShade].flatMap((c) => c.value.toArray()).concat(u.uStars.value, u.uMoon.value, u.uGlowAmount.value);
    sky.update(sun(-80), weather(), 0);
    let before = read();
    for (let e = -80; e <= 80; e += 0.1) {
      sky.update(sun(e), weather(), 0);
      const now = read();
      now.forEach((v, i) => expect(Math.abs(v - before[i])).toBeLessThan(0.03));
      before = now;
    }
  });

  it('has stars and a moon at night, and neither by day', () => {
    const sky = new DrawnSky(), u = sky.uniforms;
    sky.update(sun(-40), weather(), 0);
    expect([u.uStars.value, u.uMoon.value]).toEqual([1, 1]);
    sky.update(sun(45), weather(), 0);
    expect([u.uStars.value, u.uMoon.value]).toEqual([0, 0]);
  });

  it('closes over with cloud and darkens with rain', () => {
    expect(cloudsFor(0)).toBeLessThan(cloudsFor(0.3));
    expect(cloudsFor(1)).toBeGreaterThan(1);
    expect(stormOf(weather({ cloud: 0.4 }))).toBe(0);
    expect(stormOf(weather({ cloud: 1 }))).toBeLessThan(0.5);
    expect(stormOf(weather({ cloud: 1, rainMmHr: 15 }))).toBeGreaterThan(0.95);
    const sky = new DrawnSky();
    sky.update(sun(45), weather(), 0);
    const fair = light(sky.rim);
    sky.update(sun(45), weather({ cloud: 1, rainMmHr: 15 }), 0);
    expect(light(sky.rim)).toBeLessThan(fair * 0.7);
  });

  it('is drawn in the far picture only, or it would cover it', () => {
    expect(new DrawnSky().mesh.layers.isEnabled(0)).toBe(false);
  });

  it('gives the fog its own rim, leaves the lights to the look, and asks for no photograph', () => {
    const own = new DrawnSky(), view = new SkyView({ tier: 'high', own });
    const key = new THREE.DirectionalLight(), hemisphere = new THREE.HemisphereLight(), fog = new THREE.Fog(0), background = new THREE.Color();
    view.bind({ sun: key, hemisphere, fog, background });
    const camera = new THREE.PerspectiveCamera(60, 2, 1, 6000);
    const now = weather(), at = sun(1), look = skyLook(now, at);
    own.update(at, now, 0.016);
    view.update(look, camera);
    expect(view.group.children).toEqual([own.mesh]);
    expect(view.resident).toEqual([]);
    expect(fog.color.equals(own.rim)).toBe(true);
    expect(background.equals(own.rim)).toBe(true);
    expect(key.intensity).toBe(look.sunIntensity);
    expect(hemisphere.color.equals(new THREE.Color().setRGB(look.hemisphereSky.r, look.hemisphereSky.g, look.hemisphereSky.b, THREE.SRGBColorSpace))).toBe(true);
    view.dispose();
    own.dispose();
    expect(own.mesh.parent).toBeNull();
  });
  it('is painted flat for water to mirror by the same shader and the very same numbers', () => {
    const sky = new DrawnSky(), mesh = sky.mesh as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    expect(sky.flat.fragmentShader).toBe(mesh.material.fragmentShader);
    expect(sky.flat.uniforms).toBe(mesh.material.uniforms);
    expect(sky.flat.uniforms).toBe(sky.uniforms);
    // Only the flat one is told so, and looks its way up from a place in the picture.
    expect([sky.flat.defines?.FLAT, mesh.material.defines?.FLAT]).toEqual(['', undefined]);
    expect(sky.flat.fragmentShader).toContain(FROM_FLAT_SKY_GLSL);
    expect(sky.flat.fragmentShader).toContain('vec3 d = fromFlatSky(vUv);');
    // Stars are finer than its dots: they are left to the dome.
    const stars = sky.flat.fragmentShader.indexOf('if (uStars * uWhole > 0.01'), guard = sky.flat.fragmentShader.lastIndexOf('#ifndef FLAT', stars);
    expect(guard).toBeGreaterThan(0);
    expect(sky.flat.fragmentShader.slice(guard, stars)).not.toContain('#endif');
    expect([sky.flat.fog, sky.flat.toneMapped, sky.flat.depthTest]).toEqual([false, false, false]);
    sky.dispose();
  });
});
