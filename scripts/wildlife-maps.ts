/**
 * MAPS OF WHO LIVES WHERE: a picture of the island for each kind, by the very numbers the game goes by (`src/game/wildlife/`), so that a new version of the workbook can be looked at before anybody walks about in it.
 *
 *   npx vite-node scripts/wildlife-maps.ts <out-dir>                                      worm, stag beetle, jumping spider, tropical fire ant, dragonfly
 *   npx vite-node scripts/wildlife-maps.ts <out-dir> beetle.rhino bee.honey ...           these, by their ids in the workbook. `all`: every one of them
 *
 * A point of a picture is 50 m of land, the mean of four places in it. Darker is more, and each step is about twice as many as the one before, so that half as many in an easy region and twice as many in a hard one are a step each.
 * Whether it is in the game already doesn't matter here. For each it says how many there would be on the whole island: by the land and the region alone, before anybody is left out who would live in a pond, on a cliff or on a nest.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { world } from '../src/engine/world/coords';
import { decodeCoarse, ISLAND_HALF_SPAN } from '../src/engine/world/dem';
import { repairGrid } from '../src/engine/world/demRepair';
import { HabitatMap, HABITAT_KINDS } from '../src/engine/world/habitat';
import { decodeVeg } from '../src/engine/world/landcover';
import { islandChannels } from '../src/engine/world/water/islandChannels';
import { timesIn } from '../src/game/wildlife/density';
import { KINDS, kindOf, WORKBOOK, type Kind } from '../src/game/wildlife/kinds';
import { regionShares, type RegionShare } from '../src/game/wildlife/shares';
import { regionAt, REGIONS } from '../src/game/world/regions';

const [out, ...ids] = process.argv.slice(2);
if (out === undefined) throw new Error('npx vite-node scripts/wildlife-maps.ts <out-dir> [ids]');
const WANTED = ids.length === 0 ? ['worm.earth', 'beetle.stag', 'spider.jumping', 'ant.fire.tropical', 'dragonfly.skimmer'] : ids[0] === 'all' ? KINDS.map((k) => k.id) : ids;
const kinds = WANTED.map((id) => kindOf(id) ?? (() => { throw new Error(`There is no ${id} in the workbook`); })());

const bytes = (path: string): ArrayBuffer => {
  const b = readFileSync(path);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
const coarse = repairGrid(decodeCoarse(bytes('public/kauai-1025.bin'))).grid, map = new HabitatMap({ landcover: decodeVeg(bytes('public/kauai-veg.bin')), coarse, isChannel: islandChannels(coarse).isChannel });

/** cm a point is wide, and points round the island. */
const POINT = 5_000, ROUND = 26;
const HECTARES = (POINT / 10_000) ** 2, SIDE = Math.floor((2 * ISLAND_HALF_SPAN) / POINT);

// ---- What the island is, once for all of them ------------------------------------------------

/** For every point with land in it: how much of it is each kind of land, 0..4, and which regions it belongs to. */
interface Point {
  readonly lands: Uint8Array;
  readonly shares: readonly RegionShare[];
  readonly region: number;
}
const points: (Point | null)[] = [], INDEX = new Map(REGIONS.map((r, i) => [r.id, i])), at = (i: number): number => i * POINT - ISLAND_HALF_SPAN;
let [left, right, top, bottom] = [SIDE, 0, SIDE, 0];
for (let y = 0; y < SIDE; y += 1) for (let x = 0; x < SIDE; x += 1) {
  const lands = new Uint8Array(HABITAT_KINDS.length);
  for (const [dx, dy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) lands[HABITAT_KINDS.indexOf(map.at(world(at(x + dx), at(y + dy))).kind)] += 1;
  if (lands[HABITAT_KINDS.indexOf('sea')] === 4) {
    points.push(null);
    continue;
  }
  const middle = world(at(x + 0.5), at(y + 0.5));
  points.push({ lands, shares: regionShares(middle), region: INDEX.get(regionAt(middle).id) as number });
  [left, right, top, bottom] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(bottom, y)];
}
[left, right, top, bottom] = [Math.max(0, left - ROUND), Math.min(SIDE - 1, right + ROUND), Math.max(0, top - ROUND), Math.min(SIDE - 1, bottom + ROUND)];
const wide = right - left + 1, high = bottom - top + 1;

// ---- One kind on it ----------------------------------------------------------------------------

