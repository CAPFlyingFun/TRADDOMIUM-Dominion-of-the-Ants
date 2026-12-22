/**
 * THE ON-SCREEN INFORMATION while playing: compass, place and clock at the top,
 * speed and stamina at the bottom, and words only when something needs saying.
 *
 * `update` is called every frame and compares before it writes. What moves (the
 * compass, the stamina bar) moves by `transform`, which costs no layout.
 */
import './controls.css';
import type { AntBody } from '../ants/body';
import { ANT_KINDS } from '../ants/kinds';
import { levelAt } from '../ants/paces';
import { MineBox } from '../mine';
import type { LinkState, LinkStatus } from '../net/link';
import type { SettingsBox } from '../settings';
import { cockpit } from './cockpit';
import { LayoutBox } from './layout';
import { LayoutEditor } from './LayoutEditor';
import { Panel } from './Panel';

export interface HudFrame {
  readonly body: AntBody;
  readonly topSpeed: number;
  /** Such as `BJ22-b5`. */
  readonly place: string;
  readonly clock: string;
  readonly link: LinkStatus;
  readonly fps: number;
  readonly loadingSquares: number;
}

export interface HudOptions {
  readonly settings: SettingsBox;
  /** What this player set for herself. */
  readonly mine?: MineBox;
  /** Where she put the controls. */
  readonly layout?: LayoutBox;
  /** Send a change to the world. In a room, only its creator's changes stick. */
  readonly changeSetting: (id: string, value: number) => void;
  readonly onLeave: () => void;
  readonly version: string;
}

/** Points of compass strip to a degree. */
const STRIP = 1.9;
/** Frames between two readings of numbers that flicker: ten a second, and two. */
const SOON = 6;
const SELDOM = 30;
/** Milliseconds of loading before it is worth a word, and how long a refused move is talked about. */
const LOADING_AFTER = 2000;
const REFUSED_FOR = 4000;

/** What to say about the connection, or '' when there is nothing to say. Pure. */
export function linkWords(state: LinkState): string {
  switch (state) {
    case 'connecting': return 'Joining the room';
    case 'reconnecting': return 'Connection lost. Trying to get back in.';
    case 'full': return 'This room is full. Leave from the menu and try another.';
    case 'failed': return 'Can’t reach the room. Leave from the menu and try again.';
    case 'left': return 'You’re no longer in this room. Leave from the menu to go back.';
    default: return '';
  }
}

/** An element that is only written to when its text or its presence changes. */
class Line {
  private words = '';

  constructor(readonly element: HTMLElement) {
    element.hidden = true;
  }

  say(words: string): void {
    if (words === this.words) return;
    this.words = words;
    if (words !== '') this.element.textContent = words;
    this.element.hidden = words === '';
  }

  /** Something to see while the controls are arranged. `null`: whatever was last said. */
  sample(words: string | null): void {
    this.element.textContent = words ?? this.words;
    this.element.hidden = words === null && this.words === '';
  }
}

export class Hud {
  readonly element = document.createElement('div');
  private readonly panel: Panel;
  private readonly strip: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly breath: HTMLElement;
  private readonly place: Line;
  private readonly speed: Line;
  private readonly alert: Line;
  private readonly people: Line;
  private readonly loading: Line;
  private readonly test: Line;
  private readonly tired: Line;

  private frames = 0;
  private stripAt = NaN;
  private barAt = NaN;
  private breathing = '';
  private placeShown = '';
  private clockShown = '';
  private playersShown = 0;
  private loadingSince: number | null = null;
  private refused = 0;
  private refusedUntil = 0;
  /** Her speed with the jolts of every pebble taken out, cm/s. */
  private steady = 0;
  private readonly layout: LayoutBox;
  private readonly off: (() => void)[] = [];
  private editor: LayoutEditor | null = null;

