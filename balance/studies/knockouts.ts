/**
 * HOW MANY STINGS UNTIL IT SLEEPS, with the game's own book of torpor (`src/game/knock/`): every animal that can be put to sleep, by its level, by the ant's, and by how many sting it at the same time (Joshua, 2027-01-01: about five times as
 * many as up to v3.0.116, and closer to ARK). `npx vite-node balance/studies/knockouts.ts` prints it. Stings on the beat, every one of them in: nobody is thrown off.
 */
import { ABILITIES } from '../../src/game/abilities/table';
import type { SpeciesId } from '../../src/game/ants/species';
import type { AntKindId } from '../../src/game/ants/kinds';
import { Knocks } from '../../src/game/knock/Knocks';
import { SIGNATURE } from '../../src/game/knock/stings';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { statsOf } from '../../src/game/wild/numbers';
import type { Being } from '../../src/game/wild/contract';
import { CREATURE_KEYS, CREATURES, type CreatureKey } from '../../src/game/wild/species';
import type { Wilds } from '../../src/game/wild/Wilds';
import { evenly } from './progress-lib';

const S = DEFAULT_SETTINGS;
export interface Out { readonly each: number; readonly seconds: number; readonly health: number }
/** `many` ants of one sort sting it, each on her own beat. `gap`: s between two of hers, if she doesn't get to it sooner. */
export function knockOut(key: CreatureKey, level: number, her: { kind: AntKindId; level: number; speciesId?: SpeciesId }, many = 1, gap = 0): Out | null {
  const who = { name: `i:${key}:0.0.0`, species: key, generation: 0, level, size: 1, wild: {} } as unknown as Being, most = statsOf(who).health ?? 1;
  let hurt = 0, ms = 10_000;
  const from = ms, left = (): number => Math.max(0, 1 - hurt / most);
  const wild = { generationOf: () => 0, who: () => who, isIn: () => true, leftOf: left, hurt: () => {} } as unknown as Wilds;
  const knocks = new Knocks({ wild, settings: () => S, noRoom: () => '', holds: () => null, given: () => {}, tells: () => {}, sleeps: () => {}, leaves: () => {}, no: () => {}, won: () => true, hurts: (_, points) => void (hurt += points) });
  const ant = { kind: her.kind, growth: 1, speciesId: her.speciesId ?? 'solenopsis-xyloni', points: evenly(her.level - 1) }, beat = Math.max(gap, ABILITIES[SIGNATURE].cooldown ?? 4) * 1000, step = 200;
  let stung = 0;
  for (let t = 0; t < 1_500_000; t += step) {
    for (let k = 0; k < many; k += 1) if ((t - Math.round((k * beat) / many / step) * step) % beat === 0 && t >= Math.round((k * beat) / many / step) * step) { knocks.dosed(`p-her0000${k}`, ant, SIGNATURE, who.name, null, ms); stung += 1; }
    ms += step;
    knocks.step(ms);
    if (left() <= 0) return null;
    if (knocks.drowsy.of(who.name, ms, S)?.asleep === true) return { each: Math.ceil(stung / many), seconds: Math.round((ms - from) / 1000), health: Math.round(100 * left()) };
  }
  return null;
}
/** How the levels of wild animals lie, by `levels` in data/creatures.json, for the middling regions. */
const LIE: readonly (readonly [number, number])[] = [[25, 0.6], [70, 0.2], [100, 0.08], [120, 0.07], [140, 0.05]];

const say = (o: Out | null): string => (o === null ? 'never'.padStart(13) : `${o.each}x ${o.seconds}s ${o.health}%`.padStart(13));
const keys = CREATURE_KEYS.filter((k) => CREATURES[k].torpor.capacity !== null);
console.log('Worker of level 1, alone. Stings, seconds, health left');
console.log('animal level'.padEnd(18), ...[1, 25, 50, 100, 150].map((l) => String(l).padStart(13)), '  on average over the wild ones');
for (const k of keys) {
  const mean = LIE.reduce((sum, [l, share]) => sum + share * (knockOut(k, l, { kind: 'worker', level: 1 })?.each ?? NaN), 0);
  console.log(k.padEnd(18), ...[1, 25, 50, 100, 150].map((l) => say(knockOut(k, l, { kind: 'worker', level: 1 }))), mean.toFixed(1).padStart(8));
}
console.log('\nWolf spider and stag beetle, by who stings');
for (const k of ['wolf-spider', 'stag-beetle'] as const) for (const [words, her, many] of [['Worker 1', { kind: 'worker', level: 1 }, 1], ['Worker 50', { kind: 'worker', level: 50 }, 1], ['Soldier 1', { kind: 'soldier', level: 1 }, 1], ['3 Workers', { kind: 'worker', level: 1 }, 3], ['6 Workers', { kind: 'worker', level: 1 }, 6]] as const)
  console.log(k.padEnd(12), words.padEnd(10), ...[1, 25, 50, 100, 150].map((l) => say(knockOut(k, l, her, many))));
console.log('\nA Worker who gets to it only every 10 s');
for (const k of ['wolf-spider', 'stag-beetle'] as const) console.log(k.padEnd(23), ...[1, 25, 50, 100, 150].map((l) => say(knockOut(k, l, { kind: 'worker', level: 1 }, 1, 10))));
console.log('\nHealth left with the Red Imported ant (her venom lingers)');
for (const k of ['wolf-spider', 'cellar-spider', 'stag-beetle'] as const) console.log(k.padEnd(23), ...[1, 25, 50, 100, 150].map((l) => say(knockOut(k, l, { kind: 'worker', level: 1, speciesId: 'solenopsis-invicta' }))));
