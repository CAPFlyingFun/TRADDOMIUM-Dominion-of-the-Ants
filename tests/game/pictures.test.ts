/**
 * The island's pictures: the manifest and the files agree, only the chosen size
 * is ever loaded, and whatever goes wrong there is still a look to fall back to.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { broadleafGeometry, fernGeometry, flowerGeometry, leafGeometry } from '../../src/engine/flora/WorldObjects';
import { isTextureChoice, MATERIAL_NAMES, MATERIALS, pictureBytes, pictureSide, pictureUrl, TEXTURE_CHOICES, type PictureQuality, type TextureChoice } from '../../src/game/ground/materials';
import { noPictures, Pictures } from '../../src/game/ground/Pictures';
import { unrolled } from '../../src/game/ground/unrolled';
import { MY_DEFAULTS, readMine } from '../../src/game/mine';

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
      }
      expect(readdirSync(`public/tex/env/${q}`)).toHaveLength(MATERIAL_NAMES.length);
    }
    expect(QUALITIES.map(pictureSide)).toEqual([128, 256, 512, 1024, 2048]);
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

  it('knows what each takes: every picture there is, each step four times the one before', () => {
    expect(pictureBytes('original')).toBe(0);
    expect(MATERIAL_NAMES).toHaveLength(12);
    expect(pictureBytes('medium') / 1_048_576).toBeCloseTo(16, 1);
    for (let i = 1; i < QUALITIES.length; i += 1) expect(pictureBytes(QUALITIES[i]) / pictureBytes(QUALITIES[i - 1])).toBeCloseTo(4, 3);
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
      const q = url.split('/').at(-2) as PictureQuality;
      return { width: pictureSide(q), height: pictureSide(q), close: closed };
    },
  });
  const sides = (): number[] => [...onChip].map((t) => t.userData.side as number);
  const next = async (): Promise<void> => {
    waiting.shift()?.();
    await new Promise((done) => setTimeout(done, 0));
  };
  return { pictures, asked, onChip, sides, most: () => most, next, events, closed };
}

const names = Object.keys(noPictures()).filter((n) => n !== 'uPhoto');
const ALL = MATERIAL_NAMES.length;
const all = (side: number): number[] => Array.from({ length: ALL }, () => side);

describe('which pictures are on the chip', () => {
  it('has only the chosen size: each picture asked for once and there, and the decoded copies let go', async () => {
    const r = rig();
    await r.pictures.use('medium');
    expect(r.asked).toEqual(MATERIAL_NAMES.map((n) => pictureUrl(n, 'medium')));
    expect(r.sides()).toEqual(all(512));
    expect(r.closed).toHaveBeenCalledTimes(ALL);
    expect(new Set(names.map((n) => r.pictures.uniforms[n].value)).size).toBe(ALL);
    r.pictures.settle();
    expect(r.pictures.uniforms.uPhoto.value).toBe(1);
  });

  it('mips and wraps alike at every quality, and reads them as colours', async () => {
    const seen = new Set<string>();
    for (const q of QUALITIES) {
      const r = rig();
      await r.pictures.use(q);
      for (const t of r.onChip) seen.add([t.minFilter, t.magFilter, t.generateMipmaps, t.anisotropy, t.wrapS, t.wrapT, t.colorSpace].join());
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
    expect(r.most()).toBe(ALL + 1);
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
    expect(r.asked).toHaveLength(ALL);
  });

  it('follows the last choice when they come faster than the pictures', async () => {
    const r = rig({ slow: true });
    const first = r.pictures.use('ultra');
    await r.next();
    const second = r.pictures.use('low');
    for (let i = 0; i < ALL + 4; i += 1) await r.next();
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
    for (let i = 0; i < ALL; i += 1) await r.next();
    await going;
    expect(r.onChip.size).toBe(0);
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
