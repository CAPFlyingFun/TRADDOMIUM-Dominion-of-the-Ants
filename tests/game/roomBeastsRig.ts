/**
 * For the tests of wild animals in a room: the host and some phones as in `netRig.ts`, over real wires, and on each phone the animals that fight back with their real minds and bodies (`hunters/Beasts.ts`), on the ground its ant walks on.
 * Who lives there a test says (`lives`). The fight is a stand-in: `bites` is what her phone tells the host when her jaws shut on one.
 */
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { cellAt } from '../../src/engine/world/objects/cells';
import { STILL, type AntBody, type AntIntent } from '../../src/game/ants/body';
import { Companions } from '../../src/game/companions/Companions';
import { antWeighs } from '../../src/game/control/hold';
import { Saddle } from '../../src/game/control/Saddle';
import type { Insects } from '../../src/game/insects/Insects';
import { Beasts } from '../../src/game/hunters/Beasts';
import type { HunterKey, Moved } from '../../src/game/hunters/contract';
import { Hunters } from '../../src/game/hunters/Hunters';
import type { HunterSeat } from '../../src/game/hunters/mind/contract';
import type { Happened } from '../../src/game/life/happenings';
import type { Life } from '../../src/game/life/life';
import { insectName } from '../../src/game/life/names';
import type { Mine } from '../../src/game/net/BeastLine';
import type { HostOptions } from '../../src/game/net/Host';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import type { Vec3 } from '../../src/game/vec';
import { statsOf } from '../../src/game/wild/numbers';
import { Wilds } from '../../src/game/wild/Wilds';
import { isHunter } from '../../src/game/hunters/acts';
import { FRAME_MS, groundHeight, Phone, Room, surface, type PhoneOptions } from './netRig';
import { OnWings } from '../../src/game/companions/OnWings';
import { FlyParts } from '../../src/game/insects/fly/parts';
import { SITTING } from '../../src/game/insects/wild';
import { v3 } from '../../src/game/vec';

let bodies: Hunters | null = null;
const hunters = (like?: Hunters): Hunters => new Hunters({ still: surface, groundAt: groundHeight, dotsAt: (length, distance) => (length * 640) / Math.max(0.1, distance), like });
/** Before all tests: what they are drawn with takes a while to be made. */
export const makeBodies = async (): Promise<void> => {
  bodies = hunters();
  await bodies.ready();
};

const wilds = new Wilds();
/** In a room all of them are of the first level, for a test is no fight for life. */
export const YOUNG = { wildLowest: 1, wildHighest: 1 };
/** The seat of one that lives there. */
export function seatAt(species: HunterKey, at: WorldPoint, n = 0, more: Partial<HunterSeat> = {}): HunterSeat {
  const { cx, cz } = cellAt(at), name = insectName(species, cx, cz, n), who = wilds.who(name, { ...DEFAULT_SETTINGS, ...YOUNG });
  if (who === null || !isHunter(who.species)) throw new Error(`nobody sits in ${name}`);
  const { health = 1, stamina = 1, bite = 1 } = statsOf(who);
  return { name, species: who.species, size: who.size, at, stats: { health, stamina, bite }, ...more };
}

/** One phone, and what goes on round its ant. */
export class Field {
  readonly beasts: Beasts;
  readonly flown: { readonly who: string; readonly flung: Vec3 | null }[] = [];
  readonly happened: Happened[] = [];
  readonly words: string[] = [];
  readonly cants: string[] = [];
  /** Her jaws are in this one. */
  holds: string | null = null;
  /** Whom else her phone walks. */
  also: () => readonly Mine[] = () => [];
  readonly laid: string[] = [];
  /** Those that are hers, once `keeps` has been called, and whichever of them she sits on or goes about as. */
  companions: Companions | null = null;
  saddle: Saddle | null = null;
  /** The animal she has had her feet on for a while. */
  standsOn: string | null = null;
  /** What her thumbs want of that one. */
  wish: AntIntent = STILL;
  readonly left: string[] = [];

