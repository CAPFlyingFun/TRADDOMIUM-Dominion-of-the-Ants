/** Wild animals in a room: one phone thinks for each of them, all see it in the same place, anybody can bite it, and what comes of that the host says to all. */
import { beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { ANT_KINDS } from '../../src/game/ants/kinds';
import { START } from '../../src/game/world/start';
import { ACTS, BEASTS, readBeasts, writeBeasts, type Walked } from '../../src/game/net/beasts';
import { mostIn } from '../../src/game/harvest/carcass';
import { beside, gap, makeBodies, seatAt, Wilderness, type Field } from './roomBeastsRig';

/** Away from the nest. */
const FIELD = world(START.wx + 700, START.wz + 700);
beforeAll(makeBodies);

/** Two players side by side, and one animal so far from the first. */
async function two(species: Parameters<typeof seatAt>[0] = 'stag-beetle', off = 60, more: Parameters<typeof seatAt>[3] = {}): Promise<{ readonly w: Wilderness; readonly anna: Field; readonly ben: Field; readonly name: string }> {
  const w = new Wilderness(), seat = seatAt(species, beside(FIELD, off), 0, more), anna = w.field('p-anna01'), ben = w.field('p-ben001');
  w.lives.push(seat);
  await w.goes(600);
  w.puts(anna, FIELD);
  w.puts(ben, beside(FIELD, 0, 40));
  await w.goes(1500);
  return { w, anna, ben, name: seat.name };
}

describe('on the wire', () => {
  it('says all there is to say of one in forty bytes', () => {
    const base: Walked = { name: 'i:stag-beetle:1594.-572.3', x: 1_306_197_504, z: -468_311_552, height: 102_400, turn: 0x9abcdef0, speed: 2_400, act: 'charges', since: 0.4, weary: 1, after: null, holds: false, inWeb: false, free: false, under: false, limp: false, wants: false };
    const all: Walked[] = [base, { ...base, name: 'o:12', after: 'a3', holds: true }, { ...base, name: 'i:orb-weaver:-7.0.0', after: 'g:a12:4', inWeb: true, act: 'drags' }, { ...base, name: 'i:earthworm:0.0.120', after: 'c:n:0:7', under: true, limp: true, wants: true }, { ...base, after: 'o:9', free: true }];
    const bytes = writeBeasts(BEASTS, 12_345, all);
    expect(bytes.byteLength).toBe(5 + 40 * all.length);
    expect(readBeasts(bytes)).toEqual({ ms: 12_345, all });
    expect(new Set(ACTS).size).toBe(ACTS.length);
    expect(readBeasts(bytes.subarray(0, 50))).toBeNull();
  });
});

describe('who thinks for it', () => {
  it('is one phone, and the other sees it where that has it', async () => {
    const { w, anna, ben, name } = await two('wolf-spider');
    expect([anna, ben].filter((f) => f.thinksFor(name))).toHaveLength(1);
    let most = 0, went = 0;
    const was = anna.of(name)!.at;
    await w.goes(6000, () => {
      expect([anna, ben].filter((f) => f.thinksFor(name)).length).toBe(1);
      most = Math.max(most, gap(anna.of(name), ben.of(name)));
      went = Math.max(went, Math.hypot(anna.of(name)!.at.wx - was.wx, anna.of(name)!.at.wz - was.wz));
    });
    expect(anna.of(name)).not.toBeNull();
    // As far as it gets while word of it is on its way.
    expect(most).toBeLessThan(6);
  }, 60_000);

  it('goes over to the other when that one leaves, breaks off or goes away, and it goes on from where it was', async () => {
    for (const how of ['bye', 'breaks', 'walks off'] as const) {
      const { w, anna, ben, name } = await two('stag-beetle'), first = anna.thinksFor(name) ? anna : ben, second = first === anna ? ben : anna;
      const was = second.of(name)!.at;
      if (how === 'bye') first.phone.link.close();
      else if (how === 'breaks') first.phone.asleep = true;
      else w.puts(first, beside(FIELD, 3000));
      expect(await w.until(() => second.thinksFor(name), 9000), how).toBe(true);
      const now = second.of(name)!.at;
      expect(Math.hypot(now.wx - was.wx, now.wz - was.wz), how).toBeLessThan(40);
      await w.goes(1000);
      expect((w.host as unknown as { herd: { walkerOf(n: string): string | null } }).herd.walkerOf(name)).toBe(second.phone.link.me);
    }
  }, 120_000);
});

describe('when several bite it', () => {
  /** Both are at it and bite, in the same moment, until it is dead. How many bites of each that took. */
  async function bringsDown(w: Wilderness, both: readonly Field[], name: string, each: (n: number) => void = () => {}): Promise<number> {
    for (let n = 1; n < 400; n += 1) {
      w.heals();
      both.forEach((f, i) => {
        const m = f.of(name);
        if (m === null) return;
        // Wherever it has got to, they are right at it.
        w.puts(f, beside(m.at, i === 0 ? -0.4 : 0.4));
        f.bites(name);
      });
      await w.goes(650);
      each(n);
      if (!both[0].isUp(name)) return n;
    }
    throw new Error(`it is still alive: ${both.map((f) => `${f.leftOf(name)} ${f.of(name)?.act} ${f.phone.link.life.health} ${f.cants.length} ${f.cants.at(-1)}`).join(' | ')} ${JSON.stringify(w.lives[0].stats)}`);
  }

  it('all see how much is left, the host says when it is dead, and that only once', async () => {
    const { w, anna, ben, name } = await two('jumping-spider', 8), both = [anna, ben];
    await bringsDown(w, both, name, (n) => {
      if (n !== 3) return;
      expect(anna.leftOf(name)).toBeLessThan(1);
      expect(anna.leftOf(name)).toBeCloseTo(ben.leftOf(name), 2);
    });
    await w.goes(500);
    expect(ben.isUp(name)).toBe(false);
    for (const f of both) {
      const felled = f.happened.filter((h) => h.what === 'felled' && h.who === f.phone.link.me);
      expect(felled.length, f.phone.player).toBe(1);
      expect((felled[0] as { xp: number }).xp).toBeGreaterThan(0);
    }
    // There is as much to eat of it as there is of one, on both phones, and it comes to lie for both.
    expect(await w.until(() => both.every(({ left, laid }) => left.length + laid.length > 0), 9000)).toBe(true);
    for (const f of both) expect(f.phone.link.stock.left(name, f.phone.link.worldMs())).toBeCloseTo(mostIn(name, w.lives[0].size), 0);
  }, 120_000);

  it('share its meat: what is cut off by several at once is never more than there was', async () => {
    const { w, anna, ben, name } = await two('jumping-spider', 8), both = [anna, ben], cat = w.field('p-cat0001');
    await w.goes(600);
    await bringsDown(w, both, name);
    await w.until(() => both.every(({ left, laid }) => left.length + laid.length > 0), 9000);
    const all = [anna, ben, cat], had = anna.phone.link.stock.left(name, anna.phone.link.worldMs()), hold = new Array<number>(11).fill(0);
    let worth = 0, cuts = 0;
    const cutOff = new Set<string>();
    for (let i = 0; i < 60 && anna.phone.link.stock.has(name, anna.phone.link.worldMs()); i += 1) {
      for (const f of all) {
        w.puts(f, beside(anna.body.at, 0.3 * all.indexOf(f)));
        f.phone.link.ask({ ask: 'cut', from: name, along: 0.5, hold });
      }
      await w.goes(250);
      for (const f of all) {
        const { holding } = w.member(f);
        if (holding === null) continue;
        expect(cutOff.has(holding)).toBe(false);
        cutOff.add(holding);
        cuts += 1;
        worth += (f.phone.link.things.get(holding)?.piece?.worth ?? 0) / ANT_KINDS.worker.harvests;
        f.phone.link.drop([Math.round(f.body.at.wx * 512), Math.round(f.body.height * 512), Math.round(f.body.at.wz * 512), 0]);
      }
      await w.goes(250);
    }
    expect(cuts).toBeGreaterThan(1);
    expect(worth).toBeGreaterThan(had * 0.8);
    expect(worth).toBeLessThanOrEqual(had + 0.1);
  }, 120_000);

  it('believes nobody who is nowhere near it', async () => {
    const { w, anna, ben, name } = await two('stag-beetle', 60);
    await w.goes(500);
    ben.bites(name);
    await w.goes(500);
    expect(ben.cants).toEqual(['Nothing in reach']);
    expect(anna.leftOf(name)).toBe(1);
    // Nor whoever says that it is dead, or that somebody was struck by one she doesn't walk.
    const other = anna.thinksFor(name) ? ben : anna;
    other.phone.link.ask({ ask: 'fell', prey: name });
    other.phone.link.ask({ ask: 'struck', by: name, whom: other.phone.link.me, attack: 'clamp' });
    other.phone.link.ask({ ask: 'preyed', by: name, prey: name.replace('stag-beetle', 'housefly') });
    await w.goes(500);
    expect(anna.isUp(name)).toBe(true);
    expect(other.phone.link.life.health).toBeCloseTo(1, 2);
  }, 60_000);
});

describe('when it hunts', () => {
  it('it hurts whoever it catches, whichever phone thinks for it, and her own phone throws her', async () => {
    const { w, anna, ben, name } = await two('wolf-spider', 30, { eager: true }), walker = anna.thinksFor(name) ? anna : ben, other = walker === anna ? ben : anna;
    // She who walks it is on her way elsewhere, but not so far that it is handed on. The other one stands right before it.
    w.lives.length = 0;
    let least = 1;
    expect(await w.until(() => {
      const m = walker.of(name);
      if (m === null) return true;
      w.puts(walker, beside(m.at, -85));
      if (Math.hypot(other.body.at.wx - m.at.wx, other.body.at.wz - m.at.wz) > 12) w.puts(other, beside(m.at, 5));
      least = Math.min(least, other.phone.link.life.health);
      return other.happened.some((h) => h.what === 'struck' && h.who === other.phone.link.me);
    }, 40_000)).toBe(true);
    expect(walker.thinksFor(name)).toBe(true);
    expect(least).toBeLessThan(1);
    expect(walker.phone.link.life.health).toBe(1);
    await w.goes(300);
    expect(other.flown.length).toBeGreaterThan(0);
    expect(other.flown.every(({ who }) => who === other.phone.link.me)).toBe(true);
  }, 120_000);

  it('a blow counts only where she really is: she who has got away in time isn’t struck, whatever another phone still sees', async () => {
    const { w, anna, ben, name } = await two('wolf-spider', 30), walker = anna.thinksFor(name) ? anna : ben, other = walker === anna ? ben : anna;
    w.puts(other, beside(walker.of(name)!.at, 0, 9));
    await w.goes(400);
    w.heals();
    walker.phone.link.ask({ ask: 'struck', by: name, whom: other.phone.link.me, attack: 'bite' });
    await w.goes(200);
    expect(other.happened).toEqual([]);
    w.puts(other, beside(walker.of(name)!.at, 0, 2));
    walker.phone.link.ask({ ask: 'struck', by: name, whom: other.phone.link.me, attack: 'bite' });
    walker.phone.link.ask({ ask: 'struck', by: name, whom: other.phone.link.me, attack: 'bite' });
    await w.goes(200);
    // And never twice for the same bite.
    expect(other.happened.filter(({ what }) => what === 'struck')).toHaveLength(1);
  }, 60_000);
});
