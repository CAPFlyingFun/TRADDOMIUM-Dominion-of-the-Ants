/**
 * THE SERVER'S FRONT DOOR. It checks who is asking and for which room, and hands
 * them on. It keeps nothing itself.
 *
 *   GET /health        says it is alive and which version of the messages it speaks
 *   GET /room/<code>   the way into a room, as a WebSocket
 *   GET /discord       says whether Dominion Bot is ready for the world chat, where there is one
 */
import { ROOM_CODE_RULE, ROOM_PATH_PREFIX, isRoomCode, normaliseRoomCode } from '../../src/engine/net/relayConfig';
import { PROTOCOL } from '../../src/game/net/protocol';
import { discordNow, type DiscordSecrets } from './discord';
import { mayConnect } from './origins';

export { Room } from './Room';

interface Env extends DiscordSecrets {
  readonly ROOM: DurableObjectNamespace;
  readonly ALLOWED_ORIGINS: string;
}

const say = (status: number, words: string): Response =>
  new Response(`${words}\n`, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

/** The code in the address, or null. Addresses can hold anything, including broken escapes. */
function roomIn(path: string): string | null {
  try {
    const code = normaliseRoomCode(decodeURIComponent(path.slice(ROOM_PATH_PREFIX.length)));
    return isRoomCode(code) ? code : null;
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/health') {
      return Response.json({ service: 'dominion-relay', ok: true, protocol: PROTOCOL }, { headers: { 'Access-Control-Allow-Origin': '*' } });
    }
    if (pathname === '/discord' && env.DISCORD_BOT_TOKEN !== undefined) {
      return Response.json({ service: 'dominion-relay', discord: await discordNow(env, Date.now(), (url, init) => fetch(url, init)) }, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (!pathname.startsWith(ROOM_PATH_PREFIX)) return say(404, 'Nothing here. This server only knows /health and /room/<code>.');
    if (!mayConnect(request.headers.get('Origin'), env.ALLOWED_ORIGINS)) return say(403, 'Rooms can only be joined from the game’s own page.');
    const code = roomIn(pathname);
    if (code === null) return say(400, ROOM_CODE_RULE);
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return say(426, 'A room is joined over a WebSocket.');
    return env.ROOM.get(env.ROOM.idFromName(code)).fetch(request);
  },
};
