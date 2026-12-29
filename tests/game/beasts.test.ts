/** The animals that fight back, out in the world: mind, body, wounds and the fight joined (`hunters/Beasts.ts`), and what her screen is told of it (`scene/Perils.ts`). On flat ground, with everything real but the host. */
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { newCreature, type CreatureState } from '../../src/engine/creatures/state';
import { aheadOn } from '../../src/engine/creatures/surface';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { cellAt } from '../../src/engine/world/objects/cells';
import { setOrigin, toLocal } from '../../src/engine/world/origin';
import { newBody, type AntBody } from '../../src/game/ants/body';
import { cockpit, clearCockpit } from '../../src/game/controls/cockpit';
import { CombinedSurface } from '../../src/game/ground/surface';
import { SolidList } from '../../src/game/ground/solidBox';
import { Beasts, type BeastsFrame } from '../../src/game/hunters/Beasts';
import type { HunterKey } from '../../src/game/hunters/contract';
import { Hunters } from '../../src/game/hunters/Hunters';
import { zoneOf } from '../../src/game/hunters/places';
import { Happenings, type Ask } from '../../src/game/life/happenings';
import { insectParts } from '../../src/game/life/names';
import type { RemoteAnt, WorldLink } from '../../src/game/net/link';
import { Perils } from '../../src/game/scene/Perils';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { dot, set, v3, type Vec3 } from '../../src/game/vec';
import { Wilds } from '../../src/game/wild/Wilds';

const X = 2_551_167, Z = -914_672, DT = 1 / 60, ME = 'a1';
const at = (x: number, z: number): WorldPoint => world(X + x, Z + z);
const flat = new CombinedSurface({ heightAt: () => 0 }, { solidsNear: () => [] });
let bodies: Hunters;

beforeAll(async () => {
  bodies = new Hunters({ still: flat, groundAt: () => 0, dotsAt: (length, distance) => (length * 640) / Math.max(0.1, distance) });
  await bodies.ready();
}, 120_000);

/** Her, and whoever goes with her, standing about; and so many seconds of it. */
class Scene {
  readonly asked: Ask[] = [];
  readonly struck: { who: string; flung: Vec3 | null }[] = [];
  readonly wild = new Wilds();
  readonly happenings = new Happenings();
  readonly her = newBody('worker', at(0, 0), 0);
  readonly guard = newBody('worker', at(40, 0), 0);
  readonly beasts: Beasts;
  isHere = true;
  folk = false;
  /** Small animals that are about, and those that were let go of. */
  readonly small: CreatureState[] = [];
  readonly away: string[] = [];
  t = 0;
  readonly acts: string[] = [];
  /** Whom it has had in its jaws, and how far she was from them at the end of that. */
  held = 0;

