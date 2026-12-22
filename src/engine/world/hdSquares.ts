/**
 * WHICH GRID SQUARES HAVE A HEIGHT FILE. Written by scripts/cut-tiles.mjs; do not edit.
 * 2365 of 4096. The rest are deep sea floor and use the whole-island grid.
 * One bit per square, row by row from the north-west, lowest bit first.
 */
const MASK = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAeAAAAAAAAAD44P8HAAAAAP/5/wcAAABg////jwAAAPD/////AQAA8P////8HAADA/////wcAAPj/////HwCA+/////8fAID//////x8ABv//////H4D///////8/wP///////z/w//////////D/////////+P/////////4////////f/j///////9/vP///////3/8////////f/7///////9//v///////z/+////////P/7///////8f/////////x//////////H/////////8f/////////w//////////Af7///////8B/v///////wH+////////Af7///////8D/P///////wP4////////A/D///////8D4P///////wOA////////AwD8//////8HAPz//////wMAwP//////AwCA//////8BAAD/////fwAAAP////8/AAAA/v///x8AAADw////HwAAAMD///8fAAAAwP///wcAAAAAAP5/BwAAAAAA/D8CAAAAAAAAHAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';

const bits = Uint8Array.from(atob(MASK), (c) => c.charCodeAt(0));

export const HD_SQUARES = 2365;

export function hasHdSquare(col: number, row: number): boolean {
  if (col < 0 || row < 0 || col >= 64 || row >= 64) return false;
  const i = row * 64 + col;
  return ((bits[i >> 3] >> (i & 7)) & 1) === 1;
}
