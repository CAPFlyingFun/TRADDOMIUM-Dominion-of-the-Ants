// @vitest-environment jsdom
/** The page where she sees her numbers and spends her points, the mark on the menu that says there are some, and what each species is said to be good at where an ant is made. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newBody } from '../../src/game/ants/body';
import { SPECIES_IDS } from '../../src/game/ants/species';
import { strengthsOf, stingWords } from '../../src/game/ants/strengths';
import { Roster } from '../../src/game/app/roster';
import { mostFor } from '../../src/game/carry/weight';
import { Hud, type HudFrame } from '../../src/game/controls/Hud';
import { amountOf, numberWords, StatsPage } from '../../src/game/controls/StatsPage';
import { biteOf } from '../../src/game/fight/prey';
import { grownLife, pointsLeft, type Life } from '../../src/game/life/life';
import { STAT_IDS, type Points, type StatId } from '../../src/game/life/points';
import { spendPoints, takeBack } from '../../src/game/life/spending';
import { mostOf } from '../../src/game/life/stats';
import { DEFAULT_SETTINGS, SettingsBox } from '../../src/game/settings';
import { Menu } from '../../src/game/ui/Menu';

const open: { dispose(): void }[] = [];
beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '<div id="ui"></div><div id="app"></div>';
});
afterEach(() => {
  for (const o of open.splice(0)) o.dispose();
  vi.restoreAllMocks();
});

/** A Southern Worker of level 6, who has put one of her five points into her bite, and a host that does what it is asked as soon as the test lets it. */
function start(more: Partial<Life> = {}): { page: StatsPage; now: { life: Life; learning: boolean }; asked: (Points | 'back')[]; answer: () => void; find: (what: string) => HTMLElement; tap: (...what: string[]) => void; row: (id: StatId) => string } {
  const now = { life: { ...grownLife('a1', 'worker', 'p-anna', 'n:0', 'solenopsis-xyloni'), level: 6, xp: 60, points: { bite: 1 }, ...more }, learning: false }, asked: (Points | 'back')[] = [];
  const page = new StatsPage({ life: () => now.life, world: () => DEFAULT_SETTINGS, learning: () => now.learning, onSpend: (on) => asked.push(on), onReset: () => asked.push('back'), onBack: () => {}, onResume: () => {} });
  open.push(page);
  document.body.append(page.element);
  page.show(true);
  const find = (what: string): HTMLElement => page.element.querySelector(what) as HTMLElement;
  return {
    page, now, asked, find,
    tap: (...what) => { for (const w of what) find(w).click(); },
    row: (id) => find(`[data-stat="${id}"] output`).textContent as string,
    answer: () => {
      const ask = asked.at(-1), life: Life = { ...now.life, points: { ...now.life.points } };
      if (ask === 'back') takeBack(life);
      else if (ask !== undefined) spendPoints(life, ask);
      now.life = life;
      page.pass();
    },
  };
}
const plus = (id: StatId): string => `[data-stat="${id}"] .stat-more`, minus = (id: StatId): string => `[data-stat="${id}"] .stat-less`;
const dim = (e: HTMLElement): boolean => e.getAttribute('aria-disabled') === 'true';

