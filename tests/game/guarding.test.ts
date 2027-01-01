/** Her own ant while the player goes about as an animal (`control/Guarding.ts`), on the real ground: she keeps by it on her own feet, goes for whoever goes for one of the two, and keeps out of what would kill her for nothing. The animal, whoever is after them and the bites' other end are stand-ins. */
import { afterEach, describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { Abilities } from '../../src/game/abilities/Abilities';
import { newBody, poseOf, type AntBody } from '../../src/game/ants/body';
import { bodyLength, sprintSpeedOf } from '../../src/game/ants/kinds';
import type { Steered } from '../../src/game/control/contract';
import { Guarding } from '../../src/game/control/Guarding';
import { RIDE } from '../../src/game/control/ride';
import type { Cause, Hunt } from '../../src/game/fight/contract';
import type { Threat } from '../../src/game/fight/threat';
import { mostOf } from '../../src/game/life/stats';
import { apart, DT, gapOf, heightAt, laid, Some, surface, v3, type Player } from './guardRig';

const LONG = 3.4;
afterEach(() => void (laid.length = 0));

/** An animal the player moves: it goes over the ground, so fast, cm/s, that way. */
class Beast implements Steered {
  readonly name = 'o:1';
  readonly length = 0.72 * LONG;
  readonly body: AntBody;
  going: { readonly turn: number; readonly speed: number } | null = null;
  constructor(at: WorldPoint) {
    this.body = newBody('worker', at, heightAt(at));
  }
  step(): void {
    const { body, going } = this;
    body.speed = going?.speed ?? 0;
    if (going === null) return;
    body.at = world(body.at.wx + Math.cos(going.turn) * going.speed * DT, body.at.wz + Math.sin(going.turn) * going.speed * DT);
    body.height = heightAt(body.at);
    Object.assign(body.forward, v3(Math.cos(going.turn), 0, Math.sin(going.turn)));
  }
}

interface Watch {
  readonly s: Some;
  readonly p: Player;
  readonly it: Beast;
  readonly guarding: Guarding;
  /** Somebody who can be bitten, and why; what a blow of that one costs; and whether that one is after somebody. */
  foe: { at: WorldPoint; readonly why: Cause; worst: number; after: string | null } | null;
  health: number;
  readonly bites: string[];
  drowses: boolean;
  /** Whom she has set out for by herself. */
  readonly sets: string[];
  isSet: boolean;
  /** Nobody has said yet that there is somebody to be bitten. */
  quiet: boolean;
  caught: boolean;
  wet: ((at: WorldPoint) => boolean) | null;
  goes(seconds: number, each?: () => void): Promise<void>;
}

async function watch(more: { readonly kind?: 'worker' | 'soldier' | 'flyer' } = {}): Promise<Watch> {
  const s = new Some(true, 1), p = await s.join('p-anna', more), { her, link, colony } = p, it = new Beast(world(her.at.wx + 5, her.at.wz)), abilities = new Abilities();
  const foeName = 'i:wolf-spider:1.1.1', hunt = (): Hunt | null => (w.foe === null || (w.quiet && !w.isSet) ? null : { prey: foeName, why: w.foe.why, most: 9, cling: () => { throw new Error('she holds on to nobody'); }, toward: () => v3(w.foe!.at.wx, heightAt(w.foe!.at) + 0.3, w.foe!.at.wz), leave: () => undefined });
  // The same ground, and water where a test wants it.
  const wetted = Object.assign(Object.create(surface) as typeof surface, { waterAt: (at: WorldPoint) => (w.wet?.(at) === true ? heightAt(at) + 0.5 : surface.waterAt(at)) });
  const grounds = new Proxy(colony, { get: (o, key) => (key === 'surface' ? wetted : Reflect.get(o, key, o) instanceof Function ? (Reflect.get(o, key, o) as (...a: unknown[]) => unknown).bind(o) : Reflect.get(o, key, o)) });
  const w: Watch = {
    s, p, it, foe: null, health: 1, bites: [], drowses: false, sets: [], isSet: false, quiet: false, caught: false, wet: null,
    guarding: new Guarding({
      name: link.me, body: her, colony: grounds, abilities, hunt, sets: (name) => { w.sets.push(name); if (w.foe !== null) w.isSet = true; }, worst: () => w.foe?.worst ?? 0, drowses: () => w.drowses, carries: () => false, bars: () => [], isCaught: () => w.caught, pulls: () => void w.bites.push('pull'), pace: () => 1,
      threats: () => (w.foe === null || w.foe.after === null ? [] : [{ name: foeName, at: w.foe.at, height: heightAt(w.foe.at), going: v3(), wants: v3(), length: 2, reach: 0.5, after: w.foe.after, danger: 5, late: 0 } satisfies Threat]),
      health: () => ({ points: w.health * mostOf(link.life, 'health'), share: w.health }),
    }),
    goes: (seconds, each) => s.run(seconds, each),
  };
  // Instead of what a player's thumbs do with her.
  p.frame = (dt = DT) => {
    it.step();
    abilities.step(dt, her, link.settings.now, link.life);
    const near = w.foe !== null && Math.hypot(w.foe.at.wx - her.at.wx, w.foe.at.wz - her.at.wz) < 0.6;
    for (const id of ['bite', 'sting'] as const) {
      abilities.offer(id, near, near);
      if (abilities.wish(id) !== 'does') continue;
      abilities.did(id);
      w.bites.push(id);
    }
    w.guarding.step(null, dt);
    link.update(poseOf(her), her.growth);
    colony.update({ her, length: bodyLength(her, link.settings.now), dt, eye: p.eye, outside: true, shown: [], trouble: null });
  };
  w.guarding.begins(it, LONG);
  return w;
}
const far = ({ p, it }: Watch): number => apart(p.her, it.body);

describe('keeping by it', () => {
  it.each(['worker', 'soldier', 'flyer'] as const)('a %s goes along on her own feet, out from under its legs, no faster than she can, and stands when it stands', async (kind) => {
    const w = await watch({ kind }), { p, it, guarding } = w, top = sprintSpeedOf(p.her, p.link.settings.now);
    let near = Infinity, most = 0, off = 0, jump = 0;
    it.going = { turn: 0.6, speed: 7 };
    await w.goes(4);
    let was = p.her.at;
    await w.goes(16, () => {
      near = Math.min(near, far(w));
      most = Math.max(most, far(w));
      off = Math.max(off, gapOf(p.her));
      jump = Math.max(jump, Math.hypot(p.her.at.wx - was.wx, p.her.at.wz - was.wz));
      was = p.her.at;
    });
    expect(guarding.at).toBe('follows');
    expect(near).toBeGreaterThan(0.5 * LONG);
    expect(most).toBeLessThan(16);
    expect(off).toBeLessThan(0.2);
    expect(jump).toBeLessThan(top * DT * 1.3 + 0.1);
    expect([p.her.repose, p.her.mode]).toEqual(['up', 'surface']);
    it.going = null;
    await w.goes(6);
    expect(far(w)).toBeGreaterThan(0.9 * LONG);
    expect(far(w)).toBeLessThan(LONG + 5);
    const stood = p.her.at;
    await w.goes(3);
    expect(Math.hypot(p.her.at.wx - stood.wx, p.her.at.wz - stood.wz)).toBeLessThan(3);
  }, 60_000);

  it('one that is faster than she is leaves her behind, and she comes after it and is there again', async () => {
    const w = await watch(), { it } = w;
    it.going = { turn: 0.6, speed: 22 };
    await w.goes(12);
    const left = far(w);
    expect(left).toBeGreaterThan(40);
    // A march of a wolf spider for so long is still well within what she may be behind.
    expect(left).toBeLessThan(RIDE.steer.warns);
    it.going = null;
    await w.goes(45);
    expect(far(w)).toBeLessThan(LONG + 6);
  }, 60_000);

  it('goes round water by the way the animal went, and never into it', async () => {
    const w = await watch(), { p, it } = w, from = { ...it.body.at };
    // A pond right between the two once it has gone round: along one side of it, and back on the other.
    const pond = world(from.wx + 14, from.wz + 9), wet = (at: WorldPoint): boolean => Math.hypot(at.wx - pond.wx, at.wz - pond.wz) < 5;
    w.wet = wet;
    let swam = 0;
    const each = (): void => { if (wet(p.her.at)) swam += 1; };
    for (const [turn, seconds] of [[0, 3.6], [Math.PI / 2, 2.6], [Math.PI, 3.6]] as const) {
      it.going = { turn, speed: 7 };
      await w.goes(seconds, each);
    }
    it.going = null;
    await w.goes(10, each);
    expect(swam).toBe(0);
    expect(far(w)).toBeLessThan(LONG + 8);
  }, 60_000);

  it('the player is back in her where she is, and she does nothing by herself any more', async () => {
    const w = await watch(), { p, guarding } = w;
    w.it.going = { turn: 1, speed: 7 };
    await w.goes(5);
    guarding.ends();
    const { at, height } = p.her, forward = { ...p.her.forward };
    await w.goes(2);
    expect([p.her.at, p.her.height, p.her.forward, p.her.speed]).toEqual([at, height, forward, 0]);
  }, 60_000);
});

describe('when somebody is after one of them', () => {
  const by = (w: Watch, x: number, why: Cause, after: string | null, worst = 40): void => void (w.foe = { at: world(w.it.body.at.wx + x, w.it.body.at.wz + 2), why, after, worst });

  it('she goes for it and bites it as often as she can, not oftener', async () => {
    const w = await watch();
    await w.goes(1);
    by(w, 12, 'attacked', 'o:1');
    await w.goes(4);
    expect(w.guarding.at).toBe('fights');
    w.bites.length = 0;
    await w.goes(6);
    // Every 0.6 s at the most (`data/abilities.json`).
    expect(w.bites.length).toBeGreaterThan(5);
    expect(w.bites.length).toBeLessThanOrEqual(11);
    expect(new Set(w.bites)).toEqual(new Set(['bite']));
    // Somebody has begun to put it to sleep: then her venom is what helps.
    w.drowses = true;
    await w.goes(2);
    w.bites.length = 0;
    await w.goes(4);
    expect(w.bites).toContain('sting');
    expect(w.bites).not.toContain('bite');
    // It is over: she is by the animal again, and lets nobody's button down.
    w.foe = null;
    await w.goes(6);
    expect([w.guarding.at, far(w) < LONG + 6]).toEqual(['follows', true]);
  }, 60_000);

  it('doesn’t wait until it has struck: who is after one of them she goes for', async () => {
    const w = await watch();
    await w.goes(1);
    w.quiet = true;
    by(w, 12, 'attacked', 'o:1');
    await w.goes(3);
    expect([w.sets.length, w.guarding.at]).toEqual([1, 'fights']);
  }, 60_000);

  it('helps with what the animal bites itself, and has nothing to do with what others look for', async () => {
    const w = await watch();
    by(w, 9, 'hers', null, 0);
    await w.goes(4);
    expect(w.guarding.at).toBe('fights');
    w.foe = null;
    await w.goes(1);
    for (const why of ['prowls', 'struck', 'ordered'] as const) {
      by(w, 9, why, null, 0);
      await w.goes(1);
      expect(w.guarding.at, why).toBe('follows');
    }
    // Nor does she run farther after anybody than her leash.
    by(w, RIDE.guards.leash + 10, 'hers', null, 0);
    await w.goes(1);
    expect(w.guarding.at).toBe('follows');
  }, 60_000);

  it('one that would kill her in a few blows she keeps away from, with the animal between them, and so she does when she is badly hurt', async () => {
    const w = await watch(), { p, it } = w, all = mostOf(p.link.life, 'health'), between = (): number => {
      const { at } = it.body, a = [w.foe!.at.wx - at.wx, w.foe!.at.wz - at.wz], b = [p.her.at.wx - at.wx, p.her.at.wz - at.wz];
      return (a[0] * b[0] + a[1] * b[1]) / (Math.hypot(a[0], a[1]) * Math.hypot(b[0], b[1]));
    };
    await w.goes(1);
    by(w, -11, 'attacked', p.link.me, all / 2);
    await w.goes(4);
    expect([w.guarding.at, w.bites]).toEqual(['backs', []]);
    expect(between()).toBeLessThan(-0.7);
    // It weighs less on her than that, and she is whole: at it. Hurt: away again, until she has mended half of it.
    w.foe!.worst = all / 20;
    await w.goes(3);
    expect(w.guarding.at).toBe('fights');
    w.health = 0.2;
    await w.goes(4);
    expect([w.guarding.at, between() < -0.7]).toEqual(['backs', true]);
    w.health = 0.45;
    await w.goes(1);
    expect(w.guarding.at).toBe('backs');
    w.health = 0.6;
    await w.goes(1);
    expect(w.guarding.at).toBe('fights');
  }, 60_000);

  it('leaves alone whom she can’t get at, after a while', async () => {
    const w = await watch();
    by(w, 12, 'attacked', 'o:1');
    // It keeps away from her.
    const { p } = w, runs = (): void => {
      const { at } = w.it.body, x = p.her.at.wx - at.wx, z = p.her.at.wz - at.wz, l = Math.hypot(x, z) || 1;
      if (w.foe !== null) w.foe.at = world(at.wx - (x / l) * 12, at.wz - (z / l) * 12);
    };
    let fought = 0, all = 0;
    await w.goes(16, () => { runs(); all += 1; if (w.guarding.at === 'fights') fought += 1; });
    expect(fought / all).toBeGreaterThan(0.2);
    expect(fought / all).toBeLessThan(0.7);
  }, 60_000);

  it('caught in a web she struggles and bites, and goes nowhere', async () => {
    const w = await watch();
    await w.goes(1);
    w.caught = true;
    w.it.going = { turn: 0, speed: 7 };
    const { at } = w.p.her;
    await w.goes(3);
    expect([w.guarding.at, w.bites.includes('pull')]).toEqual(['held', true]);
    expect(Math.hypot(w.p.her.at.wx - at.wx, w.p.her.at.wz - at.wz)).toBeLessThan(1);
    w.caught = false;
    w.it.going = null;
    await w.goes(10);
    expect([w.guarding.at, far(w) < LONG + 6]).toEqual(['follows', true]);
  }, 60_000);
});
