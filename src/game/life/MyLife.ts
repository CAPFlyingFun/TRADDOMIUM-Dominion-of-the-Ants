/**
 * MY OWN LIFE, ON MY PHONE. The host has the record; this makes it felt: she grows from one word of the host's to the next
 * without a step in it, lies still when she is dead, and hears in a few words when something changes for her.
 *
 * WAKING AT HOME AND TRAVELLING are the same to it: the host says where she is now, and until the ground there has come she
 * is nowhere. But a journey costs her nothing, refills nothing, and is no death.
 *
 * It decides nothing. While the menu is open, a test runs or the game has been put away the host is told that she rests,
 * and nothing of hers runs out.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { AntBody } from '../ants/body';
import { mgOf } from '../bag/bag';
import { ANT_KINDS, canFly } from '../ants/kinds';
import type { WorldLink } from '../net/link';
import { FOODS, type FoodId } from '../forage/foods';
import { homeOf } from '../nest/site';
import { CREATURES } from '../wild/species';
import { isIn, SCHOOL } from '../school/contract';
import { beaconNear } from '../travel/beacons';
import { HERE } from '../travel/travel';
import { STAGES, startOf, type StageId } from './growth';
import { ENOUGH, isDead, XP_NEW } from './needs';
import { levelWords } from './spending';

/** How she catches up with what the host says of her size: most of the way in this many seconds, never quicker than this a second, and no slower, or the last bit would take for ever. */
const EASE = 0.9, MOST = 0.5, LEAST = 0.005;
/** A difference this small is only rounding, and is taken as it is. Smaller than she is she only gets when somebody tries things out. */
const ROUNDING = 5e-5, BACK = 2e-3;
/** The frames the ground at home has to have been there for before she is put on it: one to be drawn finely, one for the nest to follow. */
const SETTLED = 3;
/** ms after which she is put down at the end of a journey, whatever is there by then. A pause between two frames counts as no more than this much of it: the game was put away. */
const LONGEST_WAY = 25_000, PAUSE = 1_000;

export type Lack = 'food' | 'water';

/** The words when a bar gets low, and when it is empty. */
const WORDS: Readonly<Record<Lack, readonly [string, string]>> = {
  food: ['You’re getting hungry', 'You’re starving. Find something to eat'],
  water: ['You’re getting thirsty', 'You need water now. Find something to drink'],
};

/** A journey she is on: where to, by name, and how much of the ground there has come, 0..1. `words`: what to say of it instead. */
export interface Journey {
  readonly to: string;
  readonly share: number;
  readonly words?: string;
}

export class MyLife {
  /** Where she is to wake, once the ground is there. */
  private bed: WorldPoint | null = null;
  private there = 0;
  /** The journey she is on, how long she has been on it, ms, and when that was last looked at. */
  private way: { to: string; share: number; words?: string } | null = null;
  /** Where and how she stood there before, or null: her phone finds out. */
  stood: WorldLink['stood'] = null;
  /** She was in the tutorial anthill when that was last looked at. */
  private schooled: boolean;
  private underway = 0;
  private lookedAt = 0;
  private words: string[] = [];
  private readonly stages: StageId[] = [];
  /** What each bar has been spoken of: 0 plenty, 1 low, 2 empty. */
  private readonly said: Record<Lack, number> = { food: 0, water: 0 };
  /** What she had run out of when she was last alive. */
  private readonly lacked = { food: false, water: false };
  private wasDead = false;
  /** She has died and hasn't woken yet. Lying still on her way to a new life (DEV) is nothing to be told about. */
  private died = false;
  /** The animal that has done it, by its seat, or ''. */
  private by = '';
  private bag: unknown;
  /** How many of her first times she has heard of. */
  private firsts = 0;
  private readonly offs: (() => void)[] = [];
  private readonly away = (): void => {
    if (document.visibilityState === 'hidden') this.link.rest(true);
  };

