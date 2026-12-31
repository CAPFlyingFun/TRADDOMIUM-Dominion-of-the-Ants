/**
 * WHAT GOES ON IN A SPIDER'S WEB, for everybody in the room who is near it (docs/ARCHITECTURE.md, "Webs in a room").
 *
 * A web follows from the seed, so all phones have the same one, thread by thread. What is torn of it the host has written down (`webs/state.ts`). Here is what changes too fast for that: who hangs in it and by which threads, how far those are
 * through, what shakes it, and the silk its spider throws. Each phone says that of those it walks, the host passes it on and keeps what is so now, for whoever comes near later (`webs/SharedWebs.ts`, `net/WebLine.ts`).
 *
 * Places go over the wire as whole hundredths of a cm from a whole cm in the web's middle: a web is small and the island isn't.
 *
 * Pure. The server runs this file.
 */
import { insectParts } from '../life/names';
import { v3, type Vec3 } from '../vec';
import type { Shake, HeldThere } from '../webs/snare';

export interface WebWord {
  readonly web: string;
  /** The middle of it, whole cm: x = wx, y = height, z = wz. */
  readonly mid: Vec3;
  /** Those who are held like this from now on, and those who are free. */
  readonly held: readonly HeldThere[];
  readonly free: readonly string[];
  /** All its spider has put by, whenever that has changed. */
  readonly keeps?: readonly HeldThere[];
  /** So far threads were bitten and strained, and the silk round somebody, by her name. */
  readonly wear: readonly (readonly [number, number])[];
  readonly silk: readonly (readonly [string, number])[];
  readonly shakes: readonly Omit<Shake, 'web'>[];
  /** So much silk its spider has thrown round somebody, in threads. */
  readonly winds: readonly (readonly [string, number])[];
  /** That is all there is to say of it, and nothing said before counts. `wear` is how far they are through altogether. */
  readonly whole: boolean;
}

export const NO_WORD: Omit<WebWord, 'web' | 'mid'> = Object.freeze({ held: [], free: [], wear: [], silk: [], shakes: [], winds: [], whole: false });

/** So many of each go in one message at the most: a phone may send no more than 4096 letters. */
export const WORD_MOST = Object.freeze({ held: 4, spots: 24, wear: 24, few: 8, shakes: 10, keeps: 6 });
/** No more silk than this in one throw, threads, and no more of a thread or a winding in one word. */
const SILK = 12, AT_ONCE = 3;
const STEPS = 100;

const round = (v: number, k = 1000): number => Math.round(v * k) / k;
type Triple = readonly [number, number, number];
const packAt = ({ x, y, z }: Vec3, m: Vec3): Triple => [Math.round((x - m.x) * STEPS), Math.round((y - m.y) * STEPS), Math.round((z - m.z) * STEPS)];

const packHeld = ({ who, body: { pulls, weighs, wings, round: far }, spots, wound, silk, at, hangs, lift }: HeldThere, m: Vec3): unknown => ({
  who, b: [round(pulls), round(weighs), wings ? 1 : 0, round(far)], s: spots.slice(0, WORD_MOST.spots).map(([thread, spot]) => [thread, ...packAt(spot, m)]), w: round(wound), k: round(silk), at: packAt(at, m), ...(hangs ? { h: 1 } : {}), ...(lift === null ? {} : { l: lift }),
});

