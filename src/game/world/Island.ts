/**
 * THE ISLAND, put together from the engine's parts: ground, sea, sky, weather,
 * plants and small animals. The rest of the game asks it for ground heights and
 * tells it once a frame where the camera is.
 *
 * It draws; it decides nothing about the game. Everything it adds sits in one
 * THREE.Group.
 */
import * as THREE from 'three';
import { assets } from '../../engine/assets/assets';
import { fetchCoarseDem } from '../../engine/assets/demSource';
import { objectRadius } from '../../engine/assets/detailQuality';
import { OpenMeteo } from '../../engine/assets/openMeteo';
import { fetchVeg } from '../../engine/assets/vegSource';
import { WorldObjects } from '../../engine/flora/WorldObjects';
import { LandMirror } from '../../engine/sea/LandMirror';
import { mirrorDrawn, seaInSight } from '../../engine/sea/mirrorEye';
import { OceanView } from '../../engine/sea/OceanView';
import { waterOver } from '../../engine/sea/front';
import { SeaTextures } from '../../engine/sea/SeaTextures';
import { isDue } from '../../engine/sky/flatSky';
import { skyLook } from '../../engine/sky/skyLook';
import { SkyMirror } from '../../engine/sky/SkyMirror';
import { SkyView } from '../../engine/sky/SkyView';
import { TerrainStreamer } from '../../engine/terrain/TerrainStreamer';
import { TerrainView, type TerrainLook } from '../../engine/terrain/TerrainView';
import { local, world, type WorldPoint } from '../../engine/world/coords';
import { decodeCoarse, HD_STEP, HD_TILE_SPAN } from '../../engine/world/dem';
import { repairGrid } from '../../engine/world/demRepair';
import { worldToGeo } from '../../engine/world/geo';
import { HabitatMap } from '../../engine/world/habitat';
import { Heightfield } from '../../engine/world/heightfield';
import { decodeVeg } from '../../engine/world/landcover';
import { rebaseFor, setOrigin, toWorld } from '../../engine/world/origin';
import { WORLD_SEED } from '../../engine/world/objects/seed';
import { SeaSwell } from '../../engine/world/sea/swell';
import { islandChannels } from '../../engine/world/water/islandChannels';
import { LiveWeather } from '../../engine/world/weather/liveWeather';
import { SkyModel } from '../../engine/world/weather/skyModel';
import { heldHourMs, sunPosition } from '../../engine/world/weather/solar';
import type { WeatherNow } from '../../engine/world/weather/weather';
import { cleared } from '../nest/site';
import { seaLevels, SHADOWS, type Drawn, type Level, type Reflections } from '../graphics';
import { seaTier } from '../ground/materials';
import { FAR_LAYER } from '../scene/TwoPass';
import { SEA_MIRROR, SKY_MIRROR_EVERY, WET_SAND } from '../settings';
import { DrawnSky } from './drawnSky';
import { hazy } from './haze';
import { makeSeaGround, type SeaGround } from './seaGround';
import { ShineSky } from './shineSky';

export interface IslandOptions {
  /** How much of it is drawn. It can be changed later (`setGraphics`). */
  readonly graphics: Drawn;
  readonly maxAnisotropy: number;
  /** How the ground is painted up close (`ground/look.ts`). */
  readonly look?: TerrainLook;
  /** 0..1 and a few words, for the loading screen. */
  /** `coming`: bytes there are of a file that isn't all there. */
  readonly onProgress?: (fraction: number, words: string, coming?: number) => void;
}

const HORIZON = 0x9db6c6;
const SEA_NEAR = 2100;

