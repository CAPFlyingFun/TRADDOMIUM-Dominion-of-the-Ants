/**
 * THE REAL SERVER UNDER A FULL ROOM, on this machine (`worker/`, run by wrangler): how much of its time a room takes, and what becomes of phones that go without a word. The phones are the game's own links over real sockets, without a picture; each walks about and has two wild animals to walk.
 * What a room costs in bytes, by kind, `tests/game/roomCosts.test.ts` counts more exactly. This is for what only the real server can say.
 *
 *   node scripts/room-server.mjs [--players=2,6,12] [--seconds=20] [--goes]
 *
 * With --goes it also closes one phone, silences another and sends a third with an older version, and says when the others hear of it (about a minute and a half).
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url), { WebSocket } = require('ws');
const args = process.argv.slice(2), flag = (name, or) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or;
const rooms = flag('players', '2,6,12').split(',').map(Number), seconds = Number(flag('seconds', '20')), port = 5100 + Math.floor(Math.random() * 400), kept = mkdtempSync(join(tmpdir(), 'dominion-cost-'));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const site = await createServer({ root: ROOT, configFile: resolve(ROOT, 'vite.config.ts'), cacheDir: resolve(ROOT, '.scratch/vite-webs'), logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null } });
const load = (file) => site.ssrLoadModule(`/src/${file}`);
const [{ HostedLink }, { readFrame, PROTOCOL }, { DEFAULT_SETTINGS }, { insectName }, { cellAt }, { Wilds }, { BEASTS, writeBeasts }, { packTurn }, { world }] = [
  await load('game/net/HostedLink.ts'), await load('game/net/protocol.ts'), await load('game/settings.ts'), await load('game/life/names.ts'), await load('engine/world/objects/cells.ts'), await load('game/wild/Wilds.ts'), await load('game/net/beasts.ts'), await load('game/net/pose.ts'), await load('engine/world/coords.ts'),
];

const server = spawn('npx', ['wrangler', 'dev', '--config', 'worker/wrangler.toml', '--local', '--ip', '127.0.0.1', '--port', String(port), '--persist-to', kept, '--var', 'BORN_AS:1'], { cwd: ROOT, stdio: 'ignore', detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CLOUDFLARE_CF_FETCH_ENABLED: 'false' } });
process.on('exit', () => {
  try {
    process.kill(-server.pid, 'SIGKILL');
  } catch {
    // Already gone.
  }
  rmSync(kept, { recursive: true, force: true });
});
for (let i = 0; ; i += 1) {
  if (await fetch(`http://127.0.0.1:${port}/health`).then((r) => r.ok, () => false)) break;
  if (i > 120) throw new Error('the server never answered');
  await pause(500);
}

/** ms of the machine's time that the server's own processes have had so far: those of our own group that run the rooms. */
const spent = () => readdirSync('/proc').filter((pid) => /^\d+$/.test(pid)).reduce((sum, pid) => {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, 'utf8'), rest = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
    return stat.includes('(workerd)') && Number(rest[2]) === server.pid ? sum + (Number(rest[11]) + Number(rest[12])) * 10 : sum;
  } catch {
    return sum;
  }
}, 0);

/** The game's own wire, over a socket of node's. It counts what goes over it. */
class Wire {
  state = 'idle'; up = [0, 0]; down = [0, 0]; hears = () => {}; closed = () => {};
  constructor(room) { this.room = room; }
  connect() {
    this.socket = new WebSocket(`ws://127.0.0.1:${port}/room/${this.room}`, { origin: `http://localhost:${port}` });
    this.socket.on('message', (raw, isBinary) => {
      this.down[0] += raw.length;
      this.down[1] += 1;
      if (!this.deaf) this.hears(readFrame(isBinary ? raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) : raw.toString(), Infinity));
    });
    this.socket.on('close', () => { this.state = 'closed'; this.closed(); });
    return new Promise((good, bad) => {
      this.socket.on('open', () => { this.state = 'open'; good(); });
      this.socket.on('error', bad);
    });
  }
  disconnect() { this.state = 'closed'; this.socket.close(); }
  send(m) {
    const frame = m instanceof Uint8Array ? m : JSON.stringify(m);
    this.up[0] += frame.length;
    this.up[1] += 1;
    this.socket.send(frame);
  }
  onMessage(cb) { this.hears = cb; return () => {}; }
  onClose(cb) { this.closed = cb; return () => {}; }
}

