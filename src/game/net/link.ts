/**
 * THE GAME'S DOOR TO ITS WORLD, the same whether that world is on this phone or
 * on a server. The rest of the game never asks which.
 *
 * Both open a `HostedLink` to a `Host`. Solo, the host is made here and runs in
 * this phone. In a room, it runs on the server at the end of a socket.
 */
import type { Item } from '../bag/bag';
import { resolveRelayUrl, toRoomSocketUrl, RELAY_QUERY_PARAM } from '../../engine/net/relayConfig';
import { WebSocketTransport } from '../../engine/net/WebSocketTransport';
import type { WorldPoint } from '../../engine/world/coords';
import type { AbilityId } from '../abilities/table';
import type { AntPose } from '../ants/body';
import type { AntKindId } from '../ants/kinds';
import type { SpeciesId } from '../ants/species';
import type { Talk } from '../chat/Talk';
import type { Stock } from '../forage/Stock';
import type { TunnelState } from '../fight/tunnel';
import type { CarcassState, Left } from '../harvest/carcass';
import type { Ask, Happenings } from '../life/happenings';
import type { Life } from '../life/life';
import type { Profile } from '../quest/profile';
import type { Command, Obeyed } from '../orders/contract';
import type { SettingsBox, WorldSettings } from '../settings';
import type { Drowsy } from '../knock/Drowsy';
import type { Hers } from '../tame/Hers';
import type { WebBook } from '../webs/state';
import type { Wilds } from '../wild/Wilds';
import type { Vec3 } from '../vec';
import { Host, type RoomSave } from './Host';
import { HostedLink } from './HostedLink';
import { localWire } from './loopback';
import type { BeastLine } from './BeastLine';
import type { WebLine } from './WebLine';
import type { GuardLine } from './GuardLine';
import type { MateLine } from './MateLine';
import type { Feet } from './Others';
import { STEP_MS, type Person, type Regions, type Trial } from './protocol';
import type { ThingState, WireGoes, WireHold, WireSpot } from './things';

export interface Identity {
  /** Stays the same on this phone between visits. */
  readonly playerId: string;
  readonly name: string;
  readonly kind: AntKindId;
  readonly speciesId?: SpeciesId;
  /** The nest she would like to live in, by name, if she is new to that world. */
  readonly nest?: string;
}

export interface RemoteAnt {
  readonly id: string;
  readonly name: string;
  /** `#rrggbb` */
  readonly color: string;
  readonly kind: AntKindId;
  readonly speciesId?: SpeciesId;
  readonly growth: number;
  /** Already smoothed: where to draw her right now. */
  readonly pose: AntPose;
}

export type LinkState = 'solo' | 'connecting' | 'online' | 'reconnecting' | 'full' | 'failed' | 'left';

export interface LinkStatus {
  readonly state: LinkState;
  /** People in the world, this one included. */
  readonly players: number;
  readonly roundTripMs: number | null;
  /** Moves the host didn't accept. */
  readonly refused: number;
  /** After 'full', 'failed' or 'left': why, in words a player can read. Empty otherwise. */
  readonly words?: string;
  /** True for whoever created this world. Anyone else's settings changes are turned down. */
  readonly mayChangeSettings?: boolean;
}

