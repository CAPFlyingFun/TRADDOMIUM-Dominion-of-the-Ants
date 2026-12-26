/**
 * WHO KEEPS EVERYBODY'S QUESTS AND COUNTERS: the part of the host that offers them, hears what was done, and pays once.
 *
 * Pure. The server runs this file.
 */
import type { Deed, Passed, Quester, QuestOut } from './deeds';

export class QuestKeeper {
  constructor(private readonly out: QuestOut) {}

  /** She has come in: what she should have by now is hers. `home`: the nest she lives in. */
  greet(her: Quester, home: string): void {
    void this.out;
    void her;
    void home;
  }

  /** She did something. */
  hear(her: Quester, deed: Deed): void {
    void her;
    void deed;
  }

  /** A little of her time went by. Called many times a second for everybody in the world. */
  pass(her: Quester, passed: Passed): void {
    void her;
    void passed;
  }
}
