/**
 * THE GROUND'S COLOUR, GRAIN AND LIGHT, for the fine ground round the ant and
 * for the island's big sheet beyond it. Both go by the same rules for the same
 * position, so there is no line where one ends and the other begins. This is
 * what they are handed and where it goes in; the shaders themselves are in
 * `paintFast.ts`, and the one before it in `paintOriginal.ts`. Round her the
 * ground is painted once, onto sheets, and read from there (`Sheets.ts`).
 *
 * It reads the pictures in `tiles.ts` exactly as `shape.ts` does, so the light
 * falls on the bumps she walks over. From near to far: grains, crumbs, lumps,
 * patches of sand and litter, then the green of what grows there.
 */
import * as THREE from 'three';
import { world, type WorldPoint } from '../../engine/world/coords';
import { toLocal } from '../../engine/world/origin';
import { RAIN_DARKEN, WET_DARKEN } from '../../engine/terrain/TerrainView';
import { folded, FRONT_GLSL } from '../../engine/sea/front';
import { Contact, CONTACT_WIDTH } from './Contact';
import { SKY_SHARE, nearSunLoop } from './NearShadow';
import { HABITAT_SIDE, HABITAT_STEP, LAYINGS, type GroundShape, type Laying } from './shape';
import { DEPTH_LENGTHS, SPOT, WET } from '../settings';
import type { Vec3 } from '../vec';
import { BOTH_GLSL, CORNER, CORNER_AGAIN, CORNER_HEAD, FAR_GLSL, NEAR_GLSL, SHEETS_GLSL, type GroundPiece } from './paintFast';
import { f, ORDER, PHOTO_NAMES, PHOTOS } from './paintNumbers';
import { ORIGINAL_GLSL } from './paintOriginal';
import { LEVELS_GLSL, noPictures, type PictureUniforms } from './Pictures';
import { Sheets } from './Sheets';
import { LAYER, LAYER_COUNT, TILE_SIDE, tiles } from './tiles';
import { dampGlsl, filmGlsl, FILM_CEILING } from './wet';

/** How the ground is painted: round her once, onto sheets (`new`); all of it anew for every dot of every picture (`each`); or as it was up to v3.0.33. */
export type PaintWay = 'new' | 'each' | 'original';

/**
 * What the fine ground wears: all of it read off the sheets, all of it worked out, one going over to the other, or the
 * original. She walks on the sheets. From higher up more of the ground is close to the eye than they have fine enough, so
 * there it is worked out, as it always was.
 */
export type GroundStyle = 'sheets' | 'each' | 'both' | 'original';
const STYLE_GLSL: Readonly<Record<GroundStyle, string>> = Object.freeze({ sheets: SHEETS_GLSL, each: NEAR_GLSL, both: BOTH_GLSL, original: ORIGINAL_GLSL });

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };

/** A round hole in the ground: from where, how far along, and how wide, measured from her. */
export interface Hole {
  readonly from: Vec3;
  readonly along: Vec3;
  readonly radius: number;
}
/**
 * What the ground has to know of the sea to say where its water ends just now: the swell's own table of waves, as the sea's
 * shader and her feet have it (`engine/world/sea/swell.ts`, `engine/sea/front.ts`).
 */
export interface ShoreSea {
  swellChunk(): string;
  swellUniformChunk(): string;
  reach(): number;
  now(): number;
  centrePhases(wx: number, wz: number): number[];
  readonly ampUniform: { value: number[] };
}

/** The two mouths a nest can have, and a worm's. */
const HOLES_MOST = 3;

export class GroundPaint {
  readonly uniforms: Record<string, THREE.IUniform> = {};
  private readonly lay = ORDER.map(() => new THREE.Vector4());
  private readonly centre = new THREE.Vector2();
  private readonly habitatAt = new THREE.Vector2();
  private readonly her = new THREE.Vector3();
  private readonly standing = new THREE.Vector2(0.7, 28);
  private readonly depthTo = new THREE.Vector2(1, 2);
  private readonly photoLay = PHOTO_NAMES.map(() => new THREE.Vector4());
  private readonly habitat: THREE.DataArrayTexture;
  private readonly pictures: THREE.DataArrayTexture;
  readonly contact = new Contact();
  private readonly contactAt = new THREE.Vector2();
  private readonly holeFrom = Array.from({ length: HOLES_MOST }, () => new THREE.Vector4());
  private readonly holeAlong = Array.from({ length: HOLES_MOST }, () => new THREE.Vector3(0, 1, 0));
  private nestHoles: readonly Hole[] = [];
  private tunnel: Hole | null = null;
  private readonly heap = new THREE.Vector3();
  /** Where the holes are, measured from her, and how far round that they reach, cm. */
  mouths: readonly { readonly x: number; readonly z: number; readonly radius: number }[] = [];
  private way: PaintWay = 'new';
  /** The ground round her, painted. */
  readonly sheets: Sheets;
  /** Where she is. */
  private at: WorldPoint = world(0, 0);
  private less: GroundPiece | null = null;
  private uploaded = -1;
  private sinceUpload = 0;
  /** Her place folded into one stretch of the water's front, and the sea's clock. */
  private readonly seaAt = new THREE.Vector3();
  private readonly seaPhase: { value: number[] } = { value: [] };

