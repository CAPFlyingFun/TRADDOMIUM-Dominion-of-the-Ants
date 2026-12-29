/**
 * WATCHING THE ANIMALS (Settings → DEV, "Show what animals are at"): a line over each animal near her that says what it is, how hungry, and what it is doing with whom. For Joshua and ChatGPT, who want to see whether they live as they should
 * and to say what is wrong with it. In her own world only, for there are no wild animals in a room yet.
 *
 * It asks whoever has them live: the minds of those that fight back (`hunters/`) and the engine for the others (`insects/`). What each of them is at in words is `doingWords.ts`, and where that stands on the glass `controls/AnimalTags.ts`.
 *
 * WHOM IT NAMES, and what is said of them, is looked at a few times a second. Where each of them is, in every frame.
 */
import * as THREE from 'three';
import { unitsOfMm } from '../../engine/creatures/species';
import type { CreatureState } from '../../engine/creatures/state';
import { world, type WorldPoint } from '../../engine/world/coords';
import { toLocal } from '../../engine/world/origin';
import type { Beasts } from '../hunters/Beasts';
import type { Moved } from '../hunters/contract';
import { TRUNKS } from '../hunters/kinds';
import type { Mind } from '../hunters/mind/Mind';
import type { Insects } from '../insects/Insects';
import { nameOf } from '../insects/wild';
import { insectIdOf } from '../life/names';
import type { WorldLink } from '../net/link';
import { WATCH } from '../settings';
import { calledOf } from '../wild/numbers';
import type { CreatureKey } from '../wild/species';
import { habitsFor } from '../wildlife/habits';
import { kindFor } from '../wildlife/kinds';
import { hungerWords, hunterWords, lineOf, smallWords, whomWords } from './doingWords';

/** What is said of one of them. */
export interface AnimalTag {
  readonly name: string;
  /** The back of what it is about, on the screen: 0..1 from its left and from its top. And how far that one goes from there to either side and down, against how high the screen is. */
  readonly x: number;
  readonly y: number;
  readonly round: number;
  readonly low: number;
  /** One line or two. */
  readonly words: string;
  /** It is after her. */
  readonly strong: boolean;
  /** It is another player's name (`scene/Names.ts`): the colour the game has given her, how big it is written, against a line about an animal, and how clearly it shows, 0..1. */
  readonly player?: { readonly color: string; readonly size: number; readonly much: number };
}

export interface AnimalWatchOptions {
  readonly link: Pick<WorldLink, 'me' | 'wild' | 'settings'>;
  readonly insects: { readonly about: Insects['about']; readonly mealOf: Insects['mealOf']; readonly worms: Pick<Insects['worms'], 'jointsOf' | 'led'> };
  readonly beasts: { readonly about: Beasts['about']; readonly minds: { find(name: string): Pick<Mind, 'after' | 'tells'> | null } } | null;
  /** How high the ground is there, cm: what of a worm is over it. */
  readonly groundAt: (at: WorldPoint) => number;
}

/** One that is named just now. */
interface Watched {
  readonly name: string;
  readonly words: string;
  readonly strong: boolean;
  /** Half as long as it is, and how far over its feet the words stand, cm. Of a worm: half as thick and as thick as it is, for only that part of it counts. */
  readonly half: number;
  readonly tall: number;
  /** Where the words stand on it, cm: x = wx, y = height, z = wz. False: it isn't to be seen. */
  readonly top: (out: THREE.Vector3) => boolean;
}

/** Of how long it is: so high over its feet is the back of an animal the engine has live. And so much higher than the back of one that fights back the words stand, or its knees would be in them. */
const BACK = 0.45, OVER = 1.4;
/** A worm is seen from when so much of it is there, 0..1; and where it lies so much of its thickness over the ground. Every so manyth of its joints is looked at. */
const THERE = 0.5, OUT = 0.3, JOINTS = 3;
/** Seen from above, what of it lies before its feet is lower in the picture: so much of half its length. */
const BEFORE = 0.5;
/** Somewhat outside the picture something is still said of one, or the words would go before the animal does. And cm: nothing is nearer to the eye than this. */
const ASIDE = 0.03, NEAREST = 0.1;

export class AnimalWatch {
  private readonly watched: Watched[] = [];
  private readonly tags: AnimalTag[] = [];
  private readonly at = new THREE.Vector3();
  private next = 0;

  constructor(private readonly options: AnimalWatchOptions) {}

  /** Once the camera is in its place: what there is to say, the nearest first. The same list every time. `now`: s. */
  look(camera: THREE.PerspectiveCamera, her: { readonly at: WorldPoint; readonly height: number }, now = performance.now() / 1000): readonly AnimalTag[] {
    const { watched, tags, at } = this;
    if (now >= this.next) {
      this.next = now + WATCH.every;
      this.finds(her);
    }
    const high = 2 * Math.tan((camera.fov * Math.PI) / 360);
    tags.length = 0;
    for (const { name, words, strong, half, tall, top } of watched) {
      if (!top(at)) continue;
      const { lx, lz } = toLocal(world(at.x, at.z)), cm = 1 / (high * Math.max(NEAREST, at.set(lx, at.y, lz).distanceTo(camera.position)));
      at.project(camera);
      const x = (at.x + 1) / 2, y = (1 - at.y) / 2;
      if (at.z < 1 && x > -ASIDE && x < 1 + ASIDE && y > -ASIDE && y < 1 + ASIDE) tags.push({ name, x, y, round: half * cm, low: (tall + BEFORE * half) * cm, words, strong });
    }
    return tags;
  }

