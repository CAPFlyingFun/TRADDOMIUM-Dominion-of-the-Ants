/**
 * The light body: fewer triangles, the same points, and only from its distance on.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CREATURE_SPECIES } from '../../src/engine/creatures/species';
import { FaunaView } from '../../src/engine/fauna/FaunaView';
import { lighten, lighterOf } from '../../src/engine/fauna/lighter';

const heavy = (): THREE.Mesh<THREE.BufferGeometry, THREE.Material> => new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.MeshStandardMaterial());

describe('a light body', () => {
  it('has about the share of triangles asked for, on the points the model already has, and the same outline', async () => {
    const { geometry } = await lit(heavy());
    const light = lighterOf(geometry)!;
    expect(light.index!.count / geometry.index!.count).toBeGreaterThan(0.2);
    expect(light.index!.count / geometry.index!.count).toBeLessThan(0.35);
    expect(light.attributes.position).toBe(geometry.attributes.position);
    expect(light.attributes.uv).toBe(geometry.attributes.uv);
    const at = new THREE.Vector3(), low = new THREE.Vector3(Infinity, Infinity, Infinity), high = low.clone().negate();
    for (const i of light.index!.array) { at.fromBufferAttribute(light.attributes.position, i); low.min(at); high.max(at); }
    for (const c of [high.x, high.y, high.z, -low.x, -low.y, -low.z]) expect(c).toBeGreaterThan(0.97);
  });

  it('is not made of a shape that is light already, nor twice of one', async () => {
    const small = await lit(new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshStandardMaterial()));
    expect(lighterOf(small.geometry)).toBeNull();
    const mesh = await lit(heavy()), first = lighterOf(mesh.geometry);
    await lighten(mesh, 0.25);
    expect(lighterOf(mesh.geometry)).toBe(first);
  });

  it('goes when the model goes', async () => {
    const { geometry } = await lit(heavy());
    let gone = false;
    lighterOf(geometry)!.addEventListener('dispose', () => { gone = true; });
    geometry.dispose();
    expect(gone).toBe(true);
  });
});

const lit = async <T extends THREE.Object3D>(o: T): Promise<T> => { await lighten(o, 0.25); return o; };

describe('which body is drawn', () => {
  it('is the light one past its distance and the whole one near, without going to and fro on the line', async () => {
    const mesh = await lit(heavy());
    const view = new FaunaView({ species: [CREATURE_SPECIES.worker], rung: 'medium', lightFrom: 10, loadModel: async () => mesh as never });
    await view.ready();
    const rig = (view as never as { slots: Map<string, { rigs: { light: boolean; skins: { mesh: THREE.Mesh }[] }[] }> }).slots.get('worker')!.rigs[0];
    const drawn = (cm: number): boolean => {
      (view as never as { lighten(r: unknown, d2: number): void }).lighten(rig, cm * cm);
      expect(rig.skins[0].mesh.geometry).toBe(rig.light ? lighterOf(mesh.geometry) : mesh.geometry);
      return rig.light;
    };
    expect([5, 9.9, 10.1, 9.6, 9.2, 9.6].map(drawn)).toEqual([false, false, true, true, false, false]);
    view.dispose();
  });
});
