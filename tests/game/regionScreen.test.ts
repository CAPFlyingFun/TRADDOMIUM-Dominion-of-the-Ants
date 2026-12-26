// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newBody } from '../../src/game/ants/body';
import { Hud } from '../../src/game/controls/Hud';
import { grownLife } from '../../src/game/life/life';
import type { NestSite } from '../../src/game/nest/catalog';
import { SettingsBox } from '../../src/game/settings';
import { HatchPage, type HatchOptions } from '../../src/game/ui/HatchPage';
import { Menu, rememberRoom, type Choice, type MenuOptions } from '../../src/game/ui/Menu';
import { homeWords, nestLabel } from '../../src/game/ui/placeNames';
import { REGIONS } from '../../src/game/world/regions';

beforeEach(() => {
  localStorage.clear();
  document.body.replaceChildren();
});
afterEach(() => vi.useRealTimers());

/** Five nests in every region but one, and the first home. */
const EMPTY = 'alakai';
const nestsIn = (region: string): readonly NestSite[] => {
  const n = REGIONS.findIndex((r) => r.id === region) + 1;
  if (region === EMPTY) return [];
  return [...(region === 'kealia' ? ['n:0'] : []), ...[1, 2, 3, 4, 5].map((i) => `n:${n * 10 + i}`)].map((name) => ({ name, region, at: world(0, 0), seed: 1, faces: 0, design: 0, landmark: null }));
};
const q = <E extends HTMLElement>(what: string): E => document.querySelector(what) as E;
const words = (what: string): string[] => [...document.querySelectorAll(what)].map((e) => e.textContent ?? '');
const chosen = (what: string): string[] => [...document.querySelectorAll(`${what} [aria-checked="true"]`)].map((e) => e.textContent ?? '');
const pick = (region: string): void => {
  q<HTMLSelectElement>('.hatch-list').value = region;
  q('.hatch-list').dispatchEvent(new Event('change'));
};

describe('where will you hatch?', () => {
  const open = (more: Partial<HatchOptions> = {}): { onChoose: ReturnType<typeof vi.fn>; onBack: ReturnType<typeof vi.fn> } => {
    const onChoose = vi.fn(), onBack = vi.fn();
    document.body.append(new HatchPage({ last: 'n:0', nestsIn, onChoose, onBack, ...more }).element);
    return { onChoose, onBack };
  };

  it('has a place chosen already, and says what it is like there', () => {
    const { onChoose } = open();
    expect([chosen('.hatch-first'), chosen('.hatch-nests')]).toEqual([['Keālia Strand'], ['First nest']]);
    expect(q('.hatch-about').textContent).toBe('Keālia StrandCoast · Easy · 6 nestsA long eastern beach with the trade wind at your back all day.');
    q('.hatch-go').click();
    expect(onChoose).toHaveBeenCalledWith('n:0');
  });

  it('lets her pick any region from the list and one of its nests', () => {
    const { onChoose } = open();
    expect(document.querySelectorAll('.hatch-list optgroup option')).toHaveLength(30);
    pick('kawaikini');
    expect(q('.hatch-facts').textContent).toBe('Mountains · Hard · 5 nests');
    expect([chosen('.hatch-first'), words('.hatch-nests button'), chosen('.hatch-nests')]).toEqual([[], ['1', '2', '3', '4', '5'], ['1']]);
    document.querySelectorAll<HTMLElement>('.hatch-nests button')[3].click();
    expect([chosen('.hatch-nests'), document.querySelector('.hatch-nests [aria-checked="true"]')?.getAttribute('aria-label')]).toEqual([['4'], 'Nest 4']);
    q('.hatch-go').click();
    expect(onChoose).toHaveBeenCalledWith('n:294');
  });

  it('takes a tap on the map for the nearest dot, and none for one far out at sea', () => {
    open();
    const svg = q('.map svg');
    // 440 m to a point, with the middle of the picture at 200, 150.
    svg.getBoundingClientRect = () => new DOMRect(0, 0, 400, 300);
    const [left, top, wide, high] = (svg.getAttribute('viewBox') ?? '').split(' ').map(Number), scale = Math.min(400 / wide, 300 / high);
    const tap = (id: string, dx = 0): void => {
      const { at } = REGIONS.find((r) => r.id === id)!;
      q('.map').dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 200 + (at.wx / 100 - left - wide / 2) * scale + dx, clientY: 150 + (at.wz / 100 - top - high / 2) * scale }));
    };
    tap('polihale', -20);
    expect(q('h3').textContent).toBe('Polihale Sands');
    tap('waialeale');
    expect(q('h3').textContent).toBe('Waiʻaleʻale Slopes');
    tap('polihale', -45);
    expect(q('h3').textContent).toBe('Waiʻaleʻale Slopes');
  });

  it('says so where there is no nest, and doesn’t let her begin there', () => {
    const { onChoose } = open();
    pick(EMPTY);
    expect([q('h3').textContent, q('.hatch-friends').textContent, q<HTMLButtonElement>('.hatch-go').disabled]).toEqual(['Alakaʻi Edge', 'There are no nests here yet. Pick another region.', true]);
    q('.hatch-go').click();
    expect(onChoose).not.toHaveBeenCalled();
    pick('koloa');
    expect([q<HTMLButtonElement>('.hatch-go').disabled, chosen('.hatch-first')]).toEqual([false, ['Kōloa Fields']]);
  });

  it('counts players only where it knows', () => {
    open({ players: { kealia: 1, koloa: 0 } });
    expect(q('.hatch-facts').textContent).toBe('Coast · Easy · 6 nests · 1 player here');
    pick('koloa');
    expect(q('.hatch-facts').textContent).toMatch(/0 players here$/);
    pick('omao');
    expect(q('.hatch-facts').textContent).toBe('Grassland · Medium · 5 nests');
  });

  it('begins with the nest from last time', () => {
    open({ last: 'n:293' });
    expect([q('h3').textContent, q<HTMLSelectElement>('.hatch-list').value, chosen('.hatch-nests')]).toEqual(['Kawaikini Approach', 'kawaikini', ['3']]);
  });
});

