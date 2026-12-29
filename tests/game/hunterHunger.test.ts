/**
 * WHY ONE OF THEM GOES FOR SOMEBODY, AND FOR WHOM: how hungry it is, what the chance is that it begins and what moves that up and down, whom it takes when there are several, what comes of it when it has caught somebody, and what the beetle
 * lives on. How they stalk and strike is in `hunterMind.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { chanceOf, type Case } from '../../src/game/hunters/mind/chance';
import type { SeatNow } from '../../src/game/hunters/mind/contract';
import { mindOf } from '../../src/game/hunters/mind/make';
import { countsFor, SPIDER as SPIDER_NUMBERS, strengthOf } from '../../src/game/hunters/mind/numbers';
import { fillBy, habitsFor, likes, MEALS, type Habits } from '../../src/game/wildlife/habits';
import { at, BEETLE, HUNGRY, seatOf, SPIDER, Stage } from './hunterMindRig';

const spider = habitsFor(SPIDER) as Habits, beetle = habitsFor(BEETLE) as Habits, S = SPIDER_NUMBERS.mind;
const FLY = { what: 'housefly', counts: 0, length: 0.65 }, WORKER = { counts: countsFor({ kind: 'worker', growth: 1 }), length: 0.45 };

/** A grown Worker by herself on open ground, before one of level 1 that has just got hungry. */
const usual = (h: Habits, of: typeof SPIDER | typeof BEETLE, more: Partial<Case> = {}): Case => ({
  hunger: h.hunger.seeks, likes: likes(h, 'ant'), fill: fillBy(h, WORKER.length, h.kind.lengthMm[1] / 10), counts: WORKER.counts, company: more.counts ?? WORKER.counts, own: strengthOf(seatOf(of, at(0, 0)).stats), intrudes: false, far: 20, health: 1,
  isQuick: false, isSteep: false, ...more,
});

