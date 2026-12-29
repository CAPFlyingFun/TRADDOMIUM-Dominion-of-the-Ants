// @vitest-environment jsdom
/** The chat on the screen: its button and the number on it, the panel, the phone's keyboard, the keys of a computer, the small messages, what she can set, and that nothing of what she had moves for it. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newBody } from '../../src/game/ants/body';
import { looseShelf, type Shelf } from '../../src/game/app/shelf';
import type { ChatLine } from '../../src/game/chat/contract';
import { Talk } from '../../src/game/chat/Talk';
import { besideChat, chatRoom, overKeys, type ChatRoom } from '../../src/game/controls/chatRoom';
import { Controls, looseBar } from '../../src/game/controls/Controls';
import { designText, parseDesign } from '../../src/game/controls/design';
import { Hud, type HudFrame } from '../../src/game/controls/Hud';
import { LayoutBox } from '../../src/game/controls/layout';
import type { Room } from '../../src/game/controls/room';
import { PlayerKeys } from '../../src/game/keys/keys';
import { grownLife } from '../../src/game/life/life';
import { MineBox, MY_DEFAULTS, readMine } from '../../src/game/mine';
import type { LinkStatus } from '../../src/game/net/link';
import { SettingsBox } from '../../src/game/settings';

const ONLINE: LinkStatus = { state: 'online', players: 2, roundTripMs: 40, refused: 0 };
const PEOPLE = [{ id: 'a1', name: 'Anna' }, { id: 'a2', name: 'Ben' }, { id: 'a3', name: 'Cleo Lee' }];
const NOON = new Date(2026, 11, 29, 15, 42).getTime();

/** As much of the glass as the keyboard leaves, and nothing else says so. */
class Seen extends EventTarget {
  height = 430;
  offsetTop = 0;
  keys(left: number, offsetTop = 0): void {
    Object.assign(this, { height: left, offsetTop });
    this.dispatchEvent(new Event('resize'));
  }
}

let app: HTMLElement, ui: HTMLElement, seen: Seen;
const open: { dispose(): void }[] = [];
beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '<div id="app"></div><div id="ui"></div>';
  app = document.getElementById('app') as HTMLElement;
  ui = document.getElementById('ui') as HTMLElement;
  Object.defineProperty(window, 'innerWidth', { value: 932, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: 430, configurable: true });
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
  seen = new Seen();
  Object.defineProperty(window, 'visualViewport', { value: seen, configurable: true });
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});
afterEach(() => {
  for (const o of open.splice(0)) o.dispose();
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 0, configurable: true });
  vi.useRealTimers();
  vi.restoreAllMocks();
});

