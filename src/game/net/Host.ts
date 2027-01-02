/**
 * THE HOST: the one place that knows where everybody really is, and the only
 * one that decides what is allowed.
 *
 * THE SAME CODE RUNS SOLO AND ONLINE. Playing alone, it runs inside the phone
 * (`link.ts`); in a room, it runs on the server (`worker/src/Room.ts`). It has no
 * clock, no timer and no socket: whoever runs it hands it messages and the time,
 * and calls `step` about every `STEP_MS`.
 *
 * HOW FAR IS TOO FAR. Each ant earns travel at her own top speed, from the
 * room's settings, for every millisecond of the HOST's time, plus a little
 * slack. She may save up a second and a half of it, so a phone that hiccups and
 * then sends everything at once isn't punished. A claim costs the distance it
 * covers. If she can't afford it, the claim is refused, her phone is told where
 * she really is, and nobody else ever hears about it.
 *
 * THE HOST DOESN'T KNOW THE GROUND. It can't tell a wall from thin air, so it
 * trusts a phone that says "my feet are on something". What it does know is
 * speed, time in the air, and the size of the island.
 *
 * WHO HAS WHAT is decided here too, first come first served (`things.ts`). It
 * knows no pebble by sight, only which square it belongs to and where it was
 * last let go of, and that is enough to say whether she can have reached it.
 *
 * WHAT IS LEFT OF A DEAD ANIMAL is one number, kept like that of any other source. A piece that somebody cuts off is made here
 * (`onCut`): what it is worth is taken off that number, and only that comes into a store, once. How the animal lies, and a tunnel a worm has
 * dug, a phone says and the host keeps (`harvest/carcass.ts`). In a room whoever is near hears of it, and that an animal is dead the host says itself, as soon as nothing is left of its health.
 *
 * WHO OF THE WILD ONES SITS WHERE, how strong it is and what has happened to it is kept here (`wild/Wilds.ts`). A phone says that one is down or has got away, and never what it was worth.
 *
 * WHO THINKS FOR WHICH ANIMAL in a room, and where each of them is: `wild/Herd.ts`. A phone near it walks it. What it does to somebody and what somebody does to it is held here against where both of them are, and all that comes of it is worked out here.
 *
 * HOW IT IS WITH EVERYBODY is kept here as well: how hungry, thirsty, hurt and grown
 * each of them is (`life/Keeper.ts`). It runs on only while her phone is with us and
 * she is in the world and not in a menu, so nobody starves while the game is closed.
 * How fast she may go and whether she can fly goes by how grown she is here, and what
 * her phone says about that is written over before anybody else hears it.
 *
 * WHO LIVES IN A NEST is kept here too (`colony/Household.ts`): one dozen to a nest. As the host doesn't know the ground, one
 * phone walks them, and what they do is asked for in their name and decided like a player's. They take no seats, have no
 * quests, and are no players to anybody.
 *
 * WHO GOES WITH A YOUNG ONE is kept with her (`guard/Escort.ts`): there is one set of guardians to a character, whoever asks. Her own
 * phone walks them. If there was fighting a moment ago and her phone says goodbye, she and they stand there as after a broken connection.
 *
 * WHO HEARS OF WHAT. Everybody shares one island, but a phone is told only of the ants, of
 * what was moved and eaten, and of what happened within 300 m of its own ant
 * (`Surroundings.ts`). How many are in each region everybody may know.
 *
 * WHAT IS SAID IN A ROOM everybody in it hears, however far apart they are (`chat/`). The host puts the number and the time on it, keeps the last of it, and says itself who has come, gone or died.
 * Whoever joins the room to Discord hears what players say (`HostOptions.onSaid`) and hands in what comes from there (`hear`).
 *
 * THE TUTORIAL ANTHILL (`school/`) is a place apart: who is in it is seen and heard of only by the others in there, is in no
 * region and wakes no territory. What holds in it is `school/rules.ts`, and who goes in and out is decided at `onSchool`.
 *
 * TIME IN THE AIR IS HERS, NOT THE CLOCK'S. A phone that stops for a second in the
 * middle of a hop has an ant that stopped too, so a long silence counts as next to
 * no time aloft. And playing alone nobody can be cheated: there her word is good.
 *
 * Pure.
 */
import { PLAYER_PALETTE, colorFor } from '../../engine/actor/playerColor';
import { playerId } from '../../engine/actor/PlayerId';
import { ISLAND_SPAN, world, type WorldPoint } from '../../engine/world/coords';
import { terminalSpeed } from '../ants/aero';
import { ANT_KINDS, bodyLength, canFly, hopHeightOf, topSpeedOf, type AntKindId, type Living } from '../ants/kinds';
import { REPOSES } from '../ants/repose';
import { isMate, matePartsOf, type MateReport } from '../colony/contract';
import { Household, leavesOf, type HouseSave, type Mate } from '../colony/Household';
import { ChatBook, inParts, type ChatSave } from '../chat/ChatBook';
import { Chatter, safeWords, TOO_FAST, type ChatLine } from '../chat/contract';
import { isEquipped, isUnlocked, putAway, whyKept, withEquipped } from '../abilities/loadout';
import { Referee } from '../abilities/Referee';
import { biteOf, canBeFought, feltAt, HELP } from '../fight/prey';
import { Merits, type Doer as Fighter, type Stands } from '../merit/Merits';
import { readTunnel, type TunnelState } from '../fight/tunnel';
import { foodOf, placeOf, poolOf } from '../forage/foods';
import { calledBy, guardPartsOf, isGuard } from '../guard/contract';
import { mostFor } from '../carry/weight';
import { Commander, type Hearer, type Lifted } from '../orders/Commander';
import type { Command, Obeyed } from '../orders/contract';
import { v3, type Vec3 } from '../vec';
import { Escort, type EscortSave, type Guard } from '../guard/Escort';
import { Quarrels, sideOf } from '../guard/rules';
import { MOST_SOURCES, readSource, type SourceState } from '../forage/Stock';
import { readCarcass, STEPS as LINE_STEPS, type CarcassState, type Left } from '../harvest/carcass';
import { isPiece, pieceName } from '../harvest/contract';
import { pieceFor } from '../harvest/piece';
import { Keeper, type Kept } from '../life/Keeper';
import { spareOf } from '../life/recruited';
import { BAG, isFood, mgOf, type Item } from '../bag/bag';
import { Bags, type Bearer } from '../bag/Bags';
import { LOOK } from '../ground/things';
import { isUp, statsOfOwn } from '../tame/own';
import { BAR_OF, type CropKind, inCrop, takeOut } from '../life/crop';
import { grownLife, keptLife, newLife, readLife, type Life } from '../life/life';
import type { Recruited } from '../life/recruited';
import { NO_TIES, OWNING, type Ties } from '../own/contract';
import { sharesOf, type Part } from '../knock/claim';
import { UNCLAIMED } from '../knock/Drowsy';
import { Lender, type Here } from '../own/Lender';
import { isFlier } from '../ants/flight';
import { antWeighs, apartFrom, HOLD, isNearEnough, roomBeside, whyNotHold } from '../control/hold';
import { canBoard, type Boards, type Sits } from '../control/Passenger';
import { hasParts } from '../hunters/bodies';
import { canStand, type Stands as StandsOn } from '../control/Stands';
import { Reins, toldOf } from '../control/Reins';
import { NEEDS, RIDE, rides as ridesAny, whyNotRide, type How, type Rides } from '../control/ride';
import type { OwnAsk } from '../own/wire';
import { Waiting } from '../own/Waiting';
import { DROP, isOwnName, type OwnSeen, type Trusting } from '../tame/contract';

import { forPlayer, Knocks } from '../knock/Knocks';
import { OF_CROP, OF_LITTER, prickOf, TORPOR } from '../knock/numbers';
import { isStingId } from '../knock/stings';
import type { Drowsing, Portion } from '../knock/state';
import { Tamer, type Owner } from '../tame/Tamer';
import { canBeWon, needOf } from '../tame/trust';
import { limitsOf, NAME_LONG } from '../app/limits';
import { die, isDead, SLEEP_SECONDS, wake } from '../life/needs';
import { mostOf } from '../life/stats';
import type { Points } from '../life/points';
import { spendPoints, takeBack, whyNoReset, whyNotSpend } from '../life/spending';
import { FIRST_HOME, siteOf, type NestSite } from '../nest/catalog';
import { roomOf } from '../nest/plan';
import { birthSpot, homeOf, planOf, SCHOOL_SITE, wakeSpot } from '../nest/site';
import { QuestKeeper } from '../quest/QuestKeeper';
import type { Quester } from '../quest/deeds';
import { MOST_FOUND, newProfile, readProfile, type Profile } from '../quest/profile';
import { hasCome, HOME_WIDE, isThrough, TAMES } from '../quest/quests';
import { BEFORE, isIn, isSchool, isVisiting, LEFT_OUT, NEW_SCHOOLING, SCHOOL, type SchoolWay } from '../school/contract';
import { isInSchool, roomIn } from '../school/place';
import { beginHungry, BITES_APART, growsIn, growthDue, hungry, protect } from '../school/rules';
import { isLoose, LooseSeeds, spareSeed } from '../school/seeds';
import { ANT, type Ask, type Happened } from '../life/happenings';
import { isHunter, wildAt } from '../hunters/acts';
import type { HunterKey } from '../hunters/contract';
import { CREATURES } from '../wild/species';
import { hitOf } from '../hunters/blows';
import { attackOf, MINDS, struckBy, type AttackId } from '../hunters/mind/numbers';
import { bodyOfPrey } from '../webs/bodies';
import { hasPrey } from '../insects/wild';
import { statsOf, xpOf } from '../wild/numbers';
import { Ails } from '../life/ails';
import { insectParts, oneOf, sortOf } from '../life/names';
import foods from '../data/foods.json';
import { CHAT, HARVEST, readSettings, type WorldSettings } from '../settings';
import { SNARE } from '../webs/snare';
import { farFrom, SharedWebs, type Net } from '../webs/SharedWebs';
import { mendedBy, readWebState, spins, WebBook, type WebState } from '../webs/state';
import { packWord, readWord, type WebWord } from './webWords';
import type { Being, Seat } from '../wild/contract';
import { Herd, type One } from '../wild/Herd';
import { readSeat, SEATS_AT_ONCE, Wilds } from '../wild/Wilds';
import { beaconNear, beaconOf } from '../travel/beacons';
import { NO_TRAVEL, type Beacon } from '../travel/contract';
import { ARRIVALS, arrivalSpot, FOUGHT_MS, HERE, placeHere, whyNot } from '../travel/travel';
import { SQUARE_SPAN, SQUARES_ACROSS, territoryAt, territoryName } from '../world/grid';
import { regionAt } from '../world/regions';
import { Territories, type Visitor } from '../world/territories';
import { CELL_SPAN } from '../../engine/world/objects/cells';
import { addressOf, spanOf, squareMiddle } from '../ground/thingName';
import { CRUMBS, LAY } from '../ground/things';
import { BEASTS, BEASTS_AT_ONCE, BEASTS_SEEN, readBeasts, writeBeasts, type Walked } from './beasts';
import { ClockLine } from './ClockLine';
import { AIR, OUT_OF_SIGHT, SPEED_STEPS, STEPS_PER_CM, SURFACE, WATER, copyWirePose, newWirePose, readPose, sameWirePose, type WirePose } from './pose';
import {
  CLAIM, CLAIM_BYTES, CLAIM_MS, GUARDS, MATES, MATES_SEEN, PING, PING_BYTES, PROTOCOL, ViewWriter, readGuards, readMates, readPhoneMessage, safeName, viewOf, writeClock, writeCorrection, writeGuards, writeMates,
  type Hello, type HostMessage, type MateDeed, type Person, type PhoneMessage, type Regions, type RoomState, type SorryReason,
} from './protocol';
import { HEARD_WITHIN, missingFrom, Surroundings } from './Surroundings';
import { couldRoll, heldSpot, lyingAt, MOST_HANDS, MOST_MOVED, MOST_MOVED_IN_ALL, MOST_STORED, keptIn, readThing, spotOf as thingAt, STILL_THERE, type Holder, type ThingState, type WireGoes, type WireHold, type WireSpot } from './things';

// ---- Moving ----------------------------------------------------------------
/** Slack on top speed, for rounding and for a phone's clock running a touch fast. */
export const SPEED_SLACK = 1.25;
/** Travel an ant can save up, in milliseconds at top speed. */
export const SAVED_MS = 1500;
/** After a dropped connection she is owed the time she was away, up to this. */
export const AWAY_CREDIT_MS = 120_000;
/** When a fight was over a phone may find so much sooner than its host, ms. */
const AHEAD_MS = 500;
/** The fastest anything may fall, cm/s. Only downward, and only in the air. */
export const FALL_SPEED = 1000;
/** An ant without wings may be in the air for as long as this world's hop lasts, and this much more, before she has to be falling... */
export const HANG_SLACK_MS = 400;
/** cm: those of hers who are no farther from her learn from a fight with her. */
const BESIDE_HER = 300;
/** cm: she and one of hers may have gone so far since the host heard of them. */
const NEARLY = 5;
/** As a thing lies there, the right way up. */
const SKYWARD = v3(0, 1, 0), AHEAD = v3(0, 0, 1), spotIn = (x: number, y: number, z: number): WireSpot => thingAt(x, y, z, SKYWARD, AHEAD);

/** However long a frame takes, she lives no more than this of it, ms (`World.update`). */
const FRAME_MOST_MS = 50;
/** Claims further apart than this, ms, come from a phone that is struggling: one frame each. */
const STRUGGLING_MS = CLAIM_MS * 1.2;
/** So long after she has hopped or fallen off an animal the speed it had may still be in her. */
const FLUNG_MS = 1500;
/** But a tenth of a silence counts at least, or saying little would be a way to hover. */
const SILENCE_SHARE = 0.1;
/** ...at least this fast, cm/s, or this share of how fast this world's air lets her fall, if that is less. */
export const LEAST_FALL = 20;
const LEAST_SHARE = 0.4;
/** ...and may rise no higher above where she left than this world's hop goes, times this, plus what she could have scrambled up a slope meanwhile. */
const HOP_SLACK = 1.25;
/** Lowered speeds bite this much later, so phones have heard about it first. */
const SETTINGS_GRACE_MS = 3000;
/** Heights that exist: a little under the sea to well over the highest peak, cm. */
const LOWEST = -20_000;
const HIGHEST = 400_000;
/** No sea surface is higher than this, cm, waves and all. */
const SURF = 1_000;

// ---- Coming and going -------------------------------------------------------
/** A phone that has said nothing for this long is gone. It pings every 2 s. */
export const SILENT_MS = 20_000;
/** Someone whose connection dropped keeps her place, and her ant stays visible, this long. */
export const HOLD_MS = 30_000;
/** Starting the game again within this long puts you back where you were. */
export const RETURN_MS = 5 * 60_000;
/** Somebody who has left is remembered this long, with all she has done. */
export const REMEMBER_MS = 180 * 24 * 3_600_000;
/** And no more than so many are, those who are here included. How much room they take: `keeping.ts`. */
export const REMEMBER_MOST = 1_000;
/** Whoever has grown no more than this, about eight minutes of playing, has done next to nothing yet. */
const HARDLY_GROWN = 0.1;
/** A connection has this long to say who it is. */
const HELLO_MS = 10_000;

// ---- What each phone is shown -------------------------------------------------
/** Closer than this, cm: every step. */
export const NEAR = 2_000;
/** Closer than this: five times a second. Beyond: once a second. */
export const MIDDLE = 10_000;
const MIDDLE_GAP_MS = 200;
const FAR_GAP_MS = 1000;
/** 300 m. An ant is under a pixel long after four; past this she isn't sent at all. */
export const SEEN_WITHIN = HEARD_WITHIN;
/** She has to go this much further to vanish than to appear, so nobody flickers at the edge. */
const EDGE = 1.1;
/** A finished movement is repeated this often after it ends, in case the last word was lost. */
const REPEATS = 2;
const REPEAT_GAP_MS = 500;

// ---- Carrying -------------------------------------------------------------------
/** cm past a thing's place that she may be when she takes hold of it, and from herself when she lets go: a twig's length, and how far she may fly while word of it travels. */
const ARMS = 60;

// ---- What dead animals leave behind ---------------------------------------------
/** It is looked over this often, ms. */
const TIDY_MS = 5_000;
// ---- Nestmates -------------------------------------------------------------------
/** cm. Whoever is nearer to a nest than this is told where its ants are: farther than anybody sees one, and they go about near it. */
export const MATES_WITHIN = 2_500;
// ---- Wild animals in a room --------------------------------------------------------
/** cm: whoever is nearer to one than this is told where it is. No phone wakes one farther off than 6 m, or draws it beyond 9. */
export const BEASTS_WITHIN = 1_000;
/** ms: so often it is looked who has come near one, who holds on to what, and how hurt they are by now. */
const BEASTS_MS = 100;
/** cm: a blow lands on whoever is no farther from the animal than its own length, its reach and this: so far she may have moved since the phone that walks it heard of her. And a bite has to be at it, or so near. */
const HITS = 2.5, AT_IT = 6;
/** cm: no farther than this from where she hangs in a web she swings there. */
const SWINGS = 5;
/** ms: the same animal strikes the same one no oftener. */
const AGAIN = 250;
/** ms of the world: so long nobody else finds what somebody has taken out of a spider's web. */
const STOLEN_FOR = 6 * 3_600_000;
/** Those that don't fight back. */
const SMALL = ['earthworm', 'housefly', 'aphid'] as const;
/** cm: how far from the square its seat is in one may ever be. */
const STRAYS = 2_000;
/** cm she has gone on until she is told what has happened to the animals she has come near to. */
const NEWS_AFTER = 10_000;
// ---- Guardians --------------------------------------------------------------------
/** Whoever comes near enough to somebody's guardians, as near as to a nest's ants, is told of them this soon, ms. */
const LOOK_MS = 250;
/** She has come into the world, or from a journey, so lately that whoever is with her came with her, ms. */
const ARRIVED_MS = 5_000;

// ---- Living ---------------------------------------------------------------------
/** However long the host was held up, no more than this of anybody's life goes by at once, ms. */
const LIVES_MOST_MS = 250;
/** Nothing heard from her phone for this long, two of its pings: time stands still for her until there is, or she could starve in a tunnel and never hear of it. */
const IN_TOUCH_MS = 4_500;
/** One who has done nothing at all for this long has put the phone down: she lives on, but isn't playing. */
const ACTIVE_MS = 5 * 60_000;
/** What only adds up (`quest/profile.ts`) is told her phone this often, ms. A quest that changed at once. */
const TALLY_MS = 10_000;

// ---- The whole island ------------------------------------------------------------
/** How many are in each region is counted this often, ms, and told when it has changed. */
export const COUNT_MS = 5_000;

// ---- Rubbish ------------------------------------------------------------------
/** Messages a phone may send each second; honest ones send about 16. */
const PER_SECOND = 40;
/** And how many may arrive in one lump after a hiccup. */
const LUMP = 90;
/** Dropped messages beyond good ones before the connection is closed. */
const PATIENCE = 400;

/** One phone's end of the wire, as the host sees it. Neither may throw. */
export interface HostPort {
  send(message: HostMessage | Uint8Array): void;
  close(): void;
}

export interface HostOptions {
  /** What `save` returned earlier. Anything unreadable just means a new room. */
  readonly saved?: unknown;
  /**
   * One phone's own world, with the host inside that phone. She is where she says she is, she comes back to where she
   * was however long that is ago, and while she is away the world stands still.
   */
  readonly alone?: boolean;
  /** How grown a newcomer is, 0..1. Left out: just hatched, as in the game. For tests that are about something else. */
  readonly bornAs?: number;
  /** Called with everything a player in the room says, for whoever passes it on (to Discord). Not with what came in by `hear`, nor with what the room says itself. It may not throw. */
  readonly onSaid?: (line: ChatLine) => void;
  /** And every line that the room says itself: who has come, who has gone. */
  readonly onRoomSaid?: (line: ChatLine) => void;
}

type Put = 'home' | 'travel';

/** Everything about a room worth keeping while nobody is in it. */
export interface RoomSave {
  readonly format: 1;
  /** When it was written. */
  readonly at?: number;
  readonly bornAt: number;
  readonly creator: string;
  readonly settings: WorldSettings;
  readonly joined: number;
  /** What isn't in its own place, and which laying of the ground their names go by (`ground/things.ts`). Left out by rooms from before there was carrying. */
  readonly things?: readonly ThingState[];
  readonly lay?: number;
  /** Where somebody has eaten or drunk, and what was left. Left out by worlds from before there was eating. */
  readonly sources?: readonly SourceState[];
  /** Dead animals and a worm's tunnel, and how many pieces were ever cut off: no name is given twice. Left out by worlds from before there was harvesting (up to v3.0.51). */
  readonly remains?: Left<TunnelState>;
  readonly pieces?: number;
  /** What has happened to wild animals: only of those anything has happened to. Left out by worlds from before they were kept (up to v3.0.80), and as long as there is none. */
  readonly wild?: readonly Seat[];
  /** Spiders' webs that aren't whole. Left out by worlds from before there were any (up to v3.0.87), and as long as all are. */
  readonly webs?: readonly WebState[];
  /** Those who live in the nests somebody has been to. Left out by worlds from before there were any (up to v3.0.51). */
  readonly houses?: readonly HouseSave[];
  /** Animals that players have won over (`life/recruited.ts`), and how many ever were: no number is given twice. A world without any leaves both out. */
  readonly recruited?: readonly Recruited[];
  readonly won?: number;
  /** Which of the wild ones begin to trust whom (`tame/`). Left out by worlds from before that could be (up to v3.0.89), and while none does. */
  readonly trusting?: readonly Trusting[];
  /** Those that are drowsy or asleep, and what lies before them (`knock/`). Left out by worlds from before that could be (up to v3.0.99), and while none is. */
  readonly drowsy?: readonly Drowsing[];
  /** What is stored in nests (`bag/`). Left out by worlds from before there were bags (up to v3.0.100), and while nothing is. */
  readonly stores?: readonly (readonly [string, readonly Item[]])[];
  /** The last of what was said in the room (`chat/`). Left out by rooms from before there was a chat (up to v3.0.90), and by every world of one's own. */
  readonly chat?: ChatSave;
  readonly people: readonly {
    readonly player: string;
    readonly id: string;
    readonly name: string;
    readonly ant: AntKindId;
    readonly seenAt: number;
    readonly pose: WirePose | null;
    /** Left out by worlds from before there were lives (up to v3.0.34). */
    readonly life?: Life;
    /** Left out by worlds from before there were quests (up to v3.0.44). */
    readonly profile?: Profile;
    /** The host had put her there, and her phone hadn't said yet how high that is: home, or at the end of a journey. */
    readonly put?: Put;
    /** Those who go with her. Left out by worlds from before there were any (up to v3.0.53), and by whoever never had any. */
    readonly escort?: EscortSave;
    /** The room was told that she has gone (`chat/`). Left out by whoever hadn't, and in a world of one's own. */
    readonly gone?: true;
  }[];
}

export interface HostStats {
  accepted: number;
  refused: number;
  /** Messages that made no sense, were too big, or came too fast. */
  dropped: number;
}

/** One phone's connection. Opaque to whoever runs the host. */
export interface Connection {
  readonly port: HostPort;
  /** @internal */ member: Member | null;
  /** @internal */ open: boolean;
  /** @internal */ readonly since: number;
  /** @internal */ heardAt: number;
  /** @internal */ tokens: number;
  /** @internal */ tokensAt: number;
  /** @internal */ strikes: number;
  /** @internal By seat: the version of that ant this phone has, 0 for none. */
  readonly shown: Uint32Array;
  /** @internal */ readonly shownAt: Float64Array;
  /** @internal */ readonly repeats: Uint8Array;
  /** @internal What it has been told of what lies about. */
  readonly around: Surroundings;
  /** @internal The nests whose ants it is told of, and has been told all of. */
  readonly nests: Set<string>;
  /** @internal Whose guardians it has been told of, by that player's id, and which state of them. */
  readonly guards: Map<string, number>;
  /** @internal The animals it has been told of, and which word of them. */
  readonly beasts: Map<string, number>;
  /** @internal Those that are somebody else's own it knows of, and what of each. */
  readonly own: Map<string, string>;
  /** @internal The webs she is so near to that she hears of all that goes on in them. */
  readonly nets: Set<string>;
  /** @internal Where she was when she was last told what has happened to animals, cm, and of which of them. */
  news: { readonly x: number; readonly z: number; readonly of: ReadonlySet<string> } | null;
}

/** Whoever does something: a player or a nestmate. */
type Doer = Pick<Member, 'id' | 'ant' | 'life' | 'pose' | 'footing' | 'holding' | 'laid'>;

/** Somebody who has joined this room at some point. Without a seat she is only remembered. */
interface Member extends Kept {
  readonly player: string;
  readonly id: string;
  name: string;
  ant: AntKindId;
  color: string;
  /** -1 when she isn't in the room. */
  seat: number;
  link: Connection | null;
  /** When she was last known to be here. */
  seenAt: number;
  /** The room has been told that she has gone. And how much she has said lately. */
  gone: boolean;
  readonly chatter: Chatter;
  /** Where she really is. */
  readonly pose: WirePose;
  /** Where her feet last touched something. */
  readonly footing: WirePose;
  /** She has a place in the world, though perhaps not a height yet. */
  hasPlace: boolean;
  /** Others can be shown her: her phone has said where she stands. */
  placed: boolean;
  /** What she stood on when she left, if she is back in the same place: her phone puts her there again. */
  stood: WireSpot | null;
  /** Her next claim's height is news, not travel. */
  freeHeight: boolean;
  /** The host has put her somewhere else, and her phone hasn't said yet that she stands there. */
  put: Put | null;
  /** When she last got from one place to another on her own feet or wings, and when she last came from a journey, woke or was hurt. Nothing can hurt her from outside yet: whatever will has to say so here. */
  movedAt: number;
  arrivedAt: number;
  /** Centimetres she may still travel, and still fall. */
  budget: number;
  fall: number;
  budgetAt: number;
  /** Host time up to which her phone and the host agree where she is. */
  agreedAt: number;
  /** Until then she may hold more than she could save, for the time she was cut off. */
  creditUntil: number;
  /** Counts refusals. A claim made before her phone heard about the last one is ignored. */
  correction: number;
  correctedAt: number;
  /** She was refused, and her phone hasn't shown yet that it knows. */
  corrected: boolean;
  readonly clock: ClockLine;
  /** Host time her pose was true. */
  stamp: number;
  /** How long she has been aloft by her own time, ms. Null: she isn't. */
  airMs: number | null;
  airFrom: number;
  /** Changes with every new pose; 0 is never used. */
  version: number;
  /** The name of what she has in her jaws, and of what she let go of last. */
  holding: string | null;
  laid: string | null;
  readonly profile: Profile;
  /** Her phone is to be told of her quests: at once, or when it is time again, or not at all; and when it was last. */
  profileNews: 'now' | 'soon' | null;
  profileAt: number;
  /** cm she got on by herself since that was last counted, on her feet and on her wings. */
  walked: number;
  flown: number;
  /** When she last did anything. */
  activeAt: number;
  /** When she last did anything with her own hands: went somewhere, or asked for something herself. What her phone does for nestmates and guardians is none of hers. */
  handsAt: number;
  /** When she was last in a fight, and when she last bit the husk in the tutorial anthill. Whatever hurts her has to say so in the first. */
  foughtAt: number;
  practisedAt: number;
  /** What blows have left with her for a while, and the animal that has hurt her last, by its seat: if she dies of it, it was that one. */
  readonly ails: Ails;
  hurtBy: string;
  /** Those who go with her, when her phone last said where they are, and when she last had no place yet: she had just come into the world or was on a journey. */
  readonly escort: Escort;
  guardedAt: number;
  cameAt: number;
}

