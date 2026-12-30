/**
 * HER IN A SPIDER'S WEB, for the world (`World.ts`): how fast she still is, where she hangs, what a pull and a bite do, and what the screen is told of it (`cockpit.web`). What holds whom, and what tears, is `webs/snare.ts`, and how it
 * looks to hang there `webs/Dangling.ts`.
 *
 *   HELD         she is slower with each thread, and gets no farther from where one caught her than that gives. She can't hop, lie down or sleep: a hop is a pull
 *   CAUGHT       she can turn and pull, and that is all. What she carries with others she lets go of. What is in her own jaws stays there until she drops it, and until then she can't bite
 *   HANGING      she dangles from what holds her. Dead she goes on hanging there, until she wakes up at home
 *   HER WINGS    don't open while more than one thread is on them. With a single one she can fly, and strains it
 *   THE SPIDER   she can't see coming, from above and behind her as that one comes. But by the threads that hold her she feels it: that she comes, that she has stopped and listens, that she turns back (`hears`)
 *
 * Whoever has her in its jaws has her out of the web, and so has a journey.
 */
import type { AntBody } from '../ants/body';
import { bodyLength, canFly } from '../ants/kinds';
import { isFlying } from '../ants/motion';
import { spend, tire } from '../ants/stamina';
import { cockpit } from '../controls/cockpit';
import type { Snag } from '../fight/Fight';
import type { SurfaceWorld } from '../ground/surface';
import type { Nears } from '../hunters/mind/Mind';
import { sortOf } from '../life/names';
import type { WorldLink } from '../net/link';
import { spotOf } from '../net/things';
import { copy, set, v3, type Vec3 } from '../vec';
import { antBody } from '../webs/bodies';
import { Dangling, middleOf, shift } from '../webs/Dangling';
import { paceOn } from '../webs/sheet';
import { SNARE, type Held } from '../webs/snare';
import { whatOf, type Snares } from '../webs/Snares';

/** Caught she turns on the spot: her feet get this share of what is asked of them, too little to go by. Hanging she turns so fast, rad/s. */
const TURNS = 0.03, SPINS = 1.8;
/** What a pull takes, as a share of the 100 points of stamina everybody has. */
const COSTS = SNARE.pull.costs / 100;

const WORDS = Object.freeze({
  held: 'A sticky thread has hold of you', tangled: 'A thread is round your leg. Bite it, or pull', caught: 'Caught in a web! Struggle, or bite the threads', lifted: 'A thread has pulled you up! Struggle, or bite it',
  comes: 'The spider felt you. She’s coming!', listens: 'She stops and listens. Keep still!', leaves: 'She turns back',
  wings: 'The web holds your wings', sheet: 'A spider’s sheet. It isn’t sticky, but she feels every step', trips: 'Threads over the sheet! Your wings fold', wound: 'She wraps you in silk!', free: 'You’re free', tired: 'Out of breath. Rest for a moment', lies: 'Not in a web', friend: 'She’s caught here. Bite her free', food: 'Food in silk. Bite it loose',
});
const SKYWARD = v3(0, 1, 0), AHEAD = v3(0, 0, 1);
/** s: so long what was said last stands there before there is anything new about the spider. */
const READS = 2;
/** An ant of hers, or of anybody's nest, who is caught. */
export const isFriend = (me: string) => ({ who, caught, isStill }: Held): boolean => caught && !isStill && who !== me && sortOf(who) !== 'insect';

export class InWeb {
  private readonly dangling = new Dangling();
  private readonly middle = v3();
  private readonly was = v3();
  private readonly by = v3();
  /** Which way she wants to go, world axes. */
  private readonly way = v3();
  /** How it was with her in the last frame. */
  private last: { readonly threads: number; readonly wound: number; readonly caught: boolean; readonly hangs: boolean } | null = null;
  /** s since she pulled last. */
  private rests = Infinity;
  /** The one she could help just now, by name, or ''. */
  private friend = '';
  /** She has been caught, and hasn't heard yet that she is free. */
  private wasCaught = false;
  private said = '';
  /** What she has heard of the spider last, and s since anything was said. */
  private spider: Nears | null = null;
  private spoke = Infinity;
  /** Where her jaws go for what holds her, x = wx, y = height, z = wz. */
  private readonly jaws = v3();
  private readonly her: { body: AntBody; long: number };
  /** What is left of her pace on a sheet, if she is on one. And what she was on in the last frame. */
  private slowed = 1;
  private wasOn = false;
  private tripped = false;

  constructor(private readonly snares: Snares, private readonly link: Pick<WorldLink, 'me' | 'settings' | 'ask'>, private readonly surface: SurfaceWorld, body: AntBody) {
    this.her = { body, long: 1 };
  }

  get held(): Held | null {
    return this.snares.heldBy(this.link.me);
  }

  /** She can turn and pull, but not go. */
  get isCaught(): boolean {
    return this.held?.caught === true;
  }

