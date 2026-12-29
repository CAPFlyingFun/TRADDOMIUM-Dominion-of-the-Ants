/**
 * DISCORD, AS DOMINION BOT SEES IT (Joshua, 2026-12-29): is the bot in the server, and can it do what the world chat will need? The server asks Discord with the bot's token, which is one of its secrets and never leaves it.
 *
 * `GET /discord` answers with yes and no. Whoever knows the address can read that, so there are no names in it, no ids, and nothing of what anybody has written.
 *
 * Pure: the asking is handed in.
 */
const API = 'https://discord.com/api/v10';
/** Discord wants to know who is asking. */
const WHO = 'DiscordBot (https://github.com/CAPFlyingFun/TRADDOMIUM-Dominion-of-the-Ants, 1)';
/** Where a webhook can live. Whatever else stands in that secret, nothing is sent there. */
const WEBHOOK = /^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/\d+\/[\w-]+$/;

/** What a role in a server can allow, and which bit says so. */
const ALLOWS: readonly (readonly [string, number])[] = [
  ['administrator', 3], ['see channels', 10], ['read earlier messages', 16], ['send messages', 11], ['add reactions', 6], ['show links as cards', 14], ['attach files', 15],
  ['mention everyone', 17], ['use slash commands', 31], ['delete messages', 13], ['manage channels', 4], ['manage webhooks', 29], ['manage roles', 28], ['time out members', 40], ['kick', 1], ['ban', 2],
];
/** In what Discord says about the bot itself: it may be given what people write. The second is for bots in few servers. */
const CONTENT = [18, 19];

export interface DiscordSecrets {
  readonly DISCORD_BOT_TOKEN?: string;
  readonly DISCORD_WORLD_WEBHOOK?: string;
  readonly DISCORD_ANNOUNCEMENTS_WEBHOOK?: string;
}

export interface ChannelCheck {
  /** There is a webhook for it, and Discord knows it. */
  readonly webhook: boolean;
  /** The bot is in the server that the channel belongs to. */
  readonly inServer: boolean;
  readonly sees: boolean;
  readonly reads: boolean;
}

export interface DiscordCheck {
  /** Discord knows the token. */
  readonly bot: boolean;
  readonly servers: number;
  /** Whether it is given what people write, and not only that they have written. Null: Discord didn't say. */
  readonly words: boolean | null;
  readonly world: ChannelCheck;
  readonly announcements: ChannelCheck;
  /** What it may do in the server of the world chat. */
  readonly may: readonly string[];
  /** What Discord turned down, and with which number. */
  readonly trouble: readonly string[];
}

type Ask = (url: string, init: RequestInit) => Promise<Response>;
interface Message { readonly content?: string; readonly webhook_id?: string; readonly author?: { readonly bot?: boolean }; readonly type?: number; readonly attachments?: readonly unknown[]; readonly embeds?: readonly unknown[]; readonly sticker_items?: readonly unknown[] }

const has = (bits: string | number | undefined, bit: number): boolean => {
  try {
    return ((BigInt(bits ?? 0) >> BigInt(bit)) & 1n) === 1n;
  } catch {
    return false;
  }
};

export async function checkDiscord(secrets: DiscordSecrets, ask: Ask): Promise<DiscordCheck> {
  const trouble: string[] = [];
  /** `what`: how it is called in `trouble`, for the address itself would give away too much. */
  async function get<T>(what: string, url: string, asBot = true): Promise<T | null> {
    try {
      const res = await ask(url, { headers: { 'User-Agent': WHO, ...(asBot ? { Authorization: `Bot ${secrets.DISCORD_BOT_TOKEN}` } : {}) } });
      if (res.ok) return (await res.json()) as T;
      const code = await res.json().then((b) => (b as { code?: number } | null)?.code, () => undefined);
      trouble.push(`${what}: ${res.status}${code === undefined ? '' : ` (${code})`}`);
    } catch {
      trouble.push(`${what}: no answer`);
    }
    return null;
  }

  const [me, app, guilds] = [await get<{ id: string }>('the bot', `${API}/users/@me`), await get<{ flags?: number }>('its settings', `${API}/applications/@me`), await get<{ id: string; permissions?: string }[]>('its servers', `${API}/users/@me/guilds`)];
  let written: boolean | null = null, may: string[] = [];

  async function channel(what: string, webhook: string | undefined): Promise<ChannelCheck> {
    if (webhook === undefined || !WEBHOOK.test(webhook.trim())) {
      trouble.push(`${what}: ${webhook === undefined ? 'no webhook' : 'its secret is no address of a webhook'}`);
      return { webhook: false, inServer: false, sees: false, reads: false };
    }
    // Who knows a webhook's address may ask what it belongs to.
    const hook = await get<{ channel_id?: string; guild_id?: string }>(`${what}, its webhook`, webhook.trim(), false), server = guilds?.find((g) => g.id === hook?.guild_id);
    if (hook === null || server === undefined) return { webhook: hook !== null, inServer: false, sees: false, reads: false };
    if (what === 'world chat') may = ALLOWS.filter(([, bit]) => has(server.permissions, bit)).map(([name]) => name);
    const sees = (await get(what, `${API}/channels/${hook.channel_id}`)) !== null, messages = sees ? await get<Message[]>(`${what}, what was written`, `${API}/channels/${hook.channel_id}/messages?limit=20`) : null;
    // Of what people have written themselves. A picture has no words, and says nothing about it.
    const people = (messages ?? []).filter((m) => m.webhook_id === undefined && m.author?.bot !== true && (m.type === 0 || m.type === 19) && [m.attachments, m.embeds, m.sticker_items].every((l) => (l?.length ?? 0) === 0));
    if (people.length > 0) written = written === true || people.some((m) => (m.content ?? '') !== '');
    return { webhook: true, inServer: true, sees, reads: messages !== null };
  }

  const world = await channel('world chat', secrets.DISCORD_WORLD_WEBHOOK), announcements = await channel('announcements', secrets.DISCORD_ANNOUNCEMENTS_WEBHOOK);
  return { bot: me !== null, servers: guilds?.length ?? 0, words: written ?? (app === null ? null : CONTENT.some((bit) => has(app.flags, bit))), world, announcements, may, trouble };
}

/** Once in so many milliseconds is enough, however often somebody wants to know. */
export const KEPT = 60_000;
let kept: { readonly at: number; readonly check: DiscordCheck } | null = null;

export async function discordNow(secrets: DiscordSecrets, now: number, ask: Ask): Promise<DiscordCheck> {
  // The answer is kept and not the asking: Cloudflare doesn't let one visitor wait for what another has begun.
  if (kept === null || now - kept.at > KEPT) kept = { at: now, check: await checkDiscord(secrets, ask) };
  return kept.check;
}
