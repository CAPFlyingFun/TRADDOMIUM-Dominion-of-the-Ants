/** What she tells others to do (Joshua, 2026-12-28): who hears it, what each makes of it on the real ground, and what she does when it is done. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import type { Cause, Hunt } from '../../src/game/fight/contract';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { ORDERS, readAim, readCommand, readObeyed, readTold, type AimAt, type Command, type Obeyed, type Told } from '../../src/game/orders/contract';
import { Commander, type Hearer } from '../../src/game/orders/Commander';
import { doneWith, joins, NOBODY_TO_CARRY, NOTHING_TO_CARRY, toldNow, whyNot, whyNotShe, wordsOf } from '../../src/game/orders/rules';
import type { Vec3 } from '../../src/game/vec';
import { apart, heightAt, offHome, QUIET, Some, v3, type Player } from './guardRig';

const WORM = 'i:earthworm:1.1.1', worm = (at: Vec3 = v3()): AimAt => ({ sort: 'insect', name: WORM, title: 'Earthworm', at });
const leaf = (at: Vec3 = v3()): AimAt => ({ sort: 'thing', name: '1.2.3.4', title: 'Leaf scrap', at });
const spot = (at: Vec3): AimAt => ({ sort: 'spot', name: '', title: '', at });
const tell = (c: Partial<Command>): Command => ({ who: 'guardians', far: 'normal', ...c });

/** Somebody who may be told. */
function somebody(name: string, group: Hearer['group'], at: Vec3 = v3(), kind: Hearer['kind'] = 'worker'): Hearer & { told: Told | null } {
  const a = { name, called: name, group, kind, at, told: null as Told | null, tell: (told: Told | null): void => { a.told = told; } };
  return a;
}

