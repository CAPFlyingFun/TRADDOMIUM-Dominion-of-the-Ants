// @vitest-environment jsdom
/** The wildlife test: whom it takes, how it goes, what it says, and that nothing of it is left. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { CreatureState } from '../../src/engine/creatures/state';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import type { Habitat, HabitatKind } from '../../src/engine/world/habitat';
import { setOrigin } from '../../src/engine/world/origin';
import { newBody } from '../../src/game/ants/body';
import { cockpit } from '../../src/game/controls/cockpit';
import { StressBench, type BenchRun } from '../../src/game/dev/StressBench';
import { WildlifeRun } from '../../src/game/dev/WildlifeRun';
import { asksFor, crowdOf, ROUND_HER, SORTS } from '../../src/game/dev/wildlifeCrowd';
import { wildlifeHead, wildlifeHeadline, wildlifeMeans, wildlifeProgress, wildlifeTable, type WildlifeConditions } from '../../src/game/dev/wildlifeReport';
import { LAST_LOOK, PACE, TIMES, WildlifeSteps, type FrameTook } from '../../src/game/dev/wildlifeSteps';
import { CombinedSurface } from '../../src/game/ground/surface';
import { Beasts, type BeastsOptions } from '../../src/game/hunters/Beasts';
import { Hunters } from '../../src/game/hunters/Hunters';
import { Insects } from '../../src/game/insects/Insects';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { AWAKE, KINDS, MORE } from '../../src/game/wildlife/kinds';

const LANDS: readonly HabitatKind[] = ['beach', 'grassland', 'shrubland', 'forest', 'wetland', 'rocky', 'ridge'];
const conditions: WildlifeConditions = {
  version: 'v3.0.84 · test', when: 'Dec 28, 2026, 9:15 PM', place: 'BJ22-b5', clock: '9:00 AM', ant: 'Worker, seen from behind', graphics: 'Medium', textures: 'High, 1024 pixels, 128 MB, depth maps on', detail: [['Ground shader', 'New']], screen: '932 × 430',
  sharpness: 'Auto, for this at its softest: 1.00x', land: 'grassland',
};
const took = (seconds: number, more: Partial<FrameTook> = {}): FrameTook => ({ seconds, code: 6, draw: 4, think: 0.4, move: 0.6, seen: 400_000, shade: 40_000, draws: 180, active: 30, inView: 2, ...more });
/** A phone that manages `fps(n)` with n animals. Returns the seconds it took. */
const play = (run: WildlifeSteps, fps: (n: number, t: number) => number): number => {
  let t = 0;
  while (!run.over && t < 600) {
    const n = run.animals, dt = 1 / fps(n, t);
    run.frame(took(dt, { draw: 4 + n * 0.02, code: 6 + n * 0.03, draws: 180 + n, active: n * 0.6, inView: n / 20 }));
    t += dt;
  }
  return t;
};
const done = (fps: (n: number, t: number) => number, asks = 61): WildlifeSteps => {
  const run = new WildlifeSteps(asks);
  play(run, fps);
  return run;
};

describe('whom it takes', () => {
  it('has all 64 kinds of the sheet, and as many to a hectare as that', () => {
    const all = (land: HabitatKind): number => SORTS.reduce((sum, s) => sum + s.perHectare[land], 0);
    expect(SORTS.reduce((sum, s) => sum + s.kinds, 0)).toBe(64);
    expect(LANDS.map(all)).toEqual([1115, 7765, 10395, 8535, 6100, 1687, 1075]);
    expect(all('sea')).toBe(0);
    expect((['grassland', 'shrubland', 'forest'] as const).map((land) => asksFor(land))).toEqual([61, 82, 67]);
    // Nobody is of two sorts, or of none.
    expect(SORTS.map((x) => x.kinds)).toEqual([22, 2, 11, 5, 14, 10]);
    // The sheet is the workbook's: a kind of our own beside it isn't in it.
    expect(KINDS.filter((k) => !k.isAlias)).toHaveLength(64 + MORE.length);
  });

  it('has each sort in its share, however few or many have come so far', () => {
    for (const land of LANDS) {
      const all = SORTS.reduce((sum, s) => sum + s.perHectare[land], 0), crowd = crowdOf(land, 5 * asksFor(land));
      expect(crowd).toHaveLength(5 * asksFor(land));
      for (let n = 1; n <= crowd.length; n += 1) for (const { body, perHectare } of SORTS) {
        expect(Math.abs(crowd.slice(0, n).filter((b) => b === body).length - (n * perHectare[land]) / all), `${body} of ${n}, ${land}`).toBeLessThanOrEqual(1);
      }
    }
    expect(crowdOf('sea', 10)).toEqual([]);
  });
});

