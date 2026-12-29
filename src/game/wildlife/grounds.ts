/**
 * WHAT GROUND THERE IS AT A SPOT, for whoever is choosy about it. The workbook says for each kind which grounds it likes and which will do, by the names of the ground's pictures (`ground/materials.ts`).
 *
 * ONE TRUTH. What a spot is made of is worked out in `ground/shape.ts`: shares of soil, sand, rock and leaf litter, from the land and the painter's own noise. The painter paints by it and her feet feel it. So that is what is asked here, by a
 * second copy of the same class (`GroundShape` remembers the last 256 m it was asked about, and the painter's own is not to forget the ground round her because somebody asks about a spider farther off).
 *
 * ONLY THOSE FOUR can be asked. Moss, bark, leaves, blades of grass and petals are no ground but things that lie and grow on it, and where each of them is only the game's lists round her know: to ask about one anywhere else would mean to
 * grow all the plants there first. So a kind that likes none of the four isn't choosy here (`isChoosy`), and one that likes bark and leaf litter is only kept to the litter.
 *
 * Pure. The server runs this file, though nothing there asks it so far.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { Habitat } from '../../engine/world/habitat';
import { GroundShape, newSpot, type GroundSpot } from '../ground/shape';
import type { Kind } from './kinds';

/** Which share of a spot a picture is. */
const SHARE_OF: Readonly<Partial<Record<string, 'soil' | 'sand' | 'rock' | 'litter'>>> = { 'forest-soil': 'soil', sand: 'sand', 'lava-rock': 'rock', 'leaf-litter': 'litter' };
/** Ground that will do counts so much of ground it likes. */
const WILL_DO = 0.5;

/** How well a spot suits a kind, 0..1: all of what is there that it likes, and half of what will do. */
export function suits({ grounds: { likes, takes } }: Pick<Kind, 'grounds'>, spot: Pick<GroundSpot, 'soil' | 'sand' | 'rock' | 'litter'>): number {
  let all = 0;
  for (const id of likes) all += spot[SHARE_OF[id] ?? 'soil'] * (SHARE_OF[id] === undefined ? 0 : 1);
  for (const id of takes) all += spot[SHARE_OF[id] ?? 'soil'] * (SHARE_OF[id] === undefined ? 0 : WILL_DO);
  return all;
}

/** Is there any ground it likes that can be asked for? And not all of them, or every spot would do. */
export function isChoosy({ grounds: { likes } }: Pick<Kind, 'grounds'>): boolean {
  const asked = new Set(likes.map((id) => SHARE_OF[id]).filter((share) => share !== undefined));
  return asked.size > 0 && asked.size < 4;
}

export class Grounds {
  private readonly shape: GroundShape;
  private readonly spot = newSpot();

  constructor(habitatAt: (at: WorldPoint) => Habitat) {
    this.shape = new GroundShape(habitatAt);
  }

  /** What the ground there is made of. Read it now, don't keep it. */
  at({ wx, wz }: WorldPoint): GroundSpot {
    return this.shape.spot(wx, wz, this.spot);
  }

  suits(kind: Kind, at: WorldPoint): number {
    return suits(kind, this.at(at));
  }
}
