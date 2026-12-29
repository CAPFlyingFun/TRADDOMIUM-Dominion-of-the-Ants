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
  /** Left out when the room itself says it: who has come, who has gone. */
  readonly name?: string;
  readonly text: string;
}
export interface Heard {
  readonly name: string;
  readonly text: string;
  /** Milliseconds since 1970. */
  readonly at: number;
}

interface Person { readonly id: string; readonly username?: string; readonly global_name?: string | null; readonly bot?: boolean }
interface Message { readonly id: string; readonly type?: number; readonly content?: string; readonly timestamp?: string; readonly webhook_id?: string; readonly author?: Person; readonly mentions?: readonly Person[]; readonly attachments?: readonly unknown[]; readonly sticker_items?: readonly unknown[] }

const called = (p: Person | undefined): string => p?.global_name ?? p?.username ?? 'Somebody';

/** Under which name the room itself speaks there. */
const ROOM = 'Dominion';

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
  /** What it is doing right now, if anything. */
  private doing: Promise<void> | null = null;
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
  step(now: number): Promise<void> {
    if (this.doing !== null || this.webhook === null) return Promise.resolve();
    const tells = this.waiting.length > 0 && now >= this.nextTell, looks = this.secrets.DISCORD_BOT_TOKEN !== undefined && now >= this.nextLook;
    if (!tells && !looks) return Promise.resolve();
    return this.doing = this.does(tells, now).finally(() => { this.doing = null; });
  }

  private async does(tells: boolean, now: number): Promise<void> {
    try {
      if (tells) await this.send(now);
      else await this.look(now);
      this.trouble = 0;
    } catch (e) {
      // Discord is away, or has had enough of us. What was said in the room stays in the room.
      const rest = e instanceof Slower ? e.ms : Math.min(LONGEST_REST, FIRST_REST * 2 ** this.trouble);
      this.trouble += 1;
      this.nextLook = this.nextTell = now + rest;
    }
  }

  /** Nobody is there any more. What still waits goes out, and what is written there from now on is not for this room. */
  async rest(now: number): Promise<void> {
    await this.doing;
    this.last = null;
    this.nextLook = now + LOOK_MS;
    for (let left = this.waiting.length; left > 0 && now >= this.nextTell; left -= 1) await this.step(now);
  }

  private async send(now: number): Promise<void> {
    const { name } = this.waiting[0], next = this.waiting.findIndex((s) => s.name !== undefined);
    // What the room says is small print, and all of it that waits goes out together.
    const lines = name === undefined ? this.waiting.slice(0, next < 0 ? undefined : next) : [this.waiting[0]], content = lines.map(({ text }) => (name === undefined ? `-# ${text}` : text)).join('\n');
    await this.get(`${this.webhook}?wait=false`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content, username: name === undefined ? ROOM : nameThere(name), allowed_mentions: { parse: [] }, flags: 4 }) });
    // Meanwhile more may have come, and the oldest may have been left out: only what went out is done with.
    for (const line of lines) {
      const i = this.waiting.indexOf(line);
      if (i >= 0) this.waiting.splice(i, 1);
    }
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
