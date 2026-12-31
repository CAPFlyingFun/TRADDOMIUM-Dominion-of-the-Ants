/**
 * WHAT THE SCREEN IS TOLD ABOUT QUESTS. Whoever draws them knows nothing of how they are kept, and whoever keeps them
 * nothing of how they are drawn: `journal.ts` makes these out of a profile, and `controls/` shows them.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { RoomName } from '../nest/plan';
import type { Meets } from './quests';

export type Layer = 'personal' | 'local' | 'regional' | 'colony' | 'story';

/** Not just any of them will do (`rounds.ts`, `Where`): so far from her nest, so far from where some have counted already, and none that has. */
export interface Only {
  readonly home: WorldPoint;
  readonly from: number;
  readonly to: number;
  readonly apart: number;
  /** In this region, by its id. Left out: in any. */
  readonly region?: string;
  readonly been: readonly Pick<WorldPoint, 'wx' | 'wz'>[];
  /** By name. */
  readonly not: readonly string[];
  /** Where to go first, while there is none to be seen. */
  readonly first: { readonly what: string; readonly at: WorldPoint } | null;
}

/** What has to be found for a quest. Where the nearest one is `guide/` says. */
export type Seeks =
  /** Something to drink or to eat: any of these (`forage/foods.ts`). */
  | { readonly sort: 'water' | 'food'; readonly of: readonly string[]; /** Only while there is nothing in her second stomach. */ readonly unlessSaved?: true; /** Only what this nest has in its own store: its pool, or its food. */ readonly nest?: string; readonly only?: Only; /** What is cut off it goes into the store of this nest. */ readonly bring?: string }
  /** Seeds, and then the store of this nest. `there`: those that lie near it, for it is a good way off. */
  | { readonly sort: 'seed'; readonly nest: string; readonly there?: true; readonly bagged?: true }
  /** The top of something, by its own name, cm above the sea. `foot`: where one begins to climb, for what stands in a nest: that is written down with it. */
  | { readonly sort: 'climb'; readonly name: string; readonly at: WorldPoint; readonly height: number; readonly what: string; readonly nest?: string; readonly foot?: { readonly at: WorldPoint; readonly height: number } }
  /** A place in the nest of that name, `round` cm wide. `take`: something small right there, and not a room. */
  | { readonly sort: 'place'; readonly nest: string; readonly what: string; readonly at: WorldPoint; readonly height: number; readonly round: number; readonly take?: boolean }
  /** Nothing in particular: whatever there is where she hasn't been. `only`: what counts as that, and then she is shown some of it. */
  | { readonly sort: 'explore'; readonly only?: Only }
  /** A wild animal that is about. */
  | { readonly sort: 'prey'; /** One she could put to sleep and win over, or that sleeps already and waits for its food. */ readonly tame?: true }
  /** The nest she lives in, or a room of it. In the tutorial anthill it is the nursery, where she is to sleep. */
  | { readonly sort: 'home'; readonly nest: string; readonly room?: RoomName };

/** What there is to say of one that comes again (`rounds.ts`). */
export interface Again {
  /** `Small`, `Exploring`. */
  readonly kind: string;
  /** What it pays, % of her next level. */
  readonly share: number;
  /** The host knows that she is at it: it stays hers when there are new ones. */
  readonly mine: boolean;
  /** It is from an earlier round, or of a region she isn't in. */
  readonly late: boolean;
  /** The nest or the region it is for. */
  readonly place: string;
}

export interface QuestRow {
  readonly id: string;
  readonly title: string;
  /** Why an ant would do that, in a sentence. The Queen says it. */
  readonly why: string;
  /** What to do, in a few words: `Bring food to the store`. */
  readonly task: string;
  readonly layer: Layer;
  readonly done: number;
  readonly of: number;
  readonly finished: boolean;
  /** One of the lessons of the tutorial anthill, and she is in there. */
  readonly intro: boolean;
  /** Of those it is the one she is at: the others wait. */
  readonly now?: true;
  /** One of the first quests there are for her, in her own nest or outside, and she hasn't done it yet: it is shown when she comes near what it is about. */
  readonly early?: true;
  /** A lesson for the first time she meets this out in the world (`Meets` in `quests.ts`): it stands on her screen only while she is with it. */
  readonly first?: Meets;
  /** Of the small things it asks for, those she has done. Left out: it asks for none. */
  readonly had?: readonly string[];
  /** What to do for each of them, in their order, and whether she has. Left out: the task says it all. */
  readonly steps?: readonly { readonly words: string; readonly done: boolean }[];
  /** What it pays her now, or has paid. */
  readonly xp: number;
  /** What there is to look for, or null: she is through with it. */
  readonly seeks: Seeks | null;
  /** Left out: it is asked only once. */
  readonly again?: Again;
}

/** Where quests come again: for her nest, and for the region she is in. */
export interface BoardRow {
  readonly layer: 'local' | 'regional';
  /** `Local`, and whose it is: `Keālia Strand · First nest`. */
  readonly title: string;
  readonly place: string;
  /** How old the world is when there are new ones, ms. */
  readonly turnsAt: number;
  /** She has been paid for as many as there is pay for until then. */
  readonly full: boolean;
}

export interface MilestoneRow {
  readonly id: string;
  readonly title: string;
  /** What it belongs to: `Travel`. */
  readonly group: string;
  /** How far she is, and what comes next, in words: `1.2 m`, `10 m`. Next is '' once she has them all. */
  readonly now: string;
  readonly next: string;
  /** The way from the last one to the next, 0..1. */
  readonly share: number;
  /** How many of them she has, and how many there are. */
  readonly reached: number;
  readonly of: number;
}

export interface Journal {
  /** Open ones first, in the order they come: those that are asked once, then those that come again (`goingOf`). */
  readonly quests: readonly QuestRow[];
  readonly milestones: readonly MilestoneRow[];
  /** Where those that come again are from. Left out: there are none where she is. Empty: she has something to learn first. */
  readonly boards?: readonly BoardRow[];
}
