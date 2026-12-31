/** Looking at a creature closely (Joshua, 2026-12-28: "Introduce creature inspection"): what is said of whom, how much of it she knows from where she is, and where the card stands. */
import { beforeEach, describe, expect, it } from 'vitest';
import { drawLengthMm } from '../../src/engine/creatures/population';
import type { Target } from '../../src/game/aim/contract';
import { SPECIES } from '../../src/game/ants/species';
import { ACTIVITIES } from '../../src/game/colony/contract';
import { COLONY_NUMBERS } from '../../src/game/colony/mind';
import { cardSpot, type CardRoom } from '../../src/game/controls/cardSpot';
import { BUTTON, PAD, pointOf, STICK_WIDE, whole, type Design, type Placement } from '../../src/game/controls/design';
import { missingOf, SCREENS, type Screen } from '../../src/game/controls/devices';
import type { Glass } from '../../src/game/controls/glass';
import { barBox, boxOf, holeSpots, middleOf, PACES, placesFor, type Kit } from '../../src/game/controls/places';
import { onTop, type Spot } from '../../src/game/controls/room';
import { LOCK_ROUND, placeStick } from '../../src/game/controls/thumbs';
import { aboutMm, cardOf, lengthsOf, mmWords, pointsWords, rankOf, rankWords } from '../../src/game/inspect/cards';
import { LOOK_CLOSE, type AntFacts, type Card, type OwnFacts, type WildFacts } from '../../src/game/inspect/contract';
import { isSomebody, Looking } from '../../src/game/inspect/Looking';
import { insectName } from '../../src/game/life/names';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { beingOf } from '../../src/game/wild/being';
import { statsOf } from '../../src/game/wild/numbers';
import { CREATURE_KEYS, CREATURES, type CreatureKey } from '../../src/game/wild/species';

const SEED = 1, words = ({ name, beside, level, what, rows, says }: Card): string => [name, beside, level, what, ...rows.map((r) => r.words), says].join(' | ');
const wild = (species: CreatureKey, more: Partial<WildFacts> = {}, n = 3): WildFacts => {
  const who = beingOf(SEED, insectName(species, 900, -400, n), 0, DEFAULT_SETTINGS)!, { health } = statsOf(who);
  return { sort: 'insect', who, health: health === undefined ? null : { left: health * 0.4, most: health }, ...more };
};
const ant = (more: Partial<AntFacts> = {}): AntFacts => ({ sort: 'ant', title: 'Amber', kind: 'soldier', growth: 1, mm: 6, level: 4, health: { left: 300, most: 620 }, doing: 'guards', told: { no: 1, by: 'a1', mode: 'assist', duty: 'stay', far: 'normal' }, ...more });

