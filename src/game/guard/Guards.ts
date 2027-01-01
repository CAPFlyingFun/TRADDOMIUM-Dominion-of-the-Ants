/**
 * HER GUARDIANS, ON HER OWN PHONE: their bodies are walked here, as the nest's ants are (`colony/Walker.ts`), for the host doesn't know the
 * ground. Who they are, how it is with them and whom they may go for the host says (`Escort.ts`, `rules.ts`).
 *
 * WHAT EACH IS AT goes by what is most urgent, and nothing below counts as long as something above it does (after Thronemound's
 * `creatureBrain`: "the order IS the design"):
 *
 *   beaten     she lies where she fell
 *   (whatever she has been told, `orders/`, is looked at in the same order: a fight she was told to begin is a fight, and so on)
 *   hurt       with little health left she keeps out of it, until she has mended
 *   spent      out of breath she steps back until she has her second wind
 *   between    somebody is after her: they stand between him and her (`stand.ts`), and he can't walk through them (`fight/inTheWay.ts`). They hurt nobody by that, so the passive ones do it as well
 *   fights     they help her with the animal SHE is fighting or has called about
 *   leaves     they are to go home, there has been peace for a while: they do, on foot
 *   carries    she was told to help with something heavy, or to lift what lies there (`carry/help.ts`)
 *   stays      she was told to wait somewhere. She goes there, and back there after everything else
 *   gathers    she was told to bring something home; or nothing is wanted of them: the workers see to what there is to be had near her and bring it home, along the same trails of scent as those of
 *              the nest (`Colony.gathers`; Joshua, 2026-12-28). The major stays with her, and so does whoever is the only one left. Called, or with a fight
 *              on, they drop what they have and come
 *   rests      she lies down: so do they, but for one who keeps watch
 *   follows    `follow.ts`
 *
 * THEY ARE THERE FOR HER, NOT FOR THE FIGHT. When she has got away from it, or has nothing more to do with it, they let go and come after her,
 * and none goes farther from her after an enemy than `leash`.
 *
 * NOBODY WHO GOES WITH HER IS SLOWER THAN SHE IS. A Major runs 12.8 cm/s, a Juvenile Worker 13 at the least, and a Southern one who is nearly Sub-adult outruns a grown Worker. On the run she would lose the very
 * ones who are to keep somebody off her. So while they go along they are a tenth faster than she could run (`keepsUp`), if their caste isn't that by itself; at everything else they are as fast as their caste.
 *
 * THEY NEVER TELEPORT AND NEVER STEER HER. The one time a place is found for them is when she comes into the world or from a journey: they came with
 * her. Whoever comes later sets out from the nest, or, when that is far, from twenty metres off on the side where it lies.
 *
 * Pure, but for the parts of the world it is handed.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { poseOf, type AntBody } from '../ants/body';
import { bodyLength, sprintSpeedOf } from '../ants/kinds';
import { Helping } from '../carry/help';
import { goesFor } from '../colony/calls';
import type { Colony } from '../colony/Colony';
import type { Activity, CallNow } from '../colony/contract';
import { floorOf } from '../colony/errands';
import { ALERT, DAILY, FASTEST, URGENT } from '../colony/gaits';
import { dice } from '../colony/mind';
import { restPlaces } from '../colony/places';
import { Walker, type Body } from '../colony/Walker';
import type { Hunt } from '../fight/contract';
import type { Barring } from '../fight/inTheWay';
import { Attackers, type Threat } from '../fight/threat';
import { siteOf } from '../nest/catalog';
import { roomOf } from '../nest/plan';
import type { RemoteAnt, WorldLink } from '../net/link';
import { MATE_COLOUR } from '../net/MateLine';
import { BUFFER_MS } from '../net/Others';
import { directionsOf, newWirePose, STEPS_PER_CM, toWire, unpackTurn, type WirePose } from '../net/pose';
import { ORDERS, type Task } from '../orders/contract';
import { Obeying } from '../orders/Obeying';
import type { Near } from '../orders/Signals';
import type { Place } from '../trail/path';
import { set, v3, type Vec3 } from '../vec';
import { calledBy, GUARD_NUMBERS, guardName, guardPartsOf, type GuardCost, type GuardReport, type GuardState } from './contract';
import { Company, type Follower } from './follow';
import { Past, Wall, type Able, type Ward } from './stand';

const { hurt: HURT, gathers: GATHERS, calm: CALM, setsOut: SETS_OUT, thinks: THINKS, keepsTo: KEEPS_TO, keepsUp: KEEPS_UP, leash: LEASH, goesFor: GOES_FOR, patience: PATIENCE, watch: WATCH, wards: WARDS } = GUARD_NUMBERS;
/** Those who can't be seen are moved along every so many frames, and who can is looked at as often, and counts as seen for so long after, s. */
const EVERY = 6, LOOKS_EVERY = 5, SEEN_FOR = 0.6;
/** Seconds after she bit or held on to an animal that it is still her fight, and after she called about one that they go for it. */
const HER_FIGHT = 3, HER_CALL = 45;
/** So much faster than she whom they follow they may go, and it costs them no breath. */
const WITH_HER = 1.2;
/** cm/s: with a player who goes faster than this whoever wards somebody off looks where she runs. */
const RUNS = 4;
/** cm: so far at a time they go home. Through the soil nobody nearer than this to her is after her, unless he comes down as well. s: over so long it is looked at how she gets on. */
const A_WAY = 600, SOIL = 8, LOOKS = 0.07;
/** What the Queen says when they leave (Joshua, 2026-12-26). */
const GROWN = 'You have grown strong enough to explore on your own. Your nestmates must now return to protect the young.';

/** Something to say to her. `queen`: it is the Queen who says it. */
export interface News {
  readonly words: string;
  readonly queen: boolean;
}

