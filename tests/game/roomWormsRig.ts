/** For the tests of worms with several players: two phones with the real insects, the real fight and the real host between them, on ground without anything on it. */
import * as THREE from 'three';
import { afterEach } from 'vitest';
import { world } from '../../src/engine/world/coords';
import type { Habitat } from '../../src/engine/world/habitat';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { setOrigin, toLocal } from '../../src/engine/world/origin';
import { bodyLength } from '../../src/game/ants/kinds';
import { Theirs } from '../../src/game/companions/Theirs';
import { Fight } from '../../src/game/fight/Fight';
import { CombinedSurface } from '../../src/game/ground/surface';
import { Insects } from '../../src/game/insects/Insects';
import { SharedWorms } from '../../src/game/insects/SharedWorms';
import { SleepingWorms } from '../../src/game/insects/SleepingWorms';
import { nameOf } from '../../src/game/insects/wild';
import type { Happened } from '../../src/game/life/happenings';
import type { Mine } from '../../src/game/net/BeastLine';
import type { CreatureSim } from '../../src/engine/creatures/CreatureSim';
import { groundHeight, Room, type Phone } from './netRig';
import { YOUNG } from './roomBeastsRig';

const meadow = { kind: 'shrubland', lake: 0, channel: false, slopeDegrees: 4 } as unknown as Habitat, bare = { solidsNear: () => [] }, FRAME = 1000 / 30;
export { FRAME, YOUNG };
const over: (() => void)[] = [];
afterEach(() => over.splice(0).forEach((end) => end()));

type Inner = { bites(body: unknown, spot: { id: string; place: number }): void; meet(id: string): boolean; foe: { worm: unknown; guest?: unknown; prey: { health: number; mood: string } } | null };

export class Side {
  readonly insects: Insects;
  readonly fight: Fight;
  readonly worms: SharedWorms;
  readonly sleeping: SleepingWorms;
  readonly theirs: Theirs;
  /** What is this player's own and walked by a test. */
  own: () => Iterable<Mine> = () => [];
  readonly laid: string[] = [];
  readonly happened: Happened[] = [];
  constructor(readonly phone: Phone) {
    const { link } = phone;
    this.insects = new Insects({
      seed: WORLD_SEED, rung: 'medium', loadModel: async (_path, standIn) => Object.assign(standIn(), { userData: { isPlaceholder: true } }), groundAt: groundHeight, normalAt: () => ({ nx: 0, ny: 1, nz: 0 }), habitatAt: () => meadow, plantsOf: () => [],
      weather: () => ({ rainMmHr: 0, windX: 0, windZ: 0, night: false }), still: new CombinedSurface({ heightAt: groundHeight }, bare), lying: new CombinedSurface({ heightAt: () => -1e9 }, bare), nest: () => ({ at: world(0, 0), radius: 30 }), dotsAt: () => 100, bump: () => {},
      who: { get changes() { return link.wild.changes; }, generationOf: (name) => link.wild.generationOf(name), isIn: (name) => link.wild.isIn(name, link.worldMs()) }, settings: () => link.settings.now,
    });
    this.fight = new Fight({
      insects: this.insects, link, scene: new THREE.Scene(), baseHeight: groundHeight, detail: { heightAt: groundHeight, still: bare } as never, home: { nest: { under: () => true } } as never,
      carcasses: { remains: [], lay: (carcass: { name: string }) => { this.laid.push(carcass.name); link.ask({ ask: 'lies', carcass } as never); } } as never,
    });
    this.worms = new SharedWorms({ link, insects: this.insects, fight: () => this.fight });
    this.sleeping = new SleepingWorms({ link, insects: this.insects, fight: () => this.fight, groundAt: groundHeight });
    this.theirs = new Theirs(link, this.insects);
    for (const what of ['felled'] as const) link.happenings.on(what, (h) => void this.happened.push(h));
    over.push(() => { this.fight.dispose(); this.insects.dispose(); });
  }
  get inner(): Inner {
    return this.fight as unknown as Inner;
  }
  one(id: string): ReturnType<CreatureSim['creature']> {
    return (this.insects as unknown as { sims: readonly CreatureSim[] }).sims[0].creature(id);
  }
  frame(): void {
    const { phone: { body, link }, insects, fight, worms, sleeping, theirs } = this;
    if (body === null) return;
    const length = bodyLength(body, link.settings.now), mouth = toLocal(body.at), { height } = body;
    for (const { on } of link.beasts.takeBits()) fight.hears(on);
    fight.update({ body, length, dt: FRAME / 1000, idle: false, view: { mouth: (m: THREE.Matrix4) => { m.makeTranslation(mouth.lx, height, mouth.lz); return true; } } as never });
    worms.update(FRAME / 1000);
    sleeping.update(FRAME / 1000);
    theirs.update();
    insects.update({ own: theirs.small, passers: [{ at: body.at, height, length, speed: 0 }], eye: body.at, eyeHeight: height + 2, dt: FRAME / 1000 });
    const { own } = this;
    link.beasts.tell(function* () {
      yield* worms.mine();
      yield* own();
    });
  }
}

export async function begin(more: Readonly<Record<string, number>> = {}): Promise<{ readonly room: Room; readonly a: Side; readonly b: Side; readonly id: string; readonly name: string; readonly run: (seconds: number, each?: () => void) => Promise<void> }> {
  const room = new Room(), phones = ['p-anna01', 'p-ben001'].map((p) => room.phone(p, { settings: { ...YOUNG, ...more } }));
  await room.run(2500);
  setOrigin(phones[0].body!.at);
  const [a, b] = phones.map((p) => new Side(p)), run = async (seconds: number, each = (): void => {}): Promise<void> => {
    for (let t = 0; t < seconds; t += FRAME / 1000) {
      await room.run(FRAME);
      a.frame();
      b.frame();
      each();
    }
  };
  await Promise.all([a.insects.ready(), b.insects.ready()]);
  await run(1);
  const at = phones[0].body!.at, near = a.insects.about.filter((c) => c.species === 'earthworm' && b.one(c.id) !== null).sort((x, y) => Math.hypot(x.at.wx - at.wx, x.at.wz - at.wz) - Math.hypot(y.at.wx - at.wx, y.at.wz - at.wz)), [worm] = near;
  // It lies up on the ground beside them, on the phone that thinks for it.
  const walker = a.phone.link.beasts.isMine(nameOf(worm.id)!) ? a : b;
  Object.assign(walker.one(worm.id)!, { at: world(at.wx - 4, at.wz), height: groundHeight(at), heading: -Math.PI / 2, behaviour: 'surface', behaviourUntilS: 1e9, target: null, tier: 'full' });
  await run(2);
  return { room, a, b, id: worm.id, name: nameOf(worm.id)!, run };
}

