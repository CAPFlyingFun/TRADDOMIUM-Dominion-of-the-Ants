/**
 * THE GROUND AS THEY FIND IT WHO HANG A WEB ON IT: the bare ground, and what is big, rocks, stones, bushes and trees. Nothing else. A web has to be the same one on every phone, and tomorrow as well, for its threads go by number. So whatever
 * somebody can carry off is left out, and drops, and whoever stands in a nest. A thread may go through a blade of grass for it, or a foot of a black widow's through a pebble. Nobody sees that.
 *
 * IT HAS A STORE OF ITS OWN. They look for their places far from her, and in the ground's own store that would turn out what she has under her feet.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { cellAt } from '../../engine/world/objects/cells';
import type { ObjectFamily } from '../../engine/world/objects/families';
import { PlantSolids, type PlantSolidsOptions } from '../ground/plantSolids';
import { SolidIndex } from '../ground/SolidIndex';
import { CombinedSurface } from '../ground/surface';
import { canLive, type Land } from '../wildlife/homes';
import type { Outside, Stand } from './places';

const FAMILIES: readonly ObjectFamily[] = ['tree', 'rock', 'shrub', 'stone'], STANDS: readonly ObjectFamily[] = ['rock', 'tree'];
/** A rock smaller than this, cm, is too low to hang anything on. */
const LOW = 16;
/** How far from its middle the surface of one is at the most: a share of how big a rock is, and of how high a tree is, with its roots, cm. */
const ROCK = 0.6, TRUNK = 0.06, ROOTS = 8;
/** What lies about and what stands in nests isn't there. */
const NOTHING = { gather: (): void => {}, gatherNatural: (): void => {}, isLaidOut: (): boolean => true };

/** Where the ground is steeper than this, degrees, nobody hangs one. */
const STEEPEST = 45;

export interface SpinGroundOptions extends Pick<PlantSolidsOptions, 'seed' | 'cleared' | 'shapes'> {
  readonly land: Pick<Land, 'habitatAt' | 'groundAt'>;
  /** How high the bare ground is, with its bumps and the mounds of nests. The land itself only knows the survey. */
  readonly heightAt: (at: WorldPoint) => number;
}

export class SpinGround implements Outside {
  readonly surface: CombinedSurface;
  private readonly plants: PlantSolids;
  private readonly solids: SolidIndex;

  constructor(private readonly options: SpinGroundOptions) {
    const { heightAt, land: { habitatAt, groundAt }, ...rest } = options;
    const spot = { wx: 0, wz: 0 } as { -readonly [K in keyof WorldPoint]: WorldPoint[K] };
    this.plants = new PlantSolids({
      ...rest, habitatAt, baseHeight: groundAt, families: FAMILIES, groundAt: (wx, wz) => {
        spot.wx = wx;
        spot.wz = wz;
        return heightAt(spot);
      },
    });
    this.solids = new SolidIndex(NOTHING, this.plants);
    this.surface = new CombinedSurface({ heightAt }, this.solids, () => null);
  }

  readonly stands = (at: WorldPoint): readonly Stand[] => this.plants.rooted(cellAt(at), STANDS).filter(({ family, size }) => family === 'tree' || size >= LOW).map(({ family, wx, wz, size }) => ({ x: wx, z: wz, round: family === 'tree' ? TRUNK * size + ROOTS : ROCK * size }));

  readonly suits = (at: WorldPoint): boolean => canLive({ steepest: STEEPEST }, at, this.options.land);

  readonly isReady = (at: WorldPoint, height: number, within: number): boolean => this.solids.isLaidOut(at, height, within, true);

  /** Let go of what isn't asked for any more, now and then. */
  forgets(at: WorldPoint, also: WorldPoint | null = null): void {
    this.plants.forget(at.wx, at.wz, also);
  }

  /** The ground itself is another one: a finer piece of the survey has come. */
  clear(): void {
    this.plants.clear();
    this.solids.clear();
  }
}
