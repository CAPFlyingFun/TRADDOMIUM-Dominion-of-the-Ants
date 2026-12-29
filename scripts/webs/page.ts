/**
 * WEBS IN THE GAME'S REAL WORLD, for looking at (`scripts/webs.mjs` opens the game and brings this in). It finds a place that suits one, hangs it there, stands a grown Worker beside it as the measure and takes the picture from wherever
 * it is told to.
 */
import * as THREE from 'three';
import { world } from '../../src/engine/world/coords';
import { toLocal } from '../../src/engine/world/origin';
import type { WorldPoint } from '../../src/engine/world/coords';
import { AntView, prepareAnt } from '../../src/game/ants/AntView';
import type { AntBody, AntPose } from '../../src/game/ants/body';
import type { GroundDetail } from '../../src/game/ground/GroundDetail';
import { CombinedSurface, newHit } from '../../src/game/ground/surface';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { cross, dot, normalize, v3, type Vec3 } from '../../src/game/vec';
import { knotAt, sortOf, threadsIn, type Pattern, type Sort, type Web } from '../../src/game/webs/contract';
import { feel, findPlace, placeAt, type Place } from '../../src/game/webs/places';
import { planWeb } from '../../src/game/webs/plan';
import { given, hung } from '../../src/game/webs/tight';
import { touching } from '../../src/game/webs/touching';
import { WebView } from '../../src/game/webs/WebView';
import { acrossOf } from '../../src/game/webs/wheel';

/** What of the game's world is used here, though it is its own. */
interface Inside {
  readonly scene: THREE.Scene;
  readonly passes: { readonly near: THREE.PerspectiveCamera; sync(): void; render(...given: unknown[]): void };
  readonly detail: GroundDetail;
  readonly island: { readonly sun: THREE.DirectionalLight; readonly background: THREE.Color; readonly weather: { readonly windX: number; readonly windZ: number }; waterAt(at: WorldPoint): number | null };
  readonly body: AntBody;
  readonly me: AntView;
  readonly camera: { startAfresh(at: null): void };
  /** What the game shows her besides the world. */
  readonly guideMarks: { readonly group: THREE.Object3D };
  readonly trailView: { readonly group: THREE.Object3D };
  readonly highlight: { readonly ring: { readonly mesh: THREE.Object3D } };
  readonly options: { readonly gl: THREE.WebGLRenderer; readonly link: { worldMs(): number; readonly settings: { readonly now: { readonly dayMinutes: number } } } };
  render(): void;
  /** The webs that hang there anyway, as they are to be drawn for that eye. */
  showWebs(dt: number): void;
}
interface Hung {
  readonly web: Web;
  readonly view: WebView;
}

const at = (p: Vec3): WorldPoint => world(p.x, p.z), add = (a: Vec3, b: Vec3, k = 1): Vec3 => v3(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k);

export class Webs {
  readonly hung: Hung[] = [];
  readonly surface: CombinedSurface;
  /** The wind, against what the weather says: down here there is less of it. */
  breeze = 0.35;
  dt = 1 / 60;

  constructor(private readonly game: Inside) {
    this.surface = new CombinedSurface(game.detail, game.detail.still);
    const { passes } = game, real = passes.render.bind(passes);
    passes.render = (...given) => {
      for (const mark of [game.guideMarks.group, game.trailView.group, game.highlight.ring.mesh]) mark.visible = false;
      this.update();
      real(...given);
    };
  }

  /** What time it is, 0..24. The page's whole clock is turned on (`webs.mjs`), the host's with it: with only this side of it later, whatever tears would have been mended for hours already. */
  hour(h: number): void {
    const { link } = this.game.options, day = link.settings.now.dayMinutes * 60_000, now = (9 + (link.worldMs() / day) * 24) % 24, page = window as unknown as { skipped: number };
    page.skipped += ((((h - now) % 24) + 24) % 24) / 24 * day;
  }

  /** Puts her there, on whatever is under that, facing so. */
  put(p: Pick<Vec3, 'x' | 'z'>, toward: Pick<Vec3, 'x' | 'z'>, over = 0): void {
    const { body, detail, camera } = this.game, l = Math.hypot(toward.x, toward.z) || 1, hit = newHit();
    body.at = world(p.x, p.z);
    body.height = detail.heightAt(body.at) + 0.02 + over;
    for (let i = 0; i < 24 && over > 0; i += 1) body.height -= Math.min(1.5, Math.max(0, this.surface.nearest(body.at, body.height, hit).distance));
    body.mode = 'surface';
    body.speed = 0;
    Object.assign(body.up, { x: 0, y: 1, z: 0 });
    Object.assign(body.forward, { x: toward.x / l, y: 0, z: toward.z / l });
    camera.startAfresh(null);
  }

