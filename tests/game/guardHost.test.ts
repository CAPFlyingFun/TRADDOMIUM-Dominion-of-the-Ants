/** Who goes with a young one, as the host keeps it: when they come, that nobody gets a second set, what happens to one who is lost, and whom they may go for. */
import { describe, expect, it } from 'vitest';
import { newWirePose, STEPS_PER_CM } from '../../src/game/net/pose';
import { GUARD_NUMBERS, calledBy, guardName, guardPartsOf, isGuard, untilBy, wantedBy, type GuardReport } from '../../src/game/guard/contract';
import { Escort, readGuardState, type Ward } from '../../src/game/guard/Escort';
import { Quarrels } from '../../src/game/guard/rules';
import { Keeper } from '../../src/game/life/Keeper';
import { startOf } from '../../src/game/life/growth';
import { sortOf } from '../../src/game/life/names';
import { readGuards, writeGuards } from '../../src/game/net/protocol';
import { DEFAULT_SETTINGS, type WorldSettings } from '../../src/game/settings';

const keeper = new Keeper({ happened: () => {}, tell: () => {}, source: () => {} });
const at = (x: number, z = 0) => ({ ...newWirePose(), x: Math.round(x * STEPS_PER_CM), z: Math.round(z * STEPS_PER_CM) });
const JUVENILE = startOf('juvenile'), SUBADULT = startOf('subadult');
const ward = (growth: number, more: Partial<Ward> = {}): Ward => ({ growth, pose: at(0), out: true, arrived: false, ...more });
const says = (n: number, x: number, doing: GuardReport['doing'] = 'escorts'): GuardReport => ({ n, doing, stamina: 0.8, pose: at(x) });
/** So many seconds, a quarter at a time, as the host does it at the most. */
function live(e: Escort, seconds: number, w: Ward, settings: WorldSettings = DEFAULT_SETTINGS): void {
  e.home = 'n:0';
  for (let t = 0; t < seconds; t += 0.25) e.pass(0.25, w, settings, keeper);
}
const kinds = (e: Escort): string[] => e.guards.map((g) => g.ant).sort();
const DAY = { ...DEFAULT_SETTINGS };

describe('who they are', () => {
  it('have names that say whose they are, and are called differently', () => {
    expect(guardPartsOf(guardName('a3', 2))).toEqual({ owner: 'a3', n: 2 });
    for (const no of ['g:a3', 'g:a3:0', 'g:3:1', 'c:n:0:1', 'a3', '', null, 7]) expect(isGuard(no)).toBe(false);
    expect(sortOf('g:a12:3')).toBe('guard');
    for (const owner of ['a1', 'a7', 'a300']) expect(new Set(Array.from({ length: 24 }, (_, i) => calledBy(owner, i + 1))).size).toBe(24);
  });

  it('are two workers and a soldier until she is Sub-adult, or what the world says', () => {
    expect(wantedBy(DEFAULT_SETTINGS)).toEqual(['worker', 'worker', 'soldier']);
    expect(wantedBy({ guardWorkers: 0, guardMajors: 2 })).toEqual(['soldier', 'soldier']);
    expect(untilBy(DEFAULT_SETTINGS)).toBe(SUBADULT);
    expect(untilBy({ guardUntil: 4 })).toBe(1);
  });

  it('go over the wire and back', () => {
    const all = [says(1, 3), { ...says(65_000, -40, 'fights'), stamina: 0 }];
    const own = readGuards(writeGuards(null, 1234, all))!, seen = readGuards(writeGuards('a70000', 1234, all.map((g, i) => ({ ...g, ant: i === 0 ? 'worker' as const : 'soldier' as const }))))!;
    expect(own.owner).toBeNull();
    expect(seen).toMatchObject({ owner: 'a70000', ms: 1234 });
    expect(seen.guards.map((g) => [g.n, g.ant, g.doing, g.pose.x])).toEqual([[1, 'worker', 'escorts', all[0].pose.x], [65_000, 'soldier', 'fights', all[1].pose.x]]);
    expect(readGuards(writeGuards('a5', 0, []))).toMatchObject({ owner: 'a5', guards: [] });
    expect(readGuards(new Uint8Array([8, 0, 0, 0, 0, 1]))).toBeNull();
    expect(readGuards(writeGuards(null, 0, Array.from({ length: 9 }, (_, i) => says(i + 1, 0))))).toBeNull();
  });
});

