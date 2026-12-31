/** How to Tame (`knock/Pupils.ts`, the lines of `how-to-tame`): whom the lesson is about, where it leads her, and which line comes when. Joshua had put a black widow to sleep and had nothing with him that she eats (2026-12-31). */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import type { Act, BodyKey } from '../../src/game/hunters/contract';
import type { Drowsy } from '../../src/game/knock/Drowsy';
import { NO_TAMING, Pupils, PUPILS, type TameSight } from '../../src/game/knock/Pupils';
import { takesOf, TORPOR } from '../../src/game/knock/numbers';
import type { Attempt } from '../../src/game/knock/state';
import { LESSONS, type Doing } from '../../src/game/lessons/list';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { journalOf } from '../../src/game/quest/journal';
import { newProfile } from '../../src/game/quest/profile';
import { questOf } from '../../src/game/quest/quests';
import { BEFORE } from '../../src/game/school/contract';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { needOf } from '../../src/game/tame/trust';
import type { Being } from '../../src/game/wild/contract';
import { beingOf } from '../../src/game/wild/being';
import type { CreatureKey } from '../../src/game/wild/species';

const S = DEFAULT_SETTINGS, NOW = 1_000_000, her = { at: world(0, 0), height: 0, kind: 'soldier' as const, growth: 1 };
const nameOf = (species: string, n = 0): string => `i:${species}:12.-7.${n}`;
const who = (name: string, level: number): Being => ({ ...beingOf(WORLD_SEED, name, 0, S)!, level, size: 1, wild: {} });
/** Those that are about, each so far off and so strong; and one that sleeps. */
function yard(all: readonly { species: string; far: number; level?: number; act?: Act; n?: number }[], asleep: { species: CreatureKey; far: number; attempt?: Partial<Attempt>; torpor?: number } | null = null) {
  const levels = new Map(all.map(({ species, level = 1, n }) => [nameOf(species, n), level])), name = asleep === null ? '' : nameOf(asleep.species, 9), one = asleep === null ? null : who(name, 5), takes = one === null ? null : takesOf(one, S);
  const pupils = new Pupils({
    wild: { who: (n: string) => (n === name ? one : who(n, levels.get(n) ?? 1)), isIn: () => true },
    drowsy: {
      size: asleep === null ? 0 : 1, names: () => (asleep === null ? [] : [name]),
      of: () => (asleep === null ? null : { who: one, takes, asleep: true, d: { name, generation: 0, torpor: (asleep.torpor ?? 1) * takes!.most, at: NOW, doses: [], slept: NOW, spot: { x: asleep.far, y: 0, z: 0 }, attempt: { mine: true, trust: 0, well: 1, ate: 0, bag: [], next: NOW, ...asleep.attempt } } }),
    } as unknown as Drowsy,
  });
  const look = (on: string | null = null, hasFood = false): TameSight => {
    pupils.update({ me: 'p-anna', her, on, level: 5, hasFood: () => hasFood, worldMs: NOW, settings: S, about: all.map(({ species, far, act = 'walks', n }) => ({ name: nameOf(species, n), species: species as BodyKey, at: world(far, 0), height: 0, act })) });
    return pupils.now;
  };
  return { pupils, look, name };
}

describe('whom it is about', () => {
  it('the nearest spider that some stings of hers put to sleep, and nobody who is fed awake or far too strong', () => {
    const y = yard([{ species: 'stag-beetle', far: 5 }, { species: 'wolf-spider', far: 12, level: 150 }, { species: 'ant-mimic', far: 25 }, { species: 'wolf-spider', far: 200, n: 1 }]);
    expect(y.look()).toEqual({ ...NO_TAMING, awake: true });
    expect(y.pupils.to?.name).toBe(nameOf('ant-mimic'));
    // One that is farther off she is led to, but it isn't before her yet. And one farther than that is nobody's lesson.
    const far = yard([{ species: 'wolf-spider', far: PUPILS.near + 20 }]);
    expect([far.look().awake, far.pupils.to?.at.wx]).toEqual([false, PUPILS.near + 20]);
    const none = yard([{ species: 'wolf-spider', far: PUPILS.awake + 20 }, { species: 'wolf-spider', far: 10, act: 'lies', n: 1 }]);
    expect([none.look(), none.pupils.to]).toEqual([NO_TAMING, null]);
  });

  it('nobody is led into a web, but whom she points at in one counts', () => {
    const y = yard([{ species: 'black-widow', far: 10 }]);
    expect([y.look().awake, y.pupils.to]).toEqual([false, null]);
    expect([y.look(nameOf('black-widow')).awake, y.pupils.to?.name]).toEqual([true, nameOf('black-widow')]);
  });

  it('one that sleeps goes before all of them, from as far as she has to go for its food, unless it is somebody else’s', () => {
    const near = [{ species: 'wolf-spider', far: 5 }], y = yard(near, { species: 'black-widow', far: 700 });
    expect(y.look()).toMatchObject({ asleep: true, awake: false, by: false, fed: false, stirs: false });
    expect([y.pupils.to?.name, y.pupils.to?.asleep]).toEqual([y.name, true]);
    expect(yard(near, { species: 'black-widow', far: TORPOR.food.reach - 1, torpor: 0.05 }).look()).toMatchObject({ by: true, stirs: true });
    expect(yard(near, { species: 'black-widow', far: 5, attempt: { mine: undefined, helps: true } }).look()).toMatchObject({ asleep: false, awake: true });
    const plenty = yard([], { species: 'black-widow', far: 5, attempt: { trust: needOf('black-widow', 5) - 50, bag: [{ of: 'housefly', many: 2 }] } });
    expect(plenty.look().fed).toBe(true);
  });
});