  get her(): Vec3 {
    const { body } = this.game;
    return v3(body.at.wx, body.height, body.at.wz);
  }

  find(pattern: Pattern, seed: number, within: number, tries: number, near: Pick<Vec3, 'x' | 'z'> = this.her): Place | null {
    return findPlace(pattern, this.surface, near, within, tries, seed);
  }
  try(pattern: Pattern, p: Vec3, seed: number): Place | null {
    return placeAt(pattern, this.surface, p, seed);
  }

  hang(place: Place, seed: number, dew = 0): Web | null {
    const web = planWeb(place.site, seed);
    if (web === null) return null;
    const view = new WebView(web);
    view.dew = dew;
    this.game.scene.add(view.mesh);
    this.hung.push({ web, view });
    return web;
  }

  clear(): void {
    for (const { view } of this.hung.splice(0)) view.dispose();
  }

  private update(): void {
    const { passes: { near }, island: { background, weather }, options: { gl } } = this.game, high = gl.domElement.height, origin = toLocal(world(0, 0));
    const eye = v3(near.position.x - origin.lx, near.position.y, near.position.z - origin.lz), wind = v3(weather.windX * this.breeze, 0, weather.windZ * this.breeze);
    for (const { view } of this.hung) view.update({ eye, dot: 2 / (near.projectionMatrix.elements[5] * high), sharp: gl.getPixelRatio(), wind, air: background, dt: this.dt });
    this.game.showWebs(0);
  }

  /** Toward the sun, unit. */
  get sun(): Vec3 {
    const { sun } = this.game.island, { x, y, z } = sun.position.clone().sub(sun.target.position).normalize();
    return v3(x, y, z);
  }

  /** How much of a web is seen against the sky from there, 0..1: nothing before it and nothing behind it for so many cm. */
  clearFrom(web: Web, from: Vec3, far = 260): number {
    let clear = 0, all = 0;
    const { u, v } = acrossOf(web.faces), wide = web.across / 2;
    for (let i = 0; i < 5; i += 1) for (let k = 0; k < 8; k += 1) {
      const r = wide * (0.15 + 0.2 * i), a = ((k + 0.5 * (i % 2)) / 8) * 2 * Math.PI, p = v3(web.at.x + (u.x * Math.cos(a) + v.x * Math.sin(a)) * r, web.at.y + (u.y * Math.cos(a) + v.y * Math.sin(a)) * r, web.at.z + (u.z * Math.cos(a) + v.z * Math.sin(a)) * r);
      const way = normalize(v3(p.x - from.x, p.y - from.y, p.z - from.z));
      all += 1;
      if (feel(this.surface, from, way, far, 0.05, 0.004) === null) clear += 1;
    }
    return clear / all;
  }

