/**
 * HER FEELERS OUT IN THE WORLD (`senses/contract.ts` has the rules): while she has them down it looks round for what there is to be smelled and felt, and hands it to the picture (`senses/SenseView.ts`).
 *
 * IT KNOWS NO KIND OF ANIMAL. Who is alive round her it is told by whoever points at them (`Pointer.alive`), who is under the ground by whoever has such (`Insects.buried`), what there is to eat and drink by whoever offers it.
 * A new animal that is in those lists is in her sense as well. Only the queen it looks up by itself: nobody points at her, and in her room there is no stronger smell than hers.
 *
 * WHAT IT COSTS is feeling along a line for whatever is in the way. So it goes round and round (`round`), a step or two in a frame, and is through a few times a second; and what lies still is felt for once and not
 * again until she has gone on. Only what is laid out already is looked through. While she isn't at it, it does nothing at all.
 */
import type * as THREE from 'three';
import { world, type WorldPoint } from '../../engine/world/coords';
import type { AntBody } from '../ants/body';
import { bodyLength } from '../ants/kinds';
import { isFlying } from '../ants/motion';
import { looseAround } from '../aim/around';
import type { Target } from '../aim/contract';
import type { Colony } from '../colony/Colony';
import { SMELLS } from '../colony/scent';
import { cockpit, hushed } from '../controls/cockpit';
import type { Fight } from '../fight/Fight';
import { FOODS } from '../forage/foods';
import { meet, type Offer } from '../forage/offers';
import type { SurfaceWorld } from '../ground/surface';
import { LOOK } from '../ground/things';
import type { ThingStore } from '../ground/thingStore';
import { isGuard } from '../guard/contract';
import { isOwn } from '../guard/Guards';
import { siteOf } from '../nest/catalog';
import type { HomeNest } from '../nest/HomeNest';
import type { WorldLink } from '../net/link';
import { FEELERS, REACH, type Buried, type Live, type Mark, type Scent, type Smells, type Tremor, type Whiff } from '../senses/contract';
import { Feelers } from '../senses/Feelers';
import { aboutWhere, isOpen, noticed, tremorOf } from '../senses/notice';
import { RIPPLE_PIECES, SenseView, type Ripplet } from '../senses/SenseView';
import { TrailPath, type PathWorld, type Place, type Step } from '../trail/path';
import { cross, dot, normalize, set, v3, type Vec3 } from '../vec';

export interface SensingOptions {
  readonly link: WorldLink;
  readonly scene: THREE.Object3D;
  readonly surface: SurfaceWorld;
  /** Everybody alive round her who can be seen, of somebody long many places by the one name. */
  readonly alive: () => Iterable<Target>;
  /** And who is under the ground, seen from there. */
  readonly buried: (her: Vec3) => Iterable<Buried>;
  /** What there is to eat and drink, the dead too. */
  readonly offers: () => Iterable<Offer>;
  readonly lying: Pick<ThingStore, 'has' | 'square' | 'lying'>;
  readonly colony: Pick<Colony, 'scents' | 'trodden' | 'seconds'>;
  readonly hole: () => Fight['hole'];
  readonly home: Pick<HomeNest, 'site' | 'nest' | 'queen'>;
  readonly path: () => PathWorld;
}

export interface SensingFrame {
  readonly her: AntBody;
  /** How long she is, cm. */
  readonly length: number;
  /** Why she can't begin where she is, in words, or ''. */
  readonly not: string;
  /** She is in a nest, or in a tunnel. */
  readonly within: boolean;
  readonly dt: number;
}

