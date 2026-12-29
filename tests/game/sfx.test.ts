/** The sounds of what happens: what is to be heard from what the game does, how it reaches her ear, what a nest sounds like, and the rules of the player that plays it. */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cockpit } from '../../src/game/controls/cockpit';
import { Happenings, type Happened } from '../../src/game/life/happenings';
import { landed, listenTo, sounds } from '../../src/game/sound/calls';
import { choose, fades, hear, placeFor, type Cue, type Ear, type Heard } from '../../src/game/sound/ear';
import { echoOf } from '../../src/game/sound/echo';
import { Fx } from '../../src/game/sound/Fx';
import { Crowd, Feet, groundOf, isSoft, jawsOf, landsAs, Moves, ofHappened, STEP_ON, type Her, type Jaws, type Mover } from '../../src/game/sound/happens';
import { Hearing, type HearFrame } from '../../src/game/sound/Hearing';
import { isInRoom, nestAt, NestLife } from '../../src/game/sound/nestSound';
import { fileOf, filesOf, SFX, SFX_IDS, VOICES, type SfxId } from '../../src/game/sound/sfx';
import table from '../../src/game/data/sfx.json';

const ids = (cues: readonly Cue[]): string[] => cues.map((c) => c.id);
const her = (more: Partial<Her> = {}): Her => ({ mode: 'surface', flying: false, speed: 0, climb: 0, length: 0.45, top: 8, ground: 'soil', still: false, ...more });
/** So many seconds of her doing the same thing, a sixtieth at a time. */
const during = (moves: Moves, seconds: number, now: Her): Cue[] => {
  const cues: Cue[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) moves.step(now, 1 / 60, cues);
  return cues;
};

describe('what she walks on', () => {
  it('is a tunnel underground, and otherwise what her feet are on: a stone, a stem, a leaf', () => {
    const open = { inside: false, on: null, shore: 3000, height: 80, bare: 0, forest: 0.2 };
    expect(groundOf({ ...open, inside: true, on: 'rock' })).toBe('tunnel');
    expect([groundOf({ ...open, on: 'stone' }), groundOf({ ...open, on: 'twig' }), groundOf({ ...open, on: 'grass' }), groundOf({ ...open, on: 'leaf' }), groundOf({ ...open, on: 'fern' })]).toEqual(['stone', 'wood', 'wood', 'leaf', 'leaf']);
  });

  it('and on the ground itself sand by the sea, rock where the land is bare, fallen leaves in a wood and soil elsewhere', () => {
    const open = { inside: false, on: null, shore: 3000, height: 80, bare: 0, forest: 0.2 };
    expect(groundOf(open)).toBe('soil');
    expect(groundOf({ ...open, shore: 40, height: 2 })).toBe('sand');
    expect(groundOf({ ...open, bare: 0.9 })).toBe('stone');
    expect(groundOf({ ...open, forest: 0.9 })).toBe('leaf');
    for (const ground of Object.keys(STEP_ON)) expect(SFX[STEP_ON[ground as keyof typeof STEP_ON]].group).toBe('Her steps');
  });
});

describe('her own body', () => {
  it('makes no step while she stands, and a patter while she walks: quicker and louder the faster, on what she walks on', () => {
    expect(during(new Moves(), 3, her())).toEqual([]);
    const creep = during(new Moves(), 3, her({ speed: 1 })), rush = during(new Moves(), 3, her({ speed: 8, ground: 'stone' }));
    expect(new Set(ids(creep))).toEqual(new Set(['stepSoil']));
    expect(new Set(ids(rush))).toEqual(new Set(['stepStone']));
    expect(creep.length).toBeGreaterThan(5);
    expect(rush.length).toBeGreaterThan(creep.length * 2);
    expect(rush[5].gain).toBeGreaterThan(creep[5].gain * 1.5);
    expect(rush[5].rate).toBeGreaterThan(creep[5].rate);
  });

  it('never patters so fast that it would be a buzz, and one who barely creeps still steps now and then', () => {
    const feet = new Feet();
    let fast = 0, slow = 0;
    for (let i = 0; i < 600; i += 1) if (feet.step(200, 0.28, 1 / 60)) fast += 1;
    expect(fast).toBeLessThanOrEqual(10 / table.steps.soonest + 1);
    const lazy = new Feet();
    for (let i = 0; i < 600; i += 1) if (lazy.step(0.15, 0.28, 1 / 60)) slow += 1;
    expect(slow).toBeGreaterThanOrEqual(5);
    expect(slow).toBeLessThanOrEqual(10 / table.steps.latest + 1);
  });

  it('hops when she leaves the ground upward, lands the harder the faster she comes down, and falls off an edge in silence', () => {
    const moves = new Moves(), cues: Cue[] = [];
    moves.step(her(), 0.016, cues);
    // The first moment off the ground she hasn't risen yet.
    moves.step(her({ mode: 'air', climb: 0 }), 0.016, cues);
    expect(cues).toEqual([]);
    moves.step(her({ mode: 'air', climb: 12 }), 0.016, cues);
    moves.step(her({ mode: 'air', climb: 14 }), 0.016, cues);
    expect(ids(cues)).toEqual(['hop']);
    moves.step(her({ mode: 'air', climb: -30 }), 0.016, cues);
    moves.step(her(), 0.016, cues);
    expect(ids(cues)).toEqual(['hop', 'landing']);
    const off = new Moves(), fall: Cue[] = [];
    off.step(her(), 0.016, fall);
    for (let i = 0; i < 30; i += 1) off.step(her({ mode: 'air', climb: -1 - i }), 0.016, fall);
    // Whatever throws her up after that is no hop of hers.
    off.step(her({ mode: 'air', climb: 5 }), 0.016, fall);
    expect(fall).toEqual([]);
    off.step(her({ mode: 'air', climb: -4 }), 0.016, fall);
    off.step(her(), 0.016, fall);
    expect(fall[0].gain).toBeLessThan(cues[1].gain);
  });

  it('opens her wings and folds them, and they go on between, louder and higher the faster she flies', () => {
    const moves = new Moves(), cues: Cue[] = [];
    moves.step(her(), 0.016, cues);
    moves.step(her({ mode: 'air', flying: true, climb: 3 }), 0.016, cues);
    expect(ids(cues)).toEqual(['wingsOpen']);
    const slow = moves.wings(her({ mode: 'air', flying: true, speed: 2, top: 40 })), fast = moves.wings(her({ mode: 'air', flying: true, speed: 40, top: 40 }));
    expect(fast?.gain).toBeGreaterThan((slow?.gain ?? 1) * 1.5);
    expect(fast?.rate).toBeGreaterThan(slow?.rate ?? 9);
    expect(moves.wings(her())).toBeNull();
    moves.step(her(), 0.016, cues);
    expect(ids(cues)).toEqual(['wingsOpen', 'wingsFold', 'landing']);
    // Set down from her wings she lands lightly.
    expect(cues[2].gain).toBeLessThan(0.6);
  });

  it('swims stroke by stroke, and is not heard at all dead, asleep or on her way', () => {
    const strokes = during(new Moves(), 3, her({ mode: 'water', speed: 2 }));
    expect(new Set(ids(strokes))).toEqual(new Set(['swim']));
    expect(strokes.length).toBeGreaterThan(2);
    expect(strokes.length).toBeLessThan(10);
    expect(during(new Moves(), 3, her({ speed: 6, still: true }))).toEqual([]);
  });
});