type Aim = 'beaten' | 'hurt' | 'spent' | 'fights' | 'between' | 'leaves' | 'stays' | 'gathers' | 'carries' | 'rests' | 'watches' | 'follows';
/** At these she goes where her player goes, and keeps up with her. */
const GOES_ALONG: ReadonlySet<Aim> = new Set(['follows', 'between', 'hurt', 'spent']);

interface Mind {
  readonly w: Walker;
  readonly called: string;
  readonly f: Follower;
  state: GuardState;
  aim: Aim;
  /** Why, in words for the DEV page. */
  why: string;
  /** What she does she does because somebody is after her whom she follows. */
  walls: boolean;
  /** Seconds she has been at it, and until she thinks again. */
  since: number;
  thinks: number;
  isHurt: boolean;
  /** Seconds since she was last in sight. */
  unseen: number;
  asked: number;
  /** What she would gather now, and seconds until she looks for something again. */
  finds: Generator<undefined, void> | null;
  /** What she helps to carry, and how far she has got with that. */
  helps: Helping | null;
  pause: number;
  turns: number;
  /** What she has been told, and how far she has got with it. */
  readonly obeys: Obeying;
}

export interface GuardsOptions {
  readonly link: Pick<WorldLink, 'guards' | 'me' | 'others' | 'worldMs' | 'status'>;
  /** The nest that is dug near her and its ants: the ground, and who else is on it. */
  readonly colony: Colony;
  /** What there is to bite. */
  readonly hunt: () => Hunt | null;
  /** They are to go for this animal, though nobody has bitten it. */
  readonly sets?: (name: string) => void;
  /** Animals that are after somebody (`fight/threat.ts`). Left out: there are none, and only whoever the host names is kept off her. */
  readonly threats?: () => readonly Threat[];
  readonly clock?: () => number;
}

/** One frame. */
export interface GuardsFrame {
  readonly her: AntBody;
  readonly dt: number;
  /** Where the picture is taken from, or null: out of her own eyes. */
  readonly eye: Body | null;
  /** She has just bitten or is holding on to an animal. */
  readonly fights: boolean;
  /** She is dead, or not there yet. */
  readonly gone: boolean;
  /** She is still of an age to have them (`untilBy`). */
  readonly young: boolean;
  /** They may gather while she needs no help (`guardGathers`). Left out: no. */
  readonly gathers?: boolean;
}

const q = { x: 0, y: 0, z: 0, w: 1 }, here = v3();

export class Guards {
  private readonly minds: Mind[] = [];
  private readonly company: Company;
  /** Who is after her, and who of them closes which way. */
  private readonly attackers = new Attackers();
  private readonly after: Threat[] = [];
  private readonly seen: RemoteAnt[] = [];
  private readonly wall = new Wall();
  private readonly ward: { -readonly [K in keyof Ward]: Ward[K] } = { at: world(0, 0), height: 0, up: v3(0, 1, 0), going: v3(), length: 1, past: new Past() };
  private readonly able: { -readonly [K in keyof Able]: Able[K] }[] = [];
  private shares = 0;
  private heard: readonly GuardState[] | null = null;
  private frame = 0;
  private f!: GuardsFrame;
  /** Seconds since she was at an animal herself, since she called about one, and since any of them fought. */
  private hers = Infinity;
  private call = Infinity;
  private calm = Infinity;
  /** They are at it. */
  private engaged = false;
  private news: News | null = null;
  private said = false;
  private readonly wire = new Map<Mind, WirePose>();
  private readonly shows = new Map<Mind, { -readonly [K in keyof RemoteAnt]: RemoteAnt[K] }>();
  private thought = 0;
  private moved = 0;
  private readonly clock: () => number;

  constructor(private readonly options: GuardsOptions) {
    this.clock = options.clock ?? ((): number => performance.now());
    this.company = new Company(options.colony);
  }

  /** Their bodies, for whoever has to go round them. */
  get walkers(): readonly Walker[] {
    return this.minds.map((m) => m.w);
  }

  /** Those of them who stand in somebody's way just now, and she herself: solid for an animal that is after her (`fight/inTheWay.ts`). For players that try the host says it (`GuardLine.wards`). */
  barring(): readonly Barring[] {
    const { her } = this.f, those: Barring[] = this.minds.filter((m) => m.w.doing === 'wards').map(({ w: { body } }) => ({ ant: { kind: body.kind, growth: body.growth, pose: body }, to: { pose: her } }));
    return those.length === 0 ? those : [...those, { ant: { kind: her.kind, growth: her.growth, speciesId: her.speciesId, points: her.points, pose: her }, to: null }];
  }

  /** The body of one of them, by her name, or null. */
  bodyOf(name: string): AntBody | null {
    return this.minds.find((m) => m.w.name === name)?.w.body ?? null;
  }

  // ---- What she does -------------------------------------------------------------------

  /** She calls for help. They hear it first of all. */
  called(): void {
    this.call = 0;
  }

  /** What has come of her call, theirs and that of those at home (`now`) in one. */
  answering(now: CallNow): CallNow {
    if (this.call > HER_CALL || !this.engaged) return now;
    const at = this.minds.filter((m) => m.aim === 'fights'), there = at.filter((m) => m.w.doing === 'fights').length, coming = at.length - there;
    if (at.length === 0) return now;
    const all = { there: there + now.there, coming: coming + now.coming };
    return { state: all.there > 0 ? 'there' : 'coming', ...all, seconds: now.state === 'coming' ? Math.max(1, Math.min(now.seconds, 2)) : 1 };
  }

  /** Something to say to her, once. */
  takeNews(): News | null {
    const { news } = this;
    this.news = null;
    return news;
  }

  // ---- Every frame ---------------------------------------------------------------------

