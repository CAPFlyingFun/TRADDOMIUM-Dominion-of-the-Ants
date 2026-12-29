/**
 * BOTS IN A ROOM (Joshua, 2026-12-29): real copies of the game in hidden browser pages, each a player of its own called "Agent 1", "Agent 2" and so on. They come out of the nest and walk about before it for so many minutes, and all that a
 * room should know is written down: who came and who went, whom each of them sees, where they are drawn, how late, and whether anybody was put back or lost her connection. Anybody else can come in with the same code meanwhile.
 *
 *   npm run build && node scripts/room-bots.mjs [out-dir] [--bots=4] [--minutes=15] [--room=agents] [--relay=wss://…] [--site=https://…]
 *
 * Without --relay the real server runs on this machine, and without --site they play the game that was built here. Against one that is on Cloudflare it runs from GitHub, for whoever has no way out from here: Actions, "Build & Deploy", Run workflow, with a number of bots.
 *
 * It ends with an error if somebody couldn't get in, wasn't seen by another, or lost her way back. `room-bots.json` in the out-dir holds all of it.
 */
import { execSync, spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { crawlOut, strollAbout } from './crawl.mjs';

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(resolve(execSync('npm root -g').toString().trim(), 'playwright'));
}

const args = process.argv.slice(2), flag = (name, fallback) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const outDir = args.find((a) => !a.startsWith('--')) ?? '.scratch/room-bots', bots = Math.min(12, Math.max(1, Number(flag('bots', '4')))), minutes = Math.max(0.5, Number(flag('minutes', '15'))), room = flag('room', 'agents');
mkdirSync(outDir, { recursive: true });
const sitePort = 4700 + Math.floor(Math.random() * 200), relayPort = sitePort + 1000, kept = mkdtempSync(join(tmpdir(), 'dominion-bots-'));
const site = flag('site', '').replace(/\/+$/, ''), home = site === '' ? `http://localhost:${sitePort}` : site, relay = flag('relay', '').replace(/\/+$/, ''), address = relay === '' ? `ws://127.0.0.1:${relayPort}` : relay;

const KINDS = ['worker', 'soldier', 'flyer'], SPECIES = ['solenopsis-invicta', 'solenopsis-geminata', 'solenopsis-xyloni', 'solenopsis-richteri'];
const PROTOCOL = Number(/export const PROTOCOL = (\d+)/.exec(readFileSync('src/game/net/protocol.ts', 'utf8'))[1]);

// ---- Starting and stopping ----------------------------------------------------------------------

