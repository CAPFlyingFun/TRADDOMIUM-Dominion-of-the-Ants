/**
 * EVERY NUMBER JOSHUA MAY WANT TO CHANGE, in one place.
 *
 * Three layers, each overriding the one before:
 *   1. the defaults below
 *   2. the world's own settings, chosen when a world or room is created
 *   3. the test panel, live, while we tune
 *
 * Online, the ROOM's settings are sent to every phone when it joins
 * (`net/protocol.ts`, `welcome`). The host checks movement against the same
 * numbers, so nobody can run faster than the room allows.
 *
 * Game code never writes one of these numbers itself. It is handed a
 * `WorldSettings` and reads it fresh, because the test panel can change it.
 *
 * Pure: no three, no DOM. The server runs this file too.
 */

export interface WorldSettings {
  /** The worker's top speed on foot, cm/s. Other ants are a multiple of it (`ants/kinds.ts`). */
  readonly sprintSpeed: number;
  /** The flyer's top speed in the air, cm/s. A real winged fire ant cruises near 70. */
  readonly flightSpeed: number;
  /** How high each ant's hop goes, in her own body lengths above what she hops from. Fire ants aren't jumpers: 2 at the very most. */
  readonly hopWorker: number;
  readonly hopSoldier: number;
  /** Seconds a hop takes to its top, and back down to the height it began at. After that she simply falls. */
  readonly hopUp: number;
  readonly hopDown: number;
  /** The farthest a hop carries her along, body lengths, however fast she was running. */
  readonly hopReach: number;
  /** What falling is worked out from (`ants/aero.ts`): each ant's weight at life size, mg, and her drag against what her outline gives. */
  readonly massWorker: number;
  readonly massSoldier: number;
  readonly massFlyer: number;
  readonly dragWorker: number;
  readonly dragSoldier: number;
  readonly dragFlyer: number;
  /** How thick the air is at the shore, kg/m³. Real warm air is 1.2. */
  readonly airDensity: number;
  /** 1 is life size. A dial for feel, not a plan to leave true scale. */
  readonly antSize: number;
  /** World ants a busy territory is filled up to. Players there take places first. */
  readonly territoryPopulation: number;
  /** Most ants of every sort (world ants, helpers, players) in one territory. */
  readonly territoryMaxAnts: number;
  /** Most ants awake in the whole world at once. */
  readonly worldMaxAnts: number;
  readonly maxPlayers: number;
  readonly maxGroup: number;
  /** Colony helpers one player may have. They are never removed to make room for players. */
  readonly helpersPerPlayer: number;
  /** Real minutes in one game day, light and dark together. */
  readonly dayMinutes: number;
  readonly questGrowth: number;
  readonly respawnProtectionMinutes: number;
  /** Wandering waystones in each grid square. */
  readonly waystonesPerSquare: number;
}

export type SettingId = keyof WorldSettings;

export interface SettingSpec {
  readonly id: SettingId;
  readonly label: string;
  readonly unit: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** False: the number is recorded, but nothing in the game reads it yet, and the panel says so. */
  readonly live: boolean;
}

const spec = (
  id: SettingId, label: string, unit: string, value: number, min: number, max: number, step: number, live: boolean,
): SettingSpec => Object.freeze({ id, label, unit, value, min, max, step, live });

export const SETTING_SPECS: readonly SettingSpec[] = Object.freeze([
  spec('sprintSpeed', 'Base sprint speed', 'cm/s', 18, 1, 100, 1, true),
  spec('flightSpeed', 'Flying speed', 'cm/s', 70, 5, 300, 5, true),
  spec('hopWorker', 'Worker hop height', '× her length', 1.5, 0.5, 2, 0.1, true),
  spec('hopSoldier', 'Soldier hop height', '× her length', 1.5, 0.5, 2, 0.1, true),
  spec('hopUp', 'Hop: time going up', 's', 0.18, 0.05, 0.5, 0.01, true),
  spec('hopDown', 'Hop: time coming down', 's', 0.35, 0.1, 1.2, 0.01, true),
  spec('hopReach', 'Hop: farthest it carries her', '× her length', 12, 4, 40, 1, true),
  spec('massWorker', 'Worker weight', 'mg', 1.8, 0.5, 6, 0.1, true),
  spec('massSoldier', 'Soldier weight', 'mg', 4.4, 1, 12, 0.1, true),
  spec('massFlyer', 'Flyer weight', 'mg', 14, 4, 30, 0.5, true),
  spec('dragWorker', 'Worker air drag', '×', 1, 0.3, 4, 0.1, true),
  spec('dragSoldier', 'Soldier air drag', '×', 1, 0.3, 4, 0.1, true),
  spec('dragFlyer', 'Flyer air drag, wings folded', '×', 1, 0.3, 4, 0.1, true),
  spec('airDensity', 'Air thickness', 'kg/m³', 1.2, 0.4, 5, 0.1, true),
  spec('antSize', 'Ant size', '×', 1, 0.5, 4, 0.1, true),
  spec('territoryPopulation', 'World ants per busy territory', 'ants', 60, 0, 300, 5, false),
  spec('territoryMaxAnts', 'Most ants in one territory', 'ants', 120, 1, 600, 10, false),
  spec('worldMaxAnts', 'Most ants awake in the world', 'ants', 400, 1, 2000, 50, false),
  spec('maxPlayers', 'Players per world', 'players', 16, 1, 64, 1, true),
  spec('maxGroup', 'Group size', 'players', 10, 1, 32, 1, false),
  spec('helpersPerPlayer', 'Helpers per player', 'ants', 6, 0, 50, 1, false),
  spec('dayMinutes', 'Day and night length', 'min', 180, 2, 1440, 5, true),
  spec('questGrowth', 'Growth from quests', '×', 3, 0, 20, 0.5, false),
  spec('respawnProtectionMinutes', 'Protection after respawning', 'min', 10, 0, 60, 1, false),
  spec('waystonesPerSquare', 'Wandering waystones per square', '', 3, 0, 20, 1, false),
]);

export const DEFAULT_SETTINGS: WorldSettings = Object.freeze(
  Object.fromEntries(SETTING_SPECS.map((s) => [s.id, s.value])) as unknown as WorldSettings,
);

/**
 * Turn anything (a save, a message from another phone, a half-filled form)
 * into settings that are safe to use. A missing or unreadable number becomes
 * the default; one outside its range is pulled to the nearest end.
 */
export function readSettings(raw: unknown, base: WorldSettings = DEFAULT_SETTINGS): WorldSettings {
  const from = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const out: Record<string, number> = {};
  for (const s of SETTING_SPECS) {
    const v = from[s.id];
    out[s.id] = typeof v === 'number' && Number.isFinite(v) ? Math.min(s.max, Math.max(s.min, v)) : base[s.id];
  }
  return Object.freeze(out as unknown as WorldSettings);
}

/** Settings that can change while everyone keeps a reference to the same box. */
export class SettingsBox {
  private value: WorldSettings;
  private readonly listeners = new Set<(s: WorldSettings) => void>();

  constructor(initial: WorldSettings = DEFAULT_SETTINGS) {
    this.value = initial;
  }

  get now(): WorldSettings {
    return this.value;
  }

  replace(next: unknown): void {
    this.value = readSettings(next, this.value);
    for (const cb of [...this.listeners]) cb(this.value);
  }

  set(id: SettingId, value: number): void {
    this.replace({ ...this.value, [id]: value });
  }

  onChange(cb: (s: WorldSettings) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }
}
