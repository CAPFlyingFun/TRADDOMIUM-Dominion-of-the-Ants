/**
 * For the tests of shared animals (`own/`): players in a room over real wires as in `roomBeastsRig.ts`, and on each phone what is hers, or goes along with her, really walked (`companions/`). Flies are there without their hunger: nobody eats, and what flies is shown where its player's phone has it.
 */
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { cellAt } from '../../src/engine/world/objects/cells';
import { insectName } from '../../src/game/life/names';
import { Companions } from '../../src/game/companions/Companions';
import { smallOnes, Theirs } from '../../src/game/companions/Theirs';
import { Beasts } from '../../src/game/hunters/Beasts';
import { Hunters } from '../../src/game/hunters/Hunters';
import type { HunterKey } from '../../src/game/hunters/contract';
import type { Insects } from '../../src/game/insects/Insects';
import type { Recruited } from '../../src/game/life/recruited';
import type { HostOptions } from '../../src/game/net/Host';
import type { Command, Obeyed } from '../../src/game/orders/contract';
import { BORROWS, type Right, type Spell } from '../../src/game/own/contract';
import type { Tamer } from '../../src/game/tame/Tamer';
import { v3 } from '../../src/game/vec';
import type { Wilds } from '../../src/game/wild/Wilds';
import { START } from '../../src/game/world/start';
import { FRAME_MS, groundHeight, surface } from './netRig';
import { beside, Wilderness, YOUNG, type Field } from './roomBeastsRig';

export const FIELD = world(START.wx + 700, START.wz + 700);
const TABLE = { begins: () => undefined, tells: () => ({ hunger: 0 }), ateOf: () => 0, isAtTable: () => false, seeks: () => null };
/** The small ones on this phone, of which there are only those of others. */
const smallOf = (theirs: Theirs): Insects => ({ find: (id: string) => theirs.small.find((c) => c.id === id) ?? null, worms: { jointsOf: () => null }, table: TABLE, sitsOn: groundHeight, about: [] }) as unknown as Insects;

/** One player: her ant, and whatever goes along with her. */
export class Keeper {
  readonly companions: Companions;
  private readonly theirs: Theirs;
  readonly obeyed: Obeyed[] = [];
  /** In how many frames that animal was to be seen nowhere on this phone, by name. */
  readonly missed = new Map<string, number>();
  watches: string | null = null;

  constructor(readonly w: Wilderness, readonly f: Field, bodies: Hunters) {
    const { phone: { link } } = f;
    const beasts: Beasts = new Beasts({
      link, bodies, ground: surface, bodyOf: () => null, strikes: () => undefined, seats: () => () => [],
      own: { seats: () => this.companions.seats, leftOf: (name) => this.companions.leftOf(name) },
    });
    (f as { beasts: Beasts }).beasts = beasts;
    this.theirs = new Theirs(link);
    this.companions = new Companions({
      link, beasts, insects: smallOf(this.theirs), still: surface, hunt: () => null, sets: () => undefined, sees: () => false,
      country: { settings: link.settings.now, heightAt: groundHeight, isGood: () => true, isFree: () => true },
    });
    link.onObeyed((o) => void this.obeyed.push(o));
    f.frame = () => this.frame();
  }

  get id(): string {
    return this.f.phone.link.me;
  }
  get words(): readonly string[] {
    return this.f.words;
  }

  private frame(): void {
    const { f: { phone: { body, link, over, asleep }, beasts }, companions } = this;
    if (body === null || over || asleep) return;
    const eye = world(body.at.wx - 3, body.at.wz - 3), eyeHeight = body.height + 1.5, dt = FRAME_MS / 1000;
    companions.update({ her: body, length: 0.45, isHere: true, mouth: () => v3(body.at.wx, body.height, body.at.wz), eye: { at: eye, height: eyeHeight }, fellows: () => [], standsOn: null, dt });
    beasts.update({ her: body, isHere: true, folk: link.others(), hangsOn: () => null, standsOn: () => null, light: 1, eye, eyeHeight, dt });
    companions.after();
    this.theirs.update();
    link.beasts.tell(() => [...beasts.mine(), ...smallOnes(companions.small, companions.lying)]);
    if (this.watches !== null && this.sees(this.watches) === null) this.missed.set(this.watches, (this.missed.get(this.watches) ?? 0) + 1);
  }

  /** Where it is on this phone, or null: it isn't to be seen. */
  sees(id: string): WorldPoint | null {
    return this.f.beasts.minds.moved.find((m) => m.name === id)?.at ?? [...this.companions.small, ...this.theirs.small].find((c) => c.id === id)?.at ?? null;
  }
  /** cm over the ground from her to it, as she sees it. */
  far(id: string): number {
    const at = this.sees(id);
    return at === null ? Infinity : Math.hypot(at.wx - this.f.body.at.wx, at.wz - this.f.body.at.wz);
  }
  walks(id: string): boolean {
    return this.companions.find(id) !== null;
  }
  tells(id: string, order: Command['order']): void {
    this.f.phone.link.order({ who: 'one', one: id, order, far: 'normal' });
  }
  asks(it: string, what: readonly Right[] = BORROWS): void {
    this.f.phone.link.ask({ ask: 'asks', who: it, what });
  }
  shares(it: string, what: Right, whom: readonly string[]): void {
    this.f.phone.link.ask({ ask: 'shares', who: it, what, whom });
  }
  says(it: string, no: number, yes: boolean, minutes?: Spell, what?: readonly Right[]): void {
    this.f.phone.link.ask({ ask: 'answers', who: it, no, yes, ...(minutes === undefined ? {} : { minutes }), ...(what === undefined ? {} : { what }) });
  }
}

export const tamerOf = (w: Wilderness): Tamer => (w.host as unknown as { tamer: Tamer }).tamer;
/** Whose phone the host has it walked by, by the id everybody may know. */
export const walkerIn = (w: Wilderness, name: string): string | null => (w.host as unknown as { herd: { walkerOf(n: string): string | null } }).herd.walkerOf(name);

/** So many players side by side out in a field, and nobody has an animal yet. */
export async function meadow(players: number, bodies: Hunters, options: HostOptions = {}): Promise<{ readonly w: Wilderness; readonly all: readonly Keeper[] }> {
  const w = new Wilderness(options), all = Array.from({ length: players }, (_, i) => new Keeper(w, w.field(`p-player${i}`, { name: ['Anna', 'Ben', 'Cat', 'Dan'][i], settings: YOUNG }), bodies === undefined ? bodies : new Hunters({ still: surface, groundAt: groundHeight, dotsAt: (length, distance) => (length * 640) / Math.max(0.1, distance), like: bodies })));
  await w.goes(600);
  all.forEach(({ f }, i) => w.puts(f, beside(FIELD, i * 4)));
  await w.goes(1500);
  return { w, all };
}

/** One that is hers from now on, right beside her, without all that leads up to it. */
export async function wins(w: Wilderness, { f }: Keeper, species: HunterKey | 'housefly' = 'wolf-spider', n = 0, team: readonly string[] = []): Promise<Recruited> {
  const tamer = tamerOf(w), { cx, cz } = cellAt(f.body.at), name = insectName(species, cx, cz, 3 + n), { wild, settings } = w.host as unknown as { wild: Wilds; settings: never };
  tamer.wins(w.member(f) as never, wild.who(name, settings)!, 1, 0, team);
  const one = tamer.of(f.phone.player).at(-1)!;
  one.at = v3(f.body.at.wx + 3, f.body.height, f.body.at.wz + 2);
  tamer.tellHow(one, 0);
  await w.goes(1500);
  return one;
}
