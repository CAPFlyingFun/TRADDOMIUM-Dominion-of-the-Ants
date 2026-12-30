/** Bringing a seed home: real seeds from round the real nest, laid down in its store with the game's own carrying, and what the host and the others make of it. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { setOrigin, toLocal } from '../../src/engine/world/origin';
import { isPlenty } from '../../src/game/aim/around';
import type { AntView } from '../../src/game/ants/AntView';
import { newBody, poseOf, type AntBody } from '../../src/game/ants/body';
import { ANT_KIND_IDS, bodyLength, type AntKindId } from '../../src/game/ants/kinds';
import { square } from '../../src/game/ants/turn';
import { Loads } from '../../src/game/carry/Loads';
import type { Gauge } from '../../src/game/carry/team';
import { mostFor } from '../../src/game/carry/weight';
import { clearCockpit, cockpit } from '../../src/game/controls/cockpit';
import { GroundDetail } from '../../src/game/ground/GroundDetail';
import { loadOf, type Load, type Place } from '../../src/game/ground/load';
import { GroundLook } from '../../src/game/ground/look';
import { CombinedSurface, newHit } from '../../src/game/ground/surface';
import { nameOf, spanOf } from '../../src/game/ground/thingName';
import { CRUMBS, LOOK } from '../../src/game/ground/things';
import type { Happened } from '../../src/game/life/happenings';
import { Nest } from '../../src/game/nest/Nest';
import { roomOf, type RoomName } from '../../src/game/nest/plan';
import { HOME, HOME_FACES, HOME_SEED } from '../../src/game/nest/site';
import { Host } from '../../src/game/net/Host';
import { HostedLink } from '../../src/game/net/HostedLink';
import { localWire } from '../../src/game/net/loopback';
import { toWire, type WirePose } from '../../src/game/net/pose';
import type { Profile, QuestState } from '../../src/game/quest/profile';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { copy, cross, v3 } from '../../src/game/vec';
import { testIsland, type TestIsland } from './groundIsland';
import { settle, OUTSIDE } from './netRig';

vi.setConfig({ testTimeout: 60_000 });

let island: TestIsland;
beforeAll(() => { island = testIsland(); }, 60_000);

const FRAME = 1 / 60, BELONGS = 'Lay it down in the food store';

/** One phone: its ground, its nest and its carrying. Only the picture of the ant is left out: where her mouth is is worked out from her measures. */
class Phone {
  readonly detail = new GroundDetail({ baseHeight: island.baseHeight, habitatAt: island.habitatAt, look: new GroundLook() });
  readonly nest: Nest;
  readonly surface = new CombinedSurface(this.detail, this.detail);
  readonly link: HostedLink;
  readonly body: AntBody;
  readonly loads: Loads;
  readonly heard: Happened[] = [];
  readonly words: string[] = [];

  constructor(readonly world: World, readonly player: string, readonly kind: AntKindId) {
    const { design, host } = world, now = (): number => world.t;
    this.nest = new Nest(HOME, design, HOME_SEED, HOME_FACES);
    this.detail.setNest(this.nest);
    this.link = new HostedLink({ identity: { playerId: player, name: player, kind }, settings: { ...OUTSIDE, nestDesign: design }, solo: true, now, random: () => 0.5, dial: () => localWire(host, now) });
    for (const what of ['delivered', 'finished'] as const) this.link.happenings.on(what, (h) => this.heard.push(h));
    this.body = newBody(kind, HOME, this.detail.heightAt(HOME));
    this.loads = new Loads(this.detail, this.link, { body: this.body, view: this.viewOf(this.body) }, (id) => {
      const other = world.phones.find((p) => p.link.me === id);
      return other === undefined ? null : this.viewOf(other.body);
    });
  }