interface Game {
  readonly hud: Hud;
  readonly controls: Controls;
  readonly mine: MineBox;
  readonly layout: LayoutBox;
  readonly talk: Talk;
  readonly sent: string[];
  say(name: string, text: string, more?: Partial<ChatLine>): void;
  pass(seconds?: number): void;
}
/** The game's own screen, in a room with three in it, or in a world of her own. */
function game({ alone = false, shelf, layout = new LayoutBox(), mine = new MineBox() }: { alone?: boolean; shelf?: Shelf; layout?: LayoutBox; mine?: MineBox } = {}): Game {
  const sent: string[] = [], keys = new PlayerKeys(), hotbar = looseBar(), clock = { now: 0 };
  let no = 0;
  const talk = new Talk({ now: () => (clock.now += 3000), isIn: () => true, send: (m) => { if (m.kind === 'say') sent.push(m.text); } });
  const controls = new Controls(app, mine, layout, keys, hotbar), hud = new Hud({ settings: new SettingsBox(), mine, layout, keys, hotbar, shelf: shelf ?? looseShelf(), version: 'v', changeSetting: () => {}, onLeave: () => {}, ...(alone ? {} : { chat: { talk, me: () => 'a1', people: () => PEOPLE } }) });
  ui.append(hud.element);
  open.push(controls, hud);
  const frame: HudFrame = { body: newBody('worker', world(0, 0), 0), life: grownLife('a1', 'worker'), end: null, topSpeed: 18, place: 'BJ22-b5', clock: '9:00 AM', link: alone ? { ...ONLINE, state: 'solo' } : ONLINE, fps: 60, slowest: 41, sharpness: '2x', triangles: { seen: 0, shade: 0 }, loadingSquares: 0, arrived: 1 };
  talk.welcomed();
  const at = { now: performance.now() };
  vi.spyOn(performance, 'now').mockImplementation(() => at.now);
  const now = { hud, controls, mine, layout, talk, sent, say: (name: string, text: string, more: Partial<ChatLine> = {}): void => talk.hear([{ no: (no += 1), at: NOON + no * 60_000, from: 'game', who: PEOPLE.find((p) => p.name === name)?.id ?? '', name, color: '#3ddc84', text, ...more }], false), pass: (seconds = 0.1): void => {
    for (let left = seconds; left > 1e-6; left -= 0.1) {
      at.now += 100;
      controls.read(0.1);
      hud.update(frame);
    }
  } };
  now.pass();
  return now;
}
const find = <E extends HTMLElement = HTMLElement>(what: string): E => ui.querySelector(what) as E;
const button = (): HTMLButtonElement => find('.hud-chat'), field = (): HTMLInputElement => find('.chat input'), rows = (): HTMLElement[] => [...ui.querySelectorAll<HTMLElement>('.chat li')];
const badge = (): string | null => (find('.hud-chat b').hidden ? null : find('.hud-chat b').textContent);
const toasts = (): string[] => [...ui.querySelectorAll('.chat-toast')].map((t) => t.textContent!);
const write = (text: string): void => {
  field().value = text;
  field().setSelectionRange(text.length, text.length);
  field().dispatchEvent(new Event('input'));
};
const send = (): void => void (field().form as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
const key = (code: string, target: EventTarget = document.body, more: KeyboardEventInit = {}): KeyboardEvent => {
  const e = new KeyboardEvent('keydown', { code, key: code.replace(/^Key/, '').toLowerCase().replace('escape', 'Escape').replace('enter', 'Enter'), bubbles: true, cancelable: true, ...more });
  target.dispatchEvent(e);
  return e;
};
/** jsdom has no fingers of its own. */
const tap = (on: Element): void => void on.dispatchEvent(Object.assign(new Event('touchend', { bubbles: true, cancelable: true }), { touches: [], changedTouches: [{ clientX: 0, clientY: 0 }] }));

describe('the chat’s button', () => {
  it('is there in a room, and in a world of her own there is neither it nor anything it opens', () => {
    game();
    expect(button().hidden).toBe(false);
    expect(find('.chat').hidden).toBe(true);
    for (const o of open.splice(0)) o.dispose();
    document.body.innerHTML = '<div id="app"></div><div id="ui"></div>';
    app = document.getElementById('app') as HTMLElement;
    ui = document.getElementById('ui') as HTMLElement;
    game({ alone: true });
    expect(button().hidden).toBe(true);
    expect(find('.chat')).toBeNull();
    key('Enter');
    expect(find('.chat')).toBeNull();
  });

  it('counts what she hasn’t read, up to 99+, and opens and closes it', () => {
    const g = game();
    expect([badge(), button().getAttribute('aria-label')]).toEqual([null, 'Chat']);
    g.say('Ben', 'hello');
    g.say('Anna', 'I said that myself');
    g.say('', 'Cleo Lee joined', { from: 'room' });
    g.pass();
    expect([badge(), button().getAttribute('aria-label')]).toEqual(['1', 'Chat, 1 unread']);
    expect(find('.hud-chat b').classList.contains('is-hers')).toBe(false);
    g.say('Ben', 'are you there, @anna?');
    g.pass();
    expect([badge(), find('.hud-chat b').classList.contains('is-hers')]).toEqual(['2', true]);
    for (let i = 0; i < 100; i += 1) g.say('Ben', `${i}`);
    g.pass();
    expect(badge()).toBe('99+');
    button().click();
    g.pass();
    expect([find('.chat').hidden, badge(), button().getAttribute('aria-expanded')]).toEqual([false, null, 'true']);
    button().click();
    g.pass();
    expect(find('.chat').hidden).toBe(true);
    button().click();
    find('.chat-close').click();
    expect(find('.chat').hidden).toBe(true);
    g.say('Ben', 'one more');
    g.pass();
    expect(badge()).toBe('1');
  });

  it('writes to the page only when something has changed', async () => {
    const g = game();
    g.say('Ben', 'hello');
    g.pass();
    button().click();
    g.pass(0.3);
    let writes = 0;
    const watch = new MutationObserver((all) => void (writes += all.filter((m) => (m.target as Element).closest?.('.chat, .hud-chat, .hud-says') != null).length));
    watch.observe(ui, { attributes: true, childList: true, characterData: true, subtree: true });
    g.pass(1);
    await Promise.resolve();
    watch.disconnect();
    expect(writes).toBe(0);
  });
});

describe('what was said', () => {
  it('is a line for each, the newest last, with the time as this phone has it, the name in its color, and where it is from', () => {
    const g = game();
    g.say('', 'Ben joined', { from: 'room' });
    g.say('Ben', 'hello Anna');
    g.say('Josh', 'hi @all', { from: 'discord', color: '' });
    button().click();
    const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
    expect(rows().map((r) => r.querySelector('time')!.textContent)).toEqual([1, 2, 3].map((i) => clock.format(NOON + i * 60_000)));
    expect(rows().map((r) => [...r.childNodes].slice(1).map((c) => c.textContent).join(' | '))).toEqual(['Ben joined', 'Ben | hello Anna', 'Josh | Discord | hi @all']);
    expect(rows().map((r) => r.className)).toEqual(['is-room', '', 'is-hers']);
    expect(rows()[1].querySelector('b')!.style.color).toBe('rgb(61, 220, 132)');
    expect(rows()[2].querySelector('em')!.textContent).toBe('@all');
    g.say('Ben', 'one more');
    expect(rows().at(-1)!.textContent).toContain('one more');
  });

  it('is text and nothing else, whatever anybody writes or is called', () => {
    const g = game(), evil = '<img src=x onerror="window.hacked=1"><script>window.hacked=1</script>&amp;<b>x</b>';
    g.mine.change({ chatNotice: 'all' });
    g.say(evil, evil, { color: 'red' });
    g.pass();
    expect(toasts()).toEqual([evil + evil]);
    button().click();
    expect(rows()[0].querySelector('span')!.textContent).toBe(evil);
    expect(rows()[0].querySelector('b')!.textContent).toBe(evil);
    expect(ui.querySelectorAll('.chat img, .chat script, .chat li b b, .chat-toast img').length).toBe(0);
    write('@');
    expect((window as unknown as { hacked?: number }).hacked).toBeUndefined();
  });

  it('stays where she has scrolled to when something new comes, with the way back down and how much is new', () => {
    const g = game();
    for (let i = 0; i < 30; i += 1) g.say('Ben', `${i}`);
    button().click();
    g.pass();
    const list = find('.chat ol');
    Object.defineProperties(list, { clientHeight: { value: 140 }, scrollHeight: { get: () => rows().length * 18 } });
    list.scrollTop = list.scrollHeight - 140;
    list.dispatchEvent(new Event('scroll'));
    g.say('Ben', 'goes on by itself');
    g.pass();
    expect(list.scrollTop).toBe(31 * 18);
    expect(find('.chat-down').hidden).toBe(true);
    list.scrollTop = 100;
    list.dispatchEvent(new Event('scroll'));
    expect([find('.chat-down').hidden, find('.chat-down').textContent!.trim()]).toEqual([false, 'Latest']);
    g.say('Ben', 'new');
    g.say('', 'Cleo Lee left', { from: 'room' });
    g.say('Ben', 'newer');
    g.pass();
    expect(list.scrollTop).toBe(100);
    expect([find('.chat-down').textContent!.trim(), badge()]).toEqual(['2 new', '2']);
    find('.chat-down').click();
    g.pass();
    expect([list.scrollTop, find('.chat-down').hidden, badge()]).toEqual([rows().length * 18, true, null]);
    // Less room for it is no scrolling: she still sees the end.
    list.dispatchEvent(new Event('scroll'));
    expect(find('.chat-down').hidden).toBe(true);
  });

  it('is never more than the page can hold, and what is read stays where it is when the oldest goes', () => {
    const g = game();
    button().click();
    for (let i = 0; i < 260; i += 1) g.say('Ben', `line ${i}`);
    expect(rows()).toHaveLength(200);
    expect([rows()[0], rows().at(-1)!].map((r) => r.querySelector('span')!.textContent)).toEqual(['line 60', 'line 259']);
  });

  it('is dressed as she likes it: without times, and without who comes and goes', () => {
    const g = game();
    expect([...find('.chat').classList]).toEqual(['chat']);
    g.mine.change({ chatTimes: false, chatComings: false });
    expect([...find('.chat').classList]).toEqual(['chat', 'is-timeless', 'is-quiet']);
  });
});

describe('writing something', () => {
  it('sends it, keeps the keyboard, and gives it back when it couldn’t be said', () => {
    const g = game();
    button().click();
    // On a phone it opens to be read. The keyboard comes with a tap into the line.
    expect(document.activeElement).not.toBe(field());
    tap(field());
    expect(document.activeElement).toBe(field());
    write('  hello <3 ');
    send();
    expect([g.sent, field().value, document.activeElement === field()]).toEqual([['hello <3'], '', true]);
    write('   ');
    send();
    expect(g.sent).toHaveLength(1);
    g.talk.refused('One moment, you’re writing very fast.', 'too much');
    expect([field().value, find('.chat-note').textContent, find('.chat-note').hidden]).toEqual(['too much', 'One moment, you’re writing very fast.', false]);
    g.pass(6);
    expect(find('.chat-note').hidden).toBe(true);
    // What she has begun meanwhile is hers.
    write('something else');
    g.talk.refused('no', 'old words');
    expect(field().value).toBe('something else');
    // A press on Send doesn't take the keyboard away.
    for (const type of ['pointerdown', 'mousedown']) {
      const e = new MouseEvent(type, { bubbles: true, cancelable: true });
      find('.chat-send').dispatchEvent(e);
      expect(e.defaultPrevented).toBe(true);
    }
    expect([field().getAttribute('enterkeyhint'), field().maxLength]).toEqual(['send', 200]);
  });

  it('stands right over the phone’s keyboard as long as that is up, and goes back when it is gone', () => {
    const g = game(), box = (): number[] => ['top', 'height'].map((k) => Math.round(parseFloat(find('.chat').style.getPropertyValue(k))));
    button().click();
    const before = box();
    tap(field());
    // Before the keys are there it is already clear of them, or the phone would push the whole page up.
    expect(find('.chat').classList.contains('is-lifted')).toBe(true);
    expect(box()[0] + box()[1]).toBeLessThan(430 * 0.36);
    seen.keys(172);
    expect(box()[0] + box()[1]).toBe(169);
    expect(box()[1]).toBeGreaterThanOrEqual(86);
    // The phone has moved the page after all.
    seen.keys(172, 40);
    expect(box()[0] + box()[1]).toBe(209);
    seen.keys(172);
    g.say('Ben', 'still there?');
    expect(rows().at(-1)!.textContent).toContain('still there?');
    seen.keys(430);
    field().blur();
    expect([box(), find('.chat').classList.contains('is-lifted')]).toEqual([before, false]);
    // The next time it goes where the keys were.
    tap(field());
    expect(box()[0] + box()[1]).toBe(169);
    // It never came: there are real keys before her.
    g.pass(1.2);
    expect([box(), find('.chat').classList.contains('is-lifted')]).toEqual([before, false]);
  });

  it('is over with a tap on the game, with the menu, or with the chat put away', () => {
    game();
    for (const away of [() => app.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })), () => find('.hud-menu').click(), () => button().click()]) {
      if (find('.chat').hidden) button().click();
      tap(field());
      expect(document.activeElement).toBe(field());
      away();
      expect(document.activeElement).not.toBe(field());
      if (!find('.panel').hidden) find('.panel-resume').click();
    }
  });

  it('offers whom she may mean while she writes an @, and writes the name for her', () => {
    game();
    button().click();
    tap(field());
    write('look, @');
    const offers = (): string[] => (find('.chat-offers').hidden ? [] : [...find('.chat-offers').children].map((c) => c.textContent!));
    // Not herself.
    expect(offers()).toEqual(['@Ben', '@Cleo Lee', '@all']);
    write('look, @cl');
    expect(offers()).toEqual(['@Cleo Lee']);
    (find('.chat-offers').firstElementChild as HTMLElement).click();
    expect([field().value, field().selectionStart, offers()]).toEqual(['look, @Cleo Lee ', 16, []]);
    write('look, nobody');
    expect(offers()).toEqual([]);
  });
});