describe('what stands on the card', () => {
  it('is from afar what it is, its level and about how big, and nothing else, whoever it is', () => {
    for (const facts of [...CREATURE_KEYS.map((key) => wild(key)), ant(), ant({ sort: 'player', title: 'Mika', speciesId: 'solenopsis-geminata' })]) {
      const card = cardOf(facts, false);
      expect(card.rows.map((r) => r.icon)).toEqual(['size']);
      expect(card.rows[0].words).toMatch(/^About [\d.]+ mm long$/);
      expect([card.health, card.says, card.what]).toEqual([null, '', '']);
      expect(card.level).toMatch(/^Level \d+$/);
    }
  });

  it('is of a wild animal all there is, once she has felt it: words first, and nothing the game can’t do', () => {
    const worm = wild('earthworm'), card = cardOf(worm, true);
    expect([card.name, card.beside, card.latin, card.level]).toEqual(['Earthworm', 'Amynthas gracilis', true, `Level ${worm.who.level}`]);
    expect(card.health).toEqual(worm.health);
    expect(card.rows.map((r) => r.icon)).toEqual(['size', ...(worm.who.level > 1 ? ['points'] : []), 'keeps', 'can', 'later']);
    expect(words(card)).toContain('Keeps to itself');
    expect(words(card)).toContain('Can be fought, then eaten or carried');
    // Asleep it can be won over. Of riding or steering one nothing is said, for nobody can.
    expect(words(card)).toContain('Can be tamed: knock it out with stings, then feed it');
    for (const key of CREATURE_KEYS) expect(words(cardOf(wild(key), true)), key).not.toMatch(/rid(e|ing)|mount|steer|control/i);
    const aphid = cardOf(wild('aphid'), true);
    expect(aphid.health).toBeNull();
    expect(aphid.rows.map((r) => r.words).slice(1)).toEqual(['Keeps to itself', 'Can’t be fought, eaten or carried yet', 'Can be won over: stroke it with your feelers']);
    expect(cardOf(wild('jumping-spider'), true).rows.map((r) => r.words)).toContain('Hunts others');
    expect(cardOf(wild('stag-beetle'), true).rows.map((r) => r.words)).toContain('Defends itself');
  });

  it('says how one can be won over, and how far it trusts her once it does', () => {
    const won = (species: CreatureKey, trust?: number): string | undefined => cardOf(wild(species, trust === undefined ? {} : { trust }), true).rows.find(({ icon }) => icon === 'later')?.words;
    expect(won('housefly')).toBe('Can be won over: likes meat, something sweet and rotten leaves');
    expect(won('stag-beetle')).toBe('Can be won over: likes something sweet and rotten leaves');
    expect(won('jumping-spider', 0.384)).toBe('Trusts you 38%. Likes flies and meat');
    // Not all of it before it is hers.
    expect(won('aphid', 0.9999)).toBe('Trusts you 99%. Stroke it with your feelers');
    expect([won('wolf-spider'), won('black-widow'), won('earthworm')]).toEqual(['Can be tamed: knock it out with stings, then feed it', 'Can be tamed: knock it out with stings, then feed it', 'Can be tamed: knock it out with stings, then feed it']);
    // From afar there is none of it.
    expect(words(cardOf(wild('housefly', { trust: 0.5 }), false))).not.toMatch(/won|trusts/i);
  });

  it('says of an animal that is hers all there is, from afar too: what it was told, how hungry it is, and what it has got from where', () => {
    const life = { growth: 1, level: 18, xp: 0, health: 0.5, stamina: 1, food: 1, water: 1, lived: 0 }, told = { no: 1, by: 'a1', mode: 'assist', duty: 'follow', far: 'normal' } as const;
    const it: OwnFacts['it'] = { name: 'Hopper', species: 'jumping-spider', size: 1, points: { wild: { health: 6, bite: 5 }, bonus: { stamina: 5, bite: 1 }, earned: {} }, told, life };
    for (const known of [false, true]) {
      const card = cardOf({ sort: 'own', it, health: { left: 200, most: 400 } }, known);
      expect(words(card)).toBe(`Hopper | Jumping spider | Level 18 | Yours | ${mmWords(lengthsOf('jumping-spider').mean)} long, about as big as most | Told: Follow · Assist | It’s full | Level 12 in the wild, 6 more with you | Points in health (6), its bite (6), stamina (5) | `);
      expect(card.health).toEqual({ left: 200, most: 400 });
    }
    const rows = (more: Partial<OwnFacts['it']>): readonly string[] => cardOf({ sort: 'own', it: { ...it, ...more }, health: null }, true).rows.map((r) => r.words);
    // One that can't fight is told nothing about fights, one from level 1 has got nothing on top, and one from a newer game is named and no more.
    expect(rows({ species: 'housefly', points: { wild: {}, bonus: {}, earned: {} }, life: { ...life, level: 1, food: 0 }, told: { ...told, duty: 'stay' } }).slice(1)).toEqual(['Told: Stay', 'It’s hungry']);
    expect(rows({ life: { ...life, food: 0 } })[2]).toBe('It’s starving');
    expect(rows({ species: 'moth' })).toEqual([]);
  });

  it('has a line or two about every kind, short enough for it, and without a dash', () => {
    for (const key of CREATURE_KEYS) {
      const { says } = CREATURES[key];
      expect(says.length, key).toBeGreaterThan(40);
      expect(says.length, key).toBeLessThanOrEqual(90);
      expect(`${says} ${words(cardOf(wild(key), true))}`, key).not.toMatch(/[–—]| - /);
    }
  });

  it('says of one of hers what she is at and what she was told, and only as much as this phone has been told', () => {
    expect(words(cardOf(ant(), true))).toBe('Amber | Soldier | Level 4 | Adult · Fire Ant | 6.0 mm long | Keeping watch | Told: Stay · Assist | Big jaws, thick armor. Blocks, stuns and guards.');
    const stranger = cardOf(ant({ title: 'Nestmate', level: undefined, health: undefined, doing: undefined, told: null }), true);
    expect([stranger.level, stranger.health, stranger.rows.map((r) => r.icon)]).toEqual(['', null, ['size']]);
    expect(cardOf(ant({ level: undefined, health: undefined, doing: undefined, told: undefined, goesWith: 'Mika' }), true).rows.at(-1)?.words).toBe('Goes along with Mika');
    for (const doing of ACTIVITIES) expect(COLONY_NUMBERS.doings[doing], doing).toMatch(/^[A-Z][^–—]+$/);
  });

  it('says of another player what everybody sees, and never how it is with her', () => {
    const card = cardOf({ sort: 'player', title: 'Mika', kind: 'worker', growth: 0.3, speciesId: 'solenopsis-geminata', mm: 3.4 }, true);
    expect([card.name, card.beside, card.level, card.health]).toEqual(['Mika', 'Worker', '', null]);
    expect(card.what).toBe('Juvenile · Tropical Fire Ant');
    expect(card.says).toBe(SPECIES['solenopsis-geminata'].says);
  });
});

