/** What Dominion Bot can do in Discord, told by a made-up Discord: the answer is read by whoever asks for it, so what it must not hold matters as much as what it says. */
import { describe, expect, it } from 'vitest';
import { KEPT, checkDiscord, discordNow } from '../../worker/src/discord';

const TOKEN = 'the-bots-token', WORLD = 'https://discord.com/api/webhooks/111/world-secret', NEWS = 'https://discord.com/api/webhooks/222/news-secret';
const secrets = { DISCORD_BOT_TOKEN: TOKEN, DISCORD_WORLD_WEBHOOK: WORLD, DISCORD_ANNOUNCEMENTS_WEBHOOK: NEWS };
/** See channels, read earlier messages, send messages. */
const PERMISSIONS = String((1n << 10n) | (1n << 16n) | (1n << 11n));

type Answer = readonly [status: number, body: unknown];
const WELL: Readonly<Record<string, Answer>> = {
  '/users/@me': [200, { id: '900', username: 'Dominion Bot', bot: true }],
  '/applications/@me': [200, { id: '900', flags: 1 << 19 }],
  '/users/@me/guilds': [200, [{ id: '777', name: 'Joshua’s server', permissions: PERMISSIONS }]],
  '/webhooks/111/world-secret': [200, { id: '111', guild_id: '777', channel_id: '555', token: 'world-secret' }],
  '/webhooks/222/news-secret': [200, { id: '222', guild_id: '777', channel_id: '556', token: 'news-secret' }],
  '/channels/555': [200, { id: '555', name: 'world-chat' }],
  '/channels/556': [200, { id: '556', name: 'announcements' }],
  '/channels/555/messages?limit=20': [200, [{ type: 0, content: 'hello ants', author: { username: 'Joshua' } }, { type: 0, content: '', webhook_id: '111', author: { bot: true } }]],
  '/channels/556/messages?limit=20': [200, []],
};

/** A Discord that answers so, except where it is told to answer otherwise. */
function discord(otherwise: Readonly<Record<string, Answer>> = {}) {
  const asked: { url: string; authorization: string | undefined }[] = [];
  return {
    asked,
    ask: async (url: string, init: RequestInit): Promise<Response> => {
      asked.push({ url, authorization: (init.headers as Record<string, string>).Authorization });
      const [status, body] = { ...WELL, ...otherwise }[url.replace(/^https:\/\/discord\.com\/api(\/v10)?/, '')] ?? [404, { code: 0 }];
      return new Response(JSON.stringify(body), { status });
    },
  };
}

