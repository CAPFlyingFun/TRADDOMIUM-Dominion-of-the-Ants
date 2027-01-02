/**
 * WHAT PHONES AND THE HOST SAY TO EACH OTHER.
 *
 * Rare things (joining, who is here, settings) are plain JSON with a `kind`.
 * Things said many times a second are a few bytes, laid out at the bottom.
 *
 *   phone → host   hello · settings · who · grab · drop · ask · rest · try · bye     + claim, ping
 *                  walks · for · call · answer · order · done · say                                 + mates, guards, beasts
 *   host → phone   welcome · room · regions · things · thing · life · profile · wake · happened · sources · source · wild · drowsy · web · no · sorry
 *                  mates · called · answer · obeyed · guards · said · unsaid · hangs · left · flung · bit · hers · lent · asked · rides    + view, correction, clock, mates seen, guards seen, beasts seen
 *
 * A claim is what a phone SAYS about its own ant. The host decides.
 *
 * How hungry, thirsty and grown she is runs on all the time, so it comes with the clock,
 * every two seconds. The whole of her life (`life/life.ts`) comes only when something
 * happened to it.
 *
 * What lies about, what was eaten from and what happened is told only to those near it
 * (`Surroundings.ts`), and to whoever comes near later.
 *
 * NESTMATES (`colony/`) are walked by one phone, which offers to (`walks`) and is told by the host that it does (`mates`). What
 * they do it asks for in their name (`for`), and where they are goes to the host in one message for all of them, which passes it
 * on to whoever is near.
 *
 * GUARDIANS (`guard/`) are walked by the phone of the player they go with. The host tells it who they are and how it is with them
 * (`guards`), always all of them, and everybody near is told where they are, always all of them too: whoever isn't named is gone.
 *
 * WILD ANIMALS (`beasts.ts`, `wild/Herd.ts`) are walked by one phone near them, and so are those that are somebody's own. In a room every phone near is told where they are, who has her jaws in one (`hangs`) and how a dead one lies (`left`); whoever
 * was thrown by one another phone walks hears that (`flung`), and whoever walks one that somebody else has bitten (`bit`).
 *
 * Nobody is ever told anybody else's player id: it is what lets a phone take
 * its own seat back, so sharing it would let others take it too.
 *
 * Pure. The server runs this file.
 */
import { BAG, readBag, type Item } from '../bag/bag';
import { isAbilityId, type AbilityId } from '../abilities/table';
import { ANT_KIND_IDS, isAntKindId, type AntKindId } from '../ants/kinds';
import { isSpeciesId, type SpeciesId } from '../ants/species';
import { readChatLine, safeWords, type ChatLine } from '../chat/contract';
import { ACTIVITIES, COLONY, isMate, type Call, type CallNow, type MateReport, type MateState } from '../colony/contract';
import { readMate } from '../colony/readMate';
import { type GuardReport, type GuardSeen, type GuardState, isGuard, MOST_GUARDS } from '../guard/contract';
import { readGuardState } from '../guard/Escort';
import { readCommand, readObeyed, type Command, type Obeyed } from '../orders/contract';
import { newWirePose, POSE_BYTES, readPose, writePose, type WirePose } from './pose';
import { readGoes, readHold, readPlaceSpot, readThing, type ThingState, type WireGoes, type WireHold, type WireSpot } from './things';
import { readTunnel, type TunnelState } from '../fight/tunnel';
import { addressOf } from '../ground/thingName';
import { readCarcass, type CarcassState, type Left } from '../harvest/carcass';
import { isPiece } from '../harvest/contract';
import { readSource, type SourceState } from '../forage/Stock';
import { readAsk, readHappened, type Ask, type Happened } from '../life/happenings';
import { HIGHEST_LEVEL, readLife, type Life } from '../life/life';
import { sortOf } from '../life/names';
import { readAllRecruited, type Recruited } from '../life/recruited';
import { readAllTrusting } from '../tame/book';
import { readDrowsing, type Drowsing } from '../knock/state';
import { readAsked, readLent, type Asked, type Lent } from '../own/wire';
import { isOwnName, readOwnSeen, type OwnSeen, type Trusting } from '../tame/contract';
import { isSchool } from '../school/contract';
import { readProfile, type Profile } from '../quest/profile';
import { CHAT } from '../settings';
import { NO_TRAVEL, type NoTravel } from '../travel/contract';
import type { Seat } from '../wild/contract';
import { readWebState, type WebState } from '../webs/state';
import { readSeat, SEATS_AT_ONCE } from '../wild/Wilds';
import { regionOf } from '../world/regions';
import { readSits } from '../control/Passenger';
import { readStands, type Stands } from '../control/Stands';
import { isHow, type Rides } from '../control/ride';
import { v3, type Vec3 } from '../vec';

/** Raise this when an older phone and a newer host would misunderstand each other. */
export const PROTOCOL = 34;

/** Claims a phone sends each second while its ant is moving. */
export const CLAIM_HZ = 15;
export const CLAIM_MS = 1000 / CLAIM_HZ;
/** How often whoever runs the host should step it. Faster than claims, so none waits long. */
export const STEP_MS = 50;
/** A phone says it is still there this often, moving or not, and is told the time. */
export const PING_MS = 2000;

export const NAME_LENGTH = 24;

export interface Person {
  /** Different for everyone who ever joins this room, and safe to share. */
  readonly id: string;
  /** The small number that stands for this person in the packed messages. */
  readonly seat: number;
  readonly name: string;
  readonly ant: AntKindId;
  readonly speciesId?: SpeciesId;
  /** `#rrggbb` */
  readonly color: string;
}

