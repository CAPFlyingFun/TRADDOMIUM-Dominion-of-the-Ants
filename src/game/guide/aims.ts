/**
 * WHERE TO LOOK FOR WHAT A QUEST ASKS FOR: one aim for each quest that stands on the screen. `Guide.ts` finds them, the
 * compass and the marks in the world (`MarkView.ts`) show them, in one colour for each sort, so that the drop beside a quest,
 * the dot on the compass and the light over the ground are seen to belong together.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { lengthWords } from '../quest/words';
import type { Painted } from '../controls/painted';
import type { Seeks } from '../quest/view';

/** `prey`: an animal a quest is about. And what she is after in a fight (`fight/`), or the way out of its tunnel: then that is what `Aim.quest` says, too. */
export type Sort = Seeks['sort'];

/** `take`: a thing to be had where it lies. `go`: a place to go to. `mouth`: a way in or out of a nest. `top`: to climb. */
export type MarkShape = 'take' | 'go' | 'mouth' | 'top';

export interface Aim {
  /** The quest it is for. */
  readonly quest: string;
  readonly sort: Sort;
  /** What is there, for the screen: `Dew`, `Way out`. */
  readonly what: string;
  readonly at: WorldPoint;
  /** cm above the sea. */
  readonly height: number;
  /** How far round its middle it goes, cm. */
  readonly round: number;
  readonly shape: MarkShape;
  /** What stands high over the ground is climbed to: where its stem or trunk comes out of it. Else null. */
  readonly foot: Standing | null;
  /** The very thing or animal that is there, by its name in the world, if it can be somewhere else in a moment. */
  readonly of?: string;
  /** It is no quest's: a place she marked herself and is on the way to, with what is there. On the compass alone, as the pin it is on her maps. */
  readonly pin?: { readonly picture: Painted | null };
}

/** Water and food as their bars are. */
export const TINTS: Readonly<Record<Sort, string>> = Object.freeze({ water: '#63bdff', food: '#a3dc52', seed: '#ffc247', climb: '#cf9bff', explore: '#ffb27a', home: '#ff9ecb', place: '#7be3cd', prey: '#ff8f6e' });

export interface Standing {
  readonly at: WorldPoint;
  readonly height: number;
}

export const farTo = ({ at, height }: Standing, to: Standing): number => Math.hypot(to.at.wx - at.wx, to.height - height, to.at.wz - at.wz);

/** Within so much of the foot, cm, or so much over it, she is at it, and what counts from there on is the top. */
const AT_FOOT = 2.2, UP = 1.5;

/** Where she is to go next: to the foot of what she has to climb, and from there to the top of it. */
export function nextOf(her: Standing, aim: Aim): Standing {
  const { foot } = aim;
  if (foot === null) return aim;
  const flat = Math.hypot(foot.at.wx - her.at.wx, foot.at.wz - her.at.wz), reach = Math.hypot(aim.at.wx - foot.at.wx, aim.at.wz - foot.at.wz) + AT_FOOT;
  return flat <= AT_FOOT || (her.height - foot.height > UP && flat <= reach) ? aim : foot;
}

/** One for each place: two quests that lead through the same mouth are one way, in the colour of the first. The same list if there is nothing to leave out. */
export function placesOf(aims: readonly Aim[]): readonly Aim[] {
  const out = aims.filter((a, i) => aims.findIndex((b) => Math.hypot(a.at.wx - b.at.wx, a.at.wz - b.at.wz) < 0.5 && Math.abs(a.height - b.height) < 1) === i);
  return out.length === aims.length ? aims : out;
}

/** Nearer than this, cm, she is there. */
const HERE = 1;
/** From this much higher or lower on, cm, up and down say more than how far it is. */
const STEEP = 2;

/** `85 cm`, `1.2 m`, `14 cm up`, `here`. */
export function rangeWords(from: Standing, to: Standing): string {
  const flat = Math.hypot(to.at.wx - from.at.wx, to.at.wz - from.at.wz), over = to.height - from.height;
  if (Math.hypot(flat, over) < HERE) return 'here';
  if (Math.abs(over) > STEEP && Math.abs(over) > flat) return `${lengthWords(Math.abs(over))} ${over > 0 ? 'up' : 'down'}`;
  return lengthWords(Math.hypot(flat, over));
}
