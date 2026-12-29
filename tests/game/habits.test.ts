/** How every kind of animal lives, as a table: that it can be read, that every number says what it does, that nothing in it is said a second time elsewhere, and that a row for an animal nobody has made yet makes nobody stumble. */
import { describe, expect, it } from 'vitest';
import habits from '../../src/game/data/habits.json';
import hunters from '../../src/game/data/hunters.json';
import workbook from '../../src/game/data/wildlife.json';
import { MINDS } from '../../src/game/hunters/mind/numbers';
import { CREATURE_KEYS } from '../../src/game/wild/species';
import { fillBy, fillOf, HABITS, habitsFor, habitsOf, isAbout, isAnt, isFood, likes, type Habits } from '../../src/game/wildlife/habits';
import { kindOf } from '../../src/game/wildlife/kinds';

const row = (id: string): Habits => {
  const h = habitsOf(id);
  if (h === null) throw new Error(`no row for ${id}`);
  return h;
};
const GROUPS = new Set(workbook.kinds.map((k) => k.group)), jumping = row('spider.jumping'), beetle = row('beetle.stag');

/** Every number in there with the words beside it: `[26, "cm. So far .."]`. */
function* told(o: unknown, path = ''): Generator<{ readonly path: string; readonly says: unknown }> {
  if (Array.isArray(o)) yield { path, says: o.length === 2 ? o[1] : null };
  else if (typeof o === 'object' && o !== null) for (const [k, v] of Object.entries(o)) {
    if (k !== 'says') yield* told(v, `${path}.${k}`);
  } else yield { path, says: null };
}

describe('the table', () => {
  it('has a row for every animal of the game, and for the four whose bodies are being made', () => {
    for (const key of CREATURE_KEYS) expect(habitsFor(key), key).not.toBeNull();
    for (const id of ['spider.wolf', 'spider.huntsman', 'spider.antmimic', 'spider.widow']) expect(habitsOf(id), id).not.toBeNull();
    expect(habitsOf('spider.tarantula')).toBeNull();
    expect(habitsOf('nobody')).toBeNull();
  });

  it('says of every number what it does, in a plain line', () => {
    const { kinds, later, begins, picks, light, meals } = habits, all = [...told({ kinds, later, begins, picks, light, meals })];
    expect(all.length).toBeGreaterThan(250);
    for (const { path, says } of all) {
      expect(typeof says, path).toBe('string');
      expect((says as string).length, path).toBeGreaterThan(0);
      expect(says, path).not.toMatch(/ [-–—] /);
    }
  });

  it('goes by names the workbook knows: its ids, its groups, and a few words for what is no animal', () => {
    for (const [id, one] of [...Object.entries(habits.kinds), ...Object.entries(habits.later)]) {
      const eats = typeof one === 'string' ? {} : one.eats;
      if (id === 'says') continue;
      expect(kindOf(id) !== null || GROUPS.has(id), id).toBe(true);
      for (const what of Object.keys(eats)) expect(isFood(what) || isAnt(what) || GROUPS.has(what) || kindOf(what) !== null, `${id} eats ${what}`).toBe(true);
    }
  });

  it('has the same words in every row, so that two can be laid side by side', () => {
    const words = (h: object): string[] => Object.keys(h).sort(), first = words(jumping);
    for (const h of HABITS) {
      expect(words(h), h.kind.id).toEqual(first);
      for (const part of ['hunger', 'begins', 'territory', 'follows', 'defends'] as const) expect(words(h[part]), `${h.kind.id} ${part}`).toEqual(words(jumping[part]));
      if (h.notices !== null) expect(words(h.notices), h.kind.id).toEqual(words(jumping.notices as object));
    }
  });

  it('has shares between 0 and 1, and a hunger that comes in its order', () => {
    for (const { kind: { id }, aggression, hunger, eats, notices, territory, defends } of HABITS) {
      for (const share of [aggression, hunger.seeks, hunger.risks, ...Object.values(eats), notices?.aside, notices?.still, notices?.dark, defends.fights + defends.runs, defends.hurt]) {
        expect(share ?? 0, id).toBeGreaterThanOrEqual(0);
        expect(share ?? 0, id).toBeLessThanOrEqual(1);
      }
      expect(hunger.seeks, id).toBeLessThanOrEqual(hunger.risks);
      expect(hunger.lasts, id).toBeGreaterThan(5);
      expect(territory.suffers, id).toBeLessThan(Math.max(20, territory.roams));
    }
  });

  it('says nothing a second time: how it moves and strikes is in hunters.json, how dangerous it is and when it is about in the workbook', () => {
    const words = new Set(HABITS.flatMap((h) => ['notices', 'territory', 'follows', 'begins', 'hunger'].flatMap((part) => Object.keys((h as unknown as Record<string, object | null>)[part] ?? {}))));
    // Two words mean two things: how far off the beetle rears, and how hard the spider finds it to begin.
    for (const [species, { mind }] of Object.entries(hunters)) for (const word of Object.keys(mind)) expect(words.has(word) && word !== 'far', `${species} ${word}`).toBe(false);
    for (const raw of Object.values(habits.kinds)) for (const word of ['danger', 'about', 'lengthMm']) expect(Object.keys(raw)).not.toContain(word);
    expect(jumping.kind.danger).toBe(3);
    expect(beetle.kind.about).toBe('night');
  });

  it('is what the minds go by', () => {
    const { 'jumping-spider': { mind: S }, 'stag-beetle': { mind: B } } = MINDS;
    expect([MINDS['jumping-spider'].habits, MINDS['stag-beetle'].habits]).toEqual([jumping, beetle]);
    expect([jumping.aggression, beetle.aggression, S.parts]).toEqual([0.3, 0.05, 120]);
    expect(S).toMatchObject({ ...jumping.notices, roams: jumping.territory.roams, leash: jumping.follows.leash, crowd: jumping.defends.crowd });
    expect(B).toMatchObject({ ...beetle.notices, angry: beetle.follows.patience });
  });

  it('keeps what one can do and whether it does it apart', () => {
    // As dangerous as each other, and the one begins six times as often as the other.
    expect(row('spider.widow').kind.danger).toBe(jumping.kind.danger);
    expect(row('spider.widow').aggression).toBeLessThan(jumping.aggression / 5);
  });
});

