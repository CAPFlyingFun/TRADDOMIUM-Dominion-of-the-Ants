import { describe, expect, it } from 'vitest';
import { THRESHOLDS } from '../../src/engine/lab/stressTest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import type { Habitat } from '../../src/engine/world/habitat';
import { CIRCLE, inCircle, inward, INSECTS, spotFor } from '../../src/game/dev/stressPlace';
import type { StressConditions } from '../../src/game/dev/stressReport';
import { StressRun, type StressGround } from '../../src/game/dev/StressRun';

const HERE = world(120_000, -80_000);
const conditions: StressConditions = {
  version: 'v3.0.9 · test', when: 'Dec 22, 2026, 9:15 PM', place: 'BJ22-b5', clock: '9:00 AM', ant: 'Worker, seen from behind', graphics: 'Medium', textures: 'High, 1024 pixels, 128 MB, depth maps on', detail: [['Texture distance', '50%: 2.5, 4, 5, 6, 10, 25 cm'], ['Ground shader', 'New']], screen: '932 × 430',
  sharpness: 'Auto for 30 FPS, 1.35x',
};
const meadow = { kind: 'grassland', lake: 0, channel: false, slopeDegrees: 4 } as unknown as Habitat;
const ground = (more: Partial<StressGround> = {}): StressGround => ({
  centre: HERE, groundAt: (at) => 500 + Math.sin(at.wx) * 0.2, normalAt: () => ({ nx: 0, ny: 1, nz: 0 }), habitatAt: () => meadow, waterAt: () => null, plantsOf: () => [],
  weather: () => ({ rainMmHr: 0, windX: 0, windZ: 0, night: false }), ...more,
});
const start = async (on = ground()): Promise<StressRun> => {
  const run = new StressRun({ ground: on, rung: 'medium', loadModel: async (_path, standIn) => Object.assign(standIn(), { userData: { isPlaceholder: true } }), conditions });
  await run.ready();
  run.begin();
  return run;
};
/** Play it on a phone that manages `fps(n)` with n insects. */
const play = (run: StressRun, fps: (n: number) => number, until: (s: number) => boolean = () => false): number => {
  let s = 0;
  while (run.report === '' && s < 700 && !until(s)) {
    const dt = 1 / fps(run.readout.creatures);
    run.update(dt, Math.min(dt, 0.05), HERE, 512);
    s += dt;
  }
  return s;
};

describe('where they stand', () => {
  it('is in the circle, spread over all of it, and the same every time', () => {
    const spots = Array.from({ length: 400 }, (_, i) => spotFor(HERE, i, () => true) as WorldPoint);
    expect(spots.every((at) => inCircle(HERE, at))).toBe(true);
    expect(spots.filter((at) => !inCircle(HERE, at, CIRCLE * 0.293)).length / 400).toBeCloseTo(0.5, 1);
    expect(spotFor(HERE, 17, () => true)).toEqual(spots[17]);
  });
  it('is never in the water, and nowhere when there is only water', () => {
    const dry = (at: WorldPoint): boolean => at.wx > HERE.wx;
    for (let i = 0; i < 200; i += 1) expect(dry(spotFor(HERE, i, dry) as WorldPoint)).toBe(true);
    expect(spotFor(HERE, 3, () => false)).toBeNull();
  });
  it('sends one at the rim back inside', () => {
    const rim = world(HERE.wx + CIRCLE + 4, HERE.wz);
    const to = inward(HERE, rim);
    expect(inCircle(HERE, to)).toBe(true);
    expect(to.wx).toBeLessThan(rim.wx);
  });
});