describe('when they come and go', () => {
  it('is from Juvenile to Sub-adult, and for nobody else', () => {
    for (const [growth, many] of [[0, 0], [JUVENILE - 0.01, 0], [JUVENILE, 3], [0.6, 3], [SUBADULT, 0], [1, 0]] as const) {
      const e = new Escort('a1');
      live(e, 2, ward(growth));
      expect(e.guards).toHaveLength(many);
    }
  });

  it('is with her if she has only just come into the world, and otherwise from the nest', () => {
    const [a, b] = [new Escort('a1'), new Escort('a2')];
    live(a, 1, ward(0.3, { arrived: true }));
    live(b, 1, ward(0.3));
    expect(new Set(a.guards.map((g) => g.comes))).toEqual(new Set(['beside']));
    expect(new Set(b.guards.map((g) => g.comes))).toEqual(new Set(['home']));
  });

  it('is not in the tutorial anthill: they wait outside, the same three', () => {
    const e = new Escort('a1');
    live(e, 5, ward(0.3, { out: false }));
    expect(e.guards).toHaveLength(0);
    live(e, 1, ward(0.3));
    const names = e.guards.map((g) => g.id);
    e.report([says(1, 2)], at(0), 1, null);
    live(e, 60, ward(0.3, { out: false }));
    live(e, 1, ward(0.3));
    expect(e.guards.map((g) => g.id)).toEqual(names);
    expect(e.guards.every((g) => !g.placed && g.comes === 'beside')).toBe(true);
  });

  it('ends when she is grown enough: they go on foot, and not while there is a fight', () => {
    const e = new Escort('a1');
    live(e, 1, ward(0.7));
    e.report([1, 2, 3].map((n) => says(n, n)), at(0), 1, null);
    live(e, 1, ward(SUBADULT));
    expect(e.state).toBe('leaving');
    expect(e.tell(() => []).every((g) => g.leaves)).toBe(true);
    // One has got a long way off, but there was a fight a moment ago.
    e.report([says(1, 800, 'returns'), says(2, 3, 'fights')], at(0), 100, null);
    live(e, 5, ward(SUBADULT));
    expect(e.guards).toHaveLength(3);
    live(e, GUARD_NUMBERS.calm, ward(SUBADULT));
    expect(e.guards.map((g) => g.n)).toEqual([2, 3]);
    e.report([says(2, 800, 'returns'), says(3, 801, 'returns')], at(0), 100, null);
    live(e, 1, ward(SUBADULT));
    expect(e.guards).toHaveLength(0);
    expect(e.state).toBe('none');
    live(e, 600, ward(0.9));
    expect(e.guards).toHaveLength(0);
  });

  it('goes by the world’s settings as they are changed', () => {
    const e = new Escort('a1');
    live(e, 1, ward(0.3));
    e.report([1, 2, 3].map((n) => says(n, n)), at(0), 1, null);
    live(e, 1, ward(0.3), { ...DAY, guardWorkers: 3, guardMajors: 0 });
    expect(e.guards.filter((g) => !g.leaves).map((g) => g.ant)).toEqual(['worker', 'worker', 'worker']);
    expect(e.guards.find((g) => g.ant === 'soldier')!.leaves).toBe(true);
    live(e, 1, ward(SUBADULT), { ...DAY, guardUntil: 4 });
    expect(e.state).toBe('with');
  });
});

