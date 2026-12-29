/**
 * WHAT QUESTS AND COUNTERS LISTEN TO, inside the host. Everybody hears THAT something happened (`life/happenings.ts`), but
 * where it was is only said in here: a phone that was told of it would know where a hidden ant is.
 *
 * Pure. The server runs this file.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { Life } from '../life/life';
import type { Happened } from '../life/happenings';
import type { Profile } from './profile';

/** Somebody who has quests. */
export interface Quester {
  readonly id: string;
  readonly life: Life;
  readonly profile: Profile;
}

/** Something she did, and where. */
export interface Deed {
  readonly happened: Happened;
  /** Eating and drinking: how much of it went into her own stomach, points. The rest she only carries. */
  readonly own?: number;
  readonly at: WorldPoint;
  /** The region's id (`world/regions.ts`), and the territory's name (`world/grid.ts`), or '' in the tutorial anthill, which is in none. */
  readonly region: string;
  readonly territory: string;
  /** The world's age, ms. */
  readonly worldMs: number;
}

/** A little of her time that has gone by, alive and in the world. */
export interface Passed {
  readonly seconds: number;
  readonly worldMs: number;
  readonly at: WorldPoint;
  /** cm above the sea, where her feet are. */
  readonly height: number;
  /** '' in the tutorial anthill. */
  readonly region: string;
  readonly mode: 'surface' | 'air' | 'water';
  /** She lies down, awake or asleep; and she is asleep. */
  readonly lying: boolean;
  readonly asleep: boolean;
  /** She has something in her jaws. */
  readonly holds: boolean;
  /** She has done something lately. One who has put the phone down is alive, but isn't playing. */
  readonly active: boolean;
  /** cm she got on in it by herself, on her feet or on her wings. */
  readonly walked: number;
  readonly flown: number;
}

export interface QuestOut {
  /** She has learned so much, and grown by so much (0..1 of a whole growing up). */
  reward(her: Quester, xp: number, growth: number): void;
  /** Everybody is to hear of this. */
  happened(her: Quester, h: Happened): void;
  /** She is asked to have some of what she has saved: she is to be a little hungry by then. */
  hungry(her: Quester): void;
  /** Her own phone is to hear how it is with her quests, at once. */
  changed(her: Quester): void;
  /** The same, of something that would come about again by itself if it were forgotten: nothing has to be kept for it. Left out: as `changed`. */
  told?(her: Quester): void;
  /** Is there anything to hunt in this world? And what do its settings say of how the first home is laid out? Left out: no, and as at first. */
  wild?(): boolean;
  design?(): number;
  /** Something has only added up a little: her phone hears of it now and then. Not for time alone, or one who sits still would be told for ever. */
  counted(her: Quester): void;
}
