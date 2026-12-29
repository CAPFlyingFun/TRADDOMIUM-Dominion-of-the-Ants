/** The world chat between a room and Discord, over a made-up Discord: what goes out, what comes in, and that trouble there never becomes trouble here. */
import { describe, expect, it } from 'vitest';
import { Bridge, LOOK_MS, WAITING, nameThere, readable, type Heard } from '../../worker/src/bridge';

const HOOK = 'https://discord.com/api/webhooks/111/world-secret', secrets = { DISCORD_BOT_TOKEN: 'the-bots-token', DISCORD_WORLD_WEBHOOK: HOOK };
const joshua = { id: '7', username: 'capflyingfun', global_name: 'Joshua' };

/** A channel that people and the game write in. */
function rig(own: Partial<typeof secrets> = {}) {
  const written: Record<string, unknown>[] = [], posted: { body: Record<string, unknown>; authorization?: string }[] = [], asked: string[] = [], heard: Heard[] = [];
  let id = 1000, answer: (() => Response) | null = null;
  const discord = {
    write: (m: Record<string, unknown>): void => { written.push({ id: String(id += 1), type: 0, timestamp: '2026-12-29T15:00:00.000Z', author: joshua, ...m }); },
    /** From now on it answers so, whatever it is asked. Null: as always. */
    answers: (a: (() => Response) | null): void => { answer = a; },
  };
  const bridge = new Bridge({ ...secrets, ...own }, async (url, init) => {
    asked.push(url);
    if (answer !== null) return answer();
    const authorization = (init.headers as Record<string, string>).Authorization;
    if (init.method === 'POST') {
      posted.push({ body: JSON.parse(init.body as string) as Record<string, unknown>, authorization });
      discord.write({ content: 'from the game', webhook_id: '111', author: { id: '111', username: 'An ant', bot: true } });
      return new Response(null, { status: 204 });
    }
    if (url === HOOK) return Response.json({ channel_id: '555', guild_id: '777' });
    const { searchParams } = new URL(url), after = searchParams.get('after');
    // Newest first, as Discord does it.
    return Response.json([...written].reverse().filter((m) => after === null || Number(m.id) > Number(after)).slice(0, Number(searchParams.get('limit'))));
  }, (line) => heard.push(line));
  let now = 1_000_000;
  /** Lets `s` seconds go by, a tenth at a time. */
  const pass = async (s: number): Promise<void> => {
    for (let i = 0; i < s * 10; i += 1) await bridge.step(now += 100);
  };
  return { bridge, discord, posted, asked, heard, pass, get now() { return now; } };
}

describe('from Discord into the room', () => {
  it('brings what people write, in order, and not what was there before', async () => {
    const { discord, heard, pass } = rig();
    discord.write({ content: 'yesterday' });
    await pass(4);
    discord.write({ content: 'hello ants' });
    discord.write({ content: 'anybody here?' });
    await pass(4);
    expect(heard).toEqual([{ name: 'Joshua', text: 'hello ants', at: Date.parse('2026-12-29T15:00:00.000Z') }, { name: 'Joshua', text: 'anybody here?', at: Date.parse('2026-12-29T15:00:00.000Z') }]);
    await pass(10);
    expect(heard).toHaveLength(2);
  });

  it('leaves out what the game has put there itself, what bots say, and what Discord says about itself', async () => {
    const { bridge, discord, heard, pass } = rig();
    await pass(4);
    bridge.tell({ name: 'Ruby', text: 'hi' });
    discord.write({ content: 'beep', author: { id: '1', username: 'PotBot', bot: true } });
    discord.write({ type: 7, content: '' });
    await pass(7);
    expect(heard).toEqual([]);
  });

  it('looks every few seconds and not more, starting with where the webhook belongs', async () => {
    const { asked, pass } = rig();
    await pass(30);
    expect(asked[0]).toBe(HOOK);
    expect(asked.length).toBeLessThanOrEqual(2 + 30_000 / LOOK_MS);
    expect(asked.length).toBeGreaterThan(8);
  });

  it('forgets where it was when the room rests: what is written meanwhile is not for whoever comes later', async () => {
    const { bridge, discord, heard, pass } = rig();
    await pass(4);
    await bridge.rest(0);
    discord.write({ content: 'nobody is there' });
    await pass(4);
    expect(heard).toEqual([]);
    discord.write({ content: 'now somebody is' });
    await pass(4);
    expect(heard.map((l) => l.text)).toEqual(['now somebody is']);
  });

  it('can be read by somebody who isn’t in Discord', () => {
    const at = { id: '1' };
    expect(readable({ ...at, content: 'hey <@7> and <@!8>, see <#99> <:ant:123> <a:run:5>', mentions: [joshua, { id: '8', username: 'ben' }] })).toBe('hey @Joshua and @ben, see #channel :ant: :run:');
    expect(readable({ ...at, content: 'two\nlines', attachments: [{}] })).toBe('two lines (a picture or file)');
    expect(readable({ ...at, content: '', sticker_items: [{}] })).toBe('(a sticker)');
    expect(readable({ ...at })).toBe('');
  });
});

