/**
 * The island's pictures: the manifest and the files agree, only the chosen size
 * is ever loaded, and whatever goes wrong there is still a look to fall back to.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { broadleafGeometry } from '../../src/engine/flora/leafy';
import { fernGeometry, flowerGeometry, leafGeometry } from '../../src/engine/flora/WorldObjects';
import type { Habitat } from '../../src/engine/world/habitat';
import { heightSide, heightUrl, isTextureChoice, MATERIAL_NAMES, MATERIALS, pictureBytes, pictureSide, pictureUrl, TEXTURE_CHOICES, type PictureQuality, type TextureChoice } from '../../src/game/ground/materials';
import { GroundPaint } from '../../src/game/ground/paint';
import { noPictures, Pictures } from '../../src/game/ground/Pictures';
import { leaning, REACH } from '../../src/game/ground/relief';
import { GroundShape } from '../../src/game/ground/shape';
import { unrolled } from '../../src/game/ground/unrolled';
import { MY_DEFAULTS, readMine } from '../../src/game/mine';
import { DEPTH_LENGTHS, TEXTURE_LEVELS } from '../../src/game/settings';

const QUALITIES = TEXTURE_CHOICES.map((c) => c.id).filter((id): id is PictureQuality => id !== 'original');

/** Width and height out of a WebP file's own header. */
function sizeOf(path: string): readonly [number, number] {
  const b = readFileSync(path);
  expect(b.toString('ascii', 0, 4) + b.toString('ascii', 8, 12)).toBe('RIFFWEBP');
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
  }
  return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
}

const fileOf = (url: string): string => `public${url.split('?')[0]}`;

describe('the manifest', () => {
  it('has every picture at every size, and each file is the size it says', () => {
    for (const q of QUALITIES) {
      for (const name of MATERIAL_NAMES) {
        const path = fileOf(pictureUrl(name, q));
        expect(existsSync(path), path).toBe(true);
        expect(sizeOf(path), path).toEqual([pictureSide(q), pictureSide(q)]);
        const height = fileOf(heightUrl(name, q));
        expect(sizeOf(height), height).toEqual([heightSide(q), heightSide(q)]);
      }
      expect(readdirSync(`public/tex/env/${q}`)).toHaveLength(MATERIAL_NAMES.length + 1);
      expect(readdirSync(`public/tex/env/${q}/height`)).toHaveLength(MATERIAL_NAMES.length);
    }
    expect(QUALITIES.map(pictureSide)).toEqual([128, 256, 512, 1024, 2048]);
    expect(QUALITIES.map(heightSide)).toEqual([128, 256, 512, 1024, 1024]);
  });

  it('lays a picture just as wide at every quality: the width is the material’s and has no quality in it', () => {
    for (const name of MATERIAL_NAMES) {
      expect(MATERIALS[name].repeat).toBeGreaterThan(0);
      expect(Object.keys(MATERIALS[name]).some((k) => QUALITIES.includes(k as PictureQuality))).toBe(false);
    }
    expect(MATERIALS.soil.repeat).toBeGreaterThanOrEqual(3);
    expect(MATERIALS.soil.repeat).toBeLessThanOrEqual(5);
  });

  it('starts at Medium, and a kept choice comes back unless it is rubbish', () => {
    expect(MY_DEFAULTS.textures).toBe('medium');
    expect(readMine({ textures: 'high' }).textures).toBe('high');
    expect(readMine({ textures: 'enormous' }).textures).toBe('medium');
    expect(readMine({}).textures).toBe('medium');
    expect(isTextureChoice('original')).toBe(true);
  });

  it('knows what each takes: every picture and its shape', () => {
    expect(pictureBytes('original')).toBe(0);
    expect(MATERIAL_NAMES).toHaveLength(12);
    expect(QUALITIES.map((q) => Math.round(pictureBytes(q) / 1_048_576))).toEqual([2, 8, 32, 128, 320]);
  });
});

