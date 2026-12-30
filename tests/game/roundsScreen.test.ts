// @vitest-environment jsdom
/** The quests that come again and the achievements, on the screen: the journal's pages for them, the clock on it, the quiet card, and what the Queen has to say about it. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newBody } from '../../src/game/ants/body';
import { cockpit } from '../../src/game/controls/cockpit';
import { Hud, type HudFrame } from '../../src/game/controls/Hud';
import { Pins } from '../../src/game/controls/pins';
import { DoneCard } from '../../src/game/controls/QuestCards';
import type { Aim } from '../../src/game/guide/aims';
import { grownLife, newLife } from '../../src/game/life/life';
import { HOME } from '../../src/game/nest/site';
import { hereNow, journalOf, type Here } from '../../src/game/quest/journal';
import { newProfile, type Profile, type RoundState } from '../../src/game/quest/profile';
import { WORLD_QUESTS } from '../../src/game/quest/quests';
import { BOARDS, boardOf, turnsAt } from '../../src/game/quest/rounds';
import type { Journal } from '../../src/game/quest/view';
import { BEFORE } from '../../src/game/school/contract';
import { SettingsBox } from '../../src/game/settings';
import { REGIONS } from '../../src/game/world/regions';

/** The world's quests with the first ones first: the lessons that wait until she meets something are no part of the introduction (`firsts.test.ts`). */
const INTRO = [...WORLD_QUESTS].sort((a, b) => Number(a.meets !== undefined) - Number(b.meets !== undefined));

let ui: HTMLElement;
let hud: Hud;
const ROUND = 3, here: Here = { round: ROUND, region: 'kealia', wild: true, level: 10 };
const LOCAL = boardOf('local', 'n:0', ROUND, true), REGIONAL = boardOf('regional', 'kealia', ROUND, true);
const known = (more: Partial<Profile> = {}, open = 0): Profile => ({
  ...newProfile(), school: BEFORE, ...more,
  quests: INTRO.map(({ id }, i) => ({ id, revision: 1, nest: 'n:0', done: i < open ? 0 : 9, status: i < open ? 'open' as const : 'done' as const, counted: [] })),
});
const state = (id: string, place: string, round: number, more: Partial<RoundState> = {}): RoundState => ({ id, revision: 1, place, round, done: 0, status: 'open', counted: [], ...more });
const journal = (p: Profile = known(), at: Here = here): Journal => journalOf(p, 'n:0', at);

function open(): void {
  hud = new Hud({ settings: new SettingsBox(), changeSetting: () => {}, onLeave: () => {}, version: 'v' });
  ui.replaceChildren(hud.element);
}
const frame = (j: Journal | null, more: Partial<HudFrame> = {}): HudFrame => ({
  body: newBody('worker', world(HOME.wx, HOME.wz), 0), life: { ...grownLife('a1', 'worker'), lived: 5000, firsts: ['drink:dew'] }, end: null, topSpeed: 18, place: 'BJ22-b5', clock: '9:00 AM', link: { state: 'solo', players: 1, roundTripMs: null, refused: 0 }, fps: 60, slowest: 41, sharpness: '2x',
  triangles: { seen: 0, shade: 0 }, loadingSquares: 0, arrived: 1, journal: j, worldMs: turnsAt(ROUND) - 12 * 60_000, ...more,
});
const play = (seconds: number, j: Journal | null, more: Partial<HudFrame> = {}): void => {
  const f = frame(j, more);
  for (let i = 0; i < Math.round(seconds * 10); i++) {
    vi.advanceTimersByTime(100);
    hud.update(f);
  }
};
const part = (name: string): HTMLElement => ui.querySelector(`.${name}`) as HTMLElement;
const all = (what: string): string[] => [...ui.querySelectorAll(what)].map((e) => e.textContent ?? '');
const lines = (): string[] => all('.quests-plate li');
const tabs = (): string[] => all('.journal [role="tab"]');
const turnTo = (label: string): void => [...ui.querySelectorAll<HTMLElement>('.journal [role="tab"]')].find((t) => t.textContent === label)?.click();
const chosen = (): string | null | undefined => ui.querySelector('.journal [role="tab"][aria-selected="true"]')?.textContent;
const read = (): void => part('quests-head').click();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance'] });
  localStorage.clear();
  document.body.innerHTML = '<div id="ui"></div>';
  ui = document.getElementById('ui') as HTMLElement;
  Object.assign(cockpit, { panelOpen: false, editing: false, testing: false, bearing: 0 });
});
afterEach(() => {
  hud?.dispose();
  vi.useRealTimers();
});

