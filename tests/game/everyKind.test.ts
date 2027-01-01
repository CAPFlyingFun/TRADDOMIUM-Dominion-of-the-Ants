/**
 * EVERY KIND THERE IS CAN BE WON OVER (Joshua, 2026-12-31), from the first time an ant comes up to one until it is hers: the least and the strongest there can be, the smallest and the biggest, by a hatchling and by a grown Worker, with what that kind really eats.
 * The host's own parts do it (`tame/Tamer.ts`, `knock/Knocks.ts`). And what each can be to an ant after that (`tame/can.ts`).
 */
import { describe, expect, it } from 'vitest';
import raw from '../../src/game/data/tame.json';
import type { Living } from '../../src/game/ants/kinds';
import { Companions } from '../../src/game/companions/Companions';
import { COMPANIONS } from '../../src/game/companions/contract';
import { ANT_KINDS } from '../../src/game/ants/kinds';
import { BAG, isRotting } from '../../src/game/bag/bag';
import { LOOK } from '../../src/game/ground/things';
import { Knocks } from '../../src/game/knock/Knocks';
import { foodWord, isFedAsleep, OF_CROP, OF_LITTER, takesFood, wantsFood } from '../../src/game/knock/numbers';
import { grownLife } from '../../src/game/life/life';
import { readRecruited, spareOf, type Recruited } from '../../src/game/life/recruited';
import { FIRST_HOME } from '../../src/game/nest/catalog';
import { DEFAULT_SETTINGS, type WorldSettings } from '../../src/game/settings';
import { bonusFor, spendable } from '../../src/game/tame/bonus';
import { asksFor, isRideable } from '../../src/game/control/ride';
import { canBe, CAPABILITIES } from '../../src/game/tame/can';
import { DROP, STROKE, type Gift } from '../../src/game/tame/contract';
import { canFollow, eatsOwn, fillsOf, statsOfOwn, whyNotIt } from '../../src/game/tame/own';
import { spread } from '../../src/game/tame/spread';
import { Tamer, type Held, type Owner } from '../../src/game/tame/Tamer';
import { canBeWon, needOf, tamingOf } from '../../src/game/tame/trust';
import type { Being } from '../../src/game/wild/contract';
import { CREATURE_KEYS, CREATURES, type CreatureKey } from '../../src/game/wild/species';
import { Wilds } from '../../src/game/wild/Wilds';

const LEAF = '1.2999.-1066.17', MEAT = 'm:7', MEATS = CREATURE_KEYS.filter((key) => CREATURES[key].meat !== undefined);

