// @vitest-environment jsdom
/** What a player sees of shared animals: the page on which she shares one, the question of another player, and the card of somebody else's. */
import { describe, expect, it } from 'vitest';
import type { Sharing } from '../../src/game/controls/AnimalShares';
import { ClaimCard, type Offer } from '../../src/game/controls/ClaimCard';
import { AskedCard, type Question } from '../../src/game/controls/AskedCard';
import { BagPage, type BagDoes, type BagNow, type BagOther } from '../../src/game/controls/BagPage';
import { cardOf } from '../../src/game/inspect/cards';
import type { TheirsFacts, WildFacts } from '../../src/game/inspect/contract';
import type { Recruited } from '../../src/game/life/recruited';
import type { Shares } from '../../src/game/own/contract';
import { DEFAULT_SETTINGS } from '../../src/game/settings';

const HOPPER = {
  id: 'o:1', owner: 'p-anna01', species: 'wolf-spider', name: 'Hopper', home: null, steered: 'itself', since: 0, size: 1, points: { wild: { health: 5 }, bonus: {}, earned: {} },
  life: { growth: 1, level: 6, xp: 0, health: 1, stamina: 1, food: 0.6, water: 1, lived: 0 }, abilities: [],
} as unknown as Recruited;
const PEOPLE = [{ id: 'a2', name: 'Ben' }, { id: 'a3', name: 'Cat <3' }];

function open(more: Partial<BagOther>): { readonly page: BagPage; readonly did: BagDoes[]; readonly tap: (what: string) => void; readonly words: () => string; readonly has: (what: string) => HTMLElement | null; other: BagOther } {
  const did: BagDoes[] = [], it = { other: { id: 'o:1', title: 'Hopper', sort: 'creature', bag: [], most: 80, why: '', own: HOPPER, ...more } as BagOther };
  const page = new BagPage({ now: () => ({ bag: [], jaws: null, most: 40, lifts: 40, food: 0, water: 0, others: [it.other], settings: DEFAULT_SETTINGS }) as BagNow, on: (what) => void did.push(what), onBack: () => undefined, onResume: () => undefined });
  page.show(true);
  const has = (what: string): HTMLElement | null => page.element.querySelector<HTMLElement>(`[data-bag="${what}"]`);
  return Object.assign(it, { page, did, has, tap: (what: string) => has(what)!.click(), words: () => page.element.querySelectorAll('.bag-side')[1].textContent ?? '' });
}

const sharing = (shares?: Shares, more: Partial<Sharing> = {}): Sharing => ({ people: PEOPLE, team: [], shares, worldMs: 0, ...more });

