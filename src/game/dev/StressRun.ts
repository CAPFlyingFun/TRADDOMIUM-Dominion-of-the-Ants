/**
 * ONE STRESS TEST: insects of its own, on the real ground around her, more and
 * more of them until the phone gives in.
 *
 * The insects are the engine's: `CreatureSim` thinks and moves for them and
 * `FaunaView` draws them, near ones as the full model, then with fewer and fewer
 * triangles, then in one color, then as a simple shape, with no limit on how many. When to add one and what to write
 * down is `engine/lab/stressTest.ts`. They exist for this run only: the world, the
 * host and anybody else in it never hear of them.
 */
import type * as THREE from 'three';
import type { Assets } from '../../engine/assets/assets';
import { CreatureSim } from '../../engine/creatures/CreatureSim';
import { LAB_SPECIES_TABLE } from '../../engine/creatures/labWorld';
import { CREATURE_SPECIES, unitsOfMm, type CreatureId } from '../../engine/creatures/species';
import type { CreatureWeather } from '../../engine/creatures/world';
import { FaunaView } from '../../engine/fauna/FaunaView';
import { addDetail } from '../../engine/fauna/detail';
import { STRESS_SEED, StressTest, type StressReadout, type StressSample } from '../../engine/lab/stressTest';
import type { WorldPoint } from '../../engine/world/coords';
import type { PlantSource } from '../../engine/world/ecology/resources';
import type { Habitat } from '../../engine/world/habitat';
import type { Normal } from '../../engine/world/heightfield';
import { cellAt, cellKey } from '../../engine/world/objects/cells';
import { lightLikeGround } from '../ants/antModel';
import { INSECT_DETAIL } from '../settings';
import { inCircle, INSECTS, inward, spotFor } from './stressPlace';
import { headline, stressReport, type StressConditions } from './stressReport';
import type { Triangles } from '../scene/triangles';

/** The piece of the world a run stands on. */
export interface StressGround {
  readonly centre: WorldPoint;
  /** The walkable ground, bumps and all: what her own feet use. */
  readonly groundAt: (at: WorldPoint) => number;
  readonly normalAt: (at: WorldPoint) => Normal;
  readonly habitatAt: (at: WorldPoint) => Habitat;
  readonly waterAt: (at: WorldPoint) => number | null;
  readonly plantsOf: (cx: number, cz: number) => readonly PlantSource[] | null;
  readonly weather: () => CreatureWeather;
}

export interface StressRunOptions {
  readonly ground: StressGround;
  readonly rung: string;
  /** Copies of the game's own models (`engine/fauna/insects.ts`), whose shapes and pictures it leaves alone. */
  readonly loadModel: Assets['loadModel'];
  /** How many dots tall one so long comes out so far from the eye, cm. */
  readonly dotsAt?: (length: number, distance: number) => number;
  /** What the last picture was drawn with. */
  readonly triangles?: () => Triangles;
  readonly conditions: StressConditions;
}

/** Steeper than this is a cliff, degrees. */
const CLIFF = 58;
/** The golden angle and its relatives: no two insects in a row face the same way or think at the same moment. */
const TURN = 2.399963, STAGGER = 0.618034;

export class StressRun {
  readonly group: THREE.Group;
  /** The whole report, once the run is over. */
  report = '';
  private readonly test = new StressTest({ species: INSECTS });
  private readonly sim: CreatureSim;
  private readonly view: FaunaView;
  private placed = 0;
  private drawMs = 0;
  /** FPS over the last seconds before the first insect came. */
  private alone = 0;
  /** What a picture took before the first insect came, and what the heaviest one took. */
  private readonly drawn: { alone: Triangles | null; most: Triangles | null } = { alone: null, most: null };
  private note = '';

  constructor(private readonly options: StressRunOptions) {
    const { ground, rung, loadModel } = options;
    // A cell's plants are asked for at every thought, and they stand still.
    const plants = new Map<string, readonly PlantSource[]>();
    this.sim = new CreatureSim({
      world: {
        policy: { predation: 'off' },
        groundAt: ground.groundAt, normalAt: ground.normalAt, habitatAt: ground.habitatAt,
        inBounds: (at, margin) => inCircle(ground.centre, at, margin),
        inwardTarget: (at, distance) => inward(ground.centre, at, distance),
        plantsOf: (cx, cz) => {
          const key = `${cx},${cz}`;
          const known = plants.get(key) ?? ground.plantsOf(cx, cz);
          if (known !== null) plants.set(key, known);
          return known;
        },
        resourcesOf: () => null,
        water: null,
        weather: ground.weather,
        // They take no notice of her. Startled by her they would keep their distance, and the near ones cost the most.
        disturbances: () => [],
      },
      // The table whose limits are the test's own and not a phone's budget for wild animals.
      species: LAB_SPECIES_TABLE, seed: STRESS_SEED, rung, populate: false, now: () => performance.now(),
    });
    this.view = new FaunaView({
      species: LAB_SPECIES_TABLE, rung, groundAt: ground.groundAt,
      loadModel: async (path, standIn) => {
        const model = await loadModel(path, standIn);
        await addDetail(model, INSECT_DETAIL);
        return litLikeGround(model);
      },
      detail: { rule: INSECT_DETAIL, dotsAt: options.dotsAt ?? (() => Infinity) }, shared: true,
    });
    this.view.setUncapped(true);
    this.group = this.view.group;
  }

