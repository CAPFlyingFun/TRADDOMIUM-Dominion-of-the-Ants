/**
 * MY OWN LIFE, ON MY PHONE. The host has the record; this makes it felt: she grows from one word of the host's to the next
 * without a step in it, lies still when she is dead, and hears in a few words when something changes for her.
 *
 * It decides nothing. While the menu is open, a test runs or the game has been put away the host is told that she rests,
 * and nothing of hers runs out.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { AntBody } from '../ants/body';
import { ANT_KINDS, canFly } from '../ants/kinds';
import type { WorldLink } from '../net/link';
import { FOODS, type FoodId } from '../forage/foods';
import { STAGES, startOf } from './growth';
import { ENOUGH, isDead, XP_NEW } from './needs';

/** How she catches up with what the host says of her size: most of the way in this many seconds, never quicker than this a second, and no slower, or the last bit would take for ever. */
const EASE = 0.9, MOST = 0.5, LEAST = 0.005;
/** A difference this small is only rounding, and is taken as it is. Smaller than she is she only gets when somebody tries things out. */
const ROUNDING = 5e-5, BACK = 2e-3;
/** The frames the ground at home has to have been there for before she is put on it: one to be drawn finely, one for the nest to follow. */
const SETTLED = 3;

export type Lack = 'food' | 'water';

/** The words when a bar gets low, and when it is empty. */
const WORDS: Readonly<Record<Lack, readonly [string, string]>> = {
  food: ['You’re getting hungry', 'You’re starving. Find something to eat'],
  water: ['You’re getting thirsty', 'You need water now. Find something to drink'],
};

export class MyLife {
  /** Where she is to wake, once the ground is there. */
  private bed: WorldPoint | null = null;
  private there = 0;
  private words: string[] = [];
  /** What each bar has been spoken of: 0 plenty, 1 low, 2 empty. */
  private readonly said: Record<Lack, number> = { food: 0, water: 0 };
  /** What she had run out of when she was last alive. */
  private readonly lacked = { food: false, water: false };
  private wasDead = false;
  /** She has died and hasn't woken yet. Lying still on her way to a new life (DEV) is nothing to be told about. */
  private died = false;
  /** How many of her first times she has heard of. */
  private firsts = 0;
  private readonly offs: (() => void)[] = [];
  private readonly away = (): void => {
    if (document.visibilityState === 'hidden') this.link.rest(true);
  };

  constructor(private readonly link: WorldLink, private readonly body: AntBody) {
    body.growth = link.life.growth;
    this.wasDead = this.died = isDead(link.life);
    this.firsts = link.life.firsts.length;
    // What was low already when she came in is no news.
    for (const lack of ['food', 'water'] as const) this.said[lack] = this.lowness(lack);
    const { happenings } = link;
    this.offs.push(
      link.onWake((at) => {
        this.bed = at;
        this.there = 0;
        // With a new life she is small at once: she isn't where anybody saw her last.
        body.growth = link.life.growth;
      }),
      happenings.on('grew', ({ who, stage }) => {
        if (who !== link.me) return;
        const { name } = STAGES.find((s) => s.id === stage) ?? STAGES[0], { fliesFrom } = ANT_KINDS[body.kind];
        this.words.push(stage === fliesFrom ? `${name} now: your wings are strong enough to fly` : `You’ve grown: ${name} now`);
      }),
      happenings.on('hatched', ({ who }) => {
        if (who === link.me && this.bed !== null) this.words.push('A new life begins. You’re a hatchling');
      }),
      happenings.on('levelled', ({ who, level }) => {
        if (who === link.me) this.words.push(`Level ${level}`);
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
    const { food, water } = this.lacked;
    return food && water ? 'You ran out of food and water' : food ? 'You ran out of food' : water ? 'You ran out of water' : 'You died';
  }

  /** Where she wakes, when all of the ground there has come, once. `ready`: is it there? */
  wakes(ready: (at: WorldPoint) => boolean): WorldPoint | null {
    const { bed } = this;
    if (bed === null || isDead(this.link.life)) return null;
    this.there = ready(bed) ? this.there + 1 : 0;
    if (this.there < SETTLED) return null;
    this.bed = null;
    this.died = false;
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
