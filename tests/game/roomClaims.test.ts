/** Tamed together in a room, and then nobody's until somebody claims it (Joshua, 2026-12-31): who is asked, for how long, what happens when two want it in the same moment, when somebody leaves, when the room is closed, and when nobody wants it. */
import { beforeAll, describe, expect, it } from 'vitest';
import { fromPieces, toPieces } from '../../src/game/net/keeping';
import { OWNING } from '../../src/game/own/contract';
import { withPart, orderOf, sharesOf, teamOf } from '../../src/game/knock/claim';
import { canBeWon, needOf } from '../../src/game/tame/trust';
import { DROP } from '../../src/game/tame/contract';
import type { Tamer } from '../../src/game/tame/Tamer';
import type { Wilds } from '../../src/game/wild/Wilds';
import { beside, makeBodies, type Field, type Wilderness } from './roomBeastsRig';
import { asleep, claims, claimSeen, ownIn, passes, tames, writtenOf } from './roomTamingRig';

beforeAll(makeBodies);
const LONG = 240_000;
type Inner = { readonly tamer: Tamer; readonly wild: Wilds; readonly settings: never };
const inner = (w: Wilderness): Inner => w.host as unknown as Inner;
const xpOf = (w: Wilderness, f: Field): number => w.member(f).life.xp + 1e6 * w.member(f).life.level;
/** Only one can be asked at a time, and everybody else reads who that is. */
const asked = (all: readonly Field[], name: string) => all.map((f) => claimSeen(f, name)?.mine === true);

describe('one that is tamed in a room', () => {
  it('is nobody’s, whoever fed it first is asked first, and nobody else can have it meanwhile. She has it, private, and who has helped is remembered', async () => {
    const { w, all, name } = await asleep(3, 0), [anna, ben, cat] = all, was = [ben, anna].map((f) => xpOf(w, f));
    // Anna put it to sleep, and Ben is the first who feeds it.
    await tames(w, [ben, anna], name);
    expect([ownIn(w), asked(all, name), claimSeen(cat, name)?.whose]).toEqual([[], [false, true, false], ben.phone.link.me]);
    const { until, till } = claimSeen(ben, name)!, now = ben.phone.link.worldMs();
    expect([Math.round((until - now) / 60_000), Math.round((till! - now) / 10_000)]).toEqual([5, 3]);
    claims(anna, name);
    claims(cat, name);
    await w.goes(300);
    expect([ownIn(w), anna.words.at(-1)]).toEqual([[], expect.stringMatching(/^Somebody else is asked first\. In \d+ s anybody can claim it$/)]);
    claims(ben, name);
    await w.goes(600);
    const [one] = ownIn(w);
    expect(ownIn(w)).toHaveLength(1);
    expect([one.owner, one.shares, one.team, one.born?.seat]).toEqual(['p-player1', undefined, expect.arrayContaining([anna.phone.link.me]), name]);
    expect(one.team).not.toContain(ben.phone.link.me);
    // To have helped gives nobody any right.
    expect([ben.phone.link.hers.now?.length, anna.phone.link.hers.now ?? [], anna.phone.link.hers.lent, claimSeen(cat, name)]).toEqual([1, [], [], null]);
    // And both have learned something from it.
    [ben, anna].forEach((f, i) => expect(xpOf(w, f)).toBeGreaterThan(was[i]));
    expect(anna.words.some((words) => /^You helped to tame the wolf spider: \d+ XP$/.test(words))).toBe(true);
    // Nobody can win it a second time.
    claims(ben, name);
    claims(anna, name);
    await w.goes(400);
    expect(ownIn(w)).toHaveLength(1);
  }, LONG);

  it('goes on to the next who helped when she passes, and as nobody of them wants it whoever is near can have it: of two in the same moment the first', async () => {
    const { w, all, name } = await asleep(3, 0), [anna, ben, cat] = all;
    await tames(w, [ben, cat], name);
    expect(asked(all, name)).toEqual([false, true, false]);
    claims(cat, name, 'pass');
    await w.goes(200);
    expect(asked(all, name)).toEqual([false, true, false]);
    claims(ben, name, 'pass');
    await w.goes(200);
    expect(asked(all, name)).toEqual([false, false, true]);
    claims(cat, name, 'pass');
    await w.goes(200);
    // Anna has only stung it. She comes last.
    expect(asked(all, name)).toEqual([true, false, false]);
    claims(anna, name, 'pass');
    await w.goes(200);
    expect([asked(all, name), claimSeen(cat, name)?.till, claimSeen(cat, name)?.whose]).toEqual([[false, false, false], undefined, undefined]);
    // Who has passed may think better of it.
    claims(cat, name);
    claims(ben, name);
    await w.goes(600);
    expect(ownIn(w)).toHaveLength(1);
    const loser = ownIn(w)[0].owner === 'p-player2' ? ben : cat;
    expect(loser.words).toContain('Somebody else has claimed it, or it is wild again');
    expect(loser.phone.link.hers.now ?? []).toEqual([]);
  }, LONG);

  it('is for everybody near it once she has let her half minute go by, and for nobody far away', async () => {
    const { w, all, name } = await asleep(3, 0), [anna, , cat] = all;
    await tames(w, [anna], name);
    w.puts(cat, beside(cat.body.at, OWNING.claims.near * 1.5));
    await passes(w, 20);
    expect(asked(all, name)).toEqual([true, false, false]);
    await passes(w, 11);
    expect([asked(all, name), claimSeen(all[1], name)?.till]).toEqual([[false, false, false], undefined]);
    claims(cat, name);
    await w.goes(300);
    expect([ownIn(w), cat.words.at(-1)]).toEqual([[], 'Get closer to it']);
    // Ben has never fed it.
    claims(all[1], name);
    await w.goes(400);
    expect(ownIn(w)[0]?.owner).toBe('p-player1');
  }, LONG);

  it('is as wild as it was when nobody has claimed it in time, with the same level and the same points, and can be stung again', async () => {
    const { w, all, name } = await asleep(2, 0), i = inner(w), was = i.wild.who(name, i.settings);
    await tames(w, all, name);
    await passes(w, 4.8 * 60);
    expect(claimSeen(all[0], name)).not.toBeNull();
    await passes(w, 15);
    expect([writtenOf(w, name), claimSeen(all[0], name), ownIn(w), i.wild.who(name, i.settings)]).toEqual([null, null, [], was]);
    expect(all[0].words).toContain('Nobody claimed the wolf spider. It is wild again');
    claims(all[0], name);
    await w.goes(200);
    expect(ownIn(w)).toEqual([]);
    const m = all[0].of(name)!;
    w.puts(all[0], beside(m.at, 0.4));
    all[0].bites(name, 5, 'sting');
    await w.goes(200);
    expect(writtenOf(w, name)?.doses.length).toBeGreaterThan(0);
  }, LONG);

  it('stands where it is, awake, does nobody anything, and nobody can do it anything', async () => {
    const { w, all, name } = await asleep(2, 0), [anna, ben] = all;
    await tames(w, [anna], name);
    await w.goes(500);
    const at = anna.of(name)!.at, i = inner(w), left = i.wild.leftOf(name, w.host.worldMs(w.t));
    expect([anna.of(name)?.act, ben.of(name)?.act]).toEqual(['stands', 'stands']);
    for (let n = 0; n < 12; n += 1) {
      for (const f of all) {
        w.puts(f, beside(at, 0.4, 0.4));
        f.bites(name, 5, n % 2 === 0 ? 'bite' : 'sting');
      }
      await w.goes(700);
    }
    expect(i.wild.leftOf(name, w.host.worldMs(w.t))).toBeGreaterThanOrEqual(left);
    expect([writtenOf(w, name)?.torpor, writtenOf(w, name)?.claim !== undefined]).toEqual([0, true]);
    expect([anna, ben].some((f) => f.happened.some(({ what }) => what === 'struck'))).toBe(false);
    for (const f of all) expect(Math.hypot(f.of(name)!.at.wx - at.wx, f.of(name)!.at.wz - at.wz)).toBeLessThan(0.5);
  }, LONG);
});