describe('the chance that one begins with somebody', () => {
  it('is what its row says when nothing speaks for it or against it: three of ten for the spider and one of twenty for the beetle', () => {
    expect(chanceOf(spider, usual(spider, SPIDER))).toBeCloseTo(0.3, 1);
    expect(Math.abs(chanceOf(spider, usual(spider, SPIDER)) - spider.aggression)).toBeLessThan(0.02);
    expect(Math.abs(chanceOf(beetle, usual(beetle, BEETLE, { far: 5 })) - beetle.aggression)).toBeLessThan(0.02);
  });

  it('goes up when it is hungrier, when it likes her better, when she is weaker, and when she has come into its territory', () => {
    const c = usual(spider, SPIDER), usually = chanceOf(spider, c);
    for (const more of [{ hunger: 0.9 }, { likes: 0.6 }, { counts: 0.4, company: 0.4 }, { intrudes: true }]) expect(chanceOf(spider, { ...c, ...more }), JSON.stringify(more)).toBeGreaterThan(usually * 1.15);
    // A fly before a hungry one is as good as eaten, and an ant before a starving one still has a chance.
    expect(chanceOf(spider, { ...c, likes: 1, counts: 0, company: 0 })).toBe(1);
    expect(chanceOf(spider, { ...c, hunger: 1 })).toBeLessThan(0.65);
  });

  it('goes down when it isn’t hungry, when there is next to nothing to eat of her, when she is stronger, has others beside her, or is far from its home, up a slope or too fast, and when it is hurt itself', () => {
    const c = usual(spider, SPIDER), usually = chanceOf(spider, c);
    const less: readonly Partial<Case>[] = [{ hunger: 0.1 }, { fill: 0.01 }, { counts: c.own * 1.1, company: c.own * 1.1 }, { company: c.counts + 2 }, { far: 0.8 * spider.follows.leash }, { isSteep: true }, { isQuick: true }, { health: 0.5 }];
    for (const more of less) expect(chanceOf(spider, { ...c, ...more }), JSON.stringify(more)).toBeLessThan(usually * 0.8);
  });

  it('is none at all with somebody much too strong or in too much company, but hunger makes it bolder', () => {
    const c = usual(spider, SPIDER), { dares, company, bold } = spider.begins;
    const strong = { counts: c.own * dares * 1.1, company: c.own * dares * 1.1 }, many = { company: c.own * company * 1.1 };
    for (const more of [strong, many]) {
      expect(chanceOf(spider, { ...c, ...more }, 100)).toBe(0);
      expect(chanceOf(spider, { ...c, ...more, hunger: 0.95 })).toBeGreaterThan(0);
    }
    expect(bold).toBeGreaterThan(1.1);
    // The more of them there are, the less it likes it. And with its own kind beside it, the more it dares.
    const by = [0, 1, 2, 3].map((n) => chanceOf(spider, { ...c, company: c.counts + n }));
    for (let i = 1; i < by.length; i += 1) expect(by[i]).toBeLessThan(by[i - 1]);
    expect(chanceOf(spider, { ...c, own: 3 * c.own, company: c.counts + 3 })).toBeGreaterThan(by[3]);
  });

  it('takes no notice of hunger where there is nothing to eat: a hungry beetle is no worse than a full one', () => {
    const c = usual(beetle, BEETLE, { far: 5 });
    expect(chanceOf(beetle, { ...c, hunger: 1 })).toBe(chanceOf(beetle, { ...c, hunger: 0 }));
  });

  it('is so many times as much as the world says, never more than always, and nothing where the world says 0', () => {
    const c = usual(spider, SPIDER), usually = chanceOf(spider, c);
    expect(chanceOf(spider, c, 0.5)).toBeCloseTo(usually / 2, 9);
    expect(chanceOf(spider, c, 100)).toBe(1);
    expect(chanceOf(spider, c, 0)).toBe(0);
  });

  it('is another matter with whoever can do it no harm: there it goes by hunger and the prey table alone, whatever the world says', () => {
    const fly = { ...usual(spider, SPIDER), likes: likes(spider, 'housefly'), counts: 0, company: 0 }, aphid = { ...fly, likes: likes(spider, 'aphid'), fill: 0.01 };
    for (const temper of [0, 1, 3]) {
      expect(chanceOf(spider, fly, temper)).toBe(1);
      // Not hungry it takes nobody. Then not everything, and starving whatever there is.
      expect(chanceOf(spider, { ...fly, hunger: spider.hunger.seeks - 0.01 }, temper)).toBe(0);
      expect(chanceOf(spider, aphid, temper)).toBeCloseTo(likes(spider, 'aphid'), 9);
      expect(chanceOf(spider, { ...aphid, hunger: 1 }, temper)).toBe(1);
      expect(chanceOf(spider, { ...aphid, likes: 0, hunger: 1 }, temper)).toBe(0);
    }
  });
});

describe('the lot', () => {
  it('stays the same for the whole meeting, and what it is held against changes only when something big has', () => {
    const stage = new Stage(SPIDER, { away: 25 }), her = stage.puts('a1', 9, 0);
    stage.temper = 0.01;
    stage.plays(1);
    const { lot, chance } = stage.mind.meetingWith('a1') ?? { lot: -1, chance: -1 }, now = (): number => stage.mind.meetingWith('a1')?.chance ?? -1;
    expect(chance).toBeGreaterThan(0);
    // Time goes by, and that is all.
    stage.mind.hunger = HUNGRY;
    stage.light = 0;
    stage.plays(30);
    stage.light = 1;
    stage.plays(1);
    expect(now()).toBe(chance);
    // Now others are with her, now they have gone, now she stands right before its home, and now it is starving.
    stage.puts('g1', 9.5, 1);
    stage.plays(0.5);
    const guarded = now();
    expect(guarded).toBeLessThan(chance);
    stage.takes('g1');
    stage.plays(0.5);
    expect(now()).toBeCloseTo(chance, 4);
    stage.mind.hunger = 1;
    stage.plays(0.5);
    expect(now()).toBeGreaterThan(chance);
    her.at = at(-20, 0);
    stage.mind.bitten('nobody', 'legs', 0);
    stage.plays(2);
    expect(stage.mind.meetingWith('a1')?.lot).toBe(lot);
  });
});