describe('one who is lost', () => {
  const begun = (settings = DAY): Escort => {
    const e = new Escort('a1');
    live(e, 1, ward(0.3), settings);
    e.report([1, 2, 3].map((n) => says(n, n)), at(0), 1, null);
    return e;
  };

  it('can be hurt and beaten, lies there for a while, and nobody takes her place during a fight', () => {
    const e = begun(), soldier = e.guards.find((g) => g.ant === 'soldier')!;
    expect(e.hurt(soldier.n, 5)).toBe(false);
    expect(soldier.life.health).toBeLessThan(1);
    expect(soldier.life.health).toBeGreaterThan(0);
    // She mends by herself.
    const was = soldier.life.health;
    live(e, 20, ward(0.3));
    expect(soldier.life.health).toBeGreaterThan(was);
    expect(e.hurt(soldier.n, 1e6)).toBe(true);
    live(e, GUARD_NUMBERS.lies - 1, ward(0.3));
    expect(e.guards).toHaveLength(3);
    live(e, 2, ward(0.3));
    expect(kinds(e)).toEqual(['worker', 'worker']);
    live(e, DAY.guardReplaced * 60 - 10, ward(0.3));
    expect(e.guards).toHaveLength(2);
    e.report([says(1, 1, 'fights')], at(0), 1, null);
    live(e, 20, ward(0.3));
    expect(e.guards).toHaveLength(2);
    e.report([says(1, 1)], at(0), 1, null);
    live(e, 20, ward(0.3));
    const next = e.guards.find((g) => g.ant === 'soldier')!;
    expect(next).toMatchObject({ comes: 'home', placed: false, n: 4 });
    expect(next.id).not.toBe(soldier.id);
  });

  it('is not replaced at all where the world says so', () => {
    const never = { ...DAY, guardReplaced: 0 }, e = begun(never);
    e.hurt(1, 1e6);
    live(e, 3600, ward(0.3), never);
    expect(e.guards).toHaveLength(2);
    // Until it says something else.
    live(e, 601, ward(0.3));
    expect(e.guards).toHaveLength(3);
  });

  it('may have lost her way: after as long somebody else sets out', () => {
    const e = begun();
    e.report([says(1, GUARD_NUMBERS.lost + 200)], at(0), 1000, null);
    live(e, DAY.guardReplaced * 60 - 5, ward(0.3));
    expect(e.guards.map((g) => g.n)).toEqual([1, 2, 3]);
    live(e, 10, ward(0.3));
    expect(e.guards.map((g) => g.n)).toEqual([2, 3, 4]);
  });

  it('never starves, and is as tired as she was', () => {
    const e = begun();
    e.report([{ ...says(1, 1), stamina: 0.2 }], at(0), 1, null);
    live(e, 7200, ward(0.3));
    for (const g of e.guards) expect(Math.min(g.life.food, g.life.water)).toBeGreaterThanOrEqual(GUARD_NUMBERS.least);
    expect(e.guards[0].life.stamina).toBe(0.2);
  });
});

describe('a journey', () => {
  it('those who are by her side go along, and nobody else', () => {
    const e = new Escort('a1');
    live(e, 1, ward(0.3));
    e.report([says(1, 3), says(2, 400), says(3, 2, 'fights')], at(0), 100, null);
    e.travels(at(0));
    expect(e.guards.map((g) => g.placed)).toEqual([false, true, true]);
  });

  it('what her phone still says of where they were before it puts nobody back there, in a world of her own as in a room', () => {
    for (const checks of [null, DAY]) {
      const e = new Escort('a1');
      live(e, 1, ward(0.3));
      e.report([1, 2, 3].map((n) => says(n, n)), at(0), 100, null);
      e.travels(at(0));
      e.report([1, 2, 3].map((n) => says(n, n)), at(3500), 0.1, checks);
      expect(e.guards.map((g) => g.placed)).toEqual([false, false, false]);
      e.report([1, 2, 3].map((n) => says(n, 3500 + n)), at(3500), 0.1, checks);
      expect(e.guards.map((g) => g.placed)).toEqual([true, true, true]);
    }
  });
});

