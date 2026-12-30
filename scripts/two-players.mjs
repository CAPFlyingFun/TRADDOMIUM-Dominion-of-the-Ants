/**
 * TWO PLAYERS IN ONE ROOM, for real: the built game in two headless pages, and
 * the real server running on this machine. Both begin in the tutorial anthill,
 * and go out when the room's maker has allowed it. One ant walks; the other page
 * has to see her where she is, and both travel to another region and back. Starts
 * and stops everything itself.
 *
 *   npm run relay:try                     builds the game first
 *   node scripts/two-players.mjs [out-dir] [--no-build] [--restart] [--travel]
 *
 * --restart also stops the server in the middle and starts it again: both
 * phones should find their own way back to the same places. --travel ends it
 * when both have been to another region and are home again.
 *
 * Ends with an error if anything a player would notice is wrong.
 */
import { createRequire } from 'node:module';
import { execSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { crawlOut, reachOut } from './crawl.mjs';

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(resolve(execSync('npm root -g').toString().trim(), 'playwright'));
}

const args = process.argv.slice(2);
const has = (name) => args.includes(`--${name}`);
const outDir = args.find((a) => !a.startsWith('--')) ?? '.scratch/two-players';
mkdirSync(outDir, { recursive: true });
const kept = mkdtempSync(join(tmpdir(), 'dominion-relay-'));
// Not just any: nothing opens a page at 5060, 5061 or 6000.
const base = 4300 + Math.floor(Math.random() * 400);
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
  const child = start('npx', ['wrangler', 'dev', '--config', 'worker/wrangler.toml', '--local', '--ip', '127.0.0.1', '--port', String(relayPort), '--persist-to', kept]);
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

/** Turn the camera, by dragging as a player would, until the other ant is in the middle of the screen. */
async function face({ page }) {
  const where = () => page.evaluate(() => {
    const d = window.dominion;
    d.step(1 / 60, false);
    const seen = d.link.others()[0].pose.at;
    const body = d.inside.body;
    // Her bearing from our ant, against the way our camera looks.
    const cam = d.inside.passes.near;
    const m = cam.matrixWorld.elements;
    const look = Math.atan2(-m[8], -m[10]);
    const to = Math.atan2(seen.wx - body.at.wx, seen.wz - body.at.wz);
    return Math.atan2(Math.sin(to - look), Math.cos(to - look));
  });
  let gain = -160;
  let off = await where();
  for (let i = 0; i < 12 && Math.abs(off) > 0.03; i++) {
    const drag = Math.max(-300, Math.min(300, off * gain));
    await page.mouse.move(560, 120);
    await page.mouse.down();
    await page.mouse.move(560 + drag / 2, 120);
    await page.mouse.move(560 + drag, 120);
    await page.mouse.up();
    const next = await where();
    // Learn how far a drag turns, in case the controls have been tuned.
    const turned = Math.atan2(Math.sin(off - next), Math.cos(off - next));
    if (Math.abs(turned) > 0.02) gain = Math.max(-600, Math.min(600, drag / turned));
    off = next;
  }
  return off;
}

const shot = async ({ page }, name) => {
  await page.evaluate(() => window.dominion.step(1 / 60, true));
  await page.screenshot({ path: `${outDir}/${name}.png`, timeout: 120_000 });
  console.log(`shot ${outDir}/${name}.png`);
};

const hyp = Math.hypot;
const gapOf = (a, b) => hyp(a[1] - b[1], a[2] - b[2], a[3] - b[3]);
/** How far each seen place is from the path really walked, and how long before that moment she was there. */
function compare(seen, truth) {
  const cm = [];
  const ago = [];
  for (const s of seen) {
    let best = Infinity;
    let when = 0;
    for (let i = 1; i < truth.length; i++) {
      const a = truth[i - 1];
      const b = truth[i];
      if (a[0] > s[0]) break;
      const d = [b[1] - a[1], b[2] - a[2], b[3] - a[3]];
      const len2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
      const f = len2 < 1e-12 ? 0 : Math.min(1, Math.max(0, ((s[1] - a[1]) * d[0] + (s[2] - a[2]) * d[1] + (s[3] - a[3]) * d[2]) / len2));
      const gap = hyp(s[1] - a[1] - d[0] * f, s[2] - a[2] - d[1] * f, s[3] - a[3] - d[2] * f);
      if (gap <= best) {
        best = gap;
        when = s[0] - a[0] - (b[0] - a[0]) * f;
      }
    }
    cm.push(best);
    ago.push(when);
  }
  const top = (list) => [...list].sort((x, y) => x - y)[Math.floor(list.length * 0.95)] ?? NaN;
  return { cm: top(cm), ago: top(ago), worst: Math.max(...cm) };
}

