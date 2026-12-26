/** What nestmates want to do, and when: their days, their needs, and who comes when somebody calls. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { COLONY, folkOf, matePartsOf, WISHES, type Wish } from '../../src/game/colony/contract';
import { dangerNear } from '../../src/game/colony/danger';
import { answers, chooses, COLONY_NUMBERS, dayOf, dice, type AtHome, type Hearer } from '../../src/game/colony/mind';
import { callWords } from '../../src/game/controls/Hud';

const ALL: AtHome = { at: () => 0, has: () => true, company: true }, WELL = { food: 1, water: 1 };
const at = (seconds: number, seed = 1) => COLONY.map((kind, i) => dayOf(seed, i + 1, kind, seconds));

describe('their days', () => {
  it('are the same for everybody who asks, and go on without a gap', () => {
    for (const n of [1, 3, 12]) {
      let day = dayOf(5, n, COLONY[n - 1], 1000);
      for (let i = 0; i < 40; i += 1) {
        expect(day.until).toBeGreaterThan(day.from);
        expect(dayOf(5, n, COLONY[n - 1], day.until - 0.5)).toMatchObject({ wish: day.wish, piece: day.piece });
        const next = dayOf(5, n, COLONY[n - 1], day.until + 0.5);
        expect(next.piece).not.toBe(day.piece);
        expect(Math.abs(next.from - day.until)).toBeLessThan(1);
        day = next;
      }
    }
  });

  it('are never all alike: at any time they are at four things or more, and a few of them rest', () => {
    let resting = 0, asked = 0;
    for (const seed of [1, 41, 303]) for (let t = 0; t < 7200; t += 60) {
      const now = at(t, seed), kinds = new Set(now.map((d) => d.wish)), rests = now.filter((d) => d.wish === 'rests').length;
      expect(kinds.size, `${seed} ${t}`).toBeGreaterThanOrEqual(4);
      expect(rests).toBeLessThan(8);
      resting += rests;
      asked += 12;
    }
    expect(resting / asked).toBeGreaterThan(0.15);
    expect(resting / asked).toBeLessThan(0.3);
  });

  it('are a worker’s or a soldier’s, and neither is barred from what the other does', () => {
    const count = (kind: 'worker' | 'soldier'): Record<Wish, number> => {
      const out = Object.fromEntries(WISHES.map((w) => [w, 0])) as Record<Wish, number>;
      COLONY.forEach((k, i) => { if (k === kind) for (let t = 0; t < 60_000; t += 30) out[dayOf(9, i + 1, k, t).wish] += 1; });
      return out;
    };
    const worker = count('worker'), soldier = count('soldier'), all = (c: Record<Wish, number>): number => Object.values(c).reduce((a, b) => a + b, 0) - c.rests;
    expect((worker.tends + worker.explores + worker.seed + worker.sweet + worker.dew) / all(worker)).toBeGreaterThan(0.75);
    expect((soldier.guards + soldier.patrols + soldier.escorts) / all(soldier)).toBeGreaterThan(0.75);
    for (const w of WISHES) if (w !== 'meat') expect([w, worker[w] > 0, soldier[w] > 0]).toEqual([w, true, true]);
  });
});

describe('what she does next', () => {
  const day = (wish: Wish) => ({ wish, from: 0, until: 100, piece: 1 }), many = (d: Wish, home: AtHome, her = WELL): Set<Wish> => new Set(Array.from({ length: 60 }, (_, i) => chooses('worker', day(d), her, home, (i + 0.5) / 60)));
  it('is what she needs herself before anything else', () => {
    expect(many('rests', ALL, { food: 0.9, water: 0.2 })).toEqual(new Set(['dew']));
    expect(many('patrols', ALL, { food: 0.2, water: 0.9 })).toEqual(new Set(['sweet']));
    // With none to be had she goes on with her day.
    expect(many('patrols', { ...ALL, has: () => false }, { food: 0.2, water: 0.2 }).has('dew')).toBe(false);
  });

  it('is mostly what her day says, and never what enough are at or what there is none of', () => {
    const wishes = Array.from({ length: 200 }, (_, i) => chooses('worker', day('patrols'), WELL, ALL, (i + 0.5) / 200));
    expect(wishes.filter((w) => w === 'patrols').length).toBeGreaterThan(wishes.length * 0.05);
    const full = many('seed', { ...ALL, at: (w) => (w === 'seed' ? COLONY_NUMBERS.most.seed : 0) });
    expect(full.has('seed')).toBe(false);
    expect(many('seed', { ...ALL, has: (w) => w !== 'seed' }).has('seed')).toBe(false);
    expect(many('escorts', { ...ALL, company: false }).has('escorts')).toBe(false);
    expect(many('rests', ALL)).toEqual(new Set(['rests']));
    expect(many('rests', { ...ALL, at: (w) => (w === 'rests' ? 9 : 0) }).has('rests')).toBe(false);
    // There is always something.
    expect([...many('seed', { at: () => 99, has: () => false, company: false })]).toEqual(['explores']);
  });

  it('is only what is done in her nest: in the tutorial anthill nobody goes out', () => {
    const { kinds, may } = folkOf('n:1'), done = new Set<Wish>();
    expect([folkOf('n:0').kinds, folkOf('n:41').kinds.length, kinds.length]).toEqual([COLONY, 12, 4]);
    expect([matePartsOf('c:n:1:2')?.kind, matePartsOf('c:n:1:5'), matePartsOf('c:n:0:5')?.kind]).toEqual(['soldier', null, 'worker']);
    kinds.forEach((kind, i) => {
      for (let t = 0; t < 9000; t += 45) done.add(dayOf(1, i + 1, kind, t, may).wish);
      for (let k = 0; k < 40; k += 1) for (const at of [0, 9]) done.add(chooses(kind, day('explores'), { food: 0.2, water: 0.2 }, { ...ALL, may, at: () => at }, (k + 0.5) / 40));
    });
    expect([...done].sort()).toEqual(['guards', 'rests', 'tends']);
  });

  it('is the same roll of the dice on every phone', () => {
    expect(dice(3, 4, 5)).toBe(dice(3, 4, 5));
    expect(new Set(Array.from({ length: 12 }, (_, n) => dice(3, n + 1, 5))).size).toBe(12);
  });
});

describe('who comes when somebody calls', () => {
  const one = (name: string, kind: Hearer['kind'], seconds: number, doing: Hearer['doing'] = 'explores'): Hearer => ({ name, kind, seconds, doing });
  it('is whoever can be there soon enough, soldiers first, but a worker next to her before a soldier far off', () => {
    expect(answers([one('w1', 'worker', 6), one('s1', 'soldier', 12), one('w2', 'worker', 80), one('s2', 'soldier', 200)])).toEqual(['s1', 'w1']);
    expect(answers([one('w1', 'worker', 2), one('s1', 'soldier', 40)])).toEqual(['w1', 's1']);
    expect(answers([one('w1', 'worker', 300)])).toEqual([]);
  });

  it('is no more than can be of use, nobody who is on her way already, and never the last who guards', () => {
    const all = Array.from({ length: 12 }, (_, i) => one(`m${i}`, i % 3 === 0 ? 'soldier' : 'worker', 5 + i));
    expect(answers(all)).toHaveLength(COLONY_NUMBERS.call.most);
    expect(answers(all, 2)).toHaveLength(2);
    expect(answers([one('a', 'soldier', 3, 'answers'), one('b', 'soldier', 3, 'fights')])).toEqual([]);
    expect(answers([one('g1', 'soldier', 4, 'guards'), one('g2', 'soldier', 9, 'guards')])).toEqual(['g1']);
    expect(answers([one('g1', 'soldier', 4, 'guards')])).toEqual([]);
    // One of them is too far off to come: she is the one who stays.
    expect(answers([one('g1', 'soldier', 4, 'guards'), one('g2', 'soldier', 90, 'guards')])).toEqual(['g1']);
  });

  it('takes one who sleeps or carries longer to set off', () => {
    const { within, resting } = COLONY_NUMBERS.call;
    expect(answers([one('a', 'worker', within - resting + 1, 'rests'), one('b', 'worker', within - resting + 1)])).toEqual(['b']);
  });
});

describe('what she reads when she calls', () => {
  const words = (state: 'none' | 'quiet' | 'coming' | 'there', coming = 0, there = 0, seconds = 0) => callWords({ state, coming, there, seconds });

  it('is how many come and how soon, that they are there, or that nobody can', () => {
    expect(words('quiet')).toBe('');
    expect(words('coming', 3, 0, 7.6)).toBe('3 nestmates on the way · 8 s');
    expect(words('coming', 1, 0, 0.2)).toBe('1 nestmate on the way · 1 s');
    expect(words('there', 2, 1)).toBe('Help is here, 2 more coming');
    expect(words('there', 0, 1)).toBe('Help is here');
    expect(words('there', 0, 4)).toBe('Help is here: 4 nestmates');
    expect(words('none')).toBe('Nobody is near enough');
  });
});

describe('something big near her', () => {
  const about = (limp: boolean, species = 'earthworm', lengthMm = 120) => ({
    find: () => ({ species, lengthMm }),
    worms: { touch: () => ({ id: `${species}:1,-2:3`, gap: 4, joint: 1 }), jointsOf: () => ({ x: [1, 2], y: [0, 0.3], z: [5, 6] }), led: new Map([[`${species}:1,-2:3`, { limp }]]) },
  }) as unknown as Parameters<typeof dangerNear>[0];
  const near = (insects: Parameters<typeof dangerNear>[0]) => dangerNear(insects, world(0, 0), 0, 0.6, 40);

  it('is a living worm, and where of it is nearest', () => {
    expect(near(about(false))).toMatchObject({ what: 'Earthworm', far: 4, at: { height: 0.3 } });
  });

  it('is nothing dead, and nothing of her own size', () => {
    expect(near(about(true))).toBeNull();
    expect(near(about(false, 'earthworm', 9))).toBeNull();
  });
});