describe('with a keyboard before her', () => {
  it('Enter opens it ready to write and sends, Escape puts it away, and no letter reaches the ant', () => {
    const g = game();
    key('KeyW');
    expect(g.controls.read(0.1).moveY).toBe(1);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
    expect(key('Enter').defaultPrevented).toBe(true);
    expect([find('.chat').hidden, document.activeElement === field()]).toEqual([false, true]);
    for (const code of ['KeyW', 'KeyB', 'Space', 'KeyM', 'Tab', 'Digit1', 'KeyT']) expect(key(code, field()).defaultPrevented, code).toBe(false);
    const f = g.controls.read(0.1);
    expect([f.moveX, f.moveY, f.jump, f.fly, f.switchView]).toEqual([0, 0, false, false, false]);
    expect(find('.panel').hidden).toBe(true);
    write('hello');
    send();
    expect([g.sent, document.activeElement === field()]).toEqual([['hello'], true]);
    key('Escape', field());
    expect([find('.chat').hidden, find('.panel').hidden, document.activeElement === field()]).toEqual([true, true, false]);
    // And Enter with nothing written takes her back as well.
    key('Enter');
    send();
    expect(find('.chat').hidden).toBe(true);
    // Only the next Escape is for the menu.
    button().click();
    key('Escape');
    expect([find('.chat').hidden, find('.panel').hidden]).toEqual([true, true]);
    key('Escape');
    expect(find('.panel').hidden).toBe(false);
    key('Enter');
    expect(find('.chat').hidden).toBe(true);
  });
  it('a key that was down before she wrote is let go of', () => {
    const g = game();
    key('KeyW');
    key('Enter');
    field().dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true }));
    expect(g.controls.read(0.1).moveY).toBe(0);
  });
  it('has the key where all the others are, and whoever has given Enter to something else keeps that', () => {
    expect(new PlayerKeys().actionOf('Enter')).toBe('chat');
    localStorage.setItem('dominion.keys', JSON.stringify({ act: ['Enter'] }));
    const keys = new PlayerKeys();
    expect([keys.actionOf('Enter'), keys.now.chat]).toEqual(['act', []]);
  });
});