describe('her jaws, her feelers and her call', () => {
  const calm: Jaws = { biteLeft: 0, biteLanded: 0, grips: false, senses: false, calls: 0 };
  const said = (was: Jaws, now: Jaws, foe: string | null = null): string[] => {
    const cues: Cue[] = [];
    jawsOf(was, now, foe, cues);
    return ids(cues);
  };

  it('snap on nothing, into something soft, or on a shell', () => {
    expect(said(calm, calm)).toEqual([]);
    expect(said(calm, { ...calm, biteLeft: 0.6 })).toEqual(['biteMiss']);
    expect(said(calm, { ...calm, biteLeft: 0.6, biteLanded: 1 }, 'Earthworm')).toEqual(['biteSoft']);
    expect(said(calm, { ...calm, biteLeft: 0.6, biteLanded: 1 }, 'Stag beetle')).toEqual(['biteShell']);
    // The husk she practises on has no name, and is hard.
    expect(said(calm, { ...calm, biteLeft: 0.6, biteLanded: 1 })).toEqual(['biteShell']);
    // The wait running down is no new bite.
    expect(said({ ...calm, biteLeft: 0.6 }, { ...calm, biteLeft: 0.58 })).toEqual([]);
    expect([isSoft('Aphid'), isSoft('Jumping spider')]).toEqual([true, false]);
  });

  it('take hold and let go, her feelers go down and come up, and she calls', () => {
    expect(said(calm, { ...calm, grips: true })).toEqual(['grip']);
    expect(said({ ...calm, grips: true }, calm)).toEqual(['release']);
    expect(said(calm, { ...calm, senses: true })).toEqual(['senseOn']);
    expect(said({ ...calm, senses: true }, calm)).toEqual(['senseOff']);
    expect(said(calm, { ...calm, calls: 1 })).toEqual(['call']);
  });
});

describe('what the host says happened', () => {
  it('is heard when it happened to her, and not when it happened to somebody else', () => {
    const of = (h: Happened): SfxId | null => ofHappened(h, 'me');
    expect(of({ what: 'ate', who: 'me', from: 'f:1', amount: 1 })).toBe('eat');
    expect(of({ what: 'drank', who: 'me', from: 'd:1', amount: 1 })).toBe('drink');
    // Out of her own reserve: that is heard from the reserve.
    expect(of({ what: 'ate', who: 'me', from: 'me', amount: 1 })).toBeNull();
    expect(of({ what: 'struck', who: 'me', by: 'i:1', attack: 'bite' as never, points: 3, bite: 1 })).toBe('hurt');
    expect(of({ what: 'died', who: 'me', at: 'A1' })).toBe('die');
    expect([of({ what: 'woke', who: 'me', at: 'A1' }), of({ what: 'hatched', who: 'me', at: 'A1' })]).toEqual(['back', 'back']);
    expect([of({ what: 'grew', who: 'me', stage: 'juvenile' }), of({ what: 'levelled', who: 'me', level: 2 }), of({ what: 'finished', who: 'me', quest: 'q', xp: 5 })]).toEqual(['grow', 'level', 'quest']);
    expect(of({ what: 'died', who: 'other', at: 'A1' })).toBeNull();
    expect(of({ what: 'practised', who: 'me' })).toBeNull();
  });
});

