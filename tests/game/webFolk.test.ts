/** Everybody else in a web: a nestmate who walks into one and sees to herself, those who come to help, a fly, and a beetle that goes through. */
import { describe, expect, it } from 'vitest';
import type { CreatureState } from '../../src/engine/creatures/state';
import { newCreature } from '../../src/engine/creatures/state';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { goesFor } from '../../src/game/colony/calls';
import { DAILY } from '../../src/game/colony/gaits';
import { Walker, type Grounds } from '../../src/game/colony/Walker';
import { CombinedSurface } from '../../src/game/ground/surface';
import type { Moved } from '../../src/game/hunters/contract';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3, type Vec3 } from '../../src/game/vec';
import { antBody } from '../../src/game/webs/bodies';
import { sortOf, type Pattern, type Web } from '../../src/game/webs/contract';
import { Folk } from '../../src/game/webs/Folk';
import { planWeb } from '../../src/game/webs/plan';
import { Rescue } from '../../src/game/webs/Rescue';
import { Snares } from '../../src/game/webs/Snares';
import { SNARE } from '../../src/game/webs/snare';
import { WebBook } from '../../src/game/webs/state';
import { Strays } from '../../src/game/webs/Strays';
import { beingOf } from '../../src/game/wild/being';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { siteFor } from './websSites';
import { allOf, onThread } from './websTouch';

const DT = 1 / 60, S = DEFAULT_SETTINGS, NAME = 'i:black-widow:12.-7.0', WEBS = new Map<string, Web>();
const webOf = (pattern: Pattern, seed = 3): Web => {
  const key = `${pattern} ${seed}`, web = WEBS.get(key) ?? planWeb(siteFor(pattern, seed), seed)!;
  WEBS.set(key, web);
  return web;
};

/** A flat ground, one web over it, and whoever is put there. */
class Field {
  readonly snares: Snares;
  readonly folk: Folk;
  readonly rescue: Rescue;
  readonly strays: Strays;
  readonly surface: CombinedSurface;
  readonly walkers: Walker[] = [];
  small: CreatureState[] = [];
  big: Moved[] = [];
  shakes: { readonly hard: number; readonly who: string | null }[] = [];
  s = 0;
  constructor(readonly web: Web, readonly floor: number) {
    this.surface = new CombinedSurface({ heightAt: () => floor }, { solidsNear: () => [] }, () => null);
    const link = { webs: new WebBook(), worldMs: () => this.s * 1000, settings: { now: S } as never, ask: () => {}, wild: { who: (name: string) => beingOf(WORLD_SEED, name, 0, S) } as never };
    this.snares = new Snares({ link, near: () => [{ name: NAME, web }] });
    this.folk = new Folk(this.snares, this.surface, () => S);
    this.rescue = new Rescue({ snares: this.snares, groundAt: () => floor });
    this.strays = new Strays(this.snares, link);
  }
  walker(n: number, at: Pick<Vec3, 'x' | 'z'>, kind: 'worker' | 'soldier' = 'worker'): Walker {
    const nothing = (): null => null, grounds: Grounds = { surface: this.surface, path: { surface: this.surface, nest: { plan: { mouths: [] }, at: world(0, 0) } } as never, settings: S, trodden: { over: nothing } as never, holds: () => false, near: () => [], enough: () => false };
    const w = new Walker(`n:0.${n}`, n, kind, grounds);
    w.put(world(at.x, at.z), this.floor);
    w.comesNear(true);
    this.walkers.push(w);
    return w;
  }
  runs(seconds: number, does: (s: number) => void = () => {}): this {
    for (let t = 0; t < seconds - 1e-9; t += DT) {
      this.s += DT;
      this.snares.begins(DT);
      does(t);
      for (const w of this.walkers) w.tick(DT);
      this.folk.update(this.walkers, (who) => this.rescue.holds(who), DT);
      this.strays.update(this.small, this.big, DT);
      this.shakes.push(...this.snares.of(NAME)!.shakes);
      this.snares.ends(DT);
    }
    return this;
  }
  high(w: Walker): number { return w.body.height - this.floor; }
}
/** Straight on that way, for as long as she is asked. */
const straight = (w: Walker, to: Vec3): Generator<undefined, void> => (function* () { for (;;) { w.straightTo({ at: world(to.x, to.z), height: to.y }, DAILY); yield; } })();
const tangle = (): { readonly web: Web; readonly foot: Vec3; readonly field: Field } => {
  const web = webOf('tangle'), foot = allOf(web, 'foot').map((i) => onThread(web, i, 1)).sort((a, b) => a.y - b.y)[0];
  return { web, foot, field: new Field(web, foot.y) };
};

