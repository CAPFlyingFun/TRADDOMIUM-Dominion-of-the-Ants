/**
 * TYPICAL MINUTES OF THOSE WHO WALK BY THEMSELVES. `npx vite-node balance/studies/ants-minutes.ts [name] [runs] [only]`
 *
 * Guardians and nestmates on the real island, walked by the game's own code (`tests/game/guardRig.ts`), while she does what players do: walks over open ground and over litter, goes into the nest and out
 * again, stands by a worm, calls, stands about where things are being gathered, turns round in a tunnel, stands in a doorway. And somebody watches them with a stopwatch:
 *
 *   way      % of the time she goes in which one is right before her, in her way
 *   view     % of the time in which one stands between the eye and her
 *   touch    % of the time in which one stands in somebody else
 *   dither   % of the time one goes to and fro, or round and round, and gets nowhere
 *   lags     % of the time one who is to be with her is farther off than she should be
 *   flips    how often a minute one changes her mind, and `back` how often it is back again within four seconds: for nothing
 *   starts   how often a minute one sets off, while she whom they follow stands
 *   settles  seconds from her stopping until all who go with her stand near her, `slowest` the longest that took, and `never` how often it hadn't come to that when she went on
 *   jam      seconds a minute three or more are in one mouth of the nest, and `most` how many there were at once
 *   gaveUp   how often one gave up on a way
 *
 * NOTHING HERE IS HYPOTHETICAL: it is what the game does. Each is played `runs` times, from another place and another way round. `name` is put before the results' name, for holding two versions of the game
 * against each other; `only`: those whose name it is found in, and nothing is written down.
 */
import type { AntBody } from '../../src/game/ants/body';
import { MARCH, RUSH } from '../../src/game/ants/paces';
import type { Hunt } from '../../src/game/fight/contract';
import type { Harvest } from '../../src/game/harvest/contract';
import { FOODS } from '../../src/game/forage/foods';
import { pieceLoad } from '../../src/game/harvest/piece';
import { STEPS_PER_CM } from '../../src/game/net/pose';
import { DEFAULT_SETTINGS, type WorldSettings } from '../../src/game/settings';
import { normalize } from '../../src/game/vec';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { lying, path } from '../../tests/game/colonyRig';
import { DT, heightAt, holds, laid, nest, offHome, QUIET, site, Some, v3, type Player } from '../../tests/game/guardRig';
import { write, type Row } from './write';

/** How far back `dither` looks, s, and what is too far off out in the open and in a file. */
const LOOKS_BACK = 2, OFF = { open: 8.5, file: 15 };
const flat = (a: WorldPoint, b: WorldPoint): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);
const apart = (a: Pick<AntBody, 'at' | 'height'>, b: Pick<AntBody, 'at' | 'height'>): number => Math.hypot(a.at.wx - b.at.wx, a.height - b.height, a.at.wz - b.at.wz);

/** One of them, as the watcher sees her. `along`: she is to be with her. */
interface Seen { readonly id: string; readonly body: Pick<AntBody, 'at' | 'height' | 'speed'>; readonly mind: string; readonly follows: boolean; readonly along: boolean; readonly close: boolean; readonly tale: number }
interface Track { readonly was: { wx: number; wz: number; h: number }[]; mind: string; before: string; since: number; stood: boolean; tale: number }

class Watch {
  private p!: Player;
  private readonly tracks = new Map<string, Track>();
  /** Seconds: that she went, that anybody was watched, and that she was seen to follow. */
  private went = 0;
  private long = 0;
  private followed = 0;
  private stands = 0;
  private readonly sum = { way: 0, view: 0, touch: 0, dither: 0, lags: 0, flips: 0, back: 0, starts: 0, jam: 0, most: 0, gaveUp: 0, never: 0 };
  private readonly settles: number[] = [];
  private readonly more = new Map<string, number[]>();
  private waits: number | null = null;
  private calm = 0;
  private t = 0;

  constructor(private readonly who: 'guardians' | 'nestmates') {}

