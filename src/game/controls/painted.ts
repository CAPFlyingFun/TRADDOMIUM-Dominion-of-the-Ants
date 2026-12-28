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
} as const;

export type Painted = keyof typeof DRAWN;

/** What `<img>` takes. */
export const PAINTED = Object.freeze(Object.fromEntries(Object.entries(DRAWN).map(([name, drawing]) => [name, `data:image/svg+xml,${encodeURIComponent(drawing)}`]))) as Readonly<Record<Painted, string>>;

/** One of them for the page. It says nothing by itself: words stand beside it. */
export const painted = (name: Painted): string => `<img src="${PAINTED[name]}" alt="" draggable="false">`;