  /** Once a frame, when the player has moved and the colony has been told of it. */
  update(f: GuardsFrame): void {
    const { link: { guards }, colony } = this.options, began = this.clock(), { dt } = f;
    this.f = f;
    this.frame += 1;
    this.hers = f.fights ? 0 : this.hers + dt;
    this.call += dt;
    this.calm = this.minds.some((m) => m.w.doing === 'fights' || m.w.doing === 'wards') || f.fights ? 0 : this.calm + dt;
    this.company.lead(f.her, colony.holds(f.her.at, f.her.height + 0.1), f.eye, dt);
    if (guards.now !== this.heard) this.hear(guards.now);
    this.thought = this.moved = 0;
    if (this.minds.length === 0) return;
    const hunt = this.options.hunt();
    this.judge(hunt);
    this.looksOut(dt);
    for (const m of this.minds) {
      m.since += dt;
      m.w.owed += dt;
      m.thinks -= dt;
      m.pause -= dt;
      if (m.thinks <= 0) {
        m.thinks = THINKS;
        this.think(m, hunt);
      }
      if ((this.frame + m.w.n) % LOOKS_EVERY === 0) {
        m.unseen = colony.sees(m.w) || colony.isWatched(m.w) ? 0 : m.unseen + LOOKS_EVERY * dt;
        m.w.comesNear(m.unseen < SEEN_FOR || m.w.doing === 'fights' || m.w.doing === 'wards');
      }
    }
    // That she has grown up her phone may hear a moment later than that they are to go.
    if (!f.young && !this.said && this.minds.some((m) => m.aim === 'leaves')) {
      this.said = true;
      this.news = { words: GROWN, queen: true };
    }
    const thought = this.clock(), hers = sprintSpeedOf(f.her, colony.settings) * KEEPS_UP;
    this.thought = thought - began;
    for (const m of this.minds) {
      const { w } = m;
      w.body.quick = GOES_ALONG.has(m.aim) ? Math.max(1, hers / sprintSpeedOf(w.kind, colony.settings)) : 1;
      if (!w.close && (this.frame + w.n) % EVERY !== 0) continue;
      const long = w.owed, { body } = w, had = body.stamina, { spent } = body;
      w.owed = 0;
      w.tick(long);
      // At the pace of somebody young a grown ant goes for as long as she has to. What costs her is running after her, and fighting.
      if (m.aim === 'follows' && body.stamina < had && body.speed <= Math.max(f.her.speed * WITH_HER, 1)) Object.assign(body, { stamina: had, spent });
    }
    guards.tell(this.minds.filter((m) => m.aim !== 'beaten').map((m) => this.reportOf(m)));
    this.moved = this.clock() - thought;
  }

  /** The host has said who goes with her. */
  private hear(all: readonly GuardState[] | null): void {
    this.heard = all;
    if (all === null) return;
    for (const m of [...this.minds]) if (!all.some((s) => s.n === m.w.n)) this.drop(m);
    let fresh = false;
    for (const state of all) {
      let m = this.minds.find((o) => o.w.n === state.n);
      if (m === undefined) {
        this.minds.push(m = this.newMind(state));
        this.settle(m, state);
        fresh = true;
      } else if (state.comes === 'beside' && m.state.comes !== 'beside') {
        // She has been on a journey, and this one with her.
        this.settle(m, state);
        fresh = true;
      }
      if (state.life.health <= 0 && m.state.life.health > 0) this.news = { words: `${m.called} is down`, queen: false };
      m.state = state;
    }
    // They were on their way already when the game was left: she has been told.
    if (all.length === 0) this.said = false;
    else if (fresh && all.some((s) => s.doing === 'returns')) this.said = true;
    if (fresh) this.options.link.guards.tell(this.minds.map((m) => this.reportOf(m)), true);
  }

  private newMind(state: GuardState): Mind {
    const { colony, link: { me } } = this.options, w = new Walker(guardName(me, state.n), state.n, state.ant, colony);
    w.body.stamina = state.life.stamina;
    w.doing = 'escorts';
    return { w, called: calledBy(me, state.n), f: this.company.join(state.n), state, aim: 'follows', why: '', walls: false, since: 0, thinks: 0, isHurt: state.life.health < HURT.quits, unseen: Infinity, asked: 0, finds: null, helps: null, pause: 5 + 4 * (state.n % 3), turns: state.n,
      obeys: new Obeying((no, strays) => this.options.link.guards.done(w.name, no, strays)),
    };
  }

  private drop(m: Mind): void {
    m.helps?.ends();
    this.options.hunt()?.leave(m.w.name);
    this.options.colony.parts(m.w);
    this.minds.splice(this.minds.indexOf(m), 1);
    this.company.leave(m.f);
    this.wire.delete(m);
    this.shows.delete(m);
  }

  // ---- Where one begins ----------------------------------------------------------------

  private settle(m: Mind, { at, comes }: GuardState): void {
    const { w, f } = m;
    this.options.colony.welcomes(w, { tells: () => this.options.link.guards.tell(this.minds.filter((o) => o.aim !== 'beaten').map((o) => this.reportOf(o)), true), life: () => m.state.life });
    f.has = false;
    f.kept = Infinity;
    f.behind.leave();
    if (at !== undefined) {
      const up = v3(), forward = v3();
      directionsOf(unpackTurn(at.turn, q), up, forward);
      w.put(world(at.x / STEPS_PER_CM, at.z / STEPS_PER_CM), at.height / STEPS_PER_CM, forward);
      if (at.repose > 0) w.lies('sleep');
      return;
    }
    const to = comes === 'home' ? this.fromHome(w) : this.besideHer(w), { her } = this.f;
    w.put(to.at, to.height, v3(her.at.wx - to.at.wx, 0, her.at.wz - to.at.wz));
  }

