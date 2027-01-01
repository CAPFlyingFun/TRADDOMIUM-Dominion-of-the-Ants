/** Shared animals between players in a room, over real wires: what an owner shares and lends, asking for it, with whom an animal goes along and whose phone walks it, and how it comes back. Nobody else ever hears of more than she has to. */
import { beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { DROP } from '../../src/game/tame/contract';
import { MEAL } from '../../src/game/tame/trust';
import { Tending } from '../../src/game/tame/Tending';
import { Hunters } from '../../src/game/hunters/Hunters';
import type { Recruited } from '../../src/game/life/recruited';
import { fromPieces, toPieces } from '../../src/game/net/keeping';
import { BORROWS, OWNING } from '../../src/game/own/contract';
import { SOMEBODYS } from '../../src/game/own/wire';
import { groundHeight, surface } from './netRig';
import { beside, type Wilderness } from './roomBeastsRig';
import { FIELD, Keeper, meadow, tamerOf, walkerIn, wins } from './sharedRig';

/** All that can be lent of one that goes on the ground: nobody rides those. */
const LENDS = BORROWS.filter((what) => what !== 'ride');

let bodies: Hunters;
beforeAll(async () => {
  bodies = new Hunters({ still: surface, groundAt: groundHeight, dotsAt: (length, distance) => (length * 640) / Math.max(0.1, distance) });
  await bodies.ready();
});
const LONG = 120_000, MINUTE = 60_000;
/** Time goes by in the room, and nobody does anything: only the host's clock, in steps short enough for every phone to stay in touch. */
const later = async (w: Wilderness, ms: number): Promise<void> => {
  const host = w.host as unknown as { bornAt: number };
  host.bornAt -= ms;
  await w.goes(1200);
};
const of = (all: readonly Keeper[]): readonly [Keeper, Keeper, Keeper] => all as unknown as [Keeper, Keeper, Keeper];

describe('one that is shared', () => {
  it('goes along with whoever tells it to, is walked by her phone, and is there on every phone all the while', async () => {
    const { w, all } = await meadow(3, bodies), [anna, ben, cat] = of(all), { id } = await wins(w, anna);
    expect([anna.walks(id), ben.walks(id), walkerIn(w, id), ben.sees(id) !== null, cat.sees(id) !== null]).toEqual([true, false, anna.id, true, true]);
    ben.tells(id, 'follow');
    await w.goes(600);
    expect([ben.obeyed.at(-1)?.no, walkerIn(w, id)]).toEqual(['It doesn’t listen to you', anna.id]);
    anna.shares(id, 'command', [ben.id]);
    await w.goes(600);
    expect([ben.f.phone.link.hers.lentOf(id)?.may, cat.f.phone.link.hers.lentOf(id), ben.companions.allies(ben.f.body).map(({ name }) => name)]).toEqual([['command'], null, [id]]);
    for (const k of all) k.watches = id;
    ben.tells(id, 'follow');
    await w.goes(900);
    expect([ben.obeyed.at(-1)?.creatures, walkerIn(w, id), ben.walks(id), anna.walks(id)]).toEqual([1, ben.id, true, false]);
    // Ben goes off, and it comes along with him, on all phones, and still is Anna's.
    for (let i = 1; i <= 40; i += 1) {
      w.puts(ben.f, beside(FIELD, 4 + i * 2));
      await w.goes(250);
    }
    await w.goes(4000);
    expect(ben.far(id)).toBeLessThan(20);
    for (const k of [anna, cat]) expect(Math.hypot(k.sees(id)!.wx - ben.sees(id)!.wx, k.sees(id)!.wz - ben.sees(id)!.wz)).toBeLessThan(3);
    expect(anna.far(id)).toBeGreaterThan(50);
    expect([anna.f.phone.link.hers.of(id)?.led, anna.f.phone.link.hers.now?.length, ben.f.phone.link.hers.now ?? []]).toEqual([ben.id, 1, []]);
    // Handed over it was gone for no more than a few frames anywhere.
    for (const k of all) expect(k.missed.get(id) ?? 0, k.id).toBeLessThan(6);
  }, LONG);

  it('comes back to its owner when she tells it something, when it is no longer shared, and when it is let go', async () => {
    const { w, all } = await meadow(2, bodies), [anna, ben] = of(all), { id } = await wins(w, anna);
    anna.shares(id, 'command', [ben.id, 'team']);
    await w.goes(600);
    for (const ends of [() => anna.tells(id, 'follow'), () => ben.tells(id, 'resume'), () => anna.shares(id, 'command', [])]) {
      ben.tells(id, 'follow');
      await w.goes(1000);
      expect(walkerIn(w, id)).toBe(ben.id);
      ends();
      await w.goes(1200);
      expect([walkerIn(w, id), anna.walks(id), ben.walks(id), tamerOf(w).find(id)?.told?.by, tamerOf(w).find(id)?.told?.duty]).toEqual([anna.id, true, false, anna.id, 'follow']);
    }
    expect([ben.f.phone.link.hers.lent, 'shares' in tamerOf(w).find(id)!]).toEqual([[], false]);
  }, LONG);

  it('comes back when its leader’s connection breaks, and he finds nothing of his when he is there again', async () => {
    const { w, all } = await meadow(2, bodies), [anna, ben] = of(all), { id } = await wins(w, anna);
    anna.shares(id, 'command', [ben.id]);
    await w.goes(500);
    ben.tells(id, 'follow');
    await w.goes(900);
    ben.f.phone.cutOff = true;
    ben.f.phone.breakWire();
    expect(await w.until(() => walkerIn(w, id) === anna.id, 8_000)).toBe(true);
    await w.goes(600);
    expect([walkerIn(w, id), anna.walks(id)]).toEqual([anna.id, true]);
    ben.f.phone.cutOff = false;
    expect(await w.until(() => ben.f.phone.link.status.state === 'online', 20_000)).toBe(true);
    await w.goes(1500);
    // It is still shared with him, and he only has to call it.
    expect([walkerIn(w, id), ben.walks(id), ben.f.phone.link.hers.lentOf(id)?.may, ben.f.phone.link.hers.lentOf(id)?.leads]).toEqual([anna.id, false, ['command'], undefined]);
    ben.tells(id, 'follow');
    await w.goes(900);
    expect(walkerIn(w, id)).toBe(ben.id);
  }, LONG);

  it('is fed by whoever may feed it, while its owner’s phone walks it, and only then', async () => {
    const { w, all } = await meadow(2, bodies), [anna, ben] = of(all), one = await wins(w, anna, 'stag-beetle'), { link } = ben.f.phone, { beasts } = ben.f, crop = (): number => (w.member(ben.f).life.crop as unknown as { amount: number }[]).reduce((n, { amount }) => n + amount, 0);
    (w.member(ben.f).life as unknown as { crop: { kind: string; amount: number }[] }).crop.push({ kind: 'honeydew', amount: MEAL.drop * 3 });
    (w.host as unknown as { tellLife(m: unknown): void }).tellLife(w.member(ben.f));
    one.life.food = 0.2;
    tamerOf(w).tellHow(one, 0);
    anna.tells(one.id, 'stay');
    await w.goes(1200);
    const tending = new Tending({ wild: link.wild, hers: link.hers, ask: (ask) => link.ask(ask), eaters: beasts });
    /** He stands with his mouth at its own for so long, and presses. */
    const stands = async (ms: number): Promise<string | null> => {
      let shown: string | null = null;
      for (let t = 0; t < ms; t += 100) {
        const mood = beasts.moodOf(one.id);
        await w.goes(100);
        if (mood === null) continue;
        tending.update({ dt: 0.1, worldMs: link.worldMs(), settings: link.settings.now, mouth: mood.at, speed: 0, life: link.life, jaws: null, near: () => [{ name: one.id, at: mood.at, round: 0 }], on: one.id, foe: null, fights: false, idle: false, gives: t > 500 });
        shown = tending.now?.verb ?? shown;
      }
      return shown;
    };
    const at = anna.sees(one.id)!;
    w.puts(ben.f, world(at.wx + 1.5, at.wz));
    await w.goes(1500);
    expect(await stands(2000)).toBeNull();
    const had = one.life.food, before = crop();
    link.ask({ ask: 'feeds', who: one.id, generation: 0, gives: DROP, well: true });
    await w.goes(400);
    expect(one.life.food).toBeLessThanOrEqual(had);
    expect(crop()).toBe(before);
    anna.shares(one.id, 'feed', [ben.id]);
    await w.goes(600);
    expect([await stands(MEAL.takes * 1000 + 3000), walkerIn(w, one.id)]).toEqual(['feed', anna.id]);
    expect(one.life.food).toBeGreaterThan(had + 0.05);
    expect(crop()).toBeCloseTo(before - MEAL.drop, 5);
    expect(anna.f.phone.link.hers.of(one.id)?.life.food).toBeCloseTo(one.life.food, 2);
  }, LONG);

  it('may be a fly as well: it flies along with whoever leads it, and home again', async () => {
    const { w, all } = await meadow(2, bodies), [anna, ben] = of(all), { id } = await wins(w, anna, 'housefly');
    anna.shares(id, 'command', [ben.id]);
    await w.goes(600);
    for (const k of all) k.watches = id;
    ben.tells(id, 'follow');
    await w.goes(900);
    expect([walkerIn(w, id), ben.walks(id), anna.walks(id)]).toEqual([ben.id, true, false]);
    for (let i = 1; i <= 40; i += 1) {
      w.puts(ben.f, beside(FIELD, 4 + i * 2));
      await w.goes(250);
    }
    await w.goes(4000);
    expect(ben.far(id)).toBeLessThan(25);
    expect(anna.far(id)).toBeGreaterThan(50);
    anna.shares(id, 'command', []);
    await w.goes(12_000);
    expect([walkerIn(w, id), anna.walks(id), ben.walks(id)]).toEqual([anna.id, true, false]);
    expect(anna.far(id)).toBeLessThan(25);
    for (const k of all) expect(k.missed.get(id) ?? 0, k.id).toBeLessThan(6);
  }, LONG);

  it('is gone with its owner when she leaves, whoever it went with, and is hers again when she is back', async () => {
    const { w, all } = await meadow(3, bodies), [anna, ben, cat] = of(all), { id } = await wins(w, anna);
    anna.shares(id, 'command', [ben.id, 'team']);
    await w.goes(500);
    ben.tells(id, 'follow');
    await w.goes(900);
    anna.f.phone.link.close();
    await w.goes(2500);
    expect([ben.sees(id), cat.sees(id), ben.f.phone.link.hers.lent, ben.walks(id), tamerOf(w).leaderOf(id)]).toEqual([null, null, [], false, null]);
    const again = new Keeper(w, w.field('p-player0', { name: 'Anna' }), new Hunters({ still: surface, groundAt: groundHeight, dotsAt: () => 100, like: bodies }));
    await w.goes(3500);
    expect([again.f.phone.link.hers.of(id)?.shares, again.walks(id), walkerIn(w, id)]).toEqual([{ may: { command: [ben.id, 'team'] } }, true, anna.id]);
  }, LONG);

  it('nobody is told by his own id whose it is, nor whom else it is shared with', async () => {
    const { w, all } = await meadow(3, bodies), [anna, ben, cat] = of(all), { id } = await wins(w, anna);
    anna.shares(id, 'command', [ben.id, cat.id]);
    anna.shares(id, 'withdraw', [cat.id]);
    await w.goes(700);
    const lent = ben.f.phone.link.hers.lentOf(id)!;
    expect([lent.by, lent.may, lent.it.owner, lent.it.shares]).toEqual([anna.id, ['command'], SOMEBODYS, undefined]);
    for (const k of all) expect(JSON.stringify([k.f.phone.link.hers.now, k.f.phone.link.hers.lent])).not.toMatch(new RegExp(`p-player[${all.map((_, i) => i).filter((i) => all[i] !== k).join('')}]`));
    // Only its owner can share it on, or let it go.
    ben.shares(id, 'free', [ben.id]);
    ben.shares(id, 'command', []);
    ben.f.phone.link.ask({ ask: 'frees', who: id });
    await w.goes(500);
    expect(tamerOf(w).find(id)?.shares).toEqual({ may: { command: [ben.id, cat.id], withdraw: [cat.id] } });
  }, LONG);
});

describe('asking for one', () => {
  it('is a question only its owner hears, and her yes is a loan that ends by itself on the way', async () => {
    const { w, all } = await meadow(3, bodies), [anna, ben, cat] = of(all), { id, name } = await wins(w, anna);
    ben.asks(id);
    await w.goes(500);
    const [question] = anna.f.phone.link.hers.asked;
    expect([question.by, question.it, question.what, cat.f.phone.link.hers.asked, ben.words.at(-1)]).toEqual([ben.id, id, LENDS, [], 'You have asked Anna']);
    // Only she can answer it.
    cat.says(id, question.no, true);
    ben.says(id, question.no, true);
    await w.goes(400);
    expect(tamerOf(w).find(id)?.shares).toBeUndefined();
    // Everything but taking things out of it.
    anna.says(id, question.no, true, 10, ['command', 'feed', 'deposit']);
    await w.goes(500);
    expect([ben.words.at(-1), ben.f.phone.link.hers.lentOf(id)?.may, anna.f.phone.link.hers.asked]).toEqual([`Anna lends you ${name} for 10 min: command, feed and put things in`, ['command', 'feed', 'deposit'], []]);
    ben.tells(id, 'follow');
    await w.goes(900);
    expect(walkerIn(w, id)).toBe(ben.id);
    await later(w, 9 * MINUTE);
    expect(walkerIn(w, id)).toBe(ben.id);
    // The time is up while it goes along with him.
    await later(w, MINUTE);
    expect([walkerIn(w, id), ben.f.phone.link.hers.lent, ben.words.at(-1), 'shares' in tamerOf(w).find(id)!]).toEqual([anna.id, [], `${name} is back with its owner`, false]);
    expect(anna.words.at(-1)).toBe(`The time is up: ${name} is no longer lent to Ben`);
  }, LONG);

  it('is about what one of its kind can do, and that the host knows: no phone has to', async () => {
    const { w, all } = await meadow(2, bodies), [anna, ben] = of(all), mimic = await wins(w, anna, 'ant-mimic'), fly = await wins(w, anna, 'housefly', 1);
    ben.asks(mimic.id);
    ben.asks(fly.id);
    await w.goes(500);
    // Nobody can sit on either of them, but both can be gone about as.
    const all4 = ['command', 'feed', 'deposit', 'withdraw'], whatOf = (id: string): readonly string[] | undefined => anna.f.phone.link.hers.asked.find(({ it: which }) => which === id)?.what;
    expect([whatOf(mimic.id), whatOf(fly.id)]).toEqual([[...all4, 'steer'], [...all4, 'steer']]);
  }, LONG);

  it('two answers at once are one, and so are a yes and a no: the first counts', async () => {
    const { w, all } = await meadow(3, bodies), [anna, ben, cat] = of(all), { id } = await wins(w, anna);
    ben.asks(id);
    cat.asks(id);
    await w.goes(500);
    const [first, second] = anna.f.phone.link.hers.asked;
    expect([first.by, second.by]).toEqual([ben.id, cat.id]);
    anna.says(id, first.no, false);
    anna.says(id, first.no, true, 30);
    anna.says(id, second.no, true, null);
    anna.says(id, second.no, true, 30);
    anna.says(id, second.no, false);
    await w.goes(600);
    expect(tamerOf(w).find(id)?.shares).toEqual({ lent: [{ to: cat.id, what: LENDS, until: null }] });
    expect(ben.words.at(-1)).toBe('Anna said no');
    ben.asks(id);
    await w.goes(400);
    expect(ben.words.at(-1)).toMatch(/You can ask about .* again in 2 min/);
    // Cat gives it back, and nobody has it any more.
    cat.f.phone.link.ask({ ask: 'recalls', who: id, from: cat.id });
    await w.goes(500);
    expect(['shares' in tamerOf(w).find(id)!, cat.f.phone.link.hers.lent, anna.words.at(-1)]).toEqual([false, [], expect.stringMatching(/^Cat has given .* back$/)]);
  }, LONG);

  it('is over when nobody answers, when he who asked has left, and can’t be put when its owner isn’t here', async () => {
    const { w, all } = await meadow(3, bodies), [anna, ben, cat] = of(all), { id, name } = await wins(w, anna);
    ben.asks(id);
    await w.goes(400);
    await later(w, OWNING.asks.waits * 1000);
    expect([anna.f.phone.link.hers.asked, ben.words.at(-1)]).toEqual([[], `Nobody has answered about ${name}`]);
    cat.asks(id);
    await w.goes(400);
    expect(anna.f.phone.link.hers.asked).toHaveLength(1);
    cat.f.phone.link.close();
    await w.goes(800);
    expect(anna.f.phone.link.hers.asked).toEqual([]);
    await later(w, OWNING.asks.again * 1000);
    anna.f.phone.link.close();
    await w.goes(800);
    ben.asks(id);
    await w.goes(400);
    expect(ben.words.at(-1)).toBe('Its owner isn’t here just now');
  }, LONG);

  it('lent until she takes it back, it is still his after he has left and come back, and after the room was closed', async () => {
    const { w, all } = await meadow(2, bodies), [anna, ben] = of(all), { id } = await wins(w, anna);
    ben.asks(id);
    await w.goes(400);
    anna.says(id, anna.f.phone.link.hers.asked[0].no, true, 'back', ['command']);
    await w.goes(500);
    expect([ben.f.phone.link.hers.lentOf(id)?.until, ben.words.at(-1)]).toEqual(['back', expect.stringMatching(/until it is taken back: command$/)]);
    ben.f.phone.link.close();
    await w.goes(1500);
    w.restart(fromPieces(new Map(Object.entries(toPieces(JSON.parse(JSON.stringify(w.host.save(w.t))) as never, () => true, true)))));
    await later(w, 600 * MINUTE);
    expect(await w.until(() => anna.walks(id), 30_000)).toBe(true);
    expect(tamerOf(w).find(id)?.shares).toEqual({ lent: [{ to: ben.id, what: ['command'], until: 'back' }] });
    anna.f.phone.link.ask({ ask: 'recalls', who: id, from: ben.id });
    await w.goes(500);
    expect('shares' in tamerOf(w).find(id)!).toBe(false);
  }, LONG);

  it('taken back, it leaves him at once, and what was lent until he leaves is over when he has', async () => {
    const { w, all } = await meadow(2, bodies), [anna, ben] = of(all), { id, name } = await wins(w, anna), lend = async (): Promise<void> => {
      ben.asks(id, ['command']);
      await w.goes(400);
      anna.says(id, anna.f.phone.link.hers.asked[0].no, true, null);
      await w.goes(500);
      ben.tells(id, 'follow');
      await w.goes(900);
      expect(walkerIn(w, id)).toBe(ben.id);
    };
    await lend();
    anna.f.phone.link.ask({ ask: 'recalls', who: id, from: ben.id });
    await w.goes(1000);
    expect([walkerIn(w, id), ben.words.at(-1)]).toEqual([anna.id, `Anna has taken ${name} back`]);
    await lend();
    ben.f.phone.link.close();
    await w.goes(1500);
    expect([walkerIn(w, id), 'shares' in tamerOf(w).find(id)!]).toEqual([anna.id, false]);
  }, LONG);
});

describe('over a save', () => {
  it('what is shared and lent for a time is there again after the room was closed, and one from before knows nothing of it', async () => {
    const { w, all } = await meadow(2, bodies), [anna, ben] = of(all), one = await wins(w, anna), { id } = one;
    const before = JSON.parse(JSON.stringify(w.host.save(w.t))) as { recruited: Recruited[] };
    expect(before.recruited[0]).not.toHaveProperty('shares');
    anna.shares(id, 'feed', [ben.id]);
    ben.asks(id, ['command']);
    await w.goes(500);
    anna.says(id, anna.f.phone.link.hers.asked[0].no, true, 30);
    await w.goes(500);
    ben.tells(id, 'follow');
    await w.goes(900);
    const saved = JSON.parse(JSON.stringify(w.host.save(w.t))) as never, whole = fromPieces(new Map(Object.entries(toPieces(saved, () => true, true)))) as { recruited: Recruited[] };
    expect(JSON.stringify(whole.recruited)).not.toContain('"led"');
    w.restart(whole);
    expect(await w.until(() => all.every((k) => k.f.phone.link.status.state === 'online' && k.f.phone.link.hers.now !== undefined) && anna.walks(id), 30_000)).toBe(true);
    await w.goes(2000);
    // It is with Anna again, and Ben only has to call it.
    expect([walkerIn(w, id), ben.f.phone.link.hers.lentOf(id)?.may]).toEqual([anna.id, ['command', 'feed']]);
    ben.tells(id, 'follow');
    await w.goes(900);
    expect(walkerIn(w, id)).toBe(ben.id);
    // And a world saved by an older game goes on as it was.
    w.restart(before);
    expect(await w.until(() => anna.walks(id), 30_000)).toBe(true);
    await w.goes(2000);
    ben.tells(id, 'follow');
    await w.goes(700);
    expect([walkerIn(w, id), ben.f.phone.link.hers.lent, ben.obeyed.at(-1)?.no]).toEqual([anna.id, [], 'It doesn’t listen to you']);
  }, LONG);
});
