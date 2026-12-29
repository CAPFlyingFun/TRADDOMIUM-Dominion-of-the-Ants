/** Who gets how much of an animal's XP: by what she did, seen by the host, and never for standing by. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import type { Deed, Target } from '../../src/game/abilities/deeds';
import { mateName } from '../../src/game/colony/contract';
import { ANT_KINDS } from '../../src/game/ants/kinds';
import { biteOf } from '../../src/game/fight/prey';
import { readHappened, type Happened } from '../../src/game/life/happenings';
import { insectName } from '../../src/game/life/names';
import { Merits, MERIT_NUMBERS, type Doer, type Merit, type Stands } from '../../src/game/merit/Merits';
import { wordsFor } from '../../src/game/merit/words';
import { newWirePose, STEPS_PER_CM } from '../../src/game/net/pose';
import { DEFAULT_SETTINGS, SETTING_SPECS, type WorldSettings } from '../../src/game/settings';
import { beingOf } from '../../src/game/wild/being';
import { xpOf } from '../../src/game/wild/numbers';
import { groundHeight, Room, type Phone } from './netRig';

const WORM = insectName('earthworm', 9, -4, 1), HERE = world(100, 200);
const anna: Doer = { id: 'a1', kind: 'player' }, ben: Doer = { id: 'a2', kind: 'player' }, mate: Doer = { id: 'c:n:0:1', kind: 'nestmate' }, guard: Doer = { id: 'g:a1:1', kind: 'guardian' }, tamed: Doer = { id: 't:a1:1', kind: 'tamed' };
const by: Stands = { at: HERE, idle: 0 }, sec = 1000;

/** What each of them did, and then it is dead, at `end` seconds. */
function fight(does: (m: Merits) => void, { end = 30, stands = {}, asks = anna, settings = {}, m = new Merits() }: { end?: number; stands?: Record<string, Stands | null>; asks?: Doer; settings?: Partial<WorldSettings>; m?: Merits } = {}): Record<string, Merit> {
  does(m);
  return Object.fromEntries(m.settle(WORM, asks, end * sec, { ...DEFAULT_SETTINGS, ...settings }, (id) => (id in stands ? stands[id] : by)).map((p) => [p.id, p]));
}
/** So many bites a second apart, up to `until` seconds. */
const bites = (m: Merits, who: Doer, many: number, points = 5, until = 28): void => {
  for (let i = 0; i < many; i += 1) m.bit(who, WORM, points, HERE, (until - many + 1 + i) * sec);
};
/** She hangs on it from then till then, and does so much a second meanwhile. */
const hangs = (m: Merits, who: Doer, from: number, until: number, points = 0): void => {
  for (let t = from; t < until; t += 0.1) m.held(who, WORM, 0.1, HERE, t * sec, points * 0.1);
};
const got = ({ way, percent }: Merit): [string, number] => [way, percent];

