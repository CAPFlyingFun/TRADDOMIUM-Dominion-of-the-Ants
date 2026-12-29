// @vitest-environment jsdom
/** Her feelers (Joshua, 2026-12-28: "Antenna Sense"): how long, how far and how soon again; what she notices of whom; and that nothing ever says where somebody is who is hidden. */
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { Abilities, type User } from '../../src/game/abilities/Abilities';
import { ABILITIES } from '../../src/game/abilities/table';
import type { Stance, Target } from '../../src/game/aim/contract';
import { newBody, type AntBody } from '../../src/game/ants/body';
import type { Call } from '../../src/game/colony/contract';
import { Trodden } from '../../src/game/colony/route';
import { Scents } from '../../src/game/colony/scent';
import { clearCockpit, cockpit } from '../../src/game/controls/cockpit';
import type { Offer } from '../../src/game/forage/offers';
import type { Solid } from '../../src/game/ground/surface';
import { NestWays } from '../../src/game/nest/ways';
import type { WorldLink } from '../../src/game/net/link';
import { Sensing, type SensingOptions } from '../../src/game/scene/Sensing';
import { FEELERS, LASTS, REACH, type Buried, type Mark, type Scent, type Whiff } from '../../src/game/senses/contract';
import { Feelers } from '../../src/game/senses/Feelers';
import { aboutWhere, isOpen, noticed, tremorOf } from '../../src/game/senses/notice';
import { SenseView, type Ripplet } from '../../src/game/senses/SenseView';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { TrailPath } from '../../src/game/trail/path';
import { v3, type Vec3 } from '../../src/game/vec';
import { OX, OZ, place, rod, slab } from './antsWorlds';
import { nestPlace } from './nestPlace';

const HER: User = { kind: 'worker', growth: 1, stamina: 1, spent: false }, LONG = 0.45, DT = 1 / 30;
const spot = (x: number, y: number, z: number): Vec3 => v3(OX + x, y, OZ + z);
const apart = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
// Nothing is drawn here: its small pictures stay empty.
beforeEach(() => void vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null));
afterEach(() => vi.restoreAllMocks());

describe('how long, how far and how soon again', () => {
  let abilities: Abilities, feelers: Feelers;
  const CAN = { not: '', goesOn: true };
  const run = (seconds: number, ready = CAN): string => {
    let says = '';
    for (let i = 0; i < Math.round(seconds / DT); i += 1) {
      abilities.step(DT, HER, DEFAULT_SETTINGS);
      says = feelers.step(DT, abilities, ready) || says;
    }
    return says;
  };
  const press = (): void => {
    abilities.press('sense');
    abilities.letGo('sense');
  };
  beforeEach(() => {
    abilities = new Abilities();
    feelers = new Feelers();
  });

  it('is as Joshua said: 25.4 cm round her, 20 seconds at the most, fading after 10, and 30 until it can be used again', () => {
    expect([REACH, LASTS, FEELERS.fades, ABILITIES.sense.cooldown]).toEqual([25.4, 20, 10, 30]);
    expect([ABILITIES.sense.kinds, ABILITIES.sense.from, ABILITIES.sense.nature]).toEqual([['worker', 'soldier', 'flyer'], 'hatchling', 'natural']);
    run(0.1);
    expect(abilities.now('sense')).toMatchObject({ state: 'ready', shown: true });
    press();
    run(9.9);
    expect([feelers.isOn, feelers.there, abilities.now('sense').state]).toEqual([true, 1, 'active']);
    run(5);
    expect(feelers.there).toBeCloseTo(0.51, 1);
    expect(abilities.now('sense').lasts).toBeCloseTo(0.255, 1);
    run(4.9);
    expect(feelers.isOn).toBe(true);
    expect(feelers.there).toBeLessThan(0.03);
    run(0.3);
    expect([feelers.isOn, feelers.there]).toEqual([false, 0]);
    // The wait begins when it is over, not when it began.
    expect(abilities.now('sense').state).toBe('cooling');
    expect(abilities.now('sense').left).toBeGreaterThan(29.7);
    run(29);
    press();
    run(0.1);
    expect(feelers.isOn).toBe(false);
    run(1);
    press();
    run(0.1);
    expect([feelers.isOn, feelers.uses]).toEqual([true, 2]);
  });

  it('is over with another press, and goes softly', () => {
    press();
    run(3);
    press();
    run(DT);
    expect(feelers.isOn).toBe(false);
    expect(feelers.there).toBeGreaterThan(0.8);
    run(FEELERS.goes + 0.05);
    expect([feelers.there, abilities.now('sense').state]).toEqual([0, 'cooling']);
  });

  it('begins only where she can, says why not, and is over when she no longer can', () => {
    // Its button is dim as long as she can't, and says why when it is pressed all the same.
    run(0.1, { not: 'Land first', goesOn: false });
    expect(abilities.now('sense').state).toBe('far');
    press();
    expect(run(0.1, { not: 'Land first', goesOn: false })).toBe('Land first');
    expect([feelers.isOn, abilities.now('sense').state, abilities.now('sense').failed]).toEqual([false, 'far', 1]);
    run(0.1);
    expect(abilities.now('sense').state).toBe('ready');
    press();
    run(2);
    run(DT, { not: 'Land first', goesOn: false });
    expect([feelers.isOn, abilities.now('sense').state]).toEqual([false, 'cooling']);
    // With her jaws shut on something she has no feelers to spare.
    const others = new Abilities();
    others.offer('grip', true, true);
    others.did('grip', { goesOn: true });
    others.step(DT, HER, DEFAULT_SETTINGS);
    others.press('sense');
    expect(new Feelers().step(DT, others, CAN)).toMatch(/hang on/);
  });

  it('stands still while no time goes by', () => {
    press();
    run(1);
    const { age } = feelers;
    for (let i = 0; i < 90; i += 1) feelers.step(0, abilities, CAN);
    expect([feelers.age, feelers.isOn]).toEqual([age, true]);
  });

  it('leaves the wait of everything else as it was', () => {
    abilities.offer('bite', true, true);
    abilities.did('bite');
    abilities.step(0.35, HER, DEFAULT_SETTINGS);
    expect(abilities.now('bite').left).toBeCloseTo(0.25);
  });
});

