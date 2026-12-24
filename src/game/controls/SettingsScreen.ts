/**
 * THE SETTINGS, over the whole screen, as in ARK: Survival Ascended: what there
 * is down the left, one page of it on the right, and how fast the game runs at
 * the top. The game goes on behind it and shows through a little, so a change
 * can be seen, and the frames counted are the real ones.
 *
 * All pages but the world's are what this player set for herself (`mine.ts`):
 * kept on her phone, and nobody else's business.
 */
import { ANT_DETAILS, FPS_LIMITS, LEVELS, presetOf, PRESETS, SHADOW_CHOICES, waterWords, type AntDetail, type FpsLimit, type Level, type ShadowChoice } from '../graphics';
import { TEXTURE_CHOICES, type TextureChoice } from '../ground/materials';
import { HELPER_COUNTS, MY_DEFAULTS, MY_DIALS, type DialId, type HelperCount, type MineBox, type MyDial, type MySettings } from '../mine';
import { SHARPNESS_CHOICES, type Sharpness } from '../scene/sharpness';
import { SHARPNESS_AUTO, type SettingsBox } from '../settings';
import { SharePage } from './SharePage';
import { Choices, Press, Slider, Switch } from './widgets';
import { WorldPage } from './WorldPage';

/** How the island's pictures are getting on (`ground/Pictures.ts`). */
export interface PicturesNow {
  readonly words: string;
  /** For the test info. */
  readonly brief: string;
  onChange(cb: () => void): () => void;
}

export interface SettingsScreenOptions {
  readonly settings: SettingsBox;
  readonly mine: MineBox;
  readonly pictures?: PicturesNow;
  readonly changeSetting: (id: string, value: number) => void;
  /** The player wants to move the controls about. */
  readonly onArrange: () => void;
  /** Start the stress test (`dev/`). Left out where there can't be one. */
  readonly onStress?: () => void;
  /** Record the game for a minute while it is played on (`dev/`). */
  readonly onRecord?: () => void;
  /** Find out what takes the time in a picture (`dev/`). */
  readonly onSlow?: () => void;
  /** How many triangles an ant of her kind has, drawn this fine, or null while that isn't known. */
  readonly antTriangles?: (detail: AntDetail) => number | null;
  readonly version: string;
  /** Back to the menu, and back to the game. */
  readonly onBack: () => void;
  readonly onResume: () => void;
}

export type PageId = 'graphics' | 'water' | 'camera' | 'controls' | 'world' | 'dev' | 'share';

const PAGES: readonly (readonly [PageId, string])[] = [
  ['graphics', 'Graphics'], ['water', 'Water'], ['camera', 'Camera'], ['controls', 'Controls'], ['world', 'World'], ['dev', 'DEV'], ['share', 'Copy and share'],
];

/** What Reset puts back, page by page. The pages that aren't here have no Reset, but for the world's own. */
const RESETS: Readonly<Partial<Record<PageId, readonly (keyof MySettings)[]>>> = {
  graphics: ['textures', 'depth', 'shadows', 'foliage', 'view', 'water', 'sharpness', 'holdFps', 'leastSharp', 'maxFps', 'myAnt', 'otherAnts'],
  water: ['water'],
  camera: ['fov', 'blur', 'blurFrom', 'blurFull', 'blurStrength'],
  controls: ['lock'],
};

export class SettingsScreen {
  readonly element = document.createElement('section');
  private readonly pages = new Map<PageId, HTMLElement>();
  private readonly busy: HTMLElement;
  private readonly fps: HTMLElement;
  private readonly slowest: HTMLElement;
  private readonly title: HTMLElement;
  private readonly reset: HTMLButtonElement;
  private readonly world: WorldPage;
  private readonly share: SharePage;
  private readonly shows: ((s: MySettings) => void)[] = [];
  private readonly offs: (() => void)[] = [];
  private page: PageId = 'graphics';