export interface WorldLink {
  /** The world's settings. In a room these are the room's, and they can change. */
  readonly settings: SettingsBox;
  readonly status: LinkStatus;
  /** How many players are in each region that has anybody in it, by its id (`world/regions.ts`). A few seconds old. */
  readonly regions: Regions;
  /** Where this player begins. Known once `ready` resolves. */
  readonly spawn: WorldPoint;
  /** And where and how she stood there when she left, or null: she is new, or she was in the air. */
  readonly stood: { readonly at: Vec3; readonly up: Vec3; readonly forward: Vec3 } | null;
  /** Resolves when the world has let us in; rejects with words a player can read. */
  readonly ready: Promise<void>;
  /** The host's age in milliseconds. Drives day and night. */
  worldMs(): number;
  /** Once a frame: where my ant is, and what she looks like doing it. Null while there is nothing to say about that: she is dead, or still waking. */
  update(pose: AntPose | null, growth: number): void;
  others(): readonly RemoteAnt[];
  /** What this phone knows to stand on. From now on all others are drawn with their feet on it, between two reports as well (`Others.ts`). */
  standsOn(feet: Feet | null): void;
  /** Nestmates: walking them, calling them, and how it is with them (`colony/`). */
  readonly mates: MateLine;
  /** Those of them that another phone walks, where to draw them right now. */
  matesAbout(): readonly RemoteAnt[];
  /** Those who go with my ant while she is young (`guard/`), and those who go with somebody else, where to draw them right now. */
  readonly guards: GuardLine;
  guardsAbout(): readonly RemoteAnt[];
  /** Wild animals in a room, and those that are somebody's own: which of them my phone thinks for, and where those are that another one does. */
  readonly beasts: BeastLine;
  /** What goes on in spiders' webs near me, in a room (`webWords.ts`). */
  readonly nets: WebLine;
  /** An animal that was brought down lies like this, somebody near it says; or a worm has dug, and so far. */
  onLeft(cb: (left: { readonly carcass?: CarcassState; readonly tunnel?: TunnelState | null }) => void): () => void;
  /** The host said no and this is where she really is. */
  onCorrection(cb: (pose: AntPose) => void): () => void;
  /** My own id in this world, as in `ThingState.by`. */
  readonly me: string;
  /** Everybody who is in this world, wherever they are, me among them. Another list whenever somebody has come or gone. */
  readonly people: readonly Person[];
  /** What is said in the room, and saying something (`chat/`). In a world of one's own nobody ever says anything. */
  readonly chat: Talk;
  /** Everything round me that isn't in its own place, by name (`things.ts`). */
  readonly things: ReadonlyMap<string, ThingState>;
  /** One of them changed, or (`fresh` false) was so already when we came in. */
  onThing(cb: (thing: ThingState, fresh: boolean) => void): () => void;
  /** Ask to have this, or a share of it. The answer comes through `onThing`, whatever it is. */
  grab(name: string, hold: WireHold): void;
  /** Let go of whatever I have, here, or without `at` where it lies. `goes`: it falls from there, and went so fast; then I say later where it came to rest (`rests` in `Ask`). */
  drop(at?: WireSpot, goes?: WireGoes): void;
  /** How it is with my ant, as the host last had it (`life/life.ts`). */
  readonly life: Life;
  /** Her quests, and what she has done so far (`quest/profile.ts`). Another object whenever the host has told of a change. */
  readonly profile: Profile;
  /** What happened to me, or to anybody near me, as the host says it. */
  readonly happenings: Happenings;
  /** How much is left where somebody has eaten or drunk. */
  readonly stock: Stock;
  /** What has happened to wild animals, as the host has told of it: who sits where by now, and how it is with it (`wild/`). */
  readonly wild: Wilds;
  /** The wild ones that begin to trust me, and all that are mine (`tame/`). */
  readonly hers: Hers;
  /** Those that are drowsy or asleep, as the host has told of them (`knock/`). */
  readonly drowsy: Drowsy;
  /** What is stored in the nest I live in, by its name (`bag/`). Another list whenever that has changed. Left out: nobody has said. */
  readonly stores: ReadonlyMap<string, readonly Item[]>;
  /** Which spiders' webs aren't whole, as the host has told of it (`webs/state.ts`). */
  readonly webs: WebBook;
  /** The dead animals that lay there when we came in, and the tunnel a worm had dug, or null: there was none of it. */
  readonly remains: Left<TunnelState> | null;
  /** Ask the host for something. What comes of it is told through `happenings` and shows in `life`. */
  ask(ask: Ask): void;
  /** While on, time doesn't go by for my ant: the menu is open, or the game is put away. */
  rest(on: boolean): void;
  /** For trying things out. Only in a world of one's own does anything come of it. */
  tryOut(what: Trial): void;
  /** My ant was dead and wakes, or has travelled (`travelled`), here. How high that is is for the phone to find, but where she has `stood` before. */
  onWake(cb: (at: WorldPoint, travelled: boolean, stood: WorldLink['stood']) => void): () => void;
  /** Nothing came of what I asked for, and why, in words a player can read. */
  onNo(cb: (words: string) => void): () => void;
  /** I tell others what to do (`orders/`), and hear what has come of it. */
  order(command: Command): void;
  onObeyed(cb: (obeyed: Obeyed) => void): () => void;
  /** What I did with this ability can't have been, or can't go on. */
  onCant(cb: (id: AbilityId, words: string) => void): () => void;
  /** Ask for a settings change. In a room only its creator may. */
  requestSettings(next: Partial<WorldSettings>): void;
  /** Only in a world of one's own: let somebody else in who is run by this phone too, over a link of her own (`dev/Helpers.ts`). */
  readonly guest?: (who: Identity) => WorldLink;
  close(): void;
}

