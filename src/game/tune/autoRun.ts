/**
 * AUTOMATIC SETTINGS: Joshua's idea (2026-12-25), as games and streaming programs have it. The player says how many
 * frames a second he wants and which settings are his to keep. The game then tries the others on this very phone, one
 * after another, about two seconds each, and shows what it found.
 *
 * TOO SLOW: it goes down one list, what is noticed least first, and stops as soon as it is quick enough. A step that wins
 * next to nothing is undone at once: the sea costs nothing where there is none to see. Then, the most noticed first, it
 * gives back whatever there is room for after all.
 * QUICK ENOUGH: the same list upward, the most noticed first, for as long as it stays so.
 *
 * A phone runs quick for its first 10 to 15 seconds and slower from then on (`dev/steadyRun.ts`). So it draws until that is
 * over before anything is timed, and when a time can't be because of the step, it looks at what it had again.
 *
 * All of it is a generator: it asks for a picture to be timed and is told how long one took. Pure. `AutoBench.ts` runs it.
 */
import { LEVELS, SHADOW_CHOICES, type MyGraphics } from '../graphics';
import { TEXTURE_CHOICES } from '../ground/materials';
import type { MySettings } from '../mine';
import type { Sharpness } from '../scene/sharpness';

/** What it may change. `reach` is both of Advanced Detail's multipliers together. */
export type TuneId = 'sharpness' | keyof MyGraphics | 'reach';
export type Tried = Pick<MySettings, keyof MyGraphics | 'sharpness' | 'textureReach' | 'materialReach'>;

/** The most noticed first. */
export const TUNED: readonly { readonly id: TuneId; readonly label: string }[] = Object.freeze([
  { id: 'sharpness', label: 'Sharpness' }, { id: 'textures', label: 'Textures' }, { id: 'depth', label: 'Depth maps' }, { id: 'shadows', label: 'Shadows' },
  { id: 'foliage', label: 'Foliage' }, { id: 'view', label: 'View distance' }, { id: 'water', label: 'Water distance' }, { id: 'reach', label: 'Detail distances' },
]);
export const isTuneId = (v: unknown): v is TuneId => TUNED.some((t) => t.id === v);

/** Standing still is a little easier for a phone than walking, so it has to be this much quicker than it is wanted. */
export const SPARE = 1.08;
/** Seconds: drawing before anything counts, one timing, and the last look at what was found. */
export const WARM = 20, LOOK = 1.6, LAST_LOOK = 6;
/** A step that wins less than this share, or fewer ms, isn't worth what is lost. */
const WORTH = 0.01, WORTH_MS = 0.4;
/** No setting but sharpness makes the picture this much quicker or slower. The phone has changed its speed. */
const TOO_GOOD = 0.6, TOO_BAD = 1.3;
/** Slower than the quickest by this much is the phone's change to its lasting speed. */
const CHANGED = 1.5;
/** The most often it is taken in by that. */
const TAKEN_IN = 3;

type Step = readonly [TuneId, Sharpness | string | number | boolean];

/** Down: what is noticed least first. A step to something no lower than what there is, is passed over. */
export const DOWN: readonly Step[] = Object.freeze([
  ['water', 'medium'], ['view', 'medium'], ['reach', 150], ['foliage', 'medium'], ['shadows', 'medium'], ['reach', 100], ['water', 'low'], ['sharpness', '2x'],
  ['shadows', 'low'], ['view', 'low'], ['reach', 75], ['sharpness', '1.5x'], ['foliage', 'low'], ['depth', false], ['textures', 'medium'], ['shadows', 'off'], ['reach', 50],
  ['sharpness', '1x'], ['textures', 'low'],
]);
/** Up, and never past the High preset or 2x. */
export const UP: readonly Step[] = Object.freeze([
  ['sharpness', '1.5x'], ['textures', 'medium'], ['depth', true], ['shadows', 'low'], ['foliage', 'medium'], ['shadows', 'medium'], ['reach', 100], ['view', 'medium'], ['sharpness', '2x'],
  ['textures', 'high'], ['foliage', 'high'], ['shadows', 'high'], ['view', 'high'], ['water', 'medium'], ['water', 'high'],
]);