/** Somebody who is at an animal, by her name. */
const doerOf = (id: string): Fighter => ({ id, kind: isGuard(id) ? 'guardian' : isMate(id) ? 'nestmate' : 'player' });
/** Did she do that herself? What her phone says by itself, of an animal it leads or of nestmates it walks, is none of it. */
const isByHand = (m: PhoneMessage): boolean =>
  m.kind === 'grab' || m.kind === 'drop' || m.kind === 'call' || m.kind === 'order' || (m.kind === 'ask' && m.ask.ask !== 'fell' && m.ask.ask !== 'lives' && m.ask.ask !== 'lies' && m.ask.ask !== 'digs' && m.ask.ask !== 'struck' && m.ask.ask !== 'preyed' && m.ask.ask !== 'walked' && m.ask.ask !== 'web' && m.ask.ask !== 'steals' && m.ask.ask !== 'rests' && m.ask.ask !== 'stands' && m.ask.ask !== 'take' && !(m.ask.ask === 'ability' && m.ask.does === 'ends'));

/** Her life as it is told to her own phone: whose she is stays here, for that is what lets a phone take its seat back. */
const forWire = (life: Life): Life => ({ ...life, owner: null });

/** Has she done anything here that she would miss? */
const hasBegun = ({ life, profile }: Member): boolean => life.growth >= HARDLY_GROWN || life.level > 1 || profile.tally.quests > 0;

/** What she is, how grown, and what she has put her points into: how fast and how high she can go, how hard she bites and what she lifts follows from that. */
const antOf = ({ ant, life }: Pick<Member, 'ant' | 'life'>): Living => ({ kind: ant, speciesId: life.speciesId, growth: life.growth, points: life.points, ...(life.bag === undefined ? {} : { bag: mgOf(life.bag) }) });

const escortOf = ({ escort }: Member): { readonly escort?: EscortSave } => {
  const saved = escort.save();
  return saved === null ? {} : { escort: saved };
};

/** So long those of a kind are on the average, cm. */
const longOf = (species: HunterKey): number => (CREATURES[species].lengthMm ?? 0) / 10;

const MOST_SEATS = 64;
const HALF_ISLAND = (ISLAND_SPAN / 2) * STEPS_PER_CM;

/** The square of the island a thing is in, as a number: where it lies, or was picked up. */
function squareOf({ name, at }: ThingState): number {
  const home = at === undefined ? missingFrom(name) : null, x = home?.x ?? (at?.[0] ?? 0) / STEPS_PER_CM, z = home?.z ?? (at?.[2] ?? 0) / STEPS_PER_CM;
  return Math.floor((z + ISLAND_SPAN / 2) / SQUARE_SPAN) * SQUARES_ACROSS + Math.floor((x + ISLAND_SPAN / 2) / SQUARE_SPAN);
}

/** Is she in the tutorial anthill, a player or one of the nestmates there? Nobody has a guardian in there. */
const isTaught = (her: Doer): boolean => (isMate(her.id) ? isSchool((her as Mate).nest) : !isGuard(her.id) && isIn((her as Member).profile));
/** Are they so apart that neither ever hears of the other? It is a world of its own. */
const isApart = (a: Doer, b: Doer): boolean => a !== b && isTaught(a) !== isTaught(b);

/** Where she is, over the ground. */
const spotOf = ({ pose }: Member): WorldPoint => world(pose.x / STEPS_PER_CM, pose.z / STEPS_PER_CM);
const placeIn = ({ pose: { x, height, z } }: Pick<Member, 'pose'>): Vec3 => v3(x / STEPS_PER_CM, height / STEPS_PER_CM, z / STEPS_PER_CM);

export class Host {
  readonly stats: HostStats = { accepted: 0, refused: 0, dropped: 0 };
  private readonly startedAt: number;
  private bornAt: number;
  private creator = '';
  private settings: WorldSettings;
  /** The settings before the last change, still allowed until `easeUntil`. */
  private before: WorldSettings;
  private easeUntil = 0;
  private joined = 0;
  private roomVersion = 1;
  private poseVersion = 0;
  private steppedAt: number;
  private readonly members = new Map<string, Member>();
  private readonly seats: (Member | null)[] = new Array<Member | null>(MOST_SEATS).fill(null);
  private readonly links = new Set<Connection>();
  private readonly writer = new ViewWriter(MOST_SEATS);
  private readonly claim = newWirePose();
  private readonly visitors: Visitor[] = [];
  /** By name, everything that isn't in its own place, in the order it was last changed. */
  private readonly moved = new Map<string, ThingState>();
  private changes = 0;
  /** How many of them are in each square of the island, but for what lies in a store, and in all. */
  private readonly loose = new Map<number, number>();
  private looseInAll = 0;
  /** How many pieces were cut off so far, the dead animals they are of, and the tunnel a worm has dug. */
  private pieces = 0;
  private readonly carcasses = new Map<string, CarcassState>();
  private tunnel: TunnelState | null = null;
  private tidiedAt = -Infinity;
  /** How many were in each region when that was last counted, and when. */
  private regions: Regions = {};
  private countedAt = -Infinity;
  /** Which parts of the island are awake. */
  readonly territories = new Territories();
  /** Goes up when something changed that must not be lost: who is in the room, who made it, its settings. */
  mustSave = 0;
  /** And with every change that can wait for some seconds: a fight with an animal in a room makes many. */
  maySave = 0;
  /** Goes up when somebody has left, come back or been forgotten. As long as it doesn't, all who are away are as they were. */
  away = 0;

  /** Who lives in the nests, and whose phone walks them. */
  private readonly homes = new Household<Member>({
    send: (walker, message) => walker.link?.port.send(message),
    hears: ({ link }) => link !== null && this.steppedAt - link.heardAt <= IN_TOUCH_MS,
    letsGo: (mate) => this.letGo(mate, undefined, true),
  });

  /** What everybody does with her abilities, and who holds on to what. */
  private readonly referee = new Referee();
  /** Who took part in bringing an animal down, and what of its XP is hers. */
  private readonly merits = new Merits();
  /** Who of the wild ones sits where, and how it is with those anybody has touched. */
  private readonly wild = new Wilds();
  /** Which spiders' webs aren't whole. A book as that of the animals is, and only where that one is kept. */
  private readonly webs = new WebBook();
  /** Who has hurt whom lately, and who began it. */
  private readonly quarrels = new Quarrels();
  /** What was said in the room lately, and who else wants to know what players say. */
  private readonly chat = new ChatBook();
  private readonly onSaid: HostOptions['onSaid'];
  private readonly onRoomSaid: HostOptions['onRoomSaid'];
  private lookedAt = -Infinity;

  private readonly alone: boolean;
  /** Who belongs with whom, for what is shared with a colony (`own/`): nobody, or those of the same home nest. */
  private readonly ties: Ties = {
    ...NO_TIES, isOfColony: ({ player }, owner) => {
      const home = OWNING.begins.nestIsColony ? this.members.get(owner)?.life.home ?? null : null;
      return home !== null && this.members.get(player)?.life.home === home;
    },
  };
  /** Whom of the wild ones somebody is winning over, and all that are somebody's own (`tame/`). */
  private readonly tamer = new Tamer({
    wild: this.wild, settings: () => this.settings, most: () => limitsOf(this.alone ? 'own' : 'room').recruited,
    holds: (her, name) => this.inJaws(her as Owner as Member, name), eaten: (her, name) => this.isEaten(her as Owner as Member, name), gone: (name) => this.change({ name }),
    leaves: (name, worldMs) => {
      this.referee.gone(name);
      this.herd.over(name);
      this.isTamed(name);
      this.seatsAre([this.wild.falls(name, worldMs, this.settings)], worldMs + this.bornAt);
    },
    trusts: (player, trusts) => this.members.get(player)?.link?.port.send({ kind: 'trusts', trusts }),
    hers: (player, hers, gone) => {
      this.members.get(player)?.link?.port.send({ kind: 'hers', hers, ...(gone.length === 0 ? {} : { gone }) });
      if (!this.alone) for (const { id } of hers) this.lender.changed(this.tamer.find(id) as Recruited, this.worldNow());
    },
    ties: this.ties,
    taken: (id) => {
      const rein = this.reins.on(id), by = rein === null ? undefined : this.byId(rein.by.id);
      return by === undefined ? '' : `${by.name} ${rein?.how === 'ride' ? 'rides' : 'has'} it just now`;
    },
    // In a room one that trusts somebody is tamed, and still nobody's (`knock/claim.ts`).
    tames: (her, it, well, worldMs) => !this.alone && this.tamesInPeace(her as Owner as Member, it, well, worldMs),
    won: ({ id }, own, { name, generation }) => this.hasHappened({ what: 'won', who: id, prey: name, generation, own: own.id }),
    no: (her, words) => (her as Owner as Member).link?.port.send({ kind: 'no', words }),
  });
  /** What of all that is somebody's own is shared and lent (`own/`). In a world of one's own nobody ever asks it anything. */
  private readonly lender: Lender = new Lender({
    tamer: this.tamer, ties: this.ties, here: () => this.seats.flatMap((m) => (m === null || m.link === null || this.steppedAt - m.link.heardAt > IN_TOUCH_MS || !m.placed || isIn(m.profile) ? [] : [this.hereAs(m)])),
    seated: (who) => {
      const m = this.members.get(who) ?? this.byId(who);
      return m === undefined || m.seat < 0 ? null : m;
    },
    send: (id, message) => this.byId(id)?.link?.port.send(message), says: (id, words) => this.byId(id)?.link?.port.send({ kind: 'no', words }), saves: () => { this.mustSave += 1; }, placeOf: ({ id }) => this.herd.placeOf(id),
    isOut: (id) => this.reins.on(id) !== null,
    needs: (id) => {
      const rein = this.reins.on(id);
      return rein === null ? 'command' : NEEDS[rein.how].right;
    },
    handsOver: (name) => {
      const one = this.herd.hands(name);
      this.mindWaiting(this.steppedAt, name);
      if (one !== null) this.showBeasts([one]);
    },
  });
  /** Those that are drowsy or asleep, and what is laid before them (`knock/`). */
  private readonly knocks: Knocks = ((self: () => Host) => new Knocks({
    wild: this.wild, settings: () => this.settings, noRoom: (player) => this.tamer.noRoom(player),
    holds: (player, name) => {
      const m = this.members.get(player);
      if (m === undefined) return null;
      return name === DROP ? (inCrop(m.life, 'honeydew') >= TORPOR.food.portion ? { of: OF_CROP, holds: TORPOR.food.portion } : null) : this.inJaws(m, name);
    },
    given: (player, name) => {
      const m = this.members.get(player);
      if (m === undefined) return;
      if (name === DROP) takeOut(m.life, 'honeydew', TORPOR.food.portion);
      else this.isEaten(m, name);
    },
    tells: (all, gone) => {
      for (const { member, port } of this.links) {
        if (member === null || (!this.alone && ![...all.map(({ name }) => name), ...gone].some((name) => this.isNearSeat(member, name)))) continue;
        port.send({ kind: 'drowsy', drowsy: all.map((d) => forPlayer(d, member.player, !this.alone, this.idOf)), ...(gone.length === 0 ? {} : { gone }) });
      }
      this.soon();
    },
    hurts: (name, points, by) => this.bittenOff(name, points, this.steppedAt, by === undefined ? undefined : this.members.get(by)),
    sleeps: (name, by) => {
      this.referee.gone(name);
      const m = by === undefined ? undefined : this.members.get(by);
      if (m !== undefined) this.quests.did(m, 'knocked');
    },
    won: (player, it, well, worldMs, team) => {
      const m = this.members.get(player);
      if (m === undefined || this.tamer.noRoom(player) !== '') return false;
      const ids = team.flatMap((who) => this.members.get(who)?.id ?? []);
      this.tamer.wins(m, it, well, worldMs, ids);
      for (const id of ids) this.byId(id)?.link?.port.send({ kind: 'no', words: `${m.name} has claimed the ${CREATURES[it.species].name.toLowerCase()}` });
      // Whoever has won one over knows how that is done, whatever of it a lesson has heard of.
      for (const what of ['likes', ...TAMES] as const) this.quests.did(m, what);
      return true;
    },
    tamed: (it, parts) => this.thanks(it, parts),
    wildAgain: (it, team) => {
      this.tamer.over(it.name, this.worldNow());
      for (const who of team) this.members.get(who)?.link?.port.send({ kind: 'no', words: `Nobody claimed the ${CREATURES[it.species].name.toLowerCase()}. It is wild again` });
    },
    leaves: (bag, at) => this.liesThere(bag, at),
    no: (player, words) => this.members.get(player)?.link?.port.send({ kind: 'no', words }),
    get whereIs() {
      return self().alone ? undefined : (player: string): Vec3 | null => {
        const m = self().members.get(player), heard = m?.link?.heardAt;
        return m === undefined || heard === undefined || self().steppedAt - heard > IN_TOUCH_MS || !m.placed || isIn(m.profile) || isDead(m.life) ? null : placeIn(m);
      };
    },
  }))(() => this);
  /** When each of those who help to put an animal to sleep bites it again, ms. */
  private readonly dozes = new Map<string, number>();
  /** Somebody has come in since this host was made. */
  private greeted = false;
  private readonly bornAs: number;
  /** Who is hungry, who is grown, what was eaten. */
  private readonly keeper = new Keeper({
    happened: (happened, own) => this.hasHappened(happened, own),
    tell: (her) => this.tellHow(her),
    source: (source, only) => (only === undefined ? this.wasEaten(source) : (only as Member).link?.around.taste(source)),
  });

  /** The seeds that lie about in the tutorial anthill. */
  private readonly looseSeeds = new LooseSeeds();

  /** What everybody is asked to do, and what adds up. */
  private readonly quests = new QuestKeeper({
    reward: (her, xp, growth) => this.keeper.reward(her as Quester as Member, xp, growth),
    happened: (her, happened) => this.tellNear(her as Quester as Member, happened),
    hungry: (her) => hungry(her.life),
    wild: () => hasPrey(this.settings),
    design: () => this.settings.nestDesign,
    changed: (her) => {
      (her as Quester as Member).profileNews = 'now';
      this.mustSave += 1;
    },
    told: (her) => {
      (her as Quester as Member).profileNews = 'now';
    },
    counted: (her) => {
      (her as Quester as Member).profileNews ??= 'soon';
    },
  });

  constructor(nowMs: number, options: HostOptions = {}) {
    this.startedAt = nowMs;
    this.steppedAt = nowMs;
    this.bornAt = nowMs;
    this.settings = readSettings({});
    this.before = this.settings;
    this.alone = options.alone === true;
    this.bornAs = options.bornAs ?? 0;
    this.onSaid = options.onSaid;
    this.onRoomSaid = options.onRoomSaid;
    this.restore(options.saved, nowMs);
  }

  /** People in the room, counting those whose connection dropped a moment ago. */
  get players(): number {
    let n = 0;
    for (const m of this.seats) if (m !== null) n += 1;
    return n;
  }

  get rules(): WorldSettings {
    return this.settings;
  }

  /** The world's age in milliseconds. Drives day and night everywhere. */
  worldMs(nowMs: number): number {
    return Math.max(0, nowMs - this.bornAt);
  }

  // ---------------------------------------------------------------------------
  // Connections
  // ---------------------------------------------------------------------------

  connect(port: HostPort, nowMs: number): Connection {
    const link: Connection = {
      port, member: null, open: true, since: nowMs, heardAt: nowMs, tokens: LUMP, tokensAt: nowMs, strikes: 0,
      shown: new Uint32Array(MOST_SEATS), shownAt: new Float64Array(MOST_SEATS), repeats: new Uint8Array(MOST_SEATS), nests: new Set(), guards: new Map(), beasts: new Map(), own: new Map(), nets: new Set(), news: null,
      around: new Surroundings({
        things: this.moved, sources: () => this.keeper.stock.list(this.worldNow()), source: (name) => this.keeper.stock.now(name, this.worldNow()),
        sourceAt: (name) => this.sourceAt(name), sees: (id) => this.isShown(link, id), send: (message) => port.send(message),
      }),
    };
    this.links.add(link);
    return link;
  }

  private worldNow(): number {
    return this.worldMs(this.steppedAt);
  }

  private isShown({ member, shown }: Connection, id: string): boolean {
    const mate = this.homes.mate(id) ?? this.guardOf(id);
    if (mate !== undefined) return member !== null && !isApart(member, mate) && this.toMember(member, mate.pose.x / STEPS_PER_CM, mate.pose.z / STEPS_PER_CM) < HEARD_WITHIN;
    const her = this.byId(id);
    return her !== undefined && (her === member || (her.seat >= 0 && shown[her.seat] !== 0));
  }

  /** The wire is gone. Her ant stands where she was for a while, in case the phone comes back. */
  disconnect(link: Connection, nowMs: number): void {
    if (!link.open) return;
    link.open = false;
    this.links.delete(link);
    const member = link.member;
    link.member = null;
    if (member !== null && member.link === link) {
      member.link = null;
      this.standing.delete(member.id);
      this.steppedOff.delete(member.id);
      member.seenAt = nowMs;
      this.getsOff(member, '', true);
      this.away += 1;
      this.homes.leave(member, this.worldMs(nowMs));
      this.areFree(this.herd.leaves(member.id), nowMs, member);
      for (const word of this.nets.leaves(member.id)) this.tellNet(word);
    }
  }

  private hangUp(link: Connection, nowMs: number, why?: SorryReason, words = ''): void {
    if (!link.open) return;
    if (why !== undefined) link.port.send({ kind: 'sorry', why, words });
    this.disconnect(link, nowMs);
    link.port.close();
  }

  /** One message, already off the wire (`readFrame`). Anything may be in it. */
  receive(link: Connection, raw: unknown, nowMs: number): void {
    if (!link.open) return;
    link.tokens = Math.min(LUMP, link.tokens + (Math.max(0, nowMs - link.tokensAt) * PER_SECOND) / 1000);
    link.tokensAt = nowMs;
    if (link.tokens < 1 || !this.handle(link, raw, nowMs)) {
      this.stats.dropped += 1;
      link.strikes += 1;
      if (link.strikes > PATIENCE) this.hangUp(link, nowMs, 'rubbish', 'The game’s server couldn’t understand this phone. Refresh the page and try again.');
      return;
    }
    link.tokens -= 1;
    link.strikes = Math.max(0, link.strikes - 1);
    link.heardAt = nowMs;
    if (!(raw instanceof Uint8Array) && link.member !== null) link.member.activeAt = nowMs;
  }

  /** False when it was rubbish. */
  private handle(link: Connection, raw: unknown, nowMs: number): boolean {
    if (raw instanceof Uint8Array) {
      if (raw.byteLength === CLAIM_BYTES && raw[0] === CLAIM) {
        if (link.member !== null) this.onClaim(link, link.member, viewOf(raw), nowMs);
        return true;
      }
      if (raw.byteLength === PING_BYTES && raw[0] === PING) {
        const pingMs = viewOf(raw).getUint32(1, true);
        const m = link.member;
        if (m === null) return true;
        // In touch, and nothing new to say about where she is. Dated by when it was sent, not when it got here.
        if (!m.corrected && m.clock.known) m.agreedAt = Math.max(m.agreedAt, Math.min(nowMs, m.clock.toOurs(pingMs)));
        link.port.send(writeClock(pingMs, nowMs - this.startedAt, this.worldMs(nowMs), this.roomVersion, m.life));
        return true;
      }
      if (raw[0] === MATES) return this.onMates(link.member, raw, nowMs);
      if (raw[0] === GUARDS) return this.onGuards(link.member, raw, nowMs);
      if (raw[0] === BEASTS) return this.onBeasts(link, link.member, raw, nowMs);
      return false;
    }
    const message = readPhoneMessage(raw);
    if (message === null) return false;
    if (link.member !== null && isByHand(message)) link.member.handsAt = nowMs;
    if (message.kind === 'hello') this.onHello(link, message, nowMs);
    else if (link.member === null) return false;
    else if (message.kind === 'settings') this.onSettings(link, link.member, message.settings, nowMs);
    else if (message.kind === 'who') link.port.send({ kind: 'room', room: this.room() });
    else if (message.kind === 'grab') this.onGrab(link, link.member, message.name, message.hold);
    else if (message.kind === 'drop') this.letGo(link.member, message.at, false, link.member, message.goes);
    else if (message.kind === 'ask' && message.ask.ask === 'rests') this.onRests(link.member, message.ask.thing, message.ask.at);
    else if (message.kind === 'ask' && message.ask.ask === 'deliver') this.onDeliver(link.member, message.ask.thing, message.ask.to, nowMs);
    else if (message.kind === 'ask' && message.ask.ask === 'travel') this.onTravel(link, link.member, message.ask.to, nowMs);
    else if (message.kind === 'ask' && message.ask.ask === 'school') this.onSchool(link, link.member, message.ask.way, nowMs);
    else if (message.kind === 'ask' && message.ask.ask === 'practise') this.onPractice(link.member, nowMs);
    else if (message.kind === 'ask' && message.ask.ask === 'paced') this.quests.paced(link.member);
    else if (message.kind === 'ask' && message.ask.ask === 'did') this.quests.did(link.member, message.ask.what);
    else if (message.kind === 'ask' && message.ask.ask === 'take') this.quests.take(link.member, message.ask.quest, this.worldMs(nowMs));
    else if (message.kind === 'ask' && message.ask.ask === 'ability') this.onAbility(link, link.member, message.ask, nowMs);
    else if (message.kind === 'ask' && message.ask.ask === 'equip') this.onEquip(link, link.member, message.ask, nowMs);
    else if (message.kind === 'ask' && message.ask.ask === 'spend') this.onSpend(link, link.member, message.ask.on);
    else if (message.kind === 'ask' && message.ask.ask === 'respec') this.onSpend(link, link.member, null);
    else if (message.kind === 'ask' && message.ask.ask === 'fell') {
      this.onFell(link.member, message.ask.prey, message.ask.generation ?? 0, nowMs);
    } else if (message.kind === 'ask' && message.ask.ask === 'lives') this.onLives(link.member, message.ask, nowMs);
    else if (message.kind === 'ask' && message.ask.ask === 'struck') this.onStruck(link.member, message.ask, nowMs);
    else if (message.kind === 'ask' && message.ask.ask === 'preyed') this.onPreyed(link.member, message.ask, nowMs);
    else if (message.kind === 'ask' && (message.ask.ask === 'feeds' || message.ask.ask === 'names' || message.ask.ask === 'frees' || message.ask.ask === 'train' || message.ask.ask === 'walked')) this.onOwn(link.member, message.ask, nowMs);
    else if (message.kind === 'ask' && (message.ask.ask === 'shares' || message.ask.ask === 'asks' || message.ask.ask === 'answers' || message.ask.ask === 'recalls')) this.onShared(link.member, message.ask, nowMs);
    else if (message.kind === 'ask' && message.ask.ask === 'rides') this.onRides(link.member, message.ask, nowMs);
    else if (message.kind === 'ask' && message.ask.ask === 'slips') this.onSlips(link.member, message.ask.on);
    else if (message.kind === 'ask' && message.ask.ask === 'holds') this.onHolds(link.member, message.ask);
    else if (message.kind === 'ask' && message.ask.ask === 'stands') this.onStands(link.member, message.ask.now, nowMs);
    else if (message.kind === 'ask' && message.ask.ask === 'knock') this.onKnock(link.member, message.ask, nowMs);
    else if (message.kind === 'ask' && message.ask.ask === 'bag') this.onBag(link.member, message.ask);
    else if (message.kind === 'ask' && message.ask.ask === 'share') this.onGives(link.member, message.ask.what, message.ask.to, nowMs);
    else if (message.kind === 'ask' && message.ask.ask === 'web') this.onWeb(link.member, message.ask, nowMs);
    else if (message.kind === 'ask' && message.ask.ask === 'steals') this.onSteals(link.member, message.ask, nowMs);
    else if (message.kind === 'ask' && message.ask.ask === 'cut') this.onCut(link, link.member, message.ask.from, message.ask.along, message.ask.hold, nowMs);
    else if (message.kind === 'ask' && (message.ask.ask === 'lies' || message.ask.ask === 'digs')) this.onLeft(link.member, message.ask, nowMs);
    else if (message.kind === 'ask') this.keeper.serve(link.member, message.ask, nowMs, this.worldMs(nowMs), (name) => this.isAt(link.member as Member, name));
    else if (message.kind === 'snare') this.onSnare(link.member, message.word, nowMs);
    else if (message.kind === 'rest') link.member.resting = message.on;
    else if (message.kind === 'walks') this.homes.offer(link.member, message.nest, this.worldMs(nowMs));
    else if (message.kind === 'for') this.onDeed(link, link.member, message.who, message.does, nowMs);
    else if (message.kind === 'call') this.onCall(link.member, message);
    else if (message.kind === 'answer') this.onAnswer(link.member, message);
    else if (message.kind === 'order') this.onOrder(link.member, message.command, nowMs);
    else if (message.kind === 'done') this.onDone(link.member, message.who, message.no, message.strays === true, nowMs);
    else if (message.kind === 'say') this.onSay(link, link.member, message.text, nowMs);
    // Nobody to be fair to in a world of one's own. In a room it is turned down without a word.
    else if (message.kind === 'try') {
      if (this.alone && message.what.hatch === true) this.hatchAnew(link.member, nowMs);
      else if (this.alone) this.keeper.tryOut(link.member, message.what);
    }
    else this.onBye(link, link.member, nowMs);
    return true;
  }