  constructor(private readonly options: HudOptions) {
    const { element } = this;
    element.className = 'hud';
    element.innerHTML = `
      <div class="hud-top">
        <div class="hud-compass" aria-hidden="true"><div class="hud-strip">${stripMarks()}</div></div>
        <div class="hud-place"></div>
        <div class="hud-alert" role="status"></div>
      </div>
      <div class="hud-side">
        <div class="hud-people"></div>
        <div class="hud-loading"></div>
        <div class="hud-test"></div>
      </div>
      <div class="hud-foot">
        <div class="hud-breath"><span class="hud-tired"></span><div class="hud-track"><div class="hud-bar"></div></div></div>
        <div class="hud-speed"></div>
      </div>
      <button type="button" class="hud-menu" aria-label="Menu"><svg viewBox="0 0 20 14" aria-hidden="true"><path d="M2 2h16M2 7h16M2 12h16"/></svg></button>`;
    const find = (name: string): HTMLElement => element.querySelector(`.hud-${name}`) as HTMLElement;
    this.strip = find('strip');
    this.bar = find('bar');
    this.breath = find('breath');
    this.place = new Line(find('place'));
    this.speed = new Line(find('speed'));
    this.alert = new Line(find('alert'));
    this.people = new Line(find('people'));
    this.loading = new Line(find('loading'));
    this.test = new Line(find('test'));
    this.tired = new Line(find('tired'));
    this.panel = new Panel({
      settings: options.settings, mine: options.mine ?? new MineBox(), changeSetting: options.changeSetting, onLeave: options.onLeave, version: options.version,
      onOpen: (open) => {
        cockpit.panelOpen = open;
        element.classList.toggle('is-open', open);
      },
      onArrange: () => this.arrange(),
    });
    this.layout = options.layout ?? new LayoutBox();
    for (const [name, label] of [['compass', 'Compass'], ['place', 'Place and time'], ['alert', 'Messages'], ['side', 'Loading, players and test info'], ['breath', 'Stamina'], ['speed', 'Speed'], ['menu', 'Menu']]) {
      this.off.push(this.layout.track({ id: name, label, element: find(name) }));
    }
    element.append(this.panel.element);
    const menu = find('menu');
    menu.addEventListener('click', () => {
      // Or a later press of Space on a keyboard would press it again.
      menu.blur();
      this.panel.open();
    });
    // A tap makes no click of its own while the other thumb is still on the glass.
    element.addEventListener('touchend', (e) => {
      const button = (e.target as Element).closest('button');
      // Not cancelable: that finger was scrolling the panel.
      if (e.touches.length === 0 || button === null || !e.cancelable) return;
      const { clientX: x, clientY: y } = e.changedTouches[0];
      const box = button.getBoundingClientRect();
      if (x < box.left || x > box.right || y < box.top || y > box.bottom) return;
      e.preventDefault();
      button.click();
    }, { passive: false });
    window.addEventListener('keydown', this.onKey);
  }

