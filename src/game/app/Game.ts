/**
 * THE APP: menu → loading → playing → menu. One renderer, one frame loop.
 */
import * as THREE from 'three';
import type { RoomSave } from '../net/Host';
import { onlineReady, openLocalWorld, openRoom, type Identity, type WorldLink } from '../net/link';
import { MineBox } from '../mine';
import { DEFAULT_SETTINGS } from '../settings';
import { World } from '../scene/World';
import { Roster, shelfName } from './roster';
import { keepGame, loadGame } from './savedGame';
import { keepWorldSettings, loadWorldSettings } from './savedWorld';
import { shelfOf } from './shelf';
import { Loading } from '../ui/Loading';
import { Menu, type Choice } from '../ui/Menu';
import { Showcase } from '../ui/menu/Showcase';
import { FrameLimit } from './frameLimit';

/** The bar is so full when the world is there, and what is left is for what grows in it. Milliseconds that is waited for at most. */
const OPENS = 0.9, SETTLES = 8000;

export class Game {
  private readonly gl: THREE.WebGLRenderer;
  private menu: Menu | null = null;
  private world: World | null = null;
  private link: WorldLink | null = null;
  private readonly roster = new Roster();
  private last = 0;
  private readonly limit = new FrameLimit();
  readonly version = `v${__APP_VERSION__} · ${__BUILD_COMMIT__}`;

  constructor(private readonly host: HTMLElement, private readonly ui: HTMLElement) {
    const { power, smoothEdges } = new MineBox().now;
    this.gl = new THREE.WebGLRenderer({ antialias: smoothEdges, powerPreference: power });
    // Every dot the screen has, up to three to a point, which is all an iPhone has.
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3));
    host.append(this.gl.domElement);
    new ResizeObserver(() => this.fit()).observe(host);
    this.fit();
    this.showMenu();
    requestAnimationFrame(this.frame);
  }

  /** The world is there and she can see it. */
  private opened = false;

  /** Nothing is going on but the menu, and nobody is typing or making an ant in it. */
  get idle(): boolean {
    return this.world === null && this.menu?.atRest === true;
  }

  get playing(): boolean {
    return this.opened;
  }

  /** For tests and probes only (`?debug`). */
  get inside(): World | null {
    return this.world;
  }

  /** Probes stop the clock with this and call `step` themselves. */
  held = false;

  step(dt: number, draw = true): void {
    if (this.world === null) {
      this.menu?.step(dt);
      return;
    }
    this.world.update(dt);
    if (draw) this.world.render();
    // The room closed on us: back to the menu, saying why.
    const link = this.link?.status;
    if (link !== undefined && (link.state === 'full' || link.state === 'failed' || link.state === 'left')) this.leave(link.words);
  }

  private fit(): void {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.gl.setSize(w, h, false);
    this.world?.resize(w, h);
    this.menu?.resize();
  }

  private showMenu(words = ''): void {
    this.menu = new Menu({
      version: this.version, roster: this.roster, online: onlineReady(), onChoose: (c) => void this.start(c), stage: (onReady) => new Showcase(this.gl, import.meta.env.BASE_URL, onReady),
    });
    if (words !== '') this.menu.say(words);
    this.ui.append(this.menu.element);
  }

  async start(choice: Choice): Promise<void> {
    if (this.menu === null) return;
    this.menu.dispose();
    this.menu = null;
    const loading = new Loading(this.version);
    this.ui.append(loading.element);
    // Nothing of the game's own screen until there is a game to see behind it.
    this.ui.classList.add('is-opening');
    const { place, id, look } = choice, identity: Identity = { playerId: id, name: choice.name, kind: choice.kind, nest: choice.nest, outside: choice.outside };
    try {
      if (place.mode === 'room') this.link = openRoom({ identity, settings: DEFAULT_SETTINGS, room: place.room });
      else {
        const { world } = place;
        this.link = openLocalWorld({ identity, settings: loadWorldSettings(world), saved: loadGame(world), keep: (save: RoomSave) => { keepGame(save, world); } });
        this.link.settings.onChange((now) => keepWorldSettings(now, world));
      }
      this.world = await World.open({
        gl: this.gl, host: this.host, ui: this.ui, identity, link: this.link, version: this.version, shelf: shelfOf(shelfName(place, id)), look,
        onLeave: () => this.leave(), onProgress: (f, w) => loading.show(f * OPENS, w),
      });
      this.fit();
      // The first pictures make the phone build every shader. That wait belongs behind the bar.
      loading.show(OPENS, 'Opening your eyes');
      await new Promise((done) => setTimeout(done, 30));
      this.step(1 / 60);
      this.step(1 / 60);
      await this.settle((share) => loading.show(OPENS + (1 - OPENS) * share, 'Opening your eyes'));
      if (this.world === null) return;
      loading.show(1, 'Opening your eyes');
      this.world.begin();
      this.step(1 / 60);
      this.opened = true;
      loading.leave();
    } catch (error) {
      console.error('[game] the world did not open', error);
      this.world?.dispose();
      this.world = null;
      this.link?.close();
      this.link = null;
      this.showMenu(error instanceof Error && error.message !== '' ? error.message : 'The island didn’t load. Check your connection and try again.');
    } finally {
      this.ui.classList.remove('is-opening');
      if (!this.opened) loading.dispose();
    }
  }

  /** The plants round her grow and the ground gets its fine shape: that is not for her to watch. But she doesn't wait forever for it. */
  private async settle(tell: (share: number) => void): Promise<void> {
    const until = performance.now() + SETTLES;
    while (this.world !== null && !this.held && performance.now() < until && this.world.settled < 1) {
      tell(this.world.settled);
      await new Promise((done) => setTimeout(done, 60));
    }
  }

  leave(words = ''): void {
    this.opened = false;
    this.world?.dispose();
    this.world = null;
    this.link?.close();
    this.link = null;
    this.gl.setClearColor(0x0d0b08, 1);
    this.gl.clear();
    this.showMenu(words);
  }

  private readonly frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    if (!this.limit.take(now, this.world?.fpsLimit ?? null)) return;
    const dt = Math.max(0, (now - this.last) / 1000);
    this.last = now;
    if (!this.held) this.step(dt);
  };
}