describe('Dominion Bot', () => {
  it('is ready when he is in the server, sees the world chat and is given what people write', async () => {
    const { ask } = discord(), check = await checkDiscord(secrets, ask), all = { webhook: true, inServer: true, sees: true, reads: true };
    expect(check).toEqual({ bot: true, servers: 1, words: true, intent: true, world: { ...all, people: 1, worded: 1 }, announcements: { ...all, people: 0, worded: 0 }, may: ['see channels', 'read earlier messages', 'send messages'], invite: null, trouble: [] });
  });

  it('says nothing that not everybody may know: no secret, no id, no name, not a word of what was written', async () => {
    const said = JSON.stringify(await checkDiscord(secrets, discord().ask));
    for (const hidden of [TOKEN, 'world-secret', 'news-secret', '111', '222', '555', '777', '900', 'Joshua', 'world-chat', 'hello']) expect(said).not.toContain(hidden);
  });

  it('shows his token to Discord’s own door only, and to no webhook', async () => {
    const { ask, asked } = discord();
    await checkDiscord(secrets, ask);
    for (const { url, authorization } of asked) {
      expect(url.startsWith('https://discord.com/api/')).toBe(true);
      expect(authorization).toBe(url.includes('/webhooks/') ? undefined : `Bot ${TOKEN}`);
    }
    // Nine things to ask are far from the fifty that the free plan allows.
    expect(asked).toHaveLength(9);
  });

  it('is told apart from one whose token is wrong', async () => {
    const no: Answer = [401, { code: 0, message: '401: Unauthorized' }], check = await checkDiscord(secrets, discord({ '/users/@me': no, '/applications/@me': no, '/users/@me/guilds': no }).ask);
    expect(check).toMatchObject({ bot: false, servers: 0, words: null, world: { webhook: true, inServer: false }, may: [], invite: null });
    expect(check.trouble).toContain('the bot: 401 (0)');
  });

  it('is told apart from one who was never invited, and then nobody knocks at the channel', async () => {
    const { ask, asked } = discord({ '/users/@me/guilds': [200, [{ id: '1', permissions: PERMISSIONS }]] }), check = await checkDiscord(secrets, ask);
    expect(check).toMatchObject({ bot: true, servers: 1, world: { webhook: true, inServer: false, sees: false, reads: false } });
    // And there is the link that lets him in: to see channels and to read what was written, and nothing more.
    expect(check.invite).toBe('https://discord.com/oauth2/authorize?client_id=900&scope=bot+applications.commands&permissions=66560&integration_type=0');
    expect(asked.some(({ url }) => url.includes('/channels/'))).toBe(false);
  });

  it('knows a channel that is closed to him, and says with which number Discord turned him down', async () => {
    const check = await checkDiscord(secrets, discord({ '/channels/555': [403, { code: 50001, message: 'Missing Access' }] }).ask);
    expect(check.world).toEqual({ webhook: true, inServer: true, sees: false, reads: false, people: 0, worded: 0 });
    expect(check.announcements.reads).toBe(true);
    expect(check.trouble).toEqual(['world chat: 403 (50001)']);
  });

  it('notices when he only hears that people write, and not what', async () => {
    const quiet: Answer = [200, [{ content: '', author: {} }]];
    expect((await checkDiscord(secrets, discord({ '/channels/555/messages?limit=20': quiet, '/applications/@me': [200, { flags: 0 }] }).ask)).words).toBe(false);
    // Without anybody's words, for a picture has none, it goes by what Discord says about the bot.
    expect((await checkDiscord(secrets, discord({ '/channels/555/messages?limit=20': quiet }).ask)).words).toBe(true);
    expect((await checkDiscord(secrets, discord({ '/channels/555/messages?limit=20': [200, []], '/applications/@me': [200, { flags: 0 }] }).ask)).words).toBe(false);
    // What is said to the bot itself it hears in any case.
    const called: Answer = [200, [{ content: '<@900> hello', author: {}, mentions: [{ id: '900' }] }]];
    expect((await checkDiscord(secrets, discord({ '/channels/555/messages?limit=20': called, '/applications/@me': [200, { flags: 0 }] }).ask)).words).toBe(false);
    expect((await checkDiscord(secrets, discord({ '/channels/555/messages?limit=20': [200, []], '/applications/@me': [500, null] }).ask)).words).toBe(null);
  });

  it('never goes to an address that isn’t a webhook, whatever stands in the secret', async () => {
    const { ask, asked } = discord(), check = await checkDiscord({ ...secrets, DISCORD_WORLD_WEBHOOK: 'https://example.com/api/webhooks/1/a', DISCORD_ANNOUNCEMENTS_WEBHOOK: undefined }, ask);
    expect(check.world.webhook).toBe(false);
    expect(check.trouble).toEqual(['world chat: its secret is no address of a webhook', 'announcements: no webhook']);
    expect(asked.some(({ url }) => url.includes('example.com'))).toBe(false);
  });

  it('gets by without an answer', async () => {
    const check = await checkDiscord(secrets, async () => { throw new Error('gone'); });
    expect(check).toMatchObject({ bot: false, servers: 0, words: null });
    expect(check.trouble).toContain('the bot: no answer');
  });

  it('asks once a minute at the most, however often somebody wants to know', async () => {
    const { ask, asked } = discord();
    await discordNow(secrets, 1_000_000, ask);
    await discordNow(secrets, 1_000_000 + KEPT, ask);
    expect(asked).toHaveLength(9);
    await discordNow(secrets, 1_000_001 + KEPT, ask);
    expect(asked).toHaveLength(18);
  });
});
