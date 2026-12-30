/**
 * EVERY KIND OF ANIMAL THE ISLAND IS TO HAVE. Joshua's and ChatGPT's workbook says who they are and where they live (`data/wildlife.json`, written by `scripts/wildlife.py`), and a small file beside it says what is ours
 * (`data/wildlife-ours.json`). Twelve are in the game, and one of those, the grass spider, the workbook hasn't got: she is written down beside it as it would write her (`more`). The others are switched off: nobody makes one, and on the day somebody can, a line in that file is all that changes here.
 *
 *   THEIRS   how many live on a hectare of each kind of land, which regions have more or fewer of them, what ground they like, how dangerous one is, how many are met together, how long one is, what they live on and when they are about
 *   OURS     whether it is switched on, which of the game's animals it is (`data/creatures.json`) and which of the world's settings says how many of it there are. And what we change of theirs: how many `times` as many there are, and a
 *            length we have corrected and the workbook hasn't yet
 *
 * THE NUMBERS ARE THE WORKBOOK'S OWN: Joshua wants to see them before anything is made more or fewer (2026-12-28). Only aphids, earthworms and flies keep the `times` the game has had since v3.0.41, and that no more of each than so many are
 * awake at once, because quests go by them.
 *
 * HOW DANGEROUS ONE IS says what it is capable of, and nothing about whether it does: 0 harmless, 1 defends itself, 2 hunts small insects, 3 hunts grown ants. How likely it is to begin, how it hunts and how it looks after itself is
 * another matter, with a file of its own by the same ids.
 *
 * THE OTHER NUMBERS OF OURS, and who goes by them:
 *
 *   awake     no more animals than so many are awake round somebody at once, the nearest ones (`budget.ts`)
 *   frame     of those that fight back so many at the most go on in `full` in every frame and so many are `drawn`, those that come out biggest on the screen (`budget.ts`, `hunters/Hunters.ts`)
 *   borders   m to either side of the border between two regions in which the one goes over into the other (`shares.ts`)
 *   cast      no more kinds than so many are about in one patch of so many m, whose edges fray by so many m. 0: whoever lives there by the workbook is there, and nobody has to be left out (`cast.ts`)
 *   danger    from which tier on one `hunts`, and so many times as many of those live in an easy, a middling and a hard region: that is how a region is. A world can have more or fewer of them by themselves (`density.ts`)
 *   mound     nobody lives nearer to the middle of a nest than so many m, for its shape and its mouth. That is all a nest keeps off: they live and hunt right up to it (Joshua, 2026-12-28; `homes.ts`)
 *
 * Pure. The server runs this file.
 */
import type { HabitatKind } from '../../engine/world/habitat';
import ours from '../data/wildlife-ours.json';
import workbook from '../data/wildlife.json';
import type { WorldSettings } from '../settings';
import type { CreatureKey } from '../wild/species';

export type Tier = 0 | 1 | 2 | 3;
/** The least, the usual, the most. */
export type Span = readonly [least: number, usual: number, most: number];
export type Food = 'anything' | 'plants' | 'flowers' | 'fruit' | 'sap' | 'honeydew' | 'wood' | 'rot' | 'blood' | 'aphids' | 'insects' | 'fliers';
/** By day, by night, from dusk into the night, at any time; or whenever it is damp, and otherwise by night. */
export type About = 'day' | 'night' | 'dusk' | 'any' | 'moist';

/** What the workbook says of one. */
export interface Written {
  /** Never changes: `spider.jumping`. */
  readonly id: string;
  readonly name: string;
  /** `spider` */
  readonly group: string;
  readonly perHectare: Readonly<Record<HabitatKind, number>>;
  /** Which grounds it likes, and which will do, by the names of their pictures (`ground/materials.ts`). */
  readonly grounds: { readonly likes: readonly string[]; readonly takes: readonly string[] };
  /** So many times as many live in these regions. In all others: 1. */
  readonly regions: Readonly<Partial<Record<string, number>>>;
  readonly danger: Tier;
  /** How many are met in one spot. They are a part of those there are, and never more of them. */
  readonly together: Span;
  /** How long a grown one is, mm. Of an ant that is all of its castes at once, from the smallest worker to a winged queen: nobody may draw one length out of it. */
  readonly lengthMm: Span;
  readonly eats: readonly Food[];
  readonly about: About;
  /** What it is like, in the workbook's words. */
  readonly temper: string;
}

/** What we say of one. */
export interface Own {
  readonly on?: boolean;
  readonly game?: string;
  readonly setting?: string;
  readonly times?: number;
  readonly most?: number;
  readonly steepest?: number;
  readonly lengthMm?: readonly number[];
}

