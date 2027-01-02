/**
 * TWO PLAYERS, AND AN ANIMAL THAT ONE OF THEM HAS LEFT 15 m BEHIND (`src/game/own/Waiting.ts`), for real: the game as it is in `src/` in two headless pages, real sockets, and the real host behind them, on this machine, as in `two-controls.mjs`. Anna goes about as it, is herself
 * again 15 m off, and Ben stands beside it.
 *
 *   node scripts/two-left.mjs [out-dir] [species]
 *
 * It ends with an error if it is gone from Ben's picture, isn't where it was, doesn't look hurt when it is, or jumps when it is taken back or Anna is there again.
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(resolve(execSync('npm root -g').toString().trim(), 'playwright'));
}
const { WebSocketServer } = require('ws'), [out = '.scratch/two-left', species = 'wolf-spider'] = process.argv.slice(2), failures = [];
mkdirSync(out, { recursive: true });
const check = (good, words) => {
  console.log(`${good ? 'ok  ' : 'BAD '} ${words}`);
  if (!good) failures.push(words);
};

const server = await createServer({ root: ROOT, configFile: resolve(ROOT, 'vite.config.ts'), cacheDir: resolve(ROOT, '.scratch/vite-webs'), logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const load = (file) => server.ssrLoadModule(`/src/${file}`);
const [{ Host }, { STEP_MS, readFrame }, { insectName }, { cellAt }] = [await load('game/net/Host.ts'), await load('game/net/protocol.ts'), await load('game/life/names.ts'), await load('engine/world/objects/cells.ts')];
const host = new Host(Date.now(), { bornAs: 1 }), sockets = new WebSocketServer({ host: '127.0.0.1', port: 0 });
sockets.on('connection', (socket) => {
  const gone = () => host.disconnect(link, Date.now());
  const link = host.connect({ send: (m) => socket.readyState === 1 && socket.send(m instanceof Uint8Array ? m : JSON.stringify(m)), close: () => { socket.close(); gone(); } }, Date.now());
  socket.on('message', (raw, isBinary) => host.receive(link, readFrame(isBinary ? raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) : raw.toString()), Date.now()));
  socket.on('close', gone);
  socket.on('error', gone);
});
await new Promise((r) => setTimeout(r, 200));
const clock = setInterval(() => host.step(Date.now()), STEP_MS);
const browser = await playwright.chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });

async function joins(name, kind) {
  const page = await (await browser.newContext({ viewport: { width: 932, height: 430 }, deviceScaleFactor: 2, hasTouch: true })).newPage();
  page.on('pageerror', (e) => failures.push(`${name}: ${e}`));
  await page.goto(`${server.resolvedUrls.local[0]}?debug&relay=ws://127.0.0.1:${sockets.address().port}`, { timeout: 180_000 });
  await page.waitForSelector('.menu', { timeout: 120_000 });
  await page.waitForSelector('#cover.is-up', { state: 'detached', timeout: 60_000 });
  await page.evaluate(({ n, k }) => {
    window.dominion.held = true;
    localStorage.setItem('dominion.mine', JSON.stringify({ shadows: 'low', foliage: 'low', view: 'low', water: 'low' }));
    void window.dominion.start({ place: { mode: 'room', room: 'two-left' }, id: `p-${n.toLowerCase()}0001`, name: n, kind: k, look: 'natural', nest: 'n:0' });
  }, { n: name, k: kind });
  await page.waitForFunction(() => window.dominion.playing, null, { timeout: 180_000 });
  return { name, page, member: () => [...host.members.values()].find((m) => m.player === `p-${name.toLowerCase()}0001`) };
}

/** Both play for so many ms by a real clock, without drawing. What there is to see of the animal and of the other one's ant in each frame of a page comes back. */
const plays = ({ page }, ms, id) => page.evaluate(async ({ length, id }) => {
  const d = window.dominion, all = [], end = performance.now() + length;
  for (let last = performance.now(); last < end;) {
    await new Promise((r) => setTimeout(r, 15));
    const t = performance.now();
    d.step(Math.min(0.05, (t - last) / 1000), false);
    last = t;
    const g = d.inside, o = d.link.others()[0], it = id === undefined ? undefined : g.perils.beasts.minds.moved.find((m) => m.name === id);
    if (it !== undefined && o !== undefined) all.push({ t, at: [it.at.wx, it.height, it.at.wz], other: [o.pose.at.wx, o.pose.height, o.pose.at.wz], how: d.link.beasts.rideOf(o.id)?.how ?? null });
  }
  return all;
}, { length: ms, id });
const taps = async ({ page }, css, words) => {
  const b = await page.evaluate(({ css, words }) => {
    const e = [...document.querySelectorAll(css)].find((o) => o.getClientRects().length > 0 && (words === undefined || o.textContent.includes(words)));
    if (e === undefined) return null;
    const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    return e.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
  }, { css, words });
  if (b === null) return false;
  await page.touchscreen.tap(b.x, b.y);
  return true;
};
const shot = async ({ page }, name) => {
  await page.evaluate(() => { if (document.querySelector('#bare') === null) document.head.insertAdjacentHTML('beforeend', '<style id="bare">.hud-queen,.hud-done,.hud-grown,.hud-won{display:none!important}</style>'); });
  await page.evaluate(() => { for (let i = 0; i < 4; i += 1) window.dominion.step(1 / 60, true); });
  await page.screenshot({ path: `${out}/${name}.png`, timeout: 120_000 });
  console.log(`shot ${out}/${name}.png`);
};
try {
  const anna = await joins('Anna', 'worker'), ben = await joins('Ben', 'worker'), both = (ms, id) => Promise.all([plays(anna, ms, id), plays(ben, ms, id)]);
  await both(1000);
  await anna.page.evaluate(() => window.dominion.link.requestSettings({ wildAggression: 0, wildSpiders: 0, wildWorms: 0, wildAphids: 0, wildFlies: 0, allowSkipping: 1 }));
  for (const { page } of [anna, ben]) await page.evaluate(() => window.dominion.link.ask({ ask: 'school', way: 'skip' }));
  await both(1500);
  // Both out in the open: the host is told so behind the phones' backs, as after a journey.
  for (const [who, dx] of [[anna, 0], [ben, 7]]) {
    const { pose } = who.member(), at = await who.page.evaluate((dx) => {
      const g = window.dominion.inside, { nest } = g.home, at = { wx: nest.at.wx + 210 + dx, wz: nest.at.wz + 190 }, { body } = g;
      body.at = { ...body.at, ...at };
      body.height = g.detail.heightAt(body.at) + 0.05;
      Object.assign(body, { mode: 'surface', speed: 0 });
      Object.assign(body.up, { x: 0, y: 1, z: 0 });
      return [body.at.wx, body.height, body.at.wz];
    }, dx);
    for (const p of [pose, who.member().footing]) Object.assign(p, { x: Math.round(at[0] * 512), height: Math.round(at[1] * 512), z: Math.round(at[2] * 512) });
  }
  await both(2500);
  const id = await (async () => {
    const m = anna.member(), at = { wx: m.pose.x / 512 + 3, wz: m.pose.z / 512 + 4 }, { cx, cz } = cellAt(at), ms = host.worldMs(host.steppedAt);
    let best = null;
    for (let n = 0; n < 30; n += 1) {
      const w = host.tamer.options.wild.who(insectName(species, cx, cz, n), host.settings);
      if (w !== null && (best === null || w.size > best.size)) best = w;
    }
    host.tamer.wins(m, best, 1, ms);
    const own = host.tamer.of(m.player).at(-1);
    own.at = { x: at.wx, y: m.pose.height / 512, z: at.wz };
    host.tamer.tell(m.player, [own], ms);
    return own.id;
  })();
  await both(3000, id);
  const gap = async () => {
    const [a, b] = await Promise.all([anna, ben].map(({ page }) => page.evaluate((id) => { const m = window.dominion.inside.perils.beasts.minds.moved.find((o) => o.name === id); return m === undefined ? null : [m.at.wx, m.height, m.at.wz]; }, id)));
    return a === null || b === null ? Infinity : Math.hypot(...a.map((v, i) => v - b[i]));
  };
  const how = (who) => who.page.evaluate((id) => {
    // Whether it is in the picture is only known of a frame that is drawn.
    for (let i = 0; i < 3; i += 1) window.dominion.step(1 / 60, true);
    const g = window.dominion.inside, { link } = window.dominion, m = g.perils.beasts.minds.moved.find((o) => o.name === id), mesh = g.perils.beasts.quarry.meshOf(id), mine = [...g.companions.all.values()].find((o) => o.name === id) ?? null;
    return { at: m === undefined ? null : [m.at.wx, m.height, m.at.wz], act: m?.act, drawn: mesh !== null, seen: link.beasts.ownOf(id), mine: mine === null ? null : { far: Math.hypot(mine.at.wx - g.body.at.wx, mine.at.wz - g.body.at.wz), isLeft: mine.isLeft, awake: mine.isAwake }, notice: document.querySelector('.hud-alert')?.textContent ?? '' };
  }, id);
  const off = (a, b) => (a === null || b === null ? Infinity : Math.hypot(...a.map((v, i) => v - b[i])));
  const stands = async (who, cm) => {
    const at = await who.page.evaluate(({ id, cm }) => {
      const g = window.dominion.inside, c = [...g.companions.all.values()].find((o) => o.name === id) ?? g.perils.beasts.minds.moved.find((o) => o.name === id), { body } = g;
      body.at = { ...body.at, wx: c.at.wx - cm, wz: c.at.wz - 3 };
      body.height = g.detail.heightAt(body.at) + 0.05;
      Object.assign(body, { mode: 'surface', speed: 0 });
      Object.assign(body.up, { x: 0, y: 1, z: 0 });
      Object.assign(body.forward, { x: 0.92, y: 0, z: 0.39 });
      g.camera.startAfresh();
      return [body.at.wx, body.height, body.at.wz];
    }, { id, cm });
    for (const p of [who.member().pose, who.member().footing]) Object.assign(p, { x: Math.round(at[0] * 512), height: Math.round(at[1] * 512), z: Math.round(at[2] * 512) });
  };
  await anna.page.evaluate((id) => window.dominion.inside.getsOn(id, 'steer'), id);
  await both(900, id);
  await stands(ben, 7);
  await stands(anna, 1500);
  await both(2500, id);
  const before = await how(ben);
  check(before.drawn, 'Anna goes about as it, and Ben stands beside it and sees it');
  check(await taps(anna, '[data-button="act"]', 'Back to ant'), 'her ant is 15 m off, and she taps Back to ant');
  // On a busy machine the pages get on slowly, so it is waited for. And it is asked right after both were at it: a page that is being looked at says nothing meanwhile.
  const until = async (is, tries = 12) => {
    for (let i = 0; i < tries; i += 1) {
      await both(1500, id);
      if (await is()) return true;
    }
    return false;
  };
  const walks = await until(() => host.herd.walkerOf(id) === ben.member().id);
  await both(1500, id);
  const left = await how(ben), hers = await how(anna);
  check(hers.mine !== null && hers.mine.isLeft && !hers.mine.awake && hers.mine.far > 1400, `it waits ${(hers.mine?.far / 100).toFixed(1)} m from her, and she reads “${hers.notice}”`);
  check(left.drawn && off(left.at, before.at) < 1, `Ben sees it stand where it stood (${off(left.at, before.at).toFixed(2)} cm off, in his picture: ${left.drawn})`);
  check(walks && host.waiting.has(id), `and his phone walks it, as long as it waits (${left.act})`);
  await shot(ben, 'ben-sees-it-wait');
  const { health } = host.tamer.find(id).life;
  host.tamer.struck(id, 120, host.worldMs(host.steppedAt));
  await both(1500, id);
  const hurt = await how(ben), is = host.tamer.find(id).life.health;
  check(is < health && hurt.drawn && Math.abs(hurt.seen.left - is) < 0.02, `something hurts it: ${(is * 100).toFixed(0)} % left, and ${(hurt.seen.left * 100).toFixed(0)} % for Ben`);
  check(off(hurt.at, before.at) < 3, 'and it is still there');
  await shot(ben, 'ben-sees-it-hurt');
  // Anna comes to it again.
  await stands(anna, 300);
  const free = host.tamer.find(id).size * 30;
  let most = 0, gone = 0;
  const [own, seen] = await both(12_000, id);
  for (let i = 1; i < seen.length; i += 1) most = Math.max(most, off(seen[i].at, seen[i - 1].at) - (free * (seen[i].t - seen[i - 1].t)) / 1000);
  // Where it jumped, for each of them: when, how long the frame was, from where to where (cm from where it stood), and how long it had stood still before.
  for (const [name, all] of [['Anna', own], ['Ben', seen]]) for (let i = 1, still = 0; i < all.length; i += 1) {
    const d = off(all[i].at, all[i - 1].at), dt = all[i].t - all[i - 1].t;
    if (d - (free * dt) / 1000 > 2) console.log(`     ${name}: after ${((all[i].t - all[0].t) / 1000).toFixed(2)} s, in ${dt.toFixed(0)} ms, ${d.toFixed(1)} cm, from ${off(all[i - 1].at, before.at).toFixed(0)} to ${off(all[i].at, before.at).toFixed(0)} cm, still for ${(still / 1000).toFixed(1)} s before`);
    still = d < 0.02 ? still + dt : 0;
  }
  // It may have gone out of his picture, but not out of the world.
  gone = (await how(ben)).at === null ? 1 : 0;
  const comes = await until(async () => host.herd.walkerOf(id) === anna.member().id && await anna.page.evaluate((id) => { const g = window.dominion.inside, c = g.companions.find(id); return c !== null && Math.hypot(c.at.wx - g.body.at.wx, c.at.wz - g.body.at.wz) < 60; }, id), 30), again = await how(anna);
  check(gone === 0 && most < 3, `she is 3 m from it: for Ben it goes on from there, nowhere more than ${most.toFixed(2)} cm farther from one frame to the next than it can walk in that time`);
  check(comes && again.mine?.awake === true, `and it comes to her, ${again.mine?.far.toFixed(0)} cm off by now, walked by her phone`);
  // Lent to Ben, and taken back from afar.
  await anna.page.evaluate(({ id, ben: b }) => { for (const what of ['steer', 'command']) window.dominion.link.ask({ ask: 'shares', who: id, what, whom: [b] }); }, { id, ben: ben.member().id });
  await both(900, id);
  await ben.page.evaluate((id) => window.dominion.inside.saddle.asks(id, 'steer'), id);
  await both(1500, id);
  check(host.reins.of(ben.member().id)?.on === id, 'she lets Ben control it');
  await stands(anna, 1500);
  await both(1500, id);
  const his = await how(ben);
  await anna.page.evaluate((id) => { for (const what of ['steer', 'command']) window.dominion.link.ask({ ask: 'shares', who: id, what, whom: [] }); }, id);
  await both(3000, id);
  const back = await how(ben), told = await how(anna);
  check(host.reins.list().length === 0 && back.at !== null && off(back.at, his.at) < 2, `15 m away she takes it back: it is where Ben had it, ${off(back.at, his.at).toFixed(2)} cm off`);
  check(told.mine?.far > 1400 && /waits where it is/.test(told.notice), `and she reads “${told.notice}”`);
  await shot(anna, 'anna-is-told');
  for (const { page, name } of [anna, ben]) check(await page.evaluate(() => window.dominion.link.status.state === 'online' || window.dominion.link.status.state === 'live'), `${name} is still connected`);
} catch (e) {
  failures.push(String(e.stack ?? e).slice(0, 2000));
} finally {
  await browser.close();
  clearInterval(clock);
  sockets.close();
  await server.close();
}
console.log(failures.length === 0 ? 'ALL GOOD' : `PROBLEMS:\n${failures.join('\n')}`);
process.exit(failures.length === 0 ? 0 : 1);
