/**
 * TWO PLAYERS, AND AN ANIMAL THAT CARRIES ONE OF THEIR ANTS IN ITS JAWS, for real: the game as it is in `src/` in two headless pages, real sockets, and the real host behind them, on this machine, as in `two-controls.mjs`. The animal walks up to her ant by the keyboard, and the buttons are tapped.
 *
 *   node scripts/two-carries.mjs [out-dir] [species]
 *
 * Her ant is a grown Soldier, and both of them have all they can have in their inventories: weight doesn't count for now (`transportWeights` in `src/game/settings.ts`), so neither of that may be refused or cost any speed.
 *
 * It ends with an error if anything a player would notice is wrong: her ant isn't where the jaws are, on either screen, jumps, is in two places, is taken up by somebody else, or the animal is somewhere else after Back to ant.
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
const { WebSocketServer } = require('ws'), [out = '.scratch/two-carries', species = 'wolf-spider'] = process.argv.slice(2), failures = [];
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
    void window.dominion.start({ place: { mode: 'room', room: 'two-carry' }, id: `p-${n.toLowerCase()}0001`, name: n, kind: k, look: 'natural', nest: 'n:0' });
  }, { n: name, k: kind });
  await page.waitForFunction(() => window.dominion.playing, null, { timeout: 180_000 });
  return { name, page, member: () => [...host.members.values()].find((m) => m.player === `p-${name.toLowerCase()}0001`) };
}

/** Both play for so many ms by a real clock, without drawing. What there is to see of the animal and of the other one's ant in each frame of a page comes back. */
const plays = ({ page }, ms, id) => page.evaluate(async ({ length, id }) => {
  const { toLocal } = await import('/src/engine/world/origin.ts'), toWorldOf = (p) => { const o = toLocal({ wx: 0, wz: 0 }); return [p.x - o.lx, p.y, p.z - o.lz]; };
  const d = window.dominion, all = [], end = performance.now() + length;
  for (let last = performance.now(); last < end;) {
    await new Promise((r) => setTimeout(r, 15));
    const t = performance.now();
    d.step(Math.min(0.05, (t - last) / 1000), false);
    last = t;
    const g = d.inside, o = d.link.others()[0], it = id === undefined ? undefined : g.perils.beasts.minds.moved.find((m) => m.name === id);
    if (it !== undefined && o !== undefined) {
      const view = g.others.get(o.id)?.view.group, mouth = { x: 0, y: 0, z: 0 }, here = view?.visible !== true ? null : toWorldOf(view.position);
      g.perils.beasts.quarry.mouthOf(id, mouth);
      all.push({ at: [it.at.wx, it.height, it.at.wz], other: [o.pose.at.wx, o.pose.height, o.pose.at.wz], drawn: here, mouth: [mouth.x, mouth.y, mouth.z], jaws: d.link.beasts.rideOf(o.id)?.jaws ?? null });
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
try {
  const anna = await joins('Anna', 'soldier'), ben = await joins('Ben', 'worker'), both = (ms, id) => Promise.all([plays(anna, ms, id), plays(ben, ms, id)]);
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
      if (w !== null && (best === null || Math.abs(w.size - 1.05) < Math.abs(best.size - 1.05))) best = w;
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
  const jaws = () => host.reins.of(anna.member().id)?.jaws ?? null, off = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])), pill = (who) => who.page.evaluate(() => [...document.querySelectorAll('.pill')].filter((e) => !e.hidden).map((e) => e.textContent.trim()).join(', '));
  const hers = () => anna.page.evaluate(() => { const g = window.dominion.inside, { body } = g; return { at: [body.at.wx, body.height, body.at.wz], over: body.height - g.detail.heightAt(body.at), holds: g.saddle.holds, hold: g.saddle.hold, how: g.saddle.how }; });
  const puts = async (who, x, z) => {
    const at = await who.page.evaluate(({ id, x, z }) => {
      // So far before it, and to its side.
      const g = window.dominion.inside, m = g.perils.beasts.minds.moved.find((o) => o.name === id), { body } = g, f = m.forward, l = Math.hypot(f.x, f.z);
      body.at = { ...body.at, wx: m.at.wx + (f.x * x + f.z * z) / l, wz: m.at.wz + (f.z * x - f.x * z) / l };
      body.height = g.detail.heightAt(body.at) + 0.05;
      Object.assign(body, { mode: 'surface', speed: 0 });
      Object.assign(body.up, { x: 0, y: 1, z: 0 });
      g.camera.startAfresh();
      return [body.at.wx, body.height, body.at.wz];
    }, { id, x, z });
    for (const p of [who.member().pose, who.member().footing]) Object.assign(p, { x: Math.round(at[0] * 512), height: Math.round(at[1] * 512), z: Math.round(at[2] * 512) });
  };
  const things = (mg) => Array.from({ length: 4 }, (_, i) => ({ name: `m:${i + 1}`, mg, look: 10, piece: { of: 'housefly', mg, worth: 1 } }));
  anna.member().life.bag = things(10);
  const r = host.tamer.find(id);
  r.bag = things(4);
  host.tamer.tell(anna.member().player, [r], host.worldMs(host.steppedAt));
  await anna.page.evaluate((id) => window.dominion.inside.getsOn(id, 'steer'), id);
  await both(900, id);
  check((await hers()).how === 'steer', 'Anna goes about as it');
  const speed = () => anna.page.evaluate(() => { const { animal } = window.dominion.inside.saddle.mount; return { light: animal.light, most: animal.most, fastest: animal.fastest, bag: (animal.r.bag ?? []).reduce((sum, { mg }) => sum + mg, 0) }; }), free = await speed();
  await puts(anna, 4, 0);
  await puts(ben, 5, 6);
  await both(900, id);
  check(/Pick up/.test(await pill(anna)), `right before it the pill says: ${await pill(anna)}`);
  // Somebody else has nothing to say about it.
  await ben.page.evaluate(({ id, anna: a }) => { const { link } = window.dominion; for (const who of [a, link.me]) link.ask({ ask: 'holds', on: id, who }); }, { id, anna: anna.member().id });
  await both(700, id);
  check(jaws() === null, 'Ben can’t have it take anybody up');
  check(await taps(anna, '[data-button="act"]', 'Pick up'), 'she taps Pick up');
  const [, up] = await both(3200, id);
  check(jaws() === anna.member().id && (await hers()).holds, 'and it has her ant in its jaws, by the host as well');
  let jump = 0;
  for (let i = 1; i < up.length; i += 1) jump = Math.max(jump, off(up[i].other, up[i - 1].other));
  check(jump < 1.2, `Ben sees her go there without a jump: ${jump.toFixed(2)} cm from one frame to the next at the most`);
  await puts(ben, 2, 9);
  await both(1200, id);
  await shot(ben, 'ben-sees-her-carried');
  await shot(anna, 'anna-carries');
  const { refused } = host.stats;
  await anna.page.keyboard.down('KeyW');
  const [, goes] = await both(6000, id);
  await anna.page.keyboard.up('KeyW');
  const late = goes.slice(5), way = off(late.at(-1).at, late[0].at), apart = Math.max(...late.map(({ drawn, mouth }) => (drawn === null ? 0 : off(drawn, mouth)))), many = late.filter(({ drawn }) => drawn !== null).length;
  const laden = await speed();
  check(laden.light === 1 && laden.most === free.most && laden.bag > 15, `a Soldier and ${laden.bag} mg in its inventory take nothing of its top speed: ${laden.most.toFixed(1)} cm/s, and ${free.most.toFixed(1)} without her`);
  check(way > 12, `it walks off with her, ${way.toFixed(0)} cm in 6 s for Ben`);
  check(apart < 1 && many > 20, `and on his screen she hangs at its jaws all the while: ${apart.toFixed(2)} cm from them at the most, in the ${many} frames he was near enough to see her`);
  check(late.every(({ jaws }) => jaws === anna.member().id) && host.stats.refused === refused, 'nobody is put back');
  await both(1500, id);
  check(await taps(anna, '[data-button="act"]', 'Put down'), 'she taps Put down');
  const [, down] = await both(1500, id), stands = await hers();
  check(jaws() === null && !stands.holds && Math.abs(stands.over) < 0.5, `and stands on the ground before it (${stands.over.toFixed(2)} cm over it)`);
  check(off(down.at(-1).other, stands.at) < 1.5, `for both in the same place: ${off(down.at(-1).other, stands.at).toFixed(2)} cm`);
  // Her line breaks while it has her.
  await puts(anna, 4, 0);
  await both(900, id);
  await taps(anna, '[data-button="act"]', 'Pick up');
  await both(3200, id);
  check(jaws() === anna.member().id, 'it has her again');
  for (const socket of sockets.clients) { socket.terminate(); break; }
  await both(1500, id);
  const gone = host.reins.list().length;
  await both(6000, id);
  const again = await hers();
  check(gone === 0 && !again.holds && again.how === null && Math.abs(again.over) < 0.6, `the line breaks: nobody is in any jaws, and back again she stands on the ground (${again.over.toFixed(2)} cm over it)`);
  // Back to ant from 2 m off.
  await anna.page.evaluate((id) => window.dominion.inside.getsOn(id, 'steer'), id);
  await both(1200, id);
  await puts(anna, -200, 0);
  await puts(ben, 4, 8);
  await both(2500, id);
  const before = await hers();
  check(await taps(anna, '[data-button="act"]', 'Back to ant'), 'from 2 m off she taps Back to ant');
  const [, left] = await both(3000, id), after = await hers();
  let most = 0;
  for (let i = 1; i < left.length; i += 1) most = Math.max(most, off(left[i].at, left[i - 1].at));
  check(after.how === null && off(after.at, before.at) < 1, 'and is in her, where she was');
  check(most < 6, `Ben sees the animal go on from where it was: ${most.toFixed(2)} cm from one frame to the next at the most`);
  await both(14_000, id);
  const comes = await anna.page.evaluate((id) => { const g = window.dominion.inside, c = [...g.companions.all.values()].find((o) => o.name === id); return Math.hypot(c.at.wx - g.body.at.wx, c.at.wz - g.body.at.wz); }, id);
  check(comes < 200 - Math.min(140, free.most * 8), `and it comes to her on its own feet: ${comes.toFixed(0)} cm off after 17 s`);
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
