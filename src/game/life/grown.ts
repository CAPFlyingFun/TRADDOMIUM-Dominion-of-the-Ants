/**
 * WHAT A NEW STAGE OF HER LIFE BRINGS, in words for the card that says so (`controls/GrownCard.ts`). All of it is true of her in this world: her health is
 * reckoned from what she had in the stage before to what she has now, and something is only called new if she really couldn't do it before.
 *
 * Pure.
 */
import { ABILITIES, ABILITY_IDS, isAllowed, isHers, isPressed, type AbilityId } from '../abilities/table';
import { ANT_KINDS, bodyLength, type AntKindId } from '../ants/kinds';
import { FROM as GUARDED_FROM, untilBy, wantedBy } from '../guard/contract';
import type { WorldSettings } from '../settings';
import { STAGES, stageOf, type StageId } from './growth';
import type { Life } from './life';
import { mostOf } from './stats';

/** Something she couldn't do before. `what`: what its picture shows. */
export interface Gift {
  readonly what: AbilityId | 'fly' | 'helpers';
  readonly name: string;
  readonly words: string;
}

export interface Grown {
  readonly stage: string;
  readonly words: string;
  readonly more: string;
  readonly gifts: readonly Gift[];
}

const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];

/** Null: that is no stage she can have come to. */
export function gainsOf(her: Pick<Life, 'caste' | 'speciesId' | 'points'>, id: StageId, settings: WorldSettings): Grown | null {
  const at = STAGES.findIndex((s) => s.id === id);
  if (at <= 0) return null;
  const stage = STAGES[at], kind: AntKindId = her.caste, { speciesId } = her, before = { ...her, growth: STAGES[at - 1].from }, now = { ...her, growth: stage.from };
  const most = Math.round(mostOf(now, 'health')), more = most - Math.round(mostOf(before, 'health')), long = bodyLength({ kind, growth: stage.from }, settings) * 10;
  const gifts: Gift[] = ABILITY_IDS.filter((a) => isPressed(a) && isAllowed(a, settings) && isHers({ kind, speciesId, growth: stage.from }, a) && !isHers({ kind, speciesId, growth: before.growth }, a)).map((a) => ({ what: a, name: `New ability: ${ABILITIES[a].name}`, words: ABILITIES[a].says }));
  if (ANT_KINDS[kind].fliesFrom === id) gifts.push({ what: 'fly', name: 'New ability: Fly', words: 'Your wings are strong enough to carry you now' });
  const helpers = wantedBy(settings).length, until = untilBy(settings);
  if (stage.from === GUARDED_FROM && helpers > 0 && until > stage.from) gifts.push({ what: 'helpers', name: 'New: helper ants', words: `${NUMBERS[helpers]} ${helpers === 1 ? 'nestmate goes' : 'nestmates go'} with you until you’re ${until >= 1 ? 'an Adult' : `a${/^[AEIOU]/.test(stageOf(until).name) ? 'n' : ''} ${stageOf(until).name}`}` });
  return {
    stage: stage.name,
    words: at === STAGES.length - 1 ? `Fully grown, and ${more} more health` : `Bigger, darker, and ${more} more health`,
    more: `${Number(long.toFixed(1))} mm long · ${most} health · ${stage.strength === 1 ? 'full strength' : `${Math.round(stage.strength * 100)}% of an adult’s strength`}`,
    gifts,
  };
}