describe('what an order comes to', () => {
  it('the target and who is told are two things: each needs what it needs, and says why not', () => {
    expect(whyNot(tell({ order: 'attack' }))).toMatch(/Point at/);
    expect(whyNot(tell({ order: 'attack', aim: worm() }))).toBe('');
    expect(whyNot(tell({ order: 'attack', aim: { ...worm(), sort: 'player' } }))).toMatch(/Players/);
    expect(whyNot(tell({ order: 'move' }))).toMatch(/ground/);
    expect(whyNot(tell({ order: 'knockout', aim: worm() }))).toBe('');
    expect(whyNot(tell({ order: 'knockout' }))).toMatch(/Point at/);
    for (const order of ['follow', 'stay', 'mine', 'gather', 'regroup', 'resume'] as const) expect(whyNot(tell({ order }))).toBe('');
  });

  it('a task leaves her duty as it was, and she goes back to it', () => {
    const she = { group: 'guardians' as const, told: null, at: v3(1, 2, 3) }, stays = toldNow(tell({ order: 'stay' }), she, 'p-a', 1)!;
    expect(stays).toMatchObject({ duty: 'stay', at: { x: 1, y: 2, z: 3 }, mode: 'assist' });
    const goes = toldNow(tell({ order: 'attack', aim: worm() }), { ...she, told: stays }, 'p-a', 2)!;
    expect(goes).toMatchObject({ duty: 'stay', at: { x: 1 }, task: { order: 'attack' } });
    expect(doneWith(goes, 1, 'guardians')).toBe(goes);
    expect(doneWith(goes, 2, 'guardians')).toEqual({ ...stays, no: 2 });
    // Another mode doesn't stop what she is doing.
    expect(toldNow({ who: 'guardians', mode: 'passive', far: 'far' }, { ...she, told: goes }, 'p-a', 3)).toMatchObject({ mode: 'passive', duty: 'stay', task: { order: 'attack' }, far: 'far' });
    // One of the colony has her own day again, one who goes with her keeps how she takes fights.
    expect(toldNow(tell({ order: 'resume' }), { ...she, group: 'colony', told: stays }, 'p-a', 4)).toBeNull();
    expect(toldNow(tell({ order: 'resume' }), { ...she, told: { ...stays, mode: 'passive' } }, 'p-a', 4)).toMatchObject({ duty: 'free', mode: 'passive' });
    expect(doneWith({ ...goes, duty: 'free' }, 2, 'colony')).toBeNull();
  });

  it('what is to be carried is one thing, and where to can be said when it is up', () => {
    expect([whyNot(tell({ order: 'carry' })), whyNot(tell({ order: 'carry', aim: spot(v3()) })), whyNot(tell({ order: 'carry', aim: leaf() }))]).toEqual([NOTHING_TO_CARRY, NOTHING_TO_CARRY, '']);
    const she = { group: 'colony' as const, told: null, at: v3(1, 0, 0) }, helps = toldNow(tell({ order: 'carry', aim: leaf(), mg: 24, food: true }), she, 'p-a', 1)!, move = tell({ order: 'move', aim: spot(v3(9, 0, 0)) }), gather = tell({ order: 'gather' });
    expect(helps).toMatchObject({ duty: 'free', task: { order: 'carry', aim: { name: '1.2.3.4' }, food: true } });
    expect(helps.task).not.toHaveProperty('to');
    const holds = { ...she, told: helps, carries: true };
    expect(toldNow(move, holds, 'p-a', 2)).toMatchObject({ duty: 'free', task: { order: 'carry', to: { x: 9, y: 0, z: 0 } } });
    expect(toldNow(gather, holds, 'p-a', 2)).toMatchObject({ duty: 'free', task: { order: 'carry', to: 'home' } });
    // Not in her jaws yet, or no food, or about something else, it is the order it always was.
    expect(toldNow(move, { ...holds, carries: false }, 'p-a', 2)).toMatchObject({ duty: 'stay', at: { x: 9 } });
    expect(toldNow(gather, { ...holds, told: toldNow(tell({ order: 'carry', aim: leaf(), mg: 24 }), she, 'p-a', 1) }, 'p-a', 2)?.task).toEqual({ order: 'gather' });
    expect(toldNow(tell({ order: 'gather', aim: { ...leaf(), name: '9.9.9.9' } }), holds, 'p-a', 2)?.task).toMatchObject({ order: 'gather', aim: { name: '9.9.9.9' } });
    // It has an end, and then she has her own day again, or goes on doing what she did.
    expect(doneWith(helps, 1, 'colony')).toBeNull();
    expect(doneWith({ ...helps, duty: 'follow' }, 1, 'colony')).toMatchObject({ duty: 'follow' });
    // A Soldier brings nothing home but what she has lifted already. An animal has no jaws for it.
    const her = { kind: 'soldier' as const, group: 'colony' as const, told: helps };
    expect([whyNotShe(gather, her, 'p-a'), whyNotShe(gather, { ...her, carries: true }, 'p-a')]).toEqual(['Only workers carry things home', '']);
    expect(whyNotShe(tell({ order: 'carry' }), { kind: null, group: 'creatures', told: null }, 'p-a')).toMatch(/can’t carry/);
  });

  it('in each mode she joins other fights, and what she was told is something else', () => {
    const all: readonly Cause[] = ['called', 'hers', 'ordered', 'prowls'], those = (mode: Told['mode']): readonly Cause[] => all.filter((why) => joins(mode, why));
    expect([those('passive'), those('defensive'), those('assist'), those('aggressive')]).toEqual([[], ['called'], ['called', 'hers'], all]);
  });

  it('is said in one line, with how many do it', () => {
    const said = (o: Partial<Obeyed>): string => wordsOf({ guardians: 0, colony: 0, creatures: 0, title: '', no: '', ...o });
    // An animal of hers is no she.
    expect([said({ order: 'move', creatures: 1, one: 'Dew' }), said({ order: 'resume', creatures: 1, one: 'Dew' }), said({ order: 'follow', creatures: 2 })]).toEqual(['Dew is on its way there', 'Dew does as it thinks best', '2 creatures following you']);
    expect(said({ order: 'attack', guardians: 3, title: 'Earthworm' })).toBe('3 guardians attacking Earthworm');
    expect(said({ order: 'attack', guardians: 3, title: 'Earthworm · level 150' })).toBe('3 guardians attacking Earthworm');
    expect(said({ order: 'follow', guardians: 1, one: 'Clover' })).toBe('Clover follows you');
    expect(said({ order: 'follow', guardians: 2, colony: 4 })).toBe('2 guardians and 4 nestmates following you');
    expect(said({ mode: 'passive', guardians: 3 })).toMatch(/^3 guardians: Passive/);
    expect(said({ order: 'follow' })).toMatch(/Nobody/);
    expect([said({ order: 'carry', guardians: 1, colony: 2, title: 'Leaf scrap' }), said({ order: 'carry', guardians: 1, one: 'Clover', title: 'Leaf scrap' }), said({ order: 'carry', title: 'Leaf scrap' })]).toEqual([
      '1 guardian and 2 nestmates coming to help carry the leaf scrap', 'Clover comes to help carry the leaf scrap', NOBODY_TO_CARRY,
    ]);
  });

  it('whatever comes over the wire is read or refused', () => {
    const command = tell({ order: 'attack', aim: worm(v3(1, 2, 3)) });
    expect(readCommand(JSON.parse(JSON.stringify(command)))).toEqual(command);
    for (const bad of [null, {}, { who: 'everybody', order: 'stay' }, { who: 'one', order: 'stay' }, { who: 'all', order: 'stay', mode: 'passive' }, { who: 'all' }, { who: 'all', order: 'move', aim: { sort: 'spot', name: '', title: '', at: { x: NaN, y: 0, z: 0 } } }]) expect(readCommand(bad)).toBeNull();
    const told: Told = { no: 4, by: 'p-a', mode: 'defensive', duty: 'stay', at: v3(1, 2, 3), task: { order: 'attack', aim: worm() }, far: 'far' };
    expect(readTold(JSON.parse(JSON.stringify(told)))).toEqual(told);
    expect(readTold({ ...told, mode: 'furious' })).toBeNull();
    const carry = tell({ order: 'carry', aim: leaf(v3(1, 2, 3)), mg: 24.3, food: true });
    expect(readCommand(JSON.parse(JSON.stringify(carry)))).toEqual(carry);
    expect(readCommand({ ...carry, mg: -4, food: 'yes' })).toEqual({ who: 'guardians', far: 'normal', order: 'carry', aim: leaf(v3(1, 2, 3)) });
    for (const to of [v3(1, 2, 3), 'home'] as const) {
      const carries: Told = { ...told, task: { order: 'carry', aim: leaf(), food: true, to } };
      expect(readTold(JSON.parse(JSON.stringify(carries)))).toEqual(carries);
    }
    expect(readTold({ ...told, task: { order: 'carry', aim: leaf(), to: 'nowhere' } })?.task).toEqual({ order: 'carry', aim: leaf() });
    expect(readObeyed({ order: 'attack', guardians: 3, colony: 1, creatures: 0, title: 'Earthworm', no: '' })).toMatchObject({ guardians: 3, colony: 1 });
    expect(readAim({ sort: 'dragon', name: '', title: '', at: v3() })).toBeNull();
  });
});

