/** Her own ant in the jaws of her animal in a room, over real wires and through the real host: everybody sees her there, nobody takes up somebody else's ant, and whatever goes wrong she is on the ground afterwards and in nobody's jaws. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { STILL, type AntIntent } from '../../src/game/ants/body';
import { bodyLength, type AntKindId } from '../../src/game/ants/kinds';
import { capacityOf, HOLD } from '../../src/game/control/hold';
import type { Rides } from '../../src/game/control/ride';
import { newSeat } from '../../src/game/fight/quarry';
import type { HunterKey } from '../../src/game/hunters/contract';
import type { Insects } from '../../src/game/insects/Insects';
import type { Recruited } from '../../src/game/life/recruited';
import { START } from '../../src/game/world/start';
import { v3 } from '../../src/game/vec';
import { clearInsects, live } from './insectRig';
import { groundHeight } from './netRig';
import { beside, makeBodies, seatAt, Wilderness, type Field } from './roomBeastsRig';
import { DEFAULT_SETTINGS } from '../../src/game/settings';

const FIELD = world(START.wx + 700, START.wz + 700), LONG = 240_000;
beforeAll(makeBodies, 120_000);
afterEach(clearInsects);

type Inner = {
  tamer: { wins(her: unknown, it: unknown, well: number, ms: number): void; of(p: string): Recruited[]; tell(p: string, all: readonly Recruited[], ms: number): void; find(id: string): Recruited | null; struck(id: string, points: number, ms: number): unknown };
  wild: { who(n: string, s: unknown): unknown }; settings: typeof DEFAULT_SETTINGS; reins: { of(id: string): (Rides & { jaws: string | null }) | null; list(): readonly unknown[] }; stats: { refused: number }; bags: { options: { room(one: Recruited): number } };
};
const inner = (w: Wilderness): Inner => w.host as unknown as Inner;
const push = (turn: number, pace = 5): AntIntent => ({ ...STILL, look: v3(Math.sin(turn), 0, Math.cos(turn)), right: v3(-Math.cos(turn), 0, Math.sin(turn)), moveY: 1, pace });
const from = (a: { wx: number; wz: number }, b: { wx: number; wz: number }): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);
const jawsOf = (w: Wilderness, f: Field): string | null => inner(w).reins.of(f.phone.link.me)?.jaws ?? null;
const poseIn = (w: Wilderness, f: Field): { wx: number; wz: number; height: number } => {
  const { x, z, height } = w.member(f).pose;
  return { wx: x / 512, wz: z / 512, height: height / 512 };
};

/** Some players, and the first one goes about as an animal of hers that stands right beside her. */
async function some(n = 2, species: HunterKey = 'wolf-spider', kind: AntKindId = 'worker'): Promise<{ readonly w: Wilderness; readonly all: readonly Field[]; readonly id: string }> {
  const w = new Wilderness(), all = Array.from({ length: n }, (_, i) => w.field(`p-player${i}`, { kind })), settings = { ...DEFAULT_SETTINGS, wildAphids: 0, wildFlies: 0, wildWorms: 0 };
  await w.goes(600);
  const insects: Insects = await live({ settings: () => settings });
  all.forEach((f, i) => {
    w.puts(f, beside(FIELD, i * 2.5));
    f.keeps(insects);
  });
  await w.goes(1500);
  const { name } = seatAt(species, FIELD, 3), i = inner(w);
  i.tamer.wins(w.member(all[0]), i.wild.who(name, i.settings), 1, 0);
  const own = i.tamer.of('p-player0').at(-1)!;
  own.at = v3(FIELD.wx - 3, groundHeight(beside(FIELD, -3)), FIELD.wz);
  i.tamer.tell('p-player0', [own], 0);
  await w.goes(2500);
  all[0].saddle!.asks(own.id, 'steer');
  await w.goes(600);
  await faces(w, all[0]);
  return { w, all, id: own.id };
}
/** It walks up to her until she is right before it. */
async function faces(w: Wilderness, f: Field): Promise<void> {
  for (let i = 0; i < 200 && f.saddle!.hold !== 'near'; i += 1) {
    const { animal } = f.saddle!.mount!, dx = f.body.at.wx - animal.at.wx, dz = f.body.at.wz - animal.at.wz;
    f.wish = push(Math.atan2(dx, dz), Math.hypot(dx, dz) > animal.length ? 2 : 1);
    await w.goes(50);
  }
  f.wish = STILL;
  await w.goes(300);
  expect(f.saddle!.hold).toBe('near');
}
async function takes(w: Wilderness, f: Field): Promise<void> {
  f.saddle!.takes();
  // Nobody walks her there in these tests: she is fetched when the time for that is up.
  await w.goes(HOLD.waits * 1000 + 800);
  expect([f.saddle!.holds, jawsOf(w, f)], f.words.join()).toEqual([true, f.phone.link.me]);
}