  constructor(private readonly shape: GroundShape, photos: PictureUniforms = noPictures(), private readonly sea: ShoreSea | null = null) {
    this.pictures = new THREE.DataArrayTexture(tiles().data, TILE_SIDE, TILE_SIDE, LAYER_COUNT);
    this.pictures.wrapS = this.pictures.wrapT = THREE.RepeatWrapping;
    this.pictures.magFilter = THREE.LinearFilter;
    this.pictures.minFilter = THREE.LinearMipmapLinearFilter;
    this.pictures.generateMipmaps = true;
    this.pictures.anisotropy = 8;
    this.pictures.needsUpdate = true;
    this.habitat = new THREE.DataArrayTexture(shape.map, HABITAT_SIDE, HABITAT_SIDE, 2);
    this.habitat.wrapS = this.habitat.wrapT = THREE.RepeatWrapping;
    this.habitat.magFilter = this.habitat.minFilter = THREE.LinearFilter;
    Object.assign(this.uniforms, photos);
    this.uniforms.uHer = { value: this.her };
    this.uniforms.uDepthTo = { value: this.depthTo };
    this.uniforms.uPhotoLay = { value: this.photoLay };
    this.uniforms.uTiles = { value: this.pictures };
    this.uniforms.uHabitat = { value: this.habitat };
    this.uniforms.uLay = { value: this.lay };
    this.uniforms.uCentre = { value: this.centre };
    this.uniforms.uHabitatAt = { value: this.habitatAt };
    /** The fine ground is drawn inside this circle and the big sheet outside it, cm. 0: the big sheet everywhere. */
    this.uniforms.uCut = { value: 0 };
    this.uniforms.uContact = { value: this.contact.texture };
    this.uniforms.uContactAt = { value: this.contactAt };
    /** How she herself darkens the ground: how much, and how quickly that falls off round her. */
    this.uniforms.uStanding = { value: this.standing };
    this.uniforms.uHoleFrom = { value: this.holeFrom };
    this.uniforms.uHoleAlong = { value: this.holeAlong };
    this.uniforms.uHeap = { value: this.heap };
    this.sheets = new Sheets({ ...this.uniforms });
    Object.assign(this.uniforms, this.sheets.uniforms);
    if (sea !== null) {
      this.seaPhase.value = sea.centrePhases(0, 0);
      Object.assign(this.uniforms, { uSeaAmp: sea.ampUniform, uSeaPhase: this.seaPhase, uSeaAt: { value: this.seaAt } });
    }
  }

  /**
   * The soft dark spot under her. `share`: 1 standing on the ground, 0 well above it. `alone`: her body's length, cm, where
   * no shadow map draws her shade and the spot has to say by itself where she stands; 0 where one does.
   */
  stand(share: number, alone: number): void {
    if (alone > 0) this.standing.set(share * SPOT.dark, 1 / (SPOT.wide * alone) ** 2);
    else this.standing.set(share * 0.7, 28);
  }

  /** Her body's length, cm: the pictures have depth so many of them round her. */
  set length(cm: number) {
    this.depthTo.set(DEPTH_LENGTHS.whole * cm, DEPTH_LENGTHS.none * cm);
  }

  /**
   * Dug-up soil in a heap `radius` cm wide round a place, measured from her, and the round holes in it: from where, how far
   * along, and how wide. The fine ground is left out of those (`HOLES`), by the squares they lie on. Both are nothing by default.
   */
  dug(x: number, z: number, radius: number, holes: readonly Hole[]): void {
    this.heap.set(x, z, radius);
    this.nestHoles = holes;
    this.cutHoles();
  }

