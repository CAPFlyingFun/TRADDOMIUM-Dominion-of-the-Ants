/**
 * WHAT SHE LOOKS AT, OUT IN THE WORLD: what there is round her to point at and to use, what of it the crosshair is on and what is near her (`aim/Sight.ts` picks), and who of hers is near enough to hear her. All of it
 * is written into the cockpit, `cockpit.sees` for everybody (`aim/contract.ts`) and `cockpit.signals` for the wheel, and what is picked on the wheel it sends.
 *
 * It looks a few times a second, less often while neither she nor the picture moves, and follows whoever is alive in between.
 *
 * And the ring round whom she points at, which stays on the target for as long as the wheel is open.
 */
import { UNCLAIMED } from '../knock/Drowsy';
import * as THREE from 'three';
import { local, world } from '../../engine/world/coords';
import { toLocal, toWorld } from '../../engine/world/origin';
import { looseAround, type Loose } from '../aim/around';
import { offLine, type Line, type Target } from '../aim/contract';
import { Sight, type Close } from '../aim/Sight';
import { toneOf } from '../aim/style';
import type { AntBody } from '../ants/body';
import { bodyLength, type AntKindId } from '../ants/kinds';
import type { Loads } from '../carry/Loads';
import { antsFor, mostFor } from '../carry/weight';
import type { Colony } from '../colony/Colony';
import { isMate } from '../colony/contract';
import { COLONY_NUMBERS } from '../colony/mind';
import type { Companions } from '../companions/Companions';
import { cockpit } from '../controls/cockpit';
import type { Fight } from '../fight/Fight';
import { canBeFought } from '../fight/prey';
import { FOODS } from '../forage/foods';
import type { Forage } from '../forage/Forage';
import type { Offer } from '../forage/offers';
import type { GroundDetail } from '../ground/GroundDetail';
import { inward, nearestOn, wordOf, type Load } from '../ground/load';
import type { SurfaceWorld } from '../ground/surface';
import { LOOK, SCRAP } from '../ground/things';
import type { Guards } from '../guard/Guards';
import { isOwn } from '../guard/Guards';
import { AimRing } from '../guide/AimRing';
import { FOOD_NAMES, nameOfFood } from '../guide/Guide';
import { nearestSeed } from '../guide/look';
import type { Beasts } from '../hunters/Beasts';
import { TRUNKS } from '../hunters/kinds';
import type { Insects } from '../insects/Insects';
import { WILD } from '../insects/wild';
import { insectName, insectParts, sortOf } from '../life/names';
import type { MySettings } from '../mine';
import type { WorldLink } from '../net/link';
import { MOST_HANDS } from '../net/things';
import { ORDERS } from '../orders/contract';
import { whyNotShe } from '../orders/rules';
import type { Burden, Near } from '../orders/Signals';
import { set, v3, type Vec3 } from '../vec';
import { webTitle } from '../inspect/cards';
import type { Hung } from '../webs/Snares';
import { touching, type Touch } from '../webs/touching';
import { calledOf } from '../wild/numbers';
import { isCreature } from '../wild/species';

export interface PointerOptions {
  readonly link: WorldLink;
  readonly scene: THREE.Scene;
  readonly colony: Colony;
  readonly guards: Guards;
  /** The animals that are hers. */
  readonly companions: Companions | null;
  readonly detail: Pick<GroundDetail, 'lying'>;
  readonly forage: Pick<Forage, 'offers'>;
  readonly loads: Pick<Loads, 'lifts' | 'wantsSeed' | 'liftingOf' | 'canAsk' | 'helpers'>;
  readonly surface: SurfaceWorld;
  readonly insects: Insects | null;
  /** Those that fight back. */
  readonly beasts: Beasts | null;
  readonly fight: () => Fight | null;
  /** What lies dead, as something to bite pieces off. */
  readonly dead: () => readonly Offer[];
  /** The spiders' webs near her, and which of their threads are torn. */
  readonly webs?: () => readonly Hung[];
  readonly isTorn?: (web: string) => (thread: number) => boolean;
}

