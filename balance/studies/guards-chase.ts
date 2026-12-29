/**
 * DO THEY GET TO HER? `npx vite-node balance/studies/guards-chase.ts [name] [runs] [only]`
 *
 * A Juvenile on the real island with her two Workers and her Major, walked by the game's own code, and one or three who are after her and run past the guardians. She runs for a nest a metre away, or stands.
 * GEOMETRY ONLY: nobody loses any health. What is counted is how often somebody comes so near to her that he could bite, and how many bites that would be, one every 0.6 s and a moment's thought. `alive` lays
 * that beside the game's own numbers: would a Juvenile with all her health have lived through so many bites of a grown one of level 1?
 *
 *   seen     they come from some 12 cm off, from anywhere, and have bitten her before
 *   bitten   the first of them stands at her and has just bitten; the others come from 12 cm off
 *
 *   round    they go for her by the straightest way that nobody bars, look for another as often as somebody can think of it (a player five times a second, an animal ten), and stay with the side they have begun
 *            to go round by. That is as clever as anybody will ever be about it
 *   straight they run straight at her all the time, whatever stands there, as a thumb on a stick does
 *
 * `player`: grown ants in a room of their own phones, each seeing the others a fifth of a second late, as online. `animal`: walked by her own phone, as an animal that attacks will be (step 6).
 *
 * `guardians, walked through` is as it was up to v3.0.81: they stood between the two, and he went right through them.
 *
 * HYPOTHETICAL: players can't bite each other yet, and no animal attacks. That whoever wards somebody off can't be walked through is the game's (`src/game/fight/inTheWay.ts`).
 */
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { reachOf } from '../../src/game/abilities/table';
import type { AntPose } from '../../src/game/ants/body';
import { bodyLength, sprintSpeedOf, type AntKindId } from '../../src/game/ants/kinds';
import { levelAt, RUSH } from '../../src/game/ants/paces';
import { roomFor, type Bar } from '../../src/game/fight/inTheWay';
import { biteOf } from '../../src/game/fight/prey';
import { mostOf } from '../../src/game/life/stats';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { Beast, offHome, QUIET, Some, type Player } from '../../tests/game/guardRig';
import { GUESS } from '../sim/master';
import { rngOf, seedOf, type Rng } from '../sim/rng';
import { write, type Row } from './write';

const FRAME = 1 / 60, NEST = 100, COOLDOWN = 0.6, THINKS = { player: 0.2, animal: 0.1 }, WAYS = [0, 14, -14, 28, -28, 42, -42, 58, -58, 76, -76, 96, -96, 120, -120, 150, -150].map((d) => (d * Math.PI) / 180);
const flat = (a: WorldPoint, b: WorldPoint): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);
type Has = 'nobody' | 'guardians, walked through' | 'guardians, solid';
type How = 'round' | 'straight';
/** Body lengths from the middle of one who stands there: whatever bites past her nearer than this has her in its jaws first. */
const BODY = 0.3;
/** How grown she is: a Juvenile of the first days. */
const YOUNG = 0.3;

/** One who is after her: where he makes for, a few times a second. He thinks of her as standing, and of himself as being so much faster than she is: whoever runs along with her edges round those who do so too. */
class Hunter {
  private thinks = 0;
  private side = 0;
  private pace = 1;
  private ready: number;
  private way: { readonly turn: number; readonly share: number } = { turn: 0, share: 0 };
  first: number | null = null;
  bites = 0;
  /** Those of them that would have to go right through the body of somebody who stands there. */
  through = 0;
  near = 0;

  constructor(readonly length: number, private readonly top: number, private readonly every: number, private readonly rng: Rng, private readonly how: How) { this.ready = rng() * GUESS.reaction.most; }

  /** Which way to go, radians over the ground, and at what pace. */
  goes(me: WorldPoint, her: Pick<AntPose, 'at' | 'forward' | 'speed'>, hers: number, bars: readonly Bar[], dt: number): { readonly turn: number; readonly pace: number } {
    this.pace = Math.min(RUSH, this.pace + dt / 0.3);
    if (this.how === 'straight') return { turn: Math.atan2(her.at.wz - me.wz, her.at.wx - me.wx), pace: this.pace };
    if ((this.thinks -= dt) <= 0) {
      this.thinks = this.every;
      this.way = this.chooses(me, her, hers, bars);
    }
    const { turn, share } = this.way;
    return { turn, pace: Math.min(this.pace, levelAt('worker', share * DEFAULT_SETTINGS.sprintSpeed, DEFAULT_SETTINGS)) };
  }