  /** Whoever is near her, and what each of them is at. */
  private finds({ at: { wx, wz }, height }: { readonly at: WorldPoint; readonly height: number }): void {
    const { watched, options: { insects, beasts } } = this, near: { readonly far: number; readonly one: Watched }[] = [];
    const nearest = <T>(all: readonly T[], within: number, most: number, farOf: (one: T) => number, watch: (one: T) => Watched | null): void => {
      const some = all.map((one) => ({ one, far: farOf(one) })).filter(({ far }) => far < within).sort((a, b) => a.far - b.far).slice(0, most);
      for (const { one, far } of some) {
        const w = watch(one);
        if (w !== null) near.push({ far, one: w });
      }
    };
    nearest(beasts?.about ?? [], WATCH.big, WATCH.bigMost, (m) => Math.hypot(m.at.wx - wx, m.height - height, m.at.wz - wz), (m) => this.hunter(m));
    // A worm down in the soil is nobody to be seen, and there are many of them. Of one that is out it is the nearest part that counts.
    const away = (c: CreatureState): number => {
      if (c.species !== 'earthworm') return Math.hypot(c.at.wx - wx, c.height - height, c.at.wz - wz);
      const i = this.partOf(c.id, wx, wz), worm = insects.worms.jointsOf(c.id);
      return i < 0 || worm === null ? Infinity : Math.hypot(worm.x[i] - wx, worm.y[i] - height, worm.z[i] - wz);
    };
    nearest(insects.about, WATCH.small, WATCH.smallMost, away, (c) => this.small(c, wx, wz));
    near.sort((a, b) => a.far - b.far);
    watched.length = 0;
    for (const { one } of near) watched.push(one);
  }

  /** Which joint of a worm that is out of the ground is nearest to there, or -1: none is. */
  private partOf(id: string, wx: number, wz: number): number {
    const { insects, groundAt } = this.options, worm = insects.worms.jointsOf(id);
    let best = -1, least = Infinity;
    if (worm === null || worm.shown < THERE) return best;
    for (let i = 0; i < worm.x.length; i += JOINTS) {
      const far = Math.hypot(worm.x[i] - wx, worm.z[i] - wz);
      if (far >= least || worm.y[i] + (1 - 2 * OUT) * worm.r[i] < groundAt(world(worm.x[i], worm.z[i]))) continue;
      least = far;
      best = i;
    }
    return best;
  }

  private called(name: string): string {
    const { wild, settings } = this.options.link, who = wild.who(name, settings.now);
    return who === null ? '' : calledOf(who);
  }

  private hunter(m: Moved): Watched | null {
    const { name, species, act } = m, { link: { me }, beasts } = this.options, called = this.called(name), mind = beasts?.minds.find(name) ?? null, { hunger } = habitsFor(species) ?? {};
    if (called === '' || mind === null) return null;
    const { tells: { doing, on, hunger: has } } = mind, isDone = act === 'dies' || act === 'lies';
    const words = lineOf(called, hunger === undefined || doing === 'eats' || isDone ? '' : hungerWords(has, hunger), hunterWords(species, act, doing, on === null ? '' : whomWords(on, me)));
    return {
      name, words, strong: !isDone && mind.after === me, half: 0.05 * kindFor(species).lengthMm[1] * m.size, tall: OVER * TRUNKS[species].back * m.size, top: (out) => {
        const { at, height, up, size } = m, high = OVER * TRUNKS[species].back * size;
        out.set(at.wx + up.x * high, height + up.y * high, at.wz + up.z * high);
        return true;
      },
    };
  }

  /** What one of those is at that the engine has live. */
  private does(c: CreatureState): string {
    const { insects } = this.options, led = insects.worms.led.get(c.id);
    return led === undefined ? smallWords(c.species as CreatureKey, c.behaviour, insects.mealOf(c)) : led.limp ? 'dead' : 'struggles';
  }

  /** The same for whoever looks at one of them closely (`inspect/`), by its name in the world. '': it is none of those, or isn't about. */
  doingOf(name: string): string {
    const id = insectIdOf(name), c = id === null ? undefined : this.options.insects.about.find((one) => one.id === id);
    return c === undefined ? '' : this.does(c);
  }

  private small(c: CreatureState, wx: number, wz: number): Watched | null {
    const { insects } = this.options, name = nameOf(c.id) ?? '', { species } = c, called = name === '' ? '' : this.called(name), hunger = habitsFor(species as CreatureKey)?.hunger;
    if (called === '') return null;
    const isBusy = hunger === undefined || c.behaviour === 'feed' || insects.worms.led.has(c.id), words = lineOf(called, isBusy ? '' : hungerWords(insects.mealOf(c).hunger, hunger), this.does(c));
    if (species !== 'earthworm') {
      return { name, words, strong: false, half: 0.5 * unitsOfMm(c.lengthMm), tall: BACK * unitsOfMm(c.lengthMm), top: (out) => {
        out.set(c.at.wx, c.height + BACK * unitsOfMm(c.lengthMm), c.at.wz);
        return true;
      } };
    }
    const part = this.partOf(c.id, wx, wz);
    const thick = insects.worms.jointsOf(c.id)?.r[part] ?? 0;
    return { name, words, strong: false, half: thick, tall: 2 * thick, top: (out) => {
      const worm = insects.worms.jointsOf(c.id);
      if (worm === null || part < 0) return false;
      out.set(worm.x[part], worm.y[part] + worm.r[part], worm.z[part]);
      return true;
    } };
  }
}
