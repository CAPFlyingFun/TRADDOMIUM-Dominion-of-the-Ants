// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newBody } from '../../src/game/ants/body';
import { cockpit } from '../../src/game/controls/cockpit';
import { Hud, type HudFrame } from '../../src/game/controls/Hud';
import { LayoutBox } from '../../src/game/controls/layout';
import { Pins } from '../../src/game/controls/pins';
import { newsOf, reachedWords } from '../../src/game/controls/QuestCards';
import { PIN } from '../../src/game/controls/icons';
import { bearingTo, turnTo } from '../../src/game/controls/QuestMarks';
import type { Aim } from '../../src/game/guide/aims';
import { grownLife, newLife, type Life } from '../../src/game/life/life';
import { HOME } from '../../src/game/nest/site';
import { SAMPLE_JOURNAL, sampleAfter } from '../../src/game/quest/sample';
import type { Journal } from '../../src/game/quest/view';
import { SettingsBox } from '../../src/game/settings';

let ui: HTMLElement;
let hud: Hud;
const old = (): Life => ({ ...grownLife('a1', 'worker'), lived: 5000, firsts: ['drink:dew'] });

function open(layout?: LayoutBox): Hud {
  hud = new Hud({ settings: new SettingsBox(), layout, changeSetting: () => {}, onLeave: () => {}, version: 'v' });
  ui.replaceChildren(hud.element);
  return hud;
}
const frame = (journal: Journal | null | undefined, more: Partial<HudFrame> = {}): HudFrame => ({
  body: newBody('worker', world(HOME.wx, HOME.wz), 0), life: old(), end: null, topSpeed: 18, place: 'BJ22-b5', clock: '9:00 AM', link: { state: 'solo', players: 1, roundTripMs: null, refused: 0 }, fps: 60, slowest: 41, sharpness: '2x',
  triangles: { seen: 0, shade: 0 }, loadingSquares: 0, arrived: 1, journal, ...more,
});
/** So many seconds of the game, a tenth at a time. */
const play = (seconds: number, journal: Journal | null, more: Partial<HudFrame> = {}): void => {
  const f = frame(journal, more);
  for (let i = 0; i < Math.round(seconds * 10); i++) {
    vi.advanceTimersByTime(100);
    hud.update(f);
  }
};
const part = (name: string): HTMLElement => ui.querySelector(`.${name}`) as HTMLElement;
const all = (what: string): string[] => [...ui.querySelectorAll(what)].map((e) => e.textContent ?? '');
/** The same when they are no lessons: out in the world she is at as many as she likes. */
const OUTSIDE: Journal = { ...SAMPLE_JOURNAL, quests: SAMPLE_JOURNAL.quests.map((q) => ({ ...q, intro: false })) };
const lines = (): string[] => all('.quests-plate li');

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

