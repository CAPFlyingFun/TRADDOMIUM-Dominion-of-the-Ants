/**
 * THE SETTINGS, over the whole screen, as in ARK: Survival Ascended: what there
 * is down the left, one page of it on the right, and how fast the game runs at
 * the top. The game goes on behind it and shows through a little, so a change
 * can be seen, and the frames counted are the real ones.
 *
 * All pages but the world's are what this player set for herself (`mine.ts`):
 * kept on her phone, and nobody else's business.
 */
import { ANT_DETAILS, FPS_LIMITS, LEVELS, presetOf, PRESETS, REFLECTION_WORDS, REFLECTIONS, SHADOW_CHOICES, waterWords, type AntDetail, type FpsLimit, type Level, type Reflections, type ShadowChoice } from '../graphics';
import { pictureSide, TEXTURE_CHOICES, type TextureChoice } from '../ground/materials';
import { REACHES, reachesOf, LEAST_REACH, type ReachSpec } from '../ground/reach';
import { CANDIDATES, CHAT_NOTICES, type ChatNotice, FOOD_SHOWN, type FoodShown, GROUND_SHADERS, HELPER_COUNTS, HER_SHOWN, type HerShown, MAP_SHAPES, MAP_UPS, type MapShape, type MapUp, MY_DEFAULTS, MY_DIALS, NIGHT_DIALS, type DialId, type GroundShader, type HelperCount, type MineBox, type MyDial, type MySettings, POWER_CHOICES, type PowerChoice } from '../mine';
import { SHARPNESS_CHOICES, type Sharpness } from '../scene/sharpness';
import type { Fx } from '../sound/Fx';
import { heardWords } from '../sound/heard';
import { newFx } from '../sound/Hearing';
import { SFX, SFX_IDS } from '../sound/sfx';
import { SETTING_SPECS, SHARPNESS_AUTO, WATCH, type SettingsBox } from '../settings';
import { BUTTON_SETS, type Buttons } from './design';
import { STICKS, type StickKind } from './thumbs';
import { SCREENS, screenWords, type Screen } from './devices';
import { measureGlass, thisScreen } from './glass';
import { buildLifeTests, type LifeTrials } from './LifeTests';
import { buildLivesHere } from './LivesHere';
import type { KeysBox } from '../keys/contract';
import { TOUCH_SHOWN, type TouchShown } from './hands';
import { KeysPage } from './KeysPage';
import { motion, MOTION_WORDS } from './motion';
import { buildAimPage, CROSS_IDS, GLOW_IDS } from './AimPage';
import type { SchoolNow } from './SchoolCard';
import { SharePage } from './SharePage';
import { TILT_MODES, type TiltMode } from './tilt';
import { TUNED, wordOf } from '../tune/autoRun';
import { TunedPanel } from '../tune/TunedPanel';
import { Choices, heading, OwnSlider, Picked, Press, saying, Slider, Swatches, Switch } from './widgets';
import { COLORS } from '../aim/style';
import { NEON } from '../scene/nightLook';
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
  /** Which key does what. Left out: nobody can change that here. */
  readonly keys?: KeysBox;
  readonly pictures?: PicturesNow;
  readonly changeSetting: (id: string, value: number) => void;
  /** The player wants to move the controls about. */
  readonly onArrange: () => void;
  /** Is she given hints, and shall she be; how it is with her in the tutorial anthill, back into it, and out of it. */
  readonly tutorial?: { readonly on: () => boolean; readonly set: (on: boolean) => void; readonly school: () => SchoolNow | null; readonly begin: () => void; readonly leave: () => void };
  /** Start the stress test (`dev/`), or the wildlife test. Left out where there can't be one. */
  readonly onStress?: () => void;
  readonly onWildlife?: () => void;
  /** Record the game for a minute while it is played on (`dev/`). */
  readonly onRecord?: () => void;
  /** Find settings that reach a frame rate on this phone (`tune/`). */
  readonly onAuto?: () => void;
  /** Find out what takes the time in a picture (`dev/`). */
  readonly onSlow?: () => void;
  readonly onSlowGround?: () => void;
  /** Try out growing, hunger and dying (`LifeTests.ts`). Left out in a room. */
  readonly trials?: LifeTrials;
  /** Load the page anew. For tests to do otherwise. */
  readonly onRestart?: () => void;
  /** How many triangles an ant of her kind has, drawn this fine, or null while that isn't known. */
  readonly antTriangles?: (detail: AntDetail) => number | null;
  readonly version: string;
  /** No world is open: it is the start screen's (`ui/MenuSettings.ts`). Every page is there, the first of them this one, and World is about one of her own worlds. */
  readonly before?: { readonly page: PageId; readonly worlds: readonly { readonly id: string; readonly name: string }[]; readonly world: string; readonly onWorld: (id: string) => void };
  /** Back to the menu, and back to the game. */
  readonly onBack: () => void;
  readonly onResume: () => void;
}

/** `detail` and `tune` are Graphics' own second pages, and `keys` and `aim` are Controls'. They have no tab. */
export type PageId = 'detail' | 'tune' | 'keys' | 'aim' | 'hear' | 'graphics' | 'water' | 'camera' | 'sound' | 'controls' | 'chat' | 'world' | 'dev' | 'share';

