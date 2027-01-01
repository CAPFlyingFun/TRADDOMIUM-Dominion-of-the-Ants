/**
 * ALL THAT ARE HERS, ON HER OWN PHONE: who of them is here, who comes along, who of them fights, and what is said of them to the host and to the rest of the game. What each does is its own file's (`Companion.ts` and the three beside it).
 *
 *   ONE HAS JUST BECOME HERS   and is the very animal it was: it goes on from where the wild one stood, and that way round
 *   SHE COMES BACK TO ONE      it is where it stayed. So it is when the game is opened again: the host knows where it is, but not how it sat there. One that has lain somewhere without any health is at her nest again, beside the mound
 *   SHE LETS ONE GO            it walks away, and is gone once nobody sees it
 *   SHE IS UNDER THE GROUND    they wait outside, and no time goes by for them. An aphid she had in her jaws is set down before the mouth
 *
 * WHO COMES ALONG AND WHO FIGHTS is limited by the world (`companions`, `companionsFight`). Of those that would go for the same animal the ones who were told so by name come first, and then whoever was told first to come along. Whoever is bitten
 * bites back, whatever that says.
 *
 * ONCE A FRAME: `update` before the wild ones move, and `after` when everybody has. Only in a world of one's own so far, as with all wild animals.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { CreatureState } from '../../engine/creatures/state';
import { unitsOfMm } from '../../engine/creatures/species';
import { stableHash } from '../../engine/world/random';
import type { Body } from '../colony/Walker';
import type { Hunt } from '../fight/contract';
import { Company } from '../guard/follow';
import type { HunterSeat, Somebody } from '../hunters/mind/contract';
import { nameOf, type InJaws } from '../insects/wild';
import { RIDE } from '../control/ride';
import { insectIdOf, insectParts } from '../life/names';
import type { Recruited } from '../life/recruited';
import { siteOf } from '../nest/catalog';
import { MOUND } from '../nest/plan';
import type { Command } from '../orders/contract';
import type { Near } from '../orders/Signals';
import { isHunter } from '../hunters/acts';
import { SOMEBODYS } from '../own/wire';
import { isOwnName, type OwnReport } from '../tame/contract';
import { along, isUp, whyNotIt } from '../tame/own';
import type { Place } from '../trail/path';
import { set, v3 } from '../vec';
import { Crawler } from './Crawler';
import { Companion, type Begins, type Round } from './Companion';
import { COMPANIONS, type CompanionsFrame, type CompanionsOptions, type Fellow } from './contract';
import { OnFoot } from './OnFoot';
import { OnWings } from './OnWings';
import { roundHer } from './places';
import { Sitter } from './Sitter';

const { behind: BEHIND, home: HOME, goes: GOES, fly: FLY, aphid: APHID } = COMPANIONS;
/** s: over so long it is looked at how she gets on. cm: farther than that in a frame she was put there. */
const LOOKS = 0.1, PUT = 10;
/** And this many in one frame are a journey, or she has woken up at home. */
const JUMPS = 100;
/** So many places are looked at for one that is to be set down, and s until it is tried again when somebody looks at all of them. */
const TRIES = 9, AGAIN = 0.7;
/** s: so often it is looked which part of a worm is the nearest that is out of the ground. How wide somebody is against how long (`wideOf` in `hunters/mind/Mind.ts`), and of its thickness so much of it has to be out. */
const PARTS = 0.25, WIDE = 0.3, OUT = 0.6;
/** Rad: it lies on its back, but for so much. And of its length, its feet are so high up then. */
const ASKEW = 0.25, FEET_UP = { housefly: 0.4, aphid: 0.52 };
/** s: so long another phone has at the most to go on with one. */
const HANDS = 1.5;
const SALT = 0x0c3d, GOLDEN = 2.399963;

const apart = (a: WorldPoint, b: WorldPoint): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);