  /** Somewhere near her where nobody is, and not before the camera. */
  private besideHer(w: Walker): Place {
    const { colony } = this.options, { her, eye } = this.f, under = colony.holds(her.at, her.height + 0.2);
    for (let i = 0; i < 48; i += 1) {
      const turn = w.n * 1.7 + i * 2.399963, far = 2.6 + i * 0.22, at = world(her.at.wx + Math.cos(turn) * far, her.at.wz + Math.sin(turn) * far);
      const floor = under ? colony.nest.floorUnder(at.wx, her.height + 0.8, at.wz, colony.heightAt(at)) : colony.heightAt(at);
      if (floor === null || (under && (Math.abs(floor - her.height) > 1.5 || !colony.holds(at, floor + 0.3))) || (!under && !colony.isGood(at)) || colony.isTaken(at, floor, w)) continue;
      if (this.minds.some((m) => m.w !== w && Math.hypot(m.w.body.at.wx - at.wx, m.w.body.at.wz - at.wz) < 1)) continue;
      if (eye !== null && Math.hypot(eye.at.wx - at.wx, eye.at.wz - at.wz) < 1.4) continue;
      return { at, height: floor };
    }
    return { at: her.at, height: her.height };
  }

  /** At home, or on the way from there, when that is far. */
  private fromHome(w: Walker): Place {
    const { colony } = this.options, { her } = this.f, home = this.homeOf(w), dug = colony.site.name === home.name;
    if (dug && this.farFromHome(w) < SETS_OUT) return this.hall(w);
    const dx = home.at.wx - her.at.wx, dz = home.at.wz - her.at.wz, far = Math.hypot(dx, dz) || 1, long = Math.min(SETS_OUT, far);
    for (let i = 0; i < 24; i += 1) {
      // Straight from there, or a little round, where that is the sea.
      const turn = Math.ceil(i / 2) * 0.13 * (i % 2 === 0 ? 1 : -1), c = Math.cos(turn), s = Math.sin(turn), x = (dx * c - dz * s) / far, z = (dz * c + dx * s) / far, at = world(her.at.wx + x * long + w.n % 3, her.at.wz + z * long);
      if (colony.isGood(at)) return { at, height: colony.heightAt(at) };
    }
    return this.besideHer(w);
  }

  private hall(w: Walker): Place {
    const { colony } = this.options, { rooms } = colony.nest.plan, room = rooms.find((r) => r.name === 'hall') ?? roomOf(colony.nest.plan, 'food'), turn = w.n * 2.4;
    return floorOf(colony, { x: room.at.x + Math.cos(turn) * room.wide * 0.5, z: room.at.z + Math.sin(turn) * room.wide * 0.5, floor: room.floor });
  }

  private homeOf(w: Walker): { readonly name: string; readonly at: WorldPoint } {
    return siteOf(this.minds.find((m) => m.w === w)?.state.life.home ?? '') ?? this.options.colony.site;
  }

  private farFromHome(w: Walker): number {
    const { at } = this.homeOf(w), { her } = this.f;
    return Math.hypot(at.wx - her.at.wx, at.wz - her.at.wz);
  }

  // ---- What next -----------------------------------------------------------------------

  /** Is there a fight that is theirs? It begins with her, and it is over when she has got away from it. */
  private judge(hunt: Hunt | null): void {
    if (hunt === null || this.f.gone) {
      this.engaged = false;
      return;
    }
    if (this.hers < HER_FIGHT || this.call < 1) this.engaged = true;
    if (!this.engaged || this.hers < HER_FIGHT || this.frame % LOOKS_EVERY !== 0) return;
    const { her } = this.f, far = Math.min(...this.minds.map(({ w }) => {
      const to = hunt.toward(w.body, w.name);
      return to === null ? Infinity : Math.hypot(to.x - her.at.wx, to.y - her.height, to.z - her.at.wz);
    }));
    if (far > LEASH || (this.hers > PATIENCE && this.call > HER_CALL && far > GOES_FOR)) {
      this.engaged = false;
      for (const { w } of this.minds) hunt.leave(w.name);
    }
  }

  /** Who is after her just now, and who of them closes which way to her? */
  private looksOut(dt: number): void {
    const { ward, after, seen, wall, minds, options: { link, colony, threats } } = this, { her, gone } = this.f, { going: g } = ward, wasUp = wall.isUp, k = 1 - Math.exp(-dt / LOOKS);
    const dx = her.at.wx - ward.at.wx, dy = her.height - ward.height, dz = her.at.wz - ward.at.wz;
    if (Math.hypot(dx, dy, dz) > SOIL) {
      set(g, 0, 0, 0);
      ward.past.forget();
    } else if (dt > 0) set(g, g.x + (dx / dt - g.x) * k, g.y + (dy / dt - g.y) * k, g.z + (dz / dt - g.z) * k);
    ward.at = her.at;
    ward.height = her.height;
    ward.up = her.up;
    ward.length = bodyLength(her, colony.settings);
    ward.past.note(her.at, her.height, dt);
    after.length = seen.length = 0;
    // The host says the same to all of them.
    const named = minds[0].state.wards ?? NOBODY, most = wasUp ? WARDS.parts : WARDS.within;
    if (!gone) {
      if (named.length > 0) {
        for (const o of link.others()) seen.push(o);
        for (const o of link.guards.others(link.worldMs())) seen.push(o);
      }
      for (const t of this.attackers.look(named, seen, link.me, (BUFFER_MS + (link.status.roundTripMs ?? 0) / 2) / 1000, colony.settings, dt)) if (this.isNear(t, most)) after.push(t);
      for (const t of threats?.() ?? NONE) if ((t.after === null || t.after === link.me) && this.isNear(t, most)) after.push(t);
    }
    wall.sees(ward, after, dt);
    if (!wall.isUp) return;
    const { able } = this;
    let many = 0;
    for (const { w, aim } of minds) {
      if (aim !== 'between' && aim !== 'hurt' && aim !== 'spent') continue;
      const a = able[many] ?? (able[many] = { n: 0, at: w.body.at, height: 0, length: 1, speed: 1, major: false, rests: false });
      many += 1;
      a.n = w.n;
      a.at = w.body.at;
      a.height = w.body.height;
      a.length = w.length;
      a.speed = sprintSpeedOf(w.body, colony.settings);
      a.major = w.kind === 'soldier';
      a.rests = aim !== 'between';
    }
    able.length = many;
    if ((this.shares -= dt) <= 0) {
      this.shares = WARDS.thinks;
      wall.shares(able);
    }
    wall.lays(able);
  }