describe('what taking part is worth', () => {
  it('is all of it for one she brought down herself, alone or doing the most of it', () => {
    expect(got(fight((m) => bites(m, anna, 20)).a1)).toEqual(['own', 100]);
    expect(got(fight((m) => (bites(m, anna, 20), hangs(m, mate, 20, 28, 4))).a1)).toEqual(['own', 100]);
    // Strong jaws need no three bites.
    expect(got(fight((m) => bites(m, anna, 1, 150)).a1)).toEqual(['own', 100]);
  });

  it('is all of it for fighting beside others, whoever bit last', () => {
    const { a1 } = fight((m) => (bites(m, anna, 4, 5), hangs(m, guard, 5, 29.9, 5)));
    expect([got(a1), a1.beside]).toEqual([['beside', 100], 'guardian']);
  });

  it('is all of it for holding on while others bite, and holding on to it alone is no fight', () => {
    const { a1 } = fight((m) => (hangs(m, anna, 15, 29), hangs(m, mate, 15, 29, 5)));
    expect([got(a1), a1.beside]).toEqual([['held', 100], 'nestmate']);
    expect(got(fight((m) => hangs(m, anna, 15, 29)).a1)).toEqual(['little', 25]);
    // A bite and a while of holding come to one.
    expect(got(fight((m) => (bites(m, anna, 2), hangs(m, anna, 24, 28), hangs(m, mate, 15, 29, 5))).a1)[1]).toBe(100);
  });

  it('is all of it for helping whoever fights, once anything can', () => {
    const { a1 } = fight((m) => {
      for (const t of [20, 22, 24, 26]) m.helped(anna, WORM, t * sec);
      hangs(m, mate, 15, 29, 5);
    });
    expect(got(a1)).toEqual(['helped', 100]);
  });

  it('is a quarter for calling and staying near, and for doing next to nothing', () => {
    expect(got(fight((m) => (m.called(anna, WORM, 2 * sec), hangs(m, mate, 15, 29, 5))).a1)).toEqual(['called', 25]);
    expect(got(fight((m) => (bites(m, anna, 1), hangs(m, mate, 5, 29, 5))).a1)).toEqual(['little', 25]);
  });

  it('is nothing for what guardians and nestmates bring down by themselves', () => {
    const { a1 } = fight((m) => hangs(m, guard, 5, 29, 5));
    expect([got(a1), a1.beside]).toEqual([['others', 0], 'guardian']);
  });

  it('is the world’s to say, each by itself, and the numbers are those in the data', () => {
    const does = (m: Merits): void => (bites(m, anna, 4, 5), hangs(m, guard, 5, 29, 5));
    expect(got(fight(does, { settings: { xpBeside: 60 } }).a1)).toEqual(['beside', 60]);
    const { own, beside, held, helped, called, others } = MERIT_NUMBERS.percent, { xpOwn, xpBeside, xpHeld, xpHelped, xpCalled, xpOthers } = DEFAULT_SETTINGS;
    expect([xpOwn, xpBeside, xpHeld, xpHelped, xpCalled, xpOthers]).toEqual([own, beside, held, helped, called, others]);
    expect([own, beside, held, helped, called, others]).toEqual([100, 100, 100, 100, 25, 0]);
    expect(SETTING_SPECS.filter((s) => s.group === 'merit' && s.live).length).toBe(6);
  });
});

describe('nobody gets it for standing by', () => {
  const alone = (m: Merits, from = 5, until = 29): void => hangs(m, guard, from, until, 5);

  it('nor who is away, or has put her phone down, or is dead', () => {
    const does = (m: Merits): void => (bites(m, anna, 4), alone(m));
    expect(got(fight(does, { stands: { a1: { at: world(100 + MERIT_NUMBERS.near + 5, 200), idle: 0 } } }).a1)).toEqual(['others', 0]);
    expect(got(fight(does, { stands: { a1: { at: HERE, idle: (MERIT_NUMBERS.idle + 1) * sec } } }).a1)).toEqual(['others', 0]);
    expect(got(fight(does, { stands: { a1: null } }).a1)).toEqual(['others', 0]);
    expect(got(fight((m) => (m.called(anna, WORM, 2 * sec), alone(m)), { stands: { a1: { at: HERE, idle: 60 * sec } } }).a1)).toEqual(['others', 0]);
  });

  it('what she did is worth less and less, and in the end nothing', () => {
    const then = (end: number): [string, number] => got(fight((m) => (bites(m, anna, 4, 5, 10), alone(m, 5, end - 1)), { end }).a1);
    expect(then(20)).toEqual(['beside', 100]);
    expect(then(130)).toEqual(['little', 25]);
    expect(then(10 + MERIT_NUMBERS.within + 5)).toEqual(['others', 0]);
  });

  it('calling pays once in a while and no more, however often she calls', () => {
    const m = new Merits(), falls = (n: number, end: number): [string, number] => {
      const on = insectName('earthworm', 9, -4, n);
      m.called(anna, on, (end - 20) * sec);
      m.held(guard, on, 5, HERE, (end - 2) * sec, 100);
      return got(m.settle(on, anna, end * sec, DEFAULT_SETTINGS, () => by).find((p) => p.id === 'a1')!);
    };
    expect([falls(1, 30), falls(2, 120), falls(3, 400), falls(4, 30 + DEFAULT_SETTINGS.xpCalledEvery * 60 + 1)]).toEqual([['called', 25], ['others', 0], ['others', 0], ['called', 25]]);
  });

  it('and no animal is paid for twice', () => {
    const m = new Merits(), does = (): void => bites(m, anna, 6);
    expect([got(fight(does, { m }).a1), got(fight(does, { m }).a1)]).toEqual([['own', 100], ['others', 0]]);
  });
});

