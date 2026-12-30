/**
 * WHAT THE SEA MIRRORS: the sky laid out flat, the eye's twin under the water,
 * and what the water's shader makes of the two. No picture is drawn here; what
 * is held is the arithmetic, the shader's words, and that water with no mirror
 * is to the letter the water it was.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LandMirror } from '../../src/engine/sea/LandMirror';
import { cutAtLevel, mirrorDrawn, mirroredPoint, mirroredWay, mirrorSize, seaInSight, twinOf, type SeaAsked } from '../../src/engine/sea/mirrorEye';
import { makeWaterLook, mirrorChunk, type MirrorLook, type WaterMirror } from '../../src/engine/sea/waterLook';
import { FLAT_SKY_FILL, FROM_FLAT_SKY_GLSL, fromFlatSky, isDue, TO_FLAT_SKY_GLSL, toFlatSky } from '../../src/engine/sky/flatSky';
import { View } from '../../src/engine/view/View';
import { SeaSwell } from '../../src/engine/world/sea/swell';

const LOOK: MirrorLook = { straight: 0.05, most: 0.72, bend: 0.6, lift: 0.05, smear: 0.09, soft: 1.5 };
const slot = (): { value: THREE.Texture } => ({ value: new THREE.Texture() });

interface Compiled {
  uniforms: Record<string, { value: unknown }>;
  vertexShader: string;
  fragmentShader: string;
}

function compile(mirror?: WaterMirror, more: Partial<Parameters<typeof makeWaterLook>[0]> = {}): { key: string; shader: Compiled } {
  const look = makeWaterLook({
    swell: new SeaSwell({ groundAt: () => -4000 }), ripple: slot(), foam: slot(), green: 0, surf: 1, sink: true, edgeLo: 0.1, edgeHi: 0.4, midAt: 700, deepAt: 2600, texAmp: 0.4, advected: false, shore: true, mirror, ...more,
  });
  const shader: Compiled = {
    uniforms: {}, vertexShader: ['#include <common>', 'void main() {', '#include <begin_vertex>', '}'].join('\n'),
    fragmentShader: ['#include <common>', 'void main() {', '#include <map_fragment>', '#include <normal_fragment_maps>', '#include <lights_fragment_end>', '}'].join('\n'),
  };
  (look.material.onBeforeCompile as (s: Compiled) => void)(shader);
  return { key: look.material.customProgramCacheKey(), shader };
}

describe('the sky laid out flat', () => {
  it('has straight up in the middle and the horizon on a circle near the edge', () => {
    expect(toFlatSky(0, 1, 0)).toEqual([0.5, 0.5]);
    for (const a of [0, 1, 2, 3, 4, 5]) {
      const [u, v] = toFlatSky(Math.sin(a), 0, Math.cos(a));
      expect(Math.hypot(u - 0.5, v - 0.5)).toBeCloseTo(FLAT_SKY_FILL / 2, 12);
    }
  });

  it('finds every way to look again from its place, down to a little under the horizon', () => {
    for (let i = 0; i < 400; i += 1) {
      const a = i * 2.399963, y = -0.05 + (1.05 * i) / 399, flat = Math.sqrt(1 - y * y), way = [Math.sin(a) * flat, y, Math.cos(a) * flat] as const;
      const [u, v] = toFlatSky(...way);
      expect(u).toBeGreaterThan(0);
      expect(u).toBeLessThan(1);
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThan(1);
      const back = fromFlatSky(u, v);
      for (const k of [0, 1, 2]) expect(back[k]).toBeCloseTo(way[k], 10);
    }
  });

  it('says the same in the shader as it works out here', () => {
    const half = (0.5 * FLAT_SKY_FILL).toFixed(3);
    expect(TO_FLAT_SKY_GLSL).toBe(`vec2 toFlatSky(vec3 d) { return d.xz * (${half} / (1.0 + d.y)) + 0.5; }`);
    expect(FROM_FLAT_SKY_GLSL).toContain(`(uv - 0.5) / ${half}`);
    expect(FROM_FLAT_SKY_GLSL).toContain('vec3(2.0 * p.x, 1.0 - q, 2.0 * p.y) / (1.0 + q)');
  });

  it('is painted every few frames, not for each', () => {
    expect([0, 1, 5, 6, 7, 12].map((f) => isDue(f, 6))).toEqual([true, false, false, true, false, true]);
    expect([3, 4].map((f) => isDue(f, 1))).toEqual([true, true]);
  });
});

describe('the eye’s twin under the water', () => {
  it('stands as far under the level as the eye stands over it, and looks up where the eye looks down', () => {
    expect(mirroredPoint([3, 7, -2], 0)).toEqual([3, -7, -2]);
    expect(mirroredPoint([3, 7, -2], 2)).toEqual([3, -3, -2]);
    expect(mirroredWay([0.6, -0.8, 0])).toEqual([0.6, 0.8, 0]);
    expect(twinOf([10, 250, 4], 0, 2)).toEqual([10, -250, 4]);
    // An ant's eye a millimetre over the water: the twin keeps its least depth.
    expect(twinOf([10, 0.1, 4], 0, 2)).toEqual([10, -2, 4]);
  });

  it('shows a point of the land where the water shows it to the eye', () => {
    const eye = new THREE.PerspectiveCamera(60, 932 / 430, 1200, 6e6), mirror = new LandMirror({ layer: 2, wide: 480, least: 0.01, room: 0.12 });
    for (const [pitch, turn, high] of [[-0.05, 0.3, 4], [-0.5, -1.1, 260], [-0.9, 2.2, 3000], [0.1, 0, 30]] as const) {
      eye.position.set(120, high, -40);
      eye.rotation.set(pitch, turn, 0, 'YXZ');
      eye.updateMatrixWorld(true);
      mirror.aim(eye, 0);
      const ahead = eye.getWorldDirection(new THREE.Vector3());
      for (const [far, side, up] of [[900, 0.1, 80], [20_000, -0.3, 3000], [400_000, 0.2, 90_000]] as const) {
        const tree = new THREE.Vector3(eye.position.x + ahead.x * far - ahead.z * far * side, up, eye.position.z + ahead.z * far + ahead.x * far * side);
        // Where on the water it is seen: on the line from the eye to its mirror image.
        const image = new THREE.Vector3(...mirroredPoint([tree.x, tree.y, tree.z], 0)), t = eye.position.y / (eye.position.y - image.y);
        const onWater = eye.position.clone().lerp(image, t);
        expect(onWater.y).toBeCloseTo(0, 6);
        const at = (p: THREE.Vector3): THREE.Vector4 => new THREE.Vector4(p.x, p.y, p.z, 1).applyMatrix4(mirror.place.value);
        const a = at(tree), b = at(onWater);
        expect(a.w).toBeGreaterThan(0);
        expect(b.x / b.w).toBeCloseTo(a.x / a.w, 6);
        expect(b.y / b.w).toBeCloseTo(a.y / a.w, 6);
      }
    }
  });

  it('sees a little more to every side than the eye, for what a wave bends in', () => {
    const eye = new THREE.PerspectiveCamera(60, 2, 1200, 6e6), mirror = new LandMirror({ layer: 2, wide: 480, least: 2, room: 0.12 });
    eye.position.set(0, 50, 0);
    eye.updateMatrixWorld(true);
    mirror.aim(eye, 0);
    expect(Math.tan((mirror.twin.fov * Math.PI) / 360)).toBeCloseTo(Math.tan(Math.PI / 6) * 1.12, 9);
    expect(mirror.twin.layers.mask).toBe(1 << 2);
  });

  it('has its picture begin at the water’s level, and nothing under the water in it', () => {
    const twin = new THREE.PerspectiveCamera(60, 2, 1200, 6e6);
    twin.position.set(0, -30, 0);
    twin.lookAt(0, -30 + 0.2, -1);
    twin.updateMatrixWorld(true);
    const before = [...twin.projectionMatrix.elements];
    const level = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0).applyMatrix4(twin.matrixWorldInverse);
    cutAtLevel(twin.projectionMatrix.elements, [level.normal.x, level.normal.y, level.normal.z, level.constant]);
    // Where a point is in the picture is untouched: only how deep it counts as.
    for (const i of [0, 1, 3, 4, 5, 7, 8, 9, 11, 12, 13, 15]) expect(twin.projectionMatrix.elements[i]).toBe(before[i]);
    const deep = (x: number, y: number, z: number): number => {
      const p = new THREE.Vector4(x, y, z, 1).applyMatrix4(twin.matrixWorldInverse).applyMatrix4(twin.projectionMatrix);
      return p.z / p.w;
    };
    // On the level it is the very nearest there is, over it farther, under it cut away.
    for (const z of [-50, -5000, -400_000]) {
      expect(deep(30, 0, z)).toBeCloseTo(-1, 6);
      expect(deep(30, 0.5, z)).toBeGreaterThan(-1);
      expect(deep(30, -30 + 0.3 * -z, z)).toBeLessThan(1);
      expect(deep(30, -0.5, z)).toBeLessThan(-1);
    }
    // And of two on one line of sight the nearer is the nearer.
    expect(deep(0, 100, -1000)).toBeLessThan(deep(0, 230, -2000));
  });

  it('is a small picture shaped like the screen', () => {
    expect(mirrorSize(1864, 860, 480)).toEqual([480, 222]);
    expect(mirrorSize(932, 430, 480)).toEqual([480, 222]);
    expect(mirrorSize(300, 600, 480)).toEqual([300, 600]);
    expect(mirrorSize(0, 0, 480)).toEqual([2, 2]);
  });

  it('is drawn only when some sea is seen from over it', () => {
    const all = { sky: true, land: true, shown: true, seaInSight: true, over: 3 };
    expect(mirrorDrawn(all)).toEqual({ sky: true, land: true });
    expect(mirrorDrawn({ ...all, land: false })).toEqual({ sky: true, land: false });
    // Off, down in a nest, with no sea in the picture, under water.
    for (const not of [{ sky: false }, { shown: false }, { seaInSight: false }, { over: -4 }, { over: 0 }]) expect(mirrorDrawn({ ...all, ...not })).toEqual({ sky: false, land: false });
  });
});

describe('whether any sea is in the picture', () => {
  // Land to the west of x = 0, falling eight centimetres in a metre, and sea to the east of it.
  const beach = (wx: number): number => -wx * 0.08;
  const ask = (more: Partial<SeaAsked>): boolean => {
    let soundings = 0;
    const is = seaInSight({ wx: -500, wz: 0, over: 43, aheadX: 1, aheadZ: 0, pitch: -0.1, halfHigh: Math.PI / 6, aspect: 932 / 430, far: 6e6, groundAt: (wx) => { soundings += 1; return beach(wx); }, ...more });
    // Never many: it is asked while she plays.
    expect(soundings).toBeLessThan(700);
    return is;
  };

  it('is, looking out to sea or along the shore, and is not with her back to it', () => {
    expect(ask({})).toBe(true);
    expect(ask({ aheadX: 0.2, aheadZ: 1 })).toBe(true);
    expect(ask({ aheadX: -1, aheadZ: 0 })).toBe(false);
    expect(ask({ aheadX: -1, aheadZ: 0.6 })).toBe(false);
    // Far inland no way of looking finds any, and from a hill a sea kilometres off is found.
    expect(ask({ wx: -9e6, aheadX: 1 })).toBe(false);
    expect(ask({ wx: -300_000, over: 24_000 + 43, aheadX: 1, pitch: -0.05 })).toBe(true);
  });

  it('is not where the land hides it: an island has a far coast behind its hills', () => {
    // A cone 1,000 m high and 20 km from the middle to the shore.
    const cone = (x: number, z: number): number => 100_000 * (1 - Math.hypot(x, z) / 2_000_000);
    const from = (x: number, eye: number, ahead: number, pitch = -0.4): boolean => ask({ wx: x, wz: 0, over: cone(x, 0) + eye, aheadX: ahead, pitch, groundAt: cone });
    // 30 m up the beach: the sea before her, and the hill, not the coast beyond it, behind.
    expect([from(1_997_000, 3, 1), from(1_997_000, 3, -1)]).toEqual([true, false]);
    // An ant in a hollow in the middle sees none, whichever way; from the peak it is there.
    const bowl = (x: number, z: number): number => cone(x, z) - 30_000 * Math.max(0, 1 - Math.hypot(x, z) / 400_000);
    for (const [aheadX, aheadZ] of [[1, 0], [-1, 0], [0, 1]]) expect(ask({ wx: 0, wz: 0, over: bowl(0, 0) + 3, aheadX, aheadZ, pitch: -0.4, groundAt: bowl })).toBe(false);
    expect(ask({ wx: 0, wz: 0, over: cone(0, 0) + 200, pitch: -0.4, groundAt: cone })).toBe(true);
    // The survey a few centimetres higher than the ground as it is drawn hides nothing from an ant on the beach.
    expect(ask({ wx: -300, over: 25, groundAt: (x) => beach(x) + (x < -250 ? 0 : 4) })).toBe(true);
  });

  it('is not when the picture is all sky, or the eye is under water', () => {
    expect(ask({ pitch: 0.8 })).toBe(false);
    expect(ask({ over: -5 })).toBe(false);
    expect(ask({ over: 0 })).toBe(false);
  });

  it('is, looking straight down from over it, whichever way she is turned, and not from over land', () => {
    for (const [x, z] of [[0, 0], [1, 0], [-1, 0], [0, -1]]) {
      expect(ask({ wx: 4000, over: 300, aheadX: x * 1e-9, aheadZ: z * 1e-9, pitch: -Math.PI / 2 })).toBe(true);
      expect(ask({ wx: -40_000, over: 3500, aheadX: x * 0.02, aheadZ: z * 0.02, pitch: -1.5 })).toBe(false);
    }
    // Steeply down from over the beach, with her back to the sea: it is in the picture's lower edge all the same.
    expect(ask({ wx: -100, over: 300, aheadX: -1, aheadZ: 0, pitch: -1.1 })).toBe(true);
  });
});

describe('what is in sight for the twin is left in', () => {
  const camera = (): THREE.PerspectiveCamera => new THREE.PerspectiveCamera(60, 932 / 430, 0.1, 1e6);

  it('keeps the hill that stands over the picture and in the water all the same', () => {
    const c = camera(), plain = new View(), wide = new View();
    c.position.set(0, 300, 0);
    // Looking down at the sea, half a right angle.
    c.lookAt(0, 300 - 1000, -1000);
    c.updateMatrixWorld(true);
    plain.look(c);
    wide.look(c, 0, 1.12);
    // A hill ahead, far over the picture's upper edge.
    const hill = [0, 2500 - 300, -4000] as const;
    expect(plain.sees(...hill, 300)).toBe(false);
    expect(wide.sees(...hill, 300)).toBe(true);
    // Its twin is no reason to draw what is behind her, or under the water.
    expect(wide.sees(0, 2500 - 300, 4000, 300)).toBe(false);
    expect(wide.sees(0, -400, -60, 5)).toBe(false);
    // And all the eye saw is seen still.
    for (const [x, y, z] of [[0, -300, -300], [200, -280, -700], [-400, -300, -900]]) expect([plain.sees(x, y, z, 1), wide.sees(x, y, z, 1)]).toEqual([true, true]);
  });

  it('has everything that is in the twin’s picture', () => {
    const c = camera(), wide = new View(), mirror = new LandMirror({ layer: 2, wide: 480, least: 0.01, room: 0.12 });
    let inside = 0;
    for (let k = 0; k < 40; k += 1) {
      c.position.set(k * 13 - 200, 2 + ((k * 37) % 400), k * 7);
      c.rotation.set(-0.9 + ((k * 0.37) % 1.1), k * 0.7, 0, 'YXZ');
      c.updateMatrixWorld(true);
      wide.look(c, 0, 1.12);
      mirror.aim(c, 0);
      for (let i = 0; i < 80; i += 1) {
        const p = new THREE.Vector3(Math.sin(i * 1.7) * 10 ** (1 + (i % 4)), Math.abs(Math.cos(i * 0.9)) * 10 ** (i % 5), Math.cos(i * 2.3) * 10 ** (1 + (i % 4))).add(new THREE.Vector3(c.position.x, 0, c.position.z));
        const q = new THREE.Vector4(p.x, p.y, p.z, 1).applyMatrix4(mirror.place.value);
        if (q.w <= 0 || q.x < 0 || q.x > q.w || q.y < 0 || q.y > q.w) continue;
        inside += 1;
        p.sub(wide.eye);
        expect(wide.sees(p.x, p.y, p.z, 0)).toBe(true);
      }
    }
    expect(inside).toBeGreaterThan(300);
  });

  it('changes nothing where there is no mirror', () => {
    const c = camera(), plain = new View(), same = new View();
    c.position.set(5, 40, 5);
    c.lookAt(100, 0, -300);
    c.updateMatrixWorld(true);
    plain.look(c);
    same.look(c, null);
    for (let i = 0; i < 300; i += 1) {
      const p = [Math.sin(i) * 900, Math.cos(i * 1.3) * 400, Math.sin(i * 0.7) * 900] as const;
      expect(same.sees(...p, 20)).toBe(plain.sees(...p, 20));
    }
    // Asking for a mirror, or no longer, is a view taken anew.
    const before = same.version;
    same.look(c, 0);
    expect(same.version).toBe(before + 1);
  });
});

describe('the water’s shader with a mirror', () => {
  const sky = slot(), picture = slot(), place = { value: new THREE.Matrix4() };
  const onlySky: WaterMirror = { sky, look: LOOK }, withLand: WaterMirror = { sky, land: { picture, place }, look: LOOK };

  it('is to the letter the water it was where no mirror is asked for', () => {
    const { shader } = compile();
    expect(shader.fragmentShader).toContain('totalEmissiveRadiance += skyLit * min(fres, 0.85) * 0.5;');
    for (const word of ['uSkyMirror', 'uLandMirror', 'toFlatSky', 'mirrored', 'vLandPlace']) expect(shader.fragmentShader + shader.vertexShader).not.toContain(word);
    expect(Object.keys(shader.uniforms)).not.toContain('uSkyMirror');
  });

  it('is another program for each kind of mirror, and for other numbers', () => {
    const keys = [compile().key, compile(onlySky).key, compile(withLand).key, compile({ sky, look: { ...LOOK, most: 0.5 } }).key];
    expect(new Set(keys).size).toBe(4);
    expect(compile(onlySky).key).toBe(compile({ sky: slot(), look: { ...LOOK } }).key);
  });

  it('reads the sky’s flat picture, and the land’s only when there is one', () => {
    const a = compile(onlySky).shader, b = compile(withLand).shader;
    expect(a.uniforms.uSkyMirror).toBe(sky);
    expect(a.fragmentShader).toContain('texture2D(uSkyMirror, toFlatSky(normalize(way)))');
    expect(a.fragmentShader).toContain(TO_FLAT_SKY_GLSL);
    expect(a.fragmentShader + a.vertexShader).not.toContain('LandMirror');
    expect(b.uniforms.uLandMirror).toBe(picture);
    expect(b.uniforms.uLandPlace).toBe(place);
    // Where the level sea would be, not where a wave has lifted it to.
    expect(b.vertexShader).toContain('vLandPlace = uLandPlace * modelMatrix * vec4(position, 1.0);');
    // Its colours are the screen's, and are turned back. It is read soft, and pushed up and down more than to the side.
    expect(b.fragmentShader).toContain('sRGBTransferEOTF(land).rgb');
    expect(b.fragmentShader).toContain('textureLod(uLandMirror, clamp(at, 0.004, 0.996), 1.500)');
    expect(b.fragmentShader).toContain('vec2(lean.x * 0.35, lean.z) * 0.090');
  });

  it('weighs it by how flat the look is, takes it off the water’s own light, and leaves foam and the underside alone', () => {
    const glsl = mirrorChunk(onlySky, true, true);
    expect(glsl).toContain('if (toEye.y > 0.0) {');
    expect(glsl).toContain('mirrored = min(0.720, mix(0.050, 1.0, along2 * along2)) * (1.0 - gFoam);');
    expect(glsl).toContain('reflectedLight.directDiffuse *= 1.0 - mirrored;');
    expect(glsl).toContain('skyLit * min(fres, 0.85) * 0.5 * (1.0 - mirrored) + thrown * mirrored');
    // Bent by ripples and by the wave's slope, by the share that is asked for of what tilts the light (0.75 and 1.5).
    expect(glsl).toContain('gRn.xy * 0.450 * gBody - vSwell * 0.900');
    expect(mirrorChunk(onlySky, false, false)).not.toContain('vSwell');
    expect(mirrorChunk(onlySky, false, false)).not.toContain('gCover');
    // The rule itself, run here: straight down nearly none of it, along the water the most there is, never more.
    const [, rule] = /mirrored = (min\(.*\)) \* \(1\.0 - gFoam\);/.exec(glsl) as RegExpExecArray;
    const share = (along: number): number => (new Function('along', 'along2', 'min', 'mix', `return ${rule};`) as (...a: unknown[]) => number)(along, along * along, Math.min, (a: number, b: number, t: number) => a + (b - a) * t);
    expect(share(0)).toBeCloseTo(0.05, 9);
    expect(share(0.5)).toBeCloseTo(0.05 + 0.95 / 16, 9);
    expect(share(1)).toBe(0.72);
    for (let a = 0; a < 1; a += 0.01) expect(share(a + 0.01)).toBeGreaterThanOrEqual(share(a));
  });

  it('tells the foam to the mirror on water that is no shore, too', () => {
    const { shader } = compile(onlySky, { shore: false });
    expect(shader.fragmentShader).toContain('float gFoam = 0.0;');
    expect(shader.fragmentShader).toContain('gFoam = foam;');
    expect(shader.fragmentShader).not.toContain('gCover');
  });
});
