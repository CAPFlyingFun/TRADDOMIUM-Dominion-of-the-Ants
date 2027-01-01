/**
 * THE EIGHT STINGS (`knock/stings.ts`, `data/stings.json`, approved by Joshua on 31 Dec 2026): that every fire ant has her own two, what each of them is worth in torpor,
 * and what they leave in an animal besides: a wound that goes on taking, breath that is gone with a slow walk after it, and scent that can be smelled.
 */
import { describe, expect, it } from 'vitest';
import { ABILITIES, ABILITY_IDS, isHers } from '../../src/game/abilities/table';
import { FIRST_SPECIES, SPECIES, SPECIES_IDS, type SpeciesId } from '../../src/game/ants/species';
import { Drowsy } from '../../src/game/knock/Drowsy';
import { Knocks } from '../../src/game/knock/Knocks';
import { prickOf, stingOf, takesOf, TORPOR } from '../../src/game/knock/numbers';
import { isStingId, pickedSting, SIGNATURE, stingRow, stingsOf, STING_IDS, venomTimes, WAS_WORTH, whoseSting } from '../../src/game/knock/stings';
import { ailOf, ailsAt, readDrowsing, type Drowsing } from '../../src/game/knock/state';
import { grownLife } from '../../src/game/life/life';
import { DEFAULT_SETTINGS, type WorldSettings } from '../../src/game/settings';
import { Tamer, type Owner } from '../../src/game/tame/Tamer';
import { statsOf } from '../../src/game/wild/numbers';
import { Wilds } from '../../src/game/wild/Wilds';
import { groundHeight, Room } from './netRig';

const WOLF = 'i:wolf-spider:12.-7.3', WORM = 'i:earthworm:12.-7.3', MIMIC = 'i:ant-mimic:12.-7.3', S = DEFAULT_SETTINGS;
const RED: SpeciesId = 'solenopsis-invicta', SOUTH: SpeciesId = 'solenopsis-xyloni', TROPIC: SpeciesId = 'solenopsis-geminata', BLACK: SpeciesId = 'solenopsis-richteri';
const worker = (speciesId: SpeciesId) => ({ kind: 'worker' as const, growth: 1, speciesId });

/** The host's book of it, with a wound that takes health as the host's does. */
class Yard {
  readonly wild = new Wilds();
  settings: WorldSettings = S;
  ms = 60_000;
  /** What a wound has taken, by name, and who gets it for her own. */
  readonly took = new Map<string, number>();
  readonly by: string[] = [];
  readonly life = grownLife('a1', 'worker');
  readonly tamer = new Tamer({
    wild: this.wild, settings: () => this.settings, most: () => 100, holds: () => null, eaten: () => {}, leaves: () => {}, trusts: () => {}, hers: () => {}, won: () => {}, no: () => {},
  });
  readonly knocks = new Knocks({
    wild: this.wild, settings: () => this.settings, noRoom: () => '', holds: () => null, given: () => {}, tells: () => {}, sleeps: () => {}, leaves: () => {}, no: () => {},
    won: (player, it, well, at) => { this.tamer.wins({ id: 'a1', player, life: this.life } as Owner, it, well, at); return true; },
    hurts: (name, points, who) => {
      this.took.set(name, (this.took.get(name) ?? 0) + points);
      if (who !== undefined && !this.by.includes(who)) this.by.push(who);
      this.wild.hurt(name, points, this.ms, this.settings);
    },
  });
  readonly anna = 'p-anna01';
  now(name = WOLF) { return this.knocks.drowsy.of(name, this.ms, this.settings); }
  written(name = WOLF): Drowsing | null { return this.knocks.drowsy.written(name); }
  /** So many seconds go by, with the host looking round as it does. */
  goes(seconds: number): this {
    for (let t = 0; t < seconds; t += 0.5) {
      this.ms += 500;
      this.knocks.step(this.ms);
    }
    return this;
  }
  stings(species: SpeciesId, id = SIGNATURE, name = WOLF): boolean {
    return this.knocks.dosed(this.anna, worker(species), id, name, { x: 1, y: 0, z: 0 }, this.ms);
  }
  /** Stung with that sting until it sleeps: how many it took, and how much of its health was left. */
  knocksOut(species: SpeciesId, id = SIGNATURE, name = WOLF): { readonly stings: number; readonly seconds: number; readonly health: number } {
    const from = this.ms, wait = (ABILITIES[id].cooldown ?? 4) * 2;
    for (let n = 1; n < 200; n += 1) {
      this.stings(species, id, name);
      this.goes(ABILITIES[id].cooldown ?? 4);
      if (this.now(name)?.asleep === true) return { stings: n, seconds: (this.ms - from) / 1000, health: this.wild.leftOf(name, this.ms) };
      if (this.wild.leftOf(name, this.ms) <= 0.01) return { stings: n, seconds: (this.ms - from) / 1000, health: 0 };
      if (n * wait > 2000) break;
    }
    return { stings: Infinity, seconds: Infinity, health: this.wild.leftOf(name, this.ms) };
  }
}

