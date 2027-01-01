/**
 * WHAT EACH PLAYER SETS FOR HERSELF: how fast she likes to go within what the
 * world allows, and how it looks. Kept on this phone. The world never hears of
 * any of it, so nothing here may let her do more than the world's own numbers
 * (`settings.ts`) let everybody do: her speed is one of the world's five.
 *
 * `dials` are the numbers with a slider; the rest are choices.
 */
import { isPaceId, PACES, type PaceId } from './ants/paces';
import { type Kind, NEON } from './scene/nightLook';
import { NIGHT } from './settings';
import { AMBER, CROSS_STYLES, PALE_GOLD, readColor, type CrossStyle } from './aim/style';
import candidates from './data/candidates.json';
import { isAntDetail, isFpsLimit, isLevel, isReflections, isShadowChoice, PRESETS, type AntDetail, type FpsLimit, type MyGraphics, type Reflections } from './graphics';
import { isTextureChoice } from './ground/materials';
import { readOwn, type ReachChoice } from './ground/reach';
import { SCREENS } from './controls/devices';
import { TOUCH_SHOWN, type TouchShown } from './controls/hands';
import { STICKS, type StickKind } from './controls/thumbs';
import { isTiltMode, type TiltMode } from './controls/tilt';
import { isSharpness, type Sharpness } from './scene/sharpness';
import { FAR_IDS, type FarId } from './orders/contract';
import { isTuneId, triedOf, type TuneId } from './tune/autoRun';
import { TuneBook } from './tune/TuneBook';