describe('several at one', () => {
  it('each gets hers by her own part, and nobody less because of the others', () => {
    const all = fight((m) => {
      bites(m, anna, 6, 5);
      hangs(m, ben, 12, 28);
      hangs(m, mate, 10, 29, 6);
      hangs(m, tamed, 20, 29, 3);
      m.called({ id: 'a3', kind: 'player' }, WORM, 5 * sec);
    });
    expect(Object.fromEntries(Object.values(all).map((p) => [p.id, [p.kind, ...got(p)]]))).toEqual({
      a1: ['player', 'beside', 100], a2: ['player', 'held', 100], a3: ['player', 'called', 25],
      // By name and by kind: it is for whoever pays to say who can learn from it.
      [mate.id]: ['nestmate', 'own', 100], [tamed.id]: ['tamed', 'held', 100],
    });
  });

  it('a call about nothing in particular is about what she was at', () => {
    expect(got(fight((m) => {
      bites(m, anna, 1, 5, 3);
      m.called(anna, '', 4 * sec);
      hangs(m, mate, 15, 29, 5);
    }).a1)).toEqual(['called', 25]);
  });
});

describe('the host sees for itself', () => {
  // What there is to learn from this very worm, by its size and its level (`wild/`).
  const NEST = 'n:0', all = xpOf(beingOf(WORLD_SEED, WORM, 0, DEFAULT_SETTINGS)!), worth = Math.round(all);
  async function hunt(): Promise<{ room: Room; her: Phone; heard: Extract<Happened, { what: 'felled' }>[]; xp: () => number; does: (id: 'bite' | 'grip', deed: Deed, place: number) => void; helps: (deed: Deed, n?: number) => void; fell: () => Promise<void> }> {
    const room = new Room({ alone: true }), her = room.phone('p-her'), heard: Extract<Happened, { what: 'felled' }>[] = [];
    await room.run(2500);
    her.link.mates.offer(NEST);
    her.link.happenings.on('felled', (h) => heard.push(h));
    await room.run(100);
    const target = (place: number): Target => ({ on: WORM, place, at: [her.body!.at.wx, groundHeight(her.body!.at), her.body!.at.wz] });
    // Nestmates beside her, as her phone has them.
    const pose = newWirePose();
    Object.assign(pose, { x: Math.round(her.body!.at.wx * STEPS_PER_CM), z: Math.round(her.body!.at.wz * STEPS_PER_CM), height: Math.round(groundHeight(her.body!.at) * STEPS_PER_CM) });
    her.link.mates.tell([1, 2, 3].map((n) => ({ n, doing: 'fights' as const, pose })));
    await room.run(200);
    return {
      room, her, heard, xp: () => her.link.life.xp,
      does: (id, deed, place) => her.link.ask({ ask: 'ability', id, does: deed, target: target(place), stamina: 1 }),
      helps: (deed, n = 1) => her.link.mates.ask(mateName(NEST, n), { ask: 'ability', id: 'grip', does: deed, target: target(10 + 6 * n), stamina: 1 }),
      fell: async () => {
        her.link.ask({ ask: 'fell', prey: WORM });
        await room.run(300);
      },
    };
  }

  it('three bites beside her nestmates, and all of it is hers', async () => {
    const { room, heard, does, helps, fell } = await hunt();
    helps('does');
    helps('does', 2);
    for (let i = 0; i < 3; i += 1) {
      does('bite', 'does', 30);
      await room.run(900);
    }
    await room.run(12_000);
    await fell();
    expect(heard).toHaveLength(1);
    expect(heard[0]).toMatchObject({ xp: worth, why: 'beside', beside: 'nestmate' });
    // Dead is dead.
    await fell();
    expect(heard).toHaveLength(1);
  }, 60_000);

  it('she says she brought it down and nobody saw her do anything: nothing, and her quests hear of it all the same', async () => {
    const { heard, helps, room, fell, xp, her } = await hunt(), before = xp(), felled = her.link.profile.tally.felled;
    helps('does');
    await room.run(9000);
    await fell();
    expect(heard).toEqual([{ what: 'felled', who: her.link.me, prey: WORM, generation: 0, xp: 0, why: 'others', beside: 'nestmate' }]);
    await room.run(6000);
    expect([xp(), her.link.profile.tally.felled]).toEqual([before, felled + 1]);
  }, 60_000);

  it('she calls and stays: a quarter. She calls and puts her phone down: nothing, whatever her nestmates and her phone go on doing', async () => {
    for (const [waits, why, xp] of [[8000, 'called', Math.round(all / 4)], [(MERIT_NUMBERS.idle + 5) * sec, 'others', 0]] as const) {
      const { heard, helps, room, fell, her } = await hunt(), { at } = her.body!;
      her.link.mates.call({ x: at.wx, y: 0, z: at.wz }, WORM);
      await room.run(500);
      helps('does');
      await room.run(waits);
      // Her phone speaks for her nestmates all the while.
      helps('ends');
      helps('does');
      await room.run(200);
      await fell();
      expect(heard[0]).toMatchObject({ why, xp });
    }
  }, 60_000);

  it('a bite the host turned down is none', async () => {
    const { heard, helps, room, fell, her } = await hunt(), far = { on: WORM, place: 30, at: [her.body!.at.wx + 40, 0, her.body!.at.wz] as const };
    helps('does');
    for (let i = 0; i < 6; i += 1) {
      her.link.ask({ ask: 'ability', id: 'bite', does: 'does', target: far, stamina: 1 });
      await room.run(800);
    }
    await fell();
    expect(heard[0]).toMatchObject({ why: 'others', xp: 0 });
  }, 60_000);
});

