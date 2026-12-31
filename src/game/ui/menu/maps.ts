/** THE MAPS THERE ARE TO PLAY ON. One for now. The game itself knows only this island: another needs land of its own first. Pure. */
export interface MapInfo {
  readonly id: string;
  readonly name: string;
  readonly of: string;
  readonly says: string;
}

export const MAPS: readonly MapInfo[] = [{ id: 'kauai', name: 'Kauaʻi', of: 'Hawaiian Islands', says: 'The whole island at its real size, 56 km across, seen from an ant’s height.' }];