export class Island {
  readonly group = new THREE.Group();
  readonly field: Heightfield;
  readonly habitat: HabitatMap;
  readonly objects: WorldObjects;
  readonly swell: SeaSwell;
  readonly sun: THREE.DirectionalLight;
  readonly skyLight: THREE.HemisphereLight;
  readonly fog = new THREE.Fog(HORIZON, 100, 100_000);
  readonly background = new THREE.Color(HORIZON);
  weather: WeatherNow;
  /** Degrees above the horizon. */
  sunElevation = 45;
  /** The way to the sun, wherever it is, in the drawing frame. */
  get sunWay(): THREE.Vector3 {
    return this.drawnSky.uniforms.uSunDir.value;
  }
  /** How much of the sun comes through the weather: 1 a clear sky, 0 closed over. */
  sunThrough = 1;
  /** Does what is far fade from the eye on, and less higher up (`haze.ts`)? */
  hazy = false;

  /** Is any sea within the near picture's reach? Far from the shore that one skips it. */
  seaNear = true;
  /** Where the far picture begins and the near one ends, cm ahead of the eye: the sea may be in only one of them. */
  readonly seam = { value: new THREE.Vector2(0, 0) };
  private isShown = true;
  private seaAskedAt: WorldPoint | null = null;

  readonly terrain: TerrainView;
  private readonly streamer: TerrainStreamer;
  private readonly seaTextures: SeaTextures;
  private readonly maxAnisotropy: number;
  private sea: { readonly level: Level; readonly reflections: Reflections; readonly view: OceanView };
  /** What the sea mirrors: the sky painted flat, and the land drawn from under the water (`engine/sea/waterLook.ts`). Either is drawn only while it is asked for and some sea is in sight. */
  private readonly skyMirror: SkyMirror;
  private readonly landMirror = new LandMirror({ layer: FAR_LAYER, wide: SEA_MIRROR.wide, least: SEA_MIRROR.least, room: SEA_MIRROR.room });
  private readonly sight = new THREE.Frustum();
  private readonly through = new THREE.Matrix4();
  private readonly ahead = new THREE.Vector3();
  /** Whether any sea may be in the picture, and the frame it was last asked in: the ground is sounded for it, which need not be done for every frame. */
  private seaSeen = { is: false, frame: -Infinity };
  /** What of the mirror the last picture had drawn for it: for whoever measures, and so that what is cut down to the eye's view is left in for its twin while the land is mirrored. */
  mirrored: { readonly sky: boolean; readonly land: boolean } = { sky: false, land: false };
  /** The land is not drawn for the mirror while this is set, to see what drawing it takes (`World.slowParts`). */
  private landHeld = false;
  /** The land's picture is of another place or of nothing, and is drawn for the next frame whatever its turn. */
  private landStale = true;
  private readonly seaGround: SeaGround;
  private readonly sky: SkyView;
  private readonly drawnSky = new DrawnSky();
  /** The sky as wet and polished things show it (`ground/shine.ts`). */
  readonly mirror = new ShineSky(this.drawnSky);
  private readonly source: LiveWeather;

  /** Download the island and get the ground under `start` ready to stand on. */
  static async load(start: WorldPoint, options: IslandOptions): Promise<Island> {
    const say = options.onProgress ?? (() => {});
    say(0, 'Mapping the island');
    const coarseBytes = await fetchCoarseDem({
      onBytes: (got, total) => say(0.45 * Math.min(1, got / (total ?? 2_101_250)), 'Mapping the island', got),
    });
    const vegBytes = await fetchVeg({
      onBytes: (got, total) => say(0.45 + 0.1 * Math.min(1, got / (total ?? 442_380)), 'Finding what grows where', got),
    });
    const island = new Island(coarseBytes, vegBytes, options);
    say(0.6, 'Filling in the ground');
    await island.settle(start);
    say(0.95, 'Growing the plants');
    island.objects.prime(start, island.groundAt(start) + 5);
    return island;
  }