/** Who is here and what the rules are. Sent whole whenever any of it changes. */
export interface RoomState {
  /** Goes up by one with every change, 0..65535 and round again. */
  readonly version: number;
  /** The id of the one person who may change the settings. */
  readonly creator: string;
  /** Read with `readSettings`. */
  readonly settings: unknown;
  readonly people: readonly Person[];
  /** How many are in each region that has anybody in it, by its id. Not how many are near: that would give a hidden ant away. */
  readonly regions?: Regions;
}

export type Regions = Readonly<Record<string, number>>;

export interface Hello {
  readonly kind: 'hello';
  readonly protocol: number;
  readonly player: string;
  readonly name: string;
  readonly ant: AntKindId;
  readonly speciesId?: SpeciesId;
  /** Used only if this phone turns out to be creating the room. */
  readonly settings: unknown;
  /** The game is already running on this phone and only the connection broke. */
  readonly again: boolean;
  /** The nest she would like to live in, by name. Only somebody new is asked. */
  readonly nest?: string;
}

export type SorryReason = 'full' | 'version' | 'gone' | 'replaced' | 'rubbish';

export interface Welcome {
  readonly kind: 'welcome';
  readonly you: string;
  /** The world's age, and the host's own clock, both ms. */
  readonly worldMs: number;
  readonly hostMs: number;
  readonly at: { readonly wx: number; readonly wz: number };
  /** Where and how she stood when she left, if she is back there. Left out when she was in the air or is new. */
  readonly stood?: WireSpot;
  readonly room: RoomState;
  /** The host has put her there while nobody could tell her: she has travelled. */
  readonly travelled?: true;
  /** How many things round her aren't in their own places. They follow in `things`, if there are any. */
  readonly moved: number;
  /** How it is with her. */
  readonly life: Life;
  /** Her quests, and what she has done so far. */
  readonly profile: Profile;
  /** Dead animals that lie there, and a worm's tunnel. Left out: there are none. */
  readonly remains?: Left<TunnelState>;
  /** It is a world of one's own: this phone alone thinks for all animals, and its word on them is good. Left out: a room. */
  readonly alone?: true;
}

/** Trying things out, in a world of one's own: how grown she is, how full her bars are, the end of her, a new life from the very beginning, and how many times as fast she grows from now on. */
export interface Trial {
  readonly growth?: number;
  readonly food?: number;
  readonly water?: number;
  readonly die?: true;
  readonly hatch?: true;
  readonly growing?: number;
  /** So many levels more, to have points to spend. */
  readonly levels?: number;
}

export type PhoneMessage =
  | Hello
  | { readonly kind: 'settings'; readonly settings: unknown }
  | { readonly kind: 'who' }
  /** She has closed her jaws on this, and holds it so. */
  | { readonly kind: 'grab'; readonly name: string; readonly hold: WireHold }
  /** She lets go of what she has: here, or (without `at`) where it lies, because she never had it off the ground. `goes`: it falls from there, and went so fast. Then her phone says later where it came to rest (`rests` in `Ask`). */
  | { readonly kind: 'drop'; readonly at?: WireSpot; readonly goes?: WireGoes }
  | { readonly kind: 'ask'; readonly ask: Ask }
  /** The menu is open, or the game has been put away: until she is back, nothing of hers runs out, and she doesn't grow. */
  | { readonly kind: 'rest'; readonly on: boolean }
  | { readonly kind: 'try'; readonly what: Trial }
  /** This nest is dug near her, and her phone could walk those who live in it. Null: none is any more. */
  | { readonly kind: 'walks'; readonly nest: string | null }
  /** One of those her phone walks does this. */
  | { readonly kind: 'for'; readonly who: string; readonly does: MateDeed }
  /** She calls for help. */
  | { readonly kind: 'call'; readonly at: Vec3; readonly about: string }
  /** What has come of somebody's call, from the phone that walks those who were called. */
  | { readonly kind: 'answer'; readonly to: string; readonly now: CallNow }
  /** She tells others what to do (`orders/`). And whoever walks one of them says that the order of this number is done; `strays`: she who was to stay was left too far behind. */
  | { readonly kind: 'order'; readonly command: Command }
  | { readonly kind: 'done'; readonly who: string; readonly no: number; readonly strays?: true }
  /** She says something to everybody in the room (`chat/`). */
  | { readonly kind: 'say'; readonly text: string }
  /** In a room: what goes on in a spider's web just now, of those this phone walks, and what anybody here has done to it (`webWords.ts`). */
  | { readonly kind: 'snare'; readonly word: unknown }
  | { readonly kind: 'bye' };

/** What a nestmate does through the host, as a player would. */
export type MateDeed = Extract<PhoneMessage, { readonly kind: 'grab' | 'drop' | 'ask' }>;

