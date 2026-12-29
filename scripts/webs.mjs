/**
 * LOOK AT A SPIDER WEB IN THE GAME'S REAL WORLD, with a grown Worker beside it as the measure. The game runs from what is in `src/` now, no build is needed. The webs are hung in it here (`webs/page.ts`), beside those that hang there anyway.
 *
 *   node scripts/webs.mjs <out-dir> wheel|tangle|loose|funnel [dew] [torn]      from all the sides it is worth being looked at
 *   node scripts/webs.mjs <out-dir> wheel --hour=7 --seed=3 --dew=0.6 --scale=3
 *   node scripts/webs.mjs <out-dir> steps.mjs                                   whatever you like: default-exports async ({ page, ev, step, shot }) => {}. `webs` in the page is `Webs`, and `web` what it needs besides (`tools`)
 *
 * --scale: dots to a point of the screen (2). --hour: what time it is. --seed: another web, at another place. --quality: low, medium or high.
 */
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'vite';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(resolve(execSync('npm root -g').toString().trim(), 'playwright'));
}
const args = process.argv.slice(2), flag = (name, fallback) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback, [out = '.scratch/webs', what = 'wheel', ...more] = args.filter((a) => !a.startsWith('--'));
const quality = flag('quality', 'medium');
mkdirSync(out, { recursive: true });

const server = await createServer({ root: ROOT, configFile: resolve(ROOT, 'vite.config.ts'), cacheDir: resolve(ROOT, '.scratch/vite-webs'), logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const browser = await playwright.chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
});
let code = 0;
try {
  const page = await browser.newPage({ viewport: { width: Number(flag('width', 932)), height: Number(flag('height', 430)) }, deviceScaleFactor: Number(flag('scale', 2)), hasTouch: true }), said = new Set();
  page.on('console', (m) => {
    const text = m.text();
    if (m.type() !== 'error' || said.has(text) || /open-meteo|favicon|404|ERR_/.test(text + m.location().url)) return;
    said.add(text);
    console.log(`[${m.type()}] ${text.slice(0, 3000)}`);
  });
  page.on('pageerror', (e) => {
    console.log(`WENT WRONG ${String(e.stack ?? e).slice(0, 2000)}`);
    code = 1;
  });
  // Stepped frames play faster than real time, and the page's clock has to keep up with them.
  await page.addInitScript(() => {
    const real = performance.now.bind(performance);
    window.skipped = 0;
    performance.now = () => real() + window.skipped;
  });
  await page.goto(`${server.resolvedUrls.local[0]}?debug`, { timeout: 180_000 });
  await page.waitForSelector('.menu', { timeout: 120_000 });
  await page.waitForSelector('#cover.is-up', { state: 'detached', timeout: 60_000 });
  await page.evaluate((quality) => {
    window.dominion.held = true;
    localStorage.setItem('dominion.mine', JSON.stringify({ shadows: quality, foliage: quality, view: quality, water: quality, sharpness: '3' }));
    localStorage.setItem('dominion.world', JSON.stringify({ requireTutorial: 0 }));
    void window.dominion.start({ place: { mode: 'solo', world: 'first' }, id: 'p-probe0001', name: 'Probe', kind: 'worker', look: 'natural', nest: 'n:0' });
  }, quality);
  await page.waitForFunction(() => window.dominion.playing, null, { timeout: 180_000 });
  const ev = (does, given) => page.evaluate(does, given);
  /** Play so many frames of 1/60 s, and draw only the last one, if at all. */
  const step = async (frames = 1, draw = false) => {
    for (let left = frames; left > 0; left -= 15) await ev(({ n, last }) => {
      for (let i = 0; i < n; i += 1) {
        const began = performance.now();
        window.dominion.step(1 / 60, last && i === n - 1);
        window.skipped += Math.max(0, 1000 / 60 - (performance.now() - began));
      }
    }, { n: Math.min(15, left), last: draw && left <= 15 });
  };
  const shot = async (name) => {
    await page.screenshot({ path: `${out}/${name}.png`, timeout: 120_000 });
    console.log(`shot ${out}/${name}.png`);
  };
  await step(20, true);
  await ev(async () => {
    const { Webs, tools } = await import('/scripts/webs/page.ts');
    window.webs = new Webs(window.dominion.inside);
    window.web = tools;
    window.dominion.inside.options.link.tryOut?.({ growth: 1, food: 0.8, water: 0.8 });
    document.querySelector('#ui').style.visibility = 'hidden';
    for (const part of document.querySelectorAll('.hud, .thumbs')) part.style.visibility = 'hidden';
  });
  await step(60);
  const steps = what.endsWith('.mjs') ? pathToFileURL(resolve(what)).href : './webs/views.mjs';
  await (await import(steps)).default({ page, ev, step, shot, what, more, flag });
} catch (e) {
  console.log(`WENT WRONG ${String(e.stack ?? e).slice(0, 2500)}`);
  code = 1;
} finally {
  await browser.close();
  await server.close();
}
process.exit(code);