describe('a nestmate', () => {
  it('walks into a thread to the ground, hangs, sees to herself and goes on with what she was at', () => {
    const { foot, field } = tangle(), w = field.walker(1, { x: foot.x - 3, z: foot.z }), to = v3(foot.x + 40, foot.y, foot.z);
    w.work = straight(w, to);
    let hung = 0, highest = 0;
    field.runs(4, () => { if (field.snares.heldBy(w.name)?.hangs != null) { hung += DT; highest = Math.max(highest, field.high(w)); } });
    expect([hung > 0.3, highest > 0.6, highest < 3.4]).toEqual([true, true, true]);
    // However often she falls into another: at last she is through.
    field.runs(60);
    expect([field.snares.heldBy(w.name), w.free, w.body.kicks ?? 0, w.body.mode]).toEqual([null, 1, 0, 'surface']);
    expect(w.body.at.wx).toBeGreaterThan(foot.x + 8);
    expect(field.shakes.some(({ hard, who }) => hard === SNARE.jolts.pull && who === w.name)).toBe(true);
    expect(field.shakes.some(({ hard, who }) => hard === SNARE.jolts.lifted && who === w.name)).toBe(true);
  });

  it('touches nothing while nobody sees her, nor while something else has her', () => {
    const { foot, field } = tangle(), w = field.walker(1, foot);
    w.comesNear(false);
    field.runs(0.3);
    expect(field.snares.heldBy(w.name)).toBeNull();
    w.comesNear(true);
    field.snares.begins(DT);
    field.folk.update([w], () => true, DT);
    expect(field.snares.heldBy(w.name)).toBeNull();
    field.snares.ends(DT);
    field.runs(0.3);
    expect(field.snares.heldBy(w.name)).not.toBeNull();
    // Carried off out of it she is as free as before.
    field.snares.begins(DT);
    field.folk.update([w], () => true, DT);
    field.snares.ends(DT);
    expect([field.snares.heldBy(w.name), w.free]).toEqual([null, 1]);
  });

  it('is slowed on her feet by what doesn’t hold her fast', () => {
    const { foot, field } = tangle(), w = field.walker(2, foot, 'soldier');
    field.runs(0.7);
    const { free } = w;
    expect([field.snares.heldBy(w.name)?.caught, free > 0.3, free < 1]).toEqual([false, true, true]);
    w.work = straight(w, v3(foot.x + 20, foot.y, foot.z));
    field.runs(8);
    expect(w.free).toBe(1);
  });
});

describe('those who come to help', () => {
  /** One hangs there, wrapped, and so many come from that far. s until she is free. */
  const frees = (helpers: number, silk = 6): { readonly took: number; readonly field: Field; readonly all: readonly Walker[] } => {
    const { foot, field } = tangle(), her = field.walker(1, foot);
    field.runs(0.6);
    const snare = field.snares.of(NAME)!;
    field.runs(DT, () => snare.winds(her.name, antBody(her.body, S), silk));
    const all = Array.from({ length: helpers }, (_, i) => field.walker(i + 2, { x: foot.x + 6 * Math.cos(2.1 * i), z: foot.z + 6 * Math.sin(2.1 * i) }));
    const there = new Set<Walker>();
    for (const w of all) w.work = (function* () { for (;;) { const { hunt } = field.rescue, at = hunt === null ? null : goesFor(w, hunt, there.has(w)); if (at === 'holds') there.add(w); if (at === null) w.stop(); yield; } })();
    let took = 0;
    while (took < 90 && field.snares.heldBy(her.name) !== null) {
      field.runs(DT, () => field.rescue.aims(her.name, 'called'));
      took += DT;
    }
    return { took, field, all };
  };

  it('hop up to her, hold on and bite: with two of them it is over much sooner, and then they come down', () => {
    const alone = frees(0), two = frees(2);
    expect(alone.took).toBeGreaterThan(5);
    expect(two.took).toBeLessThan(alone.took * 0.75);
    two.field.rescue.aims(null);
    two.field.runs(2);
    for (const w of two.all) expect([w.body.mode === 'surface' || two.field.snares.heldBy(w.name) !== null, two.field.rescue.holds(w.name)]).toEqual([true, false]);
  });

  it('are told whose web it is and where to go, and nobody is told of one who is free', () => {
    const { foot, field } = tangle(), her = field.walker(1, foot);
    field.runs(0.6);
    expect(field.rescue.hunt).toBeNull();
    field.rescue.aims(her.name);
    const hunt = field.rescue.hunt!, b = field.walker(2, { x: foot.x + 5, z: foot.z }), to = hunt.toward(b.body, b.name)!;
    expect([hunt.prey, hunt.why, hunt.most]).toEqual([NAME, 'attacked', SNARE.help.most]);
    expect(Math.hypot(to.x - foot.x, to.z - foot.z)).toBeLessThan(1.5);
    expect(to.y).toBe(field.floor);
    // No two of them to the same side, and she herself has no part in it.
    const c = hunt.toward(b.body, 'n:0.9')!;
    expect(Math.hypot(to.x - c.x, to.z - c.z)).toBeGreaterThan(0.5);
    expect([hunt.toward(her.body, her.name), hunt.cling(her.body, her.name, her.length, DT), hunt.cling(b.body, b.name, b.length, DT)]).toEqual([null, false, false]);
    field.snares.frees(her.name);
    expect(field.rescue.hunt).toBeNull();
  });
});

