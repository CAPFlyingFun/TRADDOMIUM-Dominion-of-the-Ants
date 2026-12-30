/**
 * THE FINE GROUND ROUND THE ANT: nested squares of mesh, each twice as wide and
 * twice as coarse as the one inside it, from a millimetre a step at her feet to
 * a few centimetres two metres out.
 *
 * Every corner of the mesh is `heightAt` at a fixed place on the island. As she
 * walks the squares shift by whole steps, the numbers that are still wanted
 * move along in the array, and only the strip she is walking toward is worked
 * out. So nothing swims, and a step costs a few hundred heights.
 *
 * Toward its rim each square bends its corners onto the next square's coarser
 * lines, and the last one onto the island's big sheet, so there is no crack,
 * no step and no pop.
 */
import * as THREE from 'three';
import { world, type WorldPoint } from '../../engine/world/coords';
import { toLocal } from '../../engine/world/origin';
import { FINEST_QUAD } from '../../engine/terrain/TerrainView';
import { blockOf, RIM_BLOCKS, RimHeights, roundTwice, wearRound } from '../../engine/view/blocks';
import type { View } from '../../engine/view/View';
import { HOLES, HOLES_HEAD, type GroundPaint, type GroundStyle } from './paint';
import { WET } from '../settings';
import { GROUND_GLINT, shines } from './shine';

export interface MeshSize {
  /** Steps across each square. A multiple of 4. */
  readonly steps: number;
  /** The finest step, cm. */
  readonly finest: number;
  readonly levels: number;
}

/**
 * A dot of the ground is worked out once for every triangle that touches its block of two by two, so small triangles are
 * dear: with 88 steps a square the phone did 2.5 million dots for 1.1 million that show, and 0.1 million took Joshua's
 * phone 2 ms (2026-12-24). So squares have few steps and there are more of them. Beyond the first, where a step looks
 * longer than it did, the light still falls on every bump: only their outline is coarser.
 */
export const MESH_SIZES: Readonly<Record<'low' | 'medium' | 'high', MeshSize>> = Object.freeze({
  low: { steps: 44, finest: 0.13, levels: 7 },
  medium: { steps: 44, finest: 0.1, levels: 8 },
  high: { steps: 48, finest: 0.075, levels: 8 },
});

/** How many of its cells a square goes on under the next finer one. The two meet corner to edge, and without this the sky shines through between them, a dot here and there. */
const UNDER = 1;
/** What a square's material has to leave out: nothing, a nest's mouths, or all past the circle where the big sheet begins as well. Leaving out makes the chip work out everything behind it too, so only those squares do that have to. */
type Cuts = 'none' | 'mouths' | 'rim';
/** How far from a mouth a square still counts as touching it, cm: its place is known from the frame before. */
const NEAR_MOUTH = 8;

/** Whole squares worked out from nothing in one frame, at most, once she's under way. */
const FULL_PER_FRAME = 1;
/** The mesh holds heights as differences from a level near her; past this it starts again. cm. */
const REFERENCE_DRIFT = 600;

/**
 * The last square settles onto the big sheet between these shares of its
 * radius. The first lies outside the corners of the square within it, which
 * bends onto lines that haven't begun to settle.
 */
const RIM_FROM = 0.87;
const RIM_TO = 0.985;
/** What bumps and the survey between its points may add to the ball a square lies in. cm. */
const SPARE = 40;

interface Level {
  readonly step: number;
  readonly mesh: THREE.Mesh;
  readonly attribute: THREE.BufferAttribute;
  /** Height, then the height on the next coarser lines, for every corner. */
  readonly heights: Float32Array;
  /** Middle, in steps from the island's centre. Always even. */
  cx: number;
  cz: number;
  ready: boolean;
  reference: number;
  hole: number;
  cuts: Cuts;
  /** The survey's height in the middle, at the corners and halfway along the sides, when it was last looked at. */
  readonly rim: RimHeights;
  /** Which writing of its heights the rim was read from. */
  read: number;
  readonly ends: { cx: number; cz: number; known: boolean; low: number; high: number };
}