  constructor(private readonly options: SettingsScreenOptions) {
    const { element } = this, { mine, onStress, onRecord } = options;
    const there = PAGES.filter(([id]) => id !== 'dev' || onStress !== undefined || onRecord !== undefined);
    element.className = 'set';
    element.hidden = true;
    element.setAttribute('role', 'dialog');
    element.setAttribute('aria-modal', 'true');
    element.setAttribute('aria-label', 'Settings');
    element.innerHTML = `
      <header class="set-head">
        <button type="button" class="set-back">Back</button>
        <h2></h2>
        <button type="button" class="set-reset">Reset</button>
        <div class="set-busy" role="status"></div>
        <div class="set-speed"><strong class="set-fps"></strong><span class="set-slowest"></span></div>
        <button type="button" class="set-resume">Resume</button>
      </header>
      <div class="set-tabs" role="tablist" aria-orientation="vertical">${there.map(([id, label]) => `<button type="button" role="tab" id="tab-${id}" data-page="${id}" aria-controls="page-${id}">${label}</button>`).join('')}</div>
      <div class="set-pages">${there.map(([id]) => `<div class="set-page set-${id}" id="page-${id}" role="tabpanel" aria-labelledby="tab-${id}" hidden></div>`).join('')}</div>`;
    const find = <E extends HTMLElement>(what: string): E => element.querySelector(what) as E;
    this.busy = find('.set-busy');
    this.fps = find('.set-fps');
    this.slowest = find('.set-slowest');
    this.title = find('h2');
    this.reset = find('.set-reset');
    for (const [id] of there) this.pages.set(id, find(`#page-${id}`));

    this.buildGraphics(this.pages.get('graphics') as HTMLElement);
    this.buildWater(this.pages.get('water') as HTMLElement);
    this.buildCamera(this.pages.get('camera') as HTMLElement);
    this.buildControls(this.pages.get('controls') as HTMLElement);
    this.world = new WorldPage(this.pages.get('world') as HTMLElement, options.settings, options.changeSetting);
    if (this.pages.has('dev')) this.buildDev(this.pages.get('dev') as HTMLElement);
    this.share = new SharePage(this.pages.get('share') as HTMLElement, mine, options.version, (on) => element.classList.toggle('is-typing', on));

    const show = (s: MySettings): void => {
      for (const each of this.shows) each(s);
    };
    show(mine.now);
    this.offs.push(mine.onChange(show));
    find('.set-back').addEventListener('click', () => options.onBack());
    find('.set-resume').addEventListener('click', () => options.onResume());
    this.reset.addEventListener('click', () => {
      const ids = RESETS[this.page];
      if (this.page === 'world') this.world.reset();
      else if (ids !== undefined) mine.change(Object.fromEntries(ids.map((id) => [id, MY_DEFAULTS[id]])));
    });
    for (const tab of element.querySelectorAll<HTMLElement>('[data-page]')) tab.addEventListener('click', () => this.turnTo(tab.dataset.page as PageId));
  }

  /** It is there or it isn't, on the page it was left on. */
  show(on: boolean): void {
    this.element.hidden = !on;
    if (!on) return;
    // Her model may have come since.
    for (const each of this.shows) each(this.options.mine.now);
    this.turnTo(this.page);
  }

  /** How fast the game is just now, and what it is busy with, or ''. */
  tell(fps: number, slowest: number, busy: string): void {
    if (this.busy.textContent !== busy) this.busy.textContent = busy;
    const now = `${fps.toFixed(0)} FPS`, worst = `slowest ${slowest.toFixed(0)}`;
    if (this.fps.textContent !== now) this.fps.textContent = now;
    if (this.slowest.textContent !== worst) this.slowest.textContent = worst;
  }

  dispose(): void {
    for (const off of this.offs) off();
    this.world.dispose();
    this.share.dispose();
    this.element.remove();
  }

  private turnTo(page: PageId): void {
    this.page = page;
    for (const [id, element] of this.pages) element.hidden = id !== page;
    for (const tab of this.element.querySelectorAll<HTMLElement>('[data-page]')) tab.setAttribute('aria-selected', String(tab.dataset.page === page));
    this.title.textContent = PAGES.find(([id]) => id === page)?.[1] ?? '';
    this.reset.hidden = page !== 'world' && RESETS[page] === undefined;
    (this.element.querySelector('.set-pages') as HTMLElement).scrollTop = 0;
    if (page === 'world') this.world.opened();
    if (page === 'share') this.share.opened();
  }

  /** One of her own numbers, with a slider. */
  private dial(into: HTMLElement, id: DialId, words = ''): HTMLElement {
    const { mine } = this.options;
    const row = new Slider(MY_DIALS.find((d) => d.id === id) as MyDial, (value) => mine.change({ [id]: value }), words);
    this.shows.push((s) => row.show(s[id]));
    into.append(row.element);
    return row.element;
  }