const running = new Set();
const start = (command, commandArgs) => {
  const child = spawn(command, commandArgs, { stdio: 'ignore', detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CLOUDFLARE_CF_FETCH_ENABLED: 'false' } });
  running.add(child);
  return child;
};
process.on('exit', () => {
  for (const child of running) {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch {
      // Already gone.
    }
  }
  rmSync(kept, { recursive: true, force: true });
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(1));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function answers(url, seconds) {
  let why = '';
  for (let i = 0; i < seconds * 2; i += 1) {
    try {
      const res = await fetch(url);
      if (res.ok) return res;
      why = `it said ${res.status}`;
    } catch (e) {
      why = String(e.cause?.code ?? e.message);
    }
    await pause(500);
  }
  throw new Error(`${url} never answered (${why})`);
}

// ---- What is written down -----------------------------------------------------------------------

const began = Date.now(), log = [], problems = [];
const clock = () => { const s = Math.round((Date.now() - began) / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const say = (words, more = {}) => {
  log.push({ at: new Date().toISOString(), after: clock(), words, ...more });
  console.log(`${clock()}  ${words}`);
};
const wrong = (words) => {
  problems.push(words);
  say(`PROBLEM: ${words}`);
};

// ---- One bot ------------------------------------------------------------------------------------

/** Runs in the page: plays by the clock of the wall, for it is by that that the server says how fast anybody may go, and draws nothing. Whatever comes to pass is kept for the script to fetch. */
const plays = ({ name }) => {
  const d = window.dominion, bot = window.bot = { seen: {}, events: [], corrections: 0, frames: 0, slow: 0, roundTrips: [], walked: 0 };
  const tell = (what, more = {}) => bot.events.push({ at: Date.now(), who: name, what, ...more });
  let last = performance.now(), state = '', players = 0, there = new Map(), spot = null;
  d.link.onCorrection(() => { bot.corrections += 1; });
  d.link.onNo((words) => tell('was told', { words }));
  const turn = () => {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000);
    if (now - last > 250) bot.slow += 1;
    last = now;
    try {
      d.step(dt, false);
    } catch (e) {
      tell('broke', { words: String(e?.stack ?? e).slice(0, 300) });
    }
    bot.frames += 1;
    const { status } = d.link, others = d.link.others(), at = d.inside?.body.at;
    if (at !== undefined) {
      if (spot !== null) bot.walked += Math.min(5, Math.hypot(at.wx - spot.wx, at.wz - spot.wz));
      spot = { wx: at.wx, wz: at.wz };
    }
    if (status.state !== state) tell('is', { state: state = status.state, words: status.words ?? '' });
    if (status.players !== players) tell('counts', { players: players = status.players });
    const now_ = new Map(others.map((o) => [o.id, o]));
    for (const [id, o] of now_) if (!there.has(id)) tell('sees', { whom: o.name, id });
    for (const [id, o] of there) if (!now_.has(id)) tell('no longer sees', { whom: o.name, id });
    there = now_;
    if (bot.frames % 60 === 0) {
      if (status.roundTripMs !== null) bot.roundTrips.push(Math.round(status.roundTripMs));
      bot.seen = Object.fromEntries(others.map((o) => [o.name, [Math.round(o.pose.at.wx * 10) / 10, Math.round(o.pose.height * 10) / 10, Math.round(o.pose.at.wz * 10) / 10]]));
    }
  };
  // Thirty times a second is enough for somebody who only walks, and leaves the computer room for the others.
  bot.stop = setInterval(turn, 33);
};
/** And what there is by now. */
const fetches = () => {
  const d = window.dominion, { bot } = window, { body } = d.inside, trips = bot.roundTrips.splice(0).sort((a, b) => a - b);
  const { stroll } = window, now = { events: bot.events.splice(0), places: stroll?.places ?? 0, gaveUp: stroll?.gaveUp ?? 0, out: window.crawler?.over === true, seen: bot.seen, state: d.link.status.state, players: d.link.status.players, refused: d.link.status.refused, corrections: bot.corrections, frames: bot.frames, slow: bot.slow, walked: Math.round(bot.walked), at: [body.at.wx, body.height, body.at.wz].map((v) => Math.round(v * 10) / 10), lag: trips.length === 0 ? null : trips[trips.length >> 1], worst: trips.at(-1) ?? null, inNest: d.inside.home.hasIn(body), down: d.inside.life.down === true };
  bot.frames = bot.slow = bot.walked = 0;
  return now;
};

async function comes(browser, n) {
  const name = `Agent ${n}`, kind = KINDS[(n - 1) % KINDS.length], context = await browser.newContext({ viewport: { width: 480, height: 270 }, hasTouch: true }), page = await context.newPage();
  page.on('pageerror', (e) => wrong(`${name}: ${e.message}`));
  await page.goto(`${home}/?debug&relay=${encodeURIComponent(address)}`);
  await page.waitForSelector('.menu', { timeout: 60_000 });
  await page.waitForSelector('#cover.is-up', { state: 'detached', timeout: 90_000 });
  await page.evaluate(({ name, kind, speciesId, id, room }) => {
    window.dominion.held = true;
    localStorage.setItem('dominion.mine', JSON.stringify({ shadows: 'off', foliage: 'low', view: 'low', water: 'low' }));
    void window.dominion.start({ place: { mode: 'room', room }, id, name, kind, speciesId, look: 'natural', nest: 'n:0' });
  }, { name, kind, speciesId: SPECIES[(n - 1) % SPECIES.length], id: `p-agent${String(n).padStart(4, '0')}`, room });
  await page.waitForFunction(() => window.dominion.playing || ['full', 'failed'].includes(window.dominion.link?.status.state), null, { timeout: 180_000 });
  await page.evaluate(plays, { name });
  // On a busy computer the first try can take too long; the game then tries again by itself, as it does for a player.
  const isIn = await page.waitForFunction(() => window.dominion.link.status.state === 'online', null, { timeout: 90_000 }).then(() => true, () => false), status = await page.evaluate(() => window.dominion.link.status);
  if (!isIn) {
    wrong(`${name} couldn’t get in: ${status.state} ${status.words ?? ''}`);
    await context.close();
    return null;
  }
  say(`${name} (${kind}) is in the room, one of ${status.players}${status.mayChangeSettings === true ? ', and the room is hers' : ''}`);
  return { name, page, isHost: status.mayChangeSettings === true, all: { frames: 0, slow: 0, walked: 0, lag: [], worst: 0 } };
}

const tell = (one, { events }) => {
  for (const { what, state, players, whom, words } of events) say(`${one.name} ${what}${state === undefined ? '' : ` ${state}`}${players === undefined ? '' : ` ${players} in the room`}${whom === undefined ? '' : ` ${whom}`}${words === undefined || words === '' ? '' : ` "${words}"`}`);
};

// ---- The whole of it ----------------------------------------------------------------------------

let code = 1;
try {
  if (site === '' && !existsSync('dist/index.html')) throw new Error('there is no built game: npm run build');
  if (relay === '') start('npx', ['wrangler', 'dev', '--config', 'worker/wrangler.toml', '--local', '--ip', '127.0.0.1', '--port', String(relayPort), '--persist-to', kept]);
  const health = await (await answers(`${address.replace(/^ws/, 'http')}/health`, 60)).json();
  say(`the server says ${JSON.stringify(health)}, and this game speaks protocol ${PROTOCOL}`);
  if (health.protocol !== PROTOCOL) throw new Error(`the server speaks protocol ${health.protocol} and this game ${PROTOCOL}: it has to be deployed again from this commit`);
  if (site === '') start('npx', ['vite', 'preview', '--port', String(sitePort), '--strictPort']);
  await answers(`${home}/`, 30);
  say(`they play ${site === '' ? 'the game that was built here' : site}`);
  const browser = await playwright.chromium.launch({
    ...(process.env.CHROME === undefined && existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : process.env.CHROME === undefined ? {} : { executablePath: process.env.CHROME }),
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
  });
  const all = [];
  for (let n = 1; n <= bots; n += 1) {
    const one = await comes(browser, n);
    if (one === null) continue;
    all.push(one);
    // Nobody has to go through the tutorial anthill in this room, and whoever is in it already may leave.
    if (one.isHost) await one.page.evaluate(() => window.dominion.link.requestSettings({ requireTutorial: 0, allowSkipping: 1 }));
    await pause(1200);
    await one.page.evaluate(() => { if (window.dominion.link.profile.school.state === 'in') window.dominion.link.ask({ ask: 'school', way: 'skip' }); });
  }
  if (all.length === 0) throw new Error('nobody got in');
  say(`${all.length} of ${bots} are in room "${room}". They come out of the nest now`);
  await pause(4000);
  for (const [i, { page }] of all.entries()) {
    await page.evaluate(strollAbout, { seed: i + 1 });
    await page.evaluate(crawlOut, { aside: (i - (bots - 1) / 2) * 3 });
  }
  const until = Date.now() + minutes * 60_000;
  for (let turn = 1; Date.now() < until; turn += 1) {
    await pause(Math.min(20_000, Math.max(0, until - Date.now())));
    const now = await Promise.all(all.map(({ page }) => page.evaluate(fetches)));
    now.forEach((s, i) => {
      const { all: sum } = all[i];
      tell(all[i], s);
      sum.frames += s.frames; sum.slow += s.slow; sum.walked += s.walked; sum.worst = Math.max(sum.worst, s.worst ?? 0);
      if (s.lag !== null) sum.lag.push(s.lag);
      sum.corrections = s.corrections; sum.refused = s.refused; sum.last = s;
    });
    // Where each is, and where the others have her drawn just now. She has gone on a little in between.
    let gap = 0;
    now.forEach((s, i) => all.forEach(({ name }, k) => { const drawn = k === i ? undefined : s.seen[name]; if (drawn !== undefined) gap = Math.max(gap, Math.hypot(...drawn.map((v, j) => v - now[k].at[j]))); }));
    log.push({ at: new Date().toISOString(), after: clock(), status: now.map(({ events, ...s }, i) => ({ name: all[i].name, ...s })), gap: Math.round(gap * 10) / 10 });
    if (turn % 3 === 0 || Date.now() >= until) say(`${now[0].players} in the room · ${now.map((s, i) => `${all[i].name} ${s.state === 'online' ? `${s.lag ?? '?'} ms` : s.state.toUpperCase()}${s.inNest ? ', in the nest' : ''}${s.down ? ', down' : ''}, sees ${Object.keys(s.seen).length}`).join(' · ')} · at most ${gap.toFixed(1)} cm from where others have her`);
  }
  // Is everybody there, and does each see all the others?
  for (const { name, all: sum } of all) {
    const { last } = sum, missing = all.filter((o) => o.name !== name && !(o.name in last.seen)).map((o) => o.name);
    if (last.state !== 'online') wrong(`${name} is ${last.state} at the end`);
    if (last.players < all.length) wrong(`${name} counts only ${last.players} in the room`);
    if (missing.length > 0) wrong(`${name} doesn’t see ${missing.join(', ')}`);
    if (sum.walked < 20) wrong(`${name} has hardly walked: ${sum.walked} cm`);
  }
  // One of them goes, and the others have to notice.
  const gone = all.at(-1);
  if (all.length > 1) {
    await gone.page.close();
    say(`${gone.name} has gone`);
    // The server keeps her place for half a minute, in case she comes back.
    await pause(45_000);
    for (const one of all.slice(0, -1)) {
      const s = await one.page.evaluate(fetches);
      tell(one, s);
      if (gone.name in s.seen) wrong(`${one.name} still sees ${gone.name}, who has gone`);
    }
  }
  const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? null;
  const table = all.map(({ name, all: s }) => ({ name, minutes, meters: Math.round(s.walked) / 100, lagMs: middle(s.lag), worstLagMs: s.worst, putBack: s.corrections, refused: s.refused, framesASecond: Math.round(s.frames / (minutes * 60)), hangs: s.slow }));
  console.table(table);
  writeFileSync(join(outDir, 'room-bots.json'), JSON.stringify({ room, relay: relay === '' ? 'on this machine' : relay, protocol: PROTOCOL, bots, minutes, table, problems, log }, null, 1));
  // A note at the top of the run, which can be read without opening the log.
  if (process.env.GITHUB_ACTIONS !== undefined) {
    const told = [`${bots} bots for ${minutes} minutes: ${problems.length === 0 ? 'all good' : problems.join(' | ')}`, ...table.map((r) => Object.entries(r).map(([k, v]) => `${k} ${v}`).join(', ')), ...log.filter(({ words }) => words !== undefined).map(({ after, words }) => `${after} ${words}`)].join('\n');
    // GitHub keeps 4 KB of it: the beginning and the end say most.
    console.log(`::notice title=Room ${room}::${(told.length < 3900 ? told : `${told.slice(0, 2300)}\n…\n${told.slice(-1500)}`).replace(/%/g, '%25').replace(/\n/g, '%0A')}`);
  }
  if (process.env.GITHUB_STEP_SUMMARY !== undefined) {
    const heads = Object.keys(table[0]);
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Room "${room}": ${bots} bots for ${minutes} minutes\n\n${problems.length === 0 ? 'All good.' : problems.map((p) => `- ${p}`).join('\n')}\n\n| ${heads.join(' | ')} |\n|${heads.map(() => '---').join('|')}|\n${table.map((r) => `| ${heads.map((h) => r[h]).join(' | ')} |`).join('\n')}\n`);
  }
  await browser.close();
  code = problems.length === 0 ? 0 : 1;
  console.log(code === 0 ? 'ALL GOOD' : `PROBLEMS:\n${problems.join('\n')}`);
} catch (e) {
  console.log(`IT DIDN’T COME TO IT: ${e.message}`);
  writeFileSync(join(outDir, 'room-bots.json'), JSON.stringify({ room, relay, protocol: PROTOCOL, problems: [...problems, e.message], log }, null, 1));
}
process.exit(code);
