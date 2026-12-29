/**
 * What the jumping spider and the stag beetle are drawn with: their plans against what was measured, their shapes and their skins, and the class that joins it all and that the game sees (`Hunters`). How they move is in `hunters.test.ts`.
 */
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { trianglesIn } from '../../src/engine/fauna/detail';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { setOrigin, toLocal } from '../../src/engine/world/origin';
import creatures from '../../src/game/data/creatures.json';
import { newSeat } from '../../src/game/fight/quarry';
import { CombinedSurface } from '../../src/game/ground/surface';
import { SolidList } from '../../src/game/ground/solidBox';
import { packLine } from '../../src/game/harvest/carcass';
import { evenParts, PARTS, sharesOf } from '../../src/game/harvest/parts';
import * as beetle from '../../src/game/hunters/beetle/plan';
import { beetleShapes } from '../../src/game/hunters/beetle/body';
import { beetleDots } from '../../src/game/hunters/beetle/skin';
import type { Act, HunterKey, Moved } from '../../src/game/hunters/contract';
import { Hunters } from '../../src/game/hunters/Hunters';
import { KINDS } from '../../src/game/hunters/kinds';
import { Remains } from '../../src/game/hunters/remains';
import { standing } from '../../src/game/hunters/rig';
import * as spider from '../../src/game/hunters/spider/plan';
import { spiderShapes } from '../../src/game/hunters/spider/body';
import { spiderDots } from '../../src/game/hunters/spider/skin';
import { atOnce } from '../../src/game/hunters/steps';
import { HARVEST, HUNTER_LOOK } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { BEETLE, BOTH, One, SPIDER, TICK, X, Z } from './huntersRig';

const PLANS = { [SPIDER]: spider, [BEETLE]: beetle };

describe('their plans', () => {
  it('are as long as the table of species says', () => {
    for (const species of BOTH) {
      expect(PLANS[species].LONG * 10).toBeCloseTo(creatures.species[species].lengthMm, 9);
      expect(KINDS[species].long).toBe(PLANS[species].LONG);
    }
  });

  it("keep the bones of Joshua's own spider: where her hips are and how long every piece of a leg is", () => {
    // What was measured on his model, in the file's units, here once more: 3.24 of them from her face to her end.
    const file = [[0.499, 1.283, 0.788, 0.625, 0.71], [0.614, 0.957, 0.701, 0.522, 0.725], [0.634, 0.688, 0.763, 0.554, 0.726], [0.345, 0.208, 0.973, 1.045, 0.708]], unit = 1.05 / 3.24;
    expect(spider.LEGS).toHaveLength(8);
    spider.LEGS.forEach(({ hip, long, side }, i) => {
      const [aside, ahead, ...pieces] = file[i >> 1];
      expect(hip[0]).toBeCloseTo(aside * unit * side, 6);
      expect(hip[2]).toBeCloseTo(ahead * unit, 6);
      long.forEach((l, k) => expect(l).toBeCloseTo(pieces[k] * unit, 6));
    });
  });

  it('have legs in two sets that take turns, and as many of them on each side', () => {
    for (const species of BOTH) {
      const { legs, joints } = KINDS[species];
      expect(legs.filter((l) => l.side > 0)).toHaveLength(legs.length / 2);
      expect(legs.filter((l) => l.set === 0)).toHaveLength(legs.length / 2);
      // Beside each other, and one behind the other, none steps with its neighbour.
      for (const [i, a] of legs.entries()) for (const b of legs.slice(i + 1)) if (Math.abs(a.foot[1] - b.foot[1]) < 1e-9) expect(a.set).not.toBe(b.set);
      joints.forEach(({ on }, j) => expect(on).toBeLessThan(j));
    }
  });
});

