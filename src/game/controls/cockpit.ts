/**
 * WHAT THE THUMBS, THE CAMERA AND THE SCREEN TELL EACH OTHER.
 *
 * `scene/World.ts` joins each of the three to the game. This joins them to one
 * another: the buttons need to know whether she can fly, the compass needs the
 * camera's bearing, and an open panel has to still the thumbs. One world is
 * played at a time, so there is one of these; `Controls` clears it when a world
 * opens.
 *
 * Pure.
 */
import { NO_TAMING, type TameSight } from '../knock/Pupils';
import { Abilities } from '../abilities/Abilities';
import { seesNothing, type Seen } from '../aim/contract';
import type { Repose } from '../ants/repose';
import { Looking } from '../inspect/Looking';
import type { Hands } from '../keys/contract';
import type { Ail } from '../life/ails';
import type { How } from '../control/ride';
import type { Hold } from '../control/Saddle';
import { PAGE_IDS, type ItemUse, type PageId } from '../hotbar/contract';
import { Signals } from '../orders/Signals';
import type { Tend } from '../tame/Tending';

/** An animal, food and water, and what she could pick up or cut off. */
export interface Aims {
  readonly foe: boolean;
  readonly food: boolean;
  readonly things: boolean;
}
/** Until anybody has said otherwise. */
export const ALL_AIMS: Aims = Object.freeze({ foe: true, food: true, things: true });

/** What has hurt her, and what is about to. Which way something is, is told clockwise from straight ahead, radians. Written by the world (`scene/Perils.ts`). */
export interface PerilsNow {
  /** What blows have left with her for a while. */
  ails: readonly Ail[];
  /** The last one: how long ago, s, and what share of all her health it took; and the way to whoever it was. */
  hurt: { ago: number; readonly share: number } | null;
  from: number | null;
  /** One is about to strike her and isn't in the picture, or can't be seen there by night: which way, and how far its sign has come, 0..1. */
  coming: { readonly turn: number; readonly along: number } | null;
}

/** So many threads of a web hold her, so many windings of silk are round her, and how far the next of all that is through, 0..1. */
export interface WebNow {
  readonly threads: number;
  readonly wound: number;
  readonly along: number;
}

/** How it is with the animal the player moves: shares, 0..1, and how many points the whole of its health and its stamina are. */
export interface ItsVitals {
  readonly species: string;
  readonly level: number;
  readonly health: number;
  readonly most: number;
  readonly stamina: number;
  readonly breath: number;
  readonly food: number;
  readonly spent: boolean;
}

/** The player moves an animal (`control/`). Written by the world, but for the last three, which the buttons write and the world takes back. */
export interface Steers {
  readonly how: How;
  /** What it is called, of what species it is, and whether it leaps when it is asked to. */
  readonly name: string;
  readonly species?: string;
  readonly leaps: boolean;
  /** Something is before it that it could bite, or, of a fly, that it could eat. */
  near: boolean;
  /** It has wings and flies by them. Is it up, is it out of breath, and is it at something to eat or on its way there? Null: it goes on foot. */
  readonly wings: { readonly flying: boolean; readonly spent: boolean; readonly feeds: boolean } | null;
  /** How fast it is, and what each pace comes to for it, cm/s. */
  speed: number;
  paces: readonly number[];
  /** What the big bars show meanwhile. Her own ant's health is small beside them. */
  readonly vitals: ItsVitals;
  /** Somebody is right at its sides whom it could shake off. */
  beset: boolean;
  /** How it stands between its jaws and her own ant (`control/hold.ts`). Left out: one of these carries nobody. */
  takes?: Hold;
  /** Her own ant is on it and goes along (`control/Passenger.ts`). Left out: she isn't. */
  rides?: boolean;
  /** Its main button was pressed, the one that is Bite for an ant. That it shall shake itself. That it shall take her own ant up, or put her down. And that she wants to be on her own feet again. */
  bites: boolean;
  shakes: boolean;
  lifts?: boolean;
  leaves: boolean;
}