describe('from the room into Discord', () => {
  it('goes out under the player’s name, and can call nobody there', async () => {
    const { bridge, posted, pass } = rig();
    bridge.tell({ name: 'Ruby', text: 'hello @everyone' });
    await pass(0.1);
    expect(posted).toEqual([{ body: { content: 'hello @everyone', username: 'Ruby', allowed_mentions: { parse: [] }, flags: 4 }, authorization: undefined }]);
  });

  it('keeps the order, one after the other, and drops the oldest when too many wait', async () => {
    const { bridge, posted, pass } = rig();
    for (let i = 0; i < WAITING + 5; i += 1) bridge.tell({ name: 'Ruby', text: String(i) });
    await pass(6);
    expect(posted.map((p) => p.body.content)).toEqual(Array.from({ length: WAITING }, (_, i) => String(i + 5)));
  });

  it('says somebody’s last words when she goes and nobody is left', async () => {
    const r = rig();
    await r.pass(4);
    for (const text of ['good night', 'ants']) r.bridge.tell({ name: 'Ruby', text });
    await r.bridge.rest(r.now);
    expect(r.posted.map((p) => p.body.content)).toEqual(['good night', 'ants']);
  });

  it('tells who has come and gone in small print, all at once and in its place between the others', async () => {
    const { bridge, posted, pass } = rig();
    bridge.tell({ text: 'Ruby is here' });
    bridge.tell({ text: 'Agent 2 is here' });
    bridge.tell({ name: 'Ruby', text: 'hi' });
    bridge.tell({ text: 'Ruby has gone' });
    await pass(1);
    expect(posted.map(({ body }) => [body.username, body.content])).toEqual([['Dominion', '-# Ruby is here\n-# Agent 2 is here'], ['Ruby', 'hi'], ['Dominion', '-# Ruby has gone']]);
  });

  it('has a name that Discord takes', () => {
    expect(nameThere('Ruby')).toBe('Ruby');
    for (const name of ['Discord fan', 'CLYDE', 'my discord']) expect(nameThere(name).toLowerCase()).not.toMatch(/discord|clyde/);
    for (const name of ['', '   ', 'everyone', 'Here']) expect(nameThere(name)).toBe('An ant');
    expect(nameThere('x'.repeat(200))).toHaveLength(80);
  });
});

describe('when there is trouble', () => {
  it('waits as long as Discord says, and then says what waited', async () => {
    const r = rig();
    r.bridge.tell({ name: 'Ruby', text: 'patience' });
    r.discord.answers(() => new Response('{}', { status: 429, headers: { 'Retry-After': '7' } }));
    await r.pass(1);
    expect(r.asked).toHaveLength(1);
    r.discord.answers(null);
    await r.pass(5);
    expect(r.posted).toHaveLength(0);
    await r.pass(2);
    expect(r.posted).toHaveLength(1);
  });

  it('knocks less and less often at a door that stays shut, and never throws', async () => {
    const r = rig();
    r.discord.answers(() => { throw new Error('gone'); });
    await r.pass(60);
    expect(r.asked.length).toBeLessThanOrEqual(5);
    r.discord.answers(() => new Response('no', { status: 500 }));
    await r.pass(600);
    expect(r.asked.length).toBeLessThanOrEqual(10);
  });

  it('does nothing without a webhook, and only talks without a bot', async () => {
    const none = rig({ DISCORD_WORLD_WEBHOOK: undefined });
    none.bridge.tell({ name: 'Ruby', text: 'hi' });
    await none.pass(10);
    expect(none.asked).toEqual([]);
    const mute = rig({ DISCORD_BOT_TOKEN: undefined });
    mute.bridge.tell({ name: 'Ruby', text: 'hi' });
    await mute.pass(10);
    expect(mute.posted).toHaveLength(1);
    expect(mute.asked).toHaveLength(1);
  });
});
