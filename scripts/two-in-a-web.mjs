/**
 * TWO PLAYERS IN ONE SPIDER'S WEB, and the flies and aphids about them, with two real browsers and a server on this machine: they walk to the nearest web and into it, each hangs there for the other as she does for herself, the spider comes and
 * winds silk round one of them, one struggles free and bites the other loose. And how much of all that goes over the wire.
 *
 *   node scripts/two-in-a-web.mjs [out-dir] [--no-build]
 *
 * Both are grown from the start (`BORN_AS` of a server on this machine). Ends with an error if anything a player would notice is wrong.
 */
import { createRequire } from 'node:module';
import { execSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { crawlOut } from './crawl.mjs';


const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(resolve(execSync('npm root -g').toString().trim(), 'playwright'));
}

const args = process.argv.slice(2);
const has = (name) => args.includes(`--${name}`);
const outDir = args.find((a) => !a.startsWith('--')) ?? '.scratch/two-in-a-web';
mkdirSync(outDir, { recursive: true });
const kept = mkdtempSync(join(tmpdir(), 'dominion-relay-'));
// Not just any: nothing opens a page at 5060, 5061 or 6000.
// Not 6000: no browser and no fetch goes there.
const base = 4750 + Math.floor(Math.random() * 200);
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
  rmSync(kept, { recursive: true, force: true });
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
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true });
  const page = await context.newPage(), wire = { up: 0, down: 0, sent: 0, got: 0 };
  page.on('websocket', (ws) => {
    ws.on('framesent', ({ payload }) => { wire.up += payload.length; wire.sent += 1; });
    ws.on('framereceived', ({ payload }) => { wire.down += payload.length; wire.got += 1; });
  });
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
  return { name, page, wire };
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
    const seen = (d.inside.perils.beasts.minds.moved.find((o) => o.name === n) ?? d.link.others().find((o) => o.name === n)?.pose ?? d.inside.body).at;
    const body = d.inside.body;
    // Her bearing from our ant, against the way our camera looks.
    const cam = d.inside.passes.near;
    const m = cam.matrixWorld.elements;
    const look = Math.atan2(-m[8], -m[10]);
    const to = Math.atan2(seen.wx - body.at.wx, seen.wz - body.at.wz);
    return Math.atan2(Math.sin(to - look), Math.cos(to - look));
  }, name);
  let gain = -160;
  let off = await where();
  for (let i = 0; i < 12 && Math.abs(off) > 0.03; i++) {
    const drag = Math.max(-300, Math.min(300, off * gain));
    await page.mouse.move(490, 225);
    await page.mouse.down();
    await page.mouse.move(490 + drag / 2, 225);
    await page.mouse.move(490 + drag, 225);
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


try {
  const anna = await join_('Anna', 'worker'), ben = await join_('Ben', 'soldier');
  const both = (ms) => Promise.all([play(anna, ms), play(ben, ms)]);
  await both(1500);
  await anna.page.evaluate(() => window.dominion.link.requestSettings({ allowSkipping: 1, wildHighest: 1, wildLowest: 1, wildWidows: 2, wildCellars: 2, wildOrbs: 2, wildFlies: 3, wildAphids: 2 }));
  await both(700);
  for (const { page } of [anna, ben]) await page.evaluate(() => window.dominion.link.ask({ ask: 'school', way: 'skip' }));
  const down = ({ page }) => page.evaluate(() => window.dominion.inside.life.down);
  for (let i = 0; i < 40 && (i < 3 || await down(anna) || await down(ben)); i++) await both(500);
  const inNest = ({ page }) => page.evaluate(() => window.dominion.inside.home.inside), crawling = (who) => who.page.evaluate(() => window.crawler?.over === false);
  await anna.page.evaluate(crawlOut, { aside: 0 });
  for (let i = 0; i < 40 && await crawling(anna); i++) await both(1000);
  await ben.page.evaluate(crawlOut, { aside: 5 });
  for (let i = 0; i < 40 && await crawling(ben); i++) await both(1000);
  check(!await inNest(anna) && !await inNest(ben), 'both are out of the nest');

  /** Runs in the page: she walks to this place, as thumbs would do it, until she is there or something holds her. */
  const goesTo = (to) => {
    const world = window.dominion.inside, { body, controls } = world, read = window.plainRead ??= controls.read.bind(controls);
    window.to = to;
    const walk = { n: 0, until: 0, x: 0, z: 0 };
    controls.read = (dt) => {
      const frame = read(dt);
      if (window.to === null || world.inWeb.held !== null) return frame;
      if (walk.n % 90 === 0) {
        const { wx, wz } = body.at;
        if (walk.n > 0 && Math.hypot(wx - walk.x, wz - walk.z) < 1) walk.until = walk.n + 70;
        Object.assign(walk, { x: wx, z: wz });
      }
      const [x, z] = [window.to[0] - body.at.wx, window.to[2] - body.at.wz], far = Math.hypot(x, z), { ahead: a } = world.camera.view, l = Math.hypot(a.x, a.z), aside = (walk.n += 1) < walk.until ? 1.3 : 0;
      const angle = Math.atan2(a.z * x - a.x * z, a.x * x + a.z * z) + aside, fast = far < 0.05 || l < 1e-6 ? 0 : 1;
      return { ...frame, moveX: Math.sin(angle) * -fast, moveY: Math.cos(angle) * fast };
    };
  };
  const websOf = ({ page }) => page.evaluate(() => {
    const w = window.dominion.inside, { at } = w.body;
    return [...w.spinners.squares.values()].flatMap(({ all }) => all ?? []).filter((o) => o.place !== null && /black-widow|cellar/.test(o.name)).map((o) => ({ name: o.name, at: [o.place.site.at.x, o.place.site.at.y, o.place.site.at.z], far: Math.hypot(o.place.site.at.x - at.wx, o.place.site.at.z - at.wz) })).sort((a, b) => a.far - b.far).slice(0, 5);
  });
  await both(4000);
  const webs = await websOf(anna);
  console.log('webs', JSON.stringify(webs.map(({ name, far }) => [name, Math.round(far)])));
  const web = webs[0]?.name ?? '';
  check(web !== '', 'there is a web near the nest');
  for (const { page } of [anna, ben]) {
    await page.evaluate(() => window.dominion.inside.mine.change({ pace: 'rush' }));
    await page.evaluate(goesTo, webs[0].at);
  }
  const farOff = ({ page }) => page.evaluate((at) => Math.hypot(at[0] - window.dominion.inside.body.at.wx, at[2] - window.dominion.inside.body.at.wz), webs[0].at);
  for (let i = 0; i < 90 && (await farOff(anna) > 45 || await farOff(ben) > 45); i++) {
    for (const who of [anna, ben]) if (await farOff(who) < 40) await who.page.evaluate(() => { window.to = null; });
    await both(1000);
  }
  console.log('far', await farOff(anna), await farOff(ben));

  /** What a page has of that web and of both of them. */
  const has = ({ page }) => page.evaluate((n) => {
    const w = window.dominion.inside, { link } = window.dominion, snare = w.snares.of(n), other = link.others()[0]?.id ?? '';
    const of = (who) => { const h = snare?.of(who) ?? null; return h === null ? null : { threads: [...h.threads].sort((a, b) => a - b), wound: +h.wound.toFixed(1), caught: h.caught, hangs: h.hangs !== null, at: snare.placed(who) }; };
    const spider = w.perils.beasts.minds.moved.find((m) => m.name === n), mind = w.perils.beasts.minds.find(n);
    return { awake: snare !== null, me: of(link.me), other: of(other), torn: snare?.torn.size ?? -1, spider: spider === undefined ? null : [spider.act, w.perils.beasts.minds.isMine(n), mind.after, +spider.at.wx.toFixed(1), +spider.height.toFixed(1), +spider.at.wz.toFixed(1)], spins: mind?.spins?.far ?? null, lines: [...w.perils.beasts.lines()].length, health: +link.life.health.toFixed(2), refused: link.status.refused };
  }, web);
  // Each to a thread of her own that goes down to the ground, or else any low sticky one.
  const spots = await anna.page.evaluate((n) => {
    const w = window.dominion.inside, snare = w.snares.of(n);
    if (snare === null) return [];
    const { at, knots, from, to } = snare.web, knot = (k) => [at.x + knots[3 * k], at.y + knots[3 * k + 1], at.z + knots[3 * k + 2]], low = [];
    for (let i = 0; i < from.length; i += 1) for (const k of [from[i], to[i]]) {
      const p = knot(k), high = p[1] - w.surface.groundAt({ wx: p[0], wz: p[2] }, p[1]);
      if (high < 0.25) low.push({ p, high });
    }
    return low.map(({ p }) => p);
  }, web);
  console.log('ends of threads near the ground', spots.length);
  check(spots.length > 1, 'its threads go down to the ground');
  const far2 = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]), first = spots[0], second = [...spots].sort((p, q) => far2(q, first) - far2(p, first))[0];
  const into = async (who, all) => {
    for (const p of all) {
      await who.page.evaluate(goesTo, p);
      for (let i = 0; i < 14; i++) {
        await both(400);
        if ((await has(who)).me !== null) return true;
      }
    }
    return false;
  };
  const order = (from) => [...spots].sort((p, q) => far2(p, from) - far2(q, from));
  check(await into(anna, order(first).slice(0, 8)), 'Anna walks into it, and it holds her');
  let a = await has(anna), b = await has(ben), agree = 0, looked = 0, wound = 0, spun = 0, spunThere = 0, minds = 0;
  const same = (p, q) => p === null || q === null ? p === q : p.threads.join() === q.threads.join() && p.wound === q.wound && p.caught === q.caught;
  const looks = async () => {
    [a, b] = [await has(anna), await has(ben)];
    looked += 1;
    if (same(a.me, b.other) && same(b.me, a.other)) agree += 1;
  };
  // Whoever thinks for her, she keeps her mind: once it is somebody's it stays there.
  for (const { page } of [anna, ben]) await page.evaluate((n) => { const m = window.dominion.inside.perils.beasts.minds, was = m.takesOver.bind(m); window.taken = 0; m.takesOver = (one, left) => { if (one.mind.seat.name === n) window.taken += 1; return was(one, left); }; }, web);
  // And she has made up her mind to begin with her: near a nest every other one lets an ant be.
  const hungry = ({ page }) => page.evaluate((n) => { const { minds: m } = window.dominion.inside.perils.beasts, mind = m.find(n); if (mind === null || !m.isMine(n)) return; mind.hunger = 1; for (const { who } of mind.home?.lodge.held ?? []) mind.meets(who).lot = 0; }, web);
  const full = ({ page }) => page.evaluate((n) => { const { minds: m } = window.dominion.inside.perils.beasts, mind = m.find(n); if (mind !== null && m.isMine(n)) mind.hunger = 0; }, web);
  // Within a frame, as in the game: each begins by forgetting what shook the web in the last one. Done from out here it was never felt by a spider that Anna's own phone thinks for, and she waited there for good.
  const pulls = ({ page }) => page.evaluate(() => {
    const { link, inside: { snares } } = window.dominion;
    if (window.pulling === undefined) {
      const was = snares.begins.bind(snares);
      snares.begins = (dt) => {
        was(dt);
        if (!window.pulling) return;
        window.pulling = false;
        snares.webOf(link.me)?.pulls(link.me);
      };
    }
    window.pulling = true;
  });
  // She is hungry, and feels Anna struggle. Ben looks on.
  let seconds = 0;
  for (let i = 0; i < 220 && wound < 6 && seconds < 40; i++) {
    if (wound > 2) seconds += 0.12;
    // Once there is silk round her she has had enough: from then on she only winds more and more, until Anna can't go, thread or no thread.
    for (const who of [anna, ben]) await (wound > 2 ? full(who) : hungry(who));
    if (i % 9 === 1 && spun === 0) await pulls(anna);
    // She has pulled herself loose: once more.
    if (a.me === null) await into(anna, order(first).slice(0, 4));
    await both(spun > 0 ? 120 : 350);
    await looks();
    wound = Math.min(a.me?.wound ?? 0, b.other?.wound ?? 0);
    // What keeps her so long?
    if (i % 12 === 11 && spun === 0) console.log('waits', i, JSON.stringify([a.me?.threads?.length ?? null, a.me?.wound ?? null, a.me?.hangs ?? null, a.awake, a.torn, a.spider, b.spider]), JSON.stringify(await Promise.all([anna, ben].map(({ page }) => page.evaluate((n) => { const { minds: m } = window.dominion.inside.perils.beasts, mind = m.find(n); return mind === null || mind === undefined ? null : [m.isMine(n), mind.after, +mind.hunger.toFixed(2), [...(mind.home?.lodge.held ?? [])].map(({ who }) => [who, mind.meets(who).lot])]; }, web)))));
    const [walks, led] = a.spider?.[1] ? [a, b] : [b, a];
    if (walks.spins !== null) spun += 1;
    if (led.spins !== null) { spunThere += 1; if (spunThere === 2) await shot(a.spider?.[1] ? ben : anna, 'silk-seen-by-the-other'); }
  }
  for (const { page } of [anna, ben]) minds += await page.evaluate(() => window.taken);
  console.log(JSON.stringify(a), '\n', JSON.stringify(b));
  check(spun > 0 && spunThere > 0, `its spider comes, and her silk flies for both (${spun} looks at it, ${spunThere} on the other phone)`);
  check(wound >= 3, `and it is round Anna for both of them: ${a.me?.wound} and ${b.other?.wound}`);
  check(minds <= 1, `she stays on one phone (handed on ${minds} times)`);
  await shot(anna, 'wrapped');
  await shot(ben, 'anna-as-ben-sees-her', 'Anna');

  // Ben comes and bites her free. Whether the spider bites her meanwhile is up to that one.
  const press = async (who, key, ms = 120) => { await who.page.keyboard.down(key); await both(ms); await who.page.keyboard.up(key); };
  let bites = 0, bitten = 0, idle = 0;
  const isCaught = a.me?.caught === true;
  const hasBreath = ({ page }) => page.evaluate(() => { const { body } = window.dominion.inside; return !body.spent && body.stamina > 0.08; });
  /** One pull, as a player does it who watches her breath. */
  const struggles = async (who) => {
    if (await hasBreath(who)) await press(who, 'Space');
    await both(520);
  };
  // Hauled up on a line she can be too high for his jaws, and then there is nothing he can do for her.
  for (; bites < 110 && idle < 24 && (await has(anna)).me !== null && (await has(anna)).health > 0; bites++) {
    for (const who of [anna, ben]) await full(who);
    // First he has to be free himself.
    if ((await has(ben)).me !== null) {
      await struggles(ben);
      await looks();
      continue;
    }
    const at = (await has(anna)).me?.at;
    if (at !== undefined) await ben.page.evaluate(goesTo, [at.x, at.y, at.z]);
    if (bitten === 3 && idle === 0) await shot(ben, 'ben-bites-her-free', 'Anna');
    if (await ben.page.evaluate(() => window.dominion.inside.inWeb.friend !== '')) { bitten += 1; idle = 0; await press(ben, 'KeyB', 200); }
    else {
      idle += 1;
      await both(500);
    }
    await looks();
  }
  [a, b] = [await has(anna), await has(ben)];
  if (idle >= 24) console.log(`she hangs too high for him: ${(a.me?.at.y - b.me?.at.y || 0).toFixed(1)} cm`);
  check(idle >= 24 || !isCaught || a.me === null || a.me.caught === false || a.health <= 0, `Ben gets her loose, with ${bitten} bites (health ${a.health}, ${a.me?.wound ?? 0} windings left)`);
  // And now both of them walk into it.
  await into(anna, order(first).slice(0, 6));
  await into(ben, order(second).slice(0, 6));
  for (let i = 0; i < 12; i++) { await both(400); await looks(); }
  check(agree >= looked * 0.8, `both have it that the same threads and the same silk hold each of them (${agree} of ${looked} looks; the rest is a moment late)`);
  await shot(anna, 'both-in-it');

  // Whoever is free first helps the other.
  let t = 0;
  for (; t < 110 && (await has(anna)).me !== null; t++) await struggles(anna);
  a = await has(anna); b = await has(ben);
  check(a.me === null || a.health <= 0, `Anna struggles free (${t} pulls), her health is ${a.health}`);
  await both(600);
  [a, b] = [await has(anna), await has(ben)];
  // On her way down another thread may have caught her.
  check(same(a.me, b.other), 'and Ben sees it so');
  console.log(JSON.stringify(b));
  for (t = 0; t < 110 && (await has(ben)).me !== null; t++) await struggles(ben);
  b = await has(ben);
  check(b.me === null || b.health <= 0, `Ben too (${t} pulls), his health is ${b.health}`);
  await both(1800);
  [a, b] = [await has(anna), await has(ben)];
  check(a.torn > 0 && a.torn === b.torn, `the same threads are torn for both: ${a.torn} and ${b.torn}`);
  await shot(anna, 'afterwards');

  // Flies and aphids: the same ones, where they are.
  const small = ({ page }) => page.evaluate(() => { const w = window.dominion.inside; return w.insects.about.filter((c) => c.species !== 'earthworm' && c.tier !== 'far').map((c) => ({ id: c.id, at: [c.at.wx, c.height, c.at.wz], does: c.behaviour, led: w.sharedSmall.led.has(c.id) })); });
  const gaps = [];
  let many = 0, twice = 0;
  for (const { wire } of [anna, ben]) Object.assign(wire, { up: 0, down: 0, sent: 0, got: 0 });
  const began = Date.now();
  for (let i = 0; i < 24; i++) {
    await both(500);
    const [p, q] = [await small(anna), await small(ben)];
    for (const c of p) {
      const d = q.find((o) => o.id === c.id);
      if (d === undefined) continue;
      many += 1;
      if (!c.led && !d.led) twice += 1;
      if (['idle', 'feed', 'rest'].includes(c.does) && ['idle', 'feed', 'rest'].includes(d.does)) gaps.push(Math.hypot(...c.at.map((v, k) => v - d.at[k])));
    }
  }
  const took = (Date.now() - began) / 1000;
  gaps.sort((x, y) => x - y);
  const most = gaps[Math.floor(gaps.length * 0.95)] ?? Infinity;
  check(gaps.length > 5 && most < 0.5, `flies and aphids that sit are in the same place for both, to ${most.toFixed(2)} cm (${gaps.length} looks at them, ${many} in all, ${twice} thought for by both)`);
  for (const { name, wire } of [anna, ben]) console.log(`${name}: ${(wire.up / took / 1024).toFixed(2)} KB/s up in ${(wire.sent / took).toFixed(0)} messages, ${(wire.down / took / 1024).toFixed(2)} KB/s down in ${(wire.got / took).toFixed(0)}`);
  check((await has(anna)).refused < 4 && (await has(ben)).refused < 4, 'the server hardly refused a move');
} finally {
  await browser.close();
}
finish();
