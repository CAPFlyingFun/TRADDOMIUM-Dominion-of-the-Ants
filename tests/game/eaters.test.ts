/** How it is with an animal that she comes near with something it likes: whether it is calm, whose doing its last fright was, where its mouth is, and that it stays and eats as long as she keeps still (`tame/eaters.ts`). */
import { afterEach, describe, expect, it } from 'vitest';
import type { CreatureState } from '../../src/engine/creatures/state';
import { world } from '../../src/engine/world/coords';
import type { Insects } from '../../src/game/insects/Insects';
import { nameOf, SITTING, type Passer } from '../../src/game/insects/wild';
import { eatersOf, type Eaters } from '../../src/game/tame/eaters';
import { MEAL, wordsOf } from '../../src/game/tame/trust';
import { set, v3 } from '../../src/game/vec';
import { habitsFor } from '../../src/game/wildlife/habits';
import { BEETLE, HUNGRY, SPIDER, Stage, type Told } from './hunterMindRig';
import { BESIDE, clearInsects, GROUND, live, of, pass, says, spot } from './insectRig';

afterEach(clearInsects);

const DROP = wordsOf('drop'), FLIES = wordsOf('m:1', 'housefly');

describe('a fly', () => {
  /** A grown Worker so far from its middle, in the way it faces or so much to the side of that. */
  const before = ({ at: { wx, wz }, heading }: CreatureState, far: number, speed = 0, aside = 0): Passer => ({ at: world(wx + Math.sin(heading + aside) * far, wz + Math.cos(heading + aside) * far), height: GROUND, length: 0.45, speed });
  /** One that sits near her, and its name. */
  const sits = async (): Promise<{ insects: Insects; fly: CreatureState; name: string }> => {
    const insects = await live({ who: says('about', 0) });
    pass(insects, 0.1);
    const fly = of(insects, 'housefly').find((c) => SITTING.has(c.behaviour))!;
    return { insects, fly, name: nameOf(fly.id)! };
  };
  /** She is `who`, for so long. */
  const goesOn = (insects: Insects, seconds: number, who: () => Passer, each?: (dt: number) => void, others: () => readonly Passer[] = () => []): void => {
    for (let t = 0; t < seconds; t += 1 / 30) pass(insects, 1 / 30, undefined, each, 0, { passers: [who(), ...others()] });
  };

  it('is calm as long as nobody frightens it, and its mouth is right before its head', async () => {
    const { insects, fly, name } = await sits(), mood = insects.moodOf(name)!, { heading } = fly;
    expect(mood).toMatchObject({ calm: true, fright: Infinity });
    const x = mood.at.x - fly.at.wx, z = mood.at.z - fly.at.wz;
    expect(Math.hypot(x, z)).toBeCloseTo(0.44 * fly.lengthMm / 10, 2);
    expect((x * Math.sin(heading) + z * Math.cos(heading)) / Math.hypot(x, z)).toBeGreaterThan(0.99);
    // Of an animal that isn't there nobody knows anything, nor of a worm.
    expect(insects.moodOf('i:housefly:1.1.1')).toBeNull();
    expect(insects.moodOf(nameOf(of(insects, 'earthworm')[0].id)!)).toBeNull();
  });

  it('is off when she comes too fast, and that was her doing. When she comes slowly it stays', async () => {
    const { insects, fly, name } = await sits();
    let far = 6;
    goesOn(insects, 3, () => before(fly, (far = Math.max(0.9, far - 2 / 30)), far > 0.9 ? 2 : 0));
    expect([far, insects.moodOf(name)]).toEqual([0.9, expect.objectContaining({ calm: true, fright: Infinity })]);
    // At a march from the same place, that is too much for it.
    const place = before(fly, 0.9);
    goesOn(insects, 0.2, () => ({ ...place, speed: 10 }));
    expect(insects.moodOf(name)).toMatchObject({ calm: false });
    expect(insects.moodOf(name)!.fright).toBeLessThan(0.25);
    goesOn(insects, 2, () => before(fly, 60));
    expect(insects.moodOf(name)!.fright).toBeCloseTo(2.2, 0);
  });

  it('knows whether it was somebody who goes with her, or anybody else', async () => {
    for (const isHers of [true, false]) {
      const { insects, fly, name } = await sits(), place = { ...before(fly, 0.6), speed: 12, isHers };
      goesOn(insects, 0.2, () => ({ ...before(fly, 40), at: spot(-40) }), undefined, () => [place]);
      const mood = insects.moodOf(name)!;
      expect(mood.calm).toBe(false);
      expect(mood.fright < 1).toBe(isHers);
      clearInsects();
    }
  });

  it('stays and eats out of her mouth as long as she keeps still, nearer than it would let anybody else come, and turns to her', async () => {
    const { insects, fly, name } = await sits(), from = { ...fly.at, height: fly.height }, place = before(fly, 0.9, 0, 0.8), nearer = { ...place, at: world(fly.at.wx + (place.at.wx - fly.at.wx) * 0.6, fly.at.wz + (place.at.wz - fly.at.wz) * 0.6) };
    expect(insects.offers(name, MEAL.takes)).toBe(true);
    goesOn(insects, MEAL.takes - 0.05, () => nearer, () => {
      expect([fly.at.wx, fly.at.wz, fly.height, fly.behaviour]).toEqual([from.wx, from.wz, from.height, 'feed']);
      expect(insects.moodOf(name)).toMatchObject({ calm: true, fright: Infinity });
      // What it eats just then is none of what lies about.
      expect(insects.mealOf(fly)).toMatchObject({ what: null, of: null });
    });
    const off = Math.atan2(nearer.at.wx - fly.at.wx, nearer.at.wz - fly.at.wz) - fly.heading;
    expect(Math.abs(Math.sin(off))).toBeLessThan(0.05);
    // And then it is less hungry, and goes on sitting there.
    const { hunger } = insects.mealOf(fly);
    insects.had(name, 0.35);
    expect(insects.mealOf(fly).hunger).toBeCloseTo(Math.max(0, hunger - 0.35), 5);
    goesOn(insects, 1, () => place);
    expect([fly.at.wx, fly.behaviour]).toEqual([from.wx, 'idle']);
  });

  it('is off in the middle of it when she moves, and when somebody else rushes by that wasn’t her doing', async () => {
    for (const hers of [true, false]) {
      const { insects, fly, name } = await sits(), place = before(fly, 0.8);
      insects.offers(name, MEAL.takes);
      goesOn(insects, 1, () => place);
      expect(insects.moodOf(name)!.calm).toBe(true);
      goesOn(insects, 0.2, () => ({ ...place, speed: hers ? 9 : 0 }), undefined, () => (hers ? [] : [{ ...before(fly, 0.8, 14, 2) }]));
      expect(insects.moodOf(name)!.calm).toBe(false);
      expect(insects.moodOf(name)!.fright < 0.3).toBe(hers);
      clearInsects();
    }
  });

  it('knows whoever has fed it well: gently she can stand before it and go away and come back, and that is no fright. Rushing still is', async () => {
    const { insects, fly, name } = await sits(), at = { ...fly.at }, near = (speed = 0): Passer => before(fly, 0.5, speed);
    const feeds = (well: boolean): void => {
      expect(insects.offers(name, MEAL.takes)).toBe(true);
      goesOn(insects, MEAL.takes, () => near());
      insects.had(name, well ? 0.35 : 0);
    };
    feeds(true);
    goesOn(insects, 3, () => near());
    let far = 0.5;
    goesOn(insects, 2, () => before(fly, (far += 2 / 30), 2));
    goesOn(insects, 2, () => before(fly, (far = Math.max(0.5, far - 3 / 30)), far > 0.5 ? 3 : 0));
    expect([fly.at.wx, fly.at.wz]).toEqual([at.wx, at.wz]);
    expect(insects.moodOf(name)).toMatchObject({ calm: true, fright: Infinity });
    goesOn(insects, 0.2, () => near(12));
    expect(insects.moodOf(name)!.calm).toBe(false);
    expect(insects.moodOf(name)!.fright).toBeLessThan(0.3);
  });

  it('and doesn’t know her after a meal that went wrong', async () => {
    const { insects, fly, name } = await sits();
    insects.offers(name, MEAL.takes);
    goesOn(insects, 1, () => before(fly, 0.5));
    insects.had(name, 0);
    goesOn(insects, 0.3, () => before(fly, 0.5));
    expect(insects.moodOf(name)!.calm).toBe(false);
  });

  it('takes nothing while it hangs in a spider’s web', async () => {
    const { insects, fly, name } = await sits(), held = new Map([[fly.id, { id: fly.id, species: 'housefly' as const, lengthMm: fly.lengthMm, at: { ...fly.at }, height: GROUND + 4, heading: 0, up: v3(0, 1, 0) }]]);
    pass(insects, 0.2, undefined, undefined, 0, { passers: [before(fly, 2)], held });
    expect(insects.moodOf(name)).toMatchObject({ calm: false });
    expect(insects.offers(name, MEAL.takes)).toBe(false);
  });

  it('takes nothing while it is in the air', async () => {
    const { insects, fly, name } = await sits(), place = before(fly, 0.6, 14);
    goesOn(insects, 0.3, () => place);
    expect(SITTING.has(fly.behaviour)).toBe(false);
    expect(insects.offers(name, MEAL.takes)).toBe(false);
  });
});

