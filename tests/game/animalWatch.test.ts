// @vitest-environment jsdom
/** The lines over the animals near her (Settings → DEV): what they say, whom they are about, where they stand, and that nobody has them who didn't ask for them. */
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newCreature, type CreatureState } from '../../src/engine/creatures/state';
import { world } from '../../src/engine/world/coords';
import { AnimalTags, spread, type Box } from '../../src/game/controls/AnimalTags';
import { SettingsScreen } from '../../src/game/controls/SettingsScreen';
import { AnimalWatch, type AnimalTag, type AnimalWatchOptions } from '../../src/game/dev/AnimalWatch';
import { hungerWords, hunterWords, lineOf, smallWords, whomWords } from '../../src/game/dev/doingWords';
import { HUNTER_KEYS, SIGNS } from '../../src/game/hunters/acts';
import type { Act, Moved } from '../../src/game/hunters/contract';
import type { Mind } from '../../src/game/hunters/mind/Mind';
import type { Meal } from '../../src/game/insects/Meals';
import { WILD_IDS } from '../../src/game/insects/wild';
import { MineBox, MY_DEFAULTS, readMine } from '../../src/game/mine';
import { DEFAULT_SETTINGS, SettingsBox, WATCH } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { Wilds } from '../../src/game/wild/Wilds';
import { calledOf } from '../../src/game/wild/numbers';