describe('how it goes', () => {
  it('goes through all the numbers in under two minutes, and looks once more without any', () => {
    const run = new WildlifeSteps(61), t = play(run, () => 60);
    expect(run.done.map((s) => s.times)).toEqual([...TIMES]);
    expect(run.done.map((s) => s.animals)).toEqual([0, 15, 31, 61, 122, 183, 244, 305]);
    expect(run.again?.animals).toBe(0);
    expect(t).toBeCloseTo(TIMES.length * (PACE.settles + PACE.counts) + LAST_LOOK.settles + LAST_LOOK.counts, 0);
    expect(t).toBeLessThan(115);
    for (const s of run.done) expect(s.frames).toBeCloseTo(PACE.counts * 60, -1);
    expect(run.stopped).toBe(false);
  });

  it('brings no more than the place asks for once the phone is under 20, but always as many as that', () => {
    expect(done((n) => (n > 150 ? 15 : 40)).done.map((s) => s.times)).toEqual([0, 0.25, 0.5, 1, 2, 3]);
    expect(done((n) => (n > 5 ? 12 : 60)).done.map((s) => s.times)).toEqual([0, 0.25, 0.5, 1]);
    // There is no use in going on with so few.
    expect(done((n) => (n > 20 ? 3 : 10)).done.map((s) => s.times)).toEqual([0, 0.25, 0.5]);
  });

  it('leaves out the seconds in which they settle, and tells a hitch from a slow phone', () => {
    const run = new WildlifeSteps(61);
    let hung = -1;
    while (!run.over) {
      // Slow for as long as it settles, and then one frame that hangs in the first of the seconds that count.
      const hangs = run.counts && hung < run.done.length;
      if (hangs) hung = run.done.length;
      run.frame(took(!run.counts ? 1 / 12 : hangs ? 0.2 : 1 / 60, { think: run.counts ? 1 : 50 }));
    }
    for (const s of run.done) {
      expect(s.fps).toBeGreaterThan(55);
      expect(s.longest).toBeCloseTo(200, 0);
      expect(s.low).toBeCloseTo(60, 0);
      expect(s.think).toBeCloseTo(1, 6);
    }
  });

  it('says while it runs how far it is', () => {
    const run = new WildlifeSteps(61);
    expect(wildlifeProgress(run)).toBe('Without animals · settling · 1:52');
    for (let i = 0; i < 60 * 6.5; i += 1) run.frame(took(1 / 60));
    expect(wildlifeProgress(run)).toBe('Without animals · 60 FPS · 1:46');
    while (run.times < 0.5) run.frame(took(1 / 30));
    expect(wildlifeProgress(run, 1)).toMatch(/^31 animals within 5 m, 1 in view · settling · 1:2\d$/);
    while (run.times < 1) run.frame(took(1 / 30));
    expect(wildlifeProgress(run, 2)).toMatch(/^61 animals within 5 m, as in the sheet, 2 in view · settling · 1:1\d$/);
    while (!run.isLastLook) run.frame(took(1 / 30));
    expect(wildlifeProgress(run)).toMatch(/^Once more without animals · /);
  });
});

