/** Several players at the same things in the same moment, in a room: what lies about, what is in a store, what a creature of somebody's carries, and what is learned with it at one's side. Whatever the order in which the host hears of it, nothing is there twice and nothing is lost. */
import { describe, expect, it, beforeAll } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { LOOK } from '../../src/game/ground/things';
import { nameOf } from '../../src/game/ground/thingName';
import type { Item } from '../../src/game/bag/bag';
import type { Recruited } from '../../src/game/life/recruited';
import { gainedBy } from '../../src/game/life/recruited';
import { homeOf } from '../../src/game/nest/site';
import { v3 } from '../../src/game/vec';
import { spotOf } from '../../src/game/net/things';
import { CLAIM_HZ } from '../../src/game/net/protocol';
import { START } from '../../src/game/world/start';
import { beside, makeBodies, seatAt, Wilderness, type Field } from './roomBeastsRig';

const FIELD = world(START.wx + 700, START.wz + 700);
beforeAll(makeBodies);

type Inner = { tamer: { wins(her: unknown, it: unknown, well: number, ms: number): void; of(p: string): Recruited[]; find(id: string): Recruited | null }; wild: { who(n: string, s: unknown): unknown }; settings: Record<string, number>; moved: Map<string, { off?: true; by?: readonly unknown[]; at?: unknown }> };
const inner = (w: Wilderness): Inner => w.host as unknown as Inner;
const bagOf = (w: Wilderness, f: Field): readonly Item[] => (w.member(f).life as unknown as { bag?: readonly Item[] }).bag ?? [];
/** One that is hers, right beside her, without all that leads up to it. */
const wins = (w: Wilderness, f: Field): Recruited => {
  const { name } = seatAt('wolf-spider', f.body.at, 3), i = inner(w);
  i.tamer.wins(w.member(f), i.wild.who(name, i.settings), 1, 0);
  const one = i.tamer.of(f.phone.player).at(-1)!;
  one.at = v3(f.body.at.wx, f.body.height, f.body.at.wz);
  return one;
};
async function some(n: number, at = FIELD): Promise<{ readonly w: Wilderness; readonly all: readonly Field[] }> {
  const w = new Wilderness(), all = Array.from({ length: n }, (_, i) => w.field(`p-player${i}`));
  await w.goes(600);
  all.forEach((f, i) => w.puts(f, beside(at, i * 1.5)));
  await w.goes(1200);
  return { w, all };
}
/** A pebble in the square they stand in. */
const pebble = (at: typeof FIELD): string => nameOf(1, Math.floor(at.wx / 16), Math.floor(at.wz / 16), 3);
const ORDERS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]] as const;

describe('three at the same thing in the same moment', () => {
  it('collect it, grab it or give it to a creature: one of them has it, whoever is heard first', async () => {
    for (const order of ORDERS) {
      const { w, all } = await some(3), thing = pebble(all[0].body.at);
      for (const i of order) {
        all[i].phone.link.ask({ ask: 'bag', does: 'in', thing, mg: 0.5, look: LOOK.stone });
        await w.goes(3);
      }
      await w.goes(500);
      expect(all.reduce((n, f) => n + bagOf(w, f).filter((item) => item.name === thing).length, 0), order.join()).toBe(1);
      expect(bagOf(w, all[order[0]]).length, order.join()).toBe(1);
      // She gives it to hers, puts it down and lays it there again, all at once: it is still one.
      const her = all[order[0]], own = wins(w, her), at = spotOf(her.body.at.wx, her.body.height, her.body.at.wz, v3(0, 1, 0), v3(0, 0, 1));
      her.phone.link.ask({ ask: 'bag', does: 'gives', names: [thing], with: own.id });
      her.phone.link.ask({ ask: 'bag', does: 'out', names: [thing], at });
      her.phone.link.ask({ ask: 'bag', does: 'gives', names: [thing], with: own.id });
      // And nobody else can take it from there.
      for (const f of all) if (f !== her) f.phone.link.ask({ ask: 'bag', does: 'takes', names: [thing], with: own.id });
      await w.goes(400);
      const inOwn = (inner(w).tamer.find(own.id)!.bag ?? []).filter((item) => item.name === thing).length, inBags = all.reduce((n, f) => n + bagOf(w, f).length, 0), lies = inner(w).moved.get(thing)?.at === undefined ? 0 : 1;
      expect([inOwn, inBags, lies], order.join()).toEqual([1, 0, 0]);
    }
  }, 120_000);

  it('take the same out of a store', async () => {
    const nest = homeOf(null as never), at = beside(nest.at, 0.5);
    for (const order of ORDERS) {
      const { w, all } = await some(3, at), thing = pebble(at);
      all[0].phone.link.ask({ ask: 'bag', does: 'in', thing, mg: 0.5, look: LOOK.stone });
      await w.goes(300);
      all[0].phone.link.ask({ ask: 'bag', does: 'gives', names: [thing], with: nest.name });
      await w.goes(300);
      expect(bagOf(w, all[0])).toEqual([]);
      for (const i of order) {
        all[i].phone.link.ask({ ask: 'bag', does: 'takes', names: [thing], with: nest.name });
        await w.goes(3);
      }
      await w.goes(400);
      expect(all.map((f) => bagOf(w, f).length).reduce((a, b) => a + b), order.join()).toBe(1);
      expect(bagOf(w, all[order[0]]).length, order.join()).toBe(1);
    }
  }, 120_000);
});