export class Companions {
  /** Spiders and beetles, for `Beasts.own`. The same list every time. */
  readonly seats: HunterSeat[] = [];
  /** Flies, aphids and worms, for `InsectsFrame.own`; and those of them that lie there without any health, to be drawn. The same lists every time. */
  readonly small: CreatureState[] = [];
  readonly lying: InJaws[] = [];
  /** Whatever is to be told of the aphid in her jaws, once. */
  private said = '';
  private readonly all = new Map<string, Companion>();
  /** Those she has let go, and for how long they are still to be seen, s. */
  private readonly gone = new Map<Companion, number>();
  private readonly company: Company;
  /** Those that go along with somebody else from now on, until that one's phone has said where it has them, or that takes too long, s: or they would be gone for a moment. */
  private readonly handed = new Map<Companion, number>();
  private heard: readonly Recruited[] | null = null;
  private readonly goes = v3();
  private was: Body | null = null;
  private going = 0;
  private seconds = 0;
  private tries = 0;
  /** The host waits to hear where somebody is. */
  private atOnce = false;
  private f: CompanionsFrame | null = null;
  /** The part of a worm each of them goes for, and until when. */
  private readonly parts = new Map<string, { i: number; until: number }>();

  constructor(private readonly o: CompanionsOptions) {
    this.company = new Company(o.country);
  }

  // ---- Once a frame, before anybody moves ------------------------------------------------------------------

  update(f: CompanionsFrame): void {
    const { all, gone, company, goes, seats, small, lying, o: { link, country } } = this, { her, dt } = f, { settings: { now: settings } } = link;
    this.f = f;
    this.seconds += dt;
    this.tries -= dt;
    this.hears();
    for (const [c, until] of this.handed) if (this.seconds > until || link.beasts?.of(c.name) != null) {
      this.handed.delete(c);
      all.delete(c.name);
    }
    seats.length = small.length = lying.length = 0;
    if (all.size === 0 && gone.size === 0) {
      this.was = null;
      return;
    }
    if (!f.isHere) this.held?.isSetDown();
    company.lead(her, false, f.eye, dt);
    this.going = company.isGoing ? this.going + dt : 0;
    const { was } = this, e = 1 - Math.exp(-dt / LOOKS), dx = her.at.wx - (was?.at.wx ?? her.at.wx), dy = her.height - (was?.height ?? her.height), dz = her.at.wz - (was?.at.wz ?? her.at.wz);
    if (Math.hypot(dx, dy, dz) > PUT) set(goes, 0, 0, 0);
    else if (dt > 0) set(goes, goes.x + (dx / dt - goes.x) * e, goes.y + (dy / dt - goes.y) * e, goes.z + (dz / dt - goes.z) * e);
    this.was = { at: her.at, height: her.height };
    const jumps = Math.hypot(dx, dy, dz) > JUMPS;
    const hunt = this.o.hunt(), round: Round = {
      ...f, leader: { at: her.at, height: her.height, length: f.length, heading: company.heading, eye: f.eye, spread: 1 }, goes, going: this.going, still: company.still, hunt, prey: this.farFrom(hunt, her.at), taken: this.taken, seconds: this.seconds, unseen: this.unseen,
    };
    const list = this.heard ?? [], comes = new Set(along(list).slice(0, settings.companions).map(({ id }) => id)), worldMs = link.worldMs();
    let flies = 0;
    for (const c of all.values()) {
      if (!c.isAwake && (c.isLeft || !c.follows)) this.finds(c);
      if (c.isLeft && !c.isSteered && (jumps || apart(c.at, her.at) < BEHIND.from)) c.isLeft = false;
      c.minds(her.at, worldMs);
      c.heeds(round, comes.has(c.name));
      if (c instanceof OnWings && c.follows) c.rank = flies++;
    }
    const fight = this.fighters(round, settings.companionsFight);
    for (const c of [...all.values(), ...gone.keys()]) {
      // Whoever a player moves goes for whom she shows it, and for nobody else.
      if (c instanceof OnFoot) c.foe = c.reins !== null ? (c.prey === null ? null : this.foeFor(c, c.prey)) : hunt !== null && fight.has(c) ? this.foeFor(c, hunt.prey) : null;
      // Whoever comes along is set down near her, however far off it is. But not one that was let go of over there: that waits until she is near enough for it to be walked.
      if ((c.isAwake || (c.follows && !c.isLeft)) && !c.isDown) {
        const { at } = c;
        c.step(round);
        // Whoever has walked it over there has nothing to do with it any more.
        if (apart(at, c.at) > JUMPS) link.beasts?.claims(c.name);
      }
      if (c instanceof OnFoot) {
        if (c.isAwake && c.seat !== null) seats.push(c.seat);
      } else if (c instanceof Crawler) {
        if (!c.isAwake) continue;
        if (c.isDown) c.lies();
        small.push(c.c);
      } else if (c instanceof OnWings || c instanceof Sitter) {
        if (!c.isAwake) continue;
        if (c.isDown) lying.push(liesThere(c, country.heightAt(c.at)));
        else small.push(c.c);
      }
    }
    for (const [c, left] of gone) {
      const isSeen = this.o.sees?.(c.at, c.height, c.length) !== false;
      if (left > dt && (isSeen || left > GOES.lasts - 1)) gone.set(c, left - dt);
      else gone.delete(c);
    }
  }

