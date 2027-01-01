/**
 * THE PICTURES ON THE BUTTONS, drawn for this game. One line of SVG each, 24 by 24,
 * in the colour of whatever they stand in.
 */
import { BUTTON } from './design';

const svg = (inside: string, box = '0 0 24 24'): string => `<svg viewBox="${box}" aria-hidden="true">${inside}</svg>`;
const line = (d: string, width = 2): string => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** A pin, 24 by 30, its tip below: a place she has marked, on the maps and on the compass alike. In the middle of its head is what is there. */
export const PIN = Object.freeze({ wide: 24, high: 30, path: 'M12 29.2C9.7 23.6 1.8 18.9 1.8 11a10.2 10.2 0 0 1 20.4 0C22.2 18.9 14.3 23.6 12 29.2Z', x: 12, y: 11, hole: 7.7, dot: 3.7, edge: '#3a1c55' });

/** A hexagon with its corners taken off, filling a box this big. Wider than high, it has a flat side up. */
export function hexagon(w: number, h: number): string {
  const e = 1, r = w - e, b = h - e;
  const corners = w > h ? [[w / 4, e], [(w * 3) / 4, e], [r, h / 2], [(w * 3) / 4, b], [w / 4, b], [e, h / 2]] : [[w / 2, e], [r, h / 4], [r, (h * 3) / 4], [w / 2, b], [e, (h * 3) / 4], [e, h / 4]];
  const toward = (i: number, j: number): string => [0, 1].map((k) => (corners[i % 6][k] * 0.84 + corners[(j + 6) % 6][k] * 0.16).toFixed(1)).join(' ');
  return `${corners.map((c, i) => `${i === 0 ? 'M' : 'L'}${toward(i, i - 1)}Q${c.map((v) => v.toFixed(1)).join(' ')} ${toward(i, i + 1)}`).join('')}Z`;
}

/** What a button that isn't round is drawn on. Its shape says which of the two shows. */
export const FACES = `<i class="thumb-face">${(['hexagon', 'hexagon-flat'] as const).map((shape) => {
  const { w, h } = BUTTON[shape];
  return `<svg viewBox="0 0 ${w} ${h}" class="is-${shape}" aria-hidden="true"><path d="${hexagon(w, h)}"/></svg>`;
}).join('')}</i>`;

/** An ant from the side, head to the right. */
const ANT = `
  <g fill="currentColor"><ellipse cx="5.6" cy="12.1" rx="4.1" ry="3"/><circle cx="10.6" cy="12.6" r="1.05"/><ellipse cx="13.7" cy="11.7" rx="2.5" ry="1.75"/><ellipse cx="18.2" cy="10.4" rx="2.4" ry="2"/></g>
  ${line('M19.4 8.8 20.6 6.4 22.8 6.6M20.4 9.6 22.4 8.8M12.4 13 10.2 15.2 8.4 18.6M13.8 13.2 13.6 16 12.4 18.8M15.2 12.8 17 15.2 17.4 18.6', 1.15)}`;

