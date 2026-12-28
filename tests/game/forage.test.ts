/** Finding food and water: what there is on the real island, where exactly, and what the one button does about it. */
import * as THREE from 'three';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { setOrigin, toLocal } from '../../src/engine/world/origin';
import type { AntView } from '../../src/game/ants/AntView';
import { newBody } from '../../src/game/ants/body';
import { clearCockpit, cockpit } from '../../src/game/controls/cockpit';
import { dewAt, DEW_APART } from '../../src/game/forage/dew';
import { Forage } from '../../src/game/forage/Forage';
import { BITE_SECONDS, foodOf, FOOD_IDS, FOODS, placeOf, type FoodId } from '../../src/game/forage/foods';
import { FEEDING, gapTo, offersOf, touchOf, type Offer } from '../../src/game/forage/offers';
import { Stock } from '../../src/game/forage/Stock';
import { GroundDetail } from '../../src/game/ground/GroundDetail';
import { GroundLook } from '../../src/game/ground/look';
import { CombinedSurface, newHit } from '../../src/game/ground/surface';
import { cropSpace, type InCrop } from '../../src/game/life/crop';
import type { Ask } from '../../src/game/life/happenings';
import { newLife, type Life } from '../../src/game/life/life';
import type { NestSite } from '../../src/game/nest/catalog';
import type { HomeNest } from '../../src/game/nest/HomeNest';
import { furnish, type Lying } from '../../src/game/nest/rooms';
import { HOME } from '../../src/game/nest/site';
import type { WorldLink } from '../../src/game/net/link';
import { DROPS } from '../../src/game/settings';
import { v3, type Vec3 } from '../../src/game/vec';
import { PLACES, testIsland, type TestIsland } from './groundIsland';
import { nestPlace } from './nestPlace';

let island: TestIsland;
beforeAll(() => { island = testIsland(); }, 60_000);

interface Ground { readonly detail: GroundDetail; readonly surface: CombinedSurface }
const groundAt = (p: WorldPoint): Ground => {
  setOrigin(p);
  const detail = new GroundDetail({ baseHeight: island.baseHeight, habitatAt: island.habitatAt, look: new GroundLook() });
  detail.update(p, detail.heightAt(p), 1 / 60, 0.4);
  return { detail, surface: new CombinedSurface(detail, detail) };
};
const offersAt = ({ detail, surface }: Ground, p: WorldPoint, reach: number): Offer[] => offersOf(detail.growing(p, reach, FEEDING), surface, island.habitatAt);

