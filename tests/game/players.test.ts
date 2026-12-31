// @vitest-environment jsdom
/** Other players: the names over them, and a mark on one of them or on anybody else who goes about. Neither ever says where somebody is who can't be seen. */
import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { setOrigin, toLocal } from '../../src/engine/world/origin';
import { AnimalTags, spread } from '../../src/game/controls/AnimalTags';
import type { SurfaceWorld } from '../../src/game/ground/surface';
import type { RemoteAnt } from '../../src/game/net/link';
import { isInView, Names, sizeAt } from '../../src/game/scene/Names';
import { Whereabouts, type WhereaboutsOptions } from '../../src/game/scene/Whereabouts';
import { DEFAULT_SETTINGS, MARKED, NAMES } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';

const UP = v3(0, 1, 0);
const ant = (id: string, x: number, z: number, more: Partial<RemoteAnt> = {}): RemoteAnt => ({ id, name: `Agent ${id.slice(1)}`, color: '#2f8fff', kind: 'worker', growth: 1, pose: { at: world(x, z), height: 0, up: UP, forward: v3(0, 0, 1), mode: 'surface', speed: 0, repose: 'up' }, ...more });
/** Open flat ground, and a wall across it if there is one, at z = `wall`, `thick` to each side. */
let wall: number | null, thick = 0.5;
const surface: Pick<SurfaceWorld, 'nearest'> = { nearest: ({ wz }, height) => ({ distance: Math.min(height, wall === null ? Infinity : Math.abs(wz - wall) - thick), normal: UP }) as ReturnType<SurfaceWorld['nearest']> };
beforeEach(() => { wall = null; thick = 0.5; setOrigin(world(0, 0)); });

describe('the names over other players', () => {
  const camera = new THREE.PerspectiveCamera(60, 932 / 430, 0.05, 1000);
  beforeEach(() => { const { lx, lz } = toLocal(world(0, 0)); camera.position.set(lx, 3, lz); camera.lookAt(lx, 0.5, lz + 100); camera.updateMatrixWorld(true); });
  const names = (): Names => new Names(() => surface);

  it('are there from near to two metres, each in her colour, smaller and fainter the farther off', () => {
    const n = names(), tags = n.look(camera, [ant('a5', 0, 260), ant('a3', 1, 150), ant('a2', -1, 20)], DEFAULT_SETTINGS, null, 1);
    expect(tags.map((t) => [t.words, t.player?.color])).toEqual([['Agent 2', '#2f8fff'], ['Agent 3', '#2f8fff']]);
    expect(tags[0].player!.size).toBeGreaterThan(tags[1].player!.size);
    expect(tags[0].player!.much).toBeGreaterThan(tags[1].player!.much);
    expect([sizeAt(1), sizeAt(NAMES.within), sizeAt(NAMES.within + 1)]).toEqual([{ size: 1, much: 1 }, { size: NAMES.least, much: NAMES.faint }, null]);
    // Behind the camera there is nobody, and the one the crosshair names has no second name.
    expect(n.look(camera, [ant('a2', 0, -20), ant('a3', 0, 30)], DEFAULT_SETTINGS, 'a3', 2)).toEqual([]);
  });

  it('go as soon as anything is in between, and never show through it', () => {
    const n = names(), her = [ant('a2', 0, 40)];
    expect(n.look(camera, her, DEFAULT_SETTINGS, null, 1)).toHaveLength(1);
    wall = 20;
    expect(n.look(camera, her, DEFAULT_SETTINGS, null, 1 + NAMES.every + 0.01)).toHaveLength(1);
    expect(n.look(camera, her, DEFAULT_SETTINGS, null, 1 + NAMES.every + NAMES.lingers + 0.02)).toEqual([]);
    expect(names().look(camera, her, DEFAULT_SETTINGS, null, 9)).toEqual([]);
    wall = 60;
    expect(names().look(camera, her, DEFAULT_SETTINGS, null, 9)).toHaveLength(1);
  });

  it('are felt for all the way, along the ground too: an anthill far off hides her, and nobody is named whom it can’t be sure of', () => {
    const low = v3(0, 0.4, 0), her = v3(0, 0.4, 190);
    expect(isInView(surface, low, her, 0.5)).toBe(true);
    [wall, thick] = [170, 3];
    expect(isInView(surface, low, her, 0.5)).toBe(false);
    expect(isInView(surface, low, v3(0, 0.4, 160), 0.5)).toBe(true);
    // From up high and from the other end as well.
    expect(isInView(surface, v3(0, 3, 0), v3(0, 0.2, 290), 0.5)).toBe(false);
    wall = null;
    expect(isInView(surface, v3(0, 3, 0), v3(0, 0.2, 299), 0.5)).toBe(true);
    // Farther than anybody is named, along the ground: not sure, so no.
    expect(isInView(surface, low, v3(0, 0.4, 900), 0.5)).toBe(false);
  });

  it('keep apart from each other and off the buttons, like the lines over animals', () => {
    const glass = { wide: 932, high: 430 }, tags = names().look(camera, [ant('a2', 0, 50), ant('a3', 0.5, 51), ant('a4', -0.5, 52)], DEFAULT_SETTINGS, null, 1), button = { left: 400, right: 540, top: 0, bottom: 200 };
    const placed = spread(tags, glass, [button]);
    expect(placed).toHaveLength(3);
    for (const a of placed) for (const b of [button, ...placed.filter((p) => p !== a)]) expect(a.left >= b.right || b.left >= a.right || a.top >= b.bottom || b.top >= a.bottom).toBe(true);
    const drawn = new AnimalTags();
    drawn.put(tags, glass, () => []);
    const [line] = drawn.element.children as unknown as HTMLElement[];
    expect([line.classList.contains('is-player'), line.textContent, line.style.color !== '']).toEqual([true, 'Agent 2', true]);
  });
});

