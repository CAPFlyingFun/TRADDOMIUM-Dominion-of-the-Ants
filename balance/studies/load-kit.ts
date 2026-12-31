/**
 * WHO HAULS WHAT, AND WHAT IT COSTS: her own inventory and jaws, and what the animals that are hers have in theirs. `load.ts` plays it out.
 *
 * ONE HAUL: out with nothing, a while to load, home with it, a while to unload, and again, for so many minutes. How fast somebody goes and what that takes of her breath come out of the game's OWN functions: an ant's (`ants/paces.ts`,
 * `ants/stamina.ts`, `carry/weight.ts`), and an animal's (`bag/laden.ts`, the paces in `data/companions.json` and its breath in `data/hunters.json`). An animal goes along with a player who marches, or as fast as it can.
 * What is guessed is only how long loading takes (`HANDS`, as in `work-kit.ts`). Nobody turns, waits or goes round anything.
 *
 * Pure.
 */
import { world } from '../../src/engine/world/coords';
import { newBody, type AntBody } from '../../src/game/ants/body';
import type { AntKindId } from '../../src/game/ants/kinds';
import { allowedSpeed, levelOf, shareOfTop } from '../../src/game/ants/paces';
import { tire } from '../../src/game/ants/stamina';
import { bearsOf, liftsOf } from '../../src/game/bag/bag';
import { breathWith, easyShare, fliesWith, ladenBy, sitsBack, UNLADEN } from '../../src/game/bag/laden';
import { burdenOf, mostFor, packFor, speedWith } from '../../src/game/carry/weight';
import { COMPANIONS } from '../../src/game/companions/contract';
import { isHunter } from '../../src/game/hunters/acts';
import hunters from '../../src/game/data/hunters.json';
import { plain } from '../../src/game/told';
import type { Points } from '../../src/game/life/points';
import { SECOND_WIND } from '../../src/game/life/stats';
import { DEFAULT_SETTINGS as S } from '../../src/game/settings';
import { ownStats } from '../../src/game/tame/bonus';
import type { CreatureKey } from '../../src/game/wild/species';
import { HANDS } from './work-kit';

const STEP = 0.1;
const MINDS = plain(hunters) as Readonly<Record<string, { readonly mind: { readonly recovers: number; readonly going: number } }>>;

export interface Haul {
  /** What it lifts and has room for, and what it had on it, mg. */
  readonly lifts: number;
  readonly bears: number;
  readonly mg: number;
  /** One way out and one way home, s, and how fast home on the mean, cm/s. */
  readonly out: number;
  readonly back: number;
  readonly pace: number;
  readonly aMinute: number;
  /** Points of breath one way home takes, all that is lost and nothing that comes back, and the least there was, 0..1. */
  readonly breath: number;
  readonly least: number;
}

/** Somebody who goes. `now`: how fast it would go, cm/s; and `goes` lets it do so for a moment, or stand (null). */
interface Goer {
  readonly breath: number;
  goes(loaded: boolean, dt: number): number;
  stands(loaded: boolean, dt: number): void;
}

function play(who: Goer, bar: number, far: number, minutes: number): Omit<Haul, 'lifts' | 'bears' | 'mg'> {
  let leg = 0, left = far, trips = 0, out = 0, back = 0, used = 0, least = 1, done = { at: 0, out: 0, back: 0, used: 0 };
  for (let t = STEP; t <= minutes * 60; t += STEP) {
    const loaded = leg === 1 || leg === 2, had = who.breath;
    if (leg % 2 === 1) {
      who.stands(loaded, STEP);
      left -= STEP;
    } else {
      left -= who.goes(loaded, STEP) * STEP;
      if (loaded) back += STEP; else out += STEP;
      if (loaded) used += Math.max(0, had - who.breath) * bar;
    }
    least = Math.min(least, who.breath);
    if (left > 0) continue;
    leg = (leg + 1) % 4;
    left = leg % 2 === 1 ? HANDS : far;
    if (leg === 0) { trips += 1; done = { at: t, out, back, used }; }
  }
  if (trips === 0) throw new Error(`nobody gets there and back in ${minutes} minutes`);
  return { out: done.out / trips, back: done.back / trips, pace: (far * trips) / done.back, aMinute: trips / (done.at / 60), breath: done.used / trips, least };
}
const with_ = (h: Omit<Haul, 'lifts' | 'bears' | 'mg'>, lifts: number, bears: number, mg: number): Haul => ({ ...h, lifts, bears, mg, aMinute: h.aMinute * mg });

