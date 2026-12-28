/** Travelling from one marked place to another: who may, where she comes out, and what it changes about her: nothing. */
import { describe, expect, it, vi } from 'vitest';
import type { WorldPoint } from '../../src/engine/world/coords';
import type { AntPose } from '../../src/game/ants/body';
import { nameOf, spanOf } from '../../src/game/ground/thingName';
import type { Happened } from '../../src/game/life/happenings';
import type { Life } from '../../src/game/life/life';
import { MyLife } from '../../src/game/life/MyLife';
import { newBody } from '../../src/game/ants/body';
import { HOME, wakeSpot } from '../../src/game/nest/site';
import type { RoomSave } from '../../src/game/net/Host';
import { newProfile, type Profile } from '../../src/game/quest/profile';
import type { WorldLink } from '../../src/game/net/link';
import { v3 } from '../../src/game/vec';
import { REGIONS } from '../../src/game/world/regions';
import { groundHeight, Room, type Phone } from './netRig';

// Places of our own, so that nothing here hangs on where the real ones are: the main one of every region at its middle, but Keālia's 24 m from the nest, and a hidden one near that.
vi.mock('../../src/game/data/beacons.json', async () => {
  const { REGIONS: regions } = await import('../../src/game/world/regions');
  return { default: { revision: 1, beacons: [
    ...regions.map(({ id, at }) => (id === 'kealia' ? { name: 'b:kealia.0', region: id, wx: 2_553_300, wz: -915_600 } : { name: `b:${id}.0`, region: id, wx: at.wx, wz: at.wz })),
    { name: 'b:kealia.1', region: 'kealia', wx: 2_551_077, wz: -914_432 },
  ] } };
});
const { beaconOf } = await import('../../src/game/travel/beacons');
const { NO_TRAVEL } = await import('../../src/game/travel/contract');
const { AGAIN_MS, ARRIVALS, arrivalSpot, knownTo, neighboursOf, placeHere, STILL_MS, whyNot } = await import('../../src/game/travel/travel');

const HOLD = [0, 0, 512, 0, 0, 0, 0, 0, 0, 0, 1];
const KAPAA = 'b:kapaa.0', KEALIA = 'b:kealia.0';
const far = (a: WorldPoint, b: WorldPoint): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);
type Hers = { life: Life; profile: Profile; pose: { x: number; z: number } };
const recordOf = (room: Room, player: string): Hers => (room.host as unknown as { members: Map<string, Hers> }).members.get(player)!;
const lies = (p: Phone, i = 5): string => nameOf(1, Math.floor(p.body!.at.wx / spanOf(1)), Math.floor(p.body!.at.wz / spanOf(1)), i);

/** What a phone was told no, in words. */
const refusals = (p: Phone): string[] => {
  const words: string[] = [];
  p.link.onNo((w) => words.push(w));
  return words;
};
async function two(): Promise<[Room, Phone, Phone]> {
  const room = new Room(), a = room.phone('p-anna'), b = room.phone('p-ben');
  await room.run(2500);
  return [room, a, b];
}
const go = async (room: Room, p: Phone, to: string, ms = 1500): Promise<void> => {
  p.link.ask({ ask: 'travel', to });
  await room.run(ms);
};