  private viewOf(body: AntBody): AntView {
    const g = gaugeOf(body), x = v3();
    const mouth = (out: THREE.Matrix4): boolean => {
      const { up, forward, at, height } = body, l = toLocal(at), ahead = g.neck + g.jaw;
      cross(x, up, forward);
      out.makeBasis(new THREE.Vector3(x.x, x.y, x.z), new THREE.Vector3(up.x, up.y, up.z), new THREE.Vector3(forward.x, forward.y, forward.z));
      out.setPosition(l.lx + forward.x * ahead + up.x * g.height, height + forward.y * ahead + up.y * g.height, l.lz + forward.z * ahead + up.z * g.height);
      return true;
    };
    return { mouth, gauge: () => gaugeOf(body), kind: body.kind, get growth() { return body.growth; } } as unknown as AntView;
  }

  /** Stands her on whatever is under a height, looking some way round. */
  stand(at: WorldPoint, from: number, turn: number): void {
    const { body, surface } = this, hit = newHit();
    body.at = at;
    body.height = surface.groundAt(at, from);
    copy(body.up, surface.nearest(at, body.height, hit).normal);
    square(Object.assign(body.forward, { x: Math.sin(turn), y: 0, z: Math.cos(turn) }), body.up, v3(0, 0, 1));
    // She was carried there by a test and hasn't walked, and the host is to think nothing of it.
    const member = (this.world.host as unknown as { members: Map<string, { pose: WirePose; footing: WirePose }> }).members.get(this.player)!;
    for (const pose of [member.pose, member.footing]) toWire(poseOf(body), body.growth, pose);
  }

  /** In a room of the nest, so far from its middle that way, and with her face to the wall. */
  async goIn(name: RoomName, out: number, turn: number): Promise<void> {
    const room = roomOf(this.nest.plan, name), { wx, wz } = HOME;
    this.stand(world(wx + room.at.x + Math.sin(turn) * out, wz + room.at.z + Math.cos(turn) * out), this.nest.base + room.at.y, turn);
    await this.world.run(0.1);
  }

  frame(): void {
    const { link, loads, body, detail, surface } = this, settings = link.settings.now;
    body.growth = link.life.growth;
    detail.update(body.at, body.height, FRAME, bodyLength(body, settings));
    loads.step(FRAME, settings, this.world.phones.filter((p) => p !== this).map((p) => ({ id: p.link.me, name: '', color: '#ffffff', kind: p.kind, growth: p.body.growth, pose: poseOf(p.body) })), surface);
    link.update(poseOf(body), body.growth);
    loads.update(FRAME, settings, true);
    const said = loads.news();
    if (said !== '') this.words.push(said);
  }

  /** The seed is in her jaws. Tries it from all round, as somebody would who finds a stem in the way. */
  async fetch(seed: Load): Promise<void> {
    const g = gaugeOf(this.body), { wx, wz, height } = seed.home;
    for (let i = 0; i < 12 && this.loads.carrying === ''; i += 1) {
      const turn = (i * Math.PI) / 6, back = g.neck + g.jaw + seed.size * 0.8;
      this.stand(world(wx - Math.sin(turn) * back, wz - Math.cos(turn) * back), height + 1, turn);
      await this.world.run(0.2);
      if (this.loads.press(this.link.settings.now) === '') await this.world.run(0.6);
      if (this.loads.carrying !== '' && this.loads.carrying !== 'seed') {
        this.loads.press(this.link.settings.now);
        await this.world.run(0.4);
      }
    }
    expect(this.loads.carrying, `${this.kind} with ${seed.name}`).toBe('seed');
  }

  async layDown(): Promise<void> {
    await this.world.run(FRAME * 2);
    expect(this.loads.press(this.link.settings.now)).toBe('');
    await this.world.run(0.6);
    // It falls and may roll on for a little, and in the end it lies there.
    for (let i = 0; i < 45 && this.rolls; i += 1) await this.world.run(0.1);
    expect(this.rolls).toBe(false);
  }

  /** A step up to where that has rolled to, if it has. */
  async after({ name }: Load): Promise<void> {
    const { at, load } = this.detail.lying.lying.get(name)!, g = gaugeOf(this.body), back = g.neck + g.jaw + load.size * 0.8;
    for (let i = 0; i < 12 && this.loads.state !== 'ready'; i += 1) {
      const turn = (i * Math.PI) / 6;
      this.stand(world(at.wx - Math.sin(turn) * back, at.wz - Math.cos(turn) * back), at.height + 0.5, turn);
      await this.world.run(0.2);
    }
  }