describe('a whole test', () => {
  it('adds all five sorts until the phone gives in, and reports what it held', async () => {
    const run = await start();
    play(run, (n) => 60 / (1 + n / 40));
    const { crossings, creatures, bySpecies, ending } = run.readout;
    expect(ending).toBe('broke');
    expect(crossings.map((c) => c.fps)).toEqual([...THRESHOLDS]);
    expect(Object.keys(bySpecies).sort()).toEqual([...INSECTS].sort());
    // 30 FPS is at forty insects on this phone; the average is five seconds behind.
    const thirty = crossings.find((c) => c.fps === 30)!;
    expect(thirty.creatures).toBeGreaterThanOrEqual(40);
    expect(thirty.creatures).toBeLessThan(65);
    expect(run.headline).toBe(`Held 30 FPS up to about ${thirty.creatures} insects`);
    expect(run.report).toContain(run.headline.toUpperCase());
    expect(run.report).toContain(`  Insects            ${creatures}\n`);
    for (const words of Object.values(conditions).flat(2)) expect(run.report).toContain(words);
    expect(run.report).toContain('  With no insects    60.0 FPS, 16.7 ms a frame\n');
    expect(run.report).not.toMatch(/undefined|NaN|null/);
    // A phone held sideways shows this much without scrolling.
    expect(Math.max(...run.report.split('\n').map((l) => l.length))).toBeLessThanOrEqual(75);
    run.dispose();
  }, 60_000);

  it('says what a picture took, seen and in shadows apart, before the first insect and at the most', async () => {
    const run: StressRun = new StressRun({ ground: ground(), rung: 'medium', loadModel: async (_path, standIn) => Object.assign(standIn(), { userData: { isPlaceholder: true } }), conditions, triangles: () => ({ seen: 450_000 + run.readout.creatures * 9_000, shade: 39_000 + run.readout.creatures * 100 }) });
    await run.ready();
    run.begin();
    play(run, (n) => 60 / (1 + n / 40));
    expect(run.report).toContain('  With no insects    450,000 seen, 39,000 in shadows\n');
    const [, seen] = /At the most +([\d,]+) seen, [\d,]+ in shadows/.exec(run.report)!;
    expect(Number(seen.replace(/,/g, ''))).toBeGreaterThan(450_000 + 40 * 9_000);
    expect(Math.max(...run.report.split('\n').map((l) => l.length))).toBeLessThanOrEqual(75);
    run.dispose();
  }, 60_000);

  it('keeps every one of them in the circle, on the ground or under it or over it', async () => {
    const run = await start();
    play(run, () => 60, (s) => s > 45);
    const all = (run as unknown as { sim: { creatures(): readonly { at: WorldPoint; species: string; height: number }[] } }).sim.creatures();
    expect(all.length).toBeGreaterThan(80);
    expect(all.length).toBe(run.readout.creatures);
    for (const c of all) expect(Math.hypot(c.at.wx - HERE.wx, c.at.wz - HERE.wz), c.species).toBeLessThan(CIRCLE * 1.3);
    for (const c of all) if (c.species === 'worker') expect(Math.abs(c.height - 500)).toBeLessThan(0.5);
    run.dispose();
  }, 60_000);

  it('can be stopped, says so, and still settles before it reports', async () => {
    const run = await start();
    play(run, () => 60, (s) => s > 20);
    run.stop('The game was put away in the middle of it.');
    run.stop();
    expect(run.report).toBe('');
    expect(play(run, () => 60)).toBeCloseTo(10, 0);
    expect(run.report).toContain('stopped by hand before it broke');
    expect(run.report).toContain('put away');
    expect(run.headline).toMatch(/^Still over 30 FPS with \d+ insects$/);
    run.dispose();
  }, 60_000);

  it('says when the phone was slow without any insects', async () => {
    const run = await start();
    play(run, () => 28, (s) => s > 12);
    run.stop();
    play(run, () => 28);
    expect(run.headline).toBe('Under 30 FPS before the first insect came');
    expect(run.report).toContain('Low Power Mode');
    expect(run.report).toContain('With no insects    28.0 FPS');
    run.dispose();
  }, 60_000);

  it('gives up at once where there is nothing to stand on', async () => {
    const run = await start(ground({ waterAt: () => 600 }));
    play(run, () => 60);
    expect(run.report).toContain('no dry, level ground');
    run.dispose();
  }, 60_000);
});