try {
  const anna = await join_('Anna', 'worker');
  const ben = await join_('Ben', 'soldier');
  let [a, b] = await Promise.all([play(anna, 1500), play(ben, 1500)]);
  console.log('Anna', JSON.stringify(a.status), 'Ben', JSON.stringify(b.status));
  check(a.status.state === 'online' && b.status.state === 'online' && b.status.players === 2, 'both are in the room and each counts two people');
  check(b.other.length > 0 && a.other.length > 0, 'each can see the other');
  check(gapOf(a.mine.at(-1), b.mine.at(-1)) > 1, `they arrived ${gapOf(a.mine.at(-1), b.mine.at(-1)).toFixed(1)} cm apart`);

  // As everybody who is new they are in the tutorial anthill, with the grown ants of that nest, and nobody can skip it unless the room says so.
  const lives = ({ page }) => page.evaluate(() => {
    const { link, inside } = window.dominion, { body, home, colony } = inside;
    return { school: link.profile.school.state, how: link.profile.school.how, nest: home.site.name, in: home.hasIn(body), place: document.querySelector('.hud-place').textContent, open: link.profile.quests.filter((q) => q.status === 'open').map((q) => q.id), mates: link.matesAbout().length + colony.ants().length, regions: Object.keys(link.regions).length, down: inside.life.down };
  });
  const wants = ({ page }, way) => page.evaluate((w) => {
    const { link } = window.dominion;
    window.told = [];
    link.onNo((words) => window.told.push(words));
    link.ask({ ask: 'school', way: w });
  }, way);
  await Promise.all([play(anna, 2500), play(ben, 2500)]);
  let [one, two] = [await lives(anna), await lives(ben)];
  check(one.school === 'in' && two.school === 'in' && one.nest === 'n:1' && two.nest === 'n:1' && one.in && two.in, `both begin in the tutorial anthill: "${one.place}"`);
  check(one.open.join() === 'first-steps' && two.open.join() === 'first-steps', 'and each has her first lesson');
  check(one.mates === 4 && two.mates === 4, `each sees the grown ants of that nest: ${one.mates} and ${two.mates}`);
  check(one.regions === 0, 'and neither of them counts in any region');
  await face(ben);
  await shot(ben, 'ben-sees-anna-in-the-tutorial-anthill');
  await wants(ben, 'skip');
  await Promise.all([play(anna, 700), play(ben, 700)]);
  const refused = await ben.page.evaluate(() => window.told.join());
  two = await lives(ben);
  check(two.school === 'in' && refused !== '', `Ben can’t skip it: "${refused}"`);
  await anna.page.evaluate(() => window.dominion.link.requestSettings({ allowSkipping: 1 }));
  await Promise.all([play(anna, 700), play(ben, 700)]);
  await Promise.all([wants(anna, 'skip'), wants(ben, 'skip')]);
  for (let i = 0; i < 40 && (i < 3 || (await lives(anna)).down || (await lives(ben)).down); i++) await Promise.all([play(anna, 500), play(ben, 500)]);
  [a, b] = await Promise.all([play(anna, 1500), play(ben, 1500)]);
  [one, two] = [await lives(anna), await lives(ben)];
  check(one.how === 'skipped' && two.how === 'skipped' && one.nest === 'n:0' && two.nest === 'n:0' && one.in && two.in, 'Anna’s room allows it now, and both come out in the first nest');
  check(a.status.refused === 0 && b.status.refused === 0, 'with nothing refused');
  check(gapOf(b.other.at(-1), a.mine.at(-1)) < 0.05 && gapOf(a.mine.at(-1), b.mine.at(-1)) > 0.5, `${gapOf(a.mine.at(-1), b.mine.at(-1)).toFixed(1)} cm from each other, and Ben sees Anna where she is`);
  // Whoever has just come from somewhere has to wait for twenty seconds before she travels on.
  await Promise.all([play(anna, 19_000), play(ben, 19_000)]);

  // What each of them has in her jaws or sees lying about. What a nestmate has in hers is nothing to do with them.
  const things = ({ page }) => page.evaluate(() => {
    const { loads, detail } = window.dominion.inside, spots = {};
    for (const c of loads.carried.values()) if (!c.members[0].id.startsWith('c:')) spots[c.load.name] = { who: c.members[0].id, hands: c.members.length, way: c.way, at: [c.place.wx, c.place.height, c.place.wz], drawn: c.drawn };
    for (const l of detail.lying.lying.values()) spots[l.load.name] ??= { at: [l.at.wx, l.at.height, l.at.wz] };
    return { state: loads.state, near: loads.found?.load.name, spots };
  });
  /** The name of what a player has in her jaws. */
  const held = ({ spots }) => Object.entries(spots).find(([, t]) => t.who !== undefined)?.[0];
  const both = async (ms) => {
    await Promise.all([play(anna, ms), play(ben, ms)]);
    return [await things(anna), await things(ben)];
  };
  let hers, his;

  /** From the nest to another region and back: one of them after the other, with her jaws full, and with the connection gone in the middle. */
  async function travelling() {
    const { beacons } = JSON.parse(readFileSync('src/game/data/beacons.json', 'utf8')), main = (region) => beacons.find((p) => p.name === `b:${region}.0`);
    // One of those next door, which they have heard of. Without any the beacon on their own beach will do.
    const there = ['kapaa', 'nounou', 'makaleha', 'kealia-forest'].map(main).find((p) => p !== undefined) ?? main('kealia'), abroad = there.region !== 'kealia';
    const ask = ({ page }, to) => page.evaluate((name) => {
      const { link } = window.dominion;
      if (window.said === undefined) {
        window.said = [];
        link.onNo((words) => window.said.push(words));
      }
      window.said.length = 0;
      link.ask({ ask: 'travel', to: name });
    }, to);
    const said = ({ page }) => page.evaluate(() => window.said);
    const onHerWay = ({ page }) => page.evaluate(() => window.dominion.inside.life.down);
    /** Until she is there, or a minute at the most. */
    const until = async (who) => {
      let seconds = 0;
      for (; seconds < 60 && (seconds < 1 || await onHerWay(who)); seconds += 0.5) await Promise.all([play(anna, 500), play(ben, 500)]);
      return seconds;
    };
    const off = (spot) => Math.hypot(spot[1] - there.wx, spot[3] - there.wz);
    const inNest = ({ page }) => page.evaluate(() => window.dominion.inside.home.hasIn(window.dominion.inside.body));
    const regions = ({ page }) => page.evaluate(() => window.dominion.link.regions);

    await Promise.all([play(anna, 1200), play(ben, 1200)]);
    await ask(ben, there.name);
    let took = await until(ben), [a, b] = await Promise.all([play(anna, 6000), play(ben, 6000)]);
    check(!await onHerWay(ben) && off(b.mine.at(-1)) > 7 && off(b.mine.at(-1)) < 26, `Ben travels to ${there.name} in ${took} s and stands ${off(b.mine.at(-1)).toFixed(1)} cm from it`);
    if (abroad) {
      check(a.other.length === 0 && b.other.length === 0, 'they are in different regions, and neither sees the other');
      const [one, two] = [await regions(anna), await regions(ben)];
      check(one.kealia === 1 && one[there.region] === 1 && JSON.stringify(one) === JSON.stringify(two), `both know how many are where: ${JSON.stringify(one)}`);
    } else console.log('skip there is no beacon in another region yet: both stay in this one');

    await ask(anna, there.name);
    took = await until(anna);
    [a, b] = await Promise.all([play(anna, 1500), play(ben, 1500)]);
    check(off(a.mine.at(-1)) < 26 && gapOf(a.mine.at(-1), b.mine.at(-1)) > 1, `Anna follows in ${took} s and stands ${gapOf(a.mine.at(-1), b.mine.at(-1)).toFixed(1)} cm from him`);
    check(gapOf(b.other.at(-1), a.mine.at(-1)) < 0.05 && gapOf(a.other.at(-1), b.mine.at(-1)) < 0.05, 'and each sees the other where she is');
    check(a.status.refused === 0 && b.status.refused === 0, 'the server refused nothing');
    await shot(anna, 'anna-at-the-beacon');
    await face(ben);
    await shot(ben, 'ben-sees-anna-there');

    await findSomething();
    await anna.page.keyboard.press('KeyG');
    [hers, his] = await both(1500);
    const name = held(his);
    check(hers.state === 'full' && name !== undefined, `Anna takes ${name}, and Ben sees her with it`);
    await ask(anna, 'n:0');
    [a, b] = await Promise.all([play(anna, 1500), play(ben, 1500)]);
    const [words] = await said(anna);
    check(words === 'Put down what you’re carrying first' && off(a.mine.at(-1)) < 60, `with that in her jaws she can’t go home: "${words}"`);
    await anna.page.keyboard.press('KeyG');
    [hers, his] = await both(1500);
    check(hers.state !== 'full' && his.spots[name]?.who === undefined, 'she puts it down');

    // Twenty seconds after she came she may go again. Her connection breaks just as she does.
    await Promise.all([play(anna, 18_000), play(ben, 18_000)]);
    await anna.page.evaluate(() => {
      const { link } = window.dominion;
      window.broken = link.wire;
      window.toldBy = null;
      link.onWake(() => { window.toldBy = link.wire; });
      // In one breath: whatever the server answers finds nobody there.
      link.ask({ ask: 'travel', to: 'n:0' });
      link.wire.socket.close();
    });
    for (let i = 0; i < 60 && await anna.page.evaluate(() => window.toldBy === null); i++) await Promise.all([play(anna, 500), play(ben, 500)]);
    await until(anna);
    [a, b] = await Promise.all([play(anna, 1500), play(ben, 1500)]);
    const anew = await anna.page.evaluate(() => window.toldBy !== null && window.toldBy !== window.broken);
    check(anew && a.status.state === 'online', 'her connection breaks as she sets off for home, and only the next one tells her where she is');
    check(await inNest(anna) && a.status.refused === 0, 'and she comes out in her nest, with nothing refused');
    if (abroad) check(b.other.length === 0, 'Ben no longer sees her');
    await shot(anna, 'anna-home-again');
    await ask(ben, 'n:0');
    await until(ben);
    [a, b] = await Promise.all([play(anna, 1500), play(ben, 1500)]);
    check(await inNest(ben) && gapOf(b.other.at(-1), a.mine.at(-1)) < 0.05, 'he follows her home, and sees her there');
  }

  /** One of them walks up to the nearest thing she can take, or to that of this name. As far as it is, however slowly the pictures come. */
  const goesTo = async ({ page }, name) => {
    await page.evaluate(reachOut, { name });
    for (let i = 0; i < 160 && !await page.evaluate(() => window.reacher.over); i++) await both(250);
    await page.evaluate(() => { window.reacher.over = true; });
    await both(100);
  };
  /** Anna goes on until there is something she can take. */
  const findSomething = async () => {
    [hers, his] = await both(200);
    if (hers.state === 'ready') return;
    await goesTo(anna, null);
    [hers, his] = await both(300);
  };

  await travelling();
  if (has('travel')) finish();

  // Out of the nest they were born in: Ben waits inside the mouth until Anna is out, then he follows. Both have only just hatched and are slower and weaker than a grown ant.
  const inNest = ({ page }) => page.evaluate(() => window.dominion.inside.home.inside);
  check(await inNest(anna) && await inNest(ben), 'both begin in the nest');
  const crawling = (who) => who.page.evaluate(() => window.crawler?.over === false);
  await anna.page.evaluate(crawlOut, { aside: 0 });
  let seenGap = 0;
  for (let i = 0; i < 28 && await crawling(anna); i++) {
    const [x, y] = await Promise.all([play(anna, 1000), play(ben, 1000)]);
    // What Ben sees at the start of a stretch she walked before it.
    seenGap = Math.max(seenGap, compare(y.other.filter((o) => o[0] > x.mine[0][0] + 400), x.mine).worst);
  }
  check(!await crawling(anna) && !await inNest(anna), 'Anna crawled out by herself');
  check(seenGap < 0.6, `and Ben saw her on her way, never more than ${seenGap.toFixed(2)} cm off it`);
  await ben.page.evaluate(crawlOut, { aside: 7 });
  let warned = '';
  for (let i = 0; i < 40 && await crawling(ben); i++) {
    await Promise.all([play(anna, 700), play(ben, 700)]);
    warned ||= await ben.page.evaluate(() => /(Somebody is|\d+ players are) close outside/.exec(document.body.innerText)?.[0] ?? '');
  }
  check(!await crawling(ben) && !await inNest(ben), 'and Ben after her');
  check(warned === 'Somebody is close outside', `on his way out he was told: "${warned}"`);

  // Anna runs off for four seconds.
  await anna.page.evaluate(() => window.dominion.inside.mine.change({ pace: 'rush' }));
  await anna.page.keyboard.down('KeyW');
  [a, b] = await Promise.all([play(anna, 4000), play(ben, 4000)]);
  await anna.page.keyboard.up('KeyW');
  const walked = gapOf(a.mine[0], a.mine.at(-1));
  const moving = b.other.filter((s) => s[0] > a.mine[0][0] + 700 && s[0] < a.mine.at(-1)[0]);
  const run = compare(moving, a.mine);
  console.log(`Anna covered ${walked.toFixed(1)} cm in ${a.frames} frames; Ben's page played ${b.frames} frames`);
  check(walked > 20, 'Anna really moved');
  check(run.cm < 0.5, `Ben sees her within ${run.cm.toFixed(3)} cm of her path (95% of frames; worst ${run.worst.toFixed(3)} cm)`);
  check(run.ago < 400, `and no more than ${run.ago.toFixed(0)} ms behind her`);
  check(a.status.refused === 0, 'the server refused none of it');

  [a, b] = await Promise.all([play(anna, 1500), play(ben, 1500)]);
  check(gapOf(b.other.at(-1), a.mine.at(-1)) < 0.05, `when she stops, Ben has her ${gapOf(b.other.at(-1), a.mine.at(-1)).toFixed(4)} cm from the truth`);

  if (has('restart')) {
    stop(relay);
    await pause(500);
    [a, b] = await Promise.all([play(anna, 2000), play(ben, 2000)]);
    check(a.status.state === 'reconnecting', `with the server gone, Anna's phone says "${a.status.state}"`);
    relay = await startRelay();
    [a, b] = await Promise.all([play(anna, 7000), play(ben, 7000)]);
    console.log('Anna', JSON.stringify(a.status), 'Ben', JSON.stringify(b.status));
    check(a.status.state === 'online' && b.status.state === 'online' && b.status.players === 2, 'the server is back and so are both of them');
    check(a.status.refused === 0 && gapOf(b.other.at(-1), a.mine.at(-1)) < 0.05, 'in the same places as before');
  }

  // A jump no ant could make. The server must put her back, and Ben must never see it.
  const from = a.mine.at(-1);
  await anna.page.evaluate(() => {
    const body = window.dominion.inside.body;
    body.at = { wx: body.at.wx + 500, wz: body.at.wz };
  });
  [a, b] = await Promise.all([play(anna, 1500), play(ben, 1500)]);
  check(a.status.refused > 0 && Math.hypot(a.mine.at(-1)[1] - from[1], a.mine.at(-1)[3] - from[3]) < 1, 'a five metre jump is refused and Anna is put back');
  check(Math.max(...b.other.map((s) => gapOf(s, from))) < 1, 'and Ben never saw it');

  // Back to Ben, and stop just beside him for a picture.
  await face(anna);
  await anna.page.keyboard.down('KeyW');
  for (let i = 0; i < 60; i++) {
    [a, b] = await Promise.all([play(anna, 150), play(ben, 150)]);
    if (gapOf(a.mine.at(-1), b.mine.at(-1)) < 2.6) break;
  }
  await anna.page.keyboard.up('KeyW');
  await Promise.all([play(anna, 1000), play(ben, 1000)]);
  await face(ben);
  await shot(ben, 'ben-sees-anna');
  await face(anna);
  await shot(anna, 'anna-sees-ben');

  // Anna picks something up, holds it, puts it down, and picks it up again. Where is it for each of them?
  const same = (name) => (hers.spots[name] !== undefined && his.spots[name] !== undefined ? hyp(...hers.spots[name].at.map((v, i) => v - his.spots[name].at[i])) : Infinity);
  await findSomething();
  check(hers.state === 'ready', 'Anna finds something she can take');
  await anna.page.keyboard.press('KeyG');
  [hers, his] = await both(1500);
  const name = held(hers);
  check(hers.state === 'full' && his.spots[name]?.who !== undefined && his.spots[name].drawn, `Anna has ${name}, and Ben sees her with it`);
  check(same(name) < 0.12, `in the same place to ${same(name).toFixed(3)} cm`);
  await shot(ben, 'ben-sees-anna-carry');
  await anna.page.keyboard.press('KeyG');
  [hers, his] = await both(1500);
  check(hers.state !== 'full' && his.spots[name]?.who === undefined && same(name) < 0.01, `put down, it lies in the same place for both to ${same(name).toFixed(4)} cm`);
  await shot(ben, 'ben-sees-it-lie');
  // A long seed comes to lie a step ahead of her.
  await findSomething();
  await anna.page.keyboard.press('KeyG');
  // On a busy computer the server's word can take longer than the frames that are played meanwhile.
  for (let i = 0; i < 6; i += 1) {
    [hers, his] = await both(1200);
    if (hers.state === 'full' && held(his) === held(hers)) break;
  }
  check(hers.state === 'full' && held(hers) !== undefined && held(his) === held(hers), 'and she takes it up again');

  // Ben comes and takes hold of it too: they carry it between them, Anna steers, and Ben goes along without touching a key.
  await face(ben);
  const shared = held(hers);
  await goesTo(ben, shared);
  [hers, his] = await both(300);
  check(his.near === shared, 'Ben finds he can help Anna with it');
  await ben.page.keyboard.press('KeyG');
  [hers, his] = await both(1500);
  const team = (t) => t.spots[shared]?.hands === 2 && t.spots[shared].way === 'team';
  check(team(hers) && team(his) && hers.spots[shared].who === his.spots[shared].who, 'both of them have it, and Anna steers');
  check(hyp(...hers.spots[shared].at.map((v, i) => v - his.spots[shared].at[i])) < 0.12, 'and it is in the same place for both');
  await shot(ben, 'ben-helps-anna');
  await shot(anna, 'anna-helped-by-ben');
  await anna.page.keyboard.down('KeyS');
  [a, b] = await Promise.all([play(anna, 1500), play(ben, 1500)]);
  await shot(ben, 'ben-taken-along');
  await anna.page.keyboard.up('KeyS');
  [hers, his] = await both(1200);
  const went = gapOf(b.mine[0], b.mine.at(-1)), reach = await ben.page.evaluate((n) => {
    const { loads, body } = window.dominion.inside, c = loads.carried.get(n);
    return Math.hypot(c.place.wx - body.at.wx, c.place.wz - body.at.wz) - c.load.size;
  }, shared);
  check(went > 0.8 && reach < 0.6, `Anna walks and Ben goes along, ${went.toFixed(1)} cm, still holding on`);
  check(a.status.refused === b.status.refused || b.status.refused === 0, 'and the server lets him');
  check(hyp(...hers.spots[shared].at.map((v, i) => v - his.spots[shared].at[i])) < 0.12, 'it is still in the same place for both');
  await anna.page.keyboard.press('KeyG');
  [hers, his] = await both(1200);
  check(hers.state !== 'full' && his.state === 'full' && his.spots[shared].way === 'jaws' && hers.spots[shared]?.who === his.spots[shared].who, 'she lets go, and Ben has it to himself');
  await ben.page.keyboard.press('KeyG');
  await both(1000);
  await findSomething();
  await anna.page.keyboard.press('KeyG');
  [hers, his] = await both(1200);
  check(hers.state === 'full', 'he puts it down, and Anna takes something again');

  // Anna leaves by the door; Ben is alone straight away.
  const last = held(hers);
  await anna.page.evaluate(() => window.dominion.leave());
  b = await play(ben, 800);
  his = await things(ben);
  check(last !== undefined && his.spots[last] !== undefined && his.spots[last].who === undefined, 'what she had in her jaws lies where she stood');
  check(b.status.players === 1 && b.other.at(-1)?.[0] !== b.mine.at(-1)[0], 'when Anna leaves, she is gone from Ben’s world');
} finally {
  await browser.close();
}
finish();