describe('her stats', () => {
  it('say who she is, what her species is good at, how far she has come, and all seven numbers as the game has them', () => {
    const { find, now: { life }, row } = start(), her = { kind: 'worker', growth: 1, speciesId: life.speciesId, points: life.points } as const;
    expect(['h3', '.stats-is', '.stats-nature', '.stats-her small', '.stats-left'].map((what) => find(what).textContent)).toEqual(['Southern Fire Ant', 'Worker · Adult · Level 6', 'Speed +10%Bite +2.5%Health −5%Venom Sting · Fatigue Sting', expect.stringMatching(/^60 of [\d,]+ XP to level 7$/), '4 points to spend']);
    expect(STAT_IDS.map(row)).toEqual(['523', '100', '500', '500', '40 mg', '12.7', '80 mg']);
    expect([amountOf(life, 'health', DEFAULT_SETTINGS), amountOf(life, 'bite', DEFAULT_SETTINGS), amountOf(life, 'carry', DEFAULT_SETTINGS)]).toEqual([mostOf(life, 'health'), biteOf(her), mostFor(her, DEFAULT_SETTINGS)]);
    expect([find('[data-stat="bite"] i').textContent, find('[data-stat="health"] i').textContent]).toEqual(['1 point', '']);
    expect(find('.stats-all p').textContent).toMatch(/a little less/);
    // Nobody is promised what isn’t in the game. Her venom is in it since v3.0.113, and her two stings stand there by name.
    expect(find('.stats-body').textContent).not.toMatch(/armou?r/i);
    expect(find('.stats-nature').textContent).toContain(stingWords('solenopsis-xyloni'));
  });

  it('show with + what a point would make of it, take it up again with −, and spend nothing until she says so', () => {
    const { find, tap, row, asked, page } = start();
    tap(plus('health'), plus('health'), plus('bite'));
    expect([row('health'), row('bite'), find('.stats-left').textContent, find('.stats-spend').textContent]).toEqual(['523→ 563', '12.7→ 13', '1 point left', 'Spend 3 points']);
    tap(minus('health'), minus('bite'), minus('bite'));
    expect([row('bite'), find('.stats-spend').textContent, asked]).toEqual(['12.7', 'Spend 1 point', []]);
    tap('.stats-undo');
    expect([row('health'), find('.stats-left').textContent, find('.stats-spend').textContent, asked]).toEqual(['523', '4 points to spend', 'Spend', []]);
    // Whoever leaves without spending them has them still.
    tap(plus('carry'));
    page.show(false);
    page.show(true);
    expect([row('carry'), asked]).toEqual(['40 mg', []]);
  });

  it('ask the host once for all of them, wait for its word, and then say what is so', () => {
    const { find, tap, row, asked, answer } = start();
    tap(plus('carry'), plus('carry'), plus('water'), '.stats-spend', '.stats-spend', plus('food'));
    expect(asked).toEqual([{ water: 1, carry: 2 }]);
    expect([dim(find(plus('food'))), dim(find('.stats-spend'))]).toEqual([true, true]);
    answer();
    expect([row('carry'), find('[data-stat="carry"] i').textContent, find('.stats-left').textContent, find('.stats-spend').textContent, dim(find(plus('food')))]).toEqual([expect.stringMatching(/^4\d(\.\d)? mg$/), '2 points', '1 point to spend', 'Spend', false]);
  });

  it('let her try again when no answer comes', () => {
    let t = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => t);
    const { tap, asked, page } = start();
    tap(plus('food'), '.stats-spend');
    t += 2000;
    page.pass();
    tap('.stats-spend');
    expect(asked).toHaveLength(1);
    t += 2000;
    page.pass();
    tap('.stats-spend');
    expect(asked).toEqual([{ food: 1 }, { food: 1 }]);
  });

  it('dim what can’t be done, and say why when it is tapped all the same', () => {
    const { find, tap, now, page, asked } = start(), why = (what: string): string => {
      tap(what);
      return find('.stats-why').textContent as string;
    };
    expect([dim(find('.stats-spend')), why('.stats-spend'), dim(find('.stats-undo')), why('.stats-undo')]).toEqual([true, 'Choose a stat first', true, 'There’s nothing to undo']);
    tap(plus('food'), plus('food'), plus('food'), plus('food'));
    expect([dim(find(plus('health'))), why(plus('health')), find('.stats-left').textContent]).toEqual([true, 'You have only 4 points to spend', '0 points left']);
    // What she can do again after all is said of nothing any more.
    expect(why(minus('food'))).toBe('');
    now.life = { ...now.life, points: { bite: 5 } };
    page.show(true);
    expect([find('.stats-left').textContent, ...STAT_IDS.map((id) => dim(find(plus(id))))]).toEqual(['No points to spend', ...STAT_IDS.map(() => true)]);
    expect(why(plus('food'))).toMatch(/^No points left/);
    now.learning = true;
    page.pass();
    expect([dim(find('.stats-reset')), why('.stats-reset'), why('.stats-spend')]).toEqual([true, ...Array<string>(2).fill('The Queen will tell you about your points a little later')]);
    expect(asked).toEqual([]);
  });

  it('ask before all of them are taken back, once, and then the button is gone', () => {
    const { find, tap, asked, answer } = start(), ask = find('.hud-ask');
    expect([ask.hidden, find('.stats-reset').hidden]).toEqual([true, false]);
    tap('.stats-reset');
    expect([ask.hidden, ask.querySelector('h2')?.textContent, ask.querySelector('p')?.textContent]).toEqual([false, 'Take all points back?', 'You get 1 point to spend again. You can do this once.']);
    tap('.ask-stay');
    expect([ask.hidden, asked]).toEqual([true, []]);
    tap('.stats-reset', '.ask-go');
    expect([ask.hidden, asked]).toEqual([true, ['back']]);
    answer();
    expect([find('.stats-left').textContent, find('.stats-reset').hidden, find('[data-stat="bite"] i').textContent]).toEqual(['5 points to spend', true, '']);
  });

  it('write to the page only when something has changed', async () => {
    const { page, now } = start(), wrote: MutationRecord[] = [], eyes = new MutationObserver((all) => wrote.push(...all));
    eyes.observe(page.element, { subtree: true, childList: true, characterData: true, attributes: true });
    for (let i = 0; i < 5; i += 1) page.pass();
    now.life = { ...now.life, food: 0.4, xp: 60.4 };
    page.pass();
    await Promise.resolve();
    expect(wrote).toEqual([]);
    now.life = { ...now.life, xp: 90 };
    page.pass();
    await Promise.resolve();
    expect(wrote.length).toBeGreaterThan(0);
    eyes.disconnect();
  });

  it('have as many digits as it takes to see that something changes', () => {
    expect([numberWords(522.5), numberWords(522.5, 543.2), numberWords(40, 41.1), numberWords(100, 100.2), numberWords(12.31, 12.34), numberWords(5, 5)]).toEqual([['523', '523'], ['523', '543'], ['40', '41.1'], ['100', '100.2'], ['12.31', '12.34'], ['5', '5']]);
  });
});

