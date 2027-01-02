/**
 * WHO TELLS WHOM. A phone ASKS, the host decides, and what came of it HAPPENED: everybody it concerns is told in the
 * same words. Quests, levels, the screen and the sounds listen to what happened. None of them calls another, so each
 * can be built and tested without the rest, and it is the same alone and in a room.
 *
 * A new thing to do is a line in each of the two lists, a check in the host, and whoever cares for it listening.
 *
 * Pure. The server runs this file.
 */
import { readOwnAsk, type OwnAsk } from '../own/wire';
import { DEEDS, type Deed, type Target } from '../abilities/deeds';
import { isAbilityId, type AbilityId } from '../abilities/table';
import { CROP_KINDS, type CropKind } from './crop';
import { readSlip, type Slip } from '../fight/attach';
import { readTunnel, type TunnelState } from '../fight/tunnel';
import { readCarcass, type CarcassState } from '../harvest/carcass';
import { isAttack } from '../hunters/blows';
import type { AttackId } from '../hunters/mind/numbers';
import { readHold, readPlaceSpot, type WireHold, type WireSpot } from '../net/things';
import { BAG, isLook } from '../bag/bag';
import { isCm } from '../knock/state';
import { sortOf } from './names';
import type { Points } from './points';
import { readSpending } from './spending';
import { DROP, isSpread, readReport, STROKE, type Gift, type OwnReport, type Spread } from '../tame/contract';
import { SCHOOL_WAYS, type SchoolWay } from '../school/contract';
import { readBoards, type Boards } from '../control/Passenger';
import { readStands, type Stands } from '../control/Stands';
import { isHow, type How } from '../control/ride';
import { isRoundName } from '../quest/rounds';
import { TOLD, type Told } from '../quest/quests';
import { readTorn } from '../webs/state';

/**
 * What a phone may ask for. The host checks that she can reach it, that there is any, and that it is hers. Eating or drinking from
 * her own name is having some of what she carries in her crop. What she delivers she has just let go of in the store of that nest.
 * `along`: where on a dead animal her jaws are, 0 its head .. 1 its end.
 */
