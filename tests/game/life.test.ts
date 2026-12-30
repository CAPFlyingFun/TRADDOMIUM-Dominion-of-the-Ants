/** The rules everything alive is built on. */
import { describe, expect, it } from 'vitest';
import { ANT_KIND_IDS, ANT_KINDS } from '../../src/game/ants/kinds';
import { Happenings } from '../../src/game/life/happenings';
import { HIGHEST_LEVEL, learn, newLife, pointsLeft, readLife, sizeAt, stageOf, STAGES, STAT_IDS, xpFor } from '../../src/game/life/life';
import { allyName, foodName, insectName, nestName, sortOf } from '../../src/game/life/names';
import { statsOf } from '../../src/game/life/stats';

describe('names', () => {
  it('say what sort of thing they mean, and nothing can be called what makes no sense', () => {
    expect(['1.2999.-1066.17', insectName('aphid', 12, -7, 3), nestName(0), foodName(41), allyName(7), 'a3'].map(sortOf))
      .toEqual(['thing', 'insect', 'nest', 'food', 'ally', 'player']);
    for (const no of ['', 'x', 'i:aphid', 'i:Aphid:1.2.3', 'n:-1', 'f:', 'h:1x', 'a', '9.1.1.1', null, 7, {}]) expect(sortOf(no)).toBeNull();
  });
});

describe('growing up', () => {
  it('goes through five stages without a jump, and an adult is as long as her kind is', () => {
    expect(STAGES.map((s) => s.id)).toEqual(['hatchling', 'juvenile', 'adolescent', 'subadult', 'adult']);
    expect([0, 0.24, 0.25, 0.5, 0.99, 1].map((g) => stageOf(g).id)).toEqual(['hatchling', 'hatchling', 'juvenile', 'adolescent', 'subadult', 'adult']);
    expect(sizeAt(1)).toBe(1);
    for (let g = 0.01; g <= 1; g += 0.01) {
      const more = sizeAt(g) - sizeAt(g - 0.01);
      expect(more).toBeGreaterThan(0);
      expect(more).toBeLessThan(0.02);
    }
  });
  it('only the Flyer can start a nest', () => {
    expect(ANT_KIND_IDS.filter((id) => ANT_KINDS[id].foundsNests)).toEqual(['flyer']);
  });
});

describe('levels', () => {
  it('take more each time, carry over what is left, and end where the world says', () => {
    const life = newLife('a1', 'worker', 'p-anna');
    expect(learn(life, xpFor(1) - 1)).toBe(0);
    expect(learn(life, 1 + xpFor(2) + 5)).toBe(2);
    expect(life).toMatchObject({ level: 3, xp: 5 });
    for (let l = 1; l < HIGHEST_LEVEL; l += 1) expect(xpFor(l + 1)).toBeGreaterThan(xpFor(l));
    learn(life, 1e12);
    expect(life).toMatchObject({ level: 150, xp: 0 });
    learn(life, 1e12, 2000);
    expect(life.level).toBe(2000);
  });
  it('give points that make her better, by less each time and never past the most', () => {
    // Of no species in particular, as a nestmate is: what each of them makes of these is in `species.test.ts`.
    const life = newLife('c:n:0:9', 'soldier');
    life.growth = 1;
    life.level = 150;
    expect(statsOf(life)).toEqual({ health: 725, bite: 1.6, carry: 1.5, food: 600, water: 600, stamina: 100, pack: 3 });
    let last = statsOf(life).health, step = Infinity;
    for (let n = 1; n < 150; n += 1) {
      life.points.health = n;
      const now = statsOf(life).health;
      expect(now - last).toBeGreaterThan(0);
      expect(now - last).toBeLessThan(step);
      step = now - last;
      last = now;
    }
    expect(last).toBeLessThan(725 * 2);
    expect(pointsLeft(life)).toBe(0);
    // A hatchling lifts three tenths of what she will, and bites nearly half as hard: that is what lands, and what is said of it.
    expect(statsOf(newLife('c:n:0:1', 'worker'))).toEqual({ health: 150, stamina: 100, pack: 0.6, carry: 0.3, bite: 0.45, food: 50, water: 50 });
  });
});

describe('a life out of a save', () => {
  it('comes back as it was, and older or broken ones as well as they can', () => {
    const life = newLife('h:7', 'flyer', 'p-anna', 'n:0');
    Object.assign(life, { growth: 0.42, level: 9, xp: 30, food: 0.2, points: { carry: 5, health: 3 } });
    expect(readLife(JSON.parse(JSON.stringify(life)))).toEqual(life);
    expect(readLife({ name: 'a1', species: 'worker' })).toEqual(newLife('a1', 'worker'));
    expect(readLife({ name: 'a1', species: 'worker', level: 3, points: { bite: 99, health: 4, x: 1 }, health: 7, water: NaN, xp: 1e9, home: 'f:2' }))
      .toMatchObject({ points: { health: 2 }, health: 1, water: 1, xp: xpFor(3) - 1, home: null });
    for (const no of [null, 5, {}, { name: 'n:1', species: 'worker' }, { name: 'a1', species: 'dragon' }]) expect(readLife(no)).toBeNull();
    expect(STAT_IDS).toHaveLength(7);
  });
});

describe('what happened', () => {
  it('is heard by everyone who listens for it, in the order it happened, even when one thing sets off another', () => {
    const all = new Happenings(), heard: string[] = [];
    all.on('ate', () => {
      heard.push('quest');
      all.tell({ what: 'finished', who: 'a1', quest: 'eat', xp: 10 });
    });
    const off = all.on('ate', (h) => heard.push(`screen ${h.amount}`));
    all.on('finished', (h) => heard.push(`xp ${h.xp}`));
    all.tell({ what: 'ate', who: 'a1', from: 'f:1', amount: 2 });
    expect(heard).toEqual(['quest', 'screen 2', 'xp 10']);
    off();
    all.tell({ what: 'ate', who: 'a1', from: 'f:1', amount: 3 });
    expect(heard).toEqual(['quest', 'screen 2', 'xp 10', 'quest', 'xp 10']);
  });
});