describe('how big it is against others of its kind', () => {
  it('goes by how many are smaller, which is the engine’s own draw the other way round', () => {
    for (const key of CREATURE_KEYS) {
      const lengths = lengthsOf(key), { mean, from, to } = lengths;
      for (const u of [0, 0.1, 0.37, 0.5, 0.82, 1]) expect(rankOf(drawLengthMm({ lengthMm: mean, lengthRangeMm: [from, to] }, u), lengths), `${key} ${u}`).toBeCloseTo(u, 6);
    }
    expect(rankOf(5, { mean: 1, from: 1, to: 1 })).toBe(0.5);
    // Of many of them as many are said to be bigger than most as smaller than most.
    const said: Record<string, number> = {};
    for (let n = 0; n < 2000; n += 1) {
      const { size } = beingOf(SEED, insectName('earthworm', n % 50, Math.floor(n / 50), n % 9), 0, DEFAULT_SETTINGS)!, lengths = lengthsOf('earthworm'), w = rankWords(rankOf(size * lengths.mean, lengths));
      said[w] = (said[w] ?? 0) + 1;
    }
    expect(Object.keys(said)).toHaveLength(5);
    expect(said['bigger than most'] / said['smaller than most']).toBeGreaterThan(0.8);
    expect(said['bigger than most'] / said['smaller than most']).toBeLessThan(1.25);
  });

  it('is said in mm, and from afar only about', () => {
    expect([1.42, 4.5, 6, 153.4].map(mmWords)).toEqual(['1.4 mm', '4.5 mm', '6.0 mm', '153 mm']);
    expect([0.1, 1.42, 4.4, 6, 23, 153.4].map(aboutMm)).toEqual(['about 0.5 mm', 'about 1.5 mm', 'about 4 mm', 'about 6 mm', 'about 25 mm', 'about 150 mm']);
  });

  it('and its points in words before numbers', () => {
    expect(pointsWords({})).toBe('');
    expect(pointsWords({ health: 1 })).toBe('Its one point is in health');
    expect(pointsWords({ health: 11 })).toBe('All its points are in health (11)');
    expect(pointsWords({ bite: 3, health: 7, stamina: 1 })).toBe('Mostly health (7), then its bite (3) and stamina (1)');
    expect(pointsWords({ bite: 4, health: 4, stamina: 3 })).toBe('Points in health (4), its bite (4), stamina (3)');
  });
});