/** A number that can be moved: everything a slider needs to know about it. */
export interface Dial {
  readonly id: string;
  readonly label: string;
  readonly unit: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

export interface MyDials {
  /** The rush of the ground, whatever speed is chosen: the real speeds it starts and is all there at, cm/s, and how strong that is, %. */
  readonly blurFrom: number;
  readonly blurFull: number;
  readonly blurStrength: number;
  /** How much she sees at once, degrees from the top of the picture to the bottom. */
  readonly fov: number;
  /** Frames a second that Auto sharpness holds, and how soft it may get for them, dots a point. */
  readonly holdFps: number;
  readonly leastSharp: number;
  /** How far the ground's detail reaches, % of what it was up to v3.0.33 (`ground/reach.ts`): how finely the pictures are read, and how much is worked out for a dot. */
  readonly textureReach: number;
  readonly materialReach: number;
  /** How little of a tilt is a whole one, %: left and right, and up and down. */
  readonly tiltSense: number;
  readonly pitchSense: number;
  /** How loud the sounds of the island are, % (`sound/`), and how loud the sounds of what happens. */
  readonly ambience: number;
  readonly effects: number;
  /** The crosshair (`aim/style.ts`): how big it is and how clearly it shows, %, and how thick its lines are and the dark edge round them, px. */
  readonly crossSize: number;
  readonly crossOpacity: number;
  readonly crossLine: number;
  readonly crossEdge: number;
  /** The light round what she could use (`aim/Highlight.ts`): how strong it is, %, and how near to her that has to be, cm. */
  readonly glowStrength: number;
  readonly glowFar: number;
  /** How much of the film finish there is, % (`scene/filmLook.ts`). */
  readonly filmStrength: number;
  /** Night Vision's outlines (`scene/nightLook.ts`): how strong they are, %, and how wide, points. */
  readonly nightStrength: number;
  readonly nightLine: number;
  /** And how much of it each kind of thing gets, %. On the DEV page. */
  readonly nightInsect: number;
  readonly nightRock: number;
  readonly nightResource: number;
  readonly nightAnthill: number;
  readonly nightStem: number;
  readonly nightLeaf: number;
  readonly nightGround: number;
  readonly nightSilk: number;
  readonly nightWater: number;
  readonly nightSky: number;
}

export interface MySettings extends MyDials, MyGraphics, ReachChoice {
  /** The pace the stick builds up to and no further. It changes when she picks another, and never otherwise. */
  readonly pace: PaceId;
  readonly blur: boolean;
  /** The film finish over the finished picture (`scene/Film.ts`): a film's curve of light and dark, a glow round what is bright, darker corners, grain. */
  readonly film: boolean;
  /** Shafts of sunlight between what stands before a low sun (`scene/Shafts.ts`), and haze over what is far (`world/haze.ts`). */
  readonly shafts: boolean;
  /** Night Vision: is it on, does it come on by itself at nightfall and go at dawn, and which colour are its outlines? */
  readonly night: boolean;
  readonly nightAuto: boolean;
  readonly nightColor: string;
  /** May the stick, and the L key, lock her going? */
  readonly lock: boolean;
  /** Does the stick stand where it was put, or come to the thumb (`controls/thumbs.ts`)? */
  readonly stick: StickKind;
  /** When tilting the phone counts (`controls/tilt.ts`). */
  readonly tilt: TiltMode;
  /** Are there buttons for her thumbs (`controls/hands.ts`)? */
  readonly touchShown: TouchShown;
  /** Up to v3.0.110: a hotbar for most of it, or a button for each thing. Since then there are both, and this only says where to look for what she had put somewhere (`controls/bring.ts`). It can't be chosen any more. */
  readonly buttons: 'hotbar' | 'each';
  /** Which screen this is (`controls/devices.ts`), or `auto`: whatever it is found to be. */
  readonly screen: string;
  /** How many dots are drawn (`scene/sharpness.ts`). */
  readonly sharpness: Sharpness;
  /** The most frames a second there may be (`app/frameLimit.ts`). */
  readonly maxFps: FpsLimit;
  /** What the sea mirrors (`graphics.ts`). */
  readonly reflections: Reflections;
  /** Wet ground by the sea and in the rain, and the sun and the sky on what is wet or polished (`ground/shine.ts`). No part of a preset. */
  readonly wetShine: boolean;
  /** How fine her own ant is drawn close up, and everybody else's (`graphics.ts`). */
  readonly myAnt: AntDetail;
  readonly otherAnts: AntDetail;
  /** Test helpers who walk with her in a world of her own (`dev/Helpers.ts`). */
  readonly helpers: HelperCount;
  /** Settings → DEV: what her guardians are at and why, in words on the screen (`guard/`). */
  readonly guardWords: boolean;
  /** Settings → DEV: a line over each animal near her that says what it is at (`dev/AnimalWatch.ts`). */
  readonly animalWords: boolean;
  /** Settings → DEV: is a controller listened to (`keys/Pad.ts`)? */
  readonly controller: boolean;
  /** To compare: the ground's shader, or the one it had before (`ground/paintOriginal.ts`). */
  readonly groundShader: GroundShader;
  /** What the browser is asked for when the picture is first set up, so either counts from the next start on. */
  readonly power: PowerChoice;
  readonly smoothEdges: boolean;
  /** How much she is told of how fast it runs while she plays. */
  readonly testInfo: InfoChoice;
  /** What automatic settings leave as it is (`tune/autoRun.ts`). */
  readonly autoLocks: readonly TuneId[];
  /** The small map (`map/Minimap.ts`): is it there, what is up on it, and its shape. */
  readonly minimap: boolean;
  readonly mapUp: MapUp;
  /** The same for the big map. */
  readonly bigUp: MapUp;
  /** How she herself is shown on the small map and on the big one. */
  readonly herSmall: HerShown;
  readonly herBig: HerShown;
  readonly mapShape: MapShape;
  /** Which food and water she has found is marked, on the small map and on the big one (`map/marks.ts`). */
  readonly foodSmall: FoodShown;
  readonly foodBig: FoodShown;
  /** And of the rest, on both: where her quests lead, her waypoints, her friends, her home and the nests she knows. */
  readonly mapQuests: boolean;
  readonly mapPins: boolean;
  readonly mapFriends: boolean;
  readonly mapShelters: boolean;
  /** How much an animal she fights can still take, in numbers and as a bar. Off, it shows in how the animal moves (Joshua, 2026-12-26). */
  readonly foeHealth: boolean;
  /** The edge of the picture glows when she is struck, and a sign says from which side one is about to strike her that isn't in the picture (`controls/PerilView.ts`). */
  readonly hurtGlow: boolean;
  /** Her own steps are heard, and what others near her do (`sound/Hearing.ts`). */
  readonly footsteps: boolean;
  readonly othersNear: boolean;
  readonly foeSign: boolean;
  /** The chat in a room (`controls/ChatView.ts`): is its button there, does each line have its time, what comes up as a small message at the top, and is it said who comes and goes. */
  readonly chatButton: boolean;
  readonly chatTimes: boolean;
  readonly chatNotice: ChatNotice;
  readonly chatComings: boolean;
  /** Where the middle of the screen points, for her signals (`orders/`): is it shown? And how far behind her those who follow are to keep. */
  readonly crosshair: CrosshairShown;
  readonly followFar: FarId;
  /** Its shape and its colour, and whether it takes the colour of what it is on. */
  readonly crossStyle: CrossStyle;
  readonly crossColor: string;
  readonly crossTones: boolean;
  /** Is there a light round what she could use, its colour, and what is said beside it. */
  readonly glow: GlowShown;
  readonly glowColor: string;
  readonly tagName: boolean;
  readonly tagWeight: boolean;
  readonly tagFar: boolean;
  /** How much she can lift by herself, on the plate with her name, and how many ants what is heavier takes, beside its weight. */
  readonly carryLimit: boolean;
  /** Is there a name over other players (`scene/Names.ts`)? */
  readonly playerNames: boolean;
}

/** `target`: only while there is somebody or something on it. Whatever is picked here, the wheel goes for what is in the middle. */
export const CROSSHAIRS = [{ id: 'on', label: 'Always on' }, { id: 'target', label: 'On target only' }, { id: 'off', label: 'Off' }] as const;
export type CrosshairShown = (typeof CROSSHAIRS)[number]['id'];
/** `near`: also round the one thing near her that is most worth it. `reach`: only round what a button would do something with now. */
export const GLOWS = [{ id: 'near', label: 'Nearby' }, { id: 'reach', label: 'In reach only' }, { id: 'off', label: 'Off' }] as const;
export type GlowShown = (typeof GLOWS)[number]['id'];

/** Joshua, 2026-12-29: "maybe hide notifications by default". The number on the button counts whatever is picked here. */
export const CHAT_NOTICES = [{ id: 'off', label: 'Off' }, { id: 'mentions', label: 'Only when I’m mentioned' }, { id: 'all', label: 'Every message' }] as const;
export type ChatNotice = (typeof CHAT_NOTICES)[number]['id'];

export const MAP_UPS = [{ id: 'north', label: 'North up' }, { id: 'heading', label: 'Track up' }] as const;
export type MapUp = (typeof MAP_UPS)[number]['id'];
/** Joshua's three (2026-12-28): the way she goes with a cone for where the camera looks, or an arrow for either of the two. */
export const HER_SHOWN = [{ id: 'ant', label: 'Ant + camera' }, { id: 'way', label: 'Ant’s arrow' }, { id: 'look', label: 'Camera’s arrow' }] as const;
export type HerShown = (typeof HER_SHOWN)[number]['id'];
export const MAP_SHAPES = [{ id: 'square', label: 'Square' }, { id: 'round', label: 'Circle' }] as const;
export type MapShape = (typeof MAP_SHAPES)[number]['id'];
/** Joshua's four (2026-12-26): none; only while she runs low on it; what she has found within the small map's range; all she has found. */
export const FOOD_SHOWN = [{ id: 'off', label: 'Off' }, { id: 'smart', label: 'Smart' }, { id: 'nearby', label: 'Nearby' }, { id: 'all', label: 'All' }] as const;
export type FoodShown = (typeof FOOD_SHOWN)[number]['id'];

/** `PaintWay` in `ground/paint.ts`. */
export const GROUND_SHADERS = [{ id: 'new', label: 'Painted once' }, { id: 'each', label: 'Every frame' }, { id: 'original', label: 'Original' }] as const;
export type GroundShader = (typeof GROUND_SHADERS)[number]['id'];

/** Nothing, one short line, or everything (`controls/frameWords.ts`). */
export const INFO_CHOICES = [{ id: 'off', label: 'Off' }, { id: 'compact', label: 'Compact' }, { id: 'detailed', label: 'Detailed' }] as const;
export type InfoChoice = (typeof INFO_CHOICES)[number]['id'];

/** WebGL's `powerPreference`. */
export const POWER_CHOICES = [{ id: 'high-performance', label: 'High performance' }, { id: 'default', label: 'Default' }] as const;
export type PowerChoice = (typeof POWER_CHOICES)[number]['id'];

/** How many helpers there may be. */
export const HELPER_COUNTS = [{ id: '0', label: 'Off' }, { id: '3', label: '3' }, { id: '6', label: '6' }, { id: '10', label: '10' }] as const;
export type HelperCount = (typeof HELPER_COUNTS)[number]['id'];

export type DialId = keyof MyDials;

export interface MyDial extends Dial {
  readonly id: DialId;
}

const dial = (id: DialId, label: string, unit: string, value: number, min: number, max: number, step: number): MyDial =>
  Object.freeze({ id, label, unit, value, min, max, step });

/** A phone, or a tablet. A computer has the strength for more frames. */
const PHONE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export const MY_DIALS: readonly MyDial[] = Object.freeze([
  dial('blurFrom', 'Blur starts at', 'cm/s', 6, 0, 40, 1),
  dial('blurFull', 'Blur is full at', 'cm/s', 12, 1, 80, 1),
  dial('blurStrength', 'Blur strength', '%', 100, 10, 100, 5),
  dial('fov', 'Field of view', '°', 60, 40, 90, 1),
  dial('holdFps', 'Frame rate to hold', 'FPS', PHONE ? 30 : 60, 20, 60, 5),
  dial('leastSharp', 'Never softer than', 'x', 1, 1, 2.5, 0.25),
  dial('textureReach', 'Texture Distance', '%', 100, 10, 200, 5),
  dial('materialReach', 'Material Complexity Distance', '%', 100, 10, 200, 5),
  dial('tiltSense', 'Yaw, left and right', '%', 100, 30, 300, 10),
  dial('pitchSense', 'Pitch, up and down', '%', 100, 30, 300, 10),
  dial('ambience', 'Ambient sounds', '%', 70, 0, 100, 5),
  dial('effects', 'Effects', '%', 70, 0, 100, 5),
  dial('crossSize', 'Size', '%', 100, 50, 200, 5),
  dial('crossOpacity', 'Opacity', '%', 65, 10, 100, 5),
  dial('crossLine', 'Line thickness', 'px', 2, 1, 5, 0.5),
  dial('crossEdge', 'Dark outline', 'px', 1, 0, 3, 0.5),
  dial('glowStrength', 'Brightness', '%', 100, 30, 200, 10),
  dial('glowFar', 'How near', 'cm', 7, 3, 15, 1),
  dial('filmStrength', 'Film finish strength', '%', 100, 25, 150, 5),
  dial('nightStrength', 'Outline intensity', '%', 100, 30, 200, 10),
  dial('nightLine', 'Outline thickness', 'px', 1.5, 0.5, 4, 0.5),
  dial('nightInsect', 'Insects and spiders', '%', NIGHT.kinds.insect, 0, 100, 1),
  dial('nightRock', 'Rocks', '%', NIGHT.kinds.rock, 0, 100, 1),
  dial('nightResource', 'Things to carry', '%', NIGHT.kinds.resource, 0, 100, 1),
  dial('nightAnthill', 'Anthills', '%', NIGHT.kinds.anthill, 0, 100, 1),
  dial('nightStem', 'Trees and stems', '%', NIGHT.kinds.stem, 0, 100, 1),
  dial('nightLeaf', 'Leaves and grass', '%', NIGHT.kinds.leaf, 0, 100, 1),
  dial('nightGround', 'Ground', '%', NIGHT.kinds.ground, 0, 100, 1),
  dial('nightSilk', 'Spider webs', '%', NIGHT.kinds.silk, 0, 100, 1),
  dial('nightWater', 'Water', '%', NIGHT.kinds.water, 0, 100, 1),
  dial('nightSky', 'Stars and moon', '%', NIGHT.kinds.sky, 0, 100, 1),
]);

/** Those of Night Vision's kinds. */
export const NIGHT_DIALS = ['nightInsect', 'nightRock', 'nightResource', 'nightAnthill', 'nightStem', 'nightLeaf', 'nightGround', 'nightSilk', 'nightWater', 'nightSky'] as const satisfies readonly DialId[];
export const nightKinds = (s: MyDials): Readonly<Record<Kind, number>> =>
  ({ insect: s.nightInsect, rock: s.nightRock, resource: s.nightResource, anthill: s.nightAnthill, stem: s.nightStem, leaf: s.nightLeaf, ground: s.nightGround, silk: s.nightSilk, water: s.nightWater, sky: s.nightSky, hunter: s.nightInsect });

const NO_LOCKS: readonly TuneId[] = Object.freeze([]);
/** Are the film finish, and the sun's shafts with the haze, on for whoever has never set them? */
const FILM_ON = false, SHAFTS_ON = false;

export const MY_DEFAULTS: MySettings = Object.freeze({
  ...(Object.fromEntries(MY_DIALS.map((d) => [d.id, d.value])) as unknown as MyDials), pace: 'scout', blur: true, film: FILM_ON, shafts: SHAFTS_ON, night: false, nightAuto: false, nightColor: NEON, lock: true, stick: 'fixed', tilt: 'off', touchShown: 'auto', buttons: 'hotbar', screen: 'auto',
  ...PRESETS.medium, reflections: 'sky', sharpness: 'auto', maxFps: 'none', wetShine: true, myAnt: 'full', otherAnts: 'medium', helpers: '0', guardWords: false, animalWords: false, controller: false, groundShader: 'new', power: 'high-performance', smoothEdges: true, testInfo: 'off', autoLocks: NO_LOCKS, ownReach: Object.freeze({}),
  minimap: true, mapUp: 'north', bigUp: 'north', herSmall: 'ant', herBig: 'ant', mapShape: 'square', foodSmall: 'smart', foodBig: 'smart', mapQuests: true, mapPins: true, mapFriends: true, mapShelters: true, foeHealth: false, hurtGlow: true, footsteps: true, othersNear: true, foeSign: true, crosshair: 'on', followFar: 'normal',
  chatButton: true, chatTimes: true, chatNotice: 'off', chatComings: true,
  crossStyle: 'cross', crossColor: AMBER, crossTones: true, glow: 'near', glowColor: PALE_GOLD, tagName: true, tagWeight: true, tagFar: false, carryLimit: true, playerNames: true,
});

/** Anything at all turned into settings that are safe to use. */
export function readMine(raw: unknown, base: MySettings = MY_DEFAULTS): MySettings {
  const from = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const out: Record<string, unknown> = { ...base };
  for (const d of MY_DIALS) {
    const v = from[d.id];
    if (typeof v === 'number' && Number.isFinite(v)) out[d.id] = Math.min(d.max, Math.max(d.min, v));
  }
  if (isPaceId(from.pace)) out.pace = from.pace;
  if (isTextureChoice(from.textures)) out.textures = from.textures;
  if (isSharpness(from.sharpness)) out.sharpness = from.sharpness;
  if (typeof from.depth === 'boolean') out.depth = from.depth;
  if (typeof from.wetShine === 'boolean') out.wetShine = from.wetShine;
  if (isShadowChoice(from.shadows)) out.shadows = from.shadows;
  for (const id of ['foliage', 'view', 'water'] as const) if (isLevel(from[id])) out[id] = from[id];
  if (isReflections(from.reflections)) out.reflections = from.reflections;
  if (isFpsLimit(from.maxFps)) out.maxFps = from.maxFps;
  for (const id of ['myAnt', 'otherAnts'] as const) if (isAntDetail(from[id])) out[id] = from[id];
  if (HELPER_COUNTS.some((c) => c.id === from.helpers)) out.helpers = from.helpers;
  if (GROUND_SHADERS.some((c) => c.id === from.groundShader)) out.groundShader = from.groundShader;
  if (POWER_CHOICES.some((c) => c.id === from.power)) out.power = from.power;
  if (typeof from.smoothEdges === 'boolean') out.smoothEdges = from.smoothEdges;
  if (typeof from.guardWords === 'boolean') out.guardWords = from.guardWords;
  if (typeof from.animalWords === 'boolean') out.animalWords = from.animalWords;
  if (typeof from.controller === 'boolean') out.controller = from.controller;
  if (INFO_CHOICES.some((c) => c.id === from.testInfo)) out.testInfo = from.testInfo;
  // All of them at once: a distance that isn't there follows its multiplier again.
  if ('ownReach' in from) out.ownReach = readOwn(from.ownReach);
  if (Array.isArray(from.autoLocks)) {
    const locks = [...new Set(from.autoLocks.filter(isTuneId))];
    out.autoLocks = locks.length === 0 ? NO_LOCKS : Object.freeze(locks);
  }
  if (typeof from.blur === 'boolean') out.blur = from.blur;
  if (typeof from.film === 'boolean') out.film = from.film;
  if (typeof from.shafts === 'boolean') out.shafts = from.shafts;
  if (typeof from.night === 'boolean') out.night = from.night;
  if (typeof from.nightAuto === 'boolean') out.nightAuto = from.nightAuto;
  if (typeof from.lock === 'boolean') out.lock = from.lock;
  if (STICKS.some((c) => c.id === from.stick)) out.stick = from.stick as StickKind;
  if (isTiltMode(from.tilt)) out.tilt = from.tilt;
  if (TOUCH_SHOWN.some((c) => c.id === from.touchShown)) out.touchShown = from.touchShown;
  if (from.buttons === 'each') out.buttons = from.buttons;
  if (from.screen === 'auto' || SCREENS.some((d) => d.id === from.screen)) out.screen = from.screen as string;
  for (const id of ['minimap', 'mapQuests', 'mapPins', 'mapFriends', 'mapShelters', 'foeHealth', 'hurtGlow', 'footsteps', 'othersNear', 'foeSign', 'chatButton', 'chatTimes', 'chatComings', 'crossTones', 'tagName', 'tagWeight', 'tagFar', 'carryLimit', 'playerNames'] as const) if (typeof from[id] === 'boolean') out[id] = from[id];
  for (const id of ['mapUp', 'bigUp'] as const) if (MAP_UPS.some((c) => c.id === from[id])) out[id] = from[id];
  for (const id of ['herSmall', 'herBig'] as const) if (HER_SHOWN.some((c) => c.id === from[id])) out[id] = from[id];
  if (MAP_SHAPES.some((c) => c.id === from.mapShape)) out.mapShape = from.mapShape;
  if (CHAT_NOTICES.some((c) => c.id === from.chatNotice)) out.chatNotice = from.chatNotice;
  if (CROSSHAIRS.some((c) => c.id === from.crosshair)) out.crosshair = from.crosshair;
  if (CROSS_STYLES.some((c) => c.id === from.crossStyle)) out.crossStyle = from.crossStyle;
  if (GLOWS.some((c) => c.id === from.glow)) out.glow = from.glow;
  for (const id of ['crossColor', 'glowColor', 'nightColor'] as const) out[id] = readColor(from[id]) ?? out[id];
  if ((FAR_IDS as readonly unknown[]).includes(from.followFar)) out.followFar = from.followFar;
  for (const id of ['foodSmall', 'foodBig'] as const) if (FOOD_SHOWN.some((c) => c.id === from[id])) out[id] = from[id];
  return Object.freeze(out as unknown as MySettings);
}

const KEY = 'dominion.mine';
/** Up to v3.0.91 everybody began at March, and a pace was only written down if it was another one. Whoever has settings without a pace is from then, and goes on at the one she had. */
const PACE_THEN: PaceId = 'march';

function load(): MySettings {
  try {
    const kept = localStorage.getItem(KEY);
    return informed(moved(kept === null ? MY_DEFAULTS : readMine({ pace: PACE_THEN, ...(JSON.parse(kept) as object | null) })));
  } catch {
    // Storage can be off, full or holding rubbish.
    return MY_DEFAULTS;
  }
}

/** Only what she changed: a default that is improved later still reaches everyone who left it alone. But the pace she has is hers, whatever others begin at. */
function keep(now: MySettings): void {
  const changed = Object.entries(now).filter(([id, v]) => id === 'pace' || (id === 'ownReach' ? Object.keys(v as object).length > 0 : v !== MY_DEFAULTS[id as keyof MySettings]));
  localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(changed)));
}

