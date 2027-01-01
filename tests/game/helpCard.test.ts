// @vitest-environment jsdom
/** The alert about her own ant while the player goes about as an animal (`controls/HelpCard.ts`), and the mark that says where she is (`map/waypoints.ts`). */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { looseShelf } from '../../src/game/app/shelf';
import { helpOf, type Help } from '../../src/game/control/help';
import { HelpCard, STAYS } from '../../src/game/controls/HelpCard';
import { Waypoints } from '../../src/game/map/waypoints';

const stuck = helpOf({ health: 1, isStuck: true, far: 240 }, null), danger = helpOf({ health: 0.12, isStuck: true, far: 240 }, null);

function card(): { can: 'none' | 'far' | 'near'; readonly it: HelpCard; now: Help | null; fights: boolean; located: boolean; readonly did: string[]; runs(seconds: number, free?: boolean): void; readonly isOn: boolean; readonly has: boolean } {
  const did: string[] = [], o = {
    can: 'none' as 'none' | 'far' | 'near', now: null as Help | null, fights: false, located: false, did, it: null as unknown as HelpCard,
    runs(seconds: number, free = true) { for (let t = 0; t < seconds; t += 0.1) o.it.pass(0.1, free); },
    get isOn() { return !o.it.element.hidden; }, get has() { return !o.it.button.hidden; },
  };
  o.it = new HelpCard({ now: () => o.now, fights: () => o.fights, located: () => o.located, rescue: () => o.can, on: (does) => void did.push(does) });
  return o;
}

describe('the alert', () => {
  it('is not there while she needs nobody. It comes once, says what is the matter, and folds up into a button that stays', () => {
    const c = card();
    c.runs(1);
    expect([c.isOn, c.has]).toEqual([false, false]);
    c.now = stuck;
    c.runs(1);
    expect([c.isOn, c.has]).toEqual([true, true]);
    expect(c.it.element.textContent).toBe('Your ant needs assistance!Your ant is 2.4 m away and struggling to follow.LocateRescueReturn');
    // Nobody here could carry her.
    expect((c.it.element.querySelector('[data-does=rescue]') as HTMLElement).hidden).toBe(true);
    c.runs(STAYS);
    expect([c.isOn, c.has]).toEqual([false, true]);
    c.runs(120);
    expect(c.isOn).toBe(false);
    c.it.button.click();
    c.runs(0.1);
    expect(c.isOn).toBe(true);
    c.now = null;
    c.runs(0.1);
    expect([c.isOn, c.has]).toEqual([false, false]);
  });

  it('has Rescue as long as the animal can carry her, and shows when it is too far off for that', () => {
    const c = card(), rescue = c.it.element.querySelector('[data-does=rescue]') as HTMLElement, seen = (can: typeof c.can): unknown => {
      c.can = can;
      c.runs(0.1);
      return [rescue.hidden, rescue.classList.contains('is-far')];
    };
    c.now = stuck;
    expect([seen('far'), seen('near'), seen('none'), seen('far')]).toEqual([[false, true], [false, false], [true, false], [false, true]]);
    rescue.click();
    c.runs(0.1);
    // It makes way for the words, and for where she is.
    expect([c.did, c.isOn]).toEqual([['rescue'], false]);
  });

  it('keeps out of a fight: only the button is there, and the card comes when it is over', () => {
    const c = card();
    c.fights = true;
    c.now = stuck;
    c.runs(10);
    expect([c.isOn, c.has]).toEqual([false, true]);
    c.fights = false;
    c.runs(0.2);
    expect(c.isOn).toBe(true);
  });

  it('an emergency opens it once more, in red, and it doesn’t fall back to the lesser one', () => {
    const c = card();
    c.now = stuck;
    c.runs(STAYS + 1);
    c.now = danger;
    c.runs(0.2);
    expect([c.isOn, c.it.element.classList.contains('is-danger'), c.it.element.querySelector('strong')!.textContent]).toEqual([true, true, 'Your ant is in danger!']);
    c.runs(STAYS);
    c.now = stuck;
    c.runs(0.2);
    expect(c.isOn).toBe(false);
  });

  it('Locate and Return say so to the world, and it makes way. A place is kept for a third button', () => {
    const c = card();
    c.now = stuck;
    c.runs(0.2);
    (c.it.element.querySelector('[data-does=locate]') as HTMLElement).click();
    c.runs(0.1);
    expect([c.did, c.isOn]).toEqual([['locate'], false]);
    c.it.button.click();
    c.located = true;
    c.runs(0.1);
    expect(c.it.element.querySelector('[data-does=locate]')!.getAttribute('aria-pressed')).toBe('true');
    (c.it.element.querySelector('[data-does=return]') as HTMLElement).click();
    expect(c.did).toEqual(['locate', 'return']);
    expect((c.it.element.querySelector('.card-room') as HTMLElement).hidden).toBe(true);
  });

  it('waits while something else is in front of the player', () => {
    const c = card();
    c.now = stuck;
    c.runs(1, false);
    expect(c.isOn).toBe(false);
    c.runs(0.2);
    expect(c.isOn).toBe(true);
  });
});

describe('the mark on her', () => {
  it('goes with her, is on the map and on the compass before any other, and is kept nowhere', () => {
    const shelf = looseShelf(), points = new Waypoints(shelf), mine = points.add(world(10, 10), 0, 'Dew')!, her = { name: 'Your ant', on: 'a1', height: 3, picture: null };
    points.locate({ ...her, at: world(100, 0) });
    expect([points.isSeeking, points.active?.name, points.all.map(({ name }) => name), points.marks.map(({ name }) => name)]).toEqual([true, 'Your ant', ['Dew', 'Your ant'], ['Dew', 'Your ant']]);
    const { moves } = points;
    points.locate({ ...her, at: world(120, 0) });
    expect([points.active?.at, points.moves > moves]).toEqual([world(120, 0), true]);
    points.follow(() => 'still', 20);
    expect(new Waypoints(shelf).all.map(({ name }) => name)).toEqual(['Dew']);
    // Taken off on the map, or she is found: the one before is the one again.
    points.remove(points.active!.id);
    expect([points.isSeeking, points.active?.id]).toEqual([false, mine.id]);
  });
});
