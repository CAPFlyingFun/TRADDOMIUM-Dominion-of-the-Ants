/**
 * HER EARS IN THE WORLD: what joins the game to its sounds. Once a frame it is handed what the world knows anyway (her body, who is near, what she holds), asks
 * `happens.ts` what of that is to be heard, `ear.ts` how it reaches her, and gives that to `Fx.ts` to play. A few times a second it looks at who else is about.
 * And it listens to what the host says happened, and to the one call anybody can make (`calls.ts`).
 *
 * `World.ts` is the only one that knows it. Nothing here changes anything in the game.
 */
import type { CreatureState } from '../../engine/creatures/state';
import type { AntBody } from '../ants/body';
import { cockpit } from '../controls/cockpit';
import table from '../data/sfx.json';
import type { Moved } from '../hunters/contract';
import { inCrop } from '../life/crop';
import type { Happened, Happenings } from '../life/happenings';
import type { Life } from '../life/life';
import type { MySettings } from '../mine';
import type { RemoteAnt } from '../net/link';
import { listenTo, type Fall } from './calls';
import { hear, type Cue, type Ear, type Heard } from './ear';
import { Fx } from './Fx';
import { Crowd, groundOf, jawsOf, landsAs, Moves, ofHappened, STANDS, type Footing, type Ground, type Jaws, type Mover } from './happens';
import { nestAt, NestLife, type NestMix, type NestNow } from './nestSound';
import { VOICES, type SfxId } from './sfx';

const { hears: HEARS, wings: WINGS } = table;

/** A player for these sounds: the world's own, and the one Settings tries them out on. */
export const newFx = (volume: number): Fx => new Fx(volume);

/** Her own choices (Settings → Sound, `mine.ts`): how loud, 0..1, whether her own steps are heard, and whether others are. */
export interface HearingWants {
  readonly volume: number;
  readonly footsteps: boolean;
  readonly others: boolean;
}

export const wantsOf = ({ effects, footsteps, othersNear }: Pick<MySettings, 'effects' | 'footsteps' | 'othersNear'>): HearingWants => ({ volume: effects / 100, footsteps, others: othersNear });

export interface HearingOptions {
  readonly me: string;
  readonly life: () => Pick<Life, 'crop'>;
  readonly happenings: Happenings;
  /** Somebody did what she told them to: call what comes back to stop hearing of it. */
  readonly onObeyed: (hear: () => void) => () => void;
  readonly wants: HearingWants;
  /** What it is played on. Left out: a player of its own. */
  readonly fx?: Fx;
}

/** One frame of the world, as far as it can be heard. */
export interface HearFrame {
  readonly body: AntBody;
  readonly flying: boolean;
  /** How fast she rises, cm/s; her length, cm; the fastest she can go as she is, cm/s. */
  readonly climb: number;
  readonly length: number;
  readonly top: number;
  /** Dead, asleep or on her way: nothing of her is heard. */
  readonly still: boolean;
  /** The camera, as three has it: its right hand is where right is. */
  readonly eye: { readonly matrixWorld: { readonly elements: ArrayLike<number> } };
  readonly ants: readonly RemoteAnt[];
  readonly lengthOf: (ant: RemoteAnt) => number;
  /** The wild animals near her, asked a few times a second. */
  readonly insects: () => readonly Readonly<CreatureState>[];
  readonly beasts: () => readonly Moved[];
  /** A web has her. What she has in her jaws, by its name, or ''. What she fights, by its name, or null. */
  readonly caught: boolean;
  readonly carrying: string;
  readonly foe: string | null;
  /** What she has her feet on, asked only when it is needed. */
  readonly footing: () => Footing;
  readonly dt: number;
}

const HAPPENS = ['died', 'struck', 'woke', 'hatched', 'ate', 'drank', 'grew', 'levelled', 'finished'] as const;
/** Seconds between two looks at what she walks on, and the least between two sounds of eating or of her reserve. */
const LOOKS = 0.25, CHEWS = 0.35, GULPS = 0.6;

export class Hearing {
  readonly fx: Fx;
  private readonly moves = new Moves();
  private readonly crowd = new Crowd();
  private readonly nestLife = new NestLife();
  private readonly cues: Cue[] = [];
  private readonly heard: Heard[] = [];
  private readonly movers: Mover[] = [];
  private readonly offs: (() => void)[] = [];
  private readonly seen = new Map<string, { x: number; y: number; z: number }>();
  private wants: HearingWants;
  private jaws: Jaws | null = null;
  private ground: Ground = 'soil';
  private looked = Infinity;
  private about = 0;
  private carrying = '';
  private caught = false;
  private crop = -1;
  private chewed = Infinity;
  private gulped = Infinity;
  private ear: Ear = { at: { x: 0, y: 0, z: 0 }, right: { x: 1, z: 0 } };
  private under: NestMix | null = null;
  /** What the frames took here, ms. For a look at the running game. */
  readonly took = { most: 0, sum: 0, frames: 0 };

