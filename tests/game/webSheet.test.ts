/** The sheet of a funnel web as something to stand on (`webs/sheet.ts`): where it is, where its tube goes, and that the game's own legs walk on it, are slowed by it and shake it. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newBody, STILL } from '../../src/game/ants/body';
import { stepAnt } from '../../src/game/ants/motion';
import { CombinedSurface, newHit } from '../../src/game/ground/surface';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { antBody } from '../../src/game/webs/bodies';
import { knotAt, sortOf, threadsIn } from '../../src/game/webs/contract';
import { paceOn, RINGS, SHEET, sheetOf, SheetsNear, stepOn, type Sheet } from '../../src/game/webs/sheet';
import { Snare } from '../../src/game/webs/snare';
import { touchesOf } from './websTouch';
import { webOf, WORKER } from './webRig';
import { FLOORS } from './websSites';

const SEEDS = [1, 2, 3, 5, 8], sheet = (seed: number): Sheet => sheetOf(webOf('funnel', seed)) as Sheet;
/** Spots on it, seen from above: so far from its middle, of how wide it is, all round. */
const spots = (s: Sheet, share: number, many = 24): { x: number; z: number }[] => Array.from({ length: many }, (_, k) => ({ x: s.web.at.x + Math.cos((k / many) * 2 * Math.PI) * share * s.web.across / 2, z: s.web.at.z + Math.sin((k / many) * 2 * Math.PI) * share * s.web.across / 2 }));