describe('what plants offer', () => {
  it('is there on the island, each under a name of its own that says what and where it is', () => {
    const all = new Map<string, Offer>(), sorts = new Set<FoodId>();
    for (const p of Object.values(PLACES)) for (const o of offersAt(groundAt(p), p, 350)) {
      expect(all.has(o.name)).toBe(false);
      all.set(o.name, o);
      sorts.add(o.food);
      expect(foodOf(o.name)).toBe(o.food);
      // The host knows of no plants. It lets her have what is this near to where the name says it is, and an arm's length.
      const place = placeOf(o.name, 1)!;
      expect(Math.hypot(o.at.x - place.wx, o.at.z - place.wz)).toBeLessThan(place.within + 40);
    }
    expect([...sorts].sort()).toEqual(['honeydew', 'nectar', 'sap', 'seeds']);
    expect(all.size).toBeGreaterThan(30);
  }, 60_000);

  it('is the same for everybody, wherever they came from', () => {
    const p = HOME, a = offersAt(groundAt(p), p, 300), b = new Map(offersAt(groundAt(world(p.wx + 90, p.wz - 70)), world(p.wx + 90, p.wz - 70), 300).map((o) => [o.name, o]));
    const both = a.filter((o) => b.has(o.name));
    expect(both.length).toBeGreaterThan(5);
    for (const o of both) expect(b.get(o.name)).toEqual(o);
  }, 60_000);

  it('is on something she can stand on: her mouth gets there', () => {
    for (const p of Object.values(PLACES)) {
      const ground = groundAt(p), hit = newHit();
      for (const o of offersAt(ground, p, 250)) {
        // On a flower halfway to the rim too, and not only in the middle.
        for (const aside of o.flat ? [0, o.round / 2] : [0]) {
          const t = o.flat ? touchOf(o, v3(o.at.x + aside, o.at.y, o.at.z), v3()) : o.at;
          expect(ground.surface.nearest(world(t.x, t.z), t.y, hit).distance).toBeLessThan((o.flat ? 0 : o.round) + DROPS.least);
        }
      }
    }
  }, 60_000);

  it('a mouth is at a flower anywhere on it, and at a drop on its outside', () => {
    const flower: Offer = { name: 's:flower:0.0.0', food: 'nectar', at: v3(0, 5, 0), out: v3(0, 1, 0), round: 1.5, flat: true, falls: 0, drop: false, inside: false }, drop: Offer = { ...flower, food: 'dew', round: 0.3, flat: false, drop: true };
    expect(gapTo(flower, v3(1.2, 5.1, 0))).toBeCloseTo(0.1);
    expect(gapTo(flower, v3(2, 5, 0))).toBeCloseTo(0.5);
    expect(touchOf(flower, v3(4, 6, 0), v3())).toMatchObject({ x: 1.5, y: 5, z: 0 });
    // A shallow cone: at its rim it is lower.
    expect(gapTo({ ...flower, falls: 0.4 }, v3(1.5, 4.6, 0))).toBeCloseTo(0);
    expect(touchOf({ ...flower, falls: 0.4 }, v3(0.75, 6, 0), v3()).y).toBeCloseTo(4.8);
    expect(gapTo(drop, v3(0.5, 5, 0))).toBeCloseTo(0.2);
    expect(touchOf(drop, v3(0.5, 5, 0), v3()).x).toBeCloseTo(0.3);
  });
});

describe('dew', () => {
  it('lies near the nest and not on its mound, and here and there everywhere', () => {
    const near: number[] = [];
    let far = 0, places = 0;
    const gx = Math.round(HOME.wx / DEW_APART), gz = Math.round(HOME.wz / DEW_APART);
    for (let x = -60; x <= 60; x += 1) for (let z = -60; z <= 60; z += 1) {
      const d = dewAt(gx + x, gz + z), off = d === null ? Infinity : Math.hypot(d.at.wx - HOME.wx, d.at.wz - HOME.wz);
      if (off < 300) near.push(off);
      if (Math.hypot(x, z) > 10) {
        places += 1;
        if (d !== null) far += 1;
      }
    }
    // The way there is short even for a hatchling, and there is more than one.
    expect(Math.min(...near)).toBeGreaterThan(30);
    expect(near.filter((d) => d < 120).length).toBeGreaterThanOrEqual(3);
    expect(far / places).toBeGreaterThan(0.05);
    expect(far / places).toBeLessThan(0.13);
  });
});

describe('the store in the nest', () => {
  it('has drops of honeydew that a hatchling can get at, in every design', () => {
    for (const design of [1, 2, 3]) {
      const { nest, surface } = nestPlace(design), { honey, seeds } = furnish(nest, surface, 1.6), place = placeOf('n:0', design)!;
      expect(honey.length).toBeGreaterThan(1);
      for (const l of honey) {
        expect(Math.hypot(l.at.wx - place.wx, l.at.wz - place.wz)).toBeLessThan(place.within);
        for (const s of seeds) expect(Math.hypot(s.at.wx - l.at.wx, s.at.wz - l.at.wz)).toBeGreaterThan((s.long + l.long) / 2 - 1e-9);
      }
    }
  }, 60_000);
});

// ---- The button --------------------------------------------------------------------

