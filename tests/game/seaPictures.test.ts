/**
 * The sea's two pictures follow the Textures setting, and can change size while
 * the sea is on screen without ever going flat or leaving anything on the chip.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SeaTextures } from '../../src/engine/sea/SeaTextures';
import { seaTier, TEXTURE_CHOICES } from '../../src/game/ground/materials';

/** A loader whose files arrive when the test says so. */
function slowLoader() {
  const asked: { url: string; arrive: () => THREE.Texture; fail: () => void }[] = [];
  const loader = {
    load: (url: string, onLoad: (t: THREE.Texture) => void, _: unknown, onError: () => void) => {
      asked.push({ url, arrive: () => { const t = new THREE.Texture(); t.name = url; onLoad(t); return t; }, fail: onError });
    },
  } as unknown as THREE.TextureLoader;
  return { asked, loader };
}

const gone = (t: THREE.Texture): (() => boolean) => {
  let is = false;
  t.addEventListener('dispose', () => { is = true; });
  return () => is;
};

describe('the size the sea is given', () => {
  it('is the size chosen, 1024 for the largest, and the graphics setting for Original', () => {
    expect(TEXTURE_CHOICES.map((c) => seaTier(c.id, 'low'))).toEqual(['low', 'ultra-low', 'low', 'medium', 'high', 'high']);
    expect(seaTier('original', 'high')).toBe('high');
  });
});

describe('changing it while the sea is on screen', () => {
  it('keeps the old picture until the new one is there, then lets the old one go', () => {
    const { asked, loader } = slowLoader();
    const sea = new SeaTextures({ tier: 'low', deviceAnisotropy: 16, loader });
    const { ripple } = sea;
    const small = asked[0].arrive();
    asked[1].arrive();
    const smallGone = gone(small);
    sea.use('high', 16);
    expect(asked.map((a) => a.url).slice(2)).toEqual([expect.stringContaining('water-normal.1024'), expect.stringContaining('surf-foam.1024')]);
    expect(ripple.value).toBe(small);
    const large = asked[2].arrive();
    expect(sea.ripple).toBe(ripple);
    expect(ripple.value).toBe(large);
    expect(smallGone()).toBe(true);
    expect(large.anisotropy).toBe(8);
  });

  it('asks for nothing when the size is the same', () => {
    const { asked, loader } = slowLoader();
    const sea = new SeaTextures({ tier: 'medium', deviceAnisotropy: 16, loader });
    sea.use('medium', 16);
    expect(asked).toHaveLength(2);
  });

  it('drops a size nobody wants any more, and keeps what it has when a file never comes', () => {
    const { asked, loader } = slowLoader();
    const sea = new SeaTextures({ tier: 'low', deviceAnisotropy: 16, loader });
    const first = asked[0].arrive();
    sea.use('high', 16);
    sea.use('medium', 16);
    const late = asked[2].arrive();
    expect(sea.ripple.value).toBe(first);
    expect(late).not.toBe(sea.ripple.value);
    asked[4].fail();
    expect(sea.ripple.value).toBe(first);
  });

  it('lets go of the last one when the island is left', () => {
    const { asked, loader } = slowLoader();
    const sea = new SeaTextures({ tier: 'low', deviceAnisotropy: 16, loader });
    asked[0].arrive();
    sea.use('high', 16);
    const last = gone(asked[2].arrive());
    sea.dispose();
    expect(last()).toBe(true);
  });
});