/** Somebody with one animal before her, and enough of whatever it eats. */
class Meeting {
  readonly wild = new Wilds();
  readonly owner: Owner;
  readonly won: Recruited[] = [];
  readonly said: string[] = [];
  ms = 1000;
  held: readonly [string, Held] | null = null;
  readonly tamer: Tamer;
  readonly knocks: Knocks;
  constructor(readonly settings: WorldSettings, readonly her: Living) {
    this.owner = { id: 'a1', player: 'p-anna01', life: grownLife('a1', 'worker', null, FIRST_HOME) };
    const holds = (name: string): Held | null => (name === DROP ? { of: OF_CROP, holds: 20 } : this.held?.[0] === name ? this.held[1] : null);
    this.tamer = new Tamer({ wild: this.wild, settings: () => settings, most: () => 100, holds: (_, name) => holds(name), eaten: () => { this.held = null; }, leaves: (name, at) => void this.wild.falls(name, at, settings), trusts: () => {}, hers: () => {}, won: (_, one) => void this.won.push(one), no: (_, words) => void this.said.push(words) });
    this.knocks = new Knocks({
      wild: this.wild, settings: () => settings, holds: (_, name) => holds(name), given: () => { this.held = null; }, noRoom: () => '', tells: () => {}, sleeps: () => {}, leaves: () => {}, no: (_, words) => void this.said.push(words),
      won: (_, it, well, at) => { this.tamer.wins(this.owner, it, well, at); return true; },
    });
  }
  /** What there is for that kind: the best an ant can really get for it. */
  gift(species: CreatureKey): Gift {
    if (tamingOf(species).way === 'strokes') return STROKE;
    const plants = isFedAsleep(species) ? !takesFood(species, 'meat') : species === 'stag-beetle';
    this.held = plants ? [LEAF, { holds: 0 }] : [MEAT, { of: MEATS.reduce((a, b) => (wantsFood(species, b) > wantsFood(species, a) ? b : a)), holds: 20 }];
    return this.held[0];
  }
  /** World minutes until it is hers, or Infinity. */
  wins({ name, species }: Being): number {
    const began = this.ms, minutes = (): number => (this.ms - began) / 60_000, at = { x: 0, y: 0, z: 0 };
    if (!isFedAsleep(species)) {
      for (; minutes() < 60 && this.won.length === 0; this.ms += 5000) this.tamer.feeds(this.owner, { who: name, generation: 0, gives: this.gift(species), well: true }, this.ms);
      return this.won.length > 0 ? minutes() : Infinity;
    }
    for (; minutes() < 60 && this.won.length === 0; this.ms += 1000) {
      this.knocks.step(this.ms);
      const now = this.knocks.drowsy.of(name, this.ms, this.settings);
      if (this.won.length > 0) break;
      if (now?.asleep !== true) {
        if (Math.round(this.ms / 1000) % 4 === 0) this.knocks.dosed('p-anna01', this.her, 'sting', name, at, this.ms);
      } else if ((now.d.attempt?.bag.length ?? 0) === 0) this.knocks.feeds({ player: 'p-anna01', at }, name, 0, this.gift(species), this.ms);
      else if (now.d.torpor < 0.4 * now.takes.most) this.knocks.calms({ player: 'p-anna01', at }, this.her, name, 0, this.ms);
    }
    return this.won.length > 0 ? minutes() : Infinity;
  }
}
/** Of some hundred seats the one with the smallest and the one with the biggest of that kind. */
const ends = (species: CreatureKey, settings: WorldSettings): readonly [Being, Being] => {
  const wild = new Wilds(), all = Array.from({ length: 300 }, (_, n) => wild.who(`i:${species}:${n % 20}.${Math.floor(n / 20)}.1`, settings) as Being).sort((a, b) => a.size - b.size);
  return [all[0], all[all.length - 1]];
};

describe('every kind can be won over', () => {
  it.each(CREATURE_KEYS)('%s: at level 1 and at level 150, the smallest and the biggest', (species) => {
    for (const level of [1, 150]) {
      const settings = { ...DEFAULT_SETTINGS, wildLowest: level, wildHighest: level };
      for (const [i, it] of ends(species, settings).entries()) for (const growth of [0.05, 1]) {
        const m = new Meeting(settings, { kind: 'worker', growth }), minutes = m.wins(it), about = `${species} level ${level}, ${i === 0 ? 'small' : 'big'}, by one who is ${growth} grown: ${m.said.at(-1) ?? ''}`;
        expect(it.level, about).toBe(level);
        expect(minutes, about).toBeLessThan(level === 1 ? 25 : 45);
        const [one] = m.won, top = bonusFor(level, 1);
        expect(one, about).toMatchObject({ id: 'o:1', owner: 'p-anna01', species, size: Number(it.size.toFixed(4)), born: { seat: it.name, generation: 0 } });
        // Everything went well, so it is half as strong again, and all of that is hers to spend.
        expect([one.life.level, spareOf(one)], about).toEqual([level + top, top]);
        expect(m.wild.isIn(it.name, m.ms)).toBe(false);
        // It is the same after the world was closed.
        expect(readRecruited(JSON.parse(JSON.stringify(one)))).toEqual(one);
        const stats = statsOfOwn(one)!;
        expect(stats.health, about).toBeGreaterThan(0);
        // And each of its points finds a place.
        if (top > 0) expect(m.tamer.trains(m.owner, one.id, spread(top, species, 'natural'), m.ms), about).toBe('');
        expect(spareOf(m.tamer.find(one.id)!)).toBe(0);
      }
    }
  }, 60_000);

  it('by a way that is its own, and in no other', () => {
    for (const key of CREATURE_KEYS) {
      expect(canBe(key, 'tamed'), key).toBe(true);
      expect([canBeWon(key), isFedAsleep(key)].filter(Boolean), key).toHaveLength(1);
      expect(needOf(key, 1), key).toBeGreaterThan(0);
      // There is something that kind eats and an ant can bring.
      if (key !== 'aphid') expect([OF_CROP, OF_LITTER, 'earthworm', 'stag-beetle'].some((of) => (isFedAsleep(key) ? takesFood(key, of) : fillsOf(key, of === OF_CROP ? DROP : of === OF_LITTER ? LEAF : MEAT, of, 20) > 0)), key).toBe(true);
      expect(foodWord(key).length, key).toBeGreaterThan(3);
    }
    expect([takesFood('earthworm', OF_LITTER), takesFood('earthworm', 'stag-beetle'), takesFood('earthworm', OF_CROP), wantsFood('earthworm', OF_LITTER)]).toEqual([true, false, false, 1]);
  });
});