describe('who is asked', () => {
  it('and leaves, or loses her connection, is asked no more, and the next one is. Back in time she can still have it', async () => {
    const { w, all, name } = await asleep(3, 0), [anna, ben, cat] = all;
    await tames(w, [anna, ben], name);
    expect(asked(all, name)).toEqual([true, false, false]);
    anna.phone.link.close();
    await w.goes(1200);
    expect(asked([ben, cat], name)).toEqual([true, false]);
    // Ben's phone says nothing any more, and nobody knows why.
    ben.phone.asleep = true;
    await w.goes(6000);
    expect(claimSeen(cat, name)?.mine).toBe(true);
    ben.phone.asleep = false;
    claims(cat, name, 'pass');
    await w.goes(3000);
    expect(claimSeen(cat, name)?.till).toBeUndefined();
    const again = w.field('p-player0');
    await w.goes(3000);
    w.puts(again, beside(cat.body.at, 2));
    await w.goes(1200);
    claims(again, name);
    await w.goes(500);
    expect(ownIn(w).map(({ owner }) => owner)).toEqual(['p-player0']);
  }, LONG);

  it('and has as many animals as she can look after is told so, and it goes on to the next', async () => {
    const { w, all, name } = await asleep(2, 0), [anna, ben] = all, { tamer } = inner(w);
    await tames(w, [anna, ben], name);
    const noRoom = tamer.noRoom.bind(tamer);
    // From now on she has too many.
    tamer.noRoom = (player) => (player === 'p-player0' ? 'You have as many animals as you can look after: 20' : noRoom(player));
    claims(anna, name);
    await w.goes(400);
    expect([ownIn(w), asked(all, name)]).toEqual([[], [false, true]]);
    claims(ben, name);
    await w.goes(400);
    expect(ownIn(w)[0]?.owner).toBe('p-player1');
  }, LONG);
});

