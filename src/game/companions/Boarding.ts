/**
 * ONE THAT COMES ALONG HOLDS STILL FOR HER TO CLIMB IT, on foot or on wings (`boards` in `data/ride.json`; Joshua, 2027-01-01): while she comes straight up to it over the last few cm, as soon as she is right at it and pushes against it or has her feet on it, and for a moment after she has let
 * go. Not for somebody else's ant, and not while it has something better to do. What she tells it goes before.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { RIDE } from '../control/ride';
import type { Jointed } from '../hunters/bodies';
import { intoFrame, skinGap } from '../hunters/perches';
import { set, v3 } from '../vec';
import type { Round } from './Companion';

const { boards: BOARDS } = RIDE, spot = v3(), out = v3();

/** The one she climbs. `news`: how many things it has been told. `jointsOf`: as it is drawn just now. */
export interface Climbed {
  readonly name: string;
  readonly at: WorldPoint;
  readonly length: number;
  readonly news: number;
  readonly jointsOf: () => Jointed | null;
}

export class Boarding {
  /** s it holds still yet. And she has told it something else meanwhile: then not before she has let go and comes anew. */
  private holds = 0;
  private passes = false;
  /** s since she was at it. */
  private away = 0;
  /** How many things it had been told when that was looked at last. */
  private heard = -1;

  /** It has just come to a stand with her on it: for a moment it stays there whatever is known of her feet. */
  keeps(news: number): void {
    this.holds = BOARDS.lasts;
    this.passes = false;
    this.heard = news;
  }

  /** Once a frame: does it hold still for her, to climb it or to get down? `isBusy`: it fights, or runs from somebody. */
  isOn(me: Climbed, round: Round, isBusy: boolean): boolean {
    const { news } = me, isAt = round.standsOn === me.name || isClimbed(me, round), isNear = isAt || isMet(me, round);
    if (news !== this.heard) {
      this.passes = isNear && this.heard >= 0;
      this.heard = news;
      this.holds = 0;
    }
    this.away = isNear ? 0 : this.away + round.dt;
    if (this.away > BOARDS.anew) this.passes = false;
    if (isBusy) this.holds = 0;
    else if (isAt && !this.passes) this.holds = BOARDS.lasts;
    // It waits for whoever comes up to it, and no longer than she does.
    else this.holds = Math.max(this.holds - round.dt, isNear && !this.passes ? round.dt : 0);
    return this.holds > 0;
  }
}

/** Does she come straight up to it from close by? A wolf spider would be gone before she is there. */
function isMet({ at, length }: Climbed, { her, pushes = null }: Round): boolean {
  const dx = at.wx - her.at.wx, dz = at.wz - her.at.wz, far = Math.hypot(dx, dz);
  return pushes !== null && her.mode === 'surface' && far < BOARDS.comes + length && pushes.x * dx + pushes.z * dz > BOARDS.straight * far;
}

/** Is she right at a part of it, and pushed toward that? */
function isClimbed({ at, length: long, jointsOf }: Climbed, { her, length, pushes = null }: Round): boolean {
  if (pushes === null || her.mode !== 'surface' || Math.hypot(at.wx - her.at.wx, at.wz - her.at.wz) > long * 2 + length) return false;
  const moves = jointsOf();
  if (moves === null) return false;
  const gap = skinGap(moves, intoFrame(moves, set(spot, her.at.wx, her.height, her.at.wz), spot), out) * moves.frame.size;
  if (gap > BOARDS.near * length) return false;
  // Out of the skin, over the ground: what she has to go against.
  const { x, y, z } = moves.frame, nx = x.x * out.x + y.x * out.y + z.x * out.z, nz = x.z * out.x + y.z * out.y + z.z * out.z, flat = Math.hypot(nx, nz);
  return flat < 1e-3 || -(pushes.x * nx + pushes.z * nz) / flat > BOARDS.toward;
}
