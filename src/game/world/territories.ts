/**
 * WHICH PARTS OF THE ISLAND ARE AWAKE.
 *
 *   awake    a player is in it. Everything is simulated fully.
 *   drowsy   next door to a player. Simple steps, ready before you arrive.
 *   asleep   nobody near. Only numbers, caught up when somebody comes.
 *
 * The host keeps one `Territories` and steps it with the players and the world
 * clock. It answers with what changed, and says how long a place slept when it
 * wakes, so whatever lives there can be caught up.
 *
 * GOING UP IS AT ONCE, GOING DOWN WAITS. A territory falls back only when it has
 * had nothing to hold it for `HOLD_MS`, so an ant pacing over a border doesn't
 * put two territories to sleep and wake them with every step.
 *
 * Pure. The host runs it.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { TERRITORIES_ACROSS, territoriesAround, territoryAt, territoryKey, territoryKeyAt } from './grid';

export type TerritoryState = 'awake' | 'drowsy' | 'asleep';

/** How long a territory stays up after the last player leaves it, or leaves its neighbourhood. */
export const HOLD_MS = 5_000;

/** A player, as far as this file cares. The host's own player objects will do. */
export interface Visitor {
  readonly id: string;
  readonly at: WorldPoint;
}

/** One territory that isn't asleep. */
export interface UpTerritory {
  /** `grid.territoryFromKey` turns it back into a place. */
  readonly key: number;
  readonly state: 'awake' | 'drowsy';
  /** Who is inside it this moment. Empty while it is drowsy, or only held awake. */
  readonly players: readonly string[];
}

export interface TerritoryChange {
  readonly key: number;
  readonly from: TerritoryState;
  readonly to: TerritoryState;
  /**
   * Milliseconds of world time it had slept, when it wakes from `asleep`; 0 for
   * every other change. A place nobody has ever been near has slept since the
   * world began.
   */
  readonly sleptMs: number;
}

interface Up {
  readonly key: number;
  state: 'awake' | 'drowsy';
  readonly players: string[];
  /** Is a player inside it, or next door to it (or inside), as of the last count? */
  near: boolean;
  /** Until when it stays awake, and up at all, with nobody there. */
  awakeUntil: number;
  upUntil: number;
}

const NOBODY: readonly string[] = Object.freeze([]);
const NOTHING: readonly TerritoryChange[] = Object.freeze([]);

export class Territories {
  private readonly upNow = new Map<number, Up>();
  /** World time at which each visited territory last fell asleep. */
  private readonly asleepSince = new Map<number, number>();
  /** Territories `count` just brought up from sleep, until `settle` has reported them. */
  private readonly fresh = new Set<number>();
  /** Who was where at the last step, in the order given. */
  private readonly ids: string[] = [];
  private readonly keys: number[] = [];
  private clock = 0;
  /** When the next hold runs out. */
  private due = Infinity;

  /** Every territory that is awake or drowsy, by key. Live: read it, don't keep it. */
  get up(): ReadonlyMap<number, UpTerritory> {
    return this.upNow;
  }

  stateOf(key: number): TerritoryState {
    return this.upNow.get(key)?.state ?? 'asleep';
  }

  /** Who is in a territory right now. Live: count it or read it, don't keep it. */
  playersIn(key: number): readonly string[] {
    return this.upNow.get(key)?.players ?? NOBODY;
  }

  /**
   * Bring every territory up to date. Call it as often as the host ticks: while
   * nobody crosses a border it compares two numbers a player and returns.
   *
   * @param worldMs milliseconds since the world began. Never runs backwards here, whatever it is given.
   * @returns what changed since the last step.
   */
  step(players: readonly Visitor[], worldMs: number): readonly TerritoryChange[] {
    if (worldMs > this.clock) this.clock = worldMs;
    const moved = this.follow(players);
    if (moved) this.count();
    return moved || this.clock >= this.due ? this.settle() : NOTHING;
  }

  /** Note where everyone is. True if anybody came, went, or crossed a border. */
  private follow(players: readonly Visitor[]): boolean {
    let moved = false;
    let n = 0;
    for (const player of players) {
      const key = territoryKeyAt(player.at);
      // A position that isn't a number is nowhere.
      if (!(key >= 0)) continue;
      if (this.keys[n] !== key || this.ids[n] !== player.id) moved = true;
      this.keys[n] = key;
      this.ids[n] = player.id;
      n += 1;
    }
    if (this.keys.length !== n) moved = true;
    this.keys.length = n;
    this.ids.length = n;
    return moved;
  }

  /** Count again who holds what up. Anything let go of starts its hold now. */
  private count(): void {
    for (const t of this.upNow.values()) {
      if (t.players.length > 0) t.awakeUntil = this.clock + HOLD_MS;
      if (t.near) t.upUntil = this.clock + HOLD_MS;
      t.players.length = 0;
      t.near = false;
    }
    for (let i = 0; i < this.keys.length; i += 1) {
      const key = this.keys[i];
      const tx = key % TERRITORIES_ACROSS;
      const tz = (key - tx) / TERRITORIES_ACROSS;
      for (let z = Math.max(0, tz - 1); z <= Math.min(TERRITORIES_ACROSS - 1, tz + 1); z += 1) {
        for (let x = Math.max(0, tx - 1); x <= Math.min(TERRITORIES_ACROSS - 1, tx + 1); x += 1) {
          this.reach(z * TERRITORIES_ACROSS + x).near = true;
        }
      }
      this.reach(key).players.push(this.ids[i]);
    }
  }

  private reach(key: number): Up {
    let t = this.upNow.get(key);
    if (t === undefined) {
      // `settle` runs next and gives it its real state and its change.
      t = { key, state: 'drowsy', players: [], near: false, awakeUntil: -1, upUntil: -1 };
      this.upNow.set(key, t);
      this.fresh.add(key);
    }
    return t;
  }

  /** Give every territory that is up the state it now deserves. */
  private settle(): readonly TerritoryChange[] {
    let changes: TerritoryChange[] | null = null;
    this.due = Infinity;
    for (const t of this.upNow.values()) {
      const from = this.fresh.has(t.key) ? 'asleep' : t.state;
      const inside = t.players.length > 0;
      const to = inside || this.clock < t.awakeUntil ? 'awake' : t.near || this.clock < t.upUntil ? 'drowsy' : 'asleep';
      if (!inside && to === 'awake') this.due = Math.min(this.due, t.awakeUntil);
      if (!t.near && to !== 'asleep') this.due = Math.min(this.due, t.upUntil);
      if (to === from) continue;
      changes ??= [];
      changes.push({ key: t.key, from, to, sleptMs: from === 'asleep' ? this.clock - (this.asleepSince.get(t.key) ?? 0) : 0 });
      if (to === 'asleep') {
        this.upNow.delete(t.key);
        this.asleepSince.set(t.key, this.clock);
      } else {
        t.state = to;
        this.asleepSince.delete(t.key);
      }
    }
    this.fresh.clear();
    return changes ?? NOTHING;
  }
}

/** The states these positions would give with no history and no hold. */
export function territoryStates(players: readonly WorldPoint[]): Map<number, TerritoryState> {
  const out = new Map<number, TerritoryState>();
  for (const at of players) for (const t of territoriesAround(territoryAt(at), 1)) out.set(territoryKey(t), 'drowsy');
  for (const at of players) out.set(territoryKey(territoryAt(at)), 'awake');
  return out;
}