/** Seeds lie about everywhere: no more of them than this are shown, however many there are. */
const SEEDS = 4;
/** So many steps of a round to a frame. */
const STEPS = 2;
/** Whether something that lies still can be seen from here is asked again once she has gone so far, cm. */
const AGAIN = 2;
/** The end of a trodden way is where a mark is, so near to it, cm. And so many cm of a way that leads somewhere else are laid from her feet. */
const ENDS = 12, LAID = REACH + 2;
/** She has gone off the way home by so much, cm, and it has been there for so long, s: it is laid anew. */
const STRAYS = 5, STAYS = 2;
/** Seconds from one ripple to the next: of what is far off, and right beside her. */
const RIPPLES = [1.9, 0.95] as const;
/** The ground a ripple runs through is looked for from so high over her feet down to so far under them, and it is drawn so high over that, in her lengths. */
const OVER = 1, UNDER = 2.4, LIFT = 0.12;
/** How wide the smell of a call for help hangs, and that of a worm at its hole, cm. */
const CALL = 1.6, HOLE = 0.8;
/** The trail a marked animal leaves (`knock/stings.ts`): a place of it is kept whenever it has gone so far, cm, so many of them at the most, and for so long, s. */
const MARKED = { every: 0.5, most: 80, keeps: 45 } as const;

interface Near {
  readonly live: Live;
  readonly far: number;
  /** Its highest place in reach, for when the nearest is hidden: of a worm in the grass some of it may be seen. */
  readonly top: Live;
  readonly buried: boolean;
}
/** Something to eat or to drink. */
interface Source {
  readonly name: string;
  readonly smells: Smells;
  readonly at: Vec3;
  readonly round: number;
  readonly far: number;
  readonly isSeed: boolean;
}
/** Something that lies still, and what was found when it was felt for. */
interface Felt {
  readonly open: boolean;
  readonly from: Vec3;
}

const isFood = (look: number): boolean => look === LOOK.seed || look === LOOK.meat;
const apart = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const flat = (a: Vec3, b: WorldPoint): number => Math.hypot(a.x - b.wx, a.z - b.wz);
const none: readonly Mark[] = Object.freeze([]);

export class Sensing {
  readonly feelers = new Feelers();
  readonly view = new SenseView();
  /** Where her feelers are: a little over her feet. */
  private readonly at = v3();
  private work: Generator<undefined, void> | null = null;
  private wait = 0;
  /** Who is in the open: null, and it is marked where it is just now. Of other players the last place where one of them was seen for certain. And what stirs, and when it does so next. */
  private open = new Map<string, Mark | null>();
  private readonly stirring = new Map<string, Tremor & { next: number }>();
  /** The next ripple, and where it runs. */
  private forming: { readonly tremor: Tremor; readonly work: Generator<undefined, readonly Ripplet[]> } | null = null;
  /** By name, where a place of its own was at the last look, and how long ago it has moved, s. */
  private readonly moved = new Map<string, { at: Vec3; ago: number }>();
  private readonly felt = new Map<string, Felt>();
  private whiffs: readonly Whiff[] = [];
  private scents: readonly Scent[] = [];
  /** Something is to be laid anew. */
  private stale = false;
  private turn = 0;
  /** Where an animal a Marking Sting has left scent on has gone: its places and when it was there, s of the world. It is kept whether her feelers are down or not, for scent is laid when nobody smells it. */
  private readonly marked = new Map<string, { readonly line: { readonly at: Vec3; readonly up: Vec3; readonly when: number }[] }>();
  /** Calls for help, where and when they were made, by the world's clock, s. */
  private readonly calls: { readonly name: string; readonly at: Vec3; readonly since: number }[] = [];
  private way: { readonly path: TrailPath; age: number } | null = null;
  private readonly offCalled: () => void;

  /** `clock`: ms, for how long a frame may take over the way home. */
  constructor(private readonly options: SensingOptions, private readonly clock: () => number = () => performance.now()) {
    options.scene.add(this.view.group);
    let n = 0;
    this.offCalled = options.link.mates.onCalled(({ at }) => {
      this.calls.push({ name: `call ${n += 1}`, at: v3(at.x, at.y, at.z), since: this.now });
      if (this.calls.length > FEELERS.whiffs) this.calls.shift();
    });
  }