describe('a spider that isn’t hungry', () => {
  it('goes for nobody, however near a fly sits, and sits longer in one place', () => {
    const stage = new Stage(SPIDER, { hunger: 0.05, away: 20 });
    stage.puts('i:housefly:0.0.1', 6, 0, FLY);
    stage.puts('a1', 7, 3);
    stage.plays(40, () => expect(stage.mind.after).toBeNull());
    expect(['rests', 'about']).toContain(stage.mind.tells.doing);
    expect(stage.mind.tells.hunger).toBeLessThan(0.06);
  });

  it('still minds who comes into her territory, but nobody who can do no harm there, and answers whoever bites her', () => {
    const near = new Stage(SPIDER, { hunger: 0.05 });
    near.puts('i:housefly:0.0.1', 5, 0, FLY);
    near.plays(5, () => expect(near.mind.after).toBeNull());
    near.puts('a1', 6, 4);
    near.until(() => near.mind.after === 'a1', 5);
    // It isn't hunger. But neither has that one done anything to her.
    expect(near.mind.tells).toMatchObject({ doing: 'hunts', on: 'a1' });
    const bitten = new Stage(SPIDER, { hunger: 0.05, away: 25 });
    bitten.puts('a1', 3, 0);
    bitten.temper = 0;
    bitten.plays(1);
    bitten.mind.bitten('a1', 'legs', 0.01);
    bitten.until(() => bitten.mind.after === 'a1', 5);
    expect(bitten.mind.tells.doing).toBe('defends');
  });

  it('and one that is says so: she looks for something to eat, by day, until she has found somebody', () => {
    const stage = new Stage(SPIDER, { hunger: 0.6, away: 25 }), said = new Set<string>();
    stage.plays(30, () => said.add(`${stage.mind.tells.doing} ${stage.mind.tells.on}`));
    said.delete('rests null');
    expect([...said]).toEqual(['hunts null']);
    stage.light = 0;
    stage.plays(20);
    expect(stage.mind.tells.doing).toBe('rests');
  });

  it('gets hungry by the clock, in as many minutes as her row says', () => {
    const stage = new Stage(SPIDER, { hunger: 0.2, fps: 2 });
    stage.plays(600);
    expect(stage.mind.hunger).toBeCloseTo(0.2 + 10 / spider.hunger.lasts, 3);
  });
});