  /** One that nobody walks here is where somebody else's phone has it just now, or where the host has heard that it is (`own/Waiting.ts`). */
  private finds(c: Companion): void {
    const led = this.o.link.beasts?.of(c.name) ?? null, { at, faces } = c.r;
    if (led !== null) Object.assign(c, { at: world(led.at.wx, led.at.wz), height: led.height, heading: Math.atan2(led.forward.x, led.forward.z) });
    // The host says where it is only when somebody else has had it go on a good way.
    else if (at !== undefined && faces !== undefined && c.heardOf !== at) Object.assign(c, { at: world(at.x, at.z), height: at.y, heading: faces });
    c.heardOf = at;
  }

  /** And when everybody has: where they are now, and what of it the host is to hear. */
  after(): void {
    const { all, o: { link, beasts: { minds } } } = this;
    for (const { name } of minds.taken) if (isOwnName(name)) all.get(name)?.falls();
    for (const c of this.gone.keys()) if (c instanceof OnFoot) c.notes();
    if (all.size === 0) return;
    const reports: OwnReport[] = [];
    for (const c of all.values()) {
      if (c instanceof OnFoot) c.notes();
      if ((c.isAwake || c.isNews) && !this.handed.has(c)) reports.push(c.report());
      this.atOnce ||= c.isNews;
      c.isNews = false;
    }
    if (reports.length > 0) link.hers.tell(reports, this.atOnce);
    this.atOnce = false;
  }

  /** She is under the ground, or somewhere there are none of them: for them no time goes by. */
  rest(): void {
    const { held } = this;
    this.f = null;
    if (held === null) return;
    held.isSetDown();
    this.said = `${held.r.name} stays outside`;
  }

  // ---- Who there is ----------------------------------------------------------------------------------------

  private hears(): void {
    const { all, gone, o: { link: { hers } } } = this, now = hers.walks;
    // The host hasn't spoken yet, or is about to say all of it anew.
    if (now === null || now === this.heard) return;
    const begins = this.heard === null;
    this.heard = now;
    for (const [id, c] of all) {
      if (now.some((r) => r.id === id && r.steered !== 'away')) continue;
      // It is still somebody's, and goes along with that one from here on, as her phone has it. Only one that is let go of for good walks away.
      if (c.isAwake && !c.isDown && (hers.known(id) !== null || c.r.owner === SOMEBODYS)) {
        if (!this.handed.has(c)) this.handed.set(c, this.seconds + HANDS);
        continue;
      }
      all.delete(id);
      if (!c.isAwake || c.isDown) continue;
      c.isGone = true;
      gone.set(c, GOES.lasts);
    }
    for (const r of now) {
      if (r.steered === 'away') continue;
      const c = all.get(r.id), wasDown = c?.r.until !== undefined;
      if (c === undefined) {
        this.adds(r);
        // Somebody else has had it, and gives it back where it is, or she has taken it back. What was there when the game was opened may be anywhere.
        if (!begins && r.at !== undefined) {
          all.get(r.id)?.isLetGo();
          this.returned = r.id;
        }
      } else if (wasDown && r.until === undefined) {
        // It is back: not where it lay, but at home.
        all.delete(r.id);
        this.adds(r);
      } else {
        // Back before anybody else had begun with it.
        this.handed.delete(c);
        c.hears(r);
      }
    }
  }