  /** How old the world is, s. */
  private get now(): number {
    return this.options.link.worldMs() / 1000;
  }

  /** Her feelers, how far they reach by now, cm, and how much of it is there, 0..1. Null: she isn't at it. For whatever lights up under them by itself (`webs/WebsView.ts`). */
  get front(): { readonly at: Vec3; readonly reach: number; readonly much: number } | null {
    const { age, there } = this.feelers;
    return there <= 0 ? null : { at: this.at, reach: Math.min(1, age / FEELERS.comes) * REACH, much: there };
  }

  /** The pace she may go at, 1 a creep .. 5 a rush. `easy`: the one at which her breath comes back. */
  most(easy: number): number {
    return this.feelers.isOn && FEELERS.slows ? easy : Infinity;
  }

  /** How far her head is down over it, rad. */
  get head(): number {
    return this.feelers.isOn ? FEELERS.head : 0;
  }

  /** Once a frame, when everybody has moved. What comes back is to be said to her, or ''. */
  /** Her feelers are down. */
  get isOn(): boolean {
    return this.feelers.isOn;
  }

  update({ her, length, not, within, dt: real }: SensingFrame): string {
    const { feelers, view, at } = this, dt = hushed() ? 0 : real, before = feelers.uses;
    // A hop is nothing.
    const why = not !== '' ? not : isFlying(her) ? 'Land first' : her.mode === 'water' ? 'Not in the water' : her.repose !== 'up' ? 'Get up first' : '', says = feelers.step(dt, cockpit.abilities, { not: why, goesOn: why === '' });
    if (feelers.uses !== before) this.begin();
    set(at, her.at.wx + her.up.x * 0.4 * length, her.height + her.up.y * 0.4 * length, her.at.wz + her.up.z * 0.4 * length);
    this.lays();
    if (feelers.there <= 0) {
      if (view.group.visible) view.update(at, length, 0, 0, none, dt);
      return says;
    }
    if (feelers.isOn && dt > 0) this.look(her, length, within, dt);
    if (this.stale) view.lay(at, length, this.whiffs, this.scents);
    this.stale = false;
    view.update(at, length, feelers.there, feelers.age, this.marks(), dt);
    return says;
  }

  /** Where every marked animal is now: that is where its scent is from this moment on. Nothing is asked of the host but who is marked (`knock/`). */
  private lays(): void {
    const { link } = this.options, { marked } = this, drowsy = link.drowsy as WorldLink['drowsy'] | undefined;
    if (drowsy === undefined || (drowsy.size === 0 && marked.size === 0)) return;
    const ms = link.worldMs(), now = ms / 1000;
    for (const { name, at } of this.alive()) {
      if (drowsy.ailAt(name, 'marked', ms) === null) continue;
      const was = marked.get(name) ?? { line: [] }, last = was.line[was.line.length - 1];
      if (last !== undefined && apart(last.at, at) < MARKED.every) continue;
      marked.set(name, was);
      was.line.push({ at: { ...at }, up: { x: 0, y: 1, z: 0 }, when: now });
      while (was.line.length > MARKED.most || (was.line.length > 0 && now - was.line[0].when > MARKED.keeps)) was.line.shift();
    }
    for (const [name, { line }] of marked) if (line.length === 0 || drowsy.ailAt(name, 'marked', ms) === null) marked.delete(name);
  }

  /** The trails of those that are marked, as much of each as is near her. The older the mark, the fainter: at the end of its time it is hardly there. */
  private markedTrails(): readonly Scent[] {
    const { link } = this.options, ms = link.worldMs(), drowsy = link.drowsy as WorldLink['drowsy'] | undefined;
    if (drowsy === undefined) return [];
    return [...this.marked].flatMap(([name, { line }]): Scent[] => {
      const ail = drowsy.ailAt(name, 'marked', ms);
      if (ail === null || line.length < 2) return [];
      const left = (ail.until - ms) / Math.max(1, ail.until - ail.from), steps: Step[] = [];
      for (const { at, up } of line) {
        const was = steps[steps.length - 1];
        steps.push({ at, up, along: was === undefined ? 0 : was.along + apart(was.at, at) });
      }
      return [...this.part(`mark ${name}`, 'mark', { steps }, Math.max(0.05, left))];
    });
  }