  update(f: HudFrame): void {
    // What shows is only there to be moved.
    if (cockpit.editing) return;
    const { body, link } = f;
    const now = performance.now();
    cockpit.flies = ANT_KINDS[body.kind].flies;
    cockpit.airborne = body.mode === 'air';
    cockpit.spent = body.spent;
    const soon = this.frames % SOON === 0;
    const seldom = this.frames % SELDOM === 0;
    this.frames++;

    if (!(Math.abs(cockpit.bearing - this.stripAt) < 0.25)) {
      this.stripAt = cockpit.bearing;
      const turn = ((this.stripAt % 360) + 360) % 360;
      this.strip.style.transform = `translateX(${(-turn * STRIP).toFixed(1)}px)`;
    }
    if (f.place !== this.placeShown || f.clock !== this.clockShown) {
      this.placeShown = f.place;
      this.clockShown = f.clock;
      this.place.say(`${f.place} · ${f.clock}`);
    }
    if (soon) {
      // Under 10 a whole number says too little: a creep is half a centimetre a second.
      this.speed.say(`${body.speed.toFixed(body.speed < 9.95 && body.speed > 0 ? 1 : 0)} cm/s`);
      this.steady += (body.speed - this.steady) * 0.6;
      const level = body.mode === 'air' ? 0 : levelAt(body.kind, this.steady, this.options.settings.now);
      // On the line between two paces it stays with the one it had.
      if (Math.abs(level - cockpit.going) > 0.58 || level < 0.5) cockpit.going = Math.round(level);
    }
    this.showBreath(body);

    if (link.refused > this.refused) this.refusedUntil = now + REFUSED_FOR;
    this.refused = link.refused;
    this.alert.say(linkWords(link.state) || (now < this.refusedUntil ? 'The room moved you back' : now < cockpit.noticeUntil ? cockpit.notice : ''));
    const players = link.state === 'online' ? link.players : 0;
    if (players !== this.playersShown) {
      this.playersShown = players;
      this.people.say(players === 0 ? '' : players === 1 ? 'Nobody else here yet' : `${players} players here`);
    }

    if (f.loadingSquares === 0) this.loadingSince = null;
    else this.loadingSince ??= now;
    this.loading.say(this.loadingSince !== null && now - this.loadingSince > LOADING_AFTER ? 'Loading land nearby' : '');

    if (!this.panel.testInfo) this.test.say('');
    else if (seldom) {
      const room = link.roundTripMs === null ? '' : `\n${link.roundTripMs.toFixed(0)} ms to the room\n${link.refused} moves refused`;
      this.test.say(`${f.fps.toFixed(0)} frames a second\n${f.loadingSquares} squares loading${room}`);
    }
  }

  /** Shown only while there is something to know: she is getting tired, or has run herself out. */
  private showBreath(body: AntBody): void {
    const state = body.spent ? 'spent' : body.stamina < 0.995 ? 'low' : '';
    if (state !== this.breathing) {
      this.breathing = state;
      this.breath.classList.toggle('is-shown', state !== '');
      this.breath.classList.toggle('is-spent', state === 'spent');
      this.tired.say(state === 'spent' ? 'Out of breath' : '');
    }
    if (!(Math.abs(body.stamina - this.barAt) < 0.004)) {
      this.barAt = body.stamina;
      this.bar.style.transform = `scaleX(${Math.min(1, Math.max(0, body.stamina)).toFixed(3)})`;
    }
  }

  /** The menu makes way, and everything that can be moved shows, with something in it. */
  private arrange(): void {
    if (this.editor !== null) return;
    this.dressForMoving(true);
    this.editor = new LayoutEditor(this.layout, () => this.arranged());
    this.element.append(this.editor.element);
    this.editor.open();
  }

  /** Done: back into the game. */
  private arranged(): void {
    this.editor?.dispose();
    this.editor = null;
    this.dressForMoving(false);
    this.panel.close();
  }

  private dressForMoving(on: boolean): void {
    cockpit.editing = on;
    this.layout.refresh();
    this.element.classList.toggle('is-arranging', on);
    this.alert.sample(on ? 'Messages show here' : null);
    this.loading.sample(on ? 'Loading land nearby' : null);
    this.tired.sample(on ? 'Out of breath' : null);
    this.speed.sample(on ? '10 cm/s' : null);
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.code !== 'Escape' || e.repeat) return;
    if (this.editor !== null) this.arranged();
    else this.panel.toggle();
  };

  dispose(): void {
    window.removeEventListener('keydown', this.onKey);
    this.editor?.dispose();
    for (const off of this.off) off();
    this.panel.dispose();
    cockpit.panelOpen = cockpit.editing = false;
    this.element.remove();
  }
}

/** Marks for a turn and a half, so the strip never shows its end. */
function stripMarks(): string {
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  let out = '';
  for (let d = -90; d <= 450; d += 15) {
    const name = d % 45 === 0 ? names[(((d / 45) % 8) + 8) % 8] : '';
    const kind = name === '' ? 'tick' : name.length === 1 ? 'main' : 'half';
    out += `<i class="hud-${kind}" style="left:${(d * STRIP).toFixed(1)}px">${name}</i>`;
  }
  return out;
}