export class GroundMesh {
  readonly group = new THREE.Group();
  private readonly levels: Level[] = [];
  private readonly side: number;
  /** Index lists: 0..3 with a hole (its place depends on how the squares line up), 4 without. */
  private readonly indices: THREE.BufferAttribute[] = [];
  private readonly materials = new Map<string, THREE.MeshLambertMaterial>();
  private forced: { readonly cuts: Cuts; readonly style: GroundStyle } | null = null;
  private instead: THREE.Material | null = null;
  private readonly slope = { value: [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()] };
  /** The first level drawn; the finer ones rest. */
  private first = 0;
  readonly radius: number;
  /** Heights asked for by the last update: what it cost. */
  asked = 0;
  private readonly probeAt: WorldPoint[] = [];
  private readonly probeWas: number[] = [];

  constructor(
    private readonly size: MeshSize,
    private readonly paint: GroundPaint,
    /** Survey plus bumps: what she walks on. */
    private readonly heightAt: (wx: number, wz: number) => number,
    /** The survey alone. */
    private readonly baseAt: (at: WorldPoint) => number,
    /** What stands on the big sheet and is drawn there by itself: a nest's mound. The rim settles onto that. */
    private readonly moundAt: (wx: number, wz: number) => number = () => 0,
  ) {
    const { steps, finest, levels } = size;
    this.side = steps + 1;
    const last = finest * 2 ** (levels - 1);
    this.radius = (steps / 2 - 2) * last * 0.98;
    const flat = new Float32Array(this.side * this.side * 3);
    for (let row = 0; row < this.side; row += 1) {
      for (let col = 0; col < this.side; col += 1) {
        const o = (row * this.side + col) * 3;
        flat[o] = col - steps / 2;
        flat[o + 2] = row - steps / 2;
      }
    }
    const grid = new THREE.BufferAttribute(flat, 3);
    for (let k = 0; k < 4; k += 1) this.indices.push(this.weave(k & 1, k >> 1));
    this.indices.push(this.weave(-1, -1));

    for (let i = 0; i < levels; i += 1) {
      const step = finest * 2 ** i;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', grid);
      const heights = new Float32Array(this.side * this.side * 2);
      const attribute = new THREE.BufferAttribute(heights, 2);
      attribute.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('aHeight', attribute);
      geometry.setIndex(this.indices[4]);
      // Its true size, so the far picture (`scene/TwoPass.ts`) can skip it: see `encircle`.
      geometry.boundingSphere = new THREE.Sphere();
      const cuts: Cuts = i === levels - 1 ? 'rim' : 'none', mesh = new THREE.Mesh(geometry, this.material(cuts));
      mesh.name = `ground-${i}`;
      mesh.receiveShadow = true;
      mesh.visible = false;
      mesh.renderOrder = i;
      this.group.add(mesh);
      this.levels.push({ step, mesh, attribute, heights, cx: 0, cz: 0, ready: false, reference: 0, hole: 4, cuts, rim: new RimHeights(), read: -1, ends: { cx: 0, cz: 0, known: false, low: 0, high: 0 } });
    }
  }