  constructor() {
    const link = this.link();
    this.beasts = new Beasts({
      link, bodies, ground: flat, insects: { about: this.small, away: (id) => { this.away.push(id); } }, seats: () => () => [], bodyOf: (name) => (name === 'g:a1:1' ? this.guard : null),
      strikes: (who, body, flung) => {
        this.struck.push({ who, flung });
        if (flung === null) return;
        Object.assign(body.velocity, flung);
        body.mode = 'air';
      },
    });
  }
  link(): WorldLink {
    return { me: ME, wild: this.wild, worldMs: () => this.t * 1000, settings: { now: DEFAULT_SETTINGS }, ask: (a: Ask) => this.asked.push(a), happenings: this.happenings, life: { health: 1, caste: 'worker', growth: 1, points: {} } } as unknown as WorldLink;
  }
  frame(): BeastsFrame {
    const ant: RemoteAnt = { id: 'g:a1:1', name: 'Amber', color: '', kind: 'worker', growth: 1, pose: this.guard };
    return { her: this.her, isHere: this.isHere, folk: this.folk ? [ant] : [], hangsOn: () => null, standsOn: () => null, light: 1, eye: at(0, -9), eyeHeight: 5, dt: DT };
  }
  /** One of them right before her, awake and looking at her. */
  brings(species: HunterKey): string {
    this.beasts.brings(species, this.her);
    this.pass(0.05);
    const [{ name, at: there }] = this.beasts.about, mind = this.beasts.minds.find(name) as unknown as { tread: { heading: number } };
    mind.tread.heading = Math.atan2(this.her.at.wx - there.wx, this.her.at.wz - there.wz);
    return name;
  }
  pass(seconds: number, each?: () => boolean | void): this {
    for (let t = 0; t < seconds; t += DT) {
      this.t += DT;
      const { her } = this;
      if (this.beasts.carries(her, DT)) this.held += DT;
      else if (her.mode === 'air') falls(her);
      if (this.guard.mode === 'air') falls(this.guard);
      this.beasts.update(this.frame());
      const act = this.beasts.about[0]?.act ?? '';
      if (act !== this.acts[this.acts.length - 1]) this.acts.push(act);
      if (each?.() === true) break;
    }
    return this;
  }
  blows(): string[] { return this.asked.flatMap((a) => (a.ask === 'struck' ? [`${a.attack} ${a.whom}`] : [])); }
}
/** As much of falling as this needs. */
function falls(b: AntBody): void {
  b.velocity.y -= 980 * DT;
  b.at = world(b.at.wx + b.velocity.x * DT, b.at.wz + b.velocity.z * DT);
  b.height += b.velocity.y * DT;
  if (b.height > 0) return;
  b.height = 0;
  b.mode = 'surface';
}

describe('a spider before a grown Worker who doesn’t move', () => {
  it('creeps up, gives its sign, leaps, has her in its jaws, and the host hears of one bite', () => {
    const s = new Scene(), name = s.brings('jumping-spider');
    let warned = 0;
    s.pass(30, () => {
      if (s.beasts.coming.some((c) => c.name === name)) warned += DT;
      return s.blows().length > 0;
    });
    expect(s.blows()).toEqual([`bite ${ME}`]);
    for (const act of ['crouches', 'leaps', 'lands', 'bites']) expect(s.acts, act).toContain(act);
    expect(s.acts.indexOf('crouches')).toBeLessThan(s.acts.indexOf('leaps'));
    // As long as its sign and its leap take there was a warning, and she was in its jaws only for a moment.
    expect(warned).toBeGreaterThan(0.6);
    expect(s.held).toBeGreaterThan(0.1);
    expect(s.held).toBeLessThan(1);
    // A bite throws nobody.
    expect(s.struck).toEqual([{ who: ME, flung: null }]);
    expect(s.beasts.hunter).toBe(name);
    // And then she is free again, whatever comes next.
    s.pass(0.5);
    expect(s.beasts.carries(s.her, DT)).toBe(false);
  }, 60_000);

  it('has nothing to do with whoever isn’t there', () => {
    const s = new Scene();
    s.brings('jumping-spider');
    s.isHere = false;
    s.pass(12);
    expect([s.blows(), s.beasts.hunter, s.beasts.coming.length]).toEqual([[], '', 0]);
  }, 60_000);

  it('goes for a hatchling as for anybody: nobody is spared', () => {
    const s = new Scene();
    s.her.growth = 0;
    s.brings('jumping-spider');
    s.pass(20, () => s.blows().length > 0);
    expect(s.blows().length).toBeGreaterThan(0);
  }, 60_000);
});

describe('a beetle she comes too near to', () => {
  it('rears, charges, has her in its jaws and tosses her up and away', () => {
    const s = new Scene(), name = s.brings('stag-beetle');
    // Right before its jaws, and she bites it as well.
    const { at: there } = s.beasts.about[0], x = s.her.at.wx - there.wx, z = s.her.at.wz - there.wz, l = Math.hypot(x, z);
    s.her.at = world(there.wx + (x / l) * 1.9, there.wz + (z / l) * 1.9);
    s.beasts.prey(name)!.bite(12, 3, ME);
    let high = 0;
    s.pass(20, () => {
      high = Math.max(high, s.her.height);
      return s.struck.some(({ flung }) => flung !== null) && s.her.mode === 'surface';
    });
    expect(s.acts).toEqual(expect.arrayContaining(['rears', 'charges']));
    const thrown = s.struck.find(({ flung }) => flung !== null)!;
    expect(thrown.who).toBe(ME);
    expect(thrown.flung!.y).toBeGreaterThan(10);
    expect(high).toBeGreaterThan(0.5);
    expect(s.blows().length).toBeGreaterThan(0);
  }, 60_000);
});

