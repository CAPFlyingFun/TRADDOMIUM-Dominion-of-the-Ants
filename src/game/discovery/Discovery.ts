/**
 * WHAT SHE HAS DISCOVERED, on three scales that have nothing to do with each other: the parts of the island she has been near,
 * the ground she has seen close to, and the rooms and tunnels she has walked through. All of it follows from where she is, and
 * nothing here is ever sent: it is her own memory, kept on this phone, on the shelf of the character she plays.
 *
 * v0 had one scale, 2 km round a queen, and an ant who walks a few centimetres a second would never have seen that fog move.
 * How far she sees now is in `DISCOVERY` (`settings.ts`).
 *
 * Pure, but for the shelf it is handed.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { Shelf } from '../app/shelf';
import type { Known, NestKnown } from '../map/contract';
import type { NestPlan } from '../nest/plan';
import { isSchool } from '../school/contract';
import { DISCOVERY } from '../settings';
import { TERRITORY_SPAN } from '../world/grid';
import { regionAt, regionOf } from '../world/regions';
import { GroundFog } from './GroundFog';
import { IslandFog } from './IslandFog';
import { NestSense, pieceName, type Learned } from './NestSense';
import { pack, unpack } from './packed';

const KEPT_AS = 'known';
/** Of what is written. A later one than this isn't understood, and she begins anew. */
const VERSION = 1;
/** cm. She has to have moved so far before it is looked at again where she is. */
const STEP = 0.5;
/** No nest has more of anything than this: more is rubbish. */
const MOST = Object.freeze({ nests: 256, rooms: 30, tunnels: 64, pieces: 512 });

/** The nest she is at, as `HomeNest` has it. */
export interface NestHere {
  readonly site: { readonly name: string };
  readonly nest: { readonly at: WorldPoint; readonly base: number; readonly plan: NestPlan };
}

interface Den extends Learned {
  /** Which design it was dug to when she got to know it. Dug to another, it is another nest. */
  readonly design: number;
}

const NOTHING: NestKnown = Object.freeze({ rooms: new Set<number>(), tunnels: new Set<string>(), mouths: new Set<number>() });

export class Discovery implements Known {
  readonly versions = { island: 0, ground: 0, nests: 0 };
  readonly cells = Object.freeze({ island: TERRITORY_SPAN, ground: DISCOVERY.ground.cell });
  private readonly regions = new Set<string>();
  private readonly fog = new IslandFog();
  private readonly near = new GroundFog(DISCOVERY.ground.cell, DISCOVERY.ground.radius, DISCOVERY.ground.squares);
  private readonly dens = new Map<string, Den>();
  private sense: NestSense | null = null;
  /** Where she was when that was last looked at, and in which cells. */
  private x = NaN;
  private y = NaN;
  private z = NaN;
  private square = NaN;
  private cx = NaN;
  private cz = NaN;
  /** There is something that hasn't been written yet, and the seconds since the last time. */
  private unsaved = false;
  private since = 0;

  /** `before`: what is known of her from elsewhere: the regions the host has seen her in, and where she hatched. */
  constructor(private readonly shelf: Shelf, before: { readonly regions?: readonly string[]; readonly home?: WorldPoint } = {}) {
    this.read(shelf.read(KEPT_AS));
    for (const id of before.regions ?? []) if (regionOf(id) !== null) this.regions.add(id);
    if (before.home !== undefined) this.fog.reveal(before.home, DISCOVERY.island);
  }

  region(id: string): boolean {
    return this.regions.has(id);
  }

  island(at: WorldPoint): boolean {
    return this.fog.has(at);
  }

  ground(at: WorldPoint): boolean {
    return this.near.has(at);
  }

  nest(name: string): NestKnown {
    return this.dens.get(name) ?? NOTHING;
  }

  /** Once a frame. While she stands it is a few comparisons, and mostly it is little more when she walks. `nest`: the one that is dug. */
  update({ at, height }: { readonly at: WorldPoint; readonly height: number }, nest: NestHere, dt: number): void {
    this.since += dt;
    if (this.unsaved && this.since > DISCOVERY.every) this.save();
    const { wx, wz } = at, x = wx - this.x, y = height - this.y, z = wz - this.z;
    if (x * x + y * y + z * z < STEP * STEP) return;
    // So far in one frame nobody walks or flies: she was put there, and has seen nothing of what lies between.
    const from = x * x + z * z < DISCOVERY.jump ** 2 ? world(this.x, this.z) : at;
    this.x = wx;
    this.y = height;
    this.z = wz;
    const within = this.lookIn(wx, height, wz, nest);
    // What is over the tutorial anthill she hasn't seen anything of.
    if (isSchool(nest.site.name)) return;
    if (!within) this.lookRound(from, at);
    this.lookAfar(from, at);
  }