  private constructor(coarseBytes: ArrayBuffer, vegBytes: ArrayBuffer, options: IslandOptions) {
    const coarse = repairGrid(decodeCoarse(coarseBytes)).grid;
    this.field = new Heightfield(coarse);
    const channels = islandChannels(coarse);
    this.habitat = new HabitatMap({ landcover: decodeVeg(vegBytes), coarse, isChannel: channels.isChannel });

    const { graphics } = options;
    const base = import.meta.env.BASE_URL;
    this.maxAnisotropy = options.maxAnisotropy;

    this.sun = new THREE.DirectionalLight(0xfff4e0, 1.15);
    this.sun.position.set(200, 400, 100);
    this.skyLight = new THREE.HemisphereLight(HORIZON, 0x4a4335, 1);
    this.group.add(this.sun, this.sun.target, this.skyLight);

    this.terrain = new TerrainView({ field: this.field, look: options.look });
    this.terrain.setWetness({ shoreTop: WET_SAND.top, shoreFade: WET_SAND.fade, rain: 0 });
    this.streamer = new TerrainStreamer({ field: this.field });
    this.swell = new SeaSwell({ groundAt: (at) => this.field.heightAt(at) });
    this.seaTextures = new SeaTextures({ tier: seaTier(graphics.textures, graphics.water), deviceAnisotropy: options.maxAnisotropy, base });
    this.seaGround = makeSeaGround(this.field, this.streamer);
    this.skyMirror = new SkyMirror(this.drawnSky.flat);
    this.sea = this.seaOf(graphics.water, graphics.reflections);
    this.objects = new WorldObjects({
      field: this.field, habitatAt: (at) => this.habitat.at(at), seed: WORLD_SEED, detail: graphics.foliage, radius: objectRadius(graphics.view), most: 'high', cleared,
    });
    // The drawn sky has no pictures, so no size of them either.
    this.sky = new SkyView({ tier: 'medium', own: this.drawnSky });
    this.sky.bind({ sun: this.sun, hemisphere: this.skyLight, fog: this.fog, background: this.background });
    this.sky.setShadow(SHADOWS[graphics.shadows].island);
    this.group.add(this.terrain.group, this.ocean.group, this.objects.group, this.sky.group);

    this.source = new LiveWeather({ provider: new OpenMeteo(), clock: () => Date.now(), cache: null, fallback: new SkyModel() });
    this.weather = this.source.now();
  }

  get ocean(): OceanView {
    return this.sea.view;
  }

  private seaOf(level: Level, reflections: Reflections): { readonly level: Level; readonly reflections: Reflections; readonly view: OceanView } {
    const { skyMirror, landMirror } = this;
    const mirror = reflections === 'off' ? undefined : { sky: skyMirror.picture, land: reflections === 'land' ? landMirror : undefined, look: SEA_MIRROR };
    return { level, reflections, view: new OceanView({ field: this.seaGround.field, swell: this.swell, textures: this.seaTextures, detail: level, levels: seaLevels(level), seam: this.seam, mirror }) };
  }

  /**
   * What the sea mirrors is drawn here, before the picture of the world is begun (`scene/TwoPass.ts`): the sky painted
   * flat, every few frames, and the land from the eye's twin under the water. `eye` is the far camera, `frame` counts
   * pictures, `width` and `height` are the screen's dots. `under`: she is in a nest, with no island in the picture.
   */
  drawMirrors(gl: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.PerspectiveCamera, frame: number, width: number, height: number): void {
    const { sea: { reflections, view }, skyMirror, landMirror } = this;
    const asked = reflections !== 'off' && this.isShown && eye.position.y > 0;
    const drawn = this.mirrored = mirrorDrawn({ sky: reflections !== 'off', land: reflections === 'land', shown: this.isShown, seaInSight: asked && this.seesSea(eye, frame), over: eye.position.y });
    // The first time it is wanted it is painted at once, whatever the frame.
    if (drawn.sky && (skyMirror.painted === 0 || isDue(frame, SKY_MIRROR_EVERY))) skyMirror.draw(gl);
    if (!drawn.land) {
      // What it showed is of where she was then. Until it is drawn again a sea that comes into sight has the sky alone.
      if (!this.landStale && reflections === 'land') landMirror.blank(gl);
      this.landStale = true;
    }
    if (!drawn.land || this.landHeld) return;
    // Not for every frame either: the picture and its place are kept, and a frame later the water still finds every hill
    // where it stood, since both are of the world and not of the screen. What the eye has turned to since is in its margin.
    if (!this.landStale && !isDue(frame, SEA_MIRROR.every)) return;
    this.landStale = false;
    landMirror.aim(eye, 0);
    landMirror.draw(gl, scene, width, height, [view.group, this.sky.group]);
  }