describe('a thing that comes to lie', () => {
  const fall = { what: 'seed', grams: 0.1, speed: 0, at: { wx: 5, wz: 7 }, height: 2 };

  it('only touches when it is set down, and thuds when it fell: louder the faster, lower the heavier, and where it lies', () => {
    expect(landsAs(fall).id).toBe('put');
    const slow = landsAs({ ...fall, speed: 6 }), fast = landsAs({ ...fall, speed: 60 }), heavy = landsAs({ ...fall, speed: 60, grams: 2 }), light = landsAs({ ...fall, speed: 60, grams: 0.02 });
    expect([slow.id, fast.id]).toEqual(['lands', 'lands']);
    expect(fast.gain).toBeGreaterThan(slow.gain * 1.5);
    expect(heavy.rate).toBeLessThan(fast.rate);
    expect(light.rate).toBeGreaterThan(fast.rate);
    expect(fast.at).toEqual({ x: 5, y: 2, z: 7 });
  });

  it('is one call that anybody can make, and comes to nothing while no world listens', () => {
    const got: string[] = [];
    expect(() => {
      sounds('lesson');
      landed(fall);
    }).not.toThrow();
    listenTo({ sounds: (id) => got.push(id), landed: (f) => got.push(f.what) });
    sounds('lesson');
    landed(fall);
    listenTo(null);
    sounds('quest');
    expect(got).toEqual(['lesson', 'seed']);
  });
});

describe('everybody else', () => {
  const spot = { x: 3, y: 0, z: 0 }, me = { x: 0, y: 0, z: 0 };
  const over = (crowd: Crowd, seconds: number, movers: (t: number) => readonly Mover[]): Cue[] => {
    const cues: Cue[] = [];
    for (let t = 0; t < seconds; t += 0.1) crowd.step(movers(t), me, 'soil', 0.1, cues);
    return cues;
  };

  it('is heard where it is: a nestmate’s steps, a worm’s slide, a beetle’s heavier steps, a spider’s quick taps', () => {
    const cues = over(new Crowd(), 4, () => [
      { id: 'a', sort: 'ant', at: spot, speed: 4, length: 0.45 }, { id: 'w', sort: 'earthworm', at: spot, speed: 0.5, length: 8 },
      { id: 'b', sort: 'stag-beetle', at: spot, speed: 3, length: 3 }, { id: 's', sort: 'jumping-spider', at: spot, speed: 5, length: 1 },
    ]);
    expect(new Set(ids(cues))).toEqual(new Set(['stepSoil', 'wormSlide', 'beetleStep', 'spiderTap']));
    for (const cue of cues) expect(cue.at).toEqual(spot);
    const count = (id: string): number => cues.filter((c) => c.id === id).length;
    expect(count('wormSlide')).toBeGreaterThanOrEqual(4);
    expect(count('wormSlide')).toBeLessThanOrEqual(8);
    expect(count('spiderTap')).toBeGreaterThan(count('beetleStep'));
  });

  it('makes nothing while it stands, and an aphid nothing at all', () => {
    expect(over(new Crowd(), 4, () => [{ id: 'a', sort: 'ant', at: spot, speed: 0, length: 0.45 }, { id: 'w', sort: 'earthworm', at: spot, speed: 0, length: 8 }, { id: 'p', sort: 'aphid', at: spot, speed: 1, length: 0.2 }])).toEqual([]);
  });

  it('thumps when a spider comes at her all at once, once', () => {
    const cues = over(new Crowd(), 2, (t) => [{ id: 's', sort: 'wolf-spider', at: spot, speed: 0, length: 2, act: t < 1 ? 'watches' : 'lunges' }]);
    expect(ids(cues)).toEqual(['spiderRush']);
  });

  it('hums for as long as a fly or a winged ant near her is on its wings, the nearest of them', () => {
    const crowd = new Crowd(), cues = over(crowd, 1, () => [
      { id: 'f1', sort: 'housefly', at: { x: 30, y: 4, z: 0 }, speed: 20, length: 0.7 }, { id: 'f2', sort: 'housefly', at: { x: 9, y: 4, z: 0 }, speed: 20, length: 0.7 },
      { id: 'f3', sort: 'housefly', at: { x: 1, y: 0, z: 0 }, speed: 0, length: 0.7 }, { id: 'q', sort: 'ant', at: spot, speed: 20, length: 0.8, air: true },
    ]);
    expect(cues).toEqual([]);
    expect(crowd.fly?.at.x).toBe(9);
    expect(crowd.flyer?.at).toEqual(spot);
    over(crowd, 0.2, () => []);
    expect([crowd.fly, crowd.flyer]).toEqual([null, null]);
  });

  it('has the way in for what another’s jaws take up and put down', () => {
    const cues = over(new Crowd(), 1.5, (t) => [{ id: 'a', sort: 'ant', at: spot, speed: 0, length: 0.45, holds: t > 0.45 && t < 1 }]);
    expect(ids(cues)).toEqual(['take', 'put']);
  });
});

