/**
 * WHAT STANDS ON THE CARD: what is known of somebody, in plain words, and only as much of it as she may know from where she is (`contract.ts`). Words first, and the number behind them.
 *
 * Pure.
 */
import { ANT_KINDS } from '../ants/kinds';
import { GROUPS, SPECIES } from '../ants/species';
import { COLONY_NUMBERS } from '../colony/mind';
import { hungerWords } from '../dev/doingWords';
import { CREATURE_SPECIES, isCreatureId } from '../../engine/creatures/species';
import { stageOf } from '../life/growth';
import { STAT_IDS, sumOf, type Points, type StatId } from '../life/points';
import { wildLevelOf } from '../life/recruited';
import { toldWords } from '../orders/rules';
import { asksFor, HOWS, isRideable } from '../control/ride';
import { lentWords, rightsWords } from '../own/words';
import { canFight } from '../tame/own';
import { likedBy, tamingOf } from '../tame/trust';
import { sensed, sleeping, unclaimed } from '../knock/cards';
import { habitsFor } from '../wildlife/habits';
import { CREATURES, isCreature, WAYS, type CreatureKey } from '../wild/species';
import { PLANS } from '../webs/contract';
import type { AntFacts, Card, CardAct, Facts, OwnFacts, Row, TheirsFacts, Ways, WebFacts, WildFacts } from './contract';

/** What a point is in, inside a sentence. */
const STATS: Readonly<Record<StatId, string>> = { health: 'health', stamina: 'stamina', food: 'food', water: 'water', carry: 'carrying', bite: 'its bite', pack: 'inventory' };

/** How long the ones of a kind are, mm: the mean, the shortest and the longest. */
interface Lengths {
  readonly mean: number;
  readonly from: number;
  readonly to: number;
}
export function lengthsOf(species: CreatureKey): Lengths {
  const { lengthMm: mean = 1, lengthRangeMm: [from, to] = [1, 1] } = isCreatureId(species) ? CREATURE_SPECIES[species] : CREATURES[species];
  return { mean, from, to };
}

/** How many of its kind are smaller than one of this length, 0..1: the engine's own draw (`drawLengthMm`), the other way round. */
export function rankOf(mm: number, { mean, from, to }: Lengths): number {
  const curve = mean > from && to > from ? (to - from) / (mean - from) - 1 : 0;
  return curve <= 0 ? 0.5 : Math.min(1, Math.max(0, (mm - from) / (to - from))) ** (1 / curve);
}

/** Against others of its kind. */
export function rankWords(rank: number): string {
  if (rank < 0.07) return 'one of the smallest';
  if (rank < 0.36) return 'smaller than most';
  if (rank <= 0.64) return 'about as big as most';
  return rank <= 0.93 ? 'bigger than most' : 'one of the biggest';
}

/** `1.4 mm`, `153 mm`. */
export const mmWords = (mm: number): string => `${mm < 9.95 ? mm.toFixed(1) : mm.toFixed(0)} mm`;
/** As good as it can be told from afar: `about 150 mm`. */
export function aboutMm(mm: number): string {
  const step = mm >= 100 ? 10 : mm >= 20 ? 5 : mm >= 3 ? 1 : 0.5;
  return `about ${+(Math.max(step, Math.round(mm / step) * step)).toFixed(1)} mm`;
}

/** What its points went into, or '': it has none. */
export function pointsWords(points: Points): string {
  const all = STAT_IDS.filter((id) => (points[id] ?? 0) > 0).sort((a, b) => (points[b] ?? 0) - (points[a] ?? 0)), of = (id: StatId): string => `${STATS[id]} (${points[id]})`, sum = all.reduce((n, id) => n + (points[id] ?? 0), 0);
  if (all.length === 0) return '';
  if (all.length === 1) return sum === 1 ? `Its one point is in ${STATS[all[0]]}` : `All its points are in ${of(all[0])}`;
  // More than half of them in one thing is what it is good at.
  return (points[all[0]] ?? 0) > sum / 2 ? `Mostly ${of(all[0])}, then ${all.slice(1).map(of).join(' and ')}` : `Points in ${all.map(of).join(', ')}`;
}

const NOTHING = { beside: '', latin: false, level: '', what: '', health: null, says: '' } as const;
const row = (icon: Row['icon'], words: string): readonly Row[] => (words === '' ? [] : [{ icon, words }]);

