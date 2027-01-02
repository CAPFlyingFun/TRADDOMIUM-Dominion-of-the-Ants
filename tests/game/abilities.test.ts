/** What she can do: the table, where she is with each of it, and what the host lets pass. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { Abilities, type User, type Wish } from '../../src/game/abilities/Abilities';
import { Referee, type Claimant } from '../../src/game/abilities/Referee';
import { chanceOf, lotOf, type Slip } from '../../src/game/fight/attach';
import type { Target } from '../../src/game/abilities/deeds';
import { ABILITIES, ABILITY_IDS, CATEGORIES, isAbilityId, isAllowed, isHers, PRESSES, reachOf } from '../../src/game/abilities/table';
import { isStingId, whoseSting } from '../../src/game/knock/stings';
import { newBody, type AntBody } from '../../src/game/ants/body';
import { ANT_KIND_IDS } from '../../src/game/ants/kinds';
import { strain } from '../../src/game/fight/grip';
import { APART } from '../../src/game/fight/Holds';
import { PREY } from '../../src/game/fight/prey';
import { INTENT, INTENTS } from '../../src/game/fight/torpor';
import { readAsk } from '../../src/game/life/happenings';
import { insectName } from '../../src/game/life/names';
import { ownTimes } from '../../src/game/life/stats';
import { readHostMessage, readPhoneMessage } from '../../src/game/net/protocol';
import { DEFAULT_SETTINGS, SETTING_SPECS } from '../../src/game/settings';
import { NO_TRAVEL } from '../../src/game/travel/contract';
import { knownTo } from '../../src/game/travel/travel';
import { groundHeight, Room, type Phone } from './netRig';
import { slipAt } from './slipRig';

const FIT: User = { kind: 'worker', growth: 1, stamina: 1, spent: false };

describe('the table', () => {
  it('says all there is to say of each, and nothing it leaves open is ready', () => {
    expect(ABILITY_IDS).toEqual(['bite', 'grip', 'sting', 'calmSting', 'fatigueSting', 'markSting', 'festerSting', 'fireball', 'call', 'sense']);
    for (const id of ABILITY_IDS) {
      const a = ABILITIES[id];
      expect(CATEGORIES).toContain(a.category);
      // Nobody presses Grip any more: her jaws see to it themselves (Joshua, 2027-01-01).
      if (id === 'grip') expect(a.press).toBeNull();
      else expect(PRESSES).toContain(a.press);
      expect(['natural', 'fantasy']).toContain(a.nature);
      // A second sting has no castes of its own: the one species it belongs to gives it (`gives` in data/species.json).
      expect(a.kinds.every((k) => ANT_KIND_IDS.includes(k)) && (a.kinds.length > 0 || whoseSting(id) !== undefined)).toBe(true);
      // What a sting does and how long its venom takes stands in data/stings.json, and in the table it is open.
      if (a.ready) expect([a.stamina, a.needs, a.cooldown, ...(isStingId(id) ? [] : [a.damage, a.duration])]).not.toContain(null);
      if (isStingId(id)) expect([a.damage, a.duration, a.stinger]).toEqual([null, null, true]);
      if (a.press === 'hold') expect(a.hold).toBeGreaterThan(0);
    }
    expect(['bite', 'grip', 'call', 'sense'].every((id) => ABILITIES[id as 'bite'].ready)).toBe(true);
    expect([ABILITIES.grip.hold, ABILITIES.grip.drain, ABILITIES.fireball.cooldown, ABILITIES.fireball.duration]).toEqual([0, 0.02, 45, 5]);
    expect([isAbilityId('bite'), isAbilityId('toString'), isAbilityId(3)]).toEqual([true, false, false]);
  });

  it('gives nobody what the game can’t do yet, or what has to be learned first', () => {
    for (const kind of ANT_KIND_IDS) expect(ABILITY_IDS.filter((id) => isHers({ kind, growth: 0 }, id))).toEqual(['bite', 'grip', 'sting', 'call', 'sense']);
    expect(isHers(FIT, 'fireball')).toBe(false);
  });

  it('reaches as far as she is long, and never less than a little', () => {
    expect(reachOf('bite', 1)).toBeCloseTo(1.1);
    expect(reachOf('bite', 0.2)).toBe(ABILITIES.bite.least);
  });
});

describe('what is prepared and not in the game yet', () => {
  it('a world can do without what no real ant can do, and always has the rest', () => {
    const { fantasyAbilities } = DEFAULT_SETTINGS;
    expect(fantasyAbilities).toBe(1);
    expect(ABILITY_IDS.filter((id) => !isAllowed(id, { fantasyAbilities: 0 }))).toEqual(['fireball']);
    expect(ABILITY_IDS.every((id) => isAllowed(id, { fantasyAbilities: 1 }))).toBe(true);
    // Said in the settings, but nothing there can be moved.
    expect(SETTING_SPECS.find((s) => s.id === 'fantasyAbilities')?.live).toBe(false);
  });

  it('a fight is after one of two things, and every animal that can be fought says how much torpor it takes, though none is made yet', () => {
    expect(Object.keys(INTENT)).toEqual([...INTENTS]);
    expect(INTENT.kill).toEqual({ damage: 1, torpor: 0 });
    for (const { torpor } of Object.values(PREY)) expect(torpor).toEqual({ capacity: expect.any(Number), recovers: expect.any(Number) });
  });
});

describe('where she is with it', () => {
  // None that is in the game has to be held any more. What one would be like that has is tried on this one.
  const grip = ABILITIES.grip as { press: string | null; hold: number };
  beforeAll(() => void Object.assign(grip, { press: 'hold', hold: 1.5 }));
  afterAll(() => void Object.assign(grip, { press: null, hold: 0 }));

  const DT = 1 / 30;
  /** So many seconds with this in reach; returns what she wanted meanwhile. */
  const run = (a: Abilities, id: 'bite' | 'grip', seconds: number, near = true, who = FIT, does: (wish: Wish) => void = () => {}): Wish[] => {
    const wishes: Wish[] = [];
    for (let i = 0; i < Math.round(seconds / DT); i += 1) {
      a.step(DT, who, DEFAULT_SETTINGS);
      a.offer(id, true, near);
      const wish = a.wish(id);
      if (wish === null) continue;
      wishes.push(wish);
      does(wish);
    }
    return wishes;
  };
  const bites = (a: Abilities) => (wish: Wish): void => {
    if (wish === 'does') a.did('bite');
  };

  it('bites once for a tap, however short, and at its own pace while it is held', () => {
    const a = new Abilities();
    a.press('bite');
    a.letGo('bite');
    expect(run(a, 'bite', 2, true, FIT, bites(a))).toEqual(['does']);
    a.press('bite');
    const held = run(a, 'bite', 3, true, FIT, bites(a)).length;
    expect(held).toBeGreaterThanOrEqual(5);
    expect(held).toBeLessThanOrEqual(6);
    a.letGo('bite');
    expect(run(a, 'bite', 2, true, FIT, bites(a))).toEqual([]);
    expect(a.now('bite').landed).toBe(1 + held);
    // At nothing her jaws shut once and no more.
    a.press('bite');
    expect(run(a, 'bite', 2, false, FIT, bites(a))).toEqual(['does']);
  });

  it('keeps a tap that comes a little early, and forgets one that comes far too early', () => {
    const a = new Abilities();
    const tapAfter = (seconds: number): number => {
      a.press('bite');
      a.letGo('bite');
      run(a, 'bite', seconds, true, FIT, bites(a));
      a.press('bite');
      a.letGo('bite');
      return run(a, 'bite', 1.5, true, FIT, bites(a)).length;
    };
    expect([tapAfter(0.45), tapAfter(0.1)]).toEqual([1, 0]);
  });

  it('takes hold after a second and a half and not before, and then without a finger on it', () => {
    const a = new Abilities();
    a.press('grip');
    expect(run(a, 'grip', 1.4)).toEqual(['begins']);
    expect(a.now('grip')).toMatchObject({ state: 'holding', held: expect.closeTo(0.93, 1) });
    expect(run(a, 'grip', 0.3, true, FIT, () => a.did('grip', { goesOn: true }))).toEqual(['does']);
    a.letGo('grip');
    expect(run(a, 'grip', 3)).toEqual([]);
    expect(a.now('grip').state).toBe('active');
    // The next tap lets go, and holding the button on doesn't take hold again.
    a.press('grip');
    expect(run(a, 'grip', 0.1, true, FIT, () => a.ends('grip'))).toEqual(['ends']);
    expect(run(a, 'grip', 3)).toEqual([]);
    expect(a.now('grip')).toMatchObject({ state: 'ready', landed: 1, failed: 0 });
  });

  it('never takes hold when the button was let go of or taken away too soon', () => {
    const a = new Abilities();
    for (const seconds of [0.05, 0.7, 1.4]) {
      a.press('grip');
      run(a, 'grip', seconds);
      a.letGo('grip');
      expect(run(a, 'grip', 3)).toEqual([]);
    }
    // Several short ones don't add up.
    expect(a.now('grip')).toMatchObject({ state: 'ready', held: 0, landed: 0 });
    a.press('grip');
    run(a, 'grip', 1);
    a.still('grip');
    expect(run(a, 'grip', 3)).toEqual([]);
  });

  it('says why nothing came of it: too far, gone meanwhile, out of breath', () => {
    const a = new Abilities();
    a.press('grip');
    expect(run(a, 'grip', 0.1, false)).toEqual(['fails']);
    expect(a.why('grip')).toBe('far');
    a.letGo('grip');
    a.press('grip');
    run(a, 'grip', 0.8);
    // It may slip away for a moment, but not for good, and time out of reach doesn't count.
    expect(run(a, 'grip', 0.2, false)).toEqual([]);
    expect(run(a, 'grip', 0.5, true)).toEqual([]);
    expect(run(a, 'grip', 0.6, false)).toEqual(['fails']);
    expect(a.why('grip')).toBe('gone');
    a.letGo('grip');
    const tired = { ...FIT, stamina: 0.03 };
    a.press('bite');
    expect(run(a, 'bite', 1, true, tired)).toEqual(['fails']);
    expect([a.why('bite'), a.now('bite').state]).toEqual(['tired', 'tired']);
    a.step(DT, { ...FIT, spent: true });
    expect(a.now('grip').state).toBe('tired');
  });

  it('lets her bite while she holds on, and says how long she has to wait', () => {
    const a = new Abilities();
    a.did('grip', { goesOn: true });
    a.press('bite');
    expect(run(a, 'bite', 0.05, true, FIT, bites(a))).toEqual(['does']);
    expect(a.now('bite')).toMatchObject({ state: 'cooling', cooling: expect.closeTo(1, 0) });
    expect(a.now('grip').state).toBe('active');
    a.ends('grip', true);
    expect(a.now('grip').failed).toBe(1);
  });
});