describe('the small messages at the top', () => {
  it('are none to begin with, those for her or all of them if she wants that, and never what she said or who came', () => {
    const g = game(), said = (): void => {
      g.say('Ben', 'one');
      g.say('Anna', '@all mine');
      g.say('', 'Cleo Lee left', { from: 'room' });
      g.say('Ben', '@Anna two');
      g.pass();
    };
    said();
    expect(toasts()).toEqual([]);
    g.mine.change({ chatNotice: 'mentions' });
    said();
    expect(toasts()).toEqual(['Ben@Anna two']);
    expect(find('.chat-toast').classList.contains('is-hers')).toBe(true);
    g.pass(6);
    g.mine.change({ chatNotice: 'all' });
    said();
    expect(toasts()).toEqual(['Benone', 'Ben@Anna two']);
    // The number has counted all along.
    expect(badge()).toBe('6');
  });
  it('are gone after a few seconds, never more than two, and a tap opens the chat, where there are none', () => {
    const g = game();
    g.mine.change({ chatNotice: 'all' });
    for (const text of ['1', '2', '3']) g.say('Ben', text);
    expect(toasts()).toEqual(['Ben2', 'Ben3']);
    g.pass(4.5);
    expect(toasts()).toHaveLength(2);
    // While she is in the menu nobody can read them, and they wait.
    find('.hud-menu').click();
    g.pass(10);
    expect(toasts()).toHaveLength(2);
    find('.panel-resume').click();
    g.pass(1);
    expect(toasts()).toEqual([]);
    g.say('Ben', '4');
    find('.chat-toast').click();
    expect([find('.chat').hidden, toasts()]).toEqual([false, []]);
    g.say('Ben', '5');
    expect(toasts()).toEqual([]);
  });
  it('are only for what is said now, and not for what was said before she came', () => {
    const g = game();
    g.mine.change({ chatNotice: 'all' });
    g.talk.hear([{ no: 900, at: NOON, from: 'game', who: 'a2', name: 'Ben', color: '', text: 'earlier' }], true);
    expect(toasts()).toEqual([]);
  });
});

