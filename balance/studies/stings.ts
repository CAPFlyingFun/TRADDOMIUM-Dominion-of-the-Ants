/**
 * THE EIGHT STINGS, PLAYED OUT WITH THE GAME'S OWN CODE (`src/game/knock/`, v3.0.113). Not the simulator in `sim/`: the host's own book of torpor
 * (`Knocks`, `state.ts`), the game's own jaws (`life/stats.ts`), the animals' own torpor and health (`wild/numbers.ts`), and her own breath (`ants/stamina.ts`).
 *
 *   knockouts   seconds and stings until it sleeps, and the health it has left then: four species, three castes, levels 1, 20, 60 and 150, six animals
 *   was         the same with the one sting every ant had before there were species (180 torpor over 6 s, one every 4 s), to hold the new ones against
 *   seconds     what her second sting does instead: its torpor, its wound, its breath, its mark
 *   fights      a real fight in which the animal bites back (`hunters-arena.ts`): she stings until it sleeps while it goes for her, and how often she is left standing
 *
 * `npx vite-node balance/studies/stings.ts`. The animals are of level 1 and of the mean size of their species, as `hunters.ts` has them, unless the table says otherwise.
 */
import { ABILITIES } from '../../src/game/abilities/table';
import { SPECIES, SPECIES_IDS, type SpeciesId } from '../../src/game/ants/species';
import { ANT_KIND_IDS, type AntKindId } from '../../src/game/ants/kinds';
import { Knocks } from '../../src/game/knock/Knocks';
import { prickOf, stingOf } from '../../src/game/knock/numbers';
import { SIGNATURE, stingRow, stingsOf, WAS_WORTH } from '../../src/game/knock/stings';
import { evenly } from './progress-lib';
import { statOf } from '../../src/game/life/stats';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { statsOf } from '../../src/game/wild/numbers';
import { CREATURES } from '../../src/game/wild/species';
import type { Being } from '../../src/game/wild/contract';
import { Wilds } from '../../src/game/wild/Wilds';
import { fights, type Role } from './hunters-arena';
import { write, type Row } from './write';

const S = DEFAULT_SETTINGS;
/** The animals the stings are tried on, and the one sting of v3.0.112 to hold them against. */
const ANIMALS = ['ant-mimic', 'wolf-spider', 'cane-spider', 'stag-beetle', 'orb-weaver', 'earthworm'] as const;
const LEVELS = [1, 20, 60, 150] as const;
const WAS = { torpor: WAS_WORTH, seconds: 6, cooldown: 4 };

const round = (v: number, n = 1): number => Number(v.toFixed(n));
const shortOf = (species: SpeciesId): string => SPECIES[species].short;

/** One animal of its species at level 1, of the size the table has, with no points: the same one for everybody. */
function animal(species: string, level = 1): Being {
  return { name: `i:${species}:0.0.0`, species: species as Being['species'], generation: 0, level, size: 1, wild: {} } as Being;
}

/** A book of torpor with nobody else in it, and a wound that takes health as the host's does. */
class Bench {
  readonly wild: Wilds;
  readonly hurt = new Map<string, number>();
  ms = 10_000;
  private readonly knocks: Knocks;
  constructor(readonly who: Being) {
    const seats = new Map([[who.name, who]]);
    this.wild = { generationOf: () => 0, who: (name: string) => seats.get(name) ?? null, isIn: () => true, leftOf: (name: string) => Math.max(0, 1 - (this.hurt.get(name) ?? 0) / this.most), hurt: () => {} } as unknown as Wilds;
    this.knocks = new Knocks({
      wild: this.wild, settings: () => S, noRoom: () => '', holds: () => null, given: () => {}, tells: () => {}, sleeps: () => {}, leaves: () => {}, no: () => {}, won: () => true,
      hurts: (name, points) => void this.hurt.set(name, (this.hurt.get(name) ?? 0) + points),
    });
  }
  get most(): number {
    return statsOf(this.who).health ?? 1;
  }
  goes(seconds: number): void {
    for (let t = 0; t < seconds; t += 0.25) {
      this.ms += 250;
      this.knocks.step(this.ms);
    }
  }
  now() {
    return this.knocks.drowsy.of(this.who.name, this.ms, S);
  }
  sting(her: { kind: AntKindId; growth: number; speciesId?: SpeciesId; points?: ReturnType<typeof evenly> }, id = SIGNATURE): void {
    this.knocks.dosed('p-her00001', her, id, this.who.name, null, this.ms);
  }
}

interface Knock {
  readonly stings: number;
  readonly seconds: number;
  /** % of its health. */
  readonly health: number;
  /** What it took off its health, points. */
  readonly took: number;
}

/** She stings on the beat until it sleeps. `was`: the one sting of v3.0.112 instead of hers. */
function knockOut(species: SpeciesId, kind: AntKindId, level: number, animalKey: string, id = SIGNATURE, was = false, animalLevel = 1): Knock | null {
  const who = animal(animalKey, animalLevel), bench = new Bench(who), her = { kind, growth: 1, speciesId: species, points: evenly(level - 1) };
  const wait = was ? WAS.cooldown : ABILITIES[id].cooldown ?? 4, from = bench.ms;
  for (let n = 1; n <= 400; n += 1) {
    // As it was up to v3.0.112 every ant gave 180 torpor over 6 s: that is the Southern ant's sting today, so hers stands for it.
    bench.sting(was ? { ...her, speciesId: 'solenopsis-xyloni' } : her, was ? SIGNATURE : id);
    bench.goes(wait);
    const now = bench.now();
    if (now?.asleep === true) return { stings: n, seconds: round((bench.ms - from) / 1000), health: Math.round(100 * bench.wild.leftOf(who.name, bench.ms)), took: round(bench.hurt.get(who.name) ?? 0) };
    if (bench.wild.leftOf(who.name, bench.ms) <= 0) return null;
  }
  return null;
}