describe('what reaches her ear', () => {
  const ear: Ear = { at: { x: 100, y: 5, z: 100 }, right: { x: 1, z: 0 } };
  const at = (x: number, z = 0): Cue => ({ id: 'beetleStep', gain: 1, rate: 1, at: { x: 100 + x, y: 5, z: 100 + z } });

  it('is softer with distance, and gone where the sound no longer carries', () => {
    const reach = SFX.beetleStep.reach;
    let was = 1.01;
    for (let far = 0; far <= reach; far += 1) {
      const now = fades(far, reach);
      expect(now).toBeLessThan(was);
      was = now;
    }
    expect(fades(0, reach)).toBe(1);
    expect(fades(reach, reach)).toBe(0);
    expect(fades(reach * table.hears.near, reach)).toBeGreaterThan(0.4);
    expect(hear(at(reach + 1), ear)).toBeNull();
    expect(hear(at(reach * 0.2), ear)?.gain).toBeGreaterThan((hear(at(reach * 0.6), ear)?.gain ?? 1) * 2);
  });

  it('is on the side of her it is on, by the camera, and her own on neither', () => {
    expect(hear(at(6), ear)?.pan).toBeGreaterThan(0.5);
    expect(hear(at(-6), ear)?.pan).toBeLessThan(-0.5);
    expect(Math.abs(hear(at(0, 6), ear)?.pan ?? 1)).toBeLessThan(0.01);
    // The camera turned round: what was right is left.
    expect(hear(at(6), { ...ear, right: { x: -1, z: 0 } })?.pan).toBeLessThan(-0.5);
    // Right beside her it is nearly in the middle.
    expect(Math.abs(hear(at(0.2), ear)?.pan ?? 1)).toBeLessThan(0.15);
    expect(hear({ id: 'hurt', gain: 1, rate: 1 }, ear)).toEqual({ id: 'hurt', gain: 1, rate: 1, pan: 0, far: 0 });
  });

  it('is the nearest first when there are more than there are voices for', () => {
    const all: Heard[] = Array.from({ length: 30 }, (_, i) => ({ id: 'stepSoil', gain: 1, rate: 1, pan: 0, far: (i * 7) % 30 }));
    const kept = choose(all, VOICES);
    expect(kept.length).toBe(VOICES);
    expect(Math.max(...kept.map((h) => h.far))).toBe(VOICES - 1);
    expect(choose(all.slice(0, 5), VOICES)).toHaveLength(5);
  });

  it('gets a free voice, or the one that plays what is farthest off, and never one that goes round and round', () => {
    const free = { free: true, loop: false, far: 0 }, busy = (far: number, loop = false) => ({ free: false, loop, far });
    expect(placeFor([busy(3), free, busy(9)], 5)).toBe(1);
    expect(placeFor([busy(3), busy(9), busy(6)], 5)).toBe(1);
    expect(placeFor([busy(3), busy(4)], 5)).toBe(-1);
    expect(placeFor([busy(30, true), busy(4)], 5)).toBe(-1);
    expect(placeFor([busy(30, true), busy(8)], 5)).toBe(1);
  });
});

describe('a nest', () => {
  const inside = (toMouth: number | null, more: Partial<Parameters<typeof nestAt>[0]> = {}) => nestAt({ toMouth, sees: true, queen: false, rain: 0, ...more });

  it('is nothing under the sky', () => {
    expect(inside(null)).toEqual({ inside: 0, dull: table.nest.open, tone: 0, deep: 1, echo: 0, stir: 0, drips: 0 });
  });

  it('lets the outside in through its mouth, dull at once and fainter with every step, and gone sooner round a turn', () => {
    let was = inside(0);
    expect([was.inside, was.tone, was.echo]).toEqual([0, 0, 0]);
    for (let far = 1; far <= 60; far += 1) {
      const now = inside(far);
      expect(now.inside).toBeGreaterThanOrEqual(was.inside);
      expect(now.dull).toBeLessThanOrEqual(was.dull);
      was = now;
    }
    expect(inside(8).dull).toBeLessThan(1500);
    expect(inside(8).inside).toBeLessThan(0.2);
    expect(inside(60).inside).toBe(1);
    expect(inside(15, { sees: false }).inside).toBeGreaterThan(inside(15).inside * 2);
    expect(inside(table.nest.outsideUnseen, { sees: false }).inside).toBe(1);
  });

  it('has a tone and an echo of its own, deeper and stiller in the queen’s chamber', () => {
    const tunnel = inside(40), chamber = inside(40, { queen: true });
    expect([tunnel.tone, tunnel.deep, tunnel.stir]).toEqual([1, 1, 1]);
    expect(tunnel.echo).toBe(table.nest.echo);
    expect(chamber.deep).toBeLessThan(1);
    expect(chamber.tone).toBeLessThan(tunnel.tone);
    expect(chamber.stir).toBeLessThan(tunnel.stir * 0.5);
    // A nest without a mouth is underground all through.
    expect(inside(Infinity)).toEqual({ ...tunnel, inside: 1, dull: table.nest.dullTo });
  });

  it('never drips, unless it rains outside, and then only near the mouth', () => {
    for (const far of [0, 5, 20, 60]) expect(inside(far).drips).toBe(0);
    expect(inside(5, { rain: 2 }).drips).toBeGreaterThan(0.3);
    expect(inside(5, { rain: 8 }).drips).toBe(1);
    expect(inside(table.nest.dripNear + 1, { rain: 8 }).drips).toBe(0);
  });

  it('knows the queen’s chamber by its plan', () => {
    const room = { at: { x: 10, y: -20, z: 4 }, wide: 5, high: 2 };
    expect([isInRoom(room, 12, -20.5, 5), isInRoom(room, 17, -20, 4), isInRoom(room, 10, -10, 4)]).toEqual([true, false, false]);
  });

  /** Ten minutes of it, four times a second. */
  const tenMinutes = (mix: ReturnType<typeof nestAt>): { readonly counts: Record<string, number>; readonly cues: Cue[]; readonly times: number[] } => {
    const life = new NestLife(), cues: Cue[] = [], times: number[] = [], counts: Record<string, number> = {};
    for (let t = 0; t < 600; t += 0.25) {
      const before = cues.length;
      life.step(mix, { x: 0, y: 0, z: 0 }, 0.25, cues);
      for (const cue of cues.slice(before)) {
        counts[cue.id] = (counts[cue.id] ?? 0) + 1;
        if (cue.id === 'nestDrip') times.push(t);
      }
    }
    return { counts, cues, times };
  };

  it('stirs by itself now and then: a crumb falls, nestmates scuffle somewhere, each a little way off to some side', () => {
    const { counts, cues } = tenMinutes(inside(40));
    expect(Object.keys(counts).sort()).toEqual(['nestCrumb', 'nestScuffle']);
    expect(counts.nestCrumb).toBeGreaterThan(15);
    expect(counts.nestCrumb).toBeLessThan(70);
    expect(counts.nestScuffle).toBeGreaterThan(25);
    expect(counts.nestScuffle).toBeLessThan(100);
    const [near, far] = table.nest.around;
    for (const cue of cues) {
      const off = Math.hypot(cue.at?.x ?? 0, cue.at?.z ?? 0);
      expect(off).toBeGreaterThanOrEqual(near - 1e-9);
      expect(off).toBeLessThanOrEqual(far);
      expect(SFX[cue.id].reach).toBeGreaterThanOrEqual(far);
    }
    expect(tenMinutes(inside(40, { queen: true })).counts.nestCrumb).toBeLessThan(counts.nestCrumb * 0.6);
    expect(tenMinutes(inside(null)).cues).toEqual([]);
  });

  it('and drips only while it rains, a few drops and at no beat', () => {
    expect(tenMinutes(inside(5)).times).toEqual([]);
    expect(tenMinutes(inside(40, { rain: 9 })).times).toEqual([]);
    const { times } = tenMinutes(inside(5, { rain: 9 })), gaps = times.slice(1).map((t, i) => t - times[i]);
    expect(times.length).toBeGreaterThan(80);
    expect(times.length).toBeLessThan(500);
    expect(Math.max(...gaps)).toBeGreaterThan(Math.min(...gaps) * 2.5);
    expect(tenMinutes(inside(5, { rain: 0.5 })).times.length).toBeLessThan(times.length * 0.6);
  });
});