describe('an animal', () => {
  const at = (p: Vec3): WorldPoint => world(p.x, p.z);
  const fly = (p: Vec3, behaviour: CreatureState['behaviour'] = 'fly'): CreatureState => ({ ...newCreature({ id: 'housefly:12,-7:3', species: 'housefly', cellKey: '12,-7', at: at(p), height: p.y, heading: 0, phase: 0.4, lengthMm: 6.5 } as never), behaviour });

  it('a fly is caught in a garden spider’s wheel, pulls, and is out of it again after a while', () => {
    const web = webOf('wheel'), spiral = allOf(web, 'spiral'), spot = onThread(web, spiral[Math.floor(spiral.length * 0.6)], 0.5), field = new Field(web, web.at.y - 60), c = fly(spot);
    field.small = [c];
    field.runs(0.1);
    const held = field.snares.heldBy('i:housefly:12.-7.3')!;
    expect([held.caught, held.threads.length >= SNARE.wings, held.threads.every((i) => sortOf(web, i) === 'spiral')]).toEqual([true, true, true]);
    const pose = field.strays.held.get(c.id)!;
    expect(Math.hypot(pose.at.wx - spot.x, pose.height - spot.y, pose.at.wz - spot.z)).toBeLessThan(1);
    expect(Math.hypot(pose.up.x, pose.up.y, pose.up.z)).toBeCloseTo(1, 6);
    // How it lies there, for silk to go round it: by the middle of it, and as long as it is.
    const lies = field.strays.lies('i:housefly:12.-7.3')!, { up, ahead } = lies;
    expect([lies.long, Math.abs(up.x * ahead.x + up.y * ahead.y + up.z * ahead.z), Math.hypot(ahead.x, ahead.y, ahead.z)].map((v) => +v.toFixed(6))).toEqual([0.65, 0, 1]);
    expect(Math.hypot(lies.at.x - pose.at.wx, lies.at.y - pose.height, lies.at.z - pose.at.wz)).toBeCloseTo(0.24 * 0.65, 6);
    expect(field.strays.lies('i:housefly:12.-7.4')).toBeNull();
    // Wherever the engine would have it, it is held where it is, until nothing does any more.
    let s = 0;
    for (; s < 60 && field.strays.held.size > 0; s += DT) {
      const to = field.strays.held.get(c.id)!;
      Object.assign(c, { at: to.at, height: to.height });
      field.runs(DT);
    }
    expect([s > 0.5, s < 30]).toEqual([true, true]);
    // For a moment it only sits there in the air, as the engine has it, and then it is off, past all the rest of it.
    Object.assign(c, { behaviour: 'idle' });
    field.runs(2 * DT);
    const { faces } = web, from = c.at;
    for (let t = 0; t < 0.4; t += DT) {
      Object.assign(c, { behaviour: 'fly', at: world(from.wx + faces.x * 60 * t, from.wz + faces.z * 60 * t) });
      field.runs(DT);
      expect(field.strays.held.size).toBe(0);
    }
    expect(field.shakes.filter(({ hard, who }) => hard > 0.3 && who === 'i:housefly:12.-7.3').length).toBeGreaterThan(2);
  });

  it('a beetle goes through and tears what is in its way, and nobody minds an earthworm or one far off', () => {
    const { foot, field } = tangle(), name = 'i:stag-beetle:12.-7.1', beetle = (x: number): Moved => ({ name, species: 'stag-beetle', size: 1, at: world(foot.x + x, foot.z), height: foot.y, up: v3(0, 1, 0), forward: v3(1, 0, 0), speed: 3, act: 'walks', since: 0, along: 0, looks: null, weary: 0 });
    field.small = [{ ...fly(foot, 'idle'), id: 'earthworm:12,-7:3', species: 'earthworm' }, fly(v3(foot.x + 500, foot.y, foot.z))];
    for (let x = -8; x <= 8; x += 3 * DT) {
      field.big = [beetle(x)];
      field.runs(DT);
    }
    const snare = field.snares.of(NAME)!;
    expect(snare.torn.size).toBeGreaterThan(0);
    expect([snare.held.length, field.strays.held.size]).toEqual([0, 0]);
    expect(field.shakes.every(({ who }) => who === name)).toBe(true);
    expect(Math.max(...field.shakes.map(({ hard }) => hard))).toBe(SNARE.jolts.through);
    // Its own spider, and what lies dead, tear nothing.
    const torn = snare.torn.size;
    field.big = [{ ...beetle(0), name: NAME }, { ...beetle(1), act: 'lies' }];
    field.runs(0.2);
    expect(snare.torn.size).toBe(torn);
  });
});
