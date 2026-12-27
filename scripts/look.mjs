/**
 * LOOK AT THE GAME WITHOUT A PHONE. Opens the built game in headless Chrome at
 * phone size, steps it by hand (the draw loop is held, so a slow machine still
 * plays at the right speed) and saves pictures.
 *
 *   npm run build && node scripts/look.mjs <out-dir> [steps.mjs] [--kind=worker] [--quality=low] [--nest=n:41] [--start=0] [--school=1]
 *
 * She begins in her nest, before its queen. With --school=1 she begins as a player does, in the tutorial anthill.
 *
 * steps.mjs default-exports async ({ page, step, shot, game }) => {}.
 */
import { createRequire } from 'node:module';
import { execSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require(resolve(execSync('npm root -g').toString().trim(), 'playwright'));
}

const args = process.argv.slice(2);
const flag = (name, fallback) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback;
const [outDir = '.scratch/look', stepsFile] = args.filter((a) => !a.startsWith('--'));
const port = Number(flag('port', 4300 + Math.floor(Math.random() * 500)));
const width = Number(flag('width', 844));
const height = Number(flag('height', 390));
mkdirSync(outDir, { recursive: true });

const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { stdio: 'ignore', detached: true });
const stop = () => {
  try {
    process.kill(-server.pid);
  } catch {
    // Already gone.
  }
};
process.on('exit', stop);

const browser = await playwright.chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
});
let code = 0;
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Number(flag('scale', 1)), hasTouch: flag('touch', '1') === '1' });
  const problems = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.location().url.includes('open-meteo')) problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(String(e)));
  // Stepped frames play faster than real time. The page's clock has to keep up
  // with them, or the host would think she is running at ten times her speed.
  await page.addInitScript(() => {
    const real = performance.now.bind(performance);
    window.skipped = 0;
    performance.now = () => real() + window.skipped;
  });
  for (let i = 0; ; i++) {
    try {
      await page.goto(`http://localhost:${port}/?debug`);
      break;
    } catch (e) {
      if (i > 40) throw e;
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  const shot = async (name) => {
    await page.screenshot({ path: `${outDir}/${name}.png`, timeout: 120_000 });
    console.log(`shot ${outDir}/${name}.png`);
  };
  /**
   * Play `frames` frames of 1/60 s and draw only the last. In short runs, so the
   * messages between her and the host inside the page get delivered on time.
   */
  const step = async (frames = 1) => {
    for (let left = frames; left > 0; left -= 15) {
      await page.evaluate(({ n, last }) => {
        for (let i = 0; i < n; i++) {
          const began = performance.now();
          window.dominion.step(1 / 60, last && i === n - 1);
          window.skipped += Math.max(0, 1000 / 60 - (performance.now() - began));
        }
      }, { n: Math.min(15, left), last: left <= 15 });
    }
  };
  await page.waitForSelector('.menu');
  // The cover goes when the menu's picture is there and the page has its size.
  await page.waitForSelector('#cover.is-up', { state: 'detached', timeout: 60_000 });
  if (flag('menu', '0') === '1') await shot('menu');
  // `--start=0`: the steps begin on the menu.
  const start = flag('start', '1') === '1';
  await page.evaluate(({ kind, quality, own, nest, start, school }) => {
    window.dominion.held = true;
    // The graphics settings are hers, kept with the rest of what she set.
    const mine = JSON.parse(localStorage.getItem('dominion.mine') ?? '{}');
    localStorage.setItem('dominion.mine', JSON.stringify({ shadows: quality === 'low' ? 'off' : quality, foliage: quality, view: quality, water: quality, ...JSON.parse(own), ...mine }));
    // Her world asks nobody to go through the tutorial anthill first (`WorldSettings`).
    if (!school) localStorage.setItem('dominion.world', JSON.stringify({ requireTutorial: 0 }));
    if (start) void window.dominion.start({ place: { mode: 'solo', world: 'first' }, id: 'p-probe0001', name: 'Probe', kind, look: 'natural', nest });
  }, { start, school: flag('school', '0') === '1', kind: flag('kind', 'worker'), quality: flag('quality', 'low'), own: flag('mine', '{}'), nest: flag('nest', 'n:0') });
  if (start) {
    await page.waitForFunction(() => window.dominion.playing, null, { timeout: 120_000 });
    await page.waitForTimeout(1500);
    await step(2);
  }
  if (stepsFile) await (await import(pathToFileURL(resolve(stepsFile)).href)).default({ page, step, shot });
  else {
    await step(5);
    await shot('start');
  }
  if (problems.length > 0) {
    console.log('PROBLEMS:\n' + [...new Set(problems)].slice(0, 12).join('\n'));
    code = 1;
  }
} finally {
  await browser.close();
  stop();
}
process.exit(code);