  /** Something she let go of is still on its way. */
  get rolls(): boolean {
    return (this.loads as unknown as { rolling: ReadonlyMap<string, unknown> }).rolling.size > 0;
  }

  get stocked(): QuestState {
    return this.link.profile.quests.find((q) => q.id === 'stock-the-nursery') as QuestState;
  }
}

class World {
  t = 1000;
  readonly host: Host;
  readonly phones: Phone[] = [];
  constructor(readonly design = 1, bornAs = 0) {
    setOrigin(HOME);
    this.host = new Host(this.t, { alone: false, bornAs });
  }

  async join(player: string, kind: AntKindId): Promise<Phone> {
    const p = new Phone(this, player, kind);
    this.phones.push(p);
    await settle();
    // Bringing three seeds home is a lesson of the tutorial anthill now, and whoever had begun it before there was one finishes it at home.
    const her = (this.host as unknown as { members: Map<string, { profile: Profile; profileNews: string }> }).members.get(player)!;
    her.profile.quests.push({ id: 'stock-the-nursery', revision: 1, nest: 'n:0', done: 0, status: 'open', counted: [] });
    her.profileNews = 'now';
    await this.run(0.3);
    return p;
  }

  async run(seconds: number): Promise<void> {
    for (let i = 0; i < Math.round(seconds / FRAME); i += 1) {
      this.t += FRAME * 1000;
      for (const p of this.phones) p.frame();
      if (i % 3 === 0) this.host.step(this.t);
      await settle();
    }
  }
}

/** About as the models have it, for how long she is. */
function gaugeOf(body: AntBody): Gauge {
  const length = bodyLength(body, DEFAULT_SETTINGS);
  return { length, height: length * 0.21, neck: length * 0.25, jaw: length * 0.22 };
}

/** Seeds outside the mound that somebody could lift, the nearest first. */
function seedsFor(phone: Phone): Load[] {
  const { detail: { lying }, body } = phone, span = spanOf(CRUMBS), most = mostFor(body, DEFAULT_SETTINGS), out: { far: number; load: Load }[] = [];
  for (let iz = Math.floor((HOME.wz - 120) / span); iz <= Math.floor((HOME.wz + 120) / span); iz += 1) {
    for (let ix = Math.floor((HOME.wx - 120) / span); ix <= Math.floor((HOME.wx + 120) / span); ix += 1) {
      const sq = lying.square(CRUMBS, ix, iz);
      for (let i = 0; i < sq.count; i += 1) {
        const load = loadOf(sq, i, nameOf(CRUMBS, ix, iz, i)), far = load === null ? 0 : Math.hypot(load.home.wx - HOME.wx, load.home.wz - HOME.wz);
        if (load !== null && load.look === LOOK.seed && load.mg <= most && far > 34) out.push({ far, load });
      }
    }
  }
  return out.sort((a, b) => a.far - b.far).map((s) => s.load);
}

/** Where a thing lies on this phone, from the middle of the nest at the height the ground had there. */
function lies(phone: Phone, name: string): { x: number; y: number; z: number } {
  const { wx, height, wz } = phone.detail.lying.lying.get(name)!.at;
  return { x: wx - HOME.wx, y: height - phone.nest.base, z: wz - HOME.wz };
}

describe('a hatchling of every kind, in every sort of nest', () => {
  for (const kind of ANT_KIND_IDS) {
    it(`${kind}: three seeds laid down in the store are three, they lie there to be seen, and that is the quest`, async () => {
      for (const design of [1, 2, 3]) {
        const w = new World(design), her = await w.join('p-anna', kind), seeds = seedsFor(her), store = roomOf(her.nest.plan, 'food');
        expect(seeds.length, 'seeds she can lift').toBeGreaterThan(5);
        for (let i = 0; i < 3; i += 1) {
          await her.fetch(seeds[i]);
          // One in the middle, one on the way to the wall, and one with her head right against it.
          await her.goIn('food', [0, store.wide * 0.5, store.wide * 0.8][i], 1 + i * 2);
          await her.layDown();
          expect(her.stocked.done, `design ${design}, seed ${i + 1}`).toBe(i + 1);
          const at = lies(her, seeds[i].name);
          expect(Math.hypot(at.x - store.at.x, at.z - store.at.z)).toBeLessThan(store.wide);
          expect(Math.abs(at.y - store.floor)).toBeLessThan(1.2);
        }
        expect(her.stocked.status).toBe('done');
        expect(her.heard.filter((h) => h.what === 'finished')).toEqual([{ what: 'finished', who: her.link.me, quest: 'stock-the-nursery', xp: 100 }]);
        expect(her.words).not.toContain(BELONGS);
      }
    });
  }
});