const LADDERS: Readonly<Record<Exclude<TuneId, 'reach'>, readonly unknown[]>> = {
  sharpness: ['1x', '1.5x', '2x', '3x'], textures: TEXTURE_CHOICES.map((t) => t.id), depth: [false, true], shadows: SHADOW_CHOICES.map((s) => s.id),
  foliage: LEVELS.map((l) => l.id), view: LEVELS.map((l) => l.id), water: LEVELS.map((l) => l.id),
};

/** What a setting is at now, in a word for the player. */
export function wordOf(id: TuneId, now: Tried): string {
  if (id === 'reach') return now.textureReach === now.materialReach ? `${now.textureReach}%` : `${now.textureReach}% and ${now.materialReach}%`;
  if (id === 'depth') return now.depth ? 'on' : 'off';
  if (id === 'sharpness') return now.sharpness === 'auto' ? 'Auto' : now.sharpness;
  if (id === 'textures') return TEXTURE_CHOICES.find((t) => t.id === now.textures)?.label ?? now.textures;
  return SHADOW_CHOICES.find((l) => l.id === now[id])?.label ?? now[id];
}

/** That one step taken, or null when it isn't one: it is there already, or past it. */
export function stepped(now: Tried, [id, to]: Step, down: boolean, most: number): Tried | null {
  if (id === 'reach') {
    const limit = (n: number): number => (down ? Math.min(n, to as number) : Math.max(n, to as number)), next = { ...now, textureReach: limit(now.textureReach), materialReach: limit(now.materialReach) };
    return next.textureReach === now.textureReach && next.materialReach === now.materialReach ? null : next;
  }
  const rungs = LADDERS[id], at = rungs.indexOf(now[id]), then = rungs.indexOf(to);
  if (at < 0 || then < 0 || (down ? then >= at : then <= at)) return null;
  // More dots than the screen has are none at all.
  if (id === 'sharpness' && Number.parseFloat(to as string) > most) return null;
  return { ...now, [id]: to };
}

export interface TuneChange {
  readonly id: TuneId;
  readonly from: string;
  readonly to: string;
  /** How much quicker a picture was drawn with it, ms. Below 0 is slower: something better. */
  readonly won: number;
}

export interface TuneResult {
  readonly goal: number;
  /** ms a picture took before and takes now, both at the phone's lasting speed. */
  readonly before: number;
  readonly after: number;
  readonly reached: boolean;
  readonly settings: Tried;
  /** One for each setting that is another now, in the order of `TUNED`. */
  readonly changes: readonly TuneChange[];
  /** What was tried and won nothing here. */
  readonly idle: readonly TuneId[];
  readonly kept: readonly TuneId[];
  /** Too slow still: what the next steps of what was locked would come to, ms. */
  readonly locked: readonly { readonly id: TuneId; readonly to: string; readonly ms: number }[];
}

/** A picture to be timed. `least`: for so many seconds. */
export interface Ask {
  readonly set: Tried;
  readonly least: number;
  /** What to say meanwhile. */
  readonly words: string;
  /** 0..1, for the player: about how far along it is. */
  readonly done: number;
}

export interface TuneOptions {
  readonly start: Tried;
  /** Frames a second. */
  readonly goal: number;
  readonly keep: readonly TuneId[];
  /** Dots a point the screen has. */
  readonly most: number;
}