/** Up to v3.0.27 all of this but the textures was one choice on the start screen, kept with her name. It is what these four settings start from, once. */
function moved(now: MySettings): MySettings {
  const START = 'dominion.menu', menu = JSON.parse(localStorage.getItem(START) ?? '{}') as Record<string, unknown> | null;
  const { quality, ...rest } = menu ?? {};
  if (!isLevel(quality)) return now;
  const { shadows, foliage, view, water } = PRESETS[quality];
  const next = readMine({ shadows, foliage, view, water }, now);
  keep(next);
  localStorage.setItem(START, JSON.stringify(rest));
  return next;
}

/** Up to v3.0.50 the test info was on or off, and kept by itself. On was all there is, so it is `detailed`, once. */
function informed(now: MySettings): MySettings {
  const WAS = 'dominion.testInfo', was = localStorage.getItem(WAS);
  if (was === null) return now;
  const next = was === '1' ? readMine({ testInfo: 'detailed' }, now) : now;
  keep(next);
  localStorage.removeItem(WAS);
  return next;
}

/** Presets that are only being tried, on the DEV page (`data/candidates.json`): not one of Low, Medium and High, and never anybody's default. */
export interface Candidate {
  readonly id: string;
  readonly label: string;
  /** Whose they are and what they came to. */
  readonly from: string;
  readonly set: Partial<MySettings>;
}
export const CANDIDATES = candidates as unknown as readonly Candidate[];