  // ---------------------------------------------------------------------------
  // Coming and going
  // ---------------------------------------------------------------------------

  private onHello(link: Connection, hello: Hello, nowMs: number): void {
    if (link.member !== null) {
      // The same hello twice means our answer got lost. Another player's name on it is nonsense.
      if (link.member.player === hello.player) this.welcome(link, link.member, nowMs);
      return;
    }
    if (hello.protocol !== PROTOCOL) {
      // The words are the server's: a phone with an older game shows them as they are.
      this.hangUp(link, nowMs, 'version', hello.protocol < PROTOCOL ? 'There is a new version of the game. Close the game and open it again to join. Nothing is lost.' : 'This room’s server is still being updated. Try again in a few minutes.');
      return;
    }
    this.tidy(nowMs);
    let member = this.members.get(hello.player);
    if (hello.again && member === undefined) {
      this.hangUp(link, nowMs, 'gone', 'This room has closed. You can open it again from the menu.');
      return;
    }
    if ((member === undefined || member.seat < 0) && this.players >= Math.min(MOST_SEATS, this.creator === '' || this.alone ? MOST_SEATS : this.settings.maxPlayers)) {
      this.hangUp(link, nowMs, 'full', `That room is full (${this.players} of ${this.settings.maxPlayers}). Try again in a little while, or use another room code.`);
      return;
    }
    if (this.creator === '') this.bornAt = nowMs;
    // A world of her own goes by the settings she comes with: they are kept apart from it (`app/savedWorld.ts`).
    if (this.creator === '' || (this.alone && !this.greeted)) {
      this.creator = hello.player;
      this.settings = readSettings(hello.settings);
      this.before = this.settings;
    }
    this.greeted = true;
    const fresh = member === undefined;
    if (member === undefined) {
      this.joined += 1;
      const id = `a${this.joined}`;
      member = this.newMember(hello.player, id, hello.name, hello.ant, nowMs, this.lifeOfNew(id, hello));
      if (this.isHelper(hello.player)) member.profile.school = BEFORE;
      else this.begins(member.profile, member.life);
      this.members.set(member.player, member);
      this.mustSave += 1;
    }
    const old = member.link;
    if (old !== null) this.hangUp(old, nowMs, 'replaced', 'You joined this room again from somewhere else.');
    // Whoever has kept her place was never gone, and for a while that goes for a room that was started again as well: it has nobody's place left, and nobody has gone.
    const comes = member.seat < 0 && (fresh || member.gone || nowMs - member.seenAt > RETURN_MS);
    // The game was closed while she lay dead. She has woken meanwhile.
    if (!hello.again && isDead(member.life)) this.rise(member);
    if (member.seat < 0) this.takeSeat(member, hello.again, nowMs);
    member.name = hello.name;
    member.ant = hello.ant;
    // Another kind picked on the start screen: it is still her, with all she has learned and as grown as she was. Whoever is from before there were
    // species is told here of which she is: her phone knows what colour she wore (`app/roster.ts`).
    const { speciesId = member.life.speciesId } = hello;
    if (member.life.caste !== hello.ant || member.life.speciesId !== speciesId) member.life = { ...member.life, caste: hello.ant, speciesId };
    member.resting = false;
    const away = hello.again ? Math.min(AWAY_CREDIT_MS, Math.max(SAVED_MS, nowMs - member.agreedAt)) : SAVED_MS;
    member.budget = this.earned(member, away, nowMs);
    member.fall = (FALL_SPEED * away) / 1000;
    member.budgetAt = nowMs;
    member.creditUntil = nowMs + SAVED_MS;
    member.correction = 0;
    member.corrected = false;
    member.clock.reset();
    member.airMs = null;
    // A game that starts afresh puts her on the ground, whatever she was doing before.
    if (!hello.again) {
      member.freeHeight = true;
      member.pose.repose = member.footing.repose = 0;
    }
    member.link = link;
    this.away += 1;
    member.seenAt = nowMs;
    link.member = member;
    member.activeAt = nowMs;
    if (!this.isHelper(member.player)) this.quests.greet(member, homeOf(member.life.home).name);
    this.roomChanged(link);
    if (comes) this.roomSays(`${member.name} joined`, nowMs, link);
    member.gone = false;
    this.welcome(link, member, nowMs);
    if (fresh) this.hasHappened({ what: 'hatched', who: member.id, at: this.nestFor(member).name });
  }

  /** Whoever comes new into a world has just hatched. The test helpers in a world of one's own are grown: they are there to lift things. */
  private lifeOfNew(id: string, { player, ant, speciesId, nest = FIRST_HOME }: Hello): Life {
    if (this.isHelper(player)) return grownLife(id, ant, null, FIRST_HOME);
    // A nest nobody has heard of is as good as none.
    return { ...newLife(id, ant, player, homeOf(nest).name, speciesId), growth: this.bornAs };
  }

  /** In a world of one's own whoever comes along with the player is a helper (`dev/Helpers.ts`). The others are characters of hers, one at a time (`app/roster.ts`). */
  private isHelper(player: string): boolean {
    return this.alone && player.startsWith('helper-');
  }

  private welcome(link: Connection, member: Member, nowMs: number): void {
    const { wx, wz } = spotOf(member);
    link.port.send({
      kind: 'welcome', you: member.id, worldMs: this.worldMs(nowMs), hostMs: nowMs - this.startedAt,
      at: { wx, wz }, room: this.room(), moved: link.around.open(wx, wz), life: forWire(member.life), profile: member.profile,
      ...(member.stood === null ? {} : { stood: member.stood }), ...(member.put === 'travel' ? { travelled: true } : {}), ...(this.alone ? { alone: true as const } : {}), ...(this.carcasses.size > 0 || this.tunnel !== null ? { remains: this.leftNear(member) } : {}),
    });
    link.around.greet();
    if (this.alone) this.tellSeats(this.wild.list(this.worldMs(nowMs)), link);
    else this.tellNews(link, member, nowMs);
    for (const web of this.webs.list(this.worldMs(nowMs), this.settings)) if (this.alone || this.isNearSeat(member, web.name)) this.tellWeb(web, link);
    this.tellGuards(member, nowMs);
    const drowsy = this.knocks.list().filter(({ name }) => this.alone || this.isNearSeat(member, name)).map((d) => forPlayer(d, member.player, !this.alone, this.idOf));
    for (let i = 0; i < drowsy.length; i += 5) link.port.send({ kind: 'drowsy', drowsy: drowsy.slice(i, i + 5) });
    this.tamer.greet(member, this.worldMs(nowMs));
    if (!this.alone) this.lender.greets(member);
    for (const rein of this.reins.list()) link.port.send({ kind: 'rides', who: rein.by.id, now: toldOf(rein) });
    this.tellStore(member);
    for (const lines of inParts(this.chat.list(nowMs))) link.port.send({ kind: 'said', lines, before: true });
  }

  private newMember(player: string, id: string, name: string, ant: AntKindId, nowMs: number, life: Life, profile = newProfile()): Member {
    return {
      life, resting: false, wakeAt: null, ateAt: -Infinity,
      player, id, name, ant, color: '', seat: -1, link: null, seenAt: nowMs, gone: false, chatter: new Chatter(),
      pose: newWirePose(), footing: newWirePose(), hasPlace: false, placed: false, stood: null, freeHeight: true, put: null, movedAt: nowMs, arrivedAt: -Infinity,
      budget: 0, fall: 0, budgetAt: nowMs, agreedAt: nowMs, creditUntil: 0,
      correction: 0, correctedAt: 0, corrected: false, clock: new ClockLine(), stamp: 0, airMs: null, airFrom: 0, version: 0, holding: null, laid: null,
      profile, profileNews: null, profileAt: nowMs, walked: 0, flown: 0, activeAt: nowMs, handsAt: nowMs, foughtAt: -Infinity, practisedAt: -Infinity, ails: new Ails(), hurtBy: '', escort: new Escort(id, (guard) => this.letGo(guard, undefined, true)), guardedAt: nowMs, cameAt: -Infinity,
    };
  }

  /** Back where she was if that isn't long ago, if her game never stopped, or if it is her own world; else a fresh starting spot. */
  private takeSeat(member: Member, again: boolean, nowMs: number): void {
    const { pose } = member;
    member.stood = null;
    if (member.hasPlace && (again || this.alone || nowMs - member.seenAt <= RETURN_MS)) {
      if (member.placed && pose.mode !== AIR && pose.mode !== WATER) member.stood = [pose.x, pose.height, pose.z, pose.turn];
    } else {
      this.putHome(member);
      member.escort.travels(pose, true);
    }
    if (!again) member.placed = false;
    pose.speed = 0;
    const seat = this.seats.indexOf(null);
    this.seats[seat] = member;
    member.seat = seat;
    member.color = this.freeColor(member);
    this.poseVersion += 1;
    member.version = this.poseVersion;
    // Whatever phones were shown under this number was somebody else.
    for (const link of this.links) link.shown[seat] = 0;
  }

  /** Before the queen with a new life, in the nursery with one that goes on. */
  private putHome(member: Member, spotOf = birthSpot): void {
    this.putAt(member, this.freeSpot(member, spotOf));
    member.put = 'home';
  }

  /** How high that is she finds out for herself. */
  private putAt(member: Member, spot: WorldPoint): void {
    const { pose } = member;
    pose.x = Math.round(spot.wx * STEPS_PER_CM);
    pose.z = Math.round(spot.wz * STEPS_PER_CM);
    member.hasPlace = true;
    member.placed = false;
    member.stood = null;
  }

  /** Where she is at home just now: the nest she lives in, or the tutorial anthill for as long as she is in there. */
  private nestFor({ profile, life: { home } }: Member): NestSite {
    return isIn(profile) ? SCHOOL_SITE : homeOf(home);
  }

  /** The first of those places that nobody else is standing on. */
  private freeSpot(member: Member, spotOf: typeof birthSpot, nest = this.nestFor(member)): WorldPoint {
    for (let i = 0; ; i += 1) {
      const spot = spotOf(i, this.settings.nestDesign, nest);
      if (i > 4 * MOST_SEATS || !this.isTaken(spot, member)) return spot;
    }
  }

  private isTaken(spot: WorldPoint, by: Member): boolean {
    return this.seats.some((m) => m !== null && m !== by && Math.hypot(m.pose.x / STEPS_PER_CM - spot.wx, m.pose.z / STEPS_PER_CM - spot.wz) < 1.4);
  }

  /** Her usual colour if nobody here has it, else one that is free, else her usual one anyway. */
  private freeColor(member: Member): string {
    const usual = colorFor(playerId(member.player));
    const worn = new Set(this.seats.filter((m) => m !== null && m !== member).map((m) => (m as Member).color));
    return worn.has(usual) ? PLAYER_PALETTE.find((c) => !worn.has(c)) ?? usual : usual;
  }

  private leaveSeat(member: Member, nowMs: number): void {
    if (member.seat < 0) return;
    this.letGo(member, undefined, true);
    this.referee.forget(member.id);
    this.seats[member.seat] = null;
    member.seat = -1;
    member.gone = true;
    if (!this.alone) this.lender.leaves(member, this.worldMs(nowMs));
    this.roomChanged(null);
    this.roomSays(`${member.name} left`, nowMs);
  }

  private onBye(link: Connection, member: Member, nowMs: number): void {
    this.hangUp(link, nowMs);
    // Nobody is out of a fight because she closes the game: she stands there for as long as one whose connection broke (`HOLD_MS`).
    if (this.alone || !member.escort.inDanger) this.leaveSeat(member, nowMs);
  }

  /** Give up on phones that went quiet, places held too long, and people gone for half a year. */
  private tidy(nowMs: number): void {
    for (const link of [...this.links]) {
      const quiet = link.member === null ? nowMs - link.since > HELLO_MS : nowMs - link.heardAt > SILENT_MS;
      if (quiet) this.hangUp(link, nowMs);
    }
    for (const member of this.members.values()) {
      if (member.link !== null) continue;
      const gone = nowMs - member.seenAt;
      if (member.seat >= 0 && gone > HOLD_MS) this.leaveSeat(member, nowMs);
      // In a world of her own nobody is ever forgotten: she may come back next year.
      if (member.seat < 0 && gone > REMEMBER_MS && !this.alone) this.forget(member);
    }
    this.mindMissing(nowMs);
    if (this.members.size > REMEMBER_MOST) {
      // Whoever only looked in goes first, however lately that was: somebody else's half a year isn't to be lost for it.
      const away = [...this.members.values()].filter((m) => m.seat < 0).map((m) => ({ m, begun: hasBegun(m) ? 1 : 0 }));
      away.sort((a, b) => a.begun - b.begun || a.m.seenAt - b.m.seenAt);
      for (const { m } of away.slice(0, this.members.size - REMEMBER_MOST)) this.forget(m);
    }
  }

  /** Those who were here when the server was started again, by their own ids: nobody has said yet that they left. They get as long to come back as anybody whose connection broke. */
  private readonly missing = new Set<string>();

  private mindMissing(nowMs: number): void {
    if (this.missing.size === 0 || nowMs - this.startedAt <= HOLD_MS) return;
    for (const player of this.missing) {
      const m = this.members.get(player);
      if (m === undefined || m.seat >= 0 || m.gone) continue;
      m.gone = true;
      this.away += 1;
      this.roomSays(`${m.name} left`, nowMs);
    }
    this.missing.clear();
  }

  private forget(member: Member): void {
    this.members.delete(member.player);
    this.away += 1;
  }

  // ---------------------------------------------------------------------------
  // The room
  // ---------------------------------------------------------------------------

  private room(): RoomState {
    const people: Person[] = [];
    let creator = '';
    for (const m of this.members.values()) if (m.player === this.creator) creator = m.id;
    for (const m of this.seats) if (m !== null) people.push({ id: m.id, seat: m.seat, name: m.name, ant: m.ant, speciesId: m.life.speciesId, color: m.color });
    return { version: this.roomVersion, creator, settings: this.settings, people, regions: this.regions };
  }

  /** How many are in each region, now and then, and to everybody when it isn't as it was. */
  private countRegions(nowMs: number): void {
    if (nowMs - this.countedAt < COUNT_MS || this.players === 0) return;
    this.countedAt = nowMs;
    const now: Record<string, number> = {};
    for (const m of this.seats) {
      if (m === null || !m.hasPlace || this.isHelper(m.player) || isIn(m.profile)) continue;
      const { id } = regionAt(spotOf(m));
      now[id] = (now[id] ?? 0) + 1;
    }
    const was = this.regions, ids = Object.keys(now);
    if (ids.length === Object.keys(was).length && ids.every((id) => now[id] === was[id])) return;
    this.regions = now;
    for (const link of this.links) if (link.member !== null) link.port.send({ kind: 'regions', regions: now });
  }

  /** Tell everyone, except the one who is about to hear it another way. */
  private roomChanged(except: Connection | null): void {
    this.roomVersion = (this.roomVersion + 1) % 65536;
    const room = this.room();
    for (const link of this.links) if (link !== except && link.member !== null) link.port.send({ kind: 'room', room });
  }

  private onSettings(link: Connection, member: Member, raw: unknown, nowMs: number): void {
    if (member.player !== this.creator) {
      // Not hers to change. Say what the settings really are, so her panel shows the truth again.
      link.port.send({ kind: 'room', room: this.room() });
      return;
    }
    if (nowMs >= this.easeUntil) this.before = this.settings;
    const { nestDesign } = this.settings, hunted = hasPrey(this.settings), next = readSettings(raw, this.settings);
    // A room's nest stays as it was dug: somebody may be in it.
    this.settings = this.alone ? next : { ...next, nestDesign };
    // There is something to hunt now, or nothing any more, and the boards ask for something else at once.
    if (hasPrey(this.settings) !== hunted) for (const m of this.seats) if (m !== null) this.quests.look(m);
    this.easeUntil = nowMs + SETTINGS_GRACE_MS;
    this.mustSave += 1;
    this.roomChanged(null);
  }

  // ---------------------------------------------------------------------------
  // The chat
  // ---------------------------------------------------------------------------

  /** From wherever she is, in the tutorial anthill too, and also when she lies there dead. In a world of her own nobody would hear it. */
  private onSay(link: Connection, m: Member, text: string, nowMs: number): void {
    if (this.alone) return;
    if (!m.chatter.takes(nowMs)) {
      link.port.send({ kind: 'unsaid', words: TOO_FAST, text });
      return;
    }
    const line = this.says({ at: Math.round(nowMs), from: 'game', who: m.id, name: m.name, color: m.color, text });
    this.onSaid?.(line);
  }

  /**
   * Something somebody has said elsewhere, in Discord, for everybody in the room. `at`: when that was, ms since 1970. What comes back is the line as everybody has it, or null: there was nothing in it to be said, or it is older than what the room remembers.
   * It is kept like any other. If nobody is in the room, whoever runs the host has to write it down (`save`).
   */
  hear({ name, text, at }: { readonly name: string; readonly text: string; readonly at: number }, nowMs: number): ChatLine | null {
    const words = safeWords(text), now = Math.round(nowMs), then = Number.isFinite(at) ? Math.min(now, Math.max(0, Math.round(at))) : now;
    if (this.alone || words === '' || now - then > CHAT.lasts) return null;
    return this.says({ at: then, from: 'discord', who: '', name: safeWords(name, NAME_LONG) || 'Somebody', color: '', text: words });
  }

  /** What the room says itself. In a world of one's own it has nobody to say it to. */
  private roomSays(text: string, nowMs: number, except: Connection | null = null): void {
    if (this.alone) return;
    const line = this.says({ at: Math.round(nowMs), from: 'room', who: '', name: '', color: '', text }, except);
    this.onRoomSaid?.(line);
  }

  /** One more line, and everybody hears it, but for the one who is about to be told all of them. */
  private says(line: Omit<ChatLine, 'no'>, except: Connection | null = null): ChatLine {
    const said = this.chat.add(line);
    for (const link of this.links) if (link !== except && link.member !== null) link.port.send({ kind: 'said', lines: [said] });
    return said;
  }

  // ---------------------------------------------------------------------------
  // Carrying
  // ---------------------------------------------------------------------------

  /** This is so from now on, and everybody hears of it whom it concerns, and always whoever did it. */
  private change(thing: Omit<ThingState, 'n'>, her?: Member): void {
    this.changes += 1;
    // A piece says what it is for as long as there is anything to say of it.
    const piece = thing.piece ?? this.moved.get(thing.name)?.piece;
    const now: ThingState = { ...thing, ...(piece === undefined ? {} : { piece }), n: this.changes }, home = missingFrom(now.name);
    this.keepOut(now.name, now.by !== undefined || now.at !== undefined || now.off === true ? now : undefined);
    for (const link of this.links) {
      if (link.member === null) continue;
      const { x, z } = this.centreOf(link.member);
      if (link.member === her) link.around.putRight(now);
      else link.around.changed(now, home, x, z);
    }
  }

  private onGrab(link: Connection, m: Doer, name: string, hold: WireHold): void {
    const now = this.moved.get(name), others = now?.by ?? [];
    // What lies in a store may be put somewhere better, but only by a player: nestmates leave it where it is.
    const helps = this.helpsWith(m, name);
    if (isDead(m.life) || m.holding !== null || (now?.in !== undefined && helps === null && (isMate(m.id) || isGuard(m.id))) || others.length >= MOST_HANDS || !this.canReach(m, name, now)) {
      // Not hers. Say how it really is with it, so her phone puts it back.
      link.around.putRight(now ?? { name, n: this.changes });
      return;
    }
    m.holding = name;
    this.fallen.delete(name);
    // She who has asked for help steers, whoever had hold of it before her.
    const her = this.holder(m, hold), by = now?.for === m.id ? [her, ...others] : [...others, her], whose = helps ?? now?.for;
    this.change({ name, by, ...(whose === undefined ? {} : { for: whose }), ...lyingAt(now), ...keptIn(now) });
    this.makeRoom(name);
  }

  /** The player who has asked her to help carry this, by name, or null. */
  private helpsWith({ id }: Pick<Doer, 'id'>, name: string): string | null {
    const told = (this.guardOf(id) ?? this.homes.mate(id))?.told ?? null;
    return told?.task?.order === 'carry' && told.task.aim?.name === name ? told.by : null;
  }

  private holder({ id, ant, life: { growth, speciesId, bag, points: { carry = 0 } } }: Doer, hold: WireHold): Holder {
    return { id, ant, speciesId, ...(growth < 1 ? { grown: Math.round(growth * 1000) / 1000 } : {}), ...(carry > 0 ? { carry } : {}), ...(bag === undefined ? {} : { bag: Math.round(mgOf(bag) * 100) / 100 }), hold };
  }

  /**
   * A piece of a dead animal, as big as she can carry, right into her jaws. What it is worth is no longer in the animal, and the
   * next one to ask gets what is left.
   */
  private onCut(link: Connection, m: Doer, from: string, along: number, hold: WireHold, nowMs: number): void {
    const worldMs = this.worldMs(nowMs), { stock } = this.keeper, able = !isDead(m.life) && m.holding === null && foodOf(from) === 'meat' && this.isAt(m, from);
    const cut = able ? pieceFor(antOf(m), insectParts(from)?.species ?? '', stock.left(from, worldMs), this.settings) : null;
    if (cut === null) {
      // Somebody was quicker, or it has spoiled.
      link.around.taste(stock.now(from, worldMs));
      if (link.member === m) link.port.send({ kind: 'no', words: 'Nothing left to cut off' });
      return;
    }
    this.pieces += 1;
    m.holding = pieceName(this.pieces);
    this.change({ name: m.holding, by: [this.holder(m, hold)], piece: { ...cut.piece, cut: Math.round(worldMs) } }, m as Member);
    this.wasEaten(stock.take(from, cut.takes, worldMs, along));
    if (link.member === m) this.quests.cut(link.member);
    this.makeRoom(m.holding);
    this.mustSave += 1;
  }

  private canReach(m: Doer, name: string, now: ThingState | undefined): boolean {
    const home = addressOf(name);
    // A piece is only where somebody has it or has left it.
    if (now?.off === true || (home === null && (!isPiece(name) || now === undefined))) return false;
    if (this.alone) return true;
    const x = m.pose.x / STEPS_PER_CM, z = m.pose.z / STEPS_PER_CM;
    if (now?.by !== undefined) {
      // Somebody has it already: it is wherever she is.
      const first = this.whoIs(now.by[0].id);
      return first !== undefined && Math.hypot(first.pose.x - m.pose.x, first.pose.z - m.pose.z) / STEPS_PER_CM < ARMS;
    }
    if (now?.at !== undefined) return Math.hypot(now.at[0] / STEPS_PER_CM - x, now.at[2] / STEPS_PER_CM - z) < ARMS;
    if (home === null) return false;
    const { wx, wz } = squareMiddle(home), half = spanOf(home.size) / 2;
    return Math.hypot(Math.max(0, Math.abs(wx - x) - half), Math.max(0, Math.abs(wz - z) - half)) < ARMS;
  }

  /** Is she of this id connected? */
  isHere(id: string): boolean {
    return (this.byId(id)?.link ?? null) !== null;
  }

  /** Somebody who is here. */
  private byId(id: string): Member | undefined {
    for (const m of this.seats) if (m !== null && m.id === id) return m;
    return undefined;
  }

  /** How it is with her, to the phone that walks her. */
  private tellHow(her: Pick<Kept, 'id'>): void {
    const guard = guardPartsOf(her.id), owner = guard === null ? undefined : this.byId(guard.owner);
    if (isMate(her.id)) this.homes.tell([her as Mate]);
    else if (guard === null) this.tellLife(her as Member);
    // With the next beat, all of them at once.
    else if (owner !== undefined) owner.escort.news = true;
  }

  /** Somebody who is here, a nestmate, or one of those who go with somebody. */
  private whoIs(id: string): Member | Mate | Guard | undefined {
    return this.homes.mate(id) ?? this.guardOf(id) ?? this.byId(id);
  }

  private guardOf(id: string): Guard | undefined {
    const parts = guardPartsOf(id);
    return parts === null ? undefined : this.byId(parts.owner)?.escort.guard(parts.n);
  }

  /** What was let go of and falls, by name, and who may say where it came to rest: whoever let go of it. */
  private readonly fallen = new Map<string, string>();

  /**
   * She has nothing in her jaws any more. Whoever else has hold of it keeps it, and the next of them steers. Without `at` it
   * never left the ground, and lies where it lay. `gone`: she left without a word, and it lies where her feet last were. `goes`: it falls, and went so fast to begin with.
   */
  private letGo(m: Doer, at?: WireSpot, gone = false, teller = m as Member, goes?: WireGoes): void {
    if (m.holding === null) return;
    const name = m.holding, { pose, footing } = m, was = this.moved.get(name), by = (was?.by ?? []).filter((h) => h.id !== m.id);
    m.holding = null;
    m.laid = by.length === 0 ? name : null;
    let lies = lyingAt(was);
    this.fallen.delete(name);
    // What has never lain anywhere can't be left where it lay.
    if (gone || at !== undefined || (lies.at === undefined && by.length === 0 && isPiece(name))) {
      const far = at === undefined ? Infinity : Math.hypot(at[0] - pose.x, at[1] - pose.height, at[2] - pose.z) / STEPS_PER_CM, isThere = at !== undefined && (this.alone || far < ARMS);
      lies = { at: isThere ? at : [footing.x, footing.height, footing.z, footing.turn], ...(isThere && goes !== undefined && by.length === 0 ? { goes } : {}) };
      if (lies.goes !== undefined) this.fallen.set(name, m.id);
    }
    // The nest's it was and the nest's it stays: it counts once, however often it is moved.
    this.change({ name, ...(by.length > 0 ? { by, ...(was?.for === undefined ? {} : { for: was.for }) } : {}), ...lies, ...(lies.at === undefined ? {} : keptIn(was)) }, teller);
    this.makeRoom(name);
  }