describe('written down and read again', () => {
  it('is the same three, as hurt, as tired and where they were, and never one more', () => {
    const e = new Escort('a1');
    live(e, 1, ward(0.3));
    e.report([says(1, 3), says(2, 4), says(3, 5, 'fights')], at(0), 1, null);
    e.hurt(2, 10);
    e.hurt(1, 1e6);
    let saved = e.save();
    for (let i = 0; i < 5; i += 1) {
      const again = new Escort('a1');
      again.restore(JSON.parse(JSON.stringify(saved)));
      live(again, 0.25, ward(0.3, { arrived: true }));
      expect(again.guards.map((g) => g.n)).toEqual([1, 2, 3]);
      expect(again.guards[1].life.health).toBeCloseTo(e.guards[1].life.health, 2);
      expect(again.guards[0].down).toBeGreaterThanOrEqual(0);
      expect(again.guards.map((g) => g.pose.x)).toEqual(e.guards.map((g) => g.pose.x));
      expect(again.inDanger).toBe(true);
      saved = again.save();
    }
  });

  it('a wait is not over sooner because the game was closed', () => {
    const e = new Escort('a1');
    live(e, 1, ward(0.3));
    e.report([1, 2, 3].map((n) => says(n, n)), at(0), 1, null);
    e.hurt(1, 1e6);
    live(e, 100, ward(0.3));
    const again = new Escort('a1');
    again.restore(JSON.parse(JSON.stringify(e.save())));
    live(again, 400, ward(0.3, { arrived: true }));
    expect(again.guards).toHaveLength(2);
    live(again, 200, ward(0.3));
    expect(again.guards).toHaveLength(3);
  });

  it('that one was in somebody’s way is over by then, and an older version can still read her', () => {
    const e = new Escort('a1');
    live(e, 1, ward(0.3));
    e.report([1, 2, 3].map((n) => says(n, n, 'wards')), at(0), 1, null);
    expect(e.guards.map((g) => g.doing)).toEqual(['wards', 'wards', 'wards']);
    // As long as that lasts they are in a fight: nobody takes them along on a journey.
    e.travels(at(0));
    expect(e.guards.every((g) => g.placed)).toBe(true);
    expect(e.save()!.guards.map((g) => g.doing)).toEqual(['escorts', 'escorts', 'escorts']);
    const told = e.tell(() => ['a2'], ['a2', 'g:a2:1']);
    for (const one of JSON.parse(JSON.stringify(told)) as unknown[]) expect(readGuardState(one)).toMatchObject({ doing: 'wards', foes: ['a2'], wards: ['a2', 'g:a2:1'] });
    expect(e.tell(() => []).every((g) => g.foes === undefined && g.wards === undefined)).toBe(true);
  });

  it('nonsense is nobody, and somebody else’s guardian isn’t hers', () => {
    for (const raw of [null, 7, 'x', [], { state: 'with', guards: 'x', posts: 3, made: -4 }]) {
      const e = new Escort('a1');
      e.restore(raw);
      expect(e.guards).toHaveLength(0);
    }
    const e = new Escort('a1'), other = new Escort('a2');
    live(e, 1, ward(0.3));
    other.restore(e.save());
    expect(other.guards).toHaveLength(0);
    expect(readGuardState({ n: 1, ant: 'worker', doing: 'escorts' })).toBeNull();
    expect(new Escort('a9').save()).toBeNull();
  });
});