describe('whom she may tell', () => {
  const at = v3();
  it('one, those who go with her, the colony or everybody, and nobody who is out of earshot', () => {
    const c = new Commander(), a = somebody('g:p-a:0', 'guardians'), b = somebody('g:p-a:1', 'guardians', v3(400, 0, 0)), n = somebody('c:n:0:1', 'colony', v3(40, 0, 0)), away = somebody('c:n:0:2', 'colony', v3(200, 0, 0)), all = [a, b, n, away];
    const who = (command: Command): readonly string[] => c.give('p-a', at, command, all, 0).told.map(({ name }) => name);
    expect(who(tell({ who: 'one', one: b.name, order: 'stay' }))).toEqual([b.name]);
    expect(who(tell({ order: 'follow' }))).toEqual([a.name, b.name]);
    expect(who(tell({ who: 'colony', order: 'follow' }))).toEqual([n.name]);
    expect(who(tell({ who: 'all', order: 'follow' }))).toEqual([a.name, b.name, n.name]);
    expect(c.give('p-a', at, tell({ who: 'creatures', order: 'follow' }), all, 0).obeyed.no).toMatch(/no creatures/);
    expect(c.give('p-a', at, tell({ who: 'one', one: 'g:p-b:0', order: 'follow' }), all, 0).obeyed.no).toMatch(/listen/);
    // And not about something at the other end of the island.
    expect(c.give('p-a', at, tell({ order: 'attack', aim: worm(v3(900, 0, 0)) }), all, 0).obeyed).toMatchObject({ guardians: 0, no: 'That’s too far away' });
  });

  it('no more than a few of the colony go along, for a while, with one player at a time', () => {
    const c = new Commander(), all = Array.from({ length: 10 }, (_, i) => somebody(`c:n:0:${i + 1}`, 'colony', v3(i * 5, 0, 0), i === 0 ? 'soldier' : 'worker')), follow = tell({ who: 'colony', order: 'follow' });
    expect(c.give('p-a', at, follow, all, 0).obeyed.colony).toBe(ORDERS.colony.most);
    // The same ones the next time, and somebody else gets others.
    expect(c.give('p-a', v3(45, 0, 0), follow, all, 1000).told.map(({ name }) => name).sort()).toEqual(all.slice(0, 6).map(({ name }) => name).sort());
    expect(c.give('p-b', at, follow, all, 1000).told.map(({ name }) => name)).toEqual(all.slice(6).map(({ name }) => name));
    // Only workers carry things.
    expect(c.give('p-a', at, tell({ who: 'colony', order: 'gather' }), all, 2000).told.some(({ kind }) => kind === 'soldier')).toBe(false);
    const find = (name: string): Hearer | null => all.find((a) => a.name === name) ?? null;
    expect(c.tidy(100_000, find, () => at)).toHaveLength(0);
    // One of the two has gone.
    expect(c.tidy(100_000, find, (id) => (id === 'p-b' ? null : at)).map(({ name }) => name)).toEqual(all.slice(6).map(({ name }) => name));
    expect(c.tidy(1e6, find, () => at)).toHaveLength(6);
    expect(all.every(({ told }) => told === null)).toBe(true);
  });

  it('to carry something no more are told than it takes and a few to spare, the nearest to it, and nobody twice', () => {
    const c = new Commander(), all = [...[0, 1, 2].map((i) => somebody(`g:p-a:${i}`, 'guardians', v3(i * 3, 0, 0))), ...[1, 2, 3, 4, 5, 6, 7].map((i) => somebody(`c:n:0:${i}`, 'colony', v3(20 - i * 2, 0, 0)))].map((a) => Object.assign(a, { lifts: 40 })), it = leaf(v3(12, 0, 0));
    const carry = (mg: number, who: Command['who'] = 'all', lifted?: Parameters<Commander['give']>[5]): ReturnType<Commander['give']> => c.give('p-a', at, tell({ who, order: 'carry', aim: it, mg }), all, 0, lifted), names = (r: ReturnType<Commander['give']>): string[] => r.told.map(({ name }) => name);
    expect(names(carry(60))).toEqual(['c:n:0:4', 'c:n:0:3', 'c:n:0:5']);
    // Said again, those who are on their way are enough.
    expect([names(carry(60)), carry(60).obeyed.colony]).toEqual([[], 3]);
    // She and another have hold of it, and it is much heavier: as many more as that takes, and no more of the colony than ever go along.
    expect(names(carry(400, 'all', { by: ['p-a', 'c:n:0:4'], mg: 58 }))).toEqual(['c:n:0:2', 'c:n:0:6', 'g:p-a:2', 'c:n:0:1', 'g:p-a:1', 'g:p-a:0']);
    expect(all.filter(({ group, told }) => group === 'colony' && told !== null)).toHaveLength(ORDERS.colony.most);
    // One comes in any case. Who can’t lift anything, or is with somebody else, doesn't.
    const d = new Commander(), weak = Object.assign(somebody('g:p-a:0', 'guardians'), { lifts: 0 }), hers = Object.assign(somebody('c:n:0:1', 'colony'), { lifts: 40 }), light = tell({ who: 'all', order: 'carry', aim: leaf(), mg: 0.2 });
    expect(d.give('p-a', at, light, [weak, hers], 0, { by: ['p-a'], mg: 18 }).told).toEqual([hers]);
    expect(d.give('p-b', at, light, [hers], 0).obeyed.no).toMatch(/somebody else/);
    expect(d.give('p-a', at, light, [], 0).obeyed).toMatchObject({ colony: 0, no: '' });
    expect(d.give('p-a', at, { ...light, aim: leaf(v3(ORDERS.aim.thing + ORDERS.aim.slack + 1, 0, 0)) }, [hers], 0).obeyed.no).toMatch(/too far/);
    // Taking long is no reason to let go, being left alone with it is.
    const find = (): Hearer => hers;
    expect(d.tidy(1e6, find, () => at)).toHaveLength(0);
    expect(d.tidy(1e6, find, () => null)).toEqual([hers]);
  });

  it('sent to one place they don’t all stand on it', () => {
    const c = new Commander(), all = [0, 1, 2, 3].map((i) => somebody(`g:p-a:${i}`, 'guardians'));
    c.give('p-a', at, tell({ order: 'move', aim: spot(v3(30, 0, 0)) }), all, 0);
    expect(all[0].told?.at).toEqual({ x: 30, y: 0, z: 0 });
    for (const a of all) for (const b of all) if (a !== b) expect(Math.hypot(a.told!.at!.x - b.told!.at!.x, a.told!.at!.z - b.told!.at!.z)).toBeGreaterThan(2);
    // What several carry goes to one place, and that is there.
    for (const a of all) Object.assign(a, { carries: true, told: toldNow(tell({ order: 'carry', aim: leaf(), mg: 60 }), a, 'p-a', 1) });
    c.give('p-a', at, tell({ order: 'move', aim: spot(v3(30, 0, 0)) }), all, 0);
    for (const { told } of all) expect(told?.task).toMatchObject({ order: 'carry', to: { x: 30, y: 0, z: 0 } });
  });
});

