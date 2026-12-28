import { describe, expect, it } from 'vitest';
import { ABILITIES } from '../../src/game/abilities/table';
import { ANT_KIND_IDS } from '../../src/game/ants/kinds';
import { LOOKS } from '../../src/game/ants/looks';
import { FIRST_SPECIES, GROUP_IDS, GROUPS, MODIFIERS, SPECIES, SPECIES_IDS, speciesIn, speciesOfColour, timesOf, type SpeciesId } from '../../src/game/ants/species';
import { keptLife, newLife, readLife, type Life } from '../../src/game/life/life';
import { mostOf } from '../../src/game/life/stats';
import type { RoomSave } from '../../src/game/net/Host';
import { openLocalWorld } from '../../src/game/net/link';
import { OUTSIDE } from './netRig';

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

  it('are all equal until Joshua and I have been through his sheet of ant stats together', () => {
    for (const id of SPECIES_IDS) {
      expect(MODIFIERS.map((m) => timesOf(id, m)), id).toEqual(MODIFIERS.map(() => 1));
      expect(Object.values(SPECIES[id].abilities).flatMap(({ gives, lacks }) => [...gives, ...lacks]), id).toEqual([]);
    }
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
    expect(mostOf(readLife(old) as Life, 'health')).toBe(mostOf({ ...(readLife(old) as Life), speciesId: 'solenopsis-richteri' }, 'health'));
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
