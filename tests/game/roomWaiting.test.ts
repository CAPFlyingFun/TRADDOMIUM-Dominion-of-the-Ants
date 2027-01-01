/**
 * AN ANIMAL THAT ITS PLAYER HAS LEFT FAR BEHIND (`own/Waiting.ts`), in a room with three, over real wires and through the real host: it stays where it is for everybody, whoever is near sees it, can hurt it and is bitten back for it, and its player finds it there
 * again. And one that is lent comes to belong to somebody else's hands without going anywhere.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { STILL, type AntIntent } from '../../src/game/ants/body';
import type { How } from '../../src/game/control/ride';
import type { HunterKey } from '../../src/game/hunters/contract';
import type { Insects } from '../../src/game/insects/Insects';
import type { Recruited } from '../../src/game/life/recruited';
import type { RoomSave } from '../../src/game/net/Host';
import { fromPieces, toPieces } from '../../src/game/net/keeping';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { START } from '../../src/game/world/start';
import { Theirs } from '../../src/game/companions/Theirs';
import type { OwnSeen } from '../../src/game/tame/contract';
import { clearInsects, live } from './insectRig';
import { groundHeight } from './netRig';
import { beside, makeBodies, seatAt, Wilderness, type Field } from './roomBeastsRig';

const FIELD = world(START.wx + 700, START.wz + 700), LONG = 240_000, NAMES = ['Anna', 'Ben', 'Cat'];
beforeAll(makeBodies, 120_000);
afterEach(clearInsects);

type Inner = {
  tamer: { wins(her: unknown, it: unknown, well: number, ms: number): void; of(p: string): Recruited[]; tell(p: string, all: readonly Recruited[], ms: number): void; find(id: string): Recruited | null; struck(id: string, points: number, ms: number): unknown; leaderOf(id: string): { id: string } | null };
  wild: { who(n: string, s: unknown): unknown }; settings: Record<string, number>; herd: { walkerOf(id: string): string | null; values(): IterableIterator<{ now: { name: string } }> }; waiting: { has(id: string): boolean }; reins: { list(): readonly { by: { id: string }; on: string; how: How }[] }; worldNow(): number; members: Map<string, { seat: number }>;
};
const inner = (w: Wilderness): Inner => w.host as unknown as Inner;
const push = (turn: number, pace = 4): AntIntent => ({ ...STILL, look: v3(Math.sin(turn), 0, Math.cos(turn)), right: v3(-Math.cos(turn), 0, Math.sin(turn)), moveY: 1, pace });
const from = (a: { wx: number; wz: number }, b: { wx: number; wz: number }): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);

interface Three { readonly w: Wilderness; readonly all: readonly Field[]; readonly id: string; readonly insects: Insects; /** What the room has said itself: what Discord hears of who comes and goes. */ readonly said: string[] }
/** Anna, Ben and Cat, and a big animal of Anna's beside her. */
async function three(species: HunterKey = 'jumping-spider'): Promise<Three> {
  const said: string[] = [], w = new Wilderness({ onRoomSaid: ({ text }) => void said.push(text) }), all = NAMES.map((name, i) => w.field(`p-player${i}`, { name }));
  await w.goes(600);
  const insects = await live({ settings: () => ({ ...DEFAULT_SETTINGS, wildAphids: 0, wildFlies: 0, wildWorms: 0 }) });
  all.forEach((f, i) => {
    w.puts(f, beside(FIELD, i * 2.5));
    keeps(f, insects);
  });
  await w.goes(1500);
  const { name } = Array.from({ length: 40 }, (_, n) => seatAt(species, FIELD, n)).sort((a, b) => b.size - a.size)[0], i = inner(w);
  i.tamer.wins(w.member(all[0]), i.wild.who(name, i.settings), 1, 0);
  const own = i.tamer.of('p-player0').at(-1)!;
  own.at = v3(FIELD.wx - 3, groundHeight(beside(FIELD, -3)), FIELD.wz);
  i.tamer.tell('p-player0', [own], 0);
  await w.goes(2500);
  return { w, all, id: own.id, insects, said };
}
/** Whoever comes along may be set down behind her: nobody looks. */
const keeps = (f: Field, insects: Insects): void => {
  f.keeps(insects);
  (f.companions as unknown as { o: { sees: () => boolean } }).o.sees = () => false;
};
/** Ben asks, Anna says yes, and he gets on it, or goes about as it. */
async function lent(t: Three, how: How = 'ride', minutes: number | null | 'back' = 10): Promise<void> {
  const { w, all: [anna, ben], id } = t;
  ben.phone.link.ask({ ask: 'asks', who: id, what: ['command', 'ride', 'steer'] });
  await w.goes(500);
  anna.phone.link.ask({ ask: 'answers', who: id, no: anna.phone.link.hers.asked[0].no, yes: true, minutes });
  await w.goes(700);
  ben.saddle!.asks(id, how);
  await w.goes(1500);
  expect(inner(w).reins.list()).toMatchObject([{ by: { id: ben.phone.link.me }, on: id, how }]);
  ben.words.length = 0;
}
const recalls = ({ all: [anna, ben], id }: Three): void => anna.phone.link.ask({ ask: 'recalls', who: id, from: ben.phone.link.me });

