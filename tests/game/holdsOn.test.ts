/**
 * Holding on without a button (Joshua, 2027-01-01), with two players, the real host, real wild animals and the game's own fight on both phones: she climbs one, is shaken, dangles by her jaws, climbs back and hops, and the other one sees all of it. Her jaws don't always catch hold, so what is
 * looked for is waited for over several shakes.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { STILL } from '../../src/game/ants/body';
import { hopHeightOf } from '../../src/game/ants/kinds';
import { v3, type Vec3 } from '../../src/game/vec';
import { cockpit } from '../../src/game/controls/cockpit';
import type { Holds } from '../../src/game/fight/Holds';
import { SURFACES } from '../../src/game/fight/skins';
import { SPECIES_IDS } from '../../src/game/ants/species';
import { stingsOf } from '../../src/game/knock/stings';
import { KINDS } from '../../src/game/hunters/kinds';
import { limbsOf, perchAt, type Perch } from '../../src/game/hunters/perches';
import { START } from '../../src/game/world/start';
import { Cliff, pushed, quiet, type Climber } from './climbersRig';
import { groundHeight } from './netRig';
import { beside, makeBodies, seatAt } from './roomBeastsRig';

const FIELD = world(START.wx + 700, START.wz + 700), KEY = 'stag-beetle' as const, { eggs } = KINDS[KEY], back = eggs[eggs.length - 1];
const BACK: Perch = perchAt(eggs.length - 1, 0, back.at[1] + back.r[1], back.at[2]), THIGH: Perch = perchAt(eggs.length + 1, 0, limbsOf(KEY)[0][1].r[0], limbsOf(KEY)[0][1].long * 0.5);
beforeAll(makeBodies);
afterEach(quiet);

interface Two { readonly w: Cliff; readonly name: string; readonly she: Climber; readonly other: Climber }
/** `isHers`: whose phone thinks for the animal, hers or the other one's. */
async function two(isHers = true, species: Parameters<typeof seatAt>[0] = KEY): Promise<Two> {
  const w = new Cliff(), seat = seatAt(species, beside(FIELD, 8)), anna = w.climber('p-anna01'), ben = w.climber('p-ben001');
  w.lives.push(seat);
  await w.goes(600);
  w.puts(anna, FIELD);
  w.puts(ben, beside(FIELD, 0, 30));
  await w.goes(1500);
  const she = anna.thinksFor(seat.name) === isHers ? anna : ben;
  return { w, name: seat.name, she, other: she === anna ? ben : anna };
}
const puts = ({ w, she, name }: Two, perch = BACK): void => w.onto(she, name, perch);
/** She is put on it again whenever she has come off, until this is so. */
async function until(t: Two, isSo: () => boolean, perch = THIGH, ms = 60_000): Promise<boolean> {
  return t.w.until(() => {
    t.w.heals();
    if (isSo()) return true;
    if (t.she.fight.attached.is === 'off' && t.she.body.mode === 'surface' && t.she.of(t.name) !== null) puts(t, perch);
    return false;
  }, ms);
}
const toward = ({ she, name }: Two): ReturnType<typeof pushed> => {
  const m = she.of(name)!;
  return pushed(m.at.wx - she.body.at.wx, m.at.wz - she.body.at.wz);
};
const host = ({ w, she }: Two): string | null => (w.host as unknown as { referee: { heldBy: (who: string) => { on: string } | null } }).referee.heldBy(she.phone.link.me)?.on ?? null;