export type Ask =
  | { readonly ask: 'eat' | 'drink'; readonly from: string; readonly along?: number }
  /** A piece of a dead animal, as big as she can carry, and how she will have it in her jaws. What comes of it is told as of anything else that is grabbed. */
  | { readonly ask: 'cut'; readonly from: string; readonly along: number; readonly hold: WireHold }
  | { readonly ask: 'deliver'; readonly thing: string; readonly to: string }
  /** What she let go of a moment ago has come to rest here (`carry/fall.ts`). */
  | { readonly ask: 'rests'; readonly thing: string; readonly at: WireSpot }
  | { readonly ask: 'travel'; readonly to: string }
  /** So many of the points she has earned go into each of these, all of them or none. And once she can take back whatever she has spent (`spending.ts`). */
  | { readonly ask: 'spend'; readonly on: Points }
  | { readonly ask: 'respec' }
  /**
   * She has brought down a wild animal: which one, by its seat and its generation (`wild/`; left out, the first). How strong and how big that was the host knows for itself. Only in a world of her own: there is nobody else it could be taken from.
   * Or it lives, and nobody is at it any more: so much of its health is left, 0..1, and (`gone`) it has got away under the ground.
   */
  | { readonly ask: 'fell'; readonly prey: string; readonly generation?: number }
  | { readonly ask: 'lives'; readonly prey: string; readonly generation?: number; readonly left: number; readonly gone: boolean }
  /** An animal that fights back (`by`, its seat) has struck her, one who goes with her, or another animal like it, with this attack. Told by whoever walks it: again only in a world of her own. How much that hurts the host works out, by how strong this very one is. */
  | { readonly ask: 'struck'; readonly by: string; readonly whom: string; readonly attack: AttackId; }
  /** One animal (`by`) has brought down another, to eat it or because it was attacked. Nobody learns anything from that. Told once, by whoever walks them, and only in a world of her own. */
  | { readonly ask: 'preyed'; readonly by: string; readonly prey: string; readonly generation?: number }
  /** How it is with a spider's web by now (`webs/state.ts`), by the seat of its spider: all of its threads that are torn, in the order in which she will mend them. Told by whoever walks in it, not much oftener than once a second, and only in a world of her own. */
  | { readonly ask: 'web'; readonly web: string; readonly torn: readonly number[] }
  /** She has bitten something loose that a spider had hung away in her web (`webs/larder.ts`): an animal by its name, or an `ant` of nobody's nest. There it falls, and it is food like any piece of meat. */
  | { readonly ask: 'steals'; readonly web: string; readonly what: string; readonly at: WireSpot }
  /** And how it has come to lie; and the tunnel a worm has dug, as far as it is, or that it is no more. The same goes for these. */
  | { readonly ask: 'lies'; readonly carcass: CarcassState }
  | { readonly ask: 'digs'; readonly tunnel: TunnelState | null }
  /** Out of the tutorial anthill, with all of it learned (`done`) or without (`skip`), or back into it for a visit. */
  | { readonly ask: 'school'; readonly way: SchoolWay }
  /** She has bitten the husk there. */
  | { readonly ask: 'practise' }
  /** She has picked another speed in there, and hasn't learned that yet: only her phone knows which one she has. */
  | { readonly ask: 'paced' }
  /** One of the small things a lesson asks for that only her phone knows of (`TOLD` in `quest/quests.ts`), and it would count: she has lowered her feelers, set a waypoint, got away from a hunter. */
  | { readonly ask: 'did'; readonly what: Told }
  /** What she does with one of her abilities (`abilities/Referee.ts`), to which place of which animal, and how much stamina she had for it, 0..1. */
  | { readonly ask: 'ability'; readonly id: AbilityId; readonly does: Deed; readonly target: Target | null; readonly stamina: number; readonly slip?: Slip }
  /** She is at this one of the quests that come again, by its name (`quest/rounds.ts`): it is to stay hers when the round turns. */
  | { readonly ask: 'take'; readonly quest: string }
  /** She takes one of them up again, or puts it away (`abilities/loadout.ts`). */
  | { readonly ask: 'equip'; readonly id: AbilityId; readonly on: boolean }
  /**
   * WINNING AN ANIMAL OVER (`tame/contract.ts`): she has given this one something or stroked it, or has tried to and that went wrong (`well` false). The same for one that is hers (`o:3`): food for it, or honeydew from an aphid.
   * She calls one of hers something else. She lets one go, for good. And what her phone, which walks them, says of hers now and then.
   */
  | { readonly ask: 'feeds'; readonly who: string; readonly generation: number; readonly gives: Gift; readonly well: boolean }
  | { readonly ask: 'names'; readonly who: string; readonly name: string }
  | { readonly ask: 'frees'; readonly who: string }
  /** She wants to sit on this animal, or to go about as it from where she is (`control/`). `sits`: and her own ant holds on to it already, there. Null: neither any more. */
  | { readonly ask: 'rides'; readonly on: string; readonly how: How; readonly sits?: Boards }
  | { readonly ask: 'rides'; readonly on: null }
  /** Her own ant is off the animal she goes about as again, which she held on to. */
  | { readonly ask: 'slips'; readonly on: string }
  /** She has climbed onto it by herself and is there on it (`control/Stands.ts`), or (null) on none any more. */
  | { readonly ask: 'stands'; readonly now: Stands | null }
  /** The animal she goes about as takes up this ant, or (null) puts down whom it has. */
  | { readonly ask: 'holds'; readonly on: string; readonly who: string | null }
  /** She puts points of one of hers into its stats (`Tamer.trains`). */
  | { readonly ask: 'train'; readonly who: string; readonly on: Points }
  /** The same, and where they go the game works out (`tame/spread.ts`). And once, for one from before v3.0.101: what was dealt to it by chance then is hers to put somewhere now. */
  | { readonly ask: 'train'; readonly who: string; readonly way: Spread }
  | { readonly ask: 'train'; readonly who: string; readonly anew: true }
  /** One that sleeps (`knock/`): she lays something before it, what is in her jaws by its name or a drop out of her crop, or she calms it, so that it sleeps on. */
  | { readonly ask: 'knock'; readonly who: string; readonly generation: number; readonly does: 'food'; readonly gives: Gift }
  | { readonly ask: 'knock'; readonly who: string; readonly generation: number; readonly does: 'calm' }
  /** Or it has got on for a while after the last sting, or come down out of its web, and lies there now, cm. */
  | { readonly ask: 'knock'; readonly who: string; readonly generation: number; readonly does: 'lies'; readonly x: number; readonly y: number; readonly z: number }
  /** One that is tamed and nobody's yet she claims, or she lets it pass (`knock/claim.ts`). */
  | { readonly ask: 'knock'; readonly who: string; readonly generation: number; readonly does: 'claim' | 'pass' }
  | { readonly ask: 'walked'; readonly all: readonly OwnReport[] }
  /** What others may do with one of hers, and asking for that (`own/wire.ts`). */
  | OwnAsk
  /**
   * Her bag (`bag/`). `in`: something from the ground or out of her jaws goes into it; how heavy that is, and what it is made of (`LOOK`), her phone knows. `out`: these lie on the ground, there; `with`: out of the bag of
   * one of hers. `gives` and `takes`: these go over to one of hers or into the store of a nest, or come back from there. `lays`: what is in her jaws goes over.
   */
  | { readonly ask: 'bag'; readonly does: 'in'; readonly thing: string; readonly mg: number; readonly look: number }
  | { readonly ask: 'bag'; readonly does: 'out'; readonly names: readonly string[]; readonly at: WireSpot; readonly with?: string }
  | { readonly ask: 'bag'; readonly does: 'gives' | 'takes'; readonly names: readonly string[]; readonly with: string }
  | { readonly ask: 'bag'; readonly does: 'lays'; readonly thing: string; readonly mg: number; readonly look: number; readonly with: string }
  /** Somebody gives what she has in her crop to those at home: honeydew into the store, water to the brood. Or a player gives some of it to a nestmate or a guardian before her. */
  | { readonly ask: 'share'; readonly what: CropKind; readonly to: string };

