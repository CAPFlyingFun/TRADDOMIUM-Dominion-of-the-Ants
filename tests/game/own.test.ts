/** Whose an animal is and what others may do with it: nobody anything, unless its owner says so. What is shared and lent, for how long, what is asked for, how it is saved, and that the host goes by it in a room. */
import { beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { LOOK } from '../../src/game/ground/things';
import { nameOf } from '../../src/game/ground/thingName';
import { grownLife } from '../../src/game/life/life';
import { keptRecruited, readRecruited, type Recruited } from '../../src/game/life/recruited';
import { fromPieces, toPieces } from '../../src/game/net/keeping';
import type { Command } from '../../src/game/orders/contract';
import { Commander } from '../../src/game/orders/Commander';
import { NO_TIES, OWNING, readShares, RIGHTS, type Asker, type Right, type Shares, type Ties } from '../../src/game/own/contract';
import { Requests } from '../../src/game/own/Requests';
import { afterLeaving, byNow, lends, may, recalled, shared } from '../../src/game/own/rights';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { DROP } from '../../src/game/tame/contract';
import { Tamer, type Owner } from '../../src/game/tame/Tamer';
import { Wilds } from '../../src/game/wild/Wilds';
import { v3 } from '../../src/game/vec';
import { START } from '../../src/game/world/start';
import { beside, makeBodies, seatAt, Wilderness, type Field } from './roomBeastsRig';

const ANNA: Asker = { id: 'a1', player: 'p-anna01' }, BEN: Asker = { id: 'a2', player: 'p-ben001' }, CAT: Asker = { id: 'a3', player: 'p-cat001' }, MINUTE = 60_000;
const hers = (shares?: Shares) => ({ id: 'o:1', name: 'Hopper', owner: ANNA.player, ...(shares === undefined ? {} : { shares }) });
const rightsOf = (who: Asker, shares?: Shares, ms = 0, ties?: Ties): readonly Right[] => RIGHTS.filter((what) => may(who, what, hers(shares), ms, ties));

describe('what somebody may do with an animal', () => {
  it('is everything for its owner and nothing for anybody else, as long as nothing is written', () => {
    expect([rightsOf(ANNA), rightsOf(BEN)]).toEqual([RIGHTS, []]);
  });

  it('is right by right what its owner has shared, with certain players or with those who tamed it with her', () => {
    let s = shared(undefined, 'command', ['a2']);
    s = shared(s, 'feed', ['team', 'a3']);
    expect(s).toEqual({ may: { command: ['a2'], feed: ['team', 'a3'] } });
    expect([rightsOf(BEN, s), rightsOf(CAT, s), rightsOf(ANNA, s)]).toEqual([['command'], ['feed'], RIGHTS]);
    // Ben has helped. That gives him nothing by itself, only what is shared with the team.
    const helped = { ...hers(s), team: ['a2'] };
    expect([RIGHTS.filter((what) => may(BEN, what, helped, 0)), RIGHTS.filter((what) => may(BEN, what, { ...hers(), team: ['a2'] }, 0))]).toEqual([['command', 'feed'], []]);
    // Taken back it is as if it had never been.
    expect(shared(shared(s, 'command', []), 'feed', [])).toBeUndefined();
    // No more names than there is room for, each once, and nothing that is no name.
    const many = shared(undefined, 'ride', ['a2', 'a2', 'p-ben001', 'Ben', ...Array.from({ length: 40 }, (_, i) => `a${i + 10}`)])!.may!.ride;
    expect([many.length, many.slice(0, 2)]).toEqual([OWNING.most.whom, ['a2', 'a10']]);
  });

  it('is never to let it go or to share it on, whatever a save says', () => {
    expect([shared(undefined, 'free', ['a2']), shared(undefined, 'share', ['a2'])]).toEqual([undefined, undefined]);
    const forged = readShares({ may: { free: ['a2'], share: ['a2'], name: ['a2'] }, lent: [{ to: 'a2', what: ['free', 'share'], until: 9e12 }] });
    expect(rightsOf(BEN, forged)).toEqual(['name']);
  });

  it('for a colony or one allied with it is nobody’s until there are any, and to be an ally alone gives nobody anything', () => {
    const s = shared(shared(undefined, 'command', ['colony']), 'ride', ['k:7']);
    expect([rightsOf(BEN, s), rightsOf(CAT, s)]).toEqual([[], []]);
    const ties: Ties = { ...NO_TIES, isOfColony: ({ id }) => id === 'a2', isOfAlly: ({ id }, _, colony) => id === 'a3' && colony === 'k:7' };
    expect([rightsOf(BEN, s, 0, ties), rightsOf(CAT, s, 0, ties)]).toEqual([['command'], ['ride']]);
    // Her colony is allied with k:7 all the same, and only k:8 has been named for this one.
    expect(rightsOf(CAT, shared(undefined, 'ride', ['k:8']), 0, ties)).toEqual([]);
    // One that belongs to a colony is hers who speaks for it, and nobody else's.
    const it1 = { owner: 'k:3' }, leads: Ties = { ...ties, speaksFor: ({ id }, owner) => owner === 'k:3' && id === 'a3' };
    expect([may(CAT, 'free', it1, 0, leads), may(BEN, 'free', it1, 0, leads), may(CAT, 'free', it1, 0)]).toEqual([true, false, false]);
  });
});

describe('a loan', () => {
  it('is over when its time is, to the millisecond', () => {
    const s = lends(undefined, { to: 'a2', what: ['ride', 'steer'], until: 10 * MINUTE })!;
    expect([0, 10 * MINUTE - 1, 10 * MINUTE].map((ms) => rightsOf(BEN, s, ms))).toEqual([['ride', 'steer'], ['ride', 'steer'], []]);
    expect(rightsOf(CAT, s)).toEqual([]);
    // Then it is forgotten, and until then nothing is written anew.
    expect([byNow(s, 10 * MINUTE - 1) === s, byNow(s, 10 * MINUTE)]).toEqual([true, undefined]);
  });

  it('until she leaves ends as she leaves, and one for ten minutes doesn’t', () => {
    let s = lends(undefined, { to: 'a2', what: ['ride'], until: null })!;
    s = lends(s, { to: 'a2', what: ['deposit'], until: 10 * MINUTE })!;
    s = lends(s, { to: 'a3', what: ['ride'], until: null })!;
    const left = afterLeaving(s, 'a2');
    expect([rightsOf(BEN, left), rightsOf(CAT, left), afterLeaving(s, 'a9') === s]).toEqual([['deposit'], ['ride'], true]);
    // The server was started again: nobody is here.
    expect(afterLeaving(s, null)?.lent).toEqual([{ to: 'a2', what: ['deposit'], until: 10 * MINUTE }]);
  });

  it('takes the place of the one before for the same thing, is taken back, and there are only so many', () => {
    let s = lends(undefined, { to: 'a2', what: ['ride', 'deposit'], until: 5 * MINUTE })!;
    s = lends(s, { to: 'a2', what: ['ride'], until: MINUTE })!;
    expect(s.lent).toEqual([{ to: 'a2', what: ['deposit'], until: 5 * MINUTE }, { to: 'a2', what: ['ride'], until: MINUTE }]);
    expect(rightsOf(BEN, s, 2 * MINUTE)).toEqual(['deposit']);
    expect(recalled(s, 'a2')).toBeUndefined();
    expect(lends(s, { to: 'a3', what: ['free'], until: null })).toBeNull();
    for (let n = 10; (s.lent?.length ?? 0) < OWNING.most.loans; n += 1) s = lends(s, { to: `a${n}`, what: ['ride'], until: null })!;
    expect(lends(s, { to: 'a99', what: ['ride'], until: null })).toBeNull();
    // Sharing leaves what is lent alone.
    expect(shared(s, 'feed', ['team'])!.lent).toEqual(s.lent);
  });
});

describe('a question to the owner', () => {
  const asks = (r: Requests, who: Asker, ms: number, what: Right[] = ['ride'], it = hers()) => r.asks(who, it, what, ms);

  it('answered with yes is a loan for as long as the owner says, and of as much of it as she likes', () => {
    const r = new Requests(), one = asks(r, BEN, 1000);
    expect(one).toEqual({ no: 1, by: 'a2', it: 'o:1', what: ['ride'], at: 1000 });
    expect(r.about('o:1')).toEqual([one]);
    // Neither Ben nor Cat can say yes to it.
    expect([r.answers(1, BEN, hers(), true, 2000), r.answers(1, CAT, hers(), true, 2000)]).toEqual([null, null]);
    expect(r.answers(1, ANNA, hers(), true, 2000, 10)?.loan).toEqual({ to: 'a2', what: ['ride'], until: 2000 + 10 * MINUTE });
    expect([r.about('o:1'), r.answers(1, ANNA, hers(), true, 2000)]).toEqual([[], null]);
    expect(asks(r, CAT, 3000, ['ride', 'steer'])).toMatchObject({ no: 2 });
    expect(r.answers(2, ANNA, hers(), true, 4000, null)?.loan).toEqual({ to: 'a3', what: ['ride', 'steer'], until: null });
    // Only some of it, and until she takes it back: her own leaving, his and the time don't end that.
    asks(r, BEN, 5000, ['command', 'feed', 'withdraw']);
    const { loan } = r.answers(3, ANNA, hers(), true, 6000, 'back', ['feed', 'free'])!, s = lends(undefined, loan!)!;
    expect([loan, rightsOf(BEN, s, 9e12), afterLeaving(s, 'a2') === s, afterLeaving(s, null) === s, byNow(s, 9e12) === s, recalled(s, 'a2')]).toEqual([{ to: 'a2', what: ['feed'], until: 'back' }, ['feed'], true, true, true, undefined]);
    expect(readShares(JSON.parse(JSON.stringify(s)))).toEqual(s);
    // A length there is no button for is the shortest there is, and yes to nothing is a no.
    asks(r, BEN, 7000);
    expect(r.answers(4, ANNA, hers(), true, 7000, 525_600)?.loan?.until).toBe(7000 + 10 * MINUTE);
    asks(r, BEN, 8000);
    expect(r.answers(5, ANNA, hers(), true, 8000, 30, [])?.loan).toBeNull();
  });

  it('refused, or not answered in a minute, can’t be asked again for two', () => {
    const r = new Requests();
    asks(r, BEN, 0);
    expect(r.answers(1, ANNA, hers(), false, 10_000)).toMatchObject({ loan: null, request: { by: 'a2' } });
    expect([asks(r, BEN, 20_000), asks(r, BEN, 100_000)]).toEqual(['You can ask about Hopper again in 2 min', 'You can ask about Hopper again in 30 s']);
    expect(asks(r, BEN, 130_000)).toMatchObject({ no: 2 });
    expect([r.tidy(189_999), r.tidy(190_000).map(({ no }) => no)]).toEqual([[], [2]]);
    expect([r.answers(2, ANNA, hers(), true, 190_001), asks(r, BEN, 309_000)]).toEqual([null, 'You can ask about Hopper again in 1 s']);
    expect(asks(r, BEN, 310_000)).toMatchObject({ no: 3 });
  });

  it('isn’t put when it makes no sense, twice, or by somebody who asks about everything', () => {
    const r = new Requests(), other = (n: number) => ({ ...hers(), id: `o:${n}` });
    expect([asks(r, ANNA, 0), asks(r, BEN, 0, ['ride'], hers(shared(undefined, 'ride', ['a2']))), asks(r, BEN, 0, ['free'])]).toEqual(['You can do that already', 'You can do that already', 'Only its owner can do that']);
    asks(r, BEN, 0);
    expect(asks(r, BEN, 1)).toBe('You have asked already');
    asks(r, BEN, 0, ['ride'], other(2));
    asks(r, BEN, 0, ['ride'], other(3));
    expect(asks(r, BEN, 1, ['ride'], other(4))).toBe('Wait for an answer to what you have asked');
    asks(r, CAT, 0);
    asks(r, CAT, 0, ['ride'], other(2));
    expect(asks(r, { id: 'a4', player: 'p-dan001' }, 0)).toBe('The owner has too many questions to answer just now');
    // Ben leaves, and his are off the table.
    expect([r.gone('a2').length, r.about('o:1').map(({ by }) => by), r.gone('o:2').length]).toEqual([3, ['a3'], 1]);
  });
});

const SPIDER: Recruited = {
  id: 'o:1', owner: 'p-anna01', species: 'wolf-spider', name: 'Hopper', home: 'n:0', steered: 'itself', since: 0, size: 1, points: { wild: { health: 6 }, bonus: { bite: 2 }, earned: {} }, given: 3, told: { no: 0, by: 'a1', mode: 'assist', duty: 'follow', far: 'normal' }, at: { x: 0, y: 0, z: 0 },
  life: { growth: 1, level: 12, xp: 0, health: 1, stamina: 1, food: 0.4, water: 1, lived: 0 }, abilities: [],
};

describe('in a save', () => {
  it('it stands beside what there was. An animal from before has nothing of it, and nothing is written for it', () => {
    expect(readRecruited(JSON.parse(JSON.stringify(SPIDER)))).toEqual(SPIDER);
    expect(keptRecruited(readRecruited(SPIDER)!)).not.toHaveProperty('shares');
    const with1: Recruited = { ...SPIDER, shares: { may: { command: ['a2'] }, lent: [{ to: 'a3', what: ['ride'], until: 5000 }] } };
    expect(readRecruited(JSON.parse(JSON.stringify(keptRecruited(with1))))).toEqual(with1);
  });

  it('rubbish gives nobody a right and costs nobody her animal, and what only a newer game knows is kept', () => {
    for (const bad of [null, 5, 'all', [], { may: 5, lent: 'x' }, { may: { command: 'all', ride: [7, null, 'p-ben001', '<b>'] } }, { lent: [null, { to: 'p-ben001', what: ['ride'], until: null }, { to: 'a2', what: [], until: 5 }, { to: 'a2', what: ['ride'] }, { to: 'a2', what: ['ride'], until: 'never' }] }]) {
      const it1 = readRecruited({ ...SPIDER, shares: bad })!;
      expect([it1, rightsOf(BEN, it1.shares)]).toEqual([SPIDER, []]);
    }
    const newer = { may: { milk: ['a2'], command: ['guild:7'] }, lent: [{ to: 'a2', what: ['milk'], until: null }] }, read = readRecruited({ ...SPIDER, shares: newer })!;
    expect([read.shares, rightsOf(BEN, read.shares)]).toEqual([newer, []]);
    // One that belongs to a colony isn't lost either.
    expect(readRecruited({ ...SPIDER, owner: 'k:3' })?.owner).toBe('k:3');
  });
});

/** The keeper of all that alone, with Anna's spider and Ben beside it. */
function yard(shares?: Shares) {
  const heard: { readonly player: string; readonly ids: readonly string[]; readonly gone: readonly string[] }[] = [], anna: Owner = { ...ANNA, life: grownLife('a1', 'worker') }, ben: Owner = { ...BEN, life: grownLife('a2', 'worker') };
  const tamer = new Tamer({
    wild: new Wilds(), settings: () => DEFAULT_SETTINGS, most: () => 10, holds: () => null, eaten: () => {}, leaves: () => {}, trusts: () => {}, won: () => {}, no: () => {},
    hers: (player, all, gone) => void heard.push({ player, ids: all.map(({ id }) => id), gone }),
  });
  tamer.open({ recruited: [{ ...SPIDER, ...(shares === undefined ? {} : { shares }) }] });
  const says = (her: Owner, command: Partial<Command>, ms = 0) => new Commander().give(her.id, v3(), { who: 'creatures', far: 'normal', ...command }, tamer.hearers(her, ms), 0).obeyed;
  for (const { life } of [anna, ben]) life.crop.push({ kind: 'honeydew', amount: 200 });
  return { tamer, heard, anna, ben, says, one: tamer.find('o:1')! };
}

describe('the host', () => {
  it('lets nobody but its owner do anything with an animal nothing is written of', () => {
    const { tamer, heard, anna, ben, says, one } = yard(), was = JSON.stringify(one);
    expect([says(ben, { order: 'stay' }).no, says(ben, { who: 'one', one: 'o:1', order: 'stay' }).no]).toEqual(['You have no creatures of your own yet', 'It doesn’t listen to you']);
    expect([tamer.feeds(ben, { who: 'o:1', generation: 0, gives: DROP, well: true }, 0), tamer.names(ben, 'o:1', 'Mine', 0), tamer.trains(ben, 'o:1', { bite: 1 }, 0), tamer.anew(ben, 'o:1', 0), tamer.frees(ben, 'o:1', 0), tamer.allows(ben, 'o:1', 'withdraw', 0), tamer.fighter('o:1', ben.player), tamer.doer(ben, 'o:1')])
      .toEqual([false, false, 'You can’t do that now', 'There is nothing to take back', false, null, null, null]);
    expect([JSON.stringify(one), heard]).toEqual([was, []]);
    // And she everything.
    expect([says(anna, { order: 'stay' }).creatures, tamer.feeds(anna, { who: 'o:1', generation: 0, gives: DROP, well: true }, 0), tamer.names(anna, 'o:1', 'Leggy', 0), tamer.trains(anna, 'o:1', { bite: 1 }, 0), tamer.allows(anna, 'o:1', 'withdraw', 0)?.name]).toEqual([1, true, true, '', 'Leggy']);
  });

  it('lets whoever may command it command it and no more, and its owner hears of all that is done with it', () => {
    const { tamer, heard, ben, says, one } = yard({ may: { command: ['a2'] }, lent: [{ to: 'a2', what: ['feed', 'name'], until: 1000 }] });
    expect([says(ben, { order: 'stay' }).creatures, one.told?.duty, one.told?.by]).toEqual([1, 'stay', 'a2']);
    tamer.tellOwners(new Set(['o:1']), 0);
    expect([tamer.names(ben, 'o:1', 'Leggy', 0), tamer.feeds(ben, { who: 'o:1', generation: 0, gives: DROP, well: true }, 0), one.life.food > 0.4]).toEqual([true, true, true]);
    // Ben's phone is never told that it is his: it would go and walk it.
    expect(heard.map(({ player }) => player)).toEqual(['p-anna01', 'p-anna01', 'p-anna01']);
    expect([tamer.names(ben, 'o:1', 'Late', 1000), tamer.trains(ben, 'o:1', { bite: 1 }, 0), tamer.allows(ben, 'o:1', 'withdraw', 0), tamer.frees(ben, 'o:1', 0), tamer.fighter('o:1', ben.player), tamer.doer(ben, 'o:1')]).toEqual([false, 'You can’t do that now', null, false, null, null]);
    // What was lent is over, and is written down no more.
    tamer.tidy(1000);
    expect([one.shares, heard.length]).toEqual([{ may: { command: ['a2'] } }, 4]);
  });

  it('ends what was lent until she leaves when she does, and when a world is opened', () => {
    const until: Shares = { lent: [{ to: 'a2', what: ['command'], until: null }] };
    // Opened: nobody is here yet.
    expect(yard(until).one).not.toHaveProperty('shares');
    const { tamer, one } = yard();
    one.shares = until;
    expect([tamer.left('a3', 0), tamer.left('a2', 0), tamer.left('a2', 0), 'shares' in one]).toEqual([false, true, false, false]);
  });
});

// ---- In a room ---------------------------------------------------------------------------------------------

beforeAll(makeBodies);
const FIELD = world(START.wx + 700, START.wz + 700);
type Inner = { tamer: Tamer; wild: Wilds; settings: never };
const inner = (w: Wilderness): Inner => w.host as unknown as Inner;

/** Two players side by side, and a wolf spider that is Anna's between them. */
async function together(): Promise<{ readonly w: Wilderness; readonly anna: Field; readonly ben: Field; readonly one: Recruited }> {
  const w = new Wilderness(), anna = w.field('p-player0'), ben = w.field('p-player1');
  await w.goes(600);
  w.puts(anna, beside(FIELD, 0));
  w.puts(ben, beside(FIELD, 1.5));
  await w.goes(1200);
  const i = inner(w), { name } = seatAt('wolf-spider', anna.body.at, 3);
  i.tamer.wins(w.member(anna) as never, i.wild.who(name, i.settings)!, 1, 0);
  const one = i.tamer.of('p-player0')[0];
  one.at = v3(anna.body.at.wx, anna.body.height, anna.body.at.wz);
  await w.goes(400);
  return { w, anna, ben, one };
}

describe('in a room', () => {
  it('Ben can do nothing with Anna’s, and with what she shares just that. It is saved with the room, and nobody’s own id goes over the wire', async () => {
    const { w, anna, ben, one } = await together(), idOfBen = ben.phone.link.me, thing = nameOf(1, Math.floor(ben.body.at.wx / 16), Math.floor(ben.body.at.wz / 16), 3);
    ben.phone.link.ask({ ask: 'bag', does: 'in', thing, mg: 0.5, look: LOOK.stone });
    await w.goes(300);
    const tries = async (): Promise<void> => {
      ben.phone.link.ask({ ask: 'names', who: 'o:1', name: 'Bens' });
      ben.phone.link.ask({ ask: 'bag', does: 'gives', names: [thing], with: 'o:1' });
      ben.phone.link.ask({ ask: 'frees', who: 'o:1' });
      ben.phone.link.order({ who: 'one', one: 'o:1', order: 'stay', far: 'normal' });
      await w.goes(500);
    }, was = one.name;
    await tries();
    expect([one.name, one.bag, one.told?.duty, inner(w).tamer.of('p-player0').length]).toEqual([was, undefined, 'follow', 1]);
    one.shares = { may: { name: [idOfBen], deposit: [idOfBen], command: [idOfBen] } };
    await tries();
    expect([one.name, one.bag?.map(({ name }) => name), one.told?.duty, inner(w).tamer.of('p-player0').length]).toEqual(['Bens', [thing], 'stay', 1]);
    // Her phone knows all of that, and his doesn't take it for his.
    expect([anna.phone.link.hers.of('o:1')?.name, anna.phone.link.hers.of('o:1')?.shares, ben.phone.link.hers.now ?? []]).toEqual(['Bens', one.shares, []]);
    expect(JSON.stringify(anna.phone.link.hers.now)).not.toContain('p-player1');
    const saved = JSON.parse(JSON.stringify(w.host.save(w.t))) as Parameters<typeof toPieces>[0];
    expect((fromPieces(new Map(Object.entries(toPieces(saved, () => true, true)))) as typeof saved).recruited).toEqual([expect.objectContaining({ id: 'o:1', owner: 'p-player0', shares: one.shares })]);
  }, 120_000);

  it('what he was lent until he leaves is over when he has left', async () => {
    const { w, ben, one } = await together();
    one.shares = { may: { feed: ['team'] }, lent: [{ to: ben.phone.link.me, what: ['command'], until: null }] };
    ben.phone.link.close();
    await w.goes(1500);
    expect(one.shares).toEqual({ may: { feed: ['team'] } });
  }, 120_000);
});
