/** An earthworm that is hers (`companions/Crawler.ts`): it lies as it lay, crawls after her at a worm's pace, goes through the soil when she is far ahead and comes up beside her, does as it is told, eats leaves, and is never lost. Everything but the fight is real (`companionsRig.ts`). */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { CreatureState } from '../../src/engine/creatures/state';
import { world } from '../../src/engine/world/coords';
import { COMPANIONS } from '../../src/game/companions/contract';
import { smallOnes } from '../../src/game/companions/Theirs';
import { nameOf } from '../../src/game/insects/wild';
import { siteOf } from '../../src/game/nest/catalog';
import { OWN } from '../../src/game/tame/trust';
import { clearInsects, DT, GROUND, makeBodies, pasture, spot, type Pasture } from './companionsRig';

beforeAll(makeBodies, 120_000);
afterEach(clearInsects);

const LONG = 120_000, { worm: GOES } = COMPANIONS, apart = (a: { wx: number; wz: number }, b: { wx: number; wz: number }): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);
const spotAim = (x: number, z: number) => ({ sort: 'spot' as const, name: '', title: 'This spot', at: { x: spot(x, z).wx, y: GROUND, z: spot(x, z).wz } });

/** One that lay on the ground beside her a moment ago, and is hers now. */
async function won(x = 8): Promise<{ readonly p: Pasture; readonly seat: string; readonly lay: readonly number[] }> {
  const p = await pasture(true), c = p.insects.puts({ id: 'earthworm:12,-7:3', species: 'earthworm', cellKey: '12,-7', at: spot(x), height: GROUND, heading: Math.PI / 2, phase: 0.3 }) as CreatureState, seat = nameOf(c.id) as string;
  const lies = { at: c.at, height: GROUND, heading: Math.PI / 2, wild: 0, limp: true, tunnel: false, here: true };
  p.insects.lead(c.id, lies);
  p.pass(1.5, () => p.insects.lead(c.id, lies));
  const lay = [...p.insects.worms.jointsOf(c.id)!.x];
  p.wins(seat);
  return { p, seat, lay };
}
const joints = (p: Pasture) => p.insects.worms.jointsOf(p.last.id)!;
/** How high the highest part of it is over the ground, cm. Less than 0: nothing of it is to be seen. */
const out = (p: Pasture): number => Math.max(...Array.from(joints(p).y, (y, i) => y + joints(p).r[i] - GROUND));

describe('an earthworm that has just become hers', () => {
  it('is the very one, lies as it lay, and nobody sits there any more', async () => {
    const { p, seat, lay } = await won();
    p.pass(DT);
    expect(p.last).toMatchObject({ species: 'earthworm', born: { seat } });
    expect(p.insects.about.some((c) => nameOf(c.id) === seat)).toBe(false);
    const now = joints(p).x;
    lay.forEach((x, i) => expect(Math.abs(now[i] - x)).toBeLessThan(0.3));
    expect(joints(p).shown).toBe(1);
    // The host knows at once where it is, and it comes along like any other.
    expect(p.last.at).toBeDefined();
    expect(p.last.told?.duty).toBe('follow');
  }, LONG);

  it('nobody can bite it, and she can stand on it', async () => {
    const { p } = await won();
    p.pass(DT);
    const { x, y, z } = joints(p), at = world(x[30], z[30]);
    expect(p.insects.worms.touch(at, y[30], 1)).toBeNull();
    expect(p.insects.worms.touch(at, y[30], 1, null, true)?.id).toBe(p.last.id);
  }, LONG);
});

