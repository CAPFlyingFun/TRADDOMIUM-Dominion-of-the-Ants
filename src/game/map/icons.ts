/** The pictures on the big map's buttons, as those on the others (`controls/icons.ts`): 24 by 24, in the colour of what they stand in. */
const svg = (inside: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${inside}</svg>`;
const line = (d: string, width = 2.2): string => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

export const MAP_ICONS = Object.freeze({
  close: svg(line('M6 6l12 12M18 6 6 18', 2.6)),
  nearer: svg(line('M12 5v14M5 12h14', 2.6)),
  farther: svg(line('M5 12h14', 2.6)),
  /** Her dart. */
  me: svg('<path d="M12 2.8 19.4 20.4 12 16.6 4.6 20.4Z" fill="currentColor"/>'),
  /** A needle, red to the north. */
  compass: svg('<path d="M12 2.4 16.2 12H7.8Z" fill="#ff7a4a"/><path d="M12 21.6 7.8 12h8.4Z" fill="currentColor"/>'),
  /** Tunnels and rooms, and the land over them. */
  nest: svg(`${line('M12 3v6.5M12 9.500c0 3-6 2.500-6 6M12 9.500c0 3 6 2.500 6 6', 2.4)}<circle cx="6" cy="17.500" r="3.200" fill="currentColor"/><circle cx="18" cy="17.500" r="3.200" fill="currentColor"/>`),
  land: svg(`${line('M2.600 19 9 7.600l4 6.600 2.600-3.800L21.400 19Z', 2)}<circle cx="17.600" cy="6" r="1.900" fill="currentColor"/>`),
});
