/**
 * TWO PLAYERS, AND AN ANIMAL THAT TAKES ONE OF THEIR ANTS ALONG, for real: the game as it is in `src/` in two headless pages, real sockets, and the real host behind them, on this machine, as in `two-carries.mjs`. Her ant is set on a leg of her animal and stands there by her own
 * feet. Then she takes it over, and her ant crawls to her seat by herself. The animal goes by the keyboard, and Back to ant is tapped.
 *
 *   node scripts/two-riders.mjs [out-dir] [species]
 *
 * It ends with an error if anything a player would notice is wrong: she isn't on its skin, jumps, is somewhere else on the other screen, is put back by the host, doesn't stand on its back after Back to ant, or can't walk off it. The pictures are as on an iPhone 15 Plus held sideways.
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
  const page = await (await browser.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, hasTouch: true })).newPage();
  page.on('pageerror', (e) => failures.push(`${name}: ${e}`));
  await page.goto(`${server.resolvedUrls.local[0]}?debug&relay=ws://127.0.0.1:${sockets.address().port}`, { timeout: 180_000 });
  await page.waitForSelector('.menu', { timeout: 120_000 });
  await page.waitForSelector('#cover.is-up', { state: 'detached', timeout: 60_000 });
  await page.evaluate(({ n, k }) => {
    window.dominion.held = true;
    localStorage.setItem('dominion.mine', JSON.stringify({ shadows: 'low', foliage: 'low', view: 'low', water: 'low' }));
    void window.dominion.start({ place: { mode: 'room', room: 'two-ride' }, id: `p-${n.toLowerCase()}0001`, name: n, kind: k, look: 'natural', nest: 'n:0' });
  }, { n: name, k: kind });
  await page.waitForFunction(() => window.dominion.playing, null, { timeout: 180_000 });
  return { name, page, member: () => [...host.members.values()].find((m) => m.player === `p-${name.toLowerCase()}0001`) };
}

/** Both play for so many ms by a real clock, without drawing. What there is to see of the animal and of the other one's ant in each frame of a page comes back. */
const plays = ({ page }, ms, id, anna) => page.evaluate(async ({ length, id, anna }) => {
  const { intoFrame, skinGap } = await import('/src/game/hunters/perches.ts');
  const { toLocal } = await import('/src/engine/world/origin.ts'), toWorldOf = (p) => { const o = toLocal({ wx: 0, wz: 0 }); return [p.x - o.lx, p.y, p.z - o.lz]; };
  const d = window.dominion, all = [], end = performance.now() + length;
  for (let last = performance.now(); last < end;) {
    await new Promise((r) => setTimeout(r, 15));
    const t = performance.now();
    d.step(Math.min(0.05, (t - last) / 1000), false);
    last = t;
    const g = d.inside, it = id === undefined ? undefined : g.perils.beasts.minds.moved.find((m) => m.name === id);
    if (it !== undefined) {
      // Each of the two ants as it is drawn, and how far that is from the skin of the animal as it is drawn here. On hers: how far she is from her seat.
      const moves = g.perils.beasts.quarry.jointsOf(id), who = anna === d.link.me ? g.me.group : g.others.get(anna)?.view.group, here = who?.visible !== true ? null : toWorldOf(who.position), now = d.link.beasts.rideOf(anna), n = { x: 0, y: 0, z: 0 }, frame = { x: 0, y: 0, z: 0 };
      const skin = here === null || moves === null ? null : skinGap(moves, intoFrame(moves, { x: here[0], y: here[1], z: here[2] }, frame), n) * moves.frame.size;
      all.push({ t, at: [it.at.wx, it.height, it.at.wz], her: here, on: skin === null ? null : [frame.x, frame.y, frame.z].map((v) => v * moves.frame.size), skin, sits: now?.sits !== undefined, rides: g.saddle.isAboard, settled: g.saddle.isSettled });
    }
  }
  return all;
}, { length: ms, id, anna });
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
const shot = async ({ page }, name, pictures = 4) => {
  await page.evaluate((n) => { for (let i = 0; i < n; i += 1) window.dominion.step(1 / 60, true); }, pictures);
  await page.screenshot({ path: `${out}/${name}.png`, timeout: 120_000 });
  console.log(`shot ${out}/${name}.png`);
};
/** Her alone from close by, from her side and from behind, without any words over it: how her feet stand and how she holds herself. `whose`: her ant, as that page draws it. The other page plays on meanwhile. */
const close = async (who, name, whose, other, id) => {
  const words = await who.page.addStyleTag({ content: 'body * { visibility: hidden !important; } body canvas { visibility: visible !important; }' });
  await who.page.evaluate(() => { const own = window.dominion.inside.options.gl.domElement; for (const c of document.querySelectorAll('canvas')) if (c !== own) c.style.setProperty('display', 'none', 'important'); });
  for (const way of ['side', 'behind']) {
    const feet = async () => {
      const said = await who.page.evaluate(({ way, whose }) => {
        const d = window.dominion, g = d.inside, view = whose === d.link.me ? g.me : g.others.get(whose)?.view, { near } = g.passes, { fov } = near;
        if (view === undefined) return null;
        for (let i = 0; i < 4; i += 1) {
          d.step(1 / 60, false);
          const { group } = view, V = group.position.constructor, [x, y, z] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((e) => new V(...e).applyQuaternion(group.quaternion)), to = group.position.clone().addScaledVector(y, 0.06);
          near.position.copy(to).addScaledVector(way === 'side' ? x : z, way === 'side' ? 3.2 : -3.2).addScaledVector(way === 'side' ? z : x, 0.7).addScaledVector(y, way === 'side' ? 0.7 : 1.3);
          near.up.copy(y);
          near.lookAt(to);
          near.fov = 21;
          near.updateProjectionMatrix();
          g.render();
        }
        near.up.set(0, 1, 0);
        near.fov = fov;
        near.updateProjectionMatrix();
        const { held } = view;
        return held === null ? null : { low: held.low, holds: held.feet.filter((f) => f.holds).length, parts: held.feet.map((f) => f.on?.part ?? -1) };
      }, { way, whose });
      await who.page.screenshot({ path: `${out}/${name}-${way}.png`, timeout: 120_000 });
      console.log(`shot ${out}/${name}-${way}.png ${JSON.stringify(said)}`);
      if (way === 'side') check(said !== null && said.holds >= 3, `${name}: she holds on with ${said?.holds ?? 0} of her six feet`);
    };
    await Promise.all([feet(), plays(other, 9000, id, whose)]);
  }
  await words.evaluate((e) => e.remove());
  await who.page.evaluate(() => { for (const c of document.querySelectorAll('canvas')) c.style.removeProperty('display'); });
};
try {
  const anna = await joins('Anna', 'worker'), ben = await joins('Ben', 'worker'), me = anna.member().id, both = (ms, id) => Promise.all([plays(anna, ms, id, me), plays(ben, ms, id, me)]);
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
  const off = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])), sits = () => host.reins.of(me)?.sits ?? null, hers = () => anna.page.evaluate(() => { const g = window.dominion.inside, { body } = g; return { at: [body.at.wx, body.height, body.at.wz], over: body.height - g.detail.heightAt(body.at), mode: body.mode, aboard: g.saddle.isAboard, settled: g.saddle.isSettled, how: g.saddle.how, on: g.afoot.on, stands: g.fight.standsOn(window.dominion.link.me) }; });
  /** Somebody is put there: so far before the animal and to its side, or (`leg`) on a leg of it, and looks at it. */
  const puts = async (who, { x = 0, z = 0, leg, jaw = false }) => {
    const at = await who.page.evaluate(async ({ id, x, z, leg, jaw }) => {
      const g = window.dominion.inside, m = g.perils.beasts.minds.moved.find((o) => o.name === id), { body } = g, f = m.forward, l = Math.hypot(f.x, f.z), moves = g.perils.beasts.quarry.jointsOf(id);
      if (jaw) {
        // On the middle of its left mandible, from above, looking to its head.
        const { limbsOf, outOf, perchAt, perchIn, pointed } = await import('/src/game/hunters/perches.ts'), { eggs, legs, key } = moves.kind, { long, r } = limbsOf(key)[legs.length][1], perch = perchAt(eggs.length + legs.length * 3 + 1, 0, r[0], long / 2), out = { x: 0, y: 0, z: 0 }, n = { x: 0, y: 0, z: 0 }, { frame } = moves;
        perchIn(moves, perch, out);
        outOf(key, perch, n);
        pointed(moves, perch.part, n.x, n.y, n.z, n);
        Object.assign(body.up, Object.fromEntries(['x', 'y', 'z'].map((k) => [k, frame.x[k] * n.x + frame.y[k] * n.y + frame.z[k] * n.z])));
        body.at = { ...body.at, wx: out.x, wz: out.z };
        body.height = out.y;
        Object.assign(body.forward, { x: -f.x, y: -f.y, z: -f.z });
      } else if (leg === undefined) {
        body.at = { ...body.at, wx: m.at.wx + (f.x * x + f.z * z) / l, wz: m.at.wz + (f.z * x - f.x * z) / l };
        body.height = g.detail.heightAt(body.at) + 0.05;
        Object.assign(body.up, { x: 0, y: 1, z: 0 });
        const dx = m.at.wx - body.at.wx, dz = m.at.wz - body.at.wz, d = Math.hypot(dx, dz);
        Object.assign(body.forward, { x: dx / d, y: 0, z: dz / d });
      } else {
        const { perchAt, perchIn } = await import('/src/game/hunters/perches.ts'), { BARS } = await import('/src/game/hunters/places.ts'), { eggs, legs, key } = moves.kind, [, r] = BARS[key][1], z = legs[leg].long[1] * 0.75, j = legs[leg].joint + 1, out = { x: 0, y: 0, z: 0 }, way = { x: 0, y: 0, z: 0 };
        perchIn(moves, perchAt(eggs.length + leg * 3 + 1, 0, r, z), out);
        body.at = { ...body.at, wx: out.x, wz: out.z };
        body.height = out.y;
        moves.way(moves.rig.r, j * 9 + 3, body.up);
        moves.way(moves.rig.r, j * 9 + 6, way);
        Object.assign(body.forward, { x: -way.x, y: -way.y, z: -way.z });
      }
      Object.assign(body, { mode: 'surface', speed: 0 });
      // What she stood on a moment ago doesn't take her back to where that was.
      g.fight.holds.stands.delete(window.dominion.link.me);
      g.camera.startAfresh();
      return [body.at.wx, body.height, body.at.wz];
    }, { id, x, z, leg, jaw });
    for (const p of [who.member().pose, who.member().footing]) Object.assign(p, { x: Math.round(at[0] * 512), height: Math.round(at[1] * 512), z: Math.round(at[2] * 512) });
  };
  // No card before what is to be seen, and the camera nearer, as two fingers would have it.
  for (const { page } of [anna, ben]) {
    await page.addStyleTag({ content: '.hud-won, .hud-done, .hud-queen { display: none !important; }' });
    await page.evaluate(() => { window.dominion.inside.camera.wanted *= 0.62; });
  }
  // What a page draws an animal with it makes a little in every frame, and these here are slow.
  for (const { page } of [anna, ben]) await page.evaluate((species) => window.dominion.inside.perils.beasts.quarry.ready([species]), species);
  await puts(anna, { leg: 2 });
  await puts(ben, { x: 0.4, z: 2.2 });
  await both(1500, id);
  let her = await hers();
  check(her.on === id && her.over > 0.1, `she stands on a leg of it, ${her.over.toFixed(2)} cm over the ground, and it waits for her`);
  await shot(anna, `${species}-1-on-its-leg`);
  await anna.page.evaluate((id) => window.dominion.inside.getsOn(id, 'steer'), id);
  const begins = await both(350, id);
  her = await hers();
  check(her.how === 'steer' && her.aboard && sits() !== null, 'she takes it over, and her ant goes along on it, by the host as well');
  // Both at once: the time goes on meanwhile, and from a phone that says nothing for some seconds the others hear of none of its animals.
  await Promise.all([shot(anna, `${species}-2-on-her-way`), shot(ben, `${species}-2-on-her-way-ben`)]);
  await close(anna, `${species}-2-close`, me, ben, id);
  const { refused } = host.stats, climbs = await both(7000, id), jumps = (all, k) => {
    let most = 0;
    for (let i = 1; i < all.length; i += 1) if (all[i].on !== null && all[i - 1].on !== null) most = Math.max(most, off(all[i].on, all[i - 1].on) - k * (all[i].t - all[i - 1].t) / 1000);
    return most;
  };
  for (const [name, all] of [['Anna', [...begins[0], ...climbs[0]]], ['Ben', [...begins[1], ...climbs[1]]]]) {
    const those = all.filter(({ sits, her }) => sits && her !== null), far = Math.max(...those.map(({ skin }) => Math.abs(skin)));
    check(those.length > 50 && far < 0.16, `${name} sees her on its skin all the way: ${far.toFixed(3)} cm off it at the most, in ${those.length} frames`);
    check(jumps(those, 2.5) < 0.15, `and without a jump: ${jumps(those, 2.5).toFixed(3)} cm more from one frame to the next than she crawls`);
  }
  check((await hers()).settled, 'she has come to her seat and lies there');
  await shot(anna, `${species}-3-at-her-seat`);
  await close(anna, `${species}-3-close`, me, ben, id);
  await both(2500, id);
  await close(ben, `${species}-3-close-ben`, me, anna, id);
  await both(1500, id);
  await Promise.all([shot(ben, `${species}-3-at-her-seat-ben`), plays(anna, 9000, id, me)]);
  await anna.page.keyboard.down('KeyW');
  const goes = await both(3500, id);
  await shot(anna, `${species}-4-it-walks-with-her`);
  await close(anna, `${species}-4-close`, me, ben, id);
  await anna.page.keyboard.up('KeyW');
  const way = off(goes[0].at(-1).at, goes[0][0].at), same = (all) => { const on = all.filter((f) => f.on !== null).map((f) => f.on), mid = on.at(-1); return Math.max(...on.map((o) => off(o, mid))); };
  check(way > 10, `it walks off with her, ${way.toFixed(0)} cm`);
  check(same(goes[0]) < 0.12 && same(goes[1].filter(({ sits }) => sits)) < 0.12, `and she stays on her seat: ${same(goes[0]).toFixed(3)} cm for Anna, ${same(goes[1]).toFixed(3)} cm for Ben`);
  const a = goes[0].at(-1).on, b = goes[1].filter(({ on }) => on !== null).at(-1)?.on;
  check(b !== undefined && off(a, b) < 0.15, `the same one on both screens, ${b === undefined ? '-' : off(a, b).toFixed(3)} cm apart`);
  check(host.stats.refused === refused, 'nobody is put back');
  await both(1200, id);
  await puts(ben, { x: 0.4, z: 2.2 });
  await both(900, id);
  await Promise.all([shot(ben, `${species}-5-ben-sees-her`), plays(anna, 9000, id, me)]);
  const pill = await anna.page.evaluate(() => [...document.querySelectorAll('.pill')].filter((e) => !e.hidden).map((e) => e.textContent.trim()).join(', '));
  check(/Back to ant/.test(pill) && !/Pick up/.test(pill), `the pill says: ${pill}`);
  const before = await hers();
  check(await taps(anna, '[data-button="act"]', 'Back to ant'), 'she taps Back to ant');
  await both(1500, id);
  her = await hers();
  check(her.how === null && her.stands === id && off(her.at, before.at) < 0.3 && her.over > 0.1, `and is in her, on its back, standing there: ${off(her.at, before.at).toFixed(3)} cm from where she lay, ${her.over.toFixed(2)} cm over the ground`);
  check(sits() === null, 'and the host knows it');
  await shot(anna, `${species}-6-back-in-her-on-its-back`);
  const still = await both(4000, id);
  check(off(still[0].at(-1).at, still[0][0].at) < 0.5 && (await hers()).stands === id, `it stands still as long as she is on it: ${off(still[0].at(-1).at, still[0][0].at).toFixed(2)} cm in 4 s`);
  await anna.page.keyboard.down('KeyW');
  for (let i = 0; i < 12 && (await hers()).stands === id; i += 1) await both(400, id);
  await anna.page.keyboard.up('KeyW');
  await both(1500, id);
  her = await hers();
  check(her.stands === null && Math.abs(her.over) < 0.5 && her.mode === 'surface', `she walks off it by herself and stands on the ground (${her.over.toFixed(2)} cm over it)`);
  // From the ground onto it by the keyboard: before the foot of a leg, and straight on. It was told to follow, and holds still for her as soon as she is at it. A leg is thin, and she may go by it: then the next one.
  await anna.page.evaluate((id) => { const { link, inside } = window.dominion; link.order({ who: 'one', one: id, order: 'follow', far: 'normal' }); inside.mine.change({ pace: 'forage' }); }, id);
  await both(1500, id);
  let many = 0;
  const legs = [1, 5, 0, 4, 2, 3, 5, 4, 2], where = () => anna.page.evaluate((id) => { const m = window.dominion.inside.perils.beasts.minds.moved.find((o) => o.name === id); return [m.at.wx, m.height, m.at.wz]; }, id);
  let tried = 0;
  for (const leg of legs) {
    tried += 1;
    await anna.page.evaluate(({ id, leg }) => {
      const g = window.dominion.inside, moves = g.perils.beasts.quarry.jointsOf(id), { legs } = moves.kind, tip = new Float64Array(3), hip = new Float64Array(3), foot = { x: 0, y: 0, z: 0 }, root = { x: 0, y: 0, z: 0 }, { body } = g;
      moves.rig.spot(legs[leg].joint + 2, 0, 0, legs[leg].long[2], tip);
      moves.rig.spot(legs[leg].joint, 0, 0, 0, hip);
      moves.world(tip, 0, foot);
      moves.world(hip, 0, root);
      const dx = root.x - foot.x, dz = root.z - foot.z, l = Math.hypot(dx, dz);
      body.at = { ...body.at, wx: foot.x - (dx / l) * 2, wz: foot.z - (dz / l) * 2 };
      body.height = g.detail.heightAt(body.at) + 0.02;
      Object.assign(body.up, { x: 0, y: 1, z: 0 });
      Object.assign(body.forward, { x: dx / l, y: 0, z: dz / l });
      Object.assign(body, { mode: 'surface', speed: 0 });
      g.camera.startAfresh();
    }, { id, leg });
    await both(300, id);
    await anna.page.keyboard.down('KeyW');
    for (let i = 0; i < 25 && (await hers()).over < 0.25; i += 1) await both(100, id);
    await anna.page.keyboard.up('KeyW');
    await both(900, id);
    const now = await hers(), from = await where();
    await both(1000, id);
    const moved = off(await where(), from);
    if (now.on === id) many += 1;
    console.log(`     2 cm before leg ${leg}, straight on: ${now.on === id ? `on it, ${now.over.toFixed(2)} cm up, and it goes ${moved.toFixed(2)} cm in the next second` : 'not on it'}`);
    // The last one she gets onto is the one it goes on from.
    if (now.on === id && tried >= 6) break;
  }
  check(many >= 2, `told to follow it lets her climb on: ${many} of ${tried} times, without her steering at all`);
  her = await hers();
  check(her.on === id, `the last time as well, and she stands ${her.over.toFixed(2)} cm up`);
  if (her.on === id) {
    await puts(ben, { x: 0.3, z: 1.9 });
    await both(600, id);
    await shot(anna, `${species}-7-climbed-by-herself`);
    await anna.page.evaluate((id) => window.dominion.inside.getsOn(id, 'steer'), id);
    await both(500, id);
    check((await hers()).aboard, 'and from there she goes along on it');
    // What Ben has before him of it, without any words over it. Anna plays on meanwhile, or he would hear nothing more of her animal.
    const sees = async (name) => {
      await ben.page.evaluate(() => { window.dominion.inside.camera.pitch = 0.22; });
      const words = await ben.page.addStyleTag({ content: 'body * { visibility: hidden !important; } body canvas { visibility: visible !important; }' });
      await Promise.all([shot(ben, name), plays(anna, 9000, id, me)]);
      await words.evaluate((e) => e.remove());
    };
    await sees(`${species}-8-on-her-way-for-ben`);
    await both(5000, id);
    await sees(`${species}-9-at-her-seat-for-ben`);
    await anna.page.evaluate(() => window.dominion.inside.saddle.ends());
    await both(1200, id);
  }
  if (species === 'stag-beetle') {
    // The last ride has to be over, or she is still on her seat by it.
    for (let i = 0; i < 20 && (await hers()).how !== null; i += 1) await both(400, id);
    const onPart = () => anna.page.evaluate(async (id) => { const { perchOn } = await import('/src/game/hunters/perches.ts'), g = window.dominion.inside, { body } = g; return perchOn(g.perils.beasts.quarry.jointsOf(id), { x: body.at.wx, y: body.height, z: body.at.wz }, 0.25)?.part ?? -1; }, id), isJaw = (part) => part >= 21 && part < 27;
    await puts(anna, { jaw: true });
    await both(1500, id);
    her = await hers();
    const part = await onPart();
    check(her.on === id && isJaw(part), `she stands on a mandible of it (part ${part}), ${her.over.toFixed(2)} cm over the ground`);
    await shot(anna, `${species}-10-on-a-mandible`);
    await both(1500, id);
    const there = await ben.page.evaluate((who) => { const { link, inside } = window.dominion; return { on: link.beasts.standsOf(who, link.worldMs())?.at.part ?? -1, drawn: inside.standers.has(who) }; }, me);
    check(isJaw(there.on) && there.drawn, `and Ben's phone knows on which part: ${there.on}`);
    await close(ben, `${species}-10-mandible-ben`, me, anna, id);
    await both(1500, id);
    await anna.page.evaluate((id) => window.dominion.inside.getsOn(id, 'steer'), id);
    await both(500, id);
    check((await hers()).aboard, 'and from there she goes along on it as well');
    await close(anna, `${species}-10-mandible`, me, ben, id);
    await anna.page.evaluate(() => window.dominion.inside.saddle.ends());
    await both(1500, id);
  }
  // Her line breaks while she is on it.
  await puts(anna, { leg: 3 });
  await both(1500, id);
  await anna.page.evaluate((id) => window.dominion.inside.getsOn(id, 'steer'), id);
  await both(1500, id);
  check((await hers()).aboard, 'on a hind leg of it she takes it over again');
  for (const socket of sockets.clients) { socket.terminate(); break; }
  await both(1200, id);
  const gone = host.reins.list().length;
  await both(6000, id);
  her = await hers();
  check(gone === 0 && !her.aboard && her.how === null, `the line breaks: nobody goes along on anything, and back again she is on her own feet (${her.over.toFixed(2)} cm over the ground, ${her.stands === null ? 'not on it' : 'on it'})`);
  // And beside it she only follows.
  await puts(anna, { x: 3, z: 3 });
  await both(1200, id);
  await anna.page.evaluate((id) => window.dominion.inside.getsOn(id, 'steer'), id);
  await both(1200, id);
  her = await hers();
  check(her.how === 'steer' && !her.aboard && sits() === null, 'beside it she follows, as ever');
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