describe('what she knows', () => {
  const names = (regions: string[], found: string[] = [], home: string | null = 'n:0'): string[] => knownTo({ regions, found }, home).map((b) => b.name);

  it('is the main place at home and next door, more with every region she has been in, and what she has found', () => {
    const start = names([]);
    expect(start).toHaveLength(7);
    expect(start).toEqual(expect.arrayContaining([KEALIA, ...neighboursOf('kealia').map((id) => `b:${id}.0`)]));
    expect(neighboursOf('kealia').slice(0, 4)).toEqual(['kealia-forest', 'kapaa', 'makaleha', 'nounou']);
    // Going to one of them opens up those round it.
    const more = names(['nounou']);
    expect(more.length).toBeGreaterThan(start.length);
    for (const id of ['nounou', ...neighboursOf('nounou')]) expect(more).toContain(`b:${id}.0`);
    expect(start).not.toContain('b:kealia.1');
    expect(names([], ['b:kealia.1', 's:grass:1.1.1'])).toContain('b:kealia.1');
    expect(names(REGIONS.map((r) => r.id))).toHaveLength(30);
    // From wherever she lives all of the island can be reached, in a few journeys.
    for (const { id } of REGIONS) {
      let been = [id];
      for (let journeys = 0; journeys < 7; journeys += 1) been = [...new Set([...been, ...been.flatMap(neighboursOf)])];
      expect(been).toHaveLength(30);
    }
    // Somebody whose nest nobody knows lives at the first one.
    expect(names([], [], null)).toEqual(start);
  });

  it('a hidden place she knows for good once she has stood at it, and not from the air', async () => {
    const [room, a] = await two(), place = beaconOf('b:kealia.1')!;
    const walkTo = async (at: WorldPoint, mode: AntPose['mode'] = 'surface'): Promise<void> => {
      // Her phone's own word is checked, so she goes there bit by bit.
      a.frame = (dt) => {
        const body = a.body!, off = far(body.at, at), step = Math.min(off, 10 * dt);
        if (off > 0) body.at = { ...body.at, wx: body.at.wx + ((at.wx - body.at.wx) / off) * step, wz: body.at.wz + ((at.wz - body.at.wz) / off) * step };
        a.link.update({ at: body.at, height: groundHeight(body.at), up: v3(0, 1, 0), forward: v3(0, 0, 1), mode, speed: 0 }, 1);
      };
      while (far(a.body!.at, at) > 0.1) await room.run(1000);
      await room.run(300);
    };
    await walkTo({ ...place.at, wz: place.at.wz - 75 });
    expect(a.link.profile.found).toEqual([]);
    await walkTo({ ...place.at, wz: place.at.wz - 50 });
    expect(a.corrections).toBe(0);
    expect(a.link.profile.found).toEqual(['b:kealia.1']);
    expect(recordOf(room, 'p-ben').profile.found).toEqual([]);
    const saved = JSON.parse(JSON.stringify(room.host.save(room.t))) as RoomSave;
    expect(saved.people.find((p) => p.player === 'p-anna')?.profile?.found).toEqual(['b:kealia.1']);
  });
});

describe('who may go', () => {
  const her = { dead: false, profile: newProfile(), home: 'n:0', at: HOME, holds: false, still: STILL_MS, since: AGAIN_MS };

  it('is said in one order, whatever else is wrong', () => {
    expect(whyNot(her, KAPAA)).toBeNull();
    const wrong = { ...her, at: { ...HOME, wx: HOME.wx + 300 }, holds: true, still: 0, since: 0 };
    expect(whyNot({ ...wrong, dead: true }, 'b:nowhere.0')).toBe('dead');
    for (const no of ['b:nowhere.0', 'n:999999', 'b:hanalei-bay.0', 'b:kealia.1']) expect(whyNot(wrong, no), no).toBe('unknown');
    expect(whyNot(wrong, KAPAA)).toBe('notHere');
    expect(whyNot({ ...wrong, at: HOME }, KAPAA)).toBe('carrying');
    expect(whyNot({ ...wrong, at: HOME, holds: false }, KAPAA)).toBe('moving');
    expect(whyNot({ ...her, still: STILL_MS - 1 }, KAPAA)).toBe('moving');
    expect(whyNot({ ...her, since: AGAIN_MS - 1 }, KAPAA)).toBe('soon');
  });

  it('goes by 60 cm from a marked place or from her own nest, and nobody goes where she is', () => {
    const { at } = beaconOf(KEALIA)!, beside = (cm: number): WorldPoint => ({ ...at, wx: at.wx + cm });
    expect(whyNot({ ...her, at: beside(59) }, KAPAA)).toBeNull();
    expect(whyNot({ ...her, at: beside(59) }, 'n:0')).toBeNull();
    expect(whyNot({ ...her, at: beside(61) }, KAPAA)).toBe('notHere');
    expect(whyNot({ ...her, at: beside(59) }, KEALIA)).toBe('notHere');
    expect(whyNot(her, 'n:0')).toBe('notHere');
    expect([placeHere(HOME, 'n:0'), placeHere(beside(20), 'n:0'), placeHere(beside(200), 'n:0')]).toEqual(['n:0', KEALIA, null]);
  });

  it('is for the host to say: it turns her down in words, and she stays where she is', async () => {
    const [room, a] = await two(), words = refusals(a), was = { ...a.body!.at };
    await go(room, a, 'b:hanalei-bay.0', 300);
    await go(room, a, 'n:0', 300);
    a.link.grab(lies(a), HOLD);
    await room.run(300);
    await go(room, a, KAPAA, 300);
    a.link.drop();
    a.drive.push = 1;
    await room.run(300);
    await go(room, a, KAPAA, 300);
    a.drive.push = 0;
    expect(words).toEqual([NO_TRAVEL.unknown, NO_TRAVEL.notHere, NO_TRAVEL.carrying, NO_TRAVEL.moving]);
    expect(far(a.body!.at, was)).toBeLessThan(20);
    // Not a moment after standing still, and then she may.
    await room.run(500);
    await go(room, a, KAPAA, 300);
    expect(words.at(-1)).toBe(NO_TRAVEL.moving);
    await room.run(700);
    await go(room, a, KAPAA);
    expect(far(a.body!.at, beaconOf(KAPAA)!.at)).toBeLessThan(26);
    // And not back again at once.
    await room.run(2000);
    await go(room, a, 'n:0', 300);
    expect(words.at(-1)).toBe(NO_TRAVEL.soon);
    expect(words).toHaveLength(6);
    await room.run(AGAIN_MS);
    await go(room, a, 'n:0');
    expect(words).toHaveLength(6);
    expect(far(a.body!.at, HOME)).toBeLessThan(40);
  });

  it('is nobody who lies dead, nor one who has only just woken', async () => {
    const [room, a] = await two(), words = refusals(a);
    recordOf(room, 'p-anna').life.health = 0;
    await room.run(300);
    await go(room, a, KAPAA, 300);
    expect(far(a.body!.at, HOME)).toBeLessThan(40);
    await room.run(8000);
    expect(a.link.life.health).toBe(1);
    await go(room, a, KAPAA, 300);
    expect(words).toEqual(['', NO_TRAVEL.soon]);
  });
});