describe('over a restart', () => {
  it('it waits on with the time it had left, however long nobody was here, and is offered to the same one', async () => {
    const { w, all, name } = await asleep(2, 0), [anna, ben] = all;
    await tames(w, [ben, anna], name);
    await passes(w, 100);
    const left = claimSeen(anna, name)!.until - w.host.worldMs(w.t), parts = writtenOf(w, name)?.parts;
    expect(left / 1000).toBeLessThan(205);
    const saved = fromPieces(new Map(Object.entries(toPieces(JSON.parse(JSON.stringify(w.host.save(w.t))) as never, () => true, true)))) as { bornAt: number; at: number };
    // The room was closed for an hour.
    saved.bornAt -= 3_600_000;
    saved.at -= 3_600_000;
    w.restart(saved as never);
    await w.goes(1500);
    expect(await w.until(() => all.every((f) => f.phone.link.status.state === 'online' && claimSeen(f, name) !== null), 30_000)).toBe(true);
    const { until } = claimSeen(anna, name)!;
    expect(Math.abs(until - w.host.worldMs(w.t) - left)).toBeLessThan(12_000);
    expect(writtenOf(w, name)?.parts).toEqual(parts);
    for (const f of all) w.puts(f, beside(f.body.at, 0.1));
    await w.goes(500);
    claims(ben, name);
    claims(anna, name);
    await w.goes(500);
    expect(ownIn(w)).toHaveLength(1);
  }, LONG);
});

describe('won over in peace', () => {
  it('it goes the same way: she whose trust was full is asked first, and then the other who had fed it', async () => {
    const { w, all, name } = await asleep(2, 0, 'stag-beetle').catch(() => asleep(2, 0)), [anna, ben] = all, i = inner(w), species = i.wild.who(name, i.settings)!.species;
    if (!canBeWon(species)) return;
    const who = i.wild.who(name, i.settings)!, worldMs = w.host.worldMs(w.t), host = w.host as unknown as { tamesInPeace(m: unknown, it: unknown, well: number, ms: number): true };
    i.tamer.book.fed(name, 0, 'p-player1', 5, true, worldMs);
    expect(host.tamesInPeace(w.member(anna), who, 1, worldMs)).toBe(true);
    await w.goes(400);
    expect([asked(all, name), writtenOf(w, name)?.parts?.map((p) => [p.who, p.food])]).toEqual([[true, false], [['p-player0', needOf(species, who.level)], ['p-player1', expect.any(Number)]]]);
    // It is tamed already: nobody can feed it any further.
    ben.phone.link.ask({ ask: 'feeds', who: name, generation: 0, gives: DROP, well: true });
    await w.goes(300);
    expect(ben.words.at(-1)).toMatch(/^Tamed · Unclaimed/);
    claims(anna, name, 'pass');
    await w.goes(300);
    expect(asked(all, name)).toEqual([false, true]);
    claims(ben, name);
    await w.goes(400);
    expect(ownIn(w)[0]?.owner).toBe('p-player1');
  }, LONG);
});

describe('what each has done', () => {
  it('is counted by kind, helpers count for whoever leads them, and who did next to nothing isn’t one of the team', () => {
    let parts = withPart(undefined, 'p-anna01', 'torpor', 90, 0);
    parts = withPart(parts, 'p-ben001', 'torpor', 10, 0);
    parts = withPart(parts, 'p-cat001', 'food', 3, 2000);
    parts = withPart(parts, 'p-ben001', 'food', 7, 1000);
    parts = withPart(parts, 'p-dan001', 'guard', 1, 0);
    parts = withPart(parts, 'p-anna01', 'guard', 99, 0);
    const shares = sharesOf(parts), { torpor, food, guard } = OWNING.helps, all = torpor + food + guard;
    expect([...shares.values()].reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(shares.get('p-anna01')).toBeCloseTo((torpor * 0.9 + guard * 0.99) / all);
    expect(teamOf(parts)).toEqual(['p-anna01', 'p-ben001', 'p-cat001']);
    // Those who fed it by when they began, and then by how much they did.
    expect(orderOf(parts)).toEqual(['p-ben001', 'p-cat001', 'p-anna01', 'p-dan001']);
  });

  it('counts keeping others off it: whoever bites one that has gone for somebody beside it', async () => {
    const { w, all: [, ben], name } = await asleep(2, 0), knocks = (w.host as unknown as { knocks: { threatens(by: string, at: unknown, on: string, ms: number): void; defends(p: string, by: string, n: number, ms: number): void } }).knocks, spot = writtenOf(w, name)!.spot!, ms = w.host.worldMs(w.t), WOLF = 'i:cane-spider:1.1.0';
    knocks.defends('p-player1', WOLF, 50, ms);
    expect(writtenOf(w, name)?.parts?.find(({ who }) => who === 'p-player1')?.guard).toBeUndefined();
    knocks.threatens(WOLF, { ...spot, x: spot.x + 5 }, ben.phone.link.me, ms);
    knocks.defends('p-player1', WOLF, 50, ms + 1000);
    knocks.defends('p-player1', WOLF, 50, ms + 1000 * (OWNING.helps.for + 1));
    expect(writtenOf(w, name)?.parts?.find(({ who }) => who === 'p-player1')?.guard).toBe(50);
  }, LONG);
});