export type HostMessage =
  | Welcome
  | { readonly kind: 'room'; readonly room: RoomState }
  /** People have gone from one region to another. */
  | { readonly kind: 'regions'; readonly regions: Regions }
  /**
   * What lies round her out of its place, in parts, after a welcome: from `first` to `last`, what a phone knew of and none of them
   * names has gone home. Later, without either, what she has come near to, and what is of no more concern to her and may as well be at home.
   */
  | { readonly kind: 'things'; readonly first: boolean; readonly last: boolean; readonly things: readonly ThingState[] }
  /** One thing changed hands. */
  | { readonly kind: 'thing'; readonly thing: ThingState }
  /** Her own life, whole. */
  | { readonly kind: 'life'; readonly life: Life }
  /** Her quests and counters, whole. */
  | { readonly kind: 'profile'; readonly profile: Profile }
  /** She wakes, here, or (`by`) has travelled here. Claims count again from this correction on (`CORRECTION`). */
  | { readonly kind: 'wake'; readonly at: { readonly wx: number; readonly wz: number }; readonly correction: number; readonly by?: 'travel'; /** Where and how she stood there before. */ readonly stood?: WireSpot }
  /** Nothing came of what she asked for, and why, in words. `why`: a journey. */
  | { readonly kind: 'no'; readonly words: string; readonly why?: NoTravel }
  /** What she has just done with this ability can't have been, or can't go on: her phone takes it back. */
  | { readonly kind: 'cant'; readonly id: AbilityId; readonly words: string }
  /** To everybody near, and to whoever it happened to. */
  | { readonly kind: 'happened'; readonly happened: Happened }
  /** The sources round her that aren't full, in parts, after a welcome and when she has gone on. All others are. */
  | { readonly kind: 'sources'; readonly sources: readonly SourceState[] }
  /** How it is with one source now. */
  | { readonly kind: 'source'; readonly source: SourceState }
  /** What has happened to wild animals (`wild/`): all of it, in parts, after a welcome, and then whatever changes. Whoever isn't named is as in the beginning. */
  | { readonly kind: 'wild'; readonly seats: readonly Seat[] }
  /** Those that are drowsy or asleep (`knock/`), all of them after a welcome, and then whatever has changed; and those that are wide awake again. Everything in between each phone works out by itself. */
  | { readonly kind: 'drowsy'; readonly drowsy: readonly Drowsing[]; readonly gone?: readonly string[] }
  /** To one player alone (`tame/`): how far she is with some of the wild ones, all of them after a welcome; one without a single meal trusts her no more, or is hers. And how it is with some of the animals that are hers, and those that no longer are. */
  | { readonly kind: 'trusts'; readonly trusts: readonly Trusting[] }
  /** To whoever lives in this nest: what is stored there now (`bag/`). */
  | { readonly kind: 'stored'; readonly nest: string; readonly bag: readonly Item[] }
  | { readonly kind: 'hers'; readonly hers: readonly Recruited[]; readonly gone?: readonly string[] }
  /** Animals of others that she may do something with, or no longer. And all the questions that wait for her about her own (`own/wire.ts`). */
  | { readonly kind: 'lent'; readonly lent: readonly Lent[]; readonly gone?: readonly string[] }
  | { readonly kind: 'asked'; readonly asked: readonly Asked[] }
  /** How it is with a spider's web (`webs/state.ts`): each that isn't whole after a welcome, and then whichever has changed. One with nothing torn is whole again, if somebody lives in it. */
  | { readonly kind: 'web'; readonly web: WebState }
  /**
   * To the phone that walks the ants of this nest: how it is with some of them. `begins`: it has now heard of all of them and
   * walks them from here on, and it is so long since anybody last did, ms of the world's age, or -1: nobody ever has. `over`:
   * another one does from now on.
   */
  | { readonly kind: 'mates'; readonly nest: string; readonly begins?: number; readonly over?: true; readonly mates: readonly MateState[] }
  /** To the same: somebody calls them. */
  | { readonly kind: 'called'; readonly call: Call }
  /** To whoever called: what has come of it. */
  | { readonly kind: 'answer'; readonly now: CallNow }
  /** To whoever gave an order: what has come of it. */
  | { readonly kind: 'obeyed'; readonly obeyed: Obeyed }
  /** To the player they go with: all her guardians. */
  | { readonly kind: 'guards'; readonly guards: readonly GuardState[] }
  /** What was said in the room, to everybody in it. `before`: the last of it from before she came in, in parts after a welcome. And to whoever wanted to say something and may not: why, and what it was. */
  | { readonly kind: 'said'; readonly lines: readonly ChatLine[]; readonly before?: true }
  | { readonly kind: 'unsaid'; readonly words: string; readonly text: string }
  /** In a room, to everybody near but its player: who that is that belongs to somebody, before it is said where it is, and whenever that has changed. */
  | { readonly kind: 'own'; readonly own: readonly OwnSeen[] }
  /** In a room, to everybody near: her jaws are in this animal from now on, or in none. */
  | { readonly kind: 'hangs'; readonly who: string; readonly on: string | null }
  /** To everybody near, and to herself: she sits on this animal from now on, or goes about as it (`control/`), or (null) neither any more. */
  | { readonly kind: 'rides'; readonly who: string; readonly now: Rides | null }
  /** To everybody near her: she stands on this animal, there (`control/Stands.ts`), or (null) on none any more. */
  | { readonly kind: 'stands'; readonly who: string; readonly now: Stands | null }
  /** And how one that was brought down has come to lie, and what tunnel a worm has dug, or (null) that it is no more. */
  | { readonly kind: 'left'; readonly carcass?: CarcassState; readonly tunnel?: TunnelState | null }
  /** To the phone of whoever was thrown, or that walks her: an animal another phone walks has struck her. cm/s. */
  | { readonly kind: 'flung'; readonly who: string; readonly by: string; readonly way: Vec3 }
  /** To the phone that walks this animal: somebody else has bitten it there, so hard. */
  | { readonly kind: 'bit'; readonly on: string; readonly by: string; readonly place: number; readonly points: number }
  /** To everybody near a spider's web, in a room: what goes on in it (`webWords.ts`), and all of it to whoever has only just come near. */
  | { readonly kind: 'snare'; readonly word: unknown }
  | { readonly kind: 'sorry'; readonly why: SorryReason; readonly words: string };