  private begin(): void {
    this.view.begin();
    this.work = this.forming = null;
    this.wait = 0;
    this.open = new Map();
    this.whiffs = this.scents = [];
    this.way = null;
    for (const known of [this.stirring, this.moved, this.felt]) known.clear();
  }

  private look(her: AntBody, length: number, within: boolean, dt: number): void {
    for (const m of this.moved.values()) m.ago += dt;
    this.wait -= dt;
    if (this.work === null && this.wait <= 0) {
      this.work = this.round(within);
      this.wait = FEELERS.every;
    }
    for (let i = 0; i < STEPS && this.work !== null; i += 1) if (this.work.next().done === true) this.work = null;
    this.leadHome(her, within, dt);
    this.tremble(her, length, dt);
  }

  // ---- Once round ---------------------------------------------------------------------

  private *round(within: boolean): Generator<undefined, void> {
    const { surface } = this.options, near = this.living(), open = new Map<string, Mark | null>(), stirs: Live[] = [];
    yield;
    for (const one of near) {
      const { live, far, top, buried } = one, m = this.moved.get(live.name);
      let there = live, sees = !buried && isOpen(surface, this.at, live.at, live.round, live.isPlayers);
      if (!buried && !sees && top !== live) {
        yield;
        there = top;
        sees = isOpen(surface, this.at, top.at, top.round, live.isPlayers);
      }
      const how = noticed(live, { far, open: sees, stirs: m !== undefined && m.ago < FEELERS.remembers });
      if (how === 'mark' && open.size < FEELERS.marks) open.set(live.name, live.isPlayers ? there : null);
      else if (how === 'tremor') stirs.push(live);
      if (!buried) yield;
    }
    this.open = open;
    // Whatever isn't one of hers first.
    const felt = [...stirs.filter(({ stance }) => stance !== 'friend'), ...stirs.filter(({ stance }) => stance === 'friend').slice(0, FEELERS.mates)].slice(0, FEELERS.tremors);
    for (const name of this.stirring.keys()) if (!felt.some((o) => o.name === name)) this.stirring.delete(name);
    felt.forEach((live, i) => this.stirring.set(live.name, { ...tremorOf(live, this.at, this.feelers.uses), next: this.stirring.get(live.name)?.next ?? 0.15 * i }));
    const whiffs: Whiff[] = [], lies: Vec3[] = [];
    let seeds = 0;
    for (const { name, smells, at, round, far, isSeed } of this.smelling()) {
      if (whiffs.length >= FEELERS.whiffs) break;
      if ((isSeed && seeds >= SEEDS) || lies.some((o, i) => whiffs[i].smells === smells && apart(o, at) < FEELERS.patch)) continue;
      if (isSeed) seeds += 1;
      let known = this.felt.get(name);
      if (known === undefined || apart(known.from, this.at) > AGAIN) {
        known = { open: isOpen(surface, this.at, v3(at.x, at.y + 0.5 * round, at.z), round), from: { ...this.at } };
        this.felt.set(name, known);
        yield;
      }
      lies.push(at);
      whiffs.push({ name, smells, at: known.open ? at : aboutWhere(at), wide: known.open ? round : Math.max(round, FEELERS.blur * 0.8), open: known.open, strong: 0.5 + 0.5 * (1 - far / REACH) });
    }
    yield;
    const hole = this.options.hole(), leads = hole === null ? [] : this.part('hole', 'hole', hole.into, 0.25 + 0.75 * hole.fresh, false, hole.dug), mouth = hole?.into.steps[0]?.at;
    this.whiffs = [...this.called(), ...(hole === null || mouth === undefined || apart(mouth, this.at) > REACH ? [] : [{ name: 'hole', smells: 'hole' as const, at: mouth, wide: HOLE, open: true, strong: 0.25 + 0.75 * hole.fresh }]), ...whiffs];
    this.scents = [...this.markedTrails(), ...this.ways(), ...(this.way === null || within ? [] : this.part('home', 'home', this.way.path, 0.8)), ...leads];
    this.stale = true;
  }

