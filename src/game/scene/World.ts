/**
 * THE PLAYED WORLD: the island, the ground detail, your ant, everybody else's,
 * the camera and the controls, joined together. This is the only file that knows
 * all of them. Each of them knows only its own job.
 *
 * ONE FRAME, IN ORDER: read the thumbs → turn the camera → move the ant → tell
 * the host → place the camera → stream and light the island → draw everyone.
 */
import * as THREE from 'three';
import { assets } from '../../engine/assets/assets';
import { detailFor, objectRadius } from '../../engine/assets/detailQuality';
import { tierFor } from '../../engine/assets/textureQuality';
import { familyReach, OBJECT_FAMILIES } from '../../engine/world/objects/families';
import { local, world as worldPoint } from '../../engine/world/coords';
import { PLANT_FAMILIES, plantSourcesOf } from '../../engine/world/objects/plants';
import { toWorld } from '../../engine/world/origin';
import { InSight } from '../../engine/view/InSight';
import { View } from '../../engine/view/View';
import { fadeBetween, fadeFrom } from '../ants/antFade';
import { AntView, prepareAnt, prepareOthers } from '../ants/AntView';
import { CrowdDetail, fadeReach } from '../ants/crowd';
import { newBody, poseOf, type AntBody } from '../ants/body';
import { ANT_KIND_IDS, ANT_KINDS, bodyLength, sprintSpeedOf, topSpeedOf } from '../ants/kinds';
import { allowedSpeed, levelAt, levelOf, MARCH, RUSH } from '../ants/paces';
import { isFlying, stepAnt } from '../ants/motion';
import { AntCamera } from '../controls/AntCamera';
import { Controls } from '../controls/Controls';
import { Course, STEER_RATE } from '../controls/course';
import { LayoutBox } from '../controls/layout';
import { Pacing } from '../controls/pacing';
import { shareOfPush } from '../controls/thumbs';
import { Hud } from '../controls/Hud';
import { StressBench } from '../dev/StressBench';
import type { StressRunOptions } from '../dev/StressRun';
import { GroundDetail } from '../ground/GroundDetail';
import { GroundLook } from '../ground/look';
import { seaTier, TEXTURE_CHOICES } from '../ground/materials';
import { Pictures } from '../ground/Pictures';
import { CombinedSurface } from '../ground/surface';
import { MineBox } from '../mine';
import type { Identity, RemoteAnt, WorldLink } from '../net/link';
import { SHARPNESS_LEVELS, type SettingId } from '../settings';
import { copy, set, v3 } from '../vec';
import { territoryAt, territoryName } from '../world/grid';
import { Island, type Quality } from '../world/Island';
import { clockText, gameHour } from '../world/time';
import { SpeedBlur } from './SpeedBlur';
import { FrameCount } from './frameCount';
import { dotsFor, sharpnessWords, type Dots } from './sharpness';
import { reachesFar, show, SPLIT, TwoPass } from './TwoPass';

export interface WorldOptions {
  readonly gl: THREE.WebGLRenderer;
  readonly host: HTMLElement;
  readonly ui: HTMLElement;
  readonly identity: Identity;
  readonly link: WorldLink;
  readonly quality: Quality;
  readonly version: string;
  readonly onLeave: () => void;
  readonly onProgress: (fraction: number, words: string) => void;
}

const SKYWARD = v3(0, 1, 0);
/** Milliseconds the loading screen waits for the pictures once everything else is there. */
const PICTURES_WAIT = 4000;

/** How much farther than straight ahead a place in the corner of the picture is, for a camera. */
const corner = (camera: THREE.PerspectiveCamera): number => {
  const up = Math.tan((camera.fov * Math.PI) / 360);
  return Math.hypot(1, up, up * camera.aspect);
};

interface Other {
  readonly view: AntView;
  travelled: number;
}

