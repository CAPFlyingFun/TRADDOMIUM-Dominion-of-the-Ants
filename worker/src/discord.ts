/**
 * DISCORD, AS DOMINION BOT SEES IT (Joshua, 2026-12-29): is the bot in the server, and can it do what the world chat will need? The server asks Discord with the bot's token, which is one of its secrets and never leaves it.
 *
 * `GET /discord` answers with yes and no. Whoever knows the address can read that, so there are no names in it, no ids, and nothing of what anybody has written.
 *
 * Pure: the asking is handed in.
 */
export const API = 'https://discord.com/api/v10';
/** Discord wants to know who is asking. */
export const WHO = 'DiscordBot (https://github.com/CAPFlyingFun/TRADDOMIUM-Dominion-of-the-Ants, 1)';
/** Where a webhook can live. Whatever else stands in that secret, nothing is sent there. */
const WEBHOOK = /^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/\d+\/[\w-]+$/;

export const isWebhook = (secret: string | undefined): boolean => secret !== undefined && WEBHOOK.test(secret.trim());

/** What a role in a server can allow, and which bit says so. */
const ALLOWS: readonly (readonly [string, number])[] = [
  ['administrator', 3], ['see channels', 10], ['read earlier messages', 16], ['send messages', 11], ['add reactions', 6], ['show links as cards', 14], ['attach files', 15],
  ['mention everyone', 17], ['use slash commands', 31], ['delete messages', 13], ['manage channels', 4], ['manage webhooks', 29], ['manage roles', 28], ['time out members', 40], ['kick', 1], ['ban', 2],
];
/** In what Discord says about the bot itself: it may be given what people write. The second is for bots in few servers. */
const CONTENT = [18, 19];
/** Where the owner of a server lets the bot in: to see channels, to read what was written there, and with room for commands such as /players. The bot's number is no secret, it stands in every such link. */
const inviteOf = (id: string): string => `https://discord.com/oauth2/authorize?client_id=${id}&scope=bot+applications.commands&permissions=${(1 << 10) | (1 << 16)}&integration_type=0`;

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
  /** Of the last twenty messages: how many are by people, and how many of those it was given with their words. */
  readonly people: number;
  readonly worded: number;
}

export interface DiscordCheck {
  /** Discord knows the token. */
  readonly bot: boolean;
  readonly servers: number;
  /** Whether it is given what people write, and not only that they have written. Null: Discord didn't say. */
  readonly words: boolean | null;
  /** The same, by what the bot's own settings say: Message Content Intent. */
  readonly intent: boolean | null;
  readonly world: ChannelCheck;
  readonly announcements: ChannelCheck;
  /** What it may do in the server of the world chat. */
  readonly may: readonly string[];
  /** The link that lets it into the server, as long as it isn't there. */
  readonly invite: string | null;
  /** What Discord turned down, and with which number. */
  readonly trouble: readonly string[];
}

const NOTHING: ChannelCheck = { webhook: false, inServer: false, sees: false, reads: false, people: 0, worded: 0 };
export type Ask = (url: string, init: RequestInit) => Promise<Response>;
interface Message { readonly content?: string; readonly webhook_id?: string; readonly author?: { readonly bot?: boolean }; readonly mentions?: readonly { readonly id: string }[] }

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
  let heard = false, may: string[] = [];

  async function channel(what: string, webhook: string | undefined): Promise<ChannelCheck> {
    if (webhook === undefined || !isWebhook(webhook)) {
      trouble.push(`${what}: ${webhook === undefined ? 'no webhook' : 'its secret is no address of a webhook'}`);
      return { ...NOTHING, webhook: false };
    }
    // Who knows a webhook's address may ask what it belongs to.
    const hook = await get<{ channel_id?: string; guild_id?: string }>(`${what}, its webhook`, webhook.trim(), false), server = guilds?.find((g) => g.id === hook?.guild_id);
    if (hook === null || server === undefined) return { ...NOTHING, webhook: hook !== null };
    if (what === 'world chat') may = ALLOWS.filter(([, bit]) => has(server.permissions, bit)).map(([name]) => name);
    const sees = (await get(what, `${API}/channels/${hook.channel_id}`)) !== null, messages = sees ? await get<Message[]>(`${what}, what was written`, `${API}/channels/${hook.channel_id}/messages?limit=20`) : null;
    // Words of somebody who is a person settle it, unless they call the bot by its name: those it is given in any case. That there are none settles nothing: a picture, a sticker or a message that was passed on has none either.
    const people = (messages ?? []).filter((m) => m.webhook_id === undefined && m.author?.bot !== true), worded = people.filter((m) => (m.content ?? '') !== '');
    heard ||= worded.some((m) => m.mentions?.some(({ id }) => id === me?.id) !== true);
    return { webhook: true, inServer: true, sees, reads: messages !== null, people: people.length, worded: worded.length };
  }

  const world = await channel('world chat', secrets.DISCORD_WORLD_WEBHOOK), announcements = await channel('announcements', secrets.DISCORD_ANNOUNCEMENTS_WEBHOOK);
  const intent = app === null ? null : CONTENT.some((bit) => has(app.flags, bit)), invite = me === null || world.inServer ? null : inviteOf(me.id);
  return { bot: me !== null, servers: guilds?.length ?? 0, words: heard || intent, intent, world, announcements, may, invite, trouble };
}

/** Once in so many milliseconds is enough, however often somebody wants to know. */
export const KEPT = 60_000;
let kept: { readonly at: number; readonly check: DiscordCheck } | null = null;

export async function discordNow(secrets: DiscordSecrets, now: number, ask: Ask): Promise<DiscordCheck> {
  // The answer is kept and not the asking: Cloudflare doesn't let one visitor wait for what another has begun.
  if (kept === null || now - kept.at > KEPT) kept = { at: now, check: await checkDiscord(secrets, ask) };
  return kept.check;
}