/** What the host says came of it, or of the world going its way. `who` is always the name of a living thing. */
export type Happened =
  | { readonly what: 'hatched' | 'woke'; readonly who: string; readonly at: string }
  /** `by`: the animal that has done it. Left out: it was hunger or thirst. */
  | { readonly what: 'died'; readonly who: string; readonly at: string; readonly by?: string }
  /** An animal has struck her, and so many points that was. What else it leaves with her for a while is in the row of that attack (`life/ails.ts`), and the strength of that goes by `bite`: this very one's, points. */
  | { readonly what: 'struck'; readonly who: string; readonly by: string; readonly attack: AttackId; readonly points: number; readonly bite: number }
  | { readonly what: 'ate' | 'drank'; readonly who: string; readonly from: string; readonly amount: number }
  | { readonly what: 'delivered'; readonly who: string; readonly thing: string; readonly to: string }
  | { readonly what: 'reached'; readonly who: string; readonly place: string }
  | { readonly what: 'finished'; readonly who: string; readonly quest: string; readonly xp: number }
  | { readonly what: 'travelled'; readonly who: string; readonly from: string; readonly to: string }
  | { readonly what: 'grew'; readonly who: string; readonly stage: string }
  | { readonly what: 'levelled'; readonly who: string; readonly level: number }
  /** An animal was brought down, by its seat and its generation (`wild/`; left out, the first). `xp`: what it was worth to her, `why`: for what (`merit/`), and `beside`: what sort of others were at it most. */
  | { readonly what: 'felled'; readonly who: string; readonly prey: string; readonly generation?: number; readonly xp: number; readonly why?: string; readonly beside?: string }
  /** An animal trusts her now, and is hers: which one it was, and what it goes by from now on (`tame/`). */
  | { readonly what: 'won'; readonly who: string; readonly prey: string; readonly generation: number; readonly own: string }
  | { readonly what: 'practised'; readonly who: string };