  /** Another run begins. */
  on(p: Player): this {
    this.p = p;
    this.tracks.clear();
    this.waits = null;
    this.stands = this.calm = 0;
    return this;
  }

  /** Something else that is told of each run. */
  notes(what: string, v: number): void {
    this.more.set(what, [...(this.more.get(what) ?? []), v]);
  }

  private get all(): readonly Seen[] {
    const { guards, colony, link } = this.p;
    if (this.who === 'guardians') return guards.doings.map(({ name: id, body, aim, mode, close, tale }) => ({ id, body, mind: aim === 'follows' ? mode : aim, follows: aim === 'follows', along: aim !== 'gathers', close, tale: tale.length }));
    const shown = new Map(colony.ants().map((a) => [a.id, a.pose]));
    return colony.doings.flatMap(({ name: id, doing, close, tale }) => { const body = shown.get(id); return body === undefined ? [] : [{ id, body, mind: doing, follows: false, along: (link.mates.toldOf(id) ?? null) !== null, close, tale: tale.length }]; });
  }

  /** Once a frame. */
  look = (): void => {
    const { p, sum, tracks } = this, { her, goes } = p, eye = p.eye, all = this.all, going = goes !== null && her.speed > 0.8, l = goes === null ? 1 : Math.hypot(goes.x, goes.z), open = !holds(her.at, her.height + 0.2);
    this.t += DT;
    this.stands = her.speed < 0.2 ? this.stands + DT : 0;
    for (const o of all) {
      // Whoever is moved by the clock nobody sees.
      let track = tracks.get(o.id);
      if (track === undefined) tracks.set(o.id, track = { was: [], mind: o.mind, before: '', since: 0, stood: true, tale: o.tale });
      sum.gaveUp += o.tale - track.tale;
      track.tale = o.tale;
      if (!o.close) { track.was.length = 0; continue; }
      const { at, height, speed } = o.body, dx = at.wx - her.at.wx, dz = at.wz - her.at.wz, level = Math.abs(height - her.height) < 0.8;
      this.long += DT;
      if (going) {
        this.went += DT;
        const { x, z } = goes as { x: number; z: number }, ahead = (dx * x + dz * z) / l, side = Math.abs(dx * z - dz * x) / l;
        if (level && ahead > 0.1 && ahead < 2.5 && side < 0.45) sum.way += DT;
      }
      // Between the eye and her.
      const ex = her.at.wx - eye.at.wx, ey = her.height + 0.1 - eye.height, ez = her.at.wz - eye.at.wz, qx = at.wx - eye.at.wx, qy = height + 0.1 - eye.height, qz = at.wz - eye.at.wz, k = (ex * qx + ey * qy + ez * qz) / (ex * ex + ey * ey + ez * ez);
      if (k > 0.05 && k < 0.9 && Math.hypot(qx - ex * k, qy - ey * k, qz - ez * k) < 0.35) sum.view += DT;
      if (apart(o.body, her) < 0.3 || all.some((b) => b !== o && b.close && apart(b.body, o.body) < 0.3)) sum.touch += DT;
      // To and fro.
      track.was.push({ wx: at.wx, wz: at.wz, h: height });
      if (track.was.length > LOOKS_BACK / DT) {
        track.was.shift();
        let long = 0;
        for (let i = 1; i < track.was.length; i += 1) long += Math.hypot(track.was[i].wx - track.was[i - 1].wx, track.was[i].h - track.was[i - 1].h, track.was[i].wz - track.was[i - 1].wz);
        const [a] = track.was, b = track.was[track.was.length - 1];
        if (long > 1.6 && Math.hypot(b.wx - a.wx, b.h - a.h, b.wz - a.wz) < 0.35 * long) sum.dither += DT;
      }
      if (o.follows) {
        this.followed += DT;
        if (apart(o.body, her) > (open ? OFF.open : OFF.file)) sum.lags += DT;
      }
      track.since += DT;
      if (o.mind !== track.mind) {
        sum.flips += 1;
        if (o.mind === track.before && track.since < 4) sum.back += 1;
        Object.assign(track, { before: track.mind, mind: o.mind, since: 0 });
      }
      if (track.stood && speed > 0.6) {
        track.stood = false;
        if (this.stands > 4) sum.starts += 1;
      } else if (speed < 0.1) track.stood = true;
    }
    // From when she stops until they all stand by her.
    if (going) {
      if (this.waits !== null && this.waits > 3) sum.never += 1;
      this.waits = 0;
    } else if (this.waits !== null) {
      this.waits += DT;
      const there = all.every(({ body, along }) => !along || (body.speed < 0.15 && apart(body, her) < (open ? OFF.open : OFF.file)));
      this.calm = there ? this.calm + DT : 0;
      if (this.calm > 0.5) {
        this.settles.push(this.waits - 0.5);
        this.waits = null;
        this.calm = 0;
      }
    }
    for (const m of nest.plan.mouths) {
      const here = [...all.map((o) => o.body), her].filter((b) => Math.hypot(b.at.wx - site.at.wx - m.at.x, b.height - nest.base - m.at.y, b.at.wz - site.at.wz - m.at.z) < 2.6).length;
      sum.most = Math.max(sum.most, here);
      if (here >= 3) sum.jam += DT;
    }
  };

