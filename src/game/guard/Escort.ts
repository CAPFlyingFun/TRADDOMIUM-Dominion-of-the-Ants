/**
 * ONE PLAYER'S GUARDIANS, AS THE HOST KEEPS THEM (`contract.ts`): when they come, how it is with each of them, what happens when one is
 * lost, and when they go home again.
 *
 * NOBODY GETS A SECOND SET. They come once she is old enough and go when she is old enough to do without, and she only ever gets older. All of
 * it is part of her in this world's save, whoever she is there and however often she comes back. Closing the game, a broken connection or
 * another character change nothing about it: they are as hurt and as tired as they were, and where they were.
 *
 * ONE WHO IS LOST isn't replaced at once: only after `guardReplaced` minutes that SHE has played, and never while there is a fight, somebody else
 * sets out from the nest, on foot. One who can't get to her for so long goes home by herself and counts as lost.
 *
 * NOBODY STARVES: they feed one another from mouth to mouth, and take nothing out of the world.
 *
 * Pure. The server runs this file.
 */
import type { AntKindId } from '../ants/kinds';
import { isAntKindId } from '../ants/kinds';
import { REPOSES } from '../ants/repose';
import { ACTIVITIES, type Activity } from '../colony/contract';
import { believe } from '../colony/Household';
import { readWirePose } from '../colony/readMate';
import type { Kept, Keeper } from '../life/Keeper';
import { grownLife, keptLife, readLife, type Life } from '../life/life';
import { isDead } from '../life/needs';
import { mostOf } from '../life/stats';
import { siteOf } from '../nest/catalog';
import { copyWirePose, newWirePose, STEPS_PER_CM, type WirePose } from '../net/pose';
import { readTold, type Told } from '../orders/contract';
import { doneWith } from '../orders/rules';
import type { WorldSettings } from '../settings';
import { FROM, GUARD_NUMBERS, guardName, MOST_GUARDS, untilBy, wantedBy, type Comes, type GuardReport, type GuardState } from './contract';

const { least, calm: CALM, lies: LIES, lost: LOST, travels: TRAVELS, gone: GONE, setsOut: SETS_OUT } = GUARD_NUMBERS;
/** cm. Slack on where one may turn up who has only just come, and how near to the middle of her nest she is at home. */
const SLACK = 150, AT_HOME = 25;
/** How it is with them is told to her phone this often, s, whether anything has happened or not, and with a fight on, when the right to go for somebody may end. */
const TELL_S = 8, TELL_SOON_S = 1;

export interface Guard extends Kept {
  readonly n: number;
  readonly ant: AntKindId;
  doing: Activity;
  readonly pose: WirePose;
  readonly footing: WirePose;
  /** Her player's phone has said where she is. Until then it is to find a place for her, by `comes`. */
  placed: boolean;
  comes: Comes;
  /** She is to go home. */
  leaves: boolean;
  /** Seconds since she was beaten, or null. */
  down: number | null;
  /** Seconds she has been too far off. */
  away: number;
  /** What she has in her jaws, and what she has laid down last, by name: while nothing is wanted of her she gathers (`Guards.ts`). */
  holding: string | null;
  laid: string | null;
  /** What her player has told her. It is saved with her. */
  told: Told | null;
}

/** Somebody is missing. `wait`: seconds until another one sets out, or null: nobody will. */
interface Post {
  readonly ant: AntKindId;
  wait: number | null;
}

/** What is written down. */
export interface EscortSave {
  readonly state: 'none' | 'with' | 'leaving';
  /** How many ever went with her: no number is given twice. */
  readonly made: number;
  readonly calm: number;
  readonly posts: readonly Post[];
  readonly guards: readonly (GuardState & { readonly leaves?: true; readonly down?: number; readonly away?: number })[];
}

/** How it is with the player they go with. */
export interface Ward {
  readonly growth: number;
  readonly pose: WirePose;
  /** She is out in the world, and not in the tutorial anthill, where nobody needs a guardian. */
  readonly out: boolean;
  /** She has just come into the world or from a journey: whoever is with her has come with her. */
  readonly arrived: boolean;
}

const apart = (a: WirePose, b: WirePose): number => Math.hypot(a.x - b.x, a.height - b.height, a.z - b.z) / STEPS_PER_CM;

