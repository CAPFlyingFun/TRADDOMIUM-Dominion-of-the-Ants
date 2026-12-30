/**
 * WHAT AN ANIMAL IS AT, IN WORDS, for whoever watches them and wants to say what is wrong with it (Settings → DEV, "Show what animals are at"): what it is, how hungry, and what it is doing with whom.
 *
 *   Jumping spider · level 12 · hungry · stalks a housefly
 *   Housefly · level 3 · eats at a dead worm
 *
 * IT SAYS WHAT WHOEVER HAS IT LIVE GOES BY, and nothing it doesn't know: of a spider or a beetle what its mind says (`hunters/`), of an aphid, a worm or a fly what the engine has it do. Over a meal nothing is said of its hunger, for that is
 * just going away.
 *
 * Pure.
 */
import type { Behaviour } from '../../engine/creatures/state';
import { matePartsOf } from '../colony/contract';
import { FOODS as OFFERED } from '../forage/foods';
import { guardPartsOf } from '../guard/contract';
import { isPiece } from '../harvest/contract';
import { RUSHES, SIGNS } from '../hunters/acts';
import type { Act, HunterKey } from '../hunters/contract';
import type { Doing } from '../hunters/mind/contract';
import type { Meal } from '../insects/Meals';
import { insectParts, sortOf } from '../life/names';
import { CREATURES, isCreature, type CreatureKey } from '../wild/species';
import { habitsFor, isFood, type FoodWord } from '../wildlife/habits';

/** Letters in a line. What is longer goes on under the name. */
export const ONE_LINE = 34;
/** Of what makes it look for food: with less hunger than so much of that it has only just eaten. */
const JUST_ATE = 0.34;
/** 0 to 1: as hungry as it can be. */
const ALL = 0.995;

const FOODS: Readonly<Record<FoodWord, string>> = { sap: 'sap', nectar: 'nectar', litter: 'rotting leaves', carrion: 'something dead' };

/** `a housefly`, `an aphid` */
const oneOf = (key: CreatureKey): string => {
  const name = CREATURES[key].name.toLowerCase();
  return `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`;
};

/** Somebody, or something to eat, by the name it has in the world, as she would call it who is called `me`. */
export function whomWords(name: string, me: string): string {
  if (name === me) return 'you';
  if (isFood(name)) return FOODS[name];
  // One of nobody's nest, in a web (`wildlife/clock.ts`).
  if (name === 'ant') return 'an ant';
  const guard = guardPartsOf(name), species = insectParts(name)?.species ?? '';
  if (guard !== null) return guard.owner === me ? 'your guardian' : 'a guardian';
  if (matePartsOf(name) !== null) return 'a nestmate';
  if (isCreature(species)) return oneOf(species);
  return sortOf(name) === 'player' ? 'another ant' : 'somebody';
}

/** How hungry: 0 full to 1 starving. `seeks`: from here on it looks for food. `risks`: and from here on it takes risks for it, or 1: never. */
export function hungerWords(hunger: number, { seeks, risks }: { readonly seeks: number; readonly risks: number }): string {
  if (hunger < seeks * JUST_ATE) return 'full';
  if (hunger < seeks) return 'not hungry';
  // Whoever takes no risks for it is hungry and no more than that.
  if (risks >= 1 || hunger < risks) return 'hungry';
  return hunger < ALL ? 'very hungry' : 'starving';
}

/** What comes after its sign, for while it gives that. */
const COMES: Readonly<Partial<Record<Act, readonly [string, string]>>> = {
  leaps: ['about to leap at *', 'about to leap'], charges: ['about to charge at *', 'about to charge'], darts: ['about to dart at *', 'about to dart'], lunges: ['about to lunge at *', 'about to lunge'],
};
/** What it does to somebody, and what it is at when nobody knows to whom. */
const ACTS: Readonly<Partial<Record<Act, readonly [string, string]>>> = {
  watches: ['watches *', 'watches'], creeps: ['stalks *', 'stalks'], leaps: ['leaps at *', 'leaps'], bites: ['bites *', 'bites'], charges: ['charges at *', 'charges'], clamps: ['holds * in its jaws', 'clamps its jaws'], tosses: ['tosses * away', 'tosses'], shakes: ['shakes * off', 'shakes itself'],
  grabs: ['grabs *', 'grabs'], darts: ['darts at *', 'darts'], lunges: ['lunges at *', 'lunges'],
  combs: ['about to throw silk at *', 'about to throw silk'], throws: ['throws silk at *', 'throws silk'], wraps: ['winds silk round *', 'mends the web'], drums: ['about to bite *', 'about to bite'],
  rears: ['about to bite *', 'about to bite'], runs: ['runs to *', 'runs'], drags: ['drags * into its funnel', 'drags its catch into its funnel'],
  flinches: ['was bitten', 'was bitten'], staggers: ['out of breath', 'out of breath'], dies: ['dies', 'dies'], lies: ['dead', 'dead'], sleeps: ['knocked out', 'knocked out'],
};
/**
 * What those in webs do both when they have felt a catch and when they are afraid: an orb weaver shakes her wheel before she runs to somebody in it, and to keep somebody off who is too near; a cellar spider whirls before her silk and her
 * bite, and for the same fright. First what it says while she is after somebody, then while she isn't.
 */