  private adds(r: Recruited): void {
    const { all, o } = this, { species } = r, was = r.at === undefined ? this.wildOne(r) : this.led(r), begins: Begins = was?.begins ?? (r.at === undefined ? this.atHome(r) : { at: world(r.at.x, r.at.z), height: r.at.y, heading: r.faces ?? Number(r.id.slice(2)) * GOLDEN });
    const c = isHunter(species) ? new OnFoot(r, o, begins) : species === 'housefly' ? new OnWings(r, o, begins, was?.c ?? null) : species === 'aphid' ? new Sitter(r, o, begins, was?.c ?? null) : species === 'earthworm' ? new Crawler(r, o, begins, was?.c ?? null) : null;
    // Something only a newer version of the game knows.
    if (c === null) return;
    c.hears(r);
    all.set(r.id, c);
    // Until it is known where it is she can't tell it anything.
    this.atOnce = true;
  }

  /** One that another phone has walked until now goes on from where it was seen here. Null: it wasn't. */
  private led({ id }: Recruited): { readonly begins: Begins; readonly c: CreatureState | null } | null {
    if (this.o.link.beasts === undefined) return null;
    const mind = this.o.beasts.minds.find(id), c = mind === null ? this.o.insects.find(id) : null;
    if (mind !== null) return { begins: { at: mind.moved.at, height: mind.moved.height, heading: Math.atan2(mind.moved.forward.x, mind.moved.forward.z) }, c: null };
    return c === null ? null : { begins: { at: c.at, height: c.height, heading: c.heading }, c: { ...c } };
  }

  /** The very animal it was a moment ago, or null: that isn't here. It leaves its place among the wild ones. */
  private wildOne({ id, born }: Recruited): { readonly begins: Begins; readonly c: CreatureState | null } | null {
    const { link: { wild }, beasts, insects } = this.o;
    if (born === undefined || wild.generationOf(born.seat) !== born.generation) return null;
    const mind = beasts.minds.find(born.seat);
    if (mind !== null) {
      const { at, height, forward } = mind.moved;
      beasts.leave(born.seat);
      return { begins: { at, height, heading: Math.atan2(forward.x, forward.z) }, c: null };
    }
    const c = insects.find(insectIdOf(born.seat) ?? '');
    // A worm lies as it lay, whoever's it is: where it was laid in its sleep, and not where the engine would have it by now.
    const { at, height, heading } = (c === null ? null : insects.worms.led.get(c.id)) ?? c ?? HERE;
    if (c?.species === 'earthworm') insects.worms.renames(c.id, id);
    return c === null ? null : { begins: { at, height, heading }, c: { ...c } };
  }

  /** Beside the mound of its nest, each somewhere else round it. */
  private atHome({ id, home }: Recruited): Begins {
    const { country } = this.o, site = siteOf(home ?? ''), n = Number(id.slice(2));
    if (site === null) return this.unseen() ?? { at: this.f?.her.at ?? world(0, 0), height: this.f?.her.height ?? 0 };
    for (let i = 0; i < TRIES * 3; i += 1) {
      const turn = n * GOLDEN + i * 0.5, off = MOUND.radius + HOME.off + 2 * Math.floor(i / TRIES), at = world(site.at.wx + Math.sin(turn) * off, site.at.wz + Math.cos(turn) * off);
      if (country.isGood(at)) return { at, height: country.heightAt(at), heading: turn };
    }
    return { at: site.at, height: country.heightAt(site.at) };
  }