  /** Whether any sea may be in the picture. Asked anew every few frames, and sooner while there is none. */
  private seesSea(eye: THREE.PerspectiveCamera, frame: number): boolean {
    const { seaSeen, sea: { view }, ahead } = this, since = frame - seaSeen.frame;
    if (since >= 0 && since < (seaSeen.is ? SEA_MIRROR.asked : SEA_MIRROR.askedDry)) return seaSeen.is;
    seaSeen.frame = frame;
    // First the sea's own pieces, which costs nothing: where none of them is in the picture, no sea is.
    seaSeen.is = view.seenIn(this.sight.setFromProjectionMatrix(this.through.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)));
    if (!seaSeen.is) return false;
    eye.getWorldDirection(ahead);
    const at = toWorld(local(eye.position.x, eye.position.z)), { field } = this;
    return seaSeen.is = seaInSight({
      wx: at.wx, wz: at.wz, over: eye.position.y, aheadX: ahead.x, aheadZ: ahead.z, pitch: Math.asin(Math.max(-1, Math.min(1, ahead.y))), halfHigh: (eye.fov * Math.PI) / 360, aspect: eye.aspect, far: eye.far,
      groundAt: (wx, wz) => field.heightAt(world(wx, wz)),
    });
  }

  /** Leave the land out of the sea's mirror from now on, and say how to put it back. The sea then shows the sky where the land stood. */
  withoutLandMirror(gl: THREE.WebGLRenderer): () => void {
    this.landHeld = true;
    this.landMirror.blank(gl);
    return () => {
      this.landHeld = false;
      this.landStale = true;
    };
  }

  /** More or less of the island, while it is being looked at. Only what is set differently is done anew. */
  setGraphics({ textures, shadows, foliage, view, water, reflections }: Drawn): void {
    this.seaTextures.use(seaTier(textures, water), this.maxAnisotropy);
    this.objects.setAmount(foliage, objectRadius(view));
    const { island } = SHADOWS[shadows];
    if (island?.mapSize !== (this.sky.shadow.mapSize || undefined)) this.sky.setShadow(island);
    if (water === this.sea.level && reflections === this.sea.reflections) return;
    this.sea.view.dispose();
    this.sea = this.seaOf(water, reflections);
    this.landStale = true;
    this.seaSeen.frame = -Infinity;
    // A new sea stays out of the picture where the old one was.
    this.sea.view.group.visible = this.isShown;
    this.group.add(this.sea.view.group);
  }

  /** How wet the rain has made the ground, 0..1, for the big sheet, and how much of its colour sand keeps that the sea has soaked (`engine/terrain/wetness.ts`). */
  rained(wet: number, deepens: number): void {
    this.terrain.setWetness({ shoreTop: WET_SAND.top, shoreFade: WET_SAND.fade, rain: wet, deepens });
  }

  /** Ground height, cm above sea level. The survey's own surface, nothing added. */
  groundAt(at: WorldPoint): number {
    return this.field.heightAt(at);
  }

  /** The sea's surface over a point, or null where there is none right now: on a beach it ends at the foam, which comes and goes. */
  waterAt(at: WorldPoint): number | null {
    return waterOver(this.swell, at, -this.field.heightAt(at));
  }

  /** Wait for the detailed ground right around a point, so nobody drops when it arrives. The rest streams in. */
  async settle(at: WorldPoint, timeoutMs = 15_000): Promise<void> {
    setOrigin(at);
    const until = performance.now() + timeoutMs;
    for (;;) {
      this.streamer.update(at);
      if (this.streamer.readyAround(at, HD_TILE_SPAN) || performance.now() > until) return;
      await new Promise((done) => setTimeout(done, 40));
    }
  }

  /** Is the detailed ground right around a point there? */
  readyAt(at: WorldPoint): boolean {
    return this.streamer.readyAround(at, HD_TILE_SPAN);
  }

  /**
   * One frame. `camera` is the FAR camera (`scene/TwoPass.ts`): the sky and the
   * sea size themselves by how far it sees.
   */
  update(eye: WorldPoint, eyeHeight: number, camera: THREE.PerspectiveCamera, hour: number, dt: number): void {
    // The frame everything is drawn in has moved: a picture placed in the one before is no good in this one.
    if (rebaseFor(eye) !== null) this.landStale = true;
    this.streamer.update(eye);
    this.terrain.update(eye);
    this.seaGround.update(eye);
    this.ocean.update(eye, camera.far);
    this.ocean.tick(dt);
    this.lookForSea(eye, eyeHeight);
    this.source.tick(dt);
    if (this.source.dueForRefresh()) void this.source.refresh();
    this.weather = this.source.sample(eye);
    const sun = sunPosition(heldHourMs(Date.now(), hour), worldToGeo(eye));
    this.sunElevation = (sun.elevation * 180) / Math.PI;
    this.drawnSky.update(sun, this.weather, dt);
    const look = skyLook(this.weather, sun);
    this.sunThrough = Math.min(1, Math.max(0, 1 - look.gloom));
    this.sky.update(look, camera);
    // The sky has just set the fog's two distances.
    hazy(this.fog, this.hazy);
    this.keepCasting();
    this.objects.update(eye, eyeHeight);
  }

  /**
   * The sky has the sun stop casting when its shadow is too faint to see, at dusk and under thick cloud. To three that is
   * another shader for everything the sun lights, and a phone stands still for seconds while it builds them all. So the sun
   * goes on casting, only its map isn't drawn, and the shaders don't look at it (`nearSunLoop`).
   */
  private keepCasting(): void {
    const { sun, sky: { shadow: { mapSize, casting } } } = this;
    if (mapSize === 0) return;
    sun.castShadow = true;
    sun.shadow.autoUpdate = casting;
    if (!casting) sun.shadow.intensity = 0;
    // Without any map there is nothing for the shaders to hold on to.
    if (sun.shadow.map === null) sun.shadow.needsUpdate = true;
  }

  private lookForSea(eye: WorldPoint, eyeHeight: number): void {
    if (eyeHeight > SEA_NEAR + 500) {
      this.seaNear = false;
      this.seaAskedAt = null;
      return;
    }
    const was = this.seaAskedAt;
    if (was !== null && Math.hypot(eye.wx - was.wx, eye.wz - was.wz) < 300) return;
    this.seaAskedAt = { ...eye };
    this.seaNear = false;
    // A grid of soundings 14 m apart, the survey's own spacing. A meter of height is left for the waves.
    const far = Math.ceil((SEA_NEAR + 300) / HD_STEP);
    for (let z = -far; z <= far && !this.seaNear; z += 1) {
      for (let x = -far; x <= far && !this.seaNear; x += 1) {
        this.seaNear = this.field.heightAt(world(eye.wx + x * HD_STEP, eye.wz + z * HD_STEP)) < 100;
      }
    }
  }

  /** Leave all of it out of the picture, or put it back: from down in a nest nothing of it is seen. Its lights stay. */
  set shown(on: boolean) {
    this.isShown = on;
    for (const part of [this.terrain.group, this.ocean.group, this.objects.group, this.sky.group]) part.visible = on;
  }

  /** The sky, by itself. */
  get dome(): THREE.Object3D {
    return this.drawnSky.mesh;
  }

  status(): { squares: number; loading: number } {
    const s = this.streamer.status();
    return { squares: s.resident, loading: Math.max(0, s.wanted - s.resident - s.failed) };
  }

  dispose(): void {
    this.streamer.dispose();
    this.terrain.dispose();
    this.ocean.dispose();
    this.seaTextures.dispose();
    this.objects.dispose();
    this.sky.dispose();
    this.skyMirror.dispose();
    this.landMirror.dispose();
    this.mirror.dispose();
    this.drawnSky.dispose();
  }

  /** Models go through the engine's one loader. */
  static readonly loadModel = assets.loadModel;
}
