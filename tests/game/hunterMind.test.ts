/**
 * What the jumping spider and the stag beetle do, each by itself on flat ground: that nothing comes without a sign, that nothing turns after anybody once it is settled, that it hits whoever is there and nobody else, and what each of them is
 * like. How they get about is in `hunterMindGround.test.ts`, all of them together in `hunterMinds.test.ts`, and how the fights come out in `hunterMindPlay.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { WorldPoint } from '../../src/engine/world/coords';
import hunters from '../../src/game/data/hunters.json';
import { startOf } from '../../src/game/life/growth';
import { HUNTERS, LEAST_SIGN, SIGNS } from '../../src/game/hunters/acts';
import type { Act } from '../../src/game/hunters/contract';
import { mindOf } from '../../src/game/hunters/mind/make';
import { attackOf, BEETLE as BEETLE_NUMBERS, countsFor, dangerOf, MINDS, pointsOf, SPIDER as SPIDER_NUMBERS, strengthOf } from '../../src/game/hunters/mind/numbers';
import { set } from '../../src/game/vec';
import { ALL, at, BEETLE, CANE, decided, handMade, HUNGRY, MIMIC, seatOf, somebody, SPIDER, Stage } from './hunterMindRig';

const S = SPIDER_NUMBERS.mind, B = BEETLE_NUMBERS.mind, { aggression: SHE } = SPIDER_NUMBERS.habits, { aggression: IT } = BEETLE_NUMBERS.habits;

/** Every number in there with the words beside it: `[26, "cm. So far .."]`. */
function* told(o: unknown, path = ''): Generator<{ readonly path: string; readonly says: unknown }> {
  if (Array.isArray(o)) {
    if (o.length === 2 && typeof o[1] === 'string') yield { path, says: o[1] };
    else if (o.every((v) => typeof v === 'object')) for (const [i, v] of o.entries()) yield* told(v, `${path}.${i}`);
    else yield { path, says: null };
  } else if (typeof o === 'object' && o !== null) for (const [k, v] of Object.entries(o)) {
    if (k === 'says' || k === 'id') continue;
    yield* told(v, `${path}.${k}`);
  } else yield { path, says: null };
}

describe('their numbers', () => {
  it('each have a plain line beside them that says what they do', () => {
    for (const species of ALL) {
      const { mind, attacks } = hunters[species], all = [...told({ mind, attacks })];
      expect(all.length).toBeGreaterThan(40);
      for (const { path, says } of all) {
        expect(typeof says, `${species}${path}`).toBe('string');
        expect((says as string).length, `${species}${path}`).toBeGreaterThan(0);
        expect(says, `${species}${path}`).not.toMatch(/ [-–—] /);
      }
    }
  });

  it('come out as plain numbers, without the words', () => {
    expect(S.walks).toBe(hunters[SPIDER].mind.walks[0]);
    expect(B.misses).toEqual(hunters[BEETLE].mind.misses[0]);
    expect(attackOf(SPIDER, 'bite').effects.map(({ id }) => id)).toEqual(['venom', 'slowed']);
    expect(() => attackOf(SPIDER, 'toss')).toThrow();
  });

  it('give every attack a sign of at least so long, the shaking as well', () => {
    for (const species of ALL) expect(HUNTERS[species].acts[SIGNS[species]], species).toBeGreaterThanOrEqual(LEAST_SIGN);
    for (const species of ALL) expect((HUNTERS[species].acts.shakes ?? 0) * MINDS[species].mind.thrown).toBeGreaterThanOrEqual(LEAST_SIGN);
  });

  it('leave somebody who only walks the time to get out of the way once it is settled where it goes', () => {
    // At 4 cm/s, which is less than a Juvenile walks: out from under her fangs, and out from before the jaws and past the legs.
    const slowly = 4, wide = 0.3 * 0.45, crouches = HUNTERS[SPIDER].acts.crouches ?? 0, leaps = HUNTERS[SPIDER].acts.leaps ?? 0;
    expect(S.fixes).toBeLessThan(crouches);
    expect((S.fixes + leaps) * slowly).toBeGreaterThan(2 * (S.grasp + wide));
    expect(B.fixes * slowly).toBeGreaterThan(B.side + wide);
  });

  it('never kill a Juvenile who has all of her health with one blow, nor leave more than two signs behind', () => {
    const { health: juvenile } = { health: 230 };
    for (const species of ALL) {
      const { stats: { bite } } = seatOf(species, at(0, 0)), { attacks } = MINDS[species], all = Object.keys(attacks) as (keyof typeof attacks)[];
      for (const id of all) expect(pointsOf(species, id, bite), `${species} ${id}`).toBeLessThan(juvenile);
      expect(new Set(all.flatMap((id) => attackOf(species, id).effects.map((e) => e.id))).size).toBeLessThanOrEqual(2);
    }
    // Its jaws and then the toss are one and the same to her.
    const { stats: { bite } } = seatOf(BEETLE, at(0, 0));
    expect(pointsOf(BEETLE, 'clamp', bite) + pointsOf(BEETLE, 'toss', bite)).toBeLessThan(juvenile);
  });

  it('say what everybody counts for in a fight, a grown Worker being 1', () => {
    expect(countsFor({ kind: 'worker', growth: 1 })).toBeCloseTo(1, 6);
    expect(countsFor({ kind: 'soldier', growth: 1 })).toBeGreaterThan(1.2);
    expect(countsFor({ kind: 'worker', growth: startOf('juvenile') })).toBeLessThan(0.6);
    expect(strengthOf(seatOf(SPIDER, at(0, 0)).stats)).toBeGreaterThan(1);
    expect(dangerOf(BEETLE, 18)).toBeGreaterThan(10);
  });
});