describe('two phones', () => {
  it.each(['wolf-spider', 'stag-beetle'] as const)('%s: takes her up, walks off with her and puts her down, and the other sees her in its jaws all the while', async (species) => {
    const { w, all: [anna, ben], id } = await some(2, species), { link: { me } } = anna.phone, seat = newSeat();
    await takes(w, anna);
    await w.goes(300);
    expect(ben.phone.link.beasts.rideOf(me)).toEqual({ on: id, how: 'steer', jaws: me });
    const { refused } = inner(w).stats, { animal } = anna.saddle!.mount!, at = animal.at;
    let most = 0, apart = 0, mine = 0;
    anna.wish = push(1);
    await w.goes(5000, () => {
      most = Math.max(most, from(poseIn(w, anna), anna.body.at));
      const her = ben.phone.link.others().find((o) => o.id === me)!;
      expect(ben.beasts.quarry.jawsOf(id, bodyLength(her, inner(w).settings), seat)).toBe(true);
      // He draws her in its jaws. What he would have her at without that is not far off it.
      apart = Math.max(apart, Math.hypot(seat.at.x - her.pose.at.wx, seat.at.z - her.pose.at.wz));
      anna.beasts.quarry.jawsOf(id, bodyLength(anna.body, inner(w).settings), seat);
      mine = Math.max(mine, Math.hypot(seat.at.x - anna.body.at.wx, seat.at.z - anna.body.at.wz));
    });
    expect(from(at, animal.at)).toBeGreaterThan(species === 'stag-beetle' ? 20 : 50);
    // The host never thinks she has gone too fast.
    expect(inner(w).stats.refused).toBe(refused);
    expect(most).toBeLessThan(6);
    expect(apart).toBeLessThan(12);
    expect(mine).toBeLessThan(animal.fastest * 0.05 + 0.05);
    anna.wish = STILL;
    await w.goes(1000);
    anna.saddle!.takes();
    await w.goes(900);
    expect([anna.saddle!.holds, jawsOf(w, anna), ben.phone.link.beasts.rideOf(me)]).toEqual([false, null, { on: id, how: 'steer' }]);
    expect(anna.body.height).toBeCloseTo(groundHeight(anna.body.at), 0);
    const his = ben.phone.link.others().find((o) => o.id === me)!;
    expect(from(his.pose.at, anna.body.at)).toBeLessThan(0.3);
    expect(inner(w).stats.refused).toBe(refused);
    // And back in her: everybody has the two where they were.
    const stood = animal.at, hers = anna.body.at;
    anna.saddle!.ends();
    await w.goes(700);
    expect([inner(w).reins.list().length, from(anna.body.at, hers) < 0.2, from(poseIn(w, anna), hers) < 0.2]).toEqual([0, true, true]);
    expect(from(ben.of(id)!.at, stood)).toBeLessThan(3);
  }, LONG);

  it('nobody has somebody else’s ant taken up, nor has an animal do it that somebody else goes about as', async () => {
    const { w, all: [anna, ben], id } = await some(), ask = (f: Field, who: string | null): void => f.phone.link.ask({ ask: 'holds', on: id, who });
    ask(anna, ben.phone.link.me);
    await w.goes(400);
    expect([jawsOf(w, anna), anna.words.at(-1)]).toEqual([null, 'That isn’t your ant']);
    ask(ben, ben.phone.link.me);
    ask(ben, anna.phone.link.me);
    await w.goes(400);
    expect([jawsOf(w, anna), jawsOf(w, ben)]).toEqual([null, null]);
    await takes(w, anna);
    // Nor has he her put down.
    ask(ben, null);
    await w.goes(400);
    expect(jawsOf(w, anna)).toBe(anna.phone.link.me);
  }, LONG);

  it('both at the same moment: whoever goes about as it has her ant in its jaws, and the other’s stays where it is', async () => {
    const { w, all: [anna, ben], id } = await some(), { at } = ben.body;
    ben.phone.link.ask({ ask: 'holds', on: id, who: ben.phone.link.me });
    anna.phone.link.ask({ ask: 'holds', on: id, who: anna.phone.link.me });
    await w.goes(600);
    expect([jawsOf(w, anna), jawsOf(w, ben), from(ben.body.at, at)]).toEqual([anna.phone.link.me, null, 0]);
  }, LONG);

  it('as it is for now the host refuses nobody for weight either: a Soldier with all her inventory full, a cellar spider with its own full, and no less goes into that than ever', async () => {
    const { w, all: [anna, ben], id } = await some(2, 'cellar-spider', 'soldier'), r = inner(w).tamer.find(id)!, m = w.member(anna) as unknown as { ant: string; life: { bag: unknown } };
    expect(m.ant).toBe('soldier');
    (r as { bag?: unknown }).bag = [{ what: 'sand', look: 0, mg: 900 }];
    m.life.bag = [{ what: 'sand', look: 0, mg: 900 }];
    const { light } = anna.saddle!.mount!.animal as unknown as { light: number };
    await takes(w, anna);
    expect([ben.phone.link.beasts.rideOf(anna.phone.link.me)?.jaws, inner(w).bags.options.room(r), light, (anna.saddle!.mount!.animal as unknown as { light: number }).light]).toEqual([anna.phone.link.me, Infinity, 1, 1]);
  }, LONG);

  it('not from afar, and where weight counts not one that is too heavy, whatever a phone says', async () => {
    const { w, all: [anna], id } = await some(1), ask = (): void => anna.phone.link.ask({ ask: 'holds', on: id, who: anna.phone.link.me });
    anna.phone.link.requestSettings({ transportWeights: 1 });
    w.puts(anna, beside(FIELD, 60));
    await w.goes(300);
    expect(inner(w).settings.transportWeights).toBe(1);
    ask();
    await w.goes(300);
    expect([jawsOf(w, anna), /^Get .* closer to your ant$/.test(anna.words.at(-1) ?? '')]).toEqual([null, true]);
    const r = inner(w).tamer.find(id)!;
    w.puts(anna, world(anna.saddle!.mount!.animal.at.wx + 2, anna.saddle!.mount!.animal.at.wz));
    await w.goes(300);
    (r as { bag?: unknown }).bag = [{ what: 'sand', look: 0, mg: capacityOf(r, inner(w).settings) * 0.89 }];
    ask();
    await w.goes(300);
    expect([jawsOf(w, anna), anna.words.at(-1)]).toEqual([null, `${r.name} carries too much already. Take something out of its inventory`]);
    // And with her in them no more goes into it than is left of the nine tenths.
    (r as { bag?: unknown }).bag = [];
    const free = inner(w).bags.options.room(r);
    ask();
    await w.goes(300);
    expect([jawsOf(w, anna), free]).toEqual([anna.phone.link.me, Infinity]);
    const room = inner(w).bags.options.room(r), all = capacityOf(r, inner(w).settings) * HOLD.most;
    expect(room).toBeLessThan(all);
    expect(room).toBeGreaterThan(all * 0.8);
  }, LONG);
});