/** Her settings, shared by the thumbs, the panel and the picture, and written down whenever one changes. */
export class MineBox {
  private value = load();
  private had: MySettings | null = null;
  /** What automatic settings measured on this phone, in the nest and outside. */
  readonly tuned = new TuneBook((raw) => triedOf(readMine(raw)));
  private readonly listeners = new Set<(s: MySettings) => void>();

  get now(): MySettings {
    return this.value;
  }

  change(next: Partial<MySettings>): void {
    this.value = readMine(next, this.value);
    try {
      keep(this.value);
    } catch {
      // It works until the game is closed.
    }
    for (const cb of [...this.listeners]) cb(this.value);
  }

  /** Wear this for now, without writing it down: the next start of the game knows nothing of it. */
  attempt(next: Partial<MySettings>): void {
    this.value = readMine(next, this.value);
    for (const cb of [...this.listeners]) cb(this.value);
  }

  /** What was worn is hers from now on. `had` can be put back until the game is closed. */
  keepTried(next: Partial<MySettings>, had: Partial<MySettings>): void {
    const { value } = this;
    this.had = readMine(had, value);
    this.change(next);
  }

  /** There is something from before `keepTried` to go back to. */
  get canPutBack(): boolean {
    return this.had !== null;
  }

  putBack(): void {
    const { had } = this;
    this.had = null;
    if (had === null) return;
    const { textures, depth, shadows, foliage, view, water, sharpness, textureReach, materialReach, maxFps, myAnt, otherAnts } = had;
    this.change({ textures, depth, shadows, foliage, view, water, sharpness, textureReach, materialReach, maxFps, myAnt, otherAnts });
  }

  /** The next faster speed, and from the fastest round to the slowest; or the other way. */
  nextPace(by: 1 | -1 = 1): void {
    this.change({ pace: PACES[(PACES.findIndex((p) => p.id === this.value.pace) + by + PACES.length) % PACES.length].id });
  }

  onChange(cb: (s: MySettings) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }
}
