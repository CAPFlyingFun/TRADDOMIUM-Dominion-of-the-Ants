/**
 * THE ENGINE'S OWN PLANT AND STONE SHAPES, as bare triangles, for climbing.
 *
 * They are taken from the very geometry `WorldObjects` draws, so a stone she
 * climbs is the stone she sees, flat for flat. Nothing here is drawn.
 */
import type * as THREE from 'three';
import { bladeGeometry, broadBladeGeometry, BLADE_OBJ_FACES } from '../../engine/flora/bladeGeometry';
import { ROCK_VARIANTS, rockGeometry, stoneGeometry, twigGeometry } from '../../engine/flora/propGeometry';
import { bakeUnitTree, type TreeShape } from '../../engine/flora/treeGeometry';
import { broadleafGeometry, coastalGeometry, shrubGeometry } from '../../engine/flora/leafy';
import { fernGeometry, flowerGeometry, leafGeometry, reedGeometry, seedHeadGeometry } from '../../engine/flora/WorldObjects';
import type { ObjectFamily } from '../../engine/world/objects/families';
import type { PlantShape, PlantShapes } from './plantSolids';
import type { SurfaceKind } from './surface';

/** Same seed and level as the near trees in `WorldObjects`. */
const TREE_SEED = 0x7e11;
const TREES: readonly TreeShape[] = ['broad', 'scrub', 'palm'];

function trianglesOf(g: THREE.BufferGeometry): { readonly corners: number[]; readonly from: number[] } {
  const p = g.getAttribute('position'), index = g.getIndex();
  const corners: number[] = [], from: number[] = [];
  const n = index === null ? p.count : index.count;
  for (let i = 0; i < n; i += 1) {
    const v = index === null ? i : index.getX(i);
    corners.push(p.getX(v), p.getY(v), p.getZ(v));
    from.push(v);
  }
  g.dispose();
  return { corners, from };
}

/** A sheet: a leaf, a frond, a flat bush. */
function sheet(g: THREE.BufferGeometry, kind: SurfaceKind): PlantShape {
  return { corners: Float32Array.from(trianglesOf(g).corners), cores: null, kind, fill: 0 };
}

/** Leaves on a stem: they are sheets, and it is solid, or she would get into it where it ends (Joshua, 2026-12-27: inside a flower's). */
function leafy(g: THREE.BufferGeometry): PlantShape {
  const cores = g.userData.cores as Float32Array;
  return { corners: Float32Array.from(trianglesOf(g).corners), cores, kind: 'plant', fill: 0.95, leafy: true };
}

/** A solid body: `core` says where its middle is, seen from a corner. The skin is filled `fill` of the way there. */
function body(corners: readonly number[], kind: SurfaceKind, fill: number, core: (corner: number, y: number) => readonly [number, number, number]): PlantShape {
  const cores: number[] = [];
  for (let i = 0; i < corners.length / 3; i += 1) cores.push(...core(i, corners[i * 3 + 1]));
  return { corners: Float32Array.from(corners), cores: Float32Array.from(cores), kind, fill };
}

/** Cut triangles at level lines, so a long tapering face is several short ones. */
function cutAcross(corners: readonly number[], levels: readonly number[]): number[] {
  let list: number[][] = [];
  for (let i = 0; i < corners.length; i += 9) list.push(corners.slice(i, i + 9));
  for (const y of levels) {
    const next: number[][] = [];
    for (const t of list) {
      const below: number[] = [], above: number[] = [];
      for (let k = 0; k < 9; k += 3) {
        const j = (k + 3) % 9;
        const a = t.slice(k, k + 3), b = t.slice(j, j + 3);
        (a[1] <= y ? below : above).push(...a);
        if ((a[1] < y && b[1] > y) || (a[1] > y && b[1] < y)) {
          const f = (y - a[1]) / (b[1] - a[1]);
          const cut = [a[0] + (b[0] - a[0]) * f, y, a[2] + (b[2] - a[2]) * f];
          below.push(...cut);
          above.push(...cut);
        }
      }
      for (const part of [below, above]) {
        for (let k = 3; k + 6 <= part.length; k += 3) next.push([...part.slice(0, 3), ...part.slice(k, k + 6)]);
      }
    }
    list = next;
  }
  return list.flat();
}