  private *alive(): Generator<Target> {
    const { alive, link, home: { site, queen: { at, height, up } } } = this.options, long = bodyLength('queen', link.settings.now), high = 0.3 * long;
    yield* alive();
    yield { sort: 'ant', name: 'queen', title: '', at: v3(at.wx + up.x * high, height + up.y * high, at.wz + up.z * high), round: 0.5 * long, foe: '', food: '', stance: site.name === link.life.home ? 'friend' : 'neutral' };
  }

  /** Everybody alive in reach, the nearest first, and which of them have moved since the last look. */
  private living(): readonly Near[] {
    const { buried, link } = this.options, { at: her, moved } = this, near = new Map<string, Near>(), seen = new Set<string>();
    const stirs = (name: string, own: Vec3): void => {
      const was = moved.get(name);
      if (was === undefined) moved.set(name, { at: { ...own }, ago: Infinity });
      else if (apart(was.at, own) >= FEELERS.stirs) Object.assign(was, { at: { ...own }, ago: 0 });
      seen.add(name);
    };
    for (const { sort, name, at, round, stance = 'neutral' } of this.alive()) {
      // Of somebody long the place that is named first is always the same one.
      if (!seen.has(name)) stirs(name, at);
      const far = apart(at, her) - round;
      if (far > REACH) continue;
      const live: Live = { name, stance, isPlayers: sort === 'player' || (isGuard(name) && !isOwn(name, link.me)), at, round }, was = near.get(name);
      near.set(name, was === undefined ? { live, far, top: live, buried: false } : { live: far < was.far ? live : was.live, far: Math.min(far, was.far), top: at.y > was.top.at.y ? live : was.top, buried: false });
    }
    for (const { name, at, round, own } of buried(her)) {
      const far = apart(at, her) - round;
      if (far > REACH || near.has(name)) continue;
      stirs(name, own);
      const live: Live = { name, stance: 'neutral', isPlayers: false, at, round };
      near.set(name, { live, far, top: live, buried: true });
    }
    for (const name of moved.keys()) if (!seen.has(name)) moved.delete(name);
    return [...near.values()].sort((a, b) => a.far - b.far);
  }

  /** Food and water in reach that there is some of, the nearest first. */
  private smelling(): readonly Source[] {
    const { offers, lying, link } = this.options, { at: her } = this, now = link.worldMs(), all: Source[] = [];
    const take = (name: string, smells: Smells, at: Vec3, round: number, isSeed = false): void => {
      const far = apart(at, her) - round;
      if (far <= REACH) all.push({ name, smells, at, round, far, isSeed });
    };
    for (const { name, food, at, round } of offers()) if (apart(at, her) - round <= REACH && link.stock.has(name, now)) take(name, FOODS[food].fills === 'water' ? 'water' : 'food', at, round);
    for (const { name, look, at, round } of looseAround(lying, her, REACH, isFood)) if (link.things.get(name)?.by === undefined) take(name, 'food', at, round, look === LOOK.seed);
    return all.sort((a, b) => a.far - b.far);
  }

  /** Where somebody has called for help lately. */
  private called(): readonly Whiff[] {
    const { now, calls, at: her } = this;
    while (calls.length > 0 && now - calls[0].since > FEELERS.alarm) calls.shift();
    return calls.filter(({ at }) => apart(at, her) < REACH + CALL).map(({ name, at, since }) => ({ name, smells: 'alarm', at, wide: CALL, open: true, strong: Math.max(0.15, 1 - (now - since) / FEELERS.alarm) }));
  }

