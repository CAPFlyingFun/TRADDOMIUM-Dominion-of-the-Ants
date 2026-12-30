/**
 * "WHAT CAN SHE CLIMB FROM HERE?", answered in a blink.
 *
 * Space near the ants is cut into small cubes. The first question in a cube
 * collects everything whose box comes within reach of it; every later one gets
 * the same list back. So a question costs almost nothing, never misses a solid,
 * and may bring a few too many.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { PlantSolids } from './plantSolids';
import type { Solid, SolidSource } from './surface';
import type { ThingStore } from './thingStore';

/** A cube's side, and the reach its list is good for, cm. */
const CUBE = 2;
const REACH = 3;
/** Cubes remembered. A power of two. */
const SLOTS = 512;

interface Slot {
  ix: number;
  iy: number;
  iz: number;
  age: number;
  readonly list: Solid[];
}

export class SolidIndex implements SolidSource {
  private readonly slots: Slot[] = Array.from({ length: SLOTS }, () => ({ ix: NaN, iy: 0, iz: 0, age: -1, list: [] }));
  private age = 0;
  private readonly wide: Solid[] = [];
  private readonly about: Solid[] = [];
  /** Lists collected since the start. */
  built = 0;

  /** Whoever stands or lies in a nest, or nobody. Call `clear` after a change. */
  residents: { touching(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, out: Solid[]): void } | null = null;

  /** Drops of dew and honeydew, or none (`forage/Forage.ts`). An ant is so small that a drop bears her: she bumps into it and can climb it. Call `clear` after a change. */
  drops: SolidIndex['residents'] = null;

  /** The sheets of funnel webs, which bear whoever walks on them (`webs/sheet.ts`), or none. Call `clear` after a change. */
  sheets: SolidIndex['residents'] = null;

  /** What is somewhere else in every frame: the insects near her (`insects/Insects.ts`), or none. It is asked for afresh each time and never kept in a list. */
  moving: SolidIndex['residents'] = null;

  constructor(private readonly things: Pick<ThingStore, 'gather' | 'gatherNatural' | 'isLaidOut'>, private readonly plants: PlantSolids | null) {}

  /** The list belongs to the index and is reused: read it now, don't keep it. */
  solidsNear(at: WorldPoint, height: number, reach: number): readonly Solid[] {
    const still = this.stillNear(at, height, reach), { moving, about } = this;
    if (moving === null) return still;
    about.length = 0;
    moving.touching(at.wx - reach, height - reach, at.wz - reach, at.wx + reach, height + reach, at.wz + reach, about);
    if (about.length === 0) return still;
    for (let i = 0; i < still.length; i += 1) about.push(still[i]);
    return about;
  }

  /** The same without what moves about. */
  stillNear(at: WorldPoint, height: number, reach: number): readonly Solid[] {
    if (reach <= REACH) return this.cube(Math.floor(at.wx / CUBE), Math.floor(height / CUBE), Math.floor(at.wz / CUBE)).list;
    this.wide.length = 0;
    this.gather(at.wx - reach, height - reach, at.wz - reach, at.wx + reach, height + reach, at.wz + reach, this.wide);
    return this.wide;
  }

  /** Have the cube at a point ready. True if it had to be made. */
  ready(wx: number, height: number, wz: number): boolean {
    const was = this.built;
    this.cube(Math.floor(wx / CUBE), Math.floor(height / CUBE), Math.floor(wz / CUBE));
    return this.built !== was;
  }

  /** Is everything that lies and stands so near to a point there already? With `makes` a piece of what is missing is made now (`IsLaidOut`). */
  isLaidOut({ wx, wz }: WorldPoint, height: number, within: number, makes = false): boolean {
    const r = within + CUBE + REACH;
    return this.things.isLaidOut(wx - r, wz - r, wx + r, wz + r, makes) && (this.plants?.isLaidOut(wx - r, height - r, wz - r, wx + r, height + r, wz + r, makes) ?? true);
  }

  private cube(ix: number, iy: number, iz: number): Slot {
    const slot = this.slots[(Math.imul(ix, 73) + Math.imul(iy, 179) + Math.imul(iz, 283)) & (SLOTS - 1)];
    if (slot.ix === ix && slot.iy === iy && slot.iz === iz && slot.age === this.age) return slot;
    slot.ix = ix;
    slot.iy = iy;
    slot.iz = iz;
    slot.age = this.age;
    slot.list.length = 0;
    this.gather(ix * CUBE - REACH, iy * CUBE - REACH, iz * CUBE - REACH, (ix + 1) * CUBE + REACH, (iy + 1) * CUBE + REACH, (iz + 1) * CUBE + REACH, slot.list);
    this.built += 1;
    return slot;
  }

  private gather(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, out: Solid[]): void {
    this.things.gather(x0, y0, z0, x1, y1, z1, out);
    this.plants?.gather(x0, y0, z0, x1, y1, z1, out);
    this.residents?.touching(x0, y0, z0, x1, y1, z1, out);
    this.drops?.touching(x0, y0, z0, x1, y1, z1, out);
    this.sheets?.touching(x0, y0, z0, x1, y1, z1, out);
  }

  /** What stands in a box, but for what somebody laid down there. */
  standing(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, out: Solid[]): void {
    this.things.gatherNatural(x0, y0, z0, x1, y1, z1, out);
    this.plants?.gather(x0, y0, z0, x1, y1, z1, out);
    this.residents?.touching(x0, y0, z0, x1, y1, z1, out);
  }

  /** The ground changed: ask again for everything. */
  clear(): void {
    this.age += 1;
  }
}