/** Something to bite, that stands where it is. */
function stands(x: number, z: number, why: Cause = 'hers'): Hunt & { readonly on: Set<string>; readonly at: ReturnType<typeof offHome>; why: Cause } {
  const on = new Set<string>(), at = offHome(x, z);
  return {
    prey: WORM, why, most: 6, on, at,
    cling: (body, who) => {
      if (Math.hypot(body.at.wx - at.wx, body.at.wz - at.wz) > 0.6) return false;
      on.add(who);
      return true;
    },
    toward: () => v3(at.wx, heightAt(at), at.wz), leave: (who) => void on.delete(who),
  };
}

/** A player who hears what comes of what she says. */
async function commander(options: Parameters<Some['join']>[1] = {}): Promise<{ s: Some; p: Player; says: (c: Partial<Command>) => Promise<string> }> {
  const s = new Some(true), p = await s.join('p-anna', options);
  let heard = '';
  p.link.onObeyed((o) => { heard = wordsOf(o); });
  await s.run(3);
  return { s, p, says: async (c) => {
    heard = '';
    p.link.order(tell(c));
    await s.run(0.3);
    return heard;
  } };
}
const at = (x: number, z: number): Vec3 => v3(offHome(x, z).wx, heightAt(offHome(x, z)), offHome(x, z).wz);