export class World {
  readonly scene = new THREE.Scene();
  readonly passes: TwoPass;
  readonly body: AntBody;
  private readonly me: AntView;
  private readonly others = new Map<string, Other>();
  /** One of each kind, only to have their skins built with. */
  private readonly samples: AntView[] = [];
  /** How much detail other people's ants get on this phone just now. */
  private readonly crowd = new CrowdDetail();
  private readonly controls: Controls;
  private readonly camera: AntCamera;
  private readonly hud: Hud;
  private readonly detail: GroundDetail;
  private readonly surface: CombinedSurface;
  /** The ground alone: all that stops the camera behind her. What stands on it goes see-through instead. */
  private readonly bare: CombinedSurface;
  private readonly offCorrection: () => void;
  private readonly offMine: () => void;
  private readonly blur: SpeedBlur;
  /** What this player set for herself. */
  private readonly mine: MineBox;
  private readonly layout = new LayoutBox();
  private readonly pacing = new Pacing();
  /** Where a locked ant is headed, whether she was locked last frame, and whether she has flown since she last stood on something. */
  private readonly course = new Course();
  private wasLocked = false;
  private flew = false;
  /** Pictures drawn so far. */
  private drawn = 0;
  /** How she really moved over the last few frames, cm/s, world axes. */
  private readonly going = v3();
  private readonly frames = new FrameCount();
  /** How many dots are drawn, and where. */
  private dots: Dots = { screen: 1, layers: null };
  /** What the camera sees, and what of the plants and the things on the ground is in it. */
  private readonly view = new View();
  private readonly sight = new InSight();
  /** The stress test (`dev/`). Only in her own world: in a room it would be measuring other people. */
  private readonly stress: StressBench | null;
  /** Plant families drawn past the near picture's end. */
  private readonly farPlants: ReadonlySet<string>;

  static async open(options: WorldOptions): Promise<World> {
    options.onProgress(0, 'Finding your colony');
    await options.link.ready;
    // The pictures come along with the island. If they never do, there is still an island.
    const mine = new MineBox();
    const pictures = new Pictures({ gl: options.gl, base: import.meta.env.BASE_URL });
    const dressed = pictures.use(mine.now.textures, mine.now.depth);
    try {
      const look = new GroundLook();
      const island = await Island.load(options.link.spawn, {
        quality: options.quality, maxAnisotropy: options.gl.capabilities.getMaxAnisotropy(), onProgress: options.onProgress, look, sea: seaTier(mine.now.textures, tierFor(options.quality)),
      });
      options.onProgress(0.97, 'Waking your ant');
      await (options.link.status.state === 'solo' ? prepareAnt(options.identity.kind) : prepareOthers());
      await Promise.race([dressed, new Promise((done) => setTimeout(done, PICTURES_WAIT))]);
      pictures.settle();
      return new World(options, island, look, mine, pictures);
    } catch (error) {
      pictures.dispose();
      throw error;
    }
  }

  private constructor(private readonly options: WorldOptions, readonly island: Island, look: GroundLook, mine: MineBox, readonly pictures: Pictures) {
    this.mine = mine;
    this.offMine = mine.onChange((s) => {
      void pictures.use(s.textures, s.depth);
      this.sharpen();
      this.passes.setFov(s.fov);
      island.dressSea(seaTier(s.textures, tierFor(options.quality)));
    });
    const { link, identity } = options;
    this.passes = new TwoPass(options.gl);
    this.passes.setFov(mine.now.fov);
    this.sharpen();
    this.blur = new SpeedBlur(options.gl);
    this.scene.fog = island.fog;
    const radius = objectRadius(detailFor(options.quality));
    // A crown or a boulder sticks out a few metres past where it stands.
    this.farPlants = new Set(OBJECT_FAMILIES.filter((f) => familyReach(f, radius) > SPLIT - 800));
    this.scene.add(island.group);
    this.detail = new GroundDetail({
      baseHeight: (at) => island.groundAt(at), habitatAt: (at) => island.habitat.at(at), quality: options.quality, look, pictures: pictures.uniforms, sun: island.sun,
    });
    this.scene.add(this.detail.group);
    const spot = { wx: 0, wz: 0 } as Parameters<GroundDetail['heightAt']>[0] & { wx: number; wz: number };
    island.objects.layOn((wx, wz) => {
      spot.wx = wx;
      spot.wz = wz;
      return this.detail.heightAt(spot);
    });
    this.surface = new CombinedSurface(this.detail, this.detail, (at) => island.waterAt(at));
    this.bare = new CombinedSurface(this.detail, null, (at) => island.waterAt(at));

    this.body = newBody(identity.kind, link.spawn, this.surface.groundAt(link.spawn));
    this.me = new AntView(identity.kind);
    this.scene.add(this.me.group);
    if (link.status.state !== 'solo') for (const kind of ANT_KIND_IDS) this.samples.push(new AntView(kind, true));

    this.controls = new Controls(options.host, this.mine, this.layout);
    this.camera = new AntCamera(this.passes.near);
    this.hud = new Hud({
      settings: link.settings,
      mine: this.mine,
      layout: this.layout,
      pictures,
      changeSetting: (id, value) => link.requestSettings({ [id as SettingId]: value }),
      onStress: link.status.state === 'solo' ? () => void this.stress?.start() : undefined,
      onLeave: options.onLeave,
      version: options.version,
    });
    options.ui.append(this.hud.element);
    this.stress = link.status.state !== 'solo' ? null : new StressBench({ scene: this.scene, ui: this.hud.element, version: options.version, setUp: () => this.stressHere() });

    this.offCorrection = link.onCorrection((truth) => {
      this.body.at = worldPoint(truth.at.wx, truth.at.wz);
      this.body.height = truth.height;
      copy(this.body.up, truth.up);
      copy(this.body.forward, truth.forward);
      this.body.mode = truth.mode;
    });
  }