/** All that a body can do (`hunters/contract.ts`). */
const ACTS: readonly Act[] = ['stands', 'walks', 'watches', 'creeps', 'crouches', 'leaps', 'lands', 'bites', 'rears', 'charges', 'clamps', 'tosses', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps', 'grabs', 'flattens', 'darts', 'lunges', 'hangs', 'combs', 'throws', 'wraps', 'drums'];
const wild = new Wilds(), called = (name: string): string => calledOf(wild.who(name, DEFAULT_SETTINGS)!);

describe('what is said of an animal', () => {
  it('is what it is, how hungry, and what it does with whom, as Joshua wrote it', () => {
    const line = lineOf('Jumping spider · level 12', hungerWords(0.6, { seeks: 0.5, risks: 0.85 }), hunterWords('jumping-spider', 'creeps', 'hunts', whomWords('i:housefly:12.-7.3', 'a1')));
    expect(line.replace('\n', ' · ')).toBe('Jumping spider · level 12 · hungry · stalks a housefly');
    // Too long for one line, it goes on under the name. A short one doesn't.
    expect(line.split('\n')).toEqual(['Jumping spider · level 12', 'hungry · stalks a housefly']);
    expect(lineOf('Aphid · level 3', '', smallWords('aphid', 'feed'))).toBe('Aphid · level 3 · eats sap');
    expect(lineOf('Aphid · level 3', '', '')).toBe('Aphid · level 3');
  });

  it('knows her, hers and everybody else by their names', () => {
    expect(['a1', 'a2', 'g:a1:3', 'g:a2:1', 'c:n:0:7', 'i:aphid:1.2.3', 'i:stag-beetle:1.2.3', 'sap', 'litter', '?'].map((n) => whomWords(n, 'a1'))).toEqual(
      ['you', 'another ant', 'your guardian', 'a guardian', 'a nestmate', 'an aphid', 'a stag beetle', 'sap', 'rotting leaves', 'somebody']);
  });

  it('says how hungry it is by when that kind looks for food, and when it takes risks for it', () => {
    const says = (kind: { seeks: number; risks: number }): string[] => [0, 0.3, 0.5, 0.86, 1].map((h) => hungerWords(h, kind));
    expect(says({ seeks: 0.5, risks: 0.85 })).toEqual(['full', 'not hungry', 'hungry', 'very hungry', 'starving']);
    expect(says({ seeks: 0.4, risks: 1 })).toEqual(['full', 'not hungry', 'hungry', 'hungry', 'hungry']);
  });

  it('has a word for all they can do, whether anybody knows to whom or not', () => {
    for (const species of HUNTER_KEYS) for (const act of ACTS) for (const doing of ['rests', 'about', 'eats', 'hunts', 'flees', 'defends'] as const) for (const whom of ['', 'you']) {
      const words = hunterWords(species, act, doing, whom);
      expect(words, `${species}, ${act}, ${doing}`).toMatch(/^[a-z][a-z ]+[a-z]$/);
      if (whom === '') expect(words).not.toContain('you');
    }
    const spider = (act: Act, doing: Parameters<typeof hunterWords>[2], whom: string): string => hunterWords('jumping-spider', act, doing, whom);
    expect([spider('walks', 'hunts', ''), spider('walks', 'hunts', 'you'), spider('stands', 'eats', 'a housefly'), spider('walks', 'about', ''), spider('stands', 'about', ''), spider('watches', 'about', 'you')]).toEqual(
      ['looks for food', 'goes after you', 'eats a housefly', 'goes about', 'sits still', 'watches you']);
    // A sign says what comes, and the same sign isn't the same with everybody.
    expect(HUNTER_KEYS.map((species) => hunterWords(species, SIGNS[species], 'hunts', 'you'))).toEqual(['about to leap at you', 'about to charge at you', 'about to charge at you', 'about to dart at you', 'about to lunge at you', 'about to lunge at you', 'about to come for you', 'whirls and is after you', 'about to dart at you']);
    // The grass spider goes backwards down her funnel for two reasons, and drags what she has caught into it.
    expect([hunterWords('grass-spider', 'creeps', 'flees', 'you'), hunterWords('grass-spider', 'creeps', 'hunts', 'you'), hunterWords('grass-spider', 'creeps', 'flees', ''), hunterWords('grass-spider', 'drags', 'hunts', 'you'), hunterWords('grass-spider', 'drags', 'eats', ''), hunterWords('grass-spider', 'sits', 'about', 'you')]).toEqual(
      ['backs down its funnel away from you', 'backs down its funnel and waits for you', 'backs down its funnel', 'drags you into its funnel', 'drags its catch into its funnel', 'feels you in the web']);
    // Those two do the same when they are afraid, and then it says so: neither goes for anybody who is only near.
    expect((['orb-weaver', 'cellar-spider'] as const).flatMap((species) => [hunterWords(species, SIGNS[species], 'defends', 'you'), hunterWords(species, SIGNS[species], 'defends', ''), hunterWords(species, SIGNS[species], 'hunts', '')])).toEqual(
      ['shakes its web to keep you off', 'shakes its web', 'has felt something in its web', 'whirls to keep you off', 'whirls', 'has felt something in its web']);
    expect([hunterWords('orb-weaver', 'rears', 'hunts', 'you'), hunterWords('orb-weaver', 'wraps', 'hunts', 'you'), hunterWords('cellar-spider', 'throws', 'hunts', 'you'), hunterWords('orb-weaver', 'hangs', 'flees', 'you')]).toEqual(['about to bite you', 'winds silk round you', 'throws silk at you', 'hangs on its thread out of reach of you']);
    for (const id of WILD_IDS) for (const behaviour of ['idle', 'wander', 'feed', 'rest', 'flee', 'burrow', 'surface', 'takeoff', 'fly', 'hover', 'land'] as const) expect(smallWords(id, behaviour)).toMatch(/^[a-z][a-z ]+[a-z]$/);
    // Of a fly nobody knows what it is at when it eats: it likes more than one thing.
    expect([smallWords('housefly', 'feed'), smallWords('earthworm', 'feed')]).toEqual(['eats', 'eats rotting leaves']);
  });

  it('says what a fly eats and whose that is, and that it sits at something dead when it doesn’t eat just now', () => {
    const says = (behaviour: 'feed' | 'idle' | 'rest' | 'fly', what: Meal['what'], of: string | null = null): string => smallWords('housefly', behaviour, { what, of });
    expect([says('feed', 'nectar', 'flower:12,-7:3'), says('feed', 'sap', 'tree:12,-7:3'), says('feed', 'sap', 'broadleaf:12,-7:3'), says('feed', 'sap', 'shrub:12,-7:3'), says('feed', 'litter', 'leaf:12,-7:3'), says('feed', 'litter')]).toEqual(
      ['eats nectar', 'eats sap', 'eats honeydew', 'eats honeydew', 'eats rotting leaves', 'eats rotting leaves']);
    expect(['i:earthworm:12.-7.3', 'i:jumping-spider:12.-7.3', 'i:stag-beetle:12.-7.3', 'm:5'].map((of) => says('feed', 'carrion', of))).toEqual(['eats at a dead worm', 'eats at a dead spider', 'eats at a dead beetle', 'eats at a piece of meat']);
    expect([says('idle', 'carrion', 'i:earthworm:12.-7.3'), says('rest', 'carrion', 'i:earthworm:12.-7.3'), says('idle', 'nectar', 'flower:12,-7:3'), says('fly', null)]).toEqual(['sits at a dead worm', 'rests at a dead worm', 'sits still', 'flies']);
  });
});

/** Behind her and over her, looking at the ground before her. */
const camera = ((): THREE.PerspectiveCamera => {
  const c = new THREE.PerspectiveCamera(60, 667 / 375, 0.02, 10_000);
  c.position.set(0, 6, -6);
  c.lookAt(0, 0, 4);
  c.updateMatrixWorld(true);
  return c;
})();
const HER = { at: world(0, 0), height: 0 };
const small = (species: 'aphid' | 'housefly' | 'earthworm', n: number, x: number, z: number, more: Partial<CreatureState> = {}): CreatureState =>
  ({ ...newCreature({ id: `${species}:0,0:${n}`, species, cellKey: '', at: world(x, z), height: 0, heading: 0, phase: 0 }), tier: 'full', ...more }) as CreatureState;
const moved = (n: number, x: number, z: number, act: Act, species: Moved['species'] = 'jumping-spider'): Moved =>
  ({ name: `i:${species}:0.0.${n}`, species, size: 1, at: world(x, z), height: 0, up: v3(0, 1, 0), forward: v3(0, 0, 1), speed: 0, act, since: 0, along: 0, looks: null, weary: 0 });

describe('who has a line', () => {
  const minds = new Map<string, Pick<Mind, 'after' | 'tells'>>(), joints = new Map<string, object>(), led = new Map<string, { limp: boolean }>(), meals = new Map<string, Meal>();
  let about: CreatureState[], hunters: Moved[];
  const watching = (): AnimalWatch => new AnimalWatch({
    link: { me: 'a1', wild, settings: { now: DEFAULT_SETTINGS } }, insects: { get about() { return about; }, mealOf: (c: CreatureState) => meals.get(c.id) ?? { hunger: c.hunger, what: null, of: null }, worms: { jointsOf: (id: string) => joints.get(id) ?? null, led } },
    beasts: { get about() { return hunters; }, minds: { find: (name: string) => minds.get(name) ?? null } }, groundAt: () => 0,
  } as unknown as AnimalWatchOptions);
  const names = (tags: readonly AnimalTag[]): string[] => tags.map((t) => t.name);

  it('is every animal near her that is in the picture, the nearest first, and what it is at', () => {
    about = [small('housefly', 1, 1, 9, { hunger: 0.9, behaviour: 'idle' }), small('aphid', 2, -1, 4, { behaviour: 'feed' }), small('aphid', 3, 0, -40), small('housefly', 4, 0, WATCH.small + 10)];
    hunters = [moved(5, 0, 20, 'creeps'), moved(6, 0, WATCH.big + 10, 'walks')];
    minds.set('i:jumping-spider:0.0.5', { after: 'i:housefly:0.0.1', tells: { hunger: 0.6, doing: 'hunts', on: 'i:housefly:0.0.1' } });
    minds.set('i:jumping-spider:0.0.6', { after: null, tells: { hunger: 0, doing: 'rests', on: null } });
    const tags = watching().look(camera, HER, 0);
    // One is behind the camera, and two are too far off.
    expect(names(tags)).toEqual(['i:aphid:0.0.2', 'i:housefly:0.0.1', 'i:jumping-spider:0.0.5']);
    expect(tags.map((t) => t.words.replace('\n', ' · '))).toEqual([`${called(tags[0].name)} · eats sap`, `${called(tags[1].name)} · hungry · sits still`, `${called(tags[2].name)} · hungry · stalks a housefly`]);
    expect(tags.map((t) => t.strong)).toEqual([false, false, false]);
    // How big each is in the picture: the spider is 1 cm long and twenty and some away, the fly not even that and half as far.
    expect(tags[2].round).toBeCloseTo(0.5 / (2 * Math.tan(Math.PI / 6) * Math.hypot(26, 5.4)), 3);
    expect(tags[1].round / tags[2].round).toBeGreaterThan(1);
    // The left of the picture is where x is greater: she looks along z.
    expect(tags[0].x).toBeGreaterThan(0.5);
    expect(tags[1].x).toBeLessThan(0.5);
    expect(tags[2].y).toBeLessThan(tags[1].y);
  });

  it('says how hungry a fly is by the same number as the clockwork, and what it is at also for its card', () => {
    about = [small('housefly', 1, 0, 9, { behaviour: 'idle', hunger: 0 }), small('housefly', 2, 1, 9, { behaviour: 'feed', hunger: 1 })];
    hunters = [];
    meals.set('housefly:0,0:1', { hunger: 0.32, what: null, of: null }).set('housefly:0,0:2', { hunger: 0.2, what: 'carrion', of: 'i:earthworm:0.0.9' });
    const watch = watching(), said = new Map(watch.look(camera, HER, 0).map((t) => [t.name, t.words.replace('\n', ' · ').split(' · ').slice(2)]));
    // What the engine takes for its hunger is only a yes or no.
    expect([said.get('i:housefly:0.0.1'), said.get('i:housefly:0.0.2')]).toEqual([['hungry', 'sits still'], ['eats at a dead worm']]);
    expect([watch.doingOf('i:housefly:0.0.1'), watch.doingOf('i:housefly:0.0.2'), watch.doingOf('i:housefly:0.0.7'), watch.doingOf('a1')]).toEqual(['sits still', 'eats at a dead worm', '', '']);
    meals.clear();
  });

  it('goes with its animal in every frame, and what it says is looked at a few times a second', () => {
    about = [small('housefly', 1, 0, 9, { behaviour: 'idle' })];
    hunters = [];
    const watch = watching(), first = { ...watch.look(camera, HER, 0)[0] };
    about[0].at = world(2, 9);
    about[0].behaviour = 'fly';
    const moment = { ...watch.look(camera, HER, 0.02)[0] }, later = { ...watch.look(camera, HER, WATCH.every + 0.02)[0] };
    expect(moment.x).not.toBeCloseTo(first.x, 3);
    expect(moment.words).toBe(first.words);
    expect(later.words).toContain('flies');
  });

  it('shows whoever is after her, and says what a mind has to say of itself', () => {
    about = [];
    hunters = [moved(5, 0, 12, 'crouches'), moved(7, 3, 12, 'stands', 'stag-beetle'), moved(8, -3, 12, 'lies')];
    minds.set('i:jumping-spider:0.0.5', { after: 'a1', tells: { hunger: 0.9, doing: 'hunts', on: 'a1' } });
    minds.set('i:stag-beetle:0.0.7', { after: null, tells: { hunger: 0.1, doing: 'eats', on: 'sap' } });
    minds.set('i:jumping-spider:0.0.8', { after: null, tells: { hunger: 0.9, doing: 'about', on: null } });
    const tags = watching().look(camera, HER, 0), of = (n: number): AnimalTag => tags.find((t) => t.name.endsWith(`.${n}`))!;
    expect([of(5).strong, of(7).strong, of(8).strong]).toEqual([true, false, false]);
    expect([of(5).words.split('\n')[1], of(7).words.replace('\n', ' · ').split(' · ').slice(2), of(8).words.replace('\n', ' · ').split(' · ').slice(2)]).toEqual(['very hungry · about to leap at you', ['eats sap'], ['dead']]);
  });

  it('is no worm down in the soil, and the part of one that is nearest to her', () => {
    hunters = [];
    about = Array.from({ length: 12 }, (_, i) => small('earthworm', i, 0, 2 + i * 0.1, { behaviour: 'surface' }));
    about.push(small('housefly', 1, 0, 30));
    const x = Array.from({ length: 65 }, (_, i) => (i - 32) * 0.25), all = x.map(() => 5);
    joints.set('earthworm:0,0:3', { x, y: x.map(() => 0.1), z: all, r: x.map(() => 0.2), shown: 1 });
    // One lies right under her with nothing of it out.
    joints.set('earthworm:0,0:4', { x: [0, 1], y: [-3, -3], z: [0, 1], r: [0.2, 0.2], shown: 1 });
    const tags = watching().look(camera, HER, 0);
    // Eleven are down there and take nobody's place.
    expect(names(tags)).toEqual(['i:earthworm:0.0.3', 'i:housefly:0.0.1']);
    expect(tags[0].words).toContain('out on the ground');
    expect(Math.abs(tags[0].x - 0.5)).toBeLessThan(0.08);
    led.set('earthworm:0,0:3', { limp: false });
    expect(watching().look(camera, HER, 0)[0].words).toContain('struggles');
    joints.clear();
    led.clear();
  });

  it('is no more than so many of them', () => {
    about = Array.from({ length: 40 }, (_, i) => small('aphid', i, (i % 8) * 0.5 - 2, 6 + i * 0.2));
    hunters = Array.from({ length: 12 }, (_, i) => moved(i, i - 6, 30, 'walks'));
    for (const { name } of hunters) minds.set(name, { after: null, tells: { hunger: 0, doing: 'about', on: null } });
    const tags = watching().look(camera, HER, 0);
    expect(tags.filter((t) => t.name.includes('aphid')).length).toBe(WATCH.smallMost);
    expect(tags.filter((t) => t.name.includes('spider')).length).toBe(WATCH.bigMost);
  });
});

const GLASS = { wide: 667, high: 375 };
/** The compass with what is under it, and the crosshair with its words. */
const COVERED: readonly Box[] = [{ left: 214, right: 453, top: 5, bottom: 28 }, { left: 260, right: 408, top: 37, bottom: 58 }, { left: 270, right: 396, top: 64, bottom: 83 }, { left: 318, right: 349, top: 120, bottom: 151 }];
const tag = (name: string, x: number, y: number, words = 'Aphid · level 3 · eats sap', strong = false, round = 0): AnimalTag => ({ name, x, y, round, low: round, words, strong });
const meet = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

describe('where they stand', () => {
  it('comes to an end wherever somebody is, and however small her name is: two that are exactly far enough apart once pushed each other for good', () => {
    for (let i = 0; i < 40_000; i += 1) {
      const player = { color: '#fff', size: 0.6 + ((i * 0.6180339887) % 1) * 0.4, much: 1 };
      expect(spread([{ ...tag('a', 0.5, (i * 0.7548776662) % 1), player }], GLASS).length).toBeLessThan(2);
    }
  });

  it('is right over their animals, all within the picture, never on each other and never on what is there already', () => {
    const [one] = spread([tag('a', 0.3, 0.6)], GLASS, COVERED);
    expect([(one.left + one.right) / 2, one.bottom, one.stem, one.aside, one.under]).toEqual([0.3 * 667, 0.6 * 375 - 5, 0, 0, false]);
    // A stem full of aphids, some at the edges, one behind the compass and one under the crosshair.
    const crowd = Array.from({ length: 14 }, (_, i) => tag(`i:aphid:0.0.${i}`, 0.4 + (i % 4) * 0.03, 0.5 + Math.floor(i / 4) * 0.02));
    const all = spread([tag('a', 0.5, 0.42, 'Jumping spider · level 12\nhungry · stalks a housefly'), tag('b', 0, 0.9), tag('c', 1, 0.05), tag('d', 0.5, 0.12), ...crowd], GLASS, COVERED);
    expect(all.length).toBeGreaterThan(5);
    for (const [i, a] of all.entries()) {
      expect([a.left >= 0, a.top >= 0, a.right <= GLASS.wide, a.bottom <= GLASS.high]).toEqual([true, true, true, true]);
      for (const b of [...all.slice(i + 1), ...COVERED]) expect(meet(a, b)).toBe(false);
    }
  });

  it('is the nearest free place, and a stem leads from there to the animal', () => {
    // Behind the compass there is room only under what hangs there.
    const [far] = spread([tag('d', 0.5, 0.12)], GLASS, COVERED), y = 0.12 * 375;
    expect(far.top).toBe(85);
    expect([far.under, far.stem]).toEqual([true, 85 - (y + 3)]);
    // Under one that is near it goes under all of it, and it doesn't lie on the one beside it either.
    const [big, other] = spread([tag('d', 0.5, 0.2, 'Stag beetle · level 7\nnot hungry · rests', false, 0.1), tag('e', 0.56, 0.24, undefined, false, 0.1)], GLASS, [{ left: 0, right: 667, top: 0, bottom: 74 }]);
    expect(big.top).toBeGreaterThan(0.24 * 375 + 0.1 * 375);
    expect(big.under).toBe(true);
    expect(other.top).toBeGreaterThan(big.bottom);
    // Two on one spot: the second goes over the first, and its stem down to the animal behind that.
    const [first, second] = spread([tag('a', 0.3, 0.6), tag('b', 0.3, 0.6)], GLASS);
    expect(second.bottom).toBeLessThan(first.top);
    expect(second.stem).toBeCloseTo(0.6 * 375 - 3 - second.bottom, 6);
    // At the edge the words stay in the picture, and the stem is where the animal is.
    const [edge] = spread([tag('a', 0.01, 0.6)], GLASS);
    expect(edge.left).toBeGreaterThan(0);
    expect((edge.left + edge.right) / 2 + edge.aside).toBeCloseTo(6.67, 6);
    // On a small screen it goes on until it is clear of the crosshair and its words as well. Where all is taken it has none.
    const [low] = spread([tag('a', 0.5, 0.18, 'Jumping spider · level 12\nhungry · stalks a housefly')], { wide: 568, high: 320 }, [{ left: 165, right: 404, top: 5, bottom: 83 }, { left: 200, right: 368, top: 100, bottom: 151 }]);
    expect([low.top, low.under]).toEqual([153, true]);
    expect(spread([tag('a', 0.5, 0.5)], GLASS, [{ left: 0, right: 667, top: 20, bottom: 355 }])).toEqual([]);
  });

  it('is the place of whoever had one a moment ago, so that two don’t take it from each other all the time', () => {
    const many = Array.from({ length: 14 }, (_, i) => tag(`${i}`, 0.3, 0.6)), first = spread(many, GLASS).map((p) => p.tag.name);
    expect(first.length).toBeLessThan(14);
    const left = many.filter((t) => !first.includes(t.name));
    expect(spread([...left, ...many.filter((t) => first.includes(t.name))], GLASS, [], new Set(first)).map((p) => p.tag.name)).toEqual(first);
  });

  it('is on the page only as long as there is something to say, and nobody looks what is taken as long as there isn’t', () => {
    const tags = new AnimalTags(), covered = vi.fn(() => COVERED), lines = (): HTMLElement[] => [...tags.element.querySelectorAll<HTMLElement>('.animal-tag')];
    tags.put(null, GLASS, covered);
    tags.put([], GLASS, covered);
    expect([lines().length, covered.mock.calls.length]).toEqual([0, 0]);
    tags.put([tag('a', 0.3, 0.6), tag('b', 0.7, 0.6, 'Jumping spider · level 12\nabout to leap at you', true)], GLASS, covered);
    const [a, b] = lines();
    expect([a.textContent, b.classList.contains('is-strong')]).toEqual(['Aphid · level 3 · eats sap', true]);
    const at = a.style.transform;
    // The same animal keeps its own line.
    tags.put([tag('a', 0.35, 0.6, 'Aphid · level 3 · rests')], GLASS, covered);
    expect(lines()).toEqual([a]);
    expect([a.textContent, a.style.transform === at]).toEqual(['Aphid · level 3 · rests', false]);
    tags.put(null, GLASS, covered);
    expect(lines()).toHaveLength(0);
  });
});

describe('the switch', () => {
  afterEach(() => {
    document.body.replaceChildren();
    localStorage.clear();
  });

  it('is on the DEV page in a world of her own, under Life, and off until somebody turns it on', () => {
    expect(MY_DEFAULTS.animalWords).toBe(false);
    expect([readMine({ animalWords: true }).animalWords, readMine({ animalWords: 'yes' }).animalWords]).toEqual([true, false]);
    const mine = new MineBox(), options = { mine, settings: new SettingsBox(), changeSetting: () => {}, version: 'v3 · test', onBack: vi.fn(), onResume: () => {}, onArrange: () => {}, onStress: () => {} };
    const row = (page: SettingsScreen): HTMLElement | undefined => [...page.element.querySelectorAll<HTMLElement>('#page-dev .set-row, [data-page=dev] ~ * .set-row, .set-row')].find((r) => r.textContent?.includes('Show what animals are at'));
    const page = new SettingsScreen({ ...options, trials: { life: () => ({ growth: 1 }) as never, tryOut: () => {}, brings: () => {} } } as never);
    document.body.append(page.element);
    const button = row(page)!.querySelector<HTMLButtonElement>('[role=switch]')!;
    expect(button.getAttribute('aria-checked')).toBe('false');
    button.click();
    expect([mine.now.animalWords, button.getAttribute('aria-checked')]).toEqual([true, 'true']);
    expect(new MineBox().now.animalWords).toBe(true);
    // After what brings one near, and before whatever comes next.
    expect(row(page)!.previousElementSibling?.textContent).toContain('Bring one near');
    page.dispose();
    // There are no wild animals in a room yet.
    const room = new SettingsScreen({ ...options } as never);
    expect(row(room)).toBeUndefined();
    room.dispose();
  });
});