describe('what she is told', () => {
  const says = (why: string, xp: number, beside?: string): string => Object.values(wordsFor({ what: 'felled', who: 'a1', prey: WORM, xp, why, ...(beside === undefined ? {} : { beside }) })).join(' ').trim();

  it('is what it was for, in a few words', () => {
    expect([says('own', 80), says('beside', 71, 'nestmate'), says('beside', 80, 'guardian'), says('held', 80, 'player'), says('called', 18), says('little', 20), says('others', 0, 'guardian')]).toEqual([
      'Earthworm brought down +80 XP', 'Fought beside your nestmates +71 XP', 'Fought beside your guardians +80 XP', 'Held it for your friends +80 XP', 'You called for help +18 XP', 'You did a little +20 XP', 'Your guardians brought down the earthworm',
    ]);
  });

  it('comes over the wire, and from a host that says nothing of it too', () => {
    const h = { what: 'felled', who: 'a1', prey: WORM, xp: 80, why: 'beside', beside: 'guardian' };
    expect(readHappened(h)).toEqual(h);
    expect(readHappened({ what: 'felled', who: 'a1', prey: WORM, xp: 80 })).toEqual({ what: 'felled', who: 'a1', prey: WORM, xp: 80 });
    // Which of those who ever sat in that seat it was may be left out, and is a number if it isn't.
    expect(readHappened({ ...h, generation: 3 })).toEqual({ ...h, generation: 3 });
    expect(readHappened({ ...h, generation: '3' })).toBeNull();
    expect(readHappened({ ...h, why: 7 })).toBeNull();
  });

  it('the points of a bite are the host’s own', () => {
    expect(biteOf({ kind: 'worker', growth: 1 })).toBe(12 * ANT_KINDS.worker.bite);
  });
});
