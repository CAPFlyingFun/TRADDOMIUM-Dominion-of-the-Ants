/**
 * THE PICTURES ON THE BUTTONS, drawn for this game. One line of SVG each, 24 by 24,
 * in the colour of whatever they stand in.
 */
const svg = (inside: string, box = '0 0 24 24'): string => `<svg viewBox="${box}" aria-hidden="true">${inside}</svg>`;
const line = (d: string, width = 2): string => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** An ant from the side, head to the right. */
const ANT = `
  <g fill="currentColor"><ellipse cx="5.6" cy="12.1" rx="4.1" ry="3"/><circle cx="10.6" cy="12.6" r="1.05"/><ellipse cx="13.7" cy="11.7" rx="2.5" ry="1.75"/><ellipse cx="18.2" cy="10.4" rx="2.4" ry="2"/></g>
  ${line('M19.4 8.8 20.6 6.4 22.8 6.6M20.4 9.6 22.4 8.8M12.4 13 10.2 15.2 8.4 18.6M13.8 13.2 13.6 16 12.4 18.8M15.2 12.8 17 15.2 17.4 18.6', 1.15)}`;

export const ICONS = Object.freeze({
  ant: svg(ANT, '0 4 24 16'),
  jump: svg(`<g transform="rotate(-20 12 12) translate(0 -2.6)">${ANT}</g>${line('M4.5 21.4c2-1.5 4-1.5 6 0M13.5 21.4c1.6-1.1 3.2-1.1 4.8 0', 1.4)}`),
  fly: svg(`<path d="M3.2 19.6C4 11 9.4 4.4 20.6 3.4c.9 6.6-3.8 12.6-12 13.4-2 .2-3.8 1-5.4 2.8Z" fill="currentColor" opacity=".32"/>${line('M3.2 19.6C4 11 9.4 4.4 20.6 3.4c.9 6.6-3.8 12.6-12 13.4-2 .2-3.8 1-5.4 2.8ZM4.6 17.6C8 12.4 12.4 8.6 17.8 6.2M9 12.8l3.6 2.6M12.6 9.6l3.6 2.2', 1.5)}`),
  up: svg(line('M5.5 14.5 12 8l6.5 6.5', 2.6)),
  down: svg(line('M5.5 9.5 12 16l6.5-6.5', 2.6)),
  land: svg(line('M12 3.5v11M7.4 10.2 12 14.8l4.6-4.6M4.5 20h15', 2.2)),
  eye: svg(`${line('M2.4 12C5 7.6 8.2 5.6 12 5.6s7 2 9.6 6.4c-2.6 4.4-5.8 6.4-9.6 6.4S5 16.4 2.4 12Z', 1.9)}<circle cx="12" cy="12" r="3.1" fill="currentColor"/>`),
  menu: svg(line('M4 6.5h16M4 12h16M4 17.5h16', 2.4)),
  bolt: svg('<path d="M13.8 2 4.6 13.6h5.8L8.8 22l10.6-12.8h-6.2L13.8 2Z" fill="currentColor"/>'),
  lock: svg(`${line('M7.6 10.6V7.8a4.4 4.4 0 0 1 8.8 0v2.8', 2.2)}<rect x="5" y="10.4" width="14" height="10" rx="2.6" fill="currentColor"/>`),
  caret: svg('<path d="M1.4 2h9.2L6 7.6 1.4 2Z" fill="currentColor"/>', '0 0 12 9'),
});