describe('the menu asks for it', () => {
  const start = (more: Partial<MenuOptions> = {}): Choice[] => {
    const choices: Choice[] = [];
    document.body.replaceChildren(new Menu({ version: 'v0', online: true, onChoose: (c) => choices.push(c), ...more }).element);
    return choices;
  };
  const join = (code: string): void => {
    q<HTMLInputElement>('.menu-code').value = code;
    q('.menu-join').click();
  };

  it('of somebody who begins alone, and hands on what she chose', () => {
    const choices = start();
    q('.menu-solo').click();
    expect([choices.length, document.querySelectorAll('.hatch').length]).toEqual([0, 1]);
    q('.hatch-back').click();
    expect([choices.length, document.querySelector('.hatch')]).toEqual([0, null]);
    q('.menu-solo').click();
    q('.hatch-go').click();
    expect(choices).toEqual([{ mode: 'solo', room: '', name: 'Ant', kind: 'worker', nest: 'n:0' }]);
  });

  it('never of somebody who goes on with her world, but again once she has let go of it', () => {
    let choices = start({ begun: true });
    q('.menu-solo').click();
    expect([choices.length, document.querySelector('.hatch')]).toEqual([1, null]);
    choices = start({ begun: true });
    q('.menu-anew').click();
    q('.menu-anew').click();
    q('.menu-solo').click();
    expect([choices.length, document.querySelectorAll('.hatch').length]).toEqual([0, 1]);
  });

  it('for a room she has never been let into, and not for one where she lives', () => {
    let choices = start();
    join('red-ant-7');
    expect([choices.length, document.querySelectorAll('.hatch').length]).toEqual([0, 1]);
    q('.hatch-go').click();
    expect(choices[0]).toMatchObject({ mode: 'room', room: 'red-ant-7', nest: 'n:0' });
    // It was full: nobody let her in, so she is asked again.
    choices = start();
    join('red-ant-7');
    expect(choices).toHaveLength(0);
    rememberRoom('red-ant-7');
    choices = start();
    join('red-ant-7');
    expect([choices.length, document.querySelector('.hatch')]).toEqual([1, null]);
    join('blue-ant');
    expect(document.querySelectorAll('.hatch')).toHaveLength(1);
  });

  it('doesn’t ask who was in a room before there was a choice', () => {
    localStorage.setItem('dominion.menu', '{"name":"Ant","kind":"flyer","room":"old-room"}');
    const choices = start();
    join('old-room');
    expect(choices).toEqual([{ mode: 'room', room: 'old-room', name: 'Ant', kind: 'flyer', nest: 'n:0' }]);
  });

  it('leaves nothing behind when it is opened and closed again and again', () => {
    start();
    const before = document.querySelectorAll('*').length;
    for (let i = 0; i < 50; i++) {
      q('.menu-solo').click();
      pick('koloa');
      q('.hatch-back').click();
    }
    expect(document.querySelectorAll('*').length).toBe(before);
  });
});

describe('what a nest is called', () => {
  it('is never its number in a save', () => {
    expect(['n:0', 'n:41', 'n:305'].map(nestLabel)).toEqual(['First nest', 'Nest 1', 'Nest 5']);
    expect([homeWords('n:0'), homeWords('n:9999'), homeWords(null)]).toEqual(['Keālia Strand · First nest', '', '']);
  });

  it('stands in the menu of the game', () => {
    const hud = new Hud({ settings: new SettingsBox(), changeSetting: () => {}, onLeave: () => {}, version: 'v' });
    document.body.append(hud.element);
    const frame = { body: newBody('worker', world(0, 0), 0), end: null, topSpeed: 18, place: 'BJ22-b5', clock: '', link: { state: 'solo', players: 1, roundTripMs: null, refused: 0 }, fps: 60, slowest: 41, sharpness: '', triangles: { seen: 0, shade: 0 }, loadingSquares: 0, arrived: 1 } as const;
    hud.update({ ...frame, life: grownLife('a1', 'worker') });
    expect(q('.panel-where').hidden).toBe(true);
    hud.update({ ...frame, life: grownLife('a1', 'worker', null, 'n:0') });
    expect([q('.panel-where').hidden, q('.panel-where').textContent]).toEqual([false, 'Your home: Keālia Strand · First nest']);
    hud.dispose();
  });
});