describe('her quests at the edge of the screen', () => {
  it('are one at a time while she learns the game by them, with how far she is, and nothing where there are none', () => {
    open();
    play(0.1, null);
    expect(part('hud-quests').hidden).toBe(true);
    play(0.1, SAMPLE_JOURNAL);
    expect(part('hud-quests').hidden).toBe(false);
    expect(lines()).toEqual(['Drink some fresh water']);
    play(0.1, sampleAfter('first-drink', 'sweet-discovery'));
    expect(lines()).toEqual(['Bring food to the store1 / 3']);
    play(0.1, sampleAfter(...SAMPLE_JOURNAL.quests.map((q) => q.id)));
    expect(part('hud-quests').hidden).toBe(true);
  });

  it('fold to a small mark and back, and are so the next time', () => {
    open();
    play(0.1, SAMPLE_JOURNAL);
    const fold = (): HTMLElement => part('quests-fold');
    expect(fold().getAttribute('aria-expanded')).toBe('true');
    fold().click();
    expect([part('hud-quests').className, fold().getAttribute('aria-expanded'), fold().getAttribute('aria-label')]).toEqual(['hud-quests is-folded', 'false', 'Show your quests']);
    hud.dispose();
    open();
    play(0.1, SAMPLE_JOURNAL);
    expect(part('hud-quests').classList.contains('is-folded')).toBe(true);
    fold().click();
    expect(part('hud-quests').classList.contains('is-folded')).toBe(false);
  });

  it('are not written anew while nothing changes', async () => {
    open();
    const body = newBody('worker', world(HOME.wx, HOME.wz), 0);
    play(15, SAMPLE_JOURNAL, { body });
    let writes = 0;
    const watch = new MutationObserver((list) => {
      writes += list.length;
    });
    watch.observe(ui, { subtree: true, childList: true, characterData: true, attributes: true });
    play(3, SAMPLE_JOURNAL, { body });
    await Promise.resolve();
    expect(writes).toBe(0);
    watch.disconnect();
  });

  it('are a piece of the layout: an older one gets them in their usual place, and moves nothing else', () => {
    localStorage.setItem('dominion.hud', JSON.stringify({ dominionHud: 1, name: 'mine', both: { menu: { from: 'left bottom', x: 40, y: 200, size: 1.5 }, needs: { from: 'left top', x: 120, y: 110, size: 1 } }, ground: {}, air: {} }));
    const layout = new LayoutBox(), box = open(layout), before = JSON.stringify(layout.now());
    void box;
    play(0.1, SAMPLE_JOURNAL);
    expect(layout.now().both.quests).toBeUndefined();
    // Held by its edges, where Joshua has it.
    expect([part('hud-quests').style.right, part('hud-quests').style.top, part('hud-quests').style.transform]).toEqual(['154.89px', '15.7px', 'none']);
    expect(layout.get('menu')).toEqual({ from: 'left bottom', x: 40, y: 200, size: 1.5 });
    expect(JSON.stringify(layout.now())).toBe(before);
    layout.put('quests', { x: 200, y: 300 }, 1.3);
    layout.keep();
    expect(part('hud-quests').style.transform).toContain('scale(1.3)');
    expect(new LayoutBox().get('quests')).toEqual(layout.get('quests'));
    expect(layout.get('quests')).toMatchObject({ size: 1.3 });
  });

  it('end before the compass where they are in one line with it, and may be as wide as ever anywhere else', () => {
    vi.stubGlobal('innerWidth', 932);
    vi.stubGlobal('innerHeight', 430);
    const layout = new LayoutBox(), wide = (): string => open(layout).element.style.getPropertyValue('--quests-w'), tight = (): boolean => part('hud-quests').classList.contains('is-tight');
    // Joshua's own place for them: their right end is 777 from the left, and the compass ends at 584.5.
    layout.put('quests', { x: 702.6, y: 28.8 }, 1);
    expect([Number.parseFloat(wide()), tight()]).toEqual([expect.closeTo(777.1 - 584.5 - 5, 0), true]);
    // Made half as big again they have as much less room, by their own measure.
    layout.put('quests', { x: 702.6, y: 28.8 }, 1.2);
    expect(Number.parseFloat(wide())).toBeCloseTo((702.6 + 1.2 * 74.55 - 589.5) / 1.2, 0);
    layout.put('quests', { x: 702.6, y: 168 }, 1);
    expect([wide(), tight()]).toEqual(['', false]);
    vi.unstubAllGlobals();
  });
});

describe('which of them stand there', () => {
  const { quests } = SAMPLE_JOURNAL, now = (pins = new Pins(), of = quests): string[] => pins.shown(of).map((q) => q.id);

  it('is the first that is open, and then the next, until she says otherwise', () => {
    const pins = new Pins();
    expect(now(pins)).toEqual(['first-drink']);
    expect(now(pins, sampleAfter('first-drink').quests)).toEqual(['sweet-discovery']);
    pins.toggle('stock-the-nursery', quests);
    expect(now(pins)).toEqual(['first-drink', 'stock-the-nursery']);
    pins.toggle('above-the-grass', quests);
    expect(now(pins)).toEqual(['first-drink', 'stock-the-nursery', 'above-the-grass']);
    // There is room for three. The last makes way.
    pins.toggle('sweet-discovery', quests);
    expect(now(pins)).toEqual(['first-drink', 'sweet-discovery', 'stock-the-nursery']);
    // Kept on the phone.
    expect(now()).toEqual(now(pins));
    // None slips in where one is finished or taken off, but when it was the last.
    expect(now(pins, sampleAfter('first-drink', 'sweet-discovery').quests)).toEqual(['stock-the-nursery']);
    expect(now(pins, sampleAfter('first-drink', 'sweet-discovery', 'stock-the-nursery').quests)).toEqual(['above-the-grass']);
  });

  it('can be none at all', () => {
    const pins = new Pins();
    pins.toggle('first-drink', quests);
    expect(now(pins)).toEqual([]);
    expect(now()).toEqual([]);
    pins.toggle('above-the-grass', quests);
    expect(now(pins)).toEqual(['above-the-grass']);
  });

  it('is never more than one while she learns the game, and a tap changes which', () => {
    const pins = new Pins();
    for (const { id } of quests.slice(1, 3)) pins.toggle(id, quests);
    pins.learning = true;
    expect(now(pins)).toHaveLength(1);
    pins.toggle('above-the-grass', quests);
    expect(now(pins)).toEqual(['above-the-grass']);
    pins.toggle('above-the-grass', quests);
    expect(now(pins)).toEqual(['above-the-grass']);
  });

  it('survives rubbish in the phone’s storage', () => {
    localStorage.setItem('dominion.quests', '{"room":99,"picked":7,"off":[1,null,"first-drink"],"folded":"yes"}');
    const pins = new Pins();
    expect([pins.folded, now(pins)]).toEqual([false, ['first-drink']]);
    localStorage.setItem('dominion.quests', '{oops');
    expect(now()).toHaveLength(1);
  });
});

