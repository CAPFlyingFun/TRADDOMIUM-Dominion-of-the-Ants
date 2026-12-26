/**
 * HER, ON A MOSSY LOG, to be looked at from all sides: the real model in the real skin, moving as she does in the game, before
 * a picture without any ants in it. The character screens show it.
 *
 * It borrows the game's renderer while no world is open. It draws no more than 30 pictures a second and only while it is on,
 * and when it is put away nothing of it stays but the models, which the game needs anyway.
 */
import * as THREE from 'three';
import { local } from '../../../engine/world/coords';
import { toWorld } from '../../../engine/world/origin';
import { AntView } from '../../ants/AntView';
import type { AntPose } from '../../ants/body';
import { bodyLength, type AntKindId } from '../../ants/kinds';
import type { LookId } from '../../ants/looks';
import { DEFAULT_SETTINGS } from '../../settings';
import { v3 } from '../../vec';

export type Act = 'stand' | 'walk' | 'rest';

export interface Shown {
  readonly kind: AntKindId;
  readonly look: LookId;
  /** 0..1 */
  readonly growth: number;
}

/** Seconds from one picture to the next. */
const EVERY = 1 / 30;
/** How far off the eye is, in her lengths, at its nearest and its farthest, and to begin with; how high it looks from, radians. */
const FAR = { near: 1.25, far: 3.4, start: 2.15 } as const, HIGH = { low: 0.06, high: 0.75, start: 0.2 } as const;
/** She stands to begin with as she does on the paintings, turned a little to the eye, radians. */
const TURNED = -2.05;
/** Where in the picture she is: this share of its width right of the middle, and of its height below it, so that she stands on the moss. */
const ASIDE = { roster: 0.13, create: 0.19 } as const, BELOW = -0.04;
/** How long the shape of a hatchling is on the screen, against a grown one: smaller, but not a dot. */
const SMALLEST = 0.62;
/** Body lengths a second she walks. */
const STROLLS = 2.6;

