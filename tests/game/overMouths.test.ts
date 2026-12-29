/** Nothing lies, grows or hangs over the mouth of a nest (Joshua, 2026-12-29: "is the opening of the nest have an invisible door as some rocks were floating…?"). */
import { beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { setOrigin } from '../../src/engine/world/origin';
import { stableHash } from '../../src/engine/world/random';
import { GroundDetail } from '../../src/game/ground/GroundDetail';
import { GroundMesh, MESH_SIZES } from '../../src/game/ground/GroundMesh';
import { newPlace, outward, type Load } from '../../src/game/ground/load';
import { GroundLook } from '../../src/game/ground/look';
import { crumbles, HOLES } from '../../src/game/ground/paint';
import { CombinedSurface, newHit, solidDistance, type Solid } from '../../src/game/ground/surface';
import { nameOf } from '../../src/game/ground/thingName';
import { BITS, CLASSES, CRUMBS, GONE, GRAINS, LOOK, STICK, STRIDE, AT_LOOK } from '../../src/game/ground/things';
import { NESTS, siteOf, type NestSite } from '../../src/game/nest/catalog';
import { Nest } from '../../src/game/nest/Nest';
import { holesOf } from '../../src/game/nest/NestView';
import { designOf, planOf } from '../../src/game/nest/site';
import { v3 } from '../../src/game/vec';
import { testIsland, type TestIsland } from './groundIsland';

let island: TestIsland, detail: GroundDetail;
beforeAll(() => {
  island = testIsland();
  setOrigin(siteOf('n:0')!.at);
  detail = new GroundDetail({ baseHeight: island.baseHeight, habitatAt: island.habitatAt, look: new GroundLook() });
}, 60_000);

const hit = newHit(), q = v3();
/** That nest, dug, and the bare ground and walls of it. */
const dug = (site: NestSite, design = 1): { readonly nest: Nest; readonly bare: CombinedSurface; readonly heightAt: (wx: number, wz: number) => number } => {
  const nest = new Nest(site.at, designOf(site, design), site.seed, site.faces, planOf(site, design));
  detail.setNest(nest);
  return { nest, bare: new CombinedSurface({ heightAt: (p) => detail.heightAt(p), nest }, null), heightAt: (wx, wz) => detail.heightAt(world(wx, wz)) };
};

describe('by nature', () => {
  it('no grain, crumb, straw, seed or leaf lies over any of the mouths there are, nor does a plant or a twig', () => {
    const names = Object.keys(LOOK), over: string[] = [];
    let mouths = 0, looked = 0;
    for (const site of NESTS) {
      const { nest, bare, heightAt } = dug(site);
      /** How far over what is really there, where the ground is cut away. */
      const air = (wx: number, y: number, wz: number): number => (nest.whole(wx, wz, heightAt(wx, wz)) < 0 ? bare.nearest(world(wx, wz), y, hit).distance : 0);
      for (const m of nest.plan.mouths) {
        mouths += 1;
        const mx = site.at.wx + m.at.x, mz = site.at.wz + m.at.z;
        for (const size of [GRAINS, CRUMBS, BITS]) {
          const span = CLASSES[size].pitch * CLASSES[size].places;
          for (let iz = Math.floor((mz - 9) / span); iz <= Math.floor((mz + 9) / span); iz += 1) for (let ix = Math.floor((mx - 9) / span); ix <= Math.floor((mx + 9) / span); ix += 1) {
            const { x, z, level, data: d, form, count } = detail.lying.square(size, ix, iz);
            for (let i = 0; i < count; i += 1) {
              if (form[i] === GONE) continue;
              looked += 1;
              const o = i * STRIDE, wx = x + d[o + 9], y = level + d[o + 10], wz = z + d[o + 11];
              let off = air(wx, y, wz);
              if (form[i] === STICK) for (let t = 0.1; t <= 1; t += 0.1) off = Math.max(off, air(wx + d[o + 3] * t, y + d[o + 4] * t, wz + d[o + 5] * t));
              if (off > 0.08) over.push(`${site.name}: ${names[d[o + AT_LOOK]]}, ${off.toFixed(2)} cm in the air`);
            }
          }
        }
        // What grows or was blown there, as far up as an ant would take for lying over it.
        const list: Solid[] = [], n = v3(), high = heightAt(mx, mz), { plants } = detail as unknown as { plants: { gather(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, out: Solid[]): void } };
        plants.gather(mx - 6, high - 5, mz - 6, mx + 6, high + 8, mz + 6, list);
        if (list.length > 0) for (let dx = -6; dx <= 6; dx += 0.5) for (let dz = -6; dz <= 6; dz += 0.5) {
          const wx = mx + dx, wz = mz + dz, g = heightAt(wx, wz);
          if (nest.whole(wx, wz, g) > 0) continue;
          for (let h = -1; h <= 3; h += 0.4) if (list.some((s) => solidDistance(s, wx, g + h, wz, n) < 0.05)) over.push(`${site.name}: something that grows`);
        }
      }
    }
    expect(mouths).toBe(201);
    expect(looked).toBeGreaterThan(20_000);
    // Up to v3.0.89 it was 286 things at 56 nests, a straw two centimetres up in the air among them.
    expect(over).toEqual([]);
  }, 120_000);
});

describe('put down', () => {
  for (const [what, name, design] of [['Winding', 'n:0', 1], ['Branches', 'n:0', 2], ['Ring', 'n:0', 3]] as const) {
    it(`nothing comes to lie over the mouth, hangs in the air or sticks in the soil, wherever round it it is let go of: ${what}`, () => {
      const { nest, bare, heightAt } = dug(siteOf(name)!, design), loads = new Map<string, Load>(), names = Object.keys(LOOK);
      for (let ix = -3; ix <= 3; ix += 1) for (let iz = -3; iz <= 3; iz += 1) for (const size of [CRUMBS, BITS]) {
        const span = CLASSES[size].pitch * CLASSES[size].places, cx = Math.floor((nest.at.wx + 90) / span) + ix, cz = Math.floor((nest.at.wz + 60) / span) + iz, { count } = detail.lying.square(size, cx, cz);
        for (let i = 0; i < count; i += 1) {
          const l = detail.lying.load(nameOf(size, cx, cz, i));
          if (l === null) continue;
          const key = `${names[l.look]} ${l.size < 0.5 ? 'small' : l.size < 1.2 ? 'middling' : l.size < 2.5 ? 'big' : 'long'}`;
          if (!loads.has(key)) loads.set(key, l);
        }
      }
      expect(loads.size).toBeGreaterThan(9);
      const wrong: string[] = [], shifted: number[] = [];
      for (const [mi, m] of nest.plan.mouths.entries()) for (const [key, load] of loads) for (let i = 0; i < 14; i += 1) {
        const a = i * 1.07, r = 0.3 + (i / 14) * 8, from = newPlace(), turn = stableHash(i, 3, 7) * Math.PI * 2;
        from.wx = nest.at.wx + m.at.x + Math.cos(a) * r;
        from.wz = nest.at.wz + m.at.z + Math.sin(a) * r;
        const ground = heightAt(from.wx, from.wz), whole = nest.whole(from.wx, from.wz, ground), floor = nest.floorUnder(from.wx, ground, from.wz, ground);
        // From the rim or the ground, and every second time from what is under the opening, if she is in there.
        from.height = (whole > 0 || i % 2 === 0 ? ground : floor ?? ground) + 0.2;
        Object.assign(from.forward, v3(Math.sin(turn), 0, Math.cos(turn)));
        const rest = detail.letGo(load, i + 1, from, world(from.wx, from.wz))!, say = (s: string): void => void wrong.push(`${key} (${load.size.toFixed(1)}) mouth ${mi}, let go ${r.toFixed(1)} from its middle, ${whole.toFixed(1)} from the rim, ${from.height > ground ? 'over' : 'under'} it: ${s}`);
        let least = Infinity, deep = 0, open = 0;
        for (let k = 0; k < load.points.length; k += 3) {
          outward(rest, v3(load.points[k], load.points[k + 1], load.points[k + 2]), q);
          const wx = rest.wx + q.x, wz = rest.wz + q.z, y = rest.height + q.y, g = heightAt(wx, wz), d = bare.nearest(world(wx, wz), y, hit).distance;
          least = Math.min(least, d);
          deep = Math.max(deep, -d);
          if (nest.whole(wx, wz, g) < 0 && y > g - 0.35) open = Math.max(open, d);
        }
        detail.goHome(load.name);
        shifted.push(Math.hypot(rest.wx - from.wx, rest.wz - from.wz) - load.size);
        // Farther off it may lie on something that lies there.
        if (least > 0.06 && whole < load.size + 0.5) say(`touches nothing, ${least.toFixed(2)}`);
        if (open > 0.1) say(`over the opening, ${open.toFixed(2)}`);
        // A twig is stiff, and the ground isn't even.
        if (deep > 0.12 + load.size * 0.12) say(`${deep.toFixed(2)} in the soil`);
      }
      console.log(`${what}: ${shifted.length} let go of, ${wrong.length} wrong, moved aside ${Math.max(...shifted).toFixed(1)} cm more than its own length at the most\n${wrong.slice(0, 12).join('\n')}`);
      expect(wrong).toEqual([]);
      expect(Math.max(...shifted)).toBeLessThan(6.5);
    }, 60_000);
  }
});


describe('let go of, so that it falls', () => {
  it('at a mouth it drops in or comes to lie beside it by itself: never over the opening, in the air or in the soil', () => {
    const { nest, bare, heightAt } = dug(siteOf('n:0')!, 1), loads = new Map<string, Load>(), names = Object.keys(LOOK);
    for (let ix = -3; ix <= 3; ix += 1) for (let iz = -3; iz <= 3; iz += 1) for (const size of [CRUMBS, BITS]) {
      const span = CLASSES[size].pitch * CLASSES[size].places, cx = Math.floor((nest.at.wx + 90) / span) + ix, cz = Math.floor((nest.at.wz + 60) / span) + iz, { count } = detail.lying.square(size, cx, cz);
      for (let i = 0; i < count; i += 1) {
        const l = detail.lying.load(nameOf(size, cx, cz, i));
        if (l === null) continue;
        const key = `${names[l.look]} ${l.size < 0.5 ? 'small' : l.size < 1.2 ? 'middling' : l.size < 2.5 ? 'big' : 'long'}`;
        if (!loads.has(key)) loads.set(key, l);
      }
    }
    const wrong: string[] = [];
    let fellIn = 0, many = 0;
    for (const [mi, m] of nest.plan.mouths.entries()) for (const [key, load] of loads) for (let i = 0; i < 10; i += 1) {
      const a = i * 1.07, r = 0.2 + (i / 10) * 6, from = newPlace(), turn = stableHash(i, 3, 7) * Math.PI * 2;
      from.wx = nest.at.wx + m.at.x + Math.cos(a) * r;
      from.wz = nest.at.wz + m.at.z + Math.sin(a) * r;
      const ground = heightAt(from.wx, from.wz), whole = nest.whole(from.wx, from.wz, ground);
      // As out of her jaws, a little over the rim.
      from.height = ground + 0.3 + load.size * 0.3;
      Object.assign(from.forward, v3(Math.sin(turn), 0, Math.cos(turn)));
      const rest = detail.letGo(load, i + 1, from, world(from.wx, from.wz), v3(Math.cos(a) * -2, 0, Math.sin(a) * -2))!, say = (s: string): void => void wrong.push(`${key} (${load.size.toFixed(1)}) mouth ${mi}, let go ${r.toFixed(1)} from its middle, ${whole.toFixed(1)} from the rim: ${s}`);
      let least = Infinity, deep = 0, open = 0;
      for (let k = 0; k < load.points.length; k += 3) {
        outward(rest, v3(load.points[k], load.points[k + 1], load.points[k + 2]), q);
        const wx = rest.wx + q.x, wz = rest.wz + q.z, y = rest.height + q.y, d = bare.nearest(world(wx, wz), y, hit).distance;
        least = Math.min(least, d);
        deep = Math.max(deep, -d);
        open = Math.max(open, d);
      }
      detail.goHome(load.name);
      many += 1;
      if (rest.height < heightAt(rest.wx, rest.wz) - 1) fellIn += 1;
      // It rests on something, and no part of it is far from all there is: over a hole it would be.
      if (least > 0.08) say(`touches nothing, ${least.toFixed(2)}`);
      if (open > 2 * load.size + 0.6) say(`hangs in the opening, ${open.toFixed(2)}`);
      if (deep > 0.12 + load.size * 0.12) say(`${deep.toFixed(2)} in the soil`);
    }
    console.log(`${many} let go of at the mouths so that they fall: ${fellIn} went in, ${wrong.length} wrong\n${wrong.slice(0, 12).join('\n')}`);
    expect(wrong).toEqual([]);
    expect(fellIn).toBeGreaterThan(5);
  }, 120_000);
});

describe('the ground that is drawn', () => {
  it('ends where the wall of a mouth begins, at every quality, near and far: none of it hangs over the opening, and there is wall under it wherever it crumbles away', () => {
    // What this reckons with is what the shader does.
    expect(HOLES).toContain('if (past < 0.0) discard;');
    const n = v3(), wrong: string[] = [];
    let cut = 0, left = 0, beside = 0;
    for (const [site, design] of [[NESTS[0], 1], [NESTS[0], 2], [NESTS[0], 3], [NESTS[50], 1], [NESTS[120], 1]] as const) {
      const { nest, bare, heightAt } = dug(site, design);
      setOrigin(nest.at);
      for (const quality of ['low', 'medium', 'high'] as const) for (const away of [1, 12, 40, 110]) {
        const mesh = new GroundMesh(MESH_SIZES[quality], detail.paint, heightAt, island.baseHeight, (wx, wz) => nest.mound(wx, wz));
        for (const [mi, { from, along, radius }] of holesOf(nest).entries()) {
          const { at } = nest.plan.mouths[mi], mx = nest.at.wx + at.x, mz = nest.at.wz + at.z, her = world(mx + Math.cos(2.1) * away, mz + Math.sin(2.1) * away), long = along.x ** 2 + along.y ** 2 + along.z ** 2;
          mesh.update(her, 0, 0);
          let hangs = 0, bareOf = 0;
          for (let dx = -6; dx <= 6; dx += 0.2) for (let dz = -6; dz <= 6; dz += 0.2) {
            const wx = mx + dx, wz = mz + dz, y = mesh.drawnAt(wx, wz, her), x = wx - nest.at.wx - from.x, h = y - nest.base - from.y, z = wz - nest.at.wz - from.z;
            const t = Math.min(1, Math.max(0, (x * along.x + h * along.y + z * along.z) / long)), past = Math.hypot(x - along.x * t, h - along.y * t, z - along.z * t) - radius, soil = nest.hollow.distance(wx - nest.at.wx, y - nest.base, wz - nest.at.wz, n);
            if (past < 0) cut += 1;
            else {
              left += 1;
              // In the soil, and not in the air of the hollow.
              if (soil <= 0) hangs += 1;
              // As far out as this goes the skin of the wall (`UNDER` in `skin.ts`).
              if (past < crumbles(radius) && soil > nest.lip + 0.45) bareOf += 1;
              if (past < crumbles(radius) && away <= 12) beside = Math.max(beside, Math.abs(bare.nearest(world(wx, wz), y, hit).distance));
            }
          }
          if (hangs + bareOf > 0) wrong.push(`${site.name}, design ${design}, ${quality}, from ${away} cm: ${hangs} over the opening, ${bareOf} with nothing under them`);
        }
      }
    }
    expect(cut).toBeGreaterThan(20_000);
    expect(left).toBeGreaterThan(100_000);
    expect(wrong).toEqual([]);
    // From near it lies on the wall there.
    expect(beside).toBeLessThan(0.25);
  }, 60_000);
});