  constructor(private readonly options: HearingOptions) {
    const { me, happenings, onObeyed, wants } = options;
    this.wants = wants;
    this.fx = options.fx ?? newFx(wants.volume);
    const hears = (h: Happened): void => this.happened(h, me);
    for (const what of HAPPENS) this.offs.push((happenings as { on(what: string, hear: (h: Happened) => void): () => void }).on(what, hears));
    this.offs.push(onObeyed(() => this.sounds('signal')));
    listenTo({ sounds: (id) => this.sounds(id), landed: (fall) => this.landed(fall) });
  }

  set(wants: HearingWants): void {
    this.wants = wants;
    this.fx.setVolume(wants.volume);
  }

  /** A sound of her own, right now. */
  sounds(id: SfxId): void {
    if (this.wants.volume > 0) this.cues.push({ id, gain: 1, rate: 1 });
  }

  /** Something that fell has come to lie (`calls.ts`). */
  landed(fall: Fall): void {
    if (this.wants.volume > 0) this.cues.push(landsAs(fall));
  }

  private happened(h: Happened, me: string): void {
    const id = ofHappened(h, me);
    if (id === null) return;
    // One mouthful after another is a sound of eating now and then, not one for each.
    if (id === 'eat' || id === 'drink') {
      if (this.chewed < CHEWS) return;
      this.chewed = 0;
    }
    this.sounds(id);
  }

  /** Once a frame. */
  frame(f: HearFrame): void {
    const began = performance.now(), { cues, fx, wants, took } = this, { body, dt } = f;
    if (wants.volume <= 0) {
      cues.length = 0;
      return;
    }
    this.chewed += dt;
    this.gulped += dt;
    const e = f.eye.matrixWorld.elements, flat = Math.hypot(e[0], e[2]) || 1, at = { x: body.at.wx, y: body.height, z: body.at.wz };
    this.ear = { at, right: { x: e[0] / flat, z: e[2] / flat } };
    // What she walks on is looked up now and then while she goes, not for every step.
    this.looked += dt;
    if (body.mode === 'surface' && body.speed >= STANDS && this.looked >= LOOKS) {
      this.ground = groundOf(f.footing());
      this.looked = 0;
    }
    const her = { mode: body.mode, flying: f.flying, speed: body.speed, climb: f.climb, length: f.length, top: f.top, ground: this.ground, still: f.still };
    const before = cues.length;
    this.moves.step(her, dt, cues);
    if (!wants.footsteps) for (let i = cues.length - 1; i >= before; i -= 1) if (cues[i].id.startsWith('step')) cues.splice(i, 1);
    const wings = this.moves.wings(her);
    fx.loop('wings', 'wings', wings?.gain ?? 0, wings?.rate ?? 1);
    this.jawsNow(f.foe);
    if (!f.still) {
      // What she lets go of is heard when it touches something, and whoever shows it falling says so (`landed`, from `carry/Loads.ts`).
      if (f.carrying !== this.carrying && f.carrying !== '') cues.push({ id: 'take', gain: 1, rate: 1 });
      if (f.caught && !this.caught) cues.push({ id: 'webHold', gain: 1, rate: 1 });
    }
    this.carrying = f.carrying;
    this.caught = f.caught;
    this.about += dt;
    if (this.about >= HEARS.every) {
      this.reserve();
      if (wants.others) this.others(f, this.about);
      else {
        fx.loop('fly', 'fly', 0);
        fx.loop('flyer', 'wings', 0);
      }
      this.about = 0;
    }
    this.playAll();
    const ms = performance.now() - began;
    took.most = Math.max(took.most, ms);
    took.sum += ms;
    took.frames += 1;
  }

  /**
   * A few times a second (`World.listen`): where she is in a nest, if she is in one. The room's tone, its echo, and what stirs in it by itself are played from
   * here; what comes back says how much of the outside is left, for the beds.
   */
  nest(now: NestNow, dt: number): NestMix {
    const mix = nestAt(now), { fx } = this;
    this.under = mix.tone > 0 ? mix : null;
    if (this.wants.volume <= 0) return mix;
    fx.loop('nest', 'nestTone', mix.tone, mix.deep);
    fx.echo(mix.echo);
    // Scuffling in the tunnels is nestmates: whoever wants to hear no others hears none of it.
    this.nestLife.step(this.wants.others ? mix : { ...mix, stir: 0 }, this.ear.at, dt, this.cues);
    return mix;
  }

