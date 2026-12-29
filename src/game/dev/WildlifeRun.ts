/**
 * ONE WILDLIFE TEST: "Can this phone hold what the creature sheet asks for, right here?" As many animals as that says live round her for a minute or two (`wildlifeCrowd.ts`), a few at first, then all of them, then more
 * (`wildlifeSteps.ts`), on the real ground.
 *
 * THEY ARE MADE OF THE SAME AS THE WILD ONES: ants, aphids, flies and worms by the engine (`insects/Insects.ts`), spiders and beetles with their own minds and bodies (`hunters/Beasts.ts`). So they think, walk, eat and look about as those
 * do, and are drawn and left alone from as far off. What the game does for its animals it does for these, and what makes those cheaper makes these cheaper.
 *
 * THEY ARE NOBODY'S BUT THIS RUN'S. Their names are seats nobody ever sits in, their book of who is hurt is an empty one of their own, and what they ask of the host nobody hears. For those that hunt she isn't there: nobody is after her
 * while she can't move. It is a dry day for them whatever the weather, so that two runs can be compared.
 */
import * as THREE from 'three';
import { drawLengthMm } from '../../engine/creatures/population';
import { CREATURE_SPECIES, unitsOfMm, type CreatureId, type CreatureSpecies } from '../../engine/creatures/species';
import type { CreatureWeather } from '../../engine/creatures/world';
import type { WorldPoint } from '../../engine/world/coords';
import { cellAt, cellKey } from '../../engine/world/objects/cells';
import { WORLD_SEED } from '../../engine/world/objects/seed';
import type { AntBody } from '../ants/body';
import { bodyLength } from '../ants/kinds';
import type { Beasts, BeastsOptions } from '../hunters/Beasts';
import { KINDS } from '../hunters/kinds';
import type { HunterSeat } from '../hunters/mind/contract';
import type { Insects, InsectsOptions } from '../insects/Insects';
import { onNest, WILD } from '../insects/wild';
import { insectName } from '../life/names';
import type { WorldLink } from '../net/link';
import type { Triangles } from '../scene/triangles';
import { beingOf } from '../wild/being';
import { statsOf } from '../wild/numbers';
import { Wilds } from '../wild/Wilds';
import type { BenchRun } from './StressBench';
import { STAGGER, TURN } from './StressRun';
import { spotFor, standable, type Stood } from './stressPlace';
import { crowdOf, ROUND_HER, type StandIn } from './wildlifeCrowd';
import { wildlifeHead, wildlifeHeadline, wildlifeMeans, wildlifeProgress, wildlifeTable, type WildlifeConditions } from './wildlifeReport';
import { WildlifeSteps } from './wildlifeSteps';

export interface WildlifeRunOptions {
  readonly centre: WorldPoint;
  readonly her: AntBody;
  readonly settings: WorldLink['settings'];
  readonly ground: Stood;
  /** Where no animal goes. */
  readonly nest: InsectsOptions['nest'];
  /** Animals like the wild ones, but only those that are put there. */
  readonly insects: (more: Pick<InsectsOptions, 'only' | 'now' | 'weather' | 'bump'>) => Insects;
  readonly beasts: (more: Pick<BeastsOptions, 'link' | 'seats' | 'bodyOf' | 'strikes'>) => Beasts;
  /** How many the place asks for. */
  readonly asks: number;
  /** What the game's own code took in the last frame, ms, and what was in its picture. */
  readonly took: () => { readonly update: number; readonly draw: number };
  readonly picture: () => Triangles & { readonly draws: number };
  /** Something so long, cm, is in the picture there, and big enough on it to be made out. */
  readonly shows: (at: WorldPoint, height: number, length: number) => boolean;
  readonly conditions: WildlifeConditions;
}

/** The engine draws and thinks for no more of a kind than this, and there are never as many. */
const ROOM = 1000;
/** m. There are no wild ants in the game yet. So near one has to be to think, and to move in every frame: between the aphid, which is half as long, and the fly, which is twice (`data/insects.json`). */
const ANT = { nearM: 3, fullM: 2 };
/** s. A worm that is up stays there for as long as it all lasts: those it stands for mostly live on the ground. */
const STAYS = 600;
/** Seats nobody has, not even whoever is brought near for trying out (`Beasts.brings`). */
const SEATS = 200;
const DRY_DAY: CreatureWeather = Object.freeze({ rainMmHr: 0, windX: 0, windZ: 0, night: false });
const nobody = (): null => null;

const roomFor = (species: CreatureSpecies, more: Partial<CreatureSpecies['population']> = {}): CreatureSpecies => {
  const { population: p } = species;
  return Object.freeze({ ...species, population: Object.freeze({ ...p, ...more, caps: Object.freeze(Object.fromEntries(Object.keys(p.caps).map((rung) => [rung, ROOM]))) as typeof p.caps }) });
};
/** The engine's four, set as they live in this game. */
const ENGINES: readonly CreatureSpecies[] = [roomFor(CREATURE_SPECIES['worker' as CreatureId], ANT), roomFor(WILD.aphid), roomFor(WILD.earthworm), roomFor(WILD.housefly)];

export class WildlifeRun implements BenchRun {
  readonly group = new THREE.Group();
  report = '';
  shown = '';
  private readonly steps: WildlifeSteps;
  private readonly crowd: readonly StandIn[];
  private readonly insects: Insects;
  private readonly beasts: Beasts;
  private readonly seats: HunterSeat[] = [];
  /** So many of the crowd are there. */
  private there = 0;
  /** What they took in the last frame, ms, how many of them did anything, and how many were in the picture. */
  private readonly last = { think: 0, move: 0, active: 0, inView: 0 };
  private note = '';