describe('what the host lets pass', () => {
  const WORM = insectName('earthworm', 9, -4, 1), S = DEFAULT_SETTINGS;
  const her = (id = 'a1', more: Partial<Claimant> = {}): Claimant => ({ id, kind: 'worker', growth: 1, at: world(100, 200), height: 50, down: false, mate: false, ...more });
  const at = (place: number, x = 100): Target => ({ on: WORM, place, at: [x, 50, 200] });
  /** Her feet have slipped, and her jaws have caught hold, or that is what her phone says. The world's clock goes with the host's here. */
  const grips = (r: Referee, who: Claimant, place: number, now = 10_000, told: Slip | null = slipAt(who.id, WORM, place, now, { her: who }), wild = 0.45): string => r.judge(who, 'grip', 'does', at(place), 1, now, S, { told, worldMs: now, wild });

  it('a bite in reach, at a place there is, and no faster than anybody bites', () => {
    const r = new Referee();
    let ok = 0;
    // One every 0.6 s, and the wire hands them on when it likes.
    for (let i = 0; i < 20; i += 1) if (r.judge(her(), 'bite', 'does', at(20), 1, i * 600 + (i % 3) * 90, S) === '') ok += 1;
    expect(ok).toBe(20);
    ok = 0;
    for (let i = 0; i < 40; i += 1) if (r.judge(her(), 'bite', 'does', at(20), 1, 20_000 + i * 150, S) === '') ok += 1;
    expect(ok).toBeLessThan(12);
    const later = 60_000;
    expect(r.judge(her(), 'bite', 'does', at(20, 130), 1, later, S)).not.toBe('');
    for (const place of [-1, 64, 3.5]) expect(r.judge(her(), 'bite', 'does', at(place), 1, later, S)).not.toBe('');
    expect(r.judge(her(), 'bite', 'does', null, 1, later, S)).not.toBe('');
    expect(r.judge(her('a1', { down: true }), 'bite', 'does', at(20), 1, later, S)).not.toBe('');
    expect(r.judge(her(), 'bite', 'does', at(20), 0.01, later, S)).toMatch(/breath/);
    expect(r.judge(her(), 'bite', 'does', at(20), 1, later, S)).toBe('');
  });

  it('nothing the game can’t do yet', () => {
    const r = new Referee();
    expect(r.judge(her(), 'fireball', 'does', at(3), 1, 0, S)).not.toBe('');
    expect(r.judge(her(), 'sting', 'does', at(3), 1, 0, S)).toBe('');
    expect(r.judge(her(), 'sting', 'does', at(3), 1, 2000, S)).toBe('Not so fast');
  });

  it('a hold of her jaws only when her feet have slipped and the lot for it came out well, each at a place of her own', () => {
    const r = new Referee(), now = 10_000, good = slipAt('a1', WORM, 20, now), bad = slipAt('a1', WORM, 20, now, { catches: false });
    // Of her own accord, by a lot that came out badly, by one that is long ago.
    expect(r.judge(her(), 'grip', 'does', at(20), 1, now, S)).toBe('You lost your hold');
    expect(grips(r, her(), 20, now, null)).toBe('You lost your hold');
    expect(grips(new Referee(), her(), 20, now, bad)).toBe('You lost your hold');
    expect(grips(new Referee(), her(), 20, now + 20_000, good)).toBe('You lost your hold');
    // One slip is one lot: what has been drawn isn't drawn again.
    const twice = new Referee();
    expect([grips(twice, her(), 20, now, good), grips(twice, her(), 20, now, good)]).toEqual(['', 'You lost your hold']);
    // How wild the animal is the host has heard as well, and the wilder of the two counts.
    const edge = slipAt('a1', WORM, 20, now, { wild: 0 }), lot = lotOf('a1', WORM, edge.at), calm = chanceOf(her(), 'moist', { wild: 0, shut: false }, S), wild = chanceOf(her(), 'moist', { wild: 1, shut: false }, S);
    expect(lot).toBeLessThan(calm);
    expect(grips(new Referee(), her(), 20, now, { ...edge, wild: 0 }, 1)).toBe(lot < wild ? '' : 'You lost your hold');
    // Put away or not, for nobody presses it.
    expect(grips(new Referee(), her('a1', { unequipped: ['grip'] }), 20, now, good)).toBe('');
    expect(grips(r, her(), 20)).toBe('');
    expect(r.heldBy('a1')).toEqual({ on: WORM, place: 20 });
    expect(grips(r, her('a2'), 20 + APART - 1)).toMatch(/holding on/);
    expect(grips(r, her('a2'), 20 + APART)).toBe('');
    // A nestmate goes by her own rules, but not into the same place either.
    const mate = her('c:n:0:7', { mate: true });
    expect(r.judge(mate, 'grip', 'does', at(21), 1, 10_000, S)).not.toBe('');
    expect(r.judge(mate, 'grip', 'does', at(40), 1, 10_000, S)).toBe('');
    r.judge(her(), 'grip', 'ends', null, 1, 11_000, S);
    expect(r.heldBy('a1')).toBeNull();
    expect(grips(r, her('a3'), 20)).toBe('');
    // Nor does a guardian, and she isn't there without the player she goes with.
    const guard = her('g:a3:2', { mate: true });
    expect(r.judge(guard, 'grip', 'does', at(41), 1, 10_000, S)).not.toBe('');
    expect(r.judge(guard, 'grip', 'does', at(50), 1, 10_000, S)).toBe('');
    r.forget('a3');
    expect([r.heldBy('g:a3:2'), r.heldBy('a3')]).toEqual([null, null]);
    r.gone(WORM);
    expect(['a2', 'c:n:0:7'].map((who) => r.heldBy(who))).toEqual([null, null]);
  });

  it('reckons with her stamina itself: 2 % a second and every bite, and then she has to let go', () => {
    const r = new Referee(), who = (): Claimant => her();
    grips(r, her(), 20);
    expect(r.step(30, S, who)).toEqual([]);
    // She says she has all of it still. A bite takes what it takes all the same.
    for (let i = 0; i < 9; i += 1) expect(r.judge(her(), 'bite', 'does', at(20), 1, 40_000 + i * 600, S)).toBe('');
    expect(r.step(9.5, S, who)).toEqual([]);
    expect(r.judge(her(), 'bite', 'does', at(20), 1, 60_000, S)).toMatch(/breath/);
    expect(r.step(3.5, S, who)).toEqual(['a1']);
    expect([r.heldBy('a1'), r.step(10, S, who)]).toEqual([null, []]);
  });

  it('and gives as much more time to whoever has more of it, by her species and by her points, as her phone does', () => {
    const holds = (more: Partial<Claimant>): number => {
      const r = new Referee(), who = her('a1', more);
      grips(r, who, 20);
      let seconds = 0;
      while (r.step(0.05, S, () => who).length === 0 && seconds < 300) seconds += 0.05;
      return seconds;
    };
    const plain = holds({}), body = (more: object): AntBody => Object.assign(newBody('worker', world(0, 0), 0), more), hangs = (more: object): number => {
      const b = body(more);
      let seconds = 0;
      for (; b.stamina > 0; seconds += 0.05) strain(b, S, 0.05);
      return seconds;
    };
    for (const more of [{ speciesId: 'solenopsis-richteri' }, { points: { stamina: 40 } }, { speciesId: 'solenopsis-richteri', points: { stamina: 100 } }] as const) {
      expect(holds(more) / plain).toBeCloseTo(ownTimes(her('a1', more), 'stamina'), 2);
      // Never before her phone does, and not long after.
      expect(holds(more)).toBeGreaterThan(hangs(more));
      expect(holds(more)).toBeLessThan(hangs(more) * 1.06);
    }
    expect(ownTimes(her('a1', { speciesId: 'solenopsis-richteri' }), 'stamina')).toBeCloseTo(1.05, 9);
  });
});