type Loose = Readonly<Record<string, unknown>>;

const isObject = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** The ids phones make for themselves (`app/Game.ts`), with room to spare. */
const PLAYER_ID = /^[\w-]{4,64}$/;

/**
 * A name that is safe to show: one line, no invisible or direction-changing
 * characters, no angle brackets, no towers of accents, 24 characters at most.
 */
export function safeName(raw: unknown): string {
  const text = (typeof raw === 'string' ? raw.slice(0, 200) : '')
    .normalize('NFC')
    .replace(/[\s\u2028\u2029]+/gu, ' ')
    .replace(/[\p{C}<>]/gu, '')
    .replace(/(\p{M}{2})\p{M}+/gu, '$1')
    .trim();
  const cut = [...text].slice(0, NAME_LENGTH).join('').trim();
  return cut === '' ? 'Ant' : cut;
}

const speciesIn = ({ speciesId }: Loose): { readonly speciesId?: SpeciesId } => (isSpeciesId(speciesId) ? { speciesId } : {});

/** What a phone sent, rebuilt from checked parts, or null when it makes no sense. */
export function readPhoneMessage(raw: unknown): PhoneMessage | null {
  if (!isObject(raw)) return null;
  switch (raw.kind) {
    case 'hello':
      if (!isNumber(raw.protocol) || typeof raw.player !== 'string' || !PLAYER_ID.test(raw.player)) return null;
      return {
        kind: 'hello', protocol: raw.protocol, player: raw.player, name: safeName(raw.name),
        ant: isAntKindId(raw.ant) ? raw.ant : ANT_KIND_IDS[0], ...speciesIn(raw), settings: raw.settings, again: raw.again === true,
        ...(sortOf(raw.nest) === 'nest' && !isSchool(raw.nest as string) ? { nest: raw.nest as string } : {}),
      };
    case 'settings':
      return isObject(raw.settings) ? { kind: 'settings', settings: raw.settings } : null;
    case 'grab': {
      const hold = readHold(raw.hold);
      return hold === null || (addressOf(raw.name) === null && !isPiece(raw.name)) ? null : { kind: 'grab', name: raw.name as string, hold };
    }
    case 'drop': {
      if (raw.at === undefined) return { kind: 'drop' };
      const goes = raw.goes === undefined ? null : readGoes(raw.goes);
      const at = readPlaceSpot(raw.at);
      return at === null || (raw.goes !== undefined && goes === null) ? null : { kind: 'drop', at, ...(goes === null ? {} : { goes }) };
    }
    case 'ask': {
      const ask = readAsk(raw.ask);
      return ask === null ? null : { kind: 'ask', ask };
    }
    case 'rest':
      return { kind: 'rest', on: raw.on === true };
    case 'try':
      return isObject(raw.what) ? { kind: 'try', what: readTrial(raw.what) } : null;
    case 'walks':
      return raw.nest === null ? { kind: 'walks', nest: null } : sortOf(raw.nest) === 'nest' ? { kind: 'walks', nest: raw.nest as string } : null;
    case 'for': {
      const does = isMate(raw.who) || isGuard(raw.who) ? readPhoneMessage(raw.does) : null;
      return does?.kind === 'grab' || does?.kind === 'drop' || does?.kind === 'ask' ? { kind: 'for', who: raw.who as string, does } : null;
    }
    case 'call': {
      const at = readAt(raw.at);
      return at === null ? null : { kind: 'call', at, about: sortOf(raw.about) === 'insect' ? (raw.about as string) : '' };
    }
    case 'answer': {
      const now = readCallNow(raw.now);
      return sortOf(raw.to) !== 'player' || now === null ? null : { kind: 'answer', to: raw.to as string, now };
    }
    case 'order': {
      const command = readCommand(raw.command);
      return command === null ? null : { kind: 'order', command };
    }
    case 'done':
      return (isMate(raw.who) || isGuard(raw.who) || isOwnName(raw.who)) && isNumber(raw.no) ? { kind: 'done', who: raw.who as string, no: raw.no, ...(raw.strays === true ? { strays: true as const } : {}) } : null;
    case 'say': {
      const text = safeWords(raw.text);
      return text === '' ? null : { kind: 'say', text };
    }
    case 'snare':
      return isObject(raw.word) ? { kind: 'snare', word: raw.word } : null;
    case 'who':
    case 'bye':
      return { kind: raw.kind };
    default:
      return null;
  }
}

function readTrial(raw: Loose): Trial {
  const share = (v: unknown): number | undefined => (isNumber(v) ? Math.min(1, Math.max(0, v)) : undefined), out: Record<string, unknown> = {};
  for (const id of ['growth', 'food', 'water'] as const) if (share(raw[id]) !== undefined) out[id] = share(raw[id]);
  if (raw.die === true) out.die = true;
  if (raw.hatch === true) out.hatch = true;
  if (isNumber(raw.growing)) out.growing = Math.min(100, Math.max(0, raw.growing));
  if (Number.isInteger(raw.levels) && (raw.levels as number) > 0) out.levels = Math.min(HIGHEST_LEVEL, raw.levels as number);
  return out;
}

function readAt(raw: unknown): Vec3 | null {
  return isObject(raw) && isNumber(raw.x) && isNumber(raw.y) && isNumber(raw.z) ? v3(raw.x, raw.y, raw.z) : null;
}