  row(what: string): Row {
    const { sum, long, went, followed, settles, t, more } = this, share = (v: number, of: number): number => (of === 0 ? 0 : Number(((100 * v) / of).toFixed(2))), minute = (v: number, of = long): number => (of === 0 ? 0 : Number(((60 * v) / of).toFixed(2)));
    return {
      what, who: this.who, seconds: Math.round(t), way: share(sum.way, went), view: share(sum.view, long), touch: share(sum.touch, long), dither: share(sum.dither, long), lags: share(sum.lags, followed), flips: minute(sum.flips), back: minute(sum.back), starts: minute(sum.starts),
      settles: settles.length === 0 ? null : Number((settles.reduce((a, b) => a + b, 0) / settles.length).toFixed(2)), slowest: settles.length === 0 ? null : Number(Math.max(...settles).toFixed(2)), never: sum.never, jam: minute(sum.jam, t), most: sum.most, gaveUp: sum.gaveUp,
      ...Object.fromEntries([...more].map(([k, all]) => [k, Number((all.reduce((a, b) => a + b, 0) / all.length).toFixed(1))])),
    };
  }
}

// ---- What she does ---------------------------------------------------------------------------

/** She goes there, no longer than it may take. */
async function to(s: Some, p: Player, at: WorldPoint, look: () => void, near = 1, most = 40): Promise<void> {
  for (let t = 0; t < most && flat(at, p.her.at) > near; t += 0.1) {
    p.toward(at);
    await s.run(0.1, look);
  }
}
const stops = async (s: Some, p: Player, seconds: number, look: () => void): Promise<void> => { p.goes = null; await s.run(seconds, look); };
/** Something every few centimetres on her way: a leaf that lies hollow, a stick, a stone. */
function litter(from: WorldPoint, by: WorldPoint, every = 4): void {
  const dx = by.wx - from.wx, dz = by.wz - from.wz, long = Math.hypot(dx, dz), x = dx / long, z = dz / long, any = (n: number): number => (Math.sin(n * 127.1) * 43758.5453) % 1;
  for (let i = 0; i * every < long - 8; i += 1) {
    const along = 8 + i * every, off = any(i) * 4.5, wx = from.wx + x * along - z * off, wz = from.wz + z * along + x * off, y = heightAt(world(wx, wz)), a = any(i + 99) * 3, side = v3(Math.cos(a), 0, Math.sin(a));
    if (i % 3 === 0) laid.push({ shape: 'slab', kind: 'leaf', x: wx, y: y + 0.36, z: wz, hx: 2.6, hy: 0.015, hz: 1.7, round: 0.01, side, up: normalize(v3(-side.z * 0.12, 1, side.x * 0.12)) });
    else if (i % 3 === 1) laid.push({ shape: 'capsule', kind: 'wood', ax: wx - side.x * 4, ay: heightAt(world(wx - side.x * 4, wz - side.z * 4)) + 0.3, az: wz - side.z * 4, bx: wx + side.x * 4, by: heightAt(world(wx + side.x * 4, wz + side.z * 4)) + 0.3, bz: wz + side.z * 4, ra: 0.35, rb: 0.3 });
    else laid.push({ shape: 'ellipsoid', kind: 'rock', x: wx, y: y + 0.4, z: wz, rx: 1.1, ry: 0.8, rz: 0.9, side, up: v3(0, 1, 0) });
  }
}
/** A worm lies there, from one place to another: something to walk along and to climb about on. */
function worm(from: WorldPoint, x: number, z: number, long = 15): void {
  for (let i = 0; i < long / 3; i += 1) {
    const a = world(from.wx + x * i * 3, from.wz + z * i * 3), b = world(from.wx + x * (i + 1) * 3, from.wz + z * (i + 1) * 3);
    laid.push({ shape: 'capsule', kind: 'plant', ax: a.wx, ay: heightAt(a) + 0.35, az: a.wz, bx: b.wx, by: heightAt(b) + 0.35, bz: b.wz, ra: 0.45, rb: 0.45 });
  }
}
/** Something to bite, as long as a worm: whoever is near enough to a free place holds on there. */
function bites(from: WorldPoint, x: number, z: number, long = 14): Hunt {
  const on = new Map<string, number>(), at = (i: number): WorldPoint => world(from.wx + x * i * 1.75, from.wz + z * i * 1.75), many = Math.floor(long / 1.75), free = (body: AntBody, who: string): number => {
    let best = on.get(who) ?? -1, least = Infinity;
    if (best >= 0) return best;
    for (let i = 0; i < many; i += 1) if (![...on.values()].includes(i) && flat(at(i), body.at) < least) { least = flat(at(i), body.at); best = i; }
    return best;
  };
  return {
    prey: 'i:earthworm:1.1.1', why: 'hers', most: 6, leave: (who) => void on.delete(who),
    cling: (body, who) => { const i = free(body, who); if (i < 0 || flat(at(i), body.at) > 0.75) return false; on.set(who, i); return true; },
    toward: (body, who) => { const i = free(body, who); return i < 0 ? null : v3(at(i).wx, heightAt(at(i)) + 0.3, at(i).wz); },
  };
}
const DEAD = 'i:earthworm:1594.-572.80', HOLD = [0, 0, 512, 0, 0, 0, 0, 0, 0, 0, 1];
function deadWorm({ link }: Player, dx: number, dz: number): Harvest {
  const all = Array.from({ length: 8 }, (_, i) => { const at = offHome(dx + i * 1.4, dz); return { at: v3(at.wx, heightAt(at) + 0.3, at.wz), out: v3(0, 1, 0), along: (i + 0.5) / 8 }; }), left = (): number => link.stock.left(DEAD, link.worldMs());
  link.ask({ ask: 'fell', prey: DEAD });
  return { get remains() { return left() > 0 ? [{ name: DEAD, species: 'earthworm', left: left(), most: FOODS.meat.holds, bites: all }] : []; }, cut: (who, name, at) => link.mates.ask(who, { ask: 'cut', from: name, along: at.along, hold: HOLD as never }) };
}
/** What somebody has dropped lies there on this phone, as `Loads` has it. */
function lays({ link }: Player): void {
  for (const t of link.things.values()) {
    const there = lying.lying.has(t.name);
    if (t.piece === undefined || t.at === undefined || t.by !== undefined || t.in !== undefined) { if (there) lying.liftLaid(t.name); continue; }
    if (there) continue;
    const [x, y, z] = t.at.map((v) => v / STEPS_PER_CM);
    lying.lay(pieceLoad(t.name, t.piece), { wx: x, height: y, wz: z, up: v3(0, 1, 0), forward: v3(0, 0, 1) }, (wx, wz) => heightAt(world(wx, wz)));
  }
}

