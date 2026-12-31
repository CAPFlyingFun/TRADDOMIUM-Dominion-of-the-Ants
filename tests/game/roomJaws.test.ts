/** What an animal has in its jaws, in a room: everybody near sees the same prey there, whoever comes later too, and when another phone goes on with the animal it goes on eating. */
import { beforeAll, describe, expect, it } from 'vitest';
import { cellAt } from '../../src/engine/world/objects/cells';
import { world } from '../../src/engine/world/coords';
import { insectName } from '../../src/game/life/names';
import { START } from '../../src/game/world/start';
import { beside, gap, makeBodies, seatAt, Wilderness, type Field } from './roomBeastsRig';

const FIELD = world(START.wx + 700, START.wz + 700);
beforeAll(makeBodies);

const mindOf = (f: Field, name: string): { carries: unknown; meal: unknown; mealOf?: unknown } => f.beasts.minds.find(name) as never;

describe('prey in its jaws', () => {
  it('is there for everybody, for whoever comes later, and still when another phone goes on with it', async () => {
    const w = new Wilderness(), anna = w.field('p-anna01'), ben = w.field('p-ben001');
    await w.goes(600);
    w.puts(anna, FIELD);
    w.puts(ben, beside(FIELD, 4));
    await w.goes(800);
    const seat = seatAt('wolf-spider', beside(FIELD, 45)), { cx, cz } = cellAt(FIELD), prey = { name: insectName('housefly', cx, cz, 7), what: 'housefly', length: 0.7 };
    w.lives.push(seat);
    expect(await w.until(() => anna.of(seat.name) !== null && ben.of(seat.name) !== null, 8000)).toBe(true);
    const [walks, sees] = anna.thinksFor(seat.name) ? [anna, ben] : [ben, anna];
    (mindOf(walks, seat.name) as unknown as { carriesOff(k: unknown): void }).carriesOff(prey);
    expect(await w.until(() => sees.beasts.carried.length === 1, 1500)).toBe(true);
    expect(mindOf(sees, seat.name).carries).toEqual(prey);
    expect(sees.beasts.carried[0].species).toBe('housefly');
    const [p] = sees.beasts.carried, at = sees.of(seat.name)!;
    expect(Math.hypot(p.at.wx - at.at.wx, p.at.wz - at.at.wz)).toBeLessThan(3);
    expect(gap(walks.of(seat.name), sees.of(seat.name))).toBeLessThan(2);
    // Somebody comes in while it eats.
    const carla = w.field('p-carla');
    await w.goes(700);
    w.puts(carla, beside(FIELD, 8));
    expect(await w.until(() => carla.beasts.carried.length === 1, 3000)).toBe(true);
    // The phone that thought for it is gone: the next one goes on with it, and it has not dropped its prey.
    walks.phone.breakWire();
    walks.phone.asleep = true;
    const rest = [sees, carla];
    expect(await w.until(() => rest.some((f) => f.thinksFor(seat.name)), 6000)).toBe(true);
    await w.goes(400);
    for (const f of rest) expect(mindOf(f, seat.name).carries).toMatchObject({ name: prey.name, what: 'housefly' });
  }, 120_000);
});