  // ---- Trails --------------------------------------------------------------------------

  /** As much of a trail as is near her, leading from its first place to its last or the other way round. */
  private part(name: string, smells: Smells, { steps }: { readonly steps: readonly Step[] }, strong: number, back = false, to = Infinity): readonly Scent[] {
    const { at: her } = this;
    let first = -1, last = -1;
    for (let i = 0; i < steps.length && steps[i].along <= to; i += 1) {
      if (apart(steps[i].at, her) > REACH + 1) continue;
      if (first < 0) first = i;
      last = i;
    }
    if (last - first < 1) return [];
    const some = steps.slice(first, last + 1), end = steps[steps.length - 1].along;
    return [{ name, smells, line: back ? some.reverse() : some, from: back ? end - steps[last].along : steps[first].along, strong }];
  }

  /** Where nestmates go to and fro with food and water: to each thing somebody has marked the one way of those trodden lately that comes nearest to her, and the freshest of them. */
  private ways(): readonly Scent[] {
    const { colony: { scents, trodden, seconds } } = this.options, { at } = this, her: Place = { at: world(at.x, at.z), height: at.y }, out: Scent[] = [];
    for (const mark of SMELLS.flatMap((what) => scents.of(what, her, seconds))) {
      let best: Scent | null = null, least = Infinity;
      for (const way of trodden.all) {
        const { steps } = way, ahead = flat(steps[steps.length - 1].at, mark.at.at), behind = flat(steps[0].at, mark.at.at);
        if (Math.min(ahead, behind) > ENDS) continue;
        const [part] = this.part(mark.name, mark.what === 'dew' ? 'water' : 'food', way, scents.now(mark, seconds), behind < ahead), far = part === undefined ? Infinity : Math.min(...part.line.map((s) => apart(s.at, at)));
        if (part === undefined || far >= least) continue;
        least = far;
        best = part;
      }
      if (best !== null) out.push(best);
    }
    return out.sort((a, b) => b.strong - a.strong).slice(0, FEELERS.trails);
  }

  /** The way home from where she stands, felt out a little at a time. In a nest she needs none. */
  private leadHome(her: AntBody, within: boolean, dt: number): void {
    const { way } = this;
    if (way !== null) {
      way.age += dt;
      const { steps } = way.path;
      if (way.age > STAYS && her.mode === 'surface' && steps.length > 0 && !steps.some(({ at }) => flat(at, her.at) < STRAYS)) this.way = null;
    }
    if (within || her.mode !== 'surface') return;
    if (this.way === null) {
      const to = this.mouthOf(her);
      if (to === null) return;
      this.way = { path: TrailPath.outside(her, to, this.options.path()), age: 0 };
    }
    // A little of it to a frame, more of that where something is to be gone round: it is laid out before her as if she were finding it.
    const began = this.clock();
    this.way.path.grow(LAID, () => this.clock() - began >= FEELERS.laying);
  }

  /** The nearest way into the nest she lives in, if that isn't too far to be smelled. */
  private mouthOf({ at, height }: AntBody): Place | null {
    const { link, home: { site, nest } } = this.options, own = link.life.home, there = own === null ? null : siteOf(own);
    if (there === null) return null;
    const mouths: readonly Place[] = site.name === own ? nest.plan.mouths.map((m) => ({ at: world(nest.at.wx + m.at.x, nest.at.wz + m.at.z), height: nest.base + m.at.y })) : [{ at: there.at, height }];
    const far = ({ at: { wx, wz } }: Place): number => Math.hypot(wx - at.wx, wz - at.wz), best = mouths.reduce((a, b) => (far(b) < far(a) ? b : a));
    return far(best) > FEELERS.home || far(best) < 2 ? null : best;
  }

  // ---- In every frame ------------------------------------------------------------------