describe('the page on which she shares one', () => {
  it('is there only when there is somebody to share with, and alone in a world nothing speaks of it', () => {
    const alone = open({});
    expect([alone.has('stats share'), alone.words()]).toEqual([null, expect.not.stringMatching(/Share|Private/)]);
    expect(open({ sharing: sharing() }).has('stats share')?.textContent).toBe('Share');
  });

  it('begins as private, has a switch for each thing and each player who is here, and asks the host for just that', () => {
    const p = open({ sharing: sharing() });
    p.tap('stats share');
    expect(p.words()).toContain('Private. Only you can use it');
    expect([...p.page.element.querySelectorAll('.share-turn')].map((b) => [b.getAttribute('aria-label'), b.textContent])).toEqual([['Command', 'Off'], ['Feed', 'Off'], ['Put things in', 'Off'], ['Take things out', 'Off'], ['Ride', 'Off'], ['Control', 'Off'], ['Points', 'Off'], ['Rename', 'Off']]);
    // Nobody can switch on what the game can't do yet.
    expect(p.words()).toMatch(/Healing comes later, and so does sharing with your colony and its allies/);
    p.tap('turn command');
    p.tap('whom a3');
    p.tap('turn withdraw');
    expect(p.did).toEqual([{ does: 'shares', what: 'command', whom: ['a2'], with: 'o:1' }, { does: 'shares', what: 'withdraw', whom: ['a3'], with: 'o:1' }]);
    p.other = { ...p.other, sharing: sharing({ may: { command: ['a2'], withdraw: ['a3'] } }) };
    p.page.pass();
    expect([p.has('turn withdraw')?.textContent, p.has('turn command')?.textContent, p.words()]).toEqual(['On', 'Off', expect.stringContaining('Shared with Ben and Cat <3')]);
    p.did.length = 0;
    p.tap('turn withdraw');
    p.tap('private');
    expect(p.did).toEqual([{ does: 'shares', what: 'withdraw', whom: [], with: 'o:1' }, { does: 'shares', what: 'command', whom: [], with: 'o:1' }, { does: 'shares', what: 'withdraw', whom: [], with: 'o:1' }]);
  });

  it('has those who tamed it with her as one group, and what that may each of them may', () => {
    const p = open({ sharing: sharing({ may: { feed: ['team'] } }, { team: ['a2', 'a9'] }) });
    p.tap('stats share');
    expect(p.words()).toMatch(/Those who tamed it with you: Ben, somebody who isn’t here/);
    expect([p.has('turn feed')?.textContent, p.words()]).toEqual(['On', expect.stringContaining('Shared with your taming team')]);
    p.tap('whom a2');
    expect([p.has('turn feed')?.textContent, p.has('turn feed')?.hasAttribute('disabled'), p.words()]).toEqual(['On', true, expect.stringContaining('As one of the taming team')]);
    p.tap('whom a3');
    p.tap('turn feed');
    expect([p.has('turn feed')?.textContent, p.did]).toEqual(['Off', [{ does: 'shares', what: 'feed', whom: ['team', 'a3'], with: 'o:1' }]]);
  });

  it('shows what is lent and for how long, and takes it back', () => {
    const p = open({ sharing: sharing({ lent: [{ to: 'a2', what: ['command', 'feed', 'deposit'], until: 600_000 }, { to: 'a3', what: ['withdraw'], until: null }, { to: 'a9', what: ['feed'], until: 'back' }] }, { worldMs: 60_000 }) });
    p.tap('stats share');
    expect(p.words()).toContain('Lent to Ben for 9 min more: command, feed and put things in');
    expect(p.words()).toContain('Lent to Cat <3 until they leave: take things out');
    expect(p.words()).toContain('Lent to a player who isn’t here until you take it back: feed');
    expect(p.words()).toMatch(/Private, but for what is lent/);
    p.tap('recalls a2');
    expect(p.did).toEqual([{ does: 'recalls', from: 'a2', with: 'o:1' }]);
  });

  it('with nobody else here there is no switch, and it says so', () => {
    const p = open({ sharing: sharing(undefined, { people: [] }) });
    p.tap('stats share');
    expect([p.page.element.querySelectorAll('.share-turn').length, p.words()]).toEqual([0, expect.stringContaining('Nobody else is here just now')]);
  });

  it('of somebody else’s is her inventory of it, with only those buttons that do something, and its stats only if she may spend its points', () => {
    const theirs = { by: 'Anna', trains: false, puts: false, takes: true }, bag = [{ name: 't:1', look: 0, mg: 1 }] as unknown as BagOther['bag'];
    const p = open({ theirs, bag });
    expect([p.words(), p.has('stats on'), p.has('stats share')]).toEqual([expect.stringContaining('Anna’s · Level 6'), null, null]);
    expect(open({ theirs: { ...theirs, trains: true } }).has('stats on')).not.toBeNull();
  });
});

describe('the question of another player', () => {
  const one: Question = { no: 1, it: 'o:1', called: 'Hopper', by: 'Ben', what: ['command', 'feed', 'deposit', 'withdraw'], left: 0.9 }, two = { ...one, no: 2, by: 'Cat' };
  const table = () => {
    const said: unknown[] = [], card = new AskedCard((q, answer) => void said.push([q.no, answer])), shown = (): HTMLButtonElement[] => [...card.element.querySelectorAll('button')];
    return { said, card, tap: (words: string): void => [...shown()].reverse().find((b) => b.textContent === words)!.click() };
  };

  it('is answered with no in one tap, or with yes, and then with how much and for how long', () => {
    const { said, card, tap } = table();
    expect([card.pass([]), card.element.hidden, card.pass([one, two]), card.element.hidden]).toEqual([false, true, true, false]);
    expect(card.element.textContent).toMatch(/Ben wants to borrow\s*Hopper\s*To command, feed, put things in and take things out. It stays yours/);
    tap('Yes');
    expect(card.element.classList.contains('is-lending')).toBe(true);
    // She keeps to herself what is in its inventory. A question that comes meanwhile waits.
    tap('Take out');
    card.pass([two, one]);
    expect(card.element.querySelector('[data-right="withdraw"]')?.getAttribute('aria-checked')).toBe('false');
    tap('30 min');
    expect([said, card.element.hidden]).toEqual([[[1, { yes: true, minutes: 30, what: ['command', 'feed', 'deposit'] }]], true]);
    card.pass([one, two]);
    expect([card.element.textContent, card.element.classList.contains('is-lending')]).toEqual([expect.stringContaining('Cat wants to borrow'), false]);
    tap('No');
    expect(said.at(-1)).toEqual([2, { yes: false }]);
  });

  it('can be answered with until they leave, or until she takes it back, but never with nothing at all', () => {
    const { said, card, tap } = table();
    card.pass([one]);
    tap('Yes');
    tap('Until they leave');
    card.pass([]);
    card.pass([two]);
    tap('Yes');
    for (const word of ['Command', 'Feed', 'Put in', 'Take out']) tap(word);
    expect([...card.element.querySelectorAll<HTMLButtonElement>('[data-min]')].every((b) => b.disabled)).toBe(true);
    tap('Feed');
    tap('Until I take it back');
    expect(said).toEqual([[1, { yes: true, minutes: null, what: one.what }], [2, { yes: true, minutes: 'back', what: ['feed'] }]]);
  });
});