describe('whom they may go for', () => {
  const G = (owner: string, n = 1): string => guardName(owner, n), { licenceEnds, wary, forgets } = GUARD_NUMBERS.quarrel;

  it('is whoever has attacked her or one of them, and nobody who has done nothing', () => {
    const q = new Quarrels();
    expect(q.foesOf(G('a1'), 0)).toEqual([]);
    q.struck('a2', 'a1', 1000);
    for (const n of [1, 2, 3]) expect(q.foesOf(G('a1', n), 1000)).toEqual(['a2']);
    // Not her attacker's guardians, who have done nothing, and not a stranger.
    expect(q.foesOf(G('a3'), 1000)).toEqual([]);
    q.struck('a4', G('a1', 2), 2000);
    expect(q.foesOf(G('a1', 1), 2000)).toEqual(['a4', 'a2']);
  });

  it('is nobody when she began it herself, but whoever is struck may strike back', () => {
    const q = new Quarrels();
    q.struck('a1', 'a2', 0);
    q.struck('a2', 'a1', 500);
    expect(q.foesOf(G('a1', 1), 500)).toEqual([]);
    // Those of the one she attacked defend her against her.
    expect(q.foesOf(G('a2', 1), 500)).toEqual(['a1']);
    q.struck(G('a2', 1), G('a1', 3), 900);
    expect(q.foesOf(G('a1', 3), 900)).toEqual([G('a2', 1)]);
    expect(q.foesOf(G('a1', 1), 900)).toEqual([]);
  });

  it('is nobody, however late he answers, when she began it: it stays one fight until there have been ten minutes of peace', () => {
    for (const late of [1, 11, 61, 300, forgets - 1]) {
      const q = new Quarrels(), t = late * 1000;
      q.struck('a1', 'a2', 0);
      expect(q.foesOf(G('a2'), 0)).toEqual(['a1']);
      q.struck('a2', 'a1', t);
      expect(q.foesOf(G('a1'), t)).toEqual([]);
      // And they don't stand in his way either.
      expect(q.wardsOff(G('a1'), t)).toEqual([]);
    }
    const q = new Quarrels(), later = forgets * 1000 + 1;
    q.struck('a1', 'a2', 0);
    expect(q.isIn('a1', 1000)).toBe(true);
    expect(q.isIn('a1', later)).toBe(false);
    // Now it is he who begins.
    q.struck('a2', 'a1', later);
    expect(q.foesOf(G('a1'), later)).toEqual(['a2']);
    expect(q.foesOf(G('a2'), later)).toEqual([]);
    q.forget('a1');
    expect(q.foesOf(G('a1'), later)).toEqual([]);
  });

  it('ends ten seconds after he has stopped, and they still stand in his way for a minute', () => {
    const q = new Quarrels(), end = licenceEnds * 1000, far = wary * 1000;
    q.struck('a2', 'a1', 0);
    expect([q.foesOf(G('a1'), end), q.foesOf(G('a1'), end + 1)]).toEqual([['a2'], []]);
    expect([q.wardsOff(G('a1'), end + 1), q.wardsOff(G('a1'), far), q.wardsOff(G('a1'), far + 1)]).toEqual([['a2'], ['a2'], []]);
    // Each blow of his is good for another ten seconds, and one of hers for none.
    q.struck('a2', 'a1', 100_000);
    q.struck('a1', 'a2', 105_000);
    expect(q.foesOf(G('a1'), 109_000)).toEqual(['a2']);
    expect(q.foesOf(G('a1'), 111_000)).toEqual([]);
  });

  it('is nobody when he has stopped and she goes on with it, until she lets him be and he comes back', () => {
    const q = new Quarrels(), pause = licenceEnds * 1000 + 1;
    let t = 0;
    const blow = (by: string, whom: string, after = 100): number => (q.struck(by, whom, t += after), t);
    blow('a2', 'a1', 0);
    // A guardian who bites a moment too late has not made it hers.
    blow(G('a1', 2), 'a2', pause);
    expect(q.foesOf(G('a1'), blow('a2', 'a1'))).toEqual(['a2']);
    // Now she goes for him, who has long stopped, and he answers.
    blow('a1', 'a2', pause);
    for (let i = 0; i < 5; i += 1) {
      expect(q.foesOf(G('a1'), blow('a2', 'a1', 3000))).toEqual([]);
      blow('a1', 'a2', 3000);
    }
    // For what he did before they stand in his way all the same, and nobody's guardians do that for him.
    expect([q.wardsOff(G('a1'), t), q.wardsOff(G('a2'), t), q.foesOf(G('a2'), t)]).toEqual([['a2'], [], []]);
    // One who is struck herself may strike back, and that ends as soon.
    blow('a2', G('a1', 1));
    expect([q.foesOf(G('a1', 1), t), q.foesOf(G('a1', 2), t), q.foesOf(G('a1', 1), t + pause)]).toEqual([['a2'], [], []]);
    // She has let him be, and here he is again.
    expect(q.foesOf(G('a1'), blow('a2', 'a1', pause))).toEqual(['a2']);
    // Whoever began it has nobody's help in it, however often it begins again.
    blow('a1', 'a2', pause);
    expect([q.foesOf(G('a2'), t), q.wardsOff(G('a2'), t)]).toEqual([[], []]);
  });

  it('nor can she bite and step back behind them: what he only answers doesn’t put them in his way again', () => {
    const q = new Quarrels(), G1 = G('a1'), pause = licenceEnds * 1000 + 1;
    q.struck('a2', 'a1', 0);
    // He has stopped. She goes on with it for two minutes, and he answers every time.
    for (let t = pause; t < 120_000; t += 4000) {
      q.struck('a1', 'a2', t);
      q.struck('a2', 'a1', t + 1000);
      expect(q.foesOf(G1, t + 1000)).toEqual([]);
      expect(q.wardsOff(G1, t + 1000)).toEqual(t + 1000 <= wary * 1000 ? ['a2'] : []);
    }
    // She lets him be, and he comes back: that is no answer any more, whatever a guardian of hers has done meanwhile.
    q.struck('a2', G('a1', 2), 121_000);
    q.struck(G('a1', 2), 'a2', 126_000);
    expect(q.wardsOff(G1, 126_000)).toEqual([]);
    q.struck('a2', 'a1', 132_000);
    expect([q.wardsOff(G1, 132_000), q.foesOf(G1, 132_000)]).toEqual([['a2'], ['a2']]);
  });

  it('defends her as long as it is one fight, however often she bites back', () => {
    const q = new Quarrels(), G1 = G('a1');
    for (let t = 0; t < 200_000; t += 6000) {
      q.struck('a2', 'a1', t);
      q.struck('a1', 'a2', t + 3000);
      expect([q.foesOf(G1, t + 3000), q.wardsOff(G1, t + 3000)]).toEqual([['a2'], ['a2']]);
    }
  });

  it('is an animal whoever began it, for as long as it goes on', () => {
    const q = new Quarrels(), SPIDER = 'i:spider:1.1.0';
    q.struck('a1', SPIDER, 0);
    expect([q.foesOf(G('a1'), 1000), q.wardsOff(G('a1'), 1000)]).toEqual([[SPIDER], [SPIDER]]);
    q.struck(SPIDER, G('a1', 3), 30_000);
    expect([q.foesOf(G('a1'), 90_000), q.foesOf(G('a1'), 90_001)]).toEqual([[SPIDER], []]);
  });

  it('is no army: friends of hers who weren’t attacked keep theirs out of it', () => {
    const q = new Quarrels();
    q.struck('a9', 'a1', 0);
    expect(q.foesOf(G('a1'), 0)).toEqual(['a9']);
    for (const friend of ['a2', 'a3']) expect(q.foesOf(G(friend), 0)).toEqual([]);
    // And three who fall upon one have nobody's guardians with them.
    const r = new Quarrels();
    for (const a of ['a1', 'a2', 'a3']) r.struck(a, 'a9', 0);
    for (const a of ['a1', 'a2', 'a3']) expect(r.foesOf(G(a), 0)).toEqual([]);
  });

  it('is an animal whoever began it', () => {
    const q = new Quarrels(), worm = 'i:earthworm:1.-2.3';
    q.struck('a1', worm, 0);
    expect(q.foesOf(G('a1'), 0)).toEqual([worm]);
    // Those who go with the same player are never at each other.
    q.struck(G('a1', 1), G('a1', 2), 0);
    q.struck('a1', G('a1', 2), 0);
    expect(q.foesOf(G('a1', 2), 0)).toEqual([worm]);
  });
});