describe('what lies in the store', () => {
  it('can be picked up and laid down somewhere better, by anybody, and is the nest’s all the while and counts once', async () => {
    const w = new World(), her = await w.join('p-anna', 'worker'), [one] = seedsFor(her), left = (): number => her.link.stock.left('n:0', her.link.worldMs());
    await her.fetch(one);
    await her.goIn('food', 0, 1);
    await her.layDown();
    await w.run(1);
    const was = { ...lies(her, one.name) }, stock = left(), after = her.heard.length;
    expect(her.link.things.get(one.name)).toMatchObject({ in: 'n:0' });
    expect(her.stocked.done).toBe(1);
    // It is offered, but no lesson hears of it.
    await her.after(one);
    expect(her.loads.state).toBe('ready');
    expect(her.loads.offers).toBe('');
    expect(her.loads.press(her.link.settings.now)).toBe('');
    await w.run(0.6);
    expect(her.loads.carrying).toBe('seed');
    expect(her.loads.moves).toBe(true);
    expect(her.loads.stores).toBe(false);
    expect(her.link.things.get(one.name)).toMatchObject({ in: 'n:0', by: [{ id: her.link.me }] });
    // Even if the game is closed now it isn't one more to be brought.
    expect(w.host.save(w.t)!.things!.find((t) => t.name === one.name)).toMatchObject({ in: 'n:0' });
    for (const [room, out] of [['food', 3], ['nursery', 1], ['food', 1]] as const) {
      await her.goIn(room, out, 3);
      await her.layDown();
      await w.run(1);
      expect(her.link.things.get(one.name), room).toMatchObject({ in: 'n:0' });
      expect(her.link.things.get(one.name)?.by).toBeUndefined();
      const now = lies(her, one.name);
      if (room === 'food' && out === 3) expect(Math.hypot(now.x - was.x, now.z - was.z)).toBeGreaterThan(1);
      if (room === 'food' && out === 1) break;
      await her.after(one);
      expect(her.loads.press(her.link.settings.now)).toBe('');
      await w.run(0.6);
      expect(her.loads.carrying).toBe('seed');
    }
    expect([her.stocked.done, left(), her.heard.length]).toEqual([1, stock, after]);
    expect(her.words).not.toContain(BELONGS);
    const other = await w.join('p-ben', 'soldier');
    await other.goIn('food', 1, 3);
    await w.run(1);
    await other.after(one);
    expect(lies(other, one.name).y).toBeCloseTo(lies(her, one.name).y, 2);
    expect(other.loads.state).toBe('ready');
  });

  it('comes after whatever hasn’t been handed in yet', async () => {
    const w = new World(), her = await w.join('p-anna', 'worker'), [one, two] = seedsFor(her);
    await her.fetch(one);
    await her.goIn('food', 0, 1);
    await her.layDown();
    await w.run(1);
    // The same way of letting go, in the nursery, and there it is a seed that lies about.
    await her.fetch(two);
    await her.goIn('nursery', 0, 1);
    await her.layDown();
    await w.run(1);
    expect(her.link.things.get(two.name)?.in).toBeUndefined();
    await her.after(two);
    expect(her.loads.state).toBe('ready');
    expect(her.loads.offers).toBe('seed');
  });

  it('comes down to where it lies without a jump when the host’s word comes', async () => {
    const w = new World(), her = await w.join('p-anna', 'worker'), [seed] = seedsFor(her);
    await her.fetch(seed);
    await her.goIn('food', 0, 1);
    const drawn = (): Place => ({ ...(her.loads as unknown as { whereIs(name: string): Place }).whereIs(seed.name) }), far = (p: Place, q: Place): number => Math.hypot(p.wx - q.wx, p.height - q.height, p.wz - q.wz);
    const from = drawn();
    let was = from, most = 0;
    her.loads.press(her.link.settings.now);
    for (let i = 0; i < 90; i += 1) {
      await w.run(FRAME);
      most = Math.max(most, far(drawn(), was));
      was = drawn();
    }
    expect(her.link.things.get(seed.name)).toMatchObject({ in: 'n:0', lies: true });
    expect(far(from, was)).toBeGreaterThan(0.05);
    // As fast as anything falls from so low, about 15 cm/s, and never faster.
    expect(most).toBeLessThan(0.25);
  });
});

