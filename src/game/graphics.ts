/**
 * WHAT OF THE PICTURE CAN BE SET, and the presets. Each setting is one part of
 * the picture that can be changed while it is being looked at (`scene/World.ts`
 * hands the changes out), and a preset is only a way to set several at once.
 *
 * None of them touches what an ant can climb, bump into or hide behind: that is
 * drawn close by on every setting (`engine/world/objects/closeBy.ts`,
 * `ground/ThingsView.ts`). How sharp the picture is and how many frames a second
 * there may be are no part of a preset, because they go by the screen, and nor is
 * how fine the ants are, because that goes by how many of them there are.
 *
 * What they cost, from replaying Joshua's recording of 2026-12-24: at ground
 * level sharpness is most of it, then textures, then shadows; plants and pebbles
 * are the least. Pure.
 */
import { SHADOW_RUNGS, type ShadowSpec } from '../engine/sky/shadows';
import type { SeaLevels } from '../engine/sea/waterLook';
import type { TextureChoice } from './ground/materials';
import { NEAR_SHADOW, type NearShadowSize } from './ground/nearShadowSizes';
import { SEA_LEVELS } from './settings';

export type Level = 'low' | 'medium' | 'high';
export type ShadowChoice = 'off' | Level;
export type FpsLimit = '30' | '60' | 'none';
/** The finest shape an ant may be drawn with, however near she is. `full` is the whole model. */
export type AntDetail = Level | 'full';

export interface MyGraphics {
  /** Which size of picture the island is dressed in, or none (`ground/materials.ts`). */
  readonly textures: TextureChoice;
  /** Do the pictures have their shapes with them: real depth close to, and light that falls on their bumps? */
  readonly depth: boolean;
  readonly shadows: ShadowChoice;
  /** Grass, bushes, trees and pebbles together, and how fine the bumps in the ground are. */
  readonly foliage: Level;
  /** How far off plants and rocks are drawn. */
  readonly view: Level;
  /** How far off the sea has ripples, foam and waves. */
  readonly water: Level;
}

/**
 * What the sea mirrors: nothing (the sheen it had), the sky, or the sky and the land. No part of a preset, so a preset is
 * what it was and settings kept before there was a mirror are what they were.
 */
export type Reflections = 'off' | 'sky' | 'land';
export const REFLECTIONS: readonly { readonly id: Reflections; readonly label: string }[] = Object.freeze([
  { id: 'off', label: 'Off' }, { id: 'sky', label: 'Sky' }, { id: 'land', label: 'Sky and land' },
]);
export const isReflections = (v: unknown): v is Reflections => REFLECTIONS.some((r) => r.id === v);
/** What is drawn of the island: the preset's part and what goes by itself. */
export interface Drawn extends MyGraphics {
  readonly reflections: Reflections;
}

export const LEVELS: readonly { readonly id: Level; readonly label: string }[] = Object.freeze([
  { id: 'low', label: 'Low' }, { id: 'medium', label: 'Medium' }, { id: 'high', label: 'High' },
]);
export const SHADOW_CHOICES: readonly { readonly id: ShadowChoice; readonly label: string }[] = Object.freeze([{ id: 'off', label: 'Off' }, ...LEVELS]);
export const ANT_DETAILS: readonly { readonly id: AntDetail; readonly label: string }[] = Object.freeze([...LEVELS, { id: 'full', label: 'Full' }]);
/** The same as a level of `INSECT_DETAIL`: how many of its shapes are left out. */
export const FINEST: Readonly<Record<AntDetail, number>> = Object.freeze({ full: 0, high: 1, medium: 2, low: 3 });
export const FPS_LIMITS: readonly { readonly id: FpsLimit; readonly label: string }[] = Object.freeze([
  { id: '30', label: '30' }, { id: '60', label: '60' }, { id: 'none', label: 'No limit' },
]);

export const isLevel = (v: unknown): v is Level => LEVELS.some((l) => l.id === v);
export const isShadowChoice = (v: unknown): v is ShadowChoice => v === 'off' || isLevel(v);
export const isAntDetail = (v: unknown): v is AntDetail => ANT_DETAILS.some((d) => d.id === v);
export const isFpsLimit = (v: unknown): v is FpsLimit => FPS_LIMITS.some((l) => l.id === v);

export const PRESETS: Readonly<Record<Level, MyGraphics>> = Object.freeze({
  low: Object.freeze({ textures: 'low', depth: false, shadows: 'off', foliage: 'low', view: 'low', water: 'low' }),
  medium: Object.freeze({ textures: 'medium', depth: true, shadows: 'medium', foliage: 'medium', view: 'medium', water: 'medium' }),
  high: Object.freeze({ textures: 'high', depth: true, shadows: 'high', foliage: 'high', view: 'high', water: 'high' }),
});

/** The preset these settings are, or `custom` when they are none of them. */
export function presetOf(now: MyGraphics): Level | 'custom' {
  const keys = Object.keys(PRESETS.high) as (keyof MyGraphics)[];
  return LEVELS.find(({ id }) => keys.every((k) => PRESETS[id][k] === now[k]))?.id ?? 'custom';
}

/** The two shadow maps: the island's, for trees and bushes, and the one round her, for pebbles and her own legs. She has a soft dark spot under her either way. */
export const SHADOWS: Readonly<Record<ShadowChoice, { readonly island: ShadowSpec | null; readonly near: NearShadowSize | null }>> = Object.freeze({
  off: { island: null, near: null },
  low: { island: SHADOW_RUNGS.medium, near: null },
  medium: { island: SHADOW_RUNGS.medium, near: NEAR_SHADOW.medium },
  high: { island: SHADOW_RUNGS.high, near: NEAR_SHADOW.high },
});

/** Grains too low to climb are drawn to this share of `LOOSE_LENGTHS`. */
export const LOOSE_SHARE: Readonly<Record<Level, number>> = Object.freeze({ low: 0.5, medium: 0.75, high: 1 });

const half = (pair: readonly [number, number]): readonly [number, number] => [pair[0] / 2, pair[1] / 2];
/** On low everything but the line on the water's edge ends at half of Joshua's distances: that line costs nothing and says where the sea begins. */
const LOW_SEA: SeaLevels = Object.freeze({ ...SEA_LEVELS, ripples: SEA_LEVELS.ripples.map(half), shoreFoam: half(SEA_LEVELS.shoreFoam), openFoam: half(SEA_LEVELS.openFoam) });
export const seaLevels = (water: Level): SeaLevels => (water === 'low' ? LOW_SEA : SEA_LEVELS);

const metres = (cm: number): string => `${Number((cm / 100).toFixed(1))} m`;
/** What a choice of mirror shows, for the settings. */
export const REFLECTION_WORDS: Readonly<Record<Reflections, string>> = Object.freeze({
  off: 'The sea has a sheen of the sky’s colour.',
  sky: 'The sky stands in the sea: its colours, its clouds and the sun, bent by the waves. Costs next to nothing.',
  land: 'The shore, the plants and the hills stand in it too. The island is drawn a second time for it, small: the heaviest of the three.',
});

/** Where what is on the water ends. */
export function waterWords(water: Level): string {
  const { ripples, shoreFoam, openFoam, waves } = seaLevels(water);
  return `Waves to ${metres((waves as Record<Level, readonly [number, number]>)[water][1])}, ripples to ${metres(ripples[0][1])}, foam along the shore to ${metres(shoreFoam[1])} and on open water to ${metres(openFoam[1])}.`;
}
