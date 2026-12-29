/** Seeing to an animal, from her side: whom she could do something for and what with, what the button shows, the meal and how it goes, and what is said under the crosshair. */
import { describe, expect, it } from 'vitest';
import type { Ask } from '../../src/game/life/happenings';
import { grownLife } from '../../src/game/life/life';
import type { Recruited } from '../../src/game/life/recruited';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { DROP, STROKE, type Mood, type Trusting } from '../../src/game/tame/contract';
import { Hers } from '../../src/game/tame/Hers';
import { Tending, type Beside, type InJaws, type TendingFrame } from '../../src/game/tame/Tending';
import { MEAL, needOf, OWN, tamingOf } from '../../src/game/tame/trust';
import { v3 } from '../../src/game/vec';
import { Wilds } from '../../src/game/wild/Wilds';

const FLY = 'i:housefly:12.-7.3', APHID = 'i:aphid:12.-7.3', BEETLE = 'i:stag-beetle:12.-7.3', SPIDER = 'i:jumping-spider:12.-7.3', WOLF = 'i:wolf-spider:12.-7.3', WORM = 'i:earthworm:12.-7.3', DT = 1 / 30;
const MEAT: InJaws = { name: 'm:7', of: 'earthworm', holds: 60 }, FLIES: InJaws = { name: 'm:8', of: 'housefly', holds: 20 }, LEAF: InJaws = { name: '1.2999.-1066.17', holds: 0 };

/** She stands in the middle and doesn't move, and whoever is about is put round her by hand. */
class Table {
  readonly wild = new Wilds();
  readonly hers = new Hers();
  readonly asks: Ask[] = [];
  readonly had: [string, number][] = [];
  readonly offered: string[] = [];
  readonly words: string[] = [];
  readonly moods = new Map<string, Mood>();
  readonly tending = new Tending({
    wild: this.wild, hers: this.hers, ask: (ask) => void this.asks.push(ask),
    eaters: { moodOf: (name) => this.moods.get(name) ?? null, offers: (name) => { this.offered.push(name); return this.moods.get(name)?.calm === true; }, had: (name, fills) => void this.had.push([name, fills]) },
  });
  readonly frame: { -readonly [K in keyof TendingFrame]: TendingFrame[K] } = {
    dt: DT, worldMs: 600_000, settings: DEFAULT_SETTINGS, mouth: v3(), speed: 0, life: grownLife('a1', 'worker'), jaws: null, near: () => this.about, on: null, foe: null, fights: false, idle: false, gives: false,
  };
  about: Beside[] = [];

  /** It is there, calm, with so much room between its skin and her mouth. */
  puts(name: string, gap = 0.2, mood: Partial<Mood> = {}): this {
    const at = v3(0, 0, gap + 0.35);
    this.about = [...this.about.filter((b) => b.name !== name), { name, at, round: 0.35 }];
    this.moods.set(name, { calm: true, fright: Infinity, at, ...mood });
    return this;
  }
  feels(name: string, mood: Partial<Mood>): void {
    this.moods.set(name, { ...this.moods.get(name)!, ...mood });
  }
  has(drops: number, jaws: InJaws | null = null): this {
    this.frame.life.crop.length = 0;
    if (drops > 0) this.frame.life.crop.push({ kind: 'honeydew', amount: drops * MEAL.drop });
    this.frame.jaws = jaws;
    return this;
  }
  trusts(name: string, more: Partial<Trusting> = {}): this {
    this.hers.trusts([{ name, generation: 0, trust: 300, meals: 3, well: 3, at: this.frame.worldMs - 60_000, ...more }]);
    return this;
  }
  /** So many seconds go by. */
  goes(seconds: number, each?: (went: number) => void): this {
    for (let t = DT; t <= seconds + 1e-6; t += DT) {
      each?.(t);
      const said = this.tending.update(this.frame);
      if (said !== '') this.words.push(said);
      this.frame.worldMs += DT * 1000;
      for (const [name, mood] of this.moods) if (mood.fright < Infinity) this.moods.set(name, { ...mood, fright: mood.fright + DT });
    }
    return this;
  }
  press(): this {
    this.frame.gives = true;
    this.goes(DT);
    this.frame.gives = false;
    return this;
  }
  get now() { return this.tending.now; }
}