describe('what she notices of somebody', () => {
  it('is all in one place, and of a hidden player nothing whatever she does', () => {
    for (const far of [0, 3, REACH]) for (const stirs of [true, false]) {
      expect(noticed({ isPlayers: true }, { far, open: true, stirs })).toBe('mark');
      expect(noticed({ isPlayers: true }, { far, open: false, stirs })).toBeNull();
      expect(noticed({ isPlayers: false }, { far, open: true, stirs })).toBe('mark');
      expect(noticed({ isPlayers: false }, { far, open: false, stirs })).toBe(stirs ? 'tremor' : null);
    }
    for (const isPlayers of [true, false]) expect(noticed({ isPlayers }, { far: REACH + 0.1, open: true, stirs: true })).toBeNull();
  });

  it('is about where something stirs, by as much beside the true way for as long as she is at it, and never how far', () => {
    const her = spot(0, 0.2, 0), live = (name: string, x: number, z: number, stance: Stance = 'neutral') => ({ name, stance, isPlayers: false, at: spot(x, -2, z), round: 0.3 }), offs: number[] = [];
    for (let i = 0; i < 200; i += 1) {
      const name = `i:earthworm:${i}.2.3`, t = tremorOf(live(name, 9, 9), her, 1), off = Math.atan2(t.toward.z, t.toward.x) - Math.PI / 4;
      offs.push(off);
      expect(Math.hypot(t.toward.x, t.toward.z)).toBeCloseTo(1);
      expect(Object.keys(t).sort()).toEqual(['name', 'stance', 'strong', 'toward']);
      // Another look at the same one says the same, from twice as far as well.
      expect(tremorOf(live(name, 9, 9), her, 1)).toEqual(t);
      expect(tremorOf(live(name, 14, 14), her, 1).toward.x).toBeCloseTo(t.toward.x);
      expect(tremorOf(live(name, 9, 9), her, 2).toward).not.toEqual(t.toward);
    }
    expect(Math.max(...offs.map(Math.abs))).toBeLessThanOrEqual(FEELERS.off + 1e-9);
    expect(offs.filter((o) => Math.abs(o) > FEELERS.off / 4).length).toBeGreaterThan(120);
    const strong = [2, 8, 16, 24].map((x) => tremorOf(live('i:earthworm:1.2.3', x, 0), her, 1).strong);
    expect(strong).toEqual([...strong].sort((a, b) => b - a));
    // Of nestmates behind a wall less, for that is no news.
    expect(tremorOf(live('c:n:0:3', 8, 0, 'friend'), her, 1).strong).toBeLessThan(strong[1] / 2);
  });

  it('is of hidden food only about where, and the same for as long as it lies there', () => {
    for (let i = 0; i < 50; i += 1) {
      const at = spot(i * 3.3, 1, i * 1.7), about = aboutWhere(at), off = apart(at, about);
      expect(off).toBeGreaterThan(FEELERS.blur * 0.4);
      expect(off).toBeLessThanOrEqual(FEELERS.blur + 1e-6);
      expect(aboutWhere({ ...at })).toEqual(about);
    }
  });

  it('goes by what is solid between them, and for a player to the last millimetre', () => {
    const { surface } = place([slab(5, 0, 0, 0.1, 3, 4)]), her = spot(0, 0.2, 0);
    expect(isOpen(surface, her, spot(4, 0.2, 0), 0.2)).toBe(true);
    expect(isOpen(surface, her, spot(8, 0.2, 0), 0.2)).toBe(false);
    expect(isOpen(surface, her, spot(8, 0.2, 9), 0.2)).toBe(true);
    // Right behind it: whatever lies there counts as being there, and whoever has hidden there is hidden.
    expect([isOpen(surface, her, spot(5.4, 0.2, 0), 0.2), isOpen(surface, her, spot(5.4, 0.2, 0), 0.2, true)]).toEqual([true, false]);
  });
});

