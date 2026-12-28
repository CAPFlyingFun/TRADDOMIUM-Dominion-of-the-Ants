/** A real host spoken to without any phones, for what is asked of players and what adds up: who says what and stands where is up to the test. */
import { world, type WorldPoint } from '../../src/engine/world/coords';
import type { AntKindId } from '../../src/game/ants/kinds';
import { dewAt } from '../../src/game/forage/dew';
import { placeOf, poolOf, SPRING, type FoodId } from '../../src/game/forage/foods';
import { addressOf, nameOf, squareMiddle } from '../../src/game/ground/thingName';
import type { Ask, Happened } from '../../src/game/life/happenings';
import type { Life } from '../../src/game/life/life';
import { sourceName } from '../../src/game/life/names';
import { HOME } from '../../src/game/nest/site';
import { Host, type HostOptions, type RoomSave } from '../../src/game/net/Host';
import { AIR, copyWirePose, STEPS_PER_CM, SURFACE, WATER, type WirePose } from '../../src/game/net/pose';
import { PROTOCOL, readHostMessage, writePing } from '../../src/game/net/protocol';
import type { Profile, QuestState } from '../../src/game/quest/profile';
import { roomIn } from '../../src/game/school/place';
import type { WorldSettings } from '../../src/game/settings';

const HOLD = [0, 0, 512, 0, 0, 0, 0, 0, 0, 0, 1];
const STEP = 50;

interface Member {
  readonly life: Life;
  readonly profile: Profile;
  readonly pose: WirePose;
  readonly footing: WirePose;
  hasPlace: boolean;
  placed: boolean;
  freeHeight: boolean;
}

export class Player {
  readonly heard: Happened[] = [];
  /** What she asked for and didn't get, in the words she was told. */
  readonly no: string[] = [];
  /** Her profile as her phone was told of it, and how often. */
  profile!: Profile;
  told = 0;
  private link!: ReturnType<Host['connect']>;

  constructor(private readonly talk: Talk, readonly player: string, private readonly ant: AntKindId, private readonly nest?: string) {
    this.dial();
  }

  /** In, or in again: to a host that was started anew, too. */
  dial(): void {
    const { host, t } = this.talk;
    this.link = host.connect({
      close: () => {},
      send: (raw) => {
        const m = raw instanceof Uint8Array ? null : readHostMessage(JSON.parse(JSON.stringify(raw)));
        if (m?.kind === 'happened') this.heard.push(m.happened);
        if (m?.kind === 'no') this.no.push(m.words);
        if (m?.kind === 'welcome' || m?.kind === 'profile') this.profile = m.profile;
        if (m?.kind === 'profile') this.told += 1;
      },
    }, t);
    this.say({ kind: 'hello', protocol: PROTOCOL, player: this.player, name: this.player, ant: this.ant, settings: this.talk.settings, again: false, ...(this.nest === undefined ? {} : { nest: this.nest }) });
  }

  say(raw: unknown): void {
    this.talk.host.receive(this.link, raw, this.talk.t);
  }
  ping(): void {
    this.say(writePing(this.talk.t));
  }
  ask(ask: Ask): void {
    this.say({ kind: 'ask', ask });
  }

  /** The host's own record of her. */
  get own(): Member {
    return (this.talk.host as unknown as { members: Map<string, Member> }).members.get(this.player)!;
  }

  /** She is here now, however she got there: a test says so, and it is no way she went. */
  put(at: WorldPoint, height = 200, mode: 'surface' | 'air' | 'water' = 'surface'): void {
    const { own } = this;
    Object.assign(own.pose, { x: Math.round(at.wx * STEPS_PER_CM), z: Math.round(at.wz * STEPS_PER_CM), height: Math.round(height * STEPS_PER_CM), mode: { surface: SURFACE, air: AIR, water: WATER }[mode] });
    copyWirePose(own.footing, own.pose);
    own.hasPlace = own.placed = true;
    own.freeHeight = false;
  }