describe('the three who strike along the ground, before a grown Worker who doesn’t move', () => {
  const THREE = { 'wolf-spider': ['walks', 'rears', 'charges', 'grabs', 'bites'], 'cane-spider': ['flattens', 'darts', 'grabs', 'bites'], 'ant-mimic': ['crouches', 'lunges', 'bites'] } as const;

  it('each comes up, gives its own sign and rushes, she is in its jaws and nowhere else, and the host hears of one bite', () => {
    for (const [species, acts] of Object.entries(THREE) as [keyof typeof THREE, readonly string[]][]) {
      const s = new Scene(), name = s.brings(species), mouth = v3(), her = v3();
      let warned = 0, farthest = 0;
      s.pass(30, () => {
        if (s.beasts.coming.some((c) => c.name === name)) warned += DT;
        // From when its jaws have shut on her until its fangs are in.
        const { act, along } = s.beasts.about[0];
        if (act === 'bites' && along > 0.2 && s.beasts.carries(s.her, 0) && bodies.mouthOf(name, mouth) > 0) farthest = Math.max(farthest, Math.hypot(set(her, s.her.at.wx, s.her.height, s.her.at.wz).x - mouth.x, her.z - mouth.z));
        return s.blows().length > 0;
      });
      expect(s.blows(), species).toEqual([`bite ${ME}`]);
      // In that order, whatever else it did in between.
      const did = acts.map((act) => s.acts.lastIndexOf(act));
      expect(did, species).toEqual([...did].sort((a, b) => a - b));
      expect(did[0], species).toBeGreaterThanOrEqual(0);
      expect(warned, species).toBeGreaterThan(0.6);
      expect(s.held, species).toBeGreaterThan(0.1);
      expect(s.held, species).toBeLessThan(1);
      expect(farthest, species).toBeLessThan(0.4);
      expect(s.struck, species).toEqual([{ who: ME, flung: null }]);
      s.pass(0.5);
      expect(s.beasts.carries(s.her, DT), species).toBe(false);
    }
  }, 60_000);

  it('get hold of whoever stands in the way, and not of her', () => {
    for (const species of Object.keys(THREE) as (keyof typeof THREE)[]) {
      const s = new Scene(), name = s.brings(species);
      s.folk = true;
      // Her guardian stands in its line whenever it gives its sign, a little before her.
      s.pass(30, () => {
        const { at: there, act } = s.beasts.about.find((b) => b.name === name)!, x = there.wx - s.her.at.wx, z = there.wz - s.her.at.wz, far = Math.hypot(x, z) || 1, before = Math.min(0.55, far / 2);
        if (act !== 'grabs' && act !== 'bites') s.guard.at = world(s.her.at.wx + (x / far) * before, s.her.at.wz + (z / far) * before);
        return s.blows().length > 0;
      });
      expect(s.blows(), species).toEqual(['bite g:a1:1']);
    }
  }, 60_000);
});

describe('whoever wants to give one of them something', () => {
  it('hears where its mouth is and whether it is calm, as long as anybody sees them. One that is after her takes nothing', () => {
    const s = new Scene(), name = s.brings('jumping-spider'), mouth = v3();
    s.pass(8, () => s.beasts.minds.find(name)?.after === ME);
    bodies.mouthOf(name, mouth);
    expect(s.beasts.moodOf(name)).toEqual({ calm: false, fright: Infinity, at: mouth });
    expect(s.beasts.offers(name, 2.5)).toBe(false);
    expect(s.beasts.moodOf('i:jumping-spider:1.1.1')).toBeNull();
    s.beasts.rest();
    expect([s.beasts.moodOf(name), s.beasts.offers(name, 2.5)]).toEqual([null, false]);
  });
});