/** One who crouches for her at last, with her standing where she was put. */
function crouching(n = 0, x = 3.4, z = 0): { readonly stage: Stage; readonly her: ReturnType<Stage['puts']> } {
  const stage = new Stage(SPIDER, { n }), her = stage.puts('a1', x, z);
  stage.until(() => stage.act === 'crouches', 40);
  return { stage, her };
}

describe('the jumping spider', () => {
  it('goes for somebody, warns her, leaps, lands and bites, and never does one without the one before', () => {
    const stage = new Stage(SPIDER);
    stage.puts('a1', 8, 3);
    stage.plays(40);
    const { acts, blows } = stage, order: Readonly<Partial<Record<Act, readonly Act[]>>> = { lands: ['leaps'], bites: ['lands'] };
    expect(blows.filter((b) => b.attack === 'bite').length).toBeGreaterThan(2);
    for (const [i, { act }] of acts.entries()) if (order[act] !== undefined) expect(order[act]).toContain(acts[i - 1].act);
    for (const { t } of blows) {
      // The whole crouch, and then the leap, lie before every bite.
      const signs = acts.filter((a) => a.act === 'crouches' && a.t < t), last = signs[signs.length - 1];
      expect(t - last.t).toBeGreaterThan((HUNTERS[SPIDER].acts.crouches ?? 0) + (HUNTERS[SPIDER].acts.leaps ?? 0) - 0.03);
    }
  });

  it('says whom she is after from the moment she has picked her, long before any bite', () => {
    const stage = new Stage(SPIDER);
    expect(stage.plays(0.5).mind.threat).toBeNull();
    stage.puts('a1', 12, 0);
    stage.until(() => stage.mind.after !== null, 6);
    const { threat } = stage.mind;
    expect(threat).toMatchObject({ after: 'a1', late: 0, reach: S.reach });
    expect(threat?.danger).toBeGreaterThan(5);
    expect(stage.blows).toHaveLength(0);
    // Where her legs would take her is toward her.
    stage.until(() => (stage.mind.threat?.wants.x ?? 0) > 1, 6);
    // The same objects in every frame.
    const { moved } = stage.mind;
    stage.plays(0.2);
    expect(stage.mind.threat).toBe(threat);
    expect(stage.mind.moved).toBe(moved);
  });

  it('comes down where somebody was a moment before she was off, whatever that one has done since', () => {
    for (const n of [0, 1, 2]) {
      const { stage, her } = crouching(n), was = { ...her.at };
      // She stays until it is settled, and then runs off to the side.
      stage.until(() => stage.mind.moved.since >= (HUNTERS[SPIDER].acts.crouches ?? 0) - S.fixes + 0.02, 2);
      const from = { ...stage.mind.moved.at };
      stage.until(() => stage.act === 'lands', 3, () => stage.goes(her, 0, 12));
      const { wx, wz } = stage.mind.moved.at, long = Math.hypot(was.wx - from.wx, was.wz - from.wz), off = Math.abs((wx - from.wx) * (was.wz - from.wz) - (wz - from.wz) * (was.wx - from.wx)) / long;
      // On the straight line to where she was, with her fangs there.
      expect(off).toBeLessThan(0.02);
      expect(Math.hypot(wx - was.wx, wz - was.wz)).toBeCloseTo(0.65, 1);
      stage.plays((HUNTERS[SPIDER].acts.lands ?? 0) + S.misses[0] - 0.1);
      expect(stage.blows).toHaveLength(0);
      // And there she has stood all the while.
      expect(stage.act).toBe('stands');
      stage.plays(1);
      expect(stage.act).not.toBe('stands');
    }
  });

  it('is on a real arc in the air, and back on the ground when the leap is over', () => {
    const { stage } = crouching(), high: number[] = [];
    stage.until(() => stage.act === 'leaps', 3);
    stage.until(() => {
      if (stage.act === 'leaps') high.push(stage.mind.moved.height);
      return stage.act !== 'leaps';
    }, 2);
    expect(Math.max(...high)).toBeGreaterThan(0.5);
    // Up, and then down, and nothing else.
    const top = high.indexOf(Math.max(...high));
    for (let i = 1; i < high.length; i += 1) expect(Math.sign(high[i] - high[i - 1]), `${i}`).toBe(i <= top ? 1 : -1);
    expect(stage.act).toBe('lands');
    expect(stage.mind.moved.height).toBeCloseTo(0, 2);
  });

  it('holds whoever she has come down on until she has bitten her, and then gets out of reach', () => {
    const { stage, her } = crouching();
    stage.until(() => stage.mind.holds !== null, 3);
    expect(stage.mind.holds).toBe('a1');
    expect(stage.blows).toHaveLength(0);
    stage.until(() => stage.blows.length > 0, 1);
    expect(stage.blows[0]).toMatchObject({ on: 'a1', attack: 'bite', flung: null });
    expect(stage.blows[0].effects.map((e) => e.id)).toEqual(['venom', 'slowed']);
    expect(stage.mind.holds).toBeNull();
    stage.plays(1.2);
    expect(stage.far(her)).toBeGreaterThan(1.8);
  });

  it('comes down on whoever has got in her way instead, also when she is in the air already', () => {
    for (const soon of [false, true]) {
      const { stage } = crouching(0, 4.4, 0), { at: { wx, wz } } = stage.mind.moved;
      if (soon) stage.until(() => stage.act === 'leaps', 3);
      const mid = at(0, 0), x = (wx - mid.wx + 4.4) / 2, z = (wz - mid.wz) / 2;
      stage.puts('g1', x + 0.4, z);
      stage.until(() => stage.blows.length > 0, 4);
      expect(stage.blows[0].on, `in the air: ${soon}`).toBe('g1');
      expect(stage.blows.some((b) => b.on === 'a1')).toBe(false);
    }
  });

  it('passes under somebody who is up on her wings', () => {
    const { stage } = crouching(0, 4.4, 0);
    stage.puts('f1', 2.4, 0, { flies: true, height: 3 });
    stage.until(() => stage.blows.length > 0, 4);
    expect(stage.blows[0].on).toBe('a1');
  });

  it('spares nobody for being new: she goes for a hatchling as for anybody else', () => {
    const stage = new Stage(SPIDER);
    stage.puts('h1', 4, 0, { length: 0.24, counts: countsFor({ kind: 'worker', growth: startOf('hatchling') }) });
    stage.until(() => stage.blows.length > 0, 20);
    expect(stage.blows[0]).toMatchObject({ on: 'h1', attack: 'bite' });
  });

  it('keeps still when somebody turns round to her, and then creeps on', () => {
    // One who looks the other way is crept up to without a stop.
    const seconds = (z: number): number => {
      const stage = new Stage(SPIDER, { n: 3 });
      stage.puts('a1', 0, 8.5, { faces: { x: 0, y: 0, z } });
      stage.mind.bitten('nobody', 'legs', 0);
      return stage.until(() => stage.act === 'crouches', 40);
    };
    expect(seconds(-1)).toBeGreaterThan(seconds(1) + 0.6 * S.freezes);
  });

  it('doesn’t twitch when somebody turns about before her', () => {
    const stage = new Stage(SPIDER), her = stage.puts('a1', 0, 8.6);
    stage.mind.bitten('a1', 'legs', 0);
    let a = 0;
    stage.until(() => stage.act === 'crouches', 40, () => {
      a += 9 * stage.dt;
      set(her.faces, Math.sin(a), 0, Math.cos(a));
    });
    const { acts } = stage, last = acts.map(({ act }) => act).lastIndexOf('creeps');
    expect(last).toBeGreaterThan(1);
    // She may have to stop right after she has begun, and the last time she creeps only until she is near enough.
    for (let i = 1; i < last; i += 1) expect(acts[i + 1].t - acts[i].t, `${acts[i].act} at ${acts[i].t.toFixed(1)}`).toBeGreaterThan(0.4);
  });

  it('goes for nobody who is too strong or in company, nor for anybody at night, but fights back when they bite her', () => {
    const cases: readonly ((stage: Stage) => void)[] = [
      (stage) => { stage.puts('a1', 7, 0, { counts: 3 }); },
      (stage) => { for (const [i, z] of [0, 0.8, 1.6, -0.8, -1.6].entries()) stage.puts(`a${i + 1}`, 7, z); },
      (stage) => { stage.puts('a1', 7, 0); stage.light = 0.05; },
    ];
    for (const [i, puts] of cases.entries()) {
      const stage = new Stage(SPIDER);
      puts(stage);
      stage.plays(12);
      expect(stage.mind.after, `case ${i}`).toBeNull();
      stage.mind.bitten('a1', 'legs', 0.02);
      stage.until(() => stage.mind.after === 'a1' || stage.act === 'leaps', 6);
    }
  });

  it('does go for a Juvenile who has her three guardians beside her, once, and is driven off', () => {
    const stage = new Stage(SPIDER);
    stage.puts('a1', 9, 0, { counts: countsFor({ kind: 'worker', growth: startOf('juvenile') }), length: 0.29 });
    stage.puts('g1', 7.6, 0, { counts: countsFor({ kind: 'soldier', growth: 1 }), length: 0.6 });
    stage.puts('g2', 8.2, 1.2);
    stage.puts('g3', 8.2, -1.2);
    stage.until(() => stage.blows.length > 0, 20);
    // They stand there like pebbles, so she gets round them, to whom she likes best: the weakest.
    expect(stage.blows[0]).toMatchObject({ on: 'a1', attack: 'bite' });
    // With all of them that near she doesn't stay.
    stage.plays(3);
    expect(stage.far(stage.all[0])).toBeGreaterThan(5);
    expect(stage.blows).toHaveLength(1);
    // And for a good while she leaves them alone, but for one who bites her.
    stage.plays(40, () => expect(stage.mind.after).toBeNull());
    stage.mind.bitten('g2', 'legs', 0.01);
    stage.until(() => stage.mind.after === 'g2', 5);
  });

  it('gives up on whoever has gone too far from her own place, and goes home', () => {
    const stage = new Stage(SPIDER), her = stage.puts('a1', 9, 0);
    stage.until(() => stage.mind.after === 'a1', 8);
    // She walks away just before her, for as long as it takes.
    stage.until(() => stage.mind.after === null, 60, () => stage.goes(her, stage.far(her) < 14 ? 11 : 0, 0));
    expect(Math.hypot(stage.mind.moved.at.wx - at(0, 0).wx, stage.mind.moved.at.wz - at(0, 0).wz)).toBeLessThan(S.leash + 8);
    // A hungry one looks for somebody else out there. One that isn't stays about its own place.
    stage.mind.hunger = 0.1;
    stage.takes('a1');
    stage.plays(60);
    expect(Math.hypot(stage.mind.moved.at.wx - at(0, 0).wx, stage.mind.moved.at.wz - at(0, 0).wz)).toBeLessThan(S.roams + 4);
  });

  it('eats when she has brought somebody down, and then she has had enough', () => {
    const { stage } = crouching(), { hunger } = stage.mind;
    stage.until(() => stage.blows.length > 0, 4);
    stage.takes('a1');
    stage.puts('a2', 14, 0);
    stage.until(() => stage.mind.after === null, 1);
    expect(stage.mind.tells).toMatchObject({ doing: 'eats', on: 'a1' });
    const lasts = stage.until(() => stage.mind.tells.doing !== 'eats', 30);
    expect(lasts).toBeGreaterThan(5);
    expect(stage.mind.hunger).toBeLessThan(hunger - 0.1);
    stage.plays(30, () => expect(stage.mind.after).toBeNull());
    // Hours later she is hungry again.
    stage.mind.hunger = 0.6;
    stage.until(() => stage.mind.after === 'a2', 10);
  });

  it('gets out of breath by what she does, never by being bitten, and then nothing comes until she has it back', () => {
    const stage = new Stage(SPIDER), her = stage.puts('a1', 5, 0);
    stage.plays(0.5);
    const { breath } = stage.mind;
    for (let i = 0; i < 20; i += 1) stage.mind.bitten('a1', 'middle', 0.001);
    expect(stage.mind.breath).toBe(breath);
    // One who bites her now and then she doesn't leave alone.
    let bites = 0;
    stage.until(() => stage.act === 'staggers', 90, () => { if (stage.t > bites) { bites += 1; stage.mind.bitten('a1', 'legs', 0.001); } });
    expect(stage.far(her)).toBeLessThan(8);
    expect(stage.mind.breath).toBeLessThan(S.rested);
    const from = stage.acts.length;
    stage.until(() => stage.act !== 'staggers' && stage.act !== 'flinches', 30);
    expect(stage.mind.breath).toBeGreaterThanOrEqual(S.rested - 0.01);
    expect(stage.acts.slice(from, -1).every(({ act }) => act === 'staggers' || act === 'flinches')).toBe(true);
  });

  it('breaks off when she is badly hurt, and comes back when she has rested', () => {
    const stage = new Stage(SPIDER);
    stage.puts('a1', 2, 0);
    stage.plays(1);
    stage.health = 0.2;
    stage.mind.bitten('a1', 'middle', 0.02);
    const from = stage.t;
    stage.until(() => stage.act === 'leaps', 3);
    stage.plays(2.5);
    expect(stage.acts.filter((a) => a.act === 'leaps' && a.t > from).length).toBeGreaterThanOrEqual(2);
    expect(stage.far(stage.all[0])).toBeGreaterThan(6);
    expect(stage.mind.after).toBeNull();
    stage.until(() => stage.mind.after === 'a1', 60);
  });

  it('shakes off whoever hangs on her, with a sign first, and hurts nobody who has let go by then', () => {
    const shakes = HUNTERS[SPIDER].acts.shakes ?? 0;
    for (const letsGo of [false, true]) {
      const stage = new Stage(SPIDER), her = stage.puts('a1', 0.2, 0);
      stage.mind.bitten('a1', 'back', 0.01);
      her.hangsOn = stage.mind.moved.name;
      stage.until(() => stage.act === 'shakes', 6);
      stage.until(() => stage.mind.moved.since > shakes * S.thrown * 0.8, 2);
      expect(stage.blows).toHaveLength(0);
      if (letsGo) {
        her.hangsOn = null;
        her.at = at(4, 0);
      }
      stage.plays(0.5);
      expect(stage.blows.map((b) => b.attack)).toEqual(letsGo ? [] : ['shake']);
      if (!letsGo) expect(stage.blows[0].flung?.y).toBeGreaterThan(20);
    }
  });

  it('comes down before she dies when she is brought down in the air, and then it is over', () => {
    const { stage } = crouching();
    stage.until(() => stage.act === 'leaps' && stage.mind.moved.height > 0.5, 3);
    stage.mind.dies();
    expect(stage.mind.isDead).toBe(true);
    stage.step();
    expect(stage.act).toBe('leaps');
    stage.until(() => stage.act === 'dies', 1);
    expect(stage.mind.moved.height).toBeCloseTo(0, 1);
    stage.until(() => stage.act === 'lies', 3);
    stage.plays(20);
    expect(stage.act).toBe('lies');
    expect(stage.blows).toHaveLength(0);
    expect(stage.mind.threat).toBeNull();
  });
});