export class Showcase {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.01, 50);
  private readonly sun = new THREE.DirectionalLight(0xffdca8, 3.1);
  private readonly sky = new THREE.HemisphereLight(0xe8f0c8, 0x4a3b22, 1.5);
  private readonly rim = new THREE.DirectionalLight(0xffc46a, 1.8);
  private readonly shade: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly picture: THREE.Texture;
  private view: AntView | null = null;
  private shown: Shown | null = null;
  private turned = TURNED;
  private high: number = HIGH.start;
  private away: number = FAR.start;
  /** Where those are on their way to: a flick runs out softly. */
  private readonly to = { turned: TURNED, high: HIGH.start as number, away: FAR.start as number };
  private walked = 0;
  private wait = 0;
  private wide = 1;
  private tall = 1;
  private over = false;
  act: Act = 'stand';
  /** Where the screen leaves room for her. */
  side: keyof typeof ASIDE = 'roster';
  private daylight = 1;

  constructor(private readonly gl: THREE.WebGLRenderer, base: string, private readonly onReady: () => void = () => undefined) {
    this.sun.position.set(-1.6, 2.4, 1.2);
    this.rim.position.set(1.8, 1.1, -2);
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blot(), transparent: true, depthWrite: false, opacity: 0.8 }));
    this.scene.add(this.sun, this.sky, this.rim, this.shade);
    this.picture = new THREE.TextureLoader().load(`${base}menu/preview-empty.webp`, () => this.fit());
    this.picture.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = this.picture;
    this.resize();
  }

  /** Somebody else, or the same in another colour. */
  show(who: Shown): void {
    const { shown } = this;
    if (shown !== null && shown.kind === who.kind && shown.look === who.look) {
      this.shown = who;
      return;
    }
    this.view?.dispose();
    this.view = new AntView(who.kind, false, who.look);
    this.scene.add(this.view.group);
    this.shown = who;
    this.wait = 0;
  }

  /** A finger went so far over the glass, points. */
  turn(dx: number, dy: number): void {
    this.to.turned += dx * 0.011;
    this.to.high = Math.min(HIGH.high, Math.max(HIGH.low, this.to.high + dy * 0.006));
  }

  /** Over 1 is nearer. */
  zoom(by: number): void {
    this.to.away = Math.min(FAR.far, Math.max(FAR.near, this.to.away / by));
  }

  /** 0 night .. 1 day. */
  light(day: number): void {
    this.daylight = day;
  }

  resize(): void {
    const size = this.gl.getSize(new THREE.Vector2());
    this.wide = Math.max(1, size.x);
    this.tall = Math.max(1, size.y);
    this.fit();
  }

  /** The picture fills the screen as `cover` does, from its middle. */
  private fit(): void {
    const { width, height } = (this.picture.image ?? { width: 1600, height: 738 }) as { width: number; height: number };
    const screen = this.wide / this.tall, own = width / height, x = Math.min(1, screen / own), y = Math.min(1, own / screen);
    this.picture.repeat.set(x, y);
    this.picture.offset.set((1 - x) / 2, (1 - y) / 2);
    this.camera.aspect = screen;
  }

  /** Once a frame while it is on. */
  step(dt: number): void {
    this.wait -= dt;
    const { view, shown, to } = this;
    if (this.over || this.wait > 0 || view === null || shown === null) return;
    const step = Math.min(0.1, Math.max(dt, EVERY));
    this.wait = Math.max(0, this.wait + EVERY);
    const k = 1 - Math.exp(-step / 0.09), grown = SMALLEST + (1 - SMALLEST) * shown.growth;
    this.turned += (to.turned - this.turned) * k;
    this.high += (to.high - this.high) * k;
    this.away += (to.away - this.away) * k;
    // In her own length, whatever she is: she fills the stage, and the young ones a little less of it.
    const long = bodyLength({ kind: shown.kind, growth: 1 }, DEFAULT_SETTINGS), at = toWorld(local(0, 0));
    view.growth = 1;
    if (this.act === 'walk') this.walked += STROLLS * long * step;
    const pose: AntPose = { at, height: 0, up: v3(0, 1, 0), forward: v3(0, 0, 1), mode: 'surface', speed: this.act === 'walk' ? STROLLS * long : 0, repose: this.act === 'rest' ? 'rest' : 'up' };
    view.update(pose, this.walked, DEFAULT_SETTINGS, step);
    this.shade.scale.set(long * 2.1, 1, long * 1.9);
    this.shade.position.y = 0.002 * long;
    this.aim(long / grown);
    this.lamp();
    if (view.ready) this.draw();
  }

  private aim(long: number): void {
    const { camera } = this, far = this.away * long, flat = Math.cos(this.high) * far;
    camera.position.set(Math.sin(this.turned) * flat, Math.sin(this.high) * far + 0.12 * long, Math.cos(this.turned) * flat);
    camera.lookAt(0, 0.12 * long, 0);
    camera.near = long * 0.05;
    camera.far = long * 20;
    // Off the middle, where the screen has room, without her being seen askew.
    camera.setViewOffset(this.wide, this.tall, -ASIDE[this.side] * this.wide, -BELOW * this.tall, this.wide, this.tall);
    camera.updateProjectionMatrix();
    // The light stays with the picture, not with her: she is what is turned.
    this.sun.position.set(-1.6, 2.4, 1.2).applyAxisAngle(UP, this.turned);
    this.rim.position.set(1.8, 1.1, -2).applyAxisAngle(UP, this.turned);
  }

  private lamp(): void {
    const day = this.daylight;
    this.sun.intensity = 0.25 + 2.85 * day;
    this.sky.intensity = 0.45 + 1.05 * day;
    this.rim.intensity = 0.7 + 1.1 * day;
    this.sun.color.setHex(0x9fb6ff).lerp(WARM, day);
    this.scene.backgroundIntensity = 0.22 + 0.78 * day;
  }

  private draw(): void {
    const { gl } = this, was = { clear: gl.autoClear, shadows: gl.shadowMap.enabled };
    gl.autoClear = true;
    gl.shadowMap.enabled = false;
    gl.render(this.scene, this.camera);
    gl.autoClear = was.clear;
    gl.shadowMap.enabled = was.shadows;
    this.onReady();
  }

  dispose(): void {
    this.over = true;
    this.view?.dispose();
    this.picture.dispose();
    this.shade.geometry.dispose();
    this.shade.material.map?.dispose();
    this.shade.material.dispose();
    this.scene.clear();
  }
}

const UP = new THREE.Vector3(0, 1, 0), WARM = new THREE.Color(0xffdca8);

/** The soft dark under her. */
function blot(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas'), side = 128;
  canvas.width = canvas.height = side;
  const pen = canvas.getContext('2d');
  if (pen !== null) {
    const soft = pen.createRadialGradient(side / 2, side / 2, 4, side / 2, side / 2, side / 2);
    soft.addColorStop(0, 'rgba(10, 8, 2, 0.85)');
    soft.addColorStop(0.5, 'rgba(10, 8, 2, 0.42)');
    soft.addColorStop(1, 'rgba(10, 8, 2, 0)');
    pen.fillStyle = soft;
    pen.fillRect(0, 0, side, side);
  }
  return new THREE.CanvasTexture(canvas);
}
