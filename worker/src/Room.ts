/**
 * ONE ROOM ON THE SERVER: a socket for each phone, a clock, and the same `Host`
 * that runs inside the phone when somebody plays alone. No rule of the game is
 * written here.
 *
 * WHAT IT COSTS. While somebody is in, the room is awake and stepping. When the
 * last one leaves it writes down what matters, stops its timer and lets go. One
 * whose line only broke has her place kept for a while, and until that is over it
 * stays awake: nobody else can say that she has left (Joshua, 2026-12-30: Discord
 * told of everybody who came, and never of anybody who went).
 * Cloudflare then puts it out of memory and it costs nothing.
 *
 * NOT USED: Cloudflare can also put a room to sleep while phones stay connected
 * ("hibernation"). That only helps when nobody sends anything for ten seconds,
 * and it would mean rebuilding the whole host each time it wakes. Phones here
 * talk all the time, so it would never happen while it could matter.
 */
import { Host, REMEMBER_MS, type Connection } from '../../src/game/net/Host';
import { PIECES, fromPieces, toPieces } from '../../src/game/net/keeping';
import { STEP_MS, readFrame } from '../../src/game/net/protocol';
import { Bridge } from './bridge';
import type { DiscordSecrets } from './discord';

/** While people are in, the room is written down this often in case the server restarts. */
const SAVE_MS = 60_000;
/** What goes on in a fight with an animal is written down no oftener than this, ms: every bite of it would be too much. */
const SOON_MS = 5_000;
/** A room nobody has opened for this long is forgotten, settings and all: as long as the host remembers a player. */
const FORGET_MS = REMEMBER_MS;

export class Room implements DurableObject {
  private host: Host;
  private readonly links = new Set<Connection>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private savedAt = 0;
  private savedCount = 0;
  private savedMay = 0;
  /** What is in the storage, by piece, and which of the host's `away` that is about. */
  private readonly written = new Map<string, string>();
  private writtenAway = -1;
  /** How grown whoever is new comes in, 0..1. Set by nobody but the scripts that try things out with a server on their own machine (`BORN_AS`). Left out: just hatched. */
  private readonly bornAs: number;

  /** What is said here is said in Discord too, and the other way round, where the server has been given a webhook and a bot. */
  private readonly bridge: Bridge;

  constructor(private readonly state: DurableObjectState, env: DiscordSecrets & { readonly BORN_AS?: string }) {
    this.bornAs = Math.min(1, Math.max(0, Number(env.BORN_AS ?? 0) || 0));
    this.bridge = new Bridge(env, (url, init) => fetch(url, init), (line) => this.host.hear(line, Date.now()));
    this.host = this.opened();
    // Nobody gets in until we've read what this room was.
    void state.blockConcurrencyWhile(async () => {
      const pieces = await state.storage.get([...PIECES]), saved = fromPieces(pieces);
      for (const [name, text] of pieces) if (typeof text === 'string') this.written.set(name, text);
      if (saved !== undefined) this.host = this.opened(saved);
    });
  }

  private opened(saved?: unknown): Host {
    return new Host(Date.now(), { bornAs: this.bornAs, ...(saved === undefined ? {} : { saved }), onSaid: ({ name, text }) => this.bridge.tell({ name, text }), onRoomSaid: ({ text }) => this.bridge.tell({ text }) });
  }

  /** The front door (`index.ts`) has already checked who is asking and for which room. */
  async fetch(_request: Request): Promise<Response> {
    const { 0: phone, 1: socket } = new WebSocketPair();
    socket.accept();
    socket.binaryType = 'arraybuffer';
    let open = true;
    const gone = (): void => {
      if (!open) return;
      open = false;
      this.host.disconnect(link, Date.now());
      this.links.delete(link);
      // What matters is written down now, however it goes on. The clock sees to the rest.
      if (this.links.size === 0) {
        this.save();
        this.forgetLater();
      }
      if (this.isOver) this.rest();
    };
    const hangUp = (): void => {
      try {
        socket.close(1000, 'goodbye');
      } catch {
        // Already closed.
      }
      // Not waiting for the phone to agree: one that has died never will.
      gone();
    };
    const link = this.host.connect({
      send: (message) => {
        if (!open) return;
        try {
          socket.send(message instanceof Uint8Array ? message : JSON.stringify(message));
        } catch {
          // It broke while we were talking. The close event follows.
        }
      },
      close: hangUp,
    }, Date.now());
    this.links.add(link);
    socket.addEventListener('message', (event) => {
      this.host.receive(link, readFrame(event.data), Date.now());
      if (this.host.mustSave !== this.savedCount) this.save();
    });
    socket.addEventListener('close', hangUp);
    socket.addEventListener('error', gone);
    this.wake();
    return new Response(null, { status: 101, webSocket: phone });
  }

  private wake(): void {
    void this.state.storage.deleteAlarm();
    if (this.timer !== null) return;
    this.savedAt = Date.now();
    this.timer = setInterval(() => {
      const now = Date.now();
      this.host.step(now);
      void this.bridge.step(now);
      if (now - this.savedAt > SAVE_MS || (this.host.maySave !== this.savedMay && now - this.savedAt > SOON_MS)) this.save();
      if (this.isOver) this.rest();
    }, STEP_MS);
  }

  /** Nobody is connected, and no place is kept for anybody. */
  private get isOver(): boolean {
    return this.links.size === 0 && this.host.players === 0;
  }

  /** Everybody has gone. */
  private rest(): void {
    if (this.timer === null) return;
    clearInterval(this.timer);
    this.timer = null;
    // Her last words still go out.
    this.state.waitUntil(this.bridge.rest(Date.now()));
    this.save();
    this.forgetLater();
  }

  private forgetLater(): void {
    void this.state.storage.setAlarm(Date.now() + FORGET_MS);
  }

  private save(): void {
    this.savedAt = Date.now();
    this.savedCount = this.host.mustSave;
    this.savedMay = this.host.maySave;
    const room = this.host.save(this.savedAt), { away } = this.host;
    if (room === null) return;
    const news = Object.entries(toPieces(room, (id) => this.host.isHere(id), away !== this.writtenAway)).filter(([name, text]) => this.written.get(name) !== text);
    this.writtenAway = away;
    for (const [name, text] of news) this.written.set(name, text);
    // Every piece is a row written, and those there are free are counted. All of them at once, so that no two are from different moments.
    void this.state.storage.put(Object.fromEntries(news));
  }

  /** Nobody has been here for half a year. */
  async alarm(): Promise<void> {
    if (this.links.size > 0) return;
    await this.state.storage.deleteAll();
    this.host = this.opened();
    this.savedCount = 0;
    this.written.clear();
    this.writtenAway = -1;
  }
}