describe.each([['her own phone', true], ['the other one’s phone', false]] as const)('on a wild beetle that %s thinks for', (_, isHers) => {
  it('she stands without a button, is shaken, dangles, climbs back with the stick and hops, and both see it alike', async () => {
    const t = await two(isHers), { w, she, other, name } = t, seen = new Set<string>();
    puts(t);
    await w.goes(700);
    expect([she.fight.attached, she.seenBy(other)]).toEqual([{ is: 'feet', on: name }, 'feet']);
    // Nothing of it is a press of a button, and the host has nothing to say against her going along on it.
    expect(cockpit.abilities.now('grip').shown).toBe(false);

    expect(await until(t, () => she.fight.attached.is === 'jaws')).toBe(true);
    expect(she.told.at(-1)).toMatch(/jaws caught hold/);
    await w.goes(250, () => seen.add(she.seenBy(other)));
    expect([she.fight.attached.is, she.seenBy(other), host(t)]).toEqual(['jaws', 'jaws', name]);
    expect(other.phone.link.beasts.holdOf(she.phone.link.me)).toBe(name);
    // She hangs there, and not in the ground.
    const { body } = she;
    expect(body.height).toBeGreaterThan(groundHeight(body.at));
    expect(body.stamina).toBeLessThan(1);

    she.thumb = toward(t);
    expect(await w.until(() => { she.thumb = toward(t); return she.fight.attached.is !== 'jaws'; }, 3000)).toBe(true);
    // A shake may have been quicker than she was. Then it is tried once more.
    for (let i = 0; i < 12 && she.fight.attached.is !== 'feet'; i += 1) {
      await until(t, () => she.fight.attached.is === 'jaws');
      await w.until(() => { she.thumb = toward(t); return she.fight.attached.is !== 'jaws'; }, 3000);
    }
    expect(she.fight.attached.is).toBe('feet');
    she.thumb = STILL;
    await w.goes(300);
    expect([she.seenBy(other), host(t)]).toEqual(['feet', null]);

    // From the top of its back, for from the side of a leg she only lets go.
    puts(t);
    await w.goes(100);
    she.hops = true;
    await w.goes(50);
    expect([she.fight.attached.is, she.body.mode]).toEqual(['off', 'air']);
    await w.goes(250);
    expect(she.seenBy(other)).toBe('off');
    expect(she.cants).toEqual([]);
    expect(she.phone.corrections).toBe(0);
  }, 120_000);
});

describe('off an animal that goes', () => {
  it('she hops as she always does, and on as fast as that went', async () => {
    const t = await two(), { w, she } = t, { link } = she.phone, { holds } = she.fight as unknown as { holds: Holds };
    puts(t);
    await w.goes(200);
    // As if it ran under her.
    const ran = v3(14, 0, -9);
    (holds as unknown as { going: Map<string, Vec3> }).going.set(link.me, ran);
    const from = { ...she.body.at }, { height } = she.body;
    let high = 0, t0 = 0;
    she.hops = true;
    await w.goes(1000 / 60);
    const first = { ...she.body.at };
    while (she.body.mode === 'air' && t0 < 0.15) { await w.goes(1000 / 60); t0 += 1 / 60; high = Math.max(high, she.body.height - height); }
    const x = she.body.at.wx - first.wx, z = she.body.at.wz - first.wz;
    expect(high).toBeGreaterThan(0.4 * hopHeightOf(she.body, link.settings.now));
    expect([Math.sign(x), Math.sign(z)]).toEqual([1, -1]);
    expect(Math.hypot(x, z) / t0).toBeGreaterThan(0.8 * Math.hypot(ran.x, ran.z));
    expect(Math.hypot(first.wx - from.wx, first.wz - from.wz)).toBeLessThan(0.6);
  }, 60_000);
});

describe('off one that runs as fast as any', () => {
  it('the host lets her go on as fast as that, whichever way, and however it throws itself up just then', async () => {
    for (const [x, y, z] of [[85, 0, 0], [-60, 60, 50], [0, -40, -85], [20, 110, 0]] as const) for (const isOff of ['hop', 'fall'] as const) {
      const t = await two(), { w, she } = t, { link } = she.phone, { holds } = she.fight as unknown as { holds: Holds };
      if (isOff === 'fall') expect(await until(t, () => she.fight.attached.is === 'jaws')).toBe(true);
      else {
        puts(t);
        await w.goes(300);
      }
      const from = { ...she.body.at }, { going } = holds as unknown as { going: Map<string, Vec3> }, { went } = holds as unknown as { went: (...all: unknown[]) => void };
      const v = going.get(link.me) ?? v3();
      going.set(link.me, v);
      // It has gone like that for a while.
      for (let i = 0; i < 120; i += 1) went.call(holds, link.me, v3(), v3(x / 60, y / 60, z / 60), 1 / 60);
      she.hops = true;
      await w.goes(1500);
      expect(she.phone.corrections, `${isOff} ${x} ${y} ${z}`).toBe(0);
      expect(Math.hypot(she.body.at.wx - from.wx, she.body.at.wz - from.wz)).toBeGreaterThan(0.5);
    }
  }, 120_000);
});