/** A stand-in for the network and the chip. */
function rig(options: { fail?: (url: string) => boolean; slow?: boolean } = {}) {
  const asked: string[] = [];
  const onChip = new Set<THREE.Texture>();
  let most = 0;
  const waiting: (() => void)[] = [];
  const events = new Map<string, () => void>();
  const closed = vi.fn();
  const pictures = new Pictures({
    gl: {
      initTexture: (t: THREE.Texture) => {
        onChip.add(t);
        most = Math.max(most, onChip.size);
        t.addEventListener('dispose', () => onChip.delete(t));
      },
      domElement: { addEventListener: (n: string, f: () => void) => events.set(n, f), removeEventListener: (n: string) => events.delete(n) } as never,
    },
    fetchPicture: async (url) => {
      asked.push(url);
      if (options.slow === true) await new Promise<void>((done) => waiting.push(done));
      if (options.fail?.(url) === true) throw new Error('no signal');
      const height = url.includes('/height/');
      const q = url.split('/').at(height ? -3 : -2) as PictureQuality;
      const side = height ? heightSide(q) : pictureSide(q);
      return { width: side, height: side, close: closed };
    },
    pointsOf: (b) => new Uint8Array(b.width * b.height * 4),
  });
  const colours = (): THREE.Texture[] => [...onChip].filter((t) => t.name !== 'relief');
  const sides = (): number[] => colours().map((t) => t.userData.side as number);
  const shapes = (): number[] => [...onChip].filter((t) => t.name === 'relief').map((t) => t.userData.side as number);
  const next = async (): Promise<void> => {
    waiting.shift()?.();
    await new Promise((done) => setTimeout(done, 0));
  };
  return { pictures, asked, onChip, colours, sides, shapes, most: () => most, next, events, closed };
}

const names = Object.entries(noPictures()).filter(([, u]) => u.value instanceof THREE.DataTexture).map(([n]) => n);
const ALL = MATERIAL_NAMES.length;
const all = (side: number): number[] => Array.from({ length: ALL }, () => side);