describe('what it says', () => {
  const at = (table: Readonly<Record<number, number>>) => (n: number): number => table[n] ?? 10;

  it('answers in a sentence or two', () => {
    const run = done(at({ 0: 60, 15: 60, 31: 55, 61: 48, 122: 31, 183: 19 }));
    expect(wildlifeHeadline(run)).toBe('Yes: all 61 animals, at 48 FPS');
    expect(wildlifeMeans(run)).toBe('This place asks for 61 animals within 5 m. With them your phone ran at 48 FPS, with none at 60. It held 122 at 31 FPS.');
  });

  it('says what it is when the answer is no, or neither', () => {
    const said = (table: Readonly<Record<number, number>>): readonly string[] => {
      const run = done(at(table));
      return [wildlifeHeadline(run), wildlifeMeans(run).replace('This place asks for 61 animals within 5 m. ', '')];
    };
    expect(said({ 0: 60, 15: 45, 31: 33, 61: 22, 122: 12 })).toEqual(['No: it held 31 of the 61 animals', 'With them your phone ran at 22 FPS, with none at 60. It held 31 at 33 FPS.']);
    expect(said({ 0: 40, 15: 25, 31: 20, 61: 14 })).toEqual(['No: 61 animals are too many here', 'With them your phone ran at 14 FPS, with none at 40. Even 15 were too many for 30.']);
    expect(said({ 0: 60, 15: 60, 31: 60, 61: 41, 122: 24, 183: 9 })).toEqual(['Yes: all 61 animals, at 41 FPS', 'With them your phone ran at 41 FPS, with none at 60. 122 were too many: 24 FPS.']);
    expect(said({ 0: 24, 15: 24, 31: 23, 61: 22, 122: 18 })).toEqual(['Too slow here even without animals', 'With them your phone ran at 22 FPS, with none at 24. It was under 30 before the first one came, and that isn’t the animals’ doing.']);
    expect(said({ 0: 60, 15: 60, 31: 60, 61: 60, 122: 60, 183: 58, 244: 55, 305: 52 })[1]).toBe('With them your phone ran at 60 FPS, with none at 60. It held 305, five times as many, at 52 FPS, and there may be room for more.');
    expect(said({ 0: 3 })).toEqual(['Too slow here even without animals', 'With none your phone ran at 3 FPS, and that is too slow to go on.']);
  });

  it('says when the phone itself got slower meanwhile', () => {
    expect(wildlifeMeans(done((_n, t) => (t < 40 ? 60 : 38)))).toContain('Without any at the end it ran at only 38: your phone had got slower by itself, so a cool one holds more.');
    expect(wildlifeMeans(done((_n, t) => (t < 40 ? 60 : 55)))).not.toContain('by itself');
  });

  it('says what there is to say when it was stopped', () => {
    const run = new WildlifeSteps(61);
    run.stop();
    expect([wildlifeHeadline(run), wildlifeMeans(run)]).toEqual(['Stopped too early to say', 'This place asks for 61 animals within 5 m. The test was stopped before anything was timed.']);
    const later = new WildlifeSteps(61);
    while (later.done.length < 2) later.frame(took(1 / 50));
    later.stop();
    expect(wildlifeMeans(later, 'The game was put away in the middle of it.')).toBe('This place asks for 61 animals within 5 m. The test was stopped before all of them were there. With 15 your phone ran at 50 FPS, with none at 50. The game was put away in the middle of it.');
    expect(wildlifeTable(later, conditions)).toContain('none     ¼\n');
  });

  it('says how many the game has awake, and how many there would be room for', () => {
    const says = (fps: (n: number) => number): string => /Room here +for (.*), by this test/.exec(wildlifeTable(done(fps), conditions))?.[1] ?? '';
    expect(says((n) => (n > 130 ? 24 : 45))).toBe('122');
    expect(says(() => 60)).toBe('305 or more');
    expect(says((n) => (n > 0 ? 20 : 60))).toBe('');
  });

  it('has a column for each number of them, and all that could change the numbers, no wider than a phone held sideways', () => {
    for (const land of LANDS) for (const run of [done(() => 60, asksFor(land)), new WildlifeSteps(asksFor(land)), done((n) => 60 / (1 + n / 90), asksFor(land))]) {
      const text = wildlifeHead(run, { ...conditions, land }) + wildlifeTable(run, { ...conditions, land });
      expect(text).not.toMatch(/undefined|NaN|null|Infinity/);
      expect(Math.max(...text.split('\n').map((l) => l.length))).toBeLessThanOrEqual(75);
      for (const words of Object.values(conditions).flat(2)) if (words !== 'grassland') expect(text).toContain(words);
      expect(text).toContain(`BJ22-b5, ${land}, 9:00 AM on the island`);
      expect(text).toContain(`the ${AWAKE} animals nearest to you are awake`);
    }
    const table = wildlifeTable(done(at({ 0: 60, 15: 60, 31: 55, 61: 48, 122: 31, 183: 19 })), conditions);
    expect(table).toContain('                      none     ¼     ½   all    2x    3x  none\n  Animals                0    15    31    61   122   183     0\n    active               0     9    19    37    73   110     0\n    in view              0     1     2     3     6     9     0\n  FPS                 60.0  60.0  55.0  48.0  31.0  19.0  60.0\n');
    expect(table).toContain('    they are drawn       -   0.3   0.6   1.2   2.4   3.7     -\n');
    expect(table).toContain('  25 ants     for 22 kinds: ants and termites\n  11 aphids   for 2 kinds: aphids\n   9 flies    for 11 kinds: flies, bees, wasps, butterflies, dragonflies\n   3 worms    for 5 kinds: worms, centipedes, millipedes\n   7 spiders  for 14 kinds: spiders, mantises, scorpions, crickets\n   6 beetles  for 10 kinds: beetles, ladybirds, roaches, snails\n');
  });

  it('says it when a phone was held at 30 from the start', () => {
    expect(wildlifeTable(done(() => 30), conditions)).toContain('Low Power Mode holds an iPhone');
    expect(wildlifeTable(done(() => 60), conditions)).not.toContain('Low Power Mode');
  });
});