describe('the card for what she has finished', () => {
  const walked = (j: Journal): Journal => ({ ...j, milestones: j.milestones.map((m) => (m.id === 'walked' ? { ...m, reached: m.reached + 1, next: '10 km' } : m)) });
  const says = (): string | null => (part('hud-done').hidden ? null : (part('hud-done').textContent ?? '').trim());

  it('comes for a quest and for a milestone, one after another and never two at once', () => {
    open();
    play(20, SAMPLE_JOURNAL);
    expect(says()).toBeNull();
    const after = walked(sampleAfter('first-drink')), seen: (string | null)[] = [];
    for (let i = 0; i < 100; i++) {
      play(0.1, after);
      if (seen.at(-1) !== says()) seen.push(says());
    }
    expect(seen).toEqual(['A First Drink+65 XP', null, 'Achievement: On foot · 1 km', null]);
  });

  it('stays up for three and a half seconds, and waits while the menu is open', () => {
    open();
    play(20, SAMPLE_JOURNAL);
    const after = sampleAfter('first-drink');
    play(1, after);
    part('hud-menu').click();
    play(10, after);
    part('panel-resume').click();
    play(2.2, after);
    expect(says()).not.toBeNull();
    play(1, after);
    expect(says()).toBeNull();
  });

  it('says nothing of what was finished before she came, or of a world where less is done', () => {
    open();
    play(15, sampleAfter('first-drink'));
    expect(says()).toBeNull();
    expect(newsOf(sampleAfter('first-drink'), SAMPLE_JOURNAL)).toEqual([]);
  });

  it('puts a milestone into words', () => {
    expect([['Drinks', '25'], ['On foot', '10 m'], ['Longest life', '5 days']].map(([title, next]) => reachedWords({ title, next }))).toEqual(['25 drinks', 'On foot · 10 m', 'Longest life · 5 days']);
  });
});