/** As it goes over the wire: what there is nothing of is left out. */
export function packWord({ web, mid, held, free, keeps, wear, silk, shakes, winds, whole }: WebWord): Record<string, unknown> {
  const m = v3(Math.round(mid.x), Math.round(mid.y), Math.round(mid.z));
  return {
    web, m: [m.x, m.y, m.z], ...(held.length > 0 ? { held: held.map((h) => packHeld(h, m)) } : {}), ...(free.length > 0 ? { free } : {}), ...(keeps === undefined ? {} : { keeps: keeps.slice(0, WORD_MOST.keeps).map((h) => packHeld(h, m)) }),
    ...(wear.length > 0 ? { wear: wear.map(([n, by]) => [n, round(by, 10_000)]) } : {}), ...(silk.length > 0 ? { silk: silk.map(([who, by]) => [who, round(by, 10_000)]) } : {}),
    ...(shakes.length > 0 ? { shakes: shakes.map(({ at, hard, who }) => [...packAt(at, m), round(hard), ...(who === null ? [] : [who])]) } : {}), ...(winds.length > 0 ? { winds } : {}), ...(whole ? { whole: 1 } : {}),
  };
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const within = (v: unknown, least: number, most: number): v is number => isNumber(v) && v >= least && v <= most;
const isThread = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) < 65_536;
/** No name of anybody is longer. What hangs there wrapped up goes by a name of the web's own (`x:0.ant`). */
const isName = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length < 80;
const listOf = (v: unknown, most: number): readonly unknown[] => (Array.isArray(v) ? v.slice(0, most) : []);
/** No web is wider than this from its middle, cm. */
const WIDE = 400;
const readAt = (raw: unknown, m: Vec3): Vec3 | null => (Array.isArray(raw) && raw.length >= 3 && raw.slice(0, 3).every((v) => within(v, -WIDE * STEPS, WIDE * STEPS)) ? v3(m.x + raw[0] / STEPS, m.y + raw[1] / STEPS, m.z + raw[2] / STEPS) : null);

function readHeld(raw: unknown, m: Vec3): HeldThere | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { who, b, s, w, k, at: there, h, l } = raw as Record<string, unknown>, at = readAt(there, m);
  if (!isName(who) || at === null || !Array.isArray(b) || !within(b[0], 0, 1000) || !within(b[1], 0, 1e6) || !within(b[3], 0, 100) || !within(w, 0, 200) || !within(k, 0, 1)) return null;
  const spots = listOf(s, WORD_MOST.spots).flatMap((one) => {
    const spot = Array.isArray(one) && isThread(one[0]) ? readAt(one.slice(1), m) : null;
    return spot === null ? [] : [[(one as number[])[0], spot] as const];
  });
  return { who, body: { pulls: b[0], weighs: b[1], wings: b[2] === 1, round: b[3] }, spots, wound: w, silk: k, at, hangs: h === 1, lift: isThread(l) ? l : null };
}

/** What a phone or the host says of a web, or null: it makes no sense. Whatever of it doesn't is left out. `most`: how many times as much of each there may be as in one message of a phone. */
export function readWord(raw: unknown, most = 1): WebWord | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { web, m, held, free, keeps, wear, silk, shakes, winds, whole } = raw as Record<string, unknown>;
  if (typeof web !== 'string' || insectParts(web) === null || !Array.isArray(m) || m.length < 3 || !m.slice(0, 3).every((v) => within(v, -1e8, 1e8))) return null;
  const mid = v3(m[0], m[1], m[2]), pairs = (v: unknown, least: number, top: number): (readonly [string, number])[] => listOf(v, WORD_MOST.few * most).flatMap((one) => (Array.isArray(one) && isName(one[0]) && within(one[1], least, top) ? [[one[0], one[1]] as const] : []));
  const all = (v: unknown, n: number): HeldThere[] => listOf(v, n).flatMap((one) => readHeld(one, mid) ?? []);
  return {
    web, mid, held: all(held, WORD_MOST.held * most), free: listOf(free, WORD_MOST.few * most).filter(isName), ...(Array.isArray(keeps) ? { keeps: all(keeps, WORD_MOST.keeps) } : {}),
    wear: listOf(wear, WORD_MOST.wear * most).flatMap((one) => (Array.isArray(one) && isThread(one[0]) && within(one[1], 0, AT_ONCE) ? [[one[0], one[1]] as const] : [])), silk: pairs(silk, 0, AT_ONCE), winds: pairs(winds, 0, SILK),
    shakes: listOf(shakes, WORD_MOST.shakes * most).flatMap((one) => {
      const at = readAt(one, mid);
      return at === null || !within((one as unknown[])[3], 0, 1) ? [] : [{ at, hard: (one as number[])[3], who: isName((one as unknown[])[4]) ? ((one as unknown[])[4] as string) : null }];
    }),
    whole: whole === 1,
  };
}

/** Is there anything in it? */
export const saysNothing = ({ held, free, keeps, wear, silk, shakes, winds, whole }: WebWord): boolean => !whole && keeps === undefined && held.length + free.length + wear.length + silk.length + shakes.length + winds.length === 0;