describe('a journey', () => {
  it('ends beside the place, nobody on top of anybody, and they see each other there and walk on', async () => {
    const [room, a, b] = await two(), heard: Happened[] = [], woken: boolean[] = [];
    b.link.happenings.on('travelled', (h) => heard.push(h));
    a.link.onWake((_, travelled) => woken.push(travelled));
    await go(room, b, KAPAA);
    expect(b.sees(a)).toBeUndefined();
    expect(a.sees(b)).toBeUndefined();
    await go(room, a, KAPAA);
    const place = beaconOf(KAPAA)!.at, between = far(a.body!.at, b.body!.at);
    for (const p of [a, b]) {
      expect(far(p.body!.at, place)).toBeGreaterThan(7.9);
      expect(far(p.body!.at, place)).toBeLessThan(25.1);
    }
    expect(between).toBeGreaterThan(2);
    expect(far(b.sees(a)!.at, a.body!.at)).toBeLessThan(0.05);
    expect(far(a.sees(b)!.at, b.body!.at)).toBeLessThan(0.05);
    expect(woken).toEqual([true]);
    expect(heard).toEqual([{ what: 'travelled', who: b.link.me, from: 'n:0', to: KAPAA }, { what: 'travelled', who: a.link.me, from: 'n:0', to: KAPAA }]);
    a.drive.push = 1;
    await room.run(3000);
    expect([a.corrections, b.corrections]).toEqual([0, 0]);
    expect(far(a.body!.at, place)).toBeGreaterThan(15);
  });

  it('changes nothing about her: no way walked or flown, nothing learned, eaten or grown, and no quest lost', async () => {
    const [room, a] = await two(), hers = recordOf(room, 'p-anna'), passed: number[] = [];
    const { quests } = room.host as unknown as { quests: { pass: (h: unknown, p: { walked: number; flown: number }) => void } };
    quests.pass = (h, { walked, flown }) => { if (h === hers) passed.push(walked + flown); };
    Object.assign(hers.life, { level: 3, xp: 12, growth: 0.5, food: 0.6, health: 0.8 });
    hers.profile.quests.push({ id: 'first-drink', revision: 1, nest: 'n:0', done: 0, status: 'open', counted: [] });
    const was = structuredClone(hers.life), done = structuredClone(hers.profile), saves = room.host.mustSave;
    await go(room, a, KAPAA, 1500);
    expect(hers.life).toMatchObject({ level: 3, xp: 12, firsts: was.firsts, home: 'n:0' });
    expect(hers.life.food).toBeCloseTo(was.food, 2);
    // She mends as she does anywhere.
    expect(hers.life.health - was.health).toBeLessThan(0.01);
    // But that it was one adds up.
    expect(hers.profile).toEqual({ ...done, tally: { ...done.tally, journeys: 1 } });
    expect(passed.length).toBeGreaterThan(20);
    expect(passed.reduce((x, y) => x + y, 0)).toBeLessThan(0.1);
    // Written down for where she is now, and because the first of them is an achievement.
    expect(room.host.mustSave).toBe(saves + 2);
  });

  it('is over for those she leaves at once, not when her phone has loaded the other place', async () => {
    const [room, a, b] = await two();
    expect(b.sees(a)).toBeDefined();
    // Her phone is still at it: nothing is heard of where she stands.
    a.frame = () => a.link.update(null, 1);
    await go(room, a, KAPAA, 600);
    expect(b.sees(a)).toBeUndefined();
    expect(b.link.status.players).toBe(2);
  });

  it('home ends in the nursery', async () => {
    const [room, a] = await two();
    await go(room, a, KEALIA);
    await room.run(AGAIN_MS);
    await go(room, a, 'n:0');
    expect(Math.min(...[0, 1, 2].map((i) => far(a.body!.at, wakeSpot(i, 1))))).toBeLessThan(0.1);
  });

  it('with the connection gone in the middle ends where the host says, once', async () => {
    // Cut off before she asks, before she hears of it, and when she has heard.
    for (const cut of ['before', 'between', 'after'] as const) {
      const [room, a, b] = await two(), woken: boolean[] = [];
      a.link.onWake((_, travelled) => woken.push(travelled));
      if (cut === 'before') a.breakWire();
      a.link.ask({ ask: 'travel', to: KAPAA });
      // What she said gets there, but nothing comes back.
      if (cut === 'between') {
        a.wires.at(-1)!.far.pump(room.t);
        a.breakWire();
      }
      if (cut === 'after') {
        await room.run(100);
        a.breakWire();
      }
      await room.run(6000);
      expect(a.link.status.state).toBe('online');
      const there = cut !== 'before';
      expect(woken, cut).toEqual(there ? [true] : []);
      expect(far(a.body!.at, there ? beaconOf(KAPAA)!.at : HOME), cut).toBeLessThan(40);
      a.drive.push = 1;
      await room.run(2000);
      expect(a.corrections, cut).toBe(0);
      expect(b.sees(a) === undefined, cut).toBe(there);
    }
  });

  it('goes on after the server has started anew before her phone had said how high it is there', async () => {
    const [room, a] = await two();
    a.frame = () => a.link.update(null, 1);
    await go(room, a, KAPAA, 200);
    room.restart(room.host.save(room.t));
    await room.run(6000);
    expect(a.link.status.state).toBe('online');
    // It is six hundred metres higher there.
    let said = 0;
    a.frame = () => {
      said += 1;
      a.link.update({ at: a.body!.at, height: 60_000, up: v3(0, 1, 0), forward: v3(0, 0, 1), mode: 'surface', speed: 0 }, 1);
    };
    await room.run(1000);
    expect(said).toBeGreaterThan(30);
    expect(a.corrections).toBe(0);
    expect(far(a.body!.at, beaconOf(KAPAA)!.at)).toBeLessThan(26);
  });

  it('has room for four times as many as a world holds', () => {
    const spots = Array.from({ length: ARRIVALS }, (_, i) => arrivalSpot(beaconOf(KAPAA)!, i));
    expect(ARRIVALS).toBe(256);
    for (const [i, s] of spots.entries()) {
      expect(far(s, beaconOf(KAPAA)!.at)).toBeGreaterThan(7.99);
      expect(far(s, beaconOf(KAPAA)!.at)).toBeLessThan(25.01);
      for (const o of spots.slice(0, i)) expect(far(s, o)).toBeGreaterThan(2.4);
    }
  });
});