  private chooses(me: WorldPoint, { at, forward, speed }: Pick<AntPose, 'at' | 'forward' | 'speed'>, hers: number, bars: readonly Bar[]): { readonly turn: number; readonly share: number } {
    const { top, length } = this, gx = forward.x * speed, gz = forward.z * speed, tx = at.wx - me.wx, tz = at.wz - me.wz, far = Math.hypot(tx, tz), straight = Math.atan2(tz, tx);
    // At her he keeps to her side.
    if (far < (length + hers) / 2 + 0.2) return { turn: Math.atan2(gz, gx), share: speed / top };
    let best = this.way, least = Infinity;
    for (const w of WAYS) {
      const x = Math.cos(straight + w), z = Math.sin(straight + w), along = gx * x + gz * z, left = along * along + top * top - gx * gx - gz * gz;
      // So fast he gets on that way against her, and no faster than he can still stop at her. Not at all: she is faster.
      const most = left < 0 ? -1 : Math.sqrt(left) - along, gains = Math.min(most, Math.max(1.5, (far - 0.45) / this.every)), looks = Math.min(far, 2.2);
      let cost = Math.abs(w) - (Math.sign(w) === this.side && this.side !== 0 ? 0.45 : 0) + (gains <= 0.2 ? 6 - gains : 0);
      for (const b of bars) {
        // She herself is where he wants to go.
        if (flat(b.at, at) < 0.01) continue;
        const bx = b.at.wx - me.wx, bz = b.at.wz - me.wz, there = Math.max(0, Math.min(looks, bx * x + bz * z)), off = Math.hypot(bx - x * there, bz - z * there), room = roomFor(length, b.length);
        if (off < room * 1.05) cost += 4 * (1.05 - off / room) + 1.5;
      }
      if (cost >= least) continue;
      least = cost;
      const vx = gx + x * Math.max(0, gains), vz = gz + z * Math.max(0, gains);
      // Too slow for her he runs to where she is going to be.
      best = gains > 0.2 ? { turn: Math.atan2(vz, vx), share: Math.min(1, Math.hypot(vx, vz) / top) } : { turn: Math.atan2(tz + gz * 0.4, tx + gx * 0.4), share: 1 };
      this.side = Math.sign(w);
    }
    return best;
  }

  /** Is she in reach? Then he bites as soon as he can. True: just now. `bars`: whoever stands there. */
  bitesHer(me: WorldPoint, her: WorldPoint, hers: number, bars: readonly Bar[], t: number, dt: number): boolean {
    const isNear = flat(me, her) - (this.length + hers) / 2 <= reachOf('bite', this.length);
    if (isNear) this.near += dt;
    if (!isNear || t < this.ready) return false;
    this.ready = t + COOLDOWN + this.rng() * GUESS.reaction.most;
    this.bites += 1;
    this.first ??= t;
    const x = her.wx - me.wx, z = her.wz - me.wz, long = Math.hypot(x, z);
    if (bars.some((b) => { const bx = b.at.wx - me.wx, bz = b.at.wz - me.wz, there = (bx * x + bz * z) / long; return there > 0 && there < long - 0.01 && flat(b.at, her) > 0.01 && Math.abs(bx * z - bz * x) / long < BODY * b.length; })) this.through += 1;
    return true;
  }
}

interface Told { readonly bites: number; readonly through: number; readonly first: number | null; readonly near: number; readonly seconds: number; readonly ms: number; readonly way: number; readonly view: number }

/** Is one of hers right before her as she goes, and does one stand between the eye and her? As `ants-minutes.ts` has it. */
function bothers({ her, eye, goes, guards }: Player): { readonly way: boolean; readonly view: boolean } {
  let way = false, view = false;
  const ex = her.at.wx - eye.at.wx, ey = her.height + 0.1 - eye.height, ez = her.at.wz - eye.at.wz;
  for (const { body: { at, height } } of guards.doings) {
    const dx = at.wx - her.at.wx, dz = at.wz - her.at.wz, qx = at.wx - eye.at.wx, qy = height + 0.1 - eye.height, qz = at.wz - eye.at.wz, k = (ex * qx + ey * qy + ez * qz) / (ex * ex + ey * ey + ez * ez);
    if (goes !== null) {
      const l = Math.hypot(goes.x, goes.z), ahead = (dx * goes.x + dz * goes.z) / l;
      way ||= Math.abs(height - her.height) < 0.8 && ahead > 0.1 && ahead < 2.5 && Math.abs(dx * goes.z - dz * goes.x) / l < 0.45;
    }
    view ||= k > 0.05 && k < 0.9 && Math.hypot(qx - ex * k, qy - ey * k, qz - ez * k) < 0.35;
  }
  return { way, view };
}

