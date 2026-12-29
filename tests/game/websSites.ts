/** Made-up places for webs to hang in: holds all round for a wheel, and stones on three sides of a bit of ground for the others. */
import { mulberry32 } from '../../src/engine/world/random';
import { v3 } from '../../src/game/vec';
import type { Hold, Pattern, Site } from '../../src/game/webs/contract';

/** True island coordinates, so that nothing passes only because it is near zero. */
export const AT = v3(2_551_000, 260, -914_000);
const TAU = 2 * Math.PI, SIZES: Readonly<Record<Pattern, { readonly across: number; readonly wide: number; readonly low: number }>> = {
  wheel: { across: 44, wide: 0, low: 0 }, tangle: { across: 16, wide: 9, low: -7 }, loose: { across: 24, wide: 14, low: -9 }, funnel: { across: 24, wide: 14, low: -6 },
};

/** Flat ground under each of them: right where the feet of a tangle end, and well under all of the others. */
export const FLOORS: Readonly<Record<Pattern, number>> = { wheel: AT.y - 40, tangle: AT.y - 6.8, loose: AT.y - 9.6, funnel: AT.y - 7 };

export function siteFor(pattern: Pattern, seed: number): Site {
  const r = mulberry32(seed * 77 + 5), { across, wide, low } = SIZES[pattern], holds: Hold[] = [];
  if (pattern === 'wheel') {
    for (let i = 0; i < 12; i += 1) {
      const a = ((i + 0.7 * r()) / 12) * TAU, d = 30 + 26 * r();
      holds.push({ at: v3(AT.x + Math.cos(a) * d, AT.y + Math.sin(a) * d * 0.95, AT.z + 9 * (r() - 0.5)), out: v3(-Math.cos(a), -Math.sin(a), 0), strong: 0.4 + 0.6 * r() });
    }
    return { pattern, at: AT, faces: v3(0, 0.17, Math.sqrt(1 - 0.17 ** 2)), across, holds };
  }
  for (let i = 0; i < 46; i += 1) {
    // Open to one side, and hanging over at another.
    const a = r() * TAU, open = a > 0.4 && a < 1.7, y = low + 1 + (open ? 3 : 16) * r(), over = !open && a > 3 && a < 4.6 ? 3 : 0, d = wide + 2 + 4 * r() - (over * Math.max(0, y)) / 4;
    holds.push({ at: v3(AT.x + Math.cos(a) * d, AT.y + y, AT.z + Math.sin(a) * d), out: v3(-Math.cos(a), over > 0 ? -0.5 : 0.1, -Math.sin(a)), strong: 0.6 + 0.4 * r() });
  }
  if (pattern === 'tangle') for (let i = 0; i < 90; i += 1) {
    const a = r() * TAU, d = wide * Math.sqrt(r());
    holds.push({ at: v3(AT.x + Math.cos(a) * d, AT.y + low + 0.4 * r(), AT.z + Math.sin(a) * d), out: v3(0, 1, 0), strong: 0.8 });
  }
  return { pattern, at: AT, faces: v3(0, 1, 0), across, holds };
}