describe('the table of sounds', () => {
  it('has for each a name, a heading, takes, and numbers that can be', () => {
    expect(SFX_IDS.length).toBeLessThanOrEqual(45);
    expect(new Set(SFX_IDS.map((id) => SFX[id].name)).size).toBe(SFX_IDS.length);
    for (const id of SFX_IDS) {
      const { name, group, takes, loud, reach, tune, sway, loop } = SFX[id];
      expect(name.length, id).toBeGreaterThan(2);
      expect(group.length, id).toBeGreaterThan(2);
      expect(Number.isInteger(takes) && takes >= 1 && takes <= 12, id).toBe(true);
      expect(loud, id).toBeLessThanOrEqual(-20);
      expect(loud, id).toBeGreaterThanOrEqual(-45);
      expect(reach, id).toBeGreaterThanOrEqual(0);
      expect(tune, id).toBeLessThanOrEqual(0.1);
      expect(sway, id).toBeLessThanOrEqual(3);
      if (loop !== undefined) expect(loop, id).toBeGreaterThan(0.3);
      // What is heard often has several takes, so that nothing rattles like a machine.
      if (group === 'Her steps') expect(takes, id).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps steps far below a bite, a bite below a blow, and nothing much over the beds', () => {
    const steps = Math.max(...SFX_IDS.filter((id) => SFX[id].group === 'Her steps').map((id) => SFX[id].loud));
    expect(steps).toBeLessThanOrEqual(Math.min(SFX.biteMiss.loud, SFX.biteSoft.loud, SFX.biteShell.loud) - 5);
    expect(Math.max(SFX.biteSoft.loud, SFX.biteShell.loud)).toBeLessThanOrEqual(SFX.hurt.loud - 3);
    expect(Math.max(...SFX_IDS.map((id) => SFX[id].loud))).toBeLessThanOrEqual(-28.5 + 9);
    expect(SFX.nestTone.loud).toBeLessThan(-30);
  });

  it('names its files in small letters with dashes, and what there is of them is small', () => {
    expect([fileOf('stepSoil'), fileOf('nestTone'), fileOf('fly')]).toEqual(['step-soil', 'nest-tone', 'fly']);
    expect(filesOf('biteMiss')[0]).toBe('audio/sfx/bite-miss-1.mp3');
    const folder = join(__dirname, '../../public/audio/sfx'), wanted = new Set(SFX_IDS.flatMap((id) => filesOf(id).map((f) => f.slice('audio/sfx/'.length))));
    const there = existsSync(folder) ? readdirSync(folder) : [];
    // Nothing lies there that the game doesn't ask for, and all of it together is under a megabyte and a half.
    for (const file of there) expect(wanted.has(file), file).toBe(true);
    expect(there.reduce((sum, file) => sum + statSync(join(folder, file)).size, 0)).toBeLessThan(1_500_000);
    // And every take the table speaks of is there, and is a sound.
    for (const file of wanted) {
      expect(there.includes(file), file).toBe(true);
      expect(statSync(join(folder, file)).size, file).toBeGreaterThan(600);
    }
    // What ElevenLabs made is kept beside the game, never in it.
    expect(existsSync(join(__dirname, '../../public/sounds'))).toBe(false);
  });
});

describe('the echo of packed soil', () => {
  it('is short, begins a moment after the click, adds nothing to how loud it is, and is dull', () => {
    const { rate, left, right } = echoOf(), energy = (x: Float32Array, from = 0, to = x.length): number => x.subarray(from, to).reduce((s, v) => s + v * v, 0);
    expect(left.length / rate).toBeLessThan(0.2);
    expect(right).toBeDefined();
    expect(energy(left)).toBeCloseTo(1, 2);
    expect(energy(left, 0, Math.round(rate * 0.0012))).toBeLessThan(1e-4);
    // All but a thousandth of it is over in a tenth of a second.
    expect(energy(left, Math.round(rate * 0.1))).toBeLessThan(1e-3);
    expect(Math.abs(left[left.length - 1])).toBeLessThan(1e-4);
    expect(left).not.toEqual(right);
    expect(echoOf().left).toEqual(left);
  });
});

// ---- The player --------------------------------------------------------------------------

/** A phone's sound, as far as the player uses it. */
class Param {
  value = 0;
  readonly targets: number[] = [];
  setTargetAtTime(v: number): void {
    this.targets.push(v);
    this.value = v;
  }
  setValueAtTime(v: number): void {
    this.value = v;
  }
  cancelScheduledValues(): void {}
}
class Node {
  readonly to: Node[] = [];
  connect(next: Node): Node {
    this.to.push(next);
    return next;
  }
  disconnect(): void {
    this.to.length = 0;
  }
}
class FakeBuffer {
  readonly sides: Float32Array[];
  constructor(sides: number, readonly length: number, readonly sampleRate: number) {
    this.sides = Array.from({ length: sides }, () => new Float32Array(length));
  }
  get numberOfChannels(): number {
    return this.sides.length;
  }
  get duration(): number {
    return this.length / this.sampleRate;
  }
  getChannelData(i: number): Float32Array {
    return this.sides[i];
  }
}
class Source extends Node {
  buffer: FakeBuffer | null = null;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  readonly playbackRate = new Param();
  onended: (() => void) | null = null;
  started = -1;
  stopped = -1;
  constructor(private readonly context: FakeContext) {
    super();
  }
  start(): void {
    this.started = this.context.currentTime;
  }
  stop(at = this.context.currentTime): void {
    this.stopped = at;
  }
}
class FakeContext {
  currentTime = 0;
  state = 'running';
  readonly sampleRate = 48000;
  readonly destination = new Node();
  readonly sources: Source[] = [];
  readonly gains: (Node & { gain: Param })[] = [];
  readonly sides: (Node & { pan: Param })[] = [];
  /** What a file decodes to, by its first byte: so many seconds, with a tenth of a second of silence before the sound. */
  decodes = 0;
  createGain(): Node & { gain: Param } {
    const g = Object.assign(new Node(), { gain: new Param() });
    this.gains.push(g);
    return g;
  }
  createStereoPanner(): Node & { pan: Param } {
    const s = Object.assign(new Node(), { pan: new Param() });
    this.sides.push(s);
    return s;
  }
  createConvolver(): Node & { normalize: boolean; buffer: FakeBuffer | null } {
    return Object.assign(new Node(), { normalize: true, buffer: null });
  }
  createBuffer(sides: number, length: number, rate: number): FakeBuffer {
    return new FakeBuffer(sides, length, rate);
  }
  createBufferSource(): Source {
    const s = new Source(this);
    this.sources.push(s);
    return s;
  }
  decodeAudioData(bytes: ArrayBuffer, yes: (b: FakeBuffer) => void, no: (e: Error) => void): void {
    const seconds = new Uint8Array(bytes)[0];
    if (seconds === 0) return no(new Error('not a sound'));
    this.decodes += 1;
    const b = new FakeBuffer(1, seconds * 4800, 48000);
    b.sides[0].fill(0.5, 4800);
    yes(b);
  }
  /** Sources that have begun and aren't over. */
  get sounding(): number {
    return this.sources.filter((s) => s.started >= 0 && (s.stopped < 0 || s.stopped > this.currentTime) && (s.loop || s.started + (s.buffer?.duration ?? 0) / (s.playbackRate.value || 1) > this.currentTime)).length;
  }
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 400; i += 1) await Promise.resolve();
};
const own = (id: SfxId, far = 0): Heard => ({ id, gain: 1, rate: 1, pan: 0, far });
/** Every file there could be, by how long it is in tenths of a second: the nest's tone and the two that hum are long, dying takes a while, the rest are short. */
const files = async (path: string): Promise<ArrayBuffer | null> => new Uint8Array([path.includes('nest-tone') ? 160 : /\/(wings|fly)-\d/.test(path) ? 50 : path.includes('/die-') ? 9 : 3]).buffer;
/** A player on a phone that has been touched, with all its files there. */
const player = async (volume = 1, read: (path: string) => Promise<ArrayBuffer | null> = files) => {
  const context = new FakeContext(), from = { context: context as unknown as AudioContext | null }, fx = new Fx(volume, { from, read });
  fx.prepare();
  await settle();
  return { context, from, fx };
};

