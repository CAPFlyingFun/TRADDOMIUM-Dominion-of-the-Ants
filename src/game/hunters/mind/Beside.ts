/**
 * HOW ONE WHO LIVES IN A WEB KEEPS HER BODY OUT OF WHAT IT HANGS ON (Joshua, 2026-12-31: “the spider being halfway in the tree”).
 *
 * Her tent sits right against a trunk or a stone, for that is where it is sheltered, and the threads she holds on to there end in it. Where she holds on is worked out by her threads alone (`Climb.ts`): nothing in that knows how thick she
 * is. So her body is looked at here, as two balls, her front and her end, and is moved off whatever one of them would be in. Her feet stay on her threads, wherever that is.
 *
 * IT IS HER PLACE FOR EVERYBODY, what is seen of her and what is bitten, and only whom she can reach goes by where she holds on (`WebMind.gapTo`): or she would hang before somebody by the trunk and never get at her.
 *
 * ONLY WHAT STANDS OR HANGS THERE counts, no floor: down to the ground she lets herself on purpose. And it costs little: one who stays where she is asks now and then, and one who climbs a few times a second.
 *
 * Pure. The server runs this file.
 */
import { world, type WorldPoint } from '../../../engine/world/coords';
import { newHit, type SurfaceWorld } from '../../ground/surface';
import { set, v3, type Vec3 } from '../../vec';
import type { HunterKey } from '../contract';

/** A ball of her: how far out of what she holds on to its middle is, and how far ahead, and how big it is, cm at her mean size. */
type Ball = readonly [up: number, ahead: number, round: number];
/** As they are held while she hangs under her threads, or sits on her wheel (`eggs` in the `pose.ts` of each, `tests/game/webBeside.test.ts` holds them against that). */
export const BALLS: Readonly<Partial<Record<HunterKey, readonly Ball[]>>> = {
  'black-widow': [[0.74, -0.27, 0.4], [0.56, 0.33, 0.2]],
  'orb-weaver': [[0.34, -0.24, 0.5], [0.24, 0.44, 0.33]],
  'cellar-spider': [[1.07, -0.09, 0.22], [1.05, 0.21, 0.12]],
};
/** cm at her mean size: so much room there is between her and it. */
const ROOM = 0.16;
/** What looks up more than this is a floor. */
const FLOOR = 0.62;
/** cm at her mean size: no farther than this she is moved. What would take more she isn't beside, but in the middle of. */
const MOST = 1.7;
/** So often one place is felt again, for having been moved off one side of it she may be nearer to another. */
const TURNS = 3;
/** s: so soon she is where she is to be. And so often it is looked up while she gets about, and while she stays where she is. cm: no farther than this she has stayed. */
const EASES = 0.12, LOOKS = 0.08, STAYS = 1.5, SAME = 0.04;
/** cm at her mean size: one that falls is as wide as this. */
const FALLING = 0.4;

export class Beside {
  /** So far she is held off just now, cm. The same object every time. */
  readonly off = v3();
  private readonly to = v3();
  private readonly was = v3(NaN, NaN, NaN);
  private readonly faced = v3();
  private readonly hit = newHit();
  private readonly balls: readonly Ball[];
  private wait = 0;

  constructor(species: HunterKey, private readonly size: number) {
    this.balls = BALLS[species] ?? [];
  }

  /** How far off she has to be held there. `at`: where she holds on, x = wx, y = height, z = wz. `all`: what stands there is known by now (`Tread`). */
  keeps(ground: SurfaceWorld, at: Vec3, up: Vec3, forward: Vec3, all: boolean, dt: number): Vec3 {
    const { off, to, was, faced } = this;
    if (!all || this.balls.length === 0) return off;
    this.wait -= dt;
    const isFirst = Number.isNaN(was.x), moved = isFirst || Math.hypot(at.x - was.x, at.y - was.y, at.z - was.z) > SAME || forward.x * faced.x + forward.y * faced.y + forward.z * faced.z < 0.98;
    if (isFirst || this.wait <= (moved ? STAYS - LOOKS : 0)) {
      this.wait = STAYS;
      set(was, at.x, at.y, at.z);
      set(faced, forward.x, forward.y, forward.z);
      this.looks(ground, at, up, forward);
    }
    const k = isFirst ? 1 : 1 - Math.exp(-dt / EASES);
    return set(off, off.x + (to.x - off.x) * k, off.y + (to.y - off.y) * k, off.z + (to.z - off.z) * k);
  }

  private looks(ground: SurfaceWorld, at: Vec3, up: Vec3, forward: Vec3): void {
    const { to, size, balls } = this;
    set(to, 0, 0, 0);
    for (let turn = 0; turn < TURNS; turn += 1) {
      let isClear = true;
      for (const [high, ahead, round] of balls) {
        const u = high * size, f = ahead * size, x = at.x + to.x + up.x * u + forward.x * f, y = at.y + to.y + up.y * u + forward.y * f, z = at.z + to.z + up.z * u + forward.z * f, by = this.inBy(ground, x, y, z, (round + ROOM) * size);
        if (by <= 0) continue;
        const { normal: n } = this.hit;
        isClear = false;
        set(to, to.x + n.x * by, to.y + n.y * by, to.z + n.z * by);
      }
      if (isClear) break;
    }
    const far = Math.hypot(to.x, to.y, to.z), most = MOST * size;
    if (far > most) set(to, (to.x / far) * most, (to.y / far) * most, (to.z / far) * most);
  }

  /** By how much a ball of that size there is in something that is no floor, cm. */
  private inBy(ground: SurfaceWorld, x: number, y: number, z: number, round: number): number {
    const { distance, normal, kind } = ground.nearest(world(x, z), y, this.hit);
    return normal.y > FLOOR || kind === 'drop' ? 0 : round - distance;
  }

  /** She has let go: from now on she is where she is, and nothing is added to it. */
  leaves(): void {
    set(this.off, 0, 0, 0);
    set(this.to, 0, 0, 0);
    this.was.x = NaN;
  }

  /** One that falls, and would be at that height now: where that is, past whatever stands there. */
  falls(ground: SurfaceWorld, at: WorldPoint, height: number, all: boolean): WorldPoint {
    if (!all) return at;
    let { wx, wz } = at;
    const round = FALLING * this.size;
    for (let turn = 0; turn < TURNS; turn += 1) {
      const by = this.inBy(ground, wx, height + round, wz, round), { x, z } = this.hit.normal, flat = Math.hypot(x, z);
      if (by <= 0 || flat < 0.2) break;
      const far = Math.min(by / flat, round);
      wx += (x / flat) * far;
      wz += (z / flat) * far;
    }
    return world(wx, wz);
  }
}