  /** One more hole, without a heap: where a worm has gone into the ground. */
  bored(hole: Hole | null): void {
    if (hole === null && this.tunnel === null) return;
    this.tunnel = hole;
    this.cutHoles();
  }

  private cutHoles(): void {
    const holes = this.tunnel === null ? this.nestHoles : [...this.nestHoles, this.tunnel];
    this.mouths = holes.map(({ from, along, radius: wide }) => ({ x: from.x + along.x / 2, z: from.z + along.z / 2, radius: Math.hypot(along.x, along.y, along.z) / 2 + wide }));
    this.holeFrom.forEach((from, i) => {
      const hole = holes[i];
      from.w = hole?.radius ?? 0;
      if (hole === undefined) return;
      from.set(hole.from.x, hole.from.y, hole.from.z, hole.radius);
      this.holeAlong[i].set(hole.along.x, hole.along.y, hole.along.z);
    });
  }

  set cut(radius: number) {
    this.uniforms.uCut.value = radius;
  }

  /** Point everything at the ant. Positions in the shader are measured from her, which keeps them exact. */
  moveTo(at: WorldPoint, height: number): void {
    this.at = world(at.wx, at.wz);
    const here = toLocal(at);
    this.her.set(here.lx, height, here.lz);
    this.centre.set(here.lx, here.lz);
    const put = (into: THREE.Vector4, l: Laying): void => {
      const c = Math.cos(l.turn) / l.size, s = Math.sin(l.turn) / l.size;
      const u = at.wx * c + at.wz * s, v = at.wz * c - at.wx * s;
      into.set(c, s, u - Math.floor(u), v - Math.floor(v));
    };
    ORDER.forEach((name, i) => put(this.lay[i], LAYINGS[name]));
    PHOTO_NAMES.forEach((name, i) => put(this.photoLay[i], PHOTOS[name]));
    this.contact.offset(at.wx, at.wz, this.contactAt);
    const across = HABITAT_SIDE * HABITAT_STEP;
    this.habitatAt.set((at.wx / across) - Math.floor(at.wx / across) + 0.5 / HABITAT_SIDE, (at.wz / across) - Math.floor(at.wz / across) + 0.5 / HABITAT_SIDE);
    this.sinceUpload += 1;
    if (this.shape.filled !== this.uploaded && (this.uploaded < 0 || this.sinceUpload > 12)) {
      this.uploaded = this.shape.filled;
      this.sinceUpload = 0;
      this.habitat.needsUpdate = true;
    }
  }

  /** Which shader what lies beyond the fine ground is painted with, for a material's program key. */
  get shader(): string {
    return this.way === 'original' ? 'original' : 'fast:2';
  }

  /** What the fine ground wears just now. */
  get style(): GroundStyle {
    return this.way === 'new' ? this.sheets.shown : this.way;
  }

  /** All that it may wear while it is painted this way. */
  get styles(): readonly GroundStyle[] {
    return this.way === 'new' ? ['sheets', 'both', 'each'] : [this.way];
  }

  /** The same for the fine ground. */
  keyOf(style: GroundStyle): string {
    return `${style}:2${this.less === null || style === 'original' ? '' : `:${this.less}`}`;
  }

  /** Painted this way from now on. True when that is news: whoever is painted then has to be told. */
  use(way: PaintWay): boolean {
    if (way === this.way) return false;
    this.way = way;
    return true;
  }

  /** Before the picture is taken: what is missing of the ground round her is painted. */
  ahead(gl: THREE.WebGLRenderer, eye: THREE.Vector3): void {
    if (this.way === 'new') this.sheets.draw(gl, this.at, eye.x - this.her.x, eye.z - this.her.z);
  }

  /** Before the picture is taken: where the sea's waves are just now, for the film behind the water's edge. */
  seaNow(): void {
    const { sea, at } = this;
    if (sea === null) return;
    this.seaPhase.value = sea.centrePhases(at.wx, at.wz);
    this.seaAt.set(folded(at.wx), folded(at.wz), sea.now());
  }

