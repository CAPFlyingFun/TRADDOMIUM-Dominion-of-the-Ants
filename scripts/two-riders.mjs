/**
 * TWO PLAYERS AND ONE ANIMAL TO RIDE, for real: the game as it is in `src/` in two headless pages, real sockets, and the real host behind them, on this machine (`worker/src/Room.ts` does the same around it). Out in the open from the start, and with a tame animal of the first one's beside her,
 * so that nobody has to win one over first. Everything after that goes the way of any other: buttons are tapped, and the stick is a key.
 *
 *   node scripts/two-riders.mjs [out-dir] [species]
 *
 * It ends with an error if anything a player would notice is wrong: she isn't on its back for the other one, it isn't in the same place for both, somebody can get on who may not, or is still on it when that is taken back.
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
const { WebSocketServer } = require('ws'), [out = '.scratch/two-riders', species = 'wolf-spider'] = process.argv.slice(2), failures = [];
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
    void window.dominion.start({ place: { mode: 'room', room: 'two-ants' }, id: `p-${n.toLowerCase()}0001`, name: n, kind: k, look: 'natural', nest: 'n:0' });
  }, { n: name, k: kind });
  await page.waitForFunction(() => window.dominion.playing, null, { timeout: 180_000 });
  return { name, page, member: () => [...host.members.values()].find((m) => m.player === `p-${name.toLowerCase()}0001`) };
}

/** Both play for so many ms by a real clock, without drawing. What `sees` says of each frame of a page comes back. */
const plays = ({ page }, ms, id) => page.evaluate(async ({ length, id }) => {
  const d = window.dominion, all = [], end = performance.now() + length, seat = { at: { x: 0, y: 0, z: 0 }, x: { x: 0, y: 0, z: 0 }, y: { x: 0, y: 0, z: 0 }, z: { x: 0, y: 0, z: 0 }, r: 0 };
  for (let last = performance.now(); last < end;) {
    await new Promise((r) => setTimeout(r, 15));
    const t = performance.now();
    d.step(Math.min(0.05, (t - last) / 1000), false);
    last = t;
    const g = d.inside, o = d.link.others()[0], drawn = o === undefined ? undefined : g.others.get(o.id), it = id === undefined ? undefined : g.perils.beasts.minds.moved.find((m) => m.name === id), has = it !== undefined && g.perils.beasts.quarry.saddleOf(id, seat);
    if (has && drawn !== undefined) {
      const w = g.body.at, p = drawn.view.group.position, me = g.me.group.position;
      // Hers and the other one's place, both from where I am drawn: that is the same frame for all.
      all.push({ at: [it.at.wx, it.height, it.at.wz], off: Math.hypot(p.x - me.x - (seat.at.x - w.wx), p.y - me.y - (seat.at.y - g.body.height), p.z - me.z - (seat.at.z - w.wz)), shown: drawn.view.group.visible, rides: d.link.beasts.rideOf(o.id) !== null });
    }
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
  await page.evaluate(() => { for (let i = 0; i < 4; i += 1) window.dominion.step(1 / 60, true); });
  await page.screenshot({ path: `${out}/${name}.png`, timeout: 120_000 });
  console.log(`shot ${out}/${name}.png`);
};
/** Where the camera of that page looks from, for one picture: so many cm to the side of the animal, above her seat and behind it. */
const views = ({ page }, id, side, up, back) => page.evaluate(({ id, side, up, back }) => {
  const g = window.dominion.inside, v = () => ({ x: 0, y: 0, z: 0 }), seat = { at: v(), x: v(), y: v(), z: v(), r: 0 }, me = g.me.group.position, { near } = g.passes;
  g.perils.beasts.quarry.saddleOf(id, seat);
  const l = Math.hypot(seat.z.x, seat.z.z), f = { x: seat.z.x / l, z: seat.z.z / l }, x = me.x + seat.at.x - g.body.at.wx, y = me.y + seat.at.y - g.body.height, z = me.z + seat.at.z - g.body.at.wz;
  near.position.set(x + f.z * side - f.x * back, y + up, z - f.x * side - f.z * back);
  near.up.set(0, 1, 0);
  near.lookAt(x, y, z);
  near.updateMatrixWorld();
  for (const e of document.querySelectorAll('#ui, .hud, .thumbs')) e.style.visibility = 'hidden';
  g.render();
}, { id, side, up, back });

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
  check(await gap() < 1, `it stands beside her, and for both in the same place: ${(await gap()).toFixed(2)} cm`);
  const rides = (who, how = 'ride') => who.page.evaluate(({ id, how }) => window.dominion.inside.getsOn(id, how), { id, how }), on = (who) => { const r = host.reins.of(who.member().id); return r === null ? null : r.how; };

  await rides(anna);
  await both(900, id);
  check(on(anna) === 'ride', 'Anna is on it');
  await anna.page.keyboard.down('KeyW');
  const refused = host.stats.refused, [, seen] = await both(6000, id), late = seen.slice(5);
  const moved = Math.hypot(late.at(-1).at[0] - late[0].at[0], late.at(-1).at[2] - late[0].at[2]), near = late.filter(({ shown }) => shown), worst = Math.max(...near.map(({ off }) => off));
  check(moved > 20, `Ben sees it go ${moved.toFixed(0)} cm in 6 s, over ${late.length} frames`);
  // An ant is too small to be drawn from more than half a meter off, whatever she sits on.
  check(late.every(({ rides: r }) => r) && near.length > 60 && worst < 0.05, `and Anna on its back in all ${near.length} in which she is near enough to be drawn, never more than ${worst.toFixed(3)} cm from her seat`);
  let jump = 0;
  for (let i = 1; i < late.length; i += 1) jump = Math.max(jump, Math.hypot(...late[i].at.map((v, k) => v - late[i - 1].at[k])));
  console.log(`     the farthest it goes there from one frame to the next: ${jump.toFixed(2)} cm`);
  check(host.stats.refused === refused, 'the host has put nobody back');
  await anna.page.keyboard.up('KeyW');
  await both(1200, id);
  check(await gap() < 0.5, `when it stands it is in the same place for both: ${(await gap()).toFixed(2)} cm`);
  // Ben goes after them, so that he sees them close up.
  await ben.page.evaluate((id) => {
    const g = window.dominion.inside, m = g.perils.beasts.minds.moved.find((o) => o.name === id), { body } = g;
    body.at = { ...body.at, wx: m.at.wx + 6, wz: m.at.wz + 2 };
    body.height = g.detail.heightAt(body.at) + 0.05;
    Object.assign(window, { put: [body.at.wx, body.height, body.at.wz] });
  }, id);
  const at = await ben.page.evaluate(() => window.put);
  for (const p of [ben.member().pose, ben.member().footing]) Object.assign(p, { x: Math.round(at[0] * 512), height: Math.round(at[1] * 512), z: Math.round(at[2] * 512) });
  await both(1500, id);
  await shot(ben, 'ben-0-beside');
  await views(ben, id, 5, 2.2, -1.5);
  await ben.page.screenshot({ path: `${out}/ben-1-sees-anna-ride.png`, timeout: 120_000 });
  await ben.page.evaluate(() => { for (const e of document.querySelectorAll('#ui, .hud, .thumbs')) e.style.visibility = ''; });
  await shot(anna, 'anna-rides');

  // Who may not gets nowhere, and only one can be on it.
  await ben.page.evaluate((id) => { window.said = []; const { link } = window.dominion; link.onNo((w) => window.said.push(w)); link.ask({ ask: 'rides', on: id, how: 'ride' }); }, id);
  await both(700, id);
  const said = () => ben.page.evaluate(() => window.said.splice(0).join(' | '));
  check(on(ben) === null, `Ben can’t get on: “${await said()}”`);
  check(await taps(anna, '[data-button="act"]', 'Dismount'), 'Anna taps Dismount');
  await both(900, id);
  check(on(anna) === null, 'and is off');
  await anna.page.evaluate(({ id, ben: b }) => { const { link } = window.dominion; link.ask({ ask: 'shares', who: id, what: 'ride', whom: [b] }); }, { id, ben: ben.member().id });
  await both(700, id);
  await rides(ben);
  await both(1200, id);
  check(on(ben) === 'ride', 'she lets him ride it, and he is on');
  await ben.page.keyboard.down('KeyW');
  const [hers] = await both(3000, id), his = hers.filter(({ rides: r, shown }) => r && shown), off = Math.max(...his.map((o) => o.off));
  check(his.length > 40 && off < 0.05, `she sees him on it, never more than ${off.toFixed(3)} cm from the seat`);
  await shot(ben, 'ben-rides');
  await ben.page.keyboard.up('KeyW');
  await anna.page.evaluate((id) => window.dominion.link.ask({ ask: 'shares', who: id, what: 'ride', whom: [] }), id);
  await both(1200, id);
  const down = await ben.page.evaluate(() => { const g = window.dominion.inside; return [g.saddle.mount === null, g.body.height - g.detail.heightAt(g.body.at)]; });
  check(on(ben) === null && down[0] && down[1] < 0.6, `she takes that back: he is off, on the ground (${down[1].toFixed(2)} cm over it): “${await said()}”`);

  // Going about as it: her ant lies there, for the other one too.
  await both(2500, id);
  await rides(anna, 'steer');
  await both(900, id);
  check(on(anna) === 'steer', 'Anna goes about as it');
  await anna.page.keyboard.down('KeyW');
  await both(1500, id);
  await anna.page.keyboard.up('KeyW');
  await both(900, id);
  check(await ben.page.evaluate(() => window.dominion.link.others()[0].pose.repose !== 'up'), 'and Ben sees her ant lie where she was');
  await shot(anna, 'anna-controls');
  check(await taps(anna, '[data-button="act"]', 'Back to ant'), 'she taps Back to ant');
  await both(700, id);
  check(on(anna) === null, 'and is back');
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