describe('on her phone', () => {
  const start = async (): Promise<{ room: Room; a: Phone; life: MyLife; clock: { t: number } }> => {
    const [room, a] = await two(), clock = { t: 0 };
    const life = new MyLife(a.link as unknown as WorldLink, newBody('worker', a.body!.at, 0), () => clock.t);
    return { room, a, life, clock };
  };

  it('she is on her way until the ground is there, and it is no death', async () => {
    const { room, a, life, clock } = await start();
    expect([life.down, life.journey]).toEqual([false, null]);
    await go(room, a, KAPAA, 300);
    expect(life.down).toBe(true);
    expect(life.end).toBeNull();
    expect(life.journey).toEqual({ to: KAPAA, share: 0 });
    let share = 0.3;
    const wakes = (): WorldPoint | null => {
      clock.t += 16;
      life.update(0.016, false);
      return life.wakes(() => share);
    };
    expect(wakes()).toBeNull();
    expect(life.journey).toEqual({ to: KAPAA, share: 0.3 });
    // The bar never goes back.
    share = 0.2;
    expect(wakes()).toBeNull();
    expect(life.journey?.share).toBe(0.3);
    share = 1;
    expect([wakes(), wakes()]).toEqual([null, null]);
    const at = wakes();
    expect(far(at!, beaconOf(KAPAA)!.at)).toBeLessThan(26);
    expect([life.down, life.journey, life.end, life.news()]).toEqual([false, null, null, '']);
    life.dispose();
  });

  it('she is put down after 25 seconds whatever is there, but time with the game put away doesn’t count', async () => {
    const { room, a, life, clock } = await start();
    await go(room, a, KAPAA, 300);
    // Ten minutes in a pocket.
    clock.t += 600_000;
    let seconds = 0;
    while (life.wakes(() => 0.5) === null && seconds < 60) {
      clock.t += 100;
      seconds += 0.1;
    }
    expect(seconds).toBeGreaterThan(23.5);
    expect(seconds).toBeLessThan(25.5);
    life.dispose();
  });
});