describe('the Queen', () => {
  const card = (): string | null => (part('hud-queen').hidden ? null : part('hud-queen').textContent);

  it('greets somebody who has just hatched outside with her first quest, for twelve seconds', () => {
    open();
    const life = newLife('a1', 'worker');
    play(0.5, OUTSIDE, { life });
    expect(card()).toBeNull();
    play(1, OUTSIDE, { life });
    expect(card()).toMatch(/^The QueenWelcome, little one\..*A First DrinkDrink some fresh water$/);
    play(11, OUTSIDE, { life });
    expect(card()).not.toBeNull();
    play(1, OUTSIDE, { life });
    expect(card()).toBeNull();
  });

  it('and one in the tutorial anthill with her first lesson, for as long as it takes to read', () => {
    open();
    const life = newLife('a1', 'worker'), one: Journal = { ...SAMPLE_JOURNAL, quests: SAMPLE_JOURNAL.quests.slice(0, 1) };
    play(1.5, one, { life });
    expect(card()).toMatch(/^The QueenWater keeps us all alive.*A First DrinkDrink some fresh water$/);
    play(7, one, { life });
    expect(card()).toBeNull();
    // And as each is done she speaks of the next.
    play(6, sampleAfter('first-drink'), { life });
    expect(card()).toMatch(/Sweet Discovery/);
  });

  it('doesn’t speak of a lesson that is behind her by the time she would: two at the store are done in one meal, and she hears of the one that is hers now', () => {
    open();
    const life = newLife('a1', 'worker'), school = { visits: false, through: false, mayGo: false }, [row] = SAMPLE_JOURNAL.quests;
    const of = (now: string, has: readonly string[], done: readonly string[] = []): Journal => ({ ...SAMPLE_JOURNAL, quests: has.map((id) => ({ ...row, id, title: `Title of ${id}`, why: `Why ${id}.`, intro: true, finished: done.includes(id), ...(id === now ? { now: true as const } : {}) })) });
    play(8, of('speeds', ['speeds']), { life, school });
    // The store is right there: eating comes forward, and what is over of the same meal goes into her second stomach.
    play(0.3, of('eat', ['speeds', 'eat']), { life, school });
    play(0.3, of('save', ['speeds', 'eat', 'save'], ['eat']), { life, school });
    play(6, of('speeds', ['speeds', 'eat', 'save'], ['eat', 'save']), { life, school });
    expect(card()).toMatch(/Why speeds\..*Title of speeds/);
    expect(card()).not.toMatch(/save/);
  });

  it('says goodbye once all is learned, and has a word for her on the other side', () => {
    open();
    const last = sampleAfter(...SAMPLE_JOURNAL.quests.slice(1).map((q) => q.id)), all = sampleAfter(...SAMPLE_JOURNAL.quests.map((q) => q.id)), school = { visits: false, through: false, mayGo: false }, way = (): HTMLElement => part('hud-out');
    play(10, last, { school });
    expect(way().hidden).toBe(true);
    const through = { ...school, through: true };
    play(5, all, { school: through });
    expect(card()).toMatch(/You’re ready, little one/);
    expect([way().hidden, way().querySelector('button')?.textContent]).toEqual([false, 'Go out into the world']);
    play(3, OUTSIDE, { school: null });
    expect(card()).toMatch(/how you’ve grown/);
    expect(way().hidden).toBe(true);
    // On a visit there is a way out as soon as she wants one, and what was said in there isn't said on outside.
    const visits = { visits: true, through: false, mayGo: true };
    play(20, OUTSIDE, { school: null });
    play(2, SAMPLE_JOURNAL, { school: visits });
    expect(card()).toMatch(/A First Drink/);
    play(0.2, OUTSIDE, { school: null });
    expect(card()).toBeNull();
    play(3, OUTSIDE, { school: null });
    expect(card()).toBeNull();
  });

  it('greets whoever was here before once, and every new life', () => {
    open();
    play(2, sampleAfter('first-drink'));
    expect(card()).toMatch(/There you are.*Sweet Discovery/);
    part('hud-queen').click();
    expect(card()).toBeNull();
    play(3, SAMPLE_JOURNAL);
    expect(card()).toBeNull();
    hud.dispose();
    open();
    play(3, SAMPLE_JOURNAL);
    expect(card()).toBeNull();
    hud.dispose();
    open();
    play(3, OUTSIDE, { life: newLife('a1', 'worker') });
    expect(card()).toContain('Welcome');
  });

  it('gives a new life its first quest, whatever was picked in another', () => {
    new Pins().toggle('above-the-grass', SAMPLE_JOURNAL.quests);
    new Pins().toggle('first-drink', SAMPLE_JOURNAL.quests);
    open();
    play(0.1, SAMPLE_JOURNAL);
    expect(lines()).toEqual(['Climb the tall blade of grass']);
    hud.dispose();
    open();
    play(0.1, SAMPLE_JOURNAL, { life: newLife('a1', 'worker') });
    expect(lines()).toEqual(['Drink some fresh water']);
  });
});