describe('whom she could give something', () => {
  it('is one she can win over, that is calm and in reach of her mouth, when she has something it likes', () => {
    const t = new Table().puts(FLY).has(3).goes(0.1);
    expect(t.now).toEqual({ who: FLY, verb: 'feed', dim: false, along: 0 });
    // The last bit she goes by herself, but not from farther off than that.
    expect([MEAL.reach - 0.05, MEAL.reach + 0.05].map((gap) => new Table().puts(FLY, gap).has(3).goes(0.1).now?.who)).toEqual([FLY, undefined]);
    // In the air or on its way somewhere it takes nothing, nor when she has only just startled it.
    expect(new Table().puts(FLY, 0.2, { calm: false }).has(3).goes(0.1).now).toBeNull();
    const shy = new Table().puts(FLY, 0.2, { fright: 0.5 }).has(3).goes(0.5);
    expect([shy.now, shy.goes(0.8).now?.who]).toEqual([null, FLY]);
    // Those nobody can win over in peace, and one that isn't awake.
    expect(new Table().puts(WORM).puts(WOLF).has(3).goes(0.1).now).toBeNull();
    const asleep = new Table().puts(FLY).has(3);
    asleep.moods.clear();
    expect(asleep.goes(0.1).now).toBeNull();
  });

  it('is stroked if it is an aphid, and for that she needs nothing', () => {
    expect(new Table().puts(APHID).has(0).goes(0.1).now).toEqual({ who: APHID, verb: 'stroke', dim: false, along: 0 });
  });

  it('is of several the one she looks at, or else the nearest, and it doesn’t change with every step', () => {
    const t = new Table().puts(APHID, 0.3).puts(FLY, 0.25).has(3).goes(0.1);
    expect(t.now?.who).toBe(FLY);
    t.frame.on = APHID;
    expect(t.goes(0.2).now?.who).toBe(APHID);
    t.frame.on = null;
    t.puts(APHID, 0.4);
    expect(t.goes(0.2).now?.who).toBe(APHID);
    // Until it is a good deal farther off than she can reach.
    t.puts(FLY, 1.3).puts(APHID, MEAL.reach + 0.2);
    expect(t.goes(0.2).now?.who).toBe(APHID);
    t.puts(APHID, MEAL.reach + 0.4);
    expect(t.goes(0.2).now?.who).toBe(FLY);
  });

  it('is no aphid on the other side of a leaf, however near that one is, but the next one she can get at', () => {
    const OTHER = 'i:aphid:12.-7.4', t = new Table().puts(APHID, 0.1).puts(OTHER, 0.6).has(3), behind = new Set([APHID]), felt: number[] = [];
    t.frame.clear = (at) => {
      felt.push(at.z);
      return ![...behind].some((name) => t.moods.get(name)?.at === at);
    };
    expect(t.goes(0.1).now?.who).toBe(OTHER);
    // The one she looks at counts no more than any other then.
    t.frame.on = APHID;
    expect(t.goes(0.2).now?.who).toBe(OTHER);
    behind.add(OTHER);
    expect(t.goes(0.2).now).toBeNull();
    // A fly sits on top of things, now and then with its head in a dead leaf, and a beetle is too big to be hidden by a blade of grass: they stay before her.
    for (const name of [FLY, BEETLE]) {
      behind.add(name);
      t.puts(name, 0.8);
      expect(t.goes(0.2).now?.who).toBe(name);
      t.puts(name, 9);
    }
    // She has gone round to them.
    behind.clear();
    expect(t.goes(0.2).now?.who).toBe(APHID);
    // Of a whole crowd only the nearest few are felt for.
    for (let i = 0; i < 9; i += 1) t.puts(`i:aphid:12.-7.${i + 10}`, 0.2 + i * 0.1);
    for (const { name } of t.about) behind.add(name);
    felt.length = 0;
    expect(t.goes(0.2).now).toBeNull();
    // It has looked twice at the most.
    expect(felt.length).toBeLessThanOrEqual(6);
  });

  it('is nobody in the middle of a fight, nor while she has something else to do, nor with somebody else before her jaws. Unless that is the one she looks at', () => {
    for (const no of [{ fights: true }, { idle: true }, { foe: SPIDER }] as const) {
      const t = new Table().puts(BEETLE).has(3);
      Object.assign(t.frame, no);
      expect(t.goes(0.1).now, JSON.stringify(no)).toBeNull();
    }
    const t = new Table().puts(BEETLE).has(3);
    t.frame.foe = BEETLE;
    expect(t.goes(0.1).now?.who).toBe(BEETLE);
    Object.assign(t.frame, { foe: SPIDER, on: BEETLE });
    expect(t.goes(0.2).now?.who).toBe(BEETLE);
  });
});

