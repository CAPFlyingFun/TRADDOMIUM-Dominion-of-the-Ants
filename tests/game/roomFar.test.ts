/** Two places at once, over real wires and through the real host: a player goes about as an animal, and her own ant is far behind (Joshua, 2026-12-31). The host goes by both: what is told, who walks whom, and what may be done. And nobody looks anywhere by only saying that the animal is there. */
import { beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { STILL, type AntIntent } from '../../src/game/ants/body';
import { RIDE } from '../../src/game/control/ride';
import { Reins } from '../../src/game/control/Reins';
import type { Recruited } from '../../src/game/life/recruited';
import { v3, type Vec3 } from '../../src/game/vec';
import { START } from '../../src/game/world/start';
import { live } from './insectRig';
import { groundHeight } from './netRig';
import { beside, gap, makeBodies, seatAt, Wilderness, type Field } from './roomBeastsRig';
import { DEFAULT_SETTINGS } from '../../src/game/settings';

const FIELD = world(START.wx + 700, START.wz + 700), LONG = 240_000;
beforeAll(makeBodies, 120_000);

type Inner = { tamer: { wins(her: unknown, it: unknown, well: number, ms: number): void; of(p: string): Recruited[]; tell(p: string, all: readonly Recruited[], ms: number): void; find(id: string): Recruited | null }; wild: { who(n: string, s: unknown): unknown }; settings: Record<string, number>; reins: { of(id: string): { on: string; spot: Vec3 } | null }; herd: { walkerOf(n: string): string | null; placeOf(n: string): Vec3 | null }; toMember(m: unknown, x: number, z: number): number };
const inner = (w: Wilderness): Inner => w.host as unknown as Inner;
const push = (turn: number, pace = 5): AntIntent => ({ ...STILL, look: v3(Math.sin(turn), 0, Math.cos(turn)), right: v3(-Math.cos(turn), 0, Math.sin(turn)), moveY: 1, pace });
const from = (a: { wx: number; wz: number }, b: { wx: number; wz: number }): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);

/** Anna goes about as a wolf spider of hers at FIELD, and Ben stands beside it. Her own ant is so far off. */
async function apart(far: number): Promise<{ readonly w: Wilderness; readonly anna: Field; readonly ben: Field; readonly id: string }> {
  const w = new Wilderness(), all = [w.field('p-player0'), w.field('p-player1')] as const, settings = { ...DEFAULT_SETTINGS, wildAphids: 0, wildFlies: 0, wildWorms: 0 }, [anna, ben] = all;
  await w.goes(600);
  const insects = await live({ settings: () => settings });
  for (const [i, f] of all.entries()) {
    w.puts(f, beside(FIELD, i * 20));
    f.keeps(insects);
  }
  await w.goes(1500);
  const { name } = seatAt('wolf-spider', FIELD, 3), i = inner(w);
  i.tamer.wins(w.member(anna), i.wild.who(name, i.settings), 1, 0);
  const own = i.tamer.of('p-player0').at(-1)!;
  own.at = v3(FIELD.wx - 3, groundHeight(beside(FIELD, -3)), FIELD.wz);
  i.tamer.tell('p-player0', [own], 0);
  await w.goes(2500);
  anna.saddle!.asks(own.id, 'steer');
  await w.goes(600);
  expect(anna.saddle!.how).toBe('steer');
  w.puts(anna, beside(FIELD, -far));
  await w.goes(100);
  // A step, for the others to hear of it.
  anna.body.at = beside(FIELD, -far, 0.1);
  await w.goes(900);
  return { w, anna, ben, id: own.id };
}