describe('what she can set', () => {
  it('is on a page of its own in the settings, hers alone, and put back with Reset', () => {
    const g = game();
    find('.hud-menu').click();
    find('.panel-settings').click();
    (ui.querySelector('#tab-chat') as HTMLElement).click();
    const page = find('.set-chat'), names = [...page.querySelectorAll('.set-name > span')].map((s) => s.textContent);
    expect(names).toEqual(['Chat button', 'Time stamps', 'Chat notifications', 'Who comes and goes']);
    const checked = (): (string | null)[] => [...page.querySelectorAll('[aria-checked]')].map((b) => b.getAttribute('aria-checked'));
    expect(checked()).toEqual(['true', 'true', 'true', 'false', 'false', 'true']);
    expect([...page.querySelectorAll('[data-choice]')].map((b) => b.textContent)).toEqual(['Off', 'Only when I’m mentioned', 'Every message']);
    for (const b of page.querySelectorAll<HTMLElement>('.panel-switch, [data-choice="all"]')) b.click();
    expect(g.mine.now).toMatchObject({ chatButton: false, chatTimes: false, chatNotice: 'all', chatComings: false });
    expect(button().hidden).toBe(true);
    expect(new MineBox().now).toMatchObject({ chatButton: false, chatNotice: 'all' });
    find('.set-reset').click();
    expect(g.mine.now).toEqual(MY_DEFAULTS);
    expect(button().hidden).toBe(false);
  });
  it('is as it should be for whoever had settings from before, and rubbish changes nothing', () => {
    expect(readMine({ blur: false })).toEqual({ ...MY_DEFAULTS, blur: false });
    expect(readMine({ chatButton: 'no', chatTimes: 0, chatNotice: 'loud', chatComings: null })).toEqual(MY_DEFAULTS);
    expect(MY_DEFAULTS).toMatchObject({ chatButton: true, chatTimes: true, chatNotice: 'off', chatComings: true });
  });
});