  /** What is heard of it, for Settings: `3 of 12 voices, in the nest`. */
  get words(): string {
    const { asked, found } = this.fx.there;
    return `${this.fx.count} of ${VOICES} voices${this.under === null ? '' : ', in the nest'}${asked > 0 && found < asked ? `. ${asked - found} sounds have no file yet` : ''}`;
  }

  /** How often each sound was played, the most voices at once, and what a frame takes here, for a look at the running game. */
  get report(): { readonly played: Readonly<Record<string, number>>; readonly most: number; readonly now: number; readonly ms: number; readonly worst: number; readonly there: Fx['there'] } {
    const { took, fx } = this;
    return { played: Object.fromEntries(fx.played), most: fx.most, now: fx.count, ms: took.frames === 0 ? 0 : took.sum / took.frames, worst: took.most, there: fx.there };
  }

  dispose(): void {
    for (const off of this.offs) off();
    listenTo(null);
    this.fx.dispose();
  }

  private playAll(): void {
    const { cues, heard } = this;
    if (cues.length === 0) return;
    heard.length = 0;
    for (const cue of cues) {
      const h = hear(cue, this.ear);
      if (h !== null) heard.push(h);
    }
    cues.length = 0;
    this.fx.play(heard);
  }

  /** Her jaws, her feelers and her call, by what her buttons show. */
  private jawsNow(foe: string | null): void {
    const { abilities } = cockpit, bite = abilities.now('bite');
    const now: Jaws = { biteLeft: bite.left, biteLanded: bite.landed, grips: abilities.is('grip', 'active'), senses: abilities.is('sense', 'active'), calls: abilities.now('call').landed };
    if (this.jaws !== null) jawsOf(this.jaws, now, foe, this.cues);
    this.jaws = now;
  }

  /** Her reserve stomach: more in it than a moment ago, or less. */
  private reserve(): void {
    const crop = inCrop(this.options.life()), { crop: was } = this;
    this.crop = crop;
    if (was < 0 || Math.abs(crop - was) < 1e-4 || this.gulped < GULPS) return;
    this.gulped = 0;
    this.sounds(crop > was ? 'reserveFill' : 'reserveUse');
  }

  /** Who else is near: the nearest ants and the nearest animals, and what each of them is doing. */
  private others(f: HearFrame, dt: number): void {
    const { movers, seen, ear: { at }, fx } = this, near = (x: number, y: number, z: number): number => Math.hypot(x - at.x, y - at.y, z - at.z);
    movers.length = 0;
    for (const ant of f.ants) {
      const { pose } = ant;
      if (near(pose.at.wx, pose.height, pose.at.wz) > HEARS.about) continue;
      movers.push({ id: ant.id, sort: 'ant', at: { x: pose.at.wx, y: pose.height, z: pose.at.wz }, speed: pose.repose === undefined ? pose.speed : 0, length: f.lengthOf(ant), air: pose.mode === 'air' && pose.falling !== true });
    }
    // A wild one says where it is and not how fast it goes: that is how far it has come since the last look.
    for (const c of f.insects()) {
      if (near(c.at.wx, c.height, c.at.wz) > HEARS.about) continue;
      const was = seen.get(c.id), now = { x: c.at.wx, y: c.height, z: c.at.wz };
      seen.set(c.id, now);
      movers.push({ id: c.id, sort: c.species, at: now, speed: was === undefined || dt <= 0 ? 0 : Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z) / dt, length: c.lengthMm / 10 });
    }
    if (seen.size > 300) seen.clear();
    for (const b of f.beasts()) {
      if (near(b.at.wx, b.height, b.at.wz) > HEARS.about) continue;
      movers.push({ id: b.name, sort: b.species, at: { x: b.at.wx, y: b.height, z: b.at.wz }, speed: b.speed, length: 1.2 * b.size, act: b.act });
    }
    // The nearest of them: nobody listens to a crowd one by one.
    if (movers.length > HEARS.most) movers.sort((a, b) => near(a.at.x, a.at.y, a.at.z) - near(b.at.x, b.at.y, b.at.z)).splice(HEARS.most);
    this.crowd.step(movers, at, this.ground, dt, this.cues);
    for (const [key, id, hum, low, high] of [['fly', 'fly', this.crowd.fly, WINGS.fly[0], WINGS.fly[1]], ['flyer', 'wings', this.crowd.flyer, WINGS.low, WINGS.high]] as const) {
      const h = hum === null ? null : hear({ id, gain: 1, rate: 1, at: hum.at }, this.ear);
      fx.loop(key, id, h?.gain ?? 0, low + (high - low) * (hum?.share ?? 0), h?.pan ?? 0, h?.far ?? 0);
    }
  }
}