describe('the sheet of a funnel web', () => {
  it('is there for a funnel web and for no other', () => {
    expect(sheetOf(webOf('funnel'))).not.toBeNull();
    expect(sheetOf(webOf('funnel'))).toBe(sheetOf(webOf('funnel')));
    for (const pattern of ['wheel', 'tangle', 'loose'] as const) expect(sheetOf(webOf(pattern)), pattern).toBeNull();
  });

  it.each(SEEDS)('lies under most of what is within its rim, with a hole where the tube begins, and nothing beyond: web %i', (seed) => {
    const s = sheet(seed);
    let on = 0, all = 0;
    for (const share of [0.15, 0.3, 0.45, 0.6, 0.75]) for (const { x, z } of spots(s, share)) {
      // Round the mouth it is open.
      if (Math.hypot(x - s.mouth.x, z - s.mouth.z) < 2.6 * s.wide[0]) continue;
      all += 1;
      const up = v3(), top = s.topAt(x, z, up);
      if (top === null) continue;
      on += 1;
      expect(Math.abs(top - s.web.at.y)).toBeLessThan(s.web.across * 0.25);
      expect(up.y).toBeGreaterThan(0.5);
    }
    expect(on / all).toBeGreaterThan(0.97);
    for (const { x, z } of spots(s, 1.25)) expect(s.topAt(x, z)).toBeNull();
    expect(s.topAt(s.mouth.x, s.mouth.z)).toBeNull();
  });

  it.each(SEEDS)('has a tube that goes down from its mouth, narrower all the way, to a back door: web %i', (seed) => {
    const s = sheet(seed), at = v3(), up = v3(), ahead = v3();
    expect(s.tube).toHaveLength(RINGS);
    expect(s.deep).toBeGreaterThan(4);
    expect(s.tube[RINGS - 1].y).toBeLessThan(s.mouth.y - 2);
    expect(s.wide[RINGS - 1]).toBeLessThan(s.wide[0]);
    // Out of the mouth is away from where the tube goes.
    expect(s.out.x * (s.tube[2].x - s.mouth.x) + s.out.z * (s.tube[2].z - s.mouth.z)).toBeLessThan(0);
    for (let far = 0; far <= s.deep; far += 0.5) {
      const r = s.inTube(far, at, up, ahead);
      expect(Math.hypot(ahead.x, ahead.y, ahead.z)).toBeCloseTo(1, 5);
      expect(Math.abs(ahead.x * up.x + ahead.y * up.y + ahead.z * up.z)).toBeLessThan(1e-6);
      // Her feet are on its wall, and that far down it is where she is.
      expect(Math.abs((s.downAt(at.x + up.x * r * 0.5, at.y + up.y * r * 0.5, at.z + up.z * r * 0.5) as number) - far)).toBeLessThan(1.4);
    }
    expect(s.downAt(s.web.at.x, s.web.at.y + 3, s.web.at.z)).toBeNull();
  });

  it.each(SEEDS)('whoever is dragged over it stays on her side of the silk, and let go at the mouth of the funnel she lies on the sheet before it, not down the tube nor on the ground: web %i', (seed) => {
    const s = sheet(seed), surface = new CombinedSurface({ heightAt: () => FLOORS.funnel }, { solidsNear: () => s.solids.solids }), foot = v3();
    s.inTube(0, foot, v3(), v3());
    // Under the lip, a little to this side and to that, where her jaws are when she backs into her tube.
    for (const aside of [-0.7, -0.3, 0, 0.3, 0.7]) for (const into of [0.1, 0.5, 1]) {
      const at = v3(foot.x - s.out.x * into + s.out.z * aside, foot.y - 0.25 - into * 0.6, foot.z - s.out.z * into - s.out.x * aside);
      s.keepsIn(at, 0.08);
      const body = newBody('worker', world(at.x, at.z), at.y);
      body.growth = 1;
      body.mode = 'air';
      for (let i = 0; i < 90; i += 1) stepAnt(body, STILL, surface, DEFAULT_SETTINGS, 1 / 60);
      expect(body.mode, `${aside} ${into}`).toBe('surface');
      expect(body.height, `${aside} ${into}`).toBeGreaterThan(FLOORS.funnel + 1);
      expect(s.isOn(body.at.wx, body.height, body.at.wz), `${aside} ${into}`).toBe(true);
    }
    // Above the sheet she is left where she is, and under it she is put on top.
    const [{ x, z }] = spots(s, 0.4).filter((p) => s.topAt(p.x, p.z) !== null), top = s.topAt(x, z) as number, over = v3(x, top + 1, z), under = v3(x, top - 0.2, z);
    s.keepsIn(over, 0.08);
    s.keepsIn(under, 0.08);
    expect([over.y, under.y]).toEqual([top + 1, top + 0.08]);
  });

  it('says who is on it: on its upper side or just over it, and not under it', () => {
    const s = sheet(1), [{ x, z }] = spots(s, 0.4).filter((p) => s.topAt(p.x, p.z) !== null), top = s.topAt(x, z) as number;
    expect(s.isOn(x, top, z)).toBe(true);
    expect(s.isOn(x, top + SHEET.on * 0.9, z)).toBe(true);
    expect(s.isOn(x, top + SHEET.on + 0.2, z)).toBe(false);
    expect(s.isOn(x, top - SHEET.under - 0.1, z)).toBe(false);
    expect(s.isOver(x, top + 5, z)).toBe(true);
    expect(s.isOver(x, top - 1, z)).toBe(false);
  });

  it('slows small feet more than big ones, and nobody to a stop', () => {
    const [hatchling, worker, soldier] = [{ kind: 'worker', growth: 0 }, { kind: 'worker', growth: 1 }, { kind: 'soldier', growth: 1 }].map((who) => paceOn(antBody(who as never, DEFAULT_SETTINGS)));
    expect(worker).toBeCloseTo(1 - SHEET.slows, 5);
    expect(hatchling).toBeLessThan(worker);
    expect(soldier).toBeGreaterThan(worker);
    expect(hatchling).toBeGreaterThanOrEqual(SHEET.pace[0]);
    expect(soldier).toBeLessThanOrEqual(SHEET.pace[1]);
  });

  it('is shaken by a step, the heavier she is and the harder she goes the more', () => {
    expect(stepOn(WORKER, 1)).toBeCloseTo(SHEET.steps, 1);
    expect(stepOn({ weighs: 0.27 }, 1)).toBeLessThan(stepOn(WORKER, 1) * 0.5);
    expect(stepOn({ weighs: 3.9 }, 1)).toBeGreaterThan(stepOn(WORKER, 1) * 1.4);
    expect(stepOn(WORKER, 0.3)).toBeCloseTo(stepOn(WORKER, 1) * 0.3, 5);
    expect(stepOn(WORKER, 0)).toBe(0);
  });
});