describe('her guardians', () => {
  it('wait where they are told to, or where she points, and come along again', async () => {
    const { s, p, says } = await commander();
    expect(await says({ order: 'stay' })).toBe('3 guardians staying here');
    const were = p.guards.doings.map((d) => ({ ...d.body.at }));
    p.toward(offHome(130, 40));
    await s.run(6);
    p.goes = null;
    await s.run(3);
    p.guards.doings.forEach(({ body, aim }, i) => {
      expect(aim).toBe('stays');
      expect(Math.hypot(body.at.wx - were[i].wx, body.at.wz - were[i].wz)).toBeLessThan(2);
    });
    expect(Math.min(...p.far)).toBeGreaterThan(30);
    // Where she points, each beside the other.
    expect(await says({ order: 'move', aim: spot(at(118, 62)) })).toBe('3 guardians on their way there');
    await s.run(14);
    for (const { body } of p.guards.doings) expect(Math.hypot(body.at.wx - offHome(118, 62).wx, body.at.wz - offHome(118, 62).wz)).toBeLessThan(4.5);
    expect(await says({ order: 'follow' })).toBe('3 guardians following you');
    await s.run(9);
    for (const far of p.far) expect(far).toBeLessThan(9);
  }, 30_000);

  it('go for what she points at, though she doesn’t, and when it is over they are back at what they did before', async () => {
    const { s, p, says } = await commander(), hunt = stands(96, 52, 'ordered'), named: string[] = [];
    p.sets = (name) => {
      named.push(name);
      p.hunt = hunt;
    };
    await says({ order: 'stay' });
    const were = p.guards.doings.map((d) => ({ ...d.body.at }));
    expect(await says({ order: 'attack', aim: worm(at(96, 52)) })).toBe('3 guardians attacking Earthworm');
    await s.run(6);
    expect(new Set(named)).toEqual(new Set([WORM]));
    expect(hunt.on.size).toBe(3);
    p.hunt = null;
    p.sets = null;
    await s.run(9);
    expect(p.guards.doings.map((d) => d.aim)).toEqual(['stays', 'stays', 'stays']);
    p.guards.doings.forEach(({ body }, i) => expect(Math.hypot(body.at.wx - were[i].wx, body.at.wz - were[i].wz)).toBeLessThan(2));
    // It is over for the host as well.
    expect(p.link.guards.now?.map(({ told }) => [told?.duty, told?.task])).toEqual([['stay', undefined], ['stay', undefined], ['stay', undefined]]);
  }, 30_000);

  it('one alone goes for it, and the others keep with her', async () => {
    const { s, p, says } = await commander(), hunt = stands(90, 50, 'ordered'), [one] = p.guards.doings;
    p.sets = () => { p.hunt = hunt; };
    expect(await says({ who: 'one', one: one.name, order: 'attack', aim: worm(at(90, 50)) })).toBe(`${one.called} is attacking Earthworm`);
    await s.run(5);
    expect([...hunt.on]).toEqual([one.name]);
    expect(p.guards.doings.map((d) => d.aim)).toEqual(['fights', 'follows', 'follows']);
    // Called off in the middle of it.
    await says({ order: 'regroup' });
    await s.run(4);
    expect(hunt.on.size).toBe(0);
    for (const far of p.far) expect(far).toBeLessThan(9);
  }, 30_000);

  it('keep out of a fight, or wait to be called, or help, as she has said once and for all', async () => {
    const { s, p, says } = await commander(), hunt = stands(78, 44);
    const fighting = async (why: Cause): Promise<number> => {
      hunt.why = why;
      p.hunt = hunt;
      p.bites = why === 'hers';
      if (why === 'called') p.guards.called();
      await s.run(4);
      const n = p.guards.doings.filter((d) => d.aim === 'fights').length;
      p.hunt = null;
      p.bites = false;
      await s.run(3);
      return n;
    };
    expect(await says({ mode: 'passive' })).toMatch(/3 guardians: Passive/);
    expect([await fighting('hers'), await fighting('called')]).toEqual([0, 0]);
    await says({ mode: 'defensive' });
    expect([await fighting('hers'), await fighting('called')]).toEqual([0, 3]);
    await says({ mode: 'aggressive' });
    expect(p.guards.prowls).toBe(true);
    expect([await fighting('prowls'), await fighting('hers')]).toEqual([3, 3]);
    await says({ mode: 'assist' });
    expect(p.guards.prowls).toBe(false);
    expect([await fighting('prowls'), await fighting('hers')]).toEqual([0, 3]);
    // Told to, she goes for it in any of them.
    await says({ mode: 'passive' });
    hunt.why = 'ordered';
    p.sets = () => { p.hunt = hunt; };
    await says({ order: 'attack', aim: worm(at(78, 44)) });
    await s.run(3);
    expect(hunt.on.size).toBe(3);
  }, 60_000);

  it('keep nearer to her or farther off', async () => {
    const { s, p, says } = await commander(), mean = async (): Promise<number> => {
      p.toward(offHome(130, 40));
      await s.run(4);
      p.goes = null;
      await s.run(6);
      const { far } = p;
      p.toward(offHome(70, 40));
      await s.run(4);
      p.goes = null;
      await s.run(6);
      return (far.reduce((a, b) => a + b) + p.far.reduce((a, b) => a + b)) / 6;
    };
    await says({ order: 'follow', far: 'close' });
    const close = await mean();
    await says({ order: 'follow', far: 'far' });
    const far = await mean();
    console.log('distance', close, far);
    expect(far).toBeGreaterThan(close * 1.6);
    expect(close).toBeLessThan(5);
  }, 60_000);

  it('what she has told them is there again when the world is opened, and what they were just at is not', async () => {
    const { s, p, says } = await commander();
    await says({ mode: 'defensive' });
    await says({ order: 'stay' });
    p.sets = () => { p.hunt = stands(96, 52, 'ordered'); };
    await says({ order: 'attack', aim: worm(at(96, 52)) });
    const t = new Some(true, 0, s.saved), q = await t.join('p-anna', { at: p.her.at });
    await t.run(1);
    expect(q.link.guards.now?.map(({ told }) => [told?.mode, told?.duty, told?.task])).toEqual([['defensive', 'stay', undefined], ['defensive', 'stay', undefined], ['defensive', 'stay', undefined]]);
    expect(q.guards.doings.every((d) => d.aim === 'stays')).toBe(true);
  }, 30_000);

  it('left too far behind, whoever was to stay gives it up and comes after her', async () => {
    const { s, p, says } = await commander();
    await says({ order: 'stay' });
    p.her.at = offHome(70 + ORDERS.strays + 60, 40);
    p.her.height = heightAt(p.her.at);
    await s.run(2);
    expect(p.link.guards.now?.map(({ told }) => told?.duty)).toEqual(['free', 'free', 'free']);
    expect(p.guards.doings.every((d) => d.aim === 'follows')).toBe(true);
  }, 30_000);
});

