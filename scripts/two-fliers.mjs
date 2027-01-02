/**
 * TWO PLAYERS, AND A HOUSEFLY THAT TAKES ONE OF THEIR ANTS INTO THE AIR, for real: as in `two-riders.mjs`, the game out of `src/` in two headless pages, real sockets and the real host. Her ant is set on a leg of her fly, crawls to her seat, and the fly goes up, turns hard, dives, comes down on a
 * stem, and lands by itself before the player is back in her. Then she is set on one of its wings, and it has to wait for her.
 *
 *   node scripts/two-fliers.mjs [out-dir]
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
const { WebSocketServer } = require('ws'), [out = '.scratch/two-fliers', species = 'housefly'] = process.argv.slice(2), failures = [];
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
    const g = d.inside, it = id === undefined ? undefined : g.insects.shown.find((m) => m.id === id);
    if (it !== undefined) {
      // Each of the two ants as it is drawn, and how far that is from the skin of the animal as it is drawn here. On hers: how far she is from her seat.
      const moves = g.jointsOf(id), who = anna === d.link.me ? g.me.group : g.others.get(anna)?.view.group, here = who?.visible !== true ? null : toWorldOf(who.position), now = d.link.beasts.rideOf(anna), n = { x: 0, y: 0, z: 0 }, frame = { x: 0, y: 0, z: 0 };
      const skin = here === null || moves === null ? null : skinGap(moves, intoFrame(moves, { x: here[0], y: here[1], z: here[2] }, frame), n) * moves.frame.size;
      all.push({ t, at: [it.at.wx, it.height, it.at.wz], is: it.behaviour, her: here, on: skin === null ? null : [frame.x, frame.y, frame.z].map((v) => v * moves.frame.size), skin, sits: now?.sits !== undefined, rides: g.saddle.isAboard, settled: g.saddle.isSettled });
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
  // To a place with nothing upright round it, for what rises there by itself may not come up under a leaf or beside a trunk. The land is the same in every run, and what grows there only here.
  const open = await anna.page.evaluate(() => {
    const g = window.dominion.inside, { body } = g, hit = { distance: 0, normal: { x: 0, y: 0, z: 0 }, kind: 'soil' };
    let best = { far: -1, x: 0, z: 0 };
    for (let k = 0; k < 600 && best.far < 150; k += 1) {
      const r = 9 * Math.sqrt(k), a = k * 2.399963, wx = body.at.wx + Math.sin(a) * r, wz = body.at.wz + Math.cos(a) * r;
      let far = 4;
      const isFree = (d) => Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8).every((t) => [12, 24, 40, 60, 85, 110].every((up) => { const at = { ...body.at, wx: wx + Math.sin(t) * d, wz: wz + Math.cos(t) * d }; return g.still.nearest(at, g.detail.heightAt(at) + up, hit).distance > 2.8; }));
      while (far < 150 && isFree(far)) far += 4;
      if (far > best.far) best = { far, x: wx, z: wz };
    }
    return best;
  });
  check(open.far >= 40, `a place with nothing upright for ${open.far} cm all round`);
  for (const [who, dx] of [[anna, 0], [ben, 7]]) {
    const at = await who.page.evaluate(([wx, wz]) => {
      const g = window.dominion.inside, { body } = g;
      body.at = { ...body.at, wx, wz };
      body.height = g.detail.heightAt(body.at) + 0.05;
      Object.assign(body, { mode: 'surface', speed: 0 });
      Object.assign(body.up, { x: 0, y: 1, z: 0 });
      return [body.at.wx, body.height, body.at.wz];
    }, [open.x + dx, open.z]);
    for (const p of [who.member().pose, who.member().footing]) Object.assign(p, { x: Math.round(at[0] * 512), height: Math.round(at[1] * 512), z: Math.round(at[2] * 512) });
  }
  await both(2000);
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
  const off = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])), sits = () => host.reins.of(me)?.sits ?? null;
  const hers = () => anna.page.evaluate((id) => {
    const g = window.dominion.inside, { body } = g, it = g.insects.shown.find((m) => m.id === id);
    return { at: [body.at.wx, body.height, body.at.wz], over: body.height - g.detail.heightAt(body.at), mode: body.mode, aboard: g.saddle.isAboard, settled: g.saddle.isSettled, how: g.saddle.how, on: g.afoot.on, stands: g.fight.standsOn(window.dominion.link.me), keeps: g.saddle.keepsDown, fly: it === undefined ? null : { is: it.behaviour, over: it.height - g.detail.heightAt(it.at), up: it.up }, flies: g.saddle.mount?.body?.mode ?? null };
  }, id);
  /** She is put on a part of it, where it sits: a leg, or its left wing. */
  const puts = async (on) => {
    const at = await anna.page.evaluate(async ({ id, on }) => {
      const g = window.dominion.inside, parts = g.jointsOf(id), { body } = g, { bodyPartOf, outOf, partsIn, perchAt, perchIn, pointed } = await import('/src/game/hunters/perches.ts'), { eggs } = parts.kind, all = partsIn('housefly');
      const part = on === 'wing' ? all.findIndex((_, i) => bodyPartOf('housefly', i) === 'wing:0') : eggs.length + 3 * 2 + 1, { pad, stick } = all[part];
      const perch = pad !== null ? perchAt(part, 0, pad.r[1], pad.at[2] * 1.4) : perchAt(part, 0, stick.r[0], stick.long * 0.5), out = { x: 0, y: 0, z: 0 }, n = { x: 0, y: 0, z: 0 }, { frame } = parts;
      perchIn(parts, perch, out);
      outOf('housefly', perch, n);
      pointed(parts, part, n.x, n.y, n.z, n);
      Object.assign(body.up, Object.fromEntries(['x', 'y', 'z'].map((k) => [k, frame.x[k] * n.x + frame.y[k] * n.y + frame.z[k] * n.z])));
      Object.assign(body.forward, { ...frame.z });
      body.at = { ...body.at, wx: out.x, wz: out.z };
      body.height = out.y;
      Object.assign(body, { mode: 'surface', speed: 0 });
      g.fight.holds.stands.delete(window.dominion.link.me);
      g.camera.startAfresh();
      return [body.at.wx, body.height, body.at.wz];
    }, { id, on });
    const m = anna.member();
    for (const p of [m.pose, m.footing]) Object.assign(p, { x: Math.round(at[0] * 512), height: Math.round(at[1] * 512), z: Math.round(at[2] * 512) });
  };
  const holds = (key, on) => anna.page.keyboard[on ? 'down' : 'up'](key), taps1 = async (key) => { await holds(key, true); await both(80, id); await holds(key, false); };
  for (const { page } of [anna, ben]) {
    await page.addStyleTag({ content: '.hud-won, .hud-done, .hud-queen { display: none !important; }' });
    await page.evaluate(() => { window.dominion.inside.camera.wanted *= 0.7; });
  }
  // It sits down beside her by itself, and stays as soon as she is on it.
  for (let i = 0; i < 40 && !['idle', 'feed', 'rest'].includes((await hers()).fly?.is); i += 1) await both(400, id);
  await puts('leg');
  await both(1500, id);
  let her = await hers();
  check(her.on === id && her.fly.is !== 'fly', `she stands on a leg of it, ${her.over.toFixed(2)} cm over the ground, and it sits still for her (${her.fly.is})`);
  await shot(anna, '1-on-its-leg');
  await both(6000, id);
  check((await hers()).on === id, 'and after some seconds it still does');
  await anna.page.evaluate((id) => window.dominion.inside.getsOn(id, 'steer'), id);
  await both(400, id);
  her = await hers();
  check(her.how === 'steer' && her.aboard && sits() !== null, 'she takes it over, and her ant goes along on it, by the host as well');
  const climbs = await both(4000, id);
  for (const [name, all] of [['Anna', climbs[0]], ['Ben', climbs[1]]]) {
    const those = all.filter(({ sits, her }) => sits && her !== null), far = Math.max(...those.map(({ skin }) => Math.abs(skin)));
    check(those.length > 30 && far < 0.16, `${name} sees her on its skin all the way: ${far.toFixed(3)} cm off it at the most, in ${those.length} frames`);
  }
  check((await hers()).settled, 'she has come to her seat and lies there');
  await close(anna, '2-at-her-seat', me, ben, id);
  /**
   * From here on up on the stick is the way that is free farthest from where it is, or what it flies into it sits down on, and there it would stay. The land is the same every time, but how far these pages get in a second isn't.
   * Looked at about as high as it is, and by as much as the fly is wide.
   */
  const clears = async () => {
    const free = await anna.page.evaluate(async () => {
      const d = window.dominion, g = d.inside, { mount } = g.saddle, { body } = mount, hit = { distance: 0, normal: { x: 0, y: 0, z: 0 }, kind: 'soil' };
      let best = { turn: 0, far: -1 };
      for (let k = 0; k < 32; k += 1) {
        const turn = (k * Math.PI) / 16;
        let far = 0;
        // What it has just come up beside is none of that.
        for (far = 5; far < 320; far += 2.5) {
          const at = { ...body.at, wx: body.at.wx + Math.sin(turn) * far, wz: body.at.wz + Math.cos(turn) * far };
          if ([-12, -6, 0, 6, 12, 20].some((up) => g.still.nearest(at, Math.max(body.height + up, g.detail.heightAt(at) + 5), hit).distance < 2.6)) break;
        }
        if (far > best.far) best = { turn, far };
      }
      // As a thumb would have it, with the camera behind it that way.
      window.turn = best.turn;
      window.was ??= mount.step.bind(mount);
      mount.step = (wish, ...more) => window.was({ ...wish, look: { x: Math.sin(best.turn), y: 0, z: Math.cos(best.turn) }, right: { x: -Math.cos(best.turn), y: 0, z: Math.sin(best.turn) } }, ...more);
      return best.far;
    });
    check(free >= 150, `there is nothing upright before it for ${free.toFixed(0)} cm`);
  };
  /** Off whatever it sits on, and a little up. */
  const rises = async () => {
    if ((await hers()).flies === 'air') return;
    await taps1('Space');
    await holds('KeyE', true);
    await both(700, id);
    await holds('KeyE', false);
  };
  const { refused } = host.stats;
  await taps1('Space');
  await holds('KeyE', true);
  await both(1500, id);
  await holds('KeyE', false);
  await clears();
  await holds('KeyW', true);
  her = await hers();
  check(her.flies === 'air' && her.aboard && her.fly.over > 20, `it takes off with her, ${her.fly.over.toFixed(0)} cm up`);
  await shot(anna, '3-in-the-air');
  await both(1200, id);
  await close(anna, '3-in-the-air-close', me, ben, id);
  await both(1200, id);
  // Ben is under it, or he would be too far off by now to see any of it.
  // `ahead`: so far on, cm, the way it is about to fly: it is past him in no time, and a small ant a meter off isn't drawn.
  const under = async (ahead = 0) => {
    const at = await anna.page.evaluate(({ id, ahead }) => { const it = window.dominion.inside.insects.shown.find((m) => m.id === id), turn = window.turn ?? 0; return [it.at.wx + Math.sin(turn) * ahead, it.at.wz + Math.cos(turn) * ahead]; }, { id, ahead }), stood = await ben.page.evaluate(([wx, wz]) => {
      const g = window.dominion.inside, { body } = g;
      body.at = { ...body.at, wx, wz };
      body.height = g.detail.heightAt(body.at) + 0.05;
      Object.assign(body, { mode: 'surface', speed: 0 });
      Object.assign(body.up, { x: 0, y: 1, z: 0 });
      g.camera.startAfresh();
      return [body.at.wx, body.height, body.at.wz];
    }, at), m = ben.member();
    for (const q of [m.pose, m.footing]) Object.assign(q, { x: Math.round(stood[0] * 512), height: Math.round(stood[1] * 512), z: Math.round(stood[2] * 512) });
  };
  await holds('KeyW', false);
  // Low over him: a small ant a meter up is no longer drawn at all.
  const sinks = async () => { await holds('KeyQ', true); for (let i = 0; i < 30 && (await hers()).fly.over > 14; i += 1) await both(80, id); await holds('KeyQ', false); await both(300, id); };
  await sinks();
  await under();
  await both(1200, id);
  await rises();
  await clears();
  await under(45);
  await both(700, id);
  await holds('KeyW', true);
  // Hard to one side, and back: it leans as far as it does.
  await holds('KeyA', true);
  const left = await both(350, id);
  await close(anna, '4-banking', me, ben, id);
  await holds('KeyA', false);
  await holds('KeyD', true);
  const right = await both(900, id);
  await holds('KeyD', false);
  await holds('KeyW', false);
  await both(400, id);
  await sinks();
  await under();
  await both(1500, id);
  console.log(`     for Ben: ${JSON.stringify(await ben.page.evaluate(({ id, me }) => { const g = window.dominion.inside, it = g.insects.shown.find((m) => m.id === id), view = g.others.get(me)?.view; return { fly: it === undefined ? null : [it.behaviour, Math.round(it.height - g.body.height), Math.round(Math.hypot(it.at.wx - g.body.at.wx, it.at.wz - g.body.at.wz))], joints: g.jointsOf(id) !== null, ant: view === undefined ? null : [view.group.visible, view.detail], sits: window.dominion.link.beasts.rideOf(me)?.sits !== undefined }; }, { id, me }))}`);
  await close(ben, '5-in-the-air-for-ben', me, anna, id);
  const air = [0, 1].map((i) => [...left[i], ...right[i]].filter(({ on }) => on !== null).map(({ on }) => on)), spread = (all) => Math.max(...all.map((o) => off(o, all.at(-1))));
  check(Math.min(air[0].length, air[1].length) > 15 && spread(air[0]) < 0.12 && spread(air[1]) < 0.12, `she stays on her seat through it: ${spread(air[0]).toFixed(3)} cm for Anna, ${spread(air[1]).toFixed(3)} cm for Ben, in ${air[0].length} and ${air[1].length} frames`);
  check(host.stats.refused === refused, 'nobody is put back');
  // Onto something upright: the nearest there is, from right before it, and in the air.
  await rises();
  await anna.page.evaluate(() => { window.dominion.inside.saddle.mount.step = window.was; });
  const wall = await anna.page.evaluate(() => {
    const g = window.dominion.inside, { body } = g.saddle.mount, hit = { distance: 0, normal: { x: 0, y: 0, z: 0 }, kind: 'soil' };
    let best = null;
    for (let r = 2; r < 45 && best === null; r += 2) for (let k = 0; k < 24 && best === null; k += 1) {
      const a = (k * Math.PI) / 12, at = { ...body.at, wx: body.at.wx + Math.sin(a) * r, wz: body.at.wz + Math.cos(a) * r }, height = g.detail.heightAt(at) + 3.5;
      g.still.nearest(at, height, hit);
      if (hit.distance > 1.5 && hit.distance < 4 && Math.abs(hit.normal.y) < 0.25) best = { at, height, turn: Math.atan2(-hit.normal.x, -hit.normal.z), far: hit.distance };
    }
    if (best === null) return null;
    body.at = best.at;
    body.height = best.height;
    Object.assign(body.velocity, { x: 0, y: 0, z: 0 });
    return best;
  });
  if (wall === null) console.log('     nothing upright near enough to land on');
  else {
    await both(200, id);
    await anna.page.evaluate(async (turn) => {
      // Straight at it, as a thumb would have it.
      const d = window.dominion, { mount } = d.inside.saddle, { STILL } = await import('/src/game/ants/body.ts');
      const { was } = window;
      mount.step = () => was({ ...STILL, look: { x: Math.sin(turn), y: 0, z: Math.cos(turn) }, right: { x: -Math.cos(turn), y: 0, z: Math.sin(turn) }, moveY: 1, pace: 4 });
      window.back = () => { mount.step = was; };
    }, wall.turn);
    await both(900, id);
    await anna.page.evaluate(() => window.back());
    await both(500, id);
    her = await hers();
    check(her.flies === 'surface' && her.fly.up.y < 0.5 && her.aboard, `it has come down on something upright with her on it (${her.flies}, up ${her.fly.up.y.toFixed(2)}, ${her.fly.over.toFixed(1)} cm over the ground)`);
    await shot(anna, '6-on-a-wall');
    await close(anna, '6-on-a-wall-close', me, ben, id);
    await taps1('Space');
  }
  // Back to her up there.
  if ((await hers()).flies !== 'air') await taps1('Space');
  await holds('KeyE', true);
  await both(1200, id);
  await holds('KeyE', false);
  her = await hers();
  const high = her.fly.over;
  await anna.page.evaluate(() => { window.said = []; const g = window.dominion.inside, say = g.say.bind(g); g.say = (words, ...more) => { if (words) window.said.push(words); return say(words, ...more); }; window.dominion.inside.saddle.ends(); });
  await both(250, id);
  await shot(anna, '7-it-lands-first');
  for (let i = 0; i < 30 && (await hers()).how !== null; i += 1) await both(400, id);
  await both(1500, id);
  her = await hers();
  const said = await anna.page.evaluate(() => window.said);
  check(said.some((w) => w.endsWith('lands first')), `it is said: ${said.join(' / ')}`);
  check(her.how === null && her.stands === id && her.fly.is !== 'fly' && her.fly.over < 3, `from ${high.toFixed(0)} cm up it has landed by itself, and the player is in her on its back (${her.stands}, ${her.fly.is}, ${her.over.toFixed(2)} cm over the ground)`);
  await shot(anna, '8-back-in-her');
  await both(5000, id);
  her = await hers();
  check(her.stands === id && her.fly.is !== 'fly', 'and it stays there with her');
  // On a wing.
  await puts('wing');
  await both(900, id);
  await anna.page.evaluate((id) => { window.said.length = 0; window.dominion.inside.getsOn(id, 'steer'); }, id);
  // The tap in the very frames after she goes along on it: she is off the wing in less than a second, and from out here that may be too late.
  const tapped = await anna.page.evaluate(async () => {
    const d = window.dominion, g = d.inside, key = (type) => window.dispatchEvent(new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true })), step = async (n) => { for (let i = 0; i < n; i += 1) { await new Promise((r) => setTimeout(r, 15)); d.step(1 / 60, false); } };
    for (let i = 0; i < 300 && !g.saddle.isAboard; i += 1) await step(1);
    const on = g.saddle.keepsDown;
    key('keydown');
    await step(4);
    key('keyup');
    await step(2);
    return { on, keeps: g.saddle.keepsDown, flies: g.saddle.mount?.body?.mode ?? null };
  });
  check(tapped.flies === 'surface' && tapped.on === 'Your ant is on its wing' && tapped.keeps === tapped.on, `with her on a wing it doesn't take off (${tapped.on}, ${tapped.flies})`);
  await shot(anna, '9-on-its-wing', 1);
  for (let i = 0; i < 30 && (await hers()).flies === 'surface'; i += 1) await both(150, id);
  her = await hers();
  check(her.flies === 'air' && her.aboard && (await anna.page.evaluate(() => window.said.filter((w) => w === 'Your ant is on its wing').length)) === 1, 'it is said once, and as soon as she is off it, it goes up by itself');
  await both(1500, id);
  // Her line breaks up there.
  for (const socket of sockets.clients) { socket.terminate(); break; }
  await both(1200, id);
  const gone = host.reins.list().length;
  await both(9000, id);
  her = await hers();
  check(gone === 0 && !her.aboard && her.how === null && her.over < 3, `the line breaks: nobody goes along on anything, and she is down again (${her.over.toFixed(2)} cm over the ground, ${her.stands === null ? 'not on it' : 'on it'})`);
  const cost = await anna.page.evaluate((id) => { const g = window.dominion.inside, t = performance.now(); for (let i = 0; i < 300; i += 1) { g.insects.pictures += 1; g.jointsOf(id); } return (performance.now() - t) / 300; }, id);
  console.log(`     reading its joints off its bones takes ${cost.toFixed(3)} ms a frame here`);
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