export interface PointerFrame {
  readonly her: AntBody;
  readonly dt: number;
  readonly camera: THREE.PerspectiveCamera;
  readonly firstPerson: boolean;
  /** She is awake and here, and nothing is being measured: she can use what she looks at. */
  readonly sees: boolean;
  /** She can give signals as well: not in the tutorial anthill. */
  readonly signals: boolean;
  /** She is down in a nest or in a tunnel. */
  readonly under: boolean;
  /** The animal the player moves just now (`control/`): it is always in the middle of the picture, and nobody points at it. Nor does she pick anything up meanwhile. Null or left out: she is on her own feet. */
  readonly moves?: string | null;
  /** How near to her something has to be to be lit, cm. */
  readonly far: number;
}

/** Seconds from one look to the next, and while nothing moves; and between two countings of who is there. */
const LOOKS = 0.12, STILL = 0.36, COUNTS = 0.3;
/** Nothing has moved when the eye is where it was within so much, cm, and she as well, and it looks the same way within so much. */
const MOVED = 0.03, TURNED = 2e-3;
/** What lies nearer to where the line ends than this, cm, is what she points at. A thing farther from home than this share of how far they go for meat isn't brought home. */
const LIES = 1.4, FROM_HOME = 0.6;
/** And what is to be carried, of whatever sort it is and however heavy, when it is as near as this to there, cm. */
const RIGHT_THERE = 0.35;
/**
 * What is near her (`Close.less`, in the measure of `aim/Sight.ts`): pebbles, twigs and the like matter less than what can be eaten, only so much of the way out, and what is in the store already matters least. What her
 * quest asks for matters more.
 */
const LESS = { common: 0.16, stored: 0.4, wanted: -0.15 }, COMMON_WITHIN = 0.65;
/** So much farther than she wants it is looked through: what was lit stays so a little longer (`aim/Sight.ts`). */
const FARTHER = 1.2;
/** A thread is as good as on the line that runs so near by it, cm. */
const THREAD = 0.32, WHOLE = (): boolean => false;
/** How big the ring is, as a share of how far off it is: a spot on the ground, and the least and the most for anything else. And on the ground under somebody, against how big that one is. */
/** A spider's or a beetle's legs stand about so many times as far out as its body goes. */
const LEGS = 3;
const MARK = { spot: 0.028, least: 0.036, most: 0.16, under: 1.7 };
/** Its colour round what she has locked on to. */
const LOCKED = 0xf6ae45;
/** Why nobody brings that home, and what is in a store. */
const NO_FOOD = 'Only food is brought home', STORED = 'That’s in the store already';

const eye = v3(), dir = new THREE.Vector3(), off = v3(), nearest = v3(), NOBODY: readonly Near[] = [], NOTHING: readonly Close[] = [];
const ALIVE: ReadonlySet<string> = new Set(['insect', 'ant', 'player']);
const capital = (w: string): string => w.charAt(0).toUpperCase() + w.slice(1);
const titleOf = (load: Load): string => (load.look === LOOK.meat ? 'Piece of meat' : capital(wordOf(load)));

export class Pointer {
  private readonly ring = new AimRing(LOCKED);
  private readonly under = new AimRing(LOCKED, true);
  private readonly sight: Sight;
  private her!: AntBody;
  private moves: string | null = null;
  private wait = 0;
  private counts = 0;
  /** How long ago it looked, s, and from where. */
  private age = Infinity;
  private readonly from = { eye: v3(NaN), way: v3(), her: v3() };
  private readonly touches: Touch[] = [];
  /** What she points at that could be carried, for the order about that. */
  private loose: Load | null = null;

  constructor(private readonly options: PointerOptions) {
    options.scene.add(this.ring.mesh, this.under.mesh);
    this.sight = new Sight({ surface: () => options.surface, all: () => this.all(), lying: (at) => this.lying(at) });
  }

