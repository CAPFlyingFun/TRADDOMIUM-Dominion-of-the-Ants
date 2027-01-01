/**
 * WHAT THE INSECTS ROUND HER LIVE ON, and how hungry each of them is. The engine thinks and moves for them (`CreatureSim`), and about food it asks two things only: is this one hungry, and what is there near it. Both are answered here, so that
 * one and the same animal is as hungry for itself as it is for the clockwork (`wildlife/clock.ts`) and for whoever watches it:
 *
 *   HUNGER  0 full to 1 starving, by `data/habits.json` like that of whoever hunts: so many minutes of the world until it is starving, so many seconds over a full meal. What the engine calls hunger is only a yes or no here
 *   WHEN    from a certain hunger on it looks for food, and what it likes best it eats as soon as it isn't full any more. Whoever has begun goes on until it is full: when it is shooed off it is back in a few seconds
 *   WHAT    something dead before anything else. Of the rest one or the other, by lot and by how gladly it eats that, and the nearest there is of it
 *   WHERE   on the thing itself (`wildlife/larder.ts`): one of them to a flower, a leaf or a drop, and several to something dead, but never all there are. Nobody sits down right beside an ant
 *
 * WHOEVER WAKES UP OVER A MEAL, because the clockwork says that it was eating while nobody looked, is set down at something to eat near its own place, and so is everybody at something dead who would have come to it. So there are flies on a
 * dead worm already when she comes back to it. Nobody is ever set down before her eyes.
 *
 * WHAT SHE GIVES ONE OF THEM (`tame/`): a fly out of her mouth, and an aphid is stroked. As long as that takes it stays as it sits, and nothing about her startles it as long as she keeps still. Who has startled one is known here for each of
 * them, for a fright that is her doing, or that of somebody who goes with her, counts against her (`moodOf`).
 * AND AFTER A GOOD MEAL it knows her, for as long as it takes until it begins to forget her (`FORGETS` in `tame/trust.ts`): as long as she goes gently she doesn't startle it any more, however near she comes. Whoever rushes still does.
 *
 * A WORM is up at night and in the rain, and eats of a dead leaf that it can crawl to, or else what lies right before it. An aphid sits on what it drinks and asks for nothing.
 *
 * THE NUMBERS are in `data/insects.json`. `finds`: so many cm off one of them smells or sees that. And `meals`: with so much less hunger it eats what it likes best (`sooner`, a share of what makes it look for food), and it is full at so much of
 * that (`done`). On something dead they sit so many cm `apart`, no more than so many (`most`) and never more than such a `share` of those that are about. After each bout it is by lot whether it `stays` where it is. An ant is so many cm away
 * from where one sits down, and more (`beside`). One that is shooed off goes so many cm (`shies`), and whoever is hungry and has found nothing looks again after so many seconds (`backS`). GAME TUNING, all of it.
 *
 * Pure.
 */
import tuning from '../data/insects.json';
import { ALARM_FLEES_AT, contactMmOf, LOOM } from '../../engine/creatures/intent';
import { CREATURE_SPECIES, unitsOfMm, type WildCreatureId } from '../../engine/creatures/species';
import type { CreatureState } from '../../engine/creatures/state';
import type { Disturbance } from '../../engine/creatures/world';
import { distance, world, type WorldPoint } from '../../engine/world/coords';
import type { CellResources, ResourceSite } from '../../engine/world/ecology/resources';
import { cellAt } from '../../engine/world/objects/cells';
import { stableHash } from '../../engine/world/random';
import { isOwnName, type Mood } from '../tame/contract';
import { FORGETS } from '../tame/trust';
import type { Told } from '../wildlife/clock';
import { GIFTS, habitsFor, isFood, KNOWN, likes, type FoodWord, type Habits } from '../wildlife/habits';
import { placeAt, type Larder, type Place } from '../wildlife/larder';
import { FINDS, SITTING, WILD, type Passer } from './wild';

const RULES = Object.freeze(tuning.meals);

/** What one of them is at, as far as food goes. */
export interface Meal {
  /** 0 full .. 1 starving. */
  readonly hunger: number;
  /** What it eats, or sits at. Null: neither. */
  readonly what: FoodWord | null;
  /** Whose that is: something dead or a plant, by its name. Null: nobody's. */
  readonly of: string | null;
}