describe('an aphid', () => {
  it('doesn’t mind ants at all, however near they come, and is stroked on its back', async () => {
    const insects = await live({ plantsOf: () => [] });
    // None grows on bare ground, so one is put there.
    const c = insects.puts({ id: 'aphid:75,-50:3', species: 'aphid', cellKey: '75,-50', at: BESIDE, height: GROUND, heading: 1, phase: 0.3 });
    pass(insects, 0.2);
    const name = nameOf(c.id)!, rushes = { at: world(c.at.wx + 0.1, c.at.wz), height: GROUND, length: 0.45, speed: 16 };
    for (let i = 0; i < 30; i += 1) pass(insects, 1 / 30, undefined, undefined, 0, { passers: [rushes] });
    const mood = insects.moodOf(name)!;
    expect(mood).toMatchObject({ calm: true, fright: Infinity });
    expect(mood.at.y - c.height).toBeCloseTo(0.52 * c.lengthMm / 10, 1);
    expect(insects.offers(name, MEAL.takes)).toBe(true);
    const from = { ...c.at }, { heading } = c;
    for (let i = 0; i < 60; i += 1) pass(insects, 1 / 30, undefined, () => expect([c.at.wx, c.at.wz, c.heading, c.behaviour]).toEqual([from.wx, from.wz, heading, 'feed']), 0, { passers: [rushes] });
  });
});