export class Escort {
  state: EscortSave['state'] = 'none';
  readonly guards: Guard[] = [];
  /** Her phone is to be told. */
  news = false;
  /** Another number whenever others have to be told of all of them anew. */
  version = 1;
  private made = 0;
  private posts: Post[] = [];
  /** Seconds since there was any fighting. */
  private calm = Infinity;
  private toldFor = 0;

  /** `letsGo`: she is elsewhere from now on, or not at all, and what she had in her jaws lies where she was. */
  constructor(readonly owner: string, private readonly letsGo: (guard: Guard) => void = () => undefined) {}

  /** The one of this number. */
  guard(n: number): Guard | undefined {
    return this.guards.find((g) => g.n === n);
  }

  private emptied(g: Guard): void {
    if (g.holding !== null) this.letsGo(g);
  }

  /** She or one of them was in a fight a moment ago. */
  get inDanger(): boolean {
    return this.calm < CALM;
  }

  /** So much of her life goes by. */
  pass(seconds: number, ward: Ward, settings: WorldSettings, keeper: Keeper): void {
    const until = untilBy(settings), young = ward.growth >= FROM && ward.growth < until;
    this.calm += seconds;
    if (!ward.out) {
      this.comeAlong();
      return;
    }
    if (this.state !== 'with' && young) this.state = 'with';
    else if (this.state === 'with' && ward.growth >= until) this.state = 'leaving';
    // Only for trying things out does anybody grow younger.
    else if (this.state !== 'none' && ward.growth < FROM) this.clear();
    if (this.state === 'none') return;
    this.count(this.state === 'with' ? wantedBy(settings) : [], settings);
    for (const post of [...this.posts]) {
      if (post.wait === null || (post.wait -= seconds) > 0 || this.inDanger) continue;
      this.posts.splice(this.posts.indexOf(post), 1);
      this.comes(post.ant, ward.arrived ? 'beside' : 'home');
    }
    for (const g of [...this.guards]) this.keep(g, seconds, ward, settings, keeper);
    if (this.state === 'leaving' && this.guards.length === 0) {
      this.state = 'none';
      this.posts = [];
    }
    if ((this.toldFor += seconds) > (this.inDanger ? TELL_SOON_S : TELL_S) && this.guards.length > 0) this.news = true;
  }

  private keep(g: Guard, seconds: number, ward: Ward, settings: WorldSettings, keeper: Keeper): void {
    if (g.down !== null) {
      if ((g.down += seconds) >= LIES) this.lose(g, settings.guardReplaced > 0 ? settings.guardReplaced * 60 : null);
      return;
    }
    keeper.pass(g, seconds, REPOSES[g.pose.repose] ?? 'up');
    g.life.food = Math.max(least, g.life.food);
    g.life.water = Math.max(least, g.life.water);
    if (!g.placed) return;
    const far = apart(g.pose, ward.pose);
    if (g.leaves) {
      const home = siteOf(g.life.home ?? '')?.at;
      if (!this.inDanger && g.doing === 'returns' && (far > GONE || (home !== undefined && Math.hypot(g.pose.x / STEPS_PER_CM - home.wx, g.pose.z / STEPS_PER_CM - home.wz) < AT_HOME))) this.remove(g);
      return;
    }
    g.away = far > LOST ? g.away + seconds : 0;
    // She has waited for another one as long as it takes already.
    if (g.away > Math.max(1, settings.guardReplaced) * 60) this.lose(g, settings.guardReplaced > 0 ? 0 : null);
  }

  /** As many of each kind as there should be: whoever is too many goes home, and whoever is missing sets out. */
  private count(wanted: readonly AntKindId[], settings: WorldSettings): void {
    for (const ant of ['worker', 'soldier'] as const) {
      const many = wanted.filter((w) => w === ant).length, here = this.guards.filter((g) => g.ant === ant && !g.leaves);
      let over = here.length + this.posts.filter((p) => p.ant === ant).length - many;
      for (; over > 0; over -= 1) {
        const post = this.posts.findIndex((p) => p.ant === ant), g = here[here.length - 1] as Guard | undefined;
        if (post >= 0) this.posts.splice(post, 1);
        else if (g !== undefined) {
          here.pop();
          g.leaves = true;
          this.news = true;
        }
      }
      for (; over < 0; over += 1) this.posts.push({ ant, wait: 0 });
    }
    // It was said that nobody is replaced, and no longer is.
    if (settings.guardReplaced > 0) for (const p of this.posts) p.wait ??= settings.guardReplaced * 60;
  }