  /** Once a frame, when everybody has moved. */
  update(f: PointerFrame): void {
    const { signals, sees } = cockpit, { link } = this.options;
    this.her = f.her;
    if (this.moves !== (f.moves ?? null)) {
      this.moves = f.moves ?? null;
      this.wait = 0;
      this.age = Infinity;
    }
    sees.isOn = f.sees;
    signals.isOn = this.options.loads.canAsk = f.signals;
    signals.me = link.me;
    if (f.signals) {
      for (const command of signals.take()) link.order(command);
      this.count(f);
    } else if (signals.isOpen || signals.live !== null || signals.near.length > 0) signals.still();
    if (!f.sees) {
      sees.on = sees.near = sees.line = this.loose = null;
      return;
    }
    const line = this.lineOf(f), at = v3(f.her.at.wx, f.her.height, f.her.at.wz);
    sees.line = line;
    this.age += f.dt;
    this.wait -= f.dt;
    if (signals.isOpen) {
      // It moves, and the mark with it. Gone, there is nothing to be told about it any more.
      const { target } = signals, now = target === null ? null : this.where(target);
      if (now !== target) signals.target = now;
      sees.on = sees.near = null;
      return;
    }
    if (this.wait > 0 || (this.age < STILL && this.isStill(line, at))) {
      if (sees.on !== null) sees.on = this.where(sees.on, line);
    } else {
      this.wait = LOOKS;
      this.age = 0;
      Object.assign(this.from, { eye: line.from, way: line.way, her: at });
      const close = this.closeBy(f), found = this.sight.look(line, at, f.firstPerson ? 0.2 : Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z) * 0.75, close);
      // What the crosshair is on comes first, if she could use it from here. Of that more is known than of what lies farther off.
      const here = found === null ? undefined : close.find((c) => c.name === found.name), on = here === undefined ? null : found?.thing === undefined ? here.make() : found;
      // A web stands before the ground and the sky, but before nothing that is somebody or of any use.
      sees.on = on ?? (found === null || found.sort === 'spot' ? this.webOn(line, found) : null) ?? found;
      // Nothing is lit for what is too heavy even with help: of that there are only the words.
      const use = on !== null && on.mg !== undefined && !this.options.loads.lifts(on.mg) ? null : on;
      sees.near = close.length === 0 ? null : use ?? this.sight.nearest(line, at, close, f.far, sees.near?.name ?? null);
      this.loose = f.signals ? this.looseAt(sees.on) : null;
      signals.load = f.signals ? this.burden() : null;
    }
    const { on } = sees;
    if (on !== null) sees.far = Math.hypot(on.at.x - at.x, on.at.y - at.y, on.at.z - at.z) - on.round;
    signals.live = f.signals ? forOrders(on) : null;
  }

  /** Who would hear her, and what she can't say just now. */
  private count({ her, dt, under }: PointerFrame): void {
    const { signals } = cockpit;
    this.counts -= dt;
    if (this.counts > 0 && !(signals.isOpen && this.counts > 0.1)) return;
    this.counts = signals.isOpen ? 0.1 : COUNTS;
    const { guards, companions, colony, link } = this.options;
    signals.near = [...guards.allies(her), ...(companions?.allies(her) ?? NOBODY), ...colony.allies(her), ...this.strangersMates(her)];
    // Who would help her to carry something, the nearest first.
    this.options.loads.helpers = signals.hearing('all').filter((a) => whyNotShe({ order: 'carry' }, a, link.me) === '').sort((a, b) => a.far - b.far).map(({ kind }) => mostFor(kind as AntKindId, link.settings.now));
    signals.load = this.burden();
    signals.owns = (link.hers.now?.length ?? 0) > 0 || link.hers.lent.some(({ may }) => may.includes('command'));
    signals.noGather = this.whyNoGather(under);
    signals.noMine = (this.options.fight()?.hunt ?? null) === null ? 'You aren’t fighting anything' : '';
  }

  /** What there is to be carried: what she has hold of, what she points at, or what others have lifted for her. */
  private burden(): Burden | null {
    const it = this.options.loads.liftingOf(this.loose);
    if (it === null) return null;
    const { load, place: { wx, height, wz }, ...about } = it;
    return { ...about, title: titleOf(load), at: v3(wx, height, wz) };
  }

  /** What lies about where the crosshair is, or null: nothing that anybody could carry. */
  private looseAt(on: Target | null): Load | null {
    if (on === null || (on.sort !== 'thing' && on.sort !== 'spot')) return null;
    if (on.thing !== undefined) return on.thing.load;
    const { options: { detail, link }, her } = this, { at } = on;
    if (Math.hypot(at.x - her.at.wx, at.y - her.height, at.z - her.at.wz) > ORDERS.aim.thing) return null;
    let best: Load | null = null, least = RIGHT_THERE;
    for (const { name, load } of looseAround(detail.lying, at, RIGHT_THERE)) {
      const it = link.things.get(name)?.by === undefined ? load() : null;
      if (it === null) continue;
      if (name === on.name) return it.load;
      // From where the line ends to the nearest of it. Of a leaf that is its rim, and nearer to its middle than that the line ends right on it.
      const p = inward(it.place, set(off, at.x - it.place.wx, at.y - it.place.height, at.z - it.place.wz), off);
      nearestOn(it.load, p, nearest);
      const isOn = it.load.form >= SCRAP && Math.hypot(p.x, p.z) < Math.hypot(nearest.x, nearest.z), far = isOn ? Math.abs(p.y) : Math.hypot(p.x - nearest.x, p.y - nearest.y, p.z - nearest.z);
      if (far >= least) continue;
      least = far;
      best = it.load;
    }
    return best;
  }

  private lineOf({ camera, firstPerson }: PointerFrame): Line {
    const { cross } = ORDERS, { x, y, z } = camera.position, from = toWorld(local(x, z));
    Object.assign(eye, { x: from.wx, y, z: from.wz });
    dir.set(0, 1 - 2 * (firstPerson ? cross.eyes : cross.behind), 0.5).unproject(camera).sub(camera.position).normalize();
    return { from: { ...eye }, way: v3(dir.x, dir.y, dir.z) };
  }

  private isStill({ from, way }: Line, at: Vec3): boolean {
    const { from: was } = this, far = (a: Vec3, b: Vec3): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z);
    return far(from, was.eye) < MOVED && far(at, was.her) < MOVED && far(way, was.way) < TURNED;
  }

  /** Before the picture is taken: the ring on the ground under whom she points at, who has a shining line round herself (`Outline.ts`), and the one round a spot she has chosen on the wheel. What lies about has a light of its own (`aim/Highlight.ts`). */
  look(camera: THREE.Camera, mine: Pick<MySettings, 'crosshair' | 'crossColor' | 'crossTones'>): void {
    const { signals, sees } = cockpit, { ring, under } = this, { isOpen } = signals, aim = isOpen ? signals.target : sees.on;
    if (aim === null || !(isOpen || (mine.crosshair !== 'off' && ALIVE.has(aim.sort)))) {
      under.look(null, 0, camera);
      return ring.look(null, 0, camera);
    }
    // As big as it is, but never too small to be seen from there, nor so big that it is all over the picture.
    const { lx, lz } = toLocal(world(aim.at.x, aim.at.z)), far = Math.hypot(lx - camera.position.x, aim.at.y - camera.position.y, lz - camera.position.z);
    if (aim.foot !== undefined) {
      ring.look(null, 0, camera);
      under.color = isOpen ? LOCKED : toneOf(mine, aim.stance);
      under.look(aim.foot, Math.max(far * MARK.least, aim.legs ?? aim.round * MARK.under), camera, isOpen ? 1 : 0.85, aim.up);
      return;
    }
    under.look(null, 0, camera);
    ring.color = isOpen ? LOCKED : toneOf(mine, aim.stance);
    // What she fights already she has to see, and not a ring over it.
    ring.look(aim.at, Math.min(far * MARK.most, Math.max(far * (aim.sort === 'spot' ? MARK.spot : MARK.least), aim.sort === 'spot' ? 0 : aim.round * 1.35)), camera, isOpen ? 0.95 : aim.name === this.options.fight()?.foeName ? 0.18 : 0.5);
  }

  // ---- What there is ------------------------------------------------------------------

  /** The web that she looks at: the nearest thread that is as good as on the line, before whatever the line ends at. */
  private webOn(line: Line, ends: Target | null): Target | null {
    const { webs, isTorn } = this.options, { her, touches } = this, reach = ORDERS.aim.web, { from, way } = line;
    let best: Target | null = null, least = ends === null ? Infinity : offLine(line, ends.at).along;
    for (const { name, web } of webs?.() ?? []) {
      if (Math.hypot(web.at.x - her.at.wx, web.at.z - her.at.wz) > reach + web.across) continue;
      const far = offLine(line, web.at).along + web.across, species = insectParts(name)?.species ?? '';
      if (far <= 0 || !isCreature(species)) continue;
      for (const { at } of touching(web, isTorn?.(name) ?? WHOLE, { at: v3(from.x + way.x * far, from.y + way.y * far, from.z + way.z * far), was: from, round: THREAD }, touches)) {
        const { along } = offLine(line, at);
        // What is right before the eye is all over the picture.
        if (along >= least || along < 2 || Math.hypot(at.x - her.at.wx, at.y - her.height, at.z - her.at.wz) > reach) continue;
        least = along;
        best = { sort: 'web', name, title: webTitle(species), at, round: 0, foe: 'That can’t be attacked', food: NO_FOOD, stance: 'foe' };
      }
    }
    return best;
  }

  private *all(): Generator<Target> {
    for (const one of this.alive()) if (one.name !== this.moves) yield one;
    const { forage, dead } = this.options, { her } = this, { aim: REACH } = ORDERS;
    for (const list of [forage.offers(), dead()]) for (const offer of list) if (Math.hypot(offer.at.x - her.at.wx, offer.at.z - her.at.wz) <= REACH.food) yield this.foodOf(offer);
  }

  /** Is it asleep (`knock/`)? */
  private sleeps(name: string): boolean {
    const { link } = this.options;
    return link.drowsy.depth(name, link.worldMs(), link.settings.now) === 2;
  }

  /** Everybody alive round her who can be seen: of a worm that is out of the ground many places, all by its one name. For whoever else asks who there is (`Inspector.ts`, `Sensing.ts`). */
  *alive(): Generator<Target> {
    const { link, insects, beasts, guards, colony, companions } = this.options, settings = link.settings.now, { her } = this, { aim: REACH } = ORDERS, foe = this.options.fight()?.foeName ?? '', held = companions?.carries ?? null;
    // Hers are nobody to be fought, and go by the name she knows them by.
    const own = (name: string, at: Vec3, round: number, foot: Vec3, up?: Vec3): Target => {
      const hers = link.hers.of(name), theirs = hers === null ? link.beasts?.ownOf(name) ?? null : null, lent = hers === null ? link.hers.lentOf(name) : null, title = hers?.name ?? lent?.it.name ?? theirs?.name ?? '', by = lent?.by ?? theirs?.by, whose = hers !== null || by === undefined ? 'yours' : `${link.people.find(({ id }) => id === by)?.name ?? 'somebody else'}’s`;
      return { sort: 'insect', name, title, at, round, foot, ...(up === undefined ? {} : { up }), foe: `${title} is ${whose}`, food: 'It’s alive', stance: 'friend' };
    };
    for (const c of insects?.about ?? []) {
      if (Math.hypot(c.at.wx - her.at.wx, c.at.wz - her.at.wz) > REACH.insect + 20) continue;
      // What she has in her jaws isn't before her: it can only be put down.
      if (sortOf(c.id) === 'own' && c.species === 'earthworm') {
        // Of one of hers as many places as of any other, but only what of it is out of the ground.
        const worm = insects?.worms.meshOf(c.id) == null ? null : insects.worms.jointsOf(c.id);
        for (let i = 1; worm !== null && i < worm.x.length - 1; i += 2) if (worm.y[i] + worm.r[i] > this.options.surface.groundAt(world(worm.x[i], worm.z[i]))) yield own(c.id, v3(worm.x[i], worm.y[i], worm.z[i]), worm.r[i], v3(worm.x[i], worm.y[i] - worm.r[i], worm.z[i]));
      } else if (sortOf(c.id) === 'own' && c.id !== held) yield own(c.id, v3(c.at.wx, c.height + c.lengthMm * 0.02, c.at.wz), c.lengthMm * 0.05, v3(c.at.wx, c.height, c.at.wz));
      const parts = /^([a-z-]+):(-?\d+),(-?\d+):(\d+)$/.exec(c.id);
      if (parts === null) continue;
      const { name: title } = WILD[c.species as keyof typeof WILD], name = insectName(parts[1], Number(parts[2]), Number(parts[3]), Number(parts[4]));
      // How strong it is she reads here of every one of them. What can be done about it is another thing (`foe`): an aphid has a level too, and can't be hunted yet. None of these hurts anybody: what she fights is the only one that is against her.
      const who = link.wild.who(name, settings);
      const about = { sort: 'insect' as const, name, title: who === null ? title : calledOf(who), foe: this.whyNoFight(c.species, name, title), food: 'It’s alive', stance: this.sleeps(name) ? 'asleep' as const : name === foe ? 'foe' as const : 'neutral' as const };
      if (c.species !== 'earthworm') {
        const long = c.lengthMm / 10;
        yield { ...about, at: v3(c.at.wx, c.height + long * 0.2, c.at.wz), round: long * 0.5, foot: v3(c.at.wx, c.height, c.at.wz) };
        continue;
      }
      const worm = insects?.worms.jointsOf(c.id) ?? null;
      if (worm === null || worm.shown < 0.5 || (insects?.worms.led.get(c.id)?.limp === true && !this.sleeps(name))) continue;
      for (let i = 1; i < worm.x.length - 1; i += 2) yield { ...about, at: v3(worm.x[i], worm.y[i], worm.z[i]), round: worm.r[i], foot: v3(worm.x[i], worm.y[i] - worm.r[i], worm.z[i]) };
    }
    // These do, whether she has done anything to them or not. As big as the body is, without the legs.
    for (const { name, species, at, height, up, size, act } of beasts?.about ?? []) {
      if (act === 'dies' || act === 'lies' || Math.hypot(at.wx - her.at.wx, at.wz - her.at.wz) > REACH.insect + 20) continue;
      const who = link.wild.who(name, settings), title = who === null ? species : calledOf(who), { middle, round } = TRUNKS[species], high = middle * size;
      if (sortOf(name) === 'own') yield own(name, v3(at.wx + up.x * high, height + up.y * high, at.wz + up.z * high), round * size, v3(at.wx, height, at.wz), up);
      else yield { sort: 'insect', name, title, at: v3(at.wx + up.x * high, height + up.y * high, at.wz + up.z * high), round: round * size, foot: v3(at.wx, height, at.wz), up, legs: round * size * LEGS, foe: this.whyNoFight(species, name, title), food: 'It’s alive', stance: this.sleeps(name) ? 'asleep' : link.drowsy.isUnclaimed(name) ? 'neutral' : 'foe' };
    }
    const ant = (sort: 'ant' | 'player', friend: boolean) => ({ id: name, name: title, kind, growth, pose: { at, height, up } }: ReturnType<WorldLink['others']>[number]): Target => {
      const long = bodyLength({ kind, growth }, settings);
      return { sort, name, title, at: v3(at.wx + up.x * long * 0.3, height + up.y * long * 0.3, at.wz + up.z * long * 0.3), round: long * 0.5, foot: v3(at.wx, height, at.wz), up, foe: '', food: '', stance: friend ? 'friend' : 'neutral' };
    };
    // In a world of her own the others are her helpers. In a room nobody is anybody's friend until there are groups, as on the map.
    const alone = link.status.state === 'solo';
    for (const o of link.others()) yield ant('player', alone)(o);
    for (const o of [...guards.ants(), ...link.guardsAbout(), ...colony.ants(), ...link.matesAbout()]) {
      if (Math.hypot(o.pose.at.wx - her.at.wx, o.pose.at.wz - her.at.wz) < REACH.ant + 10) yield ant('ant', alone || isMate(o.id) || isOwn(o.id, link.me))(o);
    }
  }

  private foodOf({ name, food, at, round, inside }: Offer): Target {
    return {
      sort: 'food', name, title: nameOfFood(food, name), at, round, foe: '', stance: FOODS[food].fills === 'water' ? 'water' : 'use',
      food: inside ? STORED : food === 'dew' || food === 'honeydew' || food === 'meat' ? '' : `${FOOD_NAMES[food]} can’t be brought home`,
    };
  }

  /** `named`: the crosshair is right on it. */
  private thingOf({ name, look, at, round, load }: Loose, named = false): Target | null {
    const thing = load(), weighs = thing === null ? null : this.weighs(thing.load.mg);
    // What she can't lift is part of the ground to her. With the crosshair on it she is told all the same how many it takes, if so many could have hold of it.
    if (thing === null || weighs === null || (!this.options.loads.lifts(weighs.mg) && !(named && (weighs.needs ?? 1) <= MOST_HANDS))) return null;
    const feeds = look === LOOK.seed || look === LOOK.meat;
    return { sort: 'thing', name, title: titleOf(thing.load), at, round, foe: '', stance: 'use', food: !feeds ? NO_FOOD : this.options.link.things.get(name)?.in === undefined ? '' : STORED, ...weighs, thing };
  }

  /** What it weighs, and how many ants like her that takes if she can't lift it alone. */
  private weighs(mg: number): { readonly mg: number; readonly needs?: number } {
    const needs = antsFor(mg, mostFor(this.her, this.options.link.settings.now));
    return needs > 1 ? { mg, needs } : { mg };
  }

  /** What is so near to her that it could be lit: food and water that are there to be had, and, with nothing in her jaws, whatever lies about. Not in the middle of a fight, nor up in the air, nor lying down. */
  private closeBy({ far }: PointerFrame): readonly Close[] {
    const { her } = this, { link, forage, dead, detail, loads } = this.options, now = link.worldMs(), at = v3(her.at.wx, her.height, her.at.wz), most = far * FARTHER, out: Close[] = [];
    if (this.moves !== null || cockpit.foe || cockpit.holds || cockpit.repose !== 'up' || her.mode !== 'surface') return NOTHING;
    for (const list of [forage.offers(), dead()]) for (const offer of list) {
      if (Math.hypot(offer.at.x - at.x, offer.at.y - at.y, offer.at.z - at.z) - offer.round > most || !link.stock.has(offer.name, now)) continue;
      out.push({ name: offer.name, at: offer.at, round: offer.round, less: 0, make: () => this.foodOf(offer) });
    }
    if (cockpit.grab === 'full') return out;
    for (const l of looseAround(detail.lying, at, most)) {
      const state = link.things.get(l.name), feeds = l.look === LOOK.seed || l.look === LOOK.meat;
      if (state?.by !== undefined || (!feeds && Math.hypot(l.at.x - at.x, l.at.y - at.y, l.at.z - at.z) - l.round > most * COMMON_WITHIN)) continue;
      out.push({ name: l.name, at: l.at, round: l.round, less: state?.in !== undefined ? LESS.stored : !feeds ? LESS.common : l.look === LOOK.seed && loads.wantsSeed ? LESS.wanted : 0, make: () => this.thingOf(l), names: () => this.thingOf(l, true) });
    }
    return out;
  }

  /** A seed or a piece of meat that lies there, farther off than what is lit. */
  private lying(to: Vec3): Target | null {
    const { link, detail } = this.options, { her } = this, isNear = ({ x, y, z }: Vec3): boolean => Math.hypot(x - to.x, y - to.y, z - to.z) <= LIES && Math.hypot(x - her.at.wx, z - her.at.wz) <= ORDERS.aim.thing;
    const foodAt = (name: string): string => (link.things.get(name)?.in === undefined ? '' : STORED), about = { sort: 'thing' as const, foe: '', stance: 'use' as const };
    for (const { load, at } of detail.lying.lying.values()) {
      const middle = v3(at.wx, at.height, at.wz);
      if (load.look === LOOK.meat && isNear(middle)) return { ...about, name: load.name, title: 'Piece of meat', at: middle, round: Math.max(0.12, load.size), food: foodAt(load.name), ...this.weighs(load.mg) };
    }
    const spot = nearestSeed(detail.lying, { at: world(to.x, to.z), height: to.y }, Infinity, (name) => link.things.get(name)?.by !== undefined), middle = spot === null ? null : v3(spot.at.wx, spot.height, spot.at.wz);
    return spot === null || middle === null || !isNear(middle) ? null : { ...about, name: spot.name, title: 'Seed', at: middle, round: Math.max(0.12, spot.round), food: foodAt(spot.name) };
  }

  /** The same one, where it is by now, or null: it is gone. What stands or lies still is where it was. Of a worm it is the part nearest to `line`, and without one the part that was marked. */
  private where(aim: Target, line: Line | null = null): Target | null {
    if (!ALIVE.has(aim.sort)) return aim;
    let best: Target | null = null, least = Infinity;
    for (const one of this.alive()) {
      if (one.name !== aim.name || one.sort !== aim.sort) continue;
      const far = line === null ? Math.hypot(one.at.x - aim.at.x, one.at.y - aim.at.y, one.at.z - aim.at.z) : offLine(line, one.at).off;
      if (far >= least) continue;
      least = far;
      best = one;
    }
    return best;
  }

  /** From her to the nearest part of somebody, cm, or null: she can't be seen, or she is gone. */
  gapTo({ sort, name }: Pick<Target, 'sort' | 'name'>): number | null {
    const { at, height } = this.her;
    let least: number | null = null;
    if (sort === 'web') {
      const { webs, isTorn } = this.options, web = webs?.().find((h) => h.name === name)?.web, reach = ORDERS.aim.web + ORDERS.aim.slack;
      return web === undefined ? null : touching(web, isTorn?.(name) ?? WHOLE, { at: v3(at.wx, height, at.wz), round: reach }, this.touches)[0]?.near ?? null;
    }
    for (const one of this.alive()) {
      if (one.name !== name || one.sort !== sort) continue;
      const gap = Math.hypot(one.at.x - at.wx, one.at.y - height, one.at.z - at.wz) - one.round;
      if (least === null || gap < least) least = gap;
    }
    return least;
  }

  private whyNoFight(species: string, name: string, title: string): string {
    if (this.options.link.drowsy.isUnclaimed(name)) return `${UNCLAIMED}. Look at it closer to claim it`;
    if (!canBeFought(species)) return `${title.replace(/y$/, 'ie')}s can’t be hunted yet`;
    const busy = this.options.fight()?.foeName ?? '';
    return busy !== '' && busy !== name ? 'One at a time: they’re at another one' : '';
  }

  private whyNoGather(under: boolean): string {
    const { site } = this.options.colony, { her } = this;
    if (under) return 'Go outside first. There’s nothing to gather in here';
    return Math.hypot(her.at.wx - site.at.wx, her.at.wz - site.at.wz) > COLONY_NUMBERS.ranges.meatWithin * FROM_HOME ? 'Too far from the nest to bring anything home' : '';
  }

  /** The ants of the nest that another phone walks: who hears her there the host knows. */
  private strangersMates({ at: { wx, wz }, height }: AntBody): readonly Near[] {
    const all = this.options.link.matesAbout();
    if (all.length === 0) return NOBODY;
    return all.filter(({ id }) => isMate(id)).map(({ id, name, kind, pose }) => ({ name: id, called: name, kind, group: 'colony' as const, told: null, far: Math.hypot(pose.at.wx - wx, pose.height - height, pose.at.wz - wz) }));
  }

  dispose(): void {
    this.ring.dispose();
    this.under.dispose();
  }
}

/** For her signals a pebble, a twig or a web is the ground it lies on or hangs over: "move here" goes there, and "gather" isn't about it. */
export function forOrders(on: Target | null): Target | null {
  return on !== null && (on.food === NO_FOOD || on.sort === 'web') ? { sort: 'spot', name: '', title: 'This spot', at: on.at, round: 0.12, foe: '', food: '' } : on;
}
