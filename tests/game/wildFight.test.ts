/** A worm with a level in a real fight: the game's own insects, fight and host in one world, in simulated time. How long it takes, what it is called, what it pays, and who is there afterwards. */
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import type { CreatureSim } from '../../src/engine/creatures/CreatureSim';
import type { CreatureState } from '../../src/engine/creatures/state';
import { world } from '../../src/engine/world/coords';
import type { Habitat } from '../../src/engine/world/habitat';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { setOrigin, toLocal } from '../../src/engine/world/origin';
import type { AntBody } from '../../src/game/ants/body';
import { bodyLength } from '../../src/game/ants/kinds';
import { cockpit } from '../../src/game/controls/cockpit';
import type { Fighters, Wounded } from '../../src/game/fight/contract';
import { Fight, type Snag } from '../../src/game/fight/Fight';
import type { Holds } from '../../src/game/fight/Holds';
import { biteOf } from '../../src/game/fight/prey';
import type { Stock } from '../../src/game/forage/Stock';
import { CombinedSurface } from '../../src/game/ground/surface';
import { Insects } from '../../src/game/insects/Insects';
import { nameOf, WILD } from '../../src/game/insects/wild';
import type { Happened } from '../../src/game/life/happenings';
import { GRIP, HARVEST, type WorldSettings } from '../../src/game/settings';
import { set, v3 } from '../../src/game/vec';
import { calledOf, statsOf, xpOf } from '../../src/game/wild/numbers';
import type { Being } from '../../src/game/wild/contract';
import { groundHeight, Room, type Phone } from './netRig';

const meadow = { kind: 'shrubland', lake: 0, channel: false, slopeDegrees: 4 } as unknown as Habitat, bare = { solidsNear: () => [] }, FRAME = 1000 / 30;
const over: (() => void)[] = [];
afterEach(() => over.splice(0).forEach((end) => end()));

/** A world of her own on open ground, with nowhere for a worm to dig, and one worm lying beside her. */
class Field {
  readonly felled: Extract<Happened, { what: 'felled' }>[] = [];
  readonly laid: string[] = [];
  private constructor(readonly room: Room, readonly her: Phone, readonly insects: Insects, readonly fight: Fight) {}

  static async begin(settings: Partial<WorldSettings> = {}, fighters?: Fighters): Promise<Field> {
    const room = new Room({ alone: true, bornAs: 1 }), her = room.phone('p-her', { settings });
    await room.run(2500);
    const { link } = her, laid: string[] = [];
    setOrigin(her.body!.at);
    const insects = new Insects({
      seed: WORLD_SEED, rung: 'medium', loadModel: async (_path, standIn) => Object.assign(standIn(), { userData: { isPlaceholder: true } }), groundAt: groundHeight, normalAt: () => ({ nx: 0, ny: 1, nz: 0 }), habitatAt: () => meadow, plantsOf: () => [],
      weather: () => ({ rainMmHr: 0, windX: 0, windZ: 0, night: false }), still: new CombinedSurface({ heightAt: groundHeight }, bare), lying: new CombinedSurface({ heightAt: () => -1e9 }, bare), nest: () => ({ at: world(0, 0), radius: 30 }), dotsAt: () => 100, bump: () => {},
      who: { get changes() { return link.wild.changes; }, generationOf: (name) => link.wild.generationOf(name), isIn: (name) => link.wild.isIn(name, link.worldMs()) }, settings: () => link.settings.now,
    });
    await insects.ready();
    const fight = new Fight({
      insects, link, scene: new THREE.Scene(), baseHeight: groundHeight, detail: { heightAt: groundHeight, still: bare } as never, home: { nest: { under: () => true } } as never, carcasses: { remains: [], lay: ({ name }: { name: string }) => laid.push(name) } as never, fighters,
    });
    const field = new Field(room, her, insects, fight);
    Object.assign(field, { laid });
    link.happenings.on('felled', (h) => field.felled.push(h));
    over.push(() => { fight.dispose(); insects.dispose(); cockpit.abilities.still('bite'); });
    // The first look round, and then they are all made.
    await field.run(0.2);
    return field;
  }