describe('that there are points to spend', () => {
  it('stands small on the menu’s button and beside Stats in it, and not while she can’t', () => {
    const life = { ...grownLife('a1', 'worker'), level: 4 }, hud = new Hud({ settings: new SettingsBox(), changeSetting: () => {}, onLeave: () => {}, version: 'v', stats: { life: () => life, world: () => DEFAULT_SETTINGS, learning: () => false, onSpend: () => {}, onReset: () => {} } });
    open.push(hud);
    document.getElementById('ui')?.append(hud.element);
    const find = (what: string): HTMLElement => document.querySelector(what) as HTMLElement, mark = find('.hud-menu b');
    const pass = (more: Partial<HudFrame> = {}): [string | null, string | null, string | null] => {
      const frame = { body: newBody('worker', world(0, 0), 0), life, end: null, topSpeed: 1, place: '', clock: '', link: { state: 'solo', players: 1, roundTripMs: null, refused: 0 }, fps: 60, slowest: 60, sharpness: '', triangles: { seen: 0, shade: 0 }, loadingSquares: 0, arrived: 1, ...more } as unknown as HudFrame;
      for (let i = 0; i < 40; i += 1) hud.update(frame);
      return [mark.hidden ? null : mark.textContent, find('.hud-menu').getAttribute('aria-label'), find('.panel-stats').textContent];
    };
    expect(pass()).toEqual(['3', 'Menu, 3 points to spend', 'Stats · 3 points']);
    expect(pass({ life: { ...life, points: { food: 2 } } })).toEqual(['1', 'Menu, 1 point to spend', 'Stats · 1 point']);
    const none = [null, 'Menu', 'Stats'];
    expect([pass({ life: { ...life, points: { food: 3 } } }), pass({ life: { ...life, health: 0 } })]).toEqual([none, none]);
    expect(pass()[0]).toBe('3');
    // And there she finds it.
    find('.hud-menu').click();
    find('.panel-stats').click();
    expect([find('.stats').hidden, find('.stats h3').textContent, pointsLeft(life)]).toEqual([false, 'Red Imported Fire Ant', 3]);
    find('.stats .set-back').click();
    expect([find('.stats').hidden, find('.panel-home').hidden]).toEqual([true, false]);
  });

  it('is nothing where there is no page for it', () => {
    const hud = new Hud({ settings: new SettingsBox(), changeSetting: () => {}, onLeave: () => {}, version: 'v' });
    open.push(hud);
    expect((hud.element.querySelector('.panel-stats') as HTMLElement).hidden).toBe(true);
  });
});

describe('where an ant is made', () => {
  it('each species says what it is better and worse at, out of its own numbers', () => {
    const menu = new Menu({ roster: new Roster(), version: 'v', players: null, onChoose: () => {} } as unknown as ConstructorParameters<typeof Menu>[0]);
    open.push(menu);
    document.body.append(menu.element);
    for (const to of ['[data-go="map"]', '[data-go="type"]', '[data-go="worlds"]', '[data-world]']) (menu.element.querySelector(to) as HTMLElement).click();
    const said = SPECIES_IDS.map((id) => {
      (menu.element.querySelector(`[data-species="${id}"]`) as HTMLElement).click();
      return [...menu.element.querySelectorAll('.m-nature span')].map((e) => [e.textContent, e.className]);
    });
    expect(said).toEqual(SPECIES_IDS.map((id) => [...strengthsOf(id).map(({ name, by, better }) => [`${name} ${by}`, better ? 'is-better' : 'is-worse']), [stingWords(id), 'is-sting']]));
    expect(menu.element.textContent).not.toMatch(/armou?r/i);
  });
});
