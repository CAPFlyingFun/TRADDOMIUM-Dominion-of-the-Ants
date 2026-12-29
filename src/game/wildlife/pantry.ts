/**
 * WHERE THERE IS SOMETHING FOR THEM THAT IS NO ANIMAL (`eats` in `data/habits.json`): sap at the foot of a tree or a shrub, something rotten where leaves lie on the ground, and a stem to sit under. Asked by an animal that is hungry or tired
 * (`hunters/mind/`), now and then, and of the ground right round its home only.
 *
 * NOTHING IS TAKEN from there. There is enough for all of them, and what a player finds to eat (`forage/`) is another matter.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { PlantSource } from '../../engine/world/ecology/resources';
import { cellsWithin } from '../../engine/world/objects/cells';
import type { ObjectFamily } from '../../engine/world/objects/families';
import type { FoodWord } from './habits';

/** A place to go to: where it is, and how far from there it begins, cm, as a trunk does. */
export interface Table {
  readonly at: WorldPoint;
  readonly round: number;
}

/** What somebody goes there for: something to eat, or to sit there and not be seen. */
export type TableFor = Extract<FoodWord, 'sap' | 'litter'> | 'cover';

export interface PantryOptions {
  /** What grows in that square, or null: nothing has been laid out there yet. Asked once for a square, for only these families. */
  readonly plantsOf: (cx: number, cz: number, families: readonly ObjectFamily[]) => readonly PlantSource[] | null;
  /** How much of the ground there is leaf litter, 0..1. */
  readonly litterAt: (at: WorldPoint) => number;
}

/** What has sap that runs out of it, and what there is to sit under. */
const WOODY: readonly ObjectFamily[] = ['tree', 'shrub'], COVER: readonly ObjectFamily[] = ['tree', 'shrub', 'fern', 'broadleaf', 'coastal', 'reed'];
/** From this share on there is something rotten to be found, 0..1. It is looked for at so many places round, and halfway there. */
const ROTTEN = 0.3, ROUND = 6;
/** Of a tree's height times its girth so much is from its middle to its bark. And no trunk is thicker than so many cm. */
const TRUNK = 0.5, THICKEST = 40;
/** So many squares are remembered. */
const KEPT = 24;

export class Pantry {
  private readonly squares = new Map<string, readonly PlantSource[]>();

  constructor(private readonly options: PantryOptions) {}

  /** The nearest place for that, no farther from there than so many cm, or null. */
  readonly finds = (what: TableFor, at: WorldPoint, within: number): Table | null => {
    if (what === 'litter') return this.litter(at, within);
    const wanted = what === 'sap' ? WOODY : COVER;
    let best: Table | null = null, least = within;
    for (const { cx, cz } of cellsWithin(at, within)) {
      for (const { family, at: there, size, girth = 0.1 } of this.plantsIn(cx, cz)) {
        if (!wanted.includes(family as ObjectFamily)) continue;
        const round = family === 'tree' ? Math.min(THICKEST, size * girth * TRUNK) : 0, far = Math.hypot(there.wx - at.wx, there.wz - at.wz) - round;
        if (far >= least) continue;
        least = far;
        best = { at: there, round };
      }
    }
    return best;
  };

  private litter(at: WorldPoint, within: number): Table | null {
    const { litterAt } = this.options;
    if (litterAt(at) >= ROTTEN) return { at, round: 0 };
    for (const r of [within / 2, within]) for (let i = 0; i < ROUND; i += 1) {
      const a = (i / ROUND) * Math.PI * 2, there = world(at.wx + Math.cos(a) * r, at.wz + Math.sin(a) * r);
      if (litterAt(there) >= ROTTEN) return { at: there, round: 0 };
    }
    return null;
  }

  private plantsIn(cx: number, cz: number): readonly PlantSource[] {
    const { squares, options: { plantsOf } } = this, key = `${cx},${cz}`;
    let all = squares.get(key);
    if (all !== undefined) return all;
    const grown = plantsOf(cx, cz, COVER);
    if (grown === null) return [];
    if (squares.size >= KEPT) squares.delete(squares.keys().next().value as string);
    squares.set(key, all = grown);
    return all;
  }
}
