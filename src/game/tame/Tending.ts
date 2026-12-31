/**
 * SEEING TO AN ANIMAL, on her own phone: which of them is before her, what she could do for it just now, the meal itself, and how that went. The big button shows it and is what she says it with (`controls/interact.ts`), the host
 * has the last word on what it comes to (`Tamer.ts`).
 *
 *   BEFORE HER   whoever she could win over and has in reach of her mouth or her feelers: the one the crosshair is on, or else the nearest. It has to be calm, and not have been bitten by her or hers in the last two minutes. An aphid
 *                on the other side of a leaf or a stem isn't before her, however near that is. While she is in the middle of a fight there is nobody
 *   HAS SHE GOT  something it likes: a drop out of her crop, what is in her jaws or something out of her inventory, whichever is worth most to it. With nothing of the kind there is no button for it, and the line under the crosshair says what it likes. Only with one that
 *                trusts her already the button stays, dimmed: her bite never comes to be where she has just fed it
 *   THE MEAL     one press. She stops, and then it takes a few seconds (`MEAL.takes`), in which she has to keep still. The last bit to its mouth she goes by herself (`scene/Feeding.ts`): nobody could stop a thumb so exactly
 *   HOW IT WENT  startled by her or by hers, or struck by somebody else: that was a mistake, and the host hears of it. Whom somebody else frightens just goes, and that is nobody's fault. Whoever walks off
 *                from one that isn't startled by it, an aphid, has done nothing for it. What she or hers have bitten the host knows by itself
 *   AFTER IT     it wants to be left in peace, and the ring round the button fills until it wants more. An aphid that is hers gives honeydew for being stroked, and its ring fills until it has some again
 *
 * Pure.
 */
import { inCrop } from '../life/crop';
import type { Ask } from '../life/happenings';
import type { Life } from '../life/life';
import { insectParts, sortOf } from '../life/names';
import type { WorldSettings } from '../settings';
import type { Vec3 } from '../vec';
import { GIFTS } from '../wildlife/habits';
import { CREATURES, isCreature, type CreatureKey } from '../wild/species';
import type { Wilds } from '../wild/Wilds';
import { DROP, STROKE, type Gift } from './contract';
import type { Eaters } from './eaters';
import type { Hers } from './Hers';
import { fillsOf } from './own';
import { canBeWon, likedBy, MEAL, needOf, OWN, tamingOf, trustBy, waitsFor, wordsOf, worthOf } from './trust';

/** What she could do for the one before her, for the button: `dim`, nothing would come of it just now. `along`: how far the meal has come, or the time it wants to be left in peace, 0..1. */
export interface Tend {
  readonly who: string;
  readonly verb: 'feed' | 'stroke';
  readonly dim: boolean;
  readonly along: number;
}

/** Somebody alive near her: where its middle is, and how far round that it goes, cm. */
export interface Beside {
  readonly name: string;
  readonly at: Vec3;
  readonly round: number;
}

/** Food for somebody that is in her jaws, and hers alone: a piece of meat, the animal it is from and points of food in it, or something that rots on the ground. Whether it is that only her phone can tell: a pebble goes by the same sort of name. */
export interface InJaws {
  readonly name: string;
  readonly of?: string;
  readonly holds: number;
}

export interface TendingFrame {
  readonly dt: number;
  readonly worldMs: number;
  readonly settings: WorldSettings;
  /** Where her mouth is, x = wx, y = height, z = wz, and how fast she goes, cm/s. */
  readonly mouth: Vec3;
  readonly speed: number;
  readonly life: Life;
  readonly jaws: InJaws | null;
  /** The same sort of thing in her inventory. Left out: nothing. */
  readonly packed?: readonly InJaws[];
  /** Asked for a few times a second. */
  readonly near: () => Iterable<Beside>;
  /** Is there nothing solid between her and that place? Asked of the nearest aphids only. Left out: there never is. */
  readonly clear?: (at: Vec3) => boolean;
  /** Whom the crosshair is on, by name, and whom her jaws would go for. */
  readonly on: string | null;
  readonly foe: string | null;
  /** She is in the middle of a fight, or somebody is after her. */
  readonly fights: boolean;
  /** She can't do anything of the kind just now, whoever is there. */
  readonly idle: boolean;
  /** The button was pressed. */
  readonly gives: boolean;
}