  /** Where this one can't go: her guardians and nestmates are there, or another of hers. */
  private readonly taken = (who: Companion): readonly Fellow[] => {
    const all: Fellow[] = [...(this.f?.fellows() ?? [])];
    for (const c of this.all.values()) {
      const at = c === who ? null : c.claims;
      if (at !== null) all.push({ at, length: c.room });
    }
    return all;
  };

  /** Behind her, on dry ground, and out of the picture. It takes some looking, so not in every frame. What stands there nobody asks: over there nothing has been laid out yet, and whoever begins there goes by the bare ground (`Tread.bare`). */
  private readonly unseen = (who: Companion | null = null): Place | null => {
    const { company, f, o: { country, sees } } = this;
    if (f === null || this.tries > 0) return null;
    const [least, most] = BEHIND.set, n = Math.floor(this.seconds / AGAIN), others = who === null ? [] : this.taken(who);
    for (let i = 0; i < TRIES; i += 1) {
      const turn = Math.PI + (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * 0.35, at = roundHer({ at: f.her.at, heading: company.heading }, turn, least + (most - least) * stableHash(n, i, SALT));
      // Two that were left behind together aren't set down in each other.
      if (!country.isGood(at) || others.some((o) => apart(o.at, at) < o.length + (who?.length ?? 0))) continue;
      const height = country.heightAt(at);
      if (sees?.(at, height + 0.5, 1.5) === true) continue;
      return { at, height };
    }
    this.tries = AGAIN;
    return null;
  };

  // ---- Whom they go for ---------------------------------------------------------------------------------------

  /** Who of them goes for what there is to bite: as many as the world lets. */
  private fighters(round: Round, most: number): ReadonlySet<Companion> {
    const { hunt } = round;
    if (hunt === null) return NOBODY;
    const from = (at: WorldPoint): number => this.farFrom(hunt, at), all = [...this.all.values()].flatMap((c) => {
      const goes = c.wants(round, from);
      return goes === null ? [] : [{ c, first: c.obeys.task === undefined ? 1 : 0, no: c.obeys.told?.no ?? Infinity }];
    });
    return new Set(all.sort((a, b) => a.first - b.first || a.no - b.no || a.c.r.since - b.c.r.since).slice(0, most).map(({ c }) => c));
  }

  /** From there to what there is to bite, cm: to the nearest part of a worm. Infinity: nobody knows where that is. */
  private farFrom(hunt: Hunt | null, at: WorldPoint): number {
    if (hunt === null) return Infinity;
    const seen = this.o.beasts.minds.seen(hunt.prey);
    if (seen !== null) return apart(seen.at, at);
    const worm = this.o.insects.worms.jointsOf(insectIdOf(hunt.prey) ?? '');
    let least = Infinity;
    for (let i = 1; worm !== null && i < worm.x.length - 1; i += 2) least = Math.min(least, Math.hypot(worm.x[i] - at.wx, worm.z[i] - at.wz));
    return least;
  }

  /** Whom this one is to go for, as that one is just now. Of a worm, which has no mind to say so, the nearest part that is out of the ground. Null: there is no getting at it. */
  private foeFor(c: OnFoot, prey: string): Somebody | null {
    const { parts, seconds, o: { beasts, insects: { worms }, country } } = this, seen = beasts.minds.seen(prey);
    if (seen !== null) return seen;
    const worm = worms.jointsOf(insectIdOf(prey) ?? '');
    if (worm === null || insectParts(prey)?.species !== 'earthworm') return null;
    let part = parts.get(c.name);
    if (part === undefined || part.until < seconds) {
      let i = -1, least = Infinity;
      for (let k = 1; k < worm.x.length - 1; k += 1) {
        const far = Math.hypot(worm.x[k] - c.at.wx, worm.z[k] - c.at.wz);
        if (far >= least || worm.y[k] + worm.r[k] * (1 - 2 * OUT) < country.heightAt(world(worm.x[k], worm.z[k]))) continue;
        least = far;
        i = k;
      }
      parts.set(c.name, part = { i, until: seconds + PARTS });
    }
    const { i } = part;
    // As big as what of it is there to be bitten, and somebody to be fought: a worm isn't taken whole.
    return i < 0 || i >= worm.x.length ? null : { name: prey, what: 'earthworm', at: world(worm.x[i], worm.z[i]), height: worm.y[i] - worm.r[i], going: v3(), faces: v3(0, 0, 1), length: worm.r[i] / WIDE, counts: 1, flies: false, hangsOn: null, standsOn: null };
  }

  /** What is before one that a player moves, so near that it could go for it: the wild animal it has to turn and go least for, by name, or null. Never anybody else: no player, and nothing that is somebody's. */
  before(c: OnFoot): string | null {
    const { o: { beasts, insects, link } } = this, { within, ahead } = RIDE.strikes, most = within * c.length;
    let best: string | null = null, least = Infinity;
    const looks = (name: string, x: number, z: number, height: number): void => {
      const dx = x - c.at.wx, dz = z - c.at.wz, far = Math.hypot(dx, dz), off = Math.abs(Math.atan2(dx * c.ahead.z - dz * c.ahead.x, dx * c.ahead.x + dz * c.ahead.z)), counts = far * (1 + off);
      if (far > most || off > ahead || Math.abs(height - c.height) > c.length || counts >= least) return;
      least = counts;
      best = name;
    };
    for (const { name, at, height } of beasts.minds.moved) {
      if (isOwnName(name) || beasts.minds.seen(name) === null || link.drowsy?.isUnclaimed(name) === true) continue;
      looks(name, at.wx, at.wz, height);
    }
    for (const { id, species } of insects.about) {
      const name = species === 'earthworm' ? nameOf(id) : null, worm = name === null || link.drowsy?.isUnclaimed(name) === true ? null : insects.worms.jointsOf(id);
      if (name === null) continue;
      for (let i = 1; worm !== null && worm.shown > 0.5 && i < worm.x.length - 1; i += 3) if (worm.y[i] + worm.r[i] > this.o.country.heightAt(world(worm.x[i], worm.z[i]))) looks(name, worm.x[i], worm.z[i], worm.y[i]);
    }
    return best;
  }

  // ---- The aphid in her jaws -----------------------------------------------------------------------------------

  private get held(): Sitter | null {
    for (const c of this.all.values()) if (c instanceof Sitter && c.isCarried) return c;
    return null;
  }

  /** What she has in her jaws, by name, or null. */
  get carries(): string | null {
    return this.held?.name ?? null;
  }

  /** An aphid of hers so near to her mouth that she can take it up, by name, or null. Not while she strokes it. */
  get lifts(): string | null {
    const { f, o: { insects: { table } } } = this;
    if (f === null || this.held !== null) return null;
    let best: string | null = null, least = Math.max(APHID.leastReach, APHID.reach * f.length), mouth: ReturnType<CompanionsFrame['mouth']> = null;
    for (const c of this.all.values()) {
      if (!(c instanceof Sitter) || !c.isAwake || c.isDown || c.isGone || table.isAtTable(c.c)) continue;
      mouth ??= f.mouth();
      if (mouth === null) return null;
      const gap = Math.hypot(c.at.wx - mouth.x, c.height - mouth.y, c.at.wz - mouth.z) - c.length / 2;
      if (gap >= least) continue;
      least = gap;
      best = c.name;
    }
    return best;
  }

  /** Grab: she takes it up, or sets it down where her mouth is. False: there is none before her, and she has none. */
  press(): boolean {
    const { held, lifts } = this, c = lifts === null ? undefined : this.all.get(lifts);
    if (held !== null) held.isSetDown();
    else if (c instanceof Sitter) c.isCarried = true;
    else return false;
    this.atOnce = true;
    return true;
  }

  /** What there is to say of it, once, or ''. */
  takeNews(): string {
    const { said } = this;
    this.said = '';
    return said;
  }

  // ---- For the rest of the game ----------------------------------------------------------------------------------

  /** What one has left of its health, 0..1. 0: it lies there. */
  readonly leftOf = (name: string): number => {
    const c = this.all.get(name) ?? [...this.gone.keys()].find((o) => o.name === name);
    return c === undefined || c.isDown ? 0 : Math.max(0.001, c.r.life.health);
  };

  /** One that somebody else has had and that is hers again, by name, until it is asked for. */
  private returned: string | null = null;
  takeReturned(): string | null {
    const { returned } = this;
    this.returned = null;
    return returned;
  }

  /** Those a player has let go of somewhere, until they are with her again. */
  get left(): readonly Companion[] {
    return [...this.all.values()].filter((c) => c.isLeft && !c.isSteered && !c.isDown);
  }

  /** Those who can be told something, for the wheel. */
  allies(her: Body): readonly Near[] {
    const list = this.heard ?? [], { hers, beasts, settings: { now: { companions } } } = this.o.link, comes = along(list).length;
    // Those of others that would hear her: they are where their phones have them.
    const theirs = hers.lent.flatMap(({ it, may, leads }): Near[] => {
      const at = leads === true || !may.includes('command') || !isUp(it) ? null : beasts?.placeOf(it.id) ?? null;
      return at === null ? [] : [{ name: it.id, called: it.name, kind: null, group: 'creatures', told: it.told ?? null, far: Math.hypot(at.at.wx - her.at.wx, at.height - her.height, at.at.wz - her.at.wz), cant: ({ order }: Pick<Command, 'order'>) => whyNotIt({ ...it, told: undefined }, order, comes, companions) }];
    });
    return [...theirs, ...[...this.all.values()].filter((c) => c.isAwake && isUp(c.r) && !c.isDown && !this.handed.has(c)).map((c): Near => ({
      name: c.name, called: c.r.name, kind: null, group: 'creatures' as const, told: c.r.told ?? null, far: Math.hypot(c.at.wx - her.at.wx, c.height - her.height, c.at.wz - her.at.wz), cant: ({ order }) => whyNotIt(c.r, order, comes, companions),
    }))];
  }

  /** One of them looks for trouble: whatever is near enough to her is to be gone for. */
  get prowls(): boolean {
    return this.o.link.settings.now.companionsFight > 0 && [...this.all.values()].some((c) => c.mode === 'aggressive' && c.follows && c.isFit);
  }

  /** A fly of hers is near and has its eyes on whoever comes. */
  get warns(): boolean {
    const { f, all } = this;
    return f !== null && [...all.values()].some((c) => c instanceof OnWings && c.isAwake && !c.isDown && apart(c.at, f.her.at) < FLY.warns);
  }

  /** One of them, or null: there is no such one, or it is far away. */
  find(name: string): Companion | null {
    const c = this.all.get(name);
    return c === undefined || !c.isAwake ? null : c;
  }

  /** All of them that are awake. */
  get here(): readonly Companion[] {
    return [...this.all.values()].filter(({ isAwake }) => isAwake);
  }

  /** How far each of them is and what it is at: a line for each, for the DEV page and the tests. */
  get lines(): readonly string[] {
    const { f } = this;
    return this.here.map((c) => `${c.line} · ${f === null ? '?' : apart(c.at, f.her.at).toFixed(1)} cm`);
  }
}

const NOBODY: ReadonlySet<Companion> = new Set(), HERE = { at: world(0, 0), height: 0, heading: 0 };

/** A small one without any health lies on its back. */
function liesThere({ c, r }: OnWings | Sitter, floor: number): InJaws {
  const { at, heading, lengthMm } = c, species = c.species === 'aphid' ? 'aphid' : 'housefly', side = Number(r.id.slice(2)) % 2 === 0 ? 1 : -1;
  return { id: r.id, species, lengthMm, at, height: floor + FEET_UP[species] * unitsOfMm(lengthMm), heading, up: { x: Math.sin(ASKEW) * side, y: -Math.cos(ASKEW), z: 0 } };
}