  /** What she let go of has come to rest. The host doesn't know the ground: it only sees to it that nothing rolls farther than it can have. If nobody says so, every phone goes by how it was let go of. */
  private onRests(m: Doer, name: string, at: WireSpot, teller = m as Member): void {
    const thing = this.moved.get(name);
    if (thing?.at === undefined || thing.goes === undefined || thing.by !== undefined || this.fallen.get(name) !== m.id || !(this.alone || couldRoll(thing.at, thing.goes, at))) return;
    this.fallen.delete(name);
    this.change({ name, at, lies: true, ...keptIn(thing) }, teller);
  }

  /**
   * What she has just laid down in the store of a nest is that nest's from now on. That it really is something to eat the
   * host has to take her phone's word for, as with all that lies about; that it is as small as a seed, and lies there, it can see.
   * What a piece of an animal is worth it knows.
   */
  private onDeliver(m: Doer, name: string, to: string, nowMs: number): void {
    if (sortOf(to) === 'insect') {
      this.onBrings(m, name, to, nowMs);
      return;
    }
    const thing = this.moved.get(name), place = placeOf(to, this.settings.nestDesign);
    if (isDead(m.life) || place === null || m.laid !== name || thing?.at === undefined || thing.by !== undefined || thing.in !== undefined || (thing.piece === undefined && addressOf(name)?.size !== CRUMBS)) return;
    if (Math.hypot(thing.at[0] / STEPS_PER_CM - place.wx, thing.at[2] / STEPS_PER_CM - place.wz) > place.within) return;
    m.laid = null;
    this.change({ name, ...lyingAt(thing), in: to });
    this.stocks(m, name, to, thing.piece?.worth, nowMs);
    const lies = [...this.moved.values()].filter((t) => t.in === to && t.by === undefined);
    for (const t of lies.slice(0, Math.max(0, lies.length - MOST_STORED))) this.change({ name: t.name });
    // What nestmates and guardians bring is the nest's, and has a limit. What a player brings stays.
    if (isMate(m.id) || isGuard(m.id)) for (const old of this.homes.brings(to, name)) {
      const t = this.moved.get(old);
      if (t?.in === to && t.by === undefined) this.change({ name: old });
    }
  }

  /** Food has come home, and everybody hears who brought it. `worth`: of a piece of meat, points. Left out: a seed. */
  private stocks(m: Doer, name: string, to: string, worth: number | undefined, nowMs: number): void {
    this.wasEaten(this.keeper.stock.add(to, worth ?? foods.delivered * ANT_KINDS[m.ant].harvests, this.worldMs(nowMs)));
    this.hasHappened({ what: 'delivered', who: m.id, thing: name, to }, undefined, nowMs);
    this.mustSave += 1;
  }

  /** One who helps a player has laid a piece of meat before an animal that sleeps, or something that rots on the ground. That it is no pebble only the phone that walks her can tell. */
  private onBrings(m: Doer, name: string, to: string, nowMs: number): void {
    const thing = this.moved.get(name), by = this.byId(m.id) ?? this.goesWith(m.id);
    if (isDead(m.life) || by === undefined || m.laid !== name || thing?.at === undefined || thing.by !== undefined || thing.in !== undefined) return;
    const [x, y, z] = thing.at, at = { x: x / STEPS_PER_CM, y: y / STEPS_PER_CM, z: z / STEPS_PER_CM };
    if (!this.knocks.brings(by.player, to, thing.piece === undefined ? { holds: 0 } : { of: thing.piece.of, holds: thing.piece.worth }, at, this.worldMs(nowMs))) return;
    m.laid = null;
    this.change({ name });
    this.mustSave += 1;
  }

  /** The last word on where this is, or that it is at home. The latest of them is the last in the list. */
  private keepOut(name: string, now: ThingState | undefined): void {
    const { moved, loose } = this;
    for (const [t, more] of [[moved.get(name), -1], [now, 1]] as const) {
      if (t === undefined || t.in !== undefined) continue;
      const square = squareOf(t);
      loose.set(square, (loose.get(square) ?? 0) + more);
      this.looseInAll += more;
    }
    moved.delete(name);
    if (now !== undefined) moved.set(name, now);
    else this.fallen.delete(name);
  }

  /** No more is remembered than there is room for, in the square where this one is and in all. What is in a store has a limit of its own. */
  private makeRoom(name: string): void {
    const latest = this.moved.get(name), square = latest === undefined ? NaN : squareOf(latest);
    const full = (): boolean => (this.loose.get(square) ?? 0) > MOST_MOVED;
    if (!full() && this.looseInAll <= MOST_MOVED_IN_ALL) return;
    for (const t of this.moved.values()) {
      if (t.by !== undefined || t.in !== undefined || t.off === true || (this.looseInAll <= MOST_MOVED_IN_ALL && squareOf(t) !== square)) continue;
      this.change({ name: t.name });
      if (!full() && this.looseInAll <= MOST_MOVED_IN_ALL) return;
    }
  }

  // ---------------------------------------------------------------------------
  // What dead animals leave behind
  // ---------------------------------------------------------------------------

  /** Where a dead animal lies, or null: nobody has said. */
  private liesAt(name: string): { readonly x: number; readonly z: number } | null {
    const line = this.carcasses.get(name)?.line;
    return line === undefined ? null : { x: line[0] / LINE_STEPS, z: line[2] / LINE_STEPS };
  }

  /** How one that was brought down lies, and how far a worm's tunnel is dug. In a room somebody near it says so, the first who does, and all others near hear it. */
  private onLeft(m: Member, ask: Extract<Ask, { ask: 'lies' | 'digs' }>, nowMs: number): void {
    if (!this.alone) {
      if (ask.ask === 'lies') this.onLies(m, ask.carcass, nowMs);
      else this.onDigs(m, ask.tunnel, nowMs);
      return;
    }
    if (ask.ask === 'digs') this.tunnel = ask.tunnel;
    else if (this.keeper.stock.has(ask.carcass.name, this.worldMs(nowMs))) this.carcasses.set(ask.carcass.name, ask.carcass);
    this.mustSave += 1;
  }

  private left(): Left<TunnelState> {
    return { carcasses: [...this.carcasses.values()].filter((c) => this.keeper.stock.has(c.name, this.worldNow())), tunnel: this.tunnel };
  }

  /** The same, of it what is near her. */
  private leftNear(m: Member): Left<TunnelState> {
    const { carcasses, tunnel } = this.left();
    return this.alone ? { carcasses, tunnel } : { carcasses: carcasses.filter(({ name }) => this.isNearSeat(m, name)), tunnel: this.tunnelNear(m) };
  }

  /** Of all that worms have dug here that one nearest to her, as far as anybody hears of one. */
  private tunnelNear(m: Member): TunnelState | null {
    let best: TunnelState | null = null, least = HEARD_WITHIN;
    for (const tunnel of this.dug.size > 0 ? this.dug.values() : this.tunnel === null ? [] : [this.tunnel]) {
      const far = this.toMember(m, tunnel.line[0] / LINE_STEPS, tunnel.line[2] / LINE_STEPS);
      if (far >= least) continue;
      least = far;
      best = tunnel;
    }
    return best;
  }

  /** Now and then: an animal nothing is left of is forgotten, a piece that has lain about for too long is gone, and somebody new has come for one that was brought down long enough ago. */
  private spoil(nowMs: number): void {
    if (nowMs - this.tidiedAt < TIDY_MS) return;
    this.tidiedAt = nowMs;
    const worldMs = this.worldMs(nowMs);
    this.tamer.tidy(worldMs);
    for (const name of [...this.lay.keys()]) if (!this.keeper.stock.has(name, worldMs)) this.lay.delete(name);
    for (const name of [...this.carcasses.keys()]) if (!this.keeper.stock.has(name, worldMs)) this.carcasses.delete(name);
    for (const { name, piece, by, in: stored } of [...this.moved.values()]) if (piece !== undefined && by === undefined && stored === undefined && worldMs - (piece.cut ?? 0) > HARVEST.lasts * 60_000) this.change({ name });
    // Not while anything is left of the one before: it goes by the same name.
    const fresh = this.wild.renew(worldMs, (name) => this.keeper.stock.has(name, worldMs));
    if (fresh.length > 0) this.seatsAre(fresh, nowMs);
  }

  // ---------------------------------------------------------------------------
  // The wild ones
  // ---------------------------------------------------------------------------

  /** This very one, for whatever is remembered of it apart from whoever comes after it in the same seat. */
  private which(name: string): string {
    return oneOf(name, this.wild.generationOf(name));
  }

  /** What has happened to some of them, to whoever is near or only to one phone. */
  private tellSeats(seats: readonly Seat[], only?: Connection): void {
    for (const link of only === undefined ? this.links : [only]) {
      const m = link.member, all = m === null ? [] : this.alone || only !== undefined ? seats : seats.filter(({ name }) => this.isNearSeat(m, name));
      for (let i = 0; i < all.length; i += SEATS_AT_ONCE) link.port.send({ kind: 'wild', seats: all.slice(i, i + SEATS_AT_ONCE) });
    }
  }

  /** The same of a spider's web. */
  private tellWeb(web: WebState, only?: Connection): void {
    for (const link of only === undefined ? this.links : [only]) if (link.member !== null && (this.alone || this.isNearSeat(link.member, web.name))) link.port.send({ kind: 'web', web });
  }

  /** Something has changed about whoever sits in these seats. If one of them is a spider with a web, nobody mends that while she is dead. */
  private seatsAre(seats: readonly Seat[], nowMs: number): void {
    this.tellSeats(seats);
    for (const { name, dead } of seats) {
      const web = spins(name) ? this.webs.sits(name, dead !== true, this.worldMs(nowMs), this.settings) : null;
      if (web === null) continue;
      this.tellWeb(web);
      // Whoever comes builds all of it anew.
      if (dead !== true) this.nets.over(name);
    }
    this.soon();
  }

  /** Threads of a web have torn. Which hold somebody and which are through only her phone sees; here it is written down, for the save and for how she mends it. */
  private onWeb(m: Member, { web, torn }: Ask & { readonly ask: 'web' }, nowMs: number): void {
    if (!spins(web) || (!this.alone && !this.isBySeat(m, web))) return;
    const worldMs = this.worldMs(nowMs), state = this.alone ? undefined : this.webs.of(web), told = new Set(torn);
    // With several in it each phone says what it has seen tear: what another one has said a moment ago is torn as well.
    const before = state === undefined ? [] : mendedBy(state, worldMs, this.settings).torn.filter((thread) => !told.has(thread));
    this.tellWeb(this.webs.tears(web, before.length === 0 ? torn : [...torn, ...before], worldMs));
    this.nets.torn(web, torn);
    this.soon();
  }

  /** What goes on in a web just now, from a phone near it. All others near hear it. */
  private onSnare(m: Member, raw: unknown, nowMs: number): void {
    const word = this.alone || !m.placed || isIn(m.profile) ? null : readWord(raw);
    if (word === null || !spins(word.web) || !this.isBySeat(m, word.web) || this.toNet(m, word) > BEASTS_WITHIN) return;
    if (!this.nets.has(word.web)) {
      // Whoever is near has to be there to hear the first word as well.
      this.nets.opens(word, nowMs);
      this.mindNets(nowMs);
    }
    const news = this.nets.hears(word, { id: m.id, spider: this.herd.walkerOf(word.web), walks: (who) => who === m.id || (sortOf(who) === 'insect' || sortOf(who) === 'own' ? this.herd.walkerOf(who) === m.id : this.walkerOf(who)?.id === m.id) }, nowMs);
    if (news !== null) this.tellNet(news, m);
  }

  private tellNet(word: WebWord, but?: Member): void {
    for (const { member, nets, port } of this.links) if (member !== null && member !== but && nets.has(word.web)) port.send({ kind: 'snare', word: packWord(word) });
  }

  /** cm from a web to her, or to the animal she goes about as. */
  private toNet({ id, pose }: Member, net: Parameters<typeof farFrom>[0]): number {
    const far = farFrom(net, pose.x / STEPS_PER_CM, pose.z / STEPS_PER_CM), spot = this.reins.spotOf(id);
    return spot === null ? far : Math.min(far, farFrom(net, spot.x, spot.z));
  }

  /** Whoever has come near one hears all there is to say of it, and from then on whatever is new. */
  private mindNets(nowMs: number): void {
    const near = new Set<Net>();
    for (const { member: m, nets, port } of this.links) {
      if (m === null || !m.placed || isIn(m.profile)) continue;
      for (const net of this.nets.values()) {
        const isNear = this.toNet(m, net) < BEASTS_WITHIN * (nets.has(net.web) ? 1.1 : 1);
        if (isNear) near.add(net);
        if (isNear === nets.has(net.web)) continue;
        if (isNear) {
          nets.add(net.web);
          port.send({ kind: 'snare', word: packWord(this.nets.whole(net)) });
        } else nets.delete(net.web);
      }
      for (const web of nets) if (!this.nets.has(web)) nets.delete(web);
    }
    this.nets.step(nowMs, (net) => near.has(net));
  }

  /** Something a spider had hung away lies there now, as a piece of meat. How big that is goes by what it was. */
  private onSteals(m: Member, { web, what, at }: Ask & { readonly ask: 'steals' }, nowMs: number): void {
    if (!spins(web) || isDead(m.life)) return;
    if (!this.alone) {
      // What hangs there hangs there for everybody, and only one can have it.
      const which = `${web}>${what}`, worldMs = this.worldMs(nowMs);
      if (!this.isBySeat(m, web) || worldMs - (this.stolen.get(which) ?? -Infinity) < STOLEN_FOR || Math.hypot(at[0] - m.pose.x, at[2] - m.pose.z) > ARMS * STEPS_PER_CM) return;
      this.stolen.set(which, worldMs);
      this.nets.stolen(web, what);
      for (const [old, when] of this.stolen) if (worldMs - when >= STOLEN_FOR) this.stolen.delete(old);
    }
    const mg = Math.round(bodyOfPrey(what, this.wild, this.settings).weighs * SNARE.steal * 100) / 100, name = pieceName((this.pieces += 1));
    this.change({ name, at, piece: { of: insectParts(what)?.species ?? ANT, mg, worth: Math.round(mg * HARVEST.perMg * 100) / 100, cut: Math.round(this.worldMs(nowMs)) } }, m);
    this.makeRoom(name);
    this.mustSave += 1;
  }

  /** So many points were bitten off one, as far as the host has seen it. Of one that is dead or down in the ground nobody bites anything off. In a room it is dead as soon as nothing is left of it; in a world of one's own her phone says so. */
  private bittenOff(name: string, points: number, nowMs: number, by?: Member): void {
    const worldMs = this.worldMs(nowMs);
    if (!(points > 0) || !this.wild.isIn(name, worldMs) || this.knocks.drowsy.isUnclaimed(name)) return;
    if (by !== undefined) this.knocks.defends(by.player, name, points, worldMs);
    const before = this.wild.leftOf(name, worldMs), who = this.alone ? null : this.wild.who(name, this.settings);
    if (who !== null && before * (statsOf(who).health ?? Infinity) - points <= 1e-6) {
      this.isFelled(name, who, by, nowMs);
      return;
    }
    if (who !== null) this.hurtNow.add(name);
    this.wild.hurt(name, points, worldMs, this.settings, !this.alone);
    this.knocks.hurt(name, before - this.wild.leftOf(name, worldMs), worldMs);
    // It trusts whoever has done that, or whose helpers have, a good deal less.
    if (by !== undefined && canBeWon(insectParts(name)?.species ?? '')) this.tamer.bitten(name, this.wild.generationOf(name), by.player, worldMs);
  }

  /** It trusts her, or she has stroked it long enough: she is asked first, and then the others who have fed it (`knock/claim.ts`). */
  private tamesInPeace(her: Member, it: Being, well: number, worldMs: number): true {
    const { name, generation } = it, others = this.tamer.book.list(worldMs).filter((t) => t.name === name && t.generation === generation && t.by !== undefined && t.by !== her.player && t.trust > 0).sort((a, b) => b.trust - a.trust);
    const parts: readonly Part[] = [{ who: her.player, food: needOf(it.species, it.level), since: 0 }, ...others.map((t, i) => ({ who: t.by as string, food: t.trust, since: i + 1 }))];
    this.knocks.tames(it, { name, generation, torpor: 0, at: worldMs, doses: [], spot: this.herd.placeOf(name) ?? placeIn(her) }, well, parts, worldMs);
    return true;
  }

  /** Several have tamed it together: everybody who has done enough of it gets something for that, whoever claims it. */
  private thanks(it: Being, parts: readonly Part[]): void {
    const { least, xp, plain } = OWNING.helps, pool = (xpOf(it) || plain) * xp;
    if (parts.length < 2) return;
    for (const [who, share] of sharesOf(parts)) {
      const her = this.members.get(who), hers = Math.round(pool * share);
      if (her === undefined || her.seat < 0 || share < least - 1e-9 || hers <= 0) continue;
      this.keeper.reward(her, hers, 0);
      her.link?.port.send({ kind: 'no', words: `You helped to tame the ${CREATURES[it.species].name.toLowerCase()}: ${hers} XP` });
      this.mustSave += 1;
    }
  }

  /** The player this one goes with just now: a guardian, or a nestmate who was told something. */
  private goesWith(who: string): Member | undefined {
    return this.byId(guardPartsOf(who)?.owner ?? this.homes.mate(who)?.told?.by ?? '');
  }

  // ---- Those that are somebody's own (`tame/`) ----------------------------------------------------------

  private onOwn(m: Member, ask: Ask & { readonly ask: 'feeds' | 'names' | 'frees' | 'train' | 'walked' }, nowMs: number): void {
    const worldMs = this.worldMs(nowMs), { tamer } = this;
    if (isIn(m.profile) || (!this.alone && ask.ask === 'feeds' && !this.isBeside(m, ask.who))) return;
    if (ask.ask === 'walked') {
      tamer.walked(m, ask.all);
      return;
    }
    if (this.knocks.drowsy.isUnclaimed(ask.who)) return m.link?.port.send({ kind: 'no', words: `${UNCLAIMED}. Claim it on its card` });
    if (ask.ask === 'train') {
      const why = 'anew' in ask ? tamer.anew(m, ask.who, worldMs) : 'way' in ask ? tamer.spreads(m, ask.who, ask.way, worldMs) : tamer.trains(m, ask.who, ask.on, worldMs);
      if (why !== '') m.link?.port.send({ kind: 'no', words: why });
      else this.mustSave += 1;
      return;
    }
    // Let go for good, it leaves behind what it carried.
    const leaver = ask.ask === 'frees' ? tamer.allows(m, ask.who, 'free', worldMs) : null;
    if (leaver !== null && (leaver.bag?.length ?? 0) > 0) {
      const { x, y, z } = leaver.at ?? placeIn(m);
      this.falls(this.bags.sheds(leaver), spotIn(x, y, z), m);
    }
    if (ask.ask === 'names' ? !tamer.names(m, ask.who, safeName(ask.name), worldMs) : ask.ask === 'frees' ? !tamer.frees(m, ask.who, worldMs) : !tamer.feeds(m, ask, worldMs)) return;
    if (ask.ask === 'feeds') this.tellLife(m);
    // A meal that went well was taken from somebody who came close in peace.
    if (ask.ask === 'feeds' && ask.well) this.quests.did(m, 'tend');
    this.mustSave += 1;
  }

  /** The id everybody may know of whoever goes by this one of her own. */
  private readonly idOf = (player: string): string | undefined => this.members.get(player)?.id;

  private hereAs({ id, player, name, pose: { x, height, z } }: Member): Here {
    return { id, player, name, at: v3(x / STEPS_PER_CM, height / STEPS_PER_CM, z / STEPS_PER_CM) };
  }

  /** What is hers she shares, or she asks for what is somebody else's. Alone there is nobody. */
  private onShared(m: Member, ask: OwnAsk, nowMs: number): void {
    if (!this.alone && m.placed && !isIn(m.profile)) this.lender.hears(this.hereAs(m), ask, this.worldMs(nowMs));
  }

  // ---- Who is on an animal, and who goes about as one (`control/`) ----------------------------------------

  private readonly reins = new Reins();

  private onRides(m: Member, ask: Ask & { readonly ask: 'rides' }, nowMs: number): void {
    if (ask.on === null) return this.getsOff(m, '');
    const { on, how, sits } = ask, worldMs = this.worldMs(nowMs), r = this.tamer.find(on), was = this.reins.of(m.id), other = this.reins.on(on), at = this.herd.placeOf(on) ?? r?.at, says = (words: string): void => m.link?.port.send({ kind: 'no', words });
    if (r === null || at === undefined || isDead(m.life) || !m.placed || isIn(m.profile) || (was?.on === on && was.how === how)) return;
    const her = placeIn(m), why = this.isHeldAt(m) ? 'Something holds you' : whyNotRide({
      how, kind: antOf(m).kind, species: r.species, size: r.size, name: r.name, length: bodyLength(antOf(m), this.settings), far: Math.hypot(at.x - her.x, at.y - her.y, at.z - her.z), isDown: !isUp(r),
      may: this.tamer.allows(m, on, NEEDS[how].right, worldMs) !== null, by: other === null || other.by.id === m.id ? null : this.byId(other.by.id)?.name ?? 'Somebody', settings: this.settings,
    });
    if (why !== '') return says(why);
    if (was !== null) this.getsOff(m, '');
    const led = this.tamer.walkerOf(r) === m.player;
    const rein = this.reins.begins(m, on, how, led, at, nowMs, this.boards(m, r, how, sits, Math.hypot(at.x - her.x, at.y - her.y, at.z - her.z), worldMs));
    if (!led) this.lender.takes(m, r, worldMs);
    this.tellRides(m.id, toldOf(rein));
  }

  /** She says that her ant stands on it. That can be, if the two are in one place: then she goes along on it, or, being a Flyer, gets down. Else she follows. Nobody is refused for weight, length or number (Joshua, 2027-01-01). */
  private boards(m: Member, { id, species }: Recruited, how: How, sits: Boards | undefined, far: number, worldMs: number): Sits | null {
    if (sits === undefined || how !== 'steer' || !hasParts(species) || !canBoard(species, sits) || (!this.alone && far > this.longOf(id) * 2 + RIDE.host.apart)) return null;
    return { from: sits.from, to: ridesAny(antOf(m).kind) ? sits.to : null, since: worldMs };
  }

  /** She has come down from it, or off it. */
  private onSlips(m: Member, on: string): void {
    const rein = this.reins.of(m.id);
    if (rein === null || rein.on !== on || rein.sits === null) return;
    rein.sits = null;
    this.tellRides(m.id, toldOf(rein));
  }

  /** She has climbed onto an animal, somebody's or a wild one, and is there on it, or no longer. Whoever says she dangles by her jaws has to have been let take hold (`Referee.ts`). That is told to whoever is near, and as long as it lasts she goes as fast as that goes. */
  private onStands(m: Member, now: StandsOn | null, nowMs: number): void {
    const species = now === null ? '' : this.tamer.find(now.on)?.species ?? insectParts(now.on)?.species ?? '', at = now === null ? null : this.herd.placeOf(now.on), her = placeIn(m);
    const isOn = now !== null && (now.how !== 'jaws' || this.referee.heldBy(m.id)?.on === now.on) && m.placed && !isDead(m.life) && this.reins.of(m.id)?.on !== now.on && hasParts(species) && canStand(species, now) && at !== null && Math.hypot(at.x - her.x, at.y - her.y, at.z - her.z) <= this.longOf(now.on) * 2 + RIDE.host.apart;
    if (!isOn && !this.standing.has(m.id)) return;
    if (isOn) this.standing.set(m.id, { on: now.on, at: nowMs });
    else this.stepsOff(m.id, nowMs);
    for (const { member, port } of this.links) if (member !== null && member !== m && !isApart(member, m) && this.toMember(member, her.x, her.z) < HEARD_WITHIN) port.send({ kind: 'stands', who: m.id, now: isOn ? now : null });
  }
  private readonly standing = new Map<string, { readonly on: string; readonly at: number }>();

  /** The animal that takes her along just now: one she rides, or one she stands on. */
  private takenBy(id: string, nowMs: number): string | null {
    const rides = this.reins.underOf(id), stands = this.standing.get(id);
    if (rides !== null || stands === undefined) return rides;
    const at = this.herd.placeOf(stands.on), m = this.byId(id);
    if (m !== undefined && at !== null && nowMs - stands.at <= RIDE.stands.forgets * 1000 && this.toMember(m, at.x, at.z) <= RIDE.host.apart) return stands.on;
    // She has gone off it, or it is gone, whether that has been said or not.
    this.stepsOff(id, nowMs);
    return null;
  }

  private stepsOff(id: string, nowMs: number): void {
    if (this.standing.delete(id)) this.steppedOff.set(id, nowMs);
  }
  /** When somebody was last on an animal that took her along. As long as she is in the air after that, she may go on as fast as it went (`Holds.goes`). */
  private readonly steppedOff = new Map<string, number>();

  /** The animal she goes about as is to take up her own ant, or to put her down. Nobody else's ant, so far: there is no asking her yet whether she wants to. */
  private onHolds(m: Member, { on, who }: Ask & { readonly ask: 'holds' }): void {
    const rein = this.reins.of(m.id), r = this.tamer.find(on), says = (words: string): void => m.link?.port.send({ kind: 'no', words });
    if (rein === null || rein.on !== on || rein.how !== 'steer' || r === null) return;
    if (who === null) {
      if (rein.jaws === null) return;
      rein.jaws = null;
      return this.tellRides(m.id, toldOf(rein));
    }
    if (who !== m.id) return says('That isn’t your ant');
    if (rein.sits !== null) return says(`Your ant rides on ${r.name} already`);
    if (rein.jaws !== null || !m.placed || isDead(m.life)) return;
    const mg = this.weighsNow(m), why = whyNotHold({ it: r, mg, settings: this.settings, kept: this.isHeldAt(m) ? 'Something holds your ant' : '', isFull: false });
    if (why !== '') return says(why);
    // In a world of her own the two are on the same phone, and that has looked.
    const at = this.alone ? null : this.herd.placeOf(on), her = placeIn(m);
    if (at !== null && !isNearEnough(apartFrom({ at: { wx: at.x, wz: at.z }, height: at.y, heading: Math.atan2(her.x - at.x, her.z - at.z), long: this.longOf(on) }, { at: { wx: her.x, wz: her.z }, height: her.y }), HOLD.nears)) return says(`Get ${r.name} closer to your ant`);
    rein.jaws = m.id;
    this.tellRides(m.id, toldOf(rein));
  }