/** Those who are grown come out of a world in which they were. */
const grown = new Map<string, unknown>();
async function world_(many: number, kind: AntKindId): Promise<unknown> {
  const key = `${many}${kind}`;
  if (!grown.has(key)) {
    const s = new Some(false, 1);
    for (let i = 0; i < many; i += 1) await s.join(`p-foe${i}`, { kind, at: offHome(200 + i * 8, 100) });
    await s.run(1);
    grown.set(key, s.saved);
  }
  return grown.get(key);
}

/** One of them, whoever walks him: where he is, how he sees her and those who bar his way, and he goes. */
interface Runner { at(): WorldPoint; sees(): Pick<AntPose, 'at' | 'forward' | 'speed'> | null; bars(): readonly Bar[]; goes(turn: number, pace: number): void; bites(): void }

/** Walked by the phone of a player. */
async function playerAfter(s: Some, anna: Player, id: string, kind: AntKindId, at: WorldPoint, solid: boolean): Promise<Runner> {
  const p = await s.join(id, { at, kind });
  if (!solid) p.bars = () => [];
  return {
    at: () => p.her.at, sees: () => p.link.others().find((o) => o.id === anna.link.me)?.pose ?? null, bars: () => p.bars(), bites: () => s.host.struck(p.link.me, anna.link.me),
    goes: (turn, pace) => { p.goes = pace < 0.2 ? null : { x: Math.cos(turn), z: Math.sin(turn) }; p.pace = pace; },
  };
}

/** Walked by hers, as an animal that attacks will be. */
function animalAfter(anna: Player, id: string, kind: AntKindId, at: WorldPoint, solid: boolean): Runner & { readonly beast: Beast } {
  const beast = new Beast(anna, id, at, kind, solid);
  return { beast, at: () => beast.body.at, sees: () => anna.her, bars: () => beast.bars, bites: () => undefined, goes: (turn, pace) => { beast.turn = pace < 0.2 ? null : turn; beast.pace = pace; } };
}

async function chase(i: number, who: 'player' | 'animal', many: number, kind: AntKindId, she: 'runs' | 'stands', begins: 'seen' | 'bitten', has: Has, how: How = 'round'): Promise<Told> {
  const rng = rngOf(seedOf(`${many}/${kind}/${she}/${begins}`) + Math.imul(i, 2654435761)), s = who === 'player' ? new Some(false, YOUNG, await world_(many, kind)) : new Some(true, YOUNG), settings = has === 'nobody' ? { ...QUIET, guardWorkers: 0, guardMajors: 0 } : QUIET, solid = has === 'guardians, solid';
  const from = offHome(70 + rng() * 60, 30 + rng() * 60), anna = await s.join('p-anna', { at: from, settings }), foes: Runner[] = [], animals: ReturnType<typeof animalAfter>[] = [];
  // She has walked a little and stands: they are where they always are.
  const walked = rng() * Math.PI * 2;
  anna.pace = 3;
  anna.goes = { x: Math.cos(walked), z: Math.sin(walked) };
  await s.run(2.5);
  anna.goes = null;
  await s.run(1.5);
  const home = rng() * Math.PI * 2, nest = world(anna.her.at.wx + Math.cos(home) * NEST, anna.her.at.wz + Math.sin(home) * NEST), length = bodyLength(kind, DEFAULT_SETTINGS), hers = bodyLength(anna.her, DEFAULT_SETTINGS);
  for (let k = 0; k < many; k += 1) {
    const turn = rng() * Math.PI * 2, far = begins === 'bitten' && k === 0 ? 0.85 : GUESS.start.gap + (rng() - 0.5) * GUESS.start.chance, at = world(anna.her.at.wx + Math.cos(turn) * far, anna.her.at.wz + Math.sin(turn) * far);
    if (who === 'player') foes.push(await playerAfter(s, anna, `p-foe${k}`, kind, at, solid));
    else {
      const one = animalAfter(anna, `i:runner:1.1.${k}`, kind, at, solid);
      animals.push(one);
      foes.push(one);
    }
  }
  const hunters = foes.map(() => new Hunter(length, sprintSpeedOf(kind, DEFAULT_SETTINGS), THINKS[who], rng, how));
  if (has !== 'nobody') anna.threats = animals.map(({ beast }) => beast.threat);
  for (const [k, p] of foes.entries()) if (begins === 'seen' || k === 0) p.bites();
  // Named, they stand there for a moment, and hers have seen them. The one who has only just bitten has given nobody any time.
  if (begins === 'seen') await s.run(1.5);
  anna.pace = 1;
  let t = 0;
  // As the phone draws them. In a twentieth of a second she runs farther than they stand from her.
  s.dt = FRAME;
  anna.spent = anna.frames = 0;
  const most = she === 'runs' ? 30 : 10;
  let way = 0, view = 0;
  while (t < most && !(she === 'runs' && flat(anna.her.at, nest) < 1.5)) {
    if (she === 'runs') { anna.pace = Math.min(RUSH, anna.pace + FRAME / 0.3); anna.toward(nest); }
    for (const [k, p] of foes.entries()) {
      const seen = p.sees();
      if (seen === null) continue;
      const { turn, pace } = hunters[k].goes(p.at(), seen, hers, p.bars(), FRAME);
      p.goes(turn, pace);
    }
    for (const { beast } of animals) beast.step(FRAME);
    await s.run(FRAME);
    t += FRAME;
    const is = bothers(anna);
    way += is.way ? FRAME : 0;
    view += is.view ? FRAME : 0;
    for (const [k, p] of foes.entries()) {
      const seen = p.sees();
      if (seen !== null && hunters[k].bitesHer(p.at(), seen.at, hers, p.bars(), t, FRAME)) p.bites();
    }
  }
  const firsts = hunters.flatMap((h) => h.first ?? []);
  return { bites: hunters.reduce((sum, h) => sum + h.bites, 0), through: hunters.reduce((sum, h) => sum + h.through, 0), first: firsts.length === 0 ? null : Math.min(...firsts), near: hunters.reduce((sum, h) => sum + h.near, 0), seconds: t, ms: anna.spent / anna.frames, way: (100 * way) / t, view: (100 * view) / t };
}