describe('their shapes', () => {
  const made: Record<string, THREE.BufferGeometry[]> = {};
  beforeAll(() => {
    for (const species of BOTH) {
      const { joints, legs, gait } = KINDS[species], rest = standing(joints, legs, gait.sole);
      made[species] = atOnce((species === SPIDER ? spiderShapes : beetleShapes)(rest));
    }
  });

  it('are no heavier than they may be, and each next one is a good deal lighter', () => {
    for (const species of BOTH) {
      const seen = made[species].map((g) => trianglesIn(g).seen);
      expect(seen).toHaveLength(HUNTER_LOOK.dots.length + 1);
      expect(seen[0]).toBeLessThan(12_000);
      for (let i = 1; i < seen.length; i += 1) expect(seen[i], `${species} ${i}`).toBeLessThan(seen[i - 1] * 0.9);
      expect(seen[2]).toBeLessThan(2_000);
      expect(seen[seen.length - 1]).toBeLessThan(700);
      for (const g of made[species]) expect(trianglesIn(g).shade).toBeLessThan(900);
    }
  });

  it('are whole: every number is one, every joint is there, and every point faces out', () => {
    for (const species of BOTH) for (const g of made[species]) {
      const { position, normal, uv, color, aLook, skinIndex, skinWeight } = g.attributes, index = g.index!.array, joints = KINDS[species].joints.length;
      for (const a of [position, normal, uv, color]) expect(a.array.every(Number.isFinite)).toBe(true);
      expect(color.array.every((v) => v >= 0 && v <= 1)).toBe(true);
      expect(Math.max(...index.subarray(0, 60_000))).toBeLessThan(position.count);
      for (let i = 0; i < position.count; i += 1) {
        expect(skinIndex.array[i * 4]).toBeLessThan(joints);
        expect(skinWeight.array[i * 4]).toBe(1);
        expect(Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1)).toBeLessThan(1e-3);
      }
      expect(aLook.normalized).toBe(true);
      // Which way a triangle is told round, against the way out at its corners. A hair's has none.
      const at = (i: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(position as THREE.BufferAttribute, i), out = (i: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(normal as THREE.BufferAttribute, i);
      let faces = 0, wrong = 0;
      for (let t = 0; t < g.userData.shade.seen; t += 3) {
        const [a, b, c] = [index[t], index[t + 1], index[t + 2]], p = at(a), n = at(b).sub(p).cross(at(c).sub(p)), m = out(a).add(out(b)).add(out(c));
        if (out(a).equals(out(b)) && out(b).equals(out(c))) continue;
        faces += 1;
        if (n.dot(m) < 0) wrong += 1;
      }
      expect(faces).toBeGreaterThan(200);
      expect(wrong / faces, `${species} ${faces}`).toBeLessThan(0.012);
    }
  });

  it('are all of one size, and stand on the ground', () => {
    for (const species of BOTH) {
      const { long, joints } = KINDS[species], boxes = made[species].map((g) => {
        const box = new THREE.Box3(), trunk = new THREE.Box3(), p = new THREE.Vector3(), { position, aLook } = g.attributes;
        for (const i of g.index!.array.subarray(0, g.userData.shade.seen)) {
          p.fromBufferAttribute(position as THREE.BufferAttribute, i);
          box.expandByPoint(p);
          if (aLook.getW(i) > 0) trunk.expandByPoint(p);
        }
        return { box, trunk };
      });
      expect(joints.length).toBe(species === SPIDER ? 32 : 28);
      const [{ box, trunk }] = boxes;
      // From its face to its end, with its hair, it is as long as it is said to be.
      expect(trunk.max.z - trunk.min.z).toBeGreaterThan(long * 0.97);
      expect(trunk.max.z - trunk.min.z).toBeLessThan(long * 1.07);
      // But for the brush under a foot.
      expect(box.min.y).toBeGreaterThan(-0.03);
      expect(box.min.y).toBeLessThan(0.01);
      expect(Math.abs(box.max.x + box.min.x)).toBeLessThan(0.03);
      for (const { box: b, trunk: t } of boxes) for (const [p, q] of [[b.min, box.min], [b.max, box.max], [t.min, trunk.min], [t.max, trunk.max]]) expect(p.distanceTo(q), species).toBeLessThan(0.1);
    }
  });

  it('know how far from head to end they are, and that a leg is no part of that', () => {
    for (const species of BOTH) for (const g of made[species]) {
      const { position, aLook, skinIndex } = g.attributes, first = KINDS[species].legs[0].joint, { long } = KINDS[species];
      let front = 1, end = 0;
      for (let i = 0; i < position.count; i += 1) {
        const along = aLook.getW(i);
        if (skinIndex.getX(i) >= first) expect(along).toBe(0);
        if (along === 0) continue;
        expect(along).toBeCloseTo(Math.min(1, Math.max(0.01, 0.5 - position.getZ(i) / long)), 1);
        front = Math.min(front, along);
        end = Math.max(end, along);
      }
      expect(front).toBeLessThan(0.03);
      expect(end).toBeGreaterThan(0.97);
    }
  });
});

describe('a dead one', () => {
  it('has no hole in it as long as nobody has touched it, and is open where somebody has', () => {
    for (const species of BOTH) {
      const one = new One(species).play('stands', 0.4).play('dies').play('lies', 0.6), { rig, kind } = one.moves, remains = new Remains(one.moves), [shape] = atOnce((species === SPIDER ? spiderShapes : beetleShapes)(standing(kind.joints, kind.legs, kind.gait.sole))), spot = new Float64Array(3);
      const { position, aLook, skinIndex } = shape.attributes;
      /** How many corners of its trunk aren't drawn, a share of all: as `skin.ts` has it, but for the ragged edge. */
      const gone = (): number => {
        let all = 0, over = 0;
        for (let i = 0; i < position.count; i += 1) {
          const along = aLook.getW(i);
          if (along === 0) continue;
          rig.carry(skinIndex.getX(i), position.getX(i), position.getY(i), position.getZ(i), spot);
          const s = Math.min(PARTS - 1, Math.max(0, along * PARTS - 0.5)), p = Math.floor(s), q = Math.min(PARTS - 1, p + 1), mix = (of: Float32Array): number => of[p] + (of[q] - of[p]) * (s - p);
          all += 1;
          if (spot[1] - mix(remains.sinks) > mix(remains.left) - 0.018) over += 1;
        }
        return over / all;
      };
      remains.look();
      expect(gone(), species).toBe(0);
      let last = 0;
      for (const share of [0.9, 0.6, 0.3, 0.1]) {
        remains.wear(new Array(PARTS).fill(share));
        remains.look();
        expect(gone()).toBeGreaterThan(last + 0.03);
        last = gone();
      }
      remains.wear(new Array(PARTS).fill(0));
      remains.look();
      expect(gone()).toBe(1);
    }
  });
});

describe('their skins', () => {
  it('go on without a seam, and are the same every time', () => {
    for (const dots of [spiderDots, beetleDots]) {
      const { side, leans, tones } = atOnce(dots(128)), again = atOnce(dots(128));
      expect(leans).toEqual(again.leans);
      expect(tones).toEqual(again.tones);
      for (const picture of [leans, tones]) {
        // How much one line of dots differs from the next one: across the edge no more than anywhere else.
        const step = (i: number, down: boolean): number => {
          let sum = 0;
          for (let k = 0; k < side; k += 1) for (let c = 0; c < 4; c += 1) {
            const a = down ? i * side + k : k * side + i, j = (i + 1) % side, b = down ? j * side + k : k * side + j;
            sum += Math.abs(picture[a * 4 + c] - picture[b * 4 + c]);
          }
          return sum / (side * 4);
        };
        for (const down of [false, true]) {
          const inside = Array.from({ length: side - 1 }, (_, i) => step(i, down));
          expect(step(side - 1, down)).toBeLessThan(Math.max(...inside) * 1.05);
        }
      }
    }
  });
});

describe('the two of them in the game', () => {
  const HERE = world(X, Z);
  let asked = 0;
  const still = new CombinedSurface({ heightAt: () => { asked += 1; return 0; } }, { solidsNear: () => [] });
  const make = (): Hunters => new Hunters({ still, groundAt: () => { asked += 1; return 0; }, dotsAt: (length, distance) => (length * 640) / distance });
  const moved = (species: HunterKey, name: string, more: Partial<Moved> = {}): Moved => ({ name, species, size: 1, at: HERE, height: 0, up: v3(0, 1, 0), forward: v3(0, 0, 1), speed: 0, act: 'stands' as Act, since: 1, along: 0, looks: null, weary: 0, ...more });
  const run = (h: Hunters, all: readonly Moved[], seconds: number, eye: WorldPoint = HERE, high = 2): void => { for (let t = 0; t < seconds; t += TICK) h.update(all, eye, high, TICK); };
  const seen = (h: Hunters): THREE.SkinnedMesh[] => h.group.children.filter((c) => c.visible) as THREE.SkinnedMesh[];
  /** Dead, and laid there for whoever eats it. */
  const lay = (h: Hunters, m: Moved): void => {
    run(h, [{ ...m, act: 'dies', since: 1, along: 0.5 }], 0.2);
    run(h, [{ ...m, act: 'lies' }], 0.2);
    h.lay({ name: m.name, size: m.size, line: packLine(h.lineOf(m.name)!) }, m.name);
  };
  let h: Hunters;

  beforeAll(async () => {
    setOrigin(HERE);
    h = make();
    await h.ready();
  });
  afterAll(() => h.dispose());

  it('come and go with the list, and are one mesh each, so one draw call', () => {
    const four = [moved(SPIDER, 'i:jumping-spider:1.1.0'), moved(BEETLE, 'i:stag-beetle:1.2.0', { at: world(X + 4, Z) }), moved(SPIDER, 'i:jumping-spider:1.3.0', { at: world(X, Z + 4) }), moved(BEETLE, 'i:stag-beetle:1.4.0', { at: world(X - 5, Z) })];
    run(h, four, 0.1);
    expect(seen(h)).toHaveLength(4);
    for (const { mesh } of seen(h).map((mesh) => ({ mesh }))) {
      expect(mesh.isSkinnedMesh).toBe(true);
      expect(Array.isArray(mesh.material)).toBe(false);
      expect(mesh.children).toHaveLength(0);
    }
    run(h, four.slice(0, 1), 0.05);
    expect(h.group.children).toHaveLength(1);
    run(h, [], 0.05);
    expect(h.group.children).toHaveLength(0);
  });

  it('are where they are told to be, wherever things are drawn from', () => {
    // In the air, where no ground has a say in it.
    const at = world(X + 3, Z + 1), up = v3(0, 0.8, 0.6), forward = v3(0, -0.6, 0.8), one = moved(SPIDER, 'i:jumping-spider:2.1.0', { at, height: 7, up, forward, size: 1.3, act: 'leaps', since: 0.1, along: 0.3 }), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    for (let k = 20; k > 0; k -= 1) run(h, [{ ...one, at: world(X + 3, Z + 1 - k * 0.05) }], TICK);
    for (const origin of [HERE, world(X + 900, Z - 300)]) {
      setOrigin(origin);
      run(h, [one], TICK);
      seen(h)[0].matrix.decompose(p, q, s);
      expect(p.distanceTo(new THREE.Vector3(toLocal(at).lx, 7, toLocal(at).lz))).toBeLessThan(0.03);
      for (const v of [s.x, s.y, s.z]) expect(v).toBeCloseTo(1.3, 6);
      expect(new THREE.Vector3(0, 1, 0).applyQuaternion(q).dot(up as unknown as THREE.Vector3)).toBeGreaterThan(0.99);
      expect(new THREE.Vector3(0, 0, 1).applyQuaternion(q).dot(forward as unknown as THREE.Vector3)).toBeGreaterThan(0.99);
    }
    setOrigin(HERE);
    run(h, [], TICK);
  });

  it('get lighter the farther off they are, throw no shadow there, and cost less thought', () => {
    const one = moved(BEETLE, 'i:stag-beetle:3.1.0'), told: { seen: number; asked: number; shade: boolean }[] = [];
    for (const far of [4, 9, 20, 40, 400]) {
      const eye = world(X + far, Z);
      run(h, [one], 0.2, eye);
      const before = asked, { castShadow, geometry } = seen(h)[0];
      run(h, [one], 1, eye);
      told.push({ seen: trianglesIn(geometry).seen, asked: asked - before, shade: castShadow });
    }
    for (let i = 1; i < told.length; i += 1) expect(told[i].seen).toBeLessThan(told[i - 1].seen);
    expect(told.map((t) => t.shade)).toEqual([true, true, false, false, false]);
    expect(told[4].asked).toBeLessThan(told[0].asked * 0.75);
    // And past what anybody can make out there is nothing at all.
    run(h, [one], 0.2, world(X + HUNTER_LOOK.seen + 5, Z));
    expect(seen(h)).toHaveLength(0);
    // Back again it changes once, and doesn't flicker between two of its shapes, however the eye sways.
    let changes = 0, was: THREE.BufferGeometry | null = null;
    for (let i = 0; i < 90; i += 1) {
      run(h, [one], TICK, world(X + 9.1 + 0.4 * Math.sin(i), Z));
      const { geometry } = seen(h)[0];
      if (was !== null && geometry !== was) changes += 1;
      was = geometry;
    }
    expect(changes).toBeLessThanOrEqual(1);
    run(h, [], TICK);
  });

  it('can be touched, held on to and stood on, and their jaws are where they are', () => {
    const a = moved(SPIDER, 'i:jumping-spider:4.1.0'), b = moved(BEETLE, 'i:stag-beetle:4.2.0', { at: world(X + 3, Z) }), seat = newSeat(), mouth = v3();
    run(h, [a, b], 0.3);
    const touch = h.touch(world(X, Z - 0.5), 0.35, 0.3)!;
    expect(touch.id).toBe(a.name);
    expect(h.touch(world(X, Z - 0.5), 0.35, 0.3, b.name)).toBeNull();
    expect(h.touch(world(X, Z + 3), 0.3, 0.3)).toBeNull();
    expect(h.placesOf(a.name)).toBe(64);
    expect(h.placesOf('i:earthworm:4.1.0')).toBe(0);
    expect(h.seatOf(a.name, touch.place, seat)).toBe(true);
    expect(Math.hypot(seat.at.x - X, seat.at.z - Z)).toBeLessThan(0.6);
    expect(h.seatOf(a.name, 0, seat)).toBe(false);
    expect(h.seatOf('i:stag-beetle:9.9.0', 5, seat)).toBe(false);
    expect(h.mouthOf(b.name, mouth)).toBeCloseTo(0.24, 6);
    expect(mouth.x).toBeCloseTo(X + 3, 1);
    expect(mouth.z).toBeGreaterThan(Z + 0.7);
    expect(h.mouthOf('i:stag-beetle:9.9.0', mouth)).toBe(-1);
    const list = new SolidList();
    expect(h.harden(HERE, 0.2, 1.5, list)).toBe(KINDS[SPIDER].eggs.length + 24);
    expect(list.solids).toHaveLength(KINDS[SPIDER].eggs.length + 24);
    expect(h.harden(HERE, 0.2, 20, new SolidList())).toBe(KINDS[SPIDER].eggs.length + 24 + KINDS[BEETLE].eggs.length + 18);
    expect(h.harden(world(X + 60, Z), 0, 5, new SolidList())).toBe(0);
    run(h, [], TICK);
  });

  it('have their weak spot where one has to go round them to get at it', () => {
    /** What an ant first gets her jaws on who comes straight up to it from there, 0 being right before its face and 90 its left side, with them so high. */
    const meets = (species: HunterKey, deg: number, high: number): string => {
      const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180);
      for (let r = 2.5; r > 0; r -= 0.01) {
        const touch = h.touch(world(X + s * r, Z + c * r), high, 0.03);
        if (touch !== null) return h.zoneOf(species, touch.place);
      }
      return 'nothing';
    };
    const from = (species: HunterKey, angles: readonly number[]): Set<string> => new Set(angles.flatMap((deg) => [0.15, 0.2, 0.25, 0.3].map((high) => meets(species, deg, high))));
    run(h, [moved(SPIDER, 'i:jumping-spider:4.3.0')], 0.4);
    // The spider: from behind, and never from before her or beside her.
    expect(from(SPIDER, [170, 180, 190])).toContain('weak');
    expect(from(SPIDER, [0, 20, 45, 90, 120, 240, 270, 315, 340])).not.toContain('weak');
    expect(from(SPIDER, [0, 5, 355])).toContain('front');
    run(h, [moved(BEETLE, 'i:stag-beetle:4.4.0')], 0.4);
    // The beetle: from its side, on both of them, and neither from before it nor from behind.
    for (const side of [[70, 75, 80, 85, 105, 110], [290, 285, 280, 275, 255, 250]]) expect(from(BEETLE, side)).toContain('weak');
    expect(from(BEETLE, [0, 20, 45, 135, 180, 225, 315, 340])).not.toContain('weak');
    expect(from(BEETLE, [0, 10, 350])).toContain('front');
    expect(from(BEETLE, [170, 180, 190])).toEqual(new Set(['back']));
    run(h, [], TICK);
  });

  it('are eaten when they are dead: less and less is there, and then nothing', () => {
    for (const species of BOTH) {
      const m = moved(species, `i:${species}:5.1.0`), most = 240, list = (): number => h.harden(HERE, 0.2, 3, new SolidList());
      lay(h, m);
      expect(h.placesOf(m.name)).toBe(0);
      expect(h.touch(HERE, 0.2, 1)).toBeNull();
      expect(seen(h)).toHaveLength(1);
      // Whoever says it still lives says nothing.
      run(h, [m], 0.1);
      expect(seen(h)).toHaveLength(1);
      expect(h.placesOf(m.name)).toBe(0);
      const whole = h.spots(m.name).length, solid = list();
      expect(whole).toBeGreaterThanOrEqual(PARTS);
      expect(solid).toBeGreaterThan(3);
      h.wear(m.name, sharesOf(evenParts(most * 0.4), most));
      run(h, [], 0.1);
      expect(list()).toBeLessThan(solid);
      h.wear(m.name, Array.from({ length: PARTS }, (_, i) => (i < 12 ? 0 : 1)));
      expect(h.spots(m.name).length).toBeLessThan(whole / 2);
      expect(h.spots(m.name).every((s) => s.along > 0.7)).toBe(true);
      h.leave(m.name);
      expect(h.spots(m.name)).toHaveLength(0);
      expect(list()).toBe(0);
      const { y } = new THREE.Vector3().setFromMatrixPosition(seen(h)[0].matrix);
      run(h, [], HARVEST.sinks * 0.5);
      expect(new THREE.Vector3().setFromMatrixPosition(seen(h)[0].matrix).y).toBeLessThan(y - 0.05);
      run(h, [], HARVEST.sinks * 0.7);
      expect(h.group.children).toHaveLength(0);
      expect(h.lineOf(m.name)).toBeNull();
    }
  });

  it('lie the same for whoever comes later and never saw them die', async () => {
    const other = make(), m = moved(BEETLE, 'i:stag-beetle:6.1.0', { at: world(X + 1.234, Z - 0.77), forward: v3(0.6, 0, 0.8) });
    lay(h, m);
    run(h, [], 3);
    // It is told before the shapes are there: what can be had of it is there at once, and it is seen as soon as it can be.
    const state = { name: m.name, size: 1, line: packLine(h.lineOf(m.name)!) };
    other.lay(state);
    other.wear(m.name, []);
    expect(other.spots(m.name).length).toBe(h.spots(m.name).length);
    run(other, [], 0.1);
    expect(other.group.children).toHaveLength(0);
    await other.ready();
    run(other, [], 3);
    expect(seen(other)).toHaveLength(1);
    h.spots(m.name).forEach(({ at }, i) => {
      const { at: b } = other.spots(m.name)[i];
      expect(Math.hypot(at.x - b.x, at.y - b.y, at.z - b.z)).toBeLessThan(0.06);
    });
    // Told a second time, there is still one of it.
    other.lay(state);
    run(other, [], 0.1);
    expect(other.group.children).toHaveLength(1);
    other.dispose();
    h.leave(m.name);
    run(h, [], HARVEST.sinks * 1.2);
  });

  it('are shown to the chip once and hidden again, and leave nothing behind', async () => {
    const other = make();
    other.tryOn(HERE, 1);
    expect(other.group.children).toHaveLength(0);
    await other.ready();
    other.tryOn(HERE, 1);
    // Alive and half eaten: two shaders, whoever wears them.
    const keys = new Set(seen(other).map((m) => (m.material as THREE.Material).customProgramCacheKey() + JSON.stringify((m.material as THREE.Material & { defines: object }).defines)));
    expect(seen(other)).toHaveLength(4);
    expect(keys.size).toBe(2);
    run(other, [], TICK);
    expect(seen(other)).toHaveLength(0);
    other.dispose();
    expect(other.group.children).toHaveLength(0);
    // Gone before it was ready, it stays gone.
    const early = make(), ready = early.ready();
    early.dispose();
    await ready;
    run(early, [moved(SPIDER, 'i:jumping-spider:7.1.0')], TICK);
    expect(early.group.children).toHaveLength(0);
    early.dispose();
  });
});