const far = (f: Field, id: string): number => from(f.companions!.left.find(({ name }) => name === id)?.at ?? f.companions!.find(id)!.at, f.body.at);
const placeIn = (w: Wilderness, id: string): { wx: number; wz: number } => { const { at } = inner(w).tamer.find(id)!; return { wx: at!.x, wz: at!.z }; };
/** Anna goes about as it, stands so far from it, cm, and is herself again. */
async function leaves({ w, all: [anna], id }: Three, cm = 1500): Promise<void> {
  anna.saddle!.asks(id, 'steer');
  await w.goes(900);
  anna.wish = push(0.7, 3);
  await w.goes(800);
  anna.wish = STILL;
  w.puts(anna, beside(FIELD, cm));
  await w.goes(1200);
  anna.saddle!.ends();
}

describe('let go of 15 m from its player', () => {
  it.each(['wolf-spider', 'stag-beetle', 'cellar-spider'] as const)('%s: stands where it stood for both who are there, not gone for a single frame, with its heading and its name, for as long as she is away', async (species) => {
    const t = await three(species), { w, all: [anna, ben, cat], id } = t;
    await leaves(t);
    const there = { ...ben.of(id)!.at }, looked = { ...ben.of(id)!.forward };
    let gone = 0, most = 0, was = there;
    await w.goes(6000, () => {
      for (const f of [ben, cat]) if (f.of(id) === null) gone += 1;
      const at = ben.of(id)?.at ?? was;
      most = Math.max(most, from(at, was));
      was = { ...at };
    });
    expect([gone, most < 0.5]).toEqual([0, true]);
    for (const f of [ben, cat]) {
      expect(from(f.of(id)!.at, there)).toBeLessThan(1);
      expect(f.phone.link.beasts.ownOf(id)).toMatchObject({ name: inner(w).tamer.find(id)!.name, by: anna.phone.link.me, left: 1 });
    }
    const { forward } = ben.of(id)!;
    expect(forward.x * looked.x + forward.z * looked.z).toBeGreaterThan(0.3);
    // One of the two walks it, and not Anna, who is far off.
    expect([ben.phone.link.me, cat.phone.link.me]).toContain(inner(w).herd.walkerOf(id));
    await w.goes(70_000);
    expect([ben.of(id) !== null, cat.of(id) !== null, from(ben.of(id)!.at, there) < 1, from(placeIn(w, id), there) < 1]).toEqual([true, true, true, true]);
    expect(anna.companions!.find(id)).toBeNull();
  }, LONG);

  it('whoever walks it leaves or loses the line: the other goes on with it, and somebody who comes in later sees it there as well', async () => {
    const t = await three('wolf-spider'), { w, all: [, ben, cat], id, insects } = t;
    await leaves(t);
    await w.goes(2000);
    const there = { ...ben.of(id)!.at }, [walks, other] = inner(w).herd.walkerOf(id) === ben.phone.link.me ? [ben, cat] : [cat, ben];
    walks.phone.breakWire();
    await w.goes(200);
    walks.phone.cutOff = true;
    await w.goes(5000);
    expect([inner(w).herd.walkerOf(id), from(other.of(id)!.at, there) < 1]).toEqual([other.phone.link.me, true]);
    // Nobody is there any more, for two minutes. Then Dan comes in.
    w.puts(other, beside(FIELD, -4000));
    await w.goes(120_000);
    expect([inner(w).herd.walkerOf(id), other.of(id)]).toEqual([null, null]);
    const dan = w.field('p-dan00001', { name: 'Dan' });
    await w.goes(900);
    dan.keeps(insects);
    w.puts(dan, beside(FIELD, 2));
    await w.goes(3000);
    expect([inner(w).herd.walkerOf(id), from(dan.of(id)!.at, there) < 1]).toEqual([dan.phone.link.me, true]);
    walks.phone.cutOff = false;
    await w.until(() => walks.phone.link.status.state === 'online' && walks.of(id) !== null, 20_000);
    expect(from(walks.of(id)!.at, there)).toBeLessThan(1);
  }, LONG);

  it('is hurt there as anywhere, for everybody, lies there when it has nothing left, and Anna hears of it', async () => {
    const t = await three('wolf-spider'), { w, all: [anna, ben, cat], id } = t, { tamer } = inner(w), most = 100;
    await leaves(t);
    await w.goes(1500);
    tamer.struck(id, most, inner(w).worldNow());
    const { health } = tamer.find(id)!.life;
    expect(health).toBeLessThan(1);
    await w.goes(700);
    for (const f of [ben, cat]) expect(f.phone.link.beasts.ownOf(id)!.left).toBeCloseTo(health, 2);
    expect(anna.phone.link.hers.of(id)!.life.health).toBeCloseTo(health, 2);
    tamer.struck(id, Infinity, inner(w).worldNow());
    await w.goes(2500);
    for (const f of [ben, cat]) expect(f.phone.link.beasts.ownOf(id)!.left).toBe(0);
    expect([ben.of(id)?.act, cat.of(id)?.act]).toEqual(['lies', 'lies']);
  }, LONG);

  it.each([['assist', true], ['passive', false]] as const)('told to be %s: bites back a wild one that has bitten it: %s, though its player is far away. That counts for everybody', async (mode, bites) => {
    const t = await three('wolf-spider'), { w, all: [, ben, cat], id } = t;
    Object.assign(inner(w).tamer.find(id)!.told!, { mode });
    await leaves(t);
    await w.goes(1500);
    const { at, forward } = ben.of(id)!, foe = seatAt('ant-mimic', world(at.wx + forward.x * 2, at.wz + forward.z * 2), 7);
    w.lives.push(foe);
    for (const f of t.all) f.beasts.minds.leave(foe.name);
    await w.until(() => ben.of(foe.name) !== null, 8000);
    const walks = inner(w).herd.walkerOf(id) === ben.phone.link.me ? ben : cat;
    for (let i = 0; i < 20 && ben.leftOf(foe.name) === 1; i += 1) {
      walks.beasts.minds.hears(id, 3, -1, foe.name);
      await w.goes(700);
    }
    expect([ben.leftOf(foe.name) < 1, cat.leftOf(foe.name) < 1]).toEqual([bites, bites]);
  }, LONG);

  it('she walks back to it: her phone has it again from right there, nobody sees it jump, and it comes along', async () => {
    const t = await three('wolf-spider'), { w, all: [anna, ben], id } = t;
    await leaves(t);
    await w.goes(3000);
    const there = { ...ben.of(id)!.at };
    let most = 0, gone = 0, was = there;
    w.puts(anna, world(there.wx + 300, there.wz));
    await w.goes(20_000, () => {
      const now = ben.of(id);
      if (now === null) gone += 1;
      else {
        most = Math.max(most, from(now.at, was));
        was = { ...now.at };
      }
    });
    expect([gone <= 2, most < 4, inner(w).herd.walkerOf(id), inner(w).waiting.has(id)]).toEqual([true, true, anna.phone.link.me, false]);
    expect(far(anna, id)).toBeLessThan(30);
    expect(ben.phone.link.beasts.ownOf(id)!.waits).toBeUndefined();
  }, LONG);

  it('she loses her line: it is gone with her as all of hers are, and there again when she is back', async () => {
    const t = await three('wolf-spider'), { w, all: [anna, ben], id } = t;
    await leaves(t);
    await w.goes(2000);
    const there = { ...ben.of(id)!.at };
    anna.phone.breakWire();
    await w.goes(200);
    anna.phone.cutOff = true;
    await w.goes(4000);
    expect([ben.of(id), inner(w).waiting.has(id)]).toEqual([null, false]);
    anna.phone.cutOff = false;
    await w.until(() => anna.phone.link.status.state === 'online', 20_000);
    await w.goes(3000);
    expect(from(ben.of(id)!.at, there)).toBeLessThan(1);
  }, LONG);

  it('the server is started again: it is where it was, and faces as it did', async () => {
    const t = await three('wolf-spider'), { w, id } = t;
    await leaves(t);
    await w.goes(2000);
    const there = placeIn(w, id), { faces } = inner(w).tamer.find(id)! as Recruited;
    const saved = fromPieces(new Map(Object.entries(toPieces(JSON.parse(JSON.stringify(w.host.save(w.t))) as RoomSave, () => true, true)))) as RoomSave, kept = (saved as unknown as { recruited: Recruited[] }).recruited.find((r) => r.id === id)!;
    expect([kept.at!.x, kept.at!.z, kept.faces]).toEqual([there.wx, there.wz, faces]);
    expect(typeof faces).toBe('number');
  }, LONG);
});