  /** The models are here. */
  ready(): Promise<void> {
    return this.view.ready();
  }

  begin(): void {
    this.test.start();
  }

  /** No more insects. The report comes once it has settled. */
  stop(note = ''): void {
    if (this.test.running && this.test.readout().ending === null) this.note = note;
    if (this.test.readout().phase !== 'recovery') this.test.stop();
  }

  get readout(): StressReadout {
    return this.test.readout();
  }

  /** The report in one line. */
  get headline(): string {
    return headline(this.test.result());
  }

  /** Once a frame. `rawDt` is what the frame really took; `dt` is what the world was moved on by. */
  update(rawDt: number, dt: number, eye: WorldPoint, eyeHeight: number): void {
    if (!this.test.running) return;
    this.sim.update(this.options.ground.centre, dt);
    const began = performance.now();
    this.view.update(this.sim.creatures(), eye, dt, eyeHeight, rawDt * 1000);
    this.drawMs = performance.now() - began;
    for (const species of this.test.frame(rawDt, this.census())) this.place(species);
    const { drawn } = this, now = this.options.triangles?.() ?? null;
    if (this.placed === 0) {
      this.alone = this.test.readout().fps;
      drawn.alone = now;
    }
    if (now !== null && (drawn.most === null || now.seen + now.shade > drawn.most.seen + drawn.most.shade)) drawn.most = now;
    if (this.test.finished) this.report = stressReport(this.test.result(), this.options.conditions, this.alone, this.note, drawn);
  }

  private census(): StressSample {
    const { textured, solid, procedural, notDrawn, fullBudget, reducedBudget, withinFull, withinReduced, hidden, pastCap, farTier } = this.view.cost;
    const { thinkMs, moveMs, demandMs } = this.sim.cost();
    return {
      rigs: textured, reduced: solid, impostors: procedural, notDrawn, aiMs: thinkMs + moveMs + demandMs, drawMs: this.drawMs,
      rigBudget: fullBudget, reducedBudget, withinFull, withinReduced, hidden, pastCap, farTier,
    };
  }

  private standable(at: WorldPoint): boolean {
    const { ground } = this.options;
    if (ground.waterAt(at) !== null || !Number.isFinite(ground.groundAt(at))) return false;
    const h = ground.habitatAt(at);
    return h.kind !== 'sea' && h.lake < 0.5 && !h.channel && h.slopeDegrees < CLIFF;
  }

  private place(species: CreatureId): void {
    const { ground } = this.options;
    const at = spotFor(ground.centre, this.placed, (p) => this.standable(p));
    if (at === null) {
      this.stop('There was no dry, level ground round her for them to stand on.');
      return;
    }
    const { medium, burrow, flight } = CREATURE_SPECIES[species];
    const n = this.placed;
    let height = ground.groundAt(at);
    if (medium === 'soil' && burrow !== null) height -= unitsOfMm(burrow.underMm) + unitsOfMm(burrow.boreMm) / 2;
    else if (medium === 'air' && flight !== null) height += (unitsOfMm(flight.cruiseMm[0]) + unitsOfMm(flight.cruiseMm[1])) / 2;
    this.sim.spawn({
      id: `stress:${species}:${n}`, species, cellKey: cellKey(cellAt(at)), at, height,
      heading: (n * TURN) % (Math.PI * 2), phase: (n * STAGGER) % 1,
      behaviour: medium === 'soil' ? 'burrow' : medium === 'air' ? 'fly' : 'idle',
      hunger: ((n * 0.37) % 1) * 0.6, fatigue: ((n * 0.23) % 1) * 0.4,
    });
    this.placed += 1;
  }

  dispose(): void {
    this.group.removeFromParent();
    // Each insect's bones are a small picture on the chip, which only its own skeleton knows of.
    this.group.traverse((o) => (o as THREE.SkinnedMesh).skeleton?.dispose());
    this.view.dispose();
  }
}

/** The view copies a model's skins for every insect, and a copy forgets how it is lit. These remember. */
const lit = new WeakSet<THREE.Material>();

function litLikeGround(model: THREE.Object3D): THREE.Object3D {
  model.traverse((o) => {
    const { material } = o as THREE.Mesh;
    if (material === undefined) return;
    for (const m of Array.isArray(material) ? material : [material]) {
      if (lit.has(m)) continue;
      lit.add(m);
      const plain = m.clone.bind(m);
      m.clone = () => {
        const copy = plain();
        lightLikeGround(copy);
        return copy;
      };
    }
  });
  return model;
}