  /** What an ant weighs with all she has on her, mg. Something in her jaws counts as the most she could have there: how heavy a thing is the host doesn't know. */
  private weighsNow(m: Member): number {
    return antWeighs(antOf(m), mgOf(m.life.bag), m.holding === null ? 0 : mostFor(antOf(m), this.settings), this.settings);
  }

  /** A web has her, or an animal's jaws do. */
  private isHeldAt(m: Member): boolean {
    if (this.nets.hangsAt(m.id) !== null) return true;
    for (const { now } of this.herd.values()) if (now.holds && now.after === m.id) return true;
    return false;
  }

  private tellRides(who: string, now: Rides | null): void {
    for (const link of this.links) if (link.member !== null) link.port.send({ kind: 'rides', who, now });
  }

  /** She is on her own feet again, or back in her own ant. `words`: why, if it wasn't her wish. `lost`: her phone is gone, and can't say any more where she stands: right beside it. */
  private getsOff(m: Member, words: string, lost = false): void {
    const rein = this.reins.ends(m.id);
    if (rein === null) return;
    const { on, how, led, jaws, sits } = rein, r = this.tamer.find(on), at = this.herd.placeOf(on);
    if (lost && (how === 'ride' || jaws === m.id || sits !== null) && at !== null) {
      const aside = Math.round(this.longOf(on) * RIDE.off.beside * STEPS_PER_CM);
      m.pose.x = Math.round(at.x * STEPS_PER_CM) + aside;
      m.pose.z = Math.round(at.z * STEPS_PER_CM);
      m.pose.height = Math.round(at.y * STEPS_PER_CM);
      copyWirePose(m.footing, m.pose);
      this.isPut(m);
    }
    this.tellRides(m.id, null);
    if (!led && r !== null) this.lender.lets(m, r, this.worldMs(this.steppedAt));
    if (words !== '') m.link?.port.send({ kind: 'no', words });
  }

  /** Her phone is silent: in a pocket, or out of reach. Nobody sees an animal then that this phone walks, and she would hang there where its back was. She stands on the ground for the others until something is heard of her. */
  private setsDown(m: Member, y: number): void {
    const height = Math.round(y * STEPS_PER_CM);
    if (m.pose.height <= height) return;
    m.pose.height = height;
    this.isPut(m);
  }

  /** The host has put her there while her phone says nothing. As of now: with the time of her last word the others would take it for old. */
  private isPut(m: Member): void {
    m.pose.speed = 0;
    m.stamp = Math.max(m.stamp + 1, this.steppedAt);
    this.poseVersion += 1;
    m.version = this.poseVersion;
  }

  /** cm over the ground from there to her, or to the animal she goes about as, whichever is nearer. Everything that is told, or asked, of what is near somebody goes by this. */
  private toMember({ id, pose }: Member, x: number, z: number): number {
    const far = Math.hypot(pose.x / STEPS_PER_CM - x, pose.z / STEPS_PER_CM - z), spot = this.reins.spotOf(id);
    return spot === null ? far : Math.min(far, Math.hypot(spot.x - x, spot.z - z));
  }

  /** Is it that far from her own ant, how high it is counted? */
  private isBeyond({ pose }: Member, { x, y, z }: Vec3, far: number): boolean {
    return Math.hypot(x - pose.x / STEPS_PER_CM, y - pose.height / STEPS_PER_CM, z - pose.z / STEPS_PER_CM) > far;
  }

  /** Round where she is told of what lies about. That is a wide round, and as long as both are well within it the one round her own ant does for the two. Beyond that it is where the player looks. */
  private centreOf({ id, pose }: Pick<Member, 'id' | 'pose'>): { readonly x: number; readonly z: number } {
    const x = pose.x / STEPS_PER_CM, z = pose.z / STEPS_PER_CM, spot = this.reins.spotOf(id);
    return spot !== null && Math.hypot(spot.x - x, spot.z - z) > HEARD_WITHIN / 2 ? spot : { x, z };
  }

  /** Her phone says where the animal is that she goes about as. */
  private goesAs(m: Member, all: readonly Walked[], nowMs: number): void {
    const rein = this.reins.of(m.id), w = rein?.how === 'steer' ? all.find(({ name }) => name === rein.on) : undefined;
    if (rein === null || w === undefined) return;
    const species = this.tamer.find(rein.on)?.species ?? '';
    this.reins.moves(rein, v3(w.x / STEPS_PER_CM, w.height / STEPS_PER_CM, w.z / STEPS_PER_CM), isFlier(species) ? RIDE.host.flies : RIDE.host.fastest, nowMs);
  }

  /** As long as it lasts: is it still so that she can? */
  private mindReins(nowMs: number): void {
    for (const rein of this.reins.list()) {
      const { by, on, how, jaws, sits } = rein, m = this.byId(by.id), r = this.tamer.find(on), at = this.herd.placeOf(on) ?? r?.at;
      if (m === undefined) {
        this.reins.ends(by.id);
        this.tellRides(by.id, null);
      } else if (m.link === null || !m.placed || isDead(m.life) || isIn(m.profile)) this.getsOff(m, '');
      else if (r === null) this.getsOff(m, 'Its owner has released it');
      else if (!isUp(r)) this.getsOff(m, `${r.name} can’t go on`);
      // What is somebody's goes with her when she leaves.
      else if ((this.members.get(r.owner)?.seat ?? -1) < 0) this.getsOff(m, `${this.members.get(r.owner)?.name ?? 'Its owner'} has left, and ${r.name} with them`);
      else if (this.tamer.allows(m, on, NEEDS[how].right, this.worldMs(nowMs)) === null) this.getsOff(m, this.lender.hasHeard(m.id, on) ? '' : `You may not ${how === 'ride' ? 'ride' : 'control'} ${r.name} any more`);
      else if (how === 'steer' && at !== undefined && this.isBeyond(m, at, RIDE.steer.far + RIDE.host.apart)) this.getsOff(m, `${r.name} was too far from your ant`);
      else if (this.reins.underOf(m.id) !== null && at !== undefined && nowMs - m.link.heardAt > IN_TOUCH_MS) this.setsDown(m, at.y);
      // Other jaws have torn her out of it, or she has got into a web.
      else if ((jaws === m.id || sits !== null) && this.isHeldAt(m)) {
        rein.jaws = rein.sits = null;
        this.tellRides(m.id, toldOf(rein));
      }
    }
  }

  // ---- Bags (`bag/`) -----------------------------------------------------------------------------------

  private readonly bags = new Bags({
    settings: () => this.settings,
    own: (player, id, what) => {
      const her = this.members.get(player), one = her === undefined ? null : this.tamer.allows(her, id, what, this.worldMs(this.steppedAt));
      if (one === null || her === undefined || !isUp(one)) return 'It can’t take anything just now';
      const at = placeIn(her), there = one.at;
      return there !== undefined && Math.hypot(there.x - at.x, there.y - at.y, there.z - at.z) > BAG.reach + NEARLY ? `Get closer to ${one.name}` : one;
    },
    atNest: (player, nest) => {
      const her = this.members.get(player), site = siteOf(nest);
      if (her === undefined || site === null || (isIn(her.profile) ? !isSchool(nest) : her.life.home !== nest)) return 'That isn’t your nest';
      const at = spotOf(her);
      if (isSchool(nest)) {
        const { at: store, wide } = roomIn('food');
        return Math.hypot(at.wx - store.wx, at.wz - store.wz) > wide + NEARLY ? 'Go to the food store for that' : '';
      }
      return Math.hypot(at.wx - site.at.wx, at.wz - site.at.wz) > BAG.near + NEARLY ? 'Go to your nest for that' : '';
    },
    room: (one) => {
      const rein = this.reins.on(one.id), her = rein?.jaws == null ? undefined : this.byId(rein.jaws);
      return her === undefined ? Infinity : roomBeside(one, this.weighsNow(her), this.settings);
    },
    tellOwn: (one) => this.tamer.tellOf(one.owner, new Set([one.id]), this.worldMs(this.steppedAt)),
    tellStore: (nest) => {
      for (const { member } of this.links) if (member?.life.home === nest) this.tellStore(member);
    },
    feeds: (player, { name, piece }, nest) => {
      const her = this.members.get(player);
      if (her === undefined || (piece === undefined && addressOf(name)?.size !== CRUMBS)) return false;
      // The seed is eaten: it lies nowhere any more, and what grew it grows another one there.
      if (piece === undefined) this.change({ name }, her);
      this.stocks(her, name, nest, piece?.worth, this.steppedAt);
      this.quests.stowed(her);
      return true;
    },
    no: (player, words) => this.members.get(player)?.link?.port.send({ kind: 'no', words }),
  });

  private tellStore({ link, life: { home } }: Member): void {
    if (home !== null && !isSchool(home)) link?.port.send({ kind: 'stored', nest: home, bag: this.bags.storeOf(home) });
  }

  /** She puts something into her bag or takes it out, or gives it to one of hers or into the store. */
  private onBag(m: Member, ask: Ask & { readonly ask: 'bag' }): void {
    if (isDead(m.life) || !m.placed) return;
    const { bags } = this, spare = ask.does === 'in' && isLoose(ask.thing) ? spareSeed(this.moved) : undefined, no = (words: string): void => m.link?.port.send({ kind: 'no', words });
    if (ask.does === 'in' || ask.does === 'lays') {
      const { thing: name, look } = ask, now = this.moved.get(name), isHeld = m.holding === name && now?.by?.length === 1;
      if (!isHeld && (ask.does === 'lays' || m.holding !== null || now?.by !== undefined || now?.in !== undefined || !this.canReach(m, name, now))) {
        m.link?.around.putRight(now ?? { name, n: this.changes });
        return;
      }
      if (spare === null) return no('Leave some for the others');
      const piece = now?.piece, item: Item = { ...(spare ?? { name }), look: piece === undefined ? look : LOOK.meat, mg: piece?.mg ?? spare?.mg ?? ask.mg, ...(piece === undefined ? {} : { piece }) }, her = this.bearer(m);
      const why = ask.does === 'in' ? bags.puts(her, item) : bags.lays(her, item, ask.with);
      if (why !== null) return no(why);
      if (isHeld) m.holding = null;
      this.change(piece === undefined && !(ask.does === 'lays' && isFood(look) && ask.with.startsWith('n:')) ? { name, off: true } : { name }, m);
      if (spare !== undefined) this.change({ name: spare.name, off: true }, m);
      if (ask.does === 'in') this.quests.collected(m);
    } else if (ask.does === 'out') {
      const one = ask.with === undefined ? null : this.tamer.allows(m, ask.with, 'withdraw', this.worldMs(this.steppedAt));
      this.falls(ask.with === undefined ? bags.takes(this.bearer(m), ask.names) : one === null || !isUp(one) ? [] : bags.sheds(one, ask.names), ask.at, m);
    } else if (!bags.moves(this.bearer(m), ask.names, ask.with, ask.does === 'takes')) return;
    this.tellLife(m);
    this.mustSave += 1;
  }

  private bearer(m: Member): Bearer {
    return { player: m.player, life: m.life, ant: antOf(m) };
  }

  /** What was in a bag lies there now, one beside the other. */
  private falls(items: readonly Item[], [x, y, z, turn]: WireSpot, her?: Member): void {
    for (const [i, { name, piece }] of items.entries()) {
      const way = i * 2.4, far = i === 0 ? 0 : BAG.drops * Math.sqrt(i / 6) * STEPS_PER_CM;
      this.change({ name, at: [Math.round(x + Math.cos(way) * far), y, Math.round(z + Math.sin(way) * far), turn], ...(piece === undefined ? {} : { piece: { ...piece, cut: Math.round(this.worldMs(this.steppedAt)) } }) }, her);
      this.makeRoom(name);
    }
  }