class Phone {
  readonly asked: Ask[] = [];
  readonly stock = new Stock();
  /** What was moved, by name: here only what was handed in. */
  readonly things = new Map<string, { readonly name: string; readonly in?: string }>();
  now = 1000;
  life = newLife('a1', 'worker', null, 'n:0') as Life & { crop: InCrop[] };
  readonly me = 'a1';
  readonly link = this as unknown as WorldLink;
  readonly home: { site: Pick<NestSite, 'name' | 'at'>; honey: readonly Lying[]; water: readonly Lying[]; grain: readonly Lying[]; pool: { at: Vec3; round: number } | null; deep: boolean; inside: boolean } = { site: { name: 'n:0', at: HOME }, honey: [], water: [], grain: [], pool: null, deep: false, inside: false };
  readonly body;
  readonly mouth = v3();
  readonly forage: Forage;
  held = false;
  idle = false;
  said = '';
  constructor(readonly ground: Ground, readonly at: WorldPoint) {
    this.body = newBody('worker', at, ground.detail.heightAt(at));
    this.body.mode = 'surface';
    this.body.growth = 0;
    this.forage = new Forage({ link: this.link, detail: ground.detail, home: this.home as unknown as HomeNest, surface: ground.surface, habitatAt: island.habitatAt });
  }
  worldMs = (): number => this.now;
  ask(a: Ask): void { this.asked.push(a); }
  /** Her mouth is here, looking along +x. */
  put(p: Vec3): void {
    this.mouth.x = p.x;
    this.mouth.y = p.y;
    this.mouth.z = p.z;
    this.body.at = world(p.x, p.z);
    this.body.height = p.y;
  }
  run(seconds: number): void {
    const view = { mouth: (m: THREE.Matrix4): boolean => {
      const { lx, lz } = toLocal(world(this.mouth.x, this.mouth.z));
      m.makeRotationY(Math.PI / 2).setPosition(lx, this.mouth.y, lz);
      return true;
    } } as unknown as AntView;
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
      this.now += 1000 / 60;
      const words = this.forage.update({ body: this.body, view, length: 0.4, dt: 1 / 60, held: this.held, idle: this.idle });
      if (words !== '') this.said = words;
    }
  }
  get offers(): Offer[] {
    const f = this.forage as unknown as { plants: Offer[]; dew: Offer[]; store: Offer[] };
    return [...f.plants, ...f.dew, ...f.store];
  }
}

