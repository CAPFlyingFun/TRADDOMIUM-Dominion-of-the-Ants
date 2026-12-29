import { describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { looseShelf } from '../../src/game/app/shelf';
import type { Aim } from '../../src/game/guide/aims';
import type { Offer } from '../../src/game/forage/offers';
import type { Known, MapMark } from '../../src/game/map/contract';
import { GroundPainter, landColour } from '../../src/game/map/ground';
import { MapCost } from '../../src/game/map/MapCost';
import { Finds, foodShown, isWanted, movingMarks, placeMarks, runsLow, signature, type MovingSources, type Neighbour } from '../../src/game/map/marks';
import { aimOf, readWaypoints, Waypoints, type Whereabouts } from '../../src/game/map/waypoints';
import { NESTS } from '../../src/game/nest/catalog';
import { HOME, moundAt } from '../../src/game/nest/site';
import { MY_DEFAULTS, readMine } from '../../src/game/mine';
import { MAPS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { PLACES, testIsland } from './groundIsland';

const knows = (ground: (at: WorldPoint) => boolean): Known => ({ versions: { island: 0, ground: 0, nests: 0 }, cells: { island: 10_000, ground: 20 }, region: () => false, island: () => false, ground, nest: () => ({ rooms: new Set(), tunnels: new Set(), mouths: new Set() }) });
const places = (known: Known, home = 'n:0') => placeMarks({ known, home, design: 1, heightAt: () => 5, beacons: ['b:kealia.0', 'b:nowhere.9'] });

describe('what stays where it is', () => {
  it('is her home, and no other nest until she has been there', () => {
    expect(places(knows(() => false)).map((m) => m.kind)).toEqual(['home', 'beacon']);
    const other = NESTS[7], found = places(knows((at) => Math.hypot(at.wx - other.at.wx, at.wz - other.at.wz) < 50)).filter((m) => m.kind === 'nest');
    expect(found.map((m) => m.id.split(' ')[0])).toEqual(found.map(() => other.name));
    expect(found.length).toBeGreaterThan(0);
  });
  it('has a mark for each mouth of a nest, where one goes in', () => {
    const ring = placeMarks({ known: knows(() => false), home: 'n:0', design: 3, heightAt: () => 0, beacons: [] });
    expect(ring.map((m) => m.id)).toEqual(['n:0', 'n:0 1']);
    for (const m of ring) expect(Math.hypot(m.at.wx - HOME.wx, m.at.wz - HOME.wz)).toBeGreaterThan(5);
  });
});

describe('what comes and goes', () => {
  const ask = (more: Partial<MovingSources>) => movingMarks({ within: null, aims: [], neighbours: [], waypoints: { marks: [] }, ...more });
  const ant = (id: string, friend?: Neighbour['friend']): Neighbour => ({ id, name: id, at: HOME, height: 0, friend });

  it('never shows another player, however near, but nestmates and who is in her group', () => {
    expect(ask({ neighbours: [ant('hides'), ant('mate', 'nest'), ant('pal', 'group')] }).map((m) => [m.id, m.kind])).toEqual([['mate', 'colony'], ['pal', 'ally']]);
  });

  it('never shows the animal she fights, only the hole it went into, but one that a quest sends her to', () => {
    const aim = (quest: string, sort: Aim['sort'], shape: Aim['shape'], what: string): Aim => ({ quest, sort, shape, what, at: HOME, height: 0, round: 1, foot: null });
    const got = ask({ aims: [aim('prey', 'prey', 'take', 'Earthworm'), aim('prey', 'prey', 'mouth', 'Way in'), aim('drink', 'water', 'take', 'Dew')] });
    expect(got.map((m) => [m.name, m.picture])).toEqual([['Way in', 'mouth'], ['Dew', 'water']]);
    expect(ask({ aims: [aim('something-big/n:0/1', 'prey', 'take', 'Earthworm')] }).map((m) => [m.name, m.picture])).toEqual([['Earthworm', 'prey']]);
  });

  it('remembers food and water she has found, while there is any left', () => {
    const offer = (name: string, food: Offer['food'], inside = false): Offer => ({ name, food, at: v3(1, 2, 3), out: v3(0, 1, 0), round: 0.2, flat: false, falls: 0, drop: true, inside }), finds = new Finds();
    const known = (): boolean => true;
    finds.look([offer('a', 'dew')], () => false);
    expect(finds.marks(() => true)).toEqual([]);
    finds.look([offer('a', 'dew'), offer('b', 'honeydew'), offer('c', 'seeds'), offer('d', 'store', true)], known);
    finds.look([], known);
    expect(finds.marks(() => true).map((m) => [m.id, m.picture])).toEqual([['a', 'water'], ['b', 'food']]);
    expect(finds.marks((name) => name !== 'a').map((m) => m.id)).toEqual(['b']);
    finds.look(Array.from({ length: 900 }, (_, i) => offer(`x${i}`, 'dew')), known);
    expect(finds.marks(() => true)).toHaveLength(300);
  });

  it('is the same for the same marks, and another when one has moved', () => {
    const [a] = ask({ neighbours: [ant('n', 'nest')] });
    expect(signature([a])).toBe(signature([{ ...a }]));
    expect(signature([a])).not.toBe(signature([{ ...a, at: world(HOME.wx + 1, HOME.wz) }]));
  });
});

describe('what she wants to see of it', () => {
  const mark = (kind: MapMark['kind'], picture: MapMark['picture'] = null, away = 0): MapMark => ({ id: `${kind} ${picture} ${away}`, kind, at: world(HOME.wx + away, HOME.wz), height: 0, name: '', tint: '', picture, within: null });
  const finds = [mark('resource', 'food', 50), mark('resource', 'water', 100), mark('resource', 'water', 900)], none = { food: false, water: false };

  it('is food and water by themselves when that bar is low, until it is well up again', () => {
    // Under 30 %, gone over 60 %, and in between as it was.
    let low = false;
    const said = [1, 0.31, 0.3, 0.299, 0.31, 0.45, 0.6, 0.61, 0.45, 0.31, 0.1, 0].map((share) => (low = runsLow(low, share)));
    expect(said).toEqual([false, false, false, true, true, true, true, false, false, false, true, true]);
    const smart = (short: typeof none) => foodShown(finds, 'smart', short, HOME, 180).map((m) => m.picture);
    expect([smart(none), smart({ food: true, water: false }), smart({ food: false, water: true }), smart({ food: true, water: true })]).toEqual([[], ['food'], ['water', 'water'], ['food', 'water', 'water']]);
  });
  it('is none, what is within the small map’s range, or all of it, however full she is', () => {
    expect((['off', 'nearby', 'all'] as const).map((how) => foodShown(finds, how, none, HOME, 180).length)).toEqual([0, 2, 3]);
  });
  it('is each other sort by its own switch, and what is on for everybody always', () => {
    const kinds = ['home', 'nest', 'beacon', 'quest', 'resource', 'colony', 'ally', 'waypoint', 'landmark', 'event'] as const, left = (more: object) => kinds.filter((k) => !isWanted(mark(k), { ...MY_DEFAULTS, ...more }));
    expect([left({}), left({ mapQuests: false }), left({ mapPins: false }), left({ mapFriends: false }), left({ mapShelters: false })]).toEqual([[], ['quest'], ['waypoint'], ['colony', 'ally'], ['home', 'nest']]);
  });
  it('is kept apart for the two maps, and rubbish is nothing', () => {
    expect(readMine({ foodSmall: 'off', foodBig: 'all', mapPins: false, mapFriends: 'no' })).toMatchObject({ foodSmall: 'off', foodBig: 'all', mapPins: false, mapFriends: true });
    expect(readMine({ foodSmall: 'known', foodBig: 3 })).toMatchObject({ foodSmall: 'smart', foodBig: 'smart', mapShape: 'square' });
  });
});

describe('what the small map costs', () => {
  it('is counted over two seconds in which it is seen', () => {
    const cost = new MapCost();
    const second = (from: number, seen: boolean): void => {
      for (let i = 0; i < 60; i += 1) {
        cost.pass(from + i * (1000 / 60), seen);
        if (!seen) continue;
        cost.allMs += 0.05;
        if (i % 6 === 0) {
          cost.draws += 1;
          cost.drawMs += 0.2;
          cost.allMs += 0.2;
        }
      }
    };
    [0, 1000, 2000].forEach((t) => second(t, true));
    expect(cost.words).toBe('0.20 ms a draw, 10 draws and 5.0 ms a second');
    // With the menu open it stands still, and that is no time in which it cost nothing.
    second(3000, false);
    second(60_000, true);
    expect(cost.words).toBe('0.20 ms a draw, 10 draws and 5.0 ms a second');
  });
});

describe('her waypoints', () => {
  it('are kept on her own shelf, the last one set being where she is going', () => {
    const shelf = looseShelf(), mine = new Waypoints(shelf);
    const a = mine.add(world(100, 200), 7)!, b = mine.add(HOME, 9, 'By the tree')!;
    expect([a.name, b.name, mine.active?.id]).toEqual(['Waypoint 1', 'By the tree', b.id]);
    mine.choose(a.id);
    const again = new Waypoints(shelf);
    expect(again.all).toEqual(mine.all);
    expect(again.active).toEqual(a);
    expect(new Waypoints(looseShelf()).all).toEqual([]);
  });
  it('can be taken away, and the number is free again', () => {
    const mine = new Waypoints(), a = mine.add(HOME, 0)!, b = mine.add(HOME, 0)!, { version } = mine;
    mine.remove(a.id);
    expect(mine.version).toBeGreaterThan(version);
    expect(mine.active).toEqual(b);
    expect(mine.add(HOME, 0)?.id).toBe(a.id);
    mine.reach(a.id);
    expect([mine.active, mine.all.length]).toEqual([null, 2]);
  });
  it('are only so many, and only places', () => {
    const mine = new Waypoints();
    expect(mine.add(world(NaN, 0), 0)).toBeNull();
    expect(mine.add(world(9e9, 0), 0)).toBeNull();
    for (let i = 0; i < MAPS.waypoints + 3; i += 1) mine.add(HOME, 0);
    expect([mine.all.length, mine.full]).toEqual([MAPS.waypoints, true]);
  });
  it('make sense of rubbish', () => {
    for (const raw of [null, 4, 'x', [], { all: 3 }, { all: [null, 1, {}, { id: 'w:1', wx: '1', wz: 2 }, { id: 'evil', wx: 1, wz: 2 }] }]) expect(readWaypoints(raw)).toEqual({ all: [], active: null });
    expect(readWaypoints({ active: 'w:9', all: [{ id: 'w:2', wx: 1, wz: 2 }, { id: 'w:2', wx: 3, wz: 4 }] })).toEqual({ active: null, all: [{ id: 'w:2', name: 'Waypoint', at: world(1, 2), height: 0, on: null, picture: null }] });
    expect(readWaypoints({ all: [{ id: 'w:1', wx: 1, wz: 2, on: 7, picture: 'constructor' }] }).all[0]).toMatchObject({ on: null, picture: null });
  });
  it('know what they were set on, and are the same pin on the map and on the compass', () => {
    const shelf = looseShelf(), mine = new Waypoints(shelf), nest: MapMark = { id: 'n:0', kind: 'home', at: HOME, height: 3, name: 'Home', tint: '', picture: 'mouth', within: null }, made = mine.add(HOME, 3, 'Home', nest)!;
    expect(new Waypoints(shelf).all).toEqual([made]);
    expect(mine.marks[0]).toMatchObject({ kind: 'waypoint', name: 'Home', picture: 'mouth', on: 'n:0' });
    expect(aimOf(made)).toMatchObject({ quest: made.id, what: 'Home', at: HOME, pin: { picture: 'mouth' } });
    expect(mine.add(HOME, 3, 'Keālia', { ...nest, id: 'b:kealia.0', kind: 'beacon', picture: null })?.picture).toBe('beacon');
    expect(mine.add(world(5, 5), 3)).toMatchObject({ on: null, picture: null });
  });
  it('that are older than that find out what they stand on', () => {
    const shelf = looseShelf(), nest: MapMark = { id: 'n:0', kind: 'home', at: HOME, height: 3, name: 'Home', tint: '', picture: 'mouth', within: null };
    shelf.write('waypoints', { active: 'w:1', all: [{ id: 'w:1', name: 'Home', wx: HOME.wx, wz: HOME.wz, height: 3 }, { id: 'w:2', name: 'Waypoint 2', wx: HOME.wx + 40, wz: HOME.wz, height: 3 }] });
    const mine = new Waypoints(shelf);
    mine.recall([nest]);
    expect(mine.all.map((w) => [w.on, w.picture])).toEqual([['n:0', 'mouth'], [null, null]]);
    expect(mine.active?.id).toBe('w:1');
    const { version } = mine;
    mine.recall([nest]);
    expect(mine.version).toBe(version);
  });
});

describe('a waypoint on somebody who goes about', () => {
  const mark = (id: string, kind: MapMark['kind'] = 'colony'): MapMark => ({ id, kind, at: HOME, height: 3, name: 'Nestmate', tint: '', picture: null, within: null });
  const setUp = () => {
    const shelf = looseShelf(), all = new Waypoints(shelf), where: Record<string, Whereabouts> = {}, asked: string[] = [];
    return { shelf, all, where, asked, goes: (dt = 0.1) => all.follow((on, one) => { asked.push(`${on} ${one ?? ''}`.trim()); return where[on] ?? 'still'; }, dt) };
  };

  it('goes along in all three directions, on the compass and the maps alike, and is no change of what she has marked', () => {
    const { all, where, goes } = setUp(), made = all.add(HOME, 3, 'Nestmate', mark('c:n:0:7'))!, { version } = all;
    for (const [dx, height] of [[4, 3], [4, 9], [40, -12]]) {
      where['c:n:0:7'] = { at: world(HOME.wx + dx, HOME.wz - 1), height };
      expect(goes()).toEqual([]);
      const spot = { at: { wx: HOME.wx + dx, wz: HOME.wz - 1 }, height };
      expect([all.active, all.marks[0], aimOf(all.active!)]).toMatchObject([{ id: made.id, ...spot }, { on: 'c:n:0:7', ...spot }, { what: 'Nestmate', ...spot }]);
    }
    expect([all.version, all.moves]).toEqual([version, 3]);
    // Standing still she is no news.
    goes();
    expect(all.moves).toBe(3);
  });

  it('stays where she was seen last and says so, and takes hold again when she comes back', () => {
    const { all, where, goes } = setUp();
    all.add(HOME, 3, 'Anna', mark('a3'));
    where.a3 = { at: world(HOME.wx + 9, HOME.wz), height: 4 };
    goes();
    where.a3 = 'unseen';
    expect(goes()).toEqual([]);
    expect(all.active).toMatchObject({ at: { wx: HOME.wx + 9 }, height: 4, lost: true });
    expect([aimOf(all.active!).what, all.marks[0].lost, signature(all.marks).includes('?')]).toEqual(['Anna, last seen here', true, true]);
    where.a3 = { at: world(HOME.wx + 9, HOME.wz), height: 4 };
    goes();
    expect([all.active!.lost, aimOf(all.active!).what]).toEqual([undefined, 'Anna']);
  });

  it('goes with whoever is dead or gone for good, and is about one animal and not about the next in its place', () => {
    const { all, where, asked, goes } = setUp();
    all.add(HOME, 0, 'Earthworm', mark('i:earthworm:1.2.3'), 4);
    all.add(HOME, 0, 'Amber', mark('g:a1:2'));
    all.add(HOME, 0, 'Home', mark('n:0', 'home'));
    where['i:earthworm:1.2.3'] = 'dead';
    where['g:a1:2'] = 'gone';
    expect(goes()).toEqual([{ name: 'Earthworm', how: 'dead' }, { name: 'Amber', how: 'gone' }]);
    expect(all.all.map((w) => w.name)).toEqual(['Home']);
    expect(all.active?.name).toBe('Home');
    // What stands still nobody is asked about.
    expect(asked).toEqual(['i:earthworm:1.2.3 4', 'g:a1:2']);
  });

  it('is kept with whom it is on, and where that one was, not oftener than every few seconds; and one from before is as it was', () => {
    const { shelf, all, where, goes } = setUp();
    all.add(HOME, 0, 'Earthworm', mark('i:earthworm:1.2.3'), 4);
    where['i:earthworm:1.2.3'] = { at: world(HOME.wx + 9, HOME.wz), height: 4 };
    goes();
    expect(new Waypoints(shelf).active).toMatchObject({ at: { wx: HOME.wx }, one: 4 });
    for (let i = 0; i < 60; i += 1) goes();
    expect(new Waypoints(shelf).active).toMatchObject({ at: { wx: HOME.wx + 9 }, height: 4, on: 'i:earthworm:1.2.3', one: 4 });
    const old = readWaypoints({ all: [{ id: 'w:1', name: 'Nestmate', wx: 5, wz: 6, height: 7, on: null, picture: null }], active: 'w:1' }).all[0];
    expect(old).toEqual({ id: 'w:1', name: 'Nestmate', at: world(5, 6), height: 7, on: null, picture: null });
  });
});

describe('the ground from above', () => {
  const { habitatAt, baseHeight } = testIsland(), painter = new GroundPainter({ heightAt: baseHeight, habitatAt, moundAt });
  const middle = ({ wx, wz }: WorldPoint, dot: number): number[] => {
    const side = 16, out = new Uint8ClampedArray(side * side * 4), sum = [0, 0, 0];
    for (const _ of painter.paint({ wx: wx - (side / 2) * dot, wz: wz - (side / 2) * dot, side, dot }, out)) { /* A row at a time. */ }
    for (let i = 0; i < out.length; i += 1) if (i % 4 < 3) sum[i % 4] += out[i] / (side * side);
    expect(out[3]).toBe(255);
    return sum;
  };
  it('is blue at sea, green in a forest and pale on a beach, near and far', () => {
    for (const dot of [2.5, 40, 640]) {
      const [r, , b] = middle(world(2_700_000, 2_400_000), dot);
      expect(b).toBeGreaterThan(r * 1.5);
    }
    const [r, g, b] = middle(PLACES.forest, 160), sand = middle(PLACES.beach, 2.5);
    expect(g).toBeGreaterThan(Math.max(r, b));
    expect(Math.min(...sand)).toBeGreaterThan(100);
  });
  it('is the same every time, wherever else it was asked for meanwhile', () => {
    const first = middle(PLACES.start, 2.5);
    middle(PLACES.rocky, 2.5);
    expect(middle(PLACES.start, 2.5)).toEqual(first);
  });
  it('gives a place in the sea the colour of its shore', () => {
    expect(landColour(habitatAt(world(2_790_000, 2_700_000)), []).every((v) => v > 100)).toBe(true);
  });
});