  /** Near enough to her, and not up there on the ground while she is in the nest. */
  private isNear({ at, height }: Threat, most: number): boolean {
    const { colony } = this.options, { her } = this.f, far = Math.hypot(at.wx - her.at.wx, height - her.height, at.wz - her.at.wz);
    return far < most && (far < SOIL || colony.holds(at, height + 0.2) === colony.holds(her.at, her.height + 0.2));
  }

  private think(m: Mind, hunt: Hunt | null): void {
    const { state: { life }, w } = m, { body } = w;
    m.isHurt = life.health < (m.isHurt ? HURT.again : HURT.quits);
    this.heeds(m, hunt);
    const { obeys } = m, { fresh } = obeys, [aim, why] = this.aimOf(m, hunt), walls = this.wall.isUp && (aim === 'between' || aim === 'hurt' || aim === 'spent');
    obeys.fresh = false;
    if (aim === m.aim && walls === m.walls && w.work !== null && !(fresh && (aim === 'gathers' || aim === 'carries' || aim === 'stays'))) {
      m.why = why;
      return;
    }
    // What she has begun she stays with for a while, but for what can't wait.
    if (!fresh && aim !== m.aim && m.since < KEEPS_TO && m.aim === 'fights' && aim === 'follows' && hunt !== null) return;
    if (m.aim === 'fights' && aim !== 'fights') hunt?.leave(w.name);
    // What she had in her jaws lies there for whoever comes by.
    if (m.aim === 'gathers' && (aim !== 'gathers' || fresh)) this.stops(m);
    // But for what she has lifted already, when it has only been said where to.
    if (m.aim === 'carries') this.stops(m, aim === 'carries' && m.obeys.task?.aim?.name === w.holds);
    m.aim = aim;
    m.why = why;
    m.walls = walls;
    m.since = 0;
    if (body.repose !== 'up' && aim !== 'rests' && aim !== 'beaten') w.lies('up');
    w.braced = 0;
    w.forget();
    w.work = this.workOf(m);
  }

  private aimOf(m: Mind, hunt: Hunt | null): readonly [Aim, string] {
    const { state, w } = m, { her, gone } = this.f, far = w.farFrom(her), { told, task } = m.obeys, stays = told?.duty === 'stay';
    if (state.life.health <= 0) return ['beaten', 'she was beaten'];
    const wards = this.wall.isUp && !stays && task?.order !== 'regroup', goes = this.goesForIt(m, hunt), fight = wards || goes !== null;
    if (fight && m.isHurt) return ['hurt', `has only ${Math.round(state.life.health * 100)}% health left`];
    if (fight && w.body.spent) return ['spent', 'is out of breath'];
    if (wards) return ['between', this.wall.wordsOf(w.n) || 'somebody is after her'];
    if (goes === 'told') return ['fights', task === undefined ? 'looks for trouble' : 'was told to'];
    if (fight && far < LEASH) return ['fights', this.call < HER_CALL ? 'she called' : 'she is in a fight'];
    if (state.leaves === true && this.calm > CALM) return ['leaves', this.f.young ? 'is not needed any more' : 'she is grown enough'];
    if (task?.order === 'carry' && task.aim !== undefined) return ['carries', 'was told to help carry'];
    const wanted = task?.order === 'gather' ? this.fetchesFor(m, task, far) : '';
    if (wanted !== '') return ['gathers', wanted];
    if (stays) return ['stays', 'was told to wait there'];
    if (gone) return ['follows', 'she is not there'];
    if (task?.order === 'regroup') return ['follows', 'was told to come back'];
    const errand = told?.duty === 'follow' ? '' : this.errandOf(m, far);
    if (errand !== '') return ['gathers', errand];
    if (this.company.still > 3 && her.repose !== 'up' && far < 20) return this.watcher === m ? ['watches', 'she rests'] : ['rests', 'she rests'];
    return ['follows', m.f.mode === 'beside' ? 'keeps by her side' : m.f.mode === 'behind' ? 'comes after her, the way she went' : far < 5 ? 'is with her' : 'looks for a way to her'];
  }

  /** What she sees to while nothing is wanted of her, in words, or ''. */
  private errandOf(m: Mind, far: number): string {
    const { w, state } = m, { colony } = this.options, { her } = this.f;
    if (this.f.gathers !== true || w.kind !== 'worker' || state.leaves === true || this.calm < GATHERS.calm || this.call < GATHERS.calm || this.engaged) return '';
    // On an errand she sees it through, unless she who is followed has gone far, and then only what is in her jaws already.
    if (m.aim === 'gathers' && w.work !== null) return far > GATHERS.strays && w.holds === null ? '' : 'gathers while all is quiet';
    if (m.pause > 0 || far > GATHERS.within || state.life.health < GATHERS.least || w.body.stamina < GATHERS.breath || this.minds.filter((o) => o.aim !== 'beaten' && o.aim !== 'gathers').length < (m.aim === 'gathers' ? 1 : 2) || colony.site.name !== this.homeOf(w).name) return '';
    const finds = colony.gathers(w, her, m.turns += 1);
    if (finds === null) {
      m.pause = GATHERS.pause[0];
      return '';
    }
    m.finds = finds.work;
    // What is dead is worth going for again at once.
    m.pause = finds.what === 'meat' ? 0 : GATHERS.pause[0] + (GATHERS.pause[1] - GATHERS.pause[0]) * dice(w.n, m.turns, 7);
    return `brings home ${finds.what === 'meat' ? 'meat' : finds.what === 'seed' ? 'seeds' : 'water'}`;
  }

  // ---- What they have been told (`orders/`) ----------------------------------------------