describe('what she gives it', () => {
  it('is whichever it likes best of what she has with her', () => {
    const gives = (name: string, drops: number, jaws: InJaws | null): unknown => {
      const t = new Table().puts(name).has(drops, jaws).goes(0.1).press().goes(MEAL.takes + 0.5);
      return (t.asks[0] as { readonly gives?: string } | undefined)?.gives ?? null;
    };
    expect([gives(FLY, 2, null), gives(FLY, 2, MEAT), gives(FLY, 0, MEAT), gives(FLY, 0.9, null)]).toEqual([DROP, 'm:7', 'm:7', null]);
    // A beetle doesn't touch meat. A spider hardly touches anything but flies.
    expect([gives(BEETLE, 2, MEAT), gives(BEETLE, 0, MEAT), gives(BEETLE, 0, LEAF), gives(SPIDER, 2, FLIES), gives(APHID, 2, MEAT)]).toEqual([DROP, null, LEAF.name, 'm:8', STROKE]);
  });

  it('is nothing if she has nothing of the kind: then there is no button, and the crosshair says what it likes', () => {
    const t = new Table().puts(BEETLE).has(0, MEAT).goes(0.1);
    expect([t.now, t.tending.says(BEETLE, t.frame, true), t.tending.says(BEETLE, t.frame, false)]).toEqual([null, 'likes something sweet and rotten leaves', '']);
    t.has(1);
    expect(t.tending.says(BEETLE, t.frame, true)).toBe('');
    // There is nothing to be brought for an aphid, and nothing to say of a worm or of somebody nobody knows.
    expect([APHID, WORM, 'a2', 'i:mantis:1.1.1'].map((name) => t.has(0).tending.says(name, t.frame, true))).toEqual(['', '', '', '']);
  });

  it('is asked for all the same by one that trusts her already: the button stays, and her bite never comes to be where she has just fed it', () => {
    const t = new Table().puts(BEETLE).has(0).trusts(BEETLE).goes(0.1);
    expect(t.now).toEqual({ who: BEETLE, verb: 'feed', dim: true, along: 0 });
    t.press().goes(3);
    expect([t.words, t.asks, t.offered]).toEqual([['It likes something sweet and rotten leaves, and you have nothing like that with you'], [], []]);
    expect(t.tending.brings(t.frame.life, null)).toEqual([]);
    t.has(1, FLIES);
    expect(t.tending.brings(t.frame.life, FLIES)).toEqual(['nectar', 'sap', 'carrion', 'housefly']);
  });
});