const PAGES: readonly (readonly [PageId, string])[] = [
  ['graphics', 'Graphics'], ['water', 'Water'], ['camera', 'Camera'], ['sound', 'Sound'], ['controls', 'Controls'], ['chat', 'Chat'], ['world', 'World'], ['dev', 'DEV'], ['share', 'Copy and share'],
];

/** What Reset puts back, page by page. The pages that aren't here have no Reset, but for the world's own. */
const RESETS: Readonly<Partial<Record<PageId, readonly (keyof MySettings)[]>>> = {
  graphics: ['textures', 'depth', 'wetShine', 'shadows', 'foliage', 'view', 'water', 'sharpness', 'holdFps', 'leastSharp', 'maxFps', 'myAnt', 'otherAnts', 'film', 'filmStrength', 'shafts', 'nightAuto', 'nightColor', 'nightStrength', 'nightLine'],
  detail: ['textureReach', 'materialReach', 'ownReach'],
  tune: ['holdFps', 'autoLocks'],
  water: ['water', 'reflections'],
  camera: ['fov', 'blur', 'blurFrom', 'blurFull', 'blurStrength'],
  sound: ['ambience', 'effects', 'footsteps', 'othersNear'],
  aim: [...CROSS_IDS, ...GLOW_IDS],
  controls: ['lock', 'buttons', 'screen', 'touchShown', 'tilt', 'tiltSense', 'pitchSense', 'minimap', 'herSmall', 'herBig', 'mapUp', 'bigUp', 'mapShape', 'foodSmall', 'foodBig', 'mapQuests', 'mapPins', 'mapFriends', 'mapShelters', 'foeHealth', 'hurtGlow', 'foeSign'],
  chat: ['chatButton', 'chatTimes', 'chatNotice', 'chatComings'],
};