describe('in Edit controls', () => {
  const arrange = (g: Game): void => {
    find('.hud-menu').click();
    find('.panel-settings').click();
    find('.set-arrange').click();
    g.controls.read(0.1);
  };
  const outline = (): HTMLElement => find('[data-item="chat"]');
  it('is a piece like the others, also in a world of her own, moved, sized and faded, and kept', () => {
    const g = game({ alone: true });
    localStorage.setItem('dominion.arrange', JSON.stringify({ grid: false, examples: false }));
    arrange(g);
    expect([button().hidden, button().classList.contains('is-absent'), outline().hidden, outline().textContent]).toEqual([false, true, false, 'Chat']);
    (find('[data-way="examples"]')).click();
    expect([button().classList.contains('is-absent'), badge()]).toEqual([false, '3']);
    g.layout.put('chat', { x: 300, y: 200 }, 1.5);
    g.layout.change('chat', { opacity: 0.5 });
    g.layout.keep();
    expect(button().style.transform).toContain('scale(1.5)');
    expect(button().style.getPropertyValue('--see')).toBe('0.5');
    const again = new LayoutBox();
    expect([again.point('chat'), again.get('chat')!.size, again.look('chat')]).toEqual([{ x: expect.closeTo(300, 5), y: expect.closeTo(200, 5) }, 1.5, { opacity: 0.5 }]);
    const text = g.layout.text('Mine');
    expect(parseDesign(text)!.both.chat).toMatchObject({ size: 1.5 });
    find('.arrange-done').click();
    expect(button().hidden).toBe(true);
  });
  it('isn’t there when she has put it away, and the chat closes for it', () => {
    const g = game();
    button().click();
    arrange(g);
    expect(find('.chat').hidden).toBe(true);
    g.mine.change({ chatButton: false });
    expect(button().hidden).toBe(true);
  });
  it('a layout from before it is worn as it was, and only what she changes from now on is written down', () => {
    const old = { dominionHud: 3, name: 'Mine', free: true, both: { map: { from: 'left top', x: 80, y: 120, size: 1 } }, ground: {}, air: {} };
    localStorage.setItem('dominion.hud', JSON.stringify(old));
    const layout = new LayoutBox(), g = game({ layout });
    expect(JSON.parse(localStorage.getItem('dominion.hud')!)).toEqual(old);
    expect(designText(layout.now())).not.toContain('chat');
    const free = layout.point('chat')!, map = layout.point('map')!;
    expect(Math.abs(free.x - map.x) > 65 + 19 || Math.abs(free.y - map.y) > 52 + 19).toBe(true);
    // As soon as she moves something with it before her eyes it stays where she sees it.
    layout.put('view', free, 1);
    expect(layout.point('chat')).toEqual({ x: expect.closeTo(free.x, 5), y: expect.closeTo(free.y, 5) });
    layout.keep();
    g.pass();
    expect(new LayoutBox().point('chat')).toEqual({ x: expect.closeTo(free.x, 5), y: expect.closeTo(free.y, 5) });
    layout.reset();
    expect(layout.now()).toEqual({ name: '', both: {}, ground: {}, air: {} });
  });
});