  /** What of the nest there is to know here. Is she in it? */
  private lookIn(wx: number, height: number, wz: number, { site: { name }, nest: { at, base, plan } }: NestHere): boolean {
    const x = wx - at.wx, z = wz - at.wz, r = plan.mound.radius;
    if (x * x + z * z > r * r || height - base > plan.mound.height) return false;
    if (this.sense?.plan !== plan) this.sense = new NestSense(plan);
    const old = this.dens.get(name), den: Den = old?.design === plan.design ? old : { design: plan.design, rooms: new Set(), tunnels: new Set(), mouths: new Set() };
    const had = den.rooms.size + den.tunnels.size + den.mouths.size, within = this.sense.look(x, height - base, z, den);
    if (den.rooms.size + den.tunnels.size + den.mouths.size === had) return within;
    this.dens.set(name, den);
    this.versions.nests += 1;
    this.unsaved = true;
    return within;
  }

  /** The ground round her, all along from where she was. Under the ground she sees none of it. */
  private lookRound(from: WorldPoint, to: WorldPoint): void {
    const { near } = this;
    if (near.cellOf(to.wx) === this.cx && near.cellOf(to.wz) === this.cz) return;
    let fresh = false;
    along(from, to, near.cell / 2, (wx, wz) => {
      const cx = near.cellOf(wx), cz = near.cellOf(wz);
      if (cx === this.cx && cz === this.cz) return;
      this.cx = cx;
      this.cz = cz;
      fresh = near.reveal(cx, cz) || fresh;
    });
    if (!fresh) return;
    this.versions.ground += 1;
    this.unsaved = true;
  }

  /** The island round her, and which region she is in. */
  private lookAfar(from: WorldPoint, to: WorldPoint): void {
    if (IslandFog.cellOf(to) === this.square) return;
    let fresh = false;
    along(from, to, TERRITORY_SPAN / 2, (wx, wz) => {
      const at = world(wx, wz), square = IslandFog.cellOf(at);
      if (square === this.square) return;
      this.square = square;
      const { id } = regionAt(at);
      fresh = this.fog.reveal(IslandFog.middleOf(at), DISCOVERY.island) || !this.regions.has(id) || fresh;
      this.regions.add(id);
    });
    if (!fresh) return;
    this.versions.island += 1;
    this.unsaved = true;
  }

  /** Write down what is new. By itself that is done every few seconds; whoever puts the game away or leaves it asks for it. */
  save(): void {
    if (!this.unsaved) return;
    this.unsaved = false;
    this.since = 0;
    this.shelf.write(KEPT_AS, {
      v: VERSION, regions: [...this.regions], island: this.fog.write(), ground: { cell: this.near.cell, squares: this.near.write() },
      nests: Object.fromEntries([...this.dens].map(([name, { design, rooms, tunnels, mouths }]) => [name, [design, maskOf(rooms), maskOf(mouths), tunnelsOf(tunnels)]])),
    });
  }

  /** What can't be read is left out, and the rest is taken. */
  private read(raw: unknown): void {
    if (typeof raw !== 'object' || raw === null) return;
    const { v, regions, island, ground, nests } = raw as Record<string, unknown>;
    if (v !== VERSION) return;
    if (Array.isArray(regions)) for (const id of regions as unknown[]) if (typeof id === 'string' && regionOf(id) !== null) this.regions.add(id);
    this.fog.read(island);
    if (typeof ground === 'object' && ground !== null) {
      const { cell, squares } = ground as Record<string, unknown>;
      // In cells of another size it says nothing about these.
      if (cell === this.near.cell) this.near.read(squares);
    }
    if (typeof nests !== 'object' || nests === null) return;
    for (const [name, one] of Object.entries(nests).slice(0, MOST.nests)) {
      if (!Array.isArray(one)) continue;
      const [design, rooms, mouths, tunnels] = one as unknown[];
      if (Number.isInteger(design)) this.dens.set(name, { design: design as number, rooms: fromMask(rooms), mouths: fromMask(mouths), tunnels: fromTunnels(tunnels) });
    }
  }
}

/** Every so many cm from the one to the other, the end always and the start never, unless it is all there is. */
function along(from: WorldPoint, to: WorldPoint, every: number, at: (wx: number, wz: number) => void): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.wx - from.wx, to.wz - from.wz) / every));
  for (let i = 1; i <= steps; i += 1) at(from.wx + ((to.wx - from.wx) * i) / steps, from.wz + ((to.wz - from.wz) * i) / steps);
}

const maskOf = (all: ReadonlySet<number>): number => [...all].reduce((mask, i) => mask | (1 << i), 0);
const fromMask = (raw: unknown): Set<number> => new Set(Number.isInteger(raw) ? Array.from({ length: MOST.rooms }, (_, i) => i).filter((i) => (((raw as number) >> i) & 1) === 1) : []);

/** Its tunnels one after another, each as a grid of its pieces. */
function tunnelsOf(all: ReadonlySet<string>): readonly string[] {
  const out: Uint8Array[] = [];
  for (const name of all) {
    const [t, i] = name.split(':').map(Number);
    while (out.length <= t) out.push(new Uint8Array(MOST.pieces));
    out[t][i] = 1;
  }
  return out.map(pack);
}

function fromTunnels(raw: unknown): Set<string> {
  const out = new Set<string>();
  if (Array.isArray(raw)) raw.slice(0, MOST.tunnels).forEach((text, t) => unpack(text, MOST.pieces)?.forEach((known, i) => {
    if (known === 1) out.add(pieceName(t, i));
  }));
  return out;
}