const SECOND: Readonly<Partial<Record<PageId, string>>> = { detail: 'Advanced Detail', tune: 'Automatic settings', keys: 'Keyboard and mouse', aim: 'Crosshair and highlights', hear: 'Sound test' };
const FIRST_OF: Readonly<Partial<Record<PageId, PageId>>> = { detail: 'graphics', tune: 'graphics', keys: 'controls', aim: 'controls', hear: 'sound' };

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
  private readonly keys: KeysPage | null;
  private readonly shows: ((s: MySettings) => void)[] = [];
  private readonly offs: (() => void)[] = [];
  /** What the sounds are tried out on (Sound → Sound test). */
  private tried: Fx | null = null;
  private page: PageId = 'graphics';

  constructor(private readonly options: SettingsScreenOptions) {
    const { element } = this, { mine, onStress, onRecord, before } = options;
    const there = PAGES.filter(([id]) => id !== 'dev' || onStress !== undefined || onRecord !== undefined || before !== undefined);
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
      <div class="set-pages">${there.map(([id]) => `<div class="set-page set-${id}" id="page-${id}" role="tabpanel" aria-labelledby="tab-${id}" hidden></div>`).join('')}${Object.entries(SECOND).map(([id, label]) => `<div class="set-page set-${id}" id="page-${id}" role="region" aria-label="${label}" hidden></div>`).join('')}</div>`;
    const find = <E extends HTMLElement>(what: string): E => element.querySelector(what) as E;
    this.busy = find('.set-busy');
    this.fps = find('.set-fps');
    this.slowest = find('.set-slowest');
    this.title = find('h2');
    this.reset = find('.set-reset');
    for (const id of [...there.map(([page]) => page), 'detail' as const, 'tune' as const, 'keys' as const, 'aim' as const, 'hear' as const]) this.pages.set(id, find(`#page-${id}`));

    if (before !== undefined) {
      this.page = before.page;
      this.buildWhich(this.pages.get('world') as HTMLElement, before);
      // There is nothing to go back to, and nothing that runs.
      find('.set-resume').hidden = find('.set-speed').hidden = true;
    }
    this.buildGraphics(this.pages.get('graphics') as HTMLElement);
    this.buildDetail(this.pages.get('detail') as HTMLElement);
    this.buildAuto(this.pages.get('tune') as HTMLElement);
    this.buildWater(this.pages.get('water') as HTMLElement);
    this.buildCamera(this.pages.get('camera') as HTMLElement);
    this.buildSound(this.pages.get('sound') as HTMLElement);
    this.buildControls(this.pages.get('controls') as HTMLElement);
    this.buildChat(this.pages.get('chat') as HTMLElement);
    this.shows.push(buildAimPage(this.pages.get('aim') as HTMLElement, mine));
    this.keys = options.keys === undefined ? null : new KeysPage(this.pages.get('keys') as HTMLElement, options.keys);
    this.world = new WorldPage(this.pages.get('world') as HTMLElement, options.settings, options.changeSetting);
    if (this.pages.has('dev')) this.buildDev(this.pages.get('dev') as HTMLElement);
    this.share = new SharePage(this.pages.get('share') as HTMLElement, mine, options.version, (on) => element.classList.toggle('is-typing', on));

    const show = (s: MySettings): void => {
      for (const each of this.shows) each(s);
    };
    show(mine.now);
    this.offs.push(mine.onChange(show));
    find('.set-back').addEventListener('click', () => {
      const first = FIRST_OF[this.page];
      if (first === undefined) options.onBack();
      else this.turnTo(first);
    });
    find('.set-resume').addEventListener('click', () => options.onResume());
    this.reset.addEventListener('click', () => {
      const ids = RESETS[this.page];
      if (this.page === 'world') this.world.reset();
      else if (this.page === 'keys') this.keys?.reset();
      else if (ids !== undefined) mine.change(Object.fromEntries(ids.map((id) => [id, MY_DEFAULTS[id]])));
    });
    for (const tab of element.querySelectorAll<HTMLElement>('[data-page]')) tab.addEventListener('click', () => this.turnTo(tab.dataset.page as PageId));
  }

  /** It is there or it isn't, on the page it was left on. */
  show(on: boolean): void {
    this.element.hidden = !on;
    this.keys?.still();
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
    this.keys?.dispose();
    this.element.remove();
  }

  private turnTo(page: PageId): void {
    this.page = page;
    this.keys?.still();
    for (const [id, element] of this.pages) element.hidden = id !== page;
    for (const tab of this.element.querySelectorAll<HTMLElement>('[data-page]')) tab.setAttribute('aria-selected', String(tab.dataset.page === (FIRST_OF[page] ?? page)));
    this.title.textContent = SECOND[page] ?? PAGES.find(([id]) => id === page)?.[1] ?? '';
    // Its changes are small and lie on the ground, so more of the game shows through.
    this.element.classList.toggle('is-looking', page === 'detail');
    this.reset.hidden = page !== 'world' && page !== 'keys' && RESETS[page] === undefined;
    (this.element.querySelector('.set-pages') as HTMLElement).scrollTop = 0;
    if (page === 'hear') this.tried?.prepare();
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
    }, 'Sets everything but sharpness, FPS, ants and Advanced Detail. What you can climb or hide behind near you stays the same.'));
    preset.element.classList.add('set-preset');
    const own = preset.element.querySelector('[data-choice="custom"]') as HTMLButtonElement;

    if (this.options.onAuto !== undefined || this.options.before !== undefined) add(new Press('set-open-tune', SECOND.tune as string, 'Open', () => this.turnTo('tune'), 'Finds settings that reach the frame rate you want on this phone.'));

    const sharp = add(new Choices<Sharpness>('Sharpness', SHARPNESS_CHOICES, (id) => mine.change({ sharpness: id }), `Changes the speed the most. Auto goes up and down, to ${SHARPNESS_AUTO.most}x at most, to hold a frame rate.`));
    const hold = this.dial(into, 'holdFps', 'What Auto sharpness aims for.'), least = this.dial(into, 'leastSharp', 'As soft as Auto may get.');
    const max = add(new Choices<FpsLimit>('Max FPS', FPS_LIMITS, (id) => mine.change({ maxFps: id }), '30 keeps a phone cooler, so it stays fast for longer.'));

    const textures = add(new Choices<TextureChoice>('Textures', TEXTURE_CHOICES, (id) => mine.change({ textures: id })));
    textures.announce();
    const depth = add(new Switch('Depth maps', (on) => mine.change({ depth: on }), 'Bumps that stand up and catch the light close to you.'));
    const wet = add(new Switch('Wet and shiny', (on) => mine.change({ wetShine: on }), 'Wet sand by the sea and wet ground in the rain. Sun and sky on shells, dew, wet pebbles and leaves.'));
    const shadows = add(new Choices<ShadowChoice>('Shadows', SHADOW_CHOICES, (id) => mine.change({ shadows: id }), 'Low is trees and bushes only. Off leaves a soft spot under you.'));
    const foliage = add(new Choices<Level>('Foliage', LEVELS, (id) => mine.change({ foliage: id }), 'How much grass, how many bushes, trees and tiny pebbles are farther off.'));
    const view = add(new Choices<Level>('View distance', LEVELS, (id) => mine.change({ view: id }), 'How far off plants, trees and rocks are drawn.'));

    const mineIs = add(new Choices<AntDetail>('Your ant', ANT_DETAILS, (id) => mine.change({ myAnt: id })));
    const othersAre = add(new Choices<AntDetail>('Other ants', ANT_DETAILS, (id) => mine.change({ otherAnts: id })));
    into.append(new Press('set-open-detail', SECOND.detail as string, 'Open', () => this.turnTo('detail'), 'How far from you the textures and the ground’s small details reach.').element);
    // Done to the finished picture, so they come after everything that makes it.
    const film = add(new Switch('Film finish', (on) => mine.change({ film: on }), 'Deeper darks, softer brights that never burn out to white, a glow round what is really bright, darker corners and fine grain.'));
    const filmIs = this.dial(into, 'filmStrength', '100% is how it was made to look.');
    const shafts = add(new Switch('Sun shafts', (on) => mine.change({ shafts: on }), 'Shafts of light between grass, leaves and stems when you look toward a low sun, and haze that fades far hills and the sea into the sky.'));
    into.append(heading('Night Vision'));
    const night = add(new Switch('Night Vision', (on) => mine.change({ night: on }), 'Everything black, with glowing outlines. It is under View too.'));
    const nightAuto = add(new Switch('On by itself at night', (on) => mine.change({ nightAuto: on }), 'It comes on at nightfall and goes off at dawn. You can still turn it on and off yourself.'));
    const nightColor = add(new Swatches('Outline color', [{ id: NEON, label: 'Neon green' }, ...COLORS.slice(1)], (id) => mine.change({ nightColor: id })));
    this.dial(into, 'nightStrength');
    this.dial(into, 'nightLine');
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
      wet.show(s.wetShine);
      shadows.show(s.shadows);
      foliage.show(s.foliage);
      view.show(s.view);
      mineIs.show(s.myAnt);
      mineIs.say(fine(s.myAnt, 'Always simpler when she looks small.'));
      othersAre.show(s.otherAnts);
      othersAre.say(fine(s.otherAnts, 'Matters most with several ants close to you.'));
      film.show(s.film);
      filmIs.hidden = !s.film;
      shafts.show(s.shafts);
      night.show(s.night);
      nightAuto.show(s.nightAuto);
      nightColor.show(s.nightColor);
    });
  }

  /** The frame rate she wants, what is not to be touched for it, and off it goes. */
  private buildAuto(into: HTMLElement): void {
    const { mine, onAuto, onResume } = this.options;
    into.append(saying('The game tries different settings on your phone and shows you the best it found. You choose whether to keep them.'));
    this.dial(into, 'holdFps', 'Auto sharpness aims for this too.');
    if (this.options.before !== undefined) into.append(saying('It measures the place you’re in, so start it from this page in the game.'));
    else into.append(new Press('set-tune-start', 'Find the best settings', 'Start', () => {
      onResume();
      onAuto?.();
    }, 'Measures the place you’re in. Do it once deep in a nest and once outside, somewhere busy. It takes about two minutes, and you stand still.').element);
    const back = new Press('set-tune-back', 'Settings from before', 'Put back', () => mine.putBack(), 'What you had before you kept the last ones it found.');
    const measured = new TunedPanel(mine);
    this.shows.push(() => measured.show());
    into.append(back.element, heading('What your phone can do'), measured.element, heading('Lock what you want to keep as it is'));
    for (const { id, label } of TUNED) {
      const row = new Switch(`Lock ${label.toLowerCase()}`, (on) => mine.change({ autoLocks: TUNED.map((t) => t.id).filter((t) => (t === id ? on : mine.now.autoLocks.includes(t))) }));
      this.shows.push((s) => {
        row.show(s.autoLocks.includes(id));
        row.say(`Now ${wordOf(id, s)}`);
      });
      into.append(row.element);
    }
    this.shows.push(() => {
      back.element.hidden = !mine.canPutBack;
    });
  }

  /** Two numbers that move all the distances, and then each of them. */
  private buildDetail(into: HTMLElement): void {
    const { mine } = this.options;
    into.append(saying('Changes only how things look, at once, while the game goes on. 100% is how far it all reached up to v3.0.33.'));
    this.dial(into, 'textureReach', 'Moves the texture distances below together.');
    this.dial(into, 'materialReach', 'How much is worked out for each dot of the ground and the nest’s walls. Moves its distances below together.');
    const row = (spec: ReachSpec): void => {
      const { id, label, most, pixels } = spec;
      const slider = new OwnSlider({ id: `reach-${id}`, label, unit: 'cm', value: spec.at, min: LEAST_REACH, max: most, step: 0.5 }, (value) => mine.change({ ownReach: { ...mine.now.ownReach, [id]: value } }), () => {
        const { [id]: _, ...rest } = mine.now.ownReach;
        mine.change({ ownReach: rest });
      });
      this.shows.push((s) => {
        slider.show(reachesOf(s)[id]);
        slider.own(s.ownReach[id] !== undefined);
        // A picture has no finer sizes than its own.
        const side = s.textures === 'original' ? 0 : pictureSide(s.textures);
        slider.say(pixels === undefined || side >= pixels ? '' : side === 0 ? 'Does nothing without textures.' : `Does nothing while your textures are ${side} pixels.`);
      });
      into.append(slider.element);
    };
    for (const [name, words] of [['texture', 'Texture distances from you'], ['material', 'Material complexity distances from you']] as const) {
      into.append(heading(words));
      REACHES.filter((r) => r.row === name).forEach(row);
    }
  }

  private buildWater(into: HTMLElement): void {
    const water = new Choices<Level>('Water distance', LEVELS, (id) => this.options.mine.change({ water: id }));
    const reflections = new Choices<Reflections>('Reflections', REFLECTIONS, (id) => this.options.mine.change({ reflections: id }));
    into.append(water.element, reflections.element);
    this.shows.push((s) => {
      water.show(s.water);
      water.say(`${waterWords(s.water)} Past that it is the sea’s colour and the sky in it.`);
      reflections.show(s.reflections);
      reflections.say(REFLECTION_WORDS[s.reflections]);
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

  /** How loud it is, and what is to be heard just now: with that a phone that keeps quiet can be told from a place that is. */
  private buildSound(into: HTMLElement): void {
    const line = document.createElement('p'), { mine } = this.options;
    line.className = 'set-note set-heard';
    this.dial(into, 'ambience', 'The sea, the jungle, the night and the nest, by where she is. They play with the phone on silent too, so use the volume buttons.');
    this.dial(into, 'effects', 'Steps, jaws, wings, her call, and what others near her do.');
    const steps = new Switch('Footsteps', (on) => mine.change({ footsteps: on }), 'Her own steps, by how fast she goes and what she walks on.');
    const others = new Switch('Others nearby', (on) => mine.change({ othersNear: on }), 'Nestmates, other players and animals near her, softer the farther off.');
    this.shows.push((s) => steps.show(s.footsteps), (s) => others.show(s.othersNear));
    into.append(steps.element, others.element, new Press('set-open-hear', SECOND.hear as string, 'Open', () => this.turnTo('hear'), 'Every sound of the game, with a button each.').element);
    this.buildHear(this.pages.get('hear') as HTMLElement);
    // On the start screen nothing plays.
    if (this.options.before !== undefined) return;
    into.append(line);
    const say = (): void => {
      const words = heardWords();
      if (!into.hidden && line.textContent !== words) line.textContent = words;
    };
    const every = window.setInterval(say, 500);
    this.offs.push(() => window.clearInterval(every));
    line.textContent = heardWords();
  }

  /** Every sound there is, by its name, with a button: to hear each on this phone and say which isn't right. */
  private buildHear(into: HTMLElement): void {
    const { mine } = this.options, fx = this.tried = newFx(mine.now.effects / 100), note = saying('Tap one to hear it. Tap again for another take.');
    this.shows.push((s) => fx.setVolume(s.effects / 100));
    this.offs.push(() => fx.dispose());
    into.append(note);
    let group = '';
    for (const id of SFX_IDS) {
      const { name, group: under, takes, loop } = SFX[id];
      if (under !== group) into.append(heading(group = under));
      into.append(new Press(`set-hear-${id}`, name, 'Play', () => {
        fx.play([{ id, gain: 1, rate: 1, pan: 0, far: 0 }]);
        note.textContent = mine.now.effects <= 0 ? 'Effects is turned all the way down.' : fx.has(id) === false ? `${name}: there is no sound for it yet.` : fx.has(id) === null ? `${name}: still loading. Tap again.` : `${name}${loop !== undefined ? ', a loop' : takes > 1 ? `, one of ${takes} takes` : ''}`;
      }).element);
    }
  }

  private buildControls(into: HTMLElement): void {
    const { mine, onArrange, tutorial, onResume } = this.options;
    const lock = new Switch('Movement lock', (on) => mine.change({ lock: on }), 'Slide the joystick into the padlock and she keeps going by herself.');
    this.shows.push((s) => lock.show(s.lock));
    const buttons = new Choices<Buttons>('Buttons', BUTTON_SETS, (id) => mine.change({ buttons: id }), 'Hotbar: slots for what she can do, and one button that says what it would do. One for each: Bite, Grip, Grab, Eat, Rest and Travel each have their own. Both keep the places you gave them.');
    this.shows.push((s) => buttons.show(s.buttons));
    const stick = new Choices<StickKind>('Joystick', STICKS, (id) => mine.change({ stick: id }), 'Fixed: always there, where you put it in Edit controls. Floating: hidden until your thumb lands anywhere on that half of the screen, and then right under it.');
    this.shows.push((s) => stick.show(s.stick));
    const cross = new Press('set-open-aim', SECOND.aim as string, 'Open', () => this.turnTo('aim'), 'Its style, color and size, and what lights up near you.');
    into.append(new Press('set-arrange', 'Buttons and joystick', 'Edit controls', onArrange, 'Move them, change their size and how clearly they show, and save, load or share a layout.').element, buttons.element, stick.element, cross.element, this.buildScreen(), lock.element);
    if (tutorial !== undefined) {
      const taught = new Switch('Hints', (on) => tutorial.set(on), 'A short line when there is something new to do.');
      const go = (does: () => void) => (): void => {
        onResume();
        does();
      };
      const begin = new Press('set-tutorial', 'Tutorial from the beginning', 'Start over', go(tutorial.begin), 'Takes you back into the tutorial anthill for a visit. You keep everything, and when you leave you’re back where you stood.');
      const leave = new Press('set-tutorial-out', 'Tutorial', '', go(tutorial.leave));
      this.shows.push(() => {
        const now = tutorial.school();
        taught.show(tutorial.on());
        // Out of the start screen there is nobody to be taken there.
        begin.element.hidden = now !== null || this.options.before !== undefined;
        leave.element.hidden = now === null || !(now.mayGo || now.through);
        (leave.element.querySelector('button') as HTMLElement).textContent = now?.through === true ? 'Go out' : now?.visits === true ? 'Leave' : 'Skip';
      });
      into.append(taught.element, begin.element, leave.element);
    }
    const TILTS = 'In flight: tilt left or right to turn, away from you to dive and toward you to climb. The joystick becomes a throttle that stays where you leave it. Always: on foot, small tilts also turn the camera.';
    const tilt = new Choices<TiltMode>('Tilt controls', TILT_MODES, (id) => mine.change({ tilt: id }), TILTS).announce();
    into.append(tilt.element);
    const senses = [this.dial(into, 'tiltSense', 'Higher needs less tilt.'), this.dial(into, 'pitchSense', 'Higher needs less tilt.')];
    const LEVEL = 'However you hold the phone now becomes level. Each take-off does this too.';
    const center = new Press('set-center', 'Center', 'Center', () => {
      motion.tilt.center();
      center.say('Set. The way you hold it now is level.');
    }, LEVEL);
    const show = (): void => {
      const { tilt: mode } = mine.now;
      tilt.show(mode);
      tilt.say((mode !== 'off' && MOTION_WORDS[motion.state]) || TILTS);
      for (const row of senses) row.hidden = mode === 'off';
      // What is level is measured anew in every game.
      center.element.hidden = mode === 'off' || this.options.before !== undefined;
      center.say(LEVEL);
    };
    this.shows.push(show);
    this.offs.push(motion.onChange(show));
    const health = new Switch('Animals’ health', (on) => mine.change({ foeHealth: on }), 'How much the animal you fight can still take. Off, you tell by how it moves.');
    this.shows.push((s) => health.show(s.foeHealth));
    const glows = new Switch('Red edge when hurt', (on) => mine.change({ hurtGlow: on }), 'The edge of the picture glows for a moment, brighter the harder the blow.');
    this.shows.push((s) => glows.show(s.hurtGlow));
    const signs = new Switch('Warning from outside the picture', (on) => mine.change({ foeSign: on }), 'A sign on the side an animal is about to strike you from when you can’t see it.');
    this.shows.push((s) => signs.show(s.foeSign));
    const touch = new Choices<TouchShown>('Touch controls', TOUCH_SHOWN, (id) => mine.change({ touchShown: id }), 'Automatic hides them while you use a keyboard and brings them back when you touch the screen.');
    this.shows.push((s) => touch.show(s.touchShown));
    into.append(center.element, heading('Keyboard and mouse'), touch.element, ...(this.options.keys === undefined ? [] : [new Press('set-open-keys', 'Keys', 'Open', () => this.turnTo('keys'), 'Which key or mouse button does what.').element]), heading('In a fight'), glows.element, signs.element, health.element);
    this.buildMaps(into);
  }

  /** What she wants of what is said in a room (`ChatView.ts`). It is all hers alone: nobody else in the room has to do with it. */
  private buildChat(into: HTMLElement): void {
    const { mine } = this.options;
    const button = new Switch('Chat button', (on) => mine.change({ chatButton: on }), 'In rooms, where there is somebody to talk to. The number on it is what you haven’t read. Edit controls moves it and changes its size.');
    const times = new Switch('Time stamps', (on) => mine.change({ chatTimes: on }), 'When each line was said, by your phone’s own clock.');
    const notice = new Choices<ChatNotice>('Chat notifications', CHAT_NOTICES, (id) => mine.change({ chatNotice: id }), 'Small messages at the top. Tap one to open the chat. @ and your name, or @all, is a mention.');
    notice.element.classList.add('set-words');
    const comings = new Switch('Who comes and goes', (on) => mine.change({ chatComings: on }), 'Small gray lines when somebody joins, leaves or dies.');
    this.shows.push((s) => {
      button.show(s.chatButton);
      times.show(s.chatTimes);
      notice.show(s.chatNotice);
      comings.show(s.chatComings);
    });
    into.append(button.element, times.element, notice.element, comings.element);
  }

  /** The small map, and what is marked on it and on the big one. */
  /** Which phone this is, or what it is taken for (`devices.ts`). */
  private buildScreen(): HTMLElement {
    const { mine } = this.options, SAYS = 'Whatever you haven’t moved yourself keeps clear of the camera and the round corners, also when you turn the phone round.';
    const named = ({ id, name, also }: Screen): { id: string; label: string } => ({ id, label: also === undefined ? name : `${name} (${also})` }), sorts = [['iPhone', /^iphone/], ['iPad', /^ipad/], ['Other', /^(phone|computer)$/]] as const;
    const screen = new Picked('Your screen', [{ id: 'auto', label: 'Automatic' }], sorts.map(([label, is]) => ({ label, choices: SCREENS.filter((s) => is.test(s.id)).map(named) })), (id) => mine.change({ screen: id }));
    this.shows.push((s) => {
      screen.show(s.screen);
      screen.say(s.screen === 'auto' ? `Found: ${screenWords(thisScreen(measureGlass()))}. ${SAYS}` : SAYS);
    });
    return screen.element;
  }

  private buildMaps(into: HTMLElement): void {
    const { mine } = this.options;
    const map = new Switch('Minimap', (on) => mine.change({ minimap: on }), 'What lies around you. Tap it for the big map, which is in the menu too. Edit controls moves it and changes its size.');
    const shape = new Choices<MapShape>('Shape', MAP_SHAPES, (id) => mine.change({ mapShape: id })), up = new Choices<MapUp>('Minimap direction', MAP_UPS, (id) => mine.change({ mapUp: id }), 'Track up: the way your camera looks is at the top.'), bigUp = new Choices<MapUp>('Big map direction', MAP_UPS, (id) => mine.change({ bigUp: id }), 'The compass button on the map changes it too.');
    const HER = 'Ant + camera: an arrow in your ant’s own colors for the way it goes, and a cone for where the camera looks.';
    const her = new Choices<HerShown>('You on the minimap', HER_SHOWN, (id) => mine.change({ herSmall: id }), HER), bigHer = new Choices<HerShown>('You on the big map', HER_SHOWN, (id) => mine.change({ herBig: id }));
    const FOOD = 'Smart: when supplies are low. Nearby: what you’ve found within the minimap’s range. All: everything you’ve found.';
    const small = new Choices<FoodShown>('Food and water, minimap', FOOD_SHOWN, (id) => mine.change({ foodSmall: id }), FOOD), big = new Choices<FoodShown>('Food and water, big map', FOOD_SHOWN, (id) => mine.change({ foodBig: id }), 'The same, for the big map.');
    this.shows.push((s) => {
      map.show(s.minimap);
      shape.show(s.mapShape);
      up.show(s.mapUp);
      bigUp.show(s.bigUp);
      her.show(s.herSmall);
      bigHer.show(s.herBig);
      small.show(s.foodSmall);
      big.show(s.foodBig);
      up.element.hidden = her.element.hidden = shape.element.hidden = small.element.hidden = !s.minimap;
    });
    into.append(heading('Maps'), map.element, shape.element, her.element, bigHer.element, up.element, bigUp.element, small.element, big.element);
    for (const [id, label, words] of [['mapQuests', 'Quest targets', ''], ['mapPins', 'Waypoints', ''], ['mapFriends', 'Friends', 'Your nestmates. Nobody else is ever on the map.'], ['mapShelters', 'Nests', 'Your own, and those you’ve found.']] as const) {
      const row = new Switch(label, (on) => mine.change({ [id]: on }), words);
      this.shows.push((s) => row.show(s[id]));
      into.append(row.element);
    }
  }

  /** The world's own numbers for a fight, to be tuned for a while. */
  private buildFight(into: HTMLElement): void {
    const { settings, changeSetting } = this.options, page = document.createElement('div');
    into.append(page);
    const fight = new WorldPage(page, settings, changeSetting, ['fight', 'The worm, for everyone in this world']);
    page.append(new Press('set-fight-reset', 'All seven', 'As they were', () => fight.reset(), '0.4× is 60% slower than the worm was made. For Holding on, higher strength means she is thrown off later.').element);
    const merit = new WorldPage(page, settings, changeSetting, ['merit', 'XP from fights, for everyone in this world']);
    page.append(new Press('set-merit-reset', 'All six', 'As they were', () => merit.reset(), 'How much of an animal’s XP she gets, by what she did. She has to be near it and awake.').element);
    this.offs.push(() => (fight.dispose(), merit.dispose()));
  }

  /** Who goes with a young one, and how many live in a nest: the world's own numbers too. And what her guardians are at, in words, on this screen only. */
  private buildGuards(into: HTMLElement): void {
    const { settings, changeSetting, mine } = this.options, page = document.createElement('div');
    into.append(page);
    const guards = new WorldPage(page, settings, changeSetting, ['guard', 'Guardians, companions and colony, for everyone in this world']);
    const words = new Switch('Guardian info', (on) => mine.change({ guardWords: on }), 'What each of your guardians is doing and why, how far off she is, and her health. On your screen only.');
    this.shows.push((s) => words.show(s.guardWords));
    page.append(new Press('set-guard-reset', 'All six', 'As they were', () => guards.reset(), 'Guardians go with you from Juvenile on. The minutes are ones you play.').element, words.element);
    this.offs.push(() => guards.dispose());
  }

  /** What running takes of her breath, the same for everyone in the world. */
  private buildStamina(into: HTMLElement): void {
    const { settings, changeSetting } = this.options, page = document.createElement('div');
    into.append(page);
    const stamina = new WorldPage(page, settings, changeSetting, ['stamina', 'Stamina, for everyone in this world']);
    page.append(new Press('set-stamina-reset', 'All three', 'As they were', () => stamina.reset(), 'By how fast she really goes against her own top speed. At 0% her stamina comes back fastest, at the first number it holds steady, and at 100% it goes fastest.').element);
    this.offs.push(() => stamina.dispose());
  }

  /** Which of her worlds the page is about. */
  private buildWhich(into: HTMLElement, { worlds, world, onWorld }: NonNullable<SettingsScreenOptions['before']>): void {
    const words = 'Your own worlds each have their own numbers. A room’s are changed in the room.', now = worlds.find((w) => w.id === world);
    if (worlds.length < 2) {
      into.append(saying(`For ${now?.name ?? 'your world'}. ${words}`));
      return;
    }
    const which = new Picked('Which world', worlds.map(({ id, name }) => ({ id, label: name })), [], onWorld, words);
    which.show(world);
    into.append(which.element);
  }

  /** Presets to be measured first, and the way back to what she had. */
  private buildCandidates(into: HTMLElement): void {
    const { mine } = this.options, back = new Press('set-candidate-back', 'Settings from before', 'Put back', () => mine.putBack(), 'What you had before you tried it.');
    const rows = CANDIDATES.map(({ id, label, from, set }) => new Press(`set-candidate-${id}`, `${label} (candidate)`, 'Try it', () => mine.keepTried(set, mine.now), `Graphics only. ${from}.`));
    this.shows.push(() => {
      back.element.hidden = !mine.canPutBack;
    });
    into.append(...rows.map((r) => r.element), back.element);
  }

  /** Things to try out. The settings make way for them. */
  /** How strong each kind of thing is in Night Vision, to be tried out while looking at it. */
  private buildNight(into: HTMLElement): void {
    const { mine } = this.options;
    into.append(heading('Night Vision'), saying('How strong the outline of each kind of thing is, as a share of the Outline intensity on the Graphics page.'));
    for (const id of NIGHT_DIALS) this.dial(into, id, id === 'nightSilk' ? 'Up close. It gets less with every step away. Antenna Sense lights webs up.' : id === 'nightSky' ? 'How bright they are. They have no outlines.' : '');
    into.append(new Press('set-night', 'As it was made', 'Put back', () => mine.change(Object.fromEntries(NIGHT_DIALS.map((id) => [id, MY_DEFAULTS[id]])))).element);
  }

  private buildDev(into: HTMLElement): void {
    const { onRecord, onSlow, onSlowGround, onStress, onWildlife, onResume, trials, before } = this.options, alone = onStress !== undefined || before !== undefined;
    if (before !== undefined) into.append(saying('The recorder, the tests that measure the game and those for growing and hunger are on this page while you play.'));
    const run = (name: string, label: string, button: string, words: string, go: (() => void) | undefined): void => {
      if (go === undefined) return;
      into.append(new Press(name, label, button, () => {
        onResume();
        go();
      }, words).element);
    };
    if (alone) {
      const { mine } = this.options, helpers = new Choices<HelperCount>('Helper ants', HELPER_COUNTS, (id) => mine.change({ helpers: id }), 'Test ants who walk with you and help when you grab something too heavy for one. Only in your own world.');
      this.shows.push((s) => helpers.show(s.helpers));
      into.append(helpers.element);
    }
    if (alone) {
      const { settings, changeSetting } = this.options, words = { requireTutorial: 'Off, whoever is new begins outside at the nest she picked, a hatchling all the same.', allowSkipping: 'On, the tutorial can be skipped, for no growth and no XP.' };
      for (const id of ['requireTutorial', 'allowSkipping'] as const) {
        const row = new Switch(SETTING_SPECS.find((s) => s.id === id)?.label ?? id, (on) => changeSetting(id, on ? 1 : 0), `${words[id]} For custom rooms later. Only in your own world.`);
        const show = (): void => row.show(settings.now[id] > 0);
        show();
        this.offs.push(settings.onChange(show));
        into.append(row.element);
      }
    }
    this.buildCandidates(into);
    const { mine: own } = this.options, controller = new Switch('Controller', (on) => own.change({ controller: on }), 'Being prepared. The sticks walk and look, the buttons do what the keys do. The menus still need a finger or a mouse.');
    this.shows.push((s) => controller.show(s.controller));
    into.append(controller.element);
    if (trials !== undefined) {
      this.shows.push(buildLifeTests(into, trials, onResume));
      const animals = new Switch('Show what animals are at', (on) => own.change({ animalWords: on }), `A line over each animal near you: what it is, how hungry, and what it is doing with whom. Spiders and beetles up to ${WATCH.big / 100} m away, the nearest small ones up to ${WATCH.small / 100} m. On your screen only.`);
      this.shows.push((s) => animals.show(s.animalWords));
      into.append(animals.element);
    }
    if (trials?.livesHere !== undefined) {
      const say = buildLivesHere(into, trials.livesHere), every = window.setInterval(() => {
        if (!this.element.hidden && !into.hidden) say();
      }, 500);
      this.shows.push(say);
      this.offs.push(() => window.clearInterval(every));
    }
    this.buildNight(into);
    this.buildGuards(into);
    this.buildStamina(into);
    this.buildFight(into);
    const { mine } = this.options, shader = new Choices<GroundShader>('Ground shader', GROUND_SHADERS, (id) => mine.change({ groundShader: id }), 'Painted once: the ground around you is painted when you come to it, and after that only looked at. From higher up it is worked out as before. Every frame: worked out again for every picture, as it was before. Original: as it was up to v3.0.33, without the material distances.');
    this.shows.push((s) => shader.show(s.groundShader));
    into.append(shader.element);
    const power = new Choices<PowerChoice>('Graphics power', POWER_CHOICES, (id) => mine.change({ power: id }), 'What the browser is asked for. High performance ran slower than Default on some iPhones. Counts from the next start of the game.');
    const smooth = new Switch('Edge smoothing', (on) => mine.change({ smoothEdges: on }), 'Off, edges are rougher and there is less to draw. Counts from the next start of the game.');
    this.shows.push((s) => {
      power.show(s.power);
      smooth.show(s.smoothEdges);
    });
    into.append(power.element, smooth.element, new Press('set-restart', 'Start the game again', 'Restart', this.options.onRestart ?? ((): void => window.location.reload()), 'For the two above. You come back to the start screen, and your world is kept.').element);
    run('set-record', 'Recorder', 'Record 60 seconds', 'Writes down once a second how fast the game is, where you are, where you look and what is drawn, while you play on. Then you can save it as a file and send it.', onRecord);
    run('set-slow', 'What’s slow?', 'Find out', 'Leaves out one part of the picture at a time and times the rest, to see what costs the most where you are. It takes a bit over a minute, and you stand still for it.', onSlow);
    run('set-slow-ground', 'What’s slow in the ground?', 'Find out', 'The same for the pieces the close ground’s colors are made of. Stand outside on the ground. It first waits up to 20 seconds for your phone to settle, then takes a bit over a minute. The ground looks odd meanwhile.', onSlowGround);
    run('set-stress', 'Stress test', 'Start the test', 'Fills the ground around you with insects until the game gives in, then says how many it could hold. It takes a few minutes, and you stand still for it.', onStress);
    run('set-wildlife', 'Wildlife test', 'Start the test', 'Does your phone hold all the animals the creature sheet has for the place you stand at? A few come first, then all of them, then more. It takes under two minutes, and you stand still for it.', onWildlife);
  }
}
