/** What of a housefly there is to hold on to is where it is drawn (`insects/fly/`). */
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { local, world } from '../../src/engine/world/coords';
import { FLY, FlyParts, UNIT } from '../../src/game/insects/fly/parts';
import { bodyPartOf, intoFrame, partsOf, skinGap, wingOf } from '../../src/game/hunters/perches';
import { v3 } from '../../src/game/vec';
import { Buzzer, flyModel } from './flyRig';

vi.mock('../../src/engine/world/origin', () => ({ toLocal: (at: { wx: number; wz: number }) => local(at.wx, at.wz), toWorld: ({ lx, lz }: { lx: number; lz: number }) => world(lx, lz) }));

let model: THREE.Object3D;
beforeAll(async () => { model = await flyModel(); }, 60_000);

/** How far its drawn skin is from its parts, cm, and the share of it that is farther off than that. */
function skins(fly: Buzzer, every = 7): number[] {
  const gaps: number[] = [], p = new THREE.Vector3(), q = v3(), n = v3(), { parts } = fly;
  fly.root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    mesh.skeleton.update();
    const at = mesh.geometry.getAttribute('position');
    for (let i = 0; i < at.count; i += every) {
      p.fromBufferAttribute(at as THREE.BufferAttribute, i);
      mesh.applyBoneTransform(i, p);
      p.applyMatrix4(mesh.matrixWorld);
      gaps.push(Math.abs(skinGap(parts, intoFrame(parts, p, q), n)) * parts.frame.size);
    }
  });
  return gaps.sort((a, b) => a - b);
}
const share = (all: number[], t: number): number => all[Math.floor((all.length - 1) * t)];

describe('the parts of a housefly', () => {
  it('have names, and stand in the table where its model has them', () => {
    const fly = new Buzzer(model), rest = new FlyParts('o:1');
    fly.put(v3(), new THREE.Quaternion());
    rest.stands(v3(), v3(0, 1, 0), 0, 1);
    const { rig: a } = fly.parts, { rig: b } = rest;
    for (let j = 0; j < FLY.joints.length; j += 1) {
      const off = Math.hypot(...[0, 1, 2].map((i) => a.p[j * 3 + i] - b.p[j * 3 + i])), turned = Math.min(...[0, 1, 2].map((k) => [0, 1, 2].reduce((sum, i) => sum + a.r[j * 9 + k * 3 + i] * b.r[j * 9 + k * 3 + i], 0)));
      expect(off).toBeLessThan(0.005);
      expect(turned).toBeGreaterThan(0.999);
    }
    const names = Array.from({ length: partsOf('housefly') }, (_, i) => bodyPartOf('housefly', i));
    expect(names.slice(0, 3)).toEqual(['head', 'body', 'abdomen']);
    expect(names.slice(-2)).toEqual(['wing:0', 'wing:1']);
    expect(names.slice(3, -2)).toEqual([0, 1, 2, 3, 4, 5].flatMap((i) => [`leg:${i}`, `leg:${i}`, `leg:${i}`]));
    expect([wingOf('housefly', 20), wingOf('housefly', 21), wingOf('housefly', 22)]).toEqual([null, 0, 1]);
  });
  it('move by themselves: its wings beat, and nothing of its back goes with them (Joshua, 2027-01-01: “flat as a pancake”)', () => {
    let back = 0;
    model.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      const { bones } = mesh.skeleton, other = new Set(bones.flatMap((b, i) => (/^Bone_0(2[1-4]|3[7-9]|4[0-8])$/.test(b.name) ? [i] : [])));
      const { position, skinIndex, skinWeight } = mesh.geometry.attributes, p = new THREE.Vector3();
      mesh.updateWorldMatrix(true, false);
      for (let i = 0; i < position.count; i += 1) {
        p.fromBufferAttribute(position as THREE.BufferAttribute, i);
        mesh.applyBoneTransform(i, p);
        p.applyMatrix4(mesh.matrixWorld);
        // Its abdomen, in units of its model: behind the waist, under the wings, and no farther out than it is wide.
        const { x, y, z } = model.worldToLocal(p);
        if (z > -0.75 || Math.abs(x) > 0.5 || y > 1.15 || y < 0.25) continue;
        back += 1;
        for (let k = 0; k < 4; k += 1) if (other.has(skinIndex.getComponent(i, k))) expect(skinWeight.getComponent(i, k)).toBeLessThan(0.02);
      }
    });
    expect(back).toBeGreaterThan(1500);
  });
  it('are where its skin is drawn, sitting, walking and flying on its side', () => {
    const fly = new Buzzer(model, 1.1);
    for (const [opts, turn] of [[{}, 0], [{ walked: 0.05 }, 0.3], [{ air: 1 }, 0.7]] as const) {
      for (let i = 0; i < 9; i += 1) fly.put(v3(3, 2, -4), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, 1, turn)), opts);
      // Up in the air nobody holds on to its wings. Here they are looked at all the same.
      fly.parts.isUp = false;
      const all = skins(fly);
      expect(share(all, 0.5)).toBeLessThan(0.012);
      expect(share(all, 0.9)).toBeLessThan(0.03);
    }
    expect(UNIT).toBeCloseTo(0.1727, 4);
  });
});
