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
 * HOW LONG IT LOOKS. Most steps are timed over two seconds, the same two that the rolling average on the screen has
 * (`scene/frameWindow.ts`). One that wins so little that it may be chance is looked at again, in turn with what there was,
 * and what comes out is looked at for ten seconds: by then two runs in the same place agree. What is said at the end is
 * all the frames by the time they really took, and its slowest two seconds.
 *
 * NOT TO BE DONE is something it may find out, and says. Before it does it has drawn with everything at its lowest.
 *
 * All of it is a generator: it asks for a picture to be timed and is told how long one took. Pure. `AutoBench.ts` runs it,
 * and `places.ts` says what becomes of a result from the nest and one from outside.
 */
import { LEVELS, SHADOW_CHOICES, type MyGraphics } from '../graphics';
import { TEXTURE_CHOICES } from '../ground/materials';
import type { MySettings } from '../mine';
import { FrameWindow, WINDOW } from '../scene/frameWindow';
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
export const WARM = 20, LOOK = WINDOW, LAST_LOOK = 10;
/** A step that wins less than this share, or fewer ms, isn't worth what is lost. */
const WORTH = 0.01, WORTH_MS = 0.4;
/** No setting but sharpness makes the picture this much quicker or slower. The phone has changed its speed. */
const TOO_GOOD = 0.6, TOO_BAD = 1.3;
/** Slower than the quickest by this much is the phone's change to its lasting speed. */
const CHANGED = 1.5;
/** The most often it is taken in by that. */
const TAKEN_IN = 3;
/** Enough in a short look and not in the long one: so often it goes on down the list from there. */
const FARTHER = 3;
/** With everything at its lowest, and still not there: worth it for this share. */
const WORTH_ALL = 0.02;
/** Under so many times what two looks at the same picture differ by, a step is looked at again. */
const CHANCE = 3;
/** Quick enough is within so much of what is wanted, and hitches and all within `HITCHES`. With less than `ROOM` to spare, or two seconds under `DIPS` of it, it is only just. */
const NEARLY = 1.02, HITCHES = 1.05, ROOM = 1.04, DIPS = 0.95;
/** Frames a second a phone's screen shows at the most: more to spare than that can't be seen. */
const SCREEN = 60;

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

/** What automatic settings may change, out of all she has set. */
export const triedOf = ({ textures, depth, shadows, foliage, view, water, sharpness, textureReach, materialReach }: Tried): Tried => ({ textures, depth, shadows, foliage, view, water, sharpness, textureReach, materialReach });

/** Is this setting higher in `a` than in `b`? Auto sharpness minds the frame rate itself: it is never too high, and nothing is sure to be lower than it. */
export function higher(id: TuneId, a: Tried, b: Tried): boolean {
  if (id === 'reach') return a.textureReach > b.textureReach || a.materialReach > b.materialReach;
  if (id === 'sharpness' && (a.sharpness === 'auto' || b.sharpness === 'auto')) return a.sharpness !== 'auto';
  return LADDERS[id].indexOf(a[id]) > LADDERS[id].indexOf(b[id]);
}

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

/** The one setting as it is in the other. */
export const withOne = (now: Tried, id: TuneId, from: Tried): Tried => (id === 'reach' ? { ...now, textureReach: from.textureReach, materialReach: from.materialReach } : { ...now, [id]: from[id] });

export interface TuneChange {
  readonly id: TuneId;
  readonly from: string;
  readonly to: string;
  /** How much quicker a picture was drawn with it, ms. Below 0 is slower: something better. */
  readonly won: number;
}

/** How sure it is of the frame rate: there with something to spare, only just, or not. */
export type Reach = 'yes' | 'just' | 'no';