  /** `now`: ms, steady, from anywhere. */
  constructor(private readonly link: WorldLink, private readonly body: AntBody, private readonly now = (): number => performance.now()) {
    body.growth = link.life.growth;
    body.speciesId = link.life.speciesId;
    body.points = link.life.points;
    body.bag = mgOf(link.life.bag);
    this.schooled = isIn(link.profile);
    this.wasDead = this.died = isDead(link.life);
    this.firsts = link.life.firsts.length;
    // What was low already when she came in is no news.
    for (const lack of ['food', 'water'] as const) this.said[lack] = this.lowness(lack);
    const { happenings } = link;
    this.offs.push(
      link.onWake((at, travelled, stood) => {
        const schooled = isIn(link.profile), moved = schooled !== this.schooled;
        this.schooled = schooled;
        this.stood = stood;
        this.bed = at;
        this.there = this.underway = 0;
        this.lookedAt = this.now();
        this.way = !travelled ? null : schooled ? { to: SCHOOL, share: 0, words: 'Into the tutorial anthill' }
          : { to: beaconNear(at, HERE)?.name ?? homeOf(link.life.home).name, share: 0, ...(moved ? { words: 'Out into the world' } : {}) };
        // With a new life she is small at once: she isn't where anybody saw her last.
        body.growth = link.life.growth;
      }),
      happenings.on('grew', ({ who, stage }) => {
        if (who === link.me) this.stages.push(stage as StageId);
      }),
      happenings.on('hatched', ({ who }) => {
        if (who !== link.me) return;
        this.stages.length = 0;
        if (this.bed !== null) this.words.push('A new life begins. You’re a hatchling');
      }),
      happenings.on('died', ({ who, by = '' }) => {
        if (who === link.me) this.by = by;
      }),
      happenings.on('levelled', ({ who, level }) => {
        // Her life with the new level in it may still be on its way.
        if (who === link.me) this.words.push(levelWords({ ...link.life, level }, isIn(link.profile)));
      }),
    );
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.away);
      this.offs.push(() => document.removeEventListener('visibilitychange', this.away));
    }
  }

  /** She lies still, says nothing of where she is, and hears nothing of the thumbs: dead, or not quite awake yet. */
  get down(): boolean {
    return isDead(this.link.life) || this.bed !== null;
  }

  /** What she died of, in words for the player, or null while she is up and about. */
  get end(): string | null {
    if (!this.down || !this.died) return null;
    const { food, water } = this.lacked, { by, link } = this, who = by === '' ? null : link.wild.who(by, link.settings.now);
    if (who !== null) return `A level ${who.level} ${CREATURES[who.species].name.toLowerCase()} brought you down`;
    return food && water ? 'You ran out of food and water' : food ? 'You ran out of food' : water ? 'You ran out of water' : 'You died';
  }

  /** The journey she is on, or null. */
  get journey(): Journey | null {
    return this.way;
  }

  /** Where she wakes or arrives, when all of the ground there has come, once. `ground`: how much of it is there, 0..1, or whether it is. */
  wakes(ground: (at: WorldPoint) => number | boolean): WorldPoint | null {
    const { bed, way } = this;
    if (bed === null || isDead(this.link.life)) return null;
    const share = Number(ground(bed)), now = this.now();
    this.underway += Math.min(PAUSE, now - this.lookedAt);
    this.lookedAt = now;
    if (way !== null) way.share = Math.max(way.share, share);
    this.there = share >= 1 ? this.there + 1 : 0;
    if (this.there < SETTLED && (way === null || this.underway < LONGEST_WAY)) return null;
    this.bed = this.way = null;
    this.died = false;
    this.by = '';
    return bed;
  }

  /** Where the ground has to be got ready while she sleeps, or null. */
  get sleepsAt(): WorldPoint | null {
    return this.bed;
  }

  /** Once a frame, before she moves. `resting`: nothing she does reaches her just now. */
  update(dt: number, resting: boolean): void {
    const { life } = this.link, { body } = this, dead = isDead(life);
    this.link.rest(resting);
    body.points = life.points;
    if (life.bag !== this.bag) {
      this.bag = life.bag;
      body.bag = mgOf(life.bag);
    }
    const gap = life.growth - body.growth;
    if (Math.abs(gap) <= ROUNDING) {
      if (gap > 0) body.growth = life.growth;
    } else if (gap > 0 || gap < -BACK) body.growth += Math.sign(gap) * Math.min(Math.abs(gap), Math.max(LEAST * dt, Math.min(Math.abs(gap) * (1 - Math.exp(-dt / EASE)), MOST * dt)));
    if (!dead) for (const lack of ['food', 'water'] as const) {
      this.lacked[lack] = life[lack] <= 0;
      const now = this.lowness(lack);
      if (now > this.said[lack]) this.words.push(WORDS[lack][now - 1]);
      this.said[lack] = now;
    }
    for (const first of life.firsts.slice(this.firsts)) {
      const [did, what] = first.split(':');
      if (did === 'eat' || did === 'drink') this.words.push(`First taste of ${FOODS[what as FoodId].name}: +${XP_NEW[did]} XP`);
    }
    this.firsts = life.firsts.length;
    if (this.wasDead && !dead) this.words.length = 0;
    this.wasDead = dead;
    this.died ||= dead;
  }

  private lowness(lack: Lack): number {
    const has = this.link.life[lack];
    return has <= 0 ? 2 : has <= ENOUGH ? 1 : 0;
  }

  /** The stage she has just come to, once, when she is seen to be that big, or null. What that brings is in `grown.ts`. */
  newStage(): StageId | null {
    return this.stages.length > 0 && this.body.growth >= startOf(this.stages[0]) ? this.stages.shift() ?? null : null;
  }

  /** What she should hear of, once and one after another, or ''. */
  news(): string {
    return this.words.shift() ?? '';
  }

  /** Why the button that says Fly does nothing for her, or '' when it does. */
  get noWings(): string {
    const { fliesFrom } = ANT_KINDS[this.body.kind];
    if (fliesFrom === null || canFly(this.body)) return '';
    return `Too young to fly. Your wings carry you once you’re ${STAGES.find((s) => s.from === startOf(fliesFrom))?.name ?? 'grown'}`;
  }

  dispose(): void {
    for (const off of this.offs) off();
  }
}