  get worms(): CreatureState[] {
    return this.insects.about.filter((c) => c.species === 'earthworm');
  }

  /** One the engine has, near enough to be about or not. */
  one(id: string): CreatureState | null {
    return (this.insects as unknown as { sims: readonly CreatureSim[] }).sims[0].creature(id);
  }

  who(c: { readonly id: string }): Being {
    return this.her.link.wild.who(nameOf(c.id)!, this.her.link.settings.now)!;
  }

  /** So many seconds. `beside`: this worm lies across where she stands, and she stays there, whatever it does. `until`: no longer than that. `each`: once a frame, after the fight. */
  async run(seconds: number, { beside = null, bites = false, until = () => false, each = () => {}, snag = null }: { beside?: string | null; bites?: boolean; until?: () => boolean; each?: () => void; snag?: Snag | null } = {}): Promise<number> {
    const { room, her, insects, fight } = this, body = her.body as AntBody, { at, height } = body, length = bodyLength(body, her.link.settings.now), { abilities } = cockpit;
    if (bites) abilities.press('bite');
    let t = 0;
    for (; t < seconds && !until(); t += FRAME / 1000) {
      await room.run(FRAME);
      Object.assign(body, { at, height, mode: 'surface', stamina: 1, spent: false });
      set(body.velocity, 0, 0, 0);
      const worm = beside === null ? null : this.one(beside);
      if (worm !== null && !insects.worms.led.has(worm.id)) Object.assign(worm, { at: world(at.wx - 4, at.wz), height: groundHeight(at), heading: -Math.PI / 2, behaviour: 'surface', behaviourUntilS: 1e9, target: null, tier: 'full' });
      abilities.step(FRAME / 1000, body, her.link.settings.now, her.link.life);
      const mouth = toLocal(at);
      fight.update({ body, length, dt: FRAME / 1000, idle: false, snag: () => snag, view: { mouth: (m: THREE.Matrix4) => { m.makeTranslation(mouth.lx, height, mouth.lz); return true; } } as never });
      each();
      insects.update({ passers: [{ at, height, length, speed: 0 }], eye: at, eyeHeight: height + 2, dt: FRAME / 1000 });
    }
    if (bites) { abilities.letGo('bite'); abilities.still('bite'); }
    return t;
  }

  /** Bites this one until it is dead. How often she had to, and how long it took, s. */
  async bringsDown(id: string): Promise<{ readonly bites: number; readonly seconds: number }> {
    await this.run(2, { beside: id });
    const { abilities } = cockpit, before = abilities.now('bite').landed, many = this.felled.length;
    const seconds = await this.run(90, { beside: id, bites: true, until: () => this.felled.length > many });
    return { bites: abilities.now('bite').landed - before, seconds };
  }

  /** Nothing is left of what lies there. */
  eatUp(name: string): void {
    const { stock } = (this.room.host as unknown as { keeper: { stock: Stock } }).keeper;
    this.her.link.stock.put(stock.take(name, 1e4, this.room.host.worldMs(this.room.t)));
  }
}

describe('a worm of level 1 and one of level 50', () => {
  it('are called what they are, take as many bites as they have health for, and pay the same for each', async () => {
    const seen: { level: number; bites: number; each: number; seconds: number }[] = [];
    for (const level of [1, 50]) {
      // One that is slower to make up its mind, so that she has the time to bring it down by herself.
      const field = await Field.begin({ wildLowest: level, wildHighest: level, wormReaction: 0.2 }), [worm] = field.worms, who = field.who(worm), { health = 0 } = statsOf(who), bite = biteOf(field.her.body!);
      expect(who.level).toBe(level);
      expect(who.size * WILD.earthworm.lengthMm).toBeCloseTo(worm.lengthMm, 9);
      let shown: unknown = null;
      const { bites, seconds } = await field.bringsDown(worm.id);
      shown = field.fight.now;
      expect(shown).toEqual({ name: `Earthworm · level ${level}`, health: 0, most: Math.round(health) });
      expect(bites).toBe(Math.ceil(Math.round(health) / bite));
      expect(field.felled).toEqual([expect.objectContaining({ prey: who.name, xp: Math.round(xpOf(who)), why: 'own' })]);
      seen.push({ level, bites, each: health / who.size, seconds });
      expect(field.felled[0].xp / health).toBeCloseTo(80 / 150, 1);
    }
    const [low, high] = seen;
    // Of one size it is just so much more: 49 points at one percent.
    expect(low.each).toBeCloseTo(150, 6);
    expect(high.each / low.each).toBeCloseTo(1.49, 6);
    expect(high.seconds).toBeGreaterThan(5);
  }, 120_000);
});

