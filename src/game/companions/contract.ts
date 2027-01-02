/**
 * THE ANIMALS THAT ARE HERS, ON HER OWN PHONE (step 8 of the approved direction; `tame/` says how one becomes hers): what whoever walks them goes by. Who they are, how it is with them and what they have been told is the host's to say
 * (`life/recruited.ts`, `net/link.ts` as `hers`). Where each is and what it is at is said here, now and then (`OwnReport`).
 *
 * THEY GET ABOUT BY WHAT IS THERE ALREADY. A spider and a beetle have a mind of `hunters/`, as in the wild, and are told what for (`Serves`). A fly and an aphid are seated, fed and drawn by `insects/`, and so is a worm, but for the way it goes. What is new is only what they do with
 * themselves beside her.
 *
 * Pure, but for the parts of the world it is handed.
 */
import type { Vec3 } from '../vec';
import type { WorldPoint } from '../../engine/world/coords';
import type { AntBody } from '../ants/body';
import type { Body } from '../colony/Walker';
import data from '../data/companions.json';
import type { Hunt } from '../fight/contract';
import type { IsLaidOut, SurfaceWorld } from '../ground/surface';
import type { Country } from '../guard/follow';
import type { Beasts } from '../hunters/Beasts';
import type { Jointed } from '../hunters/bodies';
import type { Insects } from '../insects/Insects';
import type { WorldLink } from '../net/link';
import { plain } from '../told';

type Span = readonly [number, number];
export interface CompanionNumbers {
  readonly awake: number;
  readonly beside: { readonly turns: readonly number[]; readonly gap: number; readonly apart: number; readonly keeps: number; readonly near: number; readonly ahead: number; readonly clear: number; readonly looks: Span };
  readonly paces: Readonly<Record<string, Span | number>> & { readonly catches: number; readonly unseen: number };
  readonly behind: { readonly far: number; readonly stuck: number; readonly from: number; readonly set: Span };
  readonly fights: { readonly leash: number; readonly quits: number; readonly again: number };
  readonly hunger: { readonly starves: number; readonly eaten: number; readonly within: number; readonly alone: number; readonly found: number };
  readonly fly: {
    readonly pace: number; readonly hurries: number; readonly quickens: number; readonly draws: number; readonly turns: number; readonly side: Span; readonly drifts: number; readonly off: number; readonly over: number; readonly higher: number; readonly sways: number; readonly rests: number;
    readonly lands: Span; readonly sight: Span; readonly sinks: number; readonly leaves: number; readonly hops: Span; readonly shy: number; readonly up: number; readonly warns: number;
  };
  readonly aphid: { readonly reach: number; readonly leastReach: number; readonly drinks: number };
  readonly worm: { readonly room: number; readonly moves: number; readonly dives: number; readonly deep: number; readonly slopes: number; readonly out: number; readonly under: number; readonly rests: number; readonly turns: number; readonly eats: number };
  readonly home: { readonly off: number };
  readonly goes: { readonly far: number; readonly lasts: number };
}
/** All of it is told in `data/companions.json`, a line to each number. */
export const COMPANIONS = plain(data) as CompanionNumbers;

export interface CompanionsOptions {
  /** `beasts`: where those are that other phones walk. Left out: there are none. */
  readonly link: Pick<WorldLink, 'me' | 'hers' | 'wild' | 'worldMs' | 'settings'> & { readonly beasts?: Pick<WorldLink['beasts'], 'of' | 'placeOf' | 'claims'> } & Partial<Pick<WorldLink, 'drowsy'>>;
  /** Where a spider and a beetle have their minds, and where those are who hunt. */
  readonly beasts: Pick<Beasts, 'minds' | 'leave' | 'stirs'> & { readonly quarry: { isWatched(name: string): boolean; jointsOf(name: string): Jointed | null } };
  /** Where a fly and an aphid are seated and fed. */
  readonly insects: Pick<Insects, 'about' | 'find' | 'worms' | 'table' | 'sitsOn' | 'lead' | 'roomAt'> & Partial<Pick<Insects, 'jointsOf'>>;
  /** Who is on a wing of this fly, or has to get off it first, in words (`control/`), or '': nobody, and it can take off. Left out: nobody ever is. */
  readonly onWing?: (name: string) => string;
  /** The ground they stand on, and where it is good to stand. */
  readonly country: Country;
  /** The ground with everything that lies and grows on it, for who flies between that. */
  readonly still: SurfaceWorld;
  /** What there is to bite, and that they are to go for this one, though nobody has bitten it yet (`fight/Fight.ts`). */
  readonly hunt: () => Hunt | null;
  readonly sets: (name: string) => void;
  /** Is all that lies and grows there ready to be asked about, within so many cm? With `makes` a piece of it is made at every call. Left out: it always is. */
  readonly isLaidOut?: IsLaidOut;
  /** Is there a stem that bleeds sap within so many cm? Left out: nowhere. */
  readonly bleeds?: (at: WorldPoint, within: number) => boolean;
  /** May anything of a ball there, its radius in cm, be in the picture? Left out: all of it is. */
  readonly sees?: (at: WorldPoint, height: number, radius: number) => boolean;
}

/** Somebody who goes with her, and how long that one is, cm: nobody of hers stands in another. */
export interface Fellow {
  readonly at: WorldPoint;
  readonly length: number;
}

/** One frame. */
export interface CompanionsFrame {
  readonly her: AntBody;
  /** cm */
  readonly length: number;
  /** She is alive, and here. */
  readonly isHere: boolean;
  /** Where her mouth is, for what she has in it: x = wx, y = height, z = wz. Null: nobody knows just now. Asked only when it matters, and so are the others below. */
  readonly mouth: () => { readonly x: number; readonly y: number; readonly z: number } | null;
  /** Where the picture is taken from, or null: out of her own eyes. */
  readonly eye: Body | null;
  /** Her guardians, and those of her nest who are near. */
  readonly fellows: () => readonly Fellow[];
  /** The animal she stands on, by name, or null. */
  readonly standsOn: string | null;
  /** Which way she is pushed on her feet, one long, or null: nowhere. Not how she gets on: against a leg she doesn't. Left out: nowhere. */
  readonly pushes?: Vec3 | null;
  readonly dt: number;
}