  get hangs(): boolean {
    return this.held !== null && this.held.hangs !== null;
  }

  /** Her wings won't open. */
  get holdsWings(): boolean {
    const { held } = this;
    return this.trips || (held !== null && held.threads.length + held.wound >= SNARE.wings);
  }

  /** She has flown into the threads over a sheet, and comes down. */
  get trips(): boolean {
    return this.snares.trips(this.link.me);
  }

  /** She has her feet on the sheet of a funnel web: that holds nobody. */
  get onSheet(): boolean {
    return this.snares.walksOn(this.link.me) !== null;
  }

  /** What is left of her pace, 0..1. */
  get pace(): number {
    const { held } = this;
    return held === null ? this.slowed : held.caught ? TURNS : held.pace;
  }

  /** What there is to say, once, or ''. */
  news(): string {
    const { said } = this;
    if (said !== '') this.spoke = 0;
    this.said = '';
    return said;
  }

  /** How the spider of this web takes it that she hangs there (`Beasts.towards`): once a frame, after `meets`. Once there is silk round her there is nothing more to be said of that. */
  hears(how: Nears | 'there' | null, dt: number): void {
    const { held, spider } = this;
    this.spoke += dt;
    if (held === null || held.wound > 0) this.spider = null;
    else if (how !== 'there' && how !== spider && this.said === '' && this.spoke > READS) {
      this.said = WORDS[how ?? 'leaves'];
      this.spider = how;
    }
  }

  // ---- What she does -------------------------------------------------------------------

  /** What she wants that has to do with a web: a pull, or, with the button held, one after another. Or something nobody does in one. */
  wishes(body: AntBody, { pull, pulls, flies, lies, dt }: { readonly pull: boolean; readonly pulls: boolean; readonly flies: boolean; readonly lies: boolean; readonly dt: number }): void {
    this.rests += dt;
    if (this.held === null) return;
    if (flies && this.holdsWings) this.said = WORDS.wings;
    if (lies) this.said = WORDS.lies;
    if (pull || (pulls && this.rests >= SNARE.pull.holds)) this.pulls(body);
  }

  private pulls(body: AntBody): void {
    const { snares, link: { me }, dangling, way } = this, snare = snares.webOf(me);
    if (snare === null) return;
    this.rests = 0;
    if (body.spent || body.stamina <= 0) {
      this.said = WORDS.tired;
      return;
    }
    const { hangs } = this;
    if (!snare.pulls(me, snares.round(me, SNARE.pull.swings))) return;
    spend(body, COSTS);
    dangling.pulls(way, hangs);
  }

  /** What her bite goes for while something holds her: the silk round her first, and else the thread nearest to her jaws. If nothing does, what holds a nestmate right before her. Null: nothing of all that. `jaws`: where hers are. */
  snagAt(jaws: Vec3): Snag | null {
    const { snares, link: { me }, middle } = this, snare = snares.webOf(me), what = snare?.nearestTo(me, jaws) ?? null;
    if (snare === null || what === null) return this.friendAt(jaws);
    const { jaws: at } = this, { body: { forward, up }, long } = this.her, spot = what === 'silk' ? null : snare.spotOn(me, what);
    // What is wound round her, or ends at her own middle, she gets at right before her.
    if (spot === null || Math.hypot(spot.x - middle.x, spot.y - middle.y, spot.z - middle.z) < 0.3 * long) set(at, middle.x + (0.5 * forward.x + 0.12 * up.x) * long, middle.y + (0.5 * forward.y + 0.12 * up.y) * long, middle.z + (0.5 * forward.z + 0.12 * up.z) * long);
    else copy(at, spot);
    return { at, bites: (points) => void (what === 'silk' ? snare.bitesSilk(me, points, me) : snare.bites(what, points, me)) };
  }

  /** Somebody of her own kind who is caught, and whom she can get at from where she stands. Or something to eat that hangs there. */
  private friendAt(jaws: Vec3): Snag | null {
    const { snares, link: { me } } = this;
    if (snares.isQuiet) return null;
    // A friend first, and then whatever the spider has put by.
    const { near, high } = SNARE.help, found = snares.nearestHeld(jaws, near, high, isFriend(me)) ?? snares.nearestHeld(jaws, near, high, ({ isStill }) => isStill);
    if (found === null) {
      this.friend = '';
      return null;
    }
    const { who, snare, at } = found, what = snare.nearestTo(who, jaws), isFood = snare.of(who)?.isStill === true;
    if (what === null) return null;
    if (this.friend !== who) this.said = isFood ? WORDS.food : WORDS.friend;
    this.friend = who;
    return {
      at: copy(this.jaws, what === 'silk' ? at : snare.spotOn(who, what) ?? at), bites: (points) => {
        if (what !== 'silk') snare.bites(what, points, me);
        else if (snare.bitesSilk(who, points, me) && isFood && snare.of(who) === null) this.link.ask({ ask: 'steals', web: snare.name, what: whatOf(who), at: spotOf(at.x, at.y, at.z, SKYWARD, AHEAD) });
      },
    };
  }