  /**
   * How wet a dot of the fine ground is (`wet.ts`), for whoever knows its height as `vWorldY`: goes in place of the line that
   * hands the ground's colour on. Below the tide line it is darker, as it always was. With "Wet and shiny" rain darkens it
   * too, and right behind the water's edge there is a film, which smooths the grains under it.
   */
  get wetGround(): string {
    const { sea } = this, vec = ({ r, g, b }: { readonly r: number; readonly g: number; readonly b: number }): string => `vec3(${r}, ${g}, ${b})`, dark = vec(WET_DARKEN), rained = vec(RAIN_DARKEN);
    return /* glsl */ `
        float wetDamp = ${dampGlsl('vWorldY')}, wetFilm = 0.0, wetRough = ${WET.rough.damp.toFixed(3)}, wetNear = 0.0;
        vec3 wetDark = mix(vec3(1.0), ${dark}, wetDamp);
        if (uWetShine.x > 0.0) {
          // The island's sheet beyond has no mirror, so the fine ground's fades out before it ends.
          wetNear = 1.0 - smoothstep(${WET.ends[0].toFixed(3)} * uCut, ${WET.ends[1].toFixed(3)} * uCut, length(vGroundXZ));
          ${sea === null ? '' : `if (wetNear > 0.0 && vWorldY < ${FILM_CEILING.toFixed(3)} && vWorldY > ${(-WET.film.drowned[1]).toFixed(3)}) {
            // Where the water ends just now: the sea's own sum (engine/sea/front.ts).
            float sw = 0.0;
            vec2 swSlope = vec2(0.0), localXZ = vGroundXZ;
            ${seaNames(sea.swellChunk())}
            float crest = clamp(sw / ${(sea.reach() / 2).toFixed(2)}, -1.0, 1.0);
            vec2 frontXZ = vGroundXZ + uSeaAt.xy;
            ${FRONT_GLSL}
            wetFilm = ${filmGlsl('(vWorldY + front)', 'vWorldY')} * wetNear;
          }`}
          wetRough = mix(mix(${WET.rough.rain.toFixed(3)}, ${WET.rough.damp.toFixed(3)}, wetDamp), ${WET.rough.film.toFixed(3)}, wetFilm);
          wetDark = mix(mix(vec3(1.0), ${rained}, uWetShine.y * ${WET.rainMost.toFixed(3)}), ${dark} * ${WET.deepens.toFixed(3)}, wetDamp) * mix(1.0, ${WET.film.darker.toFixed(3)}, wetFilm);
          // Under the film the grains are under water.
          ground.slope *= 1.0 - ${WET.film.smooths.toFixed(3)} * wetFilm;
          ground.rise *= 1.0 - ${WET.film.smooths.toFixed(3)} * wetFilm;
        }
        diffuseColor.rgb = ground.colour * wetDark;`;
  }

  /** What goes before a shader's `main` for `wetGround`. */
  get wetHead(): string {
    return this.sea === null ? '' : `${seaNames(this.sea.swellUniformChunk())}\nuniform vec3 uSeaAt;`;
  }

  /** Paint the fine ground without one of its pieces, or with twice the work at its corners, to see what that takes. Whoever wears the paint has to be told. */
  leaveOut(piece: GroundPiece | null): void {
    this.less = piece;
  }