export function* tune({ start, goal, keep, most }: TuneOptions): Generator<Ask, TuneResult, number> {
  const enough = 1000 / (goal * SPARE);
  const gains = new Map<TuneId, number>(), idle = new Set<TuneId>();
  // Auto would move under what is being timed. It is tried at 2x and steps of its own from there, unless it is to stay.
  const base: Tried = start.sharpness !== 'auto' || keep.includes('sharpness') ? start : { ...start, sharpness: most >= 2 ? '2x' : most >= 1.5 ? '1.5x' : '1x' };
  let now = base, last = 0, done = 0, taken = 0;
  const ask = (set: Tried, words: string, least = LOOK): Ask => ({ set, least, words, done });
  const saying = (id: TuneId, set: Tried): string => `${TUNED.find((t) => t.id === id)?.label ?? ''} ${wordOf(id, set)}`;

  function* settle(): Generator<Ask, number, number> {
    let quickest = Infinity, was = Infinity, waited = 0;
    for (;;) {
      const ms = yield ask(now, 'letting your phone settle', LOOK);
      waited += LOOK;
      quickest = Math.min(quickest, ms);
      if (ms > quickest * CHANGED && Math.abs(ms - was) < 0.15 * ms) return ms;
      if (waited >= WARM) return ms;
      was = ms;
      if (taken === 0) done = Math.min(0.25, done + (0.25 * LOOK) / WARM);
    }
  }

  /** What `next` takes. `null`: the phone changed its speed, what there was has been timed again, and nothing is known about this step. */
  function* time(id: TuneId, next: Tried): Generator<Ask, number | null, number> {
    const ms = yield ask(next, saying(id, next));
    if (id === 'sharpness' || taken >= TAKEN_IN || (ms > last * TOO_GOOD && ms < last * TOO_BAD)) return ms;
    const again = yield ask(now, 'checking');
    if (again > last * 0.85 && again < last * 1.15) return ms;
    taken += 1;
    last = yield* settle();
    return null;
  }

  /** Down or up the list from what there is. `false`: the phone changed its speed, and it is to be begun again. */
  function* hunt(): Generator<Ask, boolean, number> {
    const down = last > enough, steps = down ? DOWN : UP, full = new Set<TuneId>();
    for (let i = 0; i < steps.length && (!down || last > enough); i += 1) {
      const step = steps[i], [id] = step, next = keep.includes(id) || full.has(id) ? null : stepped(now, step, down, most);
      done = Math.max(done, 0.25 + (0.6 * i) / steps.length);
      if (next === null) continue;
      const ms = yield* time(id, next);
      if (ms === null) return false;
      const won = last - ms;
      if (down ? won < Math.max(WORTH_MS, last * WORTH) : ms > enough) {
        if (down) idle.add(id);
        else full.add(id);
        continue;
      }
      gains.set(id, (gains.get(id) ?? 0) + won);
      idle.delete(id);
      now = next;
      last = ms;
    }
    // More may have been given up on the way than it takes, now that a later step has won so much.
    if (!down || last > enough) return true;
    done = Math.max(done, 0.87);
    for (const { id } of TUNED.filter((t) => gains.has(t.id))) {
      if (last + (gains.get(id) ?? 0) > enough) continue;
      const back = id === 'reach' ? { ...now, textureReach: base.textureReach, materialReach: base.materialReach } : { ...now, [id]: base[id] };
      const ms = yield* time(id, back);
      if (ms === null) return false;
      if (ms > enough) continue;
      gains.delete(id);
      now = back;
      last = ms;
    }
    return true;
  }

  last = yield* settle();
  let before = last;
  for (;;) {
    if (yield* hunt()) {
      done = Math.max(done, 0.93);
      const ms = yield ask(now, 'one last look', LAST_LOOK);
      if (taken >= TAKEN_IN || ms < last * 1.15) {
        last = ms;
        break;
      }
      // It was quick all along, and only now runs as it will go on.
      taken += 1;
      last = yield* settle();
    }
    // What was put by, or taken, while it ran at another speed says little. From what there is now it is all tried again.
    idle.clear();
    gains.clear();
    before = last;
    if (now !== base) before = yield ask(base, 'checking');
  }
  const reached = last <= (1000 / goal) * 1.02, locked: { id: TuneId; to: string; ms: number }[] = [];
  if (!reached) {
    for (const { id } of TUNED.filter((t) => keep.includes(t.id))) {
      let set = now, tries = 0;
      for (const step of DOWN) {
        const next = step[0] === id ? stepped(set, step, true, most) : null;
        // All of the sharpness, for that is what makes the difference, and one step of the others.
        if (next === null || (tries > 0 && id !== 'sharpness')) continue;
        tries += 1;
        set = next;
        const ms = yield ask(next, `${saying(id, next)}, to compare`);
        if (last - ms >= Math.max(WORTH_MS, last * WORTH)) locked.push({ id, to: wordOf(id, next), ms });
      }
    }
  }
  const changes = TUNED.filter(({ id }) => wordOf(id, start) !== wordOf(id, now)).map(({ id }) => ({ id, from: wordOf(id, start), to: wordOf(id, now), won: gains.get(id) ?? 0 }));
  return { goal, before, after: last, reached, settings: now, changes, idle: TUNED.filter(({ id }) => idle.has(id)).map((t) => t.id), kept: keep, locked };
}