describe('the button', () => {
  let phone: Phone, drop: Offer;
  /** Her mouth this far from the drop. */
  const near = (gap: number): void => phone.put(v3(drop.at.x - drop.round - gap, drop.at.y, drop.at.z));
  beforeEach(() => {
    clearCockpit();
    const p = world(HOME.wx + 60, HOME.wz + 20);
    phone = new Phone(groundAt(p), p);
    phone.put(v3(p.wx, phone.body.height, p.wz));
    phone.run(2);
    drop = phone.offers.find((o) => o.food === 'dew')!;
  });
  afterEach(() => {
    phone.forage.dispose();
    phone.ground.detail.dispose();
  });

  it('finds the drops round her, lying on the ground, and none twice', () => {
    const { offers, ground } = phone, dew = offers.filter((o) => o.food === 'dew');
    expect(dew.length).toBeGreaterThan(1);
    expect(new Set(offers.map((o) => o.name)).size).toBe(offers.length);
    for (const o of dew) expect(o.at.y - ground.detail.heightAt(world(o.at.x, o.at.z))).toBeLessThan(1.5);
    // Its own drop is something to bump into, and still it stays where it was.
    phone.run(8);
    expect(phone.offers.find((o) => o.name === drop.name)).toEqual(drop);
  });

  it('is there only while something is in reach, and says which it is', () => {
    near(1.5);
    phone.run(1);
    expect(cockpit.eat).toBeNull();
    near(0.1);
    phone.life.water = 0.4;
    phone.run(0.1);
    expect([cockpit.eat, cockpit.eatDim]).toEqual(['drink', false]);
    phone.idle = true;
    phone.run(0.1);
    expect(cockpit.eat).toBeNull();
    phone.idle = false;
    phone.run(0.1);
    // Gone off it, it goes a moment later, not in the same frame.
    near(2);
    phone.run(1 / 60);
    expect(cockpit.eat).toBe('drink');
    phone.run(DROPS.linger + 0.1);
    expect(cockpit.eat).toBeNull();
  });

  it('asks for a mouthful at a time for as long as it is held', () => {
    phone.life.water = 0.1;
    near(0.1);
    phone.run(0.1);
    phone.held = true;
    phone.run(BITE_SECONDS * 2.5);
    expect(phone.asked).toEqual(Array(3).fill({ ask: 'drink', from: drop.name }));
    phone.held = false;
    phone.run(2);
    expect(phone.asked).toHaveLength(3);
  });

  it('fills her first, and what she carries only when it is pressed again', () => {
    near(0.1);
    phone.life.water = 0.9;
    phone.run(0.1);
    expect(cockpit.eatStore).toBe(false);
    phone.held = true;
    phone.run(0.1);
    expect(phone.asked).toHaveLength(1);
    // She is full: it ends there, and she is told once that she could go on.
    phone.life.water = 1;
    phone.said = '';
    phone.run(BITE_SECONDS * 3);
    expect([phone.asked.length, cockpit.eatStore, cockpit.eatDim]).toEqual([1, true, false]);
    expect(phone.said).toMatch(/Drink again/);
    phone.held = false;
    phone.run(0.1);
    phone.said = '';
    phone.held = true;
    phone.run(BITE_SECONDS * 1.5);
    expect([phone.asked.length, phone.said]).toEqual([3, 'Saving it in your reserve']);
  });

  it('puts by whatever there is to eat', () => {
    for (const id of FOOD_IDS) expect(FOODS[id].keeps, id).toBe(FOODS[id].fills === 'water' ? 'water' : 'honeydew');
  });

  it('says why when there is no use in it, and asks for nothing', () => {
    near(0.1);
    phone.life.crop = [{ kind: 'water', amount: cropSpace(phone.life) }];
    phone.run(0.1);
    expect(cockpit.eatDim).toBe(true);
    phone.held = true;
    phone.run(1);
    expect(phone.said).toMatch(/full/);
    phone.held = false;
    phone.life.water = 0.2;
    phone.life.crop = [];
    phone.stock.put({ name: drop.name, left: 0, at: phone.now });
    phone.run(0.1);
    phone.held = true;
    phone.run(0.2);
    expect(phone.said).toMatch(/Nothing left/);
    expect(phone.asked).toEqual([]);
  });

  it('takes from what she carries when nothing is in reach, what she is shorter of, and never of itself', () => {
    near(3);
    phone.life.food = 0.6;
    phone.life.water = 0.3;
    phone.life.crop = [{ kind: 'honeydew', amount: 0.1 }];
    phone.run(1);
    // Thirsty, but she carries nothing to drink.
    expect(cockpit.eat).toBe('eat');
    phone.life.crop = [{ kind: 'honeydew', amount: 0.1 }, { kind: 'water', amount: 0.1 }];
    phone.run(5);
    expect(cockpit.eat).toBe('drink');
    expect(phone.asked).toEqual([]);
    phone.held = true;
    phone.run(0.1);
    expect(phone.asked).toEqual([{ ask: 'drink', from: 'a1' }]);
  });

  it('never goes over from a source to what she carries while it is held', () => {
    near(0.1);
    phone.life.water = 0.3;
    phone.life.crop = [{ kind: 'water', amount: 0.1 }];
    phone.run(0.1);
    phone.held = true;
    phone.run(0.1);
    phone.stock.put({ name: drop.name, left: 0, at: phone.now });
    phone.run(3);
    expect(phone.asked).toEqual([{ ask: 'drink', from: drop.name }]);
    // Let go and pressed again, it is what she wants.
    phone.held = false;
    phone.run(0.1);
    phone.held = true;
    phone.run(0.1);
    expect(phone.asked[1]).toEqual({ ask: 'drink', from: 'a1' });
  });

  it('looks for nothing fast or high up, and hides nothing it has found', () => {
    phone.body.height += DROPS.high * 3;
    phone.run(0.2);
    expect(phone.offers.filter((o) => o.food !== 'store')).toEqual([]);
    phone.body.height -= DROPS.high * 3;
    phone.run(1);
    expect(phone.offers.length).toBeGreaterThan(1);
  });

  it('in the store it is honeydew, however many drops, and it is one source', () => {
    const { at } = phone.body, y = phone.body.height;
    phone.home.honey = [0, 0.8].map((x): Lying => ({ at: world(at.wx + x, at.wz), height: y, up: v3(0, 1, 0), forward: v3(1, 0, 0), long: 0.5 }) as unknown as Lying);
    phone.home.inside = phone.home.deep = true;
    phone.life.food = 0.2;
    phone.put(v3(at.wx - 0.35, y + 0.2, at.wz));
    phone.run(0.1);
    phone.held = true;
    phone.run(0.1);
    expect(phone.asked).toEqual([{ ask: 'eat', from: 'n:0' }]);
    expect(phone.offers.every((o) => o.name === 'n:0')).toBe(true);
    expect(FOODS.store.fills).toBe('food');
  });

  it('in the store it is whatever lies there: its seeds, and the piece that was just handed in', () => {
    const { at } = phone.body, y = phone.body.height, lies = { load: { size: 0.4 }, at: { wx: at.wx + 3, height: y + 0.2, wz: at.wz } }, { lying } = phone.ground.detail;
    phone.home.grain = [{ at: world(at.wx, at.wz), height: y, up: v3(0, 1, 0), forward: v3(1, 0, 0), long: 0.3 } as unknown as Lying];
    phone.home.honey = [];
    phone.home.inside = phone.home.deep = true;
    phone.life.food = 0.2;
    phone.put(v3(at.wx - 0.2, y + 0.1, at.wz));
    phone.run(0.1);
    expect(cockpit.eat).toBe('eat');
    // Before the piece, and it is still somebody's until it was handed in.
    phone.put(v3(at.wx + 2.6, y + 0.2, at.wz));
    phone.run(1);
    expect(cockpit.eat).toBeNull();
    (lying.lying as Map<string, unknown>).set('p:1', lies);
    phone.things.set('p:1', { name: 'p:1' });
    phone.run(1);
    expect(cockpit.eat).toBeNull();
    phone.things.set('p:1', { name: 'p:1', in: 'n:0' });
    phone.run(1);
    expect(cockpit.eat).toBe('eat');
    phone.held = true;
    phone.run(0.1);
    expect(phone.asked).toEqual([{ ask: 'eat', from: 'n:0' }]);
    // None of it is on the map or drawn as a drop.
    expect(phone.offers.some((o) => o.name === 'n:0')).toBe(false);
    (lying.lying as Map<string, unknown>).delete('p:1');
  });

  it('is the store of the nest she is in, and the dew round her stays where it is when that becomes another far off', () => {
    const { at } = phone.body, honey = (wx: number, wz: number): Lying[] => [{ at: world(wx, wz), height: phone.body.height, up: v3(0, 1, 0), forward: v3(1, 0, 0), long: 0.5 }] as unknown as Lying[];
    // Halfway between two nests, with drops round her.
    phone.home.site = { name: 'n:41', at: world(at.wx + 1200, at.wz) };
    phone.home.honey = honey(at.wx + 1200, at.wz);
    phone.run(1);
    const dew = phone.offers.filter((o) => o.food === 'dew');
    expect(dew.length).toBeGreaterThan(1);
    phone.home.site = { name: 'n:42', at: world(at.wx - 1000, at.wz) };
    phone.home.honey = honey(at.wx - 1000, at.wz);
    phone.run(1 / 60);
    expect(phone.offers.filter((o) => o.food === 'dew')).toEqual(dew);
    expect(phone.offers.filter((o) => o.food === 'store').map((o) => o.name)).toEqual(['n:42']);
  });
});