describe('on the wire', () => {
  const target = { on: insectName('earthworm', 1, 2, 0), place: 12, at: [1, 2, 3] }, ask = { ask: 'ability', id: 'bite', does: 'does', target, stamina: 0.5 };
  it('only what makes sense gets through', () => {
    expect(readAsk(JSON.parse(JSON.stringify(ask)))).toEqual(ask);
    expect(readAsk({ ...ask, does: 'ends', target: null })).toEqual({ ...ask, does: 'ends', target: null });
    for (const bad of [{ id: 'fly' }, { does: 'x' }, { stamina: 2 }, { stamina: NaN }, { target: { ...target, on: 'a1' } }, { target: { ...target, at: [1, 2] } }, { target: { ...target, place: 'x' } }]) expect(readAsk({ ...ask, ...bad })).toBeNull();
    const slip = { at: 1_700_000_000_000, wild: 0.45, shut: false };
    expect(readAsk({ ...ask, id: 'grip', slip })).toEqual({ ...ask, id: 'grip', slip });
    expect(readAsk({ ...ask, id: 'grip', slip: { at: 'x' } })).toEqual({ ...ask, id: 'grip' });
    expect(readHostMessage({ kind: 'cant', id: 'grip', words: 'No' })).toEqual({ kind: 'cant', id: 'grip', words: 'No' });
    expect(readHostMessage({ kind: 'cant', id: 'x', words: 'No' })).toBeNull();
    // For somebody she walks: a nestmate or a guardian, and nobody else.
    const by = (who: string): unknown => readPhoneMessage({ kind: 'for', who, does: { kind: 'ask', ask } });
    expect([by('c:n:0:3'), by('g:a1:2'), by('a2')].map((m) => m !== null)).toEqual([true, true, false]);
  });
});