describe('a meal', () => {
  it('takes one press: she stops, it eats for as long as it takes, and then the host hears of it', () => {
    const t = new Table().puts(FLY).has(3).goes(0.1);
    t.frame.speed = 4;
    t.press();
    // She is still coming to a stop, and it isn't offered anything yet. Nor does she go any nearer to it until then.
    expect([t.tending.isOn, t.tending.reaches, t.offered, t.now]).toEqual([true, null, [], { who: FLY, verb: 'feed', dim: false, along: 0 }]);
    t.goes(0.2);
    t.frame.speed = 0.2;
    // Nor before she has stood still for a moment: it sees her slow down a little later than she does.
    expect([t.goes(0.15).offered.length, t.goes(0.1).offered.length]).toEqual([0, 1]);
    const rings: number[] = [];
    t.goes(MEAL.takes - 0.15, () => rings.push(t.now?.along ?? -1));
    expect([t.offered, t.asks, t.words]).toEqual([[FLY], [], ['Keep still while it eats']]);
    expect(rings.every((r, i) => i === 0 || r >= rings[i - 1])).toBe(true);
    expect(rings.at(-1)).toBeGreaterThan(0.9);
    expect(t.tending.reaches).toMatchObject({ strokes: false, at: { z: 0.55 } });
    t.goes(0.2);
    expect([t.tending.isOn, t.tending.reaches, t.asks, t.had]).toEqual([false, null, [{ ask: 'feeds', who: FLY, generation: 0, gives: DROP, well: true }], [[FLY, expect.closeTo(0.35 * 0.8, 5)]]]);
    // As soon as the host has answered she hears what it was good for. And how one feeds somebody is said once, and no more.
    t.trusts(FLY).goes(0.2);
    expect(t.words).toEqual(['Keep still while it eats', expect.stringMatching(/^Housefly trusts you \d+%$/)]);
    t.press().goes(3);
    expect([t.asks.length, t.words.length]).toEqual([2, 2]);
  });

  it('isn’t offered again before the host has said how it stands, or until that has taken too long', () => {
    const t = new Table().puts(FLY).has(3).goes(0.1).press().goes(MEAL.takes + 0.5);
    expect([t.now?.dim, t.press().asks.length]).toEqual([true, 1]);
    t.trusts(FLY, { trust: 80, meals: 1, well: 1, at: t.frame.worldMs }).goes(0.05);
    expect(t.now).toMatchObject({ dim: true, along: expect.closeTo(0, 1) });
    const deaf = new Table().puts(FLY).has(3).goes(0.1).press().goes(MEAL.takes + 0.5).goes(1.6);
    expect(deaf.now?.dim).toBe(false);
  });

  it('goes wrong when she, or somebody of hers, startles it, and when somebody bites it meanwhile', () => {
    const shy = new Table().puts(FLY).has(3).goes(0.1).press().goes(1);
    shy.feels(FLY, { calm: false, fright: 0 });
    shy.goes(0.1);
    expect([shy.asks, shy.had, shy.tending.isOn]).toEqual([[{ ask: 'feeds', who: FLY, generation: 0, gives: DROP, well: false }], [[FLY, 0]], false]);
    expect(shy.words.at(-1)).toMatch(/^You startled it/);
    const struck = new Table().puts(BEETLE).has(3).goes(0.1).press().goes(1);
    struck.wild.hurt(BEETLE, 40, struck.frame.worldMs, DEFAULT_SETTINGS);
    expect(struck.goes(0.1).asks).toMatchObject([{ well: false }]);
  });

  it('comes to nothing, and costs nothing, when somebody else frightens it, when it is gone, or when she lets it be before it has begun', () => {
    const cases: ((t: Table) => void)[] = [(t) => t.feels(FLY, { calm: false }), (t) => t.moods.clear(), (t) => void (t.frame.idle = true), (t) => void t.has(0)];
    for (const [i, happens] of cases.entries()) {
      const t = new Table().puts(FLY).has(3).goes(0.1).press().goes(1);
      happens(t);
      t.goes(3);
      expect([t.asks, t.had, t.tending.isOn], String(i)).toEqual([[], [[FLY, 0]], false]);
    }
    const t = new Table().puts(FLY).has(3).goes(0.1);
    t.frame.speed = 5;
    t.press();
    t.tending.goes();
    expect([t.tending.isOn, t.goes(3).asks, t.offered]).toEqual([false, [], []]);
    // One that doesn't come to a stop in time gives it nothing.
    t.press().goes(3);
    expect([t.asks, t.offered]).toEqual([[], []]);
    // Once it eats, going away is no way out of it: whoever moves startles it.
    t.frame.speed = 0;
    t.goes(0.2).press().goes(0.4);
    t.tending.goes();
    expect(t.tending.isOn).toBe(true);
  });

  it('comes to nothing if she walks off from one that isn’t startled by that: an aphid has to be stroked for as long as it takes', () => {
    const t = new Table().puts(APHID).goes(0.1).press().goes(1);
    // The animal is where it was, and she is so far off by now.
    t.puts(APHID, MEAL.reach * 2 - 0.1);
    expect(t.goes(0.3).tending.isOn).toBe(true);
    t.puts(APHID, MEAL.reach * 2 + 0.1).goes(3);
    expect([t.tending.isOn, t.asks, t.had, t.words.at(-1)]).toEqual([false, [], [[APHID, 0]], 'You went away too soon']);
    // Whom nobody sees just now she hasn't walked off from.
    const hid = new Table().puts(APHID).goes(0.1).press().goes(1);
    hid.about = [];
    expect(hid.goes(3).asks).toMatchObject([{ gives: STROKE, well: true }]);
  });

  it('is over when she or hers have bitten it, and the host has counted that by itself', () => {
    const t = new Table().puts(BEETLE).has(3).goes(0.1).press().goes(1);
    t.trusts(BEETLE, { bitten: t.frame.worldMs, trust: 0 });
    t.feels(BEETLE, { calm: false, fright: 0 });
    t.goes(3);
    expect([t.asks, t.now]).toEqual([[], null]);
  });
});

