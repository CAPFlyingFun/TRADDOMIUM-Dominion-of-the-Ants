/**
 * THE TEST SERVER ON CLOUDFLARE, seen from GitHub (Joshua, 2026-12-29): `dominion-relay-dev`, and this script knows no other. He has put a Cloudflare token among the repository's secrets; GitHub hands it to this script and to nobody else.
 *
 *   gh workflow run "Build & Deploy" --ref claude-work -f relay=look
 *   gh workflow run "Build & Deploy" --ref claude-work -f relay=deploy
 *
 * `look` changes nothing: does the token work, is the server there, which pages may connect to it, what are its secrets called, and what does Dominion Bot say. `deploy` puts up the server of this commit first (`[env.dev]` in worker/wrangler.toml).
 *
 * Everybody can read what is printed here, for the repository is public. So no ids, nobody's address, and no value of anything but the list of pages.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const SERVER = 'dominion-relay-dev', ADDRESS = `https://${SERVER}.joshua-622.workers.dev`, DEV_PAGE = 'https://claude-work.traddomium-dominion-of-the-ants.pages.dev';
const token = process.env.CLOUDFLARE_API_TOKEN ?? '', given = process.env.CLOUDFLARE_ACCOUNT_ID ?? '';

const said = [];
const say = (mark, words) => {
  said.push(`${mark} ${words}`);
  console.log(`${mark} ${words}`);
};
const good = (words) => say('ok ', words), bad = (words) => say('BAD', words), also = (words) => say('   ', words);

/** Ids, addresses and webhooks don't belong where everybody can read them, not even in the words of an error. */
const clean = (words) => String(words).replace(/[0-9a-f]{32}/gi, '(id)').replace(/[^\s"'(]+@[^\s"')]+/g, '(address)').replace(/https:\/\/\S*discord\S*/gi, '(webhook)');
/** GitHub puts *** wherever this would be printed from now on. */
const hide = (value) => { if (value) console.log(`::add-mask::${value}`); };

async function ask(path) {
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, { headers: { Authorization: `Bearer ${token}` } }), text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    // The code of a Worker is no JSON.
  }
  const errors = (body?.errors ?? []).map((e) => `${e.code} ${e.message}`).join(', ');
  return { ok: res.ok && body?.success !== false, result: body?.result ?? null, text, why: clean(errors || `status ${res.status}`) };
}

/** The accounts that this token opens. */
async function accounts() {
  if (given !== '') return [given];
  const all = await ask('/accounts?per_page=50'), list = Array.isArray(all.result) ? all.result : [];
  for (const { id, name } of list) {
    hide(id);
    hide(name);
  }
  if (list.length === 0) bad(`the token doesn’t say which account it is for (${all.why}), so CLOUDFLARE_ACCOUNT_ID has to be saved as well`);
  return list.map((a) => a.id);
}