describe('where to', () => {
  const aim = (quest: string, sort: Aim['sort'], what: string, dx: number, dz: number): Aim => ({ quest, sort, what, at: world(HOME.wx + dx, HOME.wz + dz), height: 0, round: 0.2, shape: 'take', foot: null });
  const words = (): string | null => (part('hud-aim').hidden ? null : [...part('hud-aim').querySelectorAll('span, b')].map((e) => e.textContent).join(' '));
  /** One for each place: which has the tag, and an arrow. */
  const worn = (): (string | null)[] => [...ui.querySelectorAll<HTMLElement>('.hud-marks i')].map((m) => (m.hidden ? null : m.className));
  const marks = (): (string | null)[] => [...ui.querySelectorAll<HTMLElement>('.hud-marks i')].map((m) => (m.hidden ? null : m.style.transform));

  it('is on the compass at its bearing, and at the edge when it is out of sight', () => {
    const here = world(0, 0);
    expect([world(0, -10), world(10, 0), world(0, 10), world(-10, 0)].map((to) => bearingTo(here, to))).toEqual([0, 90, 180, 270]);
    expect([turnTo(350, 10), turnTo(10, 350), turnTo(0, 180)]).toEqual([20, -20, -180]);
    open();
    cockpit.bearing = 90;
    const east = aim('above-the-grass', 'climb', 'Grass blade', 100, 0);
    play(0.1, SAMPLE_JOURNAL, { aims: [east] });
    expect(marks()).toEqual(['translateX(clamp(-50%, 0.0px, 50%))', null, null, null, null]);
    cockpit.bearing = 60;
    play(0.1, SAMPLE_JOURNAL, { aims: [east] });
    expect(marks()[0]).toBe('translateX(clamp(-50%, 57.0px, 50%))');
    play(0.1, SAMPLE_JOURNAL, { aims: [] });
    expect(marks()).toEqual([null, null, null, null, null]);
    expect(words()).toBeNull();
  });

  it('is said in words for the one she looks toward: what it is, and how far', () => {
    const dew = aim('first-drink', 'water', 'Dew', 85.6, 0), seed = aim('stock-the-nursery', 'seed', 'Seed', 0, 130), aims = [dew, seed];
    open();
    cockpit.bearing = 90;
    play(1, SAMPLE_JOURNAL, { aims });
    expect(words()).toBe('Dew 85 cm');
    cockpit.bearing = 180;
    play(1, SAMPLE_JOURNAL, { aims });
    expect(words()).toBe('Seed 1.3 m');
    // With both of them behind her it is the first, and which way to turn.
    cockpit.bearing = 315;
    play(1, SAMPLE_JOURNAL, { aims });
    expect([words(), worn()]).toEqual(['Dew 85 cm', ['is-first is-right', '', null, null, null]]);
    cockpit.bearing = 225;
    play(1, SAMPLE_JOURNAL, { aims: [dew] });
    expect(worn()).toEqual(['is-first is-left', null, null, null, null]);
    cockpit.bearing = 315;
    play(1, SAMPLE_JOURNAL, { aims, body: newBody('worker', world(HOME.wx + 85, HOME.wz), 0) });
    expect(words()).toBe('Dew here');
  });

  it('is there for a place she has marked herself, as the pin it is on her maps', () => {
    const dew = aim('first-drink', 'water', 'Dew', 0, 85), pin = (picture: 'mouth' | null): Aim => ({ ...aim('w:1', 'place', 'Home', 420, 0), shape: 'go', pin: { picture } });
    open();
    cockpit.bearing = 90;
    play(1, SAMPLE_JOURNAL, { aims: [dew, pin('mouth')] });
    const [, mark] = ui.querySelectorAll<HTMLElement>('.hud-marks i');
    expect([words(), mark.querySelector('b')?.className, mark.querySelector('path')?.getAttribute('d'), mark.querySelectorAll('img').length]).toEqual(['Home 4.2 m', 'is-pin', PIN.path, 1]);
    // Its own quest's comes first again as soon as she doesn't look that way.
    cockpit.bearing = 180;
    play(1, SAMPLE_JOURNAL, { aims: [dew, pin('mouth')] });
    expect(words()).toBe('Dew 85 cm');
    // On the bare ground there is nothing in its head but a dot.
    cockpit.bearing = 90;
    play(1, SAMPLE_JOURNAL, { aims: [pin(null)] });
    expect([words(), part('hud-aim').querySelectorAll('img').length, part('hud-aim').querySelectorAll('svg path').length]).toEqual(['Home 4.2 m', 0, 1]);
  });

  it('stands in the middle under the compass, with the picture of what it is about', () => {
    open();
    expect(part('hud-aim').parentElement).toBe(part('hud-compass'));
    cockpit.bearing = 60;
    play(1, SAMPLE_JOURNAL, { aims: [aim('first-drink', 'water', 'Dew', 100, 0)] });
    expect([part('hud-aim').hidden, part('hud-aim').style.transform, part('hud-aim').querySelectorAll('img').length]).toEqual([false, '', 1]);
  });

  it('is as wide a tag while the numbers in it change', () => {
    open();
    cockpit.bearing = 90;
    const wide = (cm: number, height = 0): string => {
      play(1, SAMPLE_JOURNAL, { aims: [{ ...aim('first-drink', 'water', 'Dew', cm, 0), height }] });
      return `${part('hud-aim').querySelector('b')?.textContent}: ${(part('hud-aim').querySelector('b') as HTMLElement).style.minWidth}`;
    };
    expect([9.5, 85.5, 100, 125, 1230].map((cm) => wide(cm))).toEqual(['9 cm: 5.4ch', '85 cm: 5.4ch', '1 m: 5.4ch', '1.2 m: 5.4ch', '12.3 m: 5.4ch']);
    expect([wide(1, 14.5), wide(1, -14.5)]).toEqual(['14 cm up: 7.4ch', '14 cm down: 9.3ch']);
  });

  it('doesn’t jump from end to end when what it is about is right behind her', () => {
    open();
    const dew = aim('first-drink', 'water', 'Dew', 100, 0), seen = new Set<string>();
    for (const bearing of [250, 268, 272, 268, 275, 284]) {
      cockpit.bearing = bearing;
      play(0.2, SAMPLE_JOURNAL, { aims: [dew] });
      seen.add(`${worn()[0]} ${Math.sign(Number(/, (-?[\d.]+)px/.exec(marks()[0] ?? '')?.[1]))}`);
    }
    expect([...seen]).toEqual(['is-first is-left -1']);
    cockpit.bearing = 290;
    play(0.2, SAMPLE_JOURNAL, { aims: [dew] });
    expect(worn()[0]).toBe('is-first is-right');
  });

  it('is about what she fights before all else', () => {
    open();
    cockpit.bearing = 90;
    play(1, SAMPLE_JOURNAL, { aims: [aim('prey', 'prey', 'Earthworm', -12.5, 0), aim('first-drink', 'water', 'Dew', 85, 0)] });
    expect([words(), worn()]).toEqual(['Earthworm 12 cm', ['is-first is-left', '', null, null, null]]);
  });

  it('was a piece of the layout once: one that was saved with it still loads', () => {
    const at = { from: 'middle top', x: 100, y: 90, size: 1.2 };
    localStorage.setItem('dominion.hud', JSON.stringify({ dominionHud: 1, name: 'mine', both: { aim: at, compass: at }, ground: {}, air: {} }));
    const layout = new LayoutBox();
    open(layout);
    play(0.1, SAMPLE_JOURNAL, { aims: [aim('first-drink', 'water', 'Dew', 85.5, 0)] });
    expect([words(), part('hud-aim').style.position, layout.items.some((i) => i.id === 'aim')]).toEqual(['Dew 85 cm', '', false]);
    expect(layout.now().both).toMatchObject({ compass: at });
    expect(layout.now().both.aim).toBeUndefined();
  });

  it('goes by the tunnels in a nest: which way to turn next, and how far there is to walk', () => {
    const out: Aim = { ...aim('first-drink', 'water', 'Way out', 10, 0), shape: 'mouth' }, wayOf = () => ({ left: 134, toward: world(HOME.wx, HOME.wz + 5) });
    open();
    cockpit.bearing = 180;
    play(1, SAMPLE_JOURNAL, { aims: [out], wayOf });
    expect(words()).toBe('Way out 1.3 m');
    expect(marks()[0]).toBe('translateX(clamp(-50%, 0.0px, 50%))');
    expect(ui.querySelector('.hud-marks i')?.className).toBe('is-first');
  });

  it('is to the foot of what she has to climb, until she is there', () => {
    const top: Aim = { ...aim('above-the-grass', 'climb', 'Grass blade', 102, 0), shape: 'top', height: 20, foot: { at: world(HOME.wx + 100, HOME.wz), height: 0 } };
    open();
    cockpit.bearing = 90;
    play(1, SAMPLE_JOURNAL, { aims: [top] });
    expect(words()).toBe('Grass blade 1 m');
    play(1, SAMPLE_JOURNAL, { aims: [top], body: newBody('worker', world(HOME.wx + 99, HOME.wz), 0) });
    expect(words()).toBe('Grass blade 20 cm up');
  });

  it('and every quest on the screen has the picture and the colour of its mark', () => {
    // She is through with the tutorial: now she may have three.
    for (const id of ['sweet-discovery', 'stock-the-nursery']) new Pins().toggle(id, OUTSIDE.quests);
    open();
    play(0.1, OUTSIDE);
    const tints = [...ui.querySelectorAll<HTMLElement>('.quests-plate li')].map((l) => [l.querySelectorAll('img').length, l.style.color]);
    expect(tints).toEqual([[1, 'rgb(99, 189, 255)'], [1, 'rgb(163, 220, 82)'], [1, 'rgb(255, 194, 71)']]);
  });
});