describe('on the sheet of a funnel web', () => {
  const s = sheet(1), near = new SheetsNear();
  near.sees([{ web: s.web }]);
  const surface = new CombinedSurface({ heightAt: () => FLOORS.funnel }, { solidsNear: (at, height, reach) => { const out: never[] = []; near.touching(at.wx - reach - 1, height - reach - 1, at.wz - reach - 1, at.wx + reach + 1, height + reach + 1, at.wz + reach + 1, out); return out; } });
  /** A spot on it well away from the mouth, and the way from there to its middle. */
  const [from] = spots(s, 0.7).filter((p) => s.topAt(p.x, p.z) !== null && Math.hypot(p.x - s.mouth.x, p.z - s.mouth.z) > 8), to = { x: s.web.at.x - (from.x - s.web.at.x) * 0.6, z: s.web.at.z - (from.z - s.web.at.z) * 0.6 };

  it('is one thing to ask for all sheets near her, and says when they are others', () => {
    const all = new SheetsNear();
    expect(all.sees([])).toBe(false);
    expect(all.sees([{ web: webOf('wheel') }])).toBe(false);
    expect(all.sees([{ web: webOf('wheel') }, { web: s.web }])).toBe(true);
    expect(all.sees([{ web: webOf('wheel') }, { web: s.web }])).toBe(false);
    expect(all.all).toEqual([s]);
    expect(all.sees([])).toBe(true);
    expect(all.all).toEqual([]);
  });

  it('there is silk under her, as near as she is over it', () => {
    const hit = newHit(), top = s.topAt(from.x, from.z) as number;
    surface.nearest(world(from.x, from.z), top + 0.3, hit);
    expect(hit.kind).toBe('silk');
    expect(hit.distance).toBeGreaterThan(0.15);
    expect(hit.distance).toBeLessThan(0.3);
    expect(hit.normal.y).toBeGreaterThan(0.6);
    // And from below it is a ceiling.
    surface.nearest(world(from.x, from.z), top - 0.3, hit);
    expect(hit.kind).toBe('silk');
    expect(hit.normal.y).toBeLessThan(-0.6);
  });

  it.each([['a hatchling Worker', 'worker', 0], ['a grown Worker', 'worker', 1], ['a grown Soldier', 'soldier', 1]] as const)('%s walks across it on the game’s own legs and never falls through', (_, kind, growth) => {
    const top = s.topAt(from.x, from.z) as number, body = newBody(kind, world(from.x, from.z), top + 0.02);
    body.growth = growth;
    const look = v3(to.x - from.x, 0, to.z - from.z), long = Math.hypot(look.x, look.z);
    look.x /= long;
    look.z /= long;
    let lowest = Infinity, went = 0;
    for (let i = 0; i < 60 * 6 && went < long - 0.5; i += 1) {
      stepAnt(body, { ...STILL, moveY: 1, look, right: v3(-look.z, 0, look.x) }, surface, DEFAULT_SETTINGS, 1 / 60);
      went = (body.at.wx - from.x) * look.x + (body.at.wz - from.z) * look.z;
      const under = s.topAt(body.at.wx, body.at.wz);
      if (under !== null) lowest = Math.min(lowest, body.height - under);
    }
    expect(went).toBeGreaterThan(long - 0.6);
    expect(lowest).toBeGreaterThan(-0.08);
    expect(body.height).toBeGreaterThan(FLOORS.funnel + 1);
    expect(s.isOn(body.at.wx, body.height, body.at.wz)).toBe(true);
  });
});

