/** For the tests of a housefly the player goes about as, alone (`control/Flown.ts`): one that is hers, and sits. */
import { world } from '../../src/engine/world/coords';
import { STILL, type AntIntent } from '../../src/game/ants/body';
import { OnWings } from '../../src/game/companions/OnWings';
import { antWeighs } from '../../src/game/control/hold';
import { Flown } from '../../src/game/control/Flown';
import type { Rides } from '../../src/game/control/ride';
import { Saddle } from '../../src/game/control/Saddle';
import { CombinedSurface } from '../../src/game/ground/surface';
import { nameOf, SITTING } from '../../src/game/insects/wild';
import type { Ask } from '../../src/game/life/happenings';
import { v3 } from '../../src/game/vec';
import { DT, GROUND, ME, pasture, type Pasture } from './companionsRig';

/** The thumb pushes that way, 0 being along wz. */
export const push = (turn: number, more: Partial<AntIntent> = {}): AntIntent => ({ ...STILL, look: v3(Math.sin(turn), 0, Math.cos(turn)), right: v3(-Math.cos(turn), 0, Math.sin(turn)), moveY: 1, pace: 5, ...more });
export const idle = (more: Partial<AntIntent> = {}): AntIntent => ({ ...push(0, more), moveY: 0 });
export const apart = (a: { wx: number; wz: number }, b: { wx: number; wz: number }): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);

export interface As {
  readonly p: Pasture;
  readonly saddle: Saddle;
  readonly fly: OnWings;
  readonly mount: Flown;
  readonly asked: Ask[];
  readonly words: string[];
  readonly life: { food: number; water: number; health: number };
  now: Rides | null;
  /** The animal her feet are on. */
  on: string | null;
  /** So many seconds with the thumbs so. What is pressed is pressed once. */
  goes(seconds: number, wish?: AntIntent, each?: () => void): void;
}

/** One that is hers, and the player goes about as it. It sits. */
export async function as(more: Parameters<typeof pasture>[1] = {}): Promise<As> {
  const p = await pasture(true, more), sits = () => p.insects.about.filter((c) => c.species === 'housefly' && SITTING.has(c.behaviour)).sort((a, b) => apart(a.at, p.her.at) - apart(b.at, p.her.at))[0];
  p.pass(20, () => sits() !== undefined);
  const c = sits()!;
  p.her.at = world(c.at.wx + 6, c.at.wz);
  p.wins(nameOf(c.id) as string);
  p.pass(0.3);
  const fly = p.of(), asked: Ask[] = [], still = new CombinedSurface({ heightAt: () => GROUND }, { solidsNear: () => p.solids });
  if (!(fly instanceof OnWings)) throw new Error('it has no wings');
  p.pass(20, () => SITTING.has(fly.c.behaviour));
  const saddle: Saddle = new Saddle({ link: { me: ME, settings: { get now() { return p.settings; } } as never, ask: (a: Ask) => { asked.push(a); answers(a); }, worldMs: () => p.t * 1000, beasts: { rideOf: (): Rides | null => r.now } }, body: p.her, companions: p.companions, seatOf: () => false, still, weighs: () => antWeighs(p.her, 0, 0, p.settings), standsOn: () => r.on, jointsOf: (name) => p.insects.jointsOf(name) });
  // What the host makes of it.
  const answers = (a: Ask): void => {
    if (a.ask === 'rides') r.now = a.on === null ? null : { on: a.on, how: a.how, ...(a.sits === undefined ? {} : { sits: { ...a.sits, since: p.t * 1000 } }) };
    if (a.ask === 'slips' && r.now !== null) r.now = { on: r.now.on, how: r.now.how };
  };
  p.onWing = () => saddle.keepsDown;
  const r: As = {
    p, saddle, fly, asked, words: [] as string[], now: { on: fly.name, how: 'steer' } as Rides | null, life: { food: 1, water: 1, health: 1 }, on: null as string | null,
    get mount() {
      if (!(saddle.mount instanceof Flown)) throw new Error('nobody flies it');
      return saddle.mount;
    },
    goes(seconds: number, wish: AntIntent = idle(), each?: () => void) {
      let now = wish;
      p.pass(seconds, () => {
        saddle.follows(DT);
        each?.();
        const said = saddle.news();
        if (said !== '') r.words.push(said);
        saddle.update(DT, false, r.life);
        saddle.mount?.step(now);
        now = { ...now, fly: false };
      });
    },
  };
  r.goes(0.2);
  return r;
}