describe('which pictures are on the chip', () => {
  it('has only the chosen size: each picture asked for once and there, and the decoded copies let go', async () => {
    const r = rig();
    await r.pictures.use('medium');
    expect(r.asked).toEqual([...MATERIAL_NAMES.map((n) => pictureUrl(n, 'medium')), ...MATERIAL_NAMES.map((n) => heightUrl(n, 'medium'))]);
    expect(r.sides()).toEqual(all(512));
    expect(r.shapes()).toEqual([512]);
    expect(r.closed).toHaveBeenCalledTimes(ALL * 2);
    // What the chip has, the page needn't keep.
    expect(r.pictures.uniforms.uRelief.value.image.data).toBeNull();
    expect(new Set(names.map((n) => r.pictures.uniforms[n].value)).size).toBe(ALL);
    r.pictures.settle();
    expect(r.pictures.uniforms.uPhoto.value).toBe(1);
  });

  it('says how much of an order is there, from nothing to all, and starts from nothing again with the next', async () => {
    const r = rig({ slow: true });
    expect(r.pictures.arrived).toBe(1);
    const done = r.pictures.use('low');
    const seen = [r.pictures.arrived];
    for (let i = 0; i < ALL * 2; i += 1) {
      await r.next();
      seen.push(r.pictures.arrived);
    }
    await done;
    expect(seen).toEqual(Array.from({ length: ALL * 2 + 1 }, (_, i) => i / (ALL * 2)));
    // Only what it lacks counts: the shapes let go, the colours stay as they are.
    await r.pictures.use('low', false);
    expect(r.pictures.arrived).toBe(1);
    void r.pictures.use('medium', false);
    expect(r.pictures.arrived).toBe(0);
    await r.next();
    expect(r.pictures.arrived).toBeCloseTo(1 / ALL);
    r.pictures.dispose();
  });

  it('has all its files on their way at once, unpacks them one by one, and calls them off when another size is picked', async () => {
    const started: string[] = [], off: string[] = [];
    let unpacking = 0, most = 0;
    vi.stubGlobal('fetch', (url: string, { signal }: { signal: AbortSignal }) => {
      started.push(url);
      return new Promise((done, fail) => {
        signal.addEventListener('abort', () => { off.push(url); fail(new Error('called off')); });
        if (!url.includes('/high/')) setTimeout(() => done({ ok: true, blob: async () => url }), 0);
      });
    });
    vi.stubGlobal('createImageBitmap', async (url: string) => {
      unpacking += 1;
      most = Math.max(most, unpacking);
      await new Promise((done) => setTimeout(done, 0));
      unpacking -= 1;
      const side = pictureSide(url.split('/').at(-2) as PictureQuality);
      return { width: side, height: side };
    });
    const pictures = new Pictures({ gl: { initTexture: () => undefined } });
    const high = pictures.use('high', false);
    expect(started).toHaveLength(ALL);
    const low = pictures.use('low', false);
    await Promise.all([high, low]);
    expect(off).toEqual(MATERIAL_NAMES.map((n) => pictureUrl(n, 'high')));
    expect(started).toHaveLength(ALL * 2);
    expect([pictures.now, pictures.arrived, most]).toEqual(['low', 1, 1]);
    expect(pictures.words).not.toContain('didn’t load');
    pictures.dispose();
    vi.unstubAllGlobals();
  });

  it('mips and wraps alike at every quality, and reads them as colours', async () => {
    const seen = new Set<string>();
    for (const q of QUALITIES) {
      const r = rig();
      await r.pictures.use(q);
      for (const t of r.colours()) seen.add([t.minFilter, t.magFilter, t.generateMipmaps, t.anisotropy, t.wrapS, t.wrapT, t.colorSpace].join());
      r.pictures.dispose();
      expect(r.onChip.size).toBe(0);
    }
    expect([...seen]).toEqual([[THREE.LinearMipmapLinearFilter, THREE.LinearFilter, true, 8, THREE.RepeatWrapping, THREE.RepeatWrapping, THREE.SRGBColorSpace].join()]);
  });

  it('changes size one picture at a time, never holding two whole sets', async () => {
    const r = rig();
    await r.pictures.use('medium');
    await r.pictures.use('high');
    expect(r.sides()).toEqual(all(1024));
    expect(r.shapes()).toEqual([1024]);
    // One colour picture more than a set, and its one stack of shapes.
    expect(r.most()).toBe(ALL + 2);
    expect(r.pictures.now).toBe('high');
    // The new look never went away while it changed.
    r.pictures.tick(1);
    expect(r.pictures.uniforms.uPhoto.value).toBe(1);
  });

  it('goes back to the original look with nothing left on the chip, and loads nothing for it', async () => {
    const r = rig();
    await r.pictures.use('original');
    expect(r.asked).toEqual([]);
    await r.pictures.use('low');
    await r.pictures.use('original');
    expect(r.onChip.size).toBe(0);
    expect(r.pictures.uniforms.uPhoto.value).toBe(0);
    expect(r.asked).toHaveLength(ALL * 2);
  });

  it('follows the last choice when they come faster than the pictures', async () => {
    const r = rig({ slow: true });
    const first = r.pictures.use('ultra');
    await r.next();
    const second = r.pictures.use('low');
    for (let i = 0; i < ALL * 2 + 4; i += 1) await r.next();
    await Promise.all([first, second]);
    expect(r.pictures.now).toBe('low');
    expect(r.sides()).toEqual(all(256));
  });
});

describe('when the pictures don’t come', () => {
  it('keeps the original look, says so, and tries again when asked again', async () => {
    let down = true;
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const r = rig({ fail: () => down });
    await r.pictures.use('medium');
    expect(r.pictures.now).toBe('original');
    expect(r.pictures.uniforms.uPhoto.value).toBe(0);
    expect(r.pictures.words).toContain('didn’t load');
    down = false;
    await r.pictures.use('medium');
    expect(r.pictures.now).toBe('medium');
    quiet.mockRestore();
  });

  it('goes back to the size before when half of the next one is missing', async () => {
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const r = rig({ fail: (url) => url.includes('/high/green') });
    await r.pictures.use('medium');
    await r.pictures.use('high');
    expect(r.pictures.now).toBe('medium');
    expect(r.sides().sort()).toEqual(all(512));
    expect(r.pictures.words).toContain('That size didn’t load');
    quiet.mockRestore();
  });

  it('fetches them again after the phone took the graphics away', async () => {
    const r = rig();
    await r.pictures.use('medium');
    r.pictures.settle();
    r.events.get('webglcontextlost')?.();
    expect(r.pictures.uniforms.uPhoto.value).toBe(0);
    expect(r.onChip.size).toBe(0);
    r.events.get('webglcontextrestored')?.();
    await new Promise((done) => setTimeout(done, 5));
    expect(r.pictures.now as TextureChoice).toBe('medium');
    expect(r.sides()).toEqual(all(512));
  });

  it('puts nothing on the chip once the world is left', async () => {
    const r = rig({ slow: true });
    const going = r.pictures.use('medium');
    await r.next();
    r.pictures.dispose();
    for (let i = 0; i < ALL * 2; i += 1) await r.next();
    await going;
    expect(r.onChip.size).toBe(0);
  });
});