  /** How a web would look from there, worked out without a picture: how much of it nothing stands before, and how much of its silk shines with the sun there and nothing between the two, 0..1. As `WebView.ts` reckons it. */
  worth(web: Web, from: Vec3, sun: Vec3): { readonly seen: number; readonly shines: number } {
    let seen = 0, shines = 0, all = 0;
    const many = threadsIn(web), step = Math.max(1, Math.floor(many / 170));
    for (let i = 0; i < many; i += step) {
      const a = knotAt(web, web.from[i]), b = knotAt(web, web.to[i]), long = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), m = v3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), far = Math.hypot(from.x - m.x, from.y - m.y, from.z - m.z);
      all += long;
      const eye = v3((from.x - m.x) / far, (from.y - m.y) / far, (from.z - m.z) / far), way = v3((b.x - a.x) / long, (b.y - a.y) / long, (b.z - a.z) / long);
      if (feel(this.surface, from, v3(-eye.x, -eye.y, -eye.z), far - 0.5, 0.05, 0) !== null) continue;
      seen += long;
      const off = dot(way, sun) + dot(way, eye), wide = sortOf(web, i) === 'frame' ? 0.32 : 0.085, cone = Math.exp((-off * off) / (2 * wide * wide));
      if (cone < 0.05) continue;
      const l = normalize(v3(sun.x - way.x * dot(way, sun), sun.y - way.y * dot(way, sun), sun.z - way.z * dot(way, sun))), e = normalize(v3(eye.x - way.x * dot(way, eye), eye.y - way.y * dot(way, eye), eye.z - way.z * dot(way, eye))), facing = dot(l, e);
      const light = cone * (0.12 + 0.45 * Math.sqrt(Math.max(0, 0.5 + 0.5 * facing)) + 1.55 * (0.5 - 0.5 * facing) ** 6);
      if (feel(this.surface, m, sun, 180, 0.04, 0) === null) shines += long * light;
    }
    return { seen: seen / all, shines: shines / all };
  }

  /** Stones and rocks about, the nearest first: where they are and how big, cm. */
  stones(near: Pick<Vec3, 'x' | 'z'>, reach: number, least: number): { x: number; y: number; z: number; size: number }[] {
    const { plants } = this.game.detail as unknown as { readonly plants: { growing(at: WorldPoint, reach: number, families: ReadonlySet<string>): { foot: number; source: { at: WorldPoint; size: number } }[] } };
    return plants.growing(world(near.x, near.z), reach, new Set(['rock', 'stone'])).filter(({ source }) => source.size >= least).map(({ foot, source: { at: p, size } }) => ({ x: p.wx, y: foot, z: p.wz, size })).sort((a, b) => Math.hypot(a.x - near.x, a.z - near.z) - Math.hypot(b.x - near.x, b.z - near.z));
  }

  /** The picture from there to there, both as x = wx, y = height, z = wz. */
  look(from: Vec3, to: Vec3, fov = 60): void {
    const { near } = this.game.passes, a = toLocal(at(from)), b = toLocal(at(to));
    if (near.fov !== fov) {
      near.fov = fov;
      near.updateProjectionMatrix();
    }
    near.position.set(a.lx, from.y, a.lz);
    near.up.set(0, 1, 0);
    near.lookAt(b.lx, to.y, b.lz);
    near.updateMatrixWorld(true);
    this.game.render();
  }

  /** A place seen from the middle of a web: level across it, up, and toward the way it faces, cm. */
  from(web: Web, across: number, up: number, before: number): Vec3 {
    const { u } = acrossOf(web.faces), f = normalize(v3(web.faces.x, 0, web.faces.z), v3(0, 0, 1));
    return v3(web.at.x + u.x * across + f.x * before, web.at.y + up, web.at.z + u.z * across + f.z * before);
  }
  groundAt(p: Pick<Vec3, 'x' | 'z'>): number {
    return this.game.detail.heightAt(world(p.x, p.z));
  }

  /** Another ant, for a still life. */
  async ant(kind: 'worker' | 'soldier' | 'flyer', p: Vec3, up: Vec3, forward: Vec3, mode: AntPose['mode'] = 'surface'): Promise<AntView> {
    await prepareAnt(kind);
    const view = new AntView(kind);
    this.game.scene.add(view.group);
    const pose: AntPose = { at: at(p), height: p.y, up: normalize({ ...up }), forward: normalize({ ...forward }), mode, speed: 0 };
    for (let i = 0; i < 30; i += 1) {
      await new Promise((go) => setTimeout(go, 10));
      view.update(pose, 0, DEFAULT_SETTINGS, 1 / 30);
    }
    return view;
  }

  /**
   * Somebody hung in the web on the sticky thread nearest to there, for a still life: whatever is within `round` cm of that spot holds her and is drawn to her, she draws the web along with `pulls`, and a few threads beside her are torn.
   * Comes back: where she is then.
   */
  catch({ web, view }: Hung, there: Vec3, round: number, pulls: Vec3, tears: number): Vec3 {
    const spot = touching(web, () => false, { at: there, round: 4 }, []).find(({ sticky }) => sticky)?.at ?? there, by = touching(web, () => false, { at: spot, round }, []), mine = new Set(by.map(({ thread }) => thread)), torn = new Set(touching(web, () => false, { at: spot, round: round * 3 }, []).filter(({ thread, sticky }) => sticky && !mine.has(thread)).filter((_, n) => n % 2 === 0).slice(0, tears).map(({ thread }) => thread)), from = add(spot, web.at, -1);
    const { knots, hanging: [at] } = hung(web, { torn: (i) => torn.has(i), hanging: [{ at: from, by, pulls }] });
    view.hang(knots);
    for (const i of torn) view.tear(i, 0.2 + 0.6 * ((i * 0.618) % 1));
    // Each has hold of another part of her.
    for (const { thread, along, at: p } of by) view.hold(thread, add(at, add(p, spot, -1), 0.55), along);
    return add(at, web.at);
  }

  /** Threads that come within `near` cm of a spot, cm from the middle of the web. */
  threadsBy(web: Web, p: Vec3, near: number, sorts: readonly Sort[]): number[] {
    const out: number[] = [];
    for (let i = 0; i < threadsIn(web); i += 1) {
      const a = knotAt(web, web.from[i]), b = knotAt(web, web.to[i]), m = v3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      if (sorts.includes(sortOf(web, i)) && Math.hypot(m.x - p.x, m.y - p.y, m.z - p.z) < near) out.push(i);
    }
    return out;
  }
}

export const tools = { v3, add, cross, dot, normalize, knotAt, sortOf, threadsIn, given, hung, touching, acrossOf };
