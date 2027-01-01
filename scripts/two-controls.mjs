/**
 * TWO PLAYERS AND ONE ANIMAL TO GO ABOUT AS, for real: the game as it is in `src/` in two headless pages, real sockets, and the real host behind them, on this machine (`worker/src/Room.ts` does the same around it). Out in the open from the start, and with a tame animal of the first one's beside her,
 * so that nobody has to win one over first. Everything after that goes the way of any other: buttons are tapped, and the stick is a key.
 *
 *   node scripts/two-controls.mjs [out-dir] [species]
 *
 * It ends with an error if anything a player would notice is wrong: her own ant doesn't go along or is put back, the animal isn't in the same place for both, somebody can take it over who may not, or still has it when that is taken back.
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
const { WebSocketServer } = require('ws'), [out = '.scratch/two-controls', species = 'wolf-spider'] = process.argv.slice(2), failures = [];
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

/** Both play for so many ms by a real clock, without drawing. What there is to see of the animal and of the other one's ant in each frame of a page comes back. */
const plays = ({ page }, ms, id) => page.evaluate(async ({ length, id }) => {
  const d = window.dominion, all = [], end = performance.now() + length;
  for (let last = performance.now(); last < end;) {
    await new Promise((r) => setTimeout(r, 15));
    const t = performance.now();
    d.step(Math.min(0.05, (t - last) / 1000), false);
    last = t;
    const g = d.inside, o = d.link.others()[0], it = id === undefined ? undefined : g.perils.beasts.minds.moved.find((m) => m.name === id);
    if (it !== undefined && o !== undefined) all.push({ at: [it.at.wx, it.height, it.at.wz], other: [o.pose.at.wx, o.pose.height, o.pose.at.wz], how: d.link.beasts.rideOf(o.id)?.how ?? null });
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
  const takes = (who) => who.page.evaluate((id) => window.dominion.inside.getsOn(id, 'steer'), id), on = (who) => host.reins.of(who.member().id)?.how ?? null, apart = ({ at, other }) => Math.hypot(...at.map((v, i) => v - other[i]));
  const comes = async (who) => {
    // So that he sees them close up.
    const at = await who.page.evaluate((id) => {
      const g = window.dominion.inside, m = g.perils.beasts.minds.moved.find((o) => o.name === id), { body } = g;
      body.at = { ...body.at, wx: m.at.wx - 7, wz: m.at.wz - 3 };
      body.height = g.detail.heightAt(body.at) + 0.05;
      Object.assign(body.forward, { x: 0.92, y: 0, z: 0.39 });
      g.camera.startAfresh();
      return [body.at.wx, body.height, body.at.wz];
    }, id);
    for (const p of [who.member().pose, who.member().footing]) Object.assign(p, { x: Math.round(at[0] * 512), height: Math.round(at[1] * 512), z: Math.round(at[2] * 512) });
    await both(1500, id);
  };
  check(await anna.page.evaluate((id) => { const w = window.dominion.inside.waysOn(id); return w.ride === undefined && w.steer === ''; }, id), 'she can control it, and nothing is said of riding');

  await takes(anna);
  await both(900, id);
  check(on(anna) === 'steer', 'Anna goes about as it');
  const refused = host.stats.refused;
  await anna.page.keyboard.down('KeyW');
  // She keeps half a metre to a metre behind it, so it has to get that far ahead first.
  await both(6000, id);
  const [, seen] = await both(6000, id), late = seen.slice(5), moved = Math.hypot(late.at(-1).at[0] - late[0].at[0], late.at(-1).at[2] - late[0].at[2]), walked = Math.hypot(late.at(-1).other[0] - late[0].other[0], late.at(-1).other[2] - late[0].other[2]);
  await anna.page.keyboard.up('KeyW');
  check(moved > 20, `Ben sees it go ${moved.toFixed(0)} cm in 6 s, over ${late.length} frames`);
  check(walked > 15 && late.every(({ how }) => how === 'steer'), `and Anna’s ant go after it by herself, ${walked.toFixed(0)} cm`);
  let jump = 0;
  for (let i = 1; i < late.length; i += 1) jump = Math.max(jump, Math.hypot(...late[i].other.map((v, k) => v - late[i - 1].other[k])));
  check(jump < 3, `without a jump: ${jump.toFixed(2)} cm from one frame to the next at the most`);
  const [, after] = await both(12_000, id);
  check(apart(after.at(-1)) > 40 && apart(after.at(-1)) < 105, `it stands, and she stands half a metre to a metre behind it: ${apart(after.at(-1)).toFixed(0)} cm`);
  // And far ahead of her, 15 m and more, which a wolf spider can be in two minutes: her ant is put back along the way, as if it had taken that long.
  const puts = async (cm) => {
    const at = await anna.page.evaluate(({ id, cm }) => {
      const g = window.dominion.inside, m = g.perils.beasts.minds.moved.find((o) => o.name === id), { body } = g, x = body.at.wx - m.at.wx, z = body.at.wz - m.at.wz, l = Math.hypot(x, z);
      body.at = { ...body.at, wx: m.at.wx + (x / l) * cm, wz: m.at.wz + (z / l) * cm };
      body.height = g.detail.heightAt(body.at) + 0.05;
      Object.assign(body, { mode: 'surface', speed: 0 });
      Object.assign(body.up, { x: 0, y: 1, z: 0 });
      return [body.at.wx, body.height, body.at.wz];
    }, { id, cm });
    for (const p of [anna.member().pose, anna.member().footing]) Object.assign(p, { x: Math.round(at[0] * 512), height: Math.round(at[1] * 512), z: Math.round(at[2] * 512) });
  };
  await puts(1600);
  await both(3000, id);
  const [, far] = await both(1000, id), begun = apart(far.at(-1));
  check(begun > 1400, `her ant is ${(begun / 100).toFixed(1)} m behind, and both see both of them`);
  check(on(anna) === 'steer' && await anna.page.evaluate(() => window.dominion.inside.saddle.how === 'steer'), 'and nobody has been put back into her');
  await anna.page.keyboard.down('KeyS');
  const [, there] = await both(5000, id), its = Math.hypot(there.at(-1).at[0] - there[0].at[0], there.at(-1).at[2] - there[0].at[2]);
  await anna.page.keyboard.up('KeyS');
  check(its > 15, `Ben sees it go where she steers it, ${its.toFixed(0)} cm in 5 s`);
  const [, comes_] = await both(12_000, id), nearer = begun - apart(comes_.at(-1));
  check(nearer > 40, `and her ant come after it by herself, ${nearer.toFixed(0)} cm nearer`);
  check(host.stats.refused === refused, 'the host has put nobody back');
  await shot(anna, 'anna-far-behind');
  // And close by again, for what is left to be looked at.
  await puts(12);
  await both(1500, id);
  check(await gap() < 0.5, `it is in the same place for both: ${(await gap()).toFixed(2)} cm`);
  await comes(ben);
  await shot(ben, 'ben-sees-both');
  // She stands half a metre or more behind it, and need not be in his picture: what is written over her is read where it is made.
  const names = await ben.page.evaluate(() => window.dominion.inside.named().map(({ name }) => name).join('|'));
  check(/Anna · guards /.test(names), `over her ant he reads “${names}”`);
  await shot(anna, 'anna-controls');

  // Hurt a little she stays where she is, in mind.
  host.hurts(anna.member(), 60, 'i:wolf-spider:1.1.1');
  await both(900, id);
  check(on(anna) === 'steer' && await anna.page.evaluate(() => window.dominion.inside.saddle.how === 'steer'), 'something hurts her ant, and she goes on');

  // Who may not gets nowhere, and only one can have it.
  await ben.page.evaluate((id) => { window.said = []; const { link } = window.dominion; link.onNo((w) => window.said.push(w)); link.ask({ ask: 'rides', on: id, how: 'steer' }); }, id);
  await both(700, id);
  const said = () => ben.page.evaluate(() => window.said.splice(0).join(' | '));
  check(on(ben) === null, `Ben can’t have it: “${await said()}”`);
  check(await taps(anna, '[data-button="act"]', 'Back to ant'), 'Anna taps Back to ant');
  await both(900, id);
  check(on(anna) === null && await anna.page.evaluate(() => { const g = window.dominion.inside; return g.saddle.mount === null && g.body.repose === 'up' && g.body.speed === 0; }), 'and is back in her, on her feet');
  await ben.page.evaluate((id) => window.dominion.link.ask({ ask: 'rides', on: id, how: 'ride' }), id);
  await anna.page.evaluate(({ id, ben: b }) => { const { link } = window.dominion; for (const what of ['steer', 'ride']) link.ask({ ask: 'shares', who: id, what, whom: [b] }); }, { id, ben: ben.member().id });
  await both(700, id);
  await said();
  await ben.page.evaluate((id) => window.dominion.link.ask({ ask: 'rides', on: id, how: 'ride' }), id);
  await both(700, id);
  check(on(ben) === null, `nobody rides it, whatever is written: “${await said()}”`);
  await takes(ben);
  await both(1200, id);
  check(on(ben) === 'steer', 'she lets him control it, and he has it');
  await ben.page.keyboard.down('KeyW');
  await both(2500, id);
  await ben.page.keyboard.up('KeyW');
  await both(1500, id);
  await shot(ben, 'ben-controls');
  await anna.page.evaluate((id) => window.dominion.link.ask({ ask: 'shares', who: id, what: 'steer', whom: [] }), id);
  await both(1200, id);
  const down = await ben.page.evaluate(() => { const g = window.dominion.inside; return [g.saddle.mount === null, g.body.height - g.detail.heightAt(g.body.at)]; });
  check(on(ben) === null && down[0] && down[1] < 0.8, `she takes that back, and he is in his own ant (${down[1].toFixed(2)} cm over the ground): “${await said()}”`);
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