  /** Fetches a seed and lays it down in a store. */
  bring(seed: string, to = 'n:0'): void {
    const store = placeOf(to, 1)!, height = 190;
    this.put(squareMiddle(addressOf(seed)!), height);
    this.say({ kind: 'grab', name: seed, hold: HOLD });
    this.put(world(store.wx, store.wz), height);
    this.say({ kind: 'drop', at: [store.wx, height, store.wz].map((v) => Math.round(v * STEPS_PER_CM)).concat(0) });
    this.ask({ ask: 'deliver', thing: seed, to });
  }

  /** The same with one that lies somewhere else than it grew. `to`: null, and it is left lying before the queen there. */
  fetch(seed: string, from: readonly number[], to: string | null): void {
    const { wx, wz } = to === null ? roomIn('queen').at : placeOf(to, 1)!, [x, height, z] = from.map((v) => v / STEPS_PER_CM);
    this.put(world(x, z), height);
    this.say({ kind: 'grab', name: seed, hold: HOLD });
    this.put(world(wx, wz), height);
    this.say({ kind: 'drop', at: [wx, height, wz].map((v) => Math.round(v * STEPS_PER_CM)).concat(0) });
    if (to !== null) this.ask({ ask: 'deliver', thing: seed, to });
  }

  quest(id: string): QuestState | undefined {
    return this.own.profile.quests.find((q) => q.id === id);
  }
  finished(id: string): Happened[] {
    return this.heard.filter((h) => h.what === 'finished' && h.quest === id && h.who === this.own.life.name);
  }
}

export class Talk {
  t = 1000;
  host: Host;
  readonly players: Player[] = [];

  /** A world of one's own, unless it is said that it is a room: there everybody is a player, and not only the first. Nobody has to go through the tutorial anthill, or `settings` say so. */
  constructor(private readonly options: HostOptions = {}, readonly settings: Partial<WorldSettings> = { requireTutorial: 0 }) {
    this.host = new Host(this.t, { alone: true, ...options });
  }

  /** She is home and standing. */
  join(player: string, ant: AntKindId = 'worker', nest?: string): Player {
    const p = new Player(this, player, ant, nest);
    this.players.push(p);
    p.put(HOME);
    return p;
  }

  /** Time goes by, and everybody's phone is there. */
  run(seconds: number, each: () => void = () => {}): void {
    for (let i = 0; i < Math.round((seconds * 1000) / STEP); i += 1) {
      this.t += STEP;
      if (i % 20 === 0) for (const p of this.players) p.ping();
      each();
      this.host.step(this.t);
    }
  }

  save(): RoomSave {
    return JSON.parse(JSON.stringify(this.host.save(this.t))) as RoomSave;
  }

  /** The host is gone and another goes on from what was saved. Everybody comes back. */
  restart(saved: RoomSave): void {
    this.host = new Host(this.t, { alone: true, ...this.options, saved });
    for (const p of this.players) p.dial();
  }
}

/** Seeds, by name: the host only looks at what sort of thing a name can stand for. */
export const seed = (i: number): string => nameOf(1, 159_442, -57_171 - i, 3);

/** Somewhere to have some of this, by name. */
export function sourceOf(food: FoodId): string {
  if (food === 'store') return 'n:0';
  if (food === 'spring') return SPRING;
  if (food === 'pool') return poolOf('n:0');
  if (food === 'meat') return 'i:earthworm:9.-4.1';
  const family = { nectar: 'flower', sap: 'tree', honeydew: 'shrub', seeds: 'grass', dew: 'dew' }[food];
  if (food !== 'dew') return sourceName(family, 1594, -572, 2);
  for (let x = Math.floor(HOME.wx / 60) - 4; ; x += 1) for (let z = Math.floor(HOME.wz / 60) - 4; z < Math.floor(HOME.wz / 60) + 4; z += 1) if (dewAt(x, z) !== null) return sourceName('dew', x, z);
}

export const beside = (at: WorldPoint, dx: number, dz = 0): WorldPoint => world(at.wx + dx, at.wz + dz);