// ---- With real animals on made-up ground ----------------------------------------------------------

const HERE = world(120_000, -80_000), GROUND = 500, NEST = { at: world(HERE.wx - 420, HERE.wz), radius: 30 };
const meadow = { kind: 'grassland', lake: 0, channel: false, slopeDegrees: 4 } as unknown as Habitat;
const groundAt = (at: WorldPoint): number => GROUND + Math.sin(at.wx * 0.7) * 0.2;
/** What it holds, for whoever looks in from outside. */
interface Inside { readonly insects: Insects; readonly beasts: Beasts; readonly there: number }

const here = (more: Partial<ConstructorParameters<typeof WildlifeRun>[0]> = {}): { run: WildlifeRun; inside: Inside; asked: ReturnType<typeof vi.fn> } => {
  setOrigin(HERE);
  const asked = vi.fn(), still = new CombinedSurface({ heightAt: groundAt }, { solidsNear: () => [] }), her = newBody('worker', HERE, groundAt(HERE));
  const run = new WildlifeRun({
    centre: HERE, her, settings: { now: DEFAULT_SETTINGS } as unknown as BeastsOptions['link']['settings'], asks: 61, conditions, nest: () => NEST,
    ground: { groundAt, habitatAt: () => meadow, waterAt: () => null }, took: () => ({ update: 3, draw: 2 }), picture: () => ({ seen: 400_000, shade: 40_000, draws: 180 }), shows: (at) => at.wx > HERE.wx,
    insects: (own) => new Insects({
      seed: 1, rung: 'medium', loadModel: async (_path, standIn) => Object.assign(standIn(), { userData: { isPlaceholder: true } }), groundAt, normalAt: () => ({ nx: 0, ny: 1, nz: 0 }), habitatAt: () => meadow, plantsOf: () => [],
      still, lying: new CombinedSurface({ heightAt: () => -1e9 }, { solidsNear: () => [] }), nest: () => NEST, dotsAt: () => 100, ...own,
    }),
    beasts: (own) => new Beasts({ ...own, link: { ...own.link, ask: asked }, ground: still, bodies: new Hunters({ still, groundAt, dotsAt: () => 100 }) }), ...more,
  });
  return { run, inside: run as unknown as Inside, asked };
};
const step = (run: WildlifeRun, fps: number, seconds: number): void => {
  for (let i = 0; i < seconds * fps && run.report === ''; i += 1) run.update(1 / fps, Math.min(0.05, 1 / fps), HERE, GROUND + 3);
};

