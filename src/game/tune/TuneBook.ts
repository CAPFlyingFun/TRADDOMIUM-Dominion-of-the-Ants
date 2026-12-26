/**
 * WHAT WAS MEASURED ON THIS PHONE, kept on it. It is the phone's and not one character's, as the settings are.
 */
import { phoneShelf, type Shelf } from '../app/shelf';
import { UNTUNED, type Measured, type Tuned } from './places';
import type { Reach, Tried } from './autoRun';

const NAME = 'tuned', REACHES: readonly Reach[] = ['yes', 'just', 'no'];
type Raw = Readonly<Record<string, unknown>> | null;
const thing = (v: unknown): Raw => (typeof v === 'object' && v !== null ? (v as Raw) : null);
const number = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

export class TuneBook {
  private value: Tuned;

  /** `settings`: anything at all made into settings that are safe to use. */
  constructor(settings: (raw: unknown) => Tried, private readonly shelf: Shelf = phoneShelf) {
    const measured = (raw: Raw): Measured | null => {
      if (raw === null || ![raw.goal, raw.fps, raw.low, raw.when].every(number) || !REACHES.includes(raw.reach as Reach) || thing(raw.settings) === null) return null;
      const { goal, fps, low, when, reach } = raw as unknown as Measured;
      return { goal, fps, low, when, reach, lowest: raw.lowest === true, settings: settings(raw.settings), version: String(raw.version ?? '') };
    };
    const raw = thing(shelf.read(NAME));
    this.value = raw === null ? UNTUNED : { nest: measured(thing(raw.nest)), outside: measured(thing(raw.outside)), used: thing(raw.used) === null ? null : settings(raw.used) };
  }

  get now(): Tuned {
    return this.value;
  }

  keep(next: Tuned): void {
    this.value = next;
    this.shelf.write(NAME, next);
  }
}
