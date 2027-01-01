import { describe, expect, it } from 'vitest';
import { ABILITIES } from '../../src/game/abilities/table';
import { ANT_KIND_IDS, flightSpeedOf, sprintSpeedOf } from '../../src/game/ants/kinds';
import { LOOKS } from '../../src/game/ants/looks';
import { FIRST_SPECIES, GROUP_IDS, GROUPS, MODIFIERS, SPECIES, SPECIES_IDS, speciesIn, speciesOfColour, timesOf, type Modifier, type SpeciesId } from '../../src/game/ants/species';
import { percentWords, strengthsHtml, strengthsOf, stingWords } from '../../src/game/ants/strengths';
import { stingsOf } from '../../src/game/knock/stings';
import { mostFor } from '../../src/game/carry/weight';
import { biteOf } from '../../src/game/fight/prey';
import { keptLife, newLife, readLife, type Life } from '../../src/game/life/life';
import { mostOf, statOf } from '../../src/game/life/stats';
import type { RoomSave } from '../../src/game/net/Host';
import { openLocalWorld } from '../../src/game/net/link';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { OUTSIDE, Room } from './netRig';

describe('the species there are', () => {
  it('are four fire ants to begin with, each of which can be a Worker, a Soldier or a Flyer', () => {
    expect(GROUP_IDS.map((g) => [GROUPS[g].name, speciesIn(g).map((id) => `${SPECIES[id].name}, ${SPECIES[id].latin}`)])).toEqual([['Fire Ants', [
      'Red Imported Fire Ant, Solenopsis invicta', 'Southern Fire Ant, Solenopsis xyloni', 'Tropical Fire Ant, Solenopsis geminata', 'Black Imported Fire Ant, Solenopsis richteri',
    ]]]);
    for (const id of SPECIES_IDS) expect(SPECIES[id].castes, id).toEqual(ANT_KIND_IDS);
    // Of the four only one lives there in truth.
    expect(SPECIES_IDS.filter((id) => SPECIES[id].inHawaii)).toEqual(['solenopsis-geminata']);
  });

  it('are all complete, however many there come to be', () => {
    for (const id of SPECIES_IDS) {
      const { group, name, short, latin, says, castes, look, modifiers, abilities } = SPECIES[id];
      expect(id, id).toBe(latin.toLowerCase().replace(' ', '-'));
      expect(GROUP_IDS, id).toContain(group);
      for (const words of [name, short, says]) expect(words.trim().length, id).toBeGreaterThan(3);
      expect(castes.length > 0 && castes.every((c) => ANT_KIND_IDS.includes(c)), id).toBe(true);
      expect(LOOKS.map((l) => l.id), id).toContain(look);
      expect(Object.keys(modifiers).filter((m) => !(MODIFIERS as readonly string[]).includes(m)), id).toEqual([]);
      for (const m of MODIFIERS) expect(timesOf(id, m) > 0 && timesOf(id, m) < 10, `${id} ${m}`).toBe(true);
      // What a real ant can do stands under natural, and what is out of a story under fantasy: a server can forbid the one and keep the other.
      for (const nature of ['natural', 'fantasy'] as const) for (const a of [...abilities[nature].gives, ...abilities[nature].lacks]) expect(ABILITIES[a]?.nature, `${id} ${a}`).toBe(nature);
    }
    expect(new Set(SPECIES_IDS.map((id) => SPECIES[id].look)).size).toBe(4);
  });

  it('differ as Joshua and ChatGPT approved it on December 28, 2026, each better at something and worse at something else', () => {
    const { health, armor, bite, speed, stamina, carry } = Object.fromEntries(MODIFIERS.map((m) => [m, SPECIES_IDS.map((id) => timesOf(id, m))])) as Record<Modifier, number[]>;
    //                                                                 Red   Southern  Tropical  Black
    expect({ health, armor, bite, speed, stamina, carry }).toEqual({
      health: [0.95, 0.95, 1.025, 1.1], armor: [1, 0.9, 1, 1.05], bite: [1.05, 1.025, 1, 0.95], speed: [1, 1.1, 0.95, 0.9], stamina: [1, 1, 1, 1.05], carry: [1, 1, 1.2, 1],
    });
    for (const id of SPECIES_IDS) {
      // Nothing was said of these. Venom is no modifier: it follows from her own sting (`knock/stings.ts`).
      expect((['venom', 'foodUse', 'waterUse'] as const).map((m) => timesOf(id, m)), id).toEqual([1, 1, 1]);
      // Each has her second sting of her own, and takes nothing from anybody.
      expect(Object.values(SPECIES[id].abilities).flatMap(({ lacks }) => lacks), id).toEqual([]);
      expect(SPECIES[id].abilities.natural.gives, id).toEqual([stingsOf(id)[1]]);
      const better = strengthsOf(id).map((s) => s.better);
      expect([better[0], better.at(-1)], id).toEqual([true, false]);
    }
  });

  it('make these numbers of a grown one who has spent nothing, each factor once', () => {
    const s = DEFAULT_SETTINGS, round = (v: number): number => Number(v.toFixed(3));
    const numbers = (speciesId?: SpeciesId): number[][] => ANT_KIND_IDS.map((kind) => {
      const her = { kind, growth: 1, speciesId };
      return [statOf(her, 'health'), biteOf(her), sprintSpeedOf(her, s), statOf(her, 'stamina'), mostFor(her, s), ...(kind === 'flyer' ? [flightSpeedOf(her, s)] : [])].map(round);
    });
    // Health, one bite, cm/s flat out, stamina, mg she can lift, and a Flyer's cm/s in the air. First as every ant had it up to v3.0.76, and has it still who is of no species.
    expect(numbers()).toEqual([[550, 12, 16, 100, 40], [725, 19.2, 12.8, 100, 60], [500, 8.4, 11.2, 100, 12, 70]]);
    expect(Object.fromEntries(SPECIES_IDS.map((id) => [SPECIES[id].short, numbers(id)]))).toEqual({
      'Red Imported': [[522.5, 12.6, 16, 100, 40], [688.75, 20.16, 12.8, 100, 60], [475, 8.82, 11.2, 100, 12, 70]],
      Southern: [[522.5, 12.3, 17.6, 100, 40], [688.75, 19.68, 14.08, 100, 60], [475, 8.61, 12.32, 100, 12, 77]],
      Tropical: [[563.75, 12, 15.2, 100, 48], [743.125, 19.2, 12.16, 100, 72], [512.5, 8.4, 10.64, 100, 14.4, 66.5]],
      'Black Imported': [[605, 11.4, 14.4, 105, 40], [797.5, 18.24, 11.52, 105, 60], [550, 7.98, 10.08, 105, 12, 63]],
    });
  });

  it('are put into words out of the same numbers, and nothing is promised that isn’t in the game', () => {
    const words = (id: SpeciesId): string => strengthsOf(id).map(({ name, by, better }) => `${better ? '' : 'but '}${name} ${by}`).join(', ');
    expect(SPECIES_IDS.map(words)).toEqual([
      'Bite +5%, but Health −5%, but Venom −8.3%',
      'Speed +10%, Bite +2.5%, but Health −5%',
      'Carrying +20%, Venom +13.9%, Health +2.5%, but Speed −5%',
      'Health +10%, Stamina +5%, but Bite −5%, but Venom −5.6%, but Speed −10%',
    ]);
    // Armor the game still knows nothing of, so nobody is promised it. Venom it does know since v3.0.113, and each one's stings are named.
    for (const id of SPECIES_IDS) expect(`${strengthsHtml(id)} ${SPECIES[id].says}`).not.toMatch(/armou?r/i);
    for (const id of SPECIES_IDS) expect(strengthsHtml(id)).toContain(`<span class="is-sting">${stingWords(id)}</span>`);
    expect(SPECIES_IDS.filter((id) => strengthsHtml(id).includes('Venom +') || strengthsHtml(id).includes('Venom −'))).toEqual(['solenopsis-invicta', 'solenopsis-geminata', 'solenopsis-richteri']);
    expect(strengthsHtml('solenopsis-invicta')).toBe('<span class="is-better">Bite +5%</span><span class="is-worse">Health −5%</span><span class="is-worse">Venom −8.3%</span><span class="is-sting">Venom Sting · Tranquilizing Sting</span>');
    expect([1, 1.2, 0.975, 0.9].map(percentWords)).toEqual(['+0%', '+20%', '−2.5%', '−10%']);
  });

  it('have each taken the place of a colour', () => {
    expect((['natural', 'copper', 'mahogany', 'dark'] as const).map(speciesOfColour)).toEqual(['solenopsis-invicta', 'solenopsis-xyloni', 'solenopsis-geminata', 'solenopsis-richteri']);
    expect(speciesOfColour(undefined)).toBe(FIRST_SPECIES);
    for (const { id } of LOOKS) expect(SPECIES[speciesOfColour(id)].look).toBe(id);
  });
});