  // ---- Once a frame --------------------------------------------------------------------

  /** Instead of her own step: she hangs there, and goes nowhere by herself. `aside`: which way the stick turns her, −1 left .. 1 right. `flies`: she opens her wings, and with a single thread on them that is something she can do. False: she doesn't hang. */
  carries(body: AntBody, dt: number, aside = 0, flies = false): boolean {
    const { snares, link: { me, settings }, dangling } = this, held = this.held, at = held === null ? null : snares.drawnAt(held);
    if (at === null || (flies && !body.spent && canFly(body) && !this.holdsWings) || snares.isElsewhere(me, middleOf(body, bodyLength(body, settings.now), this.middle), dt)) return false;
    dangling.hangs(body, at, bodyLength(body, settings.now), dt, held?.threads[0] ?? 0, -aside * SPINS);
    tire(body, 0, settings.now, dt);
    return true;
  }

  /** When she has moved: what holds her there. `wants`: how hard she goes on, 0..1, and which `way`. `heavy`: mg in her jaws. */
  meets(body: AntBody, { wants, way, heavy, dt }: { readonly wants: number; readonly way: Vec3; readonly heavy: number; readonly dt: number }): void {
    const { snares, link: { me, settings: { now } }, dangling, middle, was, by, last } = this;
    copy(this.way, way);
    if (snares.isQuiet) {
      if (last !== null) this.over(body);
      this.slowed = 1;
      this.wasOn = this.tripped = false;
      return;
    }
    const length = this.her.long = bodyLength(body, now), hung = this.hangs, falls = body.mode === 'air', own = antBody(body, now);
    middleOf(body, length, middle);
    copy(was, middle);
    const held = snares.meets(me, heavy > 0 ? { ...own, weighs: own.weighs + heavy } : own, middle, { wants: hung ? 0 : wants, stands: !hung && !falls, flies: isFlying(body) }, dt);
    this.treads(own);
    if (held === null) {
      if (last !== null) this.over(body);
      return;
    }
    body.repose = 'up';
    if (held.hangs === null) {
      set(by, middle.x - was.x, middle.y - was.y, middle.z - was.z);
      const far = Math.hypot(by.x, by.y, by.z);
      if (far > 1e-6) {
        shift(body, by, length, this.surface);
        // The thread has stopped her: that way she goes no farther.
        const { velocity: v } = body, out = Math.min(0, (v.x * by.x + v.y * by.y + v.z * by.z) / (far * far));
        set(v, v.x - by.x * out, v.y - by.y * out, v.z - by.z * out);
      }
      if (!hung) dangling.stands(body, length, this.surface, dt);
    }
    this.tells(held, falls);
  }

  /** A sheet under her feet, or the threads over one in her wings: neither holds her, and both she is told of once. */
  private treads(own: ReturnType<typeof antBody>): void {
    const { onSheet, trips } = this;
    this.slowed = onSheet ? paceOn(own) : 1;
    if (trips && !this.tripped) this.said = WORDS.trips;
    else if (onSheet && !this.wasOn && !trips) this.said = WORDS.sheet;
    this.wasOn = onSheet;
    this.tripped = trips;
  }

  /** She is out of it, or never was in it. */
  private over(body: AntBody): void {
    this.dangling.over(body);
    if (this.wasCaught) this.said = WORDS.free;
    this.wasCaught = false;
    this.last = null;
  }

  /** `falls`: she was in the air already. */
  private tells({ threads: { length: threads }, wound, caught, hangs: at }: Held, falls: boolean): void {
    const { last } = this, hangs = at !== null;
    if (wound > (last?.wound ?? 0)) this.said = WORDS.wound;
    else if (hangs && last?.hangs !== true) this.said = !caught ? WORDS.held : falls ? WORDS.caught : WORDS.lifted;
    else if (caught && last?.caught !== true) this.said = WORDS.caught;
    // In a web that only tangles nothing is sticky.
    else if (last === null) this.said = SNARE.tangles.webs.includes(this.snares.webOf(this.link.me)?.web.pattern ?? 'wheel') ? WORDS.tangled : WORDS.held;
    this.wasCaught ||= caught;
    this.last = { threads, wound, caught, hangs };
  }

  /** For the screen, once a frame: how it is with her. */
  shows(): void {
    const { held, snares, link: { me } } = this;
    cockpit.caught = held?.caught === true;
    cockpit.web = held === null ? null : { threads: held.threads.length, wound: Math.ceil(held.wound), along: snares.webOf(me)?.givesWay(me) ?? 0 };
  }

  /** Nothing out there holds her: she is down in a nest, or gone. */
  rest(body: AntBody): void {
    if (this.last !== null) this.over(body);
    this.said = '';
    this.slowed = 1;
    this.wasOn = this.tripped = false;
    cockpit.caught = false;
    cockpit.web = null;
  }
}