const rows: Row[] = [];
for (const animalKey of ANIMALS) {
  for (const kind of ANT_KIND_IDS) {
    for (const level of LEVELS) {
      const was = knockOut('solenopsis-xyloni', kind, level, animalKey, SIGNATURE, true);
      const mine: Record<string, string | number | null> = { animal: CREATURES[animalKey].name, caste: kind, level, wasStings: was?.stings ?? null, wasSeconds: was?.seconds ?? null };
      for (const species of SPECIES_IDS) {
        const out = knockOut(species, kind, level, animalKey);
        mine[`${shortOf(species)} stings`] = out?.stings ?? 'never';
        mine[`${shortOf(species)} s`] = out?.seconds ?? null;
        mine[`${shortOf(species)} health %`] = out?.health ?? null;
      }
      rows.push(mine);
    }
  }
}

/** What each second sting is worth, and what it leaves. */
const seconds: Row[] = SPECIES_IDS.map((species) => {
  const id = stingsOf(species)[1], row = stingRow(species, id)!, her = { kind: 'worker' as const, growth: 1, speciesId: species };
  const out = knockOut(species, 'worker', 1, 'wolf-spider', id);
  return {
    species: shortOf(species), sting: row.name, torpor: round(stingOf(her, S, id)), secondsOfIt: row.seconds, wait: ABILITIES[id].cooldown, prick: round(prickOf(her, id), 2), breath: ABILITIES[id].stamina,
    wound: row.lingers === undefined ? '' : `${round(row.lingers.points * statOf(her, 'bite'), 2)}/s for ${row.lingers.seconds} s`,
    drains: row.drains ?? '', slows: row.slows ?? '', marks: row.marks ?? '',
    aloneOnAWolfSpider: out === null ? 'never' : `${out.stings} stings, ${out.seconds} s`,
  };
});

/** What her signature is worth against the one sting they all had, as a share: over all castes, levels and animals. */
const worth: Row[] = SPECIES_IDS.map((species) => {
  const all: number[] = [], health: number[] = [];
  for (const animalKey of ANIMALS) for (const kind of ANT_KIND_IDS) for (const level of LEVELS) {
    const was = knockOut('solenopsis-xyloni', kind, level, animalKey, SIGNATURE, true), now = knockOut(species, kind, level, animalKey);
    if (was !== null && now !== null) {
      all.push(was.seconds / now.seconds);
      health.push(now.health);
    }
  }
  const mean = (v: number[]): number => v.reduce((sum, x) => sum + x, 0) / Math.max(1, v.length);
  return { species: shortOf(species), venom: `${round((stingOf({ kind: 'worker', growth: 1, speciesId: species }, S) / WAS.torpor - 1) * 100)}%`, fasterThanBefore: `${round((mean(all) - 1) * 100)}%`, healthLeft: `${round(mean(health), 0)}%` };
});

/** A real fight: she goes at it, it goes at her, and she means to put it to sleep (`hunters-arena.ts`, which knows no sting: these are her bites). */
const FIGHTS: readonly (readonly [string, Role[]])[] = [
  ['one Worker who dodges well', [{ kind: 'worker', plays: 'dodges', skill: 0.8, saves: true }]],
  ['three middling Workers', Array.from({ length: 3 }, () => ({ kind: 'worker' as const, plays: 'dodges' as const, skill: 0.5 }))],
];
const arena: Row[] = [];
for (const [words, roles] of FIGHTS) for (const species of ['wolf-spider', 'ant-mimic'] as const) {
  const all = fights(species, roles, 40);
  const won = all.filter((r) => r.by === 'won');
  arena.push({
    animal: CREATURES[species].name, ants: words, antsWin: Math.round((100 * won.length) / all.length), seconds: won.length === 0 ? null : round(won.reduce((sum, r) => sum + r.seconds, 0) / won.length, 0),
    // How long her stings alone would need beside it, for the same ant.
    stingsToSleep: knockOut('solenopsis-geminata', 'worker', 1, species)?.seconds ?? null,
    stingsToSleepRed: knockOut('solenopsis-invicta', 'worker', 1, species)?.seconds ?? null,
  });
}

write('stings', {
  study: 'stings', says: 'The eight stings of the four fire ants, through the game\'s own torpor, jaws, animals and health (src/game/knock/)',
  hypothetical: ['a fight in which she stings and the animal bites back: hunters-arena.ts knows no sting, so its ants bite and the seconds to sleep stand beside them', 'how good the players are'],
  battlesPerMatchup: 40, rules: { animals: ANIMALS, levels: LEVELS, was: WAS },
}, { knockouts: rows, second: seconds, worth, fights: arena });
console.log(`stings: ${rows.length} knockouts, ${seconds.length} second stings, ${arena.length} fights`);
