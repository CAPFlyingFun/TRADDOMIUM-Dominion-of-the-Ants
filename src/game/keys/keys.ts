/**
 * WHICH KEY DOES WHAT, kept on this device (`contract.ts` says what for). What they are to begin with is `data/keys.json`: every key that did something
 * before there was a choice still does it.
 *
 * One key does one thing. Escape is the menu's and nobody else's, so that there is always a way to these settings.
 *
 * What is read may be rubbish, or from a version that knew other actions: one that isn't in it has the keys it begins with, but for those that have
 * been given to something else since.
 */
import first from '../data/keys.json';
import pad from '../data/pad.json';
import { ACTION_IDS, type ActionId, type KeyCode, type KeysBox } from './contract';

type Keys = Readonly<Record<ActionId, readonly KeyCode[]>>;

export const FIRST_KEYS: Keys = Object.freeze(first as Record<ActionId, readonly KeyCode[]>);
/** Nobody can take it from the menu. */
const MENU = 'Escape';
/** The most keys one action has. */
const MOST = 2;

export const isAction = (value: unknown): value is ActionId => (ACTION_IDS as readonly unknown[]).includes(value);
/** As the browser names them, and as `contract.ts` does what isn't a key. What a phone can't name it calls `Unidentified`. */
export const isKeyCode = (value: unknown): value is KeyCode => typeof value === 'string' && /^[A-Z][A-Za-z0-9]{0,30}$/.test(value) && value !== 'Unidentified';

/** What a controller's button does. It can't be changed yet. */
const padAction = (key: KeyCode): ActionId | null => {
  const does = /^Pad\d+$/.test(key) ? pad.buttons[Number(key.slice(3))] : undefined;
  return isAction(does) ? does : null;
};

/** Anything at all turned into keys that are safe to use. Pure. */
export function readKeys(raw: unknown): Keys {
  const from = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}, taken = new Set<KeyCode>([MENU]), out = {} as Record<ActionId, readonly KeyCode[]>;
  const take = (keys: readonly unknown[]): readonly KeyCode[] => {
    const own: KeyCode[] = [];
    for (const key of keys) if (isKeyCode(key) && !taken.has(key) && own.length < MOST) {
      taken.add(key);
      own.push(key);
    }
    return Object.freeze(own);
  };
  const told = (id: ActionId): unknown => (Object.hasOwn(from, id) ? from[id] : undefined);
  for (const id of ACTION_IDS) {
    const keys = told(id);
    if (Array.isArray(keys)) out[id] = take(keys);
  }
  for (const id of ACTION_IDS) out[id] ??= take(FIRST_KEYS[id]);
  out.menu = Object.freeze([MENU, ...out.menu].slice(0, MOST));
  return Object.freeze(out);
}

const WORDS: Readonly<Record<string, string>> = {
  ArrowUp: 'Up arrow', ArrowDown: 'Down arrow', ArrowLeft: 'Left arrow', ArrowRight: 'Right arrow', Escape: 'Esc',
  Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', WheelUp: 'Wheel up', WheelDown: 'Wheel down',
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: '’', Backquote: '`', Comma: ',', Period: '.', Slash: '/',
  NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .', NumpadEnter: 'Num Enter',
};

/** What is written on a key: `H`, `Space`, `Left Shift`. Pure. */
export function keyWords(key: KeyCode): string {
  const own = WORDS[key] ?? /^(?:Key|Digit)([A-Z0-9])$/.exec(key)?.[1];
  if (own !== undefined) return own;
  if (/^Pad\d+$/.test(key)) return pad.names[Number(key.slice(3))] ?? `Button ${Number(key.slice(3)) + 1}`;
  const side = /^(Shift|Control|Alt|Meta)(Left|Right)$/.exec(key);
  if (side !== null) return `${side[2]} ${{ Shift: 'Shift', Control: 'Ctrl', Alt: 'Alt', Meta: 'Cmd' }[side[1]] ?? side[1]}`;
  return key.replace(/^Numpad/, 'Num ').replace(/([a-z])(?=[A-Z])/g, '$1 ');
}

/** And what they were kept under until v3.0.119, with one for Grip. That is only read, so that an older version of the game still finds its own. */
const KEY = 'dominion.keys.2', BEFORE = 'dominion.keys';

export class PlayerKeys implements KeysBox {
  private value: Keys;
  /** Which action has it, worked out once for each change: every key that is pressed asks. */
  private byKey = new Map<KeyCode, ActionId>();
  private readonly listeners = new Set<() => void>();

  constructor() {
    let kept: unknown = null, before: unknown = null;
    try {
      kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as unknown;
      if (kept === null) before = JSON.parse(localStorage.getItem(BEFORE) ?? 'null') as unknown;
    } catch {
      // Storage can be off or holding rubbish.
    }
    this.value = this.know(readKeys(kept ?? before));
    if (before !== null) this.write();
  }

  get now(): Keys {
    return this.value;
  }

  bind(action: ActionId, nth: 0 | 1, key: KeyCode | null): ActionId | null {
    if (key === MENU || (action === 'menu' && nth === 0) || (key !== null && !isKeyCode(key))) return null;
    const { value } = this, own = [...value[action]], had = key === null ? undefined : this.byKey.get(key);
    if (had === action) {
      // Its own other key: the two change places.
      if (own[nth] !== undefined && own[nth] !== key) this.keep({ ...value, [action]: own.reverse() });
      return null;
    }
    own.splice(nth, 1, ...(key === null ? [] : [key]));
    this.keep({ ...value, ...(had === undefined ? {} : { [had]: value[had].filter((k) => k !== key) }), [action]: own });
    return had ?? null;
  }

  actionOf(key: KeyCode): ActionId | null {
    return this.byKey.get(key) ?? padAction(key);
  }

  wordsFor(action: ActionId): string {
    const [key] = this.value[action];
    return key === undefined ? '' : keyWords(key);
  }

  reset(): void {
    this.keep(FIRST_KEYS);
  }

  onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  /** Only what differs is written down: what these begin with can still get better for everybody who left it alone. */
  private keep(next: Keys): void {
    this.value = this.know(readKeys(next));
    this.write();
    for (const cb of [...this.listeners]) cb();
  }

  private write(): void {
    const own = ACTION_IDS.filter((id) => this.value[id].join() !== FIRST_KEYS[id].join());
    try {
      // With nothing of her own there is nothing to write down, but that there is nothing, or what was kept before would be read again.
      if (own.length === 0 && localStorage.getItem(BEFORE) === null) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(own.map((id) => [id, this.value[id]]))));
    } catch {
      // It holds until the game is closed.
    }
  }

  private know(keys: Keys): Keys {
    this.byKey = new Map(ACTION_IDS.flatMap((id) => keys[id].map((key): [KeyCode, ActionId] => [key, id])));
    return keys;
  }
}