export interface Kind extends Written {
  /** Only another name for an animal the game has: no kind of its own, and never there beside one that is the same. */
  readonly isAlias: boolean;
  /** The game has it, and it is switched on. */
  readonly on: boolean;
  readonly game: CreatureKey | null;
  readonly setting: keyof WorldSettings | null;
  readonly times: number;
  /** No more of it than this are awake round somebody at once. Infinity: as many as there is room for. */
  readonly most: number;
  /** It hunts: small insects at the least. */
  readonly hunts: boolean;
  /** Degrees: none lives where it is steeper. */
  readonly steepest: number;
}

export const { awake: AWAKE, frame: FRAME, borders: BORDERS, cast: CAST, danger: DANGER, mound: MOUND } = ours;
/** Which version of the workbook all this is from. */
export const WORKBOOK: string = workbook.workbook;

const OWN = ours.kinds as Readonly<Partial<Record<string, Own>>>;

/** What the workbook says of a kind, and what we do. */
export function joined(theirs: Written, { on = false, game, setting, times = 1, most = Infinity, steepest = 90, lengthMm }: Own = {}, isAlias = false): Kind {
  return Object.freeze({
    ...theirs, isAlias, on, game: (game ?? null) as CreatureKey | null, setting: (setting ?? null) as keyof WorldSettings | null, times, most, hunts: theirs.danger >= DANGER.hunts,
    steepest, lengthMm: (lengthMm ?? theirs.lengthMm) as Span,
  });
}

/** Kinds of our own, which the workbook hasn't got: each written as it would write it (`more` in `data/wildlife-ours.json`). */
export const MORE = ours.more.all as unknown as readonly Written[];

/** All of them, in the workbook's order, after them the other names there are for some, and last those that are ours alone: so whoever was there before one of those came has the place it had. */
export const KINDS: readonly Kind[] = Object.freeze([
  ...(workbook.kinds as unknown as readonly Written[]).map((k) => joined(k, OWN[k.id])), ...(workbook.also as unknown as readonly Written[]).map((k) => joined(k, OWN[k.id], true)), ...MORE.map((k) => joined(k, OWN[k.id])),
]);
/** Those that are switched on. */
export const LIVE: readonly Kind[] = Object.freeze(KINDS.filter((k) => k.on));

const BY_ID = new Map(KINDS.map((k) => [k.id, k])), BY_GAME = new Map(KINDS.filter((k) => k.game !== null).map((k) => [k.game, k]));
export const kindOf = (id: string): Kind | null => BY_ID.get(id) ?? null;

/** Which kind this animal of the game's is. */
export function kindFor(game: CreatureKey): Kind {
  const kind = BY_GAME.get(game);
  if (kind === undefined) throw new Error(`data/wildlife-ours.json doesn't say what a ${game} is`);
  return kind;
}

/** What of the world's settings says how many there are: all of them together, those that hunt, and each kind besides. */
export type HowMany = Pick<WorldSettings, 'wildMany' | 'wildPredators' | 'wildAphids' | 'wildWorms' | 'wildFlies' | 'wildSpiders' | 'wildBeetles' | 'wildWolves' | 'wildCanes' | 'wildMimics' | 'wildWidows' | 'wildOrbs' | 'wildCellars' | 'wildGrass'>;

/** How many times as many of a kind as usual this world has. 0: none at all. */
export const manyOf = ({ setting, hunts }: Pick<Kind, 'setting' | 'hunts'>, settings: HowMany): number =>
  settings.wildMany * (hunts ? settings.wildPredators : 1) * (setting === null ? 1 : (settings as WorldSettings)[setting]);

/** So many of it are awake round somebody in this world at the most. However few there are to be, the nearest one stirs. */
export const mostOf = (kind: Pick<Kind, 'setting' | 'hunts' | 'most'>, settings: HowMany): number => {
  const many = manyOf(kind, settings);
  return many > 0 ? Math.max(1, Math.round(kind.most * many)) : 0;
};

const FLIES: ReadonlySet<string> = new Set(ours.flies), LEGLESS: ReadonlySet<string> = new Set(ours.legless);
const PREY: ReadonlySet<Food> = new Set<Food>(['aphids', 'insects', 'fliers']);

/** Does it need other animals to live on? One that eats anything finds something without them. */
export const needsPrey = ({ eats }: Pick<Kind, 'eats'>): boolean => eats.some((f) => PREY.has(f)) && !eats.includes('anything');

/** Could the one live on the other, by what it eats? Nobody lives on somebody who is usually longer. */
export function couldEat(hunter: Kind, other: Kind): boolean {
  if (hunter === other || other.lengthMm[1] > hunter.lengthMm[1]) return false;
  const { eats } = hunter, { group } = other;
  return (eats.includes('aphids') && group === 'aphid') || (eats.includes('fliers') && FLIES.has(group)) || (eats.includes('insects') && !LEGLESS.has(group));
}
