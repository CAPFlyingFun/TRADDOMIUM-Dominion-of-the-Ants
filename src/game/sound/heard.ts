/** WHAT IS TO BE HEARD NOW, in words, for Settings and the test reports. The world that is open says it; without one there is nothing. */
import { BEDS, type BedId } from './ambience';
import { sound, type SoundState } from './Sound';

let now: () => readonly BedId[] = () => [];

/** The open world hands in what it plays, and takes it away again with null. */
export function hears(from: (() => readonly BedId[]) | null): void {
  now = from ?? (() => []);
}

const STATES: Readonly<Record<Exclude<SoundState, 'on'>, string>> = Object.freeze({ off: 'Off. Your own music can go on', asleep: 'Sound starts with your first touch', stopped: 'The phone has stopped the sound. Touch the screen to wake it', none: 'This browser has no sound' });

export const heardWords = (): string => {
  const { state } = sound, beds = now();
  return state !== 'on' ? STATES[state] : beds.length === 0 ? 'Playing: nothing' : `Playing: ${beds.map((id) => BEDS[id].name).join(', ')}`;
};