describe('ants of the colony near her', () => {
  const settings = { ...QUIET, colonyWorkers: DEFAULT_SETTINGS.colonyWorkers, colonyMajors: DEFAULT_SETTINGS.colonyMajors };
  it('come along when she says so, go for what she points at, wait, and have their own day again', async () => {
    const { s, p, says } = await commander({ settings, at: offHome(30, 20) });
    await s.run(4);
    const said = await says({ who: 'colony', order: 'follow' });
    expect(said).toMatch(/nestmate|follows you/);
    const led = (): string[] => p.colony.doings.filter((d) => d.doing === 'escorts' || d.doing === 'fights' || d.doing === 'guards').map((d) => d.name).filter((name) => p.link.mates.toldOf(name) !== null);
    const mine = p.colony.doings.map((d) => d.name).filter((name) => p.link.mates.toldOf(name) !== null);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.length).toBeLessThanOrEqual(ORDERS.colony.most);
    await s.run(25);
    p.toward(offHome(80, 40));
    await s.run(5);
    p.goes = null;
    await s.run(8);
    const near = (): number[] => p.colony.ants().filter(({ id }) => mine.includes(id)).map(({ pose }) => apart(pose, p.her));
    expect(led().length).toBe(mine.length);
    for (const far of near()) expect(far).toBeLessThan(9);
    // At it, and after that with her again.
    const hunt = stands(96, 46, 'ordered');
    p.sets = () => { p.hunt = hunt; };
    await says({ who: 'colony', order: 'attack', aim: worm(at(96, 46)) });
    await s.run(7);
    expect(hunt.on.size).toBeGreaterThan(0);
    p.hunt = null;
    p.sets = null;
    await s.run(9);
    for (const far of near()) expect(far).toBeLessThan(9);
    await says({ who: 'colony', order: 'move', aim: spot(at(70, 60)) });
    await s.run(9);
    for (const { pose } of p.colony.ants().filter(({ id }) => mine.includes(id))) expect(Math.hypot(pose.at.wx - offHome(70, 60).wx, pose.at.wz - offHome(70, 60).wz)).toBeLessThan(6);
    await says({ who: 'colony', order: 'resume' });
    await s.run(1);
    expect(mine.some((name) => p.link.mates.toldOf(name) !== null)).toBe(false);
    await s.run(20);
    expect(p.colony.doings.filter((d) => mine.includes(d.name)).every((d) => d.doing !== 'escorts' || d.wish === 'escorts')).toBe(true);
  }, 60_000);
});

describe('two players', () => {
  it('nobody commands somebody else’s, and each hears what came of her own', async () => {
    const s = new Some(false), a = await s.join('p-anna'), b = await s.join('p-bert', { at: offHome(78, 46) }), heard: string[] = [];
    a.link.onObeyed((o) => heard.push(`a ${wordsOf(o)}`));
    b.link.onObeyed((o) => heard.push(`b ${wordsOf(o)}`));
    await s.run(3);
    b.link.order(tell({ who: 'one', one: a.guards.doings[0].name, order: 'stay' }));
    a.link.order(tell({ who: 'all', order: 'stay' }));
    await s.run(0.5);
    expect(heard.sort()).toEqual(['a 3 guardians staying here', 'b She doesn’t listen to you']);
    expect(b.guards.doings.every((d) => d.aim === 'follows')).toBe(true);
    expect(a.guards.doings.every((d) => d.aim === 'stays')).toBe(true);
    // Where that is has to make sense from where she stands.
    a.link.order(tell({ order: 'move', aim: spot(v3(world(0, 0).wx, 0, 0)) }));
    await s.run(0.5);
    expect(heard.at(-1)).toBe('a That’s too far away');
  }, 30_000);
});