/** One that rears at whoever stands before its jaws. */
function rearing(n = 0): { readonly stage: Stage; readonly her: ReturnType<Stage['puts']>; readonly x: number; readonly z: number } {
  const stage = new Stage(BEETLE, { n });
  stage.step();
  const { forward: { x, z } } = stage.mind.moved, her = stage.puts('a1', x * 3, z * 3);
  stage.mind.bitten('a1', 'legs', 0);
  stage.step();
  stage.mind.bitten('a1', 'legs', 0);
  stage.until(() => stage.act === 'rears', 6);
  return { stage, her, x, z };
}

describe('whether the spider begins with somebody who has done nothing to her', () => {
  /** She meets this one, this often, seven centimetres off each time, and each time it is seen within a second whether she goes for her. Between two meetings nobody is there for a while. */
  function meetings(name: string, many: number, { n = 0, temper = 1, apart = S.parts + 1 }: { readonly n?: number; readonly temper?: number; readonly apart?: number } = {}): boolean[] {
    // Not at her own place: there she suffers nobody.
    const stage = new Stage(SPIDER, { n, fps: 20, away: 30 }), went: boolean[] = [];
    stage.temper = temper;
    stage.plays(0.5);
    for (let i = 0; i < many; i += 1) {
      const { at: { wx, wz } } = stage.mind.moved, home = at(0, 0);
      stage.puts(name, wx - home.wx + 7, wz - home.wz);
      let goes = false;
      stage.plays(1.2, () => { goes ||= stage.mind.after === name; });
      went.push(goes);
      stage.takes(name);
      // In the dark she stays where she is. She is put back to where she was and is as hungry as she was: nothing big has changed when they meet again.
      stage.light = 0;
      stage.plays(apart);
      stage.light = 1;
      stage.mind.hunger = HUNGRY;
      (stage.mind as unknown as { tread: { at: WorldPoint } }).tread.at = at(0, 0);
      stage.step();
    }
    return went;
  }
  const share = (all: readonly boolean[]): number => all.filter(Boolean).length / all.length;

  it('is so many times out of a hundred, whether one meets many or one of them often', () => {
    const many = Array.from({ length: 300 }, (_, n) => meetings('a1', 1, { n })[0]);
    expect(share(many)).toBeGreaterThan(SHE - 0.08);
    expect(share(many)).toBeLessThan(SHE + 0.08);
    const often = [0, 1, 2, 3].flatMap((n) => meetings('a1', 40, { n }));
    expect(share(often)).toBeGreaterThan(SHE - 0.12);
    expect(share(often)).toBeLessThan(SHE + 0.12);
    // With twice as peaceful a world it is half as many.
    expect(share(Array.from({ length: 300 }, (_, n) => meetings('a1', 1, { n, temper: 0.5 })[0]))).toBeLessThan(SHE / 2 + 0.08);
  });

  it('is never when the world says 0, and three times as often when it says 3', () => {
    expect(share(Array.from({ length: 80 }, (_, n) => meetings('a1', 1, { n, temper: 0 })[0]))).toBe(0);
    const hot = share(Array.from({ length: 200 }, (_, n) => meetings('a1', 1, { n, temper: 3 })[0]));
    expect(Math.abs(hot - 3 * SHE)).toBeLessThan(0.07);
  });

  it('is decided once for a meeting, and for a new one when they haven’t seen each other for two minutes', () => {
    expect(S.parts).toBe(120);
    // Out of sight for a minute and a half it is the same meeting still, and the same lot.
    for (let n = 0; n < 12; n += 1) expect(new Set(meetings('a1', 6, { n, apart: 90 })).size, `${n}`).toBe(1);
    expect(new Set(meetings('a1', 12)).size).toBe(2);
  });

  it('is not asked again and again: whoever has been let be is let be for as long as she stays', () => {
    let left = 0;
    for (let n = 0; n < 24; n += 1) {
      const stage = new Stage(SPIDER, { n, fps: 20 }), her = stage.puts('a1', 8, 0);
      stage.temper = 1;
      // She stays at her own place, so nothing big changes between them.
      Object.assign(stage.mind, { n: { ...S, roams: 1 } });
      stage.plays(1.5);
      if (stage.mind.after !== null) continue;
      left += 1;
      // For five minutes she walks about it, now nearer and now farther off, but never up to it.
      stage.plays(300, () => {
        const { at: { wx, wz } } = stage.mind.moved, home = at(0, 0), a = stage.t * 0.7, r = 8 + 2 * Math.sin(stage.t * 0.31), x = wx - home.wx + Math.cos(a) * r, z = wz - home.wz + Math.sin(a) * r;
        set(her.going, (at(x, z).wx - her.at.wx) / stage.dt, 0, (at(x, z).wz - her.at.wz) / stage.dt);
        her.at = at(x, z);
      });
      expect(stage.mind.after, `${n}`).toBeNull();
      expect(stage.many('crouches'), `${n}`).toBe(0);
    }
    expect(left).toBeGreaterThan(6);
  });

  it('comes out the same on two machines, and goes by who meets whom', () => {
    expect(meetings('a1', 20)).toEqual(meetings('a1', 20));
    expect(meetings('a1', 20)).not.toEqual(meetings('a2', 20));
    expect(meetings('a1', 20)).not.toEqual(meetings('a1', 20, { n: 1 }));
  });

  /** One who won't begin, with her that far off. */
  function peaceful(x: number, z: number): { readonly stage: Stage; readonly her: ReturnType<Stage['puts']> } {
    const stage = new Stage(SPIDER);
    stage.temper = 0;
    return { stage, her: stage.puts('a1', x, z) };
  }

  it('and if not, she turns to her, watches her, makes way a little and lets her pass', () => {
    const { stage, her } = peaceful(-11, 1);
    let nearest = Infinity, faced = 0, watched = 0;
    // She marches by, a centimetre from where the spider sits.
    stage.plays(3, () => {
      stage.goes(her, 8, 0);
      const { at: { wx, wz }, forward: { x, z } } = stage.mind.moved, far = stage.far(her);
      nearest = Math.min(nearest, far);
      if (far > 8) return;
      watched += stage.dt;
      if ((x * (her.at.wx - wx) + z * (her.at.wz - wz)) / far > 0.8) faced += stage.dt;
    });
    // One centimetre it would have been if she had stayed where she was.
    expect(nearest).toBeGreaterThan(1.9);
    expect(faced / watched).toBeGreaterThan(0.6);
    expect(stage.mind.after).toBeNull();
    expect(stage.many('crouches')).toBe(0);
    expect(stage.blows).toHaveLength(0);
    // Out of her way, but not far off.
    expect(stage.far({ at: at(0, 0) })).toBeLessThan(8);
  });

  it('but she always answers a bite, somebody who stands on her, and somebody who doesn’t get out of her face', () => {
    const reasons: readonly (readonly [string, (stage: Stage, her: ReturnType<Stage['puts']>) => void])[] = [
      ['a bite', (stage) => { stage.mind.bitten('a1', 'legs', 0.01); }],
      ['feet on her', (stage, her) => {
        her.standsOn = stage.mind.moved.name;
        stage.plays(0.3);
        her.standsOn = null;
      }],
      ['always at her side', (stage, her) => {
        // Wherever she goes, that one comes after her.
        stage.plays(4, () => {
          const { at: { wx, wz } } = stage.mind.moved, home = at(0, 0);
          if (stage.mind.after === null) her.at = at(wx - home.wx + 1.45, wz - home.wz);
        });
      }],
    ];
    for (const [what, gives] of reasons) {
      const { stage, her } = peaceful(4, 0);
      stage.plays(2);
      expect(stage.mind.after, what).toBeNull();
      gives(stage, her);
      stage.until(() => stage.mind.after === 'a1', 4);
      stage.until(() => stage.blows.length > 0, 25);
    }
  });

  it('shakes off whoever only stands on her, too', () => {
    const { stage, her } = peaceful(0.2, 0);
    her.standsOn = stage.mind.moved.name;
    stage.until(() => stage.blows.length > 0, 8);
    expect(stage.blows[0]).toMatchObject({ on: 'a1', attack: 'shake' });
  });

  it('is no question for one of either that was brought for trying out: it goes for whoever is there, by night and in company', () => {
    for (const species of ALL) for (const n of [0, 1, 2, 3]) {
      // Eleven centimetres off, standing still, for the spider; the beetle sees no farther than nine.
      const mind = mindOf({ ...seatOf(species, at(0, 0), n), eager: true }), ground = handMade(), far = species === SPIDER ? 11 : 6, all = [0, 0.8, 1.6, -0.8, -1.6].map((z, i) => somebody(`a${i + 1}`, at(far, z)));
      for (let i = 0; i < 300 && mind.after === null; i += 1) mind.step(1 / 60, 1, { all, light: 0, temper: 0, ground });
      expect(mind.after, `${species} ${n}`).not.toBeNull();
    }
  });
});