  private comes(ant: AntKindId, comes: Comes): void {
    if (this.guards.length >= MOST_GUARDS) return;
    this.made += 1;
    this.guards.push(newGuard(this.owner, this.made, ant, this.home, comes));
    this.changed();
  }

  /** The nest they are from. The host says it before anything else. */
  home: string | null = null;

  private lose(g: Guard, wait: number | null): void {
    this.remove(g);
    if (!g.leaves && this.state === 'with') this.posts.push({ ant: g.ant, wait });
  }

  private remove(g: Guard): void {
    this.emptied(g);
    this.guards.splice(this.guards.indexOf(g), 1);
    this.changed();
  }

  private changed(): void {
    this.news = true;
    this.version += 1;
  }

  /** She begins again from nothing. */
  clear(): void {
    if (this.guards.length > 0) this.changed();
    for (const g of this.guards) this.emptied(g);
    this.guards.length = 0;
    this.posts = [];
    this.state = 'none';
  }

  /** There is fighting. */
  fights(): void {
    this.calm = 0;
  }

  /** She goes on a journey, and whoever is by her side and has her hands free goes along. `all`: she has left the world, and they with her. */
  travels(from: WirePose, all = false): void {
    for (const g of this.guards) if (all || (g.down === null && !isAtIt(g.doing) && g.placed && apart(g.pose, from) < TRAVELS)) this.unplace(g);
  }

  private comeAlong(): void {
    for (const g of this.guards) if (g.placed || g.comes === 'home') this.unplace(g);
  }

  private unplace(g: Guard): void {
    this.emptied(g);
    g.placed = false;
    g.comes = 'beside';
    g.away = 0;
    this.changed();
  }

  /** What her player's phone says of them, `passed` seconds after its last word. True: some of it was believed. */
  report(reports: readonly GuardReport[], ward: WirePose, passed: number, checks: WorldSettings | null): boolean {
    let any = false;
    for (const r of reports) {
      const g = this.guards.find((o) => o.n === r.n);
      if (g === undefined || g.down !== null) continue;
      // Where one turns up who has only just come. The host doesn't know the ground, but how far that may be from her. Of one who went along on a journey
      // her phone may still say where she was before it, in a world of one's own as well: believed, she would be left behind there.
      if (!g.placed && (checks !== null || g.comes === 'beside') && apart(r.pose, ward) > (g.comes === 'home' ? SETS_OUT : TRAVELS) + SLACK) continue;
      if (!believe(g, r, passed, checks)) continue;
      g.life.stamina = Math.min(1, Math.max(0, r.stamina));
      if (isAtIt(r.doing)) this.fights();
      any = true;
    }
    return any;
  }

  /** One of them is hurt, so many points. Returns whether that was the end of her. */
  hurt(n: number, points: number): boolean {
    const g = this.guards.find((o) => o.n === n);
    if (g === undefined || g.down !== null) return false;
    this.fights();
    g.life.health = Math.max(0, g.life.health - Math.max(0, points) / mostOf(g.life, 'health'));
    this.news = true;
    if (!isDead(g.life)) return false;
    this.emptied(g);
    g.down = 0;
    g.doing = 'rests';
    // She lies where she fell, for everybody to see.
    g.pose.speed = 0;
    g.pose.repose = REPOSES.indexOf('sleep');
    this.changed();
    return true;
  }

  /** What her phone is told, and that it has been. `wards`: whom all of them are to keep off her. */
  tell(foesOf: (guard: string) => readonly string[], wards: readonly string[] = []): readonly GuardState[] {
    this.news = false;
    this.toldFor = 0;
    return this.guards.map((g) => ({ ...stateOf(g), ...(g.placed ? { at: { ...g.pose } } : { comes: g.comes }), ...(g.leaves ? { leaves: true as const } : {}), ...some('foes', foesOf(g.id)), ...some('wards', wards) }));
  }

  // ---- Keeping ---------------------------------------------------------------------

  /** Null: there is nothing to be written down. */
  save(): EscortSave | null {
    if (this.state === 'none' && this.made === 0) return null;
    return {
      state: this.state, made: this.made, calm: Math.min(3600, Math.round(this.calm)), posts: this.posts.map((p) => ({ ...p })),
      // That somebody was after her is over by the time it is read, and an older version doesn't know the word.
      guards: this.guards.map((g) => ({ ...stateOf(g), ...(g.doing === 'wards' ? { doing: 'escorts' as const } : {}), life: keptLife(g.life), ...(g.placed ? { at: { ...g.footing } } : { comes: g.comes }), ...(g.leaves ? { leaves: true as const } : {}), ...(g.down === null ? {} : { down: g.down }), ...(g.away > 0 ? { away: g.away } : {}) })),
    };
  }