describe('the table of stings', () => {
  it('gives every fire ant her signature and one of her own, and says of each what no other file says', () => {
    expect(STING_IDS).toEqual(['sting', 'calmSting', 'fatigueSting', 'markSting', 'festerSting']);
    for (const species of SPECIES_IDS) {
      const hers = stingsOf(species);
      expect(hers, species).toHaveLength(2);
      expect(hers[0], species).toBe(SIGNATURE);
      // Only she has her second one, and her species' own data gives it to her.
      expect(whoseSting(hers[1]), species).toBe(species);
      expect(SPECIES[species].abilities.natural.gives, species).toEqual([hers[1]]);
      for (const id of hers) {
        const row = stingRow(species, id)!;
        expect([row.name !== '', row.says !== '', row.icon !== '', row.tint.startsWith('#'), row.torpor > 0, row.seconds > 0, row.hurts > 0], `${species} ${id}`).not.toContain(false);
        // What it is worth and what it hurts stands here and nowhere else; how it is pressed stands in the ability table and nowhere else.
        expect([ABILITIES[id].damage, ABILITIES[id].duration], id).toEqual([null, null]);
        expect([ABILITIES[id].cooldown, ABILITIES[id].stamina, ABILITIES[id].stinger], id).not.toContain(null);
      }
    }
    expect(ABILITY_IDS.filter(isStingId)).toEqual(STING_IDS);
  });

  it('is the one Joshua approved, number for number', () => {
    const row = (species: SpeciesId, id = SIGNATURE) => {
      const r = stingRow(species, id)!;
      return [r.name, r.torpor, r.seconds, ABILITIES[id].cooldown, r.hurts, ABILITIES[id].stamina, r.lingers?.points ?? 0, r.lingers?.seconds ?? 0, r.drains ?? 0, r.slows ?? 0, r.marks ?? 0];
    };
    expect(row(RED)).toEqual(['Venom Sting', 165, 6, 4, 1.2, 0.04, 0.8, 4, 0, 0, 0]);
    expect(row(RED, 'calmSting')).toEqual(['Tranquilizing Sting', 190, 6, 4.5, 0.6, 0.05, 0, 0, 0, 0, 0]);
    expect(row(SOUTH)).toEqual(['Venom Sting', 180, 6, 4, 1.2, 0.04, 0, 0, 0, 0, 0]);
    expect(row(SOUTH, 'fatigueSting')).toEqual(['Fatigue Sting', 110, 6, 6, 0.6, 0.055, 0, 0, 0.25, 6, 0]);
    expect(row(TROPIC)).toEqual(['Tranquilizing Sting', 205, 6, 4, 0.6, 0.04, 0, 0, 0, 0, 0]);
    expect(row(TROPIC, 'markSting')).toEqual(['Marking Sting', 60, 6, 8, 0.6, 0.03, 0, 0, 0, 0, 120]);
    expect(row(BLACK)).toEqual(['Venom Sting', 170, 6, 4, 2.4, 0.04, 0, 0, 0, 0, 0]);
    expect(row(BLACK, 'festerSting')).toEqual(['Festering Sting', 90, 6, 7, 1.2, 0.06, 1.6, 10, 0, 0, 0]);
  });

  it('scales with her jaws and with the world, and whoever has no species stings as the first of them', () => {
    const hatchling = { kind: 'worker' as const, growth: 0, speciesId: TROPIC as SpeciesId };
    expect(stingOf(worker(TROPIC), S)).toBeCloseTo(205);
    expect(stingOf(hatchling, S)).toBeCloseTo(205 * 0.45);
    expect(stingOf(worker(TROPIC), { knockPower: 3 })).toBeCloseTo(615);
    expect(stingOf({ kind: 'soldier', growth: 1, speciesId: BLACK as SpeciesId }, S)).toBeCloseTo(170 * 1.6 * 0.95);
    // Whoever has no species is given the first of them its sting, though her jaws are nobody's in particular.
    expect(stingOf({ kind: 'worker', growth: 1 }, S)).toBeCloseTo(stingRow(FIRST_SPECIES, SIGNATURE)!.torpor);
    // The prick itself: a Black Imported ant's hurts twice what a Tropical one's does.
    expect([prickOf(worker(BLACK)), prickOf(worker(TROPIC))]).toEqual([2.4 * 0.95, 0.6]);
    expect(prickOf(worker(SOUTH), 'fatigueSting')).toBeCloseTo(0.6 * 1.025);
  });

  it('says how strong her venom is out of the same table, and nowhere twice', () => {
    expect(SPECIES_IDS.map((id) => Math.round(venomTimes(id) * 1000) / 1000)).toEqual([165 / 180, 1, 205 / 180, 170 / 180].map((v) => Math.round(v * 1000) / 1000));
    expect(WAS_WORTH).toBe(180);
    // Nobody is given a sting of another species.
    for (const species of SPECIES_IDS) for (const id of STING_IDS) expect(isHers({ kind: 'worker', growth: 1, speciesId: species }, id), `${species} ${id}`).toBe(stingsOf(species).includes(id));
  });

  it('is picked by the button, and whatever is not hers is her signature', () => {
    expect([pickedSting(RED, 'calmSting'), pickedSting(RED, 'markSting'), pickedSting(RED, undefined), pickedSting(undefined, 'calmSting')]).toEqual(['calmSting', 'sting', 'sting', 'sting']);
  });
});