/** The name of a wild animal, or of one that is somebody's own. */
const isAnimal = (name: unknown): name is string => sortOf(name) === 'insect' || isOwnName(name);

const CALL_STATES: readonly CallNow['state'][] = ['quiet', 'none', 'coming', 'there'];
function readCallNow(raw: unknown): CallNow | null {
  if (!isObject(raw) || !CALL_STATES.includes(raw.state as CallNow['state']) || !isNumber(raw.coming) || !isNumber(raw.there) || !isNumber(raw.seconds)) return null;
  const many = (v: number): number => Math.min(COLONY.length, Math.max(0, Math.round(v)));
  return { state: raw.state as CallNow['state'], coming: many(raw.coming), there: many(raw.there), seconds: Math.min(600, Math.max(0, raw.seconds)) };
}

function readPerson(raw: unknown): Person | null {
  if (!isObject(raw) || typeof raw.id !== 'string' || !isNumber(raw.seat) || !isAntKindId(raw.ant)) return null;
  const color = typeof raw.color === 'string' && /^#[0-9a-f]{6}$/.test(raw.color) ? raw.color : '#ffffff';
  return { id: raw.id, seat: raw.seat, name: safeName(raw.name), ant: raw.ant, ...speciesIn(raw), color };
}

function readRoom(raw: unknown): RoomState | null {
  if (!isObject(raw) || !isNumber(raw.version) || typeof raw.creator !== 'string' || !Array.isArray(raw.people)) return null;
  const people = raw.people.map(readPerson).filter((p) => p !== null);
  return { version: raw.version, creator: raw.creator, settings: raw.settings, people, ...(isObject(raw.regions) ? { regions: readRegions(raw.regions) } : {}) };
}

const readLeft = ({ carcasses, tunnel }: Loose): Left<TunnelState> => ({ carcasses: Array.isArray(carcasses) ? carcasses.map(readCarcass).filter((c) => c !== null) : [], tunnel: readTunnel(tunnel) });

const readRegions = (raw: Loose): Regions =>
  Object.fromEntries(Object.entries(raw).filter(([id, n]) => regionOf(id) !== null && Number.isSafeInteger(n) && (n as number) > 0)) as Regions;