describe('the question whether she claims it', () => {
  it('counts down, and is gone after one tap until the host has heard it', () => {
    const said: unknown[] = [], card = new ClaimCard(({ who }, claims) => void said.push([who, claims])), offer: Offer = { who: 'i:wolf-spider:1.1.0', generation: 0, called: 'Wolf spider · level 12', seconds: 27.2, left: 0.9 };
    const tap = (words: string): void => [...card.element.querySelectorAll('button')].find((b) => b.textContent === words)!.click();
    expect([card.pass(null), card.element.hidden, card.pass(offer), card.element.textContent]).toEqual([false, true, true, expect.stringMatching(/Tamed · Unclaimed\s*Wolf spider · level 12\s*You are asked first, for 28 s/)]);
    tap('Pass');
    expect([card.pass(offer), card.element.hidden, card.pass(null), card.pass(offer)]).toEqual([false, true, false, true]);
    tap('Claim it');
    expect(said).toEqual([[offer.who, false], [offer.who, true]]);
  });
});

describe('the card of one that is nobody’s yet', () => {
  const who = { species: 'wolf-spider', level: 12, size: 1, wild: {}, name: 'i:wolf-spider:1.1.0', generation: 0 } as unknown as WildFacts['who'];
  const facts = (claim: object, whose?: string): WildFacts => ({ sort: 'insect', who, health: { left: 80, most: 100 }, knock: { now: { who, takes: { most: 0, awake: 0, asleep: 0 }, asleep: false, d: { name: who.name, generation: 0, torpor: 0, at: 0, doses: [], claim: { well: 1, until: 292_000, ...claim } } }, settings: DEFAULT_SETTINGS, worldMs: 20_000, her: { kind: 'worker', growth: 1 }, gives: null, crop: 0, isShared: true, ...(whose === undefined ? {} : { whose }) } } as WildFacts);
  const read = (f: WildFacts) => { const { what, rows, acts } = cardOf(f, true); return [what, rows.map(({ words }) => words), acts?.map(({ words, dim }) => [words, dim])]; };
  it('says how long it has yet, who is asked first, and has a button for whoever can claim it', () => {
    expect(read(facts({ mine: true, till: 48_000 }, 'You'))).toEqual(['Tamed · Unclaimed', ['Wild again in 4:32', 'You can claim it first, for 0:28', 'Will be level 18 once it is claimed'], [['Claim it', false], ['Pass', false]]]);
    expect(read(facts({ till: 48_000 }, 'Ben')).slice(1)).toEqual([['Wild again in 4:32', 'Ben can claim it first, for 0:28', 'Will be level 18 once it is claimed'], [['Claim it in 0:28', true]]]);
    expect(read(facts({})).slice(1)).toEqual([['Wild again in 4:32', 'Whoever is near can claim it', 'Will be level 18 once it is claimed'], [['Claim it', false]]]);
  });
});

describe('the card of somebody else’s', () => {
  const facts: TheirsFacts = { sort: 'theirs', it: { name: 'Hopper', species: 'wolf-spider', size: 1, level: 6 }, health: { left: 50, most: 100 }, owner: 'Anna', may: [], leads: false };
  it('says whose it is and what she may, and has a button to ask for it or to give it back', () => {
    const none = cardOf(facts, true), lent = cardOf({ ...facts, may: ['command', 'feed', 'deposit', 'withdraw', 'ride', 'steer'], left: 480_000, leads: true }, true);
    expect([none.what, none.rows.map(({ words }) => words).at(-1), none.acts?.map(({ words }) => words)]).toEqual(['Anna’s', 'Only Anna can use it', ['Ask Anna to lend it']]);
    expect([lent.rows.map(({ words }) => words).slice(1), lent.acts?.map(({ words }) => words)]).toEqual([['Goes along with you', 'You can command, feed, put things in, take things out, ride and control', 'Lent to you for 8 min more'], ['Give back']]);
    expect(cardOf({ ...facts, may: ['feed'], left: 'back' }, true).rows.at(-1)?.words).toBe('Lent to you until its owner takes it back');
    // What it can’t do at all it doesn’t say she may.
    expect(cardOf({ ...facts, it: { ...facts.it, species: 'aphid' }, may: ['feed', 'ride', 'steer'] }, true).rows.at(-1)?.words).toBe('You can feed');
  });
  it('has Mount and Control before all else when there is a way, dim while it can’t be, and neither for one that nobody rides', () => {
    const acts = (rides?: TheirsFacts['rides']) => cardOf({ ...facts, may: ['ride', 'steer'], rides } as TheirsFacts, true).acts?.map(({ id, words, dim }) => [id, words, dim]);
    expect(acts({ ride: '', steer: 'Get closer to Hopper' })?.slice(0, 2)).toEqual([['ride', 'Mount', false], ['steer', 'Control', true]]);
    expect(acts()?.some(([id]) => id === 'ride' || id === 'steer')).toBe(false);
  });
});
