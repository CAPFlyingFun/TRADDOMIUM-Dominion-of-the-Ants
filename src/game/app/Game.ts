/**
 * THE APP: menu → loading → playing → menu. One renderer, one frame loop.
 */
import * as THREE from 'three';
import { onlineReady, openLocalWorld, openRoom, type Identity, type WorldLink } from '../net/link';
import { MineBox } from '../mine';
import { DEFAULT_SETTINGS } from '../settings';
import { World } from '../scene/World';
import { forgetGame, keepGame, loadGame } from './savedGame';
import { keepWorldSettings, loadWorldSettings } from './savedWorld';
import { phoneShelf } from './shelf';
import { Loading } from '../ui/Loading';
import { Menu, rememberRoom, type Choice } from '../ui/Menu';
import { FrameLimit } from './frameLimit';

const PLAYER_KEY = 'dominion.player';

/** The same id on every visit from this phone. */
function playerId(): string {
  const fresh = (): string => `p-${crypto.getRandomValues(new Uint32Array(2)).reduce((s, n) => s + n.toString(36), '')}`;
  try {
    const kept = localStorage.getItem(PLAYER_KEY);
    if (kept !== null && /^p-[a-z0-9]{4,20}$/.test(kept)) return kept;
    const made = fresh();
    localStorage.setItem(PLAYER_KEY, made);
    return made;
  } catch {
    return fresh();
  }
}

export class Game {
  private readonly gl: THREE.WebGLRenderer;
  private menu: Menu | null = null;
  private world: World | null = null;
  private link: WorldLink | null = null;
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

  get playing(): boolean {
    return this.world !== null;
  }

  /** For tests and probes only (`?debug`). */
  get inside(): World | null {
    return this.world;
  }

  /** Probes stop the clock with this and call `step` themselves. */
  held = false;

  step(dt: number, draw = true): void {
    if (this.world === null) return;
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
  }

  private showMenu(words = ''): void {
    this.menu = new Menu({ version: this.version, online: onlineReady(), onChoose: (c) => void this.start(c), begun: loadGame() !== null, onForget: forgetGame });
    if (words !== '') this.menu.say(words);
    this.ui.append(this.menu.element);
  }

  async start(choice: Choice): Promise<void> {
    if (this.menu === null) return;
    this.menu.dispose();
    this.menu = null;
    const loading = new Loading(this.version);
    this.ui.append(loading.element);
    const identity: Identity = { playerId: playerId(), name: choice.name, kind: choice.kind, nest: choice.nest };
    try {
      this.link = choice.mode === 'room'
        ? openRoom({ identity, settings: DEFAULT_SETTINGS, room: choice.room })
        : openLocalWorld({ identity, settings: loadWorldSettings(), saved: loadGame(), keep: keepGame });
      if (choice.mode === 'solo') this.link.settings.onChange(keepWorldSettings);
      this.world = await World.open({
        gl: this.gl, host: this.host, ui: this.ui, identity, link: this.link, version: this.version, shelf: phoneShelf,
        onLeave: () => this.leave(), onProgress: (f, w) => loading.show(f, w),
      });
      if (choice.mode === 'room') rememberRoom(choice.room);
      this.fit();
      // The first pictures make the phone build every shader. That wait belongs behind the bar.
      loading.show(1, 'Opening your eyes');
      await new Promise((done) => setTimeout(done, 30));
      this.step(1 / 60);
      this.step(1 / 60);
    } catch (error) {
      console.error('[game] the world did not open', error);
      this.world?.dispose();
      this.world = null;
      this.link?.close();
      this.link = null;
      this.showMenu(error instanceof Error && error.message !== '' ? error.message : 'The island didn’t load. Check your connection and try again.');
    } finally {
      loading.dispose();
    }
  }

  leave(words = ''): void {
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
