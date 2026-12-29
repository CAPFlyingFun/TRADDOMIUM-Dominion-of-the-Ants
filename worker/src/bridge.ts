/**
 * THE WORLD CHAT IN DISCORD: what is said in a room goes out through the webhook under the player's name, and what people write in that channel is fetched with the bot's token every few seconds, as long as somebody is in the room. Nobody has to keep a line to Discord open for that, so it costs next to nothing, and nothing at all when nobody plays.
 *
 * Nobody in Discord can be called out of the game, neither @everyone nor a role nor a person, and links make no pictures there.
 *
 * Pure: the asking and the clock are handed in.
 */
import { API, WHO, isWebhook, type Ask, type DiscordSecrets } from './discord';

/** How often it looks for something new, ms, and after which time it gives up on one that doesn't answer. */
export const LOOK_MS = 3000, PATIENCE_MS = 8000;
/** After trouble it waits this long, and twice as long each time, up to the second. */
const FIRST_REST = 5000, LONGEST_REST = 5 * 60_000;
/** More than this many lines that wait to go out are too many: the oldest are left out. */
export const WAITING = 20;
/** What a name in Discord may not hold, and how long it may be. */
const NOT_IN_NAMES = /discord|clyde/gi, NAME_LONG = 80;

export interface Said {
  readonly name: string;
  readonly text: string;
}
export interface Heard extends Said {
  /** Milliseconds since 1970. */
  readonly at: number;
}

interface Person { readonly id: string; readonly username?: string; readonly global_name?: string | null; readonly bot?: boolean }
interface Message { readonly id: string; readonly type?: number; readonly content?: string; readonly timestamp?: string; readonly webhook_id?: string; readonly author?: Person; readonly mentions?: readonly Person[]; readonly attachments?: readonly unknown[]; readonly sticker_items?: readonly unknown[] }

const called = (p: Person | undefined): string => p?.global_name ?? p?.username ?? 'Somebody';

/** A player's name as Discord takes it. */
export function nameThere(name: string): string {
  const plain = name.replace(NOT_IN_NAMES, (word) => `${word[0]}\u200b${word.slice(1)}`).trim().slice(0, NAME_LONG);
  return plain === '' || /^(?:everyone|here)$/i.test(plain) ? 'An ant' : plain;
}

/** What somebody wrote there, as it can be read in the game: people by their names, and no signs that only Discord knows. */
export function readable({ content = '', mentions = [], attachments = [], sticker_items: stickers = [] }: Message): string {
  const words = content
    .replace(/<@!?(\d+)>/g, (_, id: string) => `@${called(mentions.find((p) => p.id === id))}`)
    .replace(/<@&\d+>/g, '@role')
    .replace(/<#\d+>/g, '#channel')
    .replace(/<a?(:\w+:)\d+>/g, '$1')
    .replace(/<t:(\d+)(?::\w)?>/g, (_, s: string) => new Date(Number(s) * 1000).toISOString().slice(0, 16).replace('T', ' '))
    .replace(/\s+/g, ' ')
    .trim();
  const more = attachments.length > 0 ? '(a picture or file)' : stickers.length > 0 ? '(a sticker)' : '';
  return [words, more].filter((s) => s !== '').join(' ');
}

const later = (a: string, b: string): boolean => a.length > b.length || (a.length === b.length && a > b);

export class Bridge {
  private readonly webhook: string | null;
  /** Its channel, and the last message that was there when it last looked. Null: it has to find out first. */
  private channel: string | null = null;
  private last: string | null = null;
  private busy = false;
  private nextLook = 0;
  private nextTell = 0;
  private trouble = 0;
  private readonly waiting: Said[] = [];

  constructor(private readonly secrets: DiscordSecrets, private readonly ask: Ask, private readonly hear: (line: Heard) => void) {
    this.webhook = isWebhook(secrets.DISCORD_WORLD_WEBHOOK) ? (secrets.DISCORD_WORLD_WEBHOOK as string).trim() : null;
  }

  /** Something was said in the room. */
  tell(line: Said): void {
    if (this.webhook === null) return;
    this.waiting.push(line);
    this.waiting.splice(0, this.waiting.length - WAITING);
  }

  /** Now and then, as long as somebody is there. Does one thing at a time. */
  async step(now: number): Promise<void> {
    if (this.busy || this.webhook === null) return;
    const tells = this.waiting.length > 0 && now >= this.nextTell, looks = this.secrets.DISCORD_BOT_TOKEN !== undefined && now >= this.nextLook;
    if (!tells && !looks) return;
    this.busy = true;
    try {
      if (tells) await this.send(now);
      else await this.look(now);
      this.trouble = 0;
    } catch (e) {
      // Discord is away, or has had enough of us. What was said in the room stays in the room.
      const rest = e instanceof Slower ? e.ms : Math.min(LONGEST_REST, FIRST_REST * 2 ** this.trouble);
      this.trouble += 1;
      this.nextLook = this.nextTell = now + rest;
    } finally {
      this.busy = false;
    }
  }

  /** Nobody is there any more. What is written from now on is not for this room. */
  rest(): void {
    this.last = null;
    this.waiting.length = 0;
    this.nextLook = 0;
  }

  private async send(now: number): Promise<void> {
    const { name, text } = this.waiting[0];
    await this.get(`${this.webhook}?wait=false`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: text, username: nameThere(name), allowed_mentions: { parse: [] }, flags: 4 }) });
    this.waiting.shift();
    this.nextTell = now;
  }

  private async look(now: number): Promise<void> {
    this.nextLook = now + LOOK_MS;
    this.channel ??= ((await this.get(this.webhook as string, {})) as { channel_id: string }).channel_id;
    const url = `${API}/channels/${this.channel}/messages`, bot = { headers: { Authorization: `Bot ${this.secrets.DISCORD_BOT_TOKEN}` } };
    if (this.last === null) {
      // What was written before anybody came in is no news.
      this.last = ((await this.get(`${url}?limit=1`, bot)) as Message[])[0]?.id ?? '0';
      return;
    }
    const news = ((await this.get(`${url}?limit=50&after=${this.last}`, bot)) as Message[]).sort((a, b) => (later(a.id, b.id) ? 1 : -1));
    for (const m of news) {
      this.last = m.id;
      // What the game itself has put there comes back too, and so does what other bots say.
      if (m.webhook_id !== undefined || m.author?.bot === true || (m.type !== undefined && m.type !== 0 && m.type !== 19)) continue;
      const text = readable(m);
      if (text !== '') this.hear({ name: called(m.author), text, at: Date.parse(m.timestamp ?? '') || now });
    }
  }

  private async get(url: string, init: RequestInit): Promise<unknown> {
    const res = await this.ask(url, { ...init, headers: { 'User-Agent': WHO, ...(init.headers as Record<string, string> | undefined) }, signal: AbortSignal.timeout(PATIENCE_MS) });
    if (res.status === 429) throw new Slower(1000 * (Number(res.headers.get('Retry-After')) || 5));
    if (!res.ok) throw new Error(String(res.status));
    return res.status === 204 ? null : res.json();
  }
}

/** Discord says how long to wait. */
class Slower extends Error {
  constructor(readonly ms: number) {
    super('slower');
  }
}