  /** Something new to hear, and is the old done? */
  private heeds({ state: { told }, w, f, obeys, isHurt }: Mind, hunt: Hunt | null): void {
    if (obeys.hears(told ?? null)) {
      f.spread = ORDERS.far[told?.far ?? 'normal'];
      f.thinks = 0;
      f.has = false;
    }
    const { her } = this.f;
    obeys.step({ dt: THINKS, far: w.farFrom(her), hunt, prey: () => this.farOf(w, hunt, her), hurt: isHurt, sets: (name) => this.options.sets?.(name) });
  }

  /** From there to where she would have to go to get at it. */
  private farOf(w: Walker, hunt: Hunt | null, from: Body): number {
    const to = hunt?.toward(w.body, w.name) ?? null;
    return to === null ? Infinity : Math.hypot(to.x - from.at.wx, to.y - from.height, to.z - from.at.wz);
  }

  /** Does she go for what there is to bite (`Obeying.wants`)? Somebody else's fight is theirs only as long as `judge` says so. */
  private goesForIt({ w, obeys }: Mind, hunt: Hunt | null): 'told' | 'hers' | null {
    if (hunt === null || this.f.gone) return null;
    const { her } = this.f, at = obeys.told?.at, goes = obeys.wants(hunt, { far: w.farFrom(her), prey: () => this.farOf(w, hunt, her), place: () => (at === undefined ? Infinity : this.farOf(w, hunt, bodyAt(at))) });
    return goes === 'hers' && !this.engaged ? null : goes;
  }

  /** Those who can be told something, for the wheel. */
  allies(her: Body): readonly Near[] {
    return this.minds.filter(({ state: { life, leaves } }) => life.health > 0 && leaves !== true).map(({ w, called, state }) => ({ name: w.name, called, kind: w.kind, group: 'guardians' as const, told: state.told ?? null, far: w.farFrom(her) }));
  }

  /** One of them looks for trouble: whatever is near enough to her is to be gone for. */
  get prowls(): boolean {
    return this.minds.some(({ state: { told, life }, isHurt }) => told?.mode === 'aggressive' && told.duty !== 'stay' && life.health > 0 && !isHurt);
  }

  /** She was told to bring something home: what that is just now, in words, or '': there is nothing more to it. */
  private fetchesFor(m: Mind, { aim }: Task, far: number): string {
    const { w } = m, { colony } = this.options, { her } = this.f, { strays, trips } = ORDERS.gather;
    if (m.aim === 'gathers' && w.work !== null && !m.obeys.fresh) {
      if (far <= strays || w.holds !== null) return 'was told to gather';
    } else if (w.kind === 'worker' && m.obeys.trips < trips && far <= strays && colony.site.name === this.homeOf(w).name) {
      const finds = colony.gathers(w, her, m.turns += 1, aim ?? null, m.obeys.trips);
      if (finds !== null) {
        m.finds = finds.work;
        // What is dead she goes for until there is nothing left of it.
        if (finds.what !== 'meat') m.obeys.trips += 1;
        return 'was told to gather';
      }
    }
    if (m.obeys.trips === 0 && m.aim !== 'gathers') this.news = { words: aim === undefined ? 'There’s nothing to gather near here' : 'She can’t get at that', queen: false };
    m.obeys.finishes();
    return '';
  }

  private stops(m: Mind, holds = false): void {
    const { colony } = this.options, { w, f } = m;
    m.helps?.ends();
    m.helps = null;
    if (w.holds !== null && !holds) colony.letGo(w);
    colony.release(w);
    f.kept = Infinity;
  }

  /** The one who keeps watch while the others rest: a soldier if there is one, and whoever has most health. */
  private get watcher(): Mind | undefined {
    return [...this.minds].sort((a, b) => Number(b.w.kind === 'soldier') - Number(a.w.kind === 'soldier') || b.state.life.health - a.state.life.health || a.w.n - b.w.n)[0];
  }

  // ---- Doing it ------------------------------------------------------------------------

  private workOf(m: Mind): Generator<undefined, void> {
    switch (m.aim) {
      case 'beaten': return this.lies(m);
      case 'fights': return this.fights(m);
      case 'between': case 'hurt': case 'spent': return m.walls ? this.stands(m) : this.follows(m);
      case 'leaves': return this.leaves(m);
      case 'gathers': return this.gathers(m);
      case 'carries': return this.carries(m);
      case 'stays': return this.stays(m);
      case 'rests': return this.rests(m);
      case 'watches': return this.watches(m);
      default: return this.follows(m);
    }
  }

  private readonly roll = (m: Mind) => (): number => dice(m.w.n, Math.floor(this.options.link.worldMs() / 1000) % 9973, m.asked += 1);

  private *gathers(m: Mind): Generator<undefined, void> {
    const { finds, w } = m, { colony } = this.options;
    m.finds = null;
    m.f.kept = Infinity;
    if (finds === null) return;
    yield* colony.wayOut(w).length > 0 ? w.passes(colony.wayOut(w), DAILY) : [];
    yield* finds;
    colony.release(w);
  }

  /** With her player and the others, until it is there or nobody wants it any more. */
  private *carries(m: Mind): Generator<undefined, void> {
    const { w, obeys: { task, told } } = m, { colony } = this.options;
    m.f.kept = Infinity;
    yield* colony.wayOut(w).length > 0 ? w.passes(colony.wayOut(w), ALERT) : [];
    if (task?.aim !== undefined && told !== null) {
      m.helps = new Helping(w, { name: task.aim.name, by: told.by, to: task.to }, colony.hands);
      while (m.helps?.tick() === true) yield;
      m.helps = null;
    }
    m.obeys.finishes();
  }