/** 1, 2, 5, 10, 20, 50 ..: each about twice the one before. Those between the fewest and the most there are, six at the most. */
const steps = (fewest: number, most: number): number[] => {
  const all: number[] = [];
  for (let e = -2; e < 8; e += 1) for (const m of [1, 2, 5]) all.push(m * 10 ** e);
  const between = all.filter((s) => s > fewest && s < most);
  return between.slice(Math.max(0, between.length - 6));
};
const said = (n: number): string => (n < 10 ? String(Number(n.toPrecision(2))) : Math.round(n).toLocaleString('en-US'));
const about = (n: number): string => (n >= 995e6 ? `${(n / 1e9).toPrecision(2)} billion` : n >= 995e3 ? `${Number((n / 1e6).toPrecision(2))} million` : Number(n.toPrecision(2)).toLocaleString('en-US'));

interface Sheet {
  readonly title: string;
  readonly under: string;
  readonly facts: readonly string[];
  readonly steps: readonly string[];
  /** For every point: 0 sea, 1 nobody, 2 and up the steps. With 128 besides: on the border of a region. */
  readonly raster: string;
  readonly labels: readonly { readonly x: number; readonly y: number; readonly name: string; readonly times: string }[];
}

function sheetOf(kind: Kind): Sheet {
  const dense = new Float64Array(wide * high);
  let all = 0, most = 0;
  for (let y = 0; y < high; y += 1) for (let x = 0; x < wide; x += 1) {
    const p = points[(y + top) * SIDE + x + left];
    if (p === null) continue;
    let n = 0;
    for (let l = 0; l < HABITAT_KINDS.length; l += 1) n += (p.lands[l] / 4) * kind.perHectare[HABITAT_KINDS[l]];
    n *= timesIn(kind, p.shares);
    dense[y * wide + x] = n;
    all += n * HECTARES;
    most = Math.max(most, n);
  }
  // One point in fifty has fewer than what counts as the fewest: a few rocks are not to stretch the scale.
  const some = dense.filter((n) => n > 0).sort(), marks = steps(some[Math.floor(some.length / 50)], most), raster = new Uint8Array(wide * high);
  for (let i = 0; i < raster.length; i += 1) {
    const x = i % wide, y = (i - x) / wide, p = points[(y + top) * SIDE + x + left];
    if (p === null) continue;
    raster[i] = dense[i] === 0 ? 1 : 2 + marks.filter((m) => dense[i] >= m).length;
    for (const o of [points[(y + top) * SIDE + x + left + 1], points[(y + top + 1) * SIDE + x + left]]) if (o != null && o.region !== p.region) raster[i] |= 128;
  }
  return {
    title: `${kind.name}: how many live where`,
    under: `By land and region, ${kind.times === 1 ? 'after' : `${kind.times} times as many as in`} the workbook ${WORKBOOK}${kind.times === 1 ? '' : ', because quests need them'}.${kind.hunts ? ' It hunts, so there are half as many in easy regions and twice as many in hard ones.' : ''}${kind.on ? '' : ' Not in the game yet.'}`,
    facts: [`About ${about(all)} on the whole island.`, `Where there are most: ${said(most)} on 100 × 100 m, about ${said(most * Math.PI * 0.0025)} within 5 m of you.`],
    steps: ['none', ...[`under ${said(marks[0])}`, ...marks.map((m, i) => (i === marks.length - 1 ? `over ${said(m)}` : `${said(m)} to ${said(marks[i + 1])}`))]],
    raster: Buffer.from(raster).toString('base64'),
    labels: REGIONS.map((r) => {
      const times = timesIn(kind, [{ region: r, share: 1 }]) / kind.times;
      return { x: (r.at.wx + ISLAND_HALF_SPAN) / POINT - left, y: (r.at.wz + ISLAND_HALF_SPAN) / POINT - top, name: r.name, times: times === 1 ? '' : times === 0 ? 'none' : `× ${times}` };
    }),
  };
}

// ---- The picture ----------------------------------------------------------------------------------

/** One hue, light to dark, on white; gray where nobody lives. */
const SEA = '#ffffff', NOBODY = '#e4e4e2', RAMP = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'], INK = '#191919', DIM = '#666666';
/** From the lightest to the darkest, however few steps that are. */
const coloursOf = (many: number): string[] => Array.from({ length: many }, (_, i) => RAMP[many === 1 ? 3 : Math.round((i * (RAMP.length - 1)) / (many - 1))]);
/** Dots to a point. */
const BIG = 1.4;