/** How one of these can be won over, and how far it trusts her already, or '': nobody ever can. */
function wonWords(species: CreatureKey, trust: number): string {
  const { way } = tamingOf(species), begins = trust > 0 ? `Trusts you ${Math.min(99, Math.floor(trust * 100 + 1e-9))}%.` : 'Can be won over:';
  if (way === 'strokes') return `${begins} ${trust > 0 ? 'Stroke' : 'stroke'} it with your feelers`;
  if (way === 'feeds') return `${begins} ${trust > 0 ? 'Likes' : 'likes'} ${likedBy(species)}`;
  return way === 'knockout' ? 'Can be tamed: knock it out with stings, then feed it' : '';
}

function wildCard({ who, health, doing = '', trust = 0, knock }: WildFacts, known: boolean): Card {
  const { species, level, wild, size } = who, { name, latin, ways, says, ready, xp } = CREATURES[species], lengths = lengthsOf(species), mm = size * lengths.mean;
  const about = { ...NOTHING, name, beside: latin ?? (isCreatureId(species) ? CREATURE_SPECIES[species].scientificName : ''), latin: true, level: `Level ${level}` };
  if (knock?.now?.d.claim !== undefined) return { ...about, latin: false, beside: '', ...unclaimed(who, health, knock.now.d.claim, knock) };
  if (knock?.now?.asleep === true) return { ...about, latin: false, beside: '', ...sleeping(who, health, knock.now, knock) };
  if (knock !== undefined) {
    const part = sensed(who, health, knock, capital(doing));
    return { ...about, latin: false, beside: '', ...part, rows: [...part.rows, ...row('size', `${mmWords(mm)} long, weight ${CREATURES[species].weight} in a fight`)] };
  }
  if (!known) return { ...about, rows: row('size', `${capital(aboutMm(mm))} long`) };
  return {
    ...about, health, says,
    rows: [
      ...row('size', `${mmWords(mm)} long, ${rankWords(rankOf(mm, lengths))}`), ...row('doing', capital(doing)), ...row('points', pointsWords(wild)), ...row(ways, WAYS[ways]),
      // Bringing one down teaches something as soon as the game can do it.
      ...row('can', ready && xp !== null ? 'Can be fought, then eaten or carried' : 'Can’t be fought, eaten or carried yet'),
      ...row('later', wonWords(species, trust)),
    ],
  };
}

/** One of hers: what it was told, how hungry it is, and what it has got from where. What its kind is like she knows by now. */
/** What she can go about it as, dimmed when something keeps her from it: a tap says what. */
const waysOf = (rides: Ways = {}): readonly CardAct[] => HOWS.flatMap((how) => (rides[how] === undefined ? [] : [{ id: how, words: how === 'ride' ? 'Mount' : 'Control', dim: rides[how] !== '' }]));

function ownCard({ it, health, shares = false, goesWith, rides }: OwnFacts): Card {
  const { name, species, size, points, told = null, life: { level, food } } = it, about = { ...NOTHING, name, level: `Level ${level}`, what: 'Yours', health, acts: [...waysOf(rides), ...(shares ? [{ id: 'share' as const, words: 'Share', dim: false }] : [])] };
  if (!isCreature(species)) return { ...about, rows: [] };
  const lengths = lengthsOf(species), wildLevel = wildLevelOf(it), orders = toldWords(told, canFight(species)), habits = habitsFor(species);
  return {
    ...about, beside: CREATURES[species].name,
    rows: [
      ...row('size', `${mmWords(size * lengths.mean)} long, ${rankWords(rankOf(size * lengths.mean, lengths))}`), ...row('told', goesWith !== undefined ? `Goes along with ${goesWith}` : orders === '' ? '' : `Told: ${orders}`), ...row('doing', habits === null ? '' : `It’s ${hungerWords(1 - food, habits.hunger)}`),
      ...row('later', level > wildLevel ? `Level ${wildLevel} in the wild, ${level - wildLevel} more with you` : ''), ...row('points', pointsWords(sumOf(points.wild, points.bonus, points.earned))),
    ],
  };
}