describe('small animals', () => {
  /** A fly that sits there. */
  const fly = (n: number, x: number, z: number): CreatureState => newCreature({ id: `housefly:0,0:${n}`, species: 'housefly', cellKey: '', at: at(x, z), height: 0, heading: 0, phase: 0 });
  /** One that lives here, hungry, and has nobody but them. */
  const hungry = (species: HunterKey, hunger = 0.9): { readonly s: Scene; readonly name: string } => {
    const s = new Scene(), name = s.brings(species);
    s.isHere = false;
    const mind = s.beasts.minds.find(name)!;
    mind.hunger = hunger;
    return { s, name };
  };

  it('are hunted when she is hungry: the host hears of the one she has caught once, and nobody else meets it any more', () => {
    const { s, name } = hungry('jumping-spider'), { at: { wx, wz } } = s.beasts.about[0];
    s.small.push(fly(1, wx - X + 6, wz - Z));
    s.pass(40, () => s.away.length > 0);
    expect(s.away).toEqual(['housefly:0,0:1']);
    expect(s.asked).toEqual([{ ask: 'preyed', by: name, prey: 'i:housefly:0.0.1', generation: 0 }]);
    s.small.length = 0;
    s.pass(1);
    expect(s.beasts.minds.find(name)?.tells).toMatchObject({ doing: 'eats', on: 'i:housefly:0.0.1' });
    // She has it by the neck, and it lies before her on its back, wherever she goes with it, as long as it was.
    const mouth = v3(), ahead = v3();
    let walked = 0;
    s.pass(4, () => {
      const [dead] = s.beasts.carried, { at: p, height, up, heading } = dead, k = 0.24 * (dead.lengthMm / 10), { speed, up: over, forward: way } = s.beasts.about[0];
      expect(s.beasts.carried).toHaveLength(1);
      expect(dead).toMatchObject({ id: 'housefly:0,0:1', species: 'housefly', lengthMm: 6.5 });
      s.beasts.quarry.mouthOf(name, mouth);
      aheadOn(up, heading, ahead);
      expect(dot(up, over)).toBeLessThan(-0.95);
      expect(dot(ahead, way)).toBeCloseTo(-1, 6);
      const neck = 0.38 * (dead.lengthMm / 10);
      expect(Math.hypot(p.wx + up.x * k + ahead.x * neck - mouth.x, height + up.y * k + ahead.y * neck - mouth.y, p.wz + up.z * k + ahead.z * neck - mouth.z)).toBeLessThan(1e-6);
      walked = Math.max(walked, speed);
    });
    expect(walked).toBeGreaterThan(2);
    s.pass(60);
    expect(s.beasts.carried).toHaveLength(0);
    expect(s.asked).toHaveLength(1);
  });

  it('are nowhere to be seen in her jaws once nobody looks at her any more, or she is dead', () => {
    for (const ends of [(s: Scene) => s.beasts.rest(), (s: Scene, name: string) => { s.beasts.prey(name)!.bite(1e6, 3, ME); s.pass(0.1); }]) {
      const { s, name } = hungry('jumping-spider'), { at: { wx, wz } } = s.beasts.about[0];
      s.small.push(fly(1, wx - X + 6, wz - Z));
      s.pass(40, () => s.beasts.carried.length > 0);
      expect(s.beasts.carried).toHaveLength(1);
      ends(s, name);
      expect(s.beasts.carried).toHaveLength(0);
    }
  });

  it('shy at a spider as at something as big as she is, and hardly at a beetle, and not at one nobody sees', () => {
    for (const [species, share] of [['jumping-spider', 1], ['stag-beetle', 0.2]] as const) {
      const s = new Scene(), name = s.brings(species), { long } = s.beasts.minds.find(name)!;
      s.pass(0.1);
      const { speed, at: there } = s.beasts.about[0], [stir] = s.beasts.stirs;
      expect(s.beasts.stirs).toHaveLength(1);
      expect(stir.at).toEqual(there);
      expect(stir.radius).toBeCloseTo(share * (long / 2) * (1 + speed / 15), 6);
      expect(stir.source).toBeUndefined();
      s.beasts.rest();
      expect(s.beasts.stirs).toHaveLength(0);
    }
  });

  it('see her leap, or don’t: when they don’t, it is as if nobody were there', () => {
    let seen = 0, unseen = 0;
    for (let n = 0; n < 12; n += 1) {
      const { s, name } = hungry('jumping-spider'), { at: { wx, wz } } = s.beasts.about[0], mind = s.beasts.minds.find(name)!;
      s.small.push(fly(n, wx - X + 4, wz - Z));
      s.pass(30, () => mind.moved.act === 'leaps');
      expect(s.beasts.stirs).toHaveLength(mind.isUnheard ? 0 : 1);
      if (mind.isUnheard) unseen += 1;
      else seen += 1;
    }
    expect(seen + unseen).toBe(12);
  });
});