const HOME: WorldSettings = { ...QUIET, colonyWorkers: DEFAULT_SETTINGS.colonyWorkers, colonyMajors: DEFAULT_SETTINGS.colonyMajors };
const { plan } = nest, [mouth] = plan.mouths, floor = (name: string, off = 1.2): { at: WorldPoint; height: number } => { const r = plan.rooms.find((o) => o.name === name)!, at = offHome(r.at.x + off, r.at.z); return { at, height: nest.floorUnder(at.wx, nest.base + r.at.y, at.wz, heightAt(at))! }; };
const outside = (cm: number): WorldPoint => offHome(mouth.at.x + mouth.out.x * cm, mouth.at.z + mouth.out.z * cm);
const here = ({ at, height }: { at: WorldPoint; height: number }) => v3(at.wx - site.at.wx, height - nest.base, at.wz - site.at.wz);
const wayOut = (from: string): WorldPoint[] => [...path.ways.between(here(floor(from)), mouth.at).map((q) => offHome(q.x, q.z)), outside(14)];

/** What is played: the name, whom it is about, and how, the `v`th time. */
const minutes: readonly { readonly what: string; readonly who: 'guardians' | 'nestmates'; play(w: Watch, v: number): Promise<void> }[] = [
  {
    what: 'walks over open ground, and stops', who: 'guardians',
    async play(w, v) {
      const s = new Some(true), p = await s.join('p-anna', { at: offHome(70 + v * 9, 40 - v * 7) }), k = v % 2 === 0 ? 1 : -1;
      w.on(p);
      await s.run(3);
      for (const [i, at] of [offHome(150, 90 * k), offHome(120, -60 * k), offHome(60, -90 * k), offHome(-70, -80 * k), offHome(-90, 60 * k), offHome(70, 95 * k)].entries()) {
        p.pace = i % 2 === 0 ? MARCH : i === 3 ? RUSH : 3;
        await to(s, p, at, w.look, 4, 60);
        await stops(s, p, 5, w.look);
      }
    },
  },
  {
    // As one plays on a phone: a little that way, a little this way, a stop, a turn.
    what: 'looks about: short ways here and there', who: 'guardians',
    async play(w, v) {
      const s = new Some(true), p = await s.join('p-anna', { at: offHome(80 + v * 25, 30 + v * 12) });
      w.on(p);
      await s.run(3);
      p.pace = 3;
      for (let i = 0; i < 40; i += 1) {
        const turn = i * 2.4 + Math.sin((i + v * 40) * 12.9) * 1.3;
        p.goes = { x: Math.cos(turn), z: Math.sin(turn) };
        await s.run(0.6 + ((i + v) % 4) * 0.5, w.look);
        await stops(s, p, i % 3 === 0 ? 3.5 : 0.4, w.look);
      }
    },
  },
  {
    what: 'over litter, with stops in it', who: 'guardians',
    async play(w, v) {
      const from = offHome(70, 40 + v * 30), by = offHome(290, 100 - v * 40), s = new Some(true);
      litter(from, by);
      const p = await s.join('p-anna', { at: from });
      w.on(p);
      await s.run(6);
      p.over = true;
      await to(s, p, by, w.look, 12, 60);
      p.over = false;
      await stops(s, p, 6, w.look);
      for (const k of [0.7, 0.4]) { p.over = true; await to(s, p, world(from.wx + (by.wx - from.wx) * k, from.wz + (by.wz - from.wz) * k), w.look, 2, 60); p.over = false; await stops(s, p, 6, w.look); }
      laid.length = 0;
    },
  },
  {
    what: 'out of the nest and in again', who: 'guardians',
    async play(w, v) {
      const from = ['queen', 'nursery', 'food'][v % 3], s = new Some(true), p = await s.join('p-anna', floor(from)), way = wayOut(from);
      w.on(p);
      await s.run(4);
      p.pace = [MARCH, 3, MARCH][v % 3];
      for (let k = 0; k < 2; k += 1) {
        for (const at of way) await to(s, p, at, w.look, 1.2, 8);
        await stops(s, p, 7, w.look);
        for (const at of [...way].reverse().slice(1)) await to(s, p, at, w.look, 1.2, 8);
        await stops(s, p, 7, w.look);
      }
    },
  },
  {
    what: 'turns round in a tunnel, four times', who: 'guardians',
    async play(w, v) {
      const from = ['queen', 'nursery', 'food'][v % 3], s = new Some(true), p = await s.join('p-anna', floor(from)), way = wayOut(from), half = Math.max(4, Math.floor(way.length * 0.55));
      w.on(p);
      await s.run(4);
      for (const at of way.slice(0, half)) await to(s, p, at, w.look, 1.2, 8);
      for (let k = 0; k < 4; k += 1) {
        for (const at of way.slice(half - 3, half).reverse()) await to(s, p, at, w.look, 1.2, 8);
        for (const at of way.slice(half - 3, half + 2)) await to(s, p, at, w.look, 1.2, 8);
        await stops(s, p, 3, w.look);
      }
    },
  },
  {
    what: 'stands by a worm', who: 'guardians',
    async play(w, v) {
      const from = offHome(96, 40 + v * 35), s = new Some(true);
      worm(from, 0, 1);
      const p = await s.join('p-anna', { at: offHome(80, 44 + v * 35) });
      w.on(p);
      await s.run(4);
      // Up to it, along it, a step back, on it.
      for (const [dx, dz] of [[-0.9, 4], [-0.9, 7], [-1.6, 9], [-0.9, 10], [-3, 6], [-0.8, 5]] as const) { p.pace = 3; await to(s, p, world(from.wx + dx, from.wz + dz), w.look, 0.4, 12); await stops(s, p, 8, w.look); }
      laid.length = 0;
    },
  },
  {
    what: 'bites a worm: they help, and it is over', who: 'guardians',
    async play(w, v) {
      const from = offHome(96, 40 + v * 35), s = new Some(true);
      worm(from, 0, 1);
      const p = await s.join('p-anna', { at: offHome(80, 44 + v * 35) });
      await s.run(4);
      p.pace = 3;
      await to(s, p, world(from.wx - 0.8, from.wz + 5), () => undefined, 0.4, 12);
      await stops(s, p, 5, () => undefined);
      w.on(p);
      p.hunt = bites(from, 0, 1);
      p.bites = true;
      let there = 0, t = 0;
      await s.run(8, () => { w.look(); t += DT; if (there === 0 && p.guards.doings.every((d) => d.doing === 'fights')) there = t; });
      p.hunt = null;
      p.bites = false;
      await s.run(8, w.look);
      w.notes('allAtItAfter', there);
      laid.length = 0;
    },
  },
  {
    what: 'stands about while they gather', who: 'guardians',
    async play(w, v) {
      const s = new Some(true), p = await s.join('p-anna', { settings: { ...HOME, colonyWorkers: 1, colonyMajors: 0, guardGathers: 1 }, at: offHome(90 - v * 12, 30 + v * 14) });
      await s.run(3);
      p.harvest = deadWorm(p, 100 - v * 12, 34 + v * 14);
      w.on(p);
      let brought = 0;
      p.link.happenings.on('delivered', ({ who }) => { if (who.startsWith('g:')) brought += 1; });
      const at = { ...p.her.at };
      for (let i = 0; i < 18; i += 1) {
        await s.run(8, () => { lays(p); w.look(); });
        p.toward(i % 2 === 0 ? world(at.wx + 6, at.wz + 5) : (at as WorldPoint));
        await s.run(1.2, () => { lays(p); w.look(); });
        p.goes = null;
      }
      w.notes('brought', brought);
    },
  },
  {
    what: 'seven minutes at home, seen from before the way in', who: 'nestmates',
    async play(w, v) {
      const s = new Some(true, 0), p = await s.join('p-anna', { settings: HOME, at: outside(9 + v * 3) });
      w.on(p);
      await s.run(420, w.look);
    },
  },
  {
    what: 'bring a worm home, seen from before the way in', who: 'nestmates',
    async play(w, v) {
      const s = new Some(true, 0), p = await s.join('p-anna', { settings: HOME, at: outside(6) }), far = 55 + v * 20;
      await s.run(5);
      p.harvest = deadWorm(p, mouth.at.x + mouth.out.x * far, mouth.at.z + mouth.out.z * far);
      w.on(p);
      let brought = 0;
      p.link.happenings.on('delivered', ({ thing }) => { if (thing.startsWith('m:')) brought += 1; });
      await s.run(240, () => { lays(p); w.look(); });
      w.notes('brought', brought);
    },
  },
  {
    // Right in the doorway, where all of them have to get past her.
    what: 'bring a worm home while she stands in the doorway', who: 'nestmates',
    async play(w, v) {
      const s = new Some(true, 0), p = await s.join('p-anna', { settings: HOME, at: outside(2.6) }), far = 55 + v * 20;
      await s.run(3);
      p.pace = 2;
      await to(s, p, outside(0.4), () => undefined, 1.6, 4);
      p.goes = null;
      p.harvest = deadWorm(p, mouth.at.x + mouth.out.x * far, mouth.at.z + mouth.out.z * far);
      w.on(p);
      let brought = 0;
      p.link.happenings.on('delivered', ({ thing }) => { if (thing.startsWith('m:')) brought += 1; });
      await s.run(240, () => { lays(p); w.look(); });
      w.notes('brought', brought);
    },
  },
  {
    what: 'are called to where nothing is', who: 'nestmates',
    async play(w, v) {
      const s = new Some(true, 0), p = await s.join('p-anna', { settings: HOME, at: offHome(60 - v * 15, 30 + v * 20) });
      await s.run(40);
      w.on(p);
      const came = new Map<string, number>();
      let t = 0;
      p.link.mates.call(v3(p.her.at.wx, p.her.height, p.her.at.wz), '');
      await s.run(100, () => {
        w.look();
        t += DT;
        for (const d of p.colony.ants()) if (!came.has(d.id) && apart(d.pose, p.her) < 7) came.set(d.id, t);
      });
      const all = [...came.values()].sort((a, b) => a - b);
      w.notes('came', all.length);
      w.notes('firstAfter', all[0] ?? 100);
      w.notes('lastAfter', all.at(-1) ?? 100);
    },
  },
  {
    what: 'come along when she says so', who: 'nestmates',
    async play(w, v) {
      const s = new Some(true, 0), p = await s.join('p-anna', { settings: HOME, at: offHome(40, 20) });
      await s.run(4 + v * 9);
      p.link.order({ who: 'colony', order: 'follow', far: 'normal' });
      await s.run(25);
      w.on(p);
      for (const at of [offHome(120, 60), offHome(90, -30), offHome(40, 40)]) { p.pace = MARCH; await to(s, p, at, w.look, 3, 30); await stops(s, p, 6, w.look); }
    },
  },
];

const [name = '', count = '3', only = ''] = process.argv.slice(2), rows: Row[] = [];
for (const { what, who, play } of minutes) {
  if (only !== '' && !what.includes(only)) continue;
  const w = new Watch(who);
  for (let v = 0; v < Number(count); v += 1) await play(w, v);
  rows.push(w.row(what));
  console.log(JSON.stringify(rows.at(-1)));
}
if (only === '') write(`${name === '' ? '' : `${name}-`}ants-minutes`, { study: 'Typical minutes of guardians and nestmates', says: 'What each column means stands in the head of `balance/studies/ants-minutes.ts`. Shares are of the time somebody could see them; `flips`, `back`, `starts` and `jam` are for each minute.', hypothetical: [], battlesPerMatchup: null }, { minutes: rows });