describe('where somebody is who is marked', () => {
  let state: 'solo' | 'online', players: RemoteAnt[], mates: RemoteAnt[], about: unknown[], things: Map<string, unknown>, lying: Map<string, unknown>, generation: number, left: number, hers: unknown[] | null, guards: { n: number }[] | null, under: (p: { height: number }) => boolean;
  const make = (): Whereabouts => new Whereabouts({
    link: {
      me: 'a1', worldMs: () => 0, status: { get state() { return state; } }, others: () => players, matesAbout: () => [], guardsAbout: () => [], beasts: { ownOf: () => null }, things, mates: { knownOf: () => null }, guards: { get now() { return guards; } },
      wild: { generationOf: () => generation, leftOf: () => left }, hers: { get now() { return hers; }, of: (id: string) => (hers ?? []).includes(id) || null, known: (id: string) => (hers ?? []).includes(id) || null },
    },
    her: () => ({ at: world(0, 0), height: 0, up: UP }), eye: () => v3(0, 2, 0), surface: () => surface, home: { hasIn: (p: { height: number }) => under(p) }, colony: { ants: () => mates }, guards: { ants: () => [ant('g:a1:2', 3, 3)] }, companions: { find: () => null },
    insects: { get about() { return about; }, worms: { jointsOf: () => null } }, beasts: { about: [] }, lying: { lying },
  } as unknown as WhereaboutsOptions);
  beforeEach(() => { state = 'online'; players = []; mates = []; about = []; things = new Map(); lying = new Map(); generation = 0; left = 1; hers = null; guards = null; under = ({ height }) => height < -5; });

  it('is known of a player only as long as she could be seen, and for a moment longer', () => {
    const w = make();
    players = [ant('a2', 0, 40)];
    expect(w.of('a2', undefined, 1)).toMatchObject({ at: { wz: 40 }, height: 0 });
    wall = 20;
    players = [ant('a2', 0, 45)];
    expect(w.of('a2', undefined, 1.5)).toMatchObject({ at: { wz: 45 } });
    expect(w.of('a2', undefined, 1.5 + MARKED.lingers)).toBe('unseen');
    wall = null;
    expect(w.of('a2', undefined, 5)).toMatchObject({ at: { wz: 45 } });
    players = [ant('a2', 0, MARKED.sees + 10)];
    expect(w.of('a2', undefined, 9)).toBe('unseen');
    // In a world of her own the others are her helpers. And who has left the room may come back.
    state = 'solo';
    expect(w.of('a2', undefined, 9)).toMatchObject({ height: 0 });
    players = [];
    expect(w.of('a2', undefined, 10)).toBe('unseen');
  });

  it('is known of a nestmate as long as there is no ground between, and of her own guardians until they are gone', () => {
    const w = make();
    mates = [ant('c:n:0:7', 9, 9)];
    expect(w.of('c:n:0:7')).toMatchObject({ at: { wx: 9, wz: 9 } });
    mates = [{ ...ant('c:n:0:7', 9, 9), pose: { ...ant('x', 9, 9).pose, height: -20 } }];
    expect(w.of('c:n:0:7')).toBe('unseen');
    expect(w.of('g:a1:2')).toMatchObject({ at: { wx: 3 } });
    guards = [{ n: 2 }];
    expect(w.of('g:a1:2')).toMatchObject({ at: { wx: 3 } });
    guards = [];
    expect(w.of('g:a1:2')).toBe('gone');
  });

  it('is known of an animal while it is awake, and is over with that very one', () => {
    const w = make(), name = 'i:aphid:1.2.3';
    expect(w.of(name, 0)).toBe('unseen');
    about = [{ id: 'aphid:1,2:3', species: 'aphid', at: world(4, 5), height: 6 }, { id: 'o:3', species: 'housefly', at: world(7, 8), height: 9 }];
    expect(w.of(name, 0)).toEqual({ at: world(4, 5), height: 6 });
    generation = 1;
    expect([w.of(name, 0), w.which(name), w.which('a2')]).toEqual(['dead', 1, undefined]);
    generation = left = 0;
    expect(w.of(name, 0)).toBe('dead');
    // Hers: until the host has said which are hers nobody is missing.
    expect(w.of('o:3')).toEqual({ at: world(7, 8), height: 9 });
    hers = [];
    expect(w.of('o:3')).toBe('gone');
  });

  it('of a thing is where it lies, and with whoever carries it off', () => {
    const w = make(), name = '1.0.0.5';
    expect(w.of(name)).toBe('still');
    things.set(name, { name, by: [{ id: 'c:n:0:7' }] });
    mates = [ant('c:n:0:7', 9, 9)];
    expect(w.of(name)).toMatchObject({ at: { wx: 9 } });
    things.set(name, { name, by: [{ id: 'a1' }] });
    expect(w.of(name)).toMatchObject({ at: { wx: 0 }, height: 0 });
    things.set(name, { name, at: [0, 0, 0, 0] });
    lying.set(name, { at: { wx: 2, height: 1, wz: 3 } });
    expect(w.of(name)).toEqual({ at: { wx: 2, wz: 3 }, height: 1 });
    expect([w.of('m:4'), w.of('n:0'), w.of('s:dew:1.2.0')]).toEqual(['gone', 'still', 'still']);
  });
});