describe('a spider and a beetle', () => {
  const ME = 'a1', isMe = (name: string): boolean => name === ME;
  /** Before one that never begins with anybody by itself. She comes from that far ahead of it, so fast, until she is right before it, with this in her jaws. */
  const comes = (species: typeof SPIDER | typeof BEETLE, brings: readonly string[] | undefined, pace: number, stops = 1.5): { s: Stage; her: Told; far: () => number } => {
    const s = new Stage(species, { hunger: 0.2 });
    s.temper = 0;
    const h = (s.mind as unknown as { tread: { heading: number } }).tread.heading, her = s.puts(ME, Math.sin(h) * 14, Math.cos(h) * 14, { brings });
    for (let t = 0; t < 60 && s.far(her) > stops; t += s.dt) {
      const { wx, wz } = s.mind.moved.at, k = pace / s.far(her);
      s.goes(her, (wx - her.at.wx) * k, (wz - her.at.wz) * k);
      s.step();
    }
    set(her.going, 0, 0, 0);
    return { s, her, far: () => s.far(her) };
  };

  it('let her come near when she comes slowly and brings what they like, and stand there and wait', () => {
    for (const [species, brings] of [[SPIDER, FLIES], [BEETLE, DROP]] as const) {
      const { s, far } = comes(species, brings, 4);
      expect(far(), species).toBeLessThan(1.6);
      s.plays(6);
      // Neither has it gone, nor has it minded that she stands right beside it.
      expect(far(), species).toBeLessThan(1.6);
      expect([s.mind.isAtEase, s.mind.frightBy(isMe), s.mind.after], species).toEqual([true, Infinity, null]);
      expect(s.blows).toEqual([]);
    }
  });

  it('do as ever when she brings nothing, or what they don’t eat: the spider keeps away from her, and the beetle goes off', () => {
    for (const brings of [undefined, ['litter']]) {
      const { s, far } = comes(SPIDER, brings, 4);
      s.plays(1.5);
      expect(far()).toBeGreaterThan(2);
    }
    const { s, far } = comes(BEETLE, undefined, 4, 2.4);
    s.plays(25);
    expect(far()).toBeGreaterThan(4);
  });

  it('are startled when she comes on fast, whatever she brings, and that was her doing. When she stands there then they get over it', () => {
    for (const [species, brings] of [[SPIDER, FLIES], [BEETLE, DROP]] as const) {
      const { s } = comes(species, brings, 12, 1.7);
      expect(s.mind.frightBy(isMe), species).toBeLessThan(0.1);
      expect(s.mind.frightBy((name) => name === 'g:a1:1')).toBe(Infinity);
      s.plays(2);
      expect(s.mind.frightBy(isMe), species).toBeCloseTo(2, 0);
    }
  });

  it('eat out of her mouth for as long as that takes, turned to her, and nothing else counts meanwhile', () => {
    for (const [species, brings] of [[SPIDER, FLIES], [BEETLE, DROP]] as const) {
      const { s, her } = comes(species, brings, 4), { mind } = s, { hunger } = mind;
      expect(mind.offers(ME, MEAL.takes), species).toBe(true);
      // A fly sits down right beside them, and one of hers walks past.
      s.puts('i:housefly:1.1.1', 3, 0, { what: 'housefly', counts: 0, length: 0.65 });
s.step();
      s.plays(MEAL.takes, () => expect([mind.moved.act, mind.tells.doing, mind.tells.on, mind.after]).toEqual(['stands', 'eats', null, null]));
      expect(mind.tells.doing, species).toBe('eats');
      const { looks, at: { wx, wz }, forward } = mind.moved;
      expect(looks).toMatchObject({ x: her.at.wx, z: her.at.wz });
      expect((forward.x * (her.at.wx - wx) + forward.z * (her.at.wz - wz)) / s.far(her), species).toBeGreaterThan(0.9);
      mind.had(0.1);
      expect(mind.hunger).toBeCloseTo(Math.max(0, hunger - 0.1), 2);
      expect(mind.frightBy(isMe)).toBe(Infinity);
    }
  });

  it('let her stay near with nothing at all after a good meal, and not after one that went wrong', () => {
    for (const well of [true, false]) {
      const { s, her, far } = comes(SPIDER, FLIES, 4), { mind } = s;
      mind.offers(ME, MEAL.takes);
      s.plays(MEAL.takes);
      mind.had(well ? 0.1 : 0);
      her.brings = undefined;
      s.plays(6);
      expect(far() < 1.6, String(well)).toBe(well);
    }
  });

  it('don’t begin with whoever has just fed them, as long as she comes gently, and may with anybody else', () => {
    for (const [species, brings] of [[SPIDER, FLIES], [BEETLE, DROP]] as const) {
      const { s, her } = comes(species, brings, 4), { mind } = s;
      mind.offers(ME, MEAL.takes);
      s.plays(MEAL.takes);
      mind.had(0.1);
      her.brings = undefined;
      // By lot they would go for everybody from now on, and she is on their own ground.
      s.temper = 100;
      const { wx, wz } = mind.moved.at, off = s.far(her), x = (her.at.wx - wx) / off, z = (her.at.wz - wz) / off;
      for (const way of [4, 0, -4, 0]) s.plays(3, () => {
        s.goes(her, way * x, way * z);
        expect(mind.after, species).toBeNull();
      });
      s.puts('b2', 1.6 * x, 1.6 * z);
      s.goes(her, 0, 0);
      s.until(() => mind.after === 'b2', 20);
    }
    // Whoever comes running is nobody it knows.
    const { s, her } = comes(SPIDER, FLIES, 4), { mind } = s, far = her.at;
    mind.offers(ME, MEAL.takes);
    s.plays(MEAL.takes);
    mind.had(0.1);
    s.temper = 100;
    s.plays(3, () => s.goes(her, 4, 0));
    s.until(() => mind.after === ME, 4, () => s.goes(her, far.wx > her.at.wx ? 9 : -9, 0));
    expect(mind.after).toBe(ME);
  });

  it('are startled when she moves in the middle of it, but not by somebody else', () => {
    for (const [species, brings] of [[SPIDER, FLIES], [BEETLE, DROP]] as const) {
      const { s, her } = comes(species, brings, 4), { mind } = s, other = s.puts('g:a1:1', 9, 9);
      mind.offers(ME, MEAL.takes);
      s.plays(1, () => s.goes(other, -3, 0));
      expect([mind.tells.doing, mind.frightBy(isMe)], species).toEqual(['eats', Infinity]);
      s.plays(0.1, () => s.goes(her, 6, 0));
      expect(mind.tells.doing, species).not.toBe('eats');
      expect(mind.frightBy(isMe), species).toBeLessThan(0.2);
    }
  });

  it('take nothing while they are after somebody. And a meal makes the lot kinder: whoever isn’t hungry any more seldom goes for her', () => {
    const s = new Stage(SPIDER, { hunger: 0.8 });
    s.puts(ME, 6, 0, { brings: FLIES });
    s.until(() => s.mind.after === ME, 10);
    expect([s.mind.isAtEase, s.mind.offers(ME, 2)]).toEqual([false, false]);
    // The same lot, held against less.
    const chance = (hunger: number): number => {
      const one = new Stage(SPIDER, { hunger });
      one.temper = 1;
      one.puts(ME, 6, 0);
      one.plays(1);
      return one.mind.meetingWith(ME)!.chance;
    };
    const { seeks } = habitsFor(SPIDER)!.hunger;
    expect(chance(seeks - 0.35)).toBeLessThan(chance(seeks + 0.05) * 0.7);
    expect(HUNGRY).toBe(seeks);
  });
});

describe('all of them as one', () => {
  it('ask whoever knows the animal', () => {
    const calls: string[] = [], knows = (mine: string): Eaters => ({
      moodOf: (name) => (name === mine ? { calm: true, fright: 1, at: v3() } : null), offers: (name) => { calls.push(`${mine} ${name}`); return name === mine; }, had: (name, fills) => { if (name === mine) calls.push(`${name} ${fills}`); },
    });
    const all = eatersOf([null, knows('i:housefly:1.1.1'), knows('i:stag-beetle:1.1.1')]);
    expect(all.moodOf('i:stag-beetle:1.1.1')).toMatchObject({ calm: true });
    expect(all.moodOf('i:aphid:1.1.1')).toBeNull();
    expect([all.offers('i:stag-beetle:1.1.1', 2), all.offers('i:aphid:1.1.1', 2)]).toEqual([true, false]);
    calls.length = 0;
    all.had('i:housefly:1.1.1', 0.3);
    expect(calls).toEqual(['i:housefly:1.1.1 0.3']);
  });
});
