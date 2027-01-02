/**
 * TWO PLAYERS AND ONE SPIDER, for real: the built game in two headless pages and the real server on this machine, as in `two-players.mjs`. Both see the same spider in the same place, both sting it, it sleeps for both, both feed it, it is tamed and nobody's, one of them claims it,
 * and the other sees whose it is. Then the server is stopped and started again, and it is there still.
 *
 *   node scripts/two-hunters.mjs [out-dir] [--no-build] [--share] [--kept=<dir>]
 *
 * With `--share` they go on to share that animal (`docs/CREATURES.md`): the page for it, the question of the one to the other, who walks it, and its way back, with a picture of each. `--kept`: what the server writes down stays in that folder, and with an animal in it already nobody has to win one over first.
 *
 * Both are grown from the start (`BORN_AS` of a server on this machine): one bite is the end of a hatchling. The spider is one that is brought for trying out (`Beasts.brings`), so that nobody has to look for one. All else goes the way of any other. Ends with an error if anything a player would notice is wrong.
 */
import { createRequire } from 'node:module';
import { execSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { crawlOut } from './crawl.mjs';
import { claiming, lends, together } from './hunters/sharing.mjs';


const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(resolve(execSync('npm root -g').toString().trim(), 'playwright'));
}

const args = process.argv.slice(2);
const has = (name) => args.includes(`--${name}`);
const outDir = args.find((a) => !a.startsWith('--')) ?? '.scratch/two-hunters';
mkdirSync(outDir, { recursive: true });
const stays = args.find((a) => a.startsWith('--kept='))?.slice('--kept='.length);
const kept = stays ?? mkdtempSync(join(tmpdir(), 'dominion-relay-')), hasOne = stays !== undefined && existsSync(stays), share = has('share');
// Not just any: nothing opens a page at 5060, 5061 or 6000.
const base = 4750 + Math.floor(Math.random() * 400);
const sitePort = base;
const relayPort = base + 1000;

const running = new Set();
/** Each in a group of its own, so that stopping it stops everything it started. */
function start(command, commandArgs) {
  const child = spawn(command, commandArgs, {
    stdio: 'ignore', detached: true,
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CLOUDFLARE_CF_FETCH_ENABLED: 'false', CI: '1' },
  });
  running.add(child);
  return child;
}
function stop(child) {
  if (!running.delete(child)) return;
  try {
    process.kill(-child.pid, 'SIGKILL');
  } catch {
    // Already gone.
  }
}
process.on('exit', () => {
  for (const child of [...running]) stop(child);
  if (stays === undefined) rmSync(kept, { recursive: true, force: true });
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(1));

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function answers(url, seconds) {
  for (let i = 0; i < seconds * 4; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // Not up yet.
    }
    await pause(250);
  }
  throw new Error(`${url} never answered`);
}
const startRelay = async () => {
  const child = start('npx', ['wrangler', 'dev', '--config', 'worker/wrangler.toml', '--local', '--ip', '127.0.0.1', '--port', String(relayPort), '--persist-to', kept, '--var', 'BORN_AS:1']);
  await answers(`http://127.0.0.1:${relayPort}/health`, 60);
  return child;
};

const failures = [];
const check = (good, words) => {
  console.log(`${good ? 'ok  ' : 'BAD '} ${words}`);
  if (!good) failures.push(words);
};

const finish = () => {
  console.log(failures.length === 0 ? 'ALL GOOD' : `PROBLEMS:\n${failures.join('\n')}`);
  process.exit(failures.length === 0 ? 0 : 1);
};

if (!has('no-build')) execSync('npx vite build', { stdio: 'ignore' });
let relay = await startRelay();
start('npx', ['vite', 'preview', '--port', String(sitePort), '--strictPort']);
await answers(`http://localhost:${sitePort}/`, 30);
console.log(`server on ${relayPort}, game on ${sitePort}`);

const browser = await playwright.chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
});

