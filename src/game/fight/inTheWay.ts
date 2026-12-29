/**
 * NOBODY GOES THROUGH ONE WHO STANDS IN HIS WAY (Joshua and ChatGPT, 2026-12-28: guardians are to be in the way for real, and a bite is never simply moved over to them).
 *
 * Ants walk through one another, all but one sort: whoever WARDS SOMEBODY OFF (`Activity` 'wards') is solid for that somebody, for as long as she does, and so is the one she does it for. The phone that walks
 * him says so here, after each step he takes: he is set down beside her again, as near as two bodies come to each other, and what was left of his step takes him along her side. So he has to go round her, and
 * she can walk him off. She is no surface: if he could climb over her, a line of three would be a bridge.
 *
 * NOBODY IS KEPT IN. She bars the way to somebody, and not the way from there: she never sets him down on the side where that somebody is. Otherwise three of them would be a cage, and one who has got through
 * couldn't be walked out again past the others.
 *
 * ON FOOT ONLY. Whoever hops or flies over her has got past her, and so has whoever crawls along under the leaf she stands on.
 *
 * An animal that is after somebody goes by the same (`threat.ts`): whoever moves it asks this after its step.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { AntBody, AntPose } from '../ants/body';
import { bodyLength, type Living } from '../ants/kinds';
import { notesOf, sign } from '../ants/notes';
import numbers from '../data/guards.json';
import { newHit, type SurfaceWorld } from '../ground/surface';
import type { WorldSettings } from '../settings';
import { copy, dot, normalize, set, tangent, v3, type Vec3 } from '../vec';

const { room: ROOM, over: OVER } = numbers.wards;

/** One who bars the way. */
export interface Bar {
  readonly at: WorldPoint;
  readonly height: number;
  /** Hers, cm. */
  readonly length: number;
  /** Whom she bars the way to, or null: she is that one herself. */
  readonly to: Pick<AntPose, 'at' | 'height'> | null;
}

/** So much of a step is looked at in one piece, against how near two like him come to each other; so many pieces at the most; and so often he is put out of one of them and into the next. */
const PIECE = 0.4, PIECES = 12, TRIES = 3;
/** cm: less deep than this he isn't in her. Out here, millions of cm from the middle of the world, nobody is put out of anybody to the last digit. */
const HAIR = 1e-4;
/** Cosine: when the way out of her leads no farther off than this from where the one is whom she keeps him from, he is past her. */
const PAST = 0.5;

const p = v3(), step = v3(), back = v3(), t = v3(), u = v3(), was = v3(), hit = newHit(), bars: { -readonly [K in keyof Bar]: Bar[K] }[] = [];

/** Somebody who can be in the way, and to whom she bars it. */
export interface Barring {
  readonly ant: Living & { readonly pose: Pick<AntPose, 'at' | 'height'> };
  readonly to: { readonly pose: Pick<AntPose, 'at' | 'height'> } | null;
}

/** These, as something in the way. It is asked every frame, and it is the same list and the same objects every time. */
export function barsOf(those: readonly Barring[], settings: WorldSettings): readonly Bar[] {
  for (const [i, { ant, to }] of those.entries()) {
    const bar = bars[i] ?? (bars[i] = { at: ant.pose.at, height: 0, length: 0, to: null });
    bar.at = ant.pose.at;
    bar.height = ant.pose.height;
    bar.length = bodyLength(ant, settings);
    bar.to = to === null ? null : to.pose;
  }
  bars.length = those.length;
  return bars;
}

/** As near as this two so long come to each other, from middle to middle, cm: legs and all. */
export const roomFor = (a: number, b: number): number => ROOM * (a + b);

/** How deep in her he is there, cm, and in `t` which way is out, along what he stands on, one long. Not above nothing: he isn't. */
function inHer(at: Vec3, up: Vec3, length: number, bar: Bar): number {
  const { to } = bar;
  set(t, at.x - bar.at.wx, at.y - bar.height, at.z - bar.at.wz);
  // One of them is on something, and the other under it.
  if (Math.abs(dot(t, up)) > OVER * bar.length) return 0;
  const far = Math.hypot(tangent(t, t, up).x, t.y, t.z);
  // Right on top of her: back the way he came.
  if (far < 1e-4) copy(t, back);
  else set(t, t.x / far, t.y / far, t.z / far);
  const deep = roomFor(length, bar.length) - far;
  if (deep < HAIR || to === null) return deep;
  tangent(u, set(u, to.at.wx - at.x, to.height - at.y, to.at.wz - at.z), up);
  return dot(t, u) > PAST * Math.hypot(u.x, u.y, u.z) ? 0 : deep;
}

/** Somebody on his feet was put beside where he would have been, and there the ground is a little higher or lower. */
export function setDown(body: AntBody, length: number, surface: SurfaceWorld): void {
  for (let i = 0; i < 3; i += 1) {
    const { distance: off, normal: n } = surface.nearest(body.at, body.height, hit);
    if (Math.abs(off) < 0.004 || Math.abs(off) > length) break;
    body.at = world(body.at.wx - n.x * off, body.at.wz - n.z * off);
    body.height -= n.y * off;
  }
}

/** He has just taken a step from there to where he is now. `length`: his, cm. True: somebody was in his way, and now he stands beside her. */
export function heldOff(body: AntBody, from: { readonly at: WorldPoint; readonly height: number }, length: number, bars: readonly Bar[], surface: SurfaceWorld): boolean {
  if (body.mode !== 'surface') return false;
  set(step, body.at.wx - from.at.wx, body.height - from.height, body.at.wz - from.at.wz);
  const long = Math.hypot(step.x, step.y, step.z);
  if (!bars.some((b) => Math.hypot(b.at.wx - body.at.wx, b.at.wz - body.at.wz) < roomFor(length, b.length) + long)) return false;
  normalize(tangent(back, set(back, -step.x, -step.y, -step.z), body.up), body.forward);
  // A bit at a time, or on a slow phone one step would take him to her other side.
  const many = Math.min(PIECES, Math.max(1, Math.ceil(long / (PIECE * roomFor(length, length)))));
  let any = false;
  set(p, from.at.wx, from.height, from.at.wz);
  for (let i = 0; i < many; i += 1) {
    copy(was, p);
    set(p, p.x + step.x / many, p.y + step.y / many, p.z + step.z / many);
    for (let k = 0, again = true; again; k += 1) {
      again = false;
      for (const b of bars) {
        const deep = inHer(p, body.up, length, b);
        if (deep < HAIR) continue;
        set(p, p.x + t.x * deep, p.y + t.y * deep, p.z + t.z * deep);
        again = any = true;
      }
      if (k < TRIES || !again) continue;
      // Between two who stand too close for him he doesn't get.
      copy(p, was);
      again = false;
    }
  }
  if (!any) return false;
  const notes = notesOf(body);
  body.at = world(p.x, p.z);
  body.height = p.y;
  setDown(body, length, surface);
  // It was no leap: he goes on from here as if his own feet had brought him.
  sign(body, notes);
  return true;
}