  private buildGraphics(into: HTMLElement): void {
    const { mine, pictures } = this.options;
    const add = <L extends { readonly element: HTMLElement }>(line: L): L => {
      into.append(line.element);
      return line;
    };
    // "Custom" can't be picked: it is what it says once something is set by itself.
    const preset = add(new Choices<Level | 'custom'>('Preset', [...LEVELS, { id: 'custom', label: 'Custom' }], (id) => {
      if (id !== 'custom') mine.change(PRESETS[id]);
    }, 'Sets everything but sharpness, FPS and ants. What you can climb or hide behind near you stays the same.'));
    preset.element.classList.add('set-preset');
    const own = preset.element.querySelector('[data-choice="custom"]') as HTMLButtonElement;

    const sharp = add(new Choices<Sharpness>('Sharpness', SHARPNESS_CHOICES, (id) => mine.change({ sharpness: id }), `Changes the speed the most. Auto goes up and down, to ${SHARPNESS_AUTO.most}x at most, to hold a frame rate.`));
    const hold = this.dial(into, 'holdFps', 'What Auto sharpness aims for.'), least = this.dial(into, 'leastSharp', 'As soft as Auto may get.');
    const max = add(new Choices<FpsLimit>('Max FPS', FPS_LIMITS, (id) => mine.change({ maxFps: id }), '30 keeps a phone cooler, so it stays fast for longer.'));

    const textures = add(new Choices<TextureChoice>('Textures', TEXTURE_CHOICES, (id) => mine.change({ textures: id })));
    textures.announce();
    const depth = add(new Switch('Depth maps', (on) => mine.change({ depth: on }), 'Bumps that stand up and catch the light close to you.'));
    const shadows = add(new Choices<ShadowChoice>('Shadows', SHADOW_CHOICES, (id) => mine.change({ shadows: id }), 'Low is trees and bushes only. Off leaves a soft spot under you.'));
    const foliage = add(new Choices<Level>('Foliage', LEVELS, (id) => mine.change({ foliage: id }), 'How much grass, how many bushes, trees and tiny pebbles are farther off.'));
    const view = add(new Choices<Level>('View distance', LEVELS, (id) => mine.change({ view: id }), 'How far off plants, trees and rocks are drawn.'));

    const mineIs = add(new Choices<AntDetail>('Your ant', ANT_DETAILS, (id) => mine.change({ myAnt: id })));
    const othersAre = add(new Choices<AntDetail>('Other ants', ANT_DETAILS, (id) => mine.change({ otherAnts: id })));
    const fine = (detail: AntDetail, words: string): string => {
      const count = this.options.antTriangles?.(detail) ?? null;
      return count === null ? words : `${count.toLocaleString('en-US')} triangles close up. ${words}`;
    };

    const say = (): void => {
      const { words } = pictures ?? { words: '' };
      textures.say(`Changes the speed a lot.${words === '' ? '' : ` ${words}`}`);
    };
    say();
    const off = pictures?.onChange(say);
    if (off !== undefined) this.offs.push(off);
    this.shows.push((s) => {
      const now = presetOf(s);
      preset.show(now);
      own.hidden = now !== 'custom';
      sharp.show(s.sharpness);
      hold.hidden = least.hidden = s.sharpness !== 'auto';
      max.show(s.maxFps);
      textures.show(s.textures);
      depth.show(s.depth);
      shadows.show(s.shadows);
      foliage.show(s.foliage);
      view.show(s.view);
      mineIs.show(s.myAnt);
      mineIs.say(fine(s.myAnt, 'Always simpler when she looks small.'));
      othersAre.show(s.otherAnts);
      othersAre.say(fine(s.otherAnts, 'Matters most with several ants close to you.'));
    });
  }

  private buildWater(into: HTMLElement): void {
    const water = new Choices<Level>('Water distance', LEVELS, (id) => this.options.mine.change({ water: id }));
    into.append(water.element);
    this.shows.push((s) => {
      water.show(s.water);
      water.say(`${waterWords(s.water)} Past that it is the sea’s colour and the sky in it.`);
    });
  }

  private buildCamera(into: HTMLElement): void {
    const { mine } = this.options;
    this.dial(into, 'fov', 'Lower is closer in, higher is wider. Only what is in view is drawn, so wider is slower.');
    const blur = new Switch('Motion blur', (on) => mine.change({ blur: on }));
    into.append(blur.element);
    this.shows.push((s) => blur.show(s.blur));
    for (const id of ['blurFrom', 'blurFull', 'blurStrength'] as const) this.dial(into, id);
  }

  private buildControls(into: HTMLElement): void {
    const { mine, onArrange } = this.options;
    const lock = new Switch('Movement lock', (on) => mine.change({ lock: on }), 'Slide the joystick into the padlock and she keeps going by herself.');
    this.shows.push((s) => lock.show(s.lock));
    into.append(new Press('set-arrange', 'Buttons and joystick', 'Edit controls', onArrange, 'Move them, change their size, and save, load or share a layout.').element, lock.element);
  }

  /** Things to try out. The settings make way for them. */
  private buildDev(into: HTMLElement): void {
    const { onRecord, onSlow, onStress, onResume } = this.options;
    const run = (name: string, label: string, button: string, words: string, go: (() => void) | undefined): void => {
      if (go === undefined) return;
      into.append(new Press(name, label, button, () => {
        onResume();
        go();
      }, words).element);
    };
    if (onStress !== undefined) {
      const { mine } = this.options, helpers = new Choices<HelperCount>('Helper ants', HELPER_COUNTS, (id) => mine.change({ helpers: id }), 'Test ants who walk with you and help when you grab something too heavy for one. Only in your own world.');
      this.shows.push((s) => helpers.show(s.helpers));
      into.append(helpers.element);
    }
    run('set-record', 'Recorder', 'Record 60 seconds', 'Writes down once a second how fast the game is, where you are, where you look and what is drawn, while you play on. Then you can save it as a file and send it.', onRecord);
    run('set-slow', 'What’s slow?', 'Find out', 'Leaves out one part of the picture at a time and times the rest, to see what costs the most where you are. It takes about a minute, and you stand still for it.', onSlow);
    run('set-stress', 'Stress test', 'Start the test', 'Fills the ground around you with insects until the game gives in, then says how many it could hold. It takes a few minutes, and you stand still for it.', onStress);
  }
}