describe('after a meal', () => {
  it('it wants to be left in peace, and the ring fills until it wants more', () => {
    const t = new Table().puts(BEETLE).has(3), { every } = tamingOf('stag-beetle');
    t.trusts(BEETLE, { at: t.frame.worldMs });
    expect(t.goes(0.1).now).toMatchObject({ verb: 'feed', dim: true });
    t.goes(every / 2);
    expect(t.now).toMatchObject({ dim: true, along: expect.closeTo(0.5, 1) });
    expect(t.press().words).toEqual([expect.stringMatching(/^It wants to be left in peace for 2[45] s$/)]);
    expect([t.goes(every / 2).now, t.asks]).toEqual([{ who: BEETLE, verb: 'feed', dim: false, along: 0 }, []]);
  });

  it('and whoever has bitten it finds her attack there again for two minutes', () => {
    const t = new Table().puts(BEETLE).has(3);
    t.trusts(BEETLE, { bitten: t.frame.worldMs });
    expect([t.goes(1).now, t.goes(100).now]).toEqual([null, null]);
    expect(t.goes(20).now).toMatchObject({ who: BEETLE, dim: false });
  });

  it('the line under the crosshair says how far it trusts her, less as it forgets, and never all the way', () => {
    const t = new Table().puts(FLY).has(3), { level } = t.wild.who(FLY, DEFAULT_SETTINGS)!, need = needOf('housefly', level), says = (): string => t.tending.says(FLY, t.frame, false);
    t.trusts(FLY, { trust: need * 0.384, at: t.frame.worldMs });
    expect(says()).toBe('trusts you 38%');
    t.frame.worldMs += 14.5 * 60_000;
    expect(says()).toBe(`trusts you ${Math.floor((100 * (need * 0.384 - 200)) / need)}%`);
    t.trusts(FLY, { trust: need - 0.01, at: t.frame.worldMs });
    expect(says()).toBe('trusts you 99%');
    // Somebody else sits there by now.
    t.wild.put({ name: FLY, generation: 1 });
    expect(says()).toBe('');
  });
});

describe('one that is hers', () => {
  const mine = (id: string, species: string, more: Partial<Recruited> = {}, food = 0.4): Recruited => ({
    id, owner: 'p-anna01', species, name: 'Pearl', home: null, steered: 'itself', since: 1, size: 1, points: { wild: {}, bonus: {}, earned: {} }, life: { growth: 1, level: 1, xp: 0, health: 1, stamina: 1, food, water: 1, lived: 0 }, abilities: [], ...more,
  });

  it('gives honeydew for being stroked if it is an aphid, and the ring fills until it has some again', () => {
    const t = new Table().puts('o:3').has(0);
    t.hers.hears([mine('o:3', 'aphid')]);
    t.goes(0.1).press().goes(MEAL.takes + 0.5);
    expect(t.asks).toEqual([{ ask: 'feeds', who: 'o:3', generation: 0, gives: STROKE, well: true }]);
    t.hers.hears([mine('o:3', 'aphid', { gave: t.frame.worldMs - (OWN.honeydew * 60_000) / 4 })]);
    expect(t.goes(0.1).now).toMatchObject({ verb: 'stroke', dim: true, along: expect.closeTo(0.25, 1) });
    expect(t.press().words.at(-1)).toBe('Pearl has more honeydew in 8 min');
  });

  it('is fed when it is hungry, and nobody can do anything wrong with it', () => {
    const t = new Table().puts('o:4').has(2);
    t.hers.hears([mine('o:4', 'stag-beetle')]);
    t.goes(0.1).press().goes(1);
    t.feels('o:4', { calm: false, fright: 0 });
    t.goes(3);
    expect(t.asks).toEqual([]);
    t.feels('o:4', { calm: true, fright: Infinity });
    t.goes(0.2).press().goes(3);
    expect([t.asks, t.had.at(-1)]).toEqual([[{ ask: 'feeds', who: 'o:4', generation: 0, gives: DROP, well: true }], ['o:4', 0.35]]);
    t.hers.hears([mine('o:4', 'stag-beetle', {}, 0.98)]);
    expect(t.goes(0.2).now).toBeNull();
    // One that lies there takes nothing, and she has none of the name.
    t.hers.hears([mine('o:4', 'stag-beetle', { until: 5 })]);
    expect([t.goes(0.2).now, t.puts('o:9').goes(0.2).now]).toEqual([null, null]);
  });
});