describe('two of them, and nobody else there', () => {
  it('go for each other, the host hears of every blow and of the end of it once, and the dead one lies there for a while', () => {
    const s = new Scene();
    s.isHere = false;
    // Two of a kind, whose homes are in the same spot: neither suffers that.
    s.beasts.brings('jumping-spider', s.her);
    s.beasts.brings('jumping-spider', s.her);
    s.pass(0.1);
    const both = s.beasts.about.map((m) => m.name);
    expect(both.map((name) => insectParts(name)?.species)).toEqual(['jumping-spider', 'jumping-spider']);
    // So that it doesn't take all day.
    for (const name of both) s.beasts.prey(name)!.bite(s.beasts.prey(name)!.most * 0.8, 3, ME);
    const preyed = (): Extract<Ask, { ask: 'preyed' }>[] => s.asked.flatMap((a) => (a.ask === 'preyed' ? [a] : []));
    s.pass(240, () => preyed().length > 0);
    expect(preyed()).toHaveLength(1);
    const [{ by, prey }] = preyed();
    expect([by, prey].sort()).toEqual([...both].sort());
    const blows = s.asked.flatMap((a) => (a.ask === 'struck' ? [a] : []));
    expect(blows.length).toBeGreaterThan(0);
    for (const { by: striker, whom } of blows) expect([striker, whom].sort()).toEqual([...both].sort());
    expect(s.struck).toEqual([]);
    s.pass(10);
    expect(s.beasts.about.find((m) => m.name === prey)?.act).toBe('lies');
    s.pass(35);
    expect(s.beasts.about.map((m) => m.name)).toEqual([by]);
    expect(preyed()).toHaveLength(1);
  }, 60_000);
});

describe('one that is bitten', () => {
  it('loses as much as that place of it lets through, dies of it, lies there, and is gone when it is let go of', () => {
    const s = new Scene();
    s.isHere = false;
    const name = s.brings('jumping-spider'), prey = s.beasts.prey(name)!, { most } = prey;
    expect([prey.health, prey.mood, s.beasts.prey('i:jumping-spider:1.1.7')]).toEqual([most, 'fights', null]);
    let leg = 1, weak = 1;
    while (zoneOf('jumping-spider', leg) !== 'legs') leg += 1;
    while (zoneOf('jumping-spider', weak) !== 'weak') weak += 1;
    prey.bite(10, leg, ME);
    const byLeg = most - prey.health;
    prey.bite(10, weak, ME);
    const byWeak = most - prey.health - byLeg;
    expect(byWeak).toBeGreaterThan(byLeg);
    // The host says it can't have been: it is taken back.
    prey.unbite(10, weak);
    expect(most - prey.health).toBeCloseTo(byLeg, 6);
    prey.bite(1e6, weak, ME);
    expect(prey.health).toBe(0);
    s.pass(3);
    expect(prey.mood).toBe('dead');
    expect(prey.since).toBeGreaterThan(1.9);
    expect(s.acts[s.acts.length - 1]).toBe('lies');
    expect(s.beasts.lineOf(name)!.length).toBeGreaterThan(1);
    // What lies dead is no danger to anybody.
    expect([s.beasts.nearest(s.her.at, 0, 50), s.beasts.coming.length]).toEqual([null, 0]);
    s.beasts.leave(name);
    s.pass(1);
    expect(s.beasts.about).toEqual([]);
    expect(s.beasts.prey(name)).toBeNull();
  }, 60_000);

  it('begins as hurt as the host says it still is', () => {
    const s = new Scene(), name = s.brings('stag-beetle');
    s.wild.lives(name, 0.4, false, s.t * 1000, DEFAULT_SETTINGS);
    s.pass(0.05);
    const prey = s.beasts.prey(name)!;
    expect(prey.health / prey.most).toBeCloseTo(0.4, 1);
  });
});