export interface MealsOptions {
  readonly larder: Pick<Larder, 'nearest' | 'scrap' | 'dead' | 'again' | 'knows'>;
  /** Whoever they shy at, just now. The first of them is her. */
  readonly passers: () => readonly Disturbance[];
  /** And those of them who are ants, as they are, in the same order: she, and everybody after her. */
  readonly folk: () => readonly Passer[];
  /** How high the bare ground is there, cm. */
  readonly groundAt: (at: WorldPoint) => number;
  /** Nobody goes there: it belongs to a nest. */
  readonly isKept: (at: WorldPoint) => boolean;
  /** How high whatever lies on top there is, for whoever sits on it. */
  readonly topAt: (at: WorldPoint) => number;
  /** It is dark, or it rains: a worm is up. */
  readonly isDamp: () => boolean;
  /** Can a worm of that size crawl from the one place to the other? */
  readonly isClear: (c: Readonly<CreatureState>, to: WorldPoint) => boolean;
  /** Where others sit that another phone thinks for. Left out: nowhere. */
  readonly taken?: () => Iterable<Pick<CreatureState, 'at'>>;
}

const NOBODY_KEPT: ReadonlySet<string> = new Set();
interface Eater {
  readonly habits: Habits;
  readonly finds: Readonly<Partial<Record<FoodWord, number>>>;
  hunger: number;
  /** So much of its hunger it has eaten away by itself so far, 1 being all of it. What somebody has given it isn't in there. */
  ate: number;
  /** It has begun, and isn't full yet. */
  eats: boolean;
  /** It has only just woken up over a meal, and that was of this. */
  wakes: FoodWord | null;
  /** Where it sat at something to eat in the last frame, or was about to, and from where an ant has just shooed it off. */
  sat: WorldPoint | null;
  shooed: WorldPoint | null;
  /** What it eats where there is nothing in particular to be seen. */
  of: FoodWord;
  /** So often it has looked for something: its lots go by that. */
  looks: number;
  /** When it was about last (`seconds`). */
  when: number;
  /** Where it was in the last frame, and how startled. And when she or somebody who goes with her has startled it last (`seconds`). */
  was: WorldPoint;
  high: number;
  alarm: number;
  shied: number;
  /** She gives it something just now. */
  served: Served | null;
  /** When she gave it something last that it had to the end (`seconds`), and how it sat in the last frame, for one that knows her. */
  fed: number;
  sits: Sitting | null;
  /** It waits to be claimed, and that is how it sat when that began. */
  kept: Sitting | null;
}

/** All there is to say of how one sits. */
type Sitting = Pick<CreatureState, 'at' | 'height' | 'heading' | 'up' | 'hostId' | 'behaviour' | 'behaviourS' | 'behaviourUntilS' | 'pitch'>;

/** How one sits while she gives it something, and for how long yet, s. */
interface Served extends Pick<CreatureState, 'at' | 'height' | 'up' | 'hostId'> {
  left: number;
  heading: number;
}

const SALT = 0x6_1d60, ASK = Object.freeze({ stays: 0, spot: 1, soon: 2, shies: 3, kinds: 4 });
/** Of how much it eats in a slot of the clockwork somebody who wakes up over a meal has some left, by lot, 0..1. */
const LEFT = 0.25;
/** cm/s: so fast one that comes down is brought right over its place. rad/s: and so fast it is turned the way it sits there. */
const HOMES = 60, TURNS = 12;
/** What lies deeper than this in the ground is out of a fly's reach, cm. And so far off one that was shooed has got over it. */
const SUNK = 0.05, CALMS = 20;
/** s: a place where nobody sits any more is forgotten so often. */
const CLEARS = 0.5;
/** So many of them are remembered. */
const KEPT = 400;
/** Of what grows there nothing is found from farther off than this, cm. */
const REACH = Math.max(...Object.entries(FINDS.housefly).map(([what, cm]) => (what === 'carrion' ? 0 : cm)));
/** Nearer to her than this nobody is set down who has only just woken up, cm. */
const UNSEEN = 100;
/** cm: no two sit nearer to one another than this, if one of them is another phone's. */
const TAKEN = 0.5;
/** Whoever comes nearer to a fly than this it feels, cm, however slowly she comes. */
const FEELS = unitsOfMm(contactMmOf(WILD.housefly) ?? WILD.housefly.senses.alarmMm);
const NO_SITES: readonly ResourceSite[] = Object.freeze([]);
const ANY = (): boolean => true;