const wilds = new Wilds(), KINDS = ['wolf-spider', 'jumping-spider', 'stag-beetle', 'cane-spider'];
async function comes(room, n) {
  let wire = null;
  const link = new HostedLink({ identity: { playerId: `p-cost${String(n).padStart(4, '0')}`, name: `Bot ${n}`, kind: 'worker' }, settings: { ...DEFAULT_SETTINGS, requireTutorial: 0 }, solo: false, now: () => performance.now(), random: Math.random, dial: () => (wire = new Wire(room)) });
  await link.ready;
  const at = link.spawn, { cx, cz } = cellAt(at), mine = [];
  for (let i = 0; mine.length < 2 && i < 60; i += 1) {
    const name = insectName(KINDS[(n + i) % 4], cx, cz, n * 5 + i);
    if (wilds.who(name, link.settings.now) !== null) mine.push(name);
  }
  const bot = { n, link, mine, get wire() { return wire; }, beatAt: 0 };
  bot.stop = setInterval(() => {
    if (bot.asleep) return;
    const t = performance.now() / 1000, a = t * 0.5 + n, spot = world(at.wx + 8 * Math.sin(a), at.wz + 8 * Math.cos(a));
    link.update({ at: spot, height: 200, up: { x: 0, y: 1, z: 0 }, forward: { x: Math.cos(a), y: 0, z: -Math.sin(a) }, speed: 4, mode: 'surface', repose: 'up' }, 1);
    if (link.status.state !== 'online' || performance.now() - bot.beatAt < 95) return;
    bot.beatAt = performance.now();
    wire.send(writeBeasts(BEASTS, performance.now(), mine.map((name, i) => {
      const b = t + i * 2 + n;
      return { name, x: Math.round((at.wx + 40 * Math.sin(b * 0.3)) * 512), z: Math.round((at.wz + 40 * Math.cos(b * 0.3)) * 512), height: 200 * 512, turn: packTurn({ x: 0, y: 1, z: 0 }, { x: Math.sin(b), y: 0, z: Math.cos(b) }), speed: 600, act: 'walks', since: 1, weary: 0, after: null, holds: false, inWeb: false, free: false, under: false, limp: false, wants: false };
    })));
  }, 16);
  return bot;
}

const rows = [];
for (const players of rooms) {
  const all = [];
  for (let n = 1; n <= players; n += 1) all.push(await comes(`cost-${players}`, n));
  await pause(3000);
  const sum = (way, k) => all.reduce((s, { wire }) => s + wire[way][k], 0), was = [sum('up', 0), sum('up', 1), sum('down', 0), sum('down', 1)], had = spent(), began = performance.now();
  await pause(seconds * 1000);
  const s = (performance.now() - began) / 1000, per = [sum('up', 0), sum('up', 1), sum('down', 0), sum('down', 1)].map((v, k) => Math.round(((v - was[k]) / players / s) * 10) / 10);
  rows.push({ players, 'up B/s': per[0], 'up msg/s': per[1], 'down B/s': per[2], 'down msg/s': per[3], 'server ms/s': Math.round((spent() - had) / s), refused: all.reduce((n, { link }) => n + link.status.refused, 0), sees: Math.min(...all.map(({ link }) => link.others().length)), trip: Math.round(Math.max(...all.map(({ link }) => link.status.roundTripMs ?? 0))) });
  for (const { link, stop } of all) {
    clearInterval(stop);
    link.close();
  }
  await pause(1000);
}
{
  const had = spent();
  await pause(5000);
  console.log(`with nobody in any room the server takes ${Math.round((spent() - had) / 5)} ms a second`);
}
console.table(rows);

let good = rows.every((r) => r.refused === 0 && r.sees === r.players - 1);
if (args.includes('--goes')) {
  const [ana, bo, cy] = [await comes('goes', 1), await comes('goes', 2), await comes('goes', 3)], heard = [];
  let began = 0;
  const after = () => Math.round((performance.now() - began) / 1000);
  await pause(500);
  const { wire } = ana, { hears } = wire;
  wire.hears = (m) => {
    if (m?.kind === 'said') for (const { text } of m.lines) heard.push([after(), text]);
    hears(m);
  };
  began = performance.now();
  // One is closed: its socket goes at once. The other falls silent, with the socket open: a phone in a pocket.
  clearInterval(bo.stop);
  bo.link.beat = () => {};
  bo.wire.socket.terminate();
  cy.asleep = cy.wire.deaf = true;
  const older = new Wire('goes');
  const words = await new Promise((r) => {
    older.onMessage((m) => r(m));
    void older.connect().then(() => older.send({ kind: 'hello', protocol: PROTOCOL - 1, player: 'p-cost0009', name: 'Old', ant: 'worker', settings: {}, again: false }));
  });
  console.log(`an older version is told: ${JSON.stringify(words)}`);
  while (heard.length < 2 && after() < 75) await pause(500);
  console.log(`closed and silent at 0 s. The third heard: ${heard.map(([s, text]) => `${s} s “${text}”`).join(', ')}`);
  cy.asleep = cy.wire.deaf = false;
  cy.link.wake();
  for (let i = 0; i < 40 && cy.link.status.state !== 'online'; i += 1) await pause(250);
  await pause(1500);
  console.log(`the silent one wakes: it is ${cy.link.status.state} as ${cy.link.me}, and the third heard “${heard.at(-1)?.[1]}”`);
  good &&= words.why === 'version' && heard.map(([, text]) => text).join() === 'Bot 2 left,Bot 3 left,Bot 3 joined' && cy.link.status.state === 'online';
}
await site.close();
console.log(good ? 'ALL GOOD' : 'SOMETHING IS WRONG');
process.exit(good ? 0 : 1);