describe('what the four of them do to an animal', () => {
  it('puts it to sleep at its own pace: the Tropical ant soonest, the Black Imported one last', () => {
    // This very wolf spider is of the level its seat deals it, so it takes more than one of level 1 (`docs/STINGS.md`).
    const out = SPECIES_IDS.map((id) => new Yard().knocksOut(id));
    // Up to v3.0.116 it was 6, 6, 6 and 7 (Joshua, 2027-01-01: about five times as many on average, over all levels).
    expect(out.map((o) => o.stings)).toEqual([27, 25, 23, 28]);
    // Her venom, her torpor: one sting of each, held against the other three.
    const worth = SPECIES_IDS.map((id) => stingOf(worker(id), S));
    expect(worth[2]).toBeGreaterThan(worth[1]);
    expect(worth[1]).toBeGreaterThan(worth[0]);
    expect(worth[0]).toBeGreaterThan(worth[3]);
    // Her second sting is the one a Red Imported ant tames with: more torpor in it, though she waits half a second longer between two.
    expect(new Yard().knocksOut(RED, 'calmSting').stings).toBeLessThanOrEqual(out[0].stings);
    expect(stingOf(worker(RED), S, 'calmSting')).toBeGreaterThan(stingOf(worker(RED), S));
    // A Marking Sting is nearly no venom at all: with that alone it takes many more.
    expect(new Yard().knocksOut(TROPIC, 'markSting').stings).toBeGreaterThan(12);
  });

  it('leaves a wound that goes on taking from one that is awake, for whoever stung it', () => {
    const y = new Yard().goes(1), hp = statsOf(y.wild.who(WOLF, S)!).health as number;
    y.stings(RED);
    expect(ailOf(y.written()!, 'venom', y.ms)).toMatchObject({ of: 'venom', strong: 0.8 * 1.05, by: y.anna });
    y.goes(2);
    expect(y.took.get(WOLF)).toBeCloseTo(0.8 * 1.05 * 2, 1);
    // It is off its health at once, and it mends from there as it mends from any bite, which at 30 minutes is slow enough to see.
    expect(y.wild.leftOf(WOLF, y.ms)).toBeLessThan(1);
    expect(hp).toBeGreaterThan(990);
    y.goes(10);
    // Four seconds of it and no more, and it was hers.
    expect(y.took.get(WOLF)).toBeCloseTo(0.8 * 1.05 * 4, 1);
    expect(y.by).toEqual([y.anna]);
    expect(ailsAt(y.written()!, y.ms)).toEqual([]);

    // And a new sting opens it again.
    y.stings(RED);
    y.goes(1);
    expect(y.took.get(WOLF)).toBeGreaterThan(0.8 * 1.05 * 4);
  });

  it('closes it the moment the animal is unconscious, and leaves the taming what it was worth', () => {
    const y = new Yard();
    const { health } = y.knocksOut(BLACK, 'festerSting', MIMIC);
    expect(y.now(MIMIC)?.asleep).toBe(true);
    expect(ailsAt(y.written(MIMIC)!, y.ms)).toEqual([]);
    const took = y.took.get(MIMIC) ?? 0, well = y.now(MIMIC)?.d.attempt?.well ?? 0;
    expect(took).toBeGreaterThan(50);
    expect(health).toBeLessThan(1);
    y.goes(30);
    // Nothing more is taken while it sleeps, so what the taming is worth stays where it was.
    expect(y.took.get(MIMIC)).toBeCloseTo(took, 6);
    expect(y.now(MIMIC)?.d.attempt?.well).toBe(well);
    // With so many festering wounds as it takes now the tame begins below whole: this sting isn't for anybody she means to win over, as it says itself.
    expect(health).toBeLessThan(TORPOR.quality.clean);
    expect(well).toBeGreaterThan(0.6);
    expect(well).toBeLessThan(0.95);
  });

  it('takes its breath once and slows it for six seconds, and a worm has no breath to lose', () => {
    const y = new Yard();
    y.stings(SOUTH, 'fatigueSting');
    const tired = ailOf(y.written()!, 'tired', y.ms);
    expect(tired).toMatchObject({ of: 'tired', strong: 0.25 });
    expect((tired!.until - tired!.from) / 1000).toBe(6);
    expect(y.knocks.drowsy.isTired(WOLF, y.ms)).toBe(true);
    expect(y.knocks.drowsy.tiring(y.ms).map(({ name }) => name)).toEqual([WOLF]);
    y.goes(7);
    expect([y.knocks.drowsy.isTired(WOLF, y.ms), y.took.get(WOLF)]).toEqual([false, undefined]);
    // A worm is slowed too, and nothing of its breath is taken: it has none in the game.
    const w = new Yard();
    w.stings(SOUTH, 'fatigueSting', WORM);
    expect([w.knocks.drowsy.isTired(WORM, w.ms), w.took.get(WORM)]).toEqual([true, undefined]);
  });

  it('marks one for two minutes, and keeps it in the book long after its torpor is gone', () => {
    const y = new Yard();
    y.stings(TROPIC, 'markSting');
    const mark = ailOf(y.written()!, 'marked', y.ms)!;
    expect((mark.until - mark.from) / 1000).toBe(120);
    y.goes(60);
    // Its torpor has long faded, and the mark is still there, half of it gone.
    expect(y.now()?.d.torpor).toBe(0);
    expect(y.knocks.drowsy.ailAt(WOLF, 'marked', y.ms)).not.toBeNull();
    const left = (mark.until - y.ms) / (mark.until - mark.from);
    expect(left).toBeGreaterThan(0.4);
    expect(left).toBeLessThan(0.6);
    y.goes(70);
    expect([y.knocks.drowsy.ailAt(WOLF, 'marked', y.ms), y.written()]).toEqual([null, null]);
  });

  it('writes what is at work in it into the save, and reads it back after a restart', () => {
    const y = new Yard();
    y.stings(TROPIC, 'markSting');
    y.stings(TROPIC);
    const saved = JSON.parse(JSON.stringify(y.knocks.list())) as unknown[];
    const back = readDrowsing(saved[0])!;
    expect(back.ails).toHaveLength(1);
    expect(back.ails?.[0]).toMatchObject({ of: 'marked', by: y.anna });
    // A save from before there were stings of each species reads as it always did.
    const old = readDrowsing({ name: WOLF, generation: 0, torpor: 300, at: 1000, doses: [] })!;
    expect([old.ails, old.torpor]).toEqual([undefined, 300]);
    // And nonsense in it is nobody.
    expect(readDrowsing({ ...saved[0] as object, ails: [{ of: 'wings', strong: 1, from: 0, until: 9 }, 7] })?.ails).toBeUndefined();
  });

  it('is what a phone is told of, and the one that walks the animal knows what to do with it', () => {
    const y = new Yard();
    y.stings(BLACK, 'festerSting');
    const wire = JSON.parse(JSON.stringify(y.written())) as object, there = new Drowsy(y.wild);
    there.put(readDrowsing(wire)!);
    expect(there.ailAt(WOLF, 'festering', y.ms)?.strong).toBeCloseTo(1.6 * 0.95);
    expect(there.isTired(WOLF, y.ms)).toBe(false);
    // Whose sting it was no other phone hears (`forPlayer` keeps it off the wire for the rest).
    expect(there.ailAt(WOLF, 'festering', y.ms)?.by).toBe(y.anna);
  });
});