describe('the stag beetle', () => {
  it('lets everybody be who keeps away from its front', () => {
    const stage = new Stage(BEETLE);
    stage.step();
    const { forward: { x, z } } = stage.mind.moved;
    stage.puts('a1', -x * 1.6, -z * 1.6);
    stage.plays(3, () => expect(stage.mind.after).toBeNull());
    expect(stage.many('rears')).toBe(0);
  });

  /** Somebody stands so far before its jaws, cm from its middle. */
  function facing(far: number, n = 0, temper = 1): { readonly stage: Stage; readonly her: ReturnType<Stage['puts']>; readonly x: number; readonly z: number } {
    const stage = new Stage(BEETLE, { n, fps: 30 });
    stage.temper = temper;
    stage.step();
    const { forward: { x, z } } = stage.mind.moved;
    return { stage, her: stage.puts('a1', x * far, z * far), x, z };
  }

  it('begins now and then with somebody who only stands before its jaws, by lot like the spider, and with its whole sign first', () => {
    const begins = (n: number, temper: number): boolean => {
      const { stage } = facing(2.4, n, temper);
      stage.plays(5);
      if (stage.mind.after === null) return false;
      const { acts } = stage, i = acts.findIndex(({ act }) => act === 'rears');
      expect(acts[i + 1].act).toBe('charges');
      expect(acts[i + 1].t - acts[i].t).toBeGreaterThanOrEqual((HUNTERS[BEETLE].acts.rears ?? 0) - 0.05);
      return true;
    };
    const share = (many: number, temper: number): number => Array.from({ length: many }, (_, n) => begins(n, temper)).filter(Boolean).length / many;
    expect(IT).toBe(0.05);
    const usual = share(500, 1);
    expect(usual).toBeGreaterThan(0.02);
    expect(usual).toBeLessThan(0.085);
    expect(share(60, 0)).toBe(0);
    expect(share(150, 3)).toBeGreaterThan(usual);
  });

  it('and else turns to her, keeps an eye on her, and goes off when she stays there', () => {
    for (const n of [0, 1, 2, 3]) {
      // A little to one side of straight ahead.
      const { stage, her, x, z } = facing(2.5, n, 0);
      her.at = at(x * 2.2 + z * 1.1, z * 2.2 - x * 1.1);
      stage.plays(2);
      const { act, looks, forward, at: { wx, wz } } = stage.mind.moved, far = stage.far(her);
      expect(act).toBe('watches');
      expect(looks).not.toBeNull();
      expect((forward.x * (her.at.wx - wx) + forward.z * (her.at.wz - wz)) / far).toBeGreaterThan(0.97);
      stage.plays(12, () => expect(stage.mind.after).toBeNull());
      expect(stage.far(her)).toBeGreaterThan(8);
      expect(stage.many('rears')).toBe(0);
    }
  });

  it('but it always minds whoever bites it, has stood on it, or doesn’t move from its side', () => {
    const reasons: readonly (readonly [string, (stage: Stage, her: ReturnType<Stage['puts']>) => void])[] = [
      ['a bite', (stage) => { stage.mind.bitten('a1', 'legs', 0.01); }],
      ['feet on it', (stage, her) => {
        her.standsOn = stage.mind.moved.name;
        stage.plays(0.3);
        her.standsOn = null;
      }],
      ['always at its side', (stage) => { stage.plays(2); }],
    ];
    for (const [what, gives] of reasons) {
      const { stage, her, x, z } = facing(1, 0, 0);
      her.at = at(z * 1.2, -x * 1.2);
      stage.plays(0.5);
      expect(stage.mind.after, what).toBeNull();
      gives(stage, her);
      stage.until(() => stage.act === 'rears', 6);
      expect(stage.mind.after, what).toBe('a1');
    }
  });

  it('minds whoever stands before its jaws for too long, and not whoever only goes by', () => {
    for (const [stays, minds] of [[0.4, false], [6, true]] as const) {
      const stage = new Stage(BEETLE);
      stage.step();
      const { forward: { x, z } } = stage.mind.moved, her = stage.puts('a1', x * 2.4, z * 2.4);
      stage.plays(stays);
      her.at = at(x * 30, z * 30);
      stage.plays(1);
      expect(stage.many('rears') > 0, `${stays} s`).toBe(minds);
    }
  });

  it('charges along the line it has settled, wherever she has gone, and stands there for a while after', () => {
    for (const n of [0, 1, 2]) {
      const { stage, her } = rearing(n);
      stage.until(() => stage.mind.moved.since >= (HUNTERS[BEETLE].acts.rears ?? 0) - B.fixes + 0.02, 2);
      const from = { ...stage.mind.moved.at }, { forward: { x, z } } = stage.mind.moved;
      stage.until(() => stage.act === 'charges', 2, () => stage.goes(her, z * 10, -x * 10));
      stage.until(() => stage.act !== 'charges', 2, () => stage.goes(her, z * 10, -x * 10));
      const { at: { wx, wz } } = stage.mind.moved, dx = wx - from.wx, dz = wz - from.wz;
      expect(Math.hypot(dx, dz)).toBeGreaterThan(5);
      expect(Math.abs(dx * z - dz * x)).toBeLessThan(0.02);
      expect(stage.blows).toHaveLength(0);
      stage.plays(1);
      expect(stage.act).toBe('stands');
    }
  });

  it('clamps whoever is before its jaws, and then tosses her up and away', () => {
    const { stage } = rearing();
    stage.until(() => stage.mind.holds === 'a1', 3);
    expect(stage.blows).toHaveLength(0);
    stage.until(() => stage.blows.length === 2, 2);
    expect(stage.blows.map((b) => b.attack)).toEqual(['clamp', 'toss']);
    const [clamp, toss] = stage.blows;
    expect(clamp).toMatchObject({ on: 'a1', flung: null });
    expect(clamp.effects.map((e) => e.id)).toEqual(['wingHurt']);
    expect(toss.flung?.y).toBeGreaterThan(30);
    // Its head is up by then (`tosses` is highest at 0.25 s).
    expect(toss.t - stage.acts.filter((a) => a.act === 'tosses')[0].t).toBeCloseTo(0.25, 1);
    expect(stage.mind.holds).toBeNull();
  });

  it('is stopped by the first one it meets, and only shoves whoever its side brushes', () => {
    const { stage, x, z } = rearing();
    stage.puts('g1', x * 4.2, z * 4.2);
    stage.puts('b1', x * 2 + z * 0.6, z * 2 - x * 0.6);
    stage.puts('b2', x * 2 - z * 1.6, z * 2 + x * 1.6);
    stage.until(() => stage.blows.some((b) => b.attack === 'toss'), 4);
    const on = (attack: string): readonly string[] => stage.blows.filter((b) => b.attack === attack).map((b) => b.on);
    expect(on('clamp')).toEqual(['a1']);
    expect(on('shove')).toEqual(['b1']);
    // Away from its side, and not under its feet.
    const { flung } = stage.blows.find((b) => b.attack === 'shove') as (typeof stage.blows)[0];
    expect((flung?.x ?? 0) * z - (flung?.z ?? 0) * x).toBeGreaterThan(5);
  });

  it('turns slowly, so whoever runs round it is never before it', () => {
    const stage = new Stage(BEETLE), her = stage.puts('a1', 1.2, 0);
    let was = { ...stage.mind.moved.forward }, most = 0, a = 0;
    stage.plays(12, () => {
      stage.mind.bitten('a1', 'legs', 0);
      a += (8 / 1.2) * stage.dt;
      her.at = at(Math.cos(a) * 1.2, Math.sin(a) * 1.2);
      const { forward } = stage.mind.moved, now = { ...forward };
      most = Math.max(most, Math.acos(Math.min(1, now.x * was.x + now.z * was.z)) / stage.dt);
      was = now;
    });
    expect(most).toBeLessThan(B.turns * 1.05);
  });

  it('does something about those who bite it where its jaws don’t get: it shakes itself, and by turns charges out from among them', () => {
    const stage = new Stage(BEETLE);
    stage.step();
    const { forward: { x, z } } = stage.mind.moved, all = [stage.puts('a1', z * 0.9, -x * 0.9), stage.puts('a2', -z * 0.9, x * 0.9)];
    let next = 0;
    stage.plays(14, () => {
      // They come after it wherever it goes, and bite its waist.
      const { at: { wx, wz }, forward: f } = stage.mind.moved, home = at(0, 0);
      for (const [i, a] of all.entries()) a.at = at(wx - home.wx + (i === 0 ? f.z : -f.z) * 0.9, wz - home.wz + (i === 0 ? -f.x : f.x) * 0.9);
      if ((next -= stage.dt) > 0) return;
      next = 0.6;
      for (const a of all) stage.mind.bitten(a.name, 'weak', 0.01);
    });
    const did = stage.acts.filter(({ act }) => act === 'shakes' || act === 'rears').map(({ act }) => act);
    expect(did.slice(0, 4)).toEqual(['shakes', 'rears', 'shakes', 'rears']);
    // The shaking gets both of them, after its sign.
    const [first] = stage.acts.filter((a) => a.act === 'shakes'), thrown = stage.blows.filter((b) => b.attack === 'shake').slice(0, 2);
    expect(thrown.map((b) => b.on).sort()).toEqual(['a1', 'a2']);
    for (const { t } of thrown) expect(t - first.t).toBeGreaterThanOrEqual(LEAST_SIGN);
  });

  it('forgets whoever has gone a few steps away, and follows nobody', () => {
    const { stage, her } = rearing();
    her.at = at(40, 40);
    stage.until(() => stage.mind.after === null, 5);
    stage.plays(20, () => expect(stage.mind.after).toBeNull());
    expect(stage.blows).toHaveLength(0);
  });

});

