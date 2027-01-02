/**
 * TWO PLAYERS AND A WILD STAG BEETLE that one of them climbs (v3.0.120), for real: the game as it is in `src/` in two headless pages, real sockets, and the real host behind them, as in `two-riders.mjs`. No button is there for holding on. She is set on a leg of it and climbs by the stick, it shakes
 * itself, her feet slip, her jaws catch hold or miss, she climbs back with the stick toward it, stings, and hops off. What one page does the other has to see. Then the screen: her own, the editor, and one kept by v3.0.119 with a button for Grip in it.
 *
 *   node scripts/two-holds.mjs [out-dir]
 *
 * It ends with an error if anything a player would notice is wrong. The pictures are as on an iPhone 15 Plus held sideways.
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
const { WebSocketServer } = require('ws'), [out = '.scratch/two-holds'] = process.argv.slice(2), failures = [], KEY = 'stag-beetle';
mkdirSync(out, { recursive: true });
const check = (good, words) => {
  console.log(`${good ? 'ok  ' : 'BAD '} ${words}`);
  if (!good) failures.push(words);
};

const server = await createServer({ root: ROOT, configFile: resolve(ROOT, 'vite.config.ts'), cacheDir: resolve(ROOT, '.scratch/vite-webs'), logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const load = (file) => server.ssrLoadModule(`/src/${file}`);
const [{ Host }, { STEP_MS, readFrame }] = [await load('game/net/Host.ts'), await load('game/net/protocol.ts')];
const host = new Host(Date.now(), { bornAs: 1 }), sockets = new WebSocketServer({ host: '127.0.0.1', port: 0 });
sockets.on('connection', (socket) => {
  const gone = () => host.disconnect(link, Date.now());
  const link = host.connect({ send: (m) => socket.readyState === 1 && socket.send(m instanceof Uint8Array ? m : JSON.stringify(m)), close: () => { socket.close(); gone(); } }, Date.now());
  socket.on('message', (raw, isBinary) => host.receive(link, readFrame(isBinary ? raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) : raw.toString()), Date.now()));
  socket.on('close', gone);
  socket.on('error', gone);
});
await new Promise((r) => setTimeout(r, 200));
// Nobody dies of what she gets here: this is about holding on.
// Whoever is put back: from where to where, and what the host had of her.
const putsBack = host.refuse.bind(host);
host.refuse = (link, m, now) => {
  const { pose: p, budget, fall } = m, c = host.claim, cm = (v) => (v / 512).toFixed(2);
  console.log(`     put back: ${m.name} by ${cm(c.x - p.x)}, ${cm(c.height - p.height)}, ${cm(c.z - p.z)} cm, from mode ${p.mode} to ${c.mode}, with ${budget.toFixed(2)} cm of way and ${fall.toFixed(2)} of fall left, on ${host.takenBy(m.id, now)}, jaws in ${host.referee.heldBy(m.id)?.on ?? null}`);
  return putsBack(link, m, now);
};
const clock = setInterval(() => { host.step(Date.now()); for (const m of host.members.values()) m.life.health = 1; }, STEP_MS);
const browser = await playwright.chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });

async function joins(name, before) {
  const page = await (await browser.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, hasTouch: true })).newPage();
  page.on('pageerror', (e) => failures.push(`${name}: ${e}`));
  if (before !== undefined) await page.addInitScript((all) => { for (const [key, value] of Object.entries(all)) if (localStorage.getItem(key) === null) localStorage.setItem(key, value); }, before);
  await page.goto(`${server.resolvedUrls.local[0]}?debug&relay=ws://127.0.0.1:${sockets.address().port}`, { timeout: 180_000 });
  await page.waitForSelector('.menu', { timeout: 120_000 });
  await page.waitForSelector('#cover.is-up', { state: 'detached', timeout: 60_000 });
  await page.evaluate((n) => {
    window.dominion.held = true;
    localStorage.setItem('dominion.mine', JSON.stringify({ shadows: 'low', foliage: 'low', view: 'low', water: 'low' }));
    void window.dominion.start({ place: { mode: 'room', room: 'two-hold' }, id: `p-${n.toLowerCase()}0001`, name: n, kind: 'worker', look: 'natural', nest: 'n:0' });
  }, name);
  await page.waitForFunction(() => window.dominion.playing, null, { timeout: 180_000 });
  return { name, page, member: () => [...host.members.values()].find((m) => m.player === `p-${name.toLowerCase()}0001`) };
}

/** Both play for so many ms by a real clock, without drawing. Of every frame: how Anna is on the animal as this page has it, and where she is drawn, by the animal's own middle. `until`: no longer than until Anna is that. */
const plays = ({ page }, ms, id, anna, until = '') => page.evaluate(async ({ length, id, anna, until }) => {
  const { toLocal } = await import('/src/engine/world/origin.ts'), toWorldOf = (p) => { const o = toLocal({ wx: 0, wz: 0 }); return [p.x - o.lx, p.y, p.z - o.lz]; };
  const d = window.dominion, all = [], end = performance.now() + length, isHers = anna === d.link.me;
  for (let last = performance.now(); last < end;) {
    await new Promise((r) => setTimeout(r, 15));
    const t = performance.now();
    d.step(Math.min(0.05, (t - last) / 1000), false);
    last = t;
    const g = d.inside, it = g.perils.beasts.minds.moved.find((m) => m.name === id), view = isHers ? g.me : g.others.get(anna)?.view, at = view?.group.visible === true ? toWorldOf(view.group.position) : null;
    const is = isHers ? g.fight.attached.is : (() => { const s = d.link.beasts.standsOf(anna, d.link.worldMs()); return s === null ? 'off' : s.how ?? 'feet'; })();
    all.push({ t, is, act: it?.act ?? null, far: it === undefined || at === null ? null : [at[0] - it.at.wx, at[1] - it.height, at[2] - it.at.wz], mode: isHers ? g.body.mode : null });
    if (until !== '' && is === until) break;
  }
  return all;
}, { length: ms, id, anna, until });
const taps = async ({ page }, css, words) => {
  const b = await page.evaluate(({ css, words }) => {
    const e = [...document.querySelectorAll(css)].find((o) => o.getClientRects().length > 0 && (words === undefined || o.textContent.includes(words)));
    if (e === undefined) return null;
    const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, { css, words });
  if (b === null) return false;
  await page.touchscreen.tap(b.x, b.y);
  return true;
};
const shot = async ({ page }, name, pictures = 3) => {
  await page.evaluate((n) => { for (let i = 0; i < n; i += 1) window.dominion.step(1 / 60, true); }, pictures);
  await page.screenshot({ path: `${out}/${name}.png`, timeout: 120_000 });
  console.log(`shot ${out}/${name}.png`);
};
/** Anna from close by and from her side, without any words over it, as this page draws her. Time hardly goes on meanwhile. */
const close = async ({ page }, name, whose) => {
  const words = await page.addStyleTag({ content: 'body * { visibility: hidden !important; } body canvas { visibility: visible !important; }' });
  await page.evaluate((whose) => {
    const d = window.dominion, g = d.inside, own = g.options.gl.domElement, view = whose === d.link.me ? g.me : g.others.get(whose)?.view, { near } = g.passes, { fov } = near;
    for (const c of document.querySelectorAll('canvas')) if (c !== own) c.style.setProperty('display', 'none', 'important');
    if (view === undefined) return;
    for (let i = 0; i < 2; i += 1) {
      d.step(1 / 60, false);
      const { group } = view, V = group.position.constructor, x = new V(1, 0, 0).applyQuaternion(group.quaternion), to = group.position.clone();
      const flat = new V(x.x, 0, x.z).normalize();
      near.position.copy(to).addScaledVector(flat, 4.4);
      near.position.y += 1.3;
      near.up.set(0, 1, 0);
      near.lookAt(to);
      near.fov = 26;
      near.updateProjectionMatrix();
      g.render();
    }
    near.fov = fov;
    near.updateProjectionMatrix();
  }, whose);
  await page.screenshot({ path: `${out}/${name}.png`, timeout: 120_000 });
  console.log(`shot ${out}/${name}.png`);
  await words.evaluate((e) => e.remove());
  await page.evaluate(() => { for (const c of document.querySelectorAll('canvas')) c.style.removeProperty('display'); });
};
try {
  const anna = await joins('Anna'), ben = await joins('Ben'), me = anna.member().id;
  let id;
  const both = (ms, until) => Promise.all([plays(anna, ms, id, me, until), plays(ben, ms, id, me)]), state = () => anna.page.evaluate(() => { const g = window.dominion.inside, { body } = g; return { ...g.fight.attached, mode: body.mode, over: body.height - g.detail.heightAt(body.at), stamina: body.stamina, hung: g.fight.dangling !== null }; });
  await both(1000);
  await anna.page.evaluate(() => window.dominion.link.requestSettings({ wildAggression: 0, wildSpiders: 0, wildWorms: 0, wildAphids: 0, wildFlies: 0, allowSkipping: 1, wildLowest: 1, wildHighest: 1 }));
  for (const { page } of [anna, ben]) {
    await page.evaluate(() => window.dominion.link.ask({ ask: 'school', way: 'skip' }));
    await page.addStyleTag({ content: '.hud-won, .hud-done, .hud-queen, .hud-grown { display: none !important; }' });
    await page.evaluate((key) => { window.dominion.inside.camera.wanted *= 0.62; return window.dominion.inside.perils.beasts.quarry.ready([key]); }, KEY);
  }
  await both(1500);
  /** She is there from now on, and the host is told so behind her phone's back, as after a journey. */
  const told = (who, at) => { for (const p of [who.member().pose, who.member().footing]) Object.assign(p, { x: Math.round(at[0] * 512), height: Math.round(at[1] * 512), z: Math.round(at[2] * 512) }); };
  for (const [who, dx] of [[anna, 0], [ben, 9]]) told(who, await who.page.evaluate((dx) => {
    const g = window.dominion.inside, { nest } = g.home, { body } = g;
    body.at = { ...body.at, wx: nest.at.wx + 210 + dx, wz: nest.at.wz + 190 };
    body.height = g.detail.heightAt(body.at) + 0.05;
    Object.assign(body, { mode: 'surface', speed: 0 });
    Object.assign(body.up, { x: 0, y: 1, z: 0 });
    return [body.at.wx, body.height, body.at.wz];
  }, dx));
  await both(2500);
  id = await anna.page.evaluate((key) => {
    const g = window.dominion.inside, { beasts } = g.perils;
    beasts.brings(key, g.body, 1);
    const guest = beasts.guests.at(-1);
    // It lives here and goes for nobody by itself.
    guest.eager = false;
    return guest.name;
  }, KEY);
  await both(2500);
  check(await ben.page.evaluate((id) => window.dominion.inside.perils.beasts.minds.moved.some((m) => m.name === id), id), 'both see the same wild beetle');

  /** On a leg of it (`leg`), or on the top of its back. */
  let excused = 0;
  const puts = async (leg) => {
    const was = host.stats.refused;
    told(anna, await setsDown(leg));
    // What her phone had said a moment before, from where she was, comes to the host after that.
    await both(200);
    excused += host.stats.refused - was;
  };
  const setsDown = (leg) => anna.page.evaluate(async ({ id, leg }) => {
    const { perchAt, perchIn, outOf, pointed } = await import('/src/game/hunters/perches.ts'), { BARS } = await import('/src/game/hunters/places.ts');
    const g = window.dominion.inside, moves = g.perils.beasts.quarry.jointsOf(id), { eggs, legs, key } = moves.kind, { body } = g, { frame } = moves, back = eggs.at(-1), o = { x: 0, y: 0, z: 0 }, n = { x: 0, y: 0, z: 0 };
    const perch = leg === undefined ? perchAt(eggs.length - 1, 0, back.at[1] + back.r[1], back.at[2]) : perchAt(eggs.length + leg * 3 + 1, 0, BARS[key][1][1], legs[leg].long[1] * 0.75);
    perchIn(moves, perch, o);
    outOf(key, perch, n);
    pointed(moves, perch.part, n.x, n.y, n.z, n);
    Object.assign(body.up, Object.fromEntries(['x', 'y', 'z'].map((k) => [k, frame.x[k] * n.x + frame.y[k] * n.y + frame.z[k] * n.z])));
    body.at = { ...body.at, wx: o.x, wz: o.z };
    body.height = o.y;
    const d = frame.z.x * body.up.x + frame.z.y * body.up.y + frame.z.z * body.up.z;
    Object.assign(body.forward, { x: frame.z.x - body.up.x * d, y: frame.z.y - body.up.y * d, z: frame.z.z - body.up.z * d });
    Object.assign(body, { mode: 'surface', speed: 0, stamina: 1, spent: false });
    g.fight.holds.stands.delete(window.dominion.link.me);
    g.camera.startAfresh();
    return [body.at.wx, body.height, body.at.wz];
  }, { id, leg });
  /** The keys that push toward the middle of it, as the camera stands. */
  const toward = () => anna.page.evaluate((id) => {
    const g = window.dominion.inside, m = g.perils.beasts.minds.moved.find((o) => o.name === id), { look, right } = g.camera.answer, x = m.at.wx - g.body.at.wx, z = m.at.wz - g.body.at.wz, l = Math.hypot(x, z) || 1, ahead = (look.x * x + look.z * z) / l, aside = (right.x * x + right.z * z) / l;
    return [...(ahead > 0.38 ? ['KeyW'] : ahead < -0.38 ? ['KeyS'] : []), ...(aside > 0.38 ? ['KeyD'] : aside < -0.38 ? ['KeyA'] : [])];
  }, id);
  /** Until she is that, put back on it whenever she has come off. */
  const until = async (is, leg, tries = 14) => {
    const all = [[], []];
    for (let i = 0; i < tries; i += 1) {
      const now = await state();
      if (now.is === is) return all;
      if (now.is === 'off' && now.mode === 'surface') await puts(leg);
      const seen = await both(3500, is);
      seen.forEach((s, k) => all[k].push(...s));
    }
    return all;
  };

  const { refused } = host.stats;
  // It goes about as it likes, and where a leg is that swings she may be put beside it: then once more.
  let now;
  for (let i = 0; i < 6; i += 1) {
    await puts(2);
    const seen = (await both(700))[0];
    now = await state();
    console.log(`     on its leg: ${[...new Set(seen.map(({ is, act, mode }) => `${is} ${act} ${mode}`))].join(', ')}`);
    if (now.is === 'feet') break;
  }
  check(now.is === 'feet' && now.on === id, `she stands on a leg of it, and holds on without a button, ${now.over.toFixed(2)} cm up`);
  const buttons = await anna.page.evaluate(() => [...document.querySelectorAll('button[class*="thumb-"]')].filter((e) => !e.hidden && e.getClientRects().length > 0).map((e) => e.dataset.button));
  check(buttons.includes('bite') && buttons.includes('sting') && !buttons.includes('grip'), `the buttons round her thumb: ${buttons.join(', ')}`);
  await Promise.all([shot(anna, '1-on-its-leg'), shot(ben, '1-on-its-leg-ben')]);

  const shaken = await until('jaws', 2);
  now = await state();
  check(now.is === 'jaws' && now.hung, `it shakes itself (${shaken[0].filter(({ act }) => act === 'shakes').length} frames of it), her feet slip, and her jaws catch hold`);
  await both(200);
  await Promise.all([close(anna, '2-dangling', me), close(ben, '2-dangling-ben', me)]);
  await Promise.all([shot(anna, '2-dangling-screen', 2), shot(ben, '2-dangling-screen-ben', 2)]);
  const hung = await both(250), last = [hung[0].at(-1), hung[1].at(-1)];
  check(last[0].is === 'jaws' && last[1].is === 'jaws', `both have her dangling: ${last[0].is}, ${last[1].is}`);
  if (last[0].far !== null && last[1].far !== null) check(Math.hypot(...last[0].far.map((v, i) => v - last[1].far[i])) < 0.6, `at the same place of it, ${Math.hypot(...last[0].far.map((v, i) => v - last[1].far[i])).toFixed(2)} cm apart`);
  else check(false, 'both draw her there');

  // Back up with the stick. A shake may be quicker: then once more.
  let back = false;
  for (let i = 0; i < 8 && !back; i += 1) {
    await until('jaws', 2);
    const keys = await toward();
    for (const key of keys) await anna.page.keyboard.down(key);
    const seen = (await both(1600, 'feet'))[0];
    for (const key of keys) await anna.page.keyboard.up(key);
    back = seen.at(-1)?.is === 'feet' && seen[0]?.is === 'jaws';
  }
  check(back, 'the stick toward it brings her feet back onto it');
  await Promise.all([close(anna, '3-climbed-back', me), close(ben, '3-climbed-back-ben', me)]);
  await both(300);
  check((await plays(ben, 60, id, me)).at(-1).is === 'feet', 'and Ben sees her stand on it');

  // A sting from its back.
  await puts();
  await both(400);
  await anna.page.keyboard.press('KeyJ');
  const stung = await both(450);
  check(stung[0].some(({ is }) => is === 'both') && stung[1].some(({ is }) => is === 'both'), 'she stings: her feet are set and her jaws are shut on it, for both');
  await Promise.all([close(anna, '4-stings', me), close(ben, '4-stings-ben', me)]);
  await both(900);
  check(['feet', 'slips', 'jaws', 'off'].includes((await state()).is), `and after it she is ${(await state()).is}`);

  // Off it with a hop.
  for (let i = 0; i < 6; i += 1) {
    await puts();
    await both(350);
    if ((await state()).is === 'feet') break;
  }
  await anna.page.keyboard.press('Space');
  const hop = await both(120);
  now = await state();
  check(hop[0].some(({ mode, is }) => mode === 'air' && is === 'off'), `a hop takes her off it (${now.mode}, ${now.is})`);
  const after = await both(900);
  check([...hop[1], ...after[1]].some(({ is }) => is === 'off'), 'and Ben sees that');
  check(host.stats.refused - excused === refused, `nobody is put back (${host.stats.refused - refused}, ${excused} of them as she was set down by this page)`);
  // Once more for the picture, and that isn't counted: her page stands still while it is taken, and nobody hangs in the air for seconds.
  await puts();
  await both(300);
  await anna.page.keyboard.press('Space');
  await both(100);
  await shot(anna, '5-hops');
  await both(900);

  // Her own screen with the beetle before her, and the editor.
  await anna.page.evaluate((id) => {
    const g = window.dominion.inside, m = g.perils.beasts.minds.moved.find((o) => o.name === id), { body } = g;
    body.at = { ...body.at, wx: m.at.wx - 3, wz: m.at.wz };
    body.height = g.detail.heightAt(body.at) + 0.05;
    Object.assign(body, { mode: 'surface', speed: 0 });
    Object.assign(body.up, { x: 0, y: 1, z: 0 });
    Object.assign(body.forward, { x: 1, y: 0, z: 0 });
    g.fight.holds.stands.delete(window.dominion.link.me);
    g.camera.startAfresh();
  }, id);
  // With a thumb again, and no longer with the keys.
  await anna.page.touchscreen.tap(420, 60);
  await plays(anna, 300, id, me);
  await shot(anna, '6-screen');
  const arranges = async (who) => {
    for (const [css, words] of [['.hud-menu'], ['.panel-settings'], ['.settings button, button', 'Controls'], ['.set-arrange']]) {
      await who.page.evaluate(([css, words]) => [...document.querySelectorAll(css)].find((e) => e.getClientRects().length > 0 && (words == null || e.textContent.trim() === words))?.click(), [css, words]);
      await plays(who, 200, id, me);
    }
  };
  await arranges(anna);
  check(await anna.page.evaluate(() => document.querySelector('.arrange-item') !== null && document.querySelector('[data-item="grip"]') === null), 'the editor has no Grip');
  await shot(anna, '7-editor');

  // One who comes from v3.0.119, with her own places.
  const at = (x, y, size = 1, shape = 'circle') => ({ from: 'right bottom', x, y, size, shape });
  const hers = { ant: { dominionHud: 4, name: 'Mine', free: true, both: {}, ground: { bite: at(150, 60, 1.3), grip: at(250, 50), sting: at(70, 190, 1.1, 'hexagon'), grab: at(250, 130), hop: at(60, 70) }, air: {} } };
  const cleo = await joins('Cleo', { 'dominion.layouts': JSON.stringify(hers), 'dominion.keys': JSON.stringify({ grip: ['KeyP'], rest: ['KeyH'] }) });
  await cleo.page.evaluate(() => window.dominion.link.ask({ ask: 'school', way: 'skip' }));
  await cleo.page.addStyleTag({ content: '.hud-won, .hud-done, .hud-queen, .hud-grown { display: none !important; }' });
  await plays(cleo, 2500, id, me);
  const kept = await cleo.page.evaluate(() => ({ now: JSON.parse(localStorage.getItem('dominion.layouts.2')), old: localStorage.getItem('dominion.layouts'), keys: JSON.parse(localStorage.getItem('dominion.keys.2')), at: Object.fromEntries(['bite', 'sting', 'grab', 'jump'].map((id) => { const r = document.querySelector(`.thumb-${id}`).getBoundingClientRect(); return [id, [r.x + r.width / 2, r.y + r.height / 2].map(Math.round)]; })) }));
  const wants = { bite: [852 - 150, 393 - 60], sting: [852 - 70, 393 - 190], grab: [852 - 250, 393 - 130], jump: [852 - 60, 393 - 70] };
  check(Object.entries(wants).every(([id, [x, y]]) => Math.hypot(kept.at[id][0] - x, kept.at[id][1] - y) < 2), `what Cleo had put somewhere up to v3.0.119 stands there: ${JSON.stringify(kept.at)}`);
  check(!JSON.stringify(kept.now).includes('grip') && kept.old === JSON.stringify(hers) && JSON.stringify(kept.keys) === '{"rest":["KeyH"]}', 'written down without Grip, and the older one still lies there');
  await shot(cleo, '8-from-before');
  await arranges(cleo);
  await shot(cleo, '9-from-before-editor');
} catch (e) {
  failures.push(String(e?.stack ?? e));
} finally {
  clearInterval(clock);
  await browser.close();
  sockets.close();
  await server.close();
}
console.log(failures.length === 0 ? 'ALL GOOD' : `PROBLEMS:\n${failures.join('\n')}`);
process.exit(failures.length === 0 ? 0 : 1);