describe('Back to ant', () => {
  it('leaves the animal where it is for everybody, 3 m off: nobody sees it jump, the host has both places, and it comes on its own feet', async () => {
    const { w, all: [anna, ben], id } = await some(), { animal } = anna.saddle!.mount!, hers = anna.body.at;
    anna.wish = push(1);
    for (let i = 0; i < 300 && from(animal.at, hers) < 300; i += 1) await w.goes(50);
    anna.wish = STILL;
    w.puts(ben, world(animal.at.wx + 5, animal.at.wz));
    await w.goes(1500);
    const there = animal.at, top = animal.fastest;
    expect(from(ben.of(id)!.at, there)).toBeLessThan(0.5);
    anna.saddle!.ends();
    let his = ben.of(id)!.at, most = 0, own = there, mine = 0;
    await w.goes(4000, () => {
      const now = ben.of(id)?.at ?? his;
      most = Math.max(most, from(now, his));
      his = now;
      mine = Math.max(mine, from(animal.at, own));
      own = animal.at;
    });
    // So far it has come in four seconds, and on no screen faster than that.
    expect(from(there, animal.at)).toBeGreaterThan(40);
    expect(from(there, animal.at)).toBeLessThan(top * 4.3);
    expect(mine).toBeLessThan(top * 0.05 * 1.7 + 0.1);
    expect(most).toBeLessThan(top * 0.05 * 3 + 0.5);
    expect([from(anna.body.at, hers) < 0.2, from(poseIn(w, anna), hers) < 0.2]).toEqual([true, true]);
    await w.goes(13_000);
    expect([from(animal.at, hers) < 20, animal.isLeft]).toEqual([true, false]);
  }, LONG);
});