describe('the button', () => {
  /** What she sees near her, for the button and the light alike. */
  const near = (one: Load | null): void => {
    cockpit.sees.near = one === null ? null : { sort: 'thing', name: one.name, title: 'Seed', at: v3(one.home.wx, one.home.height, one.home.wz), round: one.size, foe: '', food: '' };
  };
  afterEach(() => clearCockpit());
  /** She stands so far from a thing, with her jaws toward it. */
  const before = async (w: World, her: Phone, { home: { wx, wz, height }, size }: Load, gap: number): Promise<void> => {
    const g = gaugeOf(her.body), back = g.neck + g.jaw + size + gap;
    her.stand(world(wx, wz - back), height + 1, 0);
    await w.run(0.4);
  };

  it('gives her what it was lit for, though she has gone on a little since', async () => {
    const w = new World(), her = await w.join('p-anna', 'worker'), g = gaugeOf(her.body), [seed] = seedsFor(her), { now } = her.link.settings;
    near(seed);
    await before(w, her, seed, g.length * 0.3);
    expect([her.loads.state, her.loads.offers]).toEqual(['ready', 'seed']);
    // Step by step back, until it is just farther off than she reaches. For a moment the button is still there, and it takes the seed and nothing else.
    for (let i = 0; i < 12 && her.loads.offers !== ''; i += 1) {
      her.body.at = world(her.body.at.wx, her.body.at.wz - g.length * 0.08);
      await w.run(0.12);
    }
    expect([her.loads.state, her.loads.offers]).toEqual(['ready', '']);
    expect(her.loads.press(now)).toBe('');
    await w.run(0.6);
    expect(her.loads.carrying).toBe('seed');
  });

  it('gives her a seed her quest asks for although she has run right over it, and nothing once the button is out', async () => {
    for (const [late, has] of [[0.1, 'seed'], [0.9, '']] as const) {
      const w = new World(), her = await w.join('p-anna', 'worker'), g = gaugeOf(her.body), [seed] = seedsFor(her), { now } = her.link.settings;
      near(seed);
      her.loads.wantsSeed = true;
      await before(w, her, seed, g.length * 0.3);
      expect(her.loads.offers).toBe('seed');
      // At a march she is a centimetre and a half past it, and looks the other way.
      her.body.at = world(seed.home.wx, seed.home.wz + 1.5);
      await w.run(late);
      expect(her.loads.offers).toBe('');
      her.loads.press(now);
      await w.run(0.6);
      expect(her.loads.carrying, String(late)).toBe(has);
    }
  });

  it('isn’t lit for a crumb of soil while there is something better near, but one of its own takes one, and so does the crosshair right on the ground before her', async () => {
    const w = new World(), her = await w.join('p-anna', 'worker'), { now } = her.link.settings, [seed] = seedsFor(her);
    // Somewhere with soil in reach and nothing better.
    let soil: Load | null = null;
    near(null);
    for (let i = 0; i < 60 && soil === null; i += 1) {
      const at = world(HOME.wx + 40 + (i % 8) * 1.7, HOME.wz + 40 + Math.floor(i / 8) * 1.7);
      her.stand(at, her.detail.heightAt(at) + 1, 0.7);
      await w.run(0.35);
      const found = (her.loads as unknown as { found: { load: Load } | null }).found;
      if (her.loads.state === 'ready' && found !== null && isPlenty(found.load.look)) soil = found.load;
    }
    expect(soil).not.toBeNull();
    near(seed);
    await w.run(0.8);
    const picky = her.loads.state;
    // Whatever else there may be, it is no soil.
    expect(her.loads.offers === '' ? picky : 'ready').toBe(her.loads.offers === '' ? 'none' : picky);
    if (picky === 'none') {
      expect(her.loads.press(now)).toBe('');
      await w.run(0.6);
      expect(her.loads.state).toBe('full');
      her.loads.press(now);
      await w.run(0.8);
      cockpit.sees.on = { sort: 'spot', name: '', title: 'This spot', at: v3(soil!.home.wx, soil!.home.height, soil!.home.wz), round: 0.1, foe: '', food: '' };
      await w.run(0.4);
      expect(her.loads.state).toBe('ready');
    }
  });
});