  /**
   * Paint a Lambert material's fragments as ground. `inside`: this is the fine ground and so it is painted, or null: it is the big sheet. `rim`: it goes
   * out past the circle the fine ground ends at. Its corners know
   * `vGroundXZ`, `gStep` and `gBend` by the time they come to the fog.
   */
  patch(shader: Shader, inside: GroundStyle | null, rim = inside !== null): void {
    Object.assign(shader.uniforms, this.uniforms);
    const original = inside === null ? this.way === 'original' : inside === 'original', less = inside !== null && !original ? this.less : null;
    if (inside !== null && !original) shader.vertexShader = shader.vertexShader.replace('void main() {', `${CORNER_HEAD}\nvoid main() {`).replace('#include <fog_vertex>', `#include <fog_vertex>\n${CORNER}${less === 'corners' ? CORNER_AGAIN : ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${less === null ? '' : `#define WITHOUT_${less.toUpperCase()}\n`}${original ? ORIGINAL_GLSL : inside !== null ? STYLE_GLSL[inside] : FAR_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float groundOut = dot(vGroundXZ, vGroundXZ);
        ${inside !== null ? less === 'edges' || !rim ? '' : 'if (groundOut > uCut * uCut) discard;' : 'float cutIn = max(uCut - 1.5, 0.0);\n        if (groundOut < cutIn * cutIn) discard;'}
        vec3 toEye = inverseTransformDirection(normalize(vViewPosition), viewMatrix);
        ${LEVELS_GLSL}
        GroundLook ground = paintGround(vGroundXZ, toEye.xz / max(toEye.y, 0.42), length(vViewPosition), ${inside !== null ? 'vec3(0.2)' : 'diffuseColor.rgb'});
        ${inside !== null ? `{
          vec2 mark = vGroundXZ / ${f(CONTACT_WIDTH)} + uContactAt;
          vec2 rim = abs(mark - 0.5) * 2.0;
          float under = texture(uContact, mark).r * (1.0 - smoothstep(0.8, 1.0, max(rim.x, rim.y)));
          under = max(under, uStanding.x * exp(-dot(vGroundXZ, vGroundXZ) * uStanding.y));
          ground.colour *= 1.0 - 0.78 * under;
          ground.sun = 1.0 - 0.35 * under;
        }` : ''}
        diffuseColor.rgb = ground.colour;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 up = inverseTransformDirection(normal, viewMatrix);
          vec2 tilt = -up.xz / max(up.y, 0.15) + ground.slope;
          normal = normalize((viewMatrix * vec4(-tilt.x, 1.0, -tilt.y, 0.0)).xyz);
          ${inside === 'sheets' ? '// The bumps of the pictures are in it already.' : 'if (uPhoto > 0.0) normal = raised(normal, -vViewPosition, ground.rise);'}
        }`)
      .replace('#include <lights_fragment_begin>', nearSunLoop('ground.sun', original ? undefined : inside !== null ? 'few > 0.0' : 'false'))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${SKY_SHARE}`);
    if (less === 'shadows') shader.fragmentShader = shader.fragmentShader.replace('bool looks = true;', 'bool looks = false;');
  }

  dispose(): void {
    this.sheets.dispose();
    this.pictures.dispose();
    this.habitat.dispose();
    this.contact.dispose();
  }
}

/** The sea's shader calls them by other names, which the ground's may have a use for. */
const seaNames = (glsl: string): string => glsl.replace(/uWaveAmp/g, 'uSeaAmp').replace(/uWavePhase/g, 'uSeaPhase').replace(/uTime/g, 'uSeaAt.z');

/** So far out from the edge of a hole the ground crumbles away: this many cm, and no more than such a share of half the hole's width. The wall of what was dug lies right under it there (`UNDER` in `nest/skin.ts`). */
const CRUMBLES = 0.38, NARROW = 0.13;
/** So far out at the most it crumbles away round a hole so wide, cm. */
export const crumbles = (radius: number): number => Math.min(CRUMBLES, NARROW * radius);

/**
 * Leaves out what lies in one of the holes: for whoever knows the height of a point as `vWorldY`.
 *
 * NOTHING OF THE GROUND STANDS OUT OVER A HOLE. Up to v3.0.89 its edge crumbled inward, up to a centimetre and wherever a noise was bright, so that two to three square centimetres of ground stood
 * in every opening of a nest in flecks, with nothing under them (Joshua, 2026-12-29: "is the opening of the nest have an invisible door as some rocks were floating…?").
 */
export const HOLES = /* glsl */ `
        for (int i = 0; i < ${HOLES_MOST}; i++) {
          if (uHoleFrom[i].w == 0.0) continue;
          vec3 from = vec3(vGroundXZ.x, vWorldY, vGroundXZ.y) - uHoleFrom[i].xyz;
          float past = length(from - uHoleAlong[i] * clamp(dot(from, uHoleAlong[i]) / dot(uHoleAlong[i], uHoleAlong[i]), 0.0, 1.0)) - uHoleFrom[i].w, crumbles = min(${f(CRUMBLES)}, ${f(NARROW)} * uHoleFrom[i].w);
          if (past > crumbles) continue;
          if (past < 0.0) discard;
          // Its underside ends there, whole: from under it nobody looks through a crumbled edge.
          if (!gl_FrontFacing) continue;
          // And from above there is no clean line between the ground and what is under it.
          vec4 crumbs = textureLod(uTiles, vec3(from.xz / 2.9, FINE_SOIL), 1.0), clods = textureLod(uTiles, vec3(from.zx / 8.7, MID_SOIL), 1.0);
          if (past < crumbles * smoothstep(0.25, 0.85, 0.55 * crumbs.b + 0.45 * clods.b)) discard;
        }`.replace('FINE_SOIL', f(LAYER.fineSoil)).replace('MID_SOIL', f(LAYER.midSoil));
export const HOLES_HEAD = `uniform vec4 uHoleFrom[${HOLES_MOST}];\nuniform vec3 uHoleAlong[${HOLES_MOST}];`;