describe('the page for what comes again', () => {
  it('is where the journal opens once the first quests are behind her, with a board for her nest and one for the region', () => {
    open();
    play(0.5, journal());
    read();
    play(1.2, journal());
    expect(tabs()).toEqual(['Story', 'Local', 'Repeatable', 'Achievements']);
    expect(chosen()).toBe('Repeatable');
    expect(all('.journal-board')).toEqual(['LocalKeālia Strand · First nestNew ones in 12 min', 'RegionalKeālia StrandNew ones in 12 min']);
    expect(all('.journal-quest strong').map((t) => t.replace(/(Small|Standard|Exploring|Group hunt)$/, ''))).toEqual([...LOCAL, ...REGIONAL].map((q) => q.is.title));
    const [first] = journal().quests, row = part('journal-quest').textContent;
    expect(row).toContain(`+${first.xp} XP${first.again!.share}% of a level`);
    expect(row).toContain(first.why);
    // Those that are asked once have nothing of all that.
    turnTo('Local');
    expect(all('.journal-quest')).toHaveLength(2);
    expect(ui.querySelector('.journal-quest.is-again')).toBeNull();
    // What she has turned to is where it opens the next time.
    (part('journal').querySelector('.set-resume') as HTMLElement).click();
    read();
    expect(chosen()).toBe('Local');
  });

  it('says how to come by them as long as there are none for her, and is no page of its own where nobody knows of any', () => {
    open();
    play(0.5, journal(known({}, 3)));
    read();
    expect(chosen()).toBe('Story');
    turnTo('Repeatable');
    expect(all('.journal-page')).toEqual(['Finish your first quests, and there will be new work for you here every half hour.']);
    play(0.2, journalOf(known(), 'n:0'));
    expect(tabs()).not.toContain('Repeatable');
  });

  it('counts down to the next ones while it is read, and writes no more than it has to', async () => {
    open();
    const j = journal(), clock = (): string | undefined => ui.querySelector('.journal-board b')?.textContent ?? undefined, to = (ms: number): string | undefined => {
      play(1.2, j, { worldMs: turnsAt(ROUND) - ms });
      return clock();
    };
    play(0.5, j);
    read();
    expect([to(29 * 60_000 + 30_000), to(60_000), to(59_000), to(900), to(0)]).toEqual(['New ones in 29 min', 'New ones in 1 min', 'New ones in 59 s', 'New ones in 1 s', 'New ones in 0 s']);
    to(5 * 60_000);
    let writes = 0;
    const watch = new MutationObserver((list) => { writes += list.length; });
    watch.observe(part('journal'), { subtree: true, childList: true, characterData: true });
    play(3, j, { worldMs: turnsAt(ROUND) - 5 * 60_000 });
    await Promise.resolve();
    watch.disconnect();
    expect(writes).toBe(0);
  });

  it('keeps what is done below what is open, what is from before by itself, and says when there is no more to be earned', () => {
    open();
    const [a, b] = LOCAL, rounds = [state('seed-run', 'n:0', 1, { done: 2 }), state('far-and-wide', 'poipu', 2, { status: 'done', done: 7, paid: 90, at: ROUND }), state(a.is.id, 'n:0', ROUND, { status: 'done', done: a.count, paid: 57, at: ROUND })];
    play(0.5, journal(known({ rounds })));
    read();
    const rows = all('.journal-quest'), place = (title: string): number => rows.findIndex((t) => t.startsWith(title));
    expect(place(a.is.title)).toBeGreaterThan(place(b.is.title));
    expect(place(b.is.title)).toBeGreaterThanOrEqual(0);
    expect(all('.journal-page h3')).toEqual(['Local', 'Regional', 'Begun earlier']);
    const late = [...ui.querySelectorAll('.journal-page h3')].at(-1)!, after = [...ui.querySelectorAll('.journal-quest')].filter((q) => (late.compareDocumentPosition(q) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
    expect(after.map((q) => q.querySelector('strong')?.textContent)).toEqual(['Never Enough SeedsStandard · Keālia Strand · First nest', 'Far and WideExploring · Poʻipū Shore']);
    expect(after[0].tagName).toBe('BUTTON');
    expect(after[1].classList.contains('is-finished')).toBe(true);
    expect(after[1].textContent).toContain('+90 XP');
    play(0.2, journal(known({ rounds: Array.from({ length: BOARDS.regional.most }, (_, i) => state('far-and-wide', REGIONS[i + 5].id, ROUND, { status: 'done', at: ROUND, paid: 5 })) })));
    expect(all('.journal-page .set-say')).toContain('That’s all there is to be earned here for now.');
  });

  it('at the highest level promises no XP', () => {
    open();
    play(0.5, journal(known(), { ...here, level: 150 }));
    read();
    expect(all('.journal-quest .journal-xp').slice(0, 5)).toEqual(['', '', '', '', '']);
  });
});

describe('tracking one', () => {
  it('works as with any other: the first by itself, others with a tap, with its picture, its number and its mark on the compass', () => {
    open();
    const j = journal(), [first] = j.quests, aims: Aim[] = [{ quest: first.id, sort: first.seeks!.sort, what: 'New ground', at: world(HOME.wx, HOME.wz - 300), height: 0, round: 2, shape: 'go', foot: null }];
    play(0.5, j, { aims });
    expect(hud.pinned.map((q) => q.id)).toEqual([first.id]);
    expect(lines()).toEqual([`${first.task}${first.of > 1 ? `0 / ${first.of}` : ''}`]);
    expect(part('hud-aim').textContent).toContain('New ground');
    read();
    const rows = (): HTMLElement[] => [...ui.querySelectorAll<HTMLElement>('button.journal-quest')];
    rows()[2].click();
    expect(hud.pinned.map((q) => q.id)).toEqual([j.quests[0].id, j.quests[2].id]);
    expect(rows().map((r) => r.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'true', 'false', 'false']);
  });

  it('one that is asked once comes first, and what she is at stays on the screen when there are new ones', () => {
    open();
    const last = INTRO[0].id;
    play(0.5, journal(known({}, 1)));
    expect(hud.pinned.map((q) => q.id)).toEqual([last]);
    play(0.5, journal());
    const mine = hud.pinned[0].id;
    expect(mine).toBe(LOCAL[0].name);
    // Her phone has said that she is at it, and so it is in her profile when the round turns.
    const rounds = [state(LOCAL[0].is.id, 'n:0', ROUND, { took: true })];
    play(0.5, journal(known({ rounds }), { ...here, round: ROUND + 1 }));
    expect(hud.pinned.map((q) => q.id)).toEqual([mine]);
  });
});

describe('what is said of it', () => {
  const card = (): string | null => (part('hud-queen').hidden ? null : part('hud-queen').textContent);
  const done = (): string | null => (part('hud-done').hidden ? null : (part('hud-done').textContent ?? '').trim());

  it('the Queen tells her once that there is always work, and never again', () => {
    open();
    new Pins().set({ greeted: true });
    hud.dispose();
    open();
    play(0.5, journal(known({}, 3)));
    play(5, journal(known({}, 3)));
    expect(card()).toBeNull();
    play(2, journal());
    expect(card()).toMatch(/always work for you here/);
    play(20, journal());
    expect(card()).toBeNull();
    hud.dispose();
    open();
    play(5, journal());
    expect(card()).toBeNull();
  });

  it('she who has just hatched hears first of what she is to do', () => {
    open();
    play(2, journal(known({}, 3)), { life: newLife('a1', 'worker') });
    expect(card()).toMatch(/Welcome, little one/);
  });

  it('one that is done is told like any other, with what it paid', () => {
    open();
    const j = journal();
    play(20, j);
    const [a] = LOCAL, rounds = [state(a.is.id, 'n:0', ROUND, { status: 'done', done: a.count, paid: 57, at: ROUND })];
    play(0.5, journal(known({ rounds })));
    expect(done()).toBe(`${a.is.title}+57 XP`);
  });

  it('achievements are told quietly: smaller, for a shorter time, and after everything else', () => {
    const card_ = new DoneCard(), up = (): [string, boolean] | null => (card_.element.hidden ? null : [card_.element.textContent ?? '', card_.element.classList.contains('is-quiet')]);
    card_.tell([{ words: 'Achievement: 5 drinks', gain: '', quiet: true }, { words: 'Achievement: On foot · 1 m', gain: '', quiet: true }]);
    card_.tell([{ words: 'The Dew Round', gain: '+72 XP' }]);
    const seen: { what: [string, boolean] | null; seconds: number }[] = [];
    for (let i = 0; i < 120; i++) {
      card_.pass(0.1);
      const now = up(), last = seen.at(-1);
      if (last === undefined || last.what?.[0] !== now?.[0]) seen.push({ what: now, seconds: 0.1 });
      else last.seconds += 0.1;
    }
    expect(seen.map((s) => s.what)).toEqual([['The Dew Round+72 XP', false], null, ['Achievement: 5 drinks', true], null, ['Achievement: On foot · 1 m', true], null]);
    expect(seen[0].seconds).toBeGreaterThan(seen[2].seconds + 0.8);
  });
});

describe('where she is', () => {
  it('is the same until something in it changes, or her journal would be written anew in every frame', () => {
    const at = world(HOME.wx, HOME.wz), one = hereNow(null, at, 5000, 3, true);
    expect(one).toEqual({ round: 0, region: 'kealia', level: 3, wild: true });
    expect(hereNow(one, world(HOME.wx + 900, HOME.wz), 60_000, 3, true)).toBe(one);
    for (const other of [hereNow(one, at, turnsAt(0), 3, true), hereNow(one, REGIONS[5].at, 5000, 3, true), hereNow(one, at, 5000, 4, true), hereNow(one, at, 5000, 3, false)]) expect(other).not.toBe(one);
  });
});