type What = Happened['what'];
type Of<W extends What> = Happened & { readonly what: W };

export class Happenings {
  private readonly ears = new Map<What, Set<(h: Happened) => void>>();
  private readonly waiting: Happened[] = [];
  private telling = false;

  /** Hear of one sort of thing. Returns how to stop. */
  on<W extends What>(what: W, hear: (h: Of<W>) => void): () => void {
    const ears = this.ears.get(what) ?? new Set();
    this.ears.set(what, ears);
    ears.add(hear as (h: Happened) => void);
    return () => {
      ears.delete(hear as (h: Happened) => void);
    };
  }

  /** What a listener sets off in turn waits until everybody has heard of what set it off, so all hear all of it in the same order. */
  tell(h: Happened): void {
    this.waiting.push(h);
    if (this.telling) return;
    this.telling = true;
    try {
      for (let next = this.waiting.shift(); next !== undefined; next = this.waiting.shift()) {
        for (const hear of [...(this.ears.get(next.what) ?? [])]) hear(next);
      }
    } finally {
      this.telling = false;
      this.waiting.length = 0;
    }
  }
}

// ---- Off the wire --------------------------------------------------------------

const isGift = (v: unknown): v is Gift => v === DROP || v === STROKE || sortOf(v) === 'piece' || sortOf(v) === 'thing';
/** An ant of nobody's nest, in a spider's web. */
export const ANT = 'ant';
const isWhich = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