describe('all of them', () => {
  it('flinch at a bite that hurts, but not at every one, nor at a hatchling’s nip', () => {
    for (const species of ALL) {
      const stage = new Stage(species);
      stage.puts('a1', 9, 9);
      stage.plays(0.2);
      stage.mind.bitten('a1', 'legs', MINDS[species].mind.winces * 0.5);
      expect(stage.act, species).not.toBe('flinches');
      stage.mind.bitten('a1', 'legs', 0.02);
      stage.step();
      expect(stage.act, species).toBe('flinches');
      stage.plays(0.5);
      const many = stage.many('flinches');
      stage.mind.bitten('a1', 'legs', 0.02);
      stage.plays(0.1);
      expect(stage.many('flinches'), species).toBe(many);
    }
  });

  it('do the same with the same name, and something else with another', () => {
    for (const species of ALL) {
      const plays = (n: number): string => {
        const stage = new Stage(species, { n });
        stage.puts('a1', 5, 2);
        stage.plays(30);
        return JSON.stringify([stage.acts, stage.mind.moved.at]);
      };
      expect(plays(1)).toBe(plays(1));
      expect(plays(1)).not.toBe(plays(2));
    }
  });

  it('are no better or worse on a slow phone: somebody who stands there is hit by everything that comes, whatever the frame rate', () => {
    for (const species of ALL) {
      const sign = SIGNS[species], attack = species === BEETLE ? 'toss' : 'bite', all = [15, 20, 30, 60, 120].map((fps) => {
        let signs = 0, hits = 0;
        for (const n of [0, 1, 2, 3]) {
          const stage = new Stage(species, { fps, n }), her = stage.puts('a1', 3, 0), home = at(0, 0);
          if (species === MIMIC) decided(stage.mind);
          stage.plays(24, () => {
            // Without a reason the ant mimic does nothing to an ant.
            if (species === MIMIC && Math.floor(stage.t) !== Math.floor(stage.t - stage.dt)) stage.mind.bitten('a1', 'legs', 0);
            // Before the beetle she always stands where it looks, and it minds her.
            const { act, at: { wx, wz }, forward: { x, z } } = stage.mind.moved;
            if (species === BEETLE && (act === 'stands' || act === 'watches')) her.at = at(wx - home.wx + x * 2.6, wz - home.wz + z * 2.6);
          });
          signs += stage.many(sign);
          hits += stage.blows.filter((b) => b.attack === attack).length;
        }
        // The last one may not be over yet.
        expect(signs - hits, `${species} at ${fps}`).toBeLessThanOrEqual(4);
        return hits;
      });
      // The cane spider leaves whoever does nothing to her alone after two.
      expect(Math.min(...all), `${species} ${all.join(' ')}`).toBeGreaterThan(species === CANE ? 7 : 10);
      expect(Math.max(...all) / Math.min(...all), `${species} ${all.join(' ')}`).toBeLessThan(1.35);
    }
  });

  it('take a long hitch as a short one', () => {
    const stage = new Stage(SPIDER);
    stage.puts('a1', 5, 0);
    stage.plays(1);
    const { at: { wx, wz } } = stage.mind.moved;
    stage.mind.step(20, 1, { all: stage.all, light: 1, ground: stage.ground });
    expect(Math.hypot(stage.mind.moved.at.wx - wx, stage.mind.moved.at.wz - wz)).toBeLessThan(6);
  });
});