describe('whose card is open', () => {
  const on = (sort: Target['sort'], name: string): Target => ({ sort, name, title: name, at: v3(), round: 0.3, foe: '', food: '' }), WORM = on('insect', 'i:earthworm:1.2.3'), CARD = cardOf(wild('earthworm'), false);
  let looks: Looking;
  beforeEach(() => {
    looks = new Looking();
    looks.isOn = true;
  });

  it('is that of somebody alive, of one at a time, until the same is pressed again or nobody is', () => {
    expect(['insect', 'ant', 'player', 'thing', 'food', 'spot'].map((sort) => isSomebody(on(sort as Target['sort'], 'x')))).toEqual([true, true, true, false, false, false]);
    looks.press(on('food', 's:flower:1.2.3'));
    expect(looks.whom).toBeNull();
    looks.press(WORM);
    expect(looks.whom?.name).toBe(WORM.name);
    looks.press(on('ant', 'g:a1:1'));
    expect(looks.whom?.name).toBe('g:a1:1');
    looks.press(on('ant', 'g:a1:1'));
    expect(looks.whom).toBeNull();
    looks.press(WORM);
    looks.press(null);
    expect(looks.whom).toBeNull();
    // Not in the tutorial anthill, nor asleep.
    looks.isOn = false;
    looks.press(WORM);
    expect(looks.whom).toBeNull();
  });

  it('is filled in once her feelers have been on it for a moment, and stays so while it is open', () => {
    const { feels } = LOOK_CLOSE;
    expect(feels).toBe(1.5);
    looks.press(WORM);
    looks.card = CARD;
    looks.step(5, 3, 0.5, 170);
    expect([looks.felt, looks.known]).toEqual([0, false]);
    for (let i = 0; i < 14; i += 1) looks.step(0.1, 0.4, 0.5, 170);
    expect(looks.known).toBe(false);
    // Off it for as long, it has to begin again.
    for (let i = 0; i < 14; i += 1) looks.step(0.1, 0.8, 0.5, 170);
    expect(looks.felt).toBeCloseTo(0);
    for (let i = 0; i < 16; i += 1) looks.step(0.1, 0.4, 0.5, 170);
    expect(looks.known).toBe(true);
    looks.step(1, 90, 0.5, 170);
    expect(looks.known).toBe(true);
    // Another card, and nothing of it is known yet. Nor of the same one opened anew.
    looks.press(on('ant', 'c:n:0:1'));
    expect([looks.known, looks.felt, looks.card]).toEqual([false, 0, null]);
  });

  it('closes by itself when it is too far off, or gone, for a while', () => {
    looks.press(WORM);
    looks.step(LOOK_CLOSE.stays * 0.9, 400, 0.5, 170);
    looks.step(0.1, 100, 0.5, 170);
    looks.step(LOOK_CLOSE.stays * 0.9, null, 0.5, 170);
    expect(looks.whom).not.toBeNull();
    looks.step(LOOK_CLOSE.stays * 0.2, null, 0.5, 170);
    expect([looks.whom, looks.card]).toEqual([null, null]);
  });
});