  /** To where she was told to wait, and there she stands and looks about her. */
  private *stays(m: Mind): Generator<undefined, void> {
    const { w } = m, { colony } = this.options, roll = this.roll(m), { near } = ORDERS.stay, told = m.obeys.told?.at, { at, height } = w.body;
    m.f.kept = Infinity;
    let place: Place = told === undefined ? { at, height } : { at: world(told.x, told.z), height: told.y };
    // Out in the open she stands on the ground, however high that is just there.
    if (!colony.holds(place.at, place.height + 0.2) && Math.abs(colony.heightAt(place.at) - place.height) < 4) place = { at: place.at, height: colony.heightAt(place.at) };
    yield* w.farFrom(place) > near ? w.passes(colony.wayOut(w), DAILY) : [];
    for (let fails = 0;;) {
      if (w.farFrom(place) > near) {
        w.doing = 'escorts';
        // As near as she gets. She may be there, and right over the place or under it: at the mouth of a nest, or on a stone. Then where she stands is the place.
        const there = yield* w.goes(place, near * 0.6, () => w.hastens(w.farFrom(place)));
        if (there ? w.farFrom(place) > near : (fails += 1) > 1) place = { at: w.body.at, height: w.body.height };
        continue;
      }
      fails = 0;
      w.doing = 'guards';
      yield* w.stays(WATCH * 3, () => {
        const turn = roll() * Math.PI * 2;
        return v3(Math.cos(turn), 0, Math.sin(turn));
      }, [WATCH, WATCH * 2.5], roll);
    }
  }

  private *follows(m: Mind): Generator<undefined, void> {
    const { w, f } = m, { company, options: { colony } } = this, roll = this.roll(m);
    // Out of a worm's tunnel first, if that is where she is and she who is followed isn't.
    yield* w.passes(company.isOpen ? colony.wayOut(w) : [], URGENT);
    for (;;) {
      w.doing = 'escorts';
      // At home, in a room or a tunnel, they don't stand about in everybody's way.
      if (company.still > 4 && w.inNest && colony.holds(this.f.her.at, this.f.her.height + 0.2)) yield* this.waits(m);
      company.follow(w, f, roll);
      yield;
    }
  }

  /** In the nest, while she stays where she is: somewhere near her at the side of a room. */
  private *waits(m: Mind): Generator<undefined, void> {
    const { w } = m, { company, options: { colony } } = this, { her } = this.f, { at, height } = her, stays = (): boolean => company.still > 0 && Math.hypot(this.f.her.at.wx - at.wx, this.f.her.height - height, this.f.her.at.wz - at.wz) < 2;
    const beds = restPlaces(colony.nest.plan, colony.site.seed, w.n, w.n).map((p) => floorOf(colony, p)).filter((p) => w.farFrom(p) < 45 && Math.hypot(p.at.wx - her.at.wx, p.height - her.height, p.at.wz - her.at.wz) > 2.2 && !colony.isTaken(p.at, p.height, w));
    const [bed] = beds.sort((a, b) => Math.hypot(a.at.wx - her.at.wx, a.height - her.height, a.at.wz - her.at.wz) - Math.hypot(b.at.wx - her.at.wx, b.height - her.height, b.at.wz - her.at.wz));
    if (bed !== undefined) {
      const goes = w.goes(bed, 0.7, () => (w.farFrom(this.f.her) > 10 ? ALERT : DAILY));
      while (stays() && goes.next().done !== true) yield;
    }
    w.forget();
    while (stays()) {
      w.stop();
      yield;
    }
    m.f.kept = Infinity;
  }

  private *rests(m: Mind): Generator<undefined, void> {
    const { w } = m;
    if (w.inNest) yield* this.goesAside(m);
    w.doing = 'rests';
    yield* w.stays(0.4 + 0.5 * (w.n % 3));
    w.lies('rest');
    for (;;) {
      if (this.f.her.repose === 'sleep' && m.since > 6 + (w.n % 3) * 2) w.lies('sleep');
      yield;
    }
  }

  /** To the side of the room before she lies down. */
  private *goesAside(m: Mind): Generator<undefined, void> {
    const { w } = m, { colony } = this.options, [bed] = restPlaces(colony.nest.plan, colony.site.seed, w.n, w.n).map((p) => floorOf(colony, p)).filter((p) => w.farFrom(p) < 25 && !colony.isTaken(p.at, p.height, w));
    if (bed !== undefined && w.farFrom(bed) > 1) yield* w.goes(bed, 0.7);
  }

  private *watches(m: Mind): Generator<undefined, void> {
    const { w } = m, roll = this.roll(m);
    w.doing = 'guards';
    for (;;) {
      const { her } = this.f, out = Math.atan2(w.body.at.wz - her.at.wz, w.body.at.wx - her.at.wx);
      yield* w.stays(WATCH * 4, () => {
        const turn = out + (roll() - 0.5) * 2.6;
        return v3(Math.cos(turn), 0, Math.sin(turn));
      }, [WATCH * 0.6, WATCH * 1.6], roll);
    }
  }

  private *fights({ w, f }: Mind): Generator<undefined, void> {
    let there = false;
    f.kept = Infinity;
    for (;;) {
      const hunt = this.options.hunt(), at = hunt === null ? null : goesFor(w, hunt, there);
      if (at === 'holds') there = true;
      if (at === null) w.stop();
      yield;
    }
  }