export const ICONS = Object.freeze({
  ant: svg(ANT, '0 4 24 16'),
  /** Her signals: an ant's head with its feelers up, and the scent that goes out from them. What each says, on the wheel (`controls/Wheel.ts`). */
  signal: svg(`<ellipse cx="12" cy="17.6" rx="4.8" ry="4.2" fill="currentColor"/>${line('M9.8 13.8C9.2 11.2 7.6 9.6 5.2 9.2M14.2 13.8c.6-2.6 2.2-4.2 4.6-4.6', 1.7)}${line('M9 5.8a4.6 4.6 0 0 1 6 0M6.4 3.2a8.6 8.6 0 0 1 11.2 0', 1.7)}`),
  help: svg(`${line('M12 3v9.6', 3.2)}<circle cx="12" cy="17.4" r="1.9" fill="currentColor"/>${line('M5.6 6.2a9.4 9.4 0 0 0 0 11.6M18.4 6.2a9.4 9.4 0 0 1 0 11.6', 1.7)}`),
  mine: svg(`<circle cx="12" cy="12" r="6.4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.3" fill="currentColor"/>${line('M12 1.8v3.8M12 18.4v3.8M1.8 12h3.8M18.4 12h3.8', 2)}`),
  gather: svg(`<path d="M7.2 2.6c2.6 2 3.8 4.2 3.8 6.6 0 2.6-1.6 4.4-3.8 4.4S3.4 11.8 3.4 9.2c0-2.4 1.2-4.6 3.8-6.6Z" fill="currentColor"/>${line('M13.6 7.6h4.2c1.6 0 2.6 1 2.6 2.6v6.8M16.8 13.8l3.6 3.6L24 13.8', 2)}${line('M3 20.8h12', 2)}`),
  /** A leaf held high over her back. */
  carry: svg(`<path d="M20.800 12.800C20.400 5.200 13.200.600 2.600 1.600c.8 6.800 7 10.400 15 8.800Z" fill="currentColor"/><g fill="currentColor"><ellipse cx="5.600" cy="17.300" rx="3.500" ry="2.600"/><circle cx="9.900" cy="17.800" r="1"/><ellipse cx="12.600" cy="17" rx="2.200" ry="1.550"/><ellipse cx="16.500" cy="15.800" rx="2.100" ry="1.750"/></g>${line('M17.600 14.800 20.400 11.800', 1.5)}${line('M11.500 18.200 9.700 20.200 8.300 22.800M12.700 18.400 12.500 20.700 11.500 22.900M13.900 18 15.400 20.200 15.800 22.800', 1.2)}`),
  move: svg(`<g fill="currentColor"><circle cx="3.8" cy="19.8" r="1.5"/><circle cx="7.6" cy="16.6" r="1.6"/><circle cx="11.2" cy="13.2" r="1.7"/></g><circle cx="17" cy="7.2" r="4.6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17" cy="7.2" r="1.5" fill="currentColor"/>`),
  stay: svg(`<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><g fill="currentColor"><rect x="8" y="7.6" width="2.9" height="8.8" rx="1.2"/><rect x="13.1" y="7.6" width="2.9" height="8.8" rx="1.2"/></g>`),
  follow: svg(`${line('M12.6 5.2 19.4 12l-6.8 6.8', 2.6)}<g fill="currentColor"><circle cx="3.6" cy="12" r="1.7"/><circle cx="8.4" cy="12" r="1.9"/><circle cx="13" cy="12" r="1.9"/></g>`),
  regroup: svg(`<circle cx="12" cy="12" r="2.4" fill="currentColor"/>${line('M2.6 2.6l5.2 5.2M7.8 4v3.8H4M21.4 2.6l-5.2 5.2M16.2 4v3.8H20M2.6 21.4l5.2-5.2M7.8 20v-3.8H4M21.4 21.4l-5.2-5.2M16.2 20v-3.8H20', 1.9)}`),
  resume: svg(`${line('M19.8 8.6A8.6 8.6 0 1 0 20.6 13M20.4 3.8v5h-5', 2.1)}<path d="M10 8.4v7.2l5.6-3.6Z" fill="currentColor"/>`),
  close: svg(line('M6 6l12 12M18 6 6 18', 2.6)),
  /** What is said in the room. */
  chat: svg(`${line('M5 3.9h14a2.7 2.7 0 0 1 2.7 2.7V14a2.7 2.7 0 0 1-2.7 2.7h-6.6L7.6 21v-4.3H5A2.7 2.7 0 0 1 2.3 14V6.6A2.7 2.7 0 0 1 5 3.9Z', 1.9)}<g fill="currentColor"><circle cx="7.7" cy="10.3" r="1.35"/><circle cx="12" cy="10.3" r="1.35"/><circle cx="16.3" cy="10.3" r="1.35"/></g>`),
  passive: svg(`<path d="M20.4 3.6C10.2 3.4 4 7.6 4 14c0 1.7.5 3.3 1.4 4.6C12 18.8 20.2 15 20.4 3.6Z" fill="currentColor"/>${line('M3 21.4C6 16 9.6 12.4 14 9.8', 1.7)}`),
  /** A drop of venom at the end of a stinger. */
  sting: svg('<path d="M3 4.2C8.6 2.4 13 4.4 14.6 8.8L17 15.4 10.4 13C6 11.4 3 8.6 3 4.2Z" fill="currentColor"/><path d="M19 15.4c1.500 2 2.400 3.200 2.400 4.500a2.400 2.400 0 0 1-4.800 0c0-1.300.9-2.500 2.400-4.500Z" fill="currentColor"/>'),
  stamina: svg('<path d="M13.600 1.800 4.600 13.400h5.800L9 22.200l9.800-12.400h-6L13.600 1.800Z" fill="currentColor"/>'),
  sleeps: svg('<path d="M19.6 14.6A8.3 8.3 0 1 1 9.4 4.4a6.6 6.6 0 0 0 10.2 10.2Z" fill="currentColor"/><path d="M14.2 3.4h5.2l-5.2 5.4h5.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>'),
  defensive: svg('<path d="M12 2.2 20.4 5v6.4c0 5-3.2 8.6-8.4 10.6C6.8 20 3.6 16.4 3.6 11.4V5L12 2.2Z" fill="currentColor"/>'),
  assist: svg(`<path d="M12 2.2 20.4 5v6.4c0 5-3.2 8.6-8.4 10.6C6.8 20 3.6 16.4 3.6 11.4V5L12 2.2Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>${line('M12 7.4v8.4M7.8 11.6h8.4', 2.2)}`),
  aggressive: svg('<path d="M12 1.6 14.5 7l5.9-1.6-2.3 5.5 4.5 4-6 .7.2 6L12 18l-4.8 3.6.2-6-6-.7 4.5-4L3.6 5.4 9.5 7 12 1.6Z" fill="currentColor"/>'),
  jump: svg(`<g transform="rotate(-20 12 12) translate(0 -2.6)">${ANT}</g>${line('M4.5 21.4c2-1.5 4-1.5 6 0M13.5 21.4c1.6-1.1 3.2-1.1 4.8 0', 1.4)}`),
  fly: svg(`<path d="M3.2 19.6C4 11 9.4 4.4 20.6 3.4c.9 6.6-3.8 12.6-12 13.4-2 .2-3.8 1-5.4 2.8Z" fill="currentColor" opacity=".32"/>${line('M3.2 19.6C4 11 9.4 4.4 20.6 3.4c.9 6.6-3.8 12.6-12 13.4-2 .2-3.8 1-5.4 2.8ZM4.6 17.6C8 12.4 12.4 8.6 17.8 6.2M9 12.8l3.6 2.6M12.6 9.6l3.6 2.2', 1.5)}`),
  up: svg(line('M5.5 14.5 12 8l6.5 6.5', 2.6)),
  down: svg(line('M5.5 9.5 12 16l6.5-6.5', 2.6)),
  land: svg(line('M12 3.5v11M7.4 10.2 12 14.8l4.6-4.6M4.5 20h15', 2.2)),
  /** Her jaws from above, shut round something, and open with it on its way down. */
  grab: svg(`${line('M9.6 3.2C4.4 5.4 3 11.6 5.4 17.2c.7 1.6 2 2.9 3.7 3.4-1.1-2.2-1.5-4.6-1.1-7M14.4 3.2c5.2 2.2 6.6 8.4 4.2 14-.7 1.6-2 2.9-3.7 3.4 1.1-2.2 1.5-4.6 1.1-7', 1.9)}<circle cx="12" cy="14.2" r="3.1" fill="currentColor"/>`),
  drop: svg(`${line('M8.4 2.4C3.4 3.6 1.4 8.2 2.6 12.6c.4 1.6 1.4 2.8 2.8 3.4-.6-2-.6-4 .2-6M15.6 2.4c5 1.2 7 5.8 5.8 10.2-.4 1.6-1.4 2.8-2.8 3.4.6-2 .6-4-.2-6', 1.9)}<circle cx="12" cy="18.2" r="3.1" fill="currentColor"/>${line('M12 4.6v6.6M9.4 8.8 12 11.4l2.6-2.6', 1.8)}`),
  /** A drop between her jaws, held out to somebody. */
  feed: svg(`<path d="M12 7.400c2.300 3 3.600 4.700 3.600 6.500a3.600 3.600 0 0 1-7.200 0c0-1.800 1.300-3.500 3.600-6.500Z" fill="currentColor"/>${line('M6.200 20.800C2.800 17.600 2.200 12.200 4.600 8M17.800 20.800c3.400-3.200 4-8.600 1.600-12.800', 2)}${line('M9 3.600 12 1.800l3 1.800', 1.800)}`),
  /** Her feelers on the back of an aphid. */
  stroke: svg(`<path d="M3.400 18.200c0-3.600 3.600-6 8.600-6s8.600 2.400 8.600 6c0 1.800-3.600 3-8.600 3s-8.600-1.200-8.600-3Z" fill="currentColor"/>${line('M10.400 2.200 6.600 5.400l1.800 5.200M13.600 2.200l3.800 3.200-1.800 5.200', 1.9)}`),
  /** What an animal the player goes about as does, each its own way: over and down on somebody, head on with its horns, off like an arrow, fangs first, a spider that darts, and off with whoever is at its sides. */
  pounce: svg(`${line('M2.8 17.400C4.600 8.600 10.800 4 18 6.200', 2)}${line('M14.400 3.400l4 2.900-3.500 3.600', 2)}<path d="M14.600 13.200c1.700.3 2.800 1.400 3 3.100.2 1.800-.5 3.500-1.900 5.200-1.500-1.700-2.300-3.400-2.300-5.100 0-1.300.4-2.300 1.200-3.200ZM20 13.200c1.400.8 2 2 1.800 3.600-.2 1.600-1 3-2.400 4.300-.9-1.600-1.200-3.100-.9-4.700.2-1.300.700-2.300 1.500-3.200Z" fill="currentColor"/>`),
  leap: svg(`${line('M3.400 15.600C5 7 11.600 3.600 18.800 8.600', 2.200)}${line('M19.400 3.800l-.4 5.200-5.200-.2', 2.200)}${line('M2.400 20.600h6M15.600 20.600h6', 1.800)}`),
  charge: svg(`<path d="M12.800 12c0-2.200 1.500-3.800 3.600-3.900 1.900-3.200 3.500-4.600 6-5-1 1.800-1.400 3.300-1.200 5.100l1.600-.5c-.1 2-1 3.400-2.500 4.300 1.500.9 2.400 2.300 2.500 4.300l-1.600-.5c-.2 1.800.2 3.300 1.200 5.100-2.500-.4-4.100-1.800-6-5-2.100-.1-3.600-1.700-3.600-3.900Z" fill="currentColor"/>${line('M1.800 7.400h7.400M3.600 12h6M1.800 16.600h7.400', 2)}`),
  dart: svg(`<path d="M22.400 12 12.600 5.200l2.200 6.800-2.200 6.800Z" fill="currentColor"/>${line('M1.800 12h10.400M3.800 7.600h6M3.800 16.400h6', 2)}`),
  lunge: svg(`${line('M2 12h7.600M6.400 8.400 10 12l-3.600 3.600', 2.100)}<path d="M12.400 9.800c.4-3.800 3.400-6.200 8.600-6.400-1.400 1.400-2.200 2.800-2.400 4.600-.3 2.200-2 3.300-6.200 1.800ZM12.400 14.200c.4 3.800 3.400 6.200 8.600 6.400-1.400-1.400-2.200-2.800-2.400-4.600-.3-2.200-2-3.300-6.200-1.800Z" fill="currentColor"/>`),
  shake: svg(`<ellipse cx="12" cy="12" rx="3.700" ry="6.400" fill="currentColor"/>${line('M5.800 6.800c-1.300 1.300-1.300 2.500 0 3.700s1.300 2.400 0 3.600M18.200 6.800c1.300 1.300 1.300 2.500 0 3.700s-1.300 2.400 0 3.600', 1.900)}${line('M2.600 3.400 5 5M21.400 3.400 19 5M2.600 20.600 5 19M21.400 20.600 19 19', 1.900)}`),
  /** Her jaws from above, wide open, and the marks they leave. */
  bite: svg(`${line('M10.4 21.4C4.6 19.6 2.2 13.8 4 8.2 4.8 5.8 6.6 4 9 3.2 7.8 5.6 7.4 7.6 7.8 9.6l2.600-.8-1.400 3.400 2.200.6M13.6 21.4c5.800-1.800 8.200-7.600 6.400-13.200-.8-2.400-2.600-4.200-5-5 1.200 2.400 1.600 4.400 1.200 6.400l-2.600-.8 1.400 3.400-2.200.6', 1.8)}<path d="M12 15.2l1.500 2.500L12 20.800l-1.500-3.100Z" fill="currentColor"/>`),
  /** Her jaws from above, shut on something that is longer than she is. */
  grip: svg(`<rect x="1.4" y="12.6" width="21.2" height="6.8" rx="3.4" fill="currentColor" opacity=".45"/>${line('M9.4 2.6C5.2 4.600 3.200 9.400 4.600 14c.7 2.300 2.300 3.900 4.700 4.500-1-1.700-1.200-3.500-.8-5.300M14.600 2.600c4.200 2 6.200 6.800 4.800 11.400-.7 2.300-2.300 3.900-4.700 4.500 1-1.700 1.200-3.500.8-5.300', 2)}`),
  /** For the big buttons, solid, so that they can be told apart from the corner of an eye (after Joshua's picture, 2026-12-31): her jaws wide open, and closed on something; and what she carries. */
  jaws: svg('<path d="M10.900 21.600C4.800 20 1.700 14.200 3.200 8 3.900 5 6 2.700 9 1.800 7.700 4.100 7.300 6.300 7.700 8.500l2.200-.3-.9 2.700 2.300.4-1.300 2.500 1.800 1C11.200 16.800 11 19.200 10.900 21.600ZM13.100 21.600c6.100-1.600 9.200-7.400 7.700-13.600C20.100 5 18 2.700 15 1.800c1.300 2.300 1.700 4.500 1.300 6.700l-2.200-.3.9 2.700-2.300.4 1.300 2.500-1.800 1c.600 2 .800 4.400.900 6.800Z" fill="currentColor"/>'),
  clasp: svg('<path d="M11 1.900C5.500 2.900 2.100 7 2.400 12c.3 4.900 3.900 8.900 8.800 9.900-2.300-2.300-3.500-4.900-3.500-7.700l2.100-.3-1.300-2.300 2.300-1-1.300-2.500C9.700 5.900 10.200 3.700 11 1.900ZM13.600 2.300c4.900 1.200 8.100 5.200 8 9.900-.1 4.300-2.800 7.900-6.800 9.300 1.700-2.700 2.200-5.600 1.500-8.600l-2.200.1.900-2.300-2.100-1.300 1.700-2.100C14.700 5.700 14.300 3.900 13.600 2.300Z" fill="currentColor"/>'),
  box: svg('<path d="M12 1.800 21.400 6.200 12 10.700 2.600 6.200Z" fill="currentColor"/><path d="M2.400 7.900l8.800 4.200v10L2.400 17.500Z" fill="currentColor" opacity=".78"/><path d="M21.600 7.900l-8.800 4.200v10l8.800-4.600Z" fill="currentColor" opacity=".56"/>'),
  /** Pages of the menu. */
  map: svg(`<path d="M3 5.400 9 3v15.600L3 21ZM15 5.400 21 3v15.600L15 21Z" fill="currentColor" opacity=".5"/>${line('M3 5.400 9 3l6 2.400L21 3v15.600L15 21l-6-2.400L3 21ZM9 3v15.600M15 5.400V21', 1.7)}`),
  book: svg(`<path d="M12 6.200C9.600 4.600 6.400 4 2.600 4.200v14.200c3.800-.2 7 .4 9.400 2Z" fill="currentColor" opacity=".5"/>${line('M12 6.200C9.600 4.600 6.400 4 2.600 4.200v14.200c3.800-.2 7 .4 9.400 2 2.400-1.600 5.600-2.200 9.400-2V4.200c-3.800-.2-7 .4-9.400 2ZM12 6.200v14.200', 1.7)}`),
  stats: svg('<g fill="currentColor"><rect x="3" y="12.600" width="4.600" height="8.400" rx="1.200"/><rect x="9.700" y="7.800" width="4.600" height="13.200" rx="1.200"/><rect x="16.400" y="3" width="4.600" height="18" rx="1.200"/></g>'),
  gear: svg(`<circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/>${line('M12 2.800v2.800M12 18.400v2.800M2.800 12h2.800M18.400 12h2.800M5.500 5.500l2 2M16.500 16.500l2 2M5.500 18.500l2-2M16.500 7.500l2-2', 2.6)}<circle cx="12" cy="12" r="6.200" fill="none" stroke="currentColor" stroke-width="2"/>`),
  /** The controls themselves, to be moved about. */
  arrange: svg(line('M12 2.800v18.400M2.800 12h18.400M9.200 5.600 12 2.800l2.800 2.800M9.200 18.400l2.800 2.800 2.800-2.800M5.600 9.200 2.800 12l2.800 2.800M18.400 9.200l2.800 2.800-2.800 2.800', 1.9)),
  /** A piece cut off along the dotted line. */
  harvest: svg(`<path d="M3 9.4C3 6.2 5.600 4 8.800 4H12v16H8.800C5.600 20 3 17.800 3 14.600Z" fill="currentColor" opacity=".45"/>${line('M12 3v2.600M12 8.200v2.600M12 13.400V16M12 18.600V21', 1.8)}<path d="M15.600 6.400c3.200.8 5.200 3 5.200 5.600s-2 4.800-5.200 5.600Z" fill="currentColor"/>`),
  /** Down into the heap. */
  deposit: svg(`${line('M12 2.800v7.600M8.600 7.400 12 10.800l3.400-3.400', 2.1)}<g fill="currentColor"><circle cx="6.600" cy="18.600" r="2.900"/><circle cx="12" cy="17.200" r="2.900"/><circle cx="17.400" cy="18.600" r="2.900"/></g>`),
  more: svg('<g fill="currentColor"><circle cx="4.600" cy="12" r="2.200"/><circle cx="12" cy="12" r="2.200"/><circle cx="19.400" cy="12" r="2.200"/></g>'),
  empty: svg('<rect x="4" y="4" width="16" height="16" rx="4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="3 3.200"/>'),
  night: svg(`${line('M19.6 14.6A8.2 8.2 0 0 1 9.4 4.4a8.2 8.2 0 1 0 10.2 10.2Z', 1.9)}${line('M15.6 4.2v4.4M13.4 6.4h4.4', 1.7)}`),
  eye: svg(`${line('M2.4 12C5 7.6 8.2 5.6 12 5.6s7 2 9.6 6.4c-2.6 4.4-5.8 6.4-9.6 6.4S5 16.4 2.4 12Z', 1.9)}<circle cx="12" cy="12" r="3.1" fill="currentColor"/>`),
  menu: svg(line('M4 6.5h16M4 12h16M4 17.5h16', 2.4)),
  bolt: svg('<path d="M13.8 2 4.6 13.6h5.8L8.8 22l10.6-12.8h-6.2L13.8 2Z" fill="currentColor"/>'),
  danger: svg('<path d="M12 2.6 22.4 20.6H1.6L12 2.6Z" fill="currentColor"/><path d="M12 9v5.2" fill="none" stroke="#1b0d05" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="17.4" r="1.4" fill="#1b0d05"/>'),
  venom: svg('<path d="M12 2.6c3.6 5 6.4 8.2 6.4 12a6.4 6.4 0 0 1-12.800 0c0-3.800 2.800-7 6.400-12Z" fill="currentColor"/><path d="M9.200 13.600l1.800 1.800m0-1.800-1.800 1.800m3.800-1.800 1.800 1.800m0-1.800-1.800 1.800" fill="none" stroke="#10200a" stroke-width="1.300" stroke-linecap="round"/>'),
  blood: svg('<path d="M12 2.600c3.600 5 6.400 8.200 6.400 12a6.400 6.400 0 0 1-12.800 0c0-3.800 2.800-7 6.400-12Z" fill="currentColor"/>'),
  slow: svg(`${line('M4 6.4 12 11l8-4.600M4 13.400l8 4.600 8-4.600', 2.600)}`),
  wingHurt: svg(`<path d="M3 5.400c7-1.800 13.400-.4 18 4.600-2.400 5.400-7.400 7.800-13 7C5.200 14 3.600 10 3 5.400Z" fill="currentColor"/>${line('M14.600 3.400 10.400 10l4 2.200-3.800 8', 1.900).replace('currentColor', '#1b0d05')}`),
  /** A spider's web, and somebody whom four of its threads have hold of. */
  web: svg(`${line('M12 2.4v19.200M3.700 7.200l16.600 9.600M3.700 16.800l16.600-9.600', 1.4)}${line('M12 4.600c1.700 1.600 3.900 2.700 6.400 3.600-.5 2.600-.5 5 0 7.600-2.500.9-4.700 2-6.400 3.600-1.700-1.600-3.900-2.700-6.400-3.600.5-2.600.5-5 0-7.600 2.500-.9 4.700-2 6.400-3.600ZM12 8.700c.8.700 1.800 1.200 2.900 1.600-.2 1.200-.2 2.200 0 3.400-1.100.4-2.100.9-2.900 1.600-.8-.7-1.800-1.200-2.900-1.600.2-1.200.2-2.200 0-3.400 1.100-.4 2.100-.9 2.900-1.600Z', 1.6)}`),
  struggle: svg(`${line('M2 4.200c3.600.8 6 2.400 7.400 5M22 4.200c-3.600.8-6 2.400-7.400 5M2 19.800c3.600-.8 6-2.400 7.400-5M22 19.800c-3.600-.8-6-2.400-7.400-5', 1.8)}<ellipse cx="12" cy="12" rx="3.200" ry="4.300" fill="currentColor"/>${line('M12 2v3M12 19v3M2.600 12h3.200M18.200 12h3.200', 1.8)}`),
  silk: svg(`<ellipse cx="12" cy="12" rx="6" ry="9.600" fill="currentColor" opacity=".4"/>${line('M7 6.200c3 1.800 7 1.800 10 0M6 10c3.600 2.200 8.400 2.200 12 0M6 14c3.600 2.200 8.400 2.200 12 0M7 17.800c3 1.800 7 1.800 10 0', 1.7)}`),
  heart: svg('<path d="M12 20.8C5.4 16.2 2.6 12.4 2.6 8.6 2.6 5.6 4.8 3.6 7.4 3.6c2 0 3.6 1 4.6 2.8 1-1.8 2.6-2.8 4.6-2.8 2.6 0 4.8 2 4.8 5 0 3.8-2.8 7.6-9.4 12.2Z" fill="currentColor"/>'),
  /** Honeydew hanging from a leaf. */
  food: svg('<path d="M3 4.2C9 1.6 17 2.2 21.4 7.4c-4.6 2.6-9.4 2.8-13 1.2C6 7.6 4.2 6 3 4.2Z" fill="currentColor"/><path d="M12 10.8c2.8 3.6 4.4 5.6 4.4 7.6a4.4 4.4 0 0 1-8.8 0c0-2 1.6-4 4.4-7.6Z" fill="currentColor" opacity=".72"/>'),
  water: svg('<path d="M12 2.4c4.6 5.8 7 9 7 12.2a7 7 0 0 1-14 0C5 11.4 7.4 8.2 12 2.4Z" fill="currentColor"/>'),
  /** A round flask, half full: what she has with her. */
  bag: svg(`${line('M8.4 8.2V6.4a3.6 3.6 0 0 1 7.2 0v1.8', 1.8)}<path d="M5.2 8.2h13.6l1 10.200a2 2 0 0 1-2 2.200H6.200a2 2 0 0 1-2-2.200Z" fill="currentColor" opacity=".45"/>${line('M5.2 8.2h13.6l1 10.2a2 2 0 0 1-2 2.200H6.200a2 2 0 0 1-2-2.200ZM12 11.400v5.200M9.400 14h5.200', 1.6)}`),
  crop: svg(`${line('M8.6 3h6.8M10 3.4v3.3a7.7 7.7 0 1 0 4 0V3.4', 2.2)}<path d="M6 14h12a6 6 0 0 1-12 0Z" fill="currentColor"/>`),
  /** A crescent moon. */
  rest: svg('<path d="M10.2 2.6a9.6 9.6 0 1 0 11.2 12.6A8.2 8.2 0 0 1 10.2 2.6Z" fill="currentColor"/>'),
  lock: svg(`${line('M7.6 10.6V7.8a4.4 4.4 0 0 1 8.8 0v2.8', 2.2)}<rect x="5" y="10.4" width="14" height="10" rx="2.6" fill="currentColor"/>`),
  circle: svg('<circle cx="12" cy="12" r="8.6" fill="currentColor"/>'),
  hexagon: svg('<path d="M12 2.6 20.2 7.3v9.4L12 21.4 3.8 16.7V7.3Z" fill="currentColor"/>'),
  'hexagon-flat': svg('<path d="M2.6 12 7.3 3.8h9.4L21.4 12l-4.7 8.2H7.3Z" fill="currentColor"/>'),
  /** A trail of scent, and the place it leads to. */
  travel: svg(`<g fill="currentColor"><circle cx="4.2" cy="20.2" r="1.5"/><circle cx="8.8" cy="20.6" r="1.6"/><circle cx="12.6" cy="18" r="1.7"/><path d="M16.2 2.4a5.4 5.4 0 0 1 5.4 5.4c0 3.4-2.6 5.4-5.4 8.6-2.8-3.2-5.4-5.2-5.4-8.6a5.4 5.4 0 0 1 5.4-5.4Zm0 3.2a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4Z" fill-rule="evenodd"/></g>`),
  /** A sprig with a drop on it: what the Queen asks for. */
  quest: svg(`${line('M12 21.4V11.6M12 15.4c-3.8.4-6.4-1.2-7.4-4.6 3.8-.6 6.4 1 7.4 4.6ZM12 12.6c3.8.4 6.4-1.2 7.4-4.6-3.8-.6-6.4 1-7.4 4.6Z', 1.9)}<circle cx="12" cy="5.4" r="2.7" fill="currentColor"/>`),
  /** A seed, and a blade of grass to climb. Water and food are as on their bars. */
  seed: svg('<path d="M12 2.6c4.4 3.4 6.4 7.2 6.4 11.2 0 4.4-2.8 7.6-6.4 7.6s-6.4-3.2-6.4-7.6c0-4 2-7.8 6.4-11.2Z" fill="currentColor"/><path d="M12 6.4c-1.6 4-1.8 8-.6 12.2" fill="none" stroke="#1e140c" stroke-opacity=".6" stroke-width="1.7" stroke-linecap="round"/>'),
  climb: svg('<path d="M8.2 21.8C7.4 13.6 9 7 14.8 1.8c1 7-.2 13.8-2.4 20Z" fill="currentColor"/><path d="M19.4 20V9.4M16.4 12.4l3-3.2 3 3.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'),
  /** Her feelers out before her, down on the ground, and what they smell there. */
  sense: svg(`<ellipse cx="12" cy="4.900" rx="4.400" ry="3.700" fill="currentColor"/>${line('M9.200 7.700 5 9.800C3.800 12.600 3.400 15.400 3.800 18.600M14.800 7.700 19 9.800C20.200 12.600 20.600 15.400 20.200 18.600', 1.9)}<g fill="currentColor"><circle cx="12" cy="13" r="1.500"/><circle cx="8.600" cy="16.600" r="1.350"/><circle cx="15.400" cy="16.600" r="1.350"/><circle cx="12" cy="19.900" r="1.700"/><circle cx="7.200" cy="21.200" r="1.100"/><circle cx="16.800" cy="21.200" r="1.100"/></g>`),
  /** On the card of a creature: how long it is, what its points are in, and that it can be won over. */
  ruler: svg(line('M2.600 8.200h18.800v7.600H2.600ZM7.300 8.200v3.400M12 8.200v4.400M16.700 8.200v3.400', 1.9)),
  points: svg('<path d="M12 2.200l2.900 6.300 6.900.8-5.100 4.700 1.400 6.800L12 17.400l-6.100 3.400 1.400-6.800L2.200 9.300l6.900-.8Z" fill="currentColor"/>'),
  bond: svg(`${line('M12 20.400C5.600 16 2.900 12.400 2.900 8.700 2.900 5.900 5 4 7.500 4 9.400 4 11 5 12 6.700 13 5 14.600 4 16.500 4 19 4 21.100 5.900 21.100 8.700c0 3.700-2.700 7.300-9.100 11.700Z', 2)}`),
  /** On the screen, and done. */
  pin: svg(`<path d="M8.4 2.8h7.2l-.9 6.4 3.3 3.6v1.8H6v-1.8l3.3-3.6-.9-6.4Z" fill="currentColor"/>${line('M12 14.6v6.6', 2)}`),
  check: svg(line('M4.6 12.8 9.8 18 19.6 6.8', 2.6)),
  caret: svg('<path d="M1.4 2h9.2L6 7.6 1.4 2Z" fill="currentColor"/>', '0 0 12 9'),
});