export interface TendingOptions {
  readonly eaters: Eaters;
  readonly wild: Pick<Wilds, 'who' | 'generationOf' | 'leftOf'>;
  /** It is tamed, and waits for somebody to claim it. Left out: none ever is. */
  readonly isUnclaimed?: (name: string) => boolean;
  readonly hers: Hers;
  readonly ask: (ask: Ask) => void;
}

/** One of them, and as much of it as counts here. */
interface One {
  readonly name: string;
  readonly generation: number;
  readonly species: CreatureKey;
  readonly level: number;
  readonly isHers: boolean;
}
interface GiftOf {
  readonly gives: Gift;
  readonly of?: string;
  readonly holds: number;
}
interface Meal {
  readonly one: One;
  readonly gives: Gift;
  /** What of its hunger that takes away. */
  readonly fills: number;
  /** s of it so far. Below 0 she is still coming to a stop, and so long she has stood still by now. */
  went: number;
  still: number;
  /** Of its health, 0..1, as it began, and when she or hers bit it last. */
  readonly left: number;
  readonly bitten: number;
}

/** s from one look round to the next. Whoever was before her stays so until it is so many times as far off as it may be, in the middle of a meal so many times, and the one the crosshair is on counts as so much nearer, cm. */
const LOOKS = 0.12, LEAVES = 1.25, OFF = 2, AIMED = 5, KEPT = 0.3;
/** Of so many, the nearest first, it is felt for whether something is in the way. */
const FEELS = 3;
/** s she has at the most to come to a stop, what is as good as still, as a share of what startles it, and s she has stood so before it is offered anything: whoever walks the animal sees her slow down a little later than she does. */
const STOPS = 1, STILL = 0.8, RESTS = 0.2;
/** s until the host must have said what came of it. */
const ANSWERS = 1.5;
/** One of hers has had enough when it isn't hungrier than this. */
const FULL = 0.95;

const percent = (share: number): string => `${Math.min(99, Math.floor(share * 100 + 1e-9))}%`;

export class Tending {
  /** For the button. Null: there is nobody she could do anything for. */
  now: Tend | null = null;
  /** Whom she sees to just now, and what with. Null: nobody. */
  private meal: Meal | null = null;
  private one: One | null = null;
  private wait = 0;
  /** The last meal the host was told of, how long ago, s, and how often there had been news of any until then: until it has answered there is no other. */
  private told: { readonly one: One; readonly well: boolean; ago: number; readonly changes: number } | null = null;
  /** What she has been told once. */
  private readonly said = new Set<string>();

  constructor(private readonly options: TendingOptions) {}

  /** Whom she is before, in reach of her mouth or her feelers, that isn't hers yet, by name, or null. */
  get beside(): string | null {
    return this.one !== null && !this.one.isHers ? this.one.name : null;
  }

  /** Has she met an animal she could win over, and hasn't yet: the one the crosshair is on, or one no farther than this from her mouth, cm, and not on the other side of a leaf? For the lesson about them (`quest/quests.ts`, `Meets`). */
  isNear({ near, clear, mouth, settings, on }: Pick<TendingFrame, 'near' | 'clear' | 'mouth' | 'settings' | 'on'>, within: number): boolean {
    if (on !== null && this.known(on, settings)?.isHers === false) return true;
    for (const beside of near()) if (gapTo(beside, mouth) <= within && this.known(beside.name, settings)?.isHers === false && clear?.(beside.at) !== false) return true;
    return false;
  }

  /** She keeps still for it. */
  get isOn(): boolean {
    return this.meal !== null;
  }

  /** Where her head goes while she does it, and whether that is with her feelers. Null: she doesn't, or she is still coming to a stop. */
  get reaches(): { readonly at: Vec3; readonly strokes: boolean } | null {
    const { meal } = this, mood = meal === null || meal.went < 0 ? null : this.options.eaters.moodOf(meal.one.name);
    return meal === null || mood === null ? null : { at: mood.at, strokes: meal.gives === STROKE };
  }