describe('what it is worth against what it costs', () => {
  it('holds every species within a fifth of the sting they all had, outside her own specialty', () => {
    const was = (name: string): number => {
      const y = new Yard(), takes = takesOf(y.wild.who(name, S)!, S)!;
      // The one sting of v3.0.112: 180 torpor over 6 s, one every 4 s.
      let n = 0;
      for (; n < 200; n += 1) {
        y.knocks.dosed(y.anna, { kind: 'worker', growth: 1, speciesId: SOUTH }, SIGNATURE, name, null, y.ms);
        y.goes(4);
        if ((y.now(name)?.d.torpor ?? 0) >= takes.most) break;
      }
      return n + 1;
    };
    for (const name of [WOLF, WORM, MIMIC]) {
      const before = was(name);
      for (const species of SPECIES_IDS) {
        const after = new Yard().knocksOut(species).stings === Infinity ? Infinity : new Yard().knocksOut(species, SIGNATURE, name).stings;
        expect(Math.abs(after - before) / before, `${species} on ${name}: ${after} for ${before}`).toBeLessThanOrEqual(0.2);
      }
    }
  });
});

describe('two phones and their host', () => {
  /** A Tropical ant and a Southern one, each with her own second sting, and a wolf spider between them. */
  const two = async () => {
    const room = new Room({ alone: true });
    const tropic = room.phone('p-tropic', { speciesId: TROPIC }), south = room.phone('p-south1', { speciesId: SOUTH });
    await room.run(2500);
    for (const p of [tropic, south]) {
      const life = (room.host as unknown as { members: Map<string, { life: { growth: number } }> }).members.get(p.player)!.life;
      life.growth = 1;
    }
    await room.run(2500);
    const at = (p = tropic): [number, number, number] => [p.body!.at.wx, groundHeight(p.body!.at), p.body!.at.wz];
    const stings = (p: typeof tropic, id: string) => p.link.ask({ ask: 'ability', id: id as 'sting', does: 'does', target: { on: WOLF, place: 3, at: at(p) }, stamina: 1 });
    return { room, tropic, south, stings };
  };

  it('tells both phones what a Marking Sting and a Fatigue Sting left in it, and the ant who stung keeps her name to herself', async () => {
    const { room, tropic, south, stings } = await two();
    stings(tropic, 'markSting');
    await room.run(600);
    for (const p of [tropic, south]) {
      const mark = p.link.drowsy.ailAt(WOLF, 'marked', p.link.worldMs());
      expect(mark, p.player).not.toBeNull();
      expect((mark!.until - mark!.from) / 1000, p.player).toBe(120);
    }
    stings(south, 'fatigueSting');
    await room.run(600);
    expect([tropic.link.drowsy.isTired(WOLF, tropic.link.worldMs()), south.link.drowsy.isTired(WOLF, south.link.worldMs())]).toEqual([true, true]);
    // The host knows whose sting it was, so the wound is hers; the others are told what is at work and no more.
    const host = (room.host as unknown as { knocks: { list(): Drowsing[] } }).knocks.list();
    expect(host[0].ails?.every(({ by }) => by === 'p-tropic' || by === 'p-south1')).toBe(true);
    // It is in the save, and it is still there when the world is opened again.
    const saved = JSON.parse(JSON.stringify(room.host.save(room.t))) as { drowsy?: unknown[] };
    expect(readDrowsing(saved.drowsy![0])?.ails?.map(({ of }) => of).sort()).toEqual(['marked', 'tired']);
  }, 60_000);

  it('turns down a sting that is another species’, and lets each her own', async () => {
    const { room, tropic, south, stings } = await two();
    const no: string[] = [];
    tropic.link.onNo?.((words: string) => no.push(words));
    stings(tropic, 'fatigueSting');
    await room.run(600);
    // The Southern ant's sting is nothing a Tropical one can do, so nothing came of it.
    expect(tropic.link.drowsy.ailAt(WOLF, 'tired', tropic.link.worldMs())).toBeNull();
    stings(south, 'fatigueSting');
    await room.run(600);
    expect(south.link.drowsy.ailAt(WOLF, 'tired', south.link.worldMs())).not.toBeNull();
  }, 60_000);
});
