/**
 * How sharp the picture is, and how fast it says it goes.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { MY_DEFAULTS, readMine } from '../../src/game/mine';
import { anyWithin, CloseUp } from '../../src/game/scene/CloseUp';
import { FrameCount } from '../../src/game/scene/frameCount';
import { dotsFor, sharpnessWords } from '../../src/game/scene/sharpness';
import { SHARPNESS_LEVELS } from '../../src/game/settings';

describe('how many dots are drawn', () => {
  it('by distance is Joshua’s: 3x to 10 cm, 2x to 20 cm, 1x beyond, and a sky of 2x on a phone', () => {
    const phone = dotsFor('distance', 3, true);
    expect(phone).toEqual({ screen: 3, layers: { middle: 2, beyond: 1, sky: 2 } });
    expect(sharpnessWords('distance', phone)).toBe('3x to 10 cm, 2x to 20 cm, then 1x; sky 2x');
    expect(dotsFor('distance', 3, false).layers?.sky).toBe(3);
    expect(MY_DEFAULTS.sharpness).toBe('distance');
    // His fades: 7 to 13 cm and 17 to 23.
    const { close, middle, fade } = SHARPNESS_LEVELS;
    expect([close.to - fade, close.to + fade, middle.to - fade, middle.to + fade]).toEqual([7, 13, 17, 23]);
  });

  it('is never more than the screen has', () => {
    expect(dotsFor('3x', 2, true)).toEqual({ screen: 2, layers: null });
    expect(dotsFor('distance', 2, false)).toEqual({ screen: 2, layers: { middle: 2, beyond: 1, sky: 2 } });
    expect(dotsFor('distance', 1, false)).toEqual({ screen: 1, layers: null });
    expect(dotsFor('1x', 3, true).screen).toBe(1);
  });

  it('a kept choice comes back unless it is rubbish', () => {
    expect(readMine({ sharpness: '2x' }).sharpness).toBe('2x');
    expect(readMine({ sharpness: '9x' }).sharpness).toBe('distance');
  });
});

describe('frames a second', () => {
  const run = (count: FrameCount, ms: number, secs: number): void => {
    for (let t = 0; t < secs * 1000; t += ms) count.add(ms / 1000);
  };

  it('follows a change within a second', () => {
    const count = new FrameCount();
    run(count, 1000 / 35, 5);
    expect(count.now).toBeCloseTo(35, 0);
    run(count, 1000 / 12, 1.1);
    expect(count.now).toBeCloseTo(12, 0);
    run(count, 1000 / 35, 1.1);
    expect(count.now).toBeCloseTo(35, 0);
  });

  it('counts pictures, not hopes: three quick ones and a slow one are thirteen a second, not twenty-three', () => {
    const count = new FrameCount();
    for (let i = 0; i < 80; i += 1) count.add(i % 4 === 3 ? 0.2 : 0.033);
    expect(count.now).toBeGreaterThan(9);
    expect(count.now).toBeLessThan(17);
    expect(count.slowest).toBeCloseTo(5, 0);
  });

  it('remembers a hitch for three seconds, and doesn’t take the game being put away for one', () => {
    const count = new FrameCount();
    run(count, 20, 1);
    count.add(0.4);
    run(count, 20, 1);
    expect(count.slowest).toBeCloseTo(2.5, 1);
    run(count, 20, 3.5);
    expect(count.slowest).toBeCloseTo(50, 0);
    count.add(40);
    run(count, 20, 1);
    expect(count.slowest).toBeCloseTo(50, 0);
  });
});

describe('what is left out of the close layers', () => {
  const family = (...at: readonly (readonly [number, number, number, number])[]): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1), new THREE.MeshBasicMaterial(), at.length);
    at.forEach(([x, y, z, size], i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(size, size, size).setPosition(x, y, z)));
    return mesh;
  };

  it('is what has not one within reach, by its real size', () => {
    const at = new THREE.Vector3();
    expect(anyWithin(family([100, 0, 0, 1], [0, 0, 60, 1]), at, 20)).toBe(false);
    expect(anyWithin(family([100, 0, 0, 1], [0, 0, 15, 1]), at, 20)).toBe(true);
    expect(anyWithin(family([100, 0, 0, 90]), at, 20)).toBe(true);
  });

  it('is looked at again when she has moved, wherever the scene’s middle is', () => {
    const group = new THREE.Group(), near = family([0, 0, 0, 1]), far = family([200, 0, 0, 1]);
    group.position.set(1000, 0, 0);
    group.add(near, far);
    const close = new CloseUp();
    expect(close.without(group, new THREE.Vector3(1000, 0, 0), 15)).toEqual([far]);
    expect(close.without(group, new THREE.Vector3(1200, 0, 0), 15)).toEqual([near]);
  });
});