/** What a phone asked for, rebuilt from checked parts, or null when it makes no sense. */
export function readAsk(raw: unknown): Ask | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { ask, from, thing, to, on, prey, generation = 0, left, gone, along, hold, carcass, tunnel, way, what, id, does, target, stamina, quest, by, whom, attack, who, gives, well, name, all, web, torn, at, x, y, z, names, mg, look, anew, how, slip, with: other } = raw as Record<string, unknown>, sort = sortOf(from), place = typeof along === 'number' && along >= 0 && along <= 1 ? along : null;
  switch (ask) {
    case 'eat':
    case 'drink':
      return sort === 'source' || sort === 'nest' || sort === 'food' || sort === 'player' || sort === 'mate' || sort === 'insect' ? { ask, from: from as string, ...(place === null ? {} : { along: place }) } : null;
    case 'cut': {
      const held = readHold(hold);
      return sort === 'insect' && place !== null && held !== null ? { ask, from: from as string, along: place, hold: held } : null;
    }
    case 'lies': {
      const lies = readCarcass(carcass);
      return lies === null ? null : { ask, carcass: lies };
    }
    case 'digs': {
      const dug = readTunnel(tunnel);
      return dug === null && tunnel !== null ? null : { ask, tunnel: dug };
    }
    case 'deliver':
      return (sortOf(thing) !== 'thing' && sortOf(thing) !== 'piece') || (sortOf(to) !== 'nest' && sortOf(to) !== 'insect') ? null : { ask, thing: thing as string, to: to as string };
    case 'rests': {
      const there = readPlaceSpot(at);
      return (sortOf(thing) !== 'thing' && sortOf(thing) !== 'piece') || there === null ? null : { ask, thing: thing as string, at: there };
    }
    case 'travel':
      return sortOf(to) === 'beacon' || sortOf(to) === 'nest' ? { ask, to: to as string } : null;
    case 'fell':
      return sortOf(prey) === 'insect' && isWhich(generation) ? { ask, prey: prey as string, generation } : null;
    case 'lives':
      return sortOf(prey) === 'insect' && isWhich(generation) && typeof left === 'number' && left >= 0 && left <= 1 ? { ask, prey: prey as string, generation, left, gone: gone === true } : null;
    case 'struck': {
      const struck = sortOf(whom);
      return (sortOf(by) === 'insect' || sortOf(by) === 'own') && whom !== by && (struck === 'player' || struck === 'mate' || struck === 'guard' || struck === 'insect' || struck === 'own') && isAttack(attack) ? { ask, by: by as string, whom: whom as string, attack } : null;
    }
    case 'preyed':
      return (sortOf(by) === 'insect' || sortOf(by) === 'own') && (sortOf(prey) === 'insect' || sortOf(prey) === 'own') && prey !== by && isWhich(generation) ? { ask, by: by as string, prey: prey as string, generation } : null;
    case 'feeds':
      return (sortOf(who) === 'insect' || sortOf(who) === 'own') && isWhich(generation) && isGift(gives) ? { ask, who: who as string, generation, gives, well: well === true } : null;
    case 'knock':
      return sortOf(who) !== 'insect' || !isWhich(generation) ? null : does === 'calm' ? { ask, who: who as string, generation, does } : does === 'lies' ? (isCm(x) && isCm(y) && isCm(z) ? { ask, who: who as string, generation, does, x, y, z } : null) : does === 'claim' || does === 'pass' ? { ask, who: who as string, generation, does } : does === 'food' && isGift(gives) && gives !== STROKE ? { ask, who: who as string, generation, does, gives } : null;
    case 'bag': {
      const isThing = sortOf(thing) === 'thing' || sortOf(thing) === 'piece', isOther = sortOf(other) === 'own' || sortOf(other) === 'nest', weighs = typeof mg === 'number' && mg > 0 && mg < 1e5 && isLook(look) ? { mg, look } : null;
      const some = Array.isArray(names) ? (names as unknown[]).filter((n): n is string => sortOf(n) === 'thing' || sortOf(n) === 'piece').slice(0, BAG.stored) : [], there = readPlaceSpot(at);
      if (does === 'in') return isThing && weighs !== null ? { ask, does, thing: thing as string, ...weighs } : null;
      if (does === 'lays') return isThing && weighs !== null && isOther ? { ask, does, thing: thing as string, ...weighs, with: other as string } : null;
      if (does === 'out') return some.length > 0 && there !== null ? { ask, does, names: some, at: there, ...(sortOf(other) === 'own' ? { with: other as string } : {}) } : null;
      return (does === 'gives' || does === 'takes') && some.length > 0 && isOther ? { ask, does, names: some, with: other as string } : null;
    }
    case 'shares':
    case 'asks':
    case 'answers':
    case 'recalls':
      return readOwnAsk(raw as Record<string, unknown>);
    case 'names':
      return sortOf(who) === 'own' && typeof name === 'string' && name.trim() !== '' ? { ask, who: who as string, name: name.slice(0, 200) } : null;
    case 'train': {
      if (sortOf(who) === 'own' && anew === true) return { ask, who: who as string, anew };
      if (sortOf(who) === 'own' && isSpread(way)) return { ask, who: who as string, way };
      const into = readSpending(on);
      return sortOf(who) === 'own' && into !== null ? { ask, who: who as string, on: into } : null;
    }
    case 'frees':
      return sortOf(who) === 'own' ? { ask, who: who as string } : null;
    case 'rides': {
      const boards = readBoards((raw as { readonly sits?: unknown }).sits);
      return on === null ? { ask, on } : sortOf(on) === 'own' && isHow(how) ? { ask, on: on as string, how, ...(boards === null ? {} : { sits: boards }) } : null;
    }
    case 'slips':
      return sortOf(on) === 'own' ? { ask, on: on as string } : null;
    case 'stands': {
      const { now } = raw as { readonly now?: { readonly on?: unknown } | null }, there = sortOf(now?.on) === 'own' || sortOf(now?.on) === 'insect' ? readStands(now?.on as string, now) : null;
      return now === null || there !== null ? { ask, now: there } : null;
    }
    case 'holds':
      return sortOf(on) === 'own' && (who === null || sortOf(who) === 'player') ? { ask, on: on as string, who: who as string | null } : null;
    case 'walked':
      return Array.isArray(all) ? { ask, all: all.slice(0, 100).flatMap((one) => readReport(one) ?? []) } : null;
    case 'web': {
      const threads = readTorn(torn);
      return sortOf(web) === 'insect' && threads !== null ? { ask, web: web as string, torn: threads } : null;
    }
    case 'steals': {
      const there = readPlaceSpot(at);
      return sortOf(web) === 'insect' && (what === ANT || sortOf(what) === 'insect') && there !== null ? { ask, web: web as string, what: what as string, at: there } : null;
    }
    case 'school':
      return SCHOOL_WAYS.includes(way as SchoolWay) ? { ask, way: way as SchoolWay } : null;
    case 'practise':
    case 'paced':
      return { ask };
    case 'did':
      return (TOLD as readonly unknown[]).includes(what) ? { ask, what: what as Told } : null;
    case 'take':
      return isRoundName(quest) ? { ask, quest } : null;
    case 'ability': {
      const aimed = readTarget(target), slipped = slip === undefined ? null : readSlip(slip);
      return isAbilityId(id) && DEEDS.includes(does as Deed) && aimed !== undefined && typeof stamina === 'number' && stamina >= 0 && stamina <= 1 ? { ask, id, does: does as Deed, target: aimed, stamina, ...(slipped === null ? {} : { slip: slipped }) } : null;
    }
    case 'equip':
      return isAbilityId(id) && typeof on === 'boolean' ? { ask, id, on } : null;
    case 'share':
      return (sortOf(to) === 'nest' || sortOf(to) === 'mate' || sortOf(to) === 'guard') && CROP_KINDS.includes(what as CropKind) ? { ask, what: what as CropKind, to: to as string } : null;
    case 'spend': {
      const into = readSpending(on);
      return into === null ? null : { ask, on: into };
    }
    case 'respec':
      return { ask };
    default:
      return null;
  }
}