describe('a fly, an aphid or a worm', () => {
  it('sits where it was left, and one that was in the air has come down: nobody’s phone has to say anything of it', () => {
    const seen = (more: Partial<OwnSeen> = {}): OwnSeen => ({ id: 'o:7', species: 'housefly', size: 1, name: 'Zip', level: 1, by: 'a1', stats: [4, 1, 1], left: 1, waits: [500, 60, -300, 1.2, 0], ...more });
    let now: OwnSeen[] = [seen()];
    const all = new Theirs({ beasts: { isShared: true, names: () => [], of: () => null, ownOf: () => now[0] ?? null, waiting: () => now } } as never, { sitsOn: () => 12, lead: () => undefined, worms: {} } as never);
    all.update();
    expect(all.small).toHaveLength(1);
    expect(all.small[0]).toMatchObject({ id: 'o:7', species: 'housefly', height: 12, behaviour: 'idle' });
    expect([all.small[0].at.wx, all.small[0].at.wz, all.small[0].heading]).toEqual([500, -300, expect.closeTo(1.2, 5)]);
    now = [seen({ species: 'earthworm', waits: [500, 9.5, -300, 1.2, 0] })];
    const worm = new Theirs({ beasts: { isShared: true, names: () => [], of: () => null, ownOf: () => now[0] ?? null, waiting: () => now } } as never, { sitsOn: () => 12, lead: () => undefined, worms: { renames: () => undefined } } as never);
    worm.update();
    expect(worm.small[0].height).toBe(9.5);
    now = [];
    all.update();
    expect(all.small).toHaveLength(0);
  });
});