/** Puts up what is in this commit. */
async function deploy(account) {
  const { status, stdout, stderr } = spawnSync('npx', ['wrangler', 'deploy', '--config', 'worker/wrangler.toml', '--env', 'dev', '--keep-vars'], { encoding: 'utf8', env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: account, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', NO_COLOR: '1' } });
  console.log(clean(`${stdout}${stderr}`));
  if (status !== 0) return bad(`it couldn’t be put up: ${clean(/ERROR\W*(.*)/.exec(`${stdout}${stderr}`)?.[1] ?? `wrangler ended with ${status}`)}`);
  const protocol = Number(/export const PROTOCOL = (\d+)/.exec(readFileSync('src/game/net/protocol.ts', 'utf8'))?.[1]);
  for (let i = 0; i < 30; i += 1) {
    const health = await fetch(`${ADDRESS}/health`).then((r) => r.json(), () => null), there = await fetch(`${ADDRESS}/discord`).then((r) => r.status !== 404, () => false);
    if (health?.protocol === protocol && there) return good(`the server of this commit is up, and it speaks protocol ${protocol}`);
    await new Promise((r) => setTimeout(r, 2000));
  }
  return bad('it was put up, but it doesn’t answer the way it should');
}

/** What Dominion Bot can do, by the server's own word. */
async function discord() {
  const res = await fetch(`${ADDRESS}/discord`).catch(() => null);
  if (res === null || res.status === 404) return also('it can’t say anything about Discord yet');
  const { discord: d } = await res.json();
  (d.bot ? good : bad)(d.bot ? `Discord knows Dominion Bot, and he is in ${d.servers} server${d.servers === 1 ? '' : 's'}` : 'Discord doesn’t know the bot’s token');
  for (const [name, c] of [['world chat', d.world], ['announcements', d.announcements]]) {
    const all = [[c.webhook, 'the webhook works'], [c.inServer, 'the bot is in its server'], [c.sees, 'he sees the channel'], [c.reads, 'he can read it']];
    // He has no business in the announcements: the game only writes there.
    const needed = name === 'announcements' ? all.slice(0, 1) : all;
    (needed.every(([yes]) => yes) ? good : bad)(`${name}: ${all.map(([yes, words]) => `${words}: ${yes ? 'yes' : 'no'}`).join(', ')}; of the last 20 messages ${c.people} are by people, ${c.worded} of them with their words`);
  }
  (d.words === false ? bad : good)(`he is given what people write: ${d.words === null ? 'Discord didn’t say' : d.words ? 'yes' : 'no'}. Message Content Intent: ${d.intent === null ? 'unknown' : d.intent ? 'on' : 'off'}`);
  also(`what he may do in the server: ${d.may.join(', ') || 'nothing'}`);
  if (d.invite) also(`the link that lets him in: ${d.invite}`);
  if (d.trouble.length > 0) also(`what Discord turned down: ${d.trouble.join(', ')}`);
}

async function look(first) {
  if (token === '') return bad('there is no secret called CLOUDFLARE_API_TOKEN');
  good('the secret CLOUDFLARE_API_TOKEN is there');
  const verified = await ask('/user/tokens/verify');
  if (verified.ok) (verified.result?.status === 'active' ? good : bad)(`Cloudflare knows the token, and it is ${verified.result?.status}`);
  // One that belongs to the account and not to a person can't be asked about this way. What comes next shows whether it works.
  else also(`Cloudflare didn’t say whether the token is good: ${verified.why}`);

  for (const id of await accounts()) {
    const all = await ask(`/accounts/${id}/workers/scripts`), here = Array.isArray(all.result) ? all.result.find((s) => s.id === SERVER) : undefined;
    if (!all.ok) {
      bad(`the token may not look at the Workers: ${all.why}`);
      continue;
    }
    if (here === undefined) {
      bad(`${SERVER} isn’t in this account`);
      continue;
    }
    hide(id);
    if (first !== undefined) await first(id);
    good(`${SERVER} is there, last changed ${here.modified_on}, by ${here.last_deployed_from ?? 'nobody knows what'}, its rooms at step ${here.migration_tag ?? 'none'}`);

    const settings = await ask(`/accounts/${id}/workers/scripts/${SERVER}/settings`);
    if (!settings.ok) bad(`its settings can’t be read: ${settings.why}`);
    const things = settings.result?.bindings ?? [], pages = things.find((b) => b.name === 'ALLOWED_ORIGINS')?.text;
    if (settings.ok) (pages?.includes(DEV_PAGE) ? good : bad)(pages === undefined ? 'it has no list of pages that may connect' : `pages that may connect: ${clean(pages)}`);
    also(`its secrets: ${things.filter((b) => b.type === 'secret_text').map((b) => b.name).join(', ') || 'none'}`);
    also(`and what else it has: ${things.filter((b) => b.type !== 'secret_text' && b.name !== 'ALLOWED_ORIGINS').map((b) => `${b.name} (${b.type})`).join(', ') || 'nothing'}`);
    for (const b of things) if (b.type === 'plain_text' && /discord(app)?\.com\/api\/webhooks/i.test(b.text ?? '')) bad(`${b.name} is a webhook in plain text: it should be a secret`);

    // What is deployed there may be more than what is in this repository, and would be gone after an update from here.
    const code = await ask(`/accounts/${id}/workers/scripts/${SERVER}/content/v2`);
    also(`its code: ${Math.round(code.text.length / 1024)} KB, protocol ${/PROTOCOL\s*=\s*(\d+)/.exec(code.text)?.[1] ?? '?'}, and it ${/discord/i.test(code.text) ? 'does something with Discord' : 'knows nothing of Discord yet'}`);
    await discord();
  }
}

const what = process.argv[2] ?? 'look';
if (what !== 'look' && what !== 'deploy') throw new Error('this can look, or deploy');
await look(what === 'deploy' ? deploy : undefined);
// A note at the top of the run, which can be read without opening the log.
console.log(`::notice title=${SERVER}::${said.join('\n').replace(/%/g, '%25').replace(/\r?\n/g, '%0A')}`);
