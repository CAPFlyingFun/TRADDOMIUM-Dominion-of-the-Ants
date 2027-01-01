/** Back to ant (`companions/Companion.ts`, `isLeft`): the animal the player has gone about as stays where it was, comes on its own feet or wings and no faster than those go, and is set down beside her by nothing but a journey of hers. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { STILL, type AntIntent } from '../../src/game/ants/body';
import { COMPANIONS } from '../../src/game/companions/contract';
import { OnFoot } from '../../src/game/companions/OnFoot';
import { OnWings } from '../../src/game/companions/OnWings';
import { Flown } from '../../src/game/control/Flown';
import { Mount } from '../../src/game/control/Mount';
import { nameOf } from '../../src/game/insects/wild';
import { v3 } from '../../src/game/vec';
import { clearInsects, DT, GROUND, makeBodies, pasture, spot, type Pasture } from './companionsRig';

beforeAll(makeBodies, 120_000);
afterEach(clearInsects);
const LONG = 120_000, push = (turn: number): AntIntent => ({ ...STILL, look: v3(Math.sin(turn), 0, Math.cos(turn)), right: v3(-Math.cos(turn), 0, Math.sin(turn)), moveY: 1, pace: 5 });

/** One of hers that the player goes about as, and her own ant so far off, cm. */
async function about(species: string, far: number): Promise<{ readonly p: Pasture; readonly animal: OnFoot | OnWings; readonly mount: Mount | Flown }> {
  const fly = species === 'housefly', p = await pasture(fly), at = spot(4, 0);
  if (fly) {
    p.pass(3, () => p.insects.about.some((one) => one.species === 'housefly'));
    const c = p.insects.about.find((one) => one.species === 'housefly');
    if (c === undefined) throw new Error('no fly lives here');
    p.her.at = world(c.at.wx + 4, c.at.wz);
    p.pass(0.2);
    p.wins(nameOf(c.id) as string);
  } else {
    const seat = `i:${species}:12.-7.1`;
    p.brings(seat, at, { eager: true });
    p.pass(0.2);
    p.wins(seat);
  }
  p.says({ order: 'follow' } as never);
  p.pass(1);
  const animal = p.of();
  if (!(animal instanceof OnFoot || animal instanceof OnWings)) throw new Error('nobody can go about as that');
  const mount = animal instanceof OnFoot ? new Mount(animal, 'steer', 1) : new Flown(animal);
  p.pass(0.2, () => mount.step(push(0)));
  // Far from her, as if it had gone all the way.
  p.her.at = world(animal.at.wx + far, animal.at.wz);
  p.pass(0.5, () => mount.step(push(0)));
  mount.step(STILL);
  return { p, animal, mount };
}

const off = ({ her }: Pasture, { at }: OnFoot | OnWings): number => Math.hypot(at.wx - her.at.wx, at.wz - her.at.wz);

describe('let go of', () => {
  it.each([['wolf-spider', 320], ['stag-beetle', 200]] as const)('%s, %d cm from her: it turns round and comes on its own feet, with no jump and no faster than they go', async (species, far) => {
    const { p, animal, mount } = await about(species, far), top = (COMPANIONS.paces[species] as readonly [number, number])[1] * Math.sqrt(animal.r.size), from = animal.at;
    p.sees = false;
    mount.over();
    let was = from, most = 0, fast = 0, t = 0;
    p.pass(40, () => {
      t += DT;
      most = Math.max(most, Math.hypot(animal.at.wx - was.wx, animal.at.wz - was.wz));
      if (animal instanceof OnFoot) fast = Math.max(fast, animal.speed);
      was = animal.at;
      return p.far() < 20;
    });
    expect(p.far()).toBeLessThan(20);
    expect(most).toBeLessThan(top * DT * 1.6 + 0.1);
    expect(fast).toBeLessThan(top * 1.06);
    expect(t).toBeGreaterThan((far - 30) / (top * 1.06));
    p.pass(0.2);
    expect([animal.isLeft, p.companions.left]).toEqual([false, []]);
  }, LONG);

  it.each(['wolf-spider', 'cane-spider', 'stag-beetle'] as const)('%s, 20 m from her: it stays right there however long she is away, she finds it there again, and then it comes', async (species) => {
    const { p, animal, mount } = await about(species, 2_000), there = animal.at;
    mount.over();
    p.pass(30);
    expect([animal.at, animal.isAwake, p.companions.left.map(({ name }) => name)]).toEqual([there, false, [animal.name]]);
    // The host has it there as well.
    expect(Math.hypot(p.tamer.find(animal.name)!.at!.x - there.wx, p.tamer.find(animal.name)!.at!.z - there.wz)).toBeLessThan(0.05);
    // She walks there.
    p.pass(40, () => off(p, animal) < 560, { speed: 80, turn: -Math.PI / 2 });
    expect(Math.hypot(animal.at.wx - there.wx, animal.at.wz - there.wz)).toBeLessThan(25);
    p.pass(80, () => off(p, animal) < 20);
    expect(p.far()).toBeLessThan(20);
  }, LONG);

  it('by a journey of hers, and with the game closed meanwhile, it is beside her again as all of them are', async () => {
    const { p, animal, mount } = await about('wolf-spider', 2_000), there = animal.at;
    p.sees = false;
    mount.over();
    p.pass(2);
    expect(animal.at).toEqual(there);
    p.her.at = world(p.her.at.wx + 9_000, p.her.at.wz);
    p.pass(4);
    expect(p.far()).toBeLessThan(COMPANIONS.behind.set[1] + 10);
    const again = await about('wolf-spider', 2_000);
    again.p.sees = false;
    again.mount.over();
    again.p.pass(2);
    again.p.opens();
    again.p.pass(4);
    expect(again.p.far()).toBeLessThan(COMPANIONS.behind.set[1] + 10);
  }, LONG);

  it('a fly comes on its wings, and isn’t set down out of the air', async () => {
    const { p, animal, mount } = await about('housefly', 550);
    p.sees = false;
    mount.over();
    let was = { ...animal.at, height: animal.height }, most = 0;
    p.pass(60, () => {
      most = Math.max(most, Math.hypot(animal.at.wx - was.wx, animal.at.wz - was.wz));
      was = { ...animal.at, height: animal.height };
      return p.far() < 40;
    });
    expect(most).toBeLessThan(20);
    expect(p.far()).toBeLessThan(45);
    expect(animal.height).toBeGreaterThanOrEqual(GROUND - 0.1);
  }, LONG);
});