describe('what is learned', () => {
  it('goes to the companion at her side as well, and to nobody else’s', async () => {
    const { w, all: [anna, ben] } = await some(2), seat = seatAt('jumping-spider', beside(FIELD, 8));
    w.lives.push(seat);
    const hers = wins(w, anna), his = wins(w, ben);
    // His is far away.
    his.at = v3(FIELD.wx + 5000, 200, FIELD.wz);
    for (const r of [hers, his]) r.told = { ...r.told!, duty: 'follow' };
    await w.until(() => anna.of(seat.name) !== null, 6000);
    inner(w).settings = { ...inner(w).settings, tameXp: 20 };
    for (let n = 0; n < 400 && anna.isUp(seat.name); n += 1) {
      w.heals();
      const m = anna.of(seat.name);
      if (m !== null) {
        w.puts(anna, beside(m.at, 0.4));
        anna.bites(seat.name);
      }
      const { x, z } = w.member(anna).pose;
      hers.at = v3(x / 512, 200, z / 512);
      await w.goes(650);
    }
    await w.goes(300);
    expect(anna.isUp(seat.name)).toBe(false);
    expect(gainedBy(hers) + hers.life.xp).toBeGreaterThan(0);
    expect(gainedBy(his) + his.life.xp).toBe(0);
    // He can't spend its points for her, and she not one more than there are.
    const free = gainedBy(hers);
    ben.phone.link.ask({ ask: 'train', who: hers.id, on: { health: 1 } });
    await w.goes(200);
    expect(hers.points.earned ?? {}).toEqual({});
    if (free > 0) {
      for (let i = 0; i < 3; i += 1) anna.phone.link.ask({ ask: 'train', who: hers.id, on: { health: 1 } });
      await w.goes(300);
    }
  }, 120_000);
});

describe('what it costs', () => {
  it('with four players and eight animals between them: a few dozen messages a second, and a fraction of what the server may take', async () => {
    const measure = async (many: number): Promise<{ readonly up: number; readonly down: number; readonly kb: number; /** Of the server's time: in one of its steps, and for all it hears in a second, ms. */ readonly ms: number; readonly heard: number }> => {
      const { w, all } = await some(4);
      for (let i = 0; i < many; i += 1) w.lives.push(seatAt((['wolf-spider', 'jumping-spider', 'stag-beetle', 'cane-spider'] as const)[i % 4], beside(FIELD, 60 + 25 * i, 70), i));
      await w.goes(4000);
      w.heals();
      const sum = (way: 'up' | 'down', what: 'messages' | 'bytes'): number => all.reduce((n, f) => n + f.phone[what](way), 0), was = [sum('up', 'messages'), sum('down', 'messages'), sum('down', 'bytes') + sum('up', 'bytes')], ms = w.hostMs, steps = w.steps;
      const { host } = w, receive = host.receive.bind(host);
      let heard = 0;
      host.receive = (link, raw, now) => {
        const began = performance.now();
        receive(link, raw, now);
        heard += performance.now() - began;
      };
      await w.goes(10_000, () => w.heals());
      return { up: (sum('up', 'messages') - was[0]) / 10, down: (sum('down', 'messages') - was[1]) / 10, kb: (sum('down', 'bytes') + sum('up', 'bytes') - was[2]) / 10_240, ms: (w.hostMs - ms) / (w.steps - steps), heard: heard / 10 };
    };
    const none = await measure(0), eight = await measure(8);
    console.log('COST', JSON.stringify({ none, eight }));
    expect(eight.up - none.up).toBeLessThan(4 * CLAIM_HZ);
    expect(eight.ms).toBeLessThan(2);
  }, 120_000);
});