export interface Cockpit {
  steers: Steers | null;
  /** Written by the screen, from her body. */
  flies: boolean;
  /** She has wings, and is too young for them to carry her. */
  tooYoung: boolean;
  /** Which species of ant she is. */
  species: string;
  /** She is an adult: nothing of her grows any more. */
  grown: boolean;
  /** Up on her wings. Not while she hops or falls. */
  flying: boolean;
  spent: boolean;
  /** 0..1. */
  stamina: number;
  /** The pace her breath lets her go at, 1 a creep .. 5 a rush. */
  most: number;
  /** The pace she is really going at, 1 a creep .. 5 a rush. 0 while she stands or flies. */
  going: number;
  /** How fast she really is, cm/s, and what each pace comes to for her, in words. */
  speed: number;
  speeds: readonly string[];
  /** Written by the camera. Bearing in degrees: north is 0, east is 90. */
  firstPerson: boolean;
  bearing: number;
  /** Written by the screen: the menu panel is up, so nothing the thumbs do reaches her. */
  panelOpen: boolean;
  /** The panel has made way for arranging the controls. It still counts as open, and every control shows. */
  editing: boolean;
  /** And has something in all of them, also in those that have nothing to say or to do just now. */
  examples: boolean;
  /** Written by the stress test (`dev/`): she stands still and the camera with her, so that every run looks at the same thing. */
  testing: boolean;
  /** The same: what she has before her or in her jaws could go into her bag. And written by the thumbs: Collect was pressed, or the bag is to be opened. */
  collects: boolean;
  /** In the tutorial anthill there is no word of her inventory until its lesson comes. */
  hasBag: boolean;
  collect: boolean;
  wantsBag: boolean;
  /** Written by the carrying (`carry/Loads.ts`): what a tap on Carry would do now. */
  grab: 'none' | 'ready' | 'heavy' | 'full';
  /** It would first have to be cut off what lies there. And with something in her jaws: she stands where that belongs, in the food store. */
  cuts: boolean;
  stores: boolean;
  /** What that would be, and what she has in her jaws, in a word, or ''. */
  grabs: string;
  carries: string;
  /** Written by whoever looks for food (`forage/Forage.ts`): what a tap on Eat would do now, or null: there is nothing to be had, and no button. */
  eat: 'eat' | 'drink' | null;
  /** It would come to nothing: she is full, or it is empty. */
  eatDim: boolean;
  /** It would come out of her second stomach: there is nothing before her. */
  eatOwn: boolean;
  /** It would go into her second stomach: she has had enough herself. */
  eatStore: boolean;
  /** Written by the world: an animal she could go for is before her, or she is at it. */
  foe: boolean;
  /** Written by the controls: she hangs on to something by her jaws. */
  holds: boolean;
  /** Written by the world: how often in this game she has climbed onto an animal, and stayed there for a moment. */
  climbs: number;
  /** Written by the world: a spider's web holds her fast, so that she can turn and pull but not go. And how it is with her in one, or null: nothing holds her (`scene/InWeb.ts`). */
  caught: boolean;
  web: WebNow | null;
  /** Written by the world: what she could do for an animal before her that can be won over, or null (`tame/Tending.ts`). And by the button: she does it. */
  tends: Tend | null;
  gives: boolean;
  /** Written by the controls: which of what is before her the buttons are for just now, so that only that is marked (`forage/`, `carry/`, `fight/`). */
  aims: Aims;
  /** What a mouthful out of her second stomach would be now, or null: it holds nothing she is short of. */
  reserve: 'eat' | 'drink' | null;
  /** Written by the controls: what the player has in her hands, by what was used last or by what she said (`controls/hands.ts`). With `keys`, nothing for thumbs is needed. */
  hands: Hands;
  /** What she can do, and where she is with each of it: the buttons and the keys press, whoever carries it out answers, and all of them read (`abilities/Abilities.ts`). */
  abilities: Abilities;
  /** What she looks at and what there is near her, for everybody who goes by that (`aim/contract.ts`). Written by the world. */
  sees: Seen;
  /** How things stand with the one she could put to sleep and win over, for the lesson about that. */
  taming: TameSight;
  /** What the wheel goes for, who would hear her, and what she has said (`orders/Signals.ts`): the world writes, the wheel picks. */
  signals: Signals;
  /** Whom she looks at closely, and how much she knows of it (`inspect/Looking.ts`): the words under the crosshair and a key open the card, the world writes what is on it. */
  looks: Looking;
  perils: PerilsNow;
  /** Written by the world: she stands at a beacon or at her own nest, and knows a way from there. And by the button: she wants to see where to. */
  travel: boolean;
  wantsAway: boolean;
  /** Written by a controller's buttons and by the slots for what is the screen's: the menu, or a page of it (`Hud.ts`). */
  asks: 'menu' | PageId | null;
  /** Written by the screen: the pages there are a way to, and how many of each kind of thing are in her inventory. The same object until something in it changes. */
  pages: readonly PageId[];
  items: ReadonlyMap<ItemUse, number>;
  /** Written by the slots: one of these is to be taken out of her inventory. */
  takesOut: ItemUse | null;
  /** Written by the controls: what each big button that can do several things is set to, by the button's name (`hotbar/sets.ts`). Whoever carries it out may ask: `picks.sting`. */
  picks: Readonly<Record<string, string>>;
  /** What lies in her slots is to be arranged, as soon as she is back in the game. */
  arranges: boolean;
  /** Written by the screen: on her feet, lying down or asleep (`ants/repose.ts`). */
  repose: Repose;
  /** Written by the lock: why it let go, in words, and until when to say so (`performance.now()`). */
  notice: string;
  noticeUntil: number;
}

export const NO_ITEMS: ReadonlyMap<ItemUse, number> = new Map();

const fresh = (): Cockpit => ({ steers: null, taming: NO_TAMING, flies: false, tooYoung: false, species: '', grown: false, flying: false, spent: false, stamina: 1, most: 5, going: 0, speed: 0, speeds: [], collects: false, hasBag: true, collect: false, wantsBag: false, firstPerson: false, bearing: 180, panelOpen: false, editing: false, examples: false, testing: false, grab: 'none', cuts: false, stores: false, grabs: '', carries: '', eat: null, eatDim: false, eatOwn: false, eatStore: false, foe: false, holds: false, climbs: 0, caught: false, web: null, tends: null, gives: false, aims: ALL_AIMS, reserve: null, hands: 'touch', abilities: new Abilities(), sees: seesNothing(), signals: new Signals(), looks: new Looking(), perils: { ails: [], hurt: null, from: null, coming: null }, travel: false, wantsAway: false, asks: null, pages: PAGE_IDS, items: NO_ITEMS, takesOut: null, picks: {}, arranges: false, repose: 'up', notice: '', noticeUntil: 0 });

export const cockpit: Cockpit = fresh();

/** Is something up that keeps the thumbs from her? */
export const hushed = (): boolean => cockpit.panelOpen || cockpit.testing;

export function clearCockpit(): void {
  Object.assign(cockpit, fresh());
}
