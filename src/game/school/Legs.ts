/**
 * THE TWO LESSONS ABOUT HER OWN LEGS, on her phone (Joshua, 2026-12-29: "Movement speed wasn’t in the tutorial … add on tutorial as well as rest"). How fast she may go is her phone's to know alone, so the host
 * has to hear it when she picks another speed, also before that lesson's turn has come. And how much breath she has left is her phone's as well: who is to rest and see it come back is short of it when that lesson begins.
 *
 * Pure.
 */
import type { AntBody } from '../ants/body';
import type { PaceId } from '../ants/paces';
import type { WorldLink } from '../net/link';
import type { Profile } from '../quest/profile';
import { counts, lessonNow } from '../quest/quests';
import { isIn } from './contract';
import { TIRED } from './rules';

export class Legs {
  private pace: PaceId | null = null;
  /** What the profile that was looked at last asks for. */
  private profile: Profile | null = null;
  private paces = false;
  private rests = false;

  constructor(private readonly link: Pick<WorldLink, 'profile' | 'ask'>) {}

  /** Once a frame. `pace`: the one that is picked. */
  update(body: Pick<AntBody, 'stamina'>, pace: PaceId): void {
    const { profile } = this.link, { rests } = this;
    if (profile !== this.profile) {
      this.profile = profile;
      this.paces = counts(profile, 'pace');
      this.rests = isIn(profile) && lessonNow(profile)?.goal.do === 'rest';
    }
    if (this.rests && !rests) body.stamina = Math.min(body.stamina, TIRED);
    if (pace === this.pace) return;
    if (this.pace !== null && this.paces) this.link.ask({ ask: 'paced' });
    this.pace = pace;
  }
}