  private material(wants: Cuts): THREE.Material {
    if (this.instead !== null) return this.instead;
    const { forced } = this, cuts = forced === null || wants === 'rim' ? wants : forced.cuts, style = forced?.style ?? this.paint.style;
    const name = `${cuts}:${style}`, known = this.materials.get(name), last = cuts === 'rim';
    if (known !== undefined) return known;
    // Some way off, where its lines are longer, the ground lies a few millimetres over the wall beside a mouth, and out of a nest one looks in under its
    // edge: without an underside she looked right through it (Joshua, 2026-12-25: "I can see through the terrain a little bit").
    const both = cuts === 'mouths', material = new THREE.MeshLambertMaterial({ fog: true, side: both ? THREE.DoubleSide : THREE.FrontSide });
    material.customProgramCacheKey = () => `dominion:ground:10:${this.size.steps}:${cuts}:${this.paint.keyOf(style)}`;
    const reach = this.size.steps / 2 - 2;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uSlope = this.slope;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          uniform vec2 uCentre;
          uniform vec2 uSlope[3];
          uniform float uCut;
          attribute vec2 aHeight;
          varying vec2 vGroundXZ;
          varying float vWorldY;`)
        .replace('#include <beginnormal_vertex>', `
          float gStep = modelMatrix[0][0];
          vGroundXZ = (modelMatrix * vec4(position, 1.0)).xz - uCentre;
          vec2 gLean = uSlope[0] + uSlope[1] * vGroundXZ.x + uSlope[2] * vGroundXZ.y;
          vec3 objectNormal = normalize(vec3(-gLean.x, 1.0, -gLean.y));`)
        .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = (viewMatrix * vec4(objectNormal, 0.0)).xyz;')
        .replace('#include <begin_vertex>', `
          ${last
    ? `float gBend = smoothstep(${RIM_FROM}, ${RIM_TO}, length(vGroundXZ) / uCut);`
    : `vec2 gFrom = abs(vGroundXZ) / gStep;
          float gBend = clamp((max(gFrom.x, gFrom.y) - ${(reach * 0.72).toFixed(3)}) / ${(reach * 0.27).toFixed(3)}, 0.0, 1.0);`}
          vec3 transformed = vec3(position.x, mix(aHeight.x, aHeight.y, gBend), position.z);
          vWorldY = (modelMatrix * vec4(transformed, 1.0)).y;`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vWorldY;\n${HOLES_HEAD}\n${this.paint.wetHead}`);
      this.paint.patch(shader, style, last);
      shader.fragmentShader = shader.fragmentShader.replace('vec3 toEye = inverseTransformDirection(', `${cuts === 'none' ? '' : `#ifndef WITHOUT_EDGES\n${HOLES}\n#endif\n`}        vec3 toEye = inverseTransformDirection(`);
      if (both) {
        shader.fragmentShader = shader.fragmentShader
          // three turns the normal of an underside round. The paint reckons with the top's, and it is turned round after that.
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (!gl_FrontFacing) normal = -normal;')
          .replace('bool looks = true;', 'if (!gl_FrontFacing) {\n normal = -normal;\n ground.sun = 0.0;\n }\n    bool looks = true;');
      }
      // The same wet look below the tide line as the big sheet has (`engine/terrain/TerrainView.ts`), and what "Wet and shiny" adds to it.
      shader.fragmentShader = shader.fragmentShader.replace('diffuseColor.rgb = ground.colour;', this.paint.wetGround);
      shines(shader, {
        takes: '1.0', soaked: 'max(wetDamp, wetFilm)', rough: 'wetRough', sky: `wetNear * mix( ${WET.soilSky.toFixed(3)}, 1.0, wetFilm )`,
        // The sun's glint on what is only damp is the big sheet's own, so no ring shows where the two meet. The film has its own, small and bright.
        sun: 'wetFilm / shineAll',
        first: `#if NUM_DIR_LIGHTS > 0
          {
            vec3 toSun = directionalLights[ 0 ].direction;
            reflectedLight.indirectDiffuse += directionalLights[ 0 ].color * ( sunShade * ${GROUND_GLINT.spec.toFixed(2)} * max( wetDamp, uWetShine.y * ${WET.rainMost.toFixed(2)} ) * saturate( dot( normal, toSun ) ) * pow( saturate( dot( normal, normalize( toSun + normalize( vViewPosition ) ) ) ), ${GROUND_GLINT.shine.toFixed(1)} ) );
          }
        #endif`,
      });
    };
    this.materials.set(name, material);
    return material;
  }

  /** The paint has another shader now. */
  repaint(): void {
    for (const m of this.materials.values()) m.needsUpdate = true;
  }

  /** The triangles of one square, less the middle where the next finer square lies, but for `UNDER` round it. */
  private weave(holeX: number, holeZ: number): THREE.BufferAttribute {
    const { steps } = this.size;
    const out: number[] = [], blocks: number[][] = Array.from({ length: RIM_BLOCKS }, () => []);
    const from = steps / 4;
    for (let row = 0; row < steps; row += 1) {
      for (let col = 0; col < steps; col += 1) {
        if (holeX >= 0 && col >= from + holeX + UNDER && col < from + holeX + steps / 2 - UNDER && row >= from + holeZ + UNDER && row < from + holeZ + steps / 2 - UNDER) continue;
        const a = row * this.side + col, b = a + 1, c = a + this.side, d = c + 1;
        (holeX < 0 ? out : blocks[blockOf(col, row, steps)]).push(a, c, b, b, c, d);
      }
    }
    return holeX < 0 ? new THREE.BufferAttribute(new Uint16Array(out), 1) : roundTwice(blocks, false);
  }

  /**
   * Follow her. `above` is how high she is over the ground and `speed` how fast
   * she is going over it: from high up, or at speed, the finest squares rest.
   * True when the survey itself has changed under her.
   */
  update(at: WorldPoint, above: number, speed: number): boolean {
    const { levels, size } = this;
    const top = levels.length - 1;
    this.asked = 0;
    let first = 0;
    while (first < top) {
      const half = levels[first].step * size.steps * 0.5;
      // A little slack before a square that is resting is woken again.
      const slack = first < this.first ? 1.25 : 1;
      if (half > above * 0.3 * slack && half > speed * 0.09 * slack) break;
      first += 1;
    }
    this.first = first;
    const changed = this.renewed();

    // Coarsest first when starting from nothing, so there is always something under her.
    let whole = levels[top].ready ? FULL_PER_FRAME : levels.length;
    for (let i = top; i >= first; i -= 1) {
      const l = levels[i];
      const cx = 2 * Math.floor(at.wx / (2 * l.step)), cz = 2 * Math.floor(at.wz / (2 * l.step));
      const dx = cx - l.cx, dz = cz - l.cz;
      const fresh = !l.ready || Math.abs(dx) >= size.steps || Math.abs(dz) >= size.steps || Math.abs(this.baseAt(at) - l.reference) > REFERENCE_DRIFT;
      if (fresh) {
        if (whole <= 0 && i < top) {
          l.ready = false;
          continue;
        }
        whole -= 1;
        l.cx = cx;
        l.cz = cz;
        l.reference = Math.round(this.baseAt(at));
        this.fill(l, 0, size.steps, 0, size.steps, i === top);
        l.ready = true;
        l.attribute.needsUpdate = true;
      } else if (dx !== 0 || dz !== 0) {
        this.shift(l, dx, dz, i === top);
        l.attribute.needsUpdate = true;
      }
    }
    for (let i = 0; i < first; i += 1) levels[i].ready = false;
    this.remember();
    this.place(at, first);
    return changed;
  }

  /** Put every square where it is, and cut each one's hole where the finer one is. */
  private place(at: WorldPoint, first: number): void {
    const { levels } = this;
    // The finest square that is ready, with every coarser one ready too.
    let from = levels.length - 1;
    while (from > first && levels[from - 1].ready) from -= 1;
    levels.forEach((l, i) => {
      l.mesh.visible = i >= from && l.ready;
      if (!l.mesh.visible) return;
      const p = toLocal(world(l.cx * l.step, l.cz * l.step));
      l.mesh.position.set(p.lx, l.reference, p.lz);
      l.mesh.scale.set(l.step, 1, l.step);
      this.encircle(l);
      const inner = levels[i - 1];
      const hole = i === from ? 4 : ((inner.cx / 2 - l.cx) & 1) + 2 * ((inner.cz / 2 - l.cz) & 1);
      if (hole !== l.hole) {
        l.hole = hole;
        wearRound(l.mesh.geometry, this.indices[hole]);
      }
      if (i < levels.length - 1) l.cuts = this.mouthIn(l, i === from ? 0 : inner.step * this.size.steps * 0.5, at) ? 'mouths' : 'none';
      l.mesh.material = this.material(l.cuts);
    });
    // The survey's own slope over the patch, for the light: read at the big sheet's spacing so the two agree.
    const reach = this.radius;
    const [mid, alongX, alongZ] = this.slope.value;
    const here = this.leanAt(at.wx, at.wz), east = this.leanAt(at.wx + reach, at.wz), south = this.leanAt(at.wx, at.wz + reach);
    mid.set(here[0], here[1]);
    alongX.set((east[0] - here[0]) / reach, (east[1] - here[1]) / reach);
    alongZ.set((south[0] - here[0]) / reach, (south[1] - here[1]) / reach);
  }

  /** For having each of its shaders built before it is needed: all squares cut or none, in one of the styles there are, or as it should be. */
  tryOn(look: { readonly cuts: Cuts; readonly style: GroundStyle } | null): void {
    this.forced = look;
    this.wear();
  }

  /** Something else altogether in place of its paint, or that again. To see what the paint takes. */
  wearInstead(material: THREE.Material | null): void {
    this.instead = material;
    this.wear();
  }

  /** It is painted another way than in the frame before, or not for long: what each square wears is changed at once. */
  wear(): void {
    for (const l of this.levels) l.mesh.material = this.material(l.cuts);
  }

  /** Does a mouth of the nest lie on this square, outside the middle `hollow` cm each way that is left to the finer ones? */
  private mouthIn(l: Level, hollow: number, at: WorldPoint): boolean {
    const x = l.cx * l.step - at.wx, z = l.cz * l.step - at.wz, half = l.step * this.size.steps * 0.5;
    return this.paint.mouths.some((m) => {
      const dx = Math.abs(m.x - x), dz = Math.abs(m.z - z), wide = m.radius + NEAR_MOUTH;
      return Math.max(dx, dz) - wide < half && Math.max(dx, dz) + wide > hollow - 2 * l.step;
    });
  }

  /**
   * The ball a square lies in, by which it is known to be out of the picture. A
   * square keeps the level it was begun at for as long as she walks, and the
   * ground may have gone metres down since: the ball goes with the ground.
   */
  private encircle(l: Level): void {
    const half = l.step * this.size.steps * 0.5, { ends } = l;
    if (!ends.known || ends.cx !== l.cx || ends.cz !== l.cz) {
      ends.cx = l.cx;
      ends.cz = l.cz;
      ends.known = true;
      ends.low = Infinity;
      ends.high = -Infinity;
      for (let z = -1; z <= 1; z += 1) {
        for (let x = -1; x <= 1; x += 1) {
          const y = this.baseAt(world(l.cx * l.step + x * half, l.cz * l.step + z * half));
          ends.low = Math.min(ends.low, y);
          ends.high = Math.max(ends.high, y);
        }
      }
    }
    const ball = l.mesh.geometry.boundingSphere as THREE.Sphere;
    ball.center.y = (ends.low + ends.high) / 2 - l.reference;
    // The mesh is stretched sideways by its step, and a ball by the most a mesh is stretched any way.
    ball.radius = (Math.hypot(half * Math.SQRT2, (ends.high - ends.low) / 2) + SPARE) / Math.max(1, l.step);
  }

  private leanAt(wx: number, wz: number): readonly [number, number] {
    const q = FINEST_QUAD;
    return [
      (this.baseAt(world(wx + q, wz)) - this.baseAt(world(wx - q, wz))) / (2 * q),
      (this.baseAt(world(wx, wz + q)) - this.baseAt(world(wx, wz - q))) / (2 * q),
    ];
  }

  /** After a rest, with her somewhere else and none of it in sight yet: the squares she has left well behind are done anew a frame each, and not all moved up at once. */
  wake(at: WorldPoint): void {
    const far = this.size.steps / 8;
    for (const l of this.levels.slice(0, -1)) if (Math.max(Math.abs(at.wx / l.step - l.cx), Math.abs(at.wz / l.step - l.cz)) > far) l.ready = false;
  }

  /** Nothing is left to be worked out where she was at the last `update`. */
  get settled(): boolean {
    return this.levels.every((l, i) => i < this.first || l.ready);
  }

  /** Has a finer piece of the survey come? Then all of it is to be worked out anew. `update` asks, or whoever lets that rest. */
  renewed(): boolean {
    if (!this.surveyMoved()) return false;
    for (const l of this.levels) l.ready = l.ends.known = false;
    this.remember();
    return true;
  }

  /** Has the survey under us changed (a finer piece of it arrived)? */
  private surveyMoved(): boolean {
    for (let i = 0; i < this.probeAt.length; i += 1) if (Math.abs(this.baseAt(this.probeAt[i]) - this.probeWas[i]) > 0.002) return true;
    return false;
  }

  private remember(): void {
    const l = this.levels[this.levels.length - 1];
    const half = l.step * this.size.steps * 0.5;
    const cx = l.cx * l.step, cz = l.cz * l.step;
    if (this.probeAt.length === 5 && this.probeAt[0].wx === cx && this.probeAt[0].wz === cz) {
      this.probeAt.forEach((p, i) => { this.probeWas[i] = this.baseAt(p); });
      return;
    }
    this.probeAt.length = 0;
    this.probeAt.push(world(cx, cz), world(cx - half, cz - half), world(cx + half, cz - half), world(cx - half, cz + half), world(cx + half, cz + half));
    this.probeAt.forEach((p, i) => { this.probeWas[i] = this.baseAt(p); });
  }

  /** Slide a square by whole steps: keep what is still wanted, work out the rest. */
  private shift(l: Level, dx: number, dz: number, last: boolean): void {
    const { side } = this;
    const n = this.size.steps;
    const { heights } = l;
    const keepCols = side - Math.abs(dx);
    const rows = side - Math.abs(dz);
    const fromCol = dx > 0 ? dx : 0, toCol = dx > 0 ? 0 : -dx;
    for (let k = 0; k < rows; k += 1) {
      const to = dz > 0 ? k : side - 1 - k;
      const from = to + dz;
      const a = (from * side + fromCol) * 2;
      heights.copyWithin((to * side + toCol) * 2, a, a + keepCols * 2);
    }
    l.cx += dx;
    l.cz += dz;
    if (dx > 0) this.fill(l, side - dx, n, 0, n, last);
    else if (dx < 0) this.fill(l, 0, -dx - 1, 0, n, last);
    // The rows, less the corner the columns already did.
    const c0 = dx < 0 ? -dx : 0, c1 = dx > 0 ? n - dx : n;
    if (dz > 0) this.fill(l, c0, c1, side - dz, n, last);
    else if (dz < 0) this.fill(l, c0, c1, 0, -dz - 1, last);
  }

  /** Work out the corners from column c0 to c1 and row r0 to r1, both included. */
  private fill(l: Level, c0: number, c1: number, r0: number, r1: number, last: boolean): void {
    const { side } = this;
    const half = this.size.steps / 2;
    const { heights, step, reference } = l;
    for (let row = r0; row <= r1; row += 1) {
      const wz = (l.cz + row - half) * step;
      for (let col = c0; col <= c1; col += 1) {
        const wx = (l.cx + col - half) * step;
        const o = (row * side + col) * 2;
        heights[o] = this.heightAt(wx, wz) - reference;
        if (last) heights[o + 1] = this.sheetAt(wx, wz) + this.moundAt(wx, wz) - reference;
      }
    }
    this.asked += (r1 - r0 + 1) * (c1 - c0 + 1);
    if (last) return;
    // Where this corner would sit on the next square's longer lines.
    const w = side * 2;
    for (let row = Math.max(0, r0 - 1); row <= Math.min(side - 1, r1 + 1); row += 1) {
      for (let col = Math.max(0, c0 - 1); col <= Math.min(side - 1, c1 + 1); col += 1) {
        const o = row * w + col * 2;
        if ((row & 1) === 0) heights[o + 1] = (col & 1) === 0 ? heights[o] : 0.5 * (heights[o - 2] + heights[o + 2]);
        else heights[o + 1] = (col & 1) === 0 ? 0.5 * (heights[o - w] + heights[o + w]) : 0.5 * (heights[o - w + 2] + heights[o + w - 2]);
      }
    }
  }

  /** The big sheet's own surface: flat triangles between points `FINEST_QUAD` apart. */
  private sheetAt(wx: number, wz: number): number {
    const q = FINEST_QUAD;
    const ix = Math.floor(wx / q), iz = Math.floor(wz / q);
    const u = wx / q - ix, v = wz / q - iz;
    const b = this.baseAt(world((ix + 1) * q, iz * q)), c = this.baseAt(world(ix * q, (iz + 1) * q));
    if (u + v <= 1) {
      const a = this.baseAt(world(ix * q, iz * q));
      return a + (b - a) * u + (c - a) * v;
    }
    const d = this.baseAt(world((ix + 1) * q, (iz + 1) * q));
    return d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }

  /** What is drawn at a point, for a test: the finest visible square, bends included. */
  drawnAt(wx: number, wz: number, at: WorldPoint): number {
    const n = this.size.steps;
    for (const l of this.levels) {
      if (!l.mesh.visible) continue;
      const x = wx / l.step - l.cx + n / 2, z = wz / l.step - l.cz + n / 2;
      if (x < 0 || z < 0 || x >= n || z >= n) continue;
      const col = Math.floor(x), row = Math.floor(z);
      const u = x - col, v = z - row;
      const reach = n / 2 - 2;
      const corner = (c: number, r: number): number => {
        const px = (l.cx + c - n / 2) * l.step - at.wx, pz = (l.cz + r - n / 2) * l.step - at.wz;
        let bend: number;
        if (l === this.levels[this.levels.length - 1]) {
          const t = Math.min(1, Math.max(0, (Math.hypot(px, pz) / this.radius - RIM_FROM) / (RIM_TO - RIM_FROM)));
          bend = t * t * (3 - 2 * t);
        } else bend = Math.min(1, Math.max(0, (Math.max(Math.abs(px), Math.abs(pz)) / l.step - reach * 0.72) / (reach * 0.27)));
        const o = (r * this.side + c) * 2;
        return l.heights[o] + (l.heights[o + 1] - l.heights[o]) * bend + l.reference;
      };
      const b = corner(col + 1, row), c = corner(col, row + 1);
      if (u + v <= 1) {
        const a = corner(col, row);
        return a + (b - a) * u + (c - a) * v;
      }
      const d = corner(col + 1, row + 1);
      return d + (c - d) * (1 - u) + (b - d) * (1 - v);
    }
    return NaN;
  }

  /** Before the picture is taken: of each square only the stretch that is in it. */
  look(view: View): void {
    const { eye } = view, { steps } = this.size;
    for (const l of this.levels) {
      if (!l.mesh.visible || l.hole === 4) continue;
      if (l.read !== l.attribute.version) {
        l.read = l.attribute.version;
        l.rim.measure(steps, (corner) => l.heights[corner * 2], 1 + UNDER);
      }
      const { x, y, z } = l.mesh.position, half = (l.step * steps) / 2;
      // Toward its rim a square leans over to the next one's lines, which are never farther off than this.
      if (!l.rim.draw(l.mesh.geometry, view, x - eye.x, y - eye.y, z - eye.z, half, l.step * (1 + UNDER), 1 + half * 0.05)) l.mesh.geometry.setDrawRange(0, 0);
    }
  }

  get triangles(): number {
    let sum = 0;
    for (const l of this.levels) if (l.mesh.visible) sum += this.indices[l.hole].count / (l.hole === 4 ? 3 : 6);
    return sum;
  }

  dispose(): void {
    for (const l of this.levels) l.mesh.geometry.dispose();
    for (const m of this.materials.values()) m.dispose();
    this.group.removeFromParent();
  }
}