describe('an animal of hers that has struck a worm', () => {
  it('has begun a fight of hers: she sees how it goes, whoever goes with her knows of it, and what is left lies there', async () => {
    const field = await Field.begin({ wormReaction: 0.2 }), [worm, other] = field.worms, who = field.who(worm), most = Math.round(statsOf(who).health!), { link } = field.her;
    await field.run(2, { beside: worm.id });
    expect(field.fight.hunt).toBeNull();
    field.fight.helped(who.name, 30, 'o:1');
    await field.run(0.1, { beside: worm.id });
    expect(field.fight.now).toMatchObject({ name: calledOf(who), most, health: Math.ceil(most - 30) });
    expect(field.fight.hunt?.prey).toBe(who.name);
    // One fight at a time: this one doesn't become hers besides.
    field.fight.helped(field.who(other).name, 30, 'o:1');
    expect(field.fight.foeName).toBe(who.name);
    field.fight.helped(who.name, 1e5, 'o:1');
    await field.run(4, { beside: worm.id });
    expect(field.laid).toEqual([who.name]);
    expect(link.wild.isIn(who.name, link.worldMs())).toBe(false);
  }, 60_000);
});

describe('who is there afterwards', () => {
  it('nobody, until its time is up and nothing is left of it, and then somebody else: that one is paid for anew, and the first never again', async () => {
    const field = await Field.begin({ wormReaction: 0.2, wildWait: 0.1 }), [worm] = field.worms, { name } = field.who(worm), first = field.who(worm), { link } = field.her;
    await field.bringsDown(worm.id);
    await field.run(3);
    expect(field.laid).toEqual([name]);
    expect([field.insects.find(worm.id), link.wild.isIn(name, link.worldMs())]).toEqual([null, false]);
    // Said again, it is still dead, and one that comes later isn't there yet.
    for (const generation of [0, 1]) link.ask({ ask: 'fell', prey: name, generation });
    await field.run(100);
    expect(field.felled).toHaveLength(1);
    // A minute and a half is over, but it still lies there.
    expect([field.insects.find(worm.id), link.wild.generationOf(name)]).toEqual([null, 0]);
    field.eatUp(name);
    await field.run(8);
    // It lives somewhere else in the square, too far off to be about, and the engine has it there all the same.
    const next = field.one(worm.id)!, who = field.who(next);
    expect([next.generation, who.generation]).toEqual([1, 1]);
    expect(who.size).not.toBe(first.size);
    expect(who.size * WILD.earthworm.lengthMm).toBeCloseTo(next.lengthMm, 9);
    // The host goes by the same one, and pays for it.
    await field.bringsDown(worm.id);
    expect(field.felled.map((h) => h.xp)).toEqual([Math.round(xpOf(first)), Math.round(xpOf(who))]);
  }, 180_000);

  it('the same one, as hurt as it still is, when it got away or she did', async () => {
    const field = await Field.begin({ wildWait: 0.1 }), [worm] = field.worms, who = field.who(worm), { link } = field.her, most = Math.round(statsOf(who).health!), { abilities } = cockpit;
    await field.run(2, { beside: worm.id });
    const before = abilities.now('bite').landed;
    await field.run(6, { beside: worm.id, bites: true, until: () => abilities.now('bite').landed - before >= 4 });
    const left = most - (abilities.now('bite').landed - before) * biteOf(field.her.body!);
    expect(field.fight.now).toMatchObject({ name: calledOf(who), most, health: Math.ceil(left) });
    // The host has counted along, bite by bite.
    await field.run(0.2);
    expect((field.room.host as unknown as { wild: typeof link.wild }).wild.leftOf(who.name, link.worldMs())).toBeCloseTo(left / most, 1);
    // Let be, it is off as soon as it can.
    await field.run(30, { until: () => field.insects.find(worm.id) === null });
    await field.run(1);
    expect([field.insects.find(worm.id), link.wild.isIn(who.name, link.worldMs()), field.felled]).toEqual([null, false, []]);
    const share = link.wild.leftOf(who.name, link.worldMs());
    expect(share).toBeCloseTo(left / most, 1);
    // She goes home and sleeps on it: the world is saved and opened again, and it is still down there.
    const kept = JSON.parse(JSON.stringify(field.room.host.save(field.room.t))) as { wild: unknown[] };
    expect(kept.wild).toEqual([{ name: who.name, generation: 0, left: expect.closeTo(share, 2), at: expect.any(Number), until: expect.any(Number) }]);
    await field.run(95);
    const back = field.insects.find(worm.id)!;
    expect([back.generation, field.who(back)]).toEqual([0, who]);
    // A twentieth of it comes back in a minute and a half.
    expect(link.wild.leftOf(who.name, link.worldMs())).toBeGreaterThan(share + 0.03);
    expect(link.wild.leftOf(who.name, link.worldMs())).toBeLessThan(share + 0.09);
    await field.run(2, { beside: worm.id });
    await field.run(3, { beside: worm.id, bites: true, until: () => field.fight.now !== null });
    expect(field.fight.now!.health).toBeLessThan(most * (share + 0.09));
    expect(field.fight.now!.most).toBe(most);
  }, 180_000);

  it('and nobody hangs on it any more: a nestmate who did is off it when it is gone, and all its places are free when it is back', async () => {
    // A quick one: it is off before it has shaken anybody off.
    const field = await Field.begin({ wildWait: 0.1, wormReaction: 2 }), [worm] = field.worms, her = field.her.body!, length = bodyLength(her, field.her.link.settings.now), { holds } = field.fight as unknown as { holds: Holds }, MATE = 'c:n:0:1';
    const mate = { ...her, up: { ...her.up }, forward: { ...her.forward }, velocity: { x: 0, y: 0, z: 0 } } as AntBody, at = { at: her.at, height: her.height };
    let place = -1, holding = false;
    await field.run(2, { beside: worm.id });
    // It finds no way into the ground here, so it is off as soon as it has thrown itself about, whoever hangs on it.
    const gone = (): boolean => place >= 0 && field.fight.now === null;
    await field.run(20, { beside: worm.id, bites: true, until: () => field.fight.now !== null });
    await field.run(20, { until: gone, each: () => {
      const { hunt } = field.fight;
      if (hunt === null) return;
      Object.assign(mate, { mode: 'surface', stamina: 1 }, place < 0 ? at : {});
      hunt.cling(mate, MATE, length, FRAME / 1000);
      holding = holds.at(MATE) !== undefined;
      place = holds.at(MATE)?.place ?? place;
    } });
    // In the last frame it was there she still hung on it.
    expect([gone(), holding, field.felled]).toEqual([true, true, []]);
    expect(holds.at(MATE)).toBeUndefined();
    for (const other of [place - 1, place, place + 1]) expect(holds.isFree({ id: worm.id, place: other }, 'c:n:0:2')).toBe(true);
  }, 60_000);
});

