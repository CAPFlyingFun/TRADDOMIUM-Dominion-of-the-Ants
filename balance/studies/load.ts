/** WHAT A LOAD COSTS, played out (`load-kit.ts`): ants and the animals that are hers with a light, a half and a full load, what points in carrying and in the inventory are worth, and where what each lifts comes from. `npx vite-node balance/studies/load.ts` */
import { ANT_KINDS, type AntKindId } from '../../src/game/ants/kinds';
import { BAG } from '../../src/game/bag/bag';
import type { Points } from '../../src/game/life/points';
import { CARRY } from '../../src/game/settings';
import { CREATURES, type CreatureKey } from '../../src/game/wild/species';
import { WORKBOOK } from '../sim/master';
import { antHauls, beastHauls, type Haul } from './load-kit';
import { round } from './progress-lib';
import { write, type Row } from './write';

const SHARES = [['nothing', 0], ['light', 0.2], ['half', 0.5], ['full', 1]] as const, FAR = [200, 1000] as const;
const ALL = Object.keys(BAG.creatures) as CreatureKey[];
/** What the workbook calls them. The others it hasn't got. */
const THEIRS: Readonly<Partial<Record<string, string>>> = { 'jumping-spider': 'spider.jumping', 'wolf-spider': 'spider.wolf', 'orb-weaver': 'spider.orb', 'stag-beetle': 'beetle.stag', housefly: 'fly.house' };

// ---- Where the numbers come from ----------------------------------------------------------------------
const { groups, species: rows, castes } = WORKBOOK as unknown as { groups: Record<string, { stats: Record<string, number> }>; species: Record<string, { group: string; times: Record<string, number> }>; castes: Record<string, { times: Record<string, number> }> };
/** mg to one of the workbook's: a Worker there and here. */
const MG = (CARRY.most * ANT_KINDS.worker.carry) / (groups.ant.stats.carry * castes.worker.times.carry), SPIDER = groups.spider.stats;
const sources: Row[] = ALL.map((key) => {
  const theirs = THEIRS[key], row = theirs === undefined ? null : rows[theirs], weight = CREATURES[key].weight ?? 1, times = row === null ? ((weight * 100) / SPIDER.combatWeight) ** (2 / 3) : row.times.carry ?? 1, base = groups[row?.group ?? 'spider'].stats.carry;
  return { species: key, 'in the workbook': theirs ?? '', group: row?.group ?? 'spider', 'its Carry': base, modifier: round(times), 'in mg': round(base * times * MG, 1), 'carry in the game, mg': BAG.creatures[key] ?? 0, 'inventory in the game, mg': round((BAG.creatures[key] ?? 0) * BAG.pack, 1) };
});

// ---- Hauls ----------------------------------------------------------------------------------------------
const told = (who: string, load: string, far: number, h: Haul): Row => ({ who, load, 'cm away': far, mg: round(h.mg, 1), 'out s': round(h.out, 1), 'home s': round(h.back, 1), 'cm/s home': round(h.pace), 'breath home': round(h.breath, 1), 'least breath': round(h.least), 'mg a minute': round(h.aMinute, 1) });
const hauls: Row[] = FAR.flatMap((far) => [
  ...(Object.keys(ANT_KINDS) as AntKindId[]).flatMap((kind) => SHARES.map(([load, share]) => told(ANT_KINDS[kind].name, load, far, antHauls(kind, share, far)))),
  ...SHARES.map(([load, share]) => told('Flyer, in the air', load, far, antHauls('flyer', share, far, { wings: true }))),
  ...ALL.flatMap((key) => SHARES.map(([load, share]) => told(CREATURES[key].name, load, far, beastHauls(key, share, far)))),
]);
/** As fast as it can, alone, though nobody has it do so. */
const flatOut: Row[] = ALL.flatMap((key) => SHARES.map(([load, share]) => told(CREATURES[key].name, load, 1000, beastHauls(key, share, 1000, { wants: Infinity }))));

// ---- Points ---------------------------------------------------------------------------------------------
const POINTS: Readonly<Record<string, Points>> = { 'no points': {}, '30 in Carrying': { carry: 30 }, '30 in Inventory': { pack: 30 }, 'Transport: 15 and 15': { carry: 15, pack: 15 }, 'Transport: 30 and 30': { carry: 30, pack: 30 } };
const worth: Row[] = (['wolf-spider', 'stag-beetle', 'cane-spider', 'housefly'] as const).flatMap((key) => Object.entries(POINTS).flatMap(([build, points]) => {
  const full = beastHauls(key, 1, 1000, { points }), same = beastHauls(key, 1, 1000, { points, mg: (BAG.creatures[key] ?? 0) * BAG.pack });
  return [{ who: CREATURES[key].name, points: build, 'lifts mg': round(full.lifts, 1), 'room mg': round(full.bears, 1), 'full: cm/s home': round(full.pace), 'full: breath home': round(full.breath, 1), 'full: mg a minute': round(full.aMinute, 1), 'the same load as without points: cm/s': round(same.pace), 'its breath home': round(same.breath, 1), 'its mg a minute': round(same.aMinute, 1) }];
}));
const antPoints: Row[] = (['worker', 'soldier', 'flyer'] as const).flatMap((kind) => Object.entries(POINTS).map(([build, points]) => ({ points: build, ...told(ANT_KINDS[kind].name, 'full', 1000, antHauls(kind, 1, 1000, { points })) })));
/** Big ones and small ones: how much a species' size does. */
const sizes: Row[] = (['wolf-spider', 'cane-spider', 'stag-beetle'] as const).flatMap((key) => [0.7, 1, 1.35].map((size) => ({ size, ...told(CREATURES[key].name, 'full', 1000, beastHauls(key, 1, 1000, { size })) })));

/** Both loaded to the brim, side by side: her animal waits for her or she for it. So what it brings home comes on top of hers, and never without her. */
const together: Row[] = (['worker', 'soldier', 'flyer'] as const).flatMap((kind) => {
  const her = antHauls(kind, 1, 1000);
  return [{ player: ANT_KINDS[kind].name, beside: 'nobody', 'mg a minute': round(her.aMinute, 1) }, ...ALL.map((key) => {
    const its = beastHauls(key, 1, 1000);
    return { player: ANT_KINDS[kind].name, beside: CREATURES[key].name, 'mg a minute': round((her.mg + its.mg) * Math.min(her.aMinute / her.mg, its.aMinute / its.mg), 1) };
  })];
});

write('load', {
  study: 'load', says: 'An hour of hauling: out with nothing, home with a load. Ants at March with that share in jaws and inventory, animals beside a player who marches (flatOut: as fast as they can).', hypothetical: ['2.5 s to load and to unload', 'nobody turns, waits or goes round anything', 'an animal hauling by itself: in the game it comes along with its player, who loads it'], battlesPerMatchup: null,
}, { sources, hauls, flatOut, worth, antPoints, sizes, together });
for (const rows of [sources, hauls, flatOut.filter((r) => r.load === 'full' || r.load === 'nothing'), worth, antPoints, sizes, together]) { console.log(Object.keys(rows[0]).join(' | ')); rows.forEach((r) => console.log(Object.values(r).join(' | '))); console.log(); }