describe('for everybody else', () => {
  it('there is the nearest of them, by the name she reads, and something solid', () => {
    const s = new Scene(), name = s.brings('stag-beetle'), near = s.beasts.nearest(s.her.at, 0, 50)!;
    expect(near).toMatchObject({ name, what: expect.stringMatching(/^Stag beetle · level \d+$/) });
    expect(near.far).toBeGreaterThan(5);
    expect(s.beasts.nearest(s.her.at, 0, 3)).toBeNull();
    const { at: there } = s.beasts.about[0], solids = new SolidList();
    expect(s.beasts.harden(there, 0.3, 3, solids)).toBeGreaterThan(0);
    expect(s.beasts.harden(at(300, 0), 0.3, 3, solids)).toBe(0);
  });

  it('two that are brought near are two, in her own square, and none is there while nobody sees them', () => {
    const s = new Scene();
    s.beasts.brings('jumping-spider', s.her);
    s.beasts.brings('jumping-spider', s.her);
    s.pass(0.1);
    const names = s.beasts.about.map((m) => m.name), { cx, cz } = cellAt(s.beasts.about[0].at);
    expect(new Set(names).size).toBe(2);
    expect(insectParts(names[0])).toMatchObject({ species: 'jumping-spider', cx, cz });
    s.beasts.rest();
    expect([s.beasts.about, s.beasts.threats, s.beasts.nearest(s.her.at, 0, 50), s.beasts.hunter, s.beasts.harden(s.her.at, 0, 30, new SolidList())]).toEqual([[], [], null, '', 0]);
    s.pass(0.1);
    expect(s.beasts.about.map((m) => m.name)).toEqual(names);
  });
});