describe('the journal', () => {
  const tabs = (): string[] => all('.journal [role="tab"]');
  const turn = (label: string): void => [...ui.querySelectorAll<HTMLElement>('.journal [role="tab"]')].find((t) => t.textContent === label)?.click();

  it('opens from the quests’ head and from the menu, stills the game, and goes back', () => {
    open();
    play(0.1, SAMPLE_JOURNAL);
    part('quests-head').click();
    expect([part('journal').hidden, cockpit.panelOpen]).toEqual([false, true]);
    (part('journal').querySelector('.set-back') as HTMLElement).click();
    expect([part('journal').hidden, part('panel-home').hidden]).toEqual([true, false]);
    part('panel-journal').click();
    (part('journal').querySelector('.set-resume') as HTMLElement).click();
    expect([part('panel').hidden, cockpit.panelOpen]).toEqual([true, false]);
  });

  it('has a tab only for what there is, and the finished below', () => {
    open();
    const { quests, milestones } = sampleAfter('first-drink');
    play(0.1, { quests, milestones });
    part('quests-head').click();
    expect(tabs()).toEqual(['Story', 'Local', 'Colony', 'Achievements']);
    expect(all('.journal-quest strong')).toEqual(['Sweet Discovery', 'A First Drink']);
    expect(all('.journal-quest.is-finished strong')).toEqual(['A First Drink']);
    turn('Colony');
    expect(part('journal-quest').textContent).toMatch(/Stock the Nursery“My larvae.*”Bring food to the store1 \/ 3\+100 XP/);
    turn('Achievements');
    expect(all('.journal-page h3')).toEqual(['Survival', 'Food and water', 'Travel', 'Discovery', 'The colony']);
    expect(all('.journal-mile')).toContain('Drinks1 / 1112Next: 25');
    expect(all('.journal-mile')).toContain('Regions explored5 / 530All reached');
    play(0.1, { quests: quests.filter((q) => q.layer === 'personal'), milestones: [] });
    expect(tabs()).toEqual(['Story']);
  });

  it('tracks another quest with a tap: in its place while she learns, beside it after that', () => {
    open();
    play(0.1, SAMPLE_JOURNAL);
    part('quests-head').click();
    const pressed = (): (string | null)[] => [...ui.querySelectorAll('.journal-quest')].map((q) => q.getAttribute('aria-pressed')), second = (): HTMLElement => ui.querySelectorAll<HTMLElement>('.journal-quest')[1];
    expect([pressed(), second().querySelector('small')?.textContent]).toEqual([['true', 'false'], 'Track']);
    second().click();
    expect([pressed(), lines(), second().querySelector('small')?.textContent]).toEqual([['false', 'true'], ['Eat something sweet'], 'Tracked']);
    hud.dispose();
    open();
    play(0.1, OUTSIDE);
    part('quests-head').click();
    part('journal-quest').click();
    expect([pressed(), lines()]).toEqual([['true', 'true'], ['Drink some fresh water', 'Eat something sweet']]);
    part('journal-quest').click();
    expect(lines()).toEqual(['Eat something sweet']);
  });

  it('leaves nothing behind when it is closed, however often', () => {
    open();
    play(15, SAMPLE_JOURNAL);
    const count = (): number => document.querySelectorAll('*').length, before = count();
    for (let i = 0; i < 50; i++) {
      part('quests-head').click();
      for (const t of ['Local', 'Milestones', 'Story']) turn(t);
      expect(count()).toBeGreaterThan(before);
      (part('journal').querySelector('.set-resume') as HTMLElement).click();
    }
    expect(count()).toBe(before);
  });

  it('isn’t offered while nothing is known of any quests', () => {
    open();
    play(0.1, null);
    part('hud-menu').click();
    expect(part('panel-journal').hidden).toBe(true);
  });
});