  update(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05);
    this.frames.add(rawDt);
    const { link } = this.options;
    const settings = link.settings.now;
    const body = this.body;

    const input = this.controls.read();
    const { locked } = input;
    if (locked && !this.wasLocked) this.course.begin(body, this.camera.ahead, input.lockX, input.lockY);
    this.wasLocked = locked;
    // The camera is the player's own. Only steering brings it round, with her.
    const turn = input.steer * STEER_RATE * dt;
    const seen = this.camera.aim(input, turn);
    const { look, right } = locked ? this.course.update(body, turn, dt) : seen;
    const { wx, wz } = body.at, { height } = body;
    // On her feet the stick's rings make her pace, and which way it points is only a direction. On her wings how far it is pushed is how fast.
    const push = Math.hypot(input.moveX, input.moveY);
    let share: number;
    if (isFlying(body)) {
      share = shareOfPush(push);
      this.pacing.carryOn(Math.min(levelOf(this.mine.now.pace), levelAt(body.kind, body.speed, settings)));
    } else share = this.pacing.step(input.moveX, input.moveY, Math.min(levelOf(this.mine.now.pace), body.spent ? MARCH : RUSH), dt) > 0 ? 1 : 0;
    const out = push > 0 ? share / push : 0;
    stepAnt(body, {
      moveX: input.moveX * out, moveY: input.moveY * out, look, right, pace: this.pacing.level, fly: input.fly, lift: input.lift, jump: input.jump,
    }, this.surface, settings, dt);
    if (dt > 0) {
      const k = 1 - Math.exp(-dt / 0.12);
      const { going } = this;
      set(going, going.x + ((body.at.wx - wx) / dt - going.x) * k, going.y + ((body.height - height) / dt - going.y) * k, going.z + ((body.at.wz - wz) / dt - going.z) * k);
      const most = isFlying(body) ? settings.flightSpeed : sprintSpeedOf(body.kind, settings);
      this.blur.update(body.speed, most, this.mine.now, dt);
    }
    if (locked) this.mindLock(dt);
    this.flew = isFlying(body) || (this.flew && body.mode === 'air');
    const pose = poseOf(body);
    link.update(pose, body.growth);

    const length = bodyLength(body.kind, settings), inTheWay = this.camera.firstPerson ? this.surface : this.bare;
    this.camera.follow(body, length, inTheWay, dt);
    const hour = gameHour(link.worldMs(), settings);
    this.passes.sync();
    this.island.update(body.at, this.passes.near.position.y, this.passes.far, hour, dt);
    // The island may have moved the drawing origin; the camera has to follow it.
    this.camera.follow(body, length, inTheWay, 0);
    this.detail.update(body.at, body.height, dt, length);
    this.passes.lookOut(this.camera.firstPerson);
    this.passes.sync();
    this.detail.clearTheView(this.passes.near, body, length, !this.camera.firstPerson, dt);
    this.pictures.tick(dt);

    this.me.update(body.mode === 'air' && !isFlying(body) ? { ...pose, falling: true } : pose, body.travelled, settings, dt, undefined, this.surface);
    // From behind her own eyes, a wing would fill the picture.
    this.me.group.visible = !this.camera.firstPerson;
    this.drawOthers(link.others(), dt);
    if (this.stress !== null) {
      const { x, y, z } = this.passes.near.position;
      this.stress.update(rawDt, dt, toWorld(local(x, z)), y);
    }