/** So near to it, cm, and not only over the ground. */
const nearTo = ({ at: { wx, wz }, height }: CreatureState, within: number) => ({ at, on }: Place): boolean => Math.hypot(at.wx - wx, (on?.height ?? height) - height, at.wz - wz) <= within;
const between = ([a, b]: readonly number[], t: number): number => a + (b - a) * t;
const sittingOf = ({ at, height, heading, up, hostId, behaviour, behaviourS, behaviourUntilS, pitch }: Readonly<CreatureState>): Sitting | null =>
  (SITTING.has(behaviour) ? { at, height, heading, up, hostId, behaviour, behaviourS, behaviourUntilS, pitch } : null);
const comesDown = ({ behaviour }: CreatureState): boolean => behaviour === 'hover' || behaviour === 'land';
const turned = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export class Meals {
  private readonly eaters = new Map<string, Eater>();
  private readonly here: CreatureState[] = [];
  /** Where somebody sits or is on its way to, by the name of the place, and by the very point. */
  private readonly held = new Map<string, Place>();
  private readonly points = new Map<WorldPoint, Place>();
  /** Whose thought it is: the engine asks about the ground under it first. And what the answer was, for it asks once for every square it could be in. */
  private asks: WorldPoint | null = null;
  private answered: WorldPoint | null = null;
  private answer: Place | null = null;
  /** Seconds they have lived here, and since the tables were cleared last (`CLEARS`). */
  private seconds = 0;
  private since = 0;

  constructor(private readonly options: MealsOptions) {}

  // ---- What the engine asks -------------------------------------------------------------------

  /** The ground is asked about there: whoever stands there is thinking, or moving. */
  under(at: WorldPoint): void {
    this.asks = at;
  }

  /** How high somebody stands who has come to eat there, cm, or null: nobody has. */
  heightAt(at: WorldPoint): number | null {
    return this.points.get(at)?.on?.height ?? null;
  }

  /** What there is to eat in that square for whoever is thinking just now: the one place it goes for. */
  readonly resourcesOf = (cx: number, cz: number): CellResources => {
    if (this.asks !== this.answered) {
      this.answered = this.asks;
      const c = this.here.find(({ at }) => at === this.asks), e = c === undefined ? null : this.eaterOf(c);
      this.answer = c === undefined || e === null ? null : this.goesFor(c, e);
      // It has made up its mind, and on the way there it is still hungry.
      if (c !== undefined && e !== null && this.answer !== null) {
        e.eats = true;
        c.hunger = 1;
        this.hold(this.answer);
      }
    }
    const { answer } = this, cell = answer === null ? null : cellAt(answer.at);
    return { cx, cz, sites: answer === null || cell === null || cell.cx !== cx || cell.cz !== cz ? NO_SITES : [{ id: answer.id, kind: answer.what, at: answer.at, above: 0, amount: 1, ownerId: answer.of }] };
  };

  // ---- Once a frame ---------------------------------------------------------------------------

  /** After they have thought and moved: `all` are those that are about. */
  update(all: readonly CreatureState[], dt: number): void {
    const { here, held, points } = this;
    this.asks = this.answered = null;
    this.answer = null;
    this.seconds += dt;
    here.length = 0;
    for (const c of all) here.push(c);
    if (this.eaters.size > KEPT) this.forget();
    for (const c of all) {
      const e = this.eaterOf(c);
      if (e === null) continue;
      const { hunger: { lasts, seeks, takes } } = e.habits, isAir = c.species === 'housefly';
      e.when = this.seconds;
      const isServed = this.isKept(c, e) || this.isServed(c, e, dt);
      if (!isServed) this.bears(c, e);
      e.was = c.at;
      e.high = c.height;
      e.alarm = c.alarm;
      if (isServed) continue;
      if (c.behaviour === 'feed') {
        const was = e.hunger;
        e.hunger = Math.max(0, was - dt / takes);
        e.ate += was - e.hunger;
        e.eats = true;
      } else e.hunger = Math.min(1, e.hunger + dt / (lasts * 60));
      if (e.hunger <= seeks * RULES.done) e.eats = false;
      c.hunger = e.eats || e.hunger >= seeks ? 1 : 0;
      if (!isAir) continue;
      if (e.wakes !== null) this.setDown(c, e);
      this.sees(c, dt);
      this.shies(c, e);
      // It has found nothing, or was shooed off, and doesn't sit about for long.
      if (c.behaviour === 'idle' && c.hostId === null && c.hunger === 1) c.behaviourUntilS = Math.min(c.behaviourUntilS, between(RULES.backS, this.roll(c, e, ASK.soon)));
    }
    this.since += dt;
    if (held.size === 0 || this.since < CLEARS) return;
    this.since = 0;
    const wanted = new Set(all.map(({ hostId }) => hostId));
    for (const [id, place] of held) if (!wanted.has(id)) {
      held.delete(id);
      points.delete(place.at);
    }
  }

  /** One that is at a place or on its way there: is that still what it was? And it comes down right there, turned the way it sits. */
  private sees(c: CreatureState, dt: number): void {
    if (c.hostId === null) return;
    const was = this.held.get(c.hostId), place = was === undefined ? null : this.options.larder.again(was);
    if (place === null) {
      // It is gone from under it, or it was somewhere else for a while. So it looks for something else.
      c.hostId = null;
      if (c.behaviour === 'feed') {
        c.behaviour = 'idle';
        c.behaviourUntilS = 0;
      }
      return;
    }
    if (place !== was) this.hold(place);
    const comes = comesDown(c);
    if (!comes && !SITTING.has(c.behaviour)) return;
    if (c.at !== place.at) {
      const far = distance(c.at, place.at), step = HOMES * dt;
      c.at = far <= step || !comes ? place.at : world(c.at.wx + ((place.at.wx - c.at.wx) * step) / far, c.at.wz + ((place.at.wz - c.at.wz) * step) / far);
    }
    const along = place.on?.along ?? null;
    if (along === null) return;
    const one = turned(c.heading, along), other = turned(c.heading, along + Math.PI), turn = Math.abs(one) <= Math.abs(other) ? one : other;
    c.heading += Math.max(-TURNS * dt, Math.min(TURNS * dt, turn));
  }

  /** Somebody came too near to one that sat at something to eat. It goes only a little way off, or it would never find back. */
  private shies(c: CreatureState, e: Eater): void {
    const { at, target } = c, sits = SITTING.has(c.behaviour);
    if (e.sat !== null && !sits && c.hostId === null && c.alarm >= ALARM_FLEES_AT && target !== null) {
      const far = distance(at, target), k = far < 1 ? 1 : between(RULES.shies, this.roll(c, e, ASK.shies)) / far;
      e.shooed = at;
      if (k < 1) c.target = world(at.wx + (target.wx - at.wx) * k, at.wz + (target.wz - at.wz) * k);
    }
    if (e.shooed !== null && (sits || distance(at, e.shooed) > CALMS)) {
      c.alarm = 0;
      e.shooed = null;
    }
    e.sat = c.hostId !== null && (sits || comesDown(c)) ? at : null;
  }

  // ---- What she gives them (`tame/`) ----------------------------------------------------------

  /** How one of them is just now, but for where its mouth is, or null: that isn't one of those she could give anything. */
  moodOf(c: Readonly<CreatureState>): Omit<Mood, 'at'> | null {
    const e = (c.species === 'earthworm' && !isOwnName(c.id)) || c.tier === 'far' ? null : this.eaterOf(c);
    return e === null ? null : { calm: SITTING.has(c.behaviour) && c.alarm < ALARM_FLEES_AT, fright: this.seconds - e.shied };
  }

  /** She holds something out to it, or strokes it, for so long from now on, s. False: not just now. */
  offers(c: CreatureState, seconds: number): boolean {
    const e = this.eaterOf(c);
    if (e === null || this.moodOf(c)?.calm !== true) return false;
    const { at, height, heading, up, hostId } = c;
    e.served = { at, height, heading, up, hostId, left: seconds + GIFTS.lingers };
    return true;
  }

  /** That is over, and so much of its hunger is gone, 0..1. It sits there for a while yet. */
  had(c: CreatureState, fills: number): void {
    const e = this.eaterOf(c);
    if (e === null) return;
    const { served } = e;
    e.served = null;
    if (fills > 0) e.fed = this.seconds;
    e.hunger = Math.max(0, e.hunger - fills);
    e.eats = false;
    if (served === null) return;
    c.behaviour = 'idle';
    c.behaviourS = 0;
    c.behaviourUntilS = between(WILD[c.species as WildCreatureId].flight?.perchS ?? [0, 0], this.roll(c, e, ASK.soon));
    e.sits = sittingOf(c);
  }

  /** It knows her, and she goes gently. */
  private bearsHer({ fed }: Eater): boolean {
    return this.seconds - fed <= FORGETS.after * 60 && (this.options.folk()[0]?.speed ?? Infinity) < GIFTS.gently;
  }

  /** It has felt nobody but her, and that is no reason to be startled: it sits there as it did. */
  private bears(c: CreatureState, e: Eater): void {
    if (e.sits !== null && c.alarm >= 1 && e.alarm < 1 && this.bearsHer(e) && this.startledBy(e) === 0) Object.assign(c, e.sits, { target: null, alarm: 0 });
    e.sits = this.seconds - e.fed > FORGETS.after * 60 ? null : sittingOf(c);
  }

  /** Those that are tamed and wait for somebody to claim them (`knock/claim.ts`), by their numbers: each stays as it sits. */
  kept: ReadonlySet<string> = NOBODY_KEPT;

  private isKept(c: CreatureState, e: Eater): boolean {
    if (!this.kept.has(c.id)) {
      e.kept = null;
      return false;
    }
    // One in the air comes down first.
    if (e.kept === null && !SITTING.has(c.behaviour)) return false;
    e.kept ??= sittingOf(c);
    Object.assign(c, e.kept, { pitch: 0, target: null, alarm: 0, behaviour: 'idle' });
    c.behaviourUntilS = c.behaviourS + 1;
    return true;
  }

  /** She gives it something, and it stays as it sits. It is off if anybody startles it, but she, or whoever goes with her, only does if she moves. */
  private isServed(c: CreatureState, e: Eater, dt: number): boolean {
    const { served } = e, folk = this.options.folk(), by = c.alarm >= 1 && e.alarm < 1 ? this.startledBy(e) : null, isHers = by === 0 || (by !== null && folk[by]?.isHers === true), isStill = isHers && served !== null && folk[by].speed < GIFTS.still;
    if (isHers && !isStill && !(served === null && by === 0 && this.bearsHer(e))) e.shied = this.seconds;
    if (served === null) return false;
    if ((served.left -= dt) <= 0 || (by !== null && !isStill)) {
      e.served = null;
      return false;
    }
    const her = folk[0]?.at, { at, height, up, hostId } = served;
    // An aphid stays as it hangs there, and so does whoever sits lengthwise on something.
    if (her !== undefined && hostId === null && c.species === 'housefly') {
      const turn = turned(served.heading, Math.atan2(her.wx - at.wx, her.wz - at.wz));
      served.heading += Math.max(-GIFTS.faces * dt, Math.min(GIFTS.faces * dt, turn));
    }
    Object.assign(c, { at, height, up, hostId, heading: served.heading, pitch: 0, target: null, alarm: 0 });
    if (c.behaviour !== 'feed') {
      c.behaviour = 'feed';
      c.behaviourS = 0;
    }
    // It thinks of nothing else meanwhile.
    c.behaviourUntilS = c.behaviourS + 1;
    return true;
  }

  /** Who has startled it just now, by her number among those they shy at: of all it feels the nearest, as the engine has it (`senseAlarm`). Null: nobody can say. */
  private startledBy({ was, high }: Eater): number | null {
    let by: number | null = null, least = Infinity;
    this.options.passers().forEach(({ at, height, radius }, i) => {
      const far = Math.hypot(at.wx - was.wx, height - high, at.wz - was.wz);
      if (far >= least || (far > FEELS + radius && radius <= LOOM * far)) return;
      by = i;
      least = far;
    });
    return by;
  }

  /** She has given it something lately, and it knows her. */
  knowsHer(c: Readonly<CreatureState>): boolean {
    const e = this.eaters.get(c.id);
    return e !== undefined && this.seconds - e.fed <= FORGETS.after * 60;
  }

  // ---- Those that are hers (`companions/`) ------------------------------------------------------

  /** One that is hers is here from now on, so hungry, 0..1. */
  begins(c: Readonly<CreatureState>, hunger: number): void {
    const e = this.eaterOf(c);
    if (e === null) return;
    e.hunger = Math.min(1, Math.max(0, hunger));
    e.eats = false;
  }

  /** So much it has eaten away of its hunger by itself since it is here. */
  ateOf(c: Readonly<CreatureState>): number {
    return this.eaters.get(c.id)?.ate ?? 0;
  }

  /** Somebody gives it something just now, and it stays as it sits. */
  isAtTable(c: Readonly<CreatureState>): boolean {
    return this.eaters.get(c.id)?.served != null;
  }

  /** Where one goes for something to eat that nobody thinks for but whoever asks here. From now on that place is taken. `within`: only so near, cm. Null: it isn't hungry enough for what there is, or there is nothing. */
  seeks(c: CreatureState, within = Infinity): Place | null {
    const e = this.eaterOf(c), place = e === null ? null : this.goesFor(c, e, within === Infinity ? ANY : nearTo(c, within));
    if (e === null || place === null) return null;
    e.eats = true;
    this.hold(place);
    return place;
  }

  /** Is there something for it so near, cm? Nothing is taken. */
  finds(c: CreatureState, within: number): boolean {
    const e = this.eaterOf(c);
    if (e === null) return false;
    const { eats } = e, place = this.goesFor(c, e, nearTo(c, within));
    e.eats = eats;
    return place !== null;
  }

  // ---- Waking up ------------------------------------------------------------------------------

  /**
   * This one wakes up, and that was it at, so hungry as the clockwork says. Of one that was awake a few minutes ago it is known better how hungry it is by now. Returns what it begins with.
   */
  wakes(c: Readonly<CreatureState>, told: Pick<Told, 'doing' | 'on' | 'hunger'>): Pick<Told, 'doing' | 'hunger'> {
    const slept = this.seconds - (this.eaters.get(c.id)?.when ?? -Infinity), e = this.eaterOf(c);
    if (e === null) return told;
    const { doing, on, hunger } = told, { lasts, seeks } = e.habits.hunger, had = slept <= KNOWN ? Math.min(1, e.hunger + slept / (lasts * 60)) : null, eats = doing === 'eats' && (had ?? 1) >= seeks;
    // Of one that eats the clockwork says how hungry it will be afterwards.
    e.hunger = had ?? (eats ? Math.min(1, hunger + LEFT * c.phase) : hunger);
    e.eats = eats;
    // And it knows nothing of what somebody has brought down there.
    e.wakes = c.species !== 'housefly' ? null : eats ? (on !== null && isFood(on) ? on : e.of) : doing !== 'rests' && this.wants(e, 'carrion') ? 'carrion' : null;
    return { doing: doing === 'eats' && !eats ? 'about' : doing, hunger: e.hunger };
  }

  /** It sits down where there is something of that, or if there isn't, of something else. Whoever wasn't eating only comes for something dead. */
  private setDown(c: CreatureState, e: Eater): void {
    const { larder, topAt, passers } = this.options, { eats } = e, wakes = e.wakes as FoodWord, her = passers()[0]?.at;
    e.wakes = null;
    if (c.behaviour !== (eats ? 'feed' : 'idle')) return;
    c.hostId = null;
    // Nobody appears before her eyes, or nearer to her than it woke up.
    const off = her === undefined ? 0 : Math.min(UNSEEN, distance(c.at, her)), isOff = (p: Place): boolean => her === undefined || distance(p.at, her) >= off;
    const place = eats ? this.goesFor(c, e, isOff, wakes) : this.atDead(c, e.finds.carrion ?? 0, undefined, this.roll(c, e, ASK.spot), isOff);
    if (place !== null) {
      this.hold(place);
      e.eats = true;
      c.hostId = place.id;
      c.at = place.at;
      c.height = place.on?.height ?? topAt(place.at);
      c.heading = place.on?.along ?? c.heading;
      if (eats) return;
      c.behaviour = 'feed';
      c.behaviourS = 0;
      c.behaviourUntilS = between(CREATURE_SPECIES[c.species].needs.feedS, this.roll(c, e, ASK.soon));
    } else if (eats && !larder.knows(c.at, REACH)) {
      // Nobody has looked yet what grows there. That is only a few frames.
      e.wakes = wakes;
      e.eats = true;
    } else if (eats) {
      c.behaviour = 'idle';
      c.behaviourS = 0;
      c.behaviourUntilS = between(RULES.backS, this.roll(c, e, ASK.soon));
    }
  }

  // ---- What it goes for -----------------------------------------------------------------------

  /** Is it hungry enough for that? */
  private wants({ eats, hunger, habits }: Eater, what: FoodWord): boolean {
    return eats || hunger >= habits.hunger.seeks * (1 - RULES.sooner * likes(habits, what));
  }

  /** The place this one goes for, or null: there is none, or it isn't hungry enough for what there is. `isOk`: only one of these. `first`: of what is no carrion that before all else. */
  private goesFor(c: CreatureState, e: Eater, isOk: (place: Place) => boolean = ANY, first?: FoodWord): Place | null {
    const { habits, finds } = e, { hunger: { seeks } } = habits, own = c.hostId === null ? undefined : this.held.get(c.hostId);
    const roll = (question: number): number => this.roll(c, e, question), wants = (what: FoodWord): boolean => this.wants(e, what);
    e.looks += 1;
    if (c.species === 'earthworm') return this.leafFor(c, e);
    const stays = own !== undefined && c.at === own.at && wants(own.what) && this.isFree(own, c) ? own : null;
    if (stays !== null && roll(ASK.stays) < RULES.stays) return stays;
    const dead = finds.carrion !== undefined && wants('carrion') ? this.atDead(c, finds.carrion, own, roll(ASK.spot), isOk) : null;
    if (dead !== null) return dead;
    if (stays?.what === 'carrion') return stays;
    // The gladder it eats something, the likelier it has the best lot.
    const kinds = (Object.keys(finds) as FoodWord[]).filter((what) => what !== 'carrion' && wants(what)).map((what, i) => ({ what, lot: what === first ? 1 : roll(ASK.kinds + i) ** (1 / Math.max(0.01, likes(habits, what))) }));
    for (const { what } of kinds.sort((a, b) => b.lot - a.lot)) {
      const isOther = (p: Place): boolean => p.id !== own?.id && isOk(p) && this.isFree(p, c), { larder } = this.options, within = finds[what] ?? 0;
      // A whole leaf before a scrap of one.
      const place = larder.nearest(what, c.at, within, isOther) ?? (what === 'litter' ? larder.scrap(c.at, within, isOther) : null);
      if (place !== null) return place;
    }
    // With nothing else for it here it isn't so hungry that it had to go on looking.
    if (stays === null && e.hunger < seeks) e.eats = false;
    return stays;
  }

  /** A spot on something dead, if there is room for one more: nearest first, and on what it is at already before that. */
  private atDead(c: CreatureState, within: number, own: Place | undefined, lot: number, isOk: (place: Place) => boolean): Place | null {
    const { larder, groundAt } = this.options, { apart, most, share } = RULES, flies = this.here.filter(({ species }) => species === c.species), room = Math.min(most, Math.max(1, Math.floor(flies.length * share)));
    for (const one of [...larder.dead(c.at, within)].sort((a, b) => Number(b.name === own?.of) - Number(a.name === own?.of))) {
      const others = flies.flatMap((o) => (o === c || o.hostId === null ? [] : this.held.get(o.hostId) ?? [])).filter(({ of }) => of === one.name);
      if (others.length >= room) continue;
      const n = one.bites.length;
      for (let k = 0; k < n; k += 1) {
        const i = (Math.floor(lot * n) + k) % n, { at } = one.bites[i];
        // The end of a long one may be too far off, though the rest of it isn't.
        if (Math.hypot(at.x - c.at.wx, at.z - c.at.wz) >= within || others.some((o) => Math.hypot(o.at.wx - at.x, o.at.wz - at.z) < apart)) continue;
        const place = placeAt(one, i);
        if (place.id === own?.id || !isOk(place) || !this.isFree(place, c) || (place.on !== null && place.on.height < groundAt(place.at) - SUNK)) continue;
        return place;
      }
    }
    return null;
  }

  /** For a worm that is up: the nearest dead leaf it can crawl to, and it stops at the rim. */
  private leafFor(c: CreatureState, { finds }: Eater): Place | null {
    const { larder, isDamp, isClear } = this.options;
    // One that is somebody's is up here by day as well, and goes hungry if it can't eat then.
    if (!isDamp() && !isOwnName(c.id)) return null;
    const within = finds.litter ?? 0, isFree = (p: Place): boolean => this.isFree(p, c) && isClear(c, p.at), leaf = larder.scrap(c.at, within, isFree) ?? larder.nearest('litter', c.at, within, isFree);
    if (leaf === null) return null;
    const far = distance(c.at, leaf.at), k = far <= leaf.round ? 0 : (far - leaf.round) / far;
    return { ...leaf, at: world(c.at.wx + (leaf.at.wx - c.at.wx) * k, c.at.wz + (leaf.at.wz - c.at.wz) * k) };
  }

  /** Nobody else sits there, it is no nest's, and no ant is beside it. */
  private isFree({ id, at: { wx, wz }, at, on }: Place, c: CreatureState): boolean {
    const { passers, groundAt, isKept, taken } = this.options;
    for (const o of taken?.() ?? []) if (distance(o.at, at) < TAKEN) return false;
    if (isKept(at) || this.here.some((o) => o !== c && o.hostId === id)) return false;
    return !passers().some(({ at: there, height, radius }) => {
      const aside = Math.hypot(there.wx - wx, there.wz - wz), near = radius + RULES.beside;
      return aside < near && Math.hypot(aside, height - (on?.height ?? groundAt(at))) < near;
    });
  }

  private hold(place: Place): void {
    const was = this.held.get(place.id);
    if (was !== undefined && was.at !== place.at) this.points.delete(was.at);
    this.held.set(place.id, place);
    this.points.set(place.at, place);
  }

  // ---- For whoever watches --------------------------------------------------------------------

  /** Where this one sits or is on its way to, if that is something to eat. */
  placeOf({ hostId }: Pick<CreatureState, 'hostId'>): Place | null {
    return hostId === null ? null : this.held.get(hostId) ?? null;
  }

  /** How hungry it is, and what it eats or sits at. */
  tells(c: Readonly<CreatureState>): Meal {
    const e = this.eaterOf(c), isServed = e !== null && e.served !== null, place = isServed ? null : this.placeOf(c), eats = c.behaviour === 'feed', sits = c.behaviour === 'idle' || c.behaviour === 'rest';
    return { hunger: e?.hunger ?? c.hunger, what: place !== null && (eats || sits) ? place.what : eats && !isServed ? e?.of ?? null : null, of: place !== null && (eats || sits) ? place.of : null };
  }

  private eaterOf(c: Readonly<CreatureState>): Eater | null {
    const known = this.eaters.get(c.id);
    if (known !== undefined) return known;
    const finds = FINDS[c.species as WildCreatureId] ?? null, habits = finds === null ? null : habitsFor(c.species as WildCreatureId);
    if (finds === null || habits === null) return null;
    // Until somebody says otherwise it is as hungry as the engine laid it out, by its own measure.
    const of = (Object.keys(habits.eats) as FoodWord[]).find((what) => what === 'litter') ?? (Object.keys(habits.eats)[0] as FoodWord);
    const e: Eater = { habits, finds, hunger: Math.min(1, (c.hunger / CREATURE_SPECIES[c.species].needs.feedAt) * habits.hunger.seeks), ate: 0, eats: false, wakes: null, sat: null, shooed: null, of, looks: 0, when: this.seconds, was: c.at, high: c.height, alarm: 0, shied: -Infinity, served: null, fed: -Infinity, sits: null, kept: null };
    this.eaters.set(c.id, e);
    return e;
  }

  private roll(c: Readonly<CreatureState>, { looks }: Eater, question: number): number {
    return stableHash(Math.floor(c.phase * 0x7fff_ffff), looks, SALT + question);
  }

  /** Whoever isn't about any more has to be asked for again. */
  private forget(): void {
    const about = new Set(this.here.map(({ id }) => id));
    for (const id of [...this.eaters.keys()]) if (!about.has(id)) this.eaters.delete(id);
  }
}
