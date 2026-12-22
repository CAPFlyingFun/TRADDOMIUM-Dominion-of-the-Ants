/**
 * THE GAME'S DOOR TO ITS WORLD, the same whether that world is on this phone or
 * on a server. The rest of the game never asks which.
 *
 * FOUNDATION VERSION: only a local world with nobody else in it. The Online
 * agent owns this folder: the host, the messages, rooms, and a local world that
 * runs the very same host inside the phone.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { AntPose } from '../ants/body';
import type { AntKindId } from '../ants/kinds';
import { SettingsBox, type WorldSettings } from '../settings';
import { startSpot } from '../world/start';

export interface Identity {
  /** Stays the same on this phone between visits. */
  readonly playerId: string;
  readonly name: string;
  readonly kind: AntKindId;
}

export interface RemoteAnt {
  readonly id: string;
  readonly name: string;
  /** `#rrggbb` */
  readonly color: string;
  readonly kind: AntKindId;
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
}

export interface WorldLink {
  /** The world's settings. In a room these are the room's, and they can change. */
  readonly settings: SettingsBox;
  readonly status: LinkStatus;
  /** Where this player begins. Known once `ready` resolves. */
  readonly spawn: WorldPoint;
  /** Resolves when the world has let us in; rejects with words a player can read. */
  readonly ready: Promise<void>;
  /** The host's age in milliseconds. Drives day and night. */
  worldMs(): number;
  /** Once a frame: where my ant is, and what she looks like doing it. */
  update(pose: AntPose, growth: number): void;
  others(): readonly RemoteAnt[];
  /** The host said no and this is where she really is. */
  onCorrection(cb: (pose: AntPose) => void): () => void;
  /** Ask for a settings change. In a room only its creator may. */
  requestSettings(next: Partial<WorldSettings>): void;
  close(): void;
}

export interface OpenWorldOptions {
  readonly identity: Identity;
  readonly settings: WorldSettings;
}

export function openLocalWorld(options: OpenWorldOptions): WorldLink {
  const began = performance.now();
  const settings = new SettingsBox(options.settings);
  return {
    settings,
    status: { state: 'solo', players: 1, roundTripMs: null, refused: 0 },
    spawn: startSpot(0),
    ready: Promise.resolve(),
    worldMs: () => performance.now() - began,
    update: () => {},
    others: () => [],
    onCorrection: () => () => {},
    requestSettings: (next) => settings.replace({ ...settings.now, ...next }),
    close: () => {},
  };
}

export interface OpenRoomOptions extends OpenWorldOptions {
  /** Whoever opens the room first creates it with `settings`; everyone later gets the room's own. */
  readonly room: string;
}

/** Can this build reach a server at all? The menu asks before offering rooms. */
export function onlineReady(): boolean {
  return false;
}

/** Join, or create, a room on the server. */
export function openRoom(_options: OpenRoomOptions): WorldLink {
  throw new Error('Online rooms aren’t set up yet.');
}