describe('an earthworm', () => {
  it('counts as well: she is led to one that is up, and what she needs for it are leaves', () => {
    const y = yard([{ species: 'earthworm', far: 12 }, { species: 'wolf-spider', far: 25 }]);
    expect(y.look()).toEqual({ ...NO_TAMING, awake: true, leaves: true });
    expect(y.pupils.to?.name).toBe(nameOf('earthworm'));
    expect(y.pupils.isOne(nameOf('earthworm'))).toBe(true);
    // Beside a spider it is meat again.
    expect(yard([{ species: 'wolf-spider', far: 12 }, { species: 'earthworm', far: 25 }]).look(null, true)).toEqual({ ...NO_TAMING, awake: true, food: true });
  });
  it('is long, and beside its end she is beside it', () => {
    expect(yard([], { species: 'earthworm', far: 11 }).look()).toMatchObject({ asleep: true, by: true, leaves: true });
    expect(yard([], { species: 'black-widow', far: 11 }).look()).toMatchObject({ asleep: true, by: false, leaves: false });
  });
});

describe('its lines', () => {
  const doing = { quest: 'how-to-tame', finished: [], had: [], foe: false, taming: NO_TAMING } as unknown as Doing, lines = LESSONS.filter((l) => l.quest === 'how-to-tame');
  const on = (taming: Partial<TameSight>, had: readonly string[] = [], more: Partial<Doing> = {}): string | undefined => lines.find((l) => l.when({ ...doing, ...more, had, taming: { ...NO_TAMING, ...taming } }))?.id;

  it('come one after another, and food before the sting', () => {
    expect(on({})).toBe('tame-find');
    expect(on({ awake: true })).toBe('tame-likes');
    expect(on({ awake: true }, ['likes'])).toBe('tame-pack');
    expect(on({}, ['likes'])).toBe('tame-pack');
    expect(on({ awake: true, food: true }, ['likes'])).toBe('tame-sting');
    expect(on({ awake: true, food: true }, ['likes'], { foe: true })).toBe('tame-sting');
    expect(on({ asleep: true, by: true, food: true }, ['likes', 'knocked'])).toBe('tame-give');
    expect(on({ asleep: true, by: true, fed: true }, ['likes', 'knocked', 'fed'])).toBe('tame-wait');
    expect(on({ asleep: true, by: true, fed: true, stirs: true }, ['likes', 'knocked', 'fed'])).toBe('tame-calm');
  });

  it('tell her who has none with her what to do about it, and the way back', () => {
    expect(on({ asleep: true, by: true }, ['knocked'])).toBe('tame-bring');
    expect(on({ asleep: true }, ['knocked'])).toBe('tame-bring');
    expect(on({ asleep: true, food: true }, ['knocked'])).toBe('tame-back');
    // Of a worm nobody says a word of meat.
    expect([on({ asleep: true, by: true, leaves: true }, ['knocked']), on({ awake: true, leaves: true }, ['likes'])]).toEqual(['tame-bring-leaves', 'tame-pack-leaves']);
  });

  it('are on her screen one step at a time, and all of them in the journal', () => {
    const quest = questOf('how-to-tame')!, row = (counted: string[], status: 'open' | 'done' = 'open') => journalOf({ ...newProfile(), school: BEFORE, quests: [{ id: quest.id, revision: 1, nest: 'n:0', done: counted.length, status, counted }] }, 'n:0').quests.find((q) => q.id === quest.id)!;
    expect(row([])).toMatchObject({ task: quest.steps!.likes, first: 'sleeper', seeks: { sort: 'prey', tame: true } });
    expect(row(['likes', 'knocked'])).toMatchObject({ task: quest.steps!.fed, done: 2, of: 4 });
    expect(row(['likes', 'knocked']).steps?.map((s) => s.done)).toEqual([true, true, false, false]);
    expect(row(['knocked', 'fed', 'won', 'likes'], 'done')).toMatchObject({ task: quest.task, finished: true, seeks: null });
    for (const words of Object.values(quest.steps!)) expect(words.length).toBeLessThan(40);
  });
});