describe('when something goes wrong on the way', () => {
  it('the animal goes down: she is out of its jaws for everybody, on the ground right there', async () => {
    const { w, all: [anna, ben], id } = await some();
    await takes(w, anna);
    anna.wish = push(0.5);
    await w.goes(1500);
    const { at } = anna.saddle!.mount!.animal;
    inner(w).tamer.struck(id, Infinity, 0);
    await w.goes(700);
    expect([anna.saddle!.mount, inner(w).reins.list().length, ben.phone.link.beasts.rideOf(anna.phone.link.me)]).toEqual([null, 0, null]);
    expect(from(anna.body.at, at)).toBeLessThan(6);
    expect(anna.body.height).toBeCloseTo(groundHeight(anna.body.at), 0);
  }, LONG);

  it('the wire breaks: the host has her on the ground beside it, and back again she is on her own feet there', async () => {
    const { w, all: [anna, ben] } = await some(), { me } = anna.phone.link;
    await takes(w, anna);
    anna.wish = push(0);
    await w.goes(2000);
    const { at } = anna.saddle!.mount!.animal;
    anna.phone.breakWire();
    await w.goes(200);
    anna.phone.cutOff = true;
    await w.goes(900);
    expect([inner(w).reins.list().length, ben.phone.link.beasts.rideOf(me)]).toEqual([0, null]);
    const lies = poseIn(w, anna);
    expect(from(lies, at)).toBeLessThan(8);
    expect(lies.height).toBeCloseTo(groundHeight(world(lies.wx, lies.wz)), 0);
    anna.phone.cutOff = false;
    anna.wish = STILL;
    await w.until(() => anna.phone.link.status.state === 'online', 20_000);
    await w.goes(3000);
    expect([anna.saddle!.mount, anna.saddle!.holds, jawsOf(w, anna)]).toEqual([null, false, null]);
    // Her phone had gone on for the moment it took to notice. The two agree again on where she is.
    expect(from(anna.body.at, lies)).toBeLessThan(40);
    expect(from(anna.body.at, poseIn(w, anna))).toBeLessThan(0.3);
    expect(anna.body.height).toBeCloseTo(groundHeight(anna.body.at), 0);
  }, LONG);

  it('whoever comes in later sees her there, and a room that is opened again has nobody in any jaws', async () => {
    const { w, all: [anna], id } = await some(1);
    await takes(w, anna);
    const cat = w.field('p-cat0001');
    await w.goes(900);
    expect(cat.phone.link.beasts.rideOf(anna.phone.link.me)).toEqual({ on: id, how: 'steer', jaws: anna.phone.link.me });
    const saved = JSON.stringify(w.host.save(w.t));
    expect(saved).not.toMatch(/"jaws"|"how":"(ride|steer)"/);
  }, LONG);
});