describe('with a spider’s web about', () => {
  it('her jaws are for a thread when nobody is before her, and the big button with them', async () => {
    const field = await Field.begin(), { fight } = field, body = field.her.body!, points: number[] = [], snag: Snag = { at: v3(body.at.wx, body.height + 1, body.at.wz), bites: (p) => points.push(p) };
    expect(fight.targets).toBe(false);
    await field.run(0.1, { snag });
    expect([fight.targets, cockpit.abilities.now('bite').near, points]).toEqual([true, true, []]);
    await field.run(2, { snag, bites: true });
    expect(points.length).toBeGreaterThan(2);
    expect(new Set(points)).toEqual(new Set([biteOf(body)]));
    // It is nobody's fight.
    expect([fight.now, fight.fought > 1]).toEqual([null, true]);
    await field.run(0.1);
    expect([fight.targets, cockpit.abilities.now('bite').near]).toEqual([false, false]);
    // Before an animal they are for that.
    const [worm] = field.worms, bitten = points.length;
    await field.run(20, { beside: worm.id, snag, bites: true, until: () => fight.now !== null });
    expect([fight.now === null, points.length - bitten < 3]).toEqual([false, true]);
  }, 60_000);

  it('whoever hangs on an animal lets go of it when silk is thrown round her, and can’t take hold again at once', async () => {
    const field = await Field.begin({ wormReaction: 60 }), { fight } = field, [worm] = field.worms, her = field.her.body!, length = bodyLength(her, field.her.link.settings.now), { holds } = fight as unknown as { holds: Holds }, MATE = 'c:n:0:1';
    const mate = { ...her, up: { ...her.up }, forward: { ...her.forward }, velocity: { x: 0, y: 0, z: 0 } } as AntBody, at = { at: her.at, height: her.height };
    const clings = (): boolean => { Object.assign(mate, { mode: 'surface', stamina: 1 }, holds.at(MATE) === undefined ? at : {}); return fight.hunt?.cling(mate, MATE, length, FRAME / 1000) === true; };
    await field.run(2, { beside: worm.id });
    await field.run(20, { beside: worm.id, bites: true, until: () => fight.now !== null });
    await field.run(5, { until: () => holds.at(MATE) !== undefined, each: clings });
    expect(fight.hangsOn(MATE)).toBe(nameOf(worm.id));
    fight.wrapped(MATE);
    fight.wrapped('c:n:0:2');
    expect([fight.hangsOn(MATE), clings()]).toEqual([null, false]);
    let first = 0, s = 0;
    await field.run(GRIP.dazed + 3, { until: () => first > 0, each: () => { s += FRAME / 1000; if (clings() && holds.at(MATE) !== undefined) first = s; } });
    expect(first).toBeGreaterThan(GRIP.dazed - 0.1);
  }, 60_000);
});