  /** Out of a save. What makes no sense is left out, and whoever is missing then sets out anew. */
  restore(raw: unknown): void {
    if (typeof raw !== 'object' || raw === null) return;
    const { state, made, calm, posts, guards } = raw as Partial<Record<keyof EscortSave, unknown>>, count = (v: unknown, most: number): number => (typeof v === 'number' && v >= 0 ? Math.min(most, v) : 0);
    this.state = state === 'with' || state === 'leaving' ? state : 'none';
    this.made = Math.floor(count(made, 60_000));
    this.calm = count(calm, 3600);
    for (const p of (Array.isArray(posts) ? (posts as unknown[]) : []).slice(0, MOST_GUARDS)) {
      const { ant, wait } = (p ?? {}) as Record<string, unknown>;
      if (isAntKindId(ant)) this.posts.push({ ant, wait: wait === null ? null : count(wait, 86_400) });
    }
    for (const one of (Array.isArray(guards) ? (guards as unknown[]) : []).slice(0, MOST_GUARDS)) {
      const s = readGuardState(one), { leaves, down, away } = (one ?? {}) as Record<string, unknown>;
      if (s === null || s.life.name !== guardName(this.owner, s.n) || this.guards.some((g) => g.n === s.n)) continue;
      const g = newGuard(this.owner, s.n, s.ant, s.life.home, s.comes ?? 'beside', s.life);
      g.doing = s.doing;
      // What was only for the moment is over by now.
      g.told = s.told === undefined ? null : doneWith(s.told, s.told.no, 'guardians');
      g.leaves = leaves === true;
      g.down = typeof down === 'number' ? count(down, LIES) : isDead(s.life) ? 0 : null;
      g.away = count(away, 86_400);
      if (s.at !== undefined) {
        copyWirePose(g.pose, s.at);
        copyWirePose(g.footing, s.at);
        g.placed = true;
      }
      this.guards.push(g);
      this.made = Math.max(this.made, s.n);
    }
  }
}

function newGuard(owner: string, n: number, ant: AntKindId, home: string | null, comes: Comes, life?: Life): Guard {
  const id = guardName(owner, n);
  return { id, n, ant, life: life ?? grownLife(id, ant, null, home), resting: false, wakeAt: null, ateAt: -Infinity, doing: 'escorts', pose: newWirePose(), footing: newWirePose(), placed: false, comes, holding: null, laid: null, told: null, leaves: false, down: null, away: 0 };
}

const stateOf = ({ n, ant, life, doing, told }: Guard): GuardState => ({ n, ant, life, doing, ...(told === null ? {} : { told }) });
const some = (what: 'foes' | 'wards', list: readonly string[]): { readonly foes?: readonly string[]; readonly wards?: readonly string[] } => (list.length === 0 ? {} : { [what]: list });
/** Up to sixteen names, off the wire. */
const namesIn = (raw: unknown): readonly string[] => (Array.isArray(raw) ? (raw as unknown[]) : []).filter((f): f is string => typeof f === 'string' && f.length < 64).slice(0, 16);
/** She fights, or stands in somebody's way. */
const isAtIt = (doing: Activity): boolean => doing === 'fights' || doing === 'wards';

/** One of them off the wire or out of a save, rebuilt from checked parts, or null. */
export function readGuardState(raw: unknown): GuardState | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { n, ant, life: own, doing, at, comes, leaves, foes, wards, told: said } = raw as Record<string, unknown>, life = readLife(own), told = said === undefined ? null : readTold(said);
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 1 || n > 65_535 || !isAntKindId(ant) || life === null || life.caste !== ant || !ACTIVITIES.includes(doing as Activity)) return null;
  const pose = at === undefined ? null : readWirePose(at);
  return {
    n, ant, life, doing: doing as Activity, ...(pose === null ? {} : { at: pose }), ...(comes === 'home' || comes === 'beside' ? { comes } : {}), ...(leaves === true ? { leaves: true as const } : {}), ...(told === null ? {} : { told }),
    ...some('foes', namesIn(foes)), ...some('wards', namesIn(wards)),
  };
}