  /** She gives of what is in her reserve: to those at home, or a nestmate or a guardian right before her. */
  private onGives(m: Member, what: CropKind, to: string, nowMs: number): void {
    const no = (words: string): void => m.link?.port.send({ kind: 'no', words });
    if (isDead(m.life) || !m.placed || isIn(m.profile)) return;
    if (inCrop(m.life, what) <= 0) return no('Your reserve stomach is empty');
    const site = siteOf(to);
    if (site !== null) {
      const at = spotOf(m);
      if (m.life.home !== to || isSchool(to) || Math.hypot(at.wx - site.at.wx, at.wz - site.at.wz) > BAG.near + NEARLY) return no('Go to your nest for that');
      this.wasEaten(this.keeper.stock.add(what === 'honeydew' ? to : poolOf(to), takeOut(m.life, what, Infinity), this.worldMs(nowMs)));
    } else {
      const other = this.homes.mate(to) ?? this.guardOf(to);
      if (other === undefined || isDead(other.life)) return;
      const a = placeIn(m), b = placeIn(other), bar = BAR_OF[what], most = mostOf(other.life, bar);
      if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > BAG.reach + NEARLY) return no('Get closer to her');
      const lacks = (1 - other.life[bar]) * most;
      if (lacks < 0.5) return no('She has had enough');
      const gives = takeOut(m.life, what, lacks);
      other.life[bar] = Math.min(1, other.life[bar] + gives / most);
      this.tellHow(other);
    }
    this.tellLife(m);
    this.mustSave += 1;
  }

  /** What one that slept hadn't eaten lies where it lay, in pieces. What came out of somebody's crop has run into the ground, and dead leaves are back among the others from the moment they were given. */
  private liesThere(bag: readonly Portion[], { x, y, z }: Vec3): void {
    const mg = Math.round((TORPOR.food.portion / HARVEST.perMg) * 100) / 100, all = bag.flatMap(({ of, many }) => (of === OF_CROP || of === OF_LITTER ? [] : Array.from({ length: many }, () => of)));
    for (const [i, of] of all.entries()) {
      const name = pieceName((this.pieces += 1)), turn = i * 2.4, far = 1.2 + 0.25 * i;
      this.change({ name, at: spotIn(x + Math.cos(turn) * far, y, z + Math.sin(turn) * far), piece: { of, mg, worth: TORPOR.food.portion, cut: Math.round(this.worldMs(this.steppedAt)) } });
      this.makeRoom(name);
    }
  }

  /** She lays something before one that sleeps, or calms it. */
  private onKnock(m: Member, ask: Ask & { readonly ask: 'knock' }, nowMs: number): void {
    if (isDead(m.life) || !m.placed || isIn(m.profile)) return;
    const worldMs = this.worldMs(nowMs), her = { player: m.player, at: placeIn(m) };
    if (ask.does === 'lies') {
      if (!this.alone && this.herd.walkerOf(ask.who) !== m.id) return;
      if (this.knocks.lies(ask.who, ask.generation, v3(ask.x, ask.y, ask.z), worldMs)) this.mustSave += 1;
      return;
    }
    if (ask.does === 'claim' || ask.does === 'pass') {
      if (!this.alone && this.knocks.claims(m.player, ask.who, ask.generation, ask.does === 'claim', worldMs)) this.mustSave += 1;
      return;
    }
    if (ask.does === 'calm' ? !this.knocks.calms(her, antOf(m), ask.who, ask.generation, worldMs) : ask.does !== 'food' || !this.knocks.feeds(her, ask.who, ask.generation, ask.gives, worldMs)) return;
    if (ask.does === 'food') this.quests.did(m, 'fed');
    this.tellLife(m);
    this.mustSave += 1;
  }

  /** What of that name she has in her jaws, alone, or in her inventory, as food for somebody. */
  private inJaws({ holding, id, life }: Member, name: string): { readonly of?: string; readonly holds: number } | null {
    const thing = this.moved.get(name);
    const packed = life.bag?.find((item) => item.name === name);
    if (packed !== undefined) return packed.piece === undefined ? { holds: 0 } : { of: packed.piece.of, holds: packed.piece.worth };
    if (holding !== name || (thing?.by ?? []).some((h) => h.id !== id)) return null;
    return thing?.piece === undefined ? { holds: 0 } : { of: thing.piece.of, holds: thing.piece.worth };
  }

  /** And it has been eaten: a piece is no more, and what lay about is back where nature put it. */
  private isEaten(m: Member, name: string): void {
    if (this.bags.takes(this.bearer(m), [name]).length > 0) {
      this.change({ name }, m);
      return;
    }
    m.holding = null;
    this.change({ name }, m);
  }

  /** It lives, and nobody is at it any more. How it has got its strength back in its tunnel only her phone has seen. */
  private onLives(m: Member, { prey, generation = 0, left, gone: isAway }: Ask & { readonly ask: 'lives' }, nowMs: number): void {
    // Nobody gets away in her sleep, nor while she waits to be claimed.
    const worldMs = this.worldMs(nowMs), gone = isAway && !this.sleeps(prey, nowMs) && !this.knocks.drowsy.isUnclaimed(prey);
    // In a room others may be at it yet, and how much is left of it the host knows better.
    if (!this.alone) {
      this.referee.gone(prey, (who) => who === m.id || this.walkerOf(who) === m);
      // A worm has got away under the ground: whoever led it says so.
      if (gone && insectParts(prey)?.species === 'earthworm' && this.herd.walkerOf(prey) === m.id && generation === this.wild.generationOf(prey)) this.getsAway(prey, nowMs);
      return;
    }
    if (generation !== this.wild.generationOf(prey) || !this.wild.isIn(prey, worldMs) || this.wild.who(prey, this.settings) === null) return;
    // Whoever hung on it has come off it, and no phone says so for nestmates and guardians: they would go on biting it down there.
    this.referee.gone(prey);
    this.seatsAre([this.wild.lives(prey, left, gone, worldMs, this.settings)], nowMs);
  }

  /** One animal has brought down another, and hers can be the one or the other. A wild one's seat is empty as after any other kill, and nobody gets anything for it. Hers has no health left, and is back in its nest after a while. */
  private onPreyed(m: Member, ask: Ask & { readonly ask: 'preyed' }, nowMs: number): void {
    if (!this.alone) {
      this.onCatches(m, ask, nowMs);
      return;
    }
    const { by, prey, generation = 0 } = ask, worldMs = this.worldMs(nowMs), { tamer } = this, own = sortOf(by) === 'own' ? tamer.fighter(by, m.player) : null, hunts = own?.species ?? insectParts(by)?.species ?? '';
    if (!isHunter(hunts) || (own === null && !this.wild.isIn(by, worldMs))) return;
    if (sortOf(prey) === 'own') {
      // Those that are hers leave each other alone.
      if (own === null && tamer.caught(prey, worldMs)) this.mustSave += 1;
      return;
    }
    if (generation !== this.wild.generationOf(prey) || !this.wild.isIn(prey, worldMs) || this.wild.who(prey, this.settings) === null) return;
    this.referee.gone(prey);
    this.knocks.over(prey);
    this.tamer.over(prey, worldMs);
    this.seatsAre([this.wild.falls(prey, worldMs, this.settings)], nowMs);
  }

  // ---------------------------------------------------------------------------
  // Nestmates
  // ---------------------------------------------------------------------------

  /** Where they are, from the phone that walks them. False: it makes no sense. */
  private onMates(walker: Member | null, raw: Uint8Array, nowMs: number): boolean {
    const said = readMates(raw);
    if (said === null || walker === null) return said !== null;
    const { nest } = said, believed = this.homes.report(walker, nest, said.mates, this.worldMs(nowMs), this.alone ? null : this.settings);
    if (believed.length === 0) return true;
    const { wx, wz } = Household.placeOf(nest), all = new Map<string, Uint8Array>(), stamp = Math.min(nowMs, walker.clock.known ? walker.clock.toOurs(said.ms) : nowMs) - this.startedAt;
    for (const link of this.links) {
      const { member: m, nests } = link;
      if (m === null || m === walker) continue;
      if (isIn(m.profile) !== isSchool(nest) || this.toMember(m, wx, wz) > MATES_WITHIN) {
        nests.delete(nest);
        continue;
      }
      // Who has just come near is told of all of them, for those who stand still are not spoken of again.
      const whole = !nests.has(nest), key = whole ? 'whole' : 'new';
      nests.add(nest);
      const mates = whole ? [...this.homes.walked()].filter((o) => o.nest === nest && o.placed) : believed;
      const bytes = all.get(key) ?? writeMates(MATES_SEEN, nest, stamp, mates.map(({ n, doing, pose }): MateReport => ({ n, doing, pose })));
      all.set(key, bytes);
      link.port.send(bytes);
      if (whole) for (const o of mates) if ((o as Mate).holding !== null) this.seesWith(link, o as Mate, (o as Mate).holding as string);
    }
    return true;
  }

  /** What one of them does: only the phone that walks her may ask for it. */
  private onDeed(link: Connection, walker: Member, who: string, does: MateDeed, nowMs: number): void {
    const nestmate = this.homes.mate(who), worldMs = this.worldMs(nowMs), guard = guardPartsOf(who), mine = guard?.owner === walker.id ? walker.escort.guard(guard.n) : undefined;
    // Who lies beaten does nothing.
    const mate = mine !== undefined ? (mine.down === null ? mine : undefined) : nestmate !== undefined && this.homes.walkerOf(nestmate.nest) === walker ? nestmate : undefined;
    if (mate === undefined) return;
    if (does.kind === 'grab') this.onGrab(link, mate, does.name, does.hold);
    else if (does.kind === 'drop') this.letGo(mate, does.at, false, walker, does.goes);
    else if (does.ask.ask === 'rests') this.onRests(mate, does.ask.thing, does.ask.at, walker);
    else if (does.ask.ask === 'deliver') this.onDeliver(mate, does.ask.thing, does.ask.to, nowMs);
    else if (does.ask.ask === 'cut') this.onCut(link, mate, does.ask.from, does.ask.along, does.ask.hold, nowMs);
    else if (does.ask.ask === 'share') this.onShare(mate, does.ask.what, does.ask.to, worldMs);
    else if (does.ask.ask === 'ability') this.onHelper(who, mate, does.ask, nowMs);
    else if (does.ask.ask === 'eat' || does.ask.ask === 'drink') this.keeper.serve(mate, does.ask, nowMs, worldMs, (name) => this.isAt(mate, name), leavesOf(does.ask.from));
  }

  /** What she carries in her crop she gives to those at home: honeydew goes into the store, water into the pool beside it. */
  private onShare(mate: Mate | Guard, what: 'honeydew' | 'water', to: string, worldMs: number): void {
    const site = siteOf(to);
    if (site === null || isDead(mate.life)) return;
    const { at, wide } = roomOf(planOf(site, this.settings.nestDesign), 'food');
    if (Math.hypot(mate.pose.x / STEPS_PER_CM - site.at.wx - at.x, mate.pose.z / STEPS_PER_CM - site.at.wz - at.z) > wide) return;
    const gives = takeOut(mate.life, what, Infinity);
    if (gives <= 0) return;
    const into = what === 'honeydew' ? to : poolOf(to);
    if (foodOf(into) !== null && !isSchool(to)) this.wasEaten(this.keeper.stock.add(into, gives, worldMs));
    this.tellHow(mate);
  }

  /** Somebody calls. Those who are walked nearest to her hear it, and if nobody is, nobody can come. */
  private onCall(m: Member, { at, about }: Extract<PhoneMessage, { kind: 'call' }>): void {
    if (!isEquipped(m.life, 'call')) {
      m.link?.port.send({ kind: 'no', words: putAway('call') });
      return;
    }
    this.merits.called(doerOf(m.id), about === '' ? '' : this.which(about), this.steppedAt);
    let best: Member | null = null, least = HEARD_WITHIN;
    for (const { nest, walker } of this.homes.tended()) {
      const { wx, wz } = Household.placeOf(nest), far = Math.hypot(at.x - wx, at.z - wz);
      if (far >= least || isIn(m.profile) !== isSchool(nest)) continue;
      least = far;
      best = walker;
    }
    if (best === null) {
      this.quests.answered(m);
      m.link?.port.send({ kind: 'answer', now: { state: 'none', coming: 0, there: 0, seconds: 0 } });
    } else best.link?.port.send({ kind: 'called', call: { by: m.id, at, about } });
  }

  private onAnswer(walker: Member, { to, now }: Extract<PhoneMessage, { kind: 'answer' }>): void {
    const her = this.homes.walksFor(walker) === null ? undefined : this.byId(to);
    if (her === undefined) return;
    if (now.state !== 'coming') this.quests.answered(her);
    her.link?.port.send({ kind: 'answer', now });
  }

  // ---------------------------------------------------------------------------
  // Orders
  // ---------------------------------------------------------------------------

  private readonly commander = new Commander();

  /** One of them, as somebody who may be told something. */
  private hearerOf(who: string): Hearer | null {
    const guard = this.guardOf(who), mate = guard === undefined ? this.homes.mate(who) : undefined, a = guard ?? mate;
    if (a === undefined || !a.placed || isDead(a.life) || (guard !== undefined && (guard.leaves || guard.down !== null))) return null;
    const parts = guardPartsOf(who);
    const { holding, told } = a, by = holding === null ? [] : this.moved.get(holding)?.by ?? [];
    return {
      name: who, called: parts === null ? 'Nestmate' : calledBy(parts.owner, parts.n), kind: a.ant, group: guard === undefined ? 'colony' : 'guardians', told, lifts: mostFor(antOf(a), this.settings),
      carries: told !== null && holding !== null && this.helpsWith(a, holding) === told.by && !by.some(({ id }) => id === told.by), at: placeIn(a), tell: (now) => { a.told = now; },
    };
  }

  /** Those who have been told hear it from whichever phone walks them. */
  private tellOrders(all: readonly Hearer[], nowMs: number): void {
    for (const owner of new Set(all.flatMap(({ name }) => guardPartsOf(name)?.owner ?? []))) {
      const m = this.byId(owner);
      if (m !== undefined) this.tellGuards(m, nowMs);
    }
    const mates = all.flatMap(({ name }) => this.homes.mate(name) ?? []);
    for (const nest of new Set(mates.map((m) => m.nest))) this.homes.tell(mates.filter((m) => m.nest === nest));
  }

  /** She tells others what to do. Whom she may tell, and what comes of it, is said here and nowhere else (`orders/Commander.ts`). */
  private onOrder(m: Member, command: Command, nowMs: number): void {
    const say = (obeyed: Obeyed): void => m.link?.port.send({ kind: 'obeyed', obeyed });
    if (isDead(m.life) || !m.placed || isIn(m.profile)) return;
    const names = m.escort.guards.map((g) => g.id);
    for (const { nest, mates } of this.homes.tended()) if (!isSchool(nest)) names.push(...mates.map(({ id }) => id));
    const { order, aim } = command;
    const { obeyed, told } = this.commander.give(m.id, placeIn(m), command, [...names.flatMap((name) => this.hearerOf(name) ?? []), ...this.tamer.hearers(m, this.worldMs(nowMs))], nowMs, this.liftedNow(command));
    if (told.length > 0 && aim !== undefined && (order === 'attack' || order === 'knockout')) this.knocks.told(m.player, aim.name, order, this.worldMs(nowMs));
    this.tellOrders(told, nowMs);
    if (!this.alone) this.lender.obeyed(m, told.map(({ name }) => name), command, this.worldMs(nowMs));
    this.tamer.tellOwners(new Set(told.map(({ name }) => name)), this.worldMs(nowMs));
    say(obeyed);
    this.mustSave += told.length > 0 ? 1 : 0;
    // Somebody has heard her: that is what the lessons about the wheel and about carrying together ask for.
    const said = command.order ?? command.mode;
    if (said !== undefined && obeyed.guardians + obeyed.colony + obeyed.creatures > 0) this.quests.did(m, said);
  }

  /** Who has hold already of what is to be carried, and what they can lift. */
  private liftedNow({ order, aim }: Command): Lifted | undefined {
    const by = order === 'carry' && aim !== undefined ? this.moved.get(aim.name)?.by : undefined;
    return by === undefined ? undefined : { by: by.map(({ id }) => id), mg: by.reduce((sum, { ant, speciesId, grown = 1, carry = 0 }) => sum + mostFor({ kind: ant, speciesId, growth: grown, points: { carry } }, this.settings), 0) };
  }

  private onDone(m: Member, who: string, no: number, strays: boolean, nowMs: number): void {
    // Only of those her own phone walks.
    const own = this.tamer.doer(m, who);
    if (own !== null) {
      if (this.commander.done(own, no, strays)) this.tamer.tellOwners(new Set([who]), this.worldMs(nowMs));
      return;
    }
    const parts = matePartsOf(who), hers = parts === null ? guardPartsOf(who)?.owner === m.id : this.homes.walksFor(m) === parts.nest, a = hers ? this.hearerOf(who) : null;
    const task = a?.told?.task, lies = task?.order === 'knockout' ? this.knocks.drowsy.of(task.aim?.name ?? '', this.worldMs(nowMs), this.settings)?.d.spot ?? null : null;
    if (a !== null && this.commander.done(a, no, strays, lies)) this.tellOrders([a], nowMs);
  }

  /** Those of the colony who have gone along for long enough go back to their day. */
  private mindOrders(nowMs: number): void {
    this.tellOrders(this.commander.tidy(nowMs, (name) => this.hearerOf(name), (id) => {
      const her = this.byId(id);
      return her === undefined || her.link === null || !her.placed || isDead(her.life) ? null : placeIn(her);
    }), nowMs);
  }

  // ---------------------------------------------------------------------------
  // Guardians
  // ---------------------------------------------------------------------------

  private tellGuards({ link, escort }: Member, nowMs: number): void {
    link?.port.send({ kind: 'guards', guards: escort.tell((guard) => this.quarrels.foesOf(guard, nowMs), this.quarrels.wardsOff(escort.owner, nowMs)) });
  }

  /** Where they are, from her phone, for the host and for whoever is near. False: it makes no sense. */
  private onGuards(m: Member | null, raw: Uint8Array, nowMs: number): boolean {
    const said = readGuards(raw);
    if (said === null || m === null) return said !== null;
    const passed = Math.max(0, nowMs - m.guardedAt) / 1000;
    m.guardedAt = nowMs;
    if (m.escort.report(said.guards, m.pose, passed, this.alone ? null : this.settings)) this.showGuards(m, Math.min(nowMs, m.clock.known ? m.clock.toOurs(said.ms) : nowMs));
    return true;
  }

  /**
   * Always all of them, so that whoever isn't named is gone. `stamp`: when that was so, host time. `only`: whoever hasn't heard of them as they are now.
   * That one of them stands in somebody's way only he hears whom she keeps off, for he can't walk through her then. To everybody else she goes along like the others, so that nobody's guardians can shut a door.
   */
  private showGuards(m: Member, stamp: number, only = false): void {
    const { escort: { guards, version }, id } = m, off = guards.some((g) => g.doing === 'wards') ? this.quarrels.wardsOff(id, this.steppedAt).map(sideOf) : [];
    const written = (all: readonly Guard[], wards: boolean): Uint8Array => writeGuards(id, stamp - this.startedAt, all.map(({ n, ant, doing, life: { stamina }, pose }) => ({ n, ant, doing: doing === 'wards' && !wards ? 'escorts' : doing, stamina, pose })));
    let bytes: Uint8Array | null = null, theirs: Uint8Array | null = null;
    for (const { member: other, guards: known, port } of this.links) {
      if (other === null || other === m) continue;
      const near = this.toMember(other, m.pose.x / STEPS_PER_CM, m.pose.z / STEPS_PER_CM) < MATES_WITHIN, there = near && !isApart(other, m) ? guards.filter((g) => g.placed) : [];
      if (there.length === 0) {
        if (known.delete(id)) port.send(writeGuards(id, stamp - this.startedAt, []));
        continue;
      }
      if (only && known.get(id) === version) continue;
      known.set(id, version);
      port.send(off.includes(other.id) ? (theirs ??= written(there, true)) : (bytes ??= written(there, false)));
    }
  }

  /** Whoever has come near hears of them, and whoever knows of some that are gone with their player. */
  private lookForGuards(nowMs: number): void {
    if (nowMs - this.lookedAt < LOOK_MS) return;
    this.lookedAt = nowMs;
    for (const m of this.seats) if (m !== null && m.escort.guards.length > 0) this.showGuards(m, nowMs, true);
    for (const { guards: known, port } of this.links) for (const id of [...known.keys()]) {
      if ((this.byId(id)?.escort.guards.length ?? 0) > 0) continue;
      known.delete(id);
      port.send(writeGuards(id, nowMs - this.startedAt, []));
    }
  }

  /**
   * Somebody has hurt somebody else, by their names, a guardian so many points. It is what her guardians go by (`guard/rules.ts`).
   * So far only animals do (`onStruck`): players can't bite each other yet. When they can, that has to say so here.
   */
  struck(by: string, whom: string, points = 0, nowMs = this.steppedAt): void {
    this.quarrels.struck(by, whom, nowMs);
    for (const who of [by, whom]) {
      const m = this.byId(sideOf(who));
      if (m === undefined) continue;
      m.foughtAt = nowMs;
      m.escort.fights();
      m.escort.news = true;
    }
    const guard = guardPartsOf(whom);
    if (guard !== null && this.byId(guard.owner)?.escort.hurt(guard.n, points) === true) this.mustSave += 1;
  }

  // ---------------------------------------------------------------------------
  // Wild animals in a room (`wild/Herd.ts`)
  // ---------------------------------------------------------------------------

  private readonly herd = new Herd();
  /** What goes on in spiders' webs (`webs/SharedWebs.ts`). */
  private readonly nets = new SharedWebs();
  /** Those that have been hurt since their health was told last, and where those lay that were brought down. */
  private readonly hurtNow = new Set<string>();
  private readonly lay = new Map<string, Vec3>();
  /** What has been taken out of a web's larder, and when, ms of the world. */
  private readonly stolen = new Map<string, number>();
  /** Whose jaws are in what, as everybody near has been told. */
  /** Whose worm has dug the tunnel that was heard of last, and when, ms. */
  private digger = { id: '', at: 0 };
  /** And in a room each worm's, by the player whose phone leads it. Only the last one is saved. */
  private readonly dug = new Map<string, TunnelState>();
  private readonly heldNow = new Map<string, string>();
  /** When one animal struck somebody last, and when a bite of somebody's was passed on last, by both their names, ms. */
  private readonly strokes = new Map<string, number>();
  private beastsAt = -Infinity;
  private herdAt = -Infinity;

  /** Whose phone walks somebody who isn't a player: a guardian's player, or whoever has the nest of a nestmate. */
  private walkerOf(who: string): Member | undefined {
    const guard = guardPartsOf(who), mate = guard === null ? matePartsOf(who) : null;
    return guard !== null ? this.byId(guard.owner) : mate === null ? undefined : (this.homes.walkerOf(mate.nest) as Member | null) ?? undefined;
  }

  /** What everybody may know of one that is somebody's own. */
  private seenOwn(one: Recruited): readonly OwnSeen[] {
    const { id, species, size, name, life: { level, health }, owner, born } = one, stats = statsOfOwn(one), by = this.members.get(owner)?.id, waits = this.waiting.spotOf(one);
    return stats === null || by === undefined ? [] : [{ id, species, size, name, level, by, ...(born === undefined ? {} : { seat: born.seat }), stats: [Math.round(stats.health ?? 1), Math.round(stats.stamina ?? 1), Math.round((stats.bite ?? 1) * 10) / 10], left: isUp(one) ? Math.max(0.001, Math.round(health * 1000) / 1000) : 0, ...(waits === undefined ? {} : { waits }) }];
  }

  /** The one that sat there is somebody's from now on. Everybody else near hears so before they hear that the seat is empty: it has gone, and hasn't died. */
  private isTamed(seat: string): void {
    const one = this.alone ? null : this.tamer.wonFrom(seat, this.wild.generationOf(seat));
    if (one === null) return;
    const seen = this.seenOwn(one);
    for (const { member, port } of this.links) if (member !== null && member.player !== one.owner && this.isNearSeat(member, seat)) port.send({ kind: 'own', own: seen });
  }

  /** Is she so near to that animal that she can give it something? Of a small one the host only knows which square it is from. */
  private isBeside(m: Member, name: string): boolean {
    const at = this.herd.placeOf(name) ?? this.tamer.find(name)?.at ?? null, her = placeIn(m);
    return at === null ? this.isBySeat(m, name) : Math.hypot(at.x - her.x, at.y - her.y, at.z - her.z) < this.longOf(name) + ARMS / 2;
  }

  /** Is she in the square its seat is in, or not far from it? */
  private isBySeat({ id, pose }: Member, name: string): boolean {
    const parts = insectParts(name), off = (at: number, c: number): number => Math.max(0, c * CELL_SPAN - at, at - (c + 1) * CELL_SPAN), spot = this.reins.spotOf(id);
    return parts !== null && (Math.hypot(off(pose.x / STEPS_PER_CM, parts.cx), off(pose.z / STEPS_PER_CM, parts.cz)) < STRAYS || (spot !== null && Math.hypot(off(spot.x, parts.cx), off(spot.z, parts.cz)) < STRAYS));
  }

  /** Something has changed that is to be written down, in a room not before a few seconds are over. */
  private soon(): void {
    if (this.alone) this.mustSave += 1;
    else this.maySave += 1;
  }

  /** Is this one asleep (`knock/`)? */
  private sleeps(name: string, nowMs: number): boolean {
    return this.knocks.drowsy.of(name, this.worldMs(nowMs), this.settings)?.asleep === true;
  }

  /** Nobody meets this worm for a while, as hurt as it is. */
  private getsAway(name: string, nowMs: number): void {
    const worldMs = this.worldMs(nowMs);
    if (!this.wild.isIn(name, worldMs)) return;
    this.referee.gone(name);
    this.herd.over(name);
    this.seatsAre([this.wild.lives(name, this.wild.leftOf(name, worldMs), true, worldMs, this.settings)], nowMs);
  }

  /** Nobody thinks for these any more. A worm that was in the ground is gone with whoever fought it. */
  private areFree(all: readonly One[], nowMs: number, but?: Member): void {
    // One that sleeps goes nowhere, wherever it lies: whoever is near lays it there from now on.
    const away = ({ now: { name, under } }: One): boolean => under && !this.sleeps(name, nowMs);
    for (const one of all) if (away(one)) this.getsAway(one.now.name, nowMs);
    this.showBeasts(all.filter((one) => !away(one)), but);
  }

  /** Can there be such a one there? A wild one lives in its square, and doesn't go far from it. */
  private mayBe(m: Member, { name, x, z }: Walked, worldMs: number): boolean {
    const parts = insectParts(name);
    if (parts === null) return this.tamer.walkedBy(m.player, name) !== null || this.waiting.has(name);
    if (!(isHunter(parts.species) || (SMALL as readonly string[]).includes(parts.species)) || !this.wild.isIn(name, worldMs) || this.wild.who(name, this.settings) === null) return false;
    const off = (at: number, c: number): number => Math.max(0, c * CELL_SPAN - at, at - (c + 1) * CELL_SPAN);
    return Math.hypot(off(x / STEPS_PER_CM, parts.cx), off(z / STEPS_PER_CM, parts.cz)) < STRAYS && m.placed;
  }

  /** Where they are, from a phone that walks them. False: it makes no sense. */
  private onBeasts(link: Connection, m: Member | null, raw: Uint8Array, nowMs: number): boolean {
    const said = readBeasts(raw);
    if (said === null || m === null) return said !== null;
    if (this.alone || !m.placed || isIn(m.profile)) return true;
    const stamp = Math.min(nowMs, m.clock.known ? m.clock.toOurs(said.ms) : nowMs) - this.startedAt, { wx: x, wz: z } = spotOf(m), worldMs = this.worldMs(nowMs);
    this.goesAs(m, said.all, nowMs);
    const { news, not } = this.herd.report({ id: m.id, x, z, also: this.reins.spotOf(m.id) }, said.all, stamp, nowMs, (w) => this.mayBe(m, w, worldMs), (name) => this.waiting.has(name) && this.tamer.walkedBy(m.player, name) !== null);
    // She has gone too far from one of hers: it waits there from this moment on, and is never gone.
    for (const { by, now: { name } } of news) if (by === null && isOwnName(name) && !this.waiting.has(name)) this.mindWaiting(nowMs, name);
    this.showBeasts(news, m);
    if (not.length > 0) this.sendBeasts(link, not);
    return true;
  }

  private sendBeasts({ port, beasts, own }: Connection, all: readonly One[]): void {
    const news: OwnSeen[] = [];
    for (const { now: { name }, version } of all) {
      beasts.set(name, version);
      news.push(...this.newsOf(own, name));
    }
    if (news.length > 0) port.send({ kind: 'own', own: news });
    for (let i = 0; i < all.length; i += BEASTS_AT_ONCE) {
      const some = all.slice(i, i + BEASTS_AT_ONCE);
      port.send(writeBeasts(BEASTS_SEEN, Math.max(...some.map(({ stamp }) => stamp)), some.map(({ now }) => now)));
    }
  }

  /** What there is to say of one that is somebody's own to whoever has been told that of it already. */
  private newsOf(own: Connection['own'], name: string): readonly OwnSeen[] {
    const one = isOwnName(name) ? this.tamer.find(name) : null, waits = one !== null && this.waiting.has(name);
    // Where it waits has to be said again only if nobody's phone says where it is.
    const said = one === null ? '' : `${one.name}|${one.life.level}|${Math.round(one.life.health * 50)}|${one.until ?? ''}|${waits ? (this.herd.walkerOf(name) === null ? this.waiting.spotOf(one)?.join() : 'waits') : ''}`;
    if (one === null || own.get(name) === said) return [];
    own.set(name, said);
    const seen = this.seenOwn(one);
    for (const it of seen) this.waiting.wasSeen(it);
    return seen;
  }

  // ---- Those their player has left behind (`own/Waiting.ts`) ---------------------------------------------

  private readonly waiting: Waiting = new Waiting({
    tamer: this.tamer, herd: this.herd, isOut: (id) => this.reins.on(id) !== null, saves: () => { this.maySave += 1; },
    walker: (player) => {
      const m = this.members.get(player);
      return m === undefined || m.link === null || !m.placed || isIn(m.profile) ? null : { id: m.id, x: m.pose.x / STEPS_PER_CM, z: m.pose.z / STEPS_PER_CM };
    },
  });

  /** Now and then, and at once for one that has just been let go of (`only`): those that wait from now on, those that don't any more, and how hurt the others are. */
  private mindWaiting(nowMs: number, only?: string): void {
    if (this.alone) return;
    const { begun, over } = this.waiting.step(this.worldMs(nowMs), only);
    this.showBeasts(begun);
    for (const seen of over) {
      const one = this.herd.hands(seen.id), { waits: _, ...now } = seen;
      for (const { port, own, member } of this.links) if (own.delete(seen.id) && member !== null && member.id !== seen.by) port.send({ kind: 'own', own: [now] });
      if (one !== null) this.showBeasts([one]);
    }
    if (only !== undefined) return;
    for (const id of this.waiting.ids()) for (const { port, own, beasts } of this.links) {
      const news = beasts.has(id) ? this.newsOf(own, id) : [];
      if (news.length > 0) port.send({ kind: 'own', own: news });
    }
  }

  /** One that strikes, as somebody's own: whose phone walks it has the say, and of one that waits that is whoever does just now. */
  private fights(by: string, m: Member): ReturnType<Tamer['fighter']> {
    const own = this.tamer.fighter(by, m.player), r = own === null && this.waiting.has(by) && this.herd.walkerOf(by) === m.id ? this.tamer.find(by) : null;
    return r === null ? own : this.tamer.fighter(by, this.tamer.walkerOf(r));
  }

  /** To whoever is near them, but for the one who has just said so. */
  private showBeasts(all: readonly One[], but?: Member): void {
    if (all.length === 0) return;
    for (const link of this.links) {
      const m = link.member;
      if (m === null || m === but || isIn(m.profile)) continue;
      const some = all.filter(({ now: { x, z, name } }) => {
        const near = this.toMember(m, x / STEPS_PER_CM, z / STEPS_PER_CM) < BEASTS_WITHIN;
        if (!near) link.beasts.delete(name);
        return near;
      });
      if (some.length > 0) this.sendBeasts(link, some);
    }
  }

  /** Now and then: who thinks for whom, who has come near one, who hangs on what, and how much they have left. */
  private mindBeasts(nowMs: number): void {
    if (this.alone || nowMs - this.beastsAt < BEASTS_MS) return;
    this.lender.step(nowMs, this.worldMs(nowMs));
    this.beastsAt = nowMs;
    const worldMs = this.worldMs(nowMs);
    if (this.hurtNow.size > 0) {
      this.tellSeats([...this.hurtNow].map((name) => this.wild.now(name, worldMs)));
      this.hurtNow.clear();
    }
    this.tellHolds();
    if (nowMs - this.herdAt < LOOK_MS) return;
    this.herdAt = nowMs;
    const players = this.seats.flatMap((m) => (m === null || m.link === null || !m.placed || isDead(m.life) || isIn(m.profile) ? [] : [{ id: m.id, x: m.pose.x / STEPS_PER_CM, z: m.pose.z / STEPS_PER_CM, also: this.reins.spotOf(m.id) }]));
    this.mindWaiting(nowMs);
    this.areFree(this.herd.step(nowMs, players, (name) => this.waiting.has(name)), nowMs);
    this.mindNets(nowMs);
    for (const link of this.links) {
      const m = link.member;
      if (m === null || !m.placed || isIn(m.profile)) continue;
      const { x, z } = this.centreOf(m), fresh: One[] = [];
      for (const one of this.herd.values()) if (one.by !== m.id && (one.by !== null || this.waiting.has(one.now.name)) && !link.beasts.has(one.now.name) && this.toMember(m, one.now.x / STEPS_PER_CM, one.now.z / STEPS_PER_CM) < BEASTS_WITHIN) fresh.push(one);
      if (fresh.length > 0) this.sendBeasts(link, fresh);
      if (link.news === null || Math.hypot(link.news.x - x, link.news.z - z) > NEWS_AFTER) this.tellNews(link, m, nowMs);
    }
    for (const [both, at] of this.strokes) if (nowMs - at > 5_000) this.strokes.delete(both);
  }

  /** Is she near enough to where this one lives, or is just now, to hear what happens to it? */
  private isNearSeat(m: Member, name: string): boolean {
    const parts = insectParts(name), at = this.herd.placeOf(name) ?? (parts === null ? null : { x: (parts.cx + 0.5) * CELL_SPAN, z: (parts.cz + 0.5) * CELL_SPAN });
    return at !== null && this.toMember(m, at.x, at.z) < HEARD_WITHIN;
  }

  /** What has happened to the animals round her: when she comes in, and whenever she has gone on for a good way. */
  private tellNews(link: Connection, m: Member, nowMs: number): void {
    const seats = this.wild.list(this.worldMs(nowMs)).filter(({ name }) => this.isNearSeat(m, name)), of = new Set(seats.map(({ name }) => name)), { x, z } = this.centreOf(m);
    // Those she had heard of and there is nothing to say of any more are as in the beginning.
    const over = [...(link.news?.of ?? [])].filter((name) => !of.has(name)).map((name) => this.wild.now(name, this.worldMs(nowMs)));
    this.tellSeats([...over, ...seats], link);
    if (link.news !== null) {
      const drowsy = this.knocks.list().filter(({ name }) => this.isNearSeat(m, name)).map((d) => forPlayer(d, m.player, true, this.idOf));
      for (let i = 0; i < drowsy.length; i += 5) link.port.send({ kind: 'drowsy', drowsy: drowsy.slice(i, i + 5) });
      for (const web of this.webs.list(this.worldMs(nowMs), this.settings)) this.tellWeb(web, link);
    }
    // Whose jaws are in what is told when it changes: she has to hear how it is now.
    for (const [who, on] of this.heldNow) if (this.isNearSeat(m, on)) link.port.send({ kind: 'hangs', who, on });
    const tunnel = link.news === null ? null : this.tunnelNear(m);
    if (tunnel !== null) link.port.send({ kind: 'left', tunnel });
    if (link.news !== null) for (const carcass of this.left().carcasses) if (this.isNearSeat(m, carcass.name)) link.port.send({ kind: 'left', carcass });
    link.news = { x, z, of };
  }

  private tellHolds(): void {
    const { heldNow } = this, now = new Map<string, string>();
    for (const [who, { on }] of this.referee.holding()) now.set(who, on);
    const says = (who: string, on: string | null): void => {
      const her = this.whoIs(who);
      for (const link of this.links) if (link.member !== null && (her === undefined || !isApart(link.member, her)) && (her === undefined || this.toMember(link.member, her.pose.x / STEPS_PER_CM, her.pose.z / STEPS_PER_CM) < HEARD_WITHIN)) link.port.send({ kind: 'hangs', who, on });
    };
    for (const [who, on] of now) if (heldNow.get(who) !== on) says(who, on);
    for (const who of heldNow.keys()) if (!now.has(who)) says(who, null);
    heldNow.clear();
    for (const [who, on] of now) heldNow.set(who, on);
  }

  /** Whoever thinks for this one hears that somebody else has bitten it. `least`: not again within so many ms. */
  private tellBit(on: string, by: string, place: number, points: number, teller: Member | undefined, nowMs: number, least = 0): void {
    const walker = this.alone ? null : this.herd.walkerOf(on), both = `${by}>${on}`;
    if (walker === null || walker === teller?.id || (least > 0 && nowMs - (this.strokes.get(both) ?? -Infinity) < least)) return;
    this.strokes.set(both, nowMs);
    this.byId(walker)?.link?.port.send({ kind: 'bit', on, by, place, points });
  }

  /** Is what her jaws or her sting were at where that animal is? Nobody has said yet where it is: then her word counts. */
  private isAtIt(on: string, [x, y, z]: readonly [number, number, number]): boolean {
    const at = this.alone ? null : this.herd.placeOf(on), species = insectParts(on)?.species ?? '';
    if (at === null || !isHunter(species)) return true;
    return Math.hypot(at.x - x, at.y - y, at.z - z) < longOf(species) * (this.wild.who(on, this.settings)?.size ?? 1) + AT_IT;
  }

  /**
   * One that this phone walks has struck somebody, in a room. The phone only says that and with what. Whether she was there to be struck goes by where the host has both of them: whoever is hunted by an animal on somebody else's phone sees it a
   * moment late, and what counts is where she really is.
   */
  private onStrikes(m: Member, { by, whom, attack }: Ask & { readonly ask: 'struck' }, nowMs: number): void {
    const worldMs = this.worldMs(nowMs), own = sortOf(by) === 'own' ? this.fights(by, m) : null, who = own ?? (this.wild.isIn(by, worldMs) ? this.wild.who(by, this.settings) : null), hit = who === null ? null : hitOf(who, attack);
    const at = this.herd.placeOf(by), both = `${by}>${whom}`, animal = sortOf(whom) === 'insect' || sortOf(whom) === 'own';
    if (who === null || hit === null || at === null || !isHunter(who.species) || this.herd.walkerOf(by) !== m.id || !this.herd.mayStrike(by, nowMs) || nowMs - (this.strokes.get(both) ?? -Infinity) < AGAIN) return;
    // What is somebody's own bites nobody but wild animals.
    if (own !== null && sortOf(whom) !== 'insect') return;
    // One that waits to be claimed does nobody anything, and nobody does it anything.
    if (this.knocks.drowsy.isUnclaimed(by) || this.knocks.drowsy.isUnclaimed(whom)) return;
    const her = animal ? undefined : this.whoIs(whom), there = animal ? this.herd.placeOf(whom) : her === undefined ? null : placeIn(her);
    const long = longOf(who.species) * who.size, wide = animal ? this.longOf(whom) : her === undefined ? 0 : bodyLength(antOf(her), this.settings);
    if (there === null || Math.hypot(there.x - at.x, there.y - at.y, there.z - at.z) > long + MINDS[who.species].mind.reach * who.size + wide / 2 + HITS) return;
    this.strokes.set(both, nowMs);
    if (own === null) this.knocks.threatens(by, there, whom, worldMs);
    if (animal) this.strikesAnimal(m, by, own !== null, whom, hit.points, at, nowMs);
    else if (her !== undefined && !isDead(her.life)) this.strikesHer(her, by, attack, hit, there, at, nowMs);
  }

  private longOf(name: string): number {
    const own = this.tamer.find(name), species = own?.species ?? insectParts(name)?.species ?? '';
    return isHunter(species) ? longOf(species) * (own?.size ?? this.wild.who(name, this.settings)?.size ?? 1) : 0;
  }

  private strikesAnimal(m: Member, by: string, isOwn: boolean, whom: string, points: number, at: Vec3, nowMs: number): void {
    const species = this.tamer.find(whom)?.species ?? insectParts(whom)?.species ?? '', felt = isHunter(species) ? struckBy(species, points) : points;
    // It has no place of its own, a blow of another animal: it counts as one at its middle.
    this.tellBit(whom, by, -1, points, m, nowMs);
    if (sortOf(whom) === 'own') {
      if (this.tamer.struck(whom, felt, this.worldMs(nowMs)) === true) this.mustSave += 1;
      return;
    }
    if (isOwn && felt > 0) this.merits.bit({ id: by, kind: 'tamed' }, this.which(whom), felt, world(at.x, at.z), nowMs);
    this.bittenOff(whom, isHunter(species) || isOwn ? felt : 0, nowMs, isOwn ? this.members.get(this.tamer.walkerOf(this.tamer.find(by) as Recruited)) : undefined);
  }

  private strikesHer(her: Member | Mate | Guard, by: string, attack: AttackId, hit: NonNullable<ReturnType<typeof hitOf>>, there: Vec3, at: Vec3, nowMs: number): void {
    const { id } = her, member = this.byId(id), walker = member ?? this.walkerOf(id);
    if (member !== undefined && (!member.placed || isIn(member.profile))) return;
    const { flung: [aside, up] } = attackOf(insectParts(by)?.species as Parameters<typeof attackOf>[0], attack), x = there.x - at.x, z = there.z - at.z, far = Math.hypot(x, z) || 1;
    // Her own phone throws her: the one that walks the animal can't.
    if (this.herd.walkerOf(by) !== walker?.id) walker?.link?.port.send({ kind: 'flung', who: id, by, way: v3((x / far) * aside, up, (z / far) * aside) });
    if (member === undefined) {
      // Nothing can kill a nestmate.
      if (isGuard(id)) this.struck(by, id, hit.points, nowMs);
      return;
    }
    this.struck(by, id, 0, nowMs);
    member.ails.take(hit.effects, hit.bite);
    this.hurts(member, hit.points, by);
    this.tellLife(member);
    this.hasHappened({ what: 'struck', who: id, by, attack, points: hit.points, bite: hit.bite }, undefined, nowMs);
  }

  /** One of the small ones was caught by an animal this phone walks. */
  private onCatches(m: Member, { by, prey, generation = 0 }: Ask & { readonly ask: 'preyed' }, nowMs: number): void {
    const worldMs = this.worldMs(nowMs), species = insectParts(prey)?.species ?? '';
    // Of whoever fights back the host counts the blows, and says itself when that was the last.
    if (this.herd.walkerOf(by) !== m.id || species === '' || isHunter(species) || generation !== this.wild.generationOf(prey) || !this.wild.isIn(prey, worldMs) || this.wild.who(prey, this.settings) === null || this.knocks.drowsy.isUnclaimed(prey)) return;
    this.referee.gone(prey);
    this.tamer.over(prey, worldMs);
    this.herd.over(prey);
    this.seatsAre([this.wild.falls(prey, worldMs, this.settings)], nowMs);
  }

  /** How a dead one has come to lie: the first who is near it says so. */
  private onLies(m: Member, carcass: CarcassState, nowMs: number): void {
    const { name, line } = carcass, was = this.lay.get(name), x = line[0] / LINE_STEPS, z = line[2] / LINE_STEPS;
    if (this.carcasses.has(name) || !this.keeper.stock.has(name, this.worldMs(nowMs)) || this.toMember(m, x, z) > BEASTS_WITHIN || (was !== undefined && Math.hypot(was.x - x, was.z - z) > 60)) return;
    this.lay.delete(name);
    this.carcasses.set(name, carcass);
    for (const { member, port } of this.links) if (member !== null && this.isNearSeat(member, name)) port.send({ kind: 'left', carcass });
    this.wasEaten(this.keeper.stock.now(name, this.worldMs(nowMs)));
    this.mustSave += 1;
  }

  /** A worm has dug on, on the phone of whoever fights it. The host keeps the last tunnel there was; whoever is near hears of each. */
  private onDigs(m: Member, tunnel: TunnelState | null, nowMs: number): void {
    if (tunnel === null && this.digger.id !== m.id && !this.dug.has(m.id)) return;
    const line = tunnel?.line ?? this.dug.get(m.id)?.line ?? this.tunnel?.line;
    if (line === undefined) return;
    const x = line[0] / LINE_STEPS, z = line[2] / LINE_STEPS, from = (who: Member): number => this.toMember(who, x, z);
    if (tunnel !== null && from(m) > BEASTS_WITHIN) return;
    if (tunnel !== null) this.dug.set(m.id, tunnel);
    else this.dug.delete(m.id);
    if (tunnel !== null || this.digger.id === m.id) {
      this.tunnel = tunnel;
      this.digger = { id: m.id, at: nowMs };
    }
    for (const { member, port } of this.links) if (member !== null && member !== m && from(member) < HEARD_WITHIN) port.send({ kind: 'left', tunnel });
    this.soon();
  }

  /** An animal that fights back has struck her, one of those who go with her, or another animal. How strong that one is, and so what it comes to, the host works out for itself. A nestmate out of the nest is only thrown: nothing can kill her. */
  private onStruck(m: Member, ask: Ask & { readonly ask: 'struck' }, nowMs: number): void {
    if (!this.alone) {
      this.onStrikes(m, ask, nowMs);
      return;
    }
    const { by, whom, attack } = ask, worldMs = this.worldMs(nowMs), own = this.tamer.fighter(by, m.player), who = own ?? (this.wild.isIn(by, worldMs) ? this.wild.who(by, this.settings) : null), hit = who === null ? null : hitOf(who, attack), animal = insectParts(whom)?.species ?? '';
    // What is hers bites nobody but wild animals.
    if (hit === null || (own !== null && animal === '')) return;
    if (animal !== '') {
      // Wild ones take the small ones whole (`onPreyed`). What is hers bites a worm as she does, and it counts beside what she herself and her guardians did.
      const points = isHunter(animal) ? struckBy(animal, hit.points) : own !== null && canBeFought(animal) ? hit.points : 0, at = own === null ? undefined : this.tamer.find(by)?.at;
      if (own !== null && points > 0) this.merits.bit({ id: by, kind: 'tamed' }, this.which(whom), points, at === undefined ? world(m.pose.x / STEPS_PER_CM, m.pose.z / STEPS_PER_CM) : world(at.x, at.z), nowMs);
      this.bittenOff(whom, points, nowMs, own === null ? undefined : m);
      return;
    }
    if (sortOf(whom) === 'own') {
      const species = this.tamer.find(whom)?.species ?? '';
      if (this.tamer.struck(whom, isHunter(species) ? struckBy(species, hit.points) : hit.points, worldMs) === true) this.mustSave += 1;
      return;
    }
    if (whom !== m.id) {
      if (guardPartsOf(whom)?.owner === m.id) this.struck(by, whom, hit.points, nowMs);
      return;
    }
    if (isDead(m.life) || !m.placed || isIn(m.profile)) return;
    this.struck(by, whom, 0, nowMs);
    m.ails.take(hit.effects, hit.bite);
    this.hurts(m, hit.points, by);
    this.tellLife(m);
    this.hasHappened({ what: 'struck', who: whom, by, attack, points: hit.points, bite: hit.bite }, undefined, nowMs);
  }

  /** So many points of her health are gone. Whether that was the last of it is seen to with everybody's life (`keepAll`). */
  private hurts(m: Member, points: number, by: string): void {
    m.hurtBy = by;
    m.life.health = Math.max(0, m.life.health - points / mostOf(m.life, 'health'));
  }

  // ---------------------------------------------------------------------------
  // Living
  // ---------------------------------------------------------------------------

  /** She hears of what happened to her, and so does everybody near. */
  private tellNear(her: Doer, happened: Happened): void {
    for (const link of this.links) {
      const m = link.member;
      if (m !== null && !isApart(m, her) && (m === her || this.toMember(m, her.pose.x / STEPS_PER_CM, her.pose.z / STEPS_PER_CM) < HEARD_WITHIN)) link.port.send({ kind: 'happened', happened });
    }
  }

  private sourceAt(name: string): { readonly x: number; readonly z: number } | null {
    const lies = this.liesAt(name);
    if (lies !== null) return lies;
    const place = placeOf(name, this.settings.nestDesign);
    return place === null ? null : { x: place.wx, z: place.wz };
  }

  /** There is less in a source than there was, or more. */
  private wasEaten(source: SourceState): void {
    const at = this.sourceAt(source.name);
    for (const link of this.links) {
      if (link.member === null) continue;
      const { x, z } = this.centreOf(link.member);
      link.around.eaten(source, at, x, z);
    }
  }

  /** Whoever is near hears that it happened. Where it was only her quests do. */
  private hasHappened(happened: Happened, own?: number, nowMs = this.steppedAt): void {
    const mate = this.homes.mate(happened.who) ?? this.guardOf(happened.who);
    // What nestmates and guardians eat is no news to anybody, and nothing they do is any quest's.
    if (mate !== undefined) {
      if (happened.what === 'delivered') this.tellNear(mate, happened);
      return;
    }
    const m = this.byId(happened.who);
    if (m === undefined) return;
    this.tellNear(m, happened);
    if (this.isHelper(m.player)) return;
    const at = spotOf(m), school = isIn(m.profile);
    this.quests.hear(m, { happened, at, region: school ? '' : regionAt(at).id, territory: school ? '' : territoryName(territoryAt(at)), worldMs: this.worldMs(nowMs), ...(own === undefined ? {} : { own }) });
  }

  /** What has changed in her quests at once, and what only adds up now and then. */
  private tellProfile(m: Member, nowMs: number): void {
    if (m.link === null || m.profileNews === null || (m.profileNews === 'soon' && nowMs - m.profileAt < TALLY_MS)) return;
    m.profileNews = null;
    m.profileAt = nowMs;
    m.link.port.send({ kind: 'profile', profile: m.profile });
  }

  private tellLife(m: Member): void {
    m.link?.port.send({ kind: 'life', life: forWire(m.life) });
  }

  /** Can she have her mouth at the source of this name? As with a pebble: it knows about where that is, and not how high. */
  private isAt(m: Doer, name: string): boolean {
    const place = placeOf(name, this.settings.nestDesign), lies = this.alone ? null : this.liesAt(name);
    if (place === null) return false;
    if (lies !== null) return Math.hypot(m.pose.x / STEPS_PER_CM - lies.x, m.pose.z / STEPS_PER_CM - lies.z) < ARMS;
    return this.alone || Math.hypot(m.pose.x / STEPS_PER_CM - place.wx, m.pose.z / STEPS_PER_CM - place.wz) < place.within + ARMS;
  }

  /** So much of everybody's life goes by: of whoever is here, in the world and not in a menu. */
  private keepAll(passed: number, nowMs: number): void {
    const seconds = Math.min(LIVES_MOST_MS, Math.max(0, passed)) / 1000;
    let taught = false;
    this.homes.pass(seconds, this.worldMs(nowMs), this.keeper);
    this.mindOrders(nowMs);
    for (const m of this.seats) {
      // However long it takes until her phone shows her where she has been put.
      if (m !== null && !m.placed) m.cameAt = nowMs;
      if (m === null || m.link === null || nowMs - m.link.heardAt > IN_TOUCH_MS || this.isHelper(m.player)) continue;
      const school = isIn(m.profile);
      taught ||= school;
      // Before anything else: nobody dies in there.
      if (school) protect(m.life);
      if (m.placed && !m.resting) {
        m.escort.home = homeOf(m.life.home).name;
        m.escort.pass(seconds, { growth: m.life.growth, pose: m.pose, out: !school, arrived: nowMs - m.cameAt < ARRIVED_MS }, this.settings, this.keeper);
        if (m.escort.news) this.tellGuards(m, nowMs);
      }
      if (isDead(m.life)) {
        // Killed a moment ago, or found dead in what was written down.
        if (m.wakeAt === null) this.lieDown(m, nowMs);
        else if (nowMs >= m.wakeAt) this.wakeUp(m, nowMs);
        continue;
      }
      if (!m.placed || m.resting) continue;
      if (this.tamer.pass(m, seconds, this.worldMs(nowMs))) this.mustSave += 1;
      this.keeper.pass(m, seconds, REPOSES[m.pose.repose], school ? growsIn(m.life) : 1);
      // Starved to nothing it was no animal. What she still has of a blow may be the last of her.
      if (isDead(m.life)) m.hurtBy = '';
      else {
        const costs = m.ails.pass(seconds);
        if (costs > 0) this.hurts(m, costs, m.hurtBy);
      }
      if (isDead(m.life)) this.lieDown(m, nowMs);
      else {
        const at = spotOf(m), { mode } = m.pose;
        if (mode === SURFACE && !school) this.findPlace(m, at);
        this.quests.pass(m, {
          seconds, at, height: m.pose.height / STEPS_PER_CM, region: school ? '' : regionAt(at).id, worldMs: this.worldMs(nowMs), active: nowMs - m.activeAt < ACTIVE_MS,
          mode: mode === SURFACE ? 'surface' : mode === AIR ? 'air' : 'water', holds: m.holding !== null, lying: REPOSES[m.pose.repose] !== 'up', asleep: REPOSES[m.pose.repose] === 'sleep', walked: m.walked, flown: m.flown,
        });
        m.walked = m.flown = 0;
      }
      this.tellProfile(m, nowMs);
      const grown = Math.round(m.life.growth * 255);
      if (grown === m.pose.growth) continue;
      // The others see her a little bigger, whether she moves or not.
      m.pose.growth = grown;
      this.poseVersion += 1;
      m.version = this.poseVersion;
    }
    if (taught) for (const { name, at } of [...this.looseSeeds.due(this.moved, nowMs)]) this.change(at === undefined ? { name } : { name, at });
  }

  /** She is dead. What she had in her jaws falls out of them, and in a little while she wakes at home. */
  private lieDown(m: Member, nowMs: number): void {
    const { pose } = m, held = m.holding === null ? undefined : this.moved.get(m.holding)?.by?.find((h) => h.id === m.id)?.hold;
    // Without a phone that could watch it nobody would ever say where it came to rest.
    this.letGo(m, held === undefined ? [pose.x, pose.height, pose.z, pose.turn] : heldSpot(pose, bodyLength(antOf(m), this.settings), held), false, m, m.link === null ? undefined : STILL_THERE);
    die(m.life);
    this.falls(this.bags.empties(m.life), [pose.x, pose.height, pose.z, pose.turn]);
    m.ails.clear();
    this.referee.forget(m.id);
    m.wakeAt = nowMs + SLEEP_SECONDS * 1000;
    pose.speed = pose.repose = 0;
    m.airMs = null;
    this.hasHappened({ what: 'died', who: m.id, at: territoryName(territoryAt(spotOf(m))), ...(m.hurtBy === '' ? {} : { by: m.hurtBy }) });
    m.hurtBy = '';
    this.tellLife(m);
    this.roomSays(`${m.name} died`, nowMs);
    this.mustSave += 1;
  }

  /** Trying things out: she begins again from nothing, before the queen. Whoever has a world from before there were lives is grown in it, and could never see how it begins. */
  private hatchAnew(m: Member, nowMs: number): void {
    this.merits.forget(m.id);
    const { pose } = m;
    this.letGo(m, [pose.x, pose.height, pose.z, pose.turn]);
    this.falls(this.bags.empties(m.life), [pose.x, pose.height, pose.z, pose.turn]);
    m.escort.clear();
    this.quarrels.forget(m.id);
    this.tellGuards(m, nowMs);
    const { profile } = m, life = newLife(m.id, m.ant, m.player, homeOf(m.life.home).name, m.life.speciesId);
    // From nothing is through the tutorial anthill again, as if she had never been in it. All she has done elsewhere stays.
    this.begins(profile, life);
    delete profile.visit;
    for (let i = profile.quests.length - 1; i >= 0; i -= 1) if (profile.quests[i].nest === SCHOOL) profile.quests.splice(i, 1);
    this.quests.enter(m, homeOf(life.home).name);
    this.tellProfile(m, nowMs);
    this.wakeUp(m, nowMs, life);
  }

  /** Alive again, in the nursery, or with a new life altogether. */
  private rise(m: Member, life?: Life): void {
    if (life === undefined) wake(m.life);
    else m.life = life;
    m.ails.clear();
    m.hurtBy = '';
    m.wakeAt = null;
    this.putHome(m, life === undefined ? wakeSpot : birthSpot);
    m.freeHeight = true;
  }

  private wakeUp(m: Member, nowMs: number, life?: Life): void {
    this.rise(m, life);
    this.tellLife(m);
    this.isElsewhere(m, nowMs);
    this.hasHappened({ what: life === undefined ? 'woke' : 'hatched', who: m.id, at: this.nestFor(m).name });
    this.mustSave += 1;
  }

  /** The host has put her somewhere else, and nothing her phone said before it heard of that counts any more. */
  private isElsewhere(m: Member, nowMs: number): void {
    m.correction = (m.correction + 1) % 256;
    m.correctedAt = nowMs;
    m.corrected = true;
    // She may have to step aside from where she is put, and has said nothing for a while that would have earned her that.
    m.budget = Math.max(m.budget, this.earned(m, SAVED_MS, nowMs));
    m.budgetAt = m.arrivedAt = nowMs;
    m.airMs = null;
    m.walked = m.flown = 0;
    copyWirePose(m.footing, m.pose);
    this.referee.forget(m.id);
    this.sayPut(m);
    // Whatever web held her holds her no more.
    for (const word of this.nets.leaves(m.id, true)) this.tellNet(word);
  }

  private sayPut({ link, put, pose, stood, correction }: Member): void {
    link?.port.send({ kind: 'wake', at: { wx: pose.x / STEPS_PER_CM, wz: pose.z / STEPS_PER_CM }, correction, ...(put === 'travel' ? { by: put } : {}), ...(stood === null ? {} : { stood }) });
  }

  // ---------------------------------------------------------------------------
  // The tutorial anthill
  // ---------------------------------------------------------------------------

  /** Where somebody new begins, or one who begins again from nothing: in there, but in a world that asks nobody to. Then she is outside, the same hatchling. */
  private begins(profile: Profile, life: Life): void {
    profile.school = this.settings.requireTutorial === 0 ? LEFT_OUT : NEW_SCHOOLING;
    if (isIn(profile)) beginHungry(life);
  }

  /** Out of it, or back in for a visit. */
  private onSchool(link: Connection, m: Member, way: SchoolWay, nowMs: number): void {
    if (isDead(m.life)) return;
    if (way === 'visit') {
      const why = this.whyNoVisit(m, nowMs);
      if (why !== '') link.port.send({ kind: 'no', words: why });
      else if (!isIn(m.profile)) this.goIn(m, nowMs);
    } else if (isIn(m.profile)) {
      // Only where the world allows it. Whoever has been through it before may always go.
      if (!isThrough(m.profile) && !isVisiting(m.profile) && (way === 'done' || this.settings.allowSkipping === 0)) link.port.send({ kind: 'no', words: 'There’s still something to learn first' });
      else this.goOut([m], nowMs);
    }
  }

  private whyNoVisit(m: Member, nowMs: number): string {
    const { pose, placed, holding } = m;
    return !placed || pose.mode !== SURFACE ? 'Stand on something first' : holding !== null ? 'Put down what you’re carrying first' : this.sinceFight(m, nowMs) < FOUGHT_MS ? 'You’ve just been in a fight. Wait a little' : '';
  }

  /** For a visit: she keeps all she has, and nothing in there is paid for twice. */
  private goIn(m: Member, nowMs: number): void {
    const { pose, profile } = m;
    profile.school = { ...profile.school, state: 'in', back: [pose.x, pose.height, pose.z, pose.turn] };
    this.quests.enter(m, SCHOOL);
    this.goesTo(m, this.freeSpot(m, birthSpot), homeOf(m.life.home).name, SCHOOL, nowMs);
  }

  /**
   * Out into the world, all of them to the same nest, so that a group can come out together one day: `nest`, or left out the one
   * the first of them lives in. Whoever has learned it all gets what that gives, once; for a visit there is nothing. Whoever only came to visit goes back to where she was.
   */
  private goOut(them: readonly Member[], nowMs: number, nest = homeOf(them[0].life.home)): void {
    for (const m of them) {
      const { profile, life, pose } = m, { how, paid, back } = profile.school, visits = isVisiting(profile), through = isThrough(profile);
      this.letGo(m, [pose.x, pose.height, pose.z, pose.turn]);
      profile.school = { state: 'out', how: how ?? (through ? 'done' : 'skipped'), paid: paid || (through && !visits) };
      this.quests.leave(m, homeOf(life.home).name);
      if (through && !visits && !paid) this.keeper.reward(m, 0, growthDue(life));
      if (!visits) Object.assign(life, { health: 1, stamina: 1, food: 1, water: 1 });
      this.goesTo(m, back === undefined ? this.freeSpot(m, wakeSpot, nest) : world(back[0] / STEPS_PER_CM, back[2] / STEPS_PER_CM), SCHOOL, nest.name, nowMs, back);
    }
  }

  /** The way travelling does it. Her phone is told first whether she is in there now: it goes by that where it puts her. `stood`: as she stood there before, on a trunk if that is where it was. */
  private goesTo(m: Member, spot: WorldPoint, from: string, to: string, nowMs: number, stood?: WireSpot): void {
    const { pose } = m;
    m.profileNews = 'now';
    this.tellProfile(m, nowMs);
    this.tellLife(m);
    this.putAt(m, spot);
    if (stood !== undefined) {
      [pose.x, pose.height, pose.z, pose.turn] = m.stood = stood;
      pose.mode = SURFACE;
    }
    m.freeHeight = true;
    m.put = 'travel';
    pose.speed = pose.repose = 0;
    this.isElsewhere(m, nowMs);
    this.hasHappened({ what: 'travelled', who: m.id, from, to }, undefined, nowMs);
    this.mustSave += 1;
  }

  /** A bite at a husk. What becomes of the husk is each phone's own business, so nobody can use one up. */
  private onPractice(m: Member, nowMs: number): void {
    if (!isIn(m.profile) || isDead(m.life) || nowMs - m.practisedAt < BITES_APART * 1000) return;
    const { at, wide } = roomIn('practice'), her = spotOf(m);
    if (!isInSchool(her, m.pose.height / STEPS_PER_CM) || Math.hypot(her.wx - at.wx, her.wz - at.wz) > wide) return;
    m.practisedAt = nowMs;
    this.hasHappened({ what: 'practised', who: m.id }, undefined, nowMs);
  }

  // ---------------------------------------------------------------------------
  // What she can do
  // ---------------------------------------------------------------------------

  /** Her phone has shown it already. If it can't have been, it hears so and takes it back. */
  private onAbility(link: Connection, m: Member, { id, does, target, stamina, slip }: Ask & { readonly ask: 'ability' }, nowMs: number): void {
    const her = antOf(m), no = this.referee.judge({ id: m.id, ...her, unequipped: m.life.unequipped, at: spotOf(m), height: m.pose.height / STEPS_PER_CM, down: !m.placed || isDead(m.life), mate: false }, id, does, target, stamina, nowMs, this.settings, id === 'grip' ? { told: slip ?? null, worldMs: this.worldMs(nowMs), wild: wildAt(this.herd.find(target?.on ?? '')?.now.act ?? 'stands') } : null);
    if (no !== '') link.port.send({ kind: 'cant', id, words: no });
    else if (does === 'does' && target !== null && this.knocks.drowsy.isUnclaimed(target.on)) {
      this.referee.gone(target.on);
      link.port.send({ kind: 'cant', id, words: UNCLAIMED });
    }
    else if (does === 'does' && target !== null) {
      m.foughtAt = nowMs;
      if (id !== 'bite' && !isStingId(id)) return;
      const points = id === 'bite' ? biteOf(her) : prickOf(her, id);
      if (!this.isAtIt(target.on, target.at)) {
        link.port.send({ kind: 'cant', id, words: 'Nothing in reach' });
        return;
      }
      if (id === 'bite') this.quests.bit(m);
      this.merits.bit(doerOf(m.id), this.which(target.on), points, world(target.at[0], target.at[2]), nowMs);
      this.tellBit(target.on, m.id, target.place, points, m, nowMs);
      this.bittenOff(target.on, feltAt(insectParts(target.on)?.species ?? '', target.place, points), nowMs, m);
      if (isStingId(id)) this.knocks.dosed(m.player, her, id, target.on, { x: target.at[0], y: target.at[1], z: target.at[2] }, this.worldMs(nowMs));
    }
  }

  /** Her phone says that an animal is dead, and which one. How strong and how big that was, and so what there is to learn from it and to eat of it, the host works out for itself; who gets what for it it has seen. */
  private onFell(m: Member, prey: string, generation: number, nowMs: number): void {
    if (!this.alone) return;
    m.foughtAt = nowMs;
    this.referee.gone(prey);
    const worldMs = this.worldMs(nowMs), who = this.wild.isIn(prey, worldMs) ? this.wild.who(prey, this.settings) : null;
    // One that has been dead for long, and somebody else sits there by now; or nothing that can be brought down.
    if (who === null || who.generation !== generation || !canBeFought(who.species)) return;
    this.isFelled(prey, who, m, nowMs);
  }

  /** It is dead, once and for all, and everybody who had a part in it gets what that is worth. `m`: she who did it, or whose helper. Left out: another animal, or somebody who goes with nobody. */
  private isFelled(prey: string, who: Being, m: Member | undefined, nowMs: number): void {
    const worldMs = this.worldMs(nowMs), { generation } = who;
    // Dead it is, whoever is left to learn from it.
    this.referee.gone(prey);
    this.hurtNow.delete(prey);
    this.knocks.over(prey);
    this.tamer.over(prey, worldMs);
    this.seatsAre([this.wild.falls(prey, worldMs, this.settings)], nowMs);
    const lay = this.herd.placeOf(prey);
    if (lay !== null) this.lay.set(prey, lay);
    this.herd.over(prey);
    const xp = this.keeper.fell(this.alone ? m : undefined, who, worldMs);
    if (xp === null) return;
    const stands = (id: string): Stands | null => {
      const her = this.byId(id);
      return her === undefined || her.seat < 0 || !her.placed || isDead(her.life) ? null : { at: spotOf(her), idle: nowMs - her.handsAt };
    };
    for (const { id, kind, way, percent, beside } of this.merits.settle(this.which(prey), m === undefined ? null : doerOf(m.id), nowMs, this.settings, stands)) {
      const her = kind === 'player' ? this.byId(id) : undefined, hers = Math.round((xp * percent) / 100);
      // She who was there as it fell hears of it in any case, and so do her quests: they have their own rules.
      if (her === undefined || (hers <= 0 && her !== m)) continue;
      this.hasHappened({ what: 'felled', who: id, prey, generation, xp: hers, why: way, ...(beside === null ? {} : { beside }) }, undefined, nowMs);
      this.keeper.reward(her, hers, 0);
      const at = spotOf(her);
      for (const own of this.tamer.learns(her, hers, (there) => Math.hypot(there.x - at.wx, there.z - at.wz) <= BESIDE_HER, worldMs)) her.link?.port.send({ kind: 'no', words: `${own.name} is level ${own.life.level} · ${spareOf(own)} to spend` });
    }
  }

  /** She takes something up or puts it away. Where her nest's ground is the host doesn't know, so on its mound counts as in it; her phone is stricter. */
  private onEquip(link: Connection, m: Member, { id, on }: Ask & { readonly ask: 'equip' }, nowMs: number): void {
    const { life, profile } = m, at = spotOf(m), home = homeOf(life.home).at;
    if (isEquipped(life, id) === on) return;
    const shelter = !m.placed ? null : isIn(profile) ? 'school' : Math.hypot(at.wx - home.wx, at.wz - home.wz) < HOME_WIDE ? 'nest' : null;
    const why = isUnlocked(antOf(m), id, this.settings) ? whyKept({ dead: isDead(life), shelter, fought: this.sinceFight(m, nowMs) }, on) : 'You can’t do that';
    if (why !== '') {
      link.port.send({ kind: 'no', words: why });
      return;
    }
    const unequipped = withEquipped(life, id, on);
    if (unequipped === undefined) delete life.unequipped;
    else life.unequipped = unequipped;
    this.tellLife(m);
    this.mustSave += 1;
  }

  /** She puts points she has earned into what she likes, or (null) takes all she has ever spent back. Her page dims its buttons by the same rules. */
  private onSpend(link: Connection, m: Member, on: Points | null): void {
    // In the tutorial anthill that waits until the lesson about it has come.
    const { life } = m, learning = !hasCome(m.profile, 'spend'), why = on === null ? whyNoReset(life, learning) : whyNotSpend(life, on, learning);
    if (why !== '') {
      link.port.send({ kind: 'no', words: why });
      return;
    }
    if (on === null) takeBack(life);
    else spendPoints(life, on);
    if (on !== null) this.quests.did(m, 'spend');
    this.tellLife(m);
    this.mustSave += 1;
  }

  /** ms since she was last in a fight. Whatever could get her out of one asks here first and compares it with `FOUGHT_MS`: a shelter, a journey, another ant to be. Her phone may be ahead by a moment. */
  private sinceFight({ foughtAt }: Member, nowMs: number): number {
    return nowMs - foughtAt + AHEAD_MS;
  }

  /** Of a nestmate or a guardian, who go by their own rules. */
  private onHelper(id: string, helper: { readonly ant: AntKindId; readonly life: Life; readonly pose: WirePose } | undefined, { id: ability, does, target }: Ask & { readonly ask: 'ability' }, nowMs: number): void {
    if (helper === undefined) return;
    const { ant, life, pose } = helper;
    this.referee.judge({ id, kind: ant, growth: life.growth, at: world(pose.x / STEPS_PER_CM, pose.z / STEPS_PER_CM), height: pose.height / STEPS_PER_CM, down: isDead(life), mate: true }, ability, does, target, 1, nowMs, this.settings);
  }

  /** Whoever holds on is in a fight for as long as she does, and has to let go when she can't have any breath left. */
  private holdOn(passed: number, nowMs: number): void {
    const seconds = Math.min(LIVES_MOST_MS, Math.max(0, passed)) / 1000;
    for (const [who, { on, place }] of this.referee.holding()) {
      const guard = guardPartsOf(who), mate = guard === null ? this.homes.mate(who) : this.byId(guard.owner)?.escort.guards.find((g) => g.n === guard.n), her = mate ?? this.byId(who);
      if (her === undefined) continue;
      // Whoever hangs on it bites on the beat (`Fight.cling`). What she herself bites comes as a bite.
      // Whoever helps to put it to sleep bites for that, and not at all once it sleeps.
      const leads = this.goesWith(who), dozes = mate !== undefined && this.knocks.drowsy.isKnocked(on, this.worldMs(nowMs)), jaws = { kind: her.ant, growth: her.life.growth };
      if (dozes && this.knocks.drowsy.of(on, this.worldMs(nowMs), this.settings)?.asleep === true) continue;
      if (dozes && nowMs >= (this.dozes.get(who) ?? 0) && (this.alone || leads !== undefined)) {
        this.dozes.set(who, nowMs + TORPOR.help.every * 1000);
        this.knocks.dosed((leads ?? this.seats.find((s) => s !== null))?.player ?? '', jaws, 'help', on, null, this.worldMs(nowMs), HELP.share);
      }
      const points = mate === undefined ? 0 : (feltAt(insectParts(on)?.species ?? '', place, biteOf(jaws)) * HELP.share * (dozes ? TORPOR.help.hurts : 1) * seconds) / HELP.every;
      this.merits.held(doerOf(who), this.which(on), seconds, world(her.pose.x / STEPS_PER_CM, her.pose.z / STEPS_PER_CM), nowMs, points);
      if (mate !== undefined) this.tellBit(on, who, place, biteOf(jaws) * HELP.share, this.walkerOf(who), nowMs, HELP.every * 1000);
      this.bittenOff(on, points, nowMs, leads);
    }
    this.merits.tidy(nowMs);
    const spent = this.referee.step(seconds, this.settings, (id) => {
      const her = this.byId(id);
      return her === undefined ? undefined : antOf(her);
    });
    for (const m of this.seats) {
      if (m === null) continue;
      // Nobody can hold on for long without her own doing: it takes her breath.
      if (this.referee.heldBy(m.id) !== null) m.foughtAt = m.handsAt = nowMs;
      if (spent.includes(m.id)) m.link?.port.send({ kind: 'cant', id: 'grip', words: 'Out of breath. You had to let go' });
    }
  }

  // ---------------------------------------------------------------------------
  // Travelling
  // ---------------------------------------------------------------------------

  /** From one marked place to another. Nothing of her life changes by it, and it is no way she went. */
  private onTravel(link: Connection, m: Member, to: string, nowMs: number): void {
    const { life: { home }, profile, pose } = m, at = spotOf(m);
    const still = m.placed && pose.mode === SURFACE ? nowMs - m.movedAt : 0;
    const no = whyNot({ dead: isDead(m.life), profile, home, at, holds: m.holding !== null, still, since: nowMs - m.arrivedAt, fought: this.sinceFight(m, nowMs) }, to);
    const beacon = beaconOf(to), spot = no !== null ? null : beacon === null ? this.freeSpot(m, wakeSpot) : this.freeArrival(beacon, m);
    if (spot === null) {
      const why = no ?? 'full';
      link.port.send({ kind: 'no', words: NO_TRAVEL[why], why });
      return;
    }
    const from = placeHere(at, home) ?? '';
    m.escort.travels(pose);
    this.putAt(m, spot);
    m.freeHeight = true;
    m.put = 'travel';
    pose.speed = pose.repose = 0;
    this.isElsewhere(m, nowMs);
    this.hasHappened({ what: 'travelled', who: m.id, from, to }, undefined, nowMs);
    this.mustSave += 1;
  }

  private freeArrival(beacon: Beacon, m: Member): WorldPoint | null {
    for (let i = 0; i < ARRIVALS; i += 1) {
      const spot = arrivalSpot(beacon, i);
      if (!this.isTaken(spot, m)) return spot;
    }
    return null;
  }

  /** At one of the hidden places on her own feet: from now on she knows the way there. */
  private findPlace(m: Member, at: WorldPoint): void {
    const beacon = beaconNear(at, HERE), { found } = m.profile;
    if (beacon === null || beacon.main || found.length >= MOST_FOUND || found.includes(beacon.name)) return;
    found.push(beacon.name);
    m.profileNews = 'now';
    this.mustSave += 1;
  }

  // ---------------------------------------------------------------------------
  // Moving
  // ---------------------------------------------------------------------------

  /** Centimetres a second this ant may cover right now. */
  private topSpeed(member: Member, nowMs: number): number {
    const ant = antOf(member), top = topSpeedOf(ant, this.settings);
    // On an animal she goes as fast as that.
    const on = this.takenBy(member.id, nowMs);
    if (on !== null) return Math.max(top, isFlier(this.tamer.find(on)?.species ?? '') ? RIDE.host.flies : RIDE.host.fastest);
    if (member.pose.mode === AIR && nowMs - (this.steppedOff.get(member.id) ?? -Infinity) < FLUNG_MS) return Math.max(top, RIDE.host.fastest);
    return nowMs < this.easeUntil ? Math.max(top, topSpeedOf(ant, this.before)) : top;
  }

  private earned(member: Member, ms: number, nowMs: number): number {
    return (this.topSpeed(member, nowMs) * SPEED_SLACK * ms) / 1000;
  }

  private onClaim(link: Connection, m: Member, view: DataView, nowMs: number): void {
    const phoneMs = view.getUint32(2, true);
    m.clock.hear(phoneMs, nowMs);
    // The dead go nowhere.
    if (isDead(m.life)) return;
    if (view.getUint8(1) !== m.correction) {
      // Sent before she heard about the last refusal. If that goes on, it got lost.
      if (nowMs - m.correctedAt > 1000) {
        m.correctedAt = nowMs;
        if (m.put === null) link.port.send(writeCorrection(m.correction, m.pose));
        else this.sayPut(m);
      }
      return;
    }
    m.corrected = false;
    const next = readPose(view, 6, this.claim);
    next.growth = Math.round(m.life.growth * 255);
    // Nobody sleeps on the way somewhere, in the air or in the water.
    if (next.mode !== SURFACE || next.speed > 0 || next.repose >= REPOSES.length) next.repose = 0;

    const passed = Math.max(0, nowMs - m.budgetAt);
    m.budgetAt = nowMs;
    const credit = nowMs < m.creditUntil;
    m.budget += this.earned(m, passed, nowMs);
    m.fall += (FALL_SPEED * passed) / 1000;
    if (!credit) {
      m.budget = Math.min(m.budget, this.earned(m, SAVED_MS, nowMs));
      m.fall = Math.min(m.fall, (FALL_SPEED * SAVED_MS) / 1000);
    }

    const airborne = next.mode === AIR || m.pose.mode === AIR;
    const across = Math.hypot(next.x - m.pose.x, next.z - m.pose.z) / STEPS_PER_CM;
    const rise = m.freeHeight ? 0 : (next.height - m.pose.height) / STEPS_PER_CM;
    const dropped = airborne && rise < 0 ? -rise : 0;
    // Under the sea she bobs up faster than she can swim. Only down there, so it is no way to climb.
    const bobbing = rise > 0 && next.mode === WATER && next.height <= SURF * STEPS_PER_CM;
    const cost = dropped > 0 || bobbing ? across : Math.hypot(across, rise);

    const real = next.mode <= 2 && Math.abs(next.x) <= HALF_ISLAND && Math.abs(next.z) <= HALF_ISLAND
      && next.height >= LOWEST * STEPS_PER_CM && next.height <= HIGHEST * STEPS_PER_CM;
    if (!real || (!this.alone && (cost > m.budget || dropped + (bobbing ? rise : 0) > m.fall))) {
      if (m.freeHeight && real) m.pose.height = next.height;
      this.refuse(link, m, nowMs);
      return;
    }
    const taken = this.takenBy(m.id, nowMs), under = taken === null ? null : this.herd.placeOf(taken);
    if (!this.alone && ((under !== null && Math.hypot(under.x - next.x / STEPS_PER_CM, under.z - next.z / STEPS_PER_CM) > RIDE.host.apart) || !this.mayBeAloft(m, next, passed, nowMs))) {
      copyWirePose(m.pose, m.footing);
      this.refuse(link, m, nowMs);
      return;
    }

    // Where she is put is no way she went. Nor is more than she could have gone, whatever her phone says of her own world.
    // And what an animal has carried her she hasn't walked.
    if (m.placed && !m.freeHeight && taken === null) {
      const went = Math.min(cost, this.earned(m, Math.min(passed, SAVED_MS), nowMs));
      if (next.mode === SURFACE && m.pose.mode === SURFACE) m.walked += went;
      else if (next.mode === AIR && m.pose.mode === AIR && canFly(antOf(m))) m.flown += went;
    }
    m.budget -= cost;
    m.fall -= dropped + (bobbing ? rise : 0);
    m.freeHeight = false;
    m.put = null;
    this.stats.accepted += 1;
    // How fast the legs go is only for show, but nobody should be shown nonsense.
    const fastest = Math.max(this.topSpeed(m, nowMs) * SPEED_SLACK, airborne ? FALL_SPEED : 0) * SPEED_STEPS;
    next.speed = Math.min(next.speed, Math.round(fastest));
    m.stamp = Math.max(m.stamp + 1, Math.min(nowMs, m.clock.toOurs(phoneMs)));
    m.agreedAt = Math.max(m.agreedAt, Math.min(nowMs, m.stamp));
    if (m.placed && sameWirePose(next, m.pose)) return;
    if (next.x !== m.pose.x || next.z !== m.pose.z || next.height !== m.pose.height) {
      m.activeAt = m.movedAt = nowMs;
      // Taken along by what she stands on her own legs are still.
      if (next.speed > 0) m.handsAt = nowMs;
    }
    m.placed = true;
    copyWirePose(m.pose, next);
    if (next.mode !== AIR) copyWirePose(m.footing, next);
    this.poseVersion += 1;
    m.version = this.poseVersion;
  }

  /** The longest and highest this ant may honestly be aloft without wings: ms, and cm above where she left. */
  private hopLimits(m: Member, nowMs: number): { ms: number; rise: number; least: number } {
    const ant = antOf(m);
    let ms = 0, rise = 0, least = LEAST_FALL;
    for (const s of nowMs < this.easeUntil ? [this.settings, this.before] : [this.settings]) {
      ms = Math.max(ms, (s.hopUp + s.hopDown) * 1000 + HANG_SLACK_MS);
      rise = Math.max(rise, hopHeightOf(ant, s) * HOP_SLACK + topSpeedOf(ant, s) * SPEED_SLACK * s.hopUp + 0.2);
      least = Math.min(least, terminalSpeed(ant, s) * 100 * LEAST_SHARE);
    }
    return { ms, rise, least };
  }

  /** Something holds her up there: she hangs in a spider's web, or an animal has her in its jaws. */
  private isHeldUp(m: Member, { x, z, height }: WirePose): boolean {
    const by = this.nets.hangsAt(m.id), near = (at: Vec3, cm: number): boolean => Math.hypot(at.x - x / STEPS_PER_CM, at.y - height / STEPS_PER_CM, at.z - z / STEPS_PER_CM) < cm;
    if (by !== null && near(by, SWINGS)) return true;
    for (const { now } of this.herd.values()) if (now.holds && now.after === m.id && near(v3(now.x / STEPS_PER_CM, now.height / STEPS_PER_CM, now.z / STEPS_PER_CM), this.longOf(now.name) + HITS)) return true;
    return false;
  }

  /** Wings, or a hop no longer and no higher than this world allows, or really falling. Or something holds her there. */
  private mayBeAloft(m: Member, next: WirePose, passed: number, nowMs: number): boolean {
    if (next.mode !== AIR || canFly(antOf(m)) || this.isHeldUp(m, next)) {
      m.airMs = null;
      return true;
    }
    if (m.airMs === null) {
      m.airMs = 0;
      m.airFrom = next.height;
      if (!m.placed) copyWirePose(m.footing, next);
      return true;
    }
    m.airMs += passed <= STRUGGLING_MS ? passed : Math.max(FRAME_MOST_MS, passed * SILENCE_SHARE);
    const { ms, rise, least } = this.hopLimits(m, nowMs);
    if ((next.height - m.airFrom) / STEPS_PER_CM > rise) return false;
    const hanging = m.airMs - ms;
    return hanging <= 0 || (m.airFrom - next.height) / STEPS_PER_CM >= (hanging / 1000) * least;
  }

  private refuse(link: Connection, m: Member, nowMs: number): void {
    this.stats.refused += 1;
    m.correction = (m.correction + 1) % 256;
    m.correctedAt = nowMs;
    m.corrected = true;
    m.airMs = null;
    m.pose.speed = 0;
    if (m.placed) {
      this.poseVersion += 1;
      m.version = this.poseVersion;
      m.stamp = Math.max(m.stamp + 1, nowMs);
    }
    link.port.send(writeCorrection(m.correction, m.pose));
  }

  // ---------------------------------------------------------------------------
  // Time
  // ---------------------------------------------------------------------------

  /** Call about every `STEP_MS`. */
  step(nowMs: number): void {
    // If the host itself was stopped (a phone put in a pocket, playing solo),
    // nobody could have been heard. That isn't their silence.
    const passed = nowMs - this.steppedAt;
    if (passed > 2000) for (const link of this.links) link.heardAt = Math.max(link.heardAt, nowMs - 2000);
    this.steppedAt = nowMs;
    this.tidy(nowMs);
    this.keepAll(passed, nowMs);
    this.holdOn(passed, nowMs);

    // TERRITORIES WAKE AND SLEEP HERE: after everyone's place is settled and
    // before anybody is told anything. World ants will move here too.
    this.visitors.length = 0;
    for (const m of this.seats) {
      if (m !== null && m.placed && !isIn(m.profile)) this.visitors.push({ id: m.id, at: spotOf(m) });
    }
    this.territories.step(this.visitors, this.worldMs(nowMs));

    for (const link of this.links) {
      const { member: m, around } = link;
      if (m === null) continue;
      this.show(link, m, nowMs);
      const { x, z } = this.centreOf(m);
      around.step(x, z, !m.placed);
    }
    if (this.knocks.drowsy.size > 0 && this.knocks.step(this.worldMs(nowMs), this.links.size === 0)) this.soon();
    this.mindReins(nowMs);
    this.mindBeasts(nowMs);
    this.lookForGuards(nowMs);
    this.countRegions(nowMs);
    this.spoil(nowMs);
  }

  /** Send one phone whatever has changed around its ant. */
  private show(link: Connection, me: Member, nowMs: number): void {
    const { shown, shownAt, repeats } = link, spot = this.reins.spotOf(me.id);
    this.writer.begin(nowMs - this.startedAt);
    for (let seat = 0; seat < MOST_SEATS; seat += 1) {
      const her = this.seats[seat];
      if (her === null || her === me) continue;
      // How high she is herself isn't known yet when she has only just been put somewhere.
      const own = Math.hypot(her.pose.x - me.pose.x, her.pose.z - me.pose.z, me.freeHeight ? 0 : her.pose.height - me.pose.height) / STEPS_PER_CM, far = spot === null ? own : Math.min(own, Math.hypot(her.pose.x / STEPS_PER_CM - spot.x, her.pose.height / STEPS_PER_CM - spot.y, her.pose.z / STEPS_PER_CM - spot.z));
      const known = shown[seat] !== 0;
      // Nor is one who was put somewhere else still standing where she was.
      if (!her.placed || isApart(her, me) || far > (known ? SEEN_WITHIN * EDGE : SEEN_WITHIN)) {
        if (!known) continue;
        this.writer.ant(seat, nowMs - her.stamp, her.pose, OUT_OF_SIGHT);
        shown[seat] = 0;
        if (her.holding !== null) this.seesWith(link, me, her.holding);
        continue;
      }
      const waited = nowMs - shownAt[seat];
      if (shown[seat] !== her.version) {
        // A few milliseconds early is on time: steps don't land exactly.
        if (known && far > NEAR && waited < (far > MIDDLE ? FAR_GAP_MS : MIDDLE_GAP_MS) - 5) continue;
        shown[seat] = her.version;
        repeats[seat] = 0;
        if (!known && her.holding !== null) this.seesWith(link, me, her.holding);
      } else if (repeats[seat] < REPEATS && waited >= REPEAT_GAP_MS) repeats[seat] += 1;
      else continue;
      shownAt[seat] = nowMs;
      this.writer.ant(seat, nowMs - her.stamp, her.pose);
    }
    const view = this.writer.finish();
    if (view !== null) link.port.send(view);
  }

  /** Somebody with this in her jaws has come into sight or gone out of it. */
  private seesWith({ around }: Connection, me: Pick<Member, 'id' | 'pose'>, thing: string): void {
    const { x, z } = this.centreOf(me);
    around.carried(thing, x, z);
  }

  // ---------------------------------------------------------------------------
  // Keeping
  // ---------------------------------------------------------------------------

  /** Times in a save are on the caller's clock, so only a caller with a wall clock should keep one. */
  save(nowMs: number): RoomSave | null {
    if (this.creator === '') return null;
    // In a world of her own the helpers come anew each time.
    const people = [...this.members.values()].filter((m) => !this.isHelper(m.player)).map((m) => ({
      player: m.player, id: m.id, name: m.name, ant: m.ant,
      seenAt: m.link === null ? m.seenAt : nowMs, pose: m.hasPlace ? { ...m.pose } : null, life: keptLife(m.life), profile: m.profile,
      // Nobody knows yet how high she is there.
      ...(m.freeHeight && m.stood === null ? { put: m.put ?? 'home' } : {}), ...escortOf(m), ...(m.gone && !this.alone ? { gone: true as const } : {}),
    }));
    // Nobody holds anything after a restart: it lies where she stood.
    const things = [...this.moved.values()].map((t): ThingState => {
      const f = t.by === undefined ? undefined : this.whoIs(t.by[0].id)?.footing;
      return f === undefined ? t : { name: t.name, n: t.n, at: [f.x, f.height, f.z, f.turn], ...keptIn(t), ...(t.piece === undefined ? {} : { piece: t.piece }) };
    });
    const houses = this.homes.save(this.worldMs(nowMs)), wild = this.wild.list(this.worldMs(nowMs)), webs = this.webs.list(this.worldMs(nowMs), this.settings), chat = this.chat.save(nowMs);
    return { format: 1, at: nowMs, lay: LAY, bornAt: this.bornAt, creator: this.creator, settings: this.settings, joined: this.joined, things, sources: this.keeper.stock.list(this.worldMs(nowMs)), remains: this.left(), pieces: this.pieces, ...(wild.length === 0 ? {} : { wild }), ...(webs.length === 0 ? {} : { webs }), ...(houses.length === 0 ? {} : { houses }), ...this.tamer.save(this.worldMs(nowMs)), ...(this.knocks.drowsy.size === 0 ? {} : { drowsy: this.knocks.list() }), ...(this.bags.save().length === 0 ? {} : { stores: this.bags.save() }), ...(chat === null ? {} : { chat }), people };
  }

  private restore(raw: unknown, nowMs: number): void {
    const saved = raw as RoomSave | null | undefined;
    if (typeof saved !== 'object' || saved === null || saved.format !== 1 || !Array.isArray(saved.people)) return;
    this.creator = saved.creator;
    this.settings = readSettings(saved.settings);
    this.before = this.settings;
    // Her own world stood still while she was away. A room went on.
    this.bornAt = Math.min(nowMs, this.alone && saved.at !== undefined ? nowMs - Math.max(0, saved.at - saved.bornAt) : saved.bornAt);
    this.joined = saved.joined;
    // Laid out anew since, a name would mean another pebble.
    const same = (saved.lay ?? 1) === LAY;
    this.pieces = Number.isSafeInteger(saved.pieces) ? Math.max(0, saved.pieces as number) : 0;
    for (const raw of saved.things ?? []) {
      const t = readThing(raw);
      if (t === null || (t.at === undefined && t.off !== true) || (!same && !isPiece(t.name))) continue;
      if (isPiece(t.name)) this.pieces = Math.max(this.pieces, Number(t.name.slice(2)));
      this.keepOut(t.name, t);
      this.changes = Math.max(this.changes, t.n);
    }
    for (const raw of (saved.sources ?? []).slice(0, MOST_SOURCES)) {
      const source = readSource(raw);
      if (source !== null) this.keeper.stock.put(source);
    }
    for (const raw of saved.remains?.carcasses ?? []) {
      const carcass = readCarcass(raw);
      if (carcass !== null) this.carcasses.set(carcass.name, carcass);
    }
    this.tunnel = readTunnel(saved.remains?.tunnel);
    for (const raw of Array.isArray(saved.wild) ? saved.wild as unknown[] : []) {
      const seat = readSeat(raw);
      if (seat !== null) this.wild.put(seat);
    }
    // In a world from before this was kept, whoever lies there dead would be about as well. Since when it has been dead its meat knows.
    for (const { name, at } of this.keeper.stock.list(this.worldMs(nowMs))) if (foodOf(name) === 'meat' && this.wild.isIn(name, Infinity)) this.wild.falls(name, at, this.settings);
    for (const raw of Array.isArray(saved.webs) ? saved.webs as unknown[] : []) {
      const web = readWebState(raw);
      if (web !== null) this.webs.put(web);
    }
    this.homes.restore(saved.houses);
    this.tamer.open(saved);
    this.knocks.open(saved.drowsy, saved.at === undefined ? undefined : Math.max(0, saved.at - saved.bornAt));
    this.bags.open(saved.stores);
    this.chat.open(saved.chat, nowMs);
    for (const p of saved.people) {
      // SOMEBODY WITHOUT A LIFE IS GROWN. Up to v3.0.34 everybody was, and those worlds are still being played: Joshua's own
      // Flyer is in one. She must not wake up tiny and unable to fly because of an update, so only who is new hatches.
      const life = readLife(p.life) ?? grownLife(p.id, p.ant, p.player, FIRST_HOME);
      const member = this.newMember(p.player, p.id, p.name, p.ant, p.seenAt, life.caste === p.ant ? life : { ...life, caste: p.ant }, readProfile(p.profile));
      if (p.pose !== null) {
        copyWirePose(member.pose, p.pose);
        copyWirePose(member.footing, p.pose);
        // She got up when she left. In a world from before v3.0.40 nobody ever lay down.
        member.pose.repose = member.footing.repose = 0;
        member.hasPlace = true;
        member.placed = p.put === undefined;
        member.freeHeight = p.put !== undefined;
        member.put = p.put === 'travel' || p.put === 'home' ? p.put : null;
      }
      member.escort.restore(p.escort);
      member.gone = p.gone === true;
      // Whoever is so long gone that nobody waits for her any more has left without a word: that is old news.
      if (!this.alone && !member.gone && nowMs - p.seenAt < RETURN_MS) this.missing.add(p.player);
      this.members.set(p.player, member);
    }
  }
}