  /** Those in the open, where they are now. Another player is where she was last seen. */
  private marks(): readonly Mark[] {
    const { open, at: her, options: { surface } } = this;
    if (open.size === 0) return none;
    const all = new Map<string, { readonly mark: Mark; readonly far: number }>();
    for (const { name, stance = 'neutral', at, round } of this.alive()) {
      if (!open.has(name)) continue;
      const far = apart(at, her) - round, was = all.get(name);
      if (was === undefined || far < was.far) all.set(name, { mark: { name, stance, at, round }, far });
    }
    // Other players are looked at again all the time, one in a frame, and only that takes the mark of one along: as soon as there is something solid before her, nothing says where she goes from there.
    const players = [...all.values()].filter(({ mark }) => open.get(mark.name) !== null), one = players[(this.turn += 1) % Math.max(1, players.length)]?.mark;
    if (one !== undefined) {
      if (isOpen(surface, her, one.at, one.round, true)) open.set(one.name, { ...one, at: { ...one.at } });
      else {
        open.delete(one.name);
        all.delete(one.name);
      }
    }
    return [...all.values()].map(({ mark }) => open.get(mark.name) ?? mark);
  }

  /** What stirs sends ripples through the ground, one after the other, the nearer the sooner. Where the next one runs is found ring by ring, one in a frame. */
  private tremble(her: AntBody, length: number, dt: number): void {
    for (const t of this.stirring.values()) {
      t.next -= dt;
      if (t.next > 0 || this.forming !== null) continue;
      t.next = RIPPLES[0] + (RIPPLES[1] - RIPPLES[0]) * t.strong;
      this.forming = { tremor: t, work: this.forms(her, length, t) };
    }
    const { forming } = this, step = forming?.work.next();
    if (forming === null || step?.done !== true) return;
    this.forming = null;
    this.view.ripple(step.value, forming.tremor.stance, forming.tremor.strong);
    this.stale = true;
  }

  /** Where the rings of a ripple run over whatever is round her. */
  private *forms({ at: { wx, wz }, height, up: { ...up }, forward }: AntBody, length: number, { toward }: Tremor): Generator<undefined, readonly Ripplet[]> {
    const { surface } = this.options, way = v3(toward.x, 0, toward.z), k = dot(way, up), down = v3(-up.x, -up.y, -up.z);
    // Along what she stands on. Is it straight behind a wall she is on, it is before her.
    set(way, way.x - up.x * k, -up.y * k, way.z - up.z * k);
    if (dot(way, way) < 0.02) set(way, forward.x, forward.y, forward.z);
    const x = normalize(way), z = cross(v3(), up, x), n = v3(), spots: (Vec3 | null)[] = [], over = OVER * length;
    for (const [i, piece] of RIPPLE_PIECES.entries()) {
      if (i > 0 && piece.ring !== RIPPLE_PIECES[i - 1].ring) yield;
      const a = piece.x * length, b = piece.z * length, spot = meet(surface, v3(wx + x.x * a + z.x * b + up.x * over, height + x.y * a + z.y * b + up.y * over, wz + x.z * a + z.z * b + up.z * over), down, UNDER * length, n);
      spots.push(spot === null ? null : v3(spot.x + n.x * LIFT * length, spot.y + n.y * LIFT * length, spot.z + n.z * LIFT * length));
    }
    return RIPPLE_PIECES.flatMap(({ ring }, i) => {
      // From the one before it to the one after it, as far as they are of the same ring.
      const spot = spots[i], beside = (k: number): Vec3 | null => (RIPPLE_PIECES[k]?.ring === ring ? spots[k] : null), before = beside(i - 1), after = beside(i + 1), a = before ?? spot, b = after ?? spot, share = before !== null && after !== null ? 0.5 : 1;
      return spot === null || a === null || b === null || a === b ? [] : [{ at: spot, runs: v3((b.x - a.x) * share, (b.y - a.y) * share, (b.z - a.z) * share), ring }];
    });
  }

  dispose(): void {
    this.offCalled();
    this.view.dispose();
  }
}