describe.each([1_500, 6_000])('with her own ant %d cm behind', (far) => {
  it('it goes where she steers it, and the other sees it where she has it. Her ant is seen where that is', async () => {
    const { w, anna, ben, id } = await apart(far), { refused } = w.host.stats, animal = anna.saddle!.mount!, begun = animal.body.at;
    anna.wish = push(1);
    let missing = 0, late = 0;
    await w.goes(5000, () => {
      const there = ben.of(id);
      if (there === null) missing += 1;
      else late = Math.max(late, from(there.at, animal.body.at));
    });
    anna.wish = STILL;
    await w.goes(1500);
    expect(from(begun, animal.body.at)).toBeGreaterThan(50);
    expect([missing, late < 15, gap(ben.of(id), anna.of(id)) < 0.5]).toEqual([0, true, true]);
    expect([anna.saddle!.how, inner(w).reins.of(anna.phone.link.me)?.on, w.host.stats.refused, anna.words]).toEqual(['steer', id, refused, []]);
    const ant = ben.phone.link.others().find((o) => o.id === anna.phone.link.me)!;
    expect(from(ant.pose.at, beside(FIELD, -far))).toBeLessThan(0.2);
  }, LONG);

  it('wild animals are awake round both, and the same ones for everybody near. She can be bitten in the one place while she looks at the other', async () => {
    const { w, anna, ben } = await apart(far), here = seatAt('stag-beetle', beside(FIELD, 24), 1), there = seatAt('stag-beetle', beside(FIELD, -far + 40), 2);
    w.lives.push(here, there);
    await w.until(() => anna.of(here.name) !== null && ben.of(here.name) !== null && anna.of(there.name) !== null, 8000);
    await w.goes(1500);
    expect([anna.of(here.name) !== null, ben.of(here.name) !== null, anna.of(there.name) !== null]).toEqual([true, true, true]);
    expect(gap(anna.of(here.name), ben.of(here.name))).toBeLessThan(2);
    // One of the two walks the one that is near both. The one beside her ant is hers alone to walk.
    expect([anna.thinksFor(here.name), ben.thinksFor(here.name)].filter(Boolean)).toHaveLength(1);
    expect([anna.thinksFor(there.name), inner(w).herd.walkerOf(there.name)]).toEqual([true, anna.phone.link.me]);
    // What Ben bites off the one she hears of.
    ben.bites(here.name);
    await w.goes(800);
    expect(anna.leftOf(here.name)).toBeLessThan(1);
    expect(anna.leftOf(here.name)).toBeCloseTo(ben.leftOf(here.name), 5);
  }, LONG);
});

it('half a kilometre from her own ant she still hears what happens where the player is', async () => {
  const { w, anna, ben } = await apart(50_000), here = seatAt('stag-beetle', beside(FIELD, 24), 1);
  w.lives.push(here);
  await w.until(() => ben.of(here.name) !== null, 8000);
  await w.goes(1000);
  ben.bites(here.name);
  await w.goes(800);
  expect(ben.leftOf(here.name)).toBeLessThan(1);
  expect(anna.leftOf(here.name)).toBeCloseTo(ben.leftOf(here.name), 5);
}, LONG);

it('back in her ant she is there, and the animal stays where it was left, for both', async () => {
  const { w, anna, ben, id } = await apart(1_500);
  const at = anna.saddle!.mount!.body.at;
  anna.saddle!.ends();
  await w.goes(1500);
  expect([anna.saddle!.mount, inner(w).reins.of(anna.phone.link.me)]).toEqual([null, null]);
  expect(from(anna.body.at, beside(FIELD, -1_500))).toBeLessThan(0.2);
  // Nobody walks it now. It was told to come along, and is set down behind her, as one is that has been left behind.
  expect(inner(w).tamer.find(id)).not.toBeNull();
  expect(at.wx).toBeGreaterThan(FIELD.wx - 200);
  expect(ben.phone.link.beasts.rideOf(anna.phone.link.me)).toBeNull();
}, LONG);

describe('nobody looks anywhere by only saying so', () => {
  it('the host’s own place for it comes after what is said no faster than such an animal goes', () => {
    const reins = new Reins(), rein = reins.begins({ id: 'a1', player: 'p1' } as never, 'o:1', 'steer', true, v3(0, 0, 0), 0);
    reins.moves(rein, v3(50_000, 0, 0), RIDE.host.fastest, 100);
    expect(rein.spot.x).toBeCloseTo(9, 5);
    reins.moves(rein, v3(50_000, 0, 0), RIDE.host.fastest, 1100);
    expect(rein.spot.x).toBeCloseTo(99, 5);
    // What it can do it is believed: up as well as along.
    reins.moves(rein, v3(100, 60, 0), RIDE.host.fastest, 2100);
    expect(rein.spot).toEqual(v3(100, 60, 0));
    expect(reins.spotOf('a2')).toBeNull();
  });

  it('a phone that says it is half a kilometre away is told nothing from there, and walks nobody there', async () => {
    const { w, anna, id } = await apart(1_500), i = inner(w), lie = beside(FIELD, 0, 50_000), { spot } = i.reins.of(anna.phone.link.me)!;
    const mine = anna.beasts.mine.bind(anna.beasts);
    Object.assign(anna.beasts, { *mine() { for (const m of mine()) yield m.name === id ? { ...m, at: lie, height: groundHeight(lie) } : m; } });
    await w.goes(3000);
    const now = i.reins.of(anna.phone.link.me);
    if (now !== null) expect(Math.hypot(now.spot.x - spot.x, now.spot.z - spot.z)).toBeLessThan(3.5 * RIDE.host.fastest);
    expect(i.toMember(w.member(anna), lie.wx, lie.wz)).toBeGreaterThan(49_000);
    const at = i.herd.placeOf(id);
    expect(at === null || Math.hypot(at.x - lie.wx, at.z - lie.wz) > 40_000).toBe(true);
  }, LONG);
});