describe('the player', () => {
  it('makes no sound before the first touch, nor while the phone has stopped it, and fetches nothing until then', async () => {
    let asked = 0;
    const from = { context: null as AudioContext | null }, fx = new Fx(1, { from, read: (path) => ((asked += 1), files(path)) });
    fx.play([own('hurt')]);
    fx.loop('wings', 'wings', 1);
    await settle();
    expect([asked, fx.count, fx.played.size]).toEqual([0, 0, 0]);
    const context = new FakeContext();
    context.state = 'suspended';
    from.context = context as unknown as AudioContext;
    fx.play([own('hurt')]);
    await settle();
    fx.play([own('hurt')]);
    expect(context.sources).toHaveLength(0);
    context.state = 'running';
    fx.play([own('hurt')]);
    expect(context.sources).toHaveLength(1);
    await settle();
    expect(asked).toBeGreaterThan(SFX_IDS.length);
  });

  it('is quiet when she wants none, and stops what goes on when she turns it down', async () => {
    const { context, fx } = await player(0);
    fx.play([own('hurt')]);
    fx.loop('wings', 'wings', 1);
    expect(context.sources).toHaveLength(0);
    // Turned up, the sounds are fetched, and then they are there.
    fx.setVolume(0.7);
    fx.prepare();
    await settle();
    fx.loop('wings', 'wings', 1);
    fx.play([own('hurt')]);
    expect(context.sounding).toBe(2);
    fx.setVolume(0);
    context.currentTime += 1;
    expect([context.sounding, fx.count]).toEqual([0, 0]);
  });

  it('never has more than a dozen voices at once, and gives them to the nearest', async () => {
    const { context, fx } = await player();
    fx.play(Array.from({ length: 40 }, (_, i) => own('die', 40 - i)));
    expect(context.sounding).toBe(VOICES);
    expect(fx.count).toBe(VOICES);
    expect(fx.most).toBe(VOICES);
    expect(fx.played.get('die')).toBe(VOICES);
    // Something farther off than all that is playing isn't heard. Something nearer takes the place of the farthest.
    fx.play([own('hurt', 50)]);
    expect(fx.played.get('hurt')).toBeUndefined();
    fx.play([own('hurt', 0)]);
    expect(fx.played.get('hurt')).toBe(1);
    expect(context.sounding).toBe(VOICES);
    context.currentTime += 3;
    expect(fx.count).toBe(0);
    fx.play([own('hurt')]);
    expect(fx.count).toBe(1);
  });

  it('plays each as loud, as high and on the side it was heard, a little different every time, and never the same take twice running', async () => {
    const { context, fx } = await player(0.5);
    for (let i = 0; i < 30; i += 1) {
      fx.play([{ id: 'stepSoil', gain: 0.5, rate: 1.1, pan: -0.4, far: 2 }]);
      context.currentTime += 0.2;
    }
    const rates = context.sources.map((s) => s.playbackRate.value), takes = context.sources.map((s) => s.buffer);
    for (const rate of rates) expect(Math.abs(rate / 1.1 - 1)).toBeLessThanOrEqual(SFX.stepSoil.tune + 1e-9);
    expect(new Set(rates).size).toBeGreaterThan(20);
    for (let i = 1; i < takes.length; i += 1) expect(takes[i]).not.toBe(takes[i - 1]);
    expect(new Set(takes).size).toBe(SFX.stepSoil.takes);
    const voice = context.gains.find((g) => g.gain.value > 0.3 && g.gain.value < 0.8 && g !== context.gains[0]);
    expect(voice).toBeDefined();
    expect(context.sides.some((s) => s.pan.value === -0.4)).toBe(true);
    // Hers is the one volume everything goes through.
    expect(context.gains[0].gain.value).toBe(0.5);
  });

  it('keeps what goes round and round on one voice, follows it, and lets it die away', async () => {
    const { context, fx } = await player();
    for (let i = 0; i < 10; i += 1) fx.loop('wings', 'wings', 0.5 + i * 0.05, 1 + i * 0.01, 0.2, 3);
    fx.loop('fly', 'fly', 0.4);
    expect(context.sources.filter((s) => s.loop)).toHaveLength(2);
    expect(context.sources[0].playbackRate.value).toBeCloseTo(1.09);
    // A loop is never taken away for something nearer.
    fx.play(Array.from({ length: 40 }, () => own('die', 0)));
    expect(context.sounding).toBe(VOICES);
    expect(context.sources.slice(0, 2).every((s) => s.stopped < 0)).toBe(true);
    fx.loop('wings', 'wings', 0);
    context.currentTime += 3;
    expect(context.sources[0].stopped).toBeGreaterThan(0);
    expect(fx.count).toBe(1);
  });

  it('sends a share of everything through the nest’s echo, and only there', async () => {
    const { context, fx } = await player();
    const wet = context.gains[1];
    expect(wet.gain.value).toBe(0);
    fx.echo(0.4);
    expect(wet.gain.value).toBe(0.4);
    expect(wet.to).toHaveLength(1);
    fx.echo(0);
    expect(wet.gain.value).toBe(0);
  });
});

