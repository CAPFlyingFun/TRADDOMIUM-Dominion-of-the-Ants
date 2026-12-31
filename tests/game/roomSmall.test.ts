/** Flies and aphids in a room: the same ones, in the same place and at the same thing on every phone, over real wires; and what else goes with an animal, prey in its jaws and silk it throws, over the wire and back. */
import { afterEach, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import type { Habitat } from '../../src/engine/world/habitat';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { setOrigin } from '../../src/engine/world/origin';
import type { CreatureState } from '../../src/engine/creatures/state';
import { bodyLength } from '../../src/game/ants/kinds';
import { CombinedSurface } from '../../src/game/ground/surface';
import { Insects } from '../../src/game/insects/Insects';
import { SharedSmall } from '../../src/game/insects/SharedSmall';
import { nameOf } from '../../src/game/insects/wild';
import { BEASTS, readBeasts, writeBeasts, type Walked } from '../../src/game/net/beasts';
import { groundHeight, Room, type Phone } from './netRig';
import { YOUNG } from './roomBeastsRig';

const meadow = { kind: 'shrubland', lake: 0, channel: false, slopeDegrees: 4 } as unknown as Habitat, bare = { solidsNear: () => [] }, FRAME = 1000 / 30;
const over: (() => void)[] = [];
afterEach(() => over.splice(0).forEach((end) => end()));

class Side {
  readonly insects: Insects;
  readonly small: SharedSmall;
  constructor(readonly phone: Phone) {
    const { link } = phone;
    this.insects = new Insects({
      seed: WORLD_SEED, rung: 'medium', loadModel: async (_path, standIn) => Object.assign(standIn(), { userData: { isPlaceholder: true } }), groundAt: groundHeight, normalAt: () => ({ nx: 0, ny: 1, nz: 0 }), habitatAt: () => meadow, plantsOf: () => [],
      weather: () => ({ rainMmHr: 0, windX: 0, windZ: 0, night: false }), still: new CombinedSurface({ heightAt: groundHeight }, bare), lying: new CombinedSurface({ heightAt: () => -1e9 }, bare), nest: () => ({ at: world(0, 0), radius: 30 }), dotsAt: () => 100, bump: () => {},
      who: { get changes() { return link.wild.changes; }, generationOf: (name) => link.wild.generationOf(name), isIn: (name) => link.wild.isIn(name, link.worldMs()) }, settings: () => link.settings.now, claims: (name) => link.beasts.claims(name),
    });
    this.small = new SharedSmall({ link, insects: this.insects, her: () => phone.body!.at });
    over.push(() => this.insects.dispose());
  }
  frame(): void {
    const { phone: { body, link, asleep, over: gone }, insects, small } = this;
    if (body === null || asleep || gone) return;
    const length = bodyLength(body, link.settings.now), { height } = body;
    small.update(FRAME / 1000);
    insects.update({ passers: [{ at: body.at, height, length, speed: body.speed }, ...link.others().map(({ pose }) => ({ at: pose.at, height: pose.height, length, speed: pose.speed ?? 0 }))], led: small.led, eye: body.at, eyeHeight: height + 2, dt: FRAME / 1000 });
    link.beasts.tell(() => small.mine());
  }
  get flies(): readonly CreatureState[] {
    return this.insects.about.filter((c) => c.species === 'housefly' && c.tier !== 'far');
  }
  walks(id: string): boolean {
    return !this.small.led.has(id);
  }
}
const off = (a: CreatureState, b: CreatureState): number => Math.hypot(a.at.wx - b.at.wx, a.height - b.height, a.at.wz - b.at.wz);

async function begin(many: number): Promise<{ readonly room: Room; readonly all: Side[]; readonly joins: (player: string) => Promise<Side>; readonly run: (seconds: number, each?: () => void) => Promise<void> }> {
  const room = new Room(), all: Side[] = [];
  const run = async (seconds: number, each = (): void => {}): Promise<void> => {
    for (let t = 0; t < seconds; t += FRAME / 1000) {
      await room.run(FRAME);
      for (const s of all) s.frame();
      each();
    }
  };
  const joins = async (player: string): Promise<Side> => {
    const phone = room.phone(player, { settings: { ...YOUNG, wildFlies: 3 } as never });
    await run(2.5);
    setOrigin(phone.body!.at);
    const side = new Side(phone);
    await side.insects.ready();
    all.push(side);
    return side;
  };
  for (let i = 0; i < many; i += 1) await joins(`p-player${i}`);
  await run(4);
  return { room, all, joins, run };
}

describe('over the wire', () => {
  const plain: Walked = { name: 'i:black-widow:12.-7.3', x: 1_306_112_001, z: -468_400_002, height: 102_400, turn: 12345, speed: 640, act: 'throws', since: 0.5, weary: 0, after: null, holds: false, inWeb: true, free: false, under: false, limp: false, wants: false };
  it('goes prey in its jaws, silk to somebody small, and the thread it hangs on, each alone and all at once, and whoever has none of it takes no more room than before', () => {
    const carries = { name: 'i:housefly:12.-7.44', what: 'housefly', length: 0.71 }, all: Walked[] = [plain, { ...plain, carries }, { ...plain, spins: true, after: 'i:aphid:-3.9.12' }, { ...plain, line: [1_306_112_100, 103_000, -468_400_200] }, { ...plain, spins: true, after: 'i:housefly:12.-7.44', carries: { name: 'o:7', what: 'aphid', length: 0.25 }, line: [1, -2, 3] }, { ...plain, after: 'a12' }];
    const bytes = writeBeasts(BEASTS, 1234, all);
    expect(readBeasts(bytes)?.all).toEqual(all);
    expect(writeBeasts(BEASTS, 0, [plain]).byteLength).toBe(45);
    // Cut short anywhere it makes no sense, or is fewer of them, but never something else.
    for (let n = 5; n < bytes.byteLength; n += 1) {
      const some = readBeasts(bytes.slice(0, n))?.all ?? [];
      expect(some).toEqual(all.slice(0, some.length));
    }
  });
});

describe('a fly in a room', () => {
  it('is in the same place and at the same thing for both, sitting or on its wings, and exactly one phone thinks for it', async () => {
    const { all: [a, b], run } = await begin(2);
    let compared = 0, flew = 0, worst = 0;
    const gaps: number[] = [];
    await run(40, () => {
      for (const c of a.flies) {
        const d = b.insects.find(c.id);
        if (d === null || d.tier === 'far') continue;
        if (a.walks(c.id) && b.walks(c.id)) continue;
        expect(a.walks(c.id) !== b.walks(c.id)).toBe(true);
        compared += 1;
        const far = off(c, d), isUp = !['idle', 'feed', 'rest'].includes(c.behaviour) || !['idle', 'feed', 'rest'].includes(d.behaviour);
        if (isUp) flew += 1;
        else gaps.push(far);
        worst = Math.max(worst, far);
      }
    });
    gaps.sort((x, y) => x - y);
    expect(compared).toBeGreaterThan(500);
    expect(flew).toBeGreaterThan(20);
    // One that sits is where it sits. In the air it is seen a moment late.
    expect(gaps[Math.floor(gaps.length * 0.95)]).toBeLessThan(0.5);
    expect(worst).toBeLessThan(60);
  }, 120_000);

  it('goes on from where it is when the player whose phone thought for it leaves, and is there for whoever comes in later', async () => {
    const { all, run, joins } = await begin(2), [a, b] = all, mine = a.flies.filter((c) => a.walks(c.id) && !b.walks(c.id));
    expect(mine.length).toBeGreaterThan(0);
    const was = new Map(mine.map((c) => [c.id, b.insects.find(c.id)!.at]));
    a.phone.asleep = true;
    a.phone.breakWire();
    all.splice(0, 1);
    await run(1);
    let stayed = 0;
    for (const [id, at] of was) {
      const now = b.insects.find(id);
      if (now === null) continue;
      expect(b.walks(id)).toBe(true);
      if (Math.hypot(now.at.wx - at.wx, now.at.wz - at.wz) < 0.5) stayed += 1;
    }
    expect(stayed).toBeGreaterThan(0);
    const c = await joins('p-carla');
    await run(4);
    let same = 0;
    for (const f of b.flies) {
      const there = c.insects.find(f.id);
      if (there === null || !['idle', 'feed', 'rest'].includes(f.behaviour) || !['idle', 'feed', 'rest'].includes(there.behaviour)) continue;
      expect(off(f, there), f.id).toBeLessThan(0.5);
      same += 1;
    }
    expect(same).toBeGreaterThan(0);
  }, 120_000);

  it('is gone for both once an animal has caught it', async () => {
    const { room, all: [a, b], run } = await begin(2), fly = b.flies.find((c) => !b.walks(c.id) || !a.walks(c.id))!, name = nameOf(fly.id)!;
    // A spider on Ben's phone has it: the host hears so once.
    (room.host as unknown as { onCatches(m: unknown, ask: unknown, ms: number): void; herd: { walkerOf(n: string): string | null } }).herd.walkerOf = ((was) => (n: string) => (n === 'i:wolf-spider:0.0.0' ? 'a2' : was.call((room.host as unknown as { herd: object }).herd, n)))((room.host as unknown as { herd: { walkerOf(n: string): string | null } }).herd.walkerOf);
    b.phone.link.ask({ ask: 'preyed', by: 'i:wolf-spider:0.0.0', prey: name, generation: b.phone.link.wild.generationOf(name) });
    await run(1.5);
    for (const s of [a, b]) {
      expect(s.phone.link.wild.isIn(name, s.phone.link.worldMs())).toBe(false);
      expect(s.insects.find(fly.id)).toBeNull();
    }
  }, 120_000);

  it('is told of only when another player is anywhere near', async () => {
    const { room, all: [a], run } = await begin(1), herd = (room.host as unknown as { herd: { size: number } }).herd;
    await run(3);
    expect(a.flies.length).toBeGreaterThan(0);
    expect(herd.size).toBe(0);
  }, 60_000);

  it('costs a phone a few KB a second with four players among them, and the server next to nothing', async () => {
    const { room, all, run } = await begin(4), sum = (way: 'up' | 'down'): number => all.reduce((n, s) => n + s.phone.bytes(way), 0), was = [sum('up'), sum('down')], ms = room.hostMs, { steps } = room;
    await run(20);
    const up = (sum('up') - was[0]) / 20 / 4 / 1024, down = (sum('down') - was[1]) / 20 / 4 / 1024, each = (room.hostMs - ms) / (room.steps - steps);
    console.log('COST', JSON.stringify({ flies: all[0].flies.length, small: all[0].insects.about.filter((c) => c.species !== 'earthworm').length, up: +up.toFixed(2), down: +down.toFixed(2), hostStepMs: +each.toFixed(3) }));
    expect(up).toBeLessThan(3);
    expect(down).toBeLessThan(6);
    expect(each).toBeLessThan(3);
  }, 120_000);
});