describe('what the screen is told', () => {
  const camera = new THREE.PerspectiveCamera(50, 932 / 430, 0.05, 2000);
  const looks = (from: WorldPoint, to: WorldPoint): void => {
    const a = toLocal(from), b = toLocal(to);
    camera.position.set(a.lx, 5, a.lz);
    camera.lookAt(b.lx, 0, b.lz);
    camera.updateMatrixWorld(true);
  };
  /** Its own class, for the angle is nobody else's business. */
  const turnTo = (p: Perils, to: WorldPoint, always = false): number | null => (p as unknown as { turnTo(c: THREE.Camera, a: WorldPoint, h: number, always?: boolean): number | null }).turnTo(camera, to, 0, always);

  it('is from which side one comes that isn’t in the picture, and nothing of one that is', () => {
    setOrigin(at(0, 0));
    clearCockpit();
    const s = new Scene(), p = new Perils(s.beasts, s.link(), s.her);
    looks(at(0, -9), at(0, 0));
    expect(turnTo(p, at(0, 5))).toBeNull();
    expect(turnTo(p, at(0, 5), true)).toBeCloseTo(0, 1);
    expect(Math.abs(turnTo(p, at(0, -30))!)).toBeCloseTo(Math.PI, 1);
    // She looks to +z, so +x is on her left (`three.js`: x to the right of somebody who looks to −z).
    expect(turnTo(p, at(60, -9))!).toBeCloseTo(-Math.PI / 2, 1);
    expect(turnTo(p, at(-60, -9))!).toBeCloseTo(Math.PI / 2, 1);
    p.dispose();
  });

  it('is by night that one comes though it is in the picture, for as long as its sign lasts: nobody could see it', () => {
    for (const light of [1, 0]) {
      setOrigin(at(0, 0));
      clearCockpit();
      const s = new Scene(), p = new Perils(s.beasts, s.link(), s.her), name = s.brings('wolf-spider');
      let told = 0, signs = 0;
      for (let t = 0; t < 6 && s.blows().length === 0; t += DT) {
        s.t += DT;
        const it = s.beasts.about.find((b) => b.name === name)!;
        looks(world(2 * s.her.at.wx - it.at.wx, 2 * s.her.at.wz - it.at.wz), it.at);
        p.update({ ...s.frame(), light, camera });
        if (it.act !== 'rears') continue;
        signs += 1;
        if (cockpit.perils.coming !== null) told += 1;
        if (cockpit.perils.coming !== null) expect(Math.abs(cockpit.perils.coming.turn)).toBeLessThan(0.3);
      }
      expect(signs).toBeGreaterThan(20);
      expect(told / signs, `light ${light}`).toBeCloseTo(light === 1 ? 0 : 1, 1);
      p.dispose();
    }
  });

  it('comes sooner with somebody beside her who sees all round: from when one of them has picked her', () => {
    const began = [false, true].map((warned) => {
      setOrigin(at(0, 0));
      clearCockpit();
      const s = new Scene(), p = new Perils(s.beasts, s.link(), s.her), name = s.brings('jumping-spider');
      let first = Infinity;
      for (let t = 0; t < 30 && s.blows().length === 0; t += DT) {
        s.t += DT;
        const it = s.beasts.about.find((b) => b.name === name)!;
        // She looks the other way.
        looks(it.at, world(2 * s.her.at.wx - it.at.wx, 2 * s.her.at.wz - it.at.wz));
        p.update({ ...s.frame(), light: 1, camera, warned });
        if (cockpit.perils.coming !== null) first = Math.min(first, t);
      }
      p.dispose();
      return first;
    });
    expect(began[0]).toBeLessThan(30);
    expect(began[1]).toBeLessThan(began[0] - 1);
  });

  it('is what a blow has left with her, how hard it was, and that it is over when she dies', () => {
    setOrigin(at(0, 0));
    clearCockpit();
    const s = new Scene(), name = s.brings('jumping-spider'), p = new Perils(s.beasts, s.link(), s.her), frame = () => { const { eye: _, eyeHeight: __, ...f } = s.frame(); return { ...f, camera }; };
    s.happenings.tell({ what: 'struck', who: 'a9', by: name, attack: 'bite', points: 90, bite: 16 });
    expect(cockpit.perils.hurt).toBeNull();
    s.happenings.tell({ what: 'struck', who: ME, by: name, attack: 'bite', points: 90, bite: 16 });
    p.update(frame());
    expect(cockpit.perils.hurt!.share).toBeGreaterThan(0.05);
    expect(cockpit.perils.ails.map((a) => a.id)).toEqual(['venom', 'slowed']);
    expect([p.pace, p.grounded]).toEqual([0.7, false]);
    // A hurt wing is nothing to somebody who has none.
    s.happenings.tell({ what: 'struck', who: ME, by: 'i:stag-beetle:1.2.0', attack: 'clamp', points: 9, bite: 16 });
    expect(p.grounded).toBe(false);
    s.her.kind = 'flyer';
    const had = s.her.stamina;
    s.happenings.tell({ what: 'struck', who: ME, by: 'i:stag-beetle:1.2.0', attack: 'clamp', points: 9, bite: 16 });
    s.happenings.tell({ what: 'struck', who: ME, by: 'i:stag-beetle:1.2.0', attack: 'toss', points: 9, bite: 16 });
    expect(p.grounded).toBe(true);
    expect(s.her.stamina).toBeLessThan(had);
    s.happenings.tell({ what: 'died', who: ME, at: 'x', by: name });
    expect([p.pace, p.grounded, cockpit.perils.ails]).toEqual([1, false, []]);
    p.dispose();
  });
});