/** One of somebody else's: whose it is, what she may do with it, and a way to ask for that. */
function theirsCard({ it: { name, species, size, level }, health, owner, may, left, leads, rides }: TheirsFacts): Card {
  const about = { ...NOTHING, name, level: `Level ${level}`, what: `${owner}’s`, health }, lends = left === undefined ? '' : `Lent to you ${lentWords(left, 0, 'you')}`, can = may.filter((what) => what !== 'heal' && (what !== 'ride' || isRideable(species, 'ride')) && (what !== 'steer' || isRideable(species, 'steer')));
  if (!isCreature(species)) return { ...about, rows: [] };
  const lengths = lengthsOf(species), lacks = asksFor(species).some((what) => !may.includes(what));
  return {
    ...about, beside: CREATURES[species].name,
    rows: [
      ...row('size', `${mmWords(size * lengths.mean)} long, ${rankWords(rankOf(size * lengths.mean, lengths))}`), ...row('told', leads ? 'Goes along with you' : ''),
      ...row('can', can.length > 0 ? `You can ${rightsWords(can)}` : `Only ${owner} can use it`), ...row('later', lends),
    ],
    acts: [...waysOf(rides), ...(lacks ? [{ id: 'ask' as const, words: `Ask ${owner} to lend it`, dim: false }] : []), ...(left === undefined ? [] : [{ id: 'back' as const, words: 'Give back', dim: false }])],
  };
}

function antCard({ sort, title, kind, growth, speciesId, mm, level, health, doing, told, goesWith }: AntFacts, known: boolean): Card {
  const { name: caste, blurb } = ANT_KINDS[kind], own = speciesId === undefined ? null : SPECIES[speciesId];
  const about = { ...NOTHING, name: title, beside: caste, level: level === undefined ? '' : `Level ${level}` };
  if (!known) return { ...about, rows: row('size', `${capital(aboutMm(mm))} long`) };
  return {
    // Those who live in a nest are of no species in particular yet, and only what all of them are can be said.
    ...about, what: [stageOf(growth).name, own?.name ?? GROUPS.fire.one].join(' · '), health: health ?? null, says: sort === 'player' && own !== null ? own.says : blurb,
    rows: [
      ...row('size', `${mmWords(mm)} long`), ...row('doing', doing === undefined ? '' : COLONY_NUMBERS.doings[doing]), ...row('told', told === undefined ? '' : toldWords(told) === '' ? '' : `Told: ${toldWords(told)}`),
      ...row('doing', goesWith === undefined ? '' : `Goes along with ${goesWith}`),
    ],
  };
}

/** `The black widow's web`, for the words under the crosshair as well. */
export const webTitle = (species: CreatureKey): string => `${CREATURES[species].name}’s web`;

function webCard({ species, pattern, across, threads, torn, isLivedIn, caught, keeps }: WebFacts, known: boolean): Card {
  const { called, says } = PLANS[pattern], cm = Math.round(across), about = { ...NOTHING, name: webTitle(species), beside: called };
  if (!known) return { ...about, rows: row('size', `About ${Math.max(5, 5 * Math.round(cm / 5))} cm across`) };
  return {
    ...about, says,
    rows: [
      ...row('size', `${cm} cm across, ${threads.toLocaleString('en-US')} threads`), ...row('points', torn === 0 ? 'All of it is whole' : `${torn.toLocaleString('en-US')} of them ${torn === 1 ? 'is' : 'are'} torn`),
      ...row(isLivedIn ? 'hunts' : 'later', isLivedIn ? 'Its spider feels whatever shakes it' : 'Nobody lives in it any more'),
      ...row('doing', caught === 0 ? '' : caught === 1 ? 'Somebody is caught in it' : `${caught} are caught in it`), ...row('can', keeps === 0 ? '' : keeps === 1 ? 'Something hangs in it, wrapped for later' : `${keeps} hang in it, wrapped for later`),
    ],
  };
}

const capital = (w: string): string => w.charAt(0).toUpperCase() + w.slice(1);

/** `known`: she has touched it with her feelers. */
export const cardOf = (facts: Facts, known: boolean): Card => (facts.sort === 'insect' ? wildCard(facts, known) : facts.sort === 'own' ? ownCard(facts) : facts.sort === 'theirs' ? theirsCard(facts) : facts.sort === 'web' ? webCard(facts, known) : antCard(facts, known));
