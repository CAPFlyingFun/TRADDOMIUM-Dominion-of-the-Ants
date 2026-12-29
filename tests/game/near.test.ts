/** Which of her first quests comes forward as she goes about, in her own nest and outside. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { Pins } from '../../src/game/controls/pins';
import { looseShelf } from '../../src/game/app/shelf';
import type { Standing } from '../../src/game/guide/aims';
import { Near } from '../../src/game/guide/Near';
import { NEAR } from '../../src/game/quest/quests';
import type { QuestRow } from '../../src/game/quest/view';

const row = (id: string, finished = false): QuestRow => ({ id, title: id, why: '', task: '', layer: 'personal', done: 0, of: 1, finished, intro: false, xp: 0, seeks: null, ...(finished ? {} : { early: true }) });
const put = (x: number): Standing => ({ at: world(x, 0), height: 0 });

describe('one of her first quests', () => {
  const setUp = (things: Record<string, number>, sees = true) => {
    const near = new Near(({ id }) => (id in things ? put(things[id]) : null), () => sees), pins = new Pins(looseShelf());
    let quests = Object.keys(things).map((id) => row(id));
    const go = (x: number, seconds = 0.6, within = false, busy = false): string | undefined => {
      for (let t = 0; t < seconds; t += 0.1) pins.near = near.update(put(x), quests, pins.shown(quests), within, busy, 0.1);
      return pins.shown(quests)[0]?.id;
    };
    return { near, pins, go, done: (id: string) => { quests = quests.map((q) => (q.id === id ? row(id, true) : q)); }, get quests() { return quests; } };
  };

  it('comes forward within half a metre, stays until she has been well away for a while, and then the first is hers again', () => {
    const { go } = setUp({ dew: 0, sweet: 400, blade: 900 });
    expect([NEAR.outside, NEAR.worm]).toEqual([50, 50]);
    expect([go(200), go(345), go(355)]).toEqual(['dew', 'dew', 'sweet']);
    // To and fro over the edge nothing changes, nor right beside another one.
    expect([go(345), go(355), go(300, NEAR.after - 1), go(330), go(890, NEAR.after - 1)]).toEqual(['sweet', 'sweet', 'sweet', 'sweet', 'sweet']);
    expect(go(600, 3)).toBe('dew');
  });

  it('is over when it is done, and gives way to what she picked herself', () => {
    const s = setUp({ dew: 0, sweet: 400, blade: 900 });
    expect(s.go(390)).toBe('sweet');
    s.done('sweet');
    expect(s.go(390)).toBe('dew');
    s.pins.toggle('blade', s.quests);
    s.pins.toggle('dew', s.quests);
    expect([s.go(5), s.pins.shown(s.quests).map((q) => q.id)]).toEqual(['blade', ['blade']]);
  });

  it('has to be much nearer in a nest, and to be seen; and with something in her jaws nothing comes forward', () => {
    const things = { pool: 0, store: 30 };
    expect([setUp(things).go(20, 1, true), setUp(things).go(26, 1, true), setUp(things, false).go(26, 1, true), setUp(things).go(26, 1, true, true)]).toEqual(['pool', 'store', 'pool', 'pool']);
  });

  it('is only one of the first ones: those that come again never are', () => {
    const near = new Near(() => put(0), () => true), again = { ...row('seed-run') };
    delete (again as { early?: true }).early;
    for (let i = 0; i < 20; i += 1) expect(near.update(put(0), [again], [], false, false, 0.1)).toBeNull();
  });
});