/** A flat place with walls, her in the middle of it, and whatever a test puts there. */
class Rig {
  readonly her: AntBody = newBody('worker', world(OX, OZ), 0);
  alive: Target[] = [];
  buried: Buried[] = [];
  offers: Offer[] = [];
  hole: ReturnType<SensingOptions['hole']> = null;
  not = '';
  within = false;
  ms = 5_000_000;
  asked = 0;
  /** The nest that is dug. She lives in the first one. */
  readonly site = { name: 'n:0' };
  /** By this clock everything takes a quarter of the time a frame has for the way home. */
  ticks = 0;
  readonly gone = new Set<string>();
  readonly scents = new Scents();
  readonly trodden = new Trodden();
  readonly surface: ReturnType<typeof place>['surface'];
  readonly sensing: Sensing;
  marks: readonly Mark[] = [];
  whiffs: readonly Whiff[] = [];
  trails: readonly Scent[] = [];
  readonly ripples: { readonly pieces: readonly Ripplet[]; readonly stance: Stance; readonly strong: number }[] = [];
  call: (call: Call) => void = () => undefined;

  constructor(walls: readonly Solid[] = []) {
    this.surface = place(walls).surface;
    const { nest } = nestPlace(1), rig = this, home = { at: world(OX + 300, OZ), base: 0, plan: { mouths: [{ at: v3(0, 0, 0) }, { at: v3(80, 0, 0) }] } }, rooms = { site: this.site, nest: home, queen: { at: world(OX + 310, OZ), height: 0, up: v3(0, 1, 0), forward: v3(1, 0, 0) } };
    const link = {
      me: 'a1', worldMs: () => this.ms, settings: { now: DEFAULT_SETTINGS }, life: { home: 'n:0' }, things: new Map(), stock: { has: (name: string) => !this.gone.has(name) }, mates: { onCalled: (cb: (call: Call) => void) => {
        this.call = cb;
        return () => undefined;
      } },
    } as unknown as WorldLink;
    this.sensing = new Sensing({
      link, scene: new THREE.Group(), surface: this.surface, alive: () => {
        this.asked += 1;
        return this.alive;
      }, buried: () => this.buried, offers: () => this.offers, lying: { has: () => false, square: () => { throw new Error('nothing is laid out'); }, lying: new Map() }, hole: () => this.hole,
      colony: { scents: this.scents, trodden: this.trodden, get seconds() { return rig.ms / 1000; } }, home: rooms as unknown as SensingOptions['home'],
      path: () => ({ surface: this.surface, nest, ways: new NestWays(nest.plan, nest.hollow), heightAt: () => 0 }),
    }, () => (this.ticks += FEELERS.laying / 4));
    const { view } = this.sensing, update = view.update.bind(view), lay = view.lay.bind(view), ripple = view.ripple.bind(view);
    view.update = (at, length, there, age, marks, dt) => {
      this.marks = there > 0 ? marks : [];
      update(at, length, there, age, marks, dt);
    };
    view.lay = (at, length, whiffs, trails) => {
      Object.assign(this, { whiffs, trails });
      lay(at, length, whiffs, trails);
    };
    view.ripple = (pieces, stance, strong) => {
      this.ripples.push({ pieces, stance, strong });
      ripple(pieces, stance, strong);
    };
  }

  run(seconds: number, each: (i: number) => void = () => undefined): string {
    let says = '';
    for (let i = 0; i < Math.round(seconds / DT); i += 1) {
      each(i);
      this.ms += DT * 1000;
      cockpit.abilities.step(DT, HER, DEFAULT_SETTINGS);
      says = this.sensing.update({ her: this.her, length: LONG, not: this.not, within: this.within, dt: DT }) || says;
    }
    return says;
  }