describe('phones and their host', () => {
  const WORM = insectName('earthworm', 9, -4, 1);
  const target = (p: Phone, place: number, off = 0): Target => ({ on: WORM, place, at: [p.body!.at.wx + off, groundHeight(p.body!.at), p.body!.at.wz] });
  const told = (p: Phone): string[] => {
    const words: string[] = [];
    p.link.onCant((id, w) => words.push(`${id}: ${w}`));
    return words;
  };
  const does = (p: Phone, id: 'bite' | 'grip', deed: 'begins' | 'does' | 'ends', place: number, off = 0, stamina = 1, slip?: Slip): void => p.link.ask({ ask: 'ability', id, does: deed, target: target(p, place, off), stamina, ...(slip === undefined ? {} : { slip }) });
  const slips = (p: Phone, place: number): Slip => slipAt(p.link.me, WORM, place, p.link.worldMs(), { her: { kind: p.body!.kind, growth: p.body!.growth } });

  it('a phone hears of what can’t have been, and of nothing else', async () => {
    const room = new Room({ alone: true }), her = room.phone('p-her');
    await room.run(2500);
    const words = told(her);
    does(her, 'bite', 'does', 12);
    await room.run(700);
    does(her, 'bite', 'does', 12);
    await room.run(100);
    expect(words).toEqual([]);
    await room.run(700);
    does(her, 'bite', 'does', 12, 40);
    await room.run(100);
    expect(words).toEqual(['bite: Nothing in reach']);
    // Her feet never slipped.
    does(her, 'grip', 'does', 12);
    await room.run(100);
    expect(words.at(-1)).toMatch(/^grip: /);
  });

  it('two hold on to one animal at two places and never at one, and whoever has no breath left has to let go', async () => {
    const room = new Room(), a = room.phone('p-anna'), b = room.phone('p-ben');
    await room.run(2500);
    const [toA, toB] = [told(a), told(b)], holds = async (p: Phone, place: number): Promise<void> => {
      does(p, 'grip', 'does', place, 0, 0.1, slips(p, place));
      await room.run(200);
    };
    await holds(a, 20);
    await holds(b, 21);
    expect([toA, toB]).toEqual([[], ['grip: Somebody else is holding on there']]);
    await holds(b, 30);
    expect([toA.length, toB.length]).toEqual([0, 1]);
    // A tenth of it lasts five seconds, and a little more is let pass. She says nothing more of it herself.
    await room.run(9500);
    expect(toA).toEqual(['grip: Out of breath. You had to let go']);
  });

  it('is in a fight for as long as she holds on, and for thirty seconds after', async () => {
    const room = new Room({ alone: true }), her = room.phone('p-her'), no: string[] = [];
    await room.run(2500);
    her.link.onNo((w) => no.push(w));
    does(her, 'grip', 'does', 12, 0, 1, slips(her, 12));
    await room.run(20_000);
    does(her, 'grip', 'ends', 12);
    await room.run(28_000);
    her.link.ask({ ask: 'school', way: 'visit' });
    await room.run(200);
    expect(no).toEqual([expect.stringMatching(/fight/)]);
    await room.run(2500);
    her.link.ask({ ask: 'school', way: 'visit' });
    await room.run(300);
    expect(no).toHaveLength(1);
  }, 60_000);

  it('doesn’t get out of a fight by travelling, whatever her phone says', async () => {
    const room = new Room({ alone: true }), her = room.phone('p-her'), no: string[] = [], put: string[] = [];
    await room.run(2500);
    her.link.onNo((w) => no.push(w));
    her.link.happenings.on('travelled', ({ to }) => put.push(to));
    const home = her.link.life.home!, away = knownTo(her.link.profile, home).find((b) => b.name !== home)!.name;
    does(her, 'bite', 'does', 12);
    await room.run(22_000);
    her.link.ask({ ask: 'travel', to: away });
    await room.run(200);
    const [first] = no;
    await room.run(8_500);
    her.link.ask({ ask: 'travel', to: away });
    await room.run(300);
    expect([first, no.length, put]).toEqual([NO_TRAVEL.fought, 1, [away]]);
  }, 60_000);
});