describe('where the panel stands', () => {
  const room = (left: number, top: number, wide: number, high: number): Room => ({ left, top, right: left + wide, bottom: top + high });
  const PLUS: ChatRoom = { glass: { wide: 932, high: 430 }, camera: 48, button: room(10, 91, 38, 38), portrait: room(15, 8, 162, 48), stick: room(20, 280, 126, 126), low: [room(188, 385, 128, 23), room(318, 383, 388, 34), room(361, 363, 302, 18), room(391, 302, 241, 59)] };
  const SMALL: ChatRoom = { glass: { wide: 667, high: 375 }, camera: 0, button: room(10, 85, 38, 38), portrait: room(10, 5, 162, 48), stick: room(23, 206, 125, 125), low: [room(55, 330, 128, 23), room(139, 328, 388, 34), room(182, 308, 302, 18), room(213, 262, 241, 44)] };
  const covers = (a: Room, b: Room): boolean => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  it('is beside its button and under her portrait, and she can walk with it open', () => {
    const at = chatRoom(PLUS);
    for (const piece of [PLUS.button!, PLUS.portrait!, PLUS.stick!, ...PLUS.low]) expect(covers(at, piece)).toBe(false);
    expect([at.left, at.top, Math.round(at.right - at.left), at.bottom]).toEqual([53, 61, 345, 275]);
    // Her ant is in the middle of the picture, and stays to be seen.
    expect(at.right).toBeLessThan(932 / 2 - 40);
  });
  it('leaves the middle of the stick on a small phone, and has room for some lines all the same', () => {
    const at = chatRoom(SMALL);
    for (const piece of [SMALL.button!, SMALL.portrait!, ...SMALL.low]) expect(covers(at, piece)).toBe(false);
    expect(at.bottom).toBeLessThan(206 + 125 / 2 - 22);
    expect(at.bottom - at.top).toBeGreaterThanOrEqual(176);
    expect(at.right).toBeLessThan(667 / 2);
  });
  it('is on the glass wherever she has put things, and keeps out from under the camera', () => {
    expect(chatRoom({ ...PLUS, button: null, portrait: null, stick: null, low: [] })).toEqual({ left: 53, top: 10, right: expect.closeTo(397.84, 1), bottom: 420 });
    expect(chatRoom({ ...PLUS, camera: 0, button: room(600, 200, 38, 38) }).left).toBe(10);
    const tablet = chatRoom({ ...PLUS, glass: { wide: 1376, high: 1032 }, stick: room(20, 880, 126, 126), low: [] });
    expect([tablet.right - tablet.left, tablet.bottom - tablet.top]).toEqual([372, 430]);
  });
  it('over the keys is as high as there is room for between them and her portrait', () => {
    expect(overKeys(chatRoom(PLUS), 0, 172)).toMatchObject({ top: 61, bottom: 169 });
    expect(overKeys(chatRoom(PLUS), 0, 260)).toMatchObject({ top: 135, bottom: 257 });
    expect(overKeys(chatRoom(SMALL), 0, 131)).toMatchObject({ top: 42, bottom: 128 });
    expect(overKeys(chatRoom(SMALL), 0, 80)).toMatchObject({ top: 3, bottom: 77 });
  });
  it('has what comes up at the top in the middle beside it, no wider than there is room', () => {
    const map = room(793, 65, 130, 105), quests = room(628, 16, 149, 26), lesson = room(628, 46, 149, 60), round = [map, quests, PLUS.button!, PLUS.portrait!, PLUS.stick!, ...PLUS.low];
    const beside = (at: Room, wide: number, others: readonly Room[]) => besideChat(at, { wide }, 175, others)!;
    expect(beside(chatRoom(PLUS), 932, round)).toEqual({ left: expect.closeTo(402.84, 1), wide: 350 });
    const narrow = beside(chatRoom(PLUS), 932, [...round, lesson]);
    expect(narrow.left + narrow.wide).toBe(623);
    // The line of her quests is under the map on a small phone, and so low that it would be under a longer one.
    const small = beside(chatRoom(SMALL), 667, [room(528, 41, 130, 105), room(488, 154, 172, 26), ...SMALL.low]);
    expect([small.left, small.left + small.wide]).toEqual([320, 483]);
    // Where it doesn't reach the chat it stays where it is, and where there is no room for it as well.
    expect(besideChat(chatRoom({ ...PLUS, glass: { wide: 1376, high: 1032 } }), { wide: 1376 }, 175, [])).toBeNull();
    expect(besideChat(chatRoom(PLUS), { wide: 932 }, 175, [room(540, 70, 200, 40)])).toBeNull();
    // And so it is on the page, for as long as the chat is open.
    const g = game();
    expect(g.hud.element.classList.contains('has-chat')).toBe(false);
    button().click();
    expect(g.hud.element.classList.contains('has-chat')).toBe(true);
    expect(parseFloat(g.hud.element.style.getPropertyValue('--beside'))).toBeGreaterThan(300);
    button().click();
    expect([g.hud.element.classList.contains('has-chat'), g.hud.element.style.getPropertyValue('--beside')]).toEqual([false, '']);
  });
});