describe('what each of them can be to an ant', () => {
  const table = Object.fromEntries(CREATURE_KEYS.map((key) => [key, CAPABILITIES.map((what) => canBe(key, what))]));
  it('is four things, each by itself, and each said once', () => {
    // Not two of them go together everywhere.
    for (const a of CAPABILITIES) for (const b of CAPABILITIES) if (a !== b && a !== 'tamed' && b !== 'tamed') expect(CREATURE_KEYS.some((key) => canBe(key, a) !== canBe(key, b)), `${a} and ${b}`).toBe(true);
    expect(table).toMatchObject({ aphid: [true, false, false, false], earthworm: [true, true, false, false], 'ant-mimic': [true, true, false, true], 'stag-beetle': [true, true, false, true], housefly: [true, true, true, true] });
    // Nobody rides what goes on the ground (Joshua, 2026-12-31), and what flies isn't offered yet.
    expect(CREATURE_KEYS.filter((key) => canBe(key, 'mounted'))).toEqual(['housefly']);
    for (const key of CREATURE_KEYS) expect([isRideable(key, 'ride'), asksFor(key).includes('ride')], key).toEqual([false, false]);
    expect(Object.values(raw.kinds).some((row) => typeof row === 'object' && ('follows' in row || 'tamed' in row))).toBe(false);
    expect([canBe('nobody', 'tamed'), canBe('nobody', 'commanded')]).toEqual([false, false]);
  });

  it('commanded is what coming along and orders go by', () => {
    for (const key of CREATURE_KEYS) {
      const it = { name: 'Pip', species: key };
      expect(canFollow(key), key).toBe(canBe(key, 'commanded'));
      expect(whyNotIt(it, 'follow', 0, 3) === '', key).toBe(canBe(key, 'commanded'));
      expect(whyNotIt(it, 'move', 0, 3) === '', key).toBe(canBe(key, 'commanded'));
      // Whoever comes along on foot has a pace.
      if (canBe(key, 'commanded') && key !== 'housefly') expect(COMPANIONS.paces[key], key).toHaveLength(2);
    }
    expect(Companions).toBeDefined();
  });
});

describe('what they carry', () => {
  it('a beetle and a worm that are hungry eat a leaf out of their own inventory, and leave the pebble', () => {
    const item = (n: number, look: number) => ({ name: `1.2999.-1066.${n}`, mg: 2, look });
    for (const species of ['stag-beetle', 'earthworm'] as const) {
      const it = { id: 'o:1', owner: 'p-a', species, size: 1, steered: 'itself', life: { food: 0.2 }, bag: [item(1, LOOK.stone), item(2, LOOK.leaf)] } as unknown as Recruited;
      expect(eatsOwn(it)?.name, species).toBe(item(2, 0).name);
      expect(it.life.food, species).toBeGreaterThan(0.45);
      expect(it.bag, species).toEqual([item(1, LOOK.stone)]);
      expect(eatsOwn(it), species).toBeNull();
    }
    expect([LOOK.leaf, LOOK.wood, LOOK.bark, LOOK.stone, LOOK.seed].map(isRotting)).toEqual([true, true, true, false, false]);
  });

  it('a worm has room for as much as the others have in the mean, so what those are good at stays as it was', () => {
    const others = Object.entries(BAG.creatures).filter(([key]) => key !== 'earthworm').map(([, mg]) => mg as number);
    expect(Math.abs((BAG.creatures.earthworm as number) - others.reduce((a, b) => a + b, 0) / others.length)).toBeLessThan(0.5);
    expect(spendable('earthworm')).toEqual(['health', 'carry', 'pack']);
    expect(ANT_KINDS.worker).toBeDefined();
  });
});