describe('one she is at, when another animal gives it the rest', () => {
  it('is told to the host all the same, and only once', async () => {
    const NAME = 'i:stag-beetle:0.0.1', it = { size: 1, most: 100, health: 100, mood: 'fights' as Wounded['mood'], since: 0, unhurt: 0, wild: 0, bite: () => {}, unbite: () => {} }, left: string[] = [];
    const quarry = { touch: () => null, seatOf: () => false, placesOf: () => 0 } as never;
    const field = await Field.begin({}, { quarry, prey: (name) => (name === NAME && left.length === 0 ? it : null), lineOf: () => [], leave: (name) => left.push(name) });
    const { fight, her: { link } } = field, told: string[] = [], ask = link.ask.bind(link);
    link.ask = (a) => { if (a.ask === 'fell') told.push(a.prey); ask(a); };
    (fight as unknown as { meet(id: string): boolean }).meet(NAME);
    expect([fight.isAt(NAME), fight.isAt('i:stag-beetle:0.0.2')]).toEqual([true, false]);
    await field.run(0.5);
    expect(told).toEqual([]);
    // Not by her.
    Object.assign(it, { health: 0, mood: 'dead' });
    await field.run(0.5);
    expect(told).toEqual([NAME]);
    // And then it is what is left of an animal.
    it.since = HARVEST.rests;
    await field.run(0.5);
    expect([told, left, field.laid]).toEqual([[NAME], [NAME], [NAME]]);
    expect(fight.isAt(NAME)).toBe(false);
  }, 60_000);
});