describe('where the card stands', () => {
  const NOTHING: Design = { name: '', both: {}, ground: {}, air: {} };
  /** A card with all there can be on it, about as it comes out on the page. */
  const tall = (wide: number, short: boolean): number => (wide >= 250 ? 152 : wide >= 230 ? 167 : 182) - (short ? 38 : 0);
  const sized = SCREENS.filter((s) => s.wide !== undefined), glassOf = ({ wide = 0, high = 0, inset = 0, home = 0 }: Screen): Glass => ({ wide, high, left: inset, right: inset, top: 0, bottom: home });

  /** `chat`: she is in a room with others, so the chat's button is there too, under her portrait. */
  function roomOf(design: Design, glass: Glass, missing: ReturnType<typeof missingOf>, kit: Kit, mode: 'ground' | 'air', chat = false): CardRoom {
    const { both, ...parts } = placesFor(design, glass, missing, kit), boxes: Record<string, { w: number; h: number }> = { hotbar: barBox(kit.slots), paces: PACES, needs: { w: 388, h: 34 }, growth: { w: 302, h: 18 }, place: { w: 150, h: 18 }, side: { w: 132, h: 40 } };
    const spot = (p: Placement, box?: { w: number; h: number }): Spot => ({ ...pointOf(p, whole(glass)), w: (box ?? BUTTON[p.shape ?? 'circle']).w * p.size, h: (box ?? BUTTON[p.shape ?? 'circle']).h * p.size, ...(box === undefined ? { shape: p.shape ?? 'circle' } : {}) });
    const pieces = Object.entries(both).filter(([id]) => id !== 'stick' && (chat || id !== 'chat')).map(([id, p]) => ({ id, spot: spot(middleOf(p), p.edge ?? boxes[id]) })), isPressed = (id: string): boolean => ['hotbar', 'paces', 'view', 'menu', 'map', 'chat'].includes(id);
    const { x, y } = pointOf(both.stick, whole(glass)), round = STICK_WIDE * both.stick.size, rest = placeStick(x, y, both.stick.size, glass);
    return {
      wide: glass.wide, high: glass.high, hole: holeSpots(missing.hole), says: pieces.filter(({ id }) => !isPressed(id) && id !== 'side').map((p) => p.spot),
      presses: [...PAD[kit.buttons][mode].map((id) => spot(parts[mode][id], boxOf(id))), { x: rest.x, y: rest.y, w: round, h: round, shape: 'circle' }, ...pieces.filter(({ id }) => isPressed(id)).map((p) => p.spot)],
      lock: [{ x: rest.x, y: rest.y - rest.lockAt, w: round * LOCK_ROUND, h: round * LOCK_ROUND }],
    };
  }

  it('is beside the picture, clear of the crosshair, of every button, of the stick and of the camera, on every screen, for either hand and with either set of buttons', () => {
    let whole_ = 0, all = 0;
    for (const screen of sized) for (const side of ['left', 'right'] as const) for (const buttons of ['hotbar', 'each'] as const) for (const left of [undefined, true] as const) for (const looks of [undefined, { needs: { corner: true } }] as const) for (const mode of ['ground', 'air'] as const) {
      const glass = glassOf(screen), missing = missingOf(screen, glass, side, screen.inset ?? 0), room = roomOf({ ...NOTHING, left, looks }, glass, missing, { buttons, slots: 5, wings: true }, mode), name = [screen.id, side, buttons, left, looks !== undefined, mode].join(' ');
      const at = cardSpot(tall, room), h = tall(at.wide, at.short), card: Spot = { x: at.left + at.wide / 2, y: at.top + h / 2, w: at.wide, h };
      expect([at.left >= 0, at.top >= 0, at.left + at.wide <= glass.wide, at.top + h <= glass.high], name).toEqual([true, true, true, true]);
      expect(Math.abs(card.x - glass.wide / 2) - card.w / 2, `${name}: clear of the middle`).toBeGreaterThanOrEqual(Math.min(84, glass.wide * 0.1));
      for (const s of [...room.presses, ...room.hole]) expect(onTop(card, s, 1), `${name}: ${JSON.stringify(at)} on ${JSON.stringify(s)}`).toBe(false);
      all += 1;
      if (!at.short) whole_ += 1;
    }
    // On most of them there is room for all of it.
    expect(whole_ / all).toBeGreaterThan(0.6);
  });

  it('is right under her portrait on Joshua’s phone, out from under the camera, and beside that when the phone is turned round', () => {
    const screen = SCREENS.find((s) => s.id === 'iphone-15-plus')!, glass = glassOf(screen);
    const at = (side: 'left' | 'right') => cardSpot(tall, roomOf(NOTHING, glass, missingOf(screen, glass, side, screen.inset ?? 0), { buttons: 'hotbar', slots: 5, wings: false }, 'ground'));
    const [turned, his] = [at('right'), at('left')];
    expect([turned.left, turned.wide, turned.short, his.wide, his.short]).toEqual([10, 262, false, 262, false]);
    // A round corner moves her portrait down by a hair.
    for (const { top } of [turned, his]) expect(Math.abs(top - 58.5)).toBeLessThan(2);
    expect(his.left).toBeGreaterThan(48);
    expect(his.left).toBeLessThan(66);
    // In a room the chat's button is under her portrait, and the card stands beside it.
    const talking = cardSpot(tall, roomOf(NOTHING, glass, missingOf(screen, glass, 'right', screen.inset ?? 0), { buttons: 'hotbar', slots: 5, wings: false }, 'ground', true));
    expect(talking.left).toBeGreaterThan(50);
    expect(talking.left).toBeLessThan(80);
    expect(Math.abs(talking.top - turned.top)).toBeLessThan(2);
  });

  it('comes nearer to the crosshair before it covers the chat, where a small glass has no room for a long one', () => {
    const chat: Spot = { x: 29, y: 104, w: 38, h: 38 }, people: Spot = { x: 58, y: 154, w: 88, h: 18 }, stick: Spot = { x: 76, y: 310, w: 136, h: 136 };
    const at = cardSpot(() => 230, { wide: 844, high: 390, presses: [chat, stick], lock: [], says: [people], hole: [] }), left = at.left, right = at.left + at.wide;
    expect(left).toBeGreaterThanOrEqual(chat.x + chat.w / 2);
    expect(left).toBeGreaterThanOrEqual(people.x + people.w / 2);
    expect(right).toBeLessThanOrEqual(422 - 54);
  });

  it('is somewhere even where there is no room at all', () => {
    expect(cardSpot(tall, { wide: 480, high: 320, presses: [{ x: 240, y: 160, w: 480, h: 320 }], lock: [], says: [], hole: [] })).toEqual({ left: 10, top: 57, wide: 206, short: true });
  });
});