    this.hud.update({
      body, topSpeed: topSpeedOf(body.kind, settings), place: territoryName(territoryAt(body.at)), clock: clockText(hour),
      link: link.status, fps: this.frames.now, slowest: this.frames.slowest, loadingSquares: this.island.status().loading,
    });
  }

  /** What a stress test that starts now stands on, and what it was like there. */
  private stressHere(): StressRunOptions {
    const { island, detail, surface, body, options } = this;
    const { settings } = options.link;
    const textures = TEXTURE_CHOICES.find((c) => c.id === this.pictures.now)?.label ?? '';
    return {
      rung: detailFor(options.quality), loadModel: assets.loadModel,
      ground: {
        centre: worldPoint(body.at.wx, body.at.wz),
        groundAt: (at) => detail.heightAt(at), normalAt: (at) => island.field.normalAt(at), habitatAt: (at) => island.habitat.at(at), waterAt: (at) => surface.waterAt(at),
        plantsOf: (cx, cz) => {
          const grown = island.objects.populationOf({ cx, cz });
          return grown === null ? null : plantSourcesOf(grown, PLANT_FAMILIES);
        },
        weather: () => ({ rainMmHr: island.weather.rainMmHr, windX: island.weather.windX, windZ: island.weather.windZ, night: island.sunElevation < 0 }),
      },
      conditions: {
        version: options.version, when: new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }),
        place: territoryName(territoryAt(body.at)), clock: clockText(gameHour(options.link.worldMs(), settings.now)),
        ant: `${ANT_KINDS[body.kind].name}, ${this.camera.firstPerson ? 'seen through her own eyes' : 'seen from behind'}`,
        graphics: options.quality[0].toUpperCase() + options.quality.slice(1), textures: this.pictures.now === 'original' ? 'Original' : `${textures}, ${this.pictures.sideOf('soil')} pixels, ${Math.round(this.pictures.bytes / 1_048_576)} MB, depth maps ${this.pictures.deep ? 'on' : 'off'}`,
        screen: `${window.innerWidth} × ${window.innerHeight}`, sharpness: sharpnessWords(this.mine.now.sharpness, this.dots),
      },
    };
  }

  /** Everything outside the thumbs that ends a locked run. */
  private mindLock(dt: number): void {
    const { body, controls } = this;
    const { state } = this.options.link.status;
    const settings = this.options.link.settings.now;
    const speed = isFlying(body) ? sprintSpeedOf(body.kind, settings) : allowedSpeed(body.kind, this.pacing.level, body.spent, settings);
    if (state !== 'solo' && state !== 'online') controls.unlock('connection');
    else if (body.mode === 'water') controls.unlock('water');
    else if (this.flew && body.mode === 'surface') controls.unlock('landed');
    else if (controls.lock.stuck(body.at.wx, body.height, body.at.wz, speed, dt)) controls.unlock('stuck');
  }

  render(): void {
    this.markFar();
    if (this.drawn === 2) this.buildThinned();
    this.drawn += 1;
    const toHer = this.camera.firstPerson ? 0 : this.me.group.position.distanceTo(this.passes.near.position);
    this.look(toHer);
    this.passes.render(this.scene, this.island.background, this.dots.layers === null ? null : {
      dots: this.dots.layers, sky: this.island.dome,
      toHer,
      without: (reach) => this.notWithin(reach),
      sea: [...this.island.ocean.sheets.far.pieces, ...this.island.ocean.sheets.near.pieces],
    });
    this.sight.whole();
    if (this.blur.showing) {
      const { body } = this;
      this.blur.draw(this.passes.near, {
        going: this.going, up: body.mode === 'air' ? SKYWARD : body.up,
        above: body.mode === 'air' ? this.passes.near.position.y - this.detail.heightAt(body.at) : null, her: this.me.group.position, length: bodyLength(body.kind, this.options.link.settings.now), seen: !this.camera.firstPerson,
      });
    }
  }

  /** Only what is in the picture is drawn. The rest is still there. */
  private look(toHer: number): void {
    const { island, detail, view, sight, passes: { near } } = this;
    view.look(near);
    const close = this.dots.layers === null ? 0 : (toHer + SHARPNESS_LEVELS.middle.to + SHARPNESS_LEVELS.fade) * corner(near);
    island.terrain.look(view);
    detail.look(view, sight, close);
    sight.cut(island.objects.group, island.objects.work.refreshes, view, close, detail.shades());
  }

  /** Have the chip build the materials that can thin while she is still looking round, or the first leaf in the way would stop the picture for a moment. */
  private buildThinned(): void {
    this.detail.wearThinned(true);
    // And the skins other ants fade in.
    for (const view of this.samples) {
      view.tryOn();
      this.scene.add(view.group);
    }
    this.options.gl.compile(this.scene, this.passes.near);
    for (const view of this.samples.splice(0)) view.dispose();
    this.detail.wearThinned(this.detail.see.on);
  }

  /** As many dots as she asked for and the screen has. */
  private sharpen(): void {
    const { gl } = this.options;
    this.dots = dotsFor(this.mine.now.sharpness, window.devicePixelRatio, matchMedia('(pointer: coarse)').matches);
    if (gl.getPixelRatio() !== this.dots.screen) gl.setPixelRatio(this.dots.screen);
  }

  /** What isn't within so many cm of the eye: plants and pebbles, the ground and the island past there, and the sea where there is none. */
  private notWithin(reach: number): readonly THREE.Object3D[] {
    const { island, detail, passes: { near: camera } } = this, { position } = camera, her = this.me.group.position;
    // `reach` is straight ahead. In the corners of the picture it is farther.
    const all = reach * corner(camera), fromHer = all + Math.hypot(position.x - her.x, position.z - her.z);
    const out: THREE.Object3D[] = [...this.sight.closeOnly(), ...detail.past(fromHer)];
    if (detail.rim - 2 > fromHer) out.push(...island.terrain.group.children);
    const { near, far } = island.ocean.sheets;
    out.push(...far.pieces);
    if (!island.ocean.within(toWorld(local(position.x, position.z)), position.y, all)) out.push(...near.pieces);
    return out;
  }

  /** Every frame, because the sea and the sky make parts of themselves as they need them. It is a few dozen objects. */
  private markFar(): void {
    const { island } = this;
    const plants = island.objects.group;
    reachesFar(this.scene, (o) => {
      let p: THREE.Object3D | null = o;
      while (p !== null && p !== island.group && p !== plants) p = p.parent;
      // Plants are named by family; only some are drawn past the split, only on high, and never in the form for close by.
      return p === island.group || (p === plants && this.farPlants.has(o.name) && o.userData.close !== true);
    });
    const { near, far } = island.ocean.sheets;
    for (const o of near.pieces) show(o, island.seaNear, island.ocean.nearReach > SPLIT * 0.95);
    for (const o of far.pieces) show(o, island.seaNear, true);
  }

  resize(width: number, height: number): void {
    this.passes.resize(width, height);
  }

  private drawOthers(list: readonly RemoteAnt[], dt: number): void {
    const settings = this.options.link.settings.now, { body } = this;
    const mine = bodyLength(body.kind, settings);
    const seen = new Set<string>();
    let drawn = 0;
    fadeFrom(this.me.group.position);
    for (const ant of list) {
      seen.add(ant.id);
      let other = this.others.get(ant.id);
      if (other === undefined || other.view.kind !== ant.kind) {
        other?.view.dispose();
        other = { view: new AntView(ant.kind, true), travelled: 0 };
        this.others.set(ant.id, other);
        this.scene.add(other.view.group);
      }
      other.travelled += ant.pose.speed * dt;
      const { from, gone } = fadeReach(bodyLength(ant.kind, settings), mine);
      const apart = Math.hypot(ant.pose.at.wx - body.at.wx, ant.pose.height - body.height, ant.pose.at.wz - body.at.wz);
      const { view } = other;
      view.group.visible = apart < gone;
      if (!view.group.visible) continue;
      drawn += 1;
      fadeBetween(ant.kind, from, gone);
      view.fading = apart > from;
      view.update(ant.pose, other.travelled, settings, dt, undefined, this.surface, this.crowd.now);
    }
    this.crowd.update(this.frames.now, drawn, dt);
    for (const [id, other] of this.others) {
      if (seen.has(id)) continue;
      other.view.dispose();
      this.others.delete(id);
    }
  }

  dispose(): void {
    this.offCorrection();
    this.offMine();
    this.stress?.dispose();
    this.blur.dispose();
    this.passes.dispose();
    this.controls.dispose();
    this.hud.dispose();
    this.me.dispose();
    for (const other of this.others.values()) other.view.dispose();
    this.detail.dispose();
    this.pictures.dispose();
    this.island.dispose();
  }
}