  /** What she has with her that somebody could like, in the words of the prey tables: that is what one that fights back lets her come near for. */
  brings(life: Life, jaws: InJaws | null, packed: readonly InJaws[] = NOTHING): readonly string[] {
    return [...(hasDrop(life) ? wordsOf(DROP) : []), ...(jaws === null ? [] : wordsOf(jaws.name, jaws.of)), ...packed.flatMap((it) => wordsOf(it.name, it.of))];
  }

  /** What there is to add to its name, for the line under the crosshair, or ''. `isNear`: she could be about to give it something. */
  says(name: string, { life, jaws, packed, worldMs, settings }: Pick<TendingFrame, 'life' | 'jaws' | 'packed' | 'worldMs' | 'settings'>, isNear: boolean): string {
    const one = this.known(name, settings);
    if (one === null || one.isHers) return '';
    const likes = likedBy(one.species);
    return isNear && likes !== '' && this.gift(one, life, jaws, packed) === null ? `likes ${likes}` : this.trusts(name, worldMs, settings);
  }

  /** `trusts you 38%`, or ''. */
  private trusts(name: string, worldMs: number, settings: WorldSettings): string {
    const one = this.known(name, settings), trust = one === null ? null : this.options.hers.trust.of(name, one.generation, worldMs), much = trust === null ? 0 : trustBy(trust, worldMs);
    return one === null || much <= 0 ? '' : `trusts you ${percent(much / needOf(one.species, one.level))}`;
  }

  /** Once a frame, when everybody is where they are drawn. Returns what there is to say, or ''. */
  update(f: TendingFrame): string {
    this.wait -= f.dt;
    const news = this.hears(f);
    if (news !== '') return news;
    if (this.meal !== null) return this.goesOn(this.meal, f);
    if (f.idle || f.fights) {
      this.one = this.now = null;
      return '';
    }
    if (this.wait <= 0) {
      this.wait = LOOKS;
      this.one = this.before(f);
    }
    const { one } = this, chance = one === null ? null : this.chance(one, f);
    this.now = chance === null || one === null ? null : { who: one.name, verb: isStroked(one) ? 'stroke' : 'feed', dim: chance.not !== '', along: chance.along };
    if (!f.gives || one === null || chance === null) return '';
    if (chance.not !== '' || chance.gives === null) return chance.not;
    const { wild, hers } = this.options;
    this.meal = {
      one, gives: chance.gives, fills: chance.fills, went: -STOPS, still: 0, left: one.isHers ? 1 : wild.leftOf(one.name, f.worldMs), bitten: hers.trust.of(one.name, one.generation, f.worldMs)?.bitten ?? -Infinity,
    };
    return this.goesOn(this.meal, f);
  }

  /** What the host has made of the last meal, once it has said so. When it is hers by then there is a card for that. */
  private hears({ dt, worldMs, settings }: TendingFrame): string {
    const { told } = this;
    if (told === null || ((told.ago += dt) <= ANSWERS && this.options.hers.changes === told.changes)) return '';
    this.told = null;
    const { one: { name, species, isHers }, well } = told, trusts = isHers || !well ? '' : this.trusts(name, worldMs, settings);
    return trusts === '' ? '' : `${CREATURES[species].name} ${trusts}`;
  }

  /** The player wants her to go on, and she does. As long as it hasn't begun to eat that is nothing it could be startled at. */
  goes(): void {
    if (this.meal !== null && this.meal.went < 0) this.meal = null;
  }

  // ---- Who is before her -------------------------------------------------------------------------------

  private known(name: string, settings: WorldSettings): One | null {
    if (sortOf(name) === 'own') {
      const { hers } = this.options, it = hers.known(name);
      // One of somebody else's only if she may.
      return it === null || !hers.may(name, it.species === 'aphid' ? 'withdraw' : 'feed') || !isCreature(it.species) || it.until !== undefined ? null : { name, generation: 0, species: it.species, level: it.life.level, isHers: true };
    }
    const species = insectParts(name)?.species ?? '';
    if (!canBeWon(species) || this.options.isUnclaimed?.(name) === true) return null;
    const { wild } = this.options, it = wild.who(name, settings);
    return it === null ? null : { name, generation: it.generation, species, level: it.level, isHers: false };
  }

