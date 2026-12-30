/**
 * PAINTED PICTURES of what there is to find, for the compass, the quests and the marks in the world: a drop with the light in
 * it, honeydew under a leaf, a seed, a blade of grass, the way into a nest. Drawn for this game, 32 by 32, with their own
 * colours. `ICONS` are flat and take the colour of what they stand in; these don't.
 *
 * Each is a picture of its own (`<img>`), and not a part of the page: a gradient in the page is only found while the drawing
 * that names it is shown.
 */
const svg = (defs: string, inside: string): string => `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 32 32"><defs>${defs}</defs>${inside}</svg>`;
const stops = (...all: readonly [number, string][]): string => all.map(([at, colour]) => `<stop offset="${at}" stop-color="${colour}"/>`).join('');
const down = (id: string, ...all: readonly [number, string][]): string => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops(...all)}</linearGradient>`;
const across = (id: string, ...all: readonly [number, string][]): string => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0.35">${stops(...all)}</linearGradient>`;
const ball = (id: string, ...all: readonly [number, string][]): string => `<radialGradient id="${id}" cx="0.36" cy="0.3" r="0.85">${stops(...all)}</radialGradient>`;

/** Drawn on the left side, and once more turned over on the right. */
const both = (inside: string): string => `${inside}<g transform="matrix(-1 0 0 1 32 0)">${inside}</g>`;
const legs = (d: string, colour: string, edge: string, wide: number): string => both(`<path d="${d}" fill="none" stroke="${edge}" stroke-width="${wide + 1.3}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${colour}" stroke-width="${wide}" stroke-linecap="round" stroke-linejoin="round"/>`);
const egg = (x: number, y: number, rx: number, ry: number, fill: string, edge: string): string => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${edge}" stroke-width="1"/>`;

/** A spider from above, its head up: how long its legs are (`reach`), how big behind, and what is painted on its back. */
function spider({ light, body, dark, leg, reach = 1, back = [6, 7], on = '' }: { readonly light: string; readonly body: string; readonly dark: string; readonly leg: string; readonly reach?: number; readonly back?: readonly [number, number]; readonly on?: string }): string {
  const x = (far: number): string => (16 - far * reach).toFixed(1), [rx, ry] = back;
  const d = `M14 12L${x(6.5)} 6.600L${x(9.5)} 1.800M13.600 13L${x(10)} 9.600L${x(14)} 8.600M13.600 14.400L${x(10)} 17L${x(14)} 21.400M14 15.400L${x(7.500)} 21L${x(10.500)} 29.400`;
  return svg(ball('a', [0, light], [0.45, body], [1, dark]), `${legs(d, leg, dark, 1.5)}${egg(16, 21.6, rx, ry, 'url(#a)', dark)}${egg(16, 12.8, 3.9, 4.1, 'url(#a)', dark)}${on}<g fill="#fff"><circle cx="14.700" cy="10.200" r=".8"/><circle cx="17.300" cy="10.200" r=".8"/></g>`);
}

/** An ant from above. `head`: how wide. `more`: what this kind has besides. */
const ant = (head: number, behind: readonly [number, number], more = '', under = ''): string => svg(
  ball('a', [0, '#ffc08a'], [0.4, '#c9592a'], [1, '#6a2410']) + ball('z', [0, '#d98a5a'], [0.4, '#7c2c17'], [1, '#2c0d08']),
  `${under}${legs('M14.400 13.600L7.400 9.800L4.200 5.200M14.200 15.200L6.200 15.600L2 19.400M14.600 16.600L8 20.800L5.600 28', '#a8431f', '#4a180b', 1.4)}${legs(`M${16 - head * 0.5} 5L10.400 2.600L6.600 3.400`, '#a8431f', '#4a180b', 0.9)}${egg(16, 24, behind[0], behind[1], 'url(#z)', '#2c0d08')}${egg(16, 18, 1.700, 1.600, 'url(#a)', '#4a180b')}${egg(16, 14, 2.700, 3.600, 'url(#a)', '#4a180b')}${more}${egg(16, 7.400, head, 3.600, 'url(#a)', '#4a180b')}${both(`<circle cx="${16 - head * 0.62}" cy="7" r=".9" fill="#1c0a05"/>`)}`,
);
const JAWS = both('<path d="M12.200 5.600C9.200 3.200 10.400 .4 15 .9" fill="none" stroke="#4a180b" stroke-width="3.200" stroke-linecap="round"/><path d="M12.200 5.600C9.200 3.200 10.400 .4 15 .9" fill="none" stroke="#ffb27a" stroke-width="1.700" stroke-linecap="round"/>');
const WINGS = both('<path d="M14.800 13.600C9 15.600 4.200 21.600 5.400 29.400C10.800 28.200 14.800 21 15.600 15Z" fill="#dff1ff" fill-opacity=".78" stroke="#6f9ab8" stroke-width=".9"/><path d="M14.400 15.600C11 19 8.600 23 7.400 27.400" fill="none" stroke="#7fa9c4" stroke-width=".7"/>');