  constructor(readonly phone: Phone, seats: () => readonly HunterSeat[]) {
    const { link } = phone;
    this.beasts = new Beasts({
      link, bodies: hunters(bodies as Hunters), ground: surface, bodyOf: () => null, own: { seats: () => this.companions?.seats ?? [], leftOf: (name) => this.companions?.leftOf(name) ?? 0 }, strikes: (who, _, flung) => {
        this.flown.push({ who, flung });
        if (who === link.me) this.saddle?.struck(flung !== null);
      },
      seats: ({ isIn }) => (at, within) => seats().filter(({ name, at: there }) => isIn(name) && Math.hypot(there.wx - at.wx, there.wz - at.wz) < within),
      lays: (name) => {
        this.laid.push(name);
        const m = this.of(name);
        if (m !== null) link.ask({ ask: 'lies', carcass: { name, size: m.size, line: [Math.round(m.at.wx * 32), Math.round(m.height * 32), Math.round(m.at.wz * 32), 16, 0, 0] } });
      },
    });
    for (const what of ['struck', 'felled', 'died', 'levelled', 'won', 'ate'] as const) link.happenings.on(what, (h) => void this.happened.push(h as Happened));
    link.onNo((words) => void this.words.push(words));
    link.onCant((_, words) => void this.cants.push(words));
    link.onLeft(({ carcass }) => {
      if (carcass === undefined) return;
      this.left.push(carcass.name);
      this.beasts.leave(carcass.name);
    });
  }

  /** From here on her phone walks what is hers, as in the game. */
  keeps(insects: Insects): void {
    const { phone: { link }, beasts } = this, isFree = (): boolean => true;
    this.companions = new Companions({ link, beasts, insects, still: surface, country: { settings: link.settings.now, heightAt: groundHeight, isGood: isFree, isFree }, hunt: () => null, sets: () => undefined, bleeds: () => false, sees: isFree });
    this.saddle = new Saddle({ link, body: this.body, companions: this.companions, seatOf: (name, out) => beasts.quarry.saddleOf(name, out), still: surface, jawsOf: (name, long, out) => beasts.quarry.jawsOf(name, long, out),
      weighs: () => antWeighs(this.body, 0, 0, link.settings.now), kept: () => '',
      standsOn: () => this.standsOn, jointsOf: (name) => beasts.quarry.jointsOf(name) ?? this.flyOf(name), others: () => link.others().map((ant) => ({ id: ant.id, at: ant.pose.at, height: ant.pose.height, weighs: () => antWeighs(ant, 0, 0, link.settings.now) })) });
  }

  /** A fly of hers, as it stands or flies: here nobody draws it. */
  private flyOf(name: string): FlyParts | null {
    const c = this.companions?.find(name);
    if (!(c instanceof OnWings)) return null;
    const parts = new FlyParts(name);
    parts.isUp = !SITTING.has(c.c.behaviour);
    parts.stands(v3(c.c.at.wx, c.c.height, c.c.at.wz), c.c.up, c.c.heading, c.length / 0.65);
    return parts;
  }

  get body(): AntBody {
    if (this.phone.body === null) throw new Error('she isn’t in yet');
    return this.phone.body;
  }

  frame(): void {
    const { phone: { body, link, over, asleep }, beasts } = this;
    if (body === null || over || asleep) return;
    const { companions, saddle } = this, eye = { at: body.at, height: body.height + 1.5 }, dt = FRAME_MS / 1000, hers = saddle?.mount ?? null;
    if (saddle !== null) {
      this.words.push(...[saddle.news()].filter((w) => w !== ''));
      saddle.update(dt, false, link.life);
      saddle.mount?.step(this.wish);
      if (hers !== null) saddle.rests(dt);
    }
    companions?.update({ her: body, length: 0.45, isHere: true, mouth: () => null, eye, fellows: () => [], standsOn: null, dt });
    beasts.update({
      her: body, ...(saddle?.how === 'steer' ? { about: saddle.mount?.body } : {}), isHere: link.life.health > 0, folk: [...link.others(), ...link.guardsAbout()], hangsOn: (who) => (who === link.me ? this.holds : link.beasts.holdOf(who)), standsOn: () => null, light: 1,
      eye: body.at, eyeHeight: body.height + 1.5, dt: FRAME_MS / 1000,
    });
    companions?.after();
    saddle?.follows(dt);
    this.phone.isOn = saddle !== null && saddle.mount !== null;
    link.beasts.tell(() => [...beasts.mine(), ...this.also()]);
  }