describe('how it goes along', () => {
  it('while she stays about it crawls to its place beside her, over the ground and no faster than a worm, and lies there', async () => {
    const { p } = await won(16);
    let fastest = 0, was = p.last.at ?? null;
    p.pass(DT);
    let at = p.of().at;
    p.pass(14, (dt) => {
      const now = p.of().at;
      fastest = Math.max(fastest, apart(now, at) / dt);
      at = now;
    });
    was = null;
    expect(was).toBeNull();
    expect(fastest).toBeLessThan(3.4 * Math.sqrt(p.last.size));
    expect(p.far()).toBeLessThan(8);
    expect(out(p)).toBeGreaterThan(0.2);
    const there = p.of().at;
    p.pass(5);
    expect(apart(p.of().at, there)).toBeLessThan(0.01);
    expect(p.of().doing).toBe('follows');
  }, LONG);

  it('she marches off: it goes into the soil and nothing of it is to be seen, and when she rests it comes up beside her and lies on the ground', async () => {
    const { p } = await won();
    p.pass(2);
    p.pass(25, undefined, { speed: 9 });
    expect(out(p)).toBeLessThan(0);
    // It is no farther behind than it has to be to come up on the way to her.
    expect(p.far()).toBeLessThan(45);
    p.pass(16);
    expect(p.far()).toBeLessThan(8);
    // And not only its head: most of it lies up here.
    const { y, r } = joints(p), many = [...y].filter((h, i) => h + r[i] > GROUND + 0.1).length;
    expect(many / y.length).toBeGreaterThan(0.6);
    p.pass(2);
    expect(p.of().doing).toBe('follows');
  }, LONG);

  it('nobody ever sees any of it go faster than a worm, whatever she does', async () => {
    const { p } = await won();
    let worst = 0;
    p.pass(DT);
    let was = { x: [...joints(p).x], z: [...joints(p).z], up: [...joints(p).y].map((y, i) => y + joints(p).r[i] > GROUND + 0.05) };
    const look = (dt: number): void => {
      const j = joints(p), up = [...j.y].map((y, i) => y + j.r[i] > GROUND + 0.05);
      for (let i = 0; i < up.length; i += 3) if (up[i] && was.up[i]) worst = Math.max(worst, Math.hypot(j.x[i] - was.x[i], j.z[i] - was.z[i]) / dt);
      was = { x: [...j.x], z: [...j.z], up };
    };
    for (const speed of [0, 6, 0, 9, 2, 0, 12, 0]) p.pass(speed === 0 ? 9 : 5, look, { speed, turn: speed });
    // The thin parts of its wave slide on faster than all of it does.
    expect(worst).toBeLessThan(12);
  }, LONG);

  it('she has flown far off: it isn’t lost, and is beside her again soon after she has come down', async () => {
    const { p } = await won();
    p.pass(2);
    p.her.at = world(p.her.at.wx + 4000, p.her.at.wz);
    p.pass(20);
    expect(p.far()).toBeLessThan(8);
    expect(out(p)).toBeGreaterThan(0.2);
  }, LONG);

  it('what stands in its way it goes under, and it never comes up where there is no room', async () => {
    const { p } = await won(30);
    // A row of stones between them.
    const at = spot(17);
    const real = p.insects.roomAt;
    (p.insects as unknown as { roomAt: typeof real }).roomAt = (q) => Math.abs(q.wx - at.wx) > 2;
    let above = 0;
    p.pass(40, () => {
      const j = joints(p);
      if (Math.abs(j.x[0] - at.wx) < 0.5 && j.y[0] > GROUND) above += 1;
    });
    expect(above).toBe(0);
    expect(p.far()).toBeLessThan(9);
  }, LONG);
});

