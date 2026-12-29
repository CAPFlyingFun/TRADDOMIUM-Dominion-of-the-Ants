/**
 * SETTINGS → WORLD: every number in `settings.ts`, the same for everyone in the
 * world. Alone she may change them all; in a room only the player who made it
 * can. Those the game doesn't read yet are shown with their number and nothing
 * to move.
 */
import { terminalSpeed } from '../ants/aero';
import { SETTING_SPECS, type SettingGroup, type SettingsBox, type SettingSpec, type WorldSettings } from '../settings';
import { HOME } from '../wild/levels';
import { heading, saying, Slider, valueText } from './widgets';

/** Milliseconds between two changes sent while a slider is dragged, and how long the room has to agree. */
const SEND_EVERY = 90;
const ANSWER_WITHIN = 1500;
const GROUPS: readonly (readonly [SettingGroup, string])[] = [['speed', 'Speeds'], ['hop', 'Hopping'], ['fall', 'Falling'], ['wild', 'Wild animals'], ['world', 'The world']];

export class WorldPage {
  private readonly rows: Slider<SettingSpec>[] = [];
  private readonly still: { spec: SettingSpec; value: HTMLElement }[] = [];
  private readonly note = document.createElement('p');
  private readonly falls = saying('');
  private readonly off: () => void;
  /** Changes asked for and not yet seen to have happened. */
  private readonly asked = new Map<string, number>();
  private readonly unsent = new Map<string, number>();
  private sendTimer = 0;
  private answerTimer = 0;

  /** `only`: these and nothing else, for a place on another page. */
  constructor(into: HTMLElement, private readonly settings: SettingsBox, private readonly changeSetting: (id: string, value: number) => void, only?: readonly [SettingGroup, string]) {
    this.note.className = 'set-note';
    this.note.setAttribute('role', 'status');
    into.append(this.note);
    if (only === undefined) into.append(saying('The same for everyone in this world. In an online room, only the player who made it can change these.'));
    for (const [group, title] of only === undefined ? GROUPS : [only]) {
      into.append(heading(title));
      if (group === 'fall') into.append(this.falls);
      if (group === 'speed') into.append(saying('The soldier and the flyer are slower than the worker at every speed, by as much as they are at Rush.'));
      if (group === 'wild') into.append(saying(`The farther from a nest, the higher the levels go. The highest are ${HOME.wild} m or more away from all of them.`));
      for (const spec of SETTING_SPECS.filter((s) => s.live && s.group === group)) {
        const row = new Slider(spec, (value) => this.change(spec.id, value));
        this.rows.push(row);
        into.append(row.element);
      }
    }
    if (only === undefined) this.listLater(into);
    this.say('');
    this.sync(settings.now);
    this.off = settings.onChange((s) => this.sync(s));
  }

  private listLater(into: HTMLElement): void {
    into.append(heading('Not in the game yet'));
    const later = document.createElement('div');
    later.className = 'set-later';
    for (const spec of SETTING_SPECS.filter((s) => !s.live)) {
      const line = document.createElement('div'), value = document.createElement('span');
      line.append(spec.label, value);
      this.still.push({ spec, value });
      later.append(line);
    }
    into.append(later);
  }

  /** It is being turned to. */
  opened(): void {
    this.say('');
  }

  reset(): void {
    for (const row of this.rows) {
      row.show(row.spec.value);
      if (this.settings.now[row.spec.id] !== row.spec.value) this.change(row.spec.id, row.spec.value);
    }
  }

  dispose(): void {
    this.off();
    window.clearTimeout(this.sendTimer);
    window.clearTimeout(this.answerTimer);
  }

  private say(words: string): void {
    this.note.textContent = words;
    this.note.hidden = words === '';
  }

  /** A slider sends many numbers a second. Send the first at once, then the newest every so often. */
  private change(id: string, value: number): void {
    this.unsent.set(id, value);
    if (this.sendTimer === 0) this.send();
  }

  private readonly send = (): void => {
    this.sendTimer = 0;
    if (this.unsent.size === 0) return;
    this.sendTimer = window.setTimeout(this.send, SEND_EVERY);
    for (const [id, value] of [...this.unsent]) {
      this.unsent.delete(id);
      this.asked.set(id, value);
      this.changeSetting(id, value);
    }
    window.clearTimeout(this.answerTimer);
    this.answerTimer = window.setTimeout(this.giveUp, ANSWER_WITHIN);
  };

  /** The world's settings are the truth. A number still on its way there keeps its place under the thumb. */
  private sync(now: WorldSettings): void {
    for (const [id, value] of [...this.asked]) if (now[id as keyof WorldSettings] === value) this.asked.delete(id);
    if (this.asked.size === 0) this.say('');
    for (const row of this.rows) if (!this.asked.has(row.spec.id) && !this.unsent.has(row.spec.id)) row.show(now[row.spec.id]);
    for (const { spec, value } of this.still) value.textContent = valueText(spec, now[spec.id]);
    // Nobody sets how fast an ant falls. This is what the numbers below come to.
    const falls = (['worker', 'soldier', 'flyer'] as const).map((kind) => `${kind} ${terminalSpeed(kind, now).toFixed(1)}`);
    this.falls.textContent = `Falling flat out, m/s: ${falls.join(', ')}. It follows from the weight, drag and air below.`;
  }

  private readonly giveUp = (): void => {
    if (this.asked.size === 0) return;
    this.asked.clear();
    this.sync(this.settings.now);
    this.say('The room kept its own numbers. Only the player who made it can change them.');
  };
}
