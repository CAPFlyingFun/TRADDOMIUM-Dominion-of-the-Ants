/**
 * THE TEST SERVER ON CLOUDFLARE, seen from GitHub (Joshua, 2026-12-29): `dominion-relay-dev`, and this script knows no other. He has put a Cloudflare token among the repository's secrets; GitHub hands it to this script and to nobody else.
 *
 *   gh workflow run "Build & Deploy" --ref claude-work -f relay=look
 *
 * `look` changes nothing: does the token work, is the server there, which pages may connect to it, and what are its secrets called.
 *
 * Everybody can read what is printed here, for the repository is public. So no ids, nobody's address, and no value of anything but the list of pages.
 */
const SERVER = 'dominion-relay-dev', DEV_PAGE = 'https://claude-work.traddomium-dominion-of-the-ants.pages.dev';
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

async function look() {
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
    also(`its code: ${Math.round(code.text.length / 1024)} KB, protocol ${/PROTOCOL\s*=\s*(\d+)/.exec(code.text)?.[1] ?? '?'}, and it ${/discord/i.test(code.text) ? 'does something with Discord already' : 'knows nothing of Discord yet'}`);
  }
}

if ((process.argv[2] ?? 'look') !== 'look') throw new Error('all that this can do is look');
await look();
// A note at the top of the run, which can be read without opening the log.
console.log(`::notice title=${SERVER}::${said.join('\n').replace(/%/g, '%25').replace(/\r?\n/g, '%0A')}`);