/** One player: a browser of its own, so it has an id of its own. The draw loop is held and played by hand. */
async function join_(name, kind) {
  const context = await browser.newContext({ viewport: share ? { width: 932, height: 430 } : { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true });
  const page = await context.newPage();
  page.on('pageerror', (e) => failures.push(`${name}: ${e}`));
  await page.goto(`http://localhost:${sitePort}/?debug&relay=ws://127.0.0.1:${relayPort}`);
  await page.waitForSelector('.menu');
  await page.waitForSelector('#cover.is-up', { state: 'detached', timeout: 60_000 });
  await page.evaluate(({ name: n, kind: k }) => {
    window.dominion.held = true;
    localStorage.setItem('dominion.mine', JSON.stringify({ shadows: 'off', foliage: 'low', view: 'low', water: 'low' }));
    void window.dominion.start({ place: { mode: 'room', room: 'two-ants' }, id: `p-${n.toLowerCase()}0001`, name: n, kind: k, speciesId: 'solenopsis-geminata', look: 'mahogany', nest: 'n:0' });
  }, { name, kind });
  await page.waitForFunction(() => window.dominion.playing, null, { timeout: 180_000 });
  return { name, page };
}

/**
 * Plays for `ms` at the speed of a real clock without drawing, and writes down
 * each frame where this ant is and where the other one is drawn. Real time,
 * because the server checks speed against its own clock.
 */
const play = ({ page }, ms) => page.evaluate(async (length) => {
  const d = window.dominion;
  const clock = () => performance.timeOrigin + performance.now();
  const spot = (p) => [p.at.wx, p.height, p.at.wz];
  const mine = [];
  const other = [];
  const end = clock() + length;
  let last = clock();
  while (last < end) {
    await new Promise((r) => setTimeout(r, 15));
    const t = clock();
    d.step(Math.min(0.05, (t - last) / 1000), false);
    last = t;
    mine.push([t, ...spot(d.inside.body)]);
    const seen = d.link.others()[0];
    if (seen !== undefined) other.push([t, ...spot(seen.pose), seen.pose.speed]);
  }
  return { mine, other, status: d.link.status, frames: mine.length };
}, ms);

/** Turn the camera, by dragging as a player would, until this animal is in the middle of the screen. */
async function face({ page }, name) {
  const where = () => page.evaluate((n) => {
    const d = window.dominion;
    d.step(1 / 60, false);
    const seen = (d.inside.perils.beasts.minds.moved.find((o) => o.name === n) ?? d.inside.body).at;
    const body = d.inside.body;
    // Her bearing from our ant, against the way our camera looks.
    const cam = d.inside.passes.near;
    const m = cam.matrixWorld.elements;
    const look = Math.atan2(-m[8], -m[10]);
    const to = Math.atan2(seen.wx - body.at.wx, seen.wz - body.at.wz);
    return Math.atan2(Math.sin(to - look), Math.cos(to - look));
  }, name);
  // Where nothing has the thumb: cards come up in the middle.
  const from = share ? [610, 262] : [490, 225];
  let gain = -160;
  let off = await where();
  for (let i = 0; i < 12 && Math.abs(off) > 0.03; i++) {
    const drag = Math.max(-300, Math.min(300, off * gain));
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(from[0] + drag / 2, from[1]);
    await page.mouse.move(from[0] + drag, from[1]);
    await page.mouse.up();
    const next = await where();
    // Learn how far a drag turns, in case the controls have been tuned.
    const turned = Math.atan2(Math.sin(off - next), Math.cos(off - next));
    if (Math.abs(turned) > 0.02) gain = Math.max(-600, Math.min(600, drag / turned));
    off = next;
  }
  return off;
}

const shot = async (who, name, animal) => {
  const { page } = who;
  if (animal !== undefined) await face(who, animal);
  await page.evaluate(() => { for (let i = 0; i < 12; i += 1) window.dominion.step(1 / 60, true); });
  await page.screenshot({ path: `${outDir}/${name}.png`, timeout: 120_000 });
  console.log(`shot ${outDir}/${name}.png`);
};


/** One who walks up to an animal until her jaws are at it, and stays with it. Runs in the page, and holds the stick as thumbs would. `off`: with this name '' she stops. */
const goesFor = ({ name }) => {
  const world = window.dominion.inside, { body, controls } = world, read = window.plainRead ??= controls.read.bind(controls);
  window.goes = name;

  // Something in her way: she goes round it.
  const walk = { n: 0, until: 0, x: 0, z: 0, drops: false };
  controls.read = (dt) => {
    if (walk.n % 90 === 0) {
      const { wx, wz } = body.at, gone = Math.hypot(wx - walk.x, wz - walk.z);
      if (walk.n > 0 && gone < 1) walk.until = walk.n + 70;
      // Up on a blade of grass there is no way round: she lets herself drop.
      walk.drops = walk.n > 0 && gone < 6 && body.height - world.detail.heightAt(body.at) > 1.5;
      Object.assign(walk, { x: wx, z: wz });
    }
    // One that sleeps and is too far off to be drawn lies where the host has written it down.
    const lies = window.goes === '' ? undefined : window.dominion.link.drowsy.written(window.goes)?.spot;
    const frame = read(dt), m = world.perils.beasts.minds.moved.find((o) => o.name === window.goes) ?? (lies === undefined ? undefined : { at: { wx: lies.x, wz: lies.z }, height: lies.y });
    if (m === undefined || window.goes === '') return frame;
    if (walk.drops) { walk.drops = false; return Object.assign(frame, { jump: true }); }
    const d = [m.at.wx - body.at.wx, m.height - body.height, m.at.wz - body.at.wz], { up } = body, over = d[0] * up.x + d[1] * up.y + d[2] * up.z;
    const [tx, ty, tz] = [d[0] - up.x * over, d[1] - up.y * over, d[2] - up.z * over], { ahead: a, up: u } = world.camera.view;
    const left = (a.y * tz - a.z * ty) * u.x + (a.z * tx - a.x * tz) * u.y + (a.x * ty - a.y * tx) * u.z, aside = (walk.n += 1) < walk.until ? 1.3 : 0, angle = Math.atan2(left, tx * a.x + ty * a.y + tz * a.z) + aside, far = Math.hypot(tx, ty, tz), fast = far < 0.8 ? 0 : far < 4 ? 0.5 : 1;
    return { ...frame, moveX: -Math.sin(angle) * fast, moveY: Math.cos(angle) * fast };
  };
};
/** What one page has of it. */
const seen = ({ page }, name) => page.evaluate((n) => {
  const d = window.dominion, w = d.inside, { link } = d, { minds } = w.perils.beasts, m = minds.moved.find((o) => o.name === n), now = link.drowsy.of(n, link.worldMs(), link.settings.now);
  return {
    at: m === undefined ? null : [m.at.wx, m.height, m.at.wz], act: m?.act ?? null, mine: minds.isMine(n), left: link.wild.leftOf(n, link.worldMs()), isIn: link.wild.isIn(n, link.worldMs()), torpor: now?.d.torpor ?? 0, most: now?.takes.most ?? 0, asleep: now?.asleep === true, attempt: now?.d.attempt ?? null, claim: now?.d.claim ?? null,
    own: (link.hers.now ?? []).map(({ id, name: called, life }) => ({ id, name: called, level: life.level })), health: link.life.health, theirs: link.beasts.ownOf('o:1'), others: minds.moved.map((o) => `${o.name} ${o.act}`), state: link.status.state, refused: link.status.refused,
    far: m === undefined ? null : Math.hypot(m.at.wx - w.body.at.wx, m.at.wz - w.body.at.wz), drawn: w.perils.beasts.quarry.meshOf(n) !== null,
  };
}, name);

try {
  const anna = await join_('Anna', 'worker'), ben = await join_('Ben', 'soldier');
  const both = (ms) => Promise.all([play(anna, ms), play(ben, ms)]);
  const comesOut = async () => {
    const inNest = ({ page }) => page.evaluate(() => window.dominion.inside.home.inside), crawling = (who) => who.page.evaluate(() => window.crawler?.over === false);
    await anna.page.evaluate(crawlOut, { aside: 0 });
    for (let i = 0; i < 40 && await crawling(anna); i++) await both(1000);
    await ben.page.evaluate(crawlOut, { aside: 5 });
    for (let i = 0; i < 40 && await crawling(ben); i++) await both(1000);
    check(!await inNest(anna) && !await inNest(ben), 'both are out of the nest');
    // Away from the nest: nobody is to fall down its mouth, and its soldiers are to stay at home.
    for (const { page } of [anna, ben]) {
      await page.evaluate(() => window.dominion.inside.mine.change({ pace: 'rush' }));
      await page.keyboard.down('KeyW');
    }
    await both(14_000);
    for (const { page } of [anna, ben]) await page.keyboard.up('KeyW');
    await both(1000);
  };
  let hers = anna, other = ben, own = [];
  if (!hasOne) {
    await both(1500);
    await anna.page.evaluate(() => window.dominion.link.requestSettings({ allowSkipping: 1, wildHighest: 1, wildLowest: 1, knockPower: 1, sleepFade: 0.1, tameSpeed: 20, wildAggression: 0, claimFirst: 120 }));
    await both(700);
    for (const { page } of [anna, ben]) await page.evaluate(() => window.dominion.link.ask({ ask: 'school', way: 'skip' }));
    const down = ({ page }) => page.evaluate(() => window.dominion.inside.life.down);
    for (let i = 0; i < 40 && (i < 3 || await down(anna) || await down(ben)); i++) await both(500);
    await comesOut();
    for (const { page } of [anna, ben]) await page.evaluate(() => { window.log = []; const { happenings } = window.dominion.link; for (const w of ['died', 'struck', 'woke']) happenings.on(w, (h) => window.log.push(JSON.stringify(h))); });
    const about = ({ page }) => page.evaluate(() => window.dominion.inside.perils.beasts.minds.moved.map((m) => m.name));
    await anna.page.evaluate(() => { const w = window.dominion.inside; w.perils.beasts.brings('ant-mimic', w.body, 1); w.perils.beasts.guests.at(-1).eager = false; });
    await both(2500);
    const name = (await about(anna)).find((n) => n.startsWith('i:ant-mimic') && /\.9\d$/.test(n)) ?? '';
    let [a, b] = [await seen(anna, name), await seen(ben, name)];
    check(name !== '' && a.at !== null && b.at !== null, `both see the same one: ${name}`);
    const gap = () => (a.at === null || b.at === null ? Infinity : Math.hypot(...a.at.map((v, i) => v - b.at[i])));
    check(a.mine !== b.mine, `one phone thinks for it: ${a.mine ? 'Anna’s' : 'Ben’s'}`);
    let most = 0;
    for (let i = 0; i < 8; i++) {
      await both(400);
      [a, b] = [await seen(anna, name), await seen(ben, name)];
      most = Math.max(most, gap());
    }
    check(most < 1.5, `it goes about, and is never more than ${most.toFixed(2)} cm from where the other sees it`);
    await shot(ben, 'ben-sees-it', name);

    const press = async (who, key) => { await who.page.keyboard.down(key); await both(200); await who.page.keyboard.up(key); };
    /** Both walk up to it and sting for as long as they are at it, until it sleeps. How often each did. */
    const knocksOut = async (which) => {
      for (const { page } of [anna, ben]) {
        await page.evaluate(goesFor, { name: which });
        await page.evaluate(() => {
          const { link } = window.dominion, ask = window.plainAsk ??= link.ask.bind(link);
          window.stung = 0;
          link.ask = (what) => { if (what.ask === 'ability' && what.id === 'sting' && what.does === 'does') window.stung += 1; ask(what); };
        });
      }
      // First both are at it, and only then does either sting: a few stings of one are enough, and how long the way is differs (v3.0.117: that was what failed now and then).
      const way = [[], []], isThere = (far) => far !== null && far < 1.6;
      let fars = [null, null], i = 0;
      for (; i < 260; i++) {
        fars = await Promise.all([anna, ben].map(async (who) => (await seen(who, which)).far));
        fars.forEach((far, k) => { if (i % 10 === 0) way[k].push(far === null ? '-' : Math.round(far)); });
        // One that is awake keeps stepping aside: both beside it for a while is as good.
        if (fars.every(isThere) || (i >= 60 && fars.every((far) => far !== null && far < 4))) break;
        await both(400);
      }
      console.log(`on the way ${(i * 0.4).toFixed(0)} s. cm to go, every 4 s: Anna ${way[0].join(' ')} | Ben ${way[1].join(' ')}`);
      check(fars.every((far) => far !== null && far < 4), `both get to it: ${fars.map((far) => far?.toFixed(1))} cm`);
      for (const { page } of [anna, ben]) await page.keyboard.down('KeyJ');
      const trail = [];
      for (let i = 0; i < 150 && !(await seen(anna, which)).asleep; i++) {
        await both(400);
        trail.push((await Promise.all([anna, ben].map(async (who) => `${Math.round((await seen(who, which)).far ?? -1)}${await who.page.evaluate(() => { const { body, perils } = window.dominion.inside; return ` ${body.mode}${perils.fight?.holds?.state ?? ''}`; })}`))).join(' / '));
      }
      console.log(`while they sting it, every 0.4 s, cm off it: ${trail.join(' | ')}`);
      for (const { page } of [anna, ben]) await page.keyboard.up('KeyJ');
      // It runs about while they are at it, so one of them may be a good way off when it falls asleep: she still comes up to it.
      for (let i = 0; i < 40 && !(await Promise.all([anna, ben].map(async (who) => (await seen(who, which)).far))).every((far) => far !== null && far < 4); i++) await both(400);
      return Promise.all([anna, ben].map(({ page }) => page.evaluate(() => window.stung)));
    };
    const stings = await knocksOut(name);
    await both(800);
    [a, b] = [await seen(anna, name), await seen(ben, name)];
    for (const { name: n, page } of [anna, ben]) console.log(n, await page.evaluate(() => { const w = window.dominion.inside; return JSON.stringify([window.log.slice(0, 8), w.under, w.life.down, w.home.hasIn(w.body), [w.body.at.wx, w.body.height, w.body.at.wz], w.body.mode]); }));
    console.log('stings', stings, 'torpor', a.torpor, 'of', a.most, 'health', a.health, b.health);
    check(stings[0] > 0 && stings[1] > 0 && a.asleep && b.asleep && a.act === 'sleeps' && b.act === 'sleeps', 'both have stung it, and it sleeps for both');
    check(a.attempt?.mine === true && b.attempt?.mine === true && a.attempt?.by === undefined, 'both have had a part in that, and it is nobody’s');
    check(gap() < 0.5, `it lies in the same place for both, to ${gap().toFixed(3)} cm`);
    if (process.env.STOP) finish();
    await both(1500);
    // The other one bites it: it is worth less for that, and both see so.
    const well = (await seen(hers, name)).attempt?.well ?? 0, whole = (await seen(hers, name)).left;
    for (let i = 0; i < 12 && (await seen(hers, name)).left >= whole; i++) { await both(300); await press(other, 'KeyB'); }
    await both(900);
    [a, b] = [await seen(anna, name), await seen(ben, name)];
    check(a.left < whole && Math.abs(a.left - b.left) < 0.02, `${other.name} bites it, and both see that ${(100 * a.left).toFixed(0)} % of its health is left`);
    check((a.attempt?.well ?? 1) < well && a.attempt?.well === b.attempt?.well, 'and that it will be worth less');
    await shot(hers, 'it-sleeps', name);
    if (share) await together({ hers, other, both, shot, check, name });

    // What there is to eat they get from each other’s kill: here it is brought to them by the server’s own rules, a drop at a time out of the reserve, once somebody has filled that. Without any the host says so.
    // And it does so although her page has just stood still for a while, as on a phone that was in a pocket (`tests/game/answers.test.ts`).
    await hers.page.evaluate(() => { const until = performance.now() + 16_500; while (performance.now() < until); });
    await hers.page.evaluate((n) => { window.words = []; const { link } = window.dominion; link.onNo((w) => window.words.push(w)); link.ask({ ask: 'knock', who: n, generation: 0, does: 'food', gives: 'drop' }); }, name);
    for (let i = 0; i < 8 && (await hers.page.evaluate(() => window.words.length)) === 0; i++) await both(500);
    // Nothing came back: what state is her connection in? Then she asks once more, as a player taps again.
    if (await hers.page.evaluate(() => window.words.length) === 0) {
      console.log('no answer', await hers.page.evaluate(() => { const { link } = window.dominion; return JSON.stringify([link.phase, link.status, link.me]); }));
      await hers.page.evaluate((n) => window.dominion.link.ask({ ask: 'knock', who: n, generation: 0, does: 'food', gives: 'drop' }), name);
      await both(3000);
    }
    const words = await hers.page.evaluate(() => window.words.join());
    check(words === 'Your reserve stomach is empty', `with nothing in her reserve she can’t feed it: “${words}”`);
    // Another one, for its meat. Stung and bitten dead, cut up, and brought to the first in her jaws.
    await hers.page.evaluate(() => { window.goes = ''; const w = window.dominion.inside; w.perils.beasts.brings('ant-mimic', w.body, 1); w.perils.beasts.guests.at(-1).eager = false; });
    // The server's clock goes on while a slow machine draws, so what is waited for is looked for, and nothing is counted on after a number of pictures.
    let second = '', bothSee = false;
    for (let i = 0; i < 40 && !bothSee; i++) {
      await both(500);
      second = (await about(hers)).find((n) => n.startsWith('i:ant-mimic') && /\.9\d$/.test(n) && n !== name) ?? '';
      bothSee = second !== '' && (await about(other)).includes(second);
    }
    check(bothSee, `another one comes, and both see it: ${second}`);
    await knocksOut(second);
    for (let i = 0; i < 160 && (await seen(anna, second)).isIn; i++) { for (const { page } of [anna, ben]) await page.keyboard.down('KeyB'); await both(1500); for (const { page } of [anna, ben]) await page.keyboard.up('KeyB'); await both(100); }
    [a, b] = [await seen(anna, second), await seen(ben, second)];
    check(!a.isIn && !b.isIn, 'together they bite it dead, and it is dead for both');
    await both(5000);
    const remains = ({ page }, n) => page.evaluate((m) => window.dominion.inside.carcasses.remains.find((r) => r.name === m)?.left ?? 0, n);
    const [ra, rb] = [await remains(anna, second), await remains(ben, second)];
    check(ra > 0 && Math.abs(ra - rb) < 0.5, `it lies there for both, with ${ra.toFixed(0)} points to eat of it`);
    await shot(other, 'what-is-left');
    // Meat into her jaws, by the way of the button.
    const cuts = ({ page }, n) => page.evaluate((m) => {
      const w = window.dominion.inside, r = w.carcasses.remains.find((o) => o.name === m);
      if (r === undefined || r.bites.length === 0) return false;
      w.carcasses.cut(window.dominion.link.me, m, r.bites[Math.floor(r.bites.length / 2)]);
      return true;
    }, n);
    const holds = ({ page }) => page.evaluate(() => window.dominion.inside.loads.held?.name ?? '');
    let fed = 0;
    for (let i = 0; i < 24 && (await seen(hers, name)).claim === null; i++) {
      // She who is to be asked first brings the first meat, and from then on both do, in the same moment. Whoever has got stuck on the way isn't waited for.
      const { attempt } = await seen(hers, name), bringing = attempt !== null && (attempt.trust > 0 || attempt.bag.length > 0) ? [hers, other] : [hers];
      for (const who of bringing) if (await holds(who) === '') await cuts(who, second);
      await both(600);
      for (const who of bringing) { await who.page.evaluate(goesFor, { name }); }
      const off = async (who) => (await seen(who, name)).far ?? Infinity;
      for (let k = 0; k < 120 && ((await off(hers)) > 1.5 || (bringing.length > 1 && k < 20 && (await off(other)) > 1.5)); k++) await both(400);
      for (const who of bringing) {
        const meat = await holds(who);
        if (meat !== '') { fed += 1; await who.page.evaluate(({ n, m }) => window.dominion.link.ask({ ask: 'knock', who: n, generation: 0, does: 'food', gives: m }), { n: name, m: meat }); }
      }
      for (let k = 0; k < 10 && (await seen(hers, name)).claim === null; k++) await both(300);
    }
    console.log('words', JSON.stringify(await hers.page.evaluate(() => [...new Set(window.words)])), 'far', (await seen(hers, name)).far);
    console.log('pieces given', fed, 'claim', JSON.stringify((await seen(hers, name)).claim), 'left of the other', await remains(hers, second));
    const tamed = [await seen(hers, name), await seen(other, name)];
    check(tamed.every(({ claim, own: has }) => claim !== null && has.length === 0), 'it is tamed, and nobody’s yet');
    check(tamed[0].claim?.mine === true && tamed[1].claim?.mine !== true, `${hers.name} fed it first and is asked first`);
    if (!await claiming({ hers, other, both, shot, seen, check, name, asksAround: share })) [hers, other] = [other, hers];
    own = (await seen(hers, name)).own;
    check(own.length === 1 && own[0].id === 'o:1', `it is ${hers.name}’s: ${JSON.stringify(own)}`);
    check((await seen(other, name)).own.length === 0, `and not ${other.name}’s`);
    await both(2000);
    const theirs = await seen(other, 'o:1');
    check(theirs.at !== null && theirs.theirs?.name === own[0]?.name, `${other.name} sees it, and knows its name`);
    const mine = await seen(hers, 'o:1');
    check(mine.at !== null && theirs.at !== null && Math.hypot(...mine.at.map((v, i) => v - theirs.at[i])) < 1.5, 'where she has it');
    await shot(other, 'it-is-hers', 'o:1');
  } else {
    await both(4000);
    // Whoever was away for long wakes up at home.
    if (await anna.page.evaluate(() => window.dominion.inside.home.inside)) await comesOut();
    own = (await seen(anna, 'o:1')).own;
    if (own.length === 0) [hers, other, own] = [ben, anna, (await seen(ben, 'o:1')).own];
    check(own.length === 1, `it was ${hers.name}’s already: ${JSON.stringify(own)}`);
  }
  if (share) await lends({ hers, other, both, shot, seen, check, goesFor, name: 'o:1' });

  stop(relay);
  await pause(500);
  await both(1500);
  relay = await startRelay();
  await both(8000);
  const again = await seen(hers, 'o:1'), others = await seen(other, 'o:1');
  check(again.state === 'online' && again.own.length === 1 && again.own[0].id === 'o:1' && again.own[0].name === own[0]?.name, 'the server was stopped and is back, and it is hers still');
  check(others.at !== null && others.own.length === 0, `and ${other.name} sees it again`);
  check(again.refused === 0 || again.refused < 4, `the server has refused ${again.refused} of her moves`);
} finally {
  await browser.close();
}
finish();