describe('what shakes her off', () => {
  it('sometimes her jaws miss, and then she is thrown, for both of them', async () => {
    const t = await two(), { she, other } = t;
    expect(await until(t, () => she.told.includes('It shook you off!'), BACK)).toBe(true);
    expect(she.body.mode).toBe('air');
    await t.w.goes(200);
    expect(she.seenBy(other)).toBe('off');
    expect(host(t)).toBeNull();
  }, 60_000);

  it('with something in her jaws there is no holding on by them: she keeps that, and is told why', async () => {
    const t = await two(), { she } = t;
    she.full = true;
    expect(await until(t, () => she.told.some((w) => w.startsWith('It shook')), THIGH)).toBe(true);
    expect(she.told).toEqual(['It shook you off. Your jaws were full']);
    await until(t, () => false, THIGH, 12_000);
    expect(new Set(she.told)).toEqual(new Set(['It shook you off. Your jaws were full']));
  }, 60_000);

  it('dangling, a hop is no leap: her jaws open, and she falls', async () => {
    const t = await two(), { she, w } = t;
    expect(await until(t, () => she.fight.attached.is === 'jaws')).toBe(true);
    await w.goes(100);
    const { height } = she.body;
    let most = -Infinity;
    she.hops = true;
    await w.goes(300, () => { most = Math.max(most, she.body.height); });
    // She may be swung up a little by what she hung on, and has no hop of her own.
    expect(most - height).toBeLessThan(0.3);
    expect(she.fight.attached.is === 'jaws').toBe(false);
    expect([host(t), cockpit.abilities.is('grip', 'active')]).toEqual([null, false]);
  }, 60_000);
});

describe('a sting', () => {
  it('shuts her jaws on it while her feet are set, and leaves her standing as she was', async () => {
    const t = await two(), { w, she, other } = t, { abilities } = cockpit;
    puts(t);
    await w.goes(300);
    const before = abilities.now('bite').landed, seen: string[] = [], curls: number[] = [];
    abilities.step(1 / 60, { ...she.body, stamina: 1 });
    abilities.press('sting');
    await w.goes(50);
    abilities.letGo('sting');
    expect(she.fight.attached.is).toBe('both');
    await w.goes(700, () => { seen.push(she.seenBy(other)); curls.push(she.fight.stings); });
    expect(seen).toContain('both');
    expect(Math.max(...curls)).toBeGreaterThan(0.9);
    await w.goes(400);
    expect([she.fight.attached.is, she.fight.stings, abilities.now('sting').landed]).toEqual(['feet', 0, 1]);
    // Her jaws have bitten nobody.
    expect(abilities.now('bite').landed).toBe(before);
  }, 60_000);

  it('leaves her dangling when she dangled', async () => {
    const t = await two(), { w, she } = t, { abilities } = cockpit;
    expect(await until(t, () => she.fight.attached.is === 'jaws')).toBe(true);
    abilities.step(1 / 60, { ...she.body, stamina: 1 });
    abilities.press('sting');
    await w.goes(100);
    abilities.letGo('sting');
    expect([she.fight.attached.is, host(t)]).toEqual(['jaws', t.name]);
    await w.goes(300);
    expect(she.fight.attached.is).toBe('jaws');
  }, 60_000);
});

