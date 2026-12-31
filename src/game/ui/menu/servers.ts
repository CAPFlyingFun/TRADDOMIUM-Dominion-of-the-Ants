/**
 * THE LIST OF PUBLIC SERVERS, made ready before there are any (Joshua, 2026-12-31: "Prepare the server browser for future
 * population, ping, PvP/PvE and world settings"). Until somebody hands the menu a list, Public Multiplayer says that it is
 * coming and can't be opened. A server is a room of the game's own server that everybody may see, so entering one goes the
 * way a private room goes. Pure.
 */
export type ServerRules = 'pve' | 'pvp';

export interface ServerInfo {
  /** The room it is, as the game's server knows it. */
  readonly room: string;
  readonly name: string;
  readonly players: number;
  readonly most: number;
  /** There and back, ms, or null: not measured yet. */
  readonly ping: number | null;
  readonly rules: ServerRules;
  /** What its owner has set otherwise than usual, in words: `Harvest ×2`. */
  readonly settings: readonly string[];
}

export type ServerSort = 'ping' | 'players' | 'name';
export const SERVER_SORTS: readonly (readonly [ServerSort, string])[] = [['ping', 'Ping'], ['players', 'Players'], ['name', 'Name']];
export const RULES: Readonly<Record<ServerRules, string>> = { pve: 'PvE', pvp: 'PvP' };

export const isFull = ({ players, most }: ServerInfo): boolean => players >= most;
export const pingWords = ({ ping }: ServerInfo): string => (ping === null ? '...' : `${Math.round(ping)} ms`);

/** Those with the rules she asked for, in the order she asked for. The ones that are full come last: she can't go in. */
export function listed(all: readonly ServerInfo[], sort: ServerSort, rules: ServerRules | null): readonly ServerInfo[] {
  const by = { ping: (a: ServerInfo, b: ServerInfo) => (a.ping ?? Infinity) - (b.ping ?? Infinity) || 0, players: (a: ServerInfo, b: ServerInfo) => b.players - a.players, name: () => 0 }[sort];
  return all.filter((s) => rules === null || s.rules === rules).sort((a, b) => Number(isFull(a)) - Number(isFull(b)) || by(a, b) || a.name.localeCompare(b.name, 'en'));
}