describe('the player and its files', () => {
  it('plays nothing for a sound that has no file, and nothing goes wrong', async () => {
    const { context, fx } = await player(1, async () => null);
    expect(fx.has('hurt')).toBe(false);
    expect(() => {
      fx.play([own('hurt')]);
      fx.loop('nest', 'nestTone', 1);
    }).not.toThrow();
    expect([context.sources.length, fx.count]).toEqual([0, 0]);
    expect(fx.there).toEqual({ asked: SFX_IDS.length, found: 0 });
    // Nor for a file that turns out to be no sound, or that can't be fetched at all.
    const broken = await player(1, async (path) => {
      if (path.includes('bite')) throw new Error('offline');
      return new Uint8Array([0]).buffer;
    });
    expect(broken.fx.there.found).toBe(0);
  });

  it('asks for each take by its name, and cuts off the silence an MP3 begins with', async () => {
    const asked: string[] = [];
    const { context, fx } = await player(1, async (path) => {
      asked.push(path);
      return path.startsWith('audio/sfx/hurt-') ? new Uint8Array([3]).buffer : null;
    });
    expect(asked).toContain('audio/sfx/step-soil-1.mp3');
    expect(asked.filter((p) => p.includes('/hurt-'))).toHaveLength(SFX.hurt.takes);
    expect(fx.there.found).toBe(1);
    fx.play([own('hurt'), own('die')]);
    expect(context.sources).toHaveLength(1);
    const { buffer } = context.sources[0];
    expect(buffer?.duration).toBeGreaterThan(0.19);
    expect(buffer?.duration).toBeLessThan(0.21);
    expect(buffer?.getChannelData(0)[20]).toBe(0.5);
  });

  it('plays a loop from its file between the two places it is the same at, and not one that is too short for that', async () => {
    const { loop } = SFX.wings as { loop: number };
    const long = await player(1, async (path) => (path.includes('/wings-') ? new Uint8Array([Math.ceil((loop + 1) * 10)]).buffer : null));
    long.fx.loop('wings', 'wings', 1);
    const [source] = long.context.sources;
    expect(source.loop).toBe(true);
    expect(source.loopEnd - source.loopStart).toBeCloseTo(loop);
    expect(source.loopStart).toBeGreaterThan(0.1);
    const short = await player(1, async (path) => (path.includes('/wings-') ? new Uint8Array([1]).buffer : null));
    expect(short.fx.has('wings')).toBe(false);
  });
});