  begin(): this {
    cockpit.abilities.press('sense');
    cockpit.abilities.letGo('sense');
    this.run(1.2);
    return this;
  }
}

const animal = (name: string, at: Vec3, stance: Stance = 'neutral', round = 0.3): Target => ({ sort: 'insect', name, title: name, at, round, foe: '', food: '', stance });
const player = (name: string, at: Vec3): Target => ({ ...animal(name, at), sort: 'player' });
const WALL = slab(6, 0, 0, 0.1, 6, 8);

describe('her feelers out in the world', () => {
  let rig: Rig;
  beforeEach(() => clearCockpit());
  afterEach(() => rig.sensing.dispose());

  it('do nothing at all until she puts them down, and nothing after', () => {
    rig = new Rig();
    rig.alive = [animal('i:aphid:1.2.3', spot(3, 0.2, 0))];
    rig.run(1);
    expect([rig.asked, rig.sensing.view.count, rig.sensing.view.group.visible]).toEqual([0, 0, false]);
    expect([rig.sensing.most(3), rig.sensing.head]).toEqual([Infinity, 0]);
    rig.begin();
    expect(rig.sensing.view.count).toBeGreaterThan(5);
    // Her head is down and she goes no faster than at the easy pace meanwhile.
    expect([rig.sensing.most(3), rig.sensing.head]).toEqual([3, FEELERS.head]);
    rig.run(LASTS + 1);
    const { asked } = rig;
    rig.run(1);
    expect([rig.asked, rig.sensing.view.count, rig.sensing.view.group.visible, rig.sensing.most(3)]).toEqual([asked, 0, false, Infinity]);
  });

  it('go down only on the ground and awake, and she is told what to do first', () => {
    rig = new Rig();
    const tries = (): string => {
      cockpit.abilities.press('sense');
      cockpit.abilities.letGo('sense');
      return rig.run(0.1);
    };
    rig.not = 'Not in the tutorial anthill';
    expect([tries(), rig.sensing.feelers.isOn]).toEqual(['Not in the tutorial anthill', false]);
    rig.not = '';
    rig.her.mode = 'water';
    expect(tries()).toMatch(/water/);
    rig.her.mode = 'surface';
    rig.her.repose = 'sleep';
    expect(tries()).toMatch(/Get up/);
    rig.her.repose = 'up';
    expect([tries(), rig.sensing.feelers.isOn]).toEqual(['', true]);
    // A hop is nothing. Lying down is the end of it.
    rig.her.mode = 'air';
    rig.run(0.4);
    expect(rig.sensing.feelers.isOn).toBe(true);
    rig.her.mode = 'surface';
    rig.her.repose = 'rest';
    rig.run(0.1);
    expect(rig.sensing.feelers.isOn).toBe(false);
  });

  it('mark whoever is in the open, whatever sort of animal that is, in the colour of how it is toward her, and go along with it', () => {
    rig = new Rig();
    rig.alive = [animal('i:jumping-spider:1.2.3', spot(9, 0.4, 0), 'foe', 0.5), animal('c:n:0:4', spot(-4, 0.1, 2), 'friend', 0.2), animal('i:somebody-new:1.2.3', spot(0, 0.2, -7)), animal('i:aphid:1.2.3', spot(40, 0.2, 0))];
    rig.begin();
    expect(rig.marks.map((m) => [m.name, m.stance])).toEqual([['i:jumping-spider:1.2.3', 'foe'], ['c:n:0:4', 'friend'], ['i:somebody-new:1.2.3', 'neutral']]);
    rig.alive[0] = animal('i:jumping-spider:1.2.3', spot(9, 0.4, 3), 'foe', 0.5);
    rig.run(DT);
    expect(rig.marks[0].at).toEqual(spot(9, 0.4, 3));
    // Of a worm it is the part nearest to her.
    rig.alive = Array.from({ length: 20 }, (_, i) => animal('i:earthworm:1.2.3', spot(5, 0.3, i - 14)));
    rig.run(1);
    expect(rig.marks.map((m) => m.at)).toEqual([spot(5, 0.3, 0)]);
    // No more than there is to be looked at, the nearest of them.
    rig.alive = Array.from({ length: 24 }, (_, i) => animal(`i:aphid:1.2.${i}`, spot(2 + i * 0.5, 0.2, 1)));
    rig.run(3);
    expect(rig.marks.map((m) => m.name)).toEqual(Array.from({ length: FEELERS.marks }, (_, i) => `i:aphid:1.2.${i}`));
  });

  it('know the queen when she is in her room, though the crosshair doesn’t', () => {
    rig = new Rig();
    rig.her.at = world(OX + 308, OZ);
    rig.within = true;
    rig.begin();
    expect(rig.marks.map((m) => [m.name, m.stance])).toEqual([['queen', 'friend']]);
    // Of another colony's she knows only that she is none of hers.
    rig.site.name = 'n:7';
    rig.run(DT);
    expect(rig.marks[0].stance).toBe('neutral');
  });

  it('never tell of another player, or of who goes with one, who has something solid before her: no mark, no tremor, wherever she goes there', () => {
    rig = new Rig([WALL]);
    let z = 0;
    // One goes to and fro behind it with her guardian, two lie right against the back of it.
    const hidden = (): Target[] => [player('a2', spot(9, 0.15, 4 * Math.sin(z))), { ...animal('g:a2:1', spot(8, 0.15, 3 * Math.cos(z)), 'neutral', 0.2), sort: 'ant' }, player('a3', spot(6.42, 0.15, 1)), player('a4', spot(6.42, 0.15, -1 + 0.4 * Math.sin(z)))];
    rig.alive = hidden();
    cockpit.abilities.press('sense');
    cockpit.abilities.letGo('sense');
    rig.run(LASTS, () => {
      z += 0.05;
      rig.alive = hidden();
      expect(rig.marks).toEqual([]);
    });
    expect(rig.ripples).toEqual([]);
  });

  it('lose another player the moment she steps behind something, and show nothing of where she goes from there', () => {
    rig = new Rig([WALL]);
    const eyes = spot(0, 0.4 * LONG, 0);
    // From the open, along behind the wall and out again on its other side. Four of them, one after the other.
    const at = (i: number): Vec3 => spot(9, 0.15, -24 + i * 0.16), all = (i: number): Target[] => [0, 1, 2, 3].map((k) => player(`a${k + 2}`, at(i - 9 * k)));
    let seen = 0, hidden = 0;
    rig.alive = all(0);
    cockpit.abilities.press('sense');
    cockpit.abilities.letGo('sense');
    rig.run(10, (i) => {
      for (const m of rig.marks) expect(isOpen(rig.surface, eyes, m.at, m.round, true), `${m.name} ${m.at.z - OZ}`).toBe(true);
      if (rig.marks.some((m) => m.name === 'a2')) seen += 1;
      if (!isOpen(rig.surface, eyes, at(i), 0.3, true)) hidden += 1;
      rig.alive = all(i);
    });
    expect(hidden).toBeGreaterThan(60);
    expect(seen).toBeGreaterThan(40);
    expect(rig.ripples).toEqual([]);
  });

  it('feel an animal that moves under the ground or behind something as a ripple beside her, and one that keeps still not at all', () => {
    rig = new Rig([WALL]);
    let x = 0;
    rig.alive = [animal('i:housefly:1.2.3', spot(9, 0.2, 1))];
    rig.buried = [{ name: 'i:earthworm:1.2.3', at: spot(-8, -3, 0), round: 0.3, own: spot(-12, -3, 0) }];
    rig.begin().run(3);
    expect([rig.ripples, rig.marks]).toEqual([[], []]);
    rig.run(5, () => {
      x += 0.03;
      rig.buried = [{ name: 'i:earthworm:1.2.3', at: spot(-8, -3, 0), round: 0.3, own: spot(-12 + x, -3, 0) }];
    });
    expect(rig.marks).toEqual([]);
    expect(rig.ripples.length).toBeGreaterThanOrEqual(3);
    for (const { pieces, stance } of rig.ripples) {
      expect(stance).toBe('neutral');
      expect(pieces.length).toBeGreaterThan(20);
      // On the ground right beside her, and toward about there.
      for (const { at } of pieces) {
        expect(Math.hypot(at.x - OX, at.z - OZ)).toBeLessThan(4.3 * LONG);
        expect(Math.abs(at.y)).toBeLessThan(0.2);
      }
      const mean = pieces.reduce((sum, { at }) => ({ x: sum.x + at.x - OX, z: sum.z + at.z - OZ }), { x: 0, z: 0 }), off = Math.abs(Math.atan2(mean.z, -mean.x));
      expect(off).toBeLessThanOrEqual(FEELERS.off + 0.01);
    }
    // It has stopped: soon there is nothing more of it.
    rig.run(FEELERS.remembers + 1.5);
    const { length } = rig.ripples;
    rig.run(3);
    expect(rig.ripples).toHaveLength(length);
  });

  it('feel of nestmates at work behind the walls one at a time and faintly, and whatever else there is all the same', () => {
    rig = new Rig([WALL]);
    let x = 0;
    const mates = (): Target[] => [0, 1, 2, 3].map((k) => animal(`c:n:0:${k}`, spot(8 + k, 0.15, Math.sin(x + k) * 2), 'friend', 0.2)), step = (): void => {
      x += 0.05;
      rig.alive = mates();
    };
    step();
    cockpit.abilities.press('sense');
    cockpit.abilities.letGo('sense');
    rig.run(8, step);
    const each = rig.ripples.length, strongest = Math.max(...rig.ripples.map((r) => r.strong));
    expect(rig.ripples.every((r) => r.stance === 'friend')).toBe(true);
    // One of them: at the most one ripple in some 1.6 s.
    expect(each).toBeGreaterThan(2);
    expect(each).toBeLessThanOrEqual(6);
    expect(strongest).toBeLessThan(0.45);
    rig.run(8, () => {
      step();
      rig.buried = [{ name: 'i:earthworm:1.2.3', at: spot(-8, -3, 0), round: 0.3, own: spot(-12 + x, -3, 0) }];
    });
    const later = rig.ripples.slice(each);
    expect(later.filter((r) => r.stance === 'neutral').length).toBeGreaterThan(3);
    expect(later.some((r) => r.stance === 'friend')).toBe(true);
  });

  it('say nothing with a ripple of how far off it is but by its strength', () => {
    const from = (far: number): Rig['ripples'] => {
      rig = new Rig();
      let x = 0;
      const step = (): void => {
        x += 0.05;
        rig.buried = [{ name: 'i:earthworm:1.2.3', at: spot(far, -0.5, 0), round: 0.3, own: spot(x, -0.5, 0) }];
      };
      step();
      cockpit.abilities.press('sense');
      cockpit.abilities.letGo('sense');
      rig.run(4, step);
      return rig.ripples;
    };
    const near = from(5);
    rig.sensing.dispose();
    clearCockpit();
    const off = from(20);
    expect(off[0].pieces.map((p) => [p.at.x.toFixed(3), p.at.z.toFixed(3)])).toEqual(near[0].pieces.map((p) => [p.at.x.toFixed(3), p.at.z.toFixed(3)]));
    expect(near[0].strong).toBeGreaterThan(off[0].strong * 2);
    // And they come the sooner.
    expect(near.length).toBeGreaterThan(off.length);
  });

  const offer = (name: string, food: Offer['food'], at: Vec3, round = 0.4): Offer => ({ name, food, at, out: v3(0, 1, 0), round, flat: false, falls: 0, drop: true, inside: false });
  it('smell food and water, in the open where it is, behind something about where, and none of what is empty', () => {
    rig = new Rig([WALL]);
    rig.offers = [offer('s:flower:1.2.3', 'nectar', spot(3, 1, 5)), offer('s:dew:1.2.3', 'dew', spot(12, 0.3, 0)), offer('s:dew:4.5.6', 'dew', spot(-6, 0.3, 0)), offer('s:tree:1.2.3', 'sap', spot(-30, 0.3, 0))];
    rig.gone.add('s:dew:4.5.6');
    rig.begin();
    expect(rig.whiffs.map((w) => [w.name, w.smells, w.open])).toEqual([['s:flower:1.2.3', 'food', true], ['s:dew:1.2.3', 'water', false]]);
    expect(rig.whiffs[0].at).toEqual(spot(3, 1, 5));
    const off = apart(rig.whiffs[1].at, spot(12, 0.3, 0));
    expect(off).toBeGreaterThan(FEELERS.blur * 0.4);
    expect(rig.whiffs[1].wide).toBeGreaterThan(2);
    const { at } = rig.whiffs[1];
    rig.run(3);
    expect(rig.whiffs[1].at).toEqual(at);
    // From round the corner she would see it.
    rig.her.at = world(OX + 9, OZ);
    rig.run(1.5);
    expect(rig.whiffs.find((w) => w.smells === 'water')).toMatchObject({ open: true, at: spot(12, 0.3, 0) });
  });

  it('smell what lies close together as one, and no more at once than can be told apart', () => {
    rig = new Rig();
    rig.offers = Array.from({ length: 60 }, (_, i) => offer(`m:${i}`, 'meat', spot(4 + (i % 12) * 0.4, 0.2, Math.floor(i / 12) * 0.4)));
    rig.begin();
    expect(rig.whiffs.length).toBeLessThan(4);
    rig.offers = Array.from({ length: 60 }, (_, i) => offer(`s:flower:1.2.${i}`, 'nectar', spot((i % 8) * 4.4 - 15, 0.2, Math.floor(i / 8) * 4.4 - 15)));
    rig.run(2);
    expect(rig.whiffs).toHaveLength(FEELERS.whiffs);
  });

  it('find the trails nestmates have trodden to food, how fresh each is and which way it leads', () => {
    rig = new Rig();
    const line = (z: number, from: number, to: number): TrailPath => TrailPath.along(Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => spot(from + Math.sign(to - from) * i, 0, z)));
    const now = rig.ms / 1000;
    // One from the nest to a seed, another trodden the other way, home from a drop of dew an hour ago, and one that leads to nothing anybody has marked.
    rig.trodden.add(line(2, -40, 50));
    rig.trodden.add(line(-6, 60, -60));
    rig.trodden.add(line(9, -40, 40));
    rig.scents.lay('seed', 'seeds:1.2', { at: world(OX + 52, OZ + 2), height: 0 }, now);
    rig.scents.lay('dew', 's:dew:1.2.3', { at: world(OX + 61, OZ - 6), height: 0 }, now - 500);
    rig.begin();
    const ways = rig.trails.filter((t) => t.smells !== 'home'), leads = (t: Scent): number => Math.sign(t.line[t.line.length - 1].at.x - t.line[0].at.x);
    expect(ways.map((t) => [t.name, t.smells, leads(t)])).toEqual([['seeds:1.2', 'food', 1], ['s:dew:1.2.3', 'water', 1]]);
    expect(ways[0].strong).toBeGreaterThan(0.95);
    expect(ways[1].strong).toBeLessThan(0.3);
    // Only as much of it as is near her.
    for (const t of ways) for (const { at } of t.line) expect(apart(at, spot(0, 0, 0))).toBeLessThan(REACH + 1.5);
    // Nobody has been there for long: it is gone.
    rig.ms += 3_600_000;
    rig.run(1);
    expect(rig.trails.filter((t) => t.smells !== 'home')).toEqual([]);
  });

  it('smell the way home, to the nearest mouth of her own nest, a little of it, and in a nest none', () => {
    rig = new Rig([slab(12, 0, 0, 2, 4, 3)]);
    rig.begin().run(1);
    const [home] = rig.trails;
    expect([home.name, home.smells]).toEqual(['home', 'home']);
    const last = home.line[home.line.length - 1].at;
    expect(last.x - OX).toBeGreaterThan(20);
    expect(last.x - OX).toBeLessThan(REACH + 3);
    // Round what stands in the way.
    for (const { at } of home.line) expect(Math.abs(at.x - OX - 12) < 2 && Math.abs(at.z - OZ) < 3).toBe(false);
    // She has gone off it: it is laid anew from there.
    rig.her.at = world(OX, OZ + 18);
    rig.run(3);
    expect(Math.abs(rig.trails[0].line[0].at.z - OZ - 18)).toBeLessThan(2);
    rig.within = true;
    rig.run(1);
    expect(rig.trails).toEqual([]);
  });

  it('smell where somebody has called for help, for a minute, and the hole of a worm and the way it went', () => {
    rig = new Rig();
    rig.call({ by: 'a1', at: spot(5, 0, 5), about: '' });
    rig.hole = { into: TrailPath.along([spot(-3, 0, 0), spot(-4, -1, 0), spot(-6, -2, 0), spot(-9, -3, 0)]), dug: 4.5, fresh: 0.5 };
    rig.begin();
    expect(rig.whiffs.map((w) => [w.smells, w.at.x - OX])).toEqual([['alarm', 5], ['hole', -3]]);
    const fresh = rig.whiffs[0].strong, hole = rig.trails.find((t) => t.smells === 'hole')!;
    // Only as far as it is dug.
    expect(hole.line.map((s) => s.at.x - OX)).toEqual([-3, -4, -6]);
    rig.run(12);
    expect(rig.whiffs[0].strong).toBeLessThan(fresh);
    rig.ms += FEELERS.alarm * 1000;
    rig.run(1);
    expect(rig.whiffs.map((w) => w.smells)).toEqual(['hole']);
  });

  it('look round in small steps: in no frame do they feel along more than a few lines', () => {
    const walls = [WALL, ...Array.from({ length: 12 }, (_, i) => rod(Math.cos(i) * 10, 0, Math.sin(i) * 10, Math.cos(i) * 10, 12, Math.sin(i) * 10, 0.3))];
    rig = new Rig(walls);
    rig.alive = Array.from({ length: 14 }, (_, i) => animal(`i:aphid:1.2.${i}`, spot(Math.cos(i * 1.3) * 14, 0.3, Math.sin(i * 1.3) * 14)));
    rig.offers = Array.from({ length: 20 }, (_, i) => offer(`s:flower:1.2.${i}`, 'nectar', spot(Math.cos(i * 0.7) * 18, 0.3, Math.sin(i * 0.7) * 18)));
    const counted = vi.spyOn(rig.surface, 'nearest');
    rig.begin();
    counted.mockClear();
    let most = 0;
    rig.run(8, () => {
      most = Math.max(most, counted.mock.calls.length);
      counted.mockClear();
    });
    // Two lines of some 110 steps at the most, and a step of the way home.
    expect(most).toBeLessThan(420);
  });
});

