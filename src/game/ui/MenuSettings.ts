/**
 * THE SETTINGS, BEFORE THERE IS A WORLD: the very screen she has in the game (`controls/SettingsScreen.ts`), with every page of it, so whatever she sets here is
 * there when she plays, and the other way round (Joshua, 2026-12-27). All of it is kept on this phone by the same boxes the game reads.
 *
 * World is about one of her own worlds: she says which, and it is the one she was in last to begin with. Edit controls puts the game's own buttons and
 * the rest of its screen over the picture, for as long as she moves them about. What measures the game can only be started in it, and it says so.
 */
import { newBody } from '../ants/body';
import type { AntKindId } from '../ants/kinds';
import { keepWorldSettings, loadWorldSettings } from '../app/savedWorld';
import type { Shelf } from '../app/shelf';
import { cockpit } from '../controls/cockpit';
import { Controls } from '../controls/Controls';
import { Hud } from '../controls/Hud';
import { LayoutBox } from '../controls/layout';
import { motion } from '../controls/motion';
import { SettingsScreen, type PageId } from '../controls/SettingsScreen';
import { world } from '../../engine/world/coords';
import { Hotbar, mainBefore } from '../hotbar/Hotbar';
import { PlayerKeys } from '../keys/keys';
import { Lessons } from '../lessons/Lessons';
import { grownLife } from '../life/life';
import { MineBox } from '../mine';
import { SettingsBox, type SettingId } from '../settings';
import { sound } from '../sound/Sound';

export interface MenuSettingsOptions {
  readonly version: string;
  /** Her own worlds, and the one she was in last. */
  readonly worlds: readonly { readonly id: string; readonly name: string }[];
  readonly world: string;
  /** Whoever was played last, and what she keeps on this phone. Null: nobody yet. */
  readonly her: { readonly kind: AntKindId; readonly name: string; readonly shelf: Shelf } | null;
  readonly onClose: () => void;
}

/** What the menu shows of the island: it shines through both as the game does. */
const island = (on: HTMLElement): void => {
  on.style.backgroundImage = `url("${import.meta.env.BASE_URL}menu/map.webp")`;
};

/** The game's screen, while it is arranged. */
interface Stage {
  readonly glass: HTMLElement;
  readonly controls: Controls;
  readonly hud: Hud;
}

export class MenuSettings {
  /** It wears what the game's own screen wears (`controls.css`). */
  readonly element = document.createElement('div');
  private readonly mine = new MineBox();
  private readonly keys = new PlayerKeys();
  private readonly panel = document.createElement('div');
  private readonly off: () => void;
  private screen: SettingsScreen;
  private world: string;
  private settings: SettingsBox;
  private stage: Stage | null = null;

  constructor(private readonly options: MenuSettingsOptions) {
    const { element, panel, mine } = this;
    element.className = 'hud menu-set';
    panel.className = 'panel';
    island(element);
    element.append(panel);
    this.world = options.world;
    this.settings = this.settingsOf(options.world);
    this.screen = this.open('graphics');
    this.off = mine.onChange((now) => {
      sound.want(now.ambience > 0 || now.effects > 0);
      // The phone asks whether it may, and only a tap can make it ask.
      motion.want(now.tilt !== 'off');
    });
    window.addEventListener('keydown', this.onKey);
  }

  /** As in the game. While the buttons are moved about it is the game's own screen that hears it. */
  private readonly onKey = (e: KeyboardEvent): void => {
    if (this.stage === null && !e.repeat && this.keys.actionOf(e.code) === 'menu') this.options.onClose();
  };

  private settingsOf(id: string): SettingsBox {
    const box = new SettingsBox(loadWorldSettings(id));
    box.onChange((now) => keepWorldSettings(now, id));
    return box;
  }

  private open(page: PageId): SettingsScreen {
    const { options: { version, worlds, her, onClose }, settings } = this, lessons = her === null ? null : new Lessons(her.shelf);
    const screen = new SettingsScreen({
      version, settings, mine: this.mine, keys: this.keys, changeSetting: (id, value) => settings.set(id as SettingId, value),
      onArrange: () => this.arrange(), onBack: onClose, onResume: onClose,
      ...(lessons === null ? {} : { tutorial: { on: () => !lessons.off, set: (on) => lessons.set(on), school: () => null, begin: () => {}, leave: () => {} } }),
      before: { page, worlds, world: this.world, onWorld: (id) => this.turnTo(id) },
    });
    this.panel.append(screen.element);
    screen.show(true);
    return screen;
  }

  /** Another of her worlds. */
  private turnTo(id: string): void {
    this.world = id;
    this.settings = this.settingsOf(id);
    this.screen.dispose();
    this.screen = this.open('world');
  }

  /** The game's buttons and the rest of its screen, to be moved about. What she moves is kept at once. */
  private arrange(): void {
    if (this.stage !== null) return;
    const { element, mine, keys, settings, options: { version, her } } = this, glass = document.createElement('div'), kind = her?.kind ?? 'worker';
    // Her own, as she left it, and of a layout from before what was on her big button.
    const layout = new LayoutBox(() => ({ main: mainBefore(her?.shelf), each: mine.now.buttons === 'each' })), hotbar = new Hotbar({ shelf: her?.shelf, who: () => ({ kind, growth: 1 }), world: () => settings.now, fought: () => Infinity });
    glass.className = 'menu-glass';
    island(glass);
    element.before(glass);
    const controls = new Controls(glass, mine, layout, keys, hotbar), hud = new Hud({ settings, mine, layout, keys, hotbar, version, changeSetting: () => {}, onLeave: () => {}, still: true, ...(her === null ? {} : { shelf: her.shelf }) });
    element.before(hud.element);
    this.stage = { glass, controls, hud };
    // As she would look in the game, grown, so that there is a layout for the air too if she has wings.
    hud.update({
      body: newBody(kind, world(0, 0), 0), life: grownLife(her?.name ?? '', kind), end: null, topSpeed: 1, place: 'Your island', clock: '12:00 PM', link: { state: 'solo', players: 1, roundTripMs: null, refused: 0, words: '', mayChangeSettings: true },
      fps: 60, slowest: 60, sharpness: '', triangles: { seen: 0, shade: 0 }, loadingSquares: 0, arrived: 1,
    });
    cockpit.panelOpen = true;
    controls.read();
    element.hidden = true;
    hud.arrange(() => this.arranged());
    controls.read();
  }

  private arranged(): void {
    const { stage } = this;
    if (stage === null) return;
    this.stage = null;
    stage.controls.dispose();
    stage.hud.dispose();
    stage.hud.element.remove();
    stage.glass.remove();
    this.element.hidden = false;
    this.screen.show(true);
  }

  /** Once a frame: while she moves them about the buttons look as they will. */
  step(dt: number): void {
    this.stage?.controls.read(dt);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKey);
    this.arranged();
    this.off();
    motion.want(false);
    this.screen.dispose();
    this.element.remove();
  }
}
