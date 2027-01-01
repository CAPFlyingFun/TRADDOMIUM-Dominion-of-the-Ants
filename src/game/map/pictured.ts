/**
 * WHICH PICTURE STANDS FOR SOMEBODY OR SOMETHING THAT IS MARKED (Joshua, 2026-12-30: “make all objects you can carry or that's highlighted trackable with matching icons”). A name in the world says what sort of
 * thing it is. Which kind of ant that is and what lies there under that name only the world knows, so it is asked.
 *
 * Pure.
 */
import type { Painted } from '../controls/painted';
import { foodOf, FOODS } from '../forage/foods';
import { LOOK } from '../ground/things';
import { insectParts, sortOf } from '../life/names';

export interface PictureAsk {
  /** The kind of ant that goes by this name, or null: nobody here knows. */
  readonly ant: (name: string) => string | null;
  /** The species of an animal that is somebody's own. */
  readonly species: (name: string) => string | null;
  /** What a thing looks like (`LOOK`). */
  readonly look: (name: string) => number | null;
}

const ANIMALS: Readonly<Record<string, Painted>> = {
  aphid: 'aphid', earthworm: 'prey', housefly: 'fly', 'stag-beetle': 'beetle', 'jumping-spider': 'jumper', 'wolf-spider': 'wolf', 'cane-spider': 'cane', 'ant-mimic': 'mimic', 'black-widow': 'widow', 'orb-weaver': 'orb',
  'cellar-spider': 'cellar', 'grass-spider': 'grass',
};
const ANTS: Readonly<Record<string, Painted>> = { worker: 'worker', soldier: 'soldier', flyer: 'flyer', queen: 'queen' };
const THINGS: Readonly<Record<number, Painted>> = {
  [LOOK.crumb]: 'crumb', [LOOK.grain]: 'stone', [LOOK.stone]: 'stone', [LOOK.seed]: 'seed', [LOOK.moss]: 'moss', [LOOK.wood]: 'twig', [LOOK.straw]: 'straw', [LOOK.leaf]: 'leaf', [LOOK.shell]: 'shell', [LOOK.bark]: 'bark', [LOOK.meat]: 'meat',
};

/** Of a thing that is made of that. */
export const pictureOfLook = (look: number): Painted => (look === LOOK.meat ? 'meat' : look === LOOK.bark ? 'twig' : THINGS[look] ?? 'stone');

/** Of an animal of this species, or null: nobody has drawn one. */
export const animal = (species: string | undefined | null): Painted | null => (species == null ? null : ANIMALS[species] ?? (species.includes('spider') ? 'spider' : null));

export function pictureOf(name: string, ask: PictureAsk): Painted | null {
  switch (sortOf(name)) {
    case 'insect': return animal(insectParts(name)?.species);
    case 'own': return animal(ask.species(name));
    case 'mate': case 'guard': case 'player': case 'ally': return ANTS[ask.ant(name) ?? ''] ?? 'worker';
    case 'thing': return pictureOfLook(ask.look(name) ?? -1);
    case 'piece': return 'meat';
    case 'beacon': return 'beacon';
    case 'nest': return 'mouth';
    default: {
      const food = foodOf(name);
      return food === null ? null : FOODS[food].fills === 'water' ? 'water' : 'food';
    }
  }
}