const fps = (ms: number): string => (1000 / ms).toFixed(0);
const labelOf = (id: TuneId): string => TUNED.find((t) => t.id === id)?.label ?? id;

export function tuneHeadline(r: TuneResult): string {
  if (r.changes.length === 0) return r.reached ? `Your settings already reach ${r.goal} FPS` : `Nothing it may change gets closer to ${r.goal} FPS`;
  return r.reached ? `Found settings for ${r.goal} FPS` : `Got to ${fps(r.after)} FPS, not ${r.goal}`;
}

/** What it found, for the player, and to be copied. */
export function tuneWords(r: TuneResult, conditions: readonly (readonly [string, string])[]): string {
  const wide = 18, row = (a: string, b: string): string => `${a.padEnd(wide - 1)} ${b}`, out = [row('Standing here', `${fps(r.before)} → ${fps(r.after)} FPS  (${r.before.toFixed(1)} → ${r.after.toFixed(1)} ms)`)];
  if (r.changes.length > 0) {
    out.push('', 'CHANGED');
    for (const c of r.changes) out.push(row(labelOf(c.id), `${c.from} → ${c.to}${Math.abs(c.won) < 0.1 ? '' : `  (${Math.abs(c.won).toFixed(1)} ms ${c.won > 0 ? 'quicker' : 'slower'})`}`));
  }
  if (r.locked.length > 0) {
    out.push('', 'IF YOU UNLOCK');
    for (const l of r.locked) out.push(row(labelOf(l.id), `${l.to}: about ${fps(l.ms)} FPS`));
  }
  if (r.kept.length > 0) out.push('', row('Locked', r.kept.map((id) => `${labelOf(id)} ${wordOf(id, r.settings)}`).join(', ')));
  if (r.idle.length > 0) out.push(row('No help here', r.idle.map(labelOf).join(', ')));
  if (conditions.length > 0) out.push('', 'WHERE, AND WHAT YOU HAD', ...conditions.map(([a, b]) => row(a, b)));
  return out.join('\n');
}

/** Times what a run asks for, frame by frame. */
export class AutoRun {
  private readonly plan: Generator<Ask, TuneResult, number>;
  private asked: Ask | null;
  private found: TuneResult | null = null;
  private spent = 0;
  private waited = 0;
  private frames: number[] = [];
  /** Every timing in the order it was taken, for the report. */
  readonly log: { readonly words: string; readonly ms: number }[] = [];

  constructor(options: TuneOptions) {
    this.plan = tune(options);
    this.asked = this.plan.next().value as Ask;
  }

  /** What the picture is to be drawn with now, or null when it is over. */
  get ask(): Ask | null {
    return this.asked;
  }

  get result(): TuneResult | null {
    return this.found;
  }

  /** A frame took this long, s. `ready`: everything that was asked for has come and is in the picture. */
  frame(seconds: number, ready: boolean): void {
    const { asked } = this;
    if (asked === null) return;
    if (!ready && this.waited < LOADS) {
      this.waited += seconds;
      this.spent = 0;
      this.frames = [];
      return;
    }
    this.spent += seconds;
    if (this.spent <= SETTLES) return;
    this.frames.push(seconds * 1000);
    if (this.spent < SETTLES + asked.least || this.frames.length < FEWEST) return;
    const ms = steadyMean(this.frames);
    this.log.push({ words: asked.words, ms });
    this.spent = this.waited = 0;
    this.frames = [];
    const next = this.plan.next(ms);
    if (next.done === true) {
      this.found = next.value;
      this.asked = null;
    } else this.asked = next.value;
  }
}

/** Seconds after a change that don't count, and the longest it waits for a picture to load. */
const SETTLES = 0.4, LOADS = 12;
const FEWEST = 8;

/** The mean of them without the quickest and slowest tenth: a screen that shows sixty a second gives out 17 and 33 where 25 is meant, and a hitch isn't what is asked about. */
export function steadyMean(list: readonly number[]): number {
  const s = [...list].sort((a, b) => a - b), off = Math.floor(s.length / 10), use = s.slice(off, s.length - off);
  return use.reduce((a, b) => a + b, 0) / Math.max(1, use.length);
}
