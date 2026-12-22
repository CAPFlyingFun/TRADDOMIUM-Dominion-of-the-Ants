/**
 * SQUARES AND TERRITORIES: invisible bookkeeping over one seamless island.
 *
 *   square     1/64 of the island, 875 m.    What gets LOADED around you.
 *   territory  1/8 of a square, ~109 m.      What gets SIMULATED around you.
 *
 * Nobody ever sees an edge. Nothing here blocks, warps or announces anything.
 *
 * NAMES. A square is a column and a row, `A1` in the north-west to `BL64` in
 * the south-east, columns running A..Z, AA..AZ, BA..BL like a spreadsheet (the
 * same names Motherlands uses). A territory adds its own small address inside
 * the square: `AK30-c5`, columns a..h, rows 1..8.
 *
 * Pure. The server runs this file.
 */
import { ISLAND_SPAN, world, type WorldPoint } from '../../engine/world/coords';

export const SQUARES_ACROSS = 64;
export const TERRITORIES_PER_SQUARE = 8;
export const TERRITORIES_ACROSS = SQUARES_ACROSS * TERRITORIES_PER_SQUARE;
/** World units (centimetres). */
export const SQUARE_SPAN = ISLAND_SPAN / SQUARES_ACROSS;
export const TERRITORY_SPAN = SQUARE_SPAN / TERRITORIES_PER_SQUARE;

const HALF = ISLAND_SPAN / 2;

export interface SquareId {
  readonly col: number;
  readonly row: number;
}

/** Counted across the WHOLE island, 0..511, so neighbours are one apart even over a square's edge. */
export interface TerritoryId {
  readonly tx: number;
  readonly tz: number;
}

const cellOf = (w: number, span: number, across: number): number =>
  Math.min(across - 1, Math.max(0, Math.floor((w + HALF) / span)));

export function squareAt(at: WorldPoint): SquareId {
  return { col: cellOf(at.wx, SQUARE_SPAN, SQUARES_ACROSS), row: cellOf(at.wz, SQUARE_SPAN, SQUARES_ACROSS) };
}

export function territoryAt(at: WorldPoint): TerritoryId {
  return {
    tx: cellOf(at.wx, TERRITORY_SPAN, TERRITORIES_ACROSS),
    tz: cellOf(at.wz, TERRITORY_SPAN, TERRITORIES_ACROSS),
  };
}

export function squareOfTerritory(t: TerritoryId): SquareId {
  return { col: Math.floor(t.tx / TERRITORIES_PER_SQUARE), row: Math.floor(t.tz / TERRITORIES_PER_SQUARE) };
}

export function territoryCentre(t: TerritoryId): WorldPoint {
  return world((t.tx + 0.5) * TERRITORY_SPAN - HALF, (t.tz + 0.5) * TERRITORY_SPAN - HALF);
}

/** 0 → A, 25 → Z, 26 → AA, 63 → BL. */
export function columnName(col: number): string {
  let n = col + 1;
  let name = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    name = String.fromCharCode(65 + r) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

export function squareName(id: SquareId): string {
  return `${columnName(id.col)}${id.row + 1}`;
}

export function territoryName(t: TerritoryId): string {
  const inCol = t.tx % TERRITORIES_PER_SQUARE;
  const inRow = t.tz % TERRITORIES_PER_SQUARE;
  return `${squareName(squareOfTerritory(t))}-${String.fromCharCode(97 + inCol)}${inRow + 1}`;
}

/** One number per territory, for maps and sets. */
export function territoryKey(t: TerritoryId): number {
  return t.tz * TERRITORIES_ACROSS + t.tx;
}

/** `territoryKey(territoryAt(at))` without making anything on the way. */
export function territoryKeyAt(at: WorldPoint): number {
  return cellOf(at.wz, TERRITORY_SPAN, TERRITORIES_ACROSS) * TERRITORIES_ACROSS + cellOf(at.wx, TERRITORY_SPAN, TERRITORIES_ACROSS);
}

export function territoryFromKey(key: number): TerritoryId {
  return { tx: key % TERRITORIES_ACROSS, tz: Math.floor(key / TERRITORIES_ACROSS) };
}

/** The territory and everything within `rings` of it that is on the map. */
export function territoriesAround(t: TerritoryId, rings: number): TerritoryId[] {
  const out: TerritoryId[] = [];
  for (let tz = t.tz - rings; tz <= t.tz + rings; tz += 1) {
    for (let tx = t.tx - rings; tx <= t.tx + rings; tx += 1) {
      if (tx >= 0 && tz >= 0 && tx < TERRITORIES_ACROSS && tz < TERRITORIES_ACROSS) out.push({ tx, tz });
    }
  }
  return out;
}