describe('on a spider', () => {
  it('her feet hold in the hair through one shake, and lose it by the next ones', async () => {
    const t = await two(true, 'wolf-spider'), { w, she } = t, { eggs: wolf } = KINDS['wolf-spider'], end = wolf[wolf.length - 1], top = perchAt(wolf.length - 1, 0, end.at[1] + end.r[1], end.at[2]);
    let shakes = 0, was = false, held = 0;
    await until(t, () => {
      const is = she.of(t.name)?.act === 'shakes';
      if (was && !is) {
        shakes += 1;
        if (she.fight.attached.is === 'feet') held += 1;
      }
      was = is;
      return shakes >= 6;
    }, top, 40_000);
    expect(shakes).toBeGreaterThanOrEqual(3);
    expect(held).toBeGreaterThan(0);
    expect(held).toBeLessThan(shakes);
    expect(SURFACES.skins.hairy.feet).toBeGreaterThan(SURFACES.skins.smooth.feet);
    await w.goes(50);
  }, 90_000);
});

describe('each of the eight stings', () => {
  const KINDS_OF = SPECIES_IDS.flatMap((species) => stingsOf(species).map((id) => [species, id] as const));
  /** What one sting of a grown Worker does to a wolf spider, by the host's book: the torpor its venom comes to in all, points, over how many seconds, what it costs in health, and what it takes of her breath. As v3.0.119 had it. */
  const WAS: Readonly<Record<string, readonly [torpor: number, seconds: number, hurts: number, breath: number]>> = {
    'solenopsis-invicta sting': [173.25, 6, 1.26, 0.04], 'solenopsis-invicta calmSting': [199.5, 6, 0.63, 0.05], 'solenopsis-xyloni sting': [184.5, 6, 1.24, 0.04], 'solenopsis-xyloni fatigueSting': [112.75, 6, 0.62, 0.05],
    'solenopsis-geminata sting': [205, 6, 0.6, 0.04], 'solenopsis-geminata markSting': [60, 6, 0.6, 0.03], 'solenopsis-richteri sting': [161.5, 6, 2.28, 0.04], 'solenopsis-richteri festerSting': [85.5, 6, 1.14, 0.06],
  };
  it.each(KINDS_OF)('%s, %s: does just what it did up to v3.0.119, from the ground and standing on it', async (speciesId, id) => {
    const seen: number[][] = [];
    for (const from of ['the ground', 'its back'] as const) {
      const w = new Cliff(), seat = seatAt('wolf-spider', beside(FIELD, 8)), she = w.climber('p-anna01', { speciesId }), { abilities } = cockpit;
      w.lives.push(seat);
      await w.goes(600);
      w.puts(she, FIELD);
      await w.goes(600);
      const { host: h } = w as unknown as { host: { knocks: { drowsy: { written: (name: string) => { at: number; doses: { until: number }[]; parts?: { torpor: number }[] } | null } } } }, { eggs: wolf } = KINDS['wolf-spider'], end = wolf[wolf.length - 1];
      const near = (): void => {
        if (from === 'its back') return w.onto(she, seat.name, perchAt(wolf.length - 1, 0, end.at[1] + end.r[1], end.at[2]));
        const m = she.of(seat.name)!, { body } = she, far = 1.6 * m.size;
        w.puts(she, world(m.at.wx - m.forward.x * far, m.at.wz - m.forward.z * far));
        Object.assign(body.forward, { x: m.forward.x, y: 0, z: m.forward.z });
      };
      near();
      await w.goes(50);
      if (from === 'its back') expect(she.fight.attached.is).toBe('feet');
      const before = { bites: abilities.now('bite').landed, left: she.leftOf(seat.name), breath: she.body.stamina };
      abilities.step(10, { ...she.body, stamina: 1 });
      abilities.press(id);
      await w.goes(20);
      abilities.letGo(id);
      await w.goes(80);
      const d = h.knocks.drowsy.written(seat.name), prey = she.beasts.prey(seat.name)!;
      expect([abilities.now('bite').landed - before.bites, she.cants]).toEqual([0, []]);
      seen.push([d?.parts?.[0].torpor, (d!.doses[0].until - d!.at) / 1000, prey.most - prey.health, before.breath - she.body.stamina].map((n) => Number(n!.toFixed(2))));
      quiet();
      for (const s of stingsOf(speciesId)) abilities.still(s);
    }
    expect(seen).toEqual([WAS[`${speciesId} ${id}`], WAS[`${speciesId} ${id}`]]);
  }, 30_000);
});