export interface OpenWorldOptions {
  readonly identity: Identity;
  readonly settings: WorldSettings;
}

const now = (): number => performance.now();

export interface OpenLocalOptions extends OpenWorldOptions {
  /** The world as it was handed to `keep` the last time, or nothing for a new one. */
  readonly saved?: unknown;
  /** Called every few seconds, when the game is put away and when it is left. */
  readonly keep?: (world: RoomSave) => void;
}

/** Milliseconds between two savings of a world of one's own. */
export const KEEP_MS = 5_000;
/** But what must not be lost, a journey for one, is written down this soon. Not at once: somebody may be moving a slider. */
const SOON_MS = 500;

export function openLocalWorld(options: OpenLocalOptions): WorldLink {
  // The time of day, but one that never jumps: a save has to mean something on another day.
  const start = Date.now() - performance.now(), now = (): number => start + performance.now();
  const host = new Host(now(), { alone: true, saved: options.saved });
  let stepAt = 0, keptAt = now(), written: number | null = null, over = false;
  const keep = (): void => {
    if (over) return;
    keptAt = now();
    written = host.mustSave;
    const world = host.save(keptAt);
    if (world !== null) options.keep?.(world);
  };
  const own = { settings: options.settings, solo: true, now, random: Math.random, dial: () => localWire(host, now) };
  const mine = kept((onOver) => new HostedLink({
    ...own, identity: options.identity, onOver,
    runHost: (nowMs) => {
      if (nowMs < stepAt) return;
      stepAt = nowMs + STEP_MS;
      host.step(nowMs);
      // That she has come in is no news.
      written ??= host.mustSave;
      if (nowMs - keptAt >= (host.mustSave === written ? KEEP_MS : SOON_MS)) keep();
    },
  }));
  // A phone that puts the game away may never come back to it, and says so only here.
  const away = (): void => {
    if (typeof document === 'undefined' || document.visibilityState === 'hidden') keep();
  };
  const page = typeof window === 'undefined' ? null : window;
  page?.addEventListener('pagehide', keep);
  page?.document.addEventListener('visibilitychange', away);
  const close = mine.close.bind(mine);
  mine.close = () => {
    keep();
    over = true;
    page?.removeEventListener('pagehide', keep);
    page?.document.removeEventListener('visibilitychange', away);
    close();
  };
  return Object.assign(mine, { guest: (who: Identity) => kept((onOver) => new HostedLink({ ...own, identity: who, onOver })) });
}

export interface OpenRoomOptions extends OpenWorldOptions {
  /** Whoever opens the room first creates it with `settings`; everyone later gets the room's own. */
  readonly room: string;
}

/** The server's address: `?relay=` in the address bar for one visit, or the one built in. Empty when there is none. */
function relayAddress(): string {
  const typed = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get(RELAY_QUERY_PARAM);
  return resolveRelayUrl(typed, __RELAY_URL__);
}

/** Can this build reach a server at all? The menu asks before offering rooms. */
export function onlineReady(): boolean {
  return relayAddress() !== '';
}

/** Join, or create, a room on the server. Throws words a player can read if the code or the address can't work. */
export function openRoom(options: OpenRoomOptions): WorldLink {
  const address = relayAddress();
  if (address === '') throw new Error('Online rooms aren’t set up yet.');
  const url = toRoomSocketUrl(address, options.room);
  return kept((onOver) => new HostedLink({
    identity: options.identity, settings: options.settings, solo: false, now, random: Math.random, onOver,
    dial: () => new WebSocketTransport({ url }),
  }));
}

/**
 * Keeps a link going between frames: while the island loads, in a hidden tab,
 * and when the phone comes back from being asleep. Stops when the link is over.
 */
function kept(open: (onOver: () => void) => HostedLink): WorldLink {
  let stop = (): void => {};
  const link = open(() => stop());
  const timer = setInterval(() => link.beat(), 500);
  const wake = (): void => {
    if (typeof document === 'undefined' || document.visibilityState === 'visible') link.wake();
  };
  const page = typeof window === 'undefined' ? null : window;
  page?.addEventListener('pageshow', wake);
  page?.addEventListener('online', wake);
  page?.document.addEventListener('visibilitychange', wake);
  stop = () => {
    clearInterval(timer);
    page?.removeEventListener('pageshow', wake);
    page?.removeEventListener('online', wake);
    page?.document.removeEventListener('visibilitychange', wake);
  };
  return link;
}