function blade(g: THREE.BufferGeometry): PlantShape {
  const { corners } = trianglesOf(g);
  const own = BLADE_OBJ_FACES.length * 2 * 9;
  // The middle of the foot and of the tip.
  const foot = [0, 0, 0], tip = [0, 0, 0];
  let feet = 0, tips = 0;
  for (let i = 0; i < own; i += 3) {
    const low = corners[i + 1] < 0.5;
    if (low) feet += 1;
    else tips += 1;
    for (let k = 0; k < 3; k += 1) (low ? foot : tip)[k] += corners[i + k];
  }
  const stem = cutAcross(corners.slice(0, own), [0.25, 0.5, 0.72, 0.88]);
  const stemCorners = stem.length / 3;
  const all = [...stem, ...corners.slice(own)];
  return body(all, 'plant', 0.9, (i, y) => {
    // The seed head is its own little lump at the top.
    if (i >= stemCorners) return [0, 0.93, 0];
    return [foot[0] / feet + (tip[0] / tips - foot[0] / feet) * y, y, foot[2] / feet + (tip[2] / tips - foot[2] / feet) * y];
  });
}

/** A round bar: its middle at a level is the middle of the corners at that level. */
function bar(corners: readonly number[]): PlantShape {
  const at = new Map<number, [number, number, number]>();
  for (let i = 0; i < corners.length; i += 3) {
    const k = Math.round(corners[i + 1] * 1000);
    const m = at.get(k) ?? [Infinity, -Infinity, 0];
    at.set(k, [Math.min(m[0], corners[i]), Math.max(m[1], corners[i]), 0]);
  }
  return body(corners, 'wood', 0.8, (_i, y) => {
    const m = at.get(Math.round(y * 1000)) as [number, number, number];
    // A five-sided ring reaches cos 36° as far one way as the other.
    const r = (m[1] - m[0]) / (1 + Math.cos(Math.PI / 5));
    return [m[1] - r, y, 0];
  });
}

function wood(shape: TreeShape): PlantShape {
  const baked = bakeUnitTree(shape, TREE_SEED, 0);
  baked.leaves?.dispose();
  const p = baked.wood.getAttribute('position');
  // Thirteen corners a ring, the last one on top of the first (`treeGeometry.ts`).
  const middles: (readonly [number, number, number])[] = [];
  for (let r = 0; r < p.count / 13; r += 1) {
    let x = 0, y = 0, z = 0;
    for (let k = 0; k < 12; k += 1) {
      x += p.getX(r * 13 + k) / 12;
      y += p.getY(r * 13 + k) / 12;
      z += p.getZ(r * 13 + k) / 12;
    }
    middles.push([x, y, z]);
  }
  const { corners, from } = trianglesOf(baked.wood);
  return body(corners, 'wood', 0.6, (i) => middles[Math.floor(from[i] / 13)]);
}

function lump(g: THREE.BufferGeometry): PlantShape {
  const { corners } = trianglesOf(g);
  let top = 0;
  for (let i = 1; i < corners.length; i += 3) top = Math.max(top, corners[i]);
  return body(corners, 'rock', 0.4, () => [0, top / 2, 0]);
}

let shared: PlantShapes | null = null;

/** Every shape, by family and by the number `WorldObjects` picks it with. */
export function plantShapes(): PlantShapes {
  shared ??= Object.freeze({
    grass: [blade(bladeGeometry()), blade(broadBladeGeometry()), blade(seedHeadGeometry())],
    twig: [bar(trianglesOf(twigGeometry()).corners)],
    stone: [lump(stoneGeometry(0)), lump(stoneGeometry(1))],
    rock: Array.from({ length: ROCK_VARIANTS }, (_, v) => lump(rockGeometry(v))),
    tree: TREES.map(wood),
    fern: [sheet(fernGeometry(), 'plant')],
    reed: [sheet(reedGeometry(), 'plant')],
    flower: [leafy(flowerGeometry())],
    leaf: [sheet(leafGeometry(), 'leaf')],
    shrub: [leafy(shrubGeometry())],
    broadleaf: [sheet(broadleafGeometry(), 'plant')],
    coastal: [leafy(coastalGeometry())],
  } satisfies Record<ObjectFamily, readonly PlantShape[]>);
  return shared;
}