describe('whom a hungry one takes', () => {
  /** Whom she goes for first of those who are there: name, how far off to the east and to the south, and what she is. */
  function takes(...them: readonly (readonly [string, number, number, Parameters<Stage['puts']>[3]?])[]): string | null {
    const stage = new Stage(SPIDER, { away: 25 });
    // She looks east, and sees all of them in the same moment.
    (stage.mind as unknown as { tread: { heading: number } }).tread.heading = Math.PI / 2;
    for (const [name, x, z, more] of them) stage.puts(name, x, z, more);
    stage.until(() => stage.mind.after !== null, 5);
    return stage.mind.after;
  }

  it('is a fly before an ant, though the ant is nearer', () => {
    expect(takes(['a1', 6, 1.5], ['i:housefly:0.0.1', 8, -1, FLY])).toBe('i:housefly:0.0.1');
  });

  it('is the nearest of those she likes the same, and a player is nothing special', () => {
    for (const [near, far] of [['c:n:0:4', 'a1'], ['a1', 'c:n:0:4'], ['g:a1:2', 'a1']]) expect(takes([far, 9, -1.5], [near, 6, 1.5]), near).toBe(near);
  });

  it('is the weaker of two who are as near as each other', () => {
    expect(takes(['a1', 8, 1.5, { counts: 1.3 }], ['a2', 8, -1.5, { counts: 0.4, length: 0.4 }])).toBe('a2');
  });

  it('is nobody up on her wings or on a stem over her head', () => {
    const stage = new Stage(SPIDER, { away: 25 });
    stage.puts('i:housefly:0.0.1', 5, 0, { ...FLY, flies: true, height: 3 });
    stage.puts('i:housefly:0.0.2', 6, 1, { ...FLY, height: 4 });
    stage.puts('i:aphid:0.0.3', 5, 2, { what: 'aphid', counts: 0, length: 0.2, height: 6 });
    stage.plays(10, () => expect(stage.mind.after).toBeNull());
  });

  it('is an ant before a fly for one that was brought here for trying out', () => {
    const stage = new Stage(SPIDER, { hunger: 0.9, mind: (seat) => mindOf({ ...seat, eager: true }) });
    stage.temper = 0;
    stage.puts('i:housefly:0.0.1', 4, 2, FLY);
    stage.puts('a1', 9, 0);
    stage.until(() => stage.mind.after !== null, 5);
    expect(stage.mind.after).toBe('a1');
  });

  it('keeps no list of all the small ones she has ever seen', () => {
    const stage = new Stage(SPIDER, { away: 25, hunger: 0.9 }), { met } = stage.mind as unknown as { met: Map<string, unknown> };
    for (let i = 0; i < 40; i += 1) {
      stage.puts(`i:aphid:0.0.${i}`, 6, 2, { what: 'aphid', counts: 0, length: 0.2, height: 5 });
      stage.plays(0.2);
      stage.takes(`i:aphid:0.0.${i}`);
    }
    stage.plays(S.parts + 5);
    expect(met.size).toBe(0);
  });

  it('is nobody at night, for one who hunts by day', () => {
    const stage = new Stage(SPIDER, { away: 25, hunger: 0.8 });
    stage.light = 0;
    stage.puts('i:housefly:0.0.1', 4, 0, FLY);
    stage.plays(10, () => expect(stage.mind.after).toBeNull());
  });
});

