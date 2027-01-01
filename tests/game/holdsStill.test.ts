/** An animal of hers that comes along holds still for her to climb it (`companions/OnFoot.ts`; Joshua, 2027-01-01). */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { OnFoot } from '../../src/game/companions/OnFoot';
import { RIDE } from '../../src/game/control/ride';
import type { HunterKey } from '../../src/game/hunters/contract';
import { KINDS } from '../../src/game/hunters/kinds';
import { perchAt, perchIn } from '../../src/game/hunters/perches';
import { v3 } from '../../src/game/vec';
import { clearInsects, GROUND, makeBodies, pasture, spot, type Pasture } from './companionsRig';

beforeAll(makeBodies, 120_000);
afterEach(clearInsects);
const LONG = 120_000;

interface Still { readonly p: Pasture; readonly animal: OnFoot }
/** One that follows her, and she right before the foot of its third leg, looking at it. */
async function at(species: HunterKey = 'wolf-spider'): Promise<Still> {
  const p = await pasture(), seat = `i:${species}:12.-7.1`;
  p.brings(seat, spot(4, 0), { eager: true });
  p.pass(0.2);
  p.wins(seat);
  p.says({ who: 'one', one: p.last.id, order: 'follow' });
  p.pass(2);
  const animal = p.of();
  if (!(animal instanceof OnFoot)) throw new Error('it has no feet');
  const s = { p, animal };
  before(s);
  return s;
}
/** `off`: cm from the foot. Her thumb pushes her to it, or the other way. */
function before({ p, animal }: Still, off = 0.3, toward = true): void {
  const moves = p.beasts.quarry.jointsOf(animal.name)!, { eggs, legs } = KINDS[moves.kind.key], foot = perchIn(moves, perchAt(eggs.length + 8, 0, 0, legs[2].long[2]), v3()), hip = perchIn(moves, perchAt(eggs.length + 6, 0, 0, 0), v3());
  const x = hip.x - foot.x, z = hip.z - foot.z, l = Math.hypot(x, z);
  p.her.at = world(foot.x - (x / l) * off, foot.z - (z / l) * off);
  p.her.height = GROUND;
  p.pushes = toward ? { x: x / l, y: 0, z: z / l } : { x: -x / l, y: 0, z: -z / l };
}
/** How far it gets in so many seconds while she gets on, cm. Her thumb keeps her where she is against the leg, and the way she went last says where its place beside her is. */
function gets({ p, animal }: Still, seconds: number): number {
  const { at: was } = animal;
  p.pass(seconds);
  return Math.hypot(animal.at.wx - was.wx, animal.at.wz - was.wz);
}
/** She goes off somewhere, and whoever follows her comes along. */
const walksOff = ({ p }: Still, seconds: number): void => {
  p.pushes = { x: 1, y: 0, z: 0 };
  p.pass(seconds, undefined, { speed: 8, turn: Math.PI / 2 });
};

describe('one that follows her', () => {
  it.each(['wolf-spider', 'stag-beetle', 'cane-spider', 'ant-mimic'] as const)('%s: holds still as soon as she pushes against a leg, and for two seconds after', async (species) => {
    const s = await at(species), { p, animal } = s;
    expect(gets(s, 4)).toBeLessThan(0.3);
    // Let go of: two seconds yet, though she is off already.
    p.pushes = null;
    p.her.at = world(p.her.at.wx + 40, p.her.at.wz);
    expect(gets(s, RIDE.boards.lasts - 0.2)).toBeLessThan(0.3);
    expect(gets(s, 4)).toBeGreaterThan(5);
    expect(animal.follows).toBe(true);
  }, LONG);

  it('with her feet on it too, and she needn’t push for that', async () => {
    const s = await at(), { p, animal } = s;
    p.pushes = null;
    p.standsOn = animal.name;
    expect(gets(s, 4)).toBeLessThan(0.3);
    p.standsOn = null;
    p.her.at = world(p.her.at.wx + 40, p.her.at.wz);
    expect(gets(s, 1.7)).toBeLessThan(0.3);
    expect(gets(s, 4)).toBeGreaterThan(5);
  }, LONG);

  it('not when she only goes by it, nor away from it, nor for anybody else who stands on it', async () => {
    const s = await at(), { p, animal } = s, holds = (): boolean => animal.serves.near > 1e5;
    p.pass(0.1);
    expect(holds()).toBe(true);
    for (const away of [() => before(s, 0.3, false), () => before(s, 12)]) {
      away();
      p.pass(RIDE.boards.lasts + 0.3, () => { away(); });
      expect(holds()).toBe(false);
    }
    // A guardian on its back, or another player's ant.
    p.pushes = null;
    p.her.at = world(animal.at.wx + 50, animal.at.wz);
    p.standsOn = null;
    p.fellows = [{ at: animal.at, length: 0.45 }];
    expect(gets(s, 3)).toBeGreaterThan(5);
  }, LONG);

  it('Follow tapped anew goes before, until she comes to it once more; and so does an order to attack', async () => {
    const s = await at(), { p, animal } = s, holds = (): boolean => animal.serves.near > 1e5;
    p.pass(0.3);
    expect(holds()).toBe(true);
    p.says({ who: 'one', one: animal.name, order: 'follow' });
    p.pass(0.3, () => { before(s); });
    expect(holds()).toBe(false);
    p.pass(0.8, () => { before(s, 12); });
    before(s);
    p.pass(0.1);
    expect(holds()).toBe(true);
    p.brings('i:stag-beetle:12.-7.2', spot(25, 0));
    p.says({ who: 'one', one: animal.name, order: 'attack', aim: { sort: 'insect', name: 'i:stag-beetle:12.-7.2', title: 'Stag beetle', at: v3(spot(25, 0).wx, GROUND, spot(25, 0).wz) } });
    p.prey = { name: 'i:stag-beetle:12.-7.2', why: 'ordered' };
    p.pass(1, () => { before(s); });
    expect([animal.foe !== null, holds()]).toEqual([true, false]);
  }, LONG);

  it('waits for her when she comes straight up to it from some cm off, and goes on as soon as she turns away', async () => {
    const s = await at(), { p, animal } = s, { boards: { comes } } = RIDE, pushedTo = (off: number, turn: number): boolean => {
      const a = animal.heading + 2, way = a + Math.PI + turn;
      p.her.at = world(animal.at.wx + Math.sin(a) * off, animal.at.wz + Math.cos(a) * off);
      p.pushes = { x: Math.sin(way), y: 0, z: Math.cos(way) };
      p.pass(0.1);
      return animal.serves.near > 1e5;
    };
    p.pushes = null;
    p.her.at = world(p.her.at.wx + 20, p.her.at.wz);
    p.pass(RIDE.boards.lasts + 0.5);
    expect([pushedTo(comes + 1, 0), pushedTo(comes + 1, 1), pushedTo(comes + 1, 0), pushedTo(comes + 15, 0)]).toEqual([true, false, true, false]);
  }, LONG);

  it('after all that it comes along as ever', async () => {
    const s = await at();
    s.p.pass(1);
    walksOff(s, 6);
    expect(s.p.far()).toBeLessThan(20);
  }, LONG);
});