/** An ant at March, with this share of what her inventory has room for, and of what she lifts in her jaws. `wings`: in the air, and out of breath she sits down until she has her second wind. */
export function antHauls(kind: AntKindId, share: number, far: number, { points = {}, jaws = share, wings = false, minutes = 60 }: { readonly points?: Points; readonly jaws?: number; readonly wings?: boolean; readonly minutes?: number } = {}): Haul {
  const body: AntBody = { ...newBody(kind, world(0, 0), 0), growth: 1, points }, lifts = mostFor(body, S), bears = packFor(body, S), held = lifts * jaws, level = levelOf('march');
  const loads = (on: boolean): number => { body.bag = on ? bears * share : 0; body.burden = burdenOf(on ? held : 0, body, S); return speedWith(on ? held : 0, body, S); };
  return with_(play({
    get breath() { return body.stamina; },
    goes(on, dt) {
      const by = loads(on);
      if (wings) {
        tire(body, body.spent ? 0 : 'fly', S, dt);
        return body.spent ? 0 : S.flightSpeed * by;
      }
      const speed = allowedSpeed(body, level, body.spent, S) * by;
      tire(body, shareOfTop(body, speed, S, by), S, dt);
      return speed;
    },
    stands(on, dt) { loads(on); tire(body, 0, S, dt); },
  }, 100, far, minutes), lifts, bears, held + bears * share);
}

/** One of the animals. `mg`: so much it has on it, or left out, `share` of what it has room for. `wants`: how fast it is to go, cm/s: with a player who marches, or Infinity. */
export function beastHauls(species: CreatureKey, share: number, far: number, { points = {}, size = 1, wants = S.marchSpeed, mg: some, minutes = 60 }: { readonly points?: Points; readonly size?: number; readonly wants?: number; readonly mg?: number; readonly minutes?: number } = {}): Haul {
  const it = { species, size }, lifts = liftsOf(it, points, S), bears = bearsOf(it, points, S), mg = Math.min(bears, some ?? bears * share), full = ladenBy(mg, lifts, bears, S);
  let breath = 1, tired = false;
  const tires = (felt: number): void => { tired = felt > 0 && (breath <= 1e-3 || (tired && breath < SECOND_WIND)); }, keeps = (by: number): void => { breath = Math.min(1, Math.max(0, breath + by)); };
  if (species === 'earthworm') {
    // It comes along under the ground, and has no stamina a load could take: that makes it slower, and only where it has to hurry does it matter.
    return with_(play({ breath, goes: (on) => Math.min(wants, COMPANIONS.worm.under * (on ? full : UNLADEN).slows), stands: () => undefined }, 100, far, minutes), lifts, bears, mg);
  }
  if (!isHunter(species)) {
    // A fly. Out of breath it sits until it has some again.
    return with_(play({
      get breath() { return breath; },
      goes(on, dt) {
        const laden = on ? full : UNLADEN;
        tires(laden.felt);
        keeps(dt * (tired || laden.felt === 0 ? sitsBack(S) : -fliesWith(laden, false, S)));
        return tired ? 0 : COMPANIONS.fly.pace * laden.slows;
      },
      stands(_, dt) { keeps(dt * sitsBack(S)); },
    }, 100, far, minutes), lifts, bears, mg);
  }
  const { recovers, going } = MINDS[species].mind, top = (COMPANIONS.paces[species] as readonly [number, number])[1] * Math.sqrt(size), bar = ownStats(species, 1, size, { wild: points, bonus: {}, earned: {} }).stamina ?? 100;
  return with_(play({
    get breath() { return breath; },
    goes(on, dt) {
      const laden = on ? full : UNLADEN;
      tires(laden.felt);
      const speed = Math.min(tired ? top * easyShare(S) : top, wants / laden.slows) * laden.slows;
      keeps((dt * breathWith(laden, speed / (top * laden.slows), recovers * going, recovers, S)) / bar);
      return speed;
    },
    stands(_, dt) { keeps((dt * recovers) / bar); },
  }, bar, far, minutes), lifts, bears, mg);
}
