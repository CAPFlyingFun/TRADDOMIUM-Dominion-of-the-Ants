/** THE PICTURES ON THE MENU that the game itself has no use for, 24 by 24, in the colour of whatever they stand in. */
const svg = (inside: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${inside}</svg>`;
const line = (d: string, width = 2): string => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

export const MENU_ICONS = Object.freeze({
  back: svg(line('M14.6 5 7.6 12l7 7', 2.6)),
  next: svg(line('M9.400 5l7 7-7 7', 2.6)),
  person: svg('<circle cx="12" cy="8.4" r="4.2" fill="currentColor"/><path d="M3.800 20.400c.8-4.600 4-6.800 8.200-6.800s7.400 2.200 8.200 6.800Z" fill="currentColor"/>'),
  people: svg('<circle cx="12" cy="8" r="3.400" fill="currentColor"/><path d="M5.600 19c.6-4 3-5.800 6.400-5.800s5.800 1.800 6.400 5.800Z" fill="currentColor"/><circle cx="4.800" cy="9.200" r="2.300" fill="currentColor" opacity=".7"/><circle cx="19.200" cy="9.200" r="2.300" fill="currentColor" opacity=".7"/><path d="M.8 17.400c.3-2.700 1.700-4.200 4-4.400M23.200 17.400c-.3-2.700-1.700-4.200-4-4.400" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".7"/>'),
  sprout: svg(`${line('M12 20.600v-8.200', 2)}<path d="M12 13.200C6.400 13.800 3.200 11 2.600 5.600c5.600-.4 8.800 2.200 9.400 7.600ZM12 11.600c.4-5 3.400-7.600 9.400-7.400-.4 5.400-3.600 8-9.400 7.400Z" fill="currentColor"/>`),
  gear: svg('<path fill="currentColor" fill-rule="evenodd" d="m10.200 2-.5 2.700a7.700 7.700 0 0 0-1.900 1.100L5.200 4.900 3.400 8l2.100 1.800a7.600 7.600 0 0 0 0 2.200v.200L3.400 14l1.800 3.100 2.600-.9c.6.500 1.200.8 1.900 1.100l.5 2.700h3.600l.5-2.700c.7-.3 1.300-.6 1.900-1.100l2.600.9 1.800-3.100-2.100-1.800a7.600 7.600 0 0 0 0-2.400L20.600 8l-1.800-3.100-2.600.9a7.700 7.700 0 0 0-1.900-1.100L13.800 2Zm1.800 12.400a3.400 3.400 0 1 0 0-6.800 3.400 3.400 0 0 0 0 6.800Z"/>'),
  pin: svg('<path fill="currentColor" fill-rule="evenodd" d="M12 1.800a7.400 7.400 0 0 1 7.400 7.400c0 4.800-3.800 8-7.400 13-3.600-5-7.400-8.200-7.400-13A7.400 7.400 0 0 1 12 1.800Zm0 4.600a2.900 2.900 0 1 0 0 5.800 2.900 2.900 0 0 0 0-5.800Z"/>'),
  folder: svg('<path d="M2.400 6.200c0-1 .8-1.800 1.800-1.800h5l2.200 2.600h8.400c1 0 1.800.8 1.800 1.800v9c0 1-.8 1.800-1.800 1.800H4.200c-1 0-1.800-.8-1.800-1.800Z" fill="currentColor"/>'),
  globe: svg(`<circle cx="12" cy="12" r="9.200" fill="none" stroke="currentColor" stroke-width="1.900"/>${line('M2.800 12h18.400M12 2.800c-5.400 5.600-5.400 12.800 0 18.400M12 2.800c5.400 5.600 5.400 12.800 0 18.400', 1.700)}`),
  server: svg('<path fill="currentColor" fill-rule="evenodd" d="M4 3h16v5H4Zm2.200 1.700v1.600h1.600V4.700ZM4 9.500h16v5H4Zm2.200 1.700v1.600h1.600v-1.600ZM4 16h16v5H4Zm2.200 1.700v1.600h1.600v-1.600Z"/>'),
  call: svg(`<circle cx="12" cy="12" r="2.300" fill="currentColor"/>${line('M8 8a5.700 5.700 0 0 0 0 8M16 8a5.700 5.700 0 0 1 0 8M4.800 4.800a10.200 10.200 0 0 0 0 14.400M19.200 4.800a10.200 10.200 0 0 1 0 14.400', 1.900)}`),
  sun: svg(`<circle cx="12" cy="12" r="4.600" fill="currentColor"/>${line('M12 1.800v2.600M12 19.600v2.600M1.800 12h2.600M19.600 12h2.600M4.800 4.800l1.800 1.800M17.400 17.400l1.800 1.800M4.800 19.200l1.800-1.800M17.400 6.600l1.800-1.800')}`),
  turn: svg(line('M4 9.400C6.600 5.600 13 4.400 17.200 7.400M20 14.600c-2.600 3.800-9 5-13.200 2M17.800 3.200v4.600h-4.600M6.200 20.800v-4.600h4.600', 2)),
});