  private before({ near, clear, mouth, on, foe, settings }: TendingFrame): One | null {
    const was = this.one?.name, all: { readonly name: string; readonly score: number }[] = [];
    for (const beside of near()) {
      const { name } = beside, gap = gapTo(beside, mouth);
      if (gap <= MEAL.reach * (name === was ? LEAVES : 1)) all.push({ name, score: gap - (name === on ? AIMED : 0) - (name === was ? KEPT : 0) });
    }
    let best: One | null = null, felt = 0;
    for (const { name } of all.sort((a, b) => a.score - b.score)) {
      const one = this.known(name, settings);
      if (one === null) continue;
      // Aphids sit on all sides of a stem and under leaves. Everybody else sits on top, now and then with the head in a dead leaf, and that is in nobody's way.
      const at = clear === undefined || !isStroked(one) ? undefined : this.options.eaters.moodOf(name)?.at;
      if (at === undefined || clear?.(at) !== false) {
        best = one;
        break;
      }
      if ((felt += 1) >= FEELS) break;
    }
    // Somebody else is right before her jaws, and she doesn't look at this one: her attack is for that one.
    return best !== null && foe !== null && foe !== best.name && on !== best.name ? null : best;
  }

  // ---- What she could do for it --------------------------------------------------------------------------

  /** Whichever of what she has is worth most to it, or null. */
  private gift(one: One, life: Life, jaws: InJaws | null, packed: readonly InJaws[] = NOTHING): GiftOf | null {
    if (isStroked(one)) return { gives: STROKE, holds: 0 };
    let best: GiftOf | null = null, most = 0;
    for (const gift of [...(hasDrop(life) ? [{ gives: DROP, of: undefined, holds: MEAL.drop }] : []), ...[...(jaws === null ? [] : [jaws]), ...packed].map(({ name, of, holds }) => ({ gives: name, of, holds }))]) {
      const worth = (one.isHers ? fillsOf : worthOf)(one.species as CreatureKey, gift.gives, gift.of, gift.holds);
      if (worth > most) [best, most] = [gift, worth];
    }
    return best;
  }

  /** Null: there is no button for that. `not`: why nothing would come of it, in words, or ''. */
  private chance(one: One, { life, jaws, packed, worldMs }: TendingFrame): { readonly gives: Gift | null; readonly fills: number; readonly along: number; readonly not: string } | null {
    const { eaters, hers } = this.options, { name, species, generation, isHers } = one, mood = eaters.moodOf(name), gift = this.gift(one, life, jaws, packed);
    if (mood === null || !mood.calm || mood.fright < MEAL.settles) return null;
    const fills = gift === null || gift.gives === STROKE ? 0 : fillsOf(species, gift.gives, gift.of, gift.holds), gives = gift?.gives ?? null, busy = this.told?.one.name === name;
    if (isHers) {
      const it = hers.known(name);
      if (it === null || gives === null) return null;
      if (gives !== STROKE) return it.life.food >= FULL ? null : { gives, fills, along: 0, not: busy ? WAITS : '' };
      const left = (it.gave ?? -Infinity) + OWN.honeydew * 60_000 - worldMs;
      return { gives, fills, along: left > 0 ? 1 - left / (OWN.honeydew * 60_000) : 0, not: left > 0 ? `${it.name} has more honeydew in ${spell(left / 1000)}` : busy ? WAITS : '' };
    }
    const trust = hers.trust.of(name, generation, worldMs), { left, of } = trust === null ? { left: 0, of: 1 } : waitsFor(species, trust, worldMs);
    if (trust?.bitten !== undefined && of === MEAL.peace && left > 0) return null;
    if (gives === null && (trust === null || trustBy(trust, worldMs) <= 0)) return null;
    if (left > 0) return { gives, fills, along: 1 - left / of, not: `It wants to be left in peace for ${spell(left)}` };
    return { gives, fills, along: 0, not: gives === null ? `It likes ${likedBy(species)}, and you have nothing like that with you` : busy ? WAITS : '' };
  }