/** Null: there is none. Undefined: it makes no sense. */
function readTarget(raw: unknown): Target | null | undefined {
  if (raw === null || raw === undefined) return null;
  const { on, place, at } = raw as Record<string, unknown>;
  if (sortOf(on) !== 'insect' || typeof place !== 'number' || !Array.isArray(at) || at.length !== 3 || !at.every((v) => typeof v === 'number' && Number.isFinite(v))) return undefined;
  return { on: on as string, place, at: at as unknown as Target['at'] };
}

/** What each sort of happening says besides who: words, and numbers (`#`). What stands behind a `?` may be left out. */
const SAYS: Readonly<Record<What, readonly string[]>> = {
  hatched: ['at'], died: ['at', '?by'], woke: ['at'], struck: ['by', 'attack', '#points', '#bite'], ate: ['from', '#amount'], drank: ['from', '#amount'], delivered: ['thing', 'to'], reached: ['place'],
  finished: ['quest', '#xp'], travelled: ['from', 'to'], grew: ['stage'], levelled: ['#level'], felled: ['prey', '?#generation', '#xp', '?why', '?beside'], won: ['prey', '#generation', 'own'], practised: [],
};

export function readHappened(raw: unknown): Happened | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const from = raw as Record<string, unknown>, { what, who } = from;
  if (typeof who !== 'string' || typeof what !== 'string' || !Object.hasOwn(SAYS, what)) return null;
  const out: Record<string, unknown> = { what, who };
  for (const part of SAYS[what as What]) {
    const may = part.startsWith('?'), number = part.includes('#'), key = part.replace(/^\??#?/, ''), v = from[key];
    if (may && v === undefined) continue;
    if (number ? typeof v !== 'number' || !Number.isFinite(v) : typeof v !== 'string' || v.length > 80) return null;
    out[key] = v;
  }
  return out as Happened;
}
