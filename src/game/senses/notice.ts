/**
 * WHAT SHE NOTICES of somebody near her, and how: the rules of `contract.ts`, each in one place.
 *
 * Pure.
 */
import { stableHash } from '../../engine/world/random';
import { meets } from '../aim/Sight';
import type { SurfaceWorld } from '../ground/surface';
import { v3, type Vec3 } from '../vec';
import { FEELERS, REACH, type Live, type Tremor } from './contract';

/** So near to the thing itself whatever is there is the thing, or the ground it lies on, cm. */
const AT_IT = 0.35;
/** Of what is hidden and stirs she notices no more than this however near it is, and at the very edge still so much. */
const LEAST = 0.18;

/** Is there nothing solid between these two? `round`: how thick the second is. `strict`: not even something right beside it counts as being it. */
export function isOpen(surface: SurfaceWorld, from: Vec3, to: Vec3, round: number, strict = false): boolean {
  const x = to.x - from.x, y = to.y - from.y, z = to.z - from.z, far = Math.hypot(x, y, z), way = far - round - (strict ? 0 : AT_IT);
  return way <= 0 || meets(surface, from, v3(x / far, y / far, z / far), way) === null;
}

/** How she notices somebody: as it stands there, as something that stirs, or not at all. THE RULE stands here and nowhere else. */
export function noticed({ isPlayers }: Pick<Live, 'isPlayers'>, { far, open, stirs }: { readonly far: number; readonly open: boolean; readonly stirs: boolean }): 'mark' | 'tremor' | null {
  if (far > REACH) return null;
  if (open) return 'mark';
  // Whoever plays has hidden herself, and nothing gives her away.
  return stirs && !isPlayers ? 'tremor' : null;
}

/** `use`: which time this is that she puts her feelers down. It comes from beside the true way, by as much for as long as she is at it: whoever looks again and again learns no more than at the first look. */
export function tremorOf({ name, stance, at }: Live, her: Vec3, use: number): Tremor {
  let word = use;
  for (let i = 0; i < name.length; i += 1) word = Math.imul(word ^ name.charCodeAt(i), 0x0100_0193);
  const x = at.x - her.x, z = at.z - her.z, far = Math.hypot(x, at.y - her.y, z), turn = Math.atan2(z, x) + (2 * stableHash(word, use, 1) - 1) * FEELERS.off;
  return { name, stance, toward: { x: Math.cos(turn), z: Math.sin(turn) }, strong: Math.max(LEAST, 1 - far / REACH) * (stance === 'friend' ? FEELERS.known : 1) };
}

/** About where something hidden is: beside its true place, and the same as long as it lies there. */
export function aboutWhere({ x, y, z }: Vec3): Vec3 {
  const turn = 2 * Math.PI * stableHash(Math.round(x), Math.round(z), 2), off = FEELERS.blur * (0.45 + 0.55 * stableHash(Math.round(x), Math.round(z), 3));
  return v3(x + Math.cos(turn) * off, y, z + Math.sin(turn) * off);
}