describe('how a picture leans', () => {
  const side = 16;
  const grey = (at: (x: number, y: number) => number): Uint8Array => {
    const out = new Uint8Array(side * side * 4);
    for (let y = 0; y < side; y += 1) for (let x = 0; x < side; x += 1) out[(y * side + x) * 4] = at(x, y);
    return out;
  };
  const lean = (points: Uint8Array, x: number, y: number): readonly number[] => [0, 1].map((k) => ((points[(y * side + x) * 4 + k] - 128) / 127) * REACH);

  it('is as steep as the picture is, along and down, and flat where it is flat', () => {
    const out = new Uint8Array(side * side * 4);
    // Ten steps of 255 a point: 0.255 cm tall and 1.6 cm wide is a hundredth of a cm up for a tenth along.
    leaning(grey((x) => x * 10), side, 0.255, 1.6, out);
    expect(lean(out, 7, 5)[0]).toBeCloseTo(0.1, 1);
    expect(lean(out, 7, 5)[1]).toBe(0);
    leaning(grey((_x, y) => 150 - y * 10), side, 0.255, 1.6, out);
    expect(lean(out, 7, 5)[1]).toBeCloseTo(-0.1, 1);
    expect(lean(out, 7, 5)[0]).toBe(0);
    leaning(grey(() => 90), side, 1, 1, out);
    expect([...out.slice(0, 4)]).toEqual([128, 128, 90, 255]);
  });

  it('wraps at its edges, and holds a cliff to its limit', () => {
    const out = new Uint8Array(side * side * 4);
    leaning(grey((x) => (x === 0 ? 255 : 0)), side, 2, 1, out);
    expect(lean(out, side - 1, 3)[0]).toBeCloseTo(REACH, 5);
    expect(lean(out, 1, 3)[0]).toBeCloseTo(-REACH, 5);
  });
});

describe('a leaf laid out flat', () => {
  const flat = (g: THREE.BufferGeometry): { p: Float32Array; s: Float32Array } => {
    const p = g.getAttribute('position').array as Float32Array;
    return { p, s: unrolled(p, g.getAttribute('aLeaf').array as Float32Array) };
  };

  it('has one place on the picture for each corner, so there is no seam where it bends', () => {
    for (const g of [fernGeometry(), broadleafGeometry()]) {
      const { p, s } = flat(g);
      // Each frond is its own strip. A shared corner within one must land on the same spot.
      let strip = 0;
      const at = new Map<string, string>();
      let corners = 0;
      for (let i = 0; i < s.length; i += 3) {
        if (s[i + 2] !== 1) continue;
        corners += 1;
        if (i % 18 === 0 && s[i + 1] === 0) strip += 1;
        const where = [strip, p[i].toFixed(5), p[i + 1].toFixed(5), p[i + 2].toFixed(5)].join();
        const spot = `${s[i].toFixed(5)} ${s[i + 1].toFixed(5)}`;
        expect(at.get(where) ?? spot).toBe(spot);
        at.set(where, spot);
      }
      expect(corners).toBeGreaterThan(0);
    }
  });

  it('keeps its true size: along the rib and across', () => {
    const { p, s } = flat(fernGeometry());
    const d = (a: Float32Array, i: number, j: number): number => Math.hypot(a[i * 3] - a[j * 3], a[i * 3 + 1] - a[j * 3 + 1], a[i * 3 + 2] - a[j * 3 + 2]);
    for (let i = 0; i + 5 < p.length / 3; i += 6) {
      expect(s[(i + 1) * 3] - s[i * 3]).toBeCloseTo(d(p, i, i + 1), 5);
      const rib = Math.hypot(...[0, 1, 2].map((k) => (p[(i + 2) * 3 + k] + p[(i + 5) * 3 + k] - p[i * 3 + k] - p[(i + 1) * 3 + k]) / 2));
      expect(s[(i + 2) * 3 + 1] - s[i * 3 + 1]).toBeCloseTo(rib, 5);
    }
  });

  it('leaves alone what isn’t a strip', () => {
    for (const g of [flowerGeometry(), leafGeometry()]) expect(flat(g).s.every((v) => v === 0)).toBe(true);
  });
});