/** Two names that would lie on each other: the lower one goes down until they don't. */
function apart(labels: Sheet['labels']): Sheet['labels'] {
  const placed: Sheet['labels'][number][] = [];
  for (const l of [...labels].sort((a, b) => a.y - b.y)) {
    const tall = (o: Sheet['labels'][number]): number => (o.times === '' ? 17 : 34) / BIG, wide = (o: Sheet['labels'][number]): number => (o.name.length * 8 + 10) / BIG / 2;
    let { y } = l;
    for (const o of [...placed].sort((a, b) => a.y - b.y)) if (Math.abs(o.x - l.x) < wide(o) + wide(l) && y < o.y + tall(o) && o.y < y + tall(l)) y = o.y + tall(o);
    placed.push({ ...l, y });
  }
  return placed;
}

function page({ title, under, facts, steps: words, raster, labels }: Sheet): string {
  const colours = [NOBODY, ...coloursOf(words.length - 1)], w = Math.round(wide * BIG), h = Math.round(high * BIG);
  return `<!doctype html><meta charset="utf8"><style>
  body { margin: 0; width: ${w + 80}px; background: ${SEA}; color: ${INK}; font: 17px/24px Inter, system-ui, sans-serif; }
  main { padding: 34px 40px 30px; } h1 { margin: 0 0 6px; font-size: 32px; line-height: 40px; font-weight: 650; } p { margin: 0; color: ${DIM}; max-width: 1100px; } p.fact { color: ${INK}; }
  .island { position: relative; width: ${w}px; height: ${h}px; } canvas { width: 100%; height: 100%; display: block; }
  svg { position: absolute; inset: 0; } text { font: 600 13.5px Inter, sans-serif; text-anchor: middle; fill: ${INK}; stroke: rgba(255, 255, 255, 0.88); stroke-width: 3.5px; paint-order: stroke; stroke-linejoin: round; }
  .legend { display: flex; align-items: flex-end; gap: 2px; margin-top: 8px; } .legend div { flex: 0 1 142px; font-size: 15px; line-height: 20px; color: ${DIM}; font-variant-numeric: tabular-nums; } .legend i { display: block; height: 16px; margin-bottom: 6px; border-radius: 3px; }
  .legend b { margin: 0 18px 0 0; font-weight: 600; font-size: 15px; line-height: 20px; }
  </style><main><h1>${title}</h1><p>${under}</p>
  <div class="island"><canvas width="${wide}" height="${high}"></canvas><svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    ${apart(labels).map(({ x, y, name, times }) => `<text x="${x * BIG}" y="${y * BIG}">${name}${times === '' ? '' : `<tspan x="${x * BIG}" dy="17">${times}</tspan>`}</text>`).join('')}
    <g transform="translate(${w - (1_000_000 / POINT) * BIG - 6} ${h - 34})"><path d="M0 -6 V0 H${(1_000_000 / POINT) * BIG} V-6" fill="none" stroke="${DIM}" stroke-width="1.5"/><text x="${(500_000 / POINT) * BIG}" y="-10" style="fill:${DIM}">10 km</text></g>
  </svg></div>
  <div class="legend"><b>On 100 × 100 m</b>${words.map((word, i) => `<div><i style="background:${colours[i]}"></i>${word}</div>`).join('')}</div>
  ${facts.map((f, i) => `<p class="fact"${i === 0 ? ' style="margin-top:18px"' : ''}>${f}</p>`).join('')}</main>
  <script>{
    const raster = Uint8Array.from(atob('${raster}'), (c) => c.charCodeAt(0)), colours = ${JSON.stringify([SEA, ...colours])}.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
    const ctx = document.querySelector('canvas').getContext('2d'), image = ctx.createImageData(${wide}, ${high}), line = [255, 255, 255];
    raster.forEach((v, i) => { const c = colours[v & 127], thin = v > 127 ? 0.55 : 0; for (let j = 0; j < 3; j += 1) image.data[4 * i + j] = c[j] + (line[j] - c[j]) * thin; image.data[4 * i + 3] = 255; });
    ctx.putImageData(image, 0, 0);
  }</script>`;
}

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
try {
  const tab = await browser.newPage({ viewport: { width: Math.round(wide * BIG) + 80, height: 900 }, deviceScaleFactor: 1.5 });
  for (const kind of kinds) {
    const sheet = sheetOf(kind), file = `${out}/${kind.name}.png`;
    await tab.setContent(page(sheet));
    await tab.screenshot({ path: file, fullPage: true });
    console.log(`${file}: ${sheet.facts.join(' ')}`);
  }
} finally {
  await browser.close();
}