describe('a fly she goes for', () => {
  const NAME = 'i:housefly:0.0.1';

  it('is caught in the most peaceful world there is, where no ant has anything to fear', () => {
    const stage = new Stage(SPIDER, { away: 25 });
    stage.temper = 0;
    stage.puts('a1', 6, 2);
    stage.puts(NAME, 8, -2, FLY);
    stage.until(() => stage.mind.taken.length > 0, 30, () => expect(stage.mind.after ?? NAME).toBe(NAME));
    expect(stage.mind.taken).toEqual([NAME]);
  });

  it('is crept up to, gets the same sign as anybody, is caught with one bite, and nobody hears of a blow', () => {
    const stage = new Stage(SPIDER, { away: 25 }), caught: string[] = [];
    stage.puts(NAME, 9, 0, FLY);
    stage.until(() => {
      caught.push(...stage.mind.taken);
      return caught.length > 0;
    }, 30);
    expect(caught).toEqual([NAME]);
    expect(stage.blows).toHaveLength(0);
    const did = stage.acts.map(({ act }) => act);
    expect(did.indexOf('crouches')).toBeGreaterThan(did.indexOf('creeps'));
    expect(did.indexOf('leaps')).toBeGreaterThan(did.indexOf('crouches'));
  });

  /** She has caught it just now, seven centimetres off. */
  function caught(n = 0): Stage {
    const stage = new Stage(SPIDER, { away: 25, n });
    stage.puts(NAME, 7, 0, FLY);
    stage.until(() => stage.mind.taken.length > 0, 30);
    stage.takes(NAME);
    return stage;
  }

  it('goes along in her jaws a little aside, is eaten there for as long as that takes, and then it is gone', () => {
    for (const n of [0, 1, 2]) {
      const stage = caught(n), from = { at: { ...stage.mind.moved.at } }, { hunger } = stage.mind, fill = fillBy(spider, FLY.length, stage.mind.long);
      expect(stage.mind.carries).toEqual({ name: NAME, what: 'housefly', length: FLY.length });
      stage.puts('i:housefly:0.0.2', 14, 2, FLY);
      stage.step();
      expect(stage.mind.tells).toMatchObject({ doing: 'eats', on: NAME });
      stage.until(() => stage.act === 'walks', 3);
      stage.until(() => stage.act === 'stands', 6);
      const [least, most] = MEALS.aside;
      expect(stage.far(from)).toBeGreaterThan(least - 0.6);
      expect(stage.far(from)).toBeLessThan(most + 0.6);
      // As long as she is on her way she gets no fuller.
      expect(stage.mind.hunger).toBeGreaterThan(hunger - 0.01);
      const seconds = stage.until(() => stage.mind.carries === null, 60);
      expect(seconds).toBeCloseTo(fill * spider.hunger.takes, 0);
      expect(stage.act).toBe('stands');
      expect(hunger - stage.mind.hunger).toBeCloseTo(fill, 2);
      // She isn't hungry any more, and the next one has nothing to fear.
      stage.plays(20, () => expect(stage.mind.after).toBeNull());
      expect(stage.mind.taken).toHaveLength(0);
    }
  });

  it('is carried farther on when somebody comes near, and let go of when that one bites her', () => {
    const stage = caught(), home = at(0, 0);
    stage.until(() => stage.act === 'walks', 3);
    stage.until(() => stage.act === 'stands', 6);
    const { at: { wx, wz } } = stage.mind.moved, her = stage.puts('a1', wx - home.wx + 3, wz - home.wz);
    stage.until(() => stage.far(her) > 5, 6);
    expect(stage.mind.carries?.name).toBe(NAME);
    stage.mind.bitten('a1', 'legs', 0.01);
    stage.until(() => stage.mind.after === 'a1', 3);
    expect(stage.mind.carries).toBeNull();
    expect(stage.mind.tells.doing).toBe('defends');
  });

  it('is in her jaws already when the clock had her at that, and nobody is told that she has caught it', () => {
    const half = (on: string): Stage => new Stage(SPIDER, { away: 25, now: { doing: 'eats', on, hunger: 0.4 } }), stage = half(NAME);
    expect(stage.mind.carries).toMatchObject({ name: NAME, what: 'housefly' });
    stage.step();
    expect(stage.mind.tells).toMatchObject({ doing: 'eats', on: NAME });
    stage.until(() => stage.mind.carries === null, 30, () => expect(stage.mind.taken).toHaveLength(0));
    // Something to drink she carries nowhere, and what nobody has heard of isn't there.
    const drinks = half('nectar'), nothing = half('no such thing');
    drinks.step();
    nothing.step();
    expect([drinks.mind.carries, drinks.mind.tells.doing, nothing.mind.carries, nothing.mind.tells.doing]).toEqual([null, 'eats', null, 'rests']);
  });

  it('hears about every second leap in time, and an aphid hardly ever', () => {
    const quiet = (what: string): number => {
      let unheard = 0, all = 0;
      for (let n = 0; n < 80; n += 1) {
        // Starving, or she would leave some of them be.
        const stage = new Stage(SPIDER, { n, away: 25, hunger: 1 });
        stage.puts(NAME, 4, 0, { ...FLY, what });
        stage.until(() => stage.act === 'leaps', 20);
        all += 1;
        unheard += stage.mind.isUnheard ? 1 : 0;
      }
      return unheard / all;
    };
    expect(Math.abs(quiet('housefly') - 0.5)).toBeLessThan(0.17);
    expect(quiet('aphid')).toBeGreaterThan(0.8);
    // Whoever is no small prey sees to herself.
    const stage = new Stage(SPIDER);
    stage.puts('a1', 4, 0);
    stage.until(() => stage.act === 'leaps', 20);
    expect(stage.mind.isUnheard).toBe(false);
  });
});