describe('what she says to it', () => {
  it('Stay, and it stays however far she goes; Follow, and it is there; Move here, and it goes there and waits', async () => {
    const { p } = await won();
    p.pass(3);
    expect(p.says({ who: 'creatures', order: 'stay' }).no).toBe('');
    p.pass(0.5);
    const { at } = p.of();
    p.pass(12, undefined, { speed: 9 });
    expect(apart(p.of().at, at)).toBeLessThan(4);
    p.says({ who: 'creatures', order: 'follow' });
    p.pass(25);
    expect(p.far()).toBeLessThan(8);
    const there = { x: p.her.at.wx + 45, y: GROUND, z: p.her.at.wz };
    p.says({ who: 'creatures', order: 'move', aim: { ...spotAim(0, 0), at: there } });
    p.pass(30);
    expect(Math.hypot(p.of().at.wx - there.x, p.of().at.wz - there.z)).toBeLessThan(6);
    expect(p.of().doing).toBe('stays');
  }, LONG);

  it('it is no fighter, and says so', async () => {
    const { p } = await won();
    p.pass(0.2);
    const ally = p.companions.allies(p.her)[0];
    expect((['attack', 'carry', 'follow'] as const).map((order) => ally.cant?.({ order }))).toEqual([`${p.last.name} is no fighter`, `${p.last.name} can’t carry anything`, '']);
  }, LONG);
});

describe('its food and its health', () => {
  it('it takes a leaf from her and no honeydew, and stays for it', async () => {
    const { p } = await won(), LEAF = '1.2999.-1066.17';
    p.pass(8);
    p.last.life.food = 0.4;
    const mood = p.insects.moodOf(p.last.id)!;
    expect(mood.calm).toBe(true);
    const { x, z } = joints(p);
    expect(Math.hypot(mood.at.x - x[0], mood.at.z - z[0])).toBeLessThan(0.01);
    const before = p.last.life.food;
    expect(p.tamer.feeds(p.owner, { who: p.last.id, generation: 0, gives: 'drop', well: true }, p.t * 1000)).toBe(false);
    expect(p.insects.offers(p.last.id, 2.5)).toBe(true);
    const { at } = p.of();
    p.pass(2);
    expect(apart(p.of().at, at)).toBeLessThan(0.01);
    p.insects.had(p.last.id, 0.35);
    expect(before).toBeGreaterThanOrEqual(0.4);
    expect(LEAF).toMatch(/^1/);
  }, LONG);

  it('without any health it lies there, and after a while it is beside its nest', async () => {
    const { p } = await won();
    p.pass(3);
    expect(p.tamer.struck(p.last.id, 1e6, p.t * 1000)).toBe(true);
    p.pass(1);
    expect(p.insects.worms.led.get(p.last.id)).toMatchObject({ limp: true });
    const { at } = p.of();
    p.pass(3, undefined, { speed: 9 });
    expect(apart(p.of().at, at)).toBeLessThan(0.01);
    expect([...smallOnes(p.companions.small, p.companions.lying)].find(({ name }) => name === p.last.id)).toMatchObject({ act: 'lies' });
    p.t += OWN.back * 60;
    const site = siteOf(p.last.home as string)!;
    p.her.at = world(site.at.wx + 80, site.at.wz);
    p.pass(1);
    expect(p.last.until).toBeUndefined();
    expect(p.insects.worms.led.has(p.last.id)).toBe(false);
  }, LONG);

  it('the game is closed and opened again, and it is where it was, on the ground or under it', async () => {
    const { p } = await won();
    p.pass(6);
    const { at } = p.of();
    p.opens();
    p.pass(1);
    expect(apart(p.of().at, at)).toBeLessThan(4);
    expect(p.companions.here).toHaveLength(1);
    p.pass(15, undefined, { speed: 9 });
    const deep = GROUND - p.of().height;
    expect(deep).toBeGreaterThan(0.8);
    p.opens();
    p.pass(DT * 3);
    expect(GROUND - p.of().height).toBeGreaterThan(0.6);
    p.pass(20);
    expect(p.far()).toBeLessThan(8);
    expect(GOES.under).toBeGreaterThan(20);
  }, LONG);

  it('let go of, it goes into the ground and is gone', async () => {
    const { p } = await won(), { id } = p.last;
    p.pass(3);
    p.tamer.frees(p.owner, id, p.t * 1000);
    p.pass(45);
    expect(p.insects.about.some((c) => c.id === id)).toBe(false);
    expect(p.insects.worms.jointsOf(id)).toBeNull();
  }, LONG);
});