describe('a snare with a sheet', () => {
  const web = webOf('funnel', 1), s = sheet(1), [p] = spots(s, 0.5).filter((q) => s.topAt(q.x, q.z) !== null && Math.hypot(q.x - s.mouth.x, q.z - s.mouth.z) > 6), top = s.topAt(p.x, p.z) as number, mid = v3(p.x, top + 0.09, p.z);
  const meets = (snare: Snare, at = mid, more: { wants?: number; stands?: boolean; flies?: boolean; clumsy?: boolean } = {}, body = WORKER) => {
    snare.begins(1 / 60);
    const held = snare.meets('a', body, { at, touching: touchesOf(web, at, body.round, snare.isTorn), wants: 1, stands: true, flies: false, ...more }, 1 / 60);
    snare.ends();
    return held;
  };

  it('holds nobody who walks on it, and knows that she does', () => {
    const snare = new Snare('i:grass-spider:0.0.0', web);
    for (let i = 0; i < 120; i += 1) expect(meets(snare)).toBeNull();
    expect(snare.walks('a')).toBe(true);
    expect(snare.torn.size).toBe(0);
    // Under it she isn't on it.
    meets(snare, v3(p.x, top - 1, p.z));
    expect(snare.walks('a')).toBe(false);
  });

  it('is shaken by every step where she sets it, and by nobody who keeps still', () => {
    const snare = new Snare('i:grass-spider:0.0.0', web), jolts: number[] = [];
    for (let i = 0; i < 120; i += 1) {
      meets(snare);
      for (const { hard, who, at } of snare.shakes) {
        expect(who).toBe('a');
        expect(Math.hypot(at.x - p.x, at.z - p.z)).toBeLessThan(0.01);
        jolts.push(hard);
      }
    }
    expect(jolts.length).toBeGreaterThanOrEqual(7);
    expect(jolts.length).toBeLessThanOrEqual(9);
    for (const hard of jolts) expect(hard).toBeCloseTo(stepOn(WORKER, 1), 5);
    let still = 0;
    for (let i = 0; i < 120; i += 1) {
      meets(snare, mid, { wants: 0 });
      still += snare.shakes.length;
    }
    expect(still).toBe(0);
  });

  it('is shaken hard by whoever comes down on it', () => {
    const snare = new Snare('i:grass-spider:0.0.0', web);
    meets(snare, v3(p.x, top + 2, p.z), { stands: false, wants: 0 });
    meets(snare, mid, { wants: 0 });
    expect(snare.shakes.map(({ hard }) => hard)).toEqual([expect.closeTo(SHEET.lands, 1)]);
  });

  it('trips a Flyer who flies into the threads over it, and holds a fly that does by two of its threads', () => {
    const over = Array.from({ length: threadsIn(web) }, (_, i) => i).filter((i) => sortOf(web, i) === 'tangle').map((i) => ({ a: knotAt(web, web.from[i]), b: knotAt(web, web.to[i]) })).map(({ a, b }) => v3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)).filter((m) => (s.topAt(m.x, m.z) ?? Infinity) < m.y - 1);
    expect(over.length).toBeGreaterThan(3);
    const [at] = over, flyer = { pulls: 0.97, weighs: 9.2, wings: true, round: 0.44 }, snare = new Snare('i:grass-spider:0.0.0', web);
    expect(meets(snare, at, { stands: false, flies: true }, flyer)).toBeNull();
    expect(snare.trips('a')).toBe(true);
    for (let i = 0; i < 60 * SHEET.trips + 2; i += 1) meets(snare, at, { stands: false, flies: false, wants: 0 }, flyer);
    expect(snare.trips('a')).toBe(false);
    // A fly comes down on the sheet under that, and is held there.
    const other = new Snare('i:grass-spider:0.0.0', web), fly = { pulls: 0.73, weighs: 4.9, wings: true, round: 0.36 }, held = meets(other, at, { stands: false, flies: true, clumsy: true }, fly);
    expect(held?.threads).toHaveLength(2);
    expect(held?.caught).toBe(true);
    expect(held?.hangs?.y).toBeCloseTo((s.topAt(at.x, at.z) as number) + 0.13, 1);
    for (const thread of held?.threads ?? []) expect(sortOf(web, thread)).toBe('sheet');
  });
});
