/**
 * ONE ROOM ON THE SERVER: a socket for each phone, a clock, and the same `Host`
 * that runs inside the phone when somebody plays alone. No rule of the game is
 * written here.
 *
 * WHAT IT COSTS. While somebody is in, the room is awake and stepping. When the
 * last one leaves it writes down what matters, stops its timer and lets go;
 * Cloudflare then puts it out of memory and it costs nothing.
 *
 * NOT USED: Cloudflare can also put a room to sleep while phones stay connected
 * ("hibernation"). That only helps when nobody sends anything for ten seconds,
 * and it would mean rebuilding the whole host each time it wakes. Phones here
 * talk all the time, so it would never happen while it could matter.
 */
import { Host, type Connection } from '../../src/game/net/Host';
import { STEP_MS, readFrame } from '../../src/game/net/protocol';

/** While people are in, the room is written down this often in case the server restarts. */
const SAVE_MS = 60_000;
/** A room nobody has opened for this long is forgotten, settings and all. */
const FORGET_MS = 7 * 24 * 3_600_000;
const SAVED = 'room';

export class Room implements DurableObject {
  private host: Host;
  private readonly links = new Set<Connection>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private savedAt = 0;
  private savedCount = 0;

  constructor(private readonly state: DurableObjectState, _env: unknown) {
    this.host = new Host(Date.now());
    // Nobody gets in until we've read what this room was.
    void state.blockConcurrencyWhile(async () => {
      const saved = await state.storage.get(SAVED);
      if (saved !== undefined) this.host = new Host(Date.now(), { saved });
    });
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
      if (this.links.size === 0) this.rest();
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
    if (this.timer !== null) return;
    void this.state.storage.deleteAlarm();
    this.savedAt = Date.now();
    this.timer = setInterval(() => {
      const now = Date.now();
      this.host.step(now);
      if (now - this.savedAt > SAVE_MS) this.save();
    }, STEP_MS);
  }

  /** Everybody has gone. */
  private rest(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.save();
    void this.state.storage.setAlarm(Date.now() + FORGET_MS);
  }

  private save(): void {
    this.savedAt = Date.now();
    this.savedCount = this.host.mustSave;
    const room = this.host.save(this.savedAt);
    if (room !== null) void this.state.storage.put(SAVED, room);
  }

  /** Nobody has been here for a week. */
  async alarm(): Promise<void> {
    if (this.links.size > 0) return;
    await this.state.storage.deleteAll();
    this.host = new Host(Date.now());
    this.savedCount = 0;
  }
}
