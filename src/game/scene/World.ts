/**
 * THE PLAYED WORLD: the island, the ground detail, your ant, everybody else's,
 * the camera and the controls, joined together. This is the only file that knows
 * all of them. Each of them knows only its own job.
 *
 * ONE FRAME, IN ORDER: read the thumbs → turn the camera → move the ant → tell
 * the host → place the camera → stream and light the island → draw everyone.
 */
import * as THREE from 'three';
import { detailFor, objectRadius } from '../../engine/assets/detailQuality';
import { familyReach, OBJECT_FAMILIES } from '../../engine/world/objects/families';
import { world as worldPoint } from '../../engine/world/coords';
import { AntView, prepareAnt } from '../ants/AntView';
import { newBody, poseOf, type AntBody } from '../ants/body';
import { bodyLength, topSpeedOf } from '../ants/kinds';
import { stepAnt } from '../ants/motion';
import { AntCamera } from '../controls/AntCamera';
import { Controls } from '../controls/Controls';
import { Hud } from '../controls/Hud';
import { GroundDetail } from '../ground/GroundDetail';
import { GroundLook } from '../ground/look';
import { CombinedSurface } from '../ground/surface';
import type { Identity, RemoteAnt, WorldLink } from '../net/link';
import type { SettingId } from '../settings';
import { copy } from '../vec';
import { territoryAt, territoryName } from '../world/grid';
import { Island, type Quality } from '../world/Island';
import { clockText, gameHour } from '../world/time';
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
  private readonly controls: Controls;
  private readonly camera: AntCamera;
  private readonly hud: Hud;
  private readonly detail: GroundDetail;
  private readonly surface: CombinedSurface;
  private readonly offCorrection: () => void;
  private fps = 60;
  /** Plant families drawn past the near picture's end. */
  private readonly farPlants: ReadonlySet<string>;

  static async open(options: WorldOptions): Promise<World> {
    options.onProgress(0, 'Finding your colony');
    await options.link.ready;
    const look = new GroundLook();
    const island = await Island.load(options.link.spawn, {
      quality: options.quality, maxAnisotropy: options.gl.capabilities.getMaxAnisotropy(), onProgress: options.onProgress, look,
    });
    options.onProgress(0.97, 'Waking your ant');
    await prepareAnt(options.identity.kind);
    return new World(options, island, look);
  }

  private constructor(private readonly options: WorldOptions, readonly island: Island, look: GroundLook) {
    const { link, identity } = options;
    this.passes = new TwoPass(options.gl);
    this.scene.fog = island.fog;
    const radius = objectRadius(detailFor(options.quality));
    // A crown or a boulder sticks out a few metres past where it stands.
    this.farPlants = new Set(OBJECT_FAMILIES.filter((f) => familyReach(f, radius) > SPLIT - 800));
    this.scene.add(island.group);
    this.detail = new GroundDetail({
      baseHeight: (at) => island.groundAt(at), habitatAt: (at) => island.habitat.at(at), quality: options.quality, look, sun: island.sun,
    });
    this.scene.add(this.detail.group);
    this.surface = new CombinedSurface(this.detail, this.detail, (at) => island.waterAt(at));

    this.body = newBody(identity.kind, link.spawn, this.surface.groundAt(link.spawn));
    this.me = new AntView(identity.kind);
    this.scene.add(this.me.group);

    this.controls = new Controls(options.host);
    this.camera = new AntCamera(this.passes.near);
    this.hud = new Hud({
      settings: link.settings,
      changeSetting: (id, value) => link.requestSettings({ [id as SettingId]: value }),
      onLeave: options.onLeave,
      version: options.version,
    });
    options.ui.append(this.hud.element);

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
    if (rawDt > 0) this.fps += (1 / rawDt - this.fps) * 0.05;
    const { link } = this.options;
    const settings = link.settings.now;
    const body = this.body;

    const input = this.controls.read();
    const { look, right } = this.camera.aim(input);
    stepAnt(body, {
      moveX: input.moveX, moveY: input.moveY, look, right, sprint: input.sprint, pace: input.pace, fly: input.fly, lift: input.lift,
    }, this.surface, settings, dt);
    const pose = poseOf(body);
    link.update(pose, body.growth);

    this.camera.follow(body, bodyLength(body.kind, settings), this.surface, dt);
    const hour = gameHour(link.worldMs(), settings);
    this.passes.sync();
    this.island.update(body.at, this.passes.near.position.y, this.passes.far, hour, dt);
    // The island may have moved the drawing origin; the camera has to follow it.
    this.camera.follow(body, bodyLength(body.kind, settings), this.surface, 0);
    this.detail.update(body.at, body.height, dt);

    this.me.update(pose, body.travelled, settings, dt);
    // From behind her own eyes, a wing would fill the picture.
    this.me.group.visible = !this.camera.firstPerson;
    this.drawOthers(link.others(), dt);

    this.hud.update({
      body, topSpeed: topSpeedOf(body.kind, settings), place: territoryName(territoryAt(body.at)), clock: clockText(hour),
      link: link.status, fps: this.fps, loadingSquares: this.island.status().loading,
    });
  }

  render(): void {
    this.markFar();
    this.passes.render(this.scene, this.island.background);
  }

  /** Every frame, because the sea and the sky make parts of themselves as they need them. It is a few dozen objects. */
  private markFar(): void {
    const { island } = this;
    const plants = island.objects.group;
    reachesFar(this.scene, (o) => {
      let p: THREE.Object3D | null = o;
      while (p !== null && p !== island.group && p !== plants) p = p.parent;
      // Plants are named by family; only some are drawn past the split, and only on high.
      return p === island.group || (p === plants && this.farPlants.has(o.name));
    });
    const { near, far } = island.ocean.sheets;
    show(near, island.seaNear, island.ocean.nearReach > SPLIT * 0.95);
    show(far, island.seaNear, true);
  }

  resize(width: number, height: number): void {
    this.passes.resize(width, height);
  }

  private drawOthers(list: readonly RemoteAnt[], dt: number): void {
    const settings = this.options.link.settings.now;
    const seen = new Set<string>();
    for (const ant of list) {
      seen.add(ant.id);
      let other = this.others.get(ant.id);
      if (other === undefined || other.view.kind !== ant.kind) {
        other?.view.dispose();
        other = { view: new AntView(ant.kind), travelled: 0 };
        this.others.set(ant.id, other);
        this.scene.add(other.view.group);
      }
      other.travelled += ant.pose.speed * dt;
      other.view.update(ant.pose, other.travelled, settings, dt);
    }
    for (const [id, other] of this.others) {
      if (seen.has(id)) continue;
      other.view.dispose();
      this.others.delete(id);
    }
  }

  dispose(): void {
    this.offCorrection();
    this.controls.dispose();
    this.hud.dispose();
    this.me.dispose();
    for (const other of this.others.values()) other.view.dispose();
    this.detail.dispose();
    this.island.dispose();
  }
}