  // ---- A meal ------------------------------------------------------------------------------------------

  private goesOn(meal: Meal, f: TendingFrame): string {
    const { dt, speed, worldMs, idle, jaws, packed = NOTHING, life } = f, { eaters, wild, hers } = this.options, { one, gives } = meal, { name, generation, isHers } = one, mood = eaters.moodOf(name);
    this.now = { who: name, verb: gives === STROKE ? 'stroke' : 'feed', dim: false, along: Math.max(0, meal.went) / MEAL.takes };
    // It is gone, or she has something else to see to, or nothing to give it any more.
    if (mood === null || idle || (gives === DROP && !hasDrop(life)) || (gives !== DROP && gives !== STROKE && jaws?.name !== gives && !packed.some(({ name: has }) => has === gives))) return this.ends(meal);
    if (meal.went < 0) {
      if (!mood.calm || mood.fright < MEAL.settles) return this.ends(meal);
      meal.still = speed < GIFTS.still * STILL ? meal.still + dt : 0;
      if (meal.still < RESTS) return (meal.went += dt) < 0 ? '' : this.ends(meal);
      if (!eaters.offers(name, MEAL.takes)) return this.ends(meal);
      meal.went = 0;
      return this.once('still', gives === STROKE ? '' : 'Keep still while it eats');
    }
    meal.went += dt;
    if (!isHers) {
      // She or hers have bitten it. That was the mistake, and the host has counted it.
      if ((hers.trust.of(name, generation, worldMs)?.bitten ?? -Infinity) > meal.bitten) return this.ends(meal);
      if (mood.fright < meal.went) return this.ends(meal, false, 'You startled it. Keep still, and let nobody run about near it');
      if (wild.leftOf(name, worldMs) < meal.left - 1e-6) return this.ends(meal, false, 'Somebody bit it while it ate');
    }
    if (!mood.calm) return this.ends(meal, null, isHers ? '' : 'Something frightened it');
    if (this.wait <= 0) {
      this.wait = LOOKS;
      if (this.isOff(name, f)) return this.ends(meal, null, 'You went away too soon');
    }
    return meal.went < MEAL.takes ? '' : this.ends(meal, true);
  }

  /** She has walked off from it. Whoever isn't to be seen just now can't say so. */
  private isOff(name: string, { near, mouth }: TendingFrame): boolean {
    for (const one of near()) if (one.name === name) return gapTo(one, mouth) > MEAL.reach * OFF;
    return false;
  }

  /** `well`: how it went, for the host. Null: it came to nothing, and nobody has to know. */
  private ends({ one, gives, fills }: Meal, well: boolean | null = null, words = ''): string {
    const { eaters, ask } = this.options, { name, generation } = one;
    this.meal = this.now = null;
    eaters.had(name, well === true ? fills : 0);
    if (well === null) return words;
    this.told = { one, well, ago: 0, changes: this.options.hers.changes };
    ask({ ask: 'feeds', who: name, generation, gives, well });
    return words;
  }

  private once(what: string, words: string): string {
    if (this.said.has(what)) return '';
    this.said.add(what);
    return words;
  }
}

const WAITS = 'One moment', NOTHING: readonly InJaws[] = Object.freeze([]);
/** cm from her mouth to its skin. */
const gapTo = ({ at, round }: Beside, mouth: Vec3): number => Math.hypot(at.x - mouth.x, at.y - mouth.y, at.z - mouth.z) - round;
const isStroked = ({ species }: Pick<One, 'species'>): boolean => tamingOf(species).way === 'strokes';
const hasDrop = (life: Life): boolean => inCrop(life, 'honeydew') >= MEAL.drop;
/** `40 s`, `3 min`. */
const spell = (seconds: number): string => (seconds < 90 ? `${Math.max(1, Math.ceil(seconds))} s` : `${Math.ceil(seconds / 60)} min`);