describe('what each of them eats', () => {
  it('is its own: a jumping spider flies before anything and ants seldom, a black widow ants, one that looks like an ant never an ant', () => {
    expect(likes(jumping, 'housefly')).toBe(1);
    expect(likes(jumping, 'ant')).toBeLessThan(likes(jumping, 'aphid'));
    expect(likes(row('spider.widow'), 'ant')).toBe(1);
    for (const ant of ['ant', 'ant-winged', 'ant-queen']) expect(likes(row('spider.antmimic'), ant)).toBe(0);
    for (const what of ['housefly', 'aphid', 'ant', 'carrion']) expect(likes(beetle, what), what).toBe(0);
    expect(likes(beetle, 'sap')).toBe(1);
  });

  it('goes by the kind first and by its group else, whichever name is asked by, and is nothing for whoever isn’t in there', () => {
    const eats = { fly: 0.5, 'fly.fruit': 0.9, ant: 0.2 };
    expect(likes({ eats }, 'fly.fruit')).toBe(0.9);
    expect(likes({ eats }, 'fly.house')).toBe(0.5);
    expect(likes({ eats }, 'housefly')).toBe(0.5);
    expect(likes({ eats }, 'ant-winged')).toBe(0.2);
    for (const what of ['earthworm', 'snail.garden', 'sap', 'no such thing', '']) expect(likes({ eats }, what), what).toBe(0);
  });

  it('fills it by how long both are, and what is no animal fills it whole', () => {
    expect(fillBy(jumping, 5, 10)).toBeCloseTo(jumping.hunger.fills / 4, 9);
    expect(fillBy(jumping, 40, 10)).toBe(1);
    const fly = fillOf(jumping, 'housefly');
    expect(fly).toBeGreaterThan(0.3);
    expect(fly).toBeLessThan(0.7);
    expect(fillOf(jumping, 'housefly', 1, 1.4)).toBeLessThan(fly);
    expect(fillOf(jumping, 'aphid')).toBeLessThan(0.05);
    expect(fillOf(jumping, 'ant')).toBeGreaterThan(0.05);
    expect(fillOf(beetle, 'sap')).toBe(1);
    expect(fillOf(beetle, 'housefly')).toBe(0);
  });

  it('is there for everybody who hunts, and nobody hunts who eats no animal', () => {
    for (const { kind, eats, hunts, hunger } of HABITS) {
      const prey = Object.entries(eats).filter(([what, much]) => !isFood(what) && (much ?? 0) > 0);
      expect(prey.length > 0, kind.id).toBe(hunts !== null);
      expect(hunger.fills > 0, kind.id).toBe(hunts !== null);
      expect(kind.hunts, kind.id).toBe(hunts !== null);
    }
  });
});

describe('when they are about', () => {
  it('goes by how light it is', () => {
    const when = (about: Parameters<typeof isAbout>[0]): boolean[] => [0, 0.2, 0.45, 1].map((light) => isAbout(about, light));
    expect(when('day')).toEqual([false, false, true, true]);
    expect(when('night')).toEqual([true, true, false, false]);
    expect(when('dusk')).toEqual([true, true, true, false]);
    expect(when('moist')).toEqual([true, true, false, false]);
    expect(when('any')).toEqual([true, true, true, true]);
  });
});