describe('the beetle', () => {
  const TREE = { at: at(20, 0), round: 3 };
  /** By night or by day, so hungry, with a tree by its home and leaves on the ground everywhere. */
  function house(light: number, hunger: number, has: readonly string[] = ['sap', 'litter', 'cover'], now: Partial<SeatNow> = {}): Stage {
    const stage = new Stage(BEETLE, { hunger, now });
    stage.light = light;
    stage.finds = (what, _at, within) => (!has.includes(what) || within < 17 ? null : what === 'litter' ? { at: at(0, 3), round: 0 } : TREE);
    return stage;
  }

  it('goes to the foot of a tree by night when it is hungry, eats there until it is full, and then goes about', () => {
    const stage = house(0, 0.6);
    stage.until(() => stage.mind.tells.doing === 'eats', 40);
    expect(stage.mind.tells.on).toBe('sap');
    expect(stage.far(TREE)).toBeLessThan(TREE.round + 1.5);
    const seconds = stage.until(() => stage.mind.tells.doing !== 'eats', 200);
    expect(seconds).toBeCloseTo(0.6 * beetle.hunger.takes, -1);
    expect(stage.mind.hunger).toBeLessThan(0.02);
    stage.plays(60);
    expect(stage.far(TREE)).toBeGreaterThan(6);
  });

  it('eats what lies rotten when there is no tree, and nothing where there is nothing', () => {
    const stage = house(0, 0.6, ['litter']);
    stage.until(() => stage.mind.tells.doing === 'eats', 40);
    expect(stage.mind.tells.on).toBe('litter');
    const poor = house(0, 0.6, []);
    poor.plays(60, () => expect(poor.mind.tells.doing).not.toBe('eats'));
    expect(poor.many('walks')).toBeGreaterThan(0);
  });

  it('goes on eating until it is full when the clock had it at that', () => {
    const stage = house(0, 0.2, undefined, { doing: 'eats', on: 'sap' });
    stage.until(() => stage.mind.tells.doing === 'eats', 40);
    stage.until(() => stage.mind.hunger === 0, 60);
  });

  it('isn’t after anything when it isn’t hungry', () => {
    const stage = house(0, 0.1);
    stage.plays(40, () => expect(stage.mind.tells.doing).not.toBe('eats'));
  });

  it('sits under something by day, however hungry it is, and minds whoever bites it there', () => {
    const stage = house(1, 0.9);
    stage.plays(40);
    expect(stage.far(TREE)).toBeLessThan(TREE.round + 1.5);
    stage.plays(60, () => expect(stage.mind.tells.doing).toBe('rests'));
    const { at: { wx, wz } } = stage.mind.moved, home = at(0, 0);
    stage.puts('a1', wx - home.wx - 2, wz - home.wz);
    stage.mind.bitten('a1', 'legs', 0.01);
    stage.step();
    stage.mind.bitten('a1', 'legs', 0.01);
    stage.until(() => stage.act === 'rears', 8);
    expect(stage.mind.tells.doing).toBe('defends');
  });
});

describe('a grown Worker who meets a spider', () => {
  it('has her after her in three meetings of ten when the spider is hungry, and in none when it has eaten', () => {
    const went = (hunger: number): number => {
      let many = 0;
      for (let n = 0; n < 200; n += 1) {
        const stage = new Stage(SPIDER, { n, fps: 20, away: 25, hunger });
        stage.temper = 1;
        stage.puts('a1', 7, 0);
        let goes = false;
        stage.plays(1.5, () => { goes ||= stage.mind.after === 'a1'; });
        many += goes ? 1 : 0;
      }
      return many / 200;
    };
    expect(Math.abs(went(HUNGRY) - 0.3)).toBeLessThan(0.09);
    // Out of its territory a full one lets everybody be.
    expect(went(0.2)).toBe(0);
    expect(S.leash).toBe(spider.follows.leash);
  });
});
