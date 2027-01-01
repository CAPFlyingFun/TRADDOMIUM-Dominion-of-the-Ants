/**
 * LOOKING AT A CREATURE (`docs/SENSES.md`): what a player is told about somebody she looks at closely, and what everybody who builds on it agrees on.
 *
 * WHOM is what the crosshair is on (`aim/contract.ts`), and nobody casts a line of his own for it. A tap on the words under it, or a key, opens a card beside the picture. It stays with that one until it is
 * put away or she is too far off, whatever the crosshair is on meanwhile.
 *
 * HOW MUCH SHE KNOWS GOES BY HOW NEAR SHE IS, and by nothing else. Ants tell one another apart by touch and smell, and so does she:
 *
 *   from afar        what it is, its level, and about how big
 *   by her feelers   all of it, once she has been about a body length from it for a moment. It stays known as long as the card is open
 *   one of hers      all of it, from wherever she sees it
 *
 * THREE STEPS, each in a place of its own:
 *
 *   Facts     what this phone knows of somebody. The world gathers it (`scene/Inspector.ts`)
 *   Card      as much of that as she may know, in words (`cards.ts`)
 *   Looking   whose card is open, and how far she has got with her feelers (`Looking.ts`). It lies in the cockpit: the screen shows it (`controls/CreatureCard.ts`) and says when it is put away
 *
 * WHAT NOBODY HAS SAID IS LEFT OUT, never made up. How it is with another player the host tells nobody, so of her there is neither health nor level, and of a nestmate whom another phone walks neither.
 *
 * A NEW SPECIES needs nothing here: what is written about it stands with its numbers (`data/creatures.json`, `data/species.json`), and an animal is asked after by its name (`wild/`), whatever part of the game it lives in.
 *
 * Pure.
 */
import type { How } from '../control/ride';
import type { AntKindId } from '../ants/kinds';
import type { SpeciesId } from '../ants/species';
import type { Activity } from '../colony/contract';
import data from '../data/senses.json';
import type { Recruited } from '../life/recruited';
import type { Right, Until } from '../own/contract';
import type { OwnSeen } from '../tame/contract';
import type { Told } from '../orders/contract';
import type { Pattern } from '../webs/contract';
import type { Being } from '../wild/contract';
import type { KnockFacts } from '../knock/cards';
import type { CreatureKey } from '../wild/species';

/** `touch`: how near is near enough for her feelers, in her own lengths. `feels`: seconds it takes. `every`: seconds from one look at the facts to the next. `stays`: seconds a card stays open when its one is gone. */
export const LOOK_CLOSE = Object.freeze(data.look);

/** Whom a card is about: an animal, a wild one or one that is hers, an ant that lives in a nest or goes with somebody, another player, or a spider's web, which goes by the name of its spider. */
export interface Whom {
  readonly sort: 'insect' | 'ant' | 'player' | 'web';
  /** Its own name in the world, and what it is called on the screen. */
  readonly name: string;
  readonly title: string;
}

/** Points: what it has left, and the most it can have. */
export interface Health {
  readonly left: number;
  readonly most: number;
}

export interface WildFacts {
  readonly sort: 'insect';
  readonly who: Being;
  /** Null: the game can't hurt one of these yet. */
  readonly health: Health | null;
  /** What it is at, in words, of a small one that the engine has live: `eats nectar`. Left out: nobody says. */
  readonly doing?: string;
  /** How far it trusts her, 0..1 (`tame/`). Left out: not at all. */
  readonly trust?: number;
  /** What her Antenna Sense tells her of it, or, of one that sleeps before her, what there is to do (`knock/cards.ts`). Left out: neither. */
  readonly knock?: KnockFacts;
}

/** An animal she has won over (`life/recruited.ts`). She knows all of it from anywhere. */
/** Which of the two ways to go about on it or as it there is with one of its kind, and what keeps her from it just now, or '': nothing. */
export type Ways = Readonly<Partial<Record<How, string>>>;

export interface OwnFacts {
  readonly sort: 'own';
  readonly it: Pick<Recruited, 'name' | 'species' | 'size' | 'points' | 'told' | 'life'>;
  /** Null: that is one only a newer version of the game knows. */
  readonly health: Health | null;
  /** In a room she can share it. And the player it goes along with just now, if that is somebody else. */
  readonly shares?: boolean;
  readonly rides?: Ways;
  readonly goesWith?: string;
}

/** One of somebody else's (`own/`): what everybody may see of it, and what she may do with it. */
export interface TheirsFacts {
  readonly sort: 'theirs';
  readonly it: Pick<OwnSeen, 'name' | 'species' | 'size' | 'level'>;
  readonly health: Health | null;
  /** Whose it is. */
  readonly owner: string;
  readonly may: readonly Right[];
  readonly rides?: Ways;
  /** What is lent to her ends in so many ms, or when she leaves, or when it is taken back. Left out: nothing is lent. */
  readonly left?: Until;
  /** It goes along with her. */
  readonly leads: boolean;
}

export interface AntFacts {
  readonly sort: 'ant' | 'player';
  readonly title: string;
  readonly kind: AntKindId;
  readonly growth: number;
  /** Left out: nobody has said of what species she is. */
  readonly speciesId?: SpeciesId;
  readonly mm: number;
  /** These four only as far as this phone has been told. */
  readonly level?: number;
  readonly health?: Health;
  readonly doing?: Activity;
  readonly told?: Told | null;
  /** The other player she goes with. */
  readonly goesWith?: string;
}
/** What there is to be said of a web. */
export interface WebFacts {
  readonly sort: 'web';
  readonly species: CreatureKey;
  readonly pattern: Pattern;
  /** cm. */
  readonly across: number;
  readonly threads: number;
  readonly torn: number;
  /** Its spider is alive. */
  readonly isLivedIn: boolean;
  /** So many are caught in it just now, and hang there wrapped for later. */
  readonly caught: number;
  readonly keeps: number;
}
export type Facts = WildFacts | OwnFacts | TheirsFacts | AntFacts | WebFacts;

/** What a line of the card is about: its small picture. */
/** One of the bars on it: `share` of it is full, and what stands behind that. */
export interface CardBar {
  readonly id: 'torpor' | 'taming' | 'quality' | 'health' | 'stamina' | 'food';
  readonly share: number;
  readonly words: string;
}
/** Something she can do about it, right on the card. `dim`: not just now. */
export interface CardAct {
  readonly id: 'food' | 'calm' | 'claim' | 'pass' | 'share' | 'ask' | 'back' | How;
  readonly words: string;
  readonly dim: boolean;
}
/** What a tap on one of those is told by. */
export type CardDoes = CardAct['id'];

export type RowIcon = 'sleeps' | 'food' | 'size' | 'points' | 'keeps' | 'defends' | 'hunts' | 'can' | 'later' | 'doing' | 'told' | 'ails';
export interface Row {
  readonly icon: RowIcon;
  readonly words: string;
}

/** All that stands on it. An empty word is nothing at all. */
export interface Card {
  readonly name: string;
  /** Beside the name: what science calls it (`latin`), or her caste. */
  readonly beside: string;
  readonly latin: boolean;
  readonly level: string;
  /** Behind the level: how grown she is, and of what species. */
  readonly what: string;
  readonly health: Health | null;
  readonly rows: readonly Row[];
  /** While she takes one in with her feelers, or it sleeps before her (`knock/`): then these stand in place of its health alone. */
  readonly bars?: readonly CardBar[];
  readonly acts?: readonly CardAct[];
  /** A line or two about its kind. */
  readonly says: string;
}