const DRAWN = {
  water: svg(
    ball('w', [0, '#e9f9ff'], [0.35, '#8fd6ff'], [0.75, '#2f93e6'], [1, '#1259a8']),
    '<path d="M16 2.4C21.6 9.6 26 14.4 26 20a10 10 0 0 1-20 0C6 14.4 10.4 9.6 16 2.4Z" fill="url(#w)" stroke="#0d3f78" stroke-width="1.1"/><path d="M21.8 21.6a6.2 6.2 0 0 1-5 5" fill="none" stroke="#dff6ff" stroke-width="1.7" stroke-linecap="round" opacity=".8"/><ellipse cx="12.2" cy="16.6" rx="2" ry="3.4" transform="rotate(24 12.2 16.6)" fill="#fff" opacity=".9"/>',
  ),
  food: svg(
    across('l', [0, '#d6f089'], [0.5, '#7cb93a'], [1, '#3b7a1e']) + ball('h', [0, '#fff6c8'], [0.3, '#ffd45e'], [0.75, '#ee9a1c'], [1, '#a85a08']),
    '<path d="M2 6.6C9.6.8 22.4 1 30 9.4c-7 5-15.6 5.2-21.6 2.6C5.4 10.8 3.2 8.8 2 6.6Z" fill="url(#l)" stroke="#275412" stroke-width="1"/><path d="M4 7c7.6-.8 15.6-.2 23.6 2.4" fill="none" stroke="#e9f7b8" stroke-width="1" opacity=".75"/><path d="M16 12c3.9 5 6.8 7.9 6.8 11.2a6.8 6.8 0 0 1-13.6 0C9.2 19.9 12.1 17 16 12Z" fill="url(#h)" stroke="#7c4106" stroke-width="1"/><ellipse cx="13.3" cy="21.6" rx="1.5" ry="2.5" transform="rotate(22 13.3 21.6)" fill="#fff" opacity=".9"/>',
  ),
  seed: svg(
    across('s', [0, '#fbe3a4'], [0.45, '#d99b45'], [1, '#7c4517']),
    '<g transform="rotate(24 16 16)"><path d="M16 1.8c6 4.6 8.6 9.8 8.6 15.2 0 7.2-3.8 12.6-8.6 12.6S7.4 24.2 7.4 17C7.4 11.6 10 6.4 16 1.8Z" fill="url(#s)" stroke="#54290a" stroke-width="1.1"/><path d="M16 4.6c-2.6 7-2.8 15-.4 23M19.6 7.8c2 6 2 12.4-.2 18.6M12.2 8.2c-1.8 5.6-1.8 11.6.2 17.2" fill="none" stroke="#6b3a12" stroke-width="1" stroke-linecap="round" opacity=".6"/><path d="M11.4 11.6c-1.2 3.6-1.3 6.6-.7 9.8" fill="none" stroke="#fffbe6" stroke-width="1.7" stroke-linecap="round" opacity=".85"/></g>',
  ),
  climb: svg(
    across('g', [0, '#e2f58e'], [0.5, '#86c440'], [1, '#2f7220']),
    '<path d="M8.6 30C6.8 19.2 9.8 9.4 19.4 1.6 20.8 12 18.8 21.4 14.6 30Z" fill="url(#g)" stroke="#1f4d12" stroke-width="1.1" stroke-linejoin="round"/><path d="M11.6 29.4C11.4 19.6 13.4 11 18.4 4.2" fill="none" stroke="#f3fbd0" stroke-width="1.2" stroke-linecap="round" opacity=".85"/><path d="M25 28V12.6M20.6 17l4.4-4.8 4.4 4.8" fill="none" stroke="#2a1840" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M25 28V12.6M20.6 17l4.4-4.8 4.4 4.8" fill="none" stroke="#e6d0ff" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/>',
  ),
  /** A leaf of a map with a way on it. */
  explore: svg(
    across('p', [0, '#f7e3b4'], [0.55, '#dcb673'], [1, '#a4743a']),
    '<path d="M3 7.6 11.6 4l8.800 3.600L29 4v20.400L20.400 28l-8.800-3.600L3 28Z" fill="url(#p)" stroke="#5a3512" stroke-width="1.2" stroke-linejoin="round"/><path d="M11.600 4v20.400M20.400 7.600V28" stroke="#8a5c2a" stroke-width="1"/><path d="M6.200 22.600c2.200-5.400 5.400-1.400 7.600-5.400s4-1.600 6.200-4.600" fill="none" stroke="#b03a1c" stroke-width="1.900" stroke-linecap="round" stroke-dasharray="2.600 2.700"/><path d="m21.800 9.200 4.200 4.200m0-4.200-4.200 4.200" stroke="#b03a1c" stroke-width="2.100" stroke-linecap="round"/>',
  ),
  /** The moon over a mound: home, and to sleep. */
  home: svg(
    down('n', [0, '#e0a566'], [0.5, '#a3683a'], [1, '#5c3417']) + ball('c', [0, '#fffbe2'], [0.5, '#ffe28a'], [1, '#eeb03c']),
    '<path d="M20.800 2.200a9 9 0 1 0 8 13.200A7.600 7.600 0 0 1 20.800 2.200Z" fill="url(#c)" stroke="#8a5a14" stroke-width="1"/><path d="M1.600 29.200c3.200-2.200 5-6.800 7.200-10.400 1.800-3 6.400-3 8.200 0 2.200 3.600 4 8.200 7.200 10.400-5.600 1.800-17 1.800-22.600 0Z" fill="url(#n)" stroke="#3c200d" stroke-width="1.100" stroke-linejoin="round"/><ellipse cx="12.900" cy="19.400" rx="3" ry="1.300" fill="#170c05"/>',
  ),
  /** Right here: a place to go to. */
  place: svg(
    across('t', [0, '#d9fff4'], [0.45, '#5fd0b8'], [1, '#1f7f74']),
    '<ellipse cx="16" cy="27.4" rx="9.600" ry="3" fill="none" stroke="#7be3cd" stroke-width="1.600" opacity=".8"/><path d="M16 27C10.400 20.200 6.800 16.400 6.800 11.200a9.200 9.200 0 0 1 18.400 0C25.200 16.400 21.600 20.200 16 27Z" fill="url(#t)" stroke="#0f4f48" stroke-width="1.200" stroke-linejoin="round"/><circle cx="16" cy="11.200" r="3.700" fill="#0f4f48"/><path d="M10.200 9.600a6.200 6.200 0 0 1 3.600-4" fill="none" stroke="#f2fffb" stroke-width="1.600" stroke-linecap="round" opacity=".85"/>',
  ),
  /** A pheromone beacon: a stone with a drop of resin on it, and the scent that rises from it. */
  beacon: svg(
    ball('b', [0, '#fff0c4'], [0.4, '#ffbf5a'], [1, '#b06a14']) + down('k', [0, '#a89a88'], [1, '#54483c']),
    '<path d="M5 28.500c.6-5 5-8.300 11-8.300s10.400 3.300 11 8.300Z" fill="url(#k)" stroke="#2c241c" stroke-width="1.100" stroke-linejoin="round"/><circle cx="16" cy="18.500" r="4.600" fill="url(#b)" stroke="#7a4408" stroke-width="1"/><path d="M9.200 13.400a8.400 8.400 0 0 1 13.600 0M5.400 9.600a13.400 13.400 0 0 1 21.200 0" fill="none" stroke="#ffcf7a" stroke-width="2.200" stroke-linecap="round"/>',
  ),
  /** An earthworm, curled, with its pale belt. */
  prey: svg(
    across('e', [0, '#f0a898'], [0.45, '#c06a5c'], [1, '#6e2f30']),
    '<path d="M5 24.5c4.5 3.6 10 2.6 11.2-2.4C17.5 16.7 10.5 15 11.6 9.4 12.8 3.8 21.5 3.2 26.5 8.2" fill="none" stroke="#3d1719" stroke-width="8.4" stroke-linecap="round"/><path d="M5 24.5c4.5 3.6 10 2.6 11.2-2.4C17.5 16.7 10.5 15 11.6 9.4 12.8 3.8 21.5 3.2 26.5 8.2" fill="none" stroke="url(#e)" stroke-width="6.2" stroke-linecap="round"/><path d="M12.2 7.8c1-2.2 2.6-3.3 4.6-3.7" fill="none" stroke="#f6d3b4" stroke-width="6.2"/><path d="M6.8 22.4l-2 3.6M10.4 23.4l-.8 3.8M13.4 21.6l3 2.6M13.6 18l3.8-1.4M10.2 14l3.6-1.6M20.6 3l-.8 4M24 4.4l-2 3.6" fill="none" stroke="#5a2325" stroke-width="1" stroke-linecap="round" opacity=".7"/><path d="M8 22.8c2.2.9 4.2.4 5-1.4M13 9.2c.8-2.2 3.4-3.2 6.4-2.9" fill="none" stroke="#ffe9df" stroke-width="1.3" stroke-linecap="round" opacity=".8"/>',
  ),
  /** The way in or out: a mound of crumbs with a dark hole in it. */
  mouth: svg(
    down('m', [0, '#e0a566'], [0.5, '#a3683a'], [1, '#5c3417']) + ball('o', [0, '#000'], [0.7, '#170c05'], [1, '#3a200e']),
    '<path d="M1.4 27.2C5.2 24.6 7.4 17.6 10.6 12.2c2.2-3.6 8.6-3.6 10.8 0 3.2 5.4 5.4 12.4 9.2 15-6.4 2.4-22.8 2.4-29.2 0Z" fill="url(#m)" stroke="#3c200d" stroke-width="1.1" stroke-linejoin="round"/><ellipse cx="16" cy="14.6" rx="5.8" ry="3.7" fill="url(#o)" stroke="#f1c48c" stroke-width="1.3"/><g fill="#f4d1a0" opacity=".75"><circle cx="8.8" cy="22.6" r="1"/><circle cx="13.4" cy="24.8" r="1.2"/><circle cx="19" cy="22.4" r="1"/><circle cx="23.8" cy="24.6" r="1.1"/><circle cx="15.6" cy="20.6" r=".7"/></g><path d="M16 11V3.4M12.8 6.2 16 3l3.2 3.2" fill="none" stroke="#fff3da" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>',
  ),
  // ---- Whoever and whatever can be tracked (Joshua, 2026-12-30) ----
  worker: ant(3.4, [4.2, 5.4]),
  soldier: ant(5.8, [4.2, 5.2], '', JAWS),
  flyer: ant(3.3, [3.9, 5.6], WINGS),
  queen: ant(3.8, [5.4, 6.8], '<path d="M12.600 2.600l1.700 1.700L16 1.200l1.700 3.100 1.700-1.700.2 3.400h-7.200Z" fill="#ffd35c" stroke="#7a4d08" stroke-width=".8" stroke-linejoin="round"/>'),
  aphid: svg(
    ball('a', [0, '#f1ffb8'], [0.4, '#a6d64a'], [1, '#4d7d1c']),
    `${legs('M12.600 12L7.600 8.800L5 4.600M11.600 16L5.800 16.600L2.800 20.600M12 20L7.800 23.400L6.400 28.400', '#8fbf3c', '#38590f', 1.3)}${legs('M14 6.400L10.600 2.800L6.600 2.200', '#8fbf3c', '#38590f', 0.9)}${legs('M12.400 25.600L10.600 30', '#5d8426', '#38590f', 1.6)}<path d="M16 5.200c4.600 0 8 7 8 13.200 0 5.600-3.400 9.400-8 9.400s-8-3.800-8-9.400C8 12.200 11.400 5.200 16 5.200Z" fill="url(#a)" stroke="#38590f" stroke-width="1.100"/><path d="M10 17.200c4 1.400 8 1.400 12 0M10.400 21.600c3.800 1.300 7.400 1.300 11.200 0M11.600 12.800c3 1 5.800 1 8.800 0" fill="none" stroke="#4d7d1c" stroke-width=".9" opacity=".6"/>${both('<circle cx="13.400" cy="8.400" r="1.100" fill="#7a1420"/>')}`,
  ),
  fly: svg(
    ball('a', [0, '#d5dde6'], [0.4, '#7c8794'], [1, '#2e343d']) + ball('r', [0, '#ff9a80'], [0.5, '#c22a22'], [1, '#5e0f10']),
    `${legs('M13 12.600L7.600 9L5.400 5M12.600 15.400L6 15.800M13.400 18L8.600 23.400L8 28.600', '#3c434d', '#15181d', 1.1)}${egg(16, 21.6, 4.600, 6.400, 'url(#a)', '#15181d')}${both('<path d="M14.200 13C8 15.400 2.600 21 3 27.600c6 .4 11-6 12.400-13Z" fill="#e6f3ff" fill-opacity=".8" stroke="#6b8496" stroke-width=".9"/><path d="M13.600 15.200C9.800 18.600 6.800 22.600 5.200 26.600" fill="none" stroke="#7f9aac" stroke-width=".7"/>')}${egg(16, 13.400, 4.200, 4.400, 'url(#a)', '#15181d')}${both('<ellipse cx="13" cy="7.600" rx="2.900" ry="3.300" fill="url(#r)" stroke="#3a0a0b" stroke-width=".9"/>')}`,
  ),
  beetle: svg(
    across('a', [0, '#b9774a'], [0.45, '#6b3418'], [1, '#2a1108']),
    `${legs('M11.600 15.600L6 12.600L3 14.600M10.600 19.600L5 20.600L3 24.600M11.600 24L7.600 27.600L7.400 30.600', '#3a1a0c', '#160805', 1.5)}${both('<path d="M13.200 8.800C8.400 7.800 7 3.600 10.200 .9c-.4 2.400.6 3.200 2.200 2.500-.6 2 .8 3.400 2.600 4.200Z" fill="#8a3a18" stroke="#2a0f06" stroke-width="1" stroke-linejoin="round"/>')}<path d="M16 13.600c5 0 7.200 3.600 7.200 8.200 0 5-3.200 8.800-7.200 8.800s-7.200-3.800-7.200-8.800c0-4.600 2.200-8.200 7.200-8.200Z" fill="url(#a)" stroke="#160805" stroke-width="1.100"/><path d="M16 14v16.400" stroke="#160805" stroke-width="1"/>${egg(16, 12.600, 6, 2.800, 'url(#a)', '#160805')}${egg(16, 8.800, 4.200, 2.600, 'url(#a)', '#160805')}`,
  ),
  /** Any spider that has no picture of its own. */
  spider: spider({ light: '#c9a27a', body: '#7a5232', dark: '#2e1a0d', leg: '#8a6240' }),
  jumper: spider({ light: '#d8d0c4', body: '#6a6058', dark: '#1f1a17', leg: '#857a6f', reach: 0.8, back: [5, 5.8], on: '<path d="M12.600 21.600h6.800M13.400 24.400h5.200" stroke="#f3ece0" stroke-width="1.500" stroke-linecap="round"/><g fill="#0c1a14" stroke="#7fe0b0" stroke-width=".7"><circle cx="14.200" cy="10.400" r="1.500"/><circle cx="17.800" cy="10.400" r="1.500"/></g>' }),
  wolf: spider({ light: '#c2a688', body: '#6e543c', dark: '#251a10', leg: '#7d6148', reach: 1.02, on: '<path d="M16 15.400v12.400" stroke="#e8d3b0" stroke-width="1.700" stroke-linecap="round"/><path d="M13 19l3 1.600 3-1.600M12.800 23l3.200 1.600 3.200-1.600" fill="none" stroke="#2c1c10" stroke-width="1"/>' }),
  cane: spider({ light: '#e6c49a', body: '#a8743f', dark: '#46290f', leg: '#b98750', reach: 1.08, back: [4.6, 5.8] }),
  widow: spider({ light: '#6a6a74', body: '#26262d', dark: '#08080a', leg: '#74748a', reach: 1.02, back: [6.400, 6.800], on: '<path d="M13.200 18.200h5.600L16 21.600l2.800 3.400h-5.600l2.800-3.400Z" fill="#ff3426" stroke="#7a0a05" stroke-width=".6" stroke-linejoin="round"/>' }),
  orb: spider({ light: '#fff2a8', body: '#e8b32c', dark: '#4a3006', leg: '#a07a3c', reach: 1.04, back: [5.200, 7.400], on: '<path d="M11.600 18.600h8.800M11 22h10M12 25.400h8" stroke="#3a2404" stroke-width="1.400" stroke-linecap="round"/>' }),
  cellar: spider({ light: '#f2e6cf', body: '#c0a77f', dark: '#5a4829', leg: '#c9b48e', reach: 1.1, back: [3.200, 6.200] }),
  grass: spider({ light: '#d3b98f', body: '#87673f', dark: '#33230f', leg: '#94744a', reach: 1.04, back: [4.800, 7], on: '<path d="M14.200 16.400v10M17.800 16.400v10" stroke="#3a2812" stroke-width="1.200" stroke-linecap="round"/>' }),
  mimic: spider({ light: '#e59a66', body: '#8a3517', dark: '#300f06', leg: '#a14a24', reach: 0.86, back: [3.700, 7.200], on: '<path d="M12.800 19h6.400" stroke="#300f06" stroke-width="1.600"/>' }),
  stone: svg(
    across('k', [0, '#e2dccf'], [0.45, '#9b9284'], [1, '#544c42']),
    '<path d="M3 21.600C2.600 15 7.800 8 14.600 6.600c7-1.400 13.600 4 14.600 11.200.7 5-2.600 8.200-8.200 8.800-5 .5-9.400.6-13 .1C4.800 26.200 3.200 24.600 3 21.600Z" fill="url(#k)" stroke="#352f28" stroke-width="1.200"/><path d="M7.600 16.400c1.400-3.400 4-5.800 7.400-6.600" fill="none" stroke="#fffaf0" stroke-width="1.700" stroke-linecap="round" opacity=".8"/><g fill="#4b4339" opacity=".55"><circle cx="19" cy="15" r="1"/><circle cx="23.600" cy="19.600" r="1.200"/><circle cx="14.600" cy="21" r=".9"/></g>',
  ),
  twig: svg(
    across('t', [0, '#d9a56c'], [0.5, '#8d5a30'], [1, '#4b2b13']),
    '<g stroke-linecap="round" fill="none"><path d="M4 27.400C10.400 21.600 17.600 13.800 28 4.600M15.400 16.200C15 11.800 13.600 9 10.800 6.800M20.600 11.200c3.600.6 6 1.800 8 4" stroke="#3a200d" stroke-width="5.400"/><path d="M4 27.400C10.400 21.600 17.600 13.800 28 4.600" stroke="url(#t)" stroke-width="3.600"/><path d="M15.400 16.200C15 11.800 13.600 9 10.800 6.800M20.600 11.200c3.600.6 6 1.800 8 4" stroke="#a87343" stroke-width="2.800"/><path d="M6.600 24c5-4.800 10.400-10.600 17-16.600" stroke="#f1cd9b" stroke-width=".9" opacity=".7"/></g>',
  ),
  straw: svg(
    across('t', [0, '#fff0b0'], [0.5, '#dfbf62'], [1, '#97762a']),
    '<g stroke-linecap="round" fill="none"><path d="M3.600 26.400 28.400 5.600" stroke="#5e4714" stroke-width="5.600"/><path d="M3.600 26.400 28.400 5.600" stroke="url(#t)" stroke-width="3.800"/><path d="M5 24.200 27 5.800" stroke="#fffbe0" stroke-width=".9" opacity=".8"/><path d="M13.600 15.400l3.400 4" stroke="#6d5318" stroke-width="1.300"/></g>',
  ),
  leaf: svg(
    across('l', [0, '#e6b569'], [0.5, '#a8662c'], [1, '#5c2f12']),
    '<path d="M4 28C3 15.600 11 4.600 28.400 3.600 28.800 19 19.600 28.600 4 28Z" fill="url(#l)" stroke="#3a1b08" stroke-width="1.200" stroke-linejoin="round"/><path d="M4 28C11.600 20.400 18 13.400 25.600 6.600M10.600 21.400c-.6-3.600-.4-6.600.6-9.600M15.800 16.200c-.2-3.200.3-5.600 1.600-8M12.400 19.600c3.600.8 6.600.8 9.600.2M17.400 14.600c3 .5 5.400.4 8-.3" fill="none" stroke="#f3d29a" stroke-width="1.100" stroke-linecap="round" opacity=".85"/>',
  ),
  moss: svg(
    ball('m', [0, '#dcf59a'], [0.45, '#7fae3a'], [1, '#33561a']),
    '<g stroke="#27430f" stroke-width="1"><circle cx="9.600" cy="19" r="6" fill="url(#m)"/><circle cx="22.400" cy="18.600" r="6.200" fill="url(#m)"/><circle cx="16" cy="13" r="6.600" fill="url(#m)"/><circle cx="16" cy="22.600" r="6" fill="url(#m)"/></g><path d="M13 9.600l1.600 2.400M18.600 9.400l-1 2.600M8 16.600l1.600 2M23.600 15.600l-1.600 2.200M16 19.600v2.600" stroke="#f0ffc4" stroke-width="1.100" stroke-linecap="round" opacity=".8"/>',
  ),
  shell: svg(
    across('s', [0, '#fff6e4'], [0.5, '#e4bd92'], [1, '#97643c']),
    '<path d="M16 28.600C8 25.600 3.400 18.800 4.400 11.600 7.600 5.800 11.600 3.600 16 3.600s8.400 2.200 11.600 8C28.600 18.800 24 25.600 16 28.600Z" fill="url(#s)" stroke="#57341a" stroke-width="1.200" stroke-linejoin="round"/><path d="M16 28V4.200M15 27.600C11 21 9.200 14 9.800 6.600M17 27.600c4-6.600 5.800-13.600 5.200-21M13.600 26.800C8.800 22.400 6.200 17.400 5 11.600M18.400 26.800c4.800-4.400 7.400-9.400 8.600-15.200" fill="none" stroke="#7d4e2a" stroke-width="1" opacity=".7"/>',
  ),
  bark: svg(
    across('b', [0, '#b98c62'], [0.5, '#6d4a2e'], [1, '#33200f']),
    '<path d="M5.600 5.600 13 3.400l7.400 1.800 5.600-.6 1.600 9.800-1.200 7.200.6 5.600-8.400 1.400-6.200-1.600-6.800 1-1.400-9.600 1.200-6.400Z" fill="url(#b)" stroke="#24150a" stroke-width="1.200" stroke-linejoin="round"/><path d="M10 6.600c-1 6 .6 12-.4 19M15 5.600c1.200 7-1 13 .4 20.600M20.600 7c-.8 6.400 1 12.600.2 19.400M24.200 8.600c.6 5-.6 9.600.2 14.400" fill="none" stroke="#2a180b" stroke-width="1.200" stroke-linecap="round" opacity=".75"/>',
  ),
  crumb: svg(
    ball('c', [0, '#e0ad74'], [0.45, '#97602f'], [1, '#432512']),
    '<path d="M6 20.600 4.800 14l5-6.200 6.800-1.400 7.400 2.600 3.400 6.800-2 7.200-7 3.800-8-.8Z" fill="url(#c)" stroke="#2c1709" stroke-width="1.200" stroke-linejoin="round"/><g fill="#f4d1a0" opacity=".8"><circle cx="11.600" cy="13" r="1.300"/><circle cx="17.400" cy="11.600" r="1"/><circle cx="14.600" cy="18.400" r="1.100"/></g><g fill="#2c1709" opacity=".55"><circle cx="21" cy="17" r="1.300"/><circle cx="17.600" cy="22" r="1"/><circle cx="9.800" cy="18.600" r=".9"/></g>',
  ),
  meat: svg(
    ball('m', [0, '#ffd9cc'], [0.4, '#e58674'], [1, '#8c2f2c']),
    '<path d="M6 11C9 5.600 16 4 22 6.600c5.600 2.400 7.200 8.400 4.600 13.400-2.600 5-9 7.800-14.600 6C5.400 24 3 16.600 6 11Z" fill="url(#m)" stroke="#54140f" stroke-width="1.200"/><path d="M9.600 13.600c3-4 8.400-5 12.600-2.600M9.800 18.600c4-3.400 9.400-3.800 14-.8M13 23c3-1.800 6.400-1.800 9.400-.2" fill="none" stroke="#fff0e8" stroke-width="1.400" stroke-linecap="round" opacity=".8"/>',
  ),
} as const;

export type Painted = keyof typeof DRAWN;

/** What `<img>` takes. */
export const PAINTED = Object.freeze(Object.fromEntries(Object.entries(DRAWN).map(([name, drawing]) => [name, `data:image/svg+xml,${encodeURIComponent(drawing)}`]))) as Readonly<Record<Painted, string>>;

/** One of them for the page. It says nothing by itself: words stand beside it. */
export const painted = (name: Painted): string => `<img src="${PAINTED[name]}" alt="" draggable="false">`;