describe('let go of anywhere else', () => {
  it('a seed isn’t brought home: she hears where it belongs in the nest, once, and nothing on top of it or outside', async () => {
    const w = new World(), her = await w.join('p-anna', 'worker'), seeds = seedsFor(her), store = roomOf(her.nest.plan, 'food');
    await her.fetch(seeds[0]);
    await her.goIn('queen', 3.5, 2);
    await her.layDown();
    expect(her.words).toEqual([BELONGS]);
    // On the mound, right over the store.
    await her.fetch(seeds[1]);
    const over = world(HOME.wx + store.at.x, HOME.wz + store.at.z);
    her.stand(over, her.detail.heightAt(over) + 1, 0);
    await her.layDown();
    // It may have rolled down its side, but it is on it and not in it.
    const { x, y, z } = lies(her, seeds[1].name);
    expect(her.nest.base + y).toBeGreaterThan(her.detail.heightAt(world(HOME.wx + x, HOME.wz + z)) - 0.05);
    await her.fetch(seeds[2]);
    await her.layDown();
    expect(her.words).toEqual([BELONGS]);
    expect(her.heard).toEqual([]);
    expect(her.stocked.done).toBe(0);
  });

  it('with her head to a wall it comes to lie on the floor before her, never on top of the mound', async () => {
    const w = new World(2), her = await w.join('p-anna', 'soldier'), seeds = seedsFor(her);
    let i = 0;
    for (const name of ['nursery', 'food', 'hall'] as const) {
      const room = roomOf(her.nest.plan, name);
      for (const turn of [0, 1.6, 3.2, 4.8]) {
        await her.fetch(seeds[i]);
        await her.goIn(name, room.wide * 0.88, turn);
        await her.layDown();
        expect(lies(her, seeds[i].name).y, `${name}, ${turn}`).toBeLessThan(room.at.y + room.high);
        i += 1;
      }
    }
    expect(her.stocked.done).toBe(3);
  });
});

describe('two of them', () => {
  it('carry one between them, and whoever lets go of it last in the store has brought it home, and nobody else', async () => {
    const w = new World(1, 1), a = await w.join('p-anna', 'worker'), b = await w.join('p-ben', 'worker'), [seed] = seedsFor(a);
    await a.fetch(seed);
    await a.goIn('food', 0, 1);
    // From the other side of it.
    const place = (a.loads as unknown as { whereIs(name: string): { wx: number; height: number; wz: number } }).whereIs(seed.name), g = gaugeOf(b.body), back = g.neck + g.jaw + 0.1;
    b.stand(world(place.wx + Math.sin(1) * back, place.wz + Math.cos(1) * back), place.height, 1 + Math.PI);
    await w.run(0.3);
    expect(b.loads.press(b.link.settings.now)).toBe('');
    await w.run(0.6);
    expect(a.link.things.get(seed.name)?.by).toHaveLength(2);
    await a.layDown();
    expect(a.heard).toEqual([]);
    expect(a.words).not.toContain(BELONGS);
    await b.layDown();
    for (const p of [a, b]) expect(p.heard.filter((h) => h.what === 'delivered')).toEqual([{ what: 'delivered', who: b.link.me, thing: seed.name, to: 'n:0' }]);
    expect([a.stocked.done, b.stocked.done]).toEqual([0, 1]);
  });
});