describe('one that is lent', () => {
  it.each(['taken back', 'given back', 'the time is up'] as const)('%s: it stays where the borrower has it, only whose it is to lead has changed, and everybody there sees it all the while', async (how) => {
    const t = await three('wolf-spider'), { w, all: [anna, ben, cat], id } = t;
    await lent(t, 'steer', how === 'the time is up' ? 10 : 'back');
    w.puts(anna, beside(FIELD, 5000));
    await w.goes(2000);
    const there = { ...cat.of(id)!.at };
    if (how === 'taken back') recalls(t);
    else if (how === 'given back') ben.phone.link.ask({ ask: 'recalls', who: id, from: ben.phone.link.me });
    else for (const loan of inner(w).tamer.find(id)!.shares!.lent!) (loan as { until: number }).until = 1;
    let gone = 0, most = 0;
    await w.goes(8000, () => {
      const now = cat.of(id);
      if (now === null) gone += 1;
      else most = Math.max(most, from(now.at, there));
    });
    expect(inner(w).reins.list()).toHaveLength(0);
    expect([gone, most < 1.5, ben.of(id) !== null]).toEqual([0, true, true]);
    expect(inner(w).tamer.leaderOf(id)).toBeNull();
    expect(inner(w).tamer.find(id)).toMatchObject({ owner: 'p-player0', told: { duty: 'follow' } });
    // Anna's phone knows where that is, and tells her once.
    expect([anna.companions!.takeReturned(), from(anna.companions!.left[0].at, there) < 2]).toEqual([id, true]);
  }, LONG);

  it('Anna has others with her and no room for it: then too it waits there, and isn’t sent home', async () => {
    const t = await three('wolf-spider'), { w, all: [anna, , cat], id } = t;
    await lent(t, 'steer', 'back');
    anna.phone.link.requestSettings({ companions: 0 });
    w.puts(anna, beside(FIELD, 5000));
    await w.goes(2000);
    const there = { ...cat.of(id)!.at };
    recalls(t);
    await w.goes(6000);
    expect(inner(w).tamer.find(id)!.told!.duty).toBe('stay');
    expect([from(cat.of(id)!.at, there) < 1.5, from(placeIn(w, id), there) < 1.5]).toEqual([true, true]);
  }, LONG);
});