describe('a life from before there were species', () => {
  /** As v3.0.71 wrote it. */
  const old = { name: 'a1', species: 'soldier', owner: 'p-joshua0001', home: 'n:41', growth: 0.62, level: 9, xp: 40, firsts: ['eat:nectar'], points: { health: 5, bite: 3 }, health: 0.8, stamina: 0.7, food: 0.6, water: 0.5, crop: [], lived: 900 };

  it('is the same life, with a caste and a species where there was one word', () => {
    const { species, ...rest } = old;
    expect(readLife(old)).toEqual({ ...rest, caste: species, speciesId: FIRST_SPECIES });
    // Nobody lost a point, and every one of them counts as before. What her species makes of it is on top.
    const her = readLife(old) as Life, health = (speciesId?: SpeciesId): number => mostOf({ ...her, speciesId }, 'health');
    expect([health() > mostOf({ ...her, speciesId: undefined, points: {} }, 'health'), health(FIRST_SPECIES) / health(), health('solenopsis-richteri') / health()]).toEqual([true, expect.closeTo(0.95, 6), expect.closeTo(1.1, 6)]);
  });

  it('can still be read by an older version once it has been written anew', () => {
    const kept = JSON.parse(JSON.stringify(keptLife({ ...(readLife(old) as Life), speciesId: 'solenopsis-geminata' }))) as Record<string, unknown>;
    // The older one goes by that word alone, and asks for one of the three castes.
    expect(kept).toMatchObject(old);
    expect(readLife(kept)).toEqual({ ...(readLife(old) as Life), speciesId: 'solenopsis-geminata' });
  });

  it('of a species nobody knows is of the first one, and of a caste nobody knows is none', () => {
    expect(readLife({ ...old, speciesId: 'solenopsis-gigantea' })?.speciesId).toBe(FIRST_SPECIES);
    expect(readLife({ ...old, species: 'dragon' })).toBeNull();
    expect(newLife('a1', 'worker').speciesId).toBe(FIRST_SPECIES);
  });

  it('gets its species when she is next played, and is otherwise as it was', async () => {
    let kept = null as RoomSave | null;
    const play = async (saved: RoomSave | null, speciesId?: SpeciesId): Promise<Life> => {
      const link = openLocalWorld({ identity: { playerId: 'p-joshua0001', name: 'Joshua', kind: 'soldier', speciesId }, settings: OUTSIDE, saved, keep: (w) => { kept = JSON.parse(JSON.stringify(w)) as RoomSave; } });
      await link.ready;
      const { life } = link;
      link.close();
      return life;
    };
    expect((await play(null)).speciesId).toBe(FIRST_SPECIES);
    const saved = JSON.parse(JSON.stringify(kept)) as RoomSave, { speciesId: _none, caste: _neither, ...was } = saved.people[0].life as Life & Record<string, unknown>;
    (saved.people[0] as { life: unknown }).life = { ...was, level: 7, xp: 12, growth: 0.62, points: { health: 4 }, health: 0.8 };
    expect(await play(saved, 'solenopsis-geminata')).toMatchObject({ caste: 'soldier', speciesId: 'solenopsis-geminata', level: 7, xp: 12, growth: expect.closeTo(0.62, 3), points: { health: 4 }, health: expect.closeTo(0.8, 2), home: was.home });
    expect(kept?.people[0].life).toMatchObject({ species: 'soldier', caste: 'soldier', speciesId: 'solenopsis-geminata', level: 7 });
    // Told nothing, a save goes on with what stands in it.
    expect((await play(kept)).speciesId).toBe('solenopsis-geminata');
  });
});

describe('how fast each is', () => {
  it('is the same on her own phone and for the host, on foot and in the air, so nobody is ever put back', async () => {
    for (const speciesId of SPECIES_IDS) {
      const room = new Room(), walks = room.phone('p-anna', { speciesId }), flies = room.phone('p-ben', { speciesId, kind: 'flyer' }), times = timesOf(speciesId, 'speed');
      await room.run(2000);
      Object.assign(walks.drive, { push: 1, sprint: true });
      Object.assign(flies.drive, { push: 1, sprint: true, fly: true, lift: 1 });
      await room.run(1500, () => { flies.drive.fly = false; });
      flies.drive.lift = 0;
      await room.run(4000);
      expect([walks.link.life.speciesId, walks.body?.speed, flies.body?.mode, flies.body?.speed], speciesId).toEqual([speciesId, expect.closeTo(16 * times, 0), 'air', expect.closeTo(70 * times, 0)]);
      expect([walks.corrections, flies.corrections, room.host.stats.refused], speciesId).toEqual([0, 0, 0]);
      // And others see her go as fast.
      expect(walks.sees(flies)?.speed, speciesId).toBeCloseTo(70 * times, -1);
    }
  }, 60_000);
});