  /** One of them, as it is on this phone now, or null: it isn't here. */
  of(name: string): Moved | null {
    return this.beasts.minds.moved.find((m) => m.name === name) ?? null;
  }
  thinksFor(name: string): boolean {
    return this.beasts.minds.isMine(name);
  }

  /** Her jaws shut on it, at this place, as `Fight.ts` does it. */
  bites(name: string, place = 5, id: 'bite' | 'sting' = 'bite'): void {
    const { link } = this.phone, m = this.of(name);
    if (m === null) throw new Error(`${name} isn’t here`);
    link.ask({ ask: 'ability', id, does: 'does', target: { on: name, place, at: [m.at.wx, m.height, m.at.wz] }, stamina: 1 });
    this.beasts.prey(name)?.bite(1, place, link.me);
  }

  /** What is left of its health, 0..1, as this phone has heard. */
  leftOf(name: string): number {
    const { link } = this.phone;
    return link.wild.leftOf(name, link.worldMs());
  }
  isUp(name: string): boolean {
    const { link } = this.phone;
    return link.wild.isIn(name, link.worldMs());
  }
}

export class Wilderness extends Room {
  readonly fields: Field[] = [];
  /** Who lives there. */
  readonly lives: HunterSeat[] = [];

  constructor(options: HostOptions = {}) {
    super(options);
  }

  /** Somebody comes in, and is put so many cm beside the first (`at`). */
  field(player: string, options: PhoneOptions = {}): Field {
    const field = new Field(this.phone(player, { ...options, settings: { ...YOUNG, ...options.settings } }), () => this.lives);
    this.fields.push(field);
    return field;
  }

  goes(ms: number, each: () => void = () => {}): Promise<void> {
    return this.run(ms, () => {
      for (const f of this.fields) f.frame();
      each();
    });
  }

  /** Until that is so, or so many ms are over. False: it never was. */
  async until(isSo: () => boolean, ms = 10_000): Promise<boolean> {
    for (let t = 0; t < ms; t += 50) {
      if (isSo()) return true;
      await this.goes(50);
    }
    return isSo();
  }

  /** What the host has of somebody. */
  member(f: Field): { readonly player: string; readonly life: Life; readonly pose: { x: number; z: number; height: number }; holding: string | null } {
    const m = [...(this.host as unknown as { members: Map<string, ReturnType<Wilderness['member']>> }).members.values()].find(({ player }) => player === f.phone.player);
    if (m === undefined) throw new Error('nobody');
    return m;
  }
  /** Nobody dies of what they get here. */
  heals(): void {
    for (const f of this.fields) this.member(f).life.health = 1;
  }

  /** She is put there, as after a journey: the host is told so behind her phone's back. */
  puts(f: Field, at: WorldPoint): void {
    f.body.at = at;
    f.body.height = groundHeight(at);
    f.body.speed = 0;
    const m = this.member(f);
    m.pose.x = Math.round(at.wx * 512);
    m.pose.z = Math.round(at.wz * 512);
    m.pose.height = Math.round(f.body.height * 512);
  }
}

export const beside = ({ wx, wz }: WorldPoint, x: number, z = 0): WorldPoint => world(wx + x, wz + z);
export const gap = (a: Moved | null, b: Moved | null): number => (a === null || b === null ? Infinity : Math.hypot(a.at.wx - b.at.wx, a.height - b.height, a.at.wz - b.at.wz));