  /**
   * In his way, or, hurt or out of breath, out of it on the far side of her, for as long as anybody is after her. Where that is moves with both of them, and she with it. PLAYERS CAN'T BITE YET, so for now that
   * is all: when they can, this is where a guardian asks the host for a bite at one of her `foes`.
   */
  private *stands(m: Mind): Generator<undefined, void> {
    const { w } = m, { wall, ward: { going: g }, options: { colony } } = this;
    m.f.kept = Infinity;
    w.braced = WARDS.quickens;
    while (wall.isUp) {
      w.doing = m.aim === 'between' ? 'wards' : 'escorts';
      // Until it is said what she closes she comes nearer.
      const post = wall.postOf(w.n), { her } = this.f, to = post?.place ?? set(here, her.at.wx, her.height, her.at.wz), { body: { at, height } } = w, x = to.x - at.wx, y = to.y - height, z = to.z - at.wz, far = Math.hypot(x, y, z), rest = post?.rest ?? 0;
      if (far > 14) w.chase({ at: world(to.x, to.z), height: to.y }, FASTEST, 4);
      else if (far + rest < WARDS.stands && Math.hypot(g.x, g.y, g.z) < 0.5) {
        if (post === null || w.faces(post.looks, 8)) w.stop();
      } else {
        // The place goes along with her, and by the end of this step she is to have made good what she is off it. If it is only on the way to where she is to be, she doesn't slow down for it.
        const k = WARDS.holds, on = 1 + rest / Math.max(0.05, far), dt = w.dt, vx = g.x + (x * on - g.x * dt) * k, vy = g.y + (y * on - g.y * dt) * k, vz = g.z + (z * on - g.z * dt) * k, top = sprintSpeedOf(w.body, colony.settings);
        w.forget();
        if (far > WARDS.runs || post === null) w.across({ at: world(at.wx + vx, at.wz + vz), height: height + vy }, FASTEST, Math.min(1, Math.hypot(vx, vy, vz) / top));
        // By her post she keeps her eyes on him and steps aside, but for when her player runs: then she runs along.
        else w.sidles(set(here, vx, vy, vz), Math.hypot(g.x, g.y, g.z) > RUNS ? here : post.looks);
      }
      yield;
    }
    w.stop();
  }

  private *lies({ w }: Mind): Generator<undefined, void> {
    w.doing = 'rests';
    w.stop();
    w.lies('sleep');
    for (;;) yield;
  }

  /** Home, on foot. When they are out of everybody's sight, or in the nest, the host takes them back. */
  private *leaves(m: Mind): Generator<undefined, void> {
    const { w } = m, { colony } = this.options;
    // Not all at once, and with a last look at her.
    yield* w.turns(v3(this.f.her.at.wx - w.body.at.wx, 0, this.f.her.at.wz - w.body.at.wz), 3);
    yield* w.stays(1 + (w.n % 3) * 0.8);
    w.doing = 'returns';
    yield* w.passes(colony.wayOut(w), DAILY);
    for (;;) {
      const home = this.homeOf(w), { at } = w.body, dx = home.at.wx - at.wx, dz = home.at.wz - at.wz, far = Math.hypot(dx, dz);
      if (far < A_WAY && colony.site.name === home.name) {
        yield* w.goes(this.hall(w), 1.2);
        yield* w.stays(5);
        continue;
      }
      const to = world(at.wx + (dx / far) * Math.min(far, A_WAY), at.wz + (dz / far) * Math.min(far, A_WAY));
      if (!(yield* w.goes({ at: to, height: colony.heightAt(to) }, 3))) yield* w.stays(1);
    }
  }

  // ---- For the rest of the game ----------------------------------------------------------

  /** She can't be seen: there is soil between her and the eye. */
  hides(id: string): boolean {
    const m = this.minds.find((o) => o.w.name === id);
    return m !== undefined && !m.w.close;
  }

  /** All of hers, as other ants are (`net/link.ts`). The same objects every time. */
  ants(): readonly RemoteAnt[] {
    return this.minds.map((m) => {
      let shown = this.shows.get(m);
      if (shown === undefined) this.shows.set(m, shown = { id: m.w.name, name: m.called, color: MATE_COLOUR, kind: m.w.kind, growth: 1, pose: poseOf(m.w.body) });
      shown.pose = m.w.body.mode === 'air' ? { ...poseOf(m.w.body), falling: true } : m.w.sidling ? { ...poseOf(m.w.body), led: true } : poseOf(m.w.body);
      return shown;
    });
  }

  private reportOf(m: Mind): GuardReport {
    let pose = this.wire.get(m);
    if (pose === undefined) this.wire.set(m, pose = newWirePose());
    toWire(poseOf(m.w.body), 1, pose);
    return { n: m.w.n, doing: m.w.doing, stamina: m.w.body.stamina, pose };
  }

  /** How many of hers are at somebody just now. */
  get fighting(): number {
    let all = 0;
    for (const { w } of this.minds) if (w.doing === 'fights') all += 1;
    return all;
  }

  /** `drawn`: how many of all guardians are in the picture, `others`: how many there are who go with somebody else, and `limbs`: ms their legs and feelers took. */
  cost(drawn: number, others: number, limbs: number): GuardCost {
    const doing: Partial<Record<Activity, number>> = {};
    for (const { w } of this.minds) doing[w.doing] = (doing[w.doing] ?? 0) + 1;
    return { mine: this.minds.length, others, drawn, close: this.minds.filter((m) => m.w.close).length, fighting: doing.fights ?? 0, doing, thinks: this.thought, moves: this.moved + limbs };
  }

  /** Who, doing what, why, how far off and how it is with her: a line for each, for the DEV page and the tests. */
  get lines(): readonly string[] {
    return this.minds.map((m) => `${m.called} ${m.w.kind === 'soldier' ? 'Major' : 'Worker'} · ${m.aim} · ${m.why} · ${m.w.farFrom(this.f.her).toFixed(1)} cm · health ${Math.round(m.state.life.health * 100)}% · breath ${Math.round(m.w.body.stamina * 100)}%`);
  }

  /** For the tests. */
  get doings(): readonly { readonly name: string; readonly n: number; readonly called: string; readonly kind: string; readonly aim: Aim; readonly mode: Follower['mode']; readonly doing: Activity; readonly why: string; readonly body: AntBody; readonly close: boolean; readonly tale: readonly string[] }[] {
    return this.minds.map((m) => ({ name: m.w.name, n: m.w.n, called: m.called, kind: m.w.kind, aim: m.aim, mode: m.f.mode, doing: m.w.doing, why: m.why, body: m.w.body, close: m.w.close, tale: m.w.tale }));
  }
}

const NOBODY: readonly string[] = Object.freeze([]), NONE: readonly Threat[] = Object.freeze([]);
const bodyAt = ({ x, y, z }: Vec3): Body => ({ at: world(x, z), height: y });

/** One of this player's own? */
export const isOwn = (id: string, me: string): boolean => guardPartsOf(id)?.owner === me;
