/**
 * WHO ELSE MAY DO WHAT WITH AN ANIMAL OF HERS: the third page of it in the inventory (`BagPage.ts`), only in a room (`own/`, `docs/CREATURES.md`). It begins as private. First she picks for whom, those who tamed it with her or one of the players who are here, and then
 * there is one switch for each thing that can be allowed. What is lent just now stands there as well, with a button that takes it back. What the game can't do yet it doesn't offer, and says so in one line.
 *
 * It only draws, and says what a tap asks for. Nothing changes until the host has said so.
 */
import { asksFor } from '../control/ride';
import { isSomebody, TEAM, type Right, type Shares, type Until, type Whom } from '../own/contract';
import { lentWords, rightsWords } from '../own/words';
import { ICONS } from './icons';

/** What the page needs besides the animal itself. */
export interface Sharing {
  /** The other players who are here. */
  readonly people: readonly { readonly id: string; readonly name: string }[];
  /** Those who tamed it with her, here or not. */
  readonly team: readonly string[];
  readonly shares: Shares | undefined;
  readonly worldMs: number;
}

export type ShareDoes =
  | { readonly does: 'shares'; readonly what: Right; readonly whom: readonly Whom[]; readonly with: string }
  | { readonly does: 'recalls'; readonly from: string; readonly with: string };

/** What can be shared, as far as the game knows how to do it. */
const ROWS: readonly (readonly [Right, string, string, string])[] = [
  ['command', 'Command', 'Tell it to follow, stay or attack', ICONS.signal], ['feed', 'Feed', 'Give it food', ICONS.food], ['deposit', 'Put things in', 'Into its inventory', ICONS.bag], ['withdraw', 'Take things out', 'Out of its inventory', ICONS.bag],
  ['ride', 'Ride', 'Sit on it and go where they like', ICONS.follow], ['steer', 'Control', 'Go about as it, with their own ant to guard it', ICONS.move],
  ['train', 'Points', 'Spend its stat points', ICONS.points], ['name', 'Rename', 'Give it another name', ICONS.bond],
];
const LATER = 'Healing comes later, and so does sharing with your colony and its allies. Only you can release it or change any of this';

const safe = (words: string): string => words.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** For whom it is just now: whom she has picked, if there still is one like that, or else the first there is. '': nobody is here. */
const whomOf = ({ people, team }: Sharing, whom: string): string => (whom === TEAM && team.length > 0 ? TEAM : people.find(({ id }) => id === whom)?.id ?? (team.length > 0 ? TEAM : people[0]?.id ?? ''));

/** `whom`: whom she has picked. `species`: what it is. What can't be done with its kind, riding for one, isn't spoken of, though it may be written down. */
export function sharesPage(sharing: Sharing, whom: string, species: string): string {
  const can = asksFor(species), isOffered = (what: Right): boolean => (what !== 'ride' && what !== 'steer') || can.includes(what), { people, team, shares, worldMs } = sharing, all = Object.fromEntries(Object.entries(shares?.may ?? {}).filter(([what]) => isOffered(what as Right))) as NonNullable<Shares['may']>, to = whomOf(sharing, whom), nameOf = (id: string): string => people.find((p) => p.id === id)?.name ?? 'a player who isn’t here', some = new Set(Object.values(all).flat());
  const chips = [...(team.length > 0 ? [{ id: TEAM, name: 'Taming team' }] : []), ...people].map(({ id, name }) => `<button type="button" data-bag="whom ${id}" aria-pressed="${id === to}">${safe(name)}</button>`).join('');
  const rows = to === '' ? '' : ROWS.filter(([right]) => isOffered(right)).map(([right, name, says, icon]) => {
    const has = all[right] ?? [], byTeam = to !== TEAM && has.includes(TEAM) && team.includes(to), on = byTeam || has.includes(to);
    return `<div class="stat lends">${icon}<div><b>${name}</b><small>${byTeam ? 'As one of the taming team' : says}</small></div><button type="button" class="share-turn" role="switch" aria-checked="${on}" data-bag="turn ${right}" aria-label="${name}"${byTeam ? ' disabled' : ''}>${on ? 'On' : 'Off'}</button></div>`;
  }).join('');
  const lent = (shares?.lent ?? []).map(({ to: id, what, until }) => `<p class="bag-spare"><span>Lent to ${safe(nameOf(id))} ${lentWords(until as Until, worldMs, 'they')}: ${rightsWords((what as readonly Right[]).filter(isOffered))}</span><button type="button" data-bag="recalls ${id}">Take back</button></p>`).join('');
  const names = [...(some.has(TEAM) ? ['your taming team'] : []), ...people.filter(({ id }) => some.has(id)).map(({ name }) => name), ...([...some].some((id) => isSomebody(id) && !people.some((p) => p.id === id)) ? ['somebody who isn’t here'] : [])];
  const now = some.size === 0 ? `<p class="bag-none">${lent === '' ? 'Private. Only you can use it' : 'Private, but for what is lent'}</p>` : `<p class="bag-spare"><span>Shared with ${safe(names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`) || 'others'}</span><button type="button" data-bag="private">Make private</button></p>`;
  const crew = to !== TEAM ? '' : `<p class="bag-none">Those who tamed it with you: ${safe(team.map((id) => people.find((p) => p.id === id)?.name ?? 'somebody who isn’t here').join(', '))}</p>`;
  return `${chips === '' ? '' : `<div class="bag-tabs is-whom">${chips}</div>`}<div class="bag-heaps is-stats is-shares">${lent}${now}${crew}${rows}<p class="bag-none">${to === '' ? 'Nobody else is here just now. ' : ''}${LATER}</p></div>`;
}

/** What a tap on one of those asks for. */
export function shareTaps(verb: string, arg: string, whom: string, id: string, sharing: Sharing): readonly ShareDoes[] {
  const all = sharing.shares?.may ?? {}, to = whomOf(sharing, whom);
  if (verb === 'recalls') return [{ does: 'recalls', from: arg, with: id }];
  if (verb === 'private') return (Object.keys(all) as Right[]).map((what) => ({ does: 'shares' as const, what, whom: [], with: id }));
  const what = arg as Right, has = all[what] ?? [];
  if (verb !== 'turn' || to === '' || (to !== TEAM && has.includes(TEAM) && sharing.team.includes(to))) return [];
  return [{ does: 'shares', what, whom: has.includes(to) ? has.filter((w) => w !== to) : [...has, to], with: id }];
}
