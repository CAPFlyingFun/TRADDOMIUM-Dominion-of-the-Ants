// @vitest-environment jsdom
/** What she has unlocked and what she has equipped: the rules, the host's word on it, and the page in the menu. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { Abilities } from '../../src/game/abilities/Abilities';
import { putAway, readUnequipped, usableBy, whyKept, withEquipped, type Equipped } from '../../src/game/abilities/loadout';
import { Referee } from '../../src/game/abilities/Referee';
import { ABILITIES, type AbilityId } from '../../src/game/abilities/table';
import { AbilitiesPage, lockedWords } from '../../src/game/controls/AbilitiesPage';
import { cockpit } from '../../src/game/controls/cockpit';
import { Controls } from '../../src/game/controls/Controls';
import { Hud } from '../../src/game/controls/Hud';
import { readAsk } from '../../src/game/life/happenings';
import { newLife, readLife } from '../../src/game/life/life';
import { insectName } from '../../src/game/life/names';
import { HOME } from '../../src/game/nest/site';
import { DEFAULT_SETTINGS, FIGHT, SettingsBox } from '../../src/game/settings';
import { groundHeight, Room, type Phone } from './netRig';
import { beside, Talk } from './questRig';

const HER: Equipped = { kind: 'worker', growth: 1 };
const PEACE = FIGHT.peace * 1000;

describe('what she has equipped', () => {
  it('is everything that is hers but what she put away, so whatever she grows into is ready', () => {
    expect(usableBy(HER, DEFAULT_SETTINGS)).toEqual(['bite', 'grip', 'sting', 'call', 'sense']);
    expect(usableBy({ ...HER, unequipped: ['grip'] }, DEFAULT_SETTINGS)).toEqual(['bite', 'sting', 'call', 'sense']);
    expect([withEquipped(HER, 'grip', false), withEquipped({ unequipped: ['grip'] }, 'bite', false), withEquipped({ unequipped: ['grip'] }, 'grip', true), withEquipped({ unequipped: ['grip'] }, 'grip', false)]).toEqual([['grip'], ['grip', 'bite'], undefined, ['grip']]);
  });

  it('is part of her life and comes back with it, and an old life has everything', () => {
    const life = newLife('a1', 'worker');
    expect(readLife(JSON.parse(JSON.stringify(life)))?.unequipped).toBeUndefined();
    life.unequipped = ['call'];
    expect(readLife(JSON.parse(JSON.stringify(life)))?.unequipped).toEqual(['call']);
    expect([null, 'bite', {}, [], ['fly', 3, null]].map(readUnequipped)).toEqual(Array(5).fill(undefined));
    expect(readUnequipped(['bite', 'bite', 'toString', 'grip'])).toEqual(['bite', 'grip']);
  });

  it('changes only where she is safe, and not right after a fight', () => {
    const at = (shelter: 'nest' | 'school' | null, fought = Infinity, dead = false): string[] => [whyKept({ dead, shelter, fought }, false), whyKept({ dead, shelter, fought }, true)];
    expect(at('nest')).toEqual(['', '']);
    expect(at('nest', PEACE)).toEqual(['', '']);
    for (const no of [at(null), at('nest', PEACE - 1), at('nest', Infinity, true)]) for (const words of no) expect(words).not.toBe('');
    // The lessons need all of it, so nothing is put away in there. What is put away already can be had again.
    expect(at('school')).toEqual(['You need them all in here', '']);
  });

  it('can’t be used while it is put away, by her phone or by the host', () => {
    const a = new Abilities();
    a.step(0.1, { ...HER, stamina: 1, spent: false }, DEFAULT_SETTINGS, { unequipped: ['bite'] });
    a.offer('bite', true, true);
    a.press('bite');
    expect([a.now('bite').state, a.wish('bite'), a.why('bite'), a.now('grip').state]).toEqual(['unequipped', 'fails', 'unequipped', 'far']);
    a.step(0.1, { ...HER, stamina: 1, spent: false }, DEFAULT_SETTINGS, {});
    expect(a.now('bite').state).toBe('ready');
    const WORM = insectName('earthworm', 1, 2, 0), her = { ...HER, id: 'a1', at: world(0, 0), height: 0, down: false, mate: false }, bites = (more: object): string => new Referee().judge({ ...her, ...more }, 'bite', 'does', { on: WORM, place: 3, at: [0, 0, 0] }, 1, 1000, DEFAULT_SETTINGS);
    expect([bites({}), bites({ unequipped: ['grip'] }), bites({ unequipped: ['bite'] })]).toEqual(['', '', putAway('bite')]);
  });

  it('is asked for in words that make sense', () => {
    expect(readAsk({ ask: 'equip', id: 'bite', on: false })).toEqual({ ask: 'equip', id: 'bite', on: false });
    for (const bad of [{ id: 'fly', on: true }, { id: 'bite' }, { id: 'bite', on: 'health' }, { on: true }]) expect(readAsk({ ask: 'equip', ...bad })).toBeNull();
  });
});

describe('the host', () => {
  const away = (p: ReturnType<Talk['join']>): readonly AbilityId[] => p.own.life.unequipped ?? [];

  it('lets her choose at home and nowhere else, one player’s choice is no other’s, and it lasts', () => {
    const w = new Talk({ alone: false, bornAs: 1 }), a = w.join('p-anna'), b = w.join('p-ben');
    a.ask({ ask: 'equip', id: 'grip', on: false });
    a.ask({ ask: 'equip', id: 'grip', on: false });
    expect([away(a), away(b), a.no]).toEqual([['grip'], [], []]);
    a.put(beside(HOME, 200));
    a.ask({ ask: 'equip', id: 'grip', on: true });
    a.ask({ ask: 'equip', id: 'bite', on: false });
    expect([away(a), a.no]).toEqual([['grip'], Array(2).fill('You can change these in your own nest')]);
    // Nothing to be done about it, so nothing is said.
    a.ask({ ask: 'equip', id: 'bite', on: true });
    expect(a.no).toHaveLength(2);
    w.restart(w.save());
    expect(away(a)).toEqual(['grip']);
    a.put(HOME);
    a.ask({ ask: 'equip', id: 'grip', on: true });
    expect([away(a), 'unequipped' in a.own.life]).toEqual([[], false]);
  });

  it('gives nobody what isn’t hers, and lets nobody choose after a fight or dead', () => {
    const w = new Talk({ bornAs: 1 }), a = w.join('p-anna');
    for (const id of ['fireball', 'fireball'] as const) a.ask({ ask: 'equip', id, on: false });
    expect([away(a), a.no]).toEqual([[], ['You can’t do that', 'You can’t do that']]);
    a.ask({ ask: 'fell', prey: insectName('earthworm', 1, 2, 0) });
    a.ask({ ask: 'equip', id: 'grip', on: false });
    expect([away(a), a.no.at(-1)]).toEqual([[], expect.stringMatching(/fight/)]);
    w.run(FIGHT.peace + 1);
    a.put(HOME);
    a.ask({ ask: 'equip', id: 'grip', on: false });
    expect(away(a)).toEqual(['grip']);
    a.own.life.health = 0;
    a.ask({ ask: 'equip', id: 'grip', on: true });
    expect(away(a)).toEqual(['grip']);
  });

  it('answers no call from somebody who has put that away', () => {
    const w = new Talk({ bornAs: 1 }), a = w.join('p-anna'), call = { kind: 'call', at: { x: HOME.wx, y: 200, z: HOME.wz }, about: '' };
    a.say(call);
    expect(a.no).toEqual([]);
    a.ask({ ask: 'equip', id: 'call', on: false });
    a.say(call);
    expect(a.no).toEqual([putAway('call')]);
  });

  it('keeps all of it for whoever is learning, in the tutorial anthill', () => {
    const w = new Talk({}, {}), a = w.join('p-anna');
    a.ask({ ask: 'equip', id: 'bite', on: false });
    expect([away(a), a.no]).toEqual([[], ['You need them all in here']]);
  });
});

describe('two phones and their host', () => {
  it('each has what she chose, and what she put away is turned down for her alone', async () => {
    const room = new Room(), a = room.phone('p-anna'), b = room.phone('p-ben');
    await room.run(2500);
    const cant: string[][] = [[], []], WORM = insectName('earthworm', 9, -4, 1);
    [a, b].forEach((p, i) => p.link.onCant((id, words) => cant[i].push(`${id}: ${words}`)));
    const bites = (p: Phone): void => p.link.ask({ ask: 'ability', id: 'bite', does: 'does', target: { on: WORM, place: 12, at: [p.body!.at.wx, groundHeight(p.body!.at), p.body!.at.wz] }, stamina: 1 });
    a.link.ask({ ask: 'equip', id: 'bite', on: false });
    await room.run(300);
    expect([a.link.life.unequipped, b.link.life.unequipped]).toEqual([['bite'], undefined]);
    bites(a);
    bites(b);
    await room.run(300);
    expect(cant).toEqual([[`bite: ${putAway('bite')}`], []]);
    // Ben has bitten, and so he can't choose anew. Anna hasn't.
    a.link.ask({ ask: 'equip', id: 'bite', on: true });
    b.link.ask({ ask: 'equip', id: 'bite', on: false });
    await room.run(300);
    expect([a.link.life.unequipped, b.link.life.unequipped]).toEqual([undefined, undefined]);
    bites(a);
    await room.run(300);
    expect(cant[0]).toHaveLength(1);
  });
});

describe('the page', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '<div id="ui"></div><div id="app"></div>';
  });
  const open: { dispose(): void }[] = [];
  afterEach(() => {
    for (const o of open.splice(0)) o.dispose();
  });

  it('is in the menu: what there is, by category, in plain words, and tapping asks the host and shows its answer', () => {
    const now: { her: Equipped; why: string } = { her: HER, why: '' }, onEquip = vi.fn();
    const hud = new Hud({ settings: new SettingsBox(), changeSetting: () => {}, onLeave: () => {}, version: 'v', loadout: { her: () => now.her, world: () => DEFAULT_SETTINGS, whyKept: () => now.why, onEquip } });
    open.push(hud);
    document.getElementById('ui')?.append(hud.element);
    const find = <E extends HTMLElement>(what: string): E => document.querySelector(what) as E, toggle = (id: AbilityId): HTMLButtonElement => find(`[data-ability="${id}"] button`);
    (find('.hud-menu')).click();
    find('.panel-abilities').click();
    const page = find('.abilities');
    expect(page.hidden).toBe(false);
    expect([...page.querySelectorAll('h3')].map((h) => h.textContent)).toEqual(['Mandibles', 'Abdomen', 'Antennae', 'Communication']);
    // Of the stings she reads of her own two, never of another species'.
    expect([...page.querySelectorAll<HTMLElement>('[data-ability]')].map((row) => row.dataset.ability)).toEqual(['bite', 'grip', 'sting', 'sense', 'call']);
    now.her = { ...HER, speciesId: 'solenopsis-geminata' };
    for (let i = 0; i < 6; i += 1) (hud as unknown as { panel: { pass(dt: number, soon: boolean): void } }).panel.pass(0, true);
    expect([...page.querySelectorAll<HTMLElement>('[data-ability]')].map((row) => row.dataset.ability)).toEqual(['bite', 'grip', 'sting', 'markSting', 'sense', 'call']);
    now.her = HER;
    for (const id of ['bite', 'grip', 'call', 'sense'] as const) expect(find(`[data-ability="${id}"]`).textContent).toContain(ABILITIES[id].says);
    expect(page.querySelector('.set-note')).toBeNull();
    toggle('grip').click();
    expect(onEquip).toHaveBeenCalledWith('grip', false);
    expect(toggle('grip').getAttribute('aria-checked')).toBe('true');
    now.her = { ...HER, unequipped: ['grip'] };
    for (let i = 0; i < 6; i += 1) (hud as unknown as { panel: { pass(dt: number, soon: boolean): void } }).panel.pass(0, true);
    expect([toggle('grip').getAttribute('aria-checked'), toggle('bite').getAttribute('aria-checked')]).toEqual(['false', 'true']);
    toggle('grip').click();
    expect(onEquip).toHaveBeenLastCalledWith('grip', true);
    find('.abilities .set-back').click();
    expect([page.hidden, find('.panel-home').hidden]).toEqual([true, false]);
  });

  it('says why nothing can be changed, lets nobody press it then, and what isn’t hers yet', () => {
    const now = { why: ['You need them all in here', ''] }, page = new AbilitiesPage({ her: () => ({ ...HER, unequipped: ['call'] }), world: () => DEFAULT_SETTINGS, whyKept: (on) => now.why[+on], onEquip: () => {}, onBack: () => {}, onResume: () => {} });
    open.push(page);
    page.show(true);
    const off = (): boolean[] => [...page.element.querySelectorAll<HTMLButtonElement>('[role="switch"]')].map((b) => b.disabled);
    expect([page.element.querySelector('.set-note')?.textContent, off()]).toEqual(['You need them all in here', [true, true, true, true, false]]);
    now.why = ['Go home', 'Go home'];
    page.pass();
    expect([page.element.querySelector('.set-note')?.textContent, off()]).toEqual(['Go home', [true, true, true, true, true]]);
    expect(lockedWords(HER, 'bite', DEFAULT_SETTINGS)).toBe('');
    expect([lockedWords({ ...HER, growth: 0 }, 'fireball', DEFAULT_SETTINGS), lockedWords(HER, 'fireball', DEFAULT_SETTINGS)]).toEqual(['From Juvenile on', 'You haven’t learned this yet']);
  });

  it('and a slot or a key for what is put away does nothing but say so', () => {
    const controls = new Controls(document.getElementById('app') as HTMLElement);
    open.push(controls);
    cockpit.abilities.step(0.1, { ...HER, stamina: 1, spent: false }, DEFAULT_SETTINGS, { unequipped: ['bite'] });
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB' }));
    expect(cockpit.notice).toBe(putAway('bite'));
    expect(cockpit.abilities.wish('bite')).toBeNull();
  });
});
