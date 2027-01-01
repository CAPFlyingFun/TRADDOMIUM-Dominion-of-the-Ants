/**
 * WHAT ONE KIND OF ANIMAL CAN BE TO AN ANT, and here is the only place to ask (Joshua, 2026-12-31: “independent, species-configurable capabilities”). Each stands by itself, and none follows from another:
 *
 *   tamed        it can be won over at all, by whichever way (`way` in `data/tame.json`)
 *   commanded    it does what it is told: comes along, stays, goes there
 *   mounted      somebody can sit on it and go where she likes
 *   controlled   somebody can go about as it, and her own ant goes along and guards it
 *
 * NOTHING THAT GOES ON THE GROUND IS RIDDEN (Joshua, 2026-12-31): it is controlled. Mounting is for what flies, later. `isRideable` in `control/ride.ts` says what is offered: of a fly both are written down, and nothing on the screen may say so yet.
 *
 * All of it is data (`can` in `data/tame.json`, a plain line beside each). Whether it can be tamed isn't said there a second time: that is its way.
 *
 * Pure. The server runs this file.
 */
import data from '../data/tame.json';
import { plain } from '../told';
import { CREATURE_KEYS, isCreature, type CreatureKey } from '../wild/species';

export const CAPABILITIES = ['tamed', 'commanded', 'mounted', 'controlled'] as const;
export type Capability = (typeof CAPABILITIES)[number];

type Row = Readonly<Record<Exclude<Capability, 'tamed'>, boolean>>;
const { can, kinds } = plain(data) as { readonly can: Readonly<Record<CreatureKey, Row>>; readonly kinds: Readonly<Record<CreatureKey, { readonly way: string }>> };
for (const key of CREATURE_KEYS) for (const what of CAPABILITIES) if (what !== 'tamed' && typeof can[key]?.[what] !== 'boolean') throw new Error(`data/tame.json: nobody says whether a ${key} can be ${what}`);

/** Can one of these be that? Of a species only a newer version of the game knows, nobody can say: no. */
export const canBe = (species: string, what: Capability): boolean => isCreature(species) && (what === 'tamed' ? kinds[species].way !== 'never' : can[species][what]);