const [name = '', count = '24', only = ''] = process.argv.slice(2), runs = Number(count), rows: Row[] = [], mean = (all: readonly number[]): number | null => (all.length === 0 ? null : Number((all.reduce((a, b) => a + b, 0) / all.length).toFixed(2)));
const cells = (['player', 'animal'] as const).flatMap((who) => (['round', 'straight'] as const).flatMap((how) => (['seen', 'bitten'] as const).flatMap((begins) => (['runs', 'stands'] as const).flatMap((she) => (['worker', 'soldier'] as const).flatMap((kind) => [1, 3].map((many) => ({ who, how, begins, she, kind, many })))))));
for (const { who, how, begins, she, kind, many } of cells) for (const has of ['nobody', 'guardians, walked through', 'guardians, solid'] as const) {
  if (only !== '' && !`${who} ${how} ${begins} ${she} ${kind} ${many} ${has}`.match(only)) continue;
  // Nobody sees to it how one goes who has just bitten: it is the beginning that differs there, and once is enough.
  if (how === 'straight' && begins === 'bitten') continue;
  const all: Told[] = [], bears = mostOf({ caste: 'worker', growth: YOUNG, points: {} }, 'health') / biteOf({ kind, growth: 1 });
  for (let i = 0; i < runs; i += 1) all.push(await chase(i, who, many, kind, she, begins, has, how));
  const row = { who, how, begins, she, attackers: many, kind, has, runs, alive: Number(((100 * all.filter((r) => r.bites < bears).length) / runs).toFixed(0)), neverBitten: Number(((100 * all.filter((r) => r.bites === 0).length) / runs).toFixed(0)), bites: mean(all.map((r) => r.bites)), throughSomebody: mean(all.map((r) => r.through)), firstAfter: mean(all.flatMap((r) => r.first ?? [])), secondsAtHer: mean(all.map((r) => r.near)), seconds: mean(all.map((r) => r.seconds)), msAFrame: mean(all.map((r) => r.ms)), inHerWay: mean(all.map((r) => r.way)), beforeTheCamera: mean(all.map((r) => r.view)) };
  rows.push(row);
  console.log(JSON.stringify(row));
}
if (only === '') write(`${name === '' ? '' : `${name}-`}guards-chase`, { study: 'Do they get to her?', says: '`alive`: % of the runs in which so many bites of a grown one of level 1 would have left her alive; `neverBitten`: % of the runs in which nobody came near enough to bite; `bites`: how many there would have been, for all of them together; `throughSomebody`: so many of these would have to go right through the body of a guardian who stands there; `firstAfter`: seconds; `secondsAtHer`: how long somebody was in reach, added up; `inHerWay` and `beforeTheCamera`: % of the time in which one of hers was right before her as she ran, or between her and the camera.', hypothetical: ['players who bite players', 'animals that attack'], battlesPerMatchup: runs }, { chases: rows }, { nestCm: NEST });