describe('how it looks', () => {
  interface Inside { readonly field: { readonly data: Float32Array; readonly count: number; readonly mesh: THREE.Mesh } }
  const her = spot(0, 0.2, 0), line = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ({ at: spot(from + i, 0, 2), up: v3(0, 1, 0) }));
  /** Where its lights lie, in the world. */
  const lights = (view: SenseView, at: Vec3): string[] => {
    const { data, count } = (view as unknown as Inside).field;
    return Array.from({ length: count }, (_, i) => i * 16).filter((o) => data[o + 7] === 0).map((o) => [data[o] + at.x - OX, data[o + 2] + at.z - OZ].map((v) => v.toFixed(2)).join());
  };

  it('is two draws at the most, and none when it is over', () => {
    const view = new SenseView();
    view.begin();
    view.lay(her, LONG, [{ name: 's:dew:1.2.3', smells: 'water', at: spot(4, 0, 0), wide: 0.4, open: true, strong: 1 }], [{ name: 'home', smells: 'home', line: line(1, 20), from: 0, strong: 1 }]);
    view.update(her, LONG, 1, 1, [{ name: 'c:n:0:1', stance: 'friend', at: spot(3, 0.2, 3), round: 0.2 }], 0.5);
    const drawn = (): number => (view.group.visible ? view.group.children.filter((o) => o.visible).length : 0);
    expect(drawn()).toBe(2);
    expect(view.count).toBeLessThan(200);
    // Whoever is gone fades where she was last seen, and is not followed.
    view.update(her, LONG, 1, 1.1, [], DT);
    const { count } = view;
    view.update(her, LONG, 1, 2, [], 0.5);
    expect(view.count).toBeLessThan(count);
    view.update(her, LONG, 0, 3, [], DT);
    expect([drawn(), view.count]).toEqual([0, 0]);
    view.dispose();
  });

  it('keeps the lights of a trail where they are while she goes along it, and strews more of them the fresher it is', () => {
    const view = new SenseView(), on = (from: number, to: number, at: Vec3, strong = 1): string[] => {
      view.begin();
      view.lay(at, LONG, [], [{ name: 'seeds:1.2', smells: 'food', line: line(from, to), from, strong }]);
      return lights(view, at);
    };
    const first = on(0, 20, her), later = on(6, 26, spot(6.3, 0.2, 0.4)), both = later.filter((l) => Number(l.split(',')[0]) < 19.5);
    expect(both.length).toBeGreaterThan(30);
    expect(both.every((l) => first.includes(l))).toBe(true);
    const old = on(0, 20, her, 0.1);
    expect(old.length).toBeLessThan(first.length * 0.7);
    expect(old.length).toBeGreaterThan(20);
    expect(old.every((l) => first.includes(l))).toBe(true);
    view.dispose();
  });

  it('has room for all there may be at once', () => {
    const view = new SenseView();
    view.begin();
    const pieces: Ripplet[] = Array.from({ length: 35 }, (_, i) => ({ at: spot(1, 0, i * 0.1), runs: v3(0, 0, 0.1), ring: 0 }));
    for (let i = 0; i < 2 * FEELERS.tremors; i += 1) view.ripple(pieces, 'neutral', 1);
    const whiffs: Whiff[] = Array.from({ length: FEELERS.whiffs * 2 }, (_, i) => ({ name: `w${i}`, smells: 'food', at: spot(i, 0, 0), wide: 0.4, open: i % 2 === 0, strong: 1 }));
    view.lay(her, LONG, whiffs, Array.from({ length: FEELERS.trails + 2 }, (_, i) => ({ name: `t${i}`, smells: 'food' as const, line: line(-25, 25), from: 0, strong: 1 })));
    const { count } = (view as unknown as Inside).field;
    expect(count).toBeGreaterThan(700);
    // Whatever comes last would be cut off, and that would be seen.
    expect(count).toBeLessThan(1500);
    view.dispose();
  });
});