const WARY: Readonly<Partial<Record<Act, readonly [after: readonly [string, string], afraid: readonly [string, string]]>>> = {
  rocks: [['about to come for *', 'has felt something in its web'], ['shakes its web to keep * off', 'shakes its web']],
  whirls: [['whirls and is after *', 'has felt something in its web'], ['whirls to keep * off', 'whirls']],
};
/** An orb weaver who has let herself down hangs there until the air is clear: she has run from nobody. */
const ON_HER_THREAD: readonly [string, string] = ['hangs on its thread out of reach of *', 'hangs on its thread'];
/** While it only stands or walks: what for. */
const DOES: Readonly<Record<Exclude<Doing, 'about'>, readonly [string, string]>> = {
  rests: ['rests', 'rests'], eats: ['eats *', 'eats'], hunts: ['goes after *', 'looks for food'], flees: ['runs away from *', 'runs away'], defends: ['defends itself against *', 'defends itself'],
};
const said = ([with_, without]: readonly [string, string], whom: string): string => (whom === '' ? without : with_.replace('*', whom));

/** One that fights back, by its act and what its mind says besides. `whom`: in words, or ''. */
export function hunterWords(species: HunterKey, act: Act, doing: Doing, whom: string): string {
  if (species === 'orb-weaver' && act === 'hangs') return said(ON_HER_THREAD, doing === 'flees' ? whom : '');
  // A grass spider goes backwards down her tube for two reasons, and stalks nobody.
  if (species === 'grass-spider' && act === 'creeps') return said(doing === 'flees' ? ['backs down its funnel away from *', 'backs down its funnel'] : ['backs down its funnel and waits for *', 'backs down its funnel'], whom);
  const wary = WARY[act];
  if (wary !== undefined) return said(wary[doing === 'hunts' || doing === 'eats' ? 0 : 1], whom);
  const does = (act === SIGNS[species] ? COMES[RUSHES[species]] : undefined) ?? ACTS[act];
  if (does !== undefined) return said(does, whom);
  if (doing !== 'about') return said(DOES[doing], whom);
  if ((act === 'hangs' || act === 'sits') && whom !== '') return `feels ${whom} in the web`;
  return act === 'walks' ? 'goes about' : 'sits still';
}

const SMALL: Readonly<Record<Behaviour, string>> = {
  idle: 'sits still', wander: 'goes about', feed: 'eats', rest: 'rests', flee: 'gets away', burrow: 'digs itself in', surface: 'out on the ground', takeoff: 'takes off', fly: 'flies', hover: 'hovers', land: 'lands', defend: 'defends itself', attack: 'attacks',
};

/** Something that lies there dead, as short as its meat is called: `a dead worm`. */
function deadWords(name: string | null): string {
  const species = insectParts(name ?? '')?.species ?? '';
  if (isPiece(name)) return 'a piece of meat';
  return isCreature(species) ? `a dead ${(CREATURES[species].meat?.name.replace(/ meat$/, '') ?? CREATURES[species].name).toLowerCase()}` : FOODS.carrion;
}

/** One the engine has live. `at`: what it eats or sits at, and whose that is (`insects/Meals.ts`). Who eats one thing only, eats that. */
export function smallWords(species: CreatureKey, behaviour: Behaviour, { what, of }: Pick<Meal, 'what' | 'of'> = { what: null, of: null }): string {
  const eats = Object.keys(habitsFor(species)?.eats ?? {}), isEating = behaviour === 'feed', food = what ?? (isEating && eats.length === 1 && isFood(eats[0]) ? eats[0] : null);
  if (food === 'carrion') return `${isEating ? 'eats' : behaviour === 'rest' ? 'rests' : 'sits'} at ${deadWords(of)}`;
  if (!isEating || food === null) return SMALL[behaviour];
  // What aphids have left on a leaf or a stem is sap as well, and has a name of its own.
  return `eats ${food === 'sap' && OFFERED.honeydew.plants.includes(of?.split(':')[0] ?? '') ? OFFERED.honeydew.name : FOODS[food]}`;
}

/** All of it, in one line or in two: what is empty is left out. `called`: `Jumping spider · level 12`. */
export function lineOf(called: string, ...rest: readonly string[]): string {
  const what = rest.filter((w) => w !== '').join(' · ');
  return `${called}${what === '' ? '' : called.length + what.length + 3 > ONE_LINE ? '\n' : ' · '}${what}`;
}