describe('a whole test', () => {
  it('has as many of each round her as the sheet asks for, alive, who do nothing to her and nothing to the world', async () => {
    const { run, inside, asked } = here(), scene = new THREE.Scene();
    await run.ready();
    scene.add(run.group);
    run.begin();
    step(run, 21, PACE.settles + PACE.counts - 0.5);
    expect(run.group.visible).toBe(false);
    expect(inside.there).toBe(0);
    // All of them.
    step(run, 21, 3 * (PACE.settles + PACE.counts));
    expect(run.progress).toMatch(/^61 animals within 5 m, as in the sheet, \d+ in view · /);
    const { insects, beasts } = inside, many = (species: string): number => insects.about.filter((c) => c.species === species).length;
    expect([many('worker'), many('aphid'), many('housefly'), many('earthworm')]).toEqual([25, 11, 9, 3]);
    expect([beasts.about.filter((m) => m.species === 'jumping-spider').length, beasts.about.filter((m) => m.species === 'stag-beetle').length]).toEqual([7, 6]);
    const away = ({ at }: { readonly at: WorldPoint }, from: WorldPoint = HERE): number => Math.hypot(at.wx - from.wx, at.wz - from.wz);
    for (const one of [...insects.about, ...beasts.about]) {
      expect(away(one)).toBeLessThan(ROUND_HER * 1.3);
      expect(away(one, NEST.at)).toBeGreaterThan(NEST.radius * 0.9);
    }
    // They live: whoever is near enough to be seen has gone somewhere since.
    const was = new Map([...insects.about.filter((c) => c.tier !== 'far').map((c): [string, WorldPoint] => [c.id, c.at]), ...beasts.about.map((m): [string, WorldPoint] => [m.name, m.at])]);
    step(run, 21, 8);
    const now = [...insects.about.map((c: CreatureState): [string, WorldPoint] => [c.id, c.at]), ...beasts.about.map((m): [string, WorldPoint] => [m.name, m.at])];
    expect(now.filter(([id, at]) => was.has(id) && away({ at }, was.get(id) as WorldPoint) > 0.3).length).toBeGreaterThan(was.size * 0.4);
    // And nobody goes for her, or is in her way.
    expect(beasts.threats).toEqual([]);
    expect(beasts.hunter).toBe('');
    expect(asked).not.toHaveBeenCalled();
    step(run, 19, 200);
    expect(run.report).toContain('WILDLIFE TEST');
    expect(run.group.visible).toBe(false);
    expect(run.report.endsWith(run.shown)).toBe(true);
    expect(run.shown).not.toContain(run.headline);
    run.dispose();
    expect(scene.children).toEqual([]);
  }, 120_000);

  it('says so when there is nowhere for them to stand, and when it is stopped', async () => {
    const { run } = here({ ground: { groundAt, habitatAt: () => meadow, waterAt: () => 600 } });
    await run.ready();
    step(run, 21, 20);
    expect(run.means).toContain('no dry, level ground');
    run.dispose();
    const { run: other } = here();
    await other.ready();
    step(other, 21, 2);
    other.stop('The game was put away in the middle of it.');
    other.stop();
    expect(other.headline).toBe('Stopped too early to say');
    expect(other.report).toContain('The game was put away in the middle of it.');
    other.dispose();
  }, 60_000);
});

describe('the bench it runs on', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('holds her still, shows the answer over the table, hands over all of it, and puts everything back however it ends', async () => {
    const ui = document.createElement('div'), scene = new THREE.Scene(), over = vi.fn(), runs: { report: string; stopped: string | null; disposed: boolean }[] = [];
    document.body.append(ui);
    const setUp = (): BenchRun => {
      const run = { group: new THREE.Group(), ready: async () => undefined, begin: () => undefined, update: () => undefined, stop: (note = '') => { run.stopped = note; }, progress: '61 animals', canStop: true, report: '', headline: 'Yes', means: 'All of them.', shown: 'the table', stopped: null as string | null, disposed: false, dispose: () => { run.disposed = true; run.group.removeFromParent(); } };
      runs.push(run);
      return run;
    };
    const bench = new StressBench({ scene, ui, version: 'v3.0.84', name: 'Wildlife test', file: 'wildlife', waits: 'Bringing the animals in', setUp, onOver: over });
    const words = (): string | null | undefined => ui.querySelector('.stress-live span')?.textContent;
    const going = bench.start();
    expect([bench.on, cockpit.testing, words()]).toEqual([true, true, 'Bringing the animals in']);
    await going;
    bench.update(1 / 60, 1 / 60, HERE, 0);
    expect(words()).toBe('61 animals');
    expect(scene.children).toHaveLength(1);
    runs[0].report = 'the answer\nthe table';
    bench.update(1 / 60, 1 / 60, HERE, 0);
    expect([bench.on, runs[0].disposed, over.mock.calls.length, scene.children.length]).toEqual([false, true, 1, 0]);
    expect([ui.querySelector('h2')?.textContent, ui.querySelector('.stress-note')?.textContent, ui.querySelector('pre')?.textContent]).toEqual(['Yes', 'All of them.', 'the table']);
    // Until she says Done she is still held, and then not any more.
    expect(cockpit.testing).toBe(true);
    (ui.querySelector('.stress-done') as HTMLButtonElement).click();
    expect([cockpit.testing, ui.children.length, over.mock.calls.length]).toEqual([false, 0, 1]);
    // The world is left in the middle of one.
    await bench.start();
    bench.dispose();
    expect([runs[1].disposed, over.mock.calls.length, cockpit.testing]).toEqual([true, 2, false]);
  });
});