  constructor(private readonly options: WildlifeRunOptions) {
    const { asks, conditions: { land }, insects, beasts, settings } = options, wild = new Wilds(), clock = (): number => performance.now();
    this.steps = new WildlifeSteps(asks);
    this.crowd = crowdOf(land, this.steps.most);
    this.insects = insects({ only: ENGINES, now: clock, weather: () => DRY_DAY, bump: nobody });
    this.beasts = beasts({ link: { me: 'her', wild, worldMs: () => 0, settings, ask: nobody }, seats: () => () => this.seats, bodyOf: nobody, strikes: nobody });
    this.group.add(this.insects.group, this.beasts.group);
    this.group.visible = false;
  }

  async ready(): Promise<void> {
    await Promise.all([this.insects.ready(), this.beasts.quarry.ready()]);
  }

  /** The first frames are without any of them. */
  begin(): void {}

  get progress(): string {
    return wildlifeProgress(this.steps, this.last.inView);
  }

  get canStop(): boolean {
    return true;
  }

  get headline(): string {
    return wildlifeHeadline(this.steps);
  }

  get means(): string {
    return wildlifeMeans(this.steps, this.note);
  }

  stop(note = ''): void {
    this.note ||= note;
    this.steps.stop();
    this.ends();
  }

  update(rawDt: number, dt: number, eye: WorldPoint, eyeHeight: number): void {
    const { steps, last, group, options } = this;
    if (steps.over) return;
    const { update, draw } = options.took();
    steps.frame({ seconds: rawDt, code: update + draw, draw, ...last, ...options.picture() });
    if (steps.over) {
      this.ends();
      return;
    }
    const { animals } = steps;
    if (animals > this.there && !this.brings(animals)) return;
    group.visible = animals > 0;
    last.think = last.move = last.active = last.inView = 0;
    if (animals > 0) this.live(dt, eye, eyeHeight);
  }

  private ends(): void {
    const { steps, options: { conditions } } = this;
    this.group.visible = false;
    if (this.report !== '') return;
    this.shown = wildlifeTable(steps, conditions);
    this.report = wildlifeHead(steps, conditions, this.note) + this.shown;
  }

  /** One more moment of their lives. */
  private live(dt: number, eye: WorldPoint, eyeHeight: number): void {
    const { insects, beasts, last, options: { her, settings, shows } } = this, { at, height, speed } = her, began = performance.now();
    insects.update({ passers: [{ at, height, speed, length: bodyLength(her, settings.now) }], eye, eyeHeight, dt });
    beasts.update({ her, isHere: false, folk: [], hangsOn: nobody, standsOn: nobody, light: 1, eye, eyeHeight, dt });
    const all = performance.now() - began;
    last.think = insects.cost.think + beasts.cost.think;
    last.move = Math.max(0, all - last.think);
    for (const m of beasts.about) {
      last.active += 1;
      if (shows(m.at, m.height, KINDS[m.species].long * m.size)) last.inView += 1;
    }
    for (const c of insects.about) {
      if (c.tier === 'far') continue;
      last.active += 1;
      if (shows(c.at, c.height, unitsOfMm(c.lengthMm))) last.inView += 1;
    }
  }

  /** As many as there are to be now. False: there is no room for them. */
  private brings(animals: number): boolean {
    const { centre, ground, nest } = this.options, dry = (p: WorldPoint): boolean => standable(ground, p) && !onNest(nest(), p);
    for (; this.there < animals; this.there += 1) {
      const at = spotFor(centre, this.there, dry, ROUND_HER);
      if (at === null) {
        this.stop('There was no dry, level ground round her for them to stand on.');
        return false;
      }
      this.puts(this.crowd[this.there], this.there, at);
    }
    // As if somebody had gone: then it is asked at once who lives there now.
    this.beasts.minds.leave('');
    return true;
  }

  private puts(body: StandIn, n: number, at: WorldPoint): void {
    const cell = cellAt(at), { ground, settings } = this.options;
    if (body === 'jumping-spider' || body === 'stag-beetle') {
      const name = insectName(body, cell.cx, cell.cz, SEATS + n), who = beingOf(WORLD_SEED, name, 0, settings.now);
      if (who === null) return;
      const { health = 1, stamina = 1, bite = 1 } = statsOf(who);
      this.seats.push({ name, species: body, size: who.size, at, stats: { health, stamina, bite } });
      return;
    }
    const species = CREATURE_SPECIES[body as CreatureId], { flight } = species, phase = (n * STAGGER) % 1, isUp = flight !== null && n % 2 === 0, height = ground.groundAt(at);
    const one = this.insects.puts({
      id: `crowd:${body}:${n}`, species: body as CreatureId, cellKey: cellKey(cell), at, height: isUp ? height + (unitsOfMm(flight.cruiseMm[0]) + unitsOfMm(flight.cruiseMm[1])) / 2 : height, heading: (n * TURN) % (Math.PI * 2), phase,
      lengthMm: drawLengthMm(species, (n * 0.37) % 1), behaviour: body === 'earthworm' ? 'surface' : isUp ? 'fly' : 'idle', hunger: ((n * 0.53) % 1) * 0.6, fatigue: ((n * 0.23) % 1) * 0.4,
    });
    // Nobody is to think in the same frame as all the others.
    one.sinceThink = phase * species.thinkS;
    if (body === 'earthworm') one.behaviourUntilS = STAYS;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.insects.dispose();
    this.beasts.dispose();
  }
}