// ---- Her ears in the world ---------------------------------------------------------------

describe('what she chose in Settings', () => {
  const frame = (more: Partial<HearFrame> = {}): HearFrame => ({
    body: { kind: 'worker', growth: 1, at: { wx: 0, wz: 0 }, height: 0, up: { x: 0, y: 1, z: 0 }, forward: { x: 0, y: 0, z: 1 }, mode: 'surface', speed: 5, velocity: { x: 0, y: 0, z: 0 }, stamina: 1, spent: false, travelled: 0, repose: 'up' } as HearFrame['body'],
    flying: false, climb: 0, length: 0.45, top: 8, still: false, eye: { matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } },
    ants: [{ id: 'm:1', name: 'Mate', color: '#000000', kind: 'worker', growth: 1, pose: { at: { wx: 2, wz: 0 }, height: 0, up: { x: 0, y: 1, z: 0 }, forward: { x: 0, y: 0, z: 1 }, mode: 'surface', speed: 5 } }] as unknown as HearFrame['ants'],
    lengthOf: () => 0.45, insects: () => [], beasts: () => [], caught: false, carrying: '', foe: null, dt: 1 / 60,
    footing: () => ({ inside: false, on: null, shore: 3000, height: 50, bare: 0, forest: 0 }), ...more,
  });
  /** Two seconds of her walking beside a nestmate who walks too. */
  const walk = async (wants: { volume: number; footsteps: boolean; others: boolean }, more: Partial<HearFrame> = {}) => {
    cockpit.abilities.step(0, { growth: 1, kind: 'worker', stamina: 1, unequipped: [] } as never);
    const { context, fx } = await player(wants.volume);
    const happenings = new Happenings(), hearing = new Hearing({ me: 'me', life: () => ({ crop: [] }), happenings, onObeyed: () => () => undefined, wants, fx });
    for (let i = 0; i < 120; i += 1) {
      hearing.frame(frame(more));
      context.currentTime += 1 / 60;
    }
    return { hearing, context, happenings };
  };

  it('is all heard to begin with: her own steps in the middle and a nestmate’s to her side', async () => {
    const { hearing, context } = await walk({ volume: 1, footsteps: true, others: true });
    expect(hearing.report.played.stepSoil).toBeGreaterThan(20);
    expect(context.sides.some((s) => s.pan.value > 0.3)).toBe(true);
    expect(hearing.report.most).toBeLessThanOrEqual(VOICES);
    hearing.dispose();
  });

  it('leaves her own steps out with Footsteps off, others out with Others nearby off, and everything with Effects at nothing', async () => {
    const both = await walk({ volume: 1, footsteps: true, others: true }), mine = await walk({ volume: 1, footsteps: true, others: false }), theirs = await walk({ volume: 1, footsteps: false, others: true });
    const n = (w: typeof both): number => w.hearing.report.played.stepSoil ?? 0;
    expect(n(mine)).toBeLessThan(n(both));
    expect(n(theirs)).toBeLessThan(n(both));
    expect(n(mine) + n(theirs)).toBe(n(both));
    expect(mine.context.sides.every((s) => s.pan.value === 0)).toBe(true);
    expect(theirs.context.sides.some((s) => s.pan.value > 0.3)).toBe(true);
    const none = await walk({ volume: 0, footsteps: true, others: true });
    expect(none.context.sources).toHaveLength(0);
    for (const w of [both, mine, theirs, none]) w.hearing.dispose();
  });

  it('hears what happened to her, a thing she takes up and puts down, a web that takes hold, and the one call anybody can make', async () => {
    const { hearing, happenings } = await walk({ volume: 1, footsteps: false, others: false });
    happenings.tell({ what: 'struck', who: 'me', by: 'i:1', attack: 'bite' as never, points: 2, bite: 1 });
    happenings.tell({ what: 'levelled', who: 'somebody else', level: 3 });
    sounds('lesson');
    landed({ what: 'pebble', grams: 1, speed: 40, at: { wx: 1, wz: 0 }, height: 0 });
    hearing.frame(frame({ carrying: 'seed', caught: true }));
    hearing.frame(frame({ carrying: '' }));
    const { played } = hearing.report;
    // Letting go makes no sound by itself: the thing does, when it touches the ground.
    expect([played.hurt, played.lesson, played.lands, played.take, played.put, played.webHold, played.level]).toEqual([1, 1, 1, 1, undefined, 1, undefined]);
    landed({ what: 'seed', grams: 0.004, speed: 1, at: { wx: 0, wz: 0 }, height: 0 });
    hearing.frame(frame({ carrying: '' }));
    expect([hearing.report.played.put, hearing.report.played.lands]).toEqual([1, 1]);
    hearing.dispose();
    // A world that is closed listens no more.
    expect(() => sounds('lesson')).not.toThrow();
  });
});
