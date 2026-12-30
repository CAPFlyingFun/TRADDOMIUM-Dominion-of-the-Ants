/**
 * LOOK AT THE ANIMALS THAT FIGHT BACK BY THEMSELVES, at any moment of anything they do. Those are there too that nobody meets in the game yet. The game isn't needed for it, nor a build: what is in `src/game/hunters/` now is what is seen.
 *
 *   node scripts/hunters.mjs <out-dir> spider crouches                    one act of one of them: a column for each moment of it, a row for each view
 *   node scripts/hunters.mjs <out-dir> beetle rears --at=0,0.3,0.8,1 --from=front,ant
 *   node scripts/hunters.mjs <out-dir> all                                every act of everybody, a sheet each
 *   node scripts/hunters.mjs <out-dir> steps.mjs                          whatever you like: default-exports async ({ ev, shot }) => {}, and `look.play` in the page is `Play` of `scripts/hunters/page.ts`
 *
 * Who there is: spider (the jumping one), beetle, wolf, cane, mimic, widow, orb, cellar, grass. What the three before the last do in a web is looked at in one (`src/game/webs/`), and there `top` is over her back, wherever that is, and `belly` the web's other side.
 * --web: in its web, whatever it is at. --at: moments, 0 where the act begins and 1 where it ends (one without an end is looked at for two seconds). --from: side, front, ant (from an ant's height), back, top, belly, play (as in the game). --size=420x300: of one picture.
 */
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '..'), require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(resolve(execSync('npm root -g').toString().trim(), 'playwright'));
}

const args = process.argv.slice(2), flag = (name, fallback) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback, [out = '.scratch/hunters', what = 'all', act] = args.filter((a) => !a.startsWith('--'));
const KEYS = { spider: 'jumping-spider', beetle: 'stag-beetle', wolf: 'wolf-spider', cane: 'cane-spider', mimic: 'ant-mimic', widow: 'black-widow', orb: 'orb-weaver', cellar: 'cellar-spider', grass: 'grass-spider' };
const ACTS = {
  spider: ['stands', 'walks', 'watches', 'creeps', 'crouches', 'leaps', 'lands', 'bites', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps'],
  beetle: ['stands', 'walks', 'watches', 'rears', 'charges', 'clamps', 'tosses', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps'],
  wolf: ['stands', 'walks', 'watches', 'creeps', 'rears', 'charges', 'grabs', 'bites', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps'],
  cane: ['stands', 'walks', 'watches', 'creeps', 'flattens', 'darts', 'grabs', 'bites', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps'],
  mimic: ['stands', 'walks', 'watches', 'creeps', 'crouches', 'lunges', 'bites', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps'],
  widow: ['stands', 'walks', 'watches', 'drums', 'lunges', 'bites', 'hangs', 'combs', 'throws', 'wraps', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps'],
  orb: ['stands', 'walks', 'watches', 'sits', 'rocks', 'runs', 'wraps', 'rears', 'bites', 'hangs', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps'],
  cellar: ['stands', 'walks', 'watches', 'hangs', 'whirls', 'throws', 'bites', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps'],
  grass: ['stands', 'sits', 'walks', 'watches', 'creeps', 'drums', 'darts', 'grabs', 'bites', 'drags', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps'],
};
const moments = flag('at', '0.05,0.25,0.5,0.75,1').split(',').map(Number), views = flag('from', 'side,front,ant').split(','), [wide, high] = flag('size', '420x300').split('x').map(Number);

mkdirSync(out, { recursive: true });
const { outputFiles } = await build({
  entryPoints: [resolve(HERE, 'hunters/page.ts')], bundle: true, write: false, format: 'esm', target: 'es2022', absWorkingDir: ROOT, loader: { '.css': 'empty' }, logLevel: 'error',
  define: { 'import.meta.env.BASE_URL': '"/"', 'import.meta.env.DEV': 'false', __PUBLIC_REV__: '{}', __PUBLIC_SIZE__: '{}', __APP_VERSION__: '"look"', __BUILD_COMMIT__: '"look"', __BUILD_DATE__: '""', __RELAY_URL__: '""' },
});
const TYPES = { '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.json': 'application/json', '.wasm': 'application/wasm' };
const server = createServer((asked, answer) => {
  const path = decodeURIComponent(new URL(asked.url, 'http://x').pathname), file = `${ROOT}/public${path}`;
  if (path === '/') answer.setHeader('Content-Type', 'text/html').end('<!doctype html><body style="margin:0;background:#000"><canvas id="c"></canvas><script type="module" src="/main.js"></script></body>');
  else if (path === '/main.js') answer.setHeader('Content-Type', 'text/javascript').end(outputFiles[0].contents);
  else if (existsSync(file)) answer.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream').end(readFileSync(file));
  else answer.writeHead(404).end();
});
await new Promise((go) => server.listen(0, '127.0.0.1', go));

const browser = await playwright.chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
});
let code = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 }, deviceScaleFactor: 1 }), said = new Set();
  page.on('console', (m) => {
    const text = m.text();
    if (said.has(text) || /GL Driver Message|favicon|404/.test(text)) return;
    said.add(text);
    console.log(`[${m.type()}] ${text.slice(0, 1200)}`);
  });
  page.on('pageerror', (e) => {
    console.log(`WENT WRONG ${String(e.stack ?? e).slice(0, 2000)}`);
    code = 1;
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.look?.ready === true, null, { timeout: 120_000 });
  const ev = (does, given) => page.evaluate(does, given);
  const shot = async (name) => {
    const url = await ev(() => window.look.play.stage.canvas.toDataURL('image/png'));
    writeFileSync(`${out}/${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
    console.log(`shot ${out}/${name}.png`);
  };
  const sheet = async (who, does) => {
    await ev(async ([key, does, moments, views, wide, high, web]) => {
      await window.look.play.ready(key);
      window.look.play.sheet(key, does, moments, views, wide, high, { web });
    }, [KEYS[who], does, moments, views, wide, high, args.includes('--web')]);
    await shot(`${who}-${does}`);
  };
  if (what.endsWith('.mjs')) await (await import(pathToFileURL(resolve(what)).href)).default({ page, ev, shot, args });
  else if (what === 'all') for (const who of Object.keys(ACTS)) for (const does of ACTS[who]) await sheet(who, does);
  else for (const does of act === undefined ? ACTS[what] : act.split(',')) await sheet(what, does);
} finally {
  await browser.close();
  server.close();
}
process.exit(code);