describe('without their depth maps', () => {
  it('never asks for one, and takes that much less', async () => {
    const r = rig();
    await r.pictures.use('high', false);
    expect(r.asked).toEqual(MATERIAL_NAMES.map((n) => pictureUrl(n, 'high')));
    expect(r.shapes()).toEqual([]);
    expect(r.pictures.uniforms.uDeep.value).toBe(0);
    expect(r.pictures.now).toBe('high');
    expect(Math.round(r.pictures.bytes / 1_048_576)).toBe(64);
    expect(r.pictures.brief).toContain('no depth maps');
  });

  it('they come and go by themselves: no picture is fetched again for it', async () => {
    const r = rig();
    await r.pictures.use('medium');
    expect(r.pictures.uniforms.uDeep.value).toBe(1);
    const before = r.asked.length;
    await r.pictures.use('medium', false);
    expect(r.asked.length).toBe(before);
    expect([r.shapes(), r.sides()]).toEqual([[], all(512)]);
    await r.pictures.use('medium', true);
    expect(r.asked.slice(before)).toEqual(MATERIAL_NAMES.map((n) => heightUrl(n, 'medium')));
    expect([r.shapes(), r.pictures.uniforms.uDeep.value, r.pictures.deep]).toEqual([[512], 1, true]);
  });

  it('are on unless she turned them off', () => {
    expect(MY_DEFAULTS.depth).toBe(true);
    expect(readMine({ depth: false }).depth).toBe(false);
    expect(readMine({ depth: 'no' }).depth).toBe(true);
  });
});

describe('how much of a picture is drawn, by distance from her', () => {
  it('goes down one level at a time, at the distances Joshua gave', () => {
    const { max, high, medium, low, ultraLow, plain, picturesThin, plainThins } = TEXTURE_LEVELS;
    expect([max, high, medium, low, ultraLow, plain]).toEqual([5, 8, 10, 12, 20, 50]);
    // Each fade ends where its level does, and never eats into the sharper ones.
    expect(picturesThin).toBeGreaterThan(low);
    expect(picturesThin).toBeLessThan(ultraLow);
    expect(plainThins).toBeGreaterThan(ultraLow);
    expect(plainThins).toBeLessThan(plain);
  });

  it('and they have depth to three of her lengths, lying down softly after that', () => {
    expect(DEPTH_LENGTHS.whole).toBe(3);
    expect(DEPTH_LENGTHS.none).toBeGreaterThan(DEPTH_LENGTHS.whole);
    const paint = new GroundPaint(new GroundShape(() => ({}) as Habitat));
    paint.length = 0.45;
    const to = paint.uniforms.uDepthTo.value as { x: number; y: number };
    expect(to.x).toBeCloseTo(1.35);
    expect(to.y).toBeCloseTo(2.025);
  });

  it('and everything that wears a picture is told where she is', () => {
    for (const file of ['PropDress', 'ThingsView', 'paint']) {
      const code = readFileSync(`src/game/ground/${file}.ts`, 'utf8');
      expect(code).toContain('${LEVELS_GLSL}');
      expect(code).toMatch(file === 'paint' ? /uniforms\.uHer = / : /'uHer'/);
      expect(code).toMatch(file === 'paint' ? /uniforms\.uDepthTo = / : /'uDepthTo'/);
    }
  });
});