export interface TuneResult {
  readonly goal: number;
  /** ms a picture took before and takes now, both at the phone's lasting speed: the time that went by, by the pictures there were. */
  readonly before: number;
  readonly after: number;
  /** Frames a second in the slowest two seconds of the last look. */
  readonly low: number;
  readonly reached: boolean;
  readonly reach: Reach;
  /** It isn't reached, and there is nothing lower to be had, locked or not. */
  readonly lowest: boolean;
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

/** What came of it. */
export interface Look {
  /** ms a picture took without the quickest and the slowest tenth: a hitch says nothing about a setting. Settings are compared by this. */
  readonly ms: number;
  /** ms, all of them: the time they really took by how many there were. What is promised goes by this. */
  readonly real: number;
  /** Frames a second in its slowest two seconds. */
  readonly low: number;
}

export interface TuneOptions {
  readonly start: Tried;
  /** Frames a second. */
  readonly goal: number;
  readonly keep: readonly TuneId[];
  /** What isn't in the picture where she is, and so can't be timed there. It stays as it is. */
  readonly unseen?: readonly TuneId[];
  /** Dots a point the screen has. */
  readonly most: number;
}

/** Whether so many frames a second are there, by a long look. */
export function reachOf({ ms, real, low }: Look, goal: number): Reach {
  if (ms > (1000 / goal) * NEARLY || real > (1000 / goal) * HITCHES) return 'no';
  // At all a screen can show there is nothing to spare to be seen. There it counts that no two seconds fell short.
  return real > 1000 / Math.min(goal * ROOM, SCREEN / NEARLY) || low < goal * DIPS ? 'just' : 'yes';
}

export function* tune({ start, goal, keep, unseen = [], most }: TuneOptions): Generator<Ask, TuneResult, Look> {
  const enough = 1000 / (goal * SPARE), left = (id: TuneId): boolean => keep.includes(id) || unseen.includes(id);
  const gains = new Map<TuneId, number>(), idle = new Set<TuneId>();
  // Auto would move under what is being timed. It is tried at 2x and steps of its own from there, unless it is to stay.
  const base: Tried = start.sharpness !== 'auto' || keep.includes('sharpness') ? start : { ...start, sharpness: most >= 2 ? '2x' : most >= 1.5 ? '1.5x' : '1x' };
  let now = base, last = 0, done = 0, taken = 0, first: Look = { ms: 0, real: 0, low: 0 };
  /** How quick it has to be, ms, how far down or up the list it is, and what two looks at the same picture differ by, ms. */
  let aim = enough, rung = 0, chance = 0;
  const ask = (set: Tried, words: string, least = LOOK): Ask => ({ set, least, words, done });
  const saying = (id: TuneId, set: Tried): string => `${TUNED.find((t) => t.id === id)?.label ?? ''} ${wordOf(id, set)}`;
  const worth = (): number => Math.max(WORTH_MS, last * WORTH, chance);

  /** Until the phone runs as it will go on running. What there is now has been timed then. */
  function* settle(): Generator<Ask, Look, Look> {
    const looks: number[] = [];
    let quickest = Infinity;
    for (;;) {
      const look = yield ask(now, 'letting your phone settle'), { ms } = look, was = looks.at(-1) ?? Infinity;
      looks.push(ms);
      quickest = Math.min(quickest, ms);
      if ((ms > quickest * CHANGED && Math.abs(ms - was) < 0.15 * ms) || looks.length * LOOK >= WARM) {
        // The last few, as far back as it ran at this speed.
        const same = looks.slice(-6).filter((l) => Math.abs(l - ms) < 0.15 * ms), apart = same.slice(1).map((l, i) => Math.abs(l - same[i]));
        chance = apart.reduce((a, b) => a + b, 0) / Math.max(1, apart.length);
        last = ms;
        return look;
      }
      if (taken === 0) done = Math.min(0.25, done + (0.25 * LOOK) / WARM);
    }
  }

  /** What `next` takes. `null`: the phone changed its speed, what there was has been timed again, and nothing is known about this step. */
  function* time(id: TuneId, next: Tried): Generator<Ask, number | null, Look> {
    const { ms } = yield ask(next, saying(id, next));
    if (id === 'sharpness' || taken >= TAKEN_IN || (ms > last * TOO_GOOD && ms < last * TOO_BAD)) return ms;
    const { ms: again } = yield ask(now, 'checking');
    if (again > last * 0.85 && again < last * 1.15) return ms;
    taken += 1;
    first = yield* settle();
    return null;
  }

  /** A step that made so little difference that it may be chance: what there was and what it gives once more, in turn. */
  function* again(id: TuneId, next: Tried, ms: number): Generator<Ask, number, Look> {
    const was = yield ask(now, 'checking'), then = yield ask(next, saying(id, next));
    last = (last + was.ms) / 2;
    return (ms + then.ms) / 2;
  }

  /** Down or up the list from what there is. `false`: the phone changed its speed, and it is to be begun again. */
  function* hunt(down: boolean): Generator<Ask, boolean, Look> {
    const steps = down ? DOWN : UP, full = new Set<TuneId>();
    for (; rung < steps.length && (!down || last > aim); rung += 1) {
      const step = steps[rung], [id] = step, next = left(id) || full.has(id) ? null : stepped(now, step, down, most);
      done = Math.max(done, 0.25 + (0.6 * rung) / steps.length);
      if (next === null) continue;
      let ms = yield* time(id, next);
      if (ms === null) return false;
      const off = down ? last - ms - worth() : aim - ms;
      if ((down ? off >= 0 : true) && Math.abs(off) < chance * CHANCE) ms = yield* again(id, next, ms);
      const won = last - ms;
      if (down ? won < worth() : ms > aim) {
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
    if (!down || last > aim) return true;
    done = Math.max(done, 0.87);
    for (const { id } of TUNED.filter((t) => gains.has(t.id))) {
      if (last + (gains.get(id) ?? 0) > aim) continue;
      const back = withOne(now, id, base);
      const ms = yield* time(id, back);
      if (ms === null) return false;
      if (ms > aim) continue;
      gains.delete(id);
      now = back;
      last = ms;
    }
    return true;
  }

  first = yield* settle();
  let end = first, farther = 0, down = last > aim;
  for (;;) {
    if (yield* hunt(down)) {
      done = Math.max(done, 0.93);
      const look = yield ask(now, 'one last look', LAST_LOOK);
      if (taken >= TAKEN_IN || look.ms < last * 1.15) {
        end = look;
        // Not enough after all, and there is more to be had: as much as it is short of goes on top.
        if (reachOf(look, goal) !== 'no' || last > aim || farther >= FARTHER) break;
        farther += 1;
        last = look.ms;
        aim = look.ms * Math.min(0.99, enough / look.real);
        if (!down) rung = 0;
        down = true;
        continue;
      }
      // It was quick all along, and only now runs as it will go on.
      taken += 1;
      first = yield* settle();
    }
    // What was put by, or taken, while it ran at another speed says little. From what there is now it is all tried again.
    idle.clear();
    gains.clear();
    rung = 0;
    aim = enough;
    down = last > aim;
    if (now !== base) first = yield ask(base, 'checking');
  }
  // Each of what won nothing may have won too little to be told. So it has to be seen with all of it at its lowest.
  if (reachOf(end, goal) === 'no') {
    const all = DOWN.reduce((set, step) => (left(step[0]) ? set : (stepped(set, step, true, most) ?? set)), now);
    if (all !== now) {
      const look = yield ask(all, 'everything at its lowest', LAST_LOOK), had = now;
      if (reachOf(look, goal) !== 'no') {
        // So little was missing that some of it can be given back: whatever still leaves enough, the most noticed first.
        const holds = Math.max(enough, Math.min(look.real * 1.01, (1000 / goal) * NEARLY));
        let set = all;
        for (const { id } of TUNED) {
          const back = withOne(set, id, had);
          if (wordOf(id, back) !== wordOf(id, set) && (yield ask(back, saying(id, back))).real <= holds) set = back;
        }
        const check = set === all ? look : yield ask(set, 'one last look', LAST_LOOK), good = reachOf(check, goal) !== 'no';
        now = good ? set : all;
        end = good ? check : look;
      } else if (end.real - look.real > Math.max(worth(), end.real * WORTH_ALL)) {
        now = all;
        end = look;
      }
    }
  }
  const reach = reachOf(end, goal), reached = reach !== 'no', locked: { id: TuneId; to: string; ms: number }[] = [];
  let lowest = !reached;
  if (!reached) {
    for (const { id } of TUNED.filter((t) => keep.includes(t.id) && !unseen.includes(t.id))) {
      let set = now, tries = 0;
      for (const step of DOWN) {
        const next = step[0] === id ? stepped(set, step, true, most) : null;
        // All of the sharpness, for that is what makes the difference, and one step of the others.
        if (next === null || (tries > 0 && id !== 'sharpness')) continue;
        tries += 1;
        lowest = false;
        set = next;
        const look = yield ask(next, `${saying(id, next)}, to compare`);
        if (end.ms - look.ms >= Math.max(WORTH_MS, end.ms * WORTH)) locked.push({ id, to: wordOf(id, next), ms: look.real });
      }
    }
  }
  const changes = TUNED.filter(({ id }) => wordOf(id, start) !== wordOf(id, now)).map(({ id }) => ({ id, from: wordOf(id, start), to: wordOf(id, now), won: gains.get(id) ?? 0 }));
  const helped = (id: TuneId): boolean => !idle.has(id) || changes.some((c) => c.id === id);
  return { goal, before: first.real, after: end.real, low: end.low, reached, reach, lowest, settings: now, changes, idle: TUNED.filter(({ id }) => !helped(id)).map((t) => t.id), kept: keep, locked };
}

const fps = (ms: number): string => (1000 / ms).toFixed(0);
const labelOf = (id: TuneId): string => TUNED.find((t) => t.id === id)?.label ?? id;
/** For what isn't enough: never the number that was wanted, however near it came. */
export const fpsShort = (perSecond: number, goal: number): string => Math.min(goal - 1, Math.round(perSecond)).toFixed(0);

/** The time that hitches took is enough to miss it by a frame or two. */
export const isShort = (perSecond: number, goal: number): boolean => Math.round(perSecond) < goal;

export function tuneHeadline(r: TuneResult): string {
  if (r.lowest) return `This phone reaches about ${fpsShort(1000 / r.after, r.goal)} FPS here, even at the lowest quality. ${r.goal} isn’t possible.`;
  if (r.reach === 'just') return isShort(1000 / r.after, r.goal) ? `Nearly ${r.goal} FPS here: about ${fps(r.after)}` : `${r.goal} FPS here, but only just`;
  if (r.changes.length === 0) return r.reached ? `Your settings already reach ${r.goal} FPS` : `Nothing it may change gets closer to ${r.goal} FPS`;
  return r.reached ? `Found settings for ${r.goal} FPS` : `Got to ${fpsShort(1000 / r.after, r.goal)} FPS, not ${r.goal}`;
}

/** What it found, for the player, and to be copied. `found`: what the changes are called. */
export function tuneWords(r: TuneResult, conditions: readonly (readonly [string, string])[], found = 'CHANGED'): string {
  const wide = 18, row = (a: string, b: string): string => `${a.padEnd(wide - 1)} ${b}`, out = [row('Standing here', `${fps(r.before)} → ${fps(r.after)} FPS  (${r.before.toFixed(1)} → ${r.after.toFixed(1)} ms)`), row('Slowest 2 seconds', `${r.low.toFixed(0)} FPS`)];
  if (r.changes.length > 0) {
    out.push('', found);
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
  private readonly plan: Generator<Ask, TuneResult, Look>;
  private asked: Ask | null;
  private found: TuneResult | null = null;
  private spent = 0;
  private waited = 0;
  private frames: number[] = [];
  /** The last two seconds of them, and the slowest such two seconds of this look, frames a second. */
  private readonly window = new FrameWindow();
  private low = Infinity;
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
    const { asked, window } = this;
    if (asked === null) return;
    if (!ready && this.waited < LOADS) {
      this.waited += seconds;
      this.begin();
      return;
    }
    this.spent += seconds;
    if (this.spent <= SETTLES) return;
    this.frames.push(seconds * 1000);
    window.add(seconds);
    if (window.filled >= WINDOW) this.low = Math.min(this.low, window.average);
    if (this.spent < SETTLES + asked.least || this.frames.length < FEWEST) return;
    const { frames } = this, ms = steadyMean(frames), real = frames.reduce((a, b) => a + b, 0) / frames.length;
    this.log.push({ words: asked.words, ms });
    // So few frames a second that two seconds never filled up: then it is all of them.
    const next = this.plan.next({ ms, real, low: Math.min(this.low, 1000 / real) });
    this.waited = 0;
    this.begin();
    if (next.done === true) {
      this.found = next.value;
      this.asked = null;
    } else this.asked = next.value;
  }

  /** The next look begins with nothing. */
  private begin(): void {
    this.spent = 0;
    this.frames = [];
    this.window.clear();
    this.low = Infinity;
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