export function readHostMessage(raw: unknown): HostMessage | null {
  if (!isObject(raw)) return null;
  switch (raw.kind) {
    case 'welcome': {
      const room = readRoom(raw.room), life = readLife(raw.life);
      if (room === null || life === null || typeof raw.you !== 'string' || !isNumber(raw.worldMs) || !isNumber(raw.hostMs)) return null;
      if (!isObject(raw.at) || !isNumber(raw.at.wx) || !isNumber(raw.at.wz)) return null;
      const stood = readPlaceSpot(raw.stood);
      return {
        kind: 'welcome', you: raw.you, worldMs: raw.worldMs, hostMs: raw.hostMs, at: { wx: raw.at.wx, wz: raw.at.wz }, room, moved: isNumber(raw.moved) ? raw.moved : 0, life, profile: readProfile(raw.profile),
        ...(stood === null ? {} : { stood }), ...(raw.travelled === true ? { travelled: true as const } : {}), ...(isObject(raw.remains) ? { remains: readLeft(raw.remains) } : {}), ...(raw.alone === true ? { alone: true as const } : {}),
      };
    }
    case 'room': {
      const room = readRoom(raw.room);
      return room === null ? null : { kind: 'room', room };
    }
    case 'regions':
      return isObject(raw.regions) ? { kind: 'regions', regions: readRegions(raw.regions) } : null;
    case 'things':
      return Array.isArray(raw.things) ? { kind: 'things', first: raw.first === true, last: raw.last === true, things: raw.things.map(readThing).filter((t) => t !== null) } : null;
    case 'thing': {
      const thing = readThing(raw.thing);
      return thing === null ? null : { kind: 'thing', thing };
    }
    case 'life': {
      const life = readLife(raw.life);
      return life === null ? null : { kind: 'life', life };
    }
    case 'profile':
      return isObject(raw.profile) ? { kind: 'profile', profile: readProfile(raw.profile) } : null;
    case 'no':
      return typeof raw.words === 'string' ? { kind: 'no', words: raw.words.slice(0, 120), ...(typeof raw.why === 'string' && Object.hasOwn(NO_TRAVEL, raw.why) ? { why: raw.why as NoTravel } : {}) } : null;
    case 'cant':
      return isAbilityId(raw.id) && typeof raw.words === 'string' ? { kind: 'cant', id: raw.id, words: raw.words.slice(0, 120) } : null;
    case 'wake': {
      const stood = readPlaceSpot(raw.stood);
      return isObject(raw.at) && isNumber(raw.at.wx) && isNumber(raw.at.wz) && isNumber(raw.correction)
        ? { kind: 'wake', at: { wx: raw.at.wx, wz: raw.at.wz }, correction: raw.correction, ...(raw.by === 'travel' ? { by: 'travel' as const } : {}), ...(stood === null ? {} : { stood }) } : null;
    }
    case 'happened': {
      const happened = readHappened(raw.happened);
      return happened === null ? null : { kind: 'happened', happened };
    }
    case 'sources':
      return Array.isArray(raw.sources) ? { kind: 'sources', sources: raw.sources.map(readSource).filter((s) => s !== null) } : null;
    case 'source': {
      const source = readSource(raw.source);
      return source === null ? null : { kind: 'source', source };
    }
    case 'wild':
      return Array.isArray(raw.seats) ? { kind: 'wild', seats: raw.seats.slice(0, SEATS_AT_ONCE).map(readSeat).filter((s) => s !== null) } : null;
    case 'drowsy':
      return Array.isArray(raw.drowsy) ? { kind: 'drowsy', drowsy: raw.drowsy.slice(0, 40).flatMap((one) => readDrowsing(one) ?? []), ...(Array.isArray(raw.gone) ? { gone: raw.gone.filter((n): n is string => sortOf(n) === 'insect') } : {}) } : null;
    case 'trusts':
      return Array.isArray(raw.trusts) ? { kind: 'trusts', trusts: readAllTrusting(raw.trusts) } : null;
    case 'hers':
      return Array.isArray(raw.hers) ? { kind: 'hers', hers: readAllRecruited(raw.hers), ...(Array.isArray(raw.gone) ? { gone: raw.gone.filter(isOwnName) } : {}) } : null;
    case 'stored':
      return sortOf(raw.nest) === 'nest' ? { kind: 'stored', nest: raw.nest as string, bag: readBag(raw.bag, BAG.stored) } : null;
    case 'web': {
      const web = readWebState(raw.web);
      return web === null ? null : { kind: 'web', web };
    }
    case 'mates':
      return sortOf(raw.nest) !== 'nest' || !Array.isArray(raw.mates) ? null : {
        kind: 'mates', nest: raw.nest as string, ...(isNumber(raw.begins) ? { begins: raw.begins } : {}), ...(raw.over === true ? { over: true as const } : {}), mates: raw.mates.map(readMate).filter((m) => m !== null),
      };
    case 'called': {
      const call = isObject(raw.call) ? raw.call : {}, at = readAt(call.at);
      return at === null || sortOf(call.by) !== 'player' ? null : { kind: 'called', call: { by: call.by as string, at, about: sortOf(call.about) === 'insect' ? (call.about as string) : '' } };
    }
    case 'answer': {
      const now = readCallNow(raw.now);
      return now === null ? null : { kind: 'answer', now };
    }
    case 'obeyed': {
      const obeyed = readObeyed(raw.obeyed);
      return obeyed === null ? null : { kind: 'obeyed', obeyed };
    }
    case 'guards':
      return Array.isArray(raw.guards) ? { kind: 'guards', guards: raw.guards.slice(0, MOST_GUARDS).map(readGuardState).filter((g) => g !== null) } : null;
    case 'said':
      return Array.isArray(raw.lines) ? { kind: 'said', lines: raw.lines.slice(0, CHAT.kept).map(readChatLine).filter((l) => l !== null), ...(raw.before === true ? { before: true as const } : {}) } : null;
    case 'unsaid':
      return typeof raw.words === 'string' ? { kind: 'unsaid', words: raw.words.slice(0, 120), text: safeWords(raw.text) } : null;
    case 'lent':
      return Array.isArray(raw.lent) ? { kind: 'lent', lent: raw.lent.flatMap((one) => readLent(one) ?? []), ...(Array.isArray(raw.gone) ? { gone: raw.gone.filter(isOwnName) } : {}) } : null;
    case 'asked':
      return Array.isArray(raw.asked) ? { kind: 'asked', asked: raw.asked.flatMap((one) => readAsked(one) ?? []) } : null;
    case 'own':
      return Array.isArray(raw.own) ? { kind: 'own', own: raw.own.slice(0, 40).map(readOwnSeen).filter((o) => o !== null) } : null;
    case 'stands': {
      const now = isObject(raw.now) && isOwnName(raw.now.on) ? readStands(raw.now.on, raw.now) : null;
      return sortOf(raw.who) === 'player' && (raw.now === null || now !== null) ? { kind: 'stands', who: raw.who as string, now } : null;
    }
    case 'rides': {
      const now = isObject(raw.now) ? raw.now : null, sits = readSits(now?.sits);
      return sortOf(raw.who) === 'player' ? { kind: 'rides', who: raw.who as string, now: now !== null && isOwnName(now.on) && isHow(now.how) ? { on: now.on, how: now.how, ...(sortOf(now.jaws) === 'player' ? { jaws: now.jaws as string } : {}), ...(sits === null ? {} : { sits }) } : null } : null;
    }
    case 'hangs':
      return typeof raw.who === 'string' ? { kind: 'hangs', who: raw.who, on: isAnimal(raw.on) ? raw.on : null } : null;
    case 'left': {
      const carcass = readCarcass(raw.carcass);
      return { kind: 'left', ...(carcass === null ? {} : { carcass }), ...(raw.tunnel === undefined ? {} : { tunnel: readTunnel(raw.tunnel) }) };
    }
    case 'flung': {
      const way = readAt(raw.way);
      return typeof raw.who === 'string' && isAnimal(raw.by) && way !== null ? { kind: 'flung', who: raw.who, by: raw.by, way } : null;
    }
    case 'bit':
      return isAnimal(raw.on) && typeof raw.by === 'string' && Number.isSafeInteger(raw.place) && isNumber(raw.points) ? { kind: 'bit', on: raw.on, by: raw.by, place: raw.place as number, points: raw.points } : null;
    case 'snare':
      return isObject(raw.word) ? { kind: 'snare', word: raw.word } : null;
    case 'sorry':
      return { kind: 'sorry', why: raw.why as SorryReason, words: typeof raw.words === 'string' ? raw.words : '' };
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// The packed messages. The first byte says which. All numbers little-endian.
// ---------------------------------------------------------------------------

/** phone: [1] correction seen, phone clock ms (4), pose (20) */
export const CLAIM = 1;
/** host:  [2] host clock ms (4), then for each ant: seat, age of the pose in ms (2), pose (20) */
export const VIEW = 2;
/** host:  [3] correction number, the true pose (20) */
export const CORRECTION = 3;
/** phone: [4] phone clock ms (4) */
export const PING = 4;
/** host:  [5] the ping's own clock back (4), host clock ms (4), the world's age in ms (8), room version (2), her health, food, water and growth (2 each) */
export const CLOCK = 5;
/** phone: [6] phone clock ms (4), the nest's number (2), then for each nestmate it has something to say of: her number, what she is at, pose (20) */
export const MATES = 6;
/** host:  [7] the same, by the host's clock */
export const MATES_SEEN = 7;
/** phone: [8] phone clock ms (4), then for each of her guardians: her number (2), what she is at, how much breath she has, pose (20) */
export const GUARDS = 8;
/** host:  [9] host clock ms (4), the number of the player they go with (4), then the same for all of them, with what they are beside what they are at */
export const GUARDS_SEEN = 9;

export const CLAIM_BYTES = 6 + POSE_BYTES;
export const VIEW_HEAD_BYTES = 5;
export const VIEW_ANT_BYTES = 3 + POSE_BYTES;
export const CORRECTION_BYTES = 2 + POSE_BYTES;
export const PING_BYTES = 5;
export const CLOCK_BYTES = 27;
export const MATES_HEAD_BYTES = 7;
export const MATE_BYTES = 2 + POSE_BYTES;
export const GUARDS_HEAD_BYTES = 5;
export const GUARDS_SEEN_HEAD_BYTES = 9;
export const GUARD_BYTES = 4 + POSE_BYTES;

/** The longest JSON a phone may send, in characters. A hello with every setting is about 1,300. */
export const MAX_TEXT = 4096;

/** Clocks cross the wire as whole milliseconds in 32 bits: 49 days before they wrap. */
const ms32 = (ms: number): number => Math.max(0, Math.floor(ms)) % 0x100000000;

export const viewOf = (bytes: Uint8Array): DataView => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

export function writeClaim(correction: number, phoneMs: number, pose: WirePose): Uint8Array {
  const out = new Uint8Array(CLAIM_BYTES);
  const view = viewOf(out);
  view.setUint8(0, CLAIM);
  view.setUint8(1, correction);
  view.setUint32(2, ms32(phoneMs), true);
  writePose(view, 6, pose);
  return out;
}

export function writeCorrection(number: number, pose: WirePose): Uint8Array {
  const out = new Uint8Array(CORRECTION_BYTES);
  const view = viewOf(out);
  view.setUint8(0, CORRECTION);
  view.setUint8(1, number);
  writePose(view, 2, pose);
  return out;
}

export function writePing(phoneMs: number): Uint8Array {
  const out = new Uint8Array(PING_BYTES);
  const view = viewOf(out);
  view.setUint8(0, PING);
  view.setUint32(1, ms32(phoneMs), true);
  return out;
}

/** The four of hers that run on. */
export type Bars = Pick<Life, 'health' | 'food' | 'water' | 'growth'>;
const BARS = ['health', 'food', 'water', 'growth'] as const;
/** Steps in a full bar. A stage begins at a whole one, and nothing is ever told as more than it is: she is not to try her wings before the host lets her. */
const BAR_STEPS = 40_000;

/** Out of the clock's answer. */
export const readBars = (view: DataView): Bars => Object.fromEntries(BARS.map((id, i) => [id, Math.min(1, view.getUint16(19 + i * 2, true) / BAR_STEPS)])) as unknown as Bars;

export function writeClock(pingMs: number, hostMs: number, worldMs: number, roomVersion: number, bars: Bars): Uint8Array {
  const out = new Uint8Array(CLOCK_BYTES);
  const view = viewOf(out);
  view.setUint8(0, CLOCK);
  view.setUint32(1, pingMs, true);
  view.setUint32(5, ms32(hostMs), true);
  view.setFloat64(9, worldMs, true);
  view.setUint16(17, roomVersion, true);
  // What is nearly nothing is still something: only somebody dead is told she has no health.
  BARS.forEach((id, i) => view.setUint16(19 + i * 2, bars[id] <= 0 ? 0 : Math.max(1, Math.floor(bars[id] * BAR_STEPS + 1e-6)), true));
  return out;
}

/** Where some of the ants of a nest are, and what they are at. `ms`: the clock of whoever says so. A nest goes by its number: `n:305` is 305. */
export function writeMates(type: typeof MATES | typeof MATES_SEEN, nest: string, ms: number, mates: readonly MateReport[]): Uint8Array {
  const out = new Uint8Array(MATES_HEAD_BYTES + mates.length * MATE_BYTES), view = viewOf(out);
  view.setUint8(0, type);
  view.setUint32(1, ms32(ms), true);
  view.setUint16(5, Number(nest.slice(2)), true);
  mates.forEach(({ n, doing, pose }, i) => {
    const at = MATES_HEAD_BYTES + i * MATE_BYTES;
    view.setUint8(at, n);
    view.setUint8(at + 1, ACTIVITIES.indexOf(doing));
    writePose(view, at + 2, pose);
  });
  return out;
}

/** Either of the two, off the wire, or null when it makes no sense. */
export function readMates(bytes: Uint8Array): { readonly nest: string; readonly ms: number; readonly mates: readonly MateReport[] } | null {
  const many = (bytes.byteLength - MATES_HEAD_BYTES) / MATE_BYTES;
  if (!Number.isInteger(many) || many < 0 || many > COLONY.length) return null;
  const view = viewOf(bytes), mates: MateReport[] = [];
  for (let i = 0; i < many; i += 1) {
    const at = MATES_HEAD_BYTES + i * MATE_BYTES, n = view.getUint8(at), doing = ACTIVITIES[view.getUint8(at + 1)] as MateReport['doing'] | undefined;
    if (n < 1 || n > COLONY.length || doing === undefined) return null;
    mates.push({ n, doing, pose: readPose(view, at + 2, newWirePose()) });
  }
  return { nest: `n:${view.getUint16(5, true)}`, ms: view.getUint32(1, true), mates };
}

/** What she is at takes the lower five bits of a byte, and what she is the upper three. */
const AT_BITS = 5;

/** Where a player's guardians are. `owner`: whose they are, for others, or null from her own phone. */
export function writeGuards(owner: string | null, ms: number, guards: readonly (GuardReport & { readonly ant?: AntKindId })[]): Uint8Array {
  const head = owner === null ? GUARDS_HEAD_BYTES : GUARDS_SEEN_HEAD_BYTES, out = new Uint8Array(head + guards.length * GUARD_BYTES), view = viewOf(out);
  view.setUint8(0, owner === null ? GUARDS : GUARDS_SEEN);
  view.setUint32(1, ms32(ms), true);
  if (owner !== null) view.setUint32(5, Number(owner.slice(1)), true);
  guards.forEach(({ n, ant, doing, stamina, pose }, i) => {
    const at = head + i * GUARD_BYTES;
    view.setUint16(at, n, true);
    view.setUint8(at + 2, ACTIVITIES.indexOf(doing) | ((ant === undefined ? 0 : ANT_KIND_IDS.indexOf(ant)) << AT_BITS));
    view.setUint8(at + 3, Math.round(Math.min(1, Math.max(0, stamina)) * 255));
    writePose(view, at + 4, pose);
  });
  return out;
}

/** Either of the two, off the wire, or null when it makes no sense. */
export function readGuards(bytes: Uint8Array): { readonly owner: string | null; readonly ms: number; readonly guards: readonly GuardSeen[] } | null {
  const seen = bytes[0] === GUARDS_SEEN, head = seen ? GUARDS_SEEN_HEAD_BYTES : GUARDS_HEAD_BYTES, many = (bytes.byteLength - head) / GUARD_BYTES;
  if (!Number.isInteger(many) || many < 0 || many > MOST_GUARDS) return null;
  const view = viewOf(bytes), guards: GuardSeen[] = [];
  for (let i = 0; i < many; i += 1) {
    const at = head + i * GUARD_BYTES, both = view.getUint8(at + 2), doing = ACTIVITIES[both & ((1 << AT_BITS) - 1)] as GuardSeen['doing'] | undefined, ant = ANT_KIND_IDS[both >> AT_BITS] as AntKindId | undefined;
    if (doing === undefined || ant === undefined) return null;
    guards.push({ n: view.getUint16(at, true), ant, doing, stamina: view.getUint8(at + 3) / 255, pose: readPose(view, at + 4, newWirePose()) });
  }
  return { owner: seen ? `a${view.getUint32(5, true)}` : null, ms: view.getUint32(1, true), guards };
}

/** Builds one phone's view. The buffer is reused; `finish` hands back a copy of the used part. */
export class ViewWriter {
  private readonly bytes: Uint8Array;
  private readonly view: DataView;
  private used = VIEW_HEAD_BYTES;

  constructor(maxAnts: number) {
    this.bytes = new Uint8Array(VIEW_HEAD_BYTES + maxAnts * VIEW_ANT_BYTES);
    this.view = viewOf(this.bytes);
  }

  begin(hostMs: number): void {
    this.view.setUint8(0, VIEW);
    this.view.setUint32(1, ms32(hostMs), true);
    this.used = VIEW_HEAD_BYTES;
  }

  ant(seat: number, ageMs: number, pose: WirePose, mode = pose.mode): void {
    this.view.setUint8(this.used, seat);
    this.view.setUint16(this.used + 1, Math.min(65535, Math.max(0, Math.round(ageMs))), true);
    writePose(this.view, this.used + 3, pose);
    if (mode !== pose.mode) this.view.setUint8(this.used + 3 + 18, mode);
    this.used += VIEW_ANT_BYTES;
  }

  /** Null when there was nothing to say. */
  finish(): Uint8Array | null {
    return this.used === VIEW_HEAD_BYTES ? null : this.bytes.slice(0, this.used);
  }
}

/** Calls back once for each ant in a view. The pose is reused between calls. */
export function readView(view: DataView, scratch: WirePose, each: (seat: number, stampMs: number, pose: WirePose) => void): void {
  const hostMs = view.getUint32(1, true);
  for (let at = VIEW_HEAD_BYTES; at + VIEW_ANT_BYTES <= view.byteLength; at += VIEW_ANT_BYTES) {
    each(view.getUint8(at), hostMs - view.getUint16(at + 1, true), readPose(view, at + 3, scratch));
  }
}

/**
 * One frame off a socket, as something the host can look at: bytes for a packed
 * message, an object for JSON, null for anything else. Never throws. `most`: only what comes from a phone has a limit. A welcome to a full room is longer than that.
 */
export function readFrame(data: unknown, most = MAX_TEXT): unknown {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (data instanceof Uint8Array) return data;
  if (typeof data !== 'string' || data.length > most) return null;
  try {
    return JSON.parse(data) as unknown;
  } catch {
    return null;
  }
}
