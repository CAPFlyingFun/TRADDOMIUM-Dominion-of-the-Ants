/** In the way for real: guardians on the real ground, with something after her that can't walk through them (`guard/stand.ts`, `fight/inTheWay.ts`). An ant stands in for the animals that will attack one day. */
import { describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { reachOf } from '../../src/game/abilities/table';
import { bodyLength } from '../../src/game/ants/kinds';
import { RUSH } from '../../src/game/ants/paces';
import { GUARD_NUMBERS } from '../../src/game/guard/contract';
import { grownLife } from '../../src/game/life/life';
import { mostOf } from '../../src/game/life/stats';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { apart, Beast, DT, floor, nest, offHome, QUIET, Some, type Player } from './guardRig';

const from = (p: Player, degrees: number, cm: number): WorldPoint => world(p.her.at.wx + Math.cos((degrees * Math.PI) / 180) * cm, p.her.at.wz + Math.sin((degrees * Math.PI) / 180) * cm);
const REACH = 0.55, aims = (p: Player): string[] => p.guards.doings.map((d) => d.aim);
/** Which way from her this is, degrees. */
const turnOf = (p: Player, { at }: { readonly at: WorldPoint }): number => (Math.atan2(at.wz - p.her.at.wz, at.wx - p.her.at.wx) * 180) / Math.PI;
const off = (a: number, b: number): number => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

/** They are after her for so many seconds, straight at her all the time or round and round her. How long one of them could have bitten her, and how near the nearest came, from skin to skin. */
async function chased(s: Some, beasts: readonly Beast[], seconds: number, round = 0): Promise<{ near: number; least: number }> {
  let near = 0, least = Infinity;
  s.dt = 1 / 60;
  await s.run(seconds, () => {
    for (const b of beasts) {
      b.toHer();
      if (b.gap < 1.2) b.turn = (b.turn as number) + round;
      b.step(s.dt);
    }
    const gap = Math.min(...beasts.map((b) => b.gap));
    least = Math.min(least, gap);
    if (gap < REACH) near += s.dt;
  });
  s.dt = DT;
  return { near, least };
}

describe('somebody is after her', () => {
  it('one stands in his way and the others close the ways round, and neither straight on nor round her does he get to her', async () => {
    const s = new Some(true), p = await s.join('p-anna'), b = new Beast(p, 'i:runner:1.1.0', from(p, 40, 12));
    await s.run(3);
    p.threats = [b.threat];
    await s.run(1);
    expect(aims(p)).toEqual(['between', 'between', 'between']);
    expect(p.guards.doings.map((d) => d.why).sort()).toEqual(['closes a way round', 'closes a way round', 'stands in his way']);
    const [first] = p.guards.doings.filter((d) => d.why === 'stands in his way');
    expect(off(turnOf(p, first.body), turnOf(p, b.body))).toBeLessThan(8);
    for (const d of p.guards.doings) expect(apart(d.body, p.her)).toBeLessThan(3);
    const straight = await chased(s, [b], 5), round = await chased(s, [b], 5, 1.2);
    console.log('held off', JSON.stringify({ straight, round }));
    expect(straight.near + round.near).toBeLessThan(0.3);
    expect(Math.min(straight.least, round.least)).toBeGreaterThan(0.3);
    // The same one walks through them as everybody did before, and is at her at once.
    const t = new Some(true), q = await t.join('p-anna'), c = new Beast(q, 'i:runner:1.1.0', from(q, 40, 12), 'worker', false);
    await t.run(3);
    q.threats = [c.threat];
    await t.run(1);
    expect((await chased(t, [c], 5)).near).toBeGreaterThan(3.5);
  }, 60_000);

  it('three of them from three sides: each has one before her', async () => {
    const s = new Some(true), p = await s.join('p-anna'), all = [20, 140, 260].map((d, i) => new Beast(p, `i:runner:1.1.${i}`, from(p, d, 12)));
    await s.run(3);
    p.threats = all.map((b) => b.threat);
    await s.run(1.2);
    const turns = p.guards.doings.map((d) => turnOf(p, d.body));
    for (const b of all) expect(Math.min(...turns.map((t) => off(t, turnOf(p, b.body))))).toBeLessThan(10);
    const { near } = await chased(s, all, 4);
    console.log('three straight on', near);
    expect(near).toBeLessThan(0.5);
  }, 60_000);

  it('she runs for it, and they keep behind her, between the two', async () => {
    const s = new Some(true), p = await s.join('p-anna'), b = new Beast(p, 'i:runner:1.1.0', from(p, 200, 6));
    await s.run(3);
    p.threats = [b.threat];
    await s.run(0.5);
    p.pace = RUSH;
    p.toward(from(p, 20, 300));
    let n = 0, between = 0;
    s.dt = 1 / 60;
    await s.run(4, () => {
      b.toHer();
      b.step(s.dt);
      n += 1;
      const [first] = p.guards.doings.filter((d) => d.why === 'stands in his way');
      if (first !== undefined && off(turnOf(p, first.body), turnOf(p, b.body)) < 35 && apart(first.body, p.her) < apart(b.body, p.her)) between += 1;
    });
    console.log('on the run', between / n, b.gap);
    expect(between / n).toBeGreaterThan(0.8);
    expect(b.gap).toBeGreaterThan(REACH * 0.8);
  }, 60_000);

  it('when it is over they are behind her again, and stand', async () => {
    const s = new Some(true), p = await s.join('p-anna'), b = new Beast(p, 'i:runner:1.1.0', from(p, 40, 10));
    await s.run(3);
    p.threats = [b.threat];
    await chased(s, [b], 3, 0.8);
    p.threats = [];
    await s.run(6);
    expect(aims(p)).toEqual(['follows', 'follows', 'follows']);
    for (const d of p.guards.doings) {
      expect(d.body.speed).toBeLessThan(0.2);
      expect(apart(d.body, p.her)).toBeGreaterThan(2);
      expect(apart(d.body, p.her)).toBeLessThan(8);
    }
    // Far off, or after somebody else, it is nobody's business.
    p.threats = [{ ...b.threat, at: from(p, 0, GUARD_NUMBERS.wards.within + 5) }, { ...b.threat, after: 'a77' }];
    await s.run(1);
    expect(aims(p)).toEqual(['follows', 'follows', 'follows']);
  }, 60_000);

  it('whoever is hurt or out of breath keeps to the far side of her, also when it begins after that', async () => {
    const s = new Some(true), p = await s.join('p-anna'), b = new Beast(p, 'i:runner:1.1.0', from(p, 40, 9));
    await s.run(3);
    const [one, , three] = p.guards.doings;
    s.host.struck('i:runner:1.1.0', one.name, 0.8 * mostOf(grownLife(one.name, 'worker'), 'health'));
    three.body.stamina = 0;
    three.body.spent = true;
    await s.run(0.5);
    p.threats = [b.threat];
    await s.run(1.5);
    expect(aims(p)).toEqual(['hurt', 'between', 'spent']);
    const him = turnOf(p, b.body);
    for (const d of [one, three]) expect(off(turnOf(p, d.body), him)).toBeGreaterThan(110);
    expect(off(turnOf(p, p.guards.doings[1].body), him)).toBeLessThan(10);
    // They are no wall, and nobody has to go round them.
    expect(p.guards.doings.map((d) => d.doing)).toEqual(['escorts', 'wards', 'escorts']);
  }, 60_000);

  it('one who only leans on them is stopped between two, and then nobody moves any more', async () => {
    const s = new Some(true), p = await s.join('p-anna'), b = new Beast(p, 'i:runner:1.1.0', from(p, 40, 12));
    await s.run(3);
    p.threats = [b.threat];
    await s.run(1);
    await chased(s, [b], 2);
    const turn = turnOf(p, b.body), stood = p.guards.doings.map((d) => ({ at: d.body.at, height: d.body.height }));
    const { near } = await chased(s, [b], 3);
    // If they turned with him he would slide on, and round and round they would go.
    expect(near).toBe(0);
    expect(off(turnOf(p, b.body), turn)).toBeLessThan(6);
    p.guards.doings.forEach((d, i) => expect(apart(d.body, stood[i])).toBeLessThan(0.15));
    // They look at him, and not where they came from.
    for (const { body, why } of p.guards.doings) if (why === 'stands in his way') expect(((b.body.at.wx - body.at.wx) * body.forward.x + (b.body.at.wz - body.at.wz) * body.forward.z) / apart(body, b.body)).toBeGreaterThan(0.8);
  }, 60_000);

  it('and one of them alone keeps before him for the most part, with a step to the side, wherever he comes from', async () => {
    const all: number[] = [];
    for (let k = 0; k < 8; k += 1) {
      const s = new Some(true), p = await s.join('p-anna', { settings: { ...QUIET, guardWorkers: 1, guardMajors: 0 } }), b = new Beast(p, 'i:runner:1.1.0', from(p, k * 45 - 180, 9 + (k % 4)));
      await s.run(3);
      p.threats = [b.threat];
      await s.run(1);
      expect(p.guards.doings).toHaveLength(1);
      all.push((await chased(s, [b], 5)).near);
    }
    console.log('one alone', all.map((v) => v.toFixed(1)).join(' '));
    // Seconds out of five that he was at her.
    expect(all.reduce((sum, v) => sum + v, 0) / all.length).toBeLessThan(1.2);
    expect(all.filter((v) => v < 1).length).toBeGreaterThanOrEqual(5);
  }, 120_000);

  it('whoever has got through is walked out again, and not caught between them', async () => {
    const s = new Some(true), p = await s.join('p-anna'), b = new Beast(p, 'i:runner:1.1.0', from(p, 40, 12));
    await s.run(3);
    p.threats = [b.threat];
    await s.run(1);
    // As if he had hopped over them.
    Object.assign(b.body, { at: from(p, 220, 0.45), height: p.her.height });
    expect(b.gap).toBeLessThan(REACH);
    const { near } = await chased(s, [b], 4);
    console.log('walked out after', near);
    expect(near).toBeLessThan(1);
    expect(b.gap).toBeGreaterThan(REACH);
  }, 60_000);

  it('in a tunnel it is before her and behind her', async () => {
    const s = new Some(true), p = await s.join('p-anna', floor('queen')), r = nest.plan.rooms.find((o) => o.name === 'queen')!, b = new Beast(p, 'i:runner:1.1.0', offHome(r.at.x - 2, r.at.z));
    b.body.height = p.her.height;
    await s.run(2);
    p.threats = [b.threat];
    await s.run(1.5);
    const him = turnOf(p, b.body), first = p.guards.doings.find((d) => d.why === 'stands in his way')!;
    expect(off(turnOf(p, first.body), him)).toBeLessThan(25);
    expect(Math.abs(first.body.height - p.her.height)).toBeLessThan(0.6);
    // Up there on the ground nobody is after her down here.
    p.threats = [{ ...b.threat, at: p.her.at, height: nest.base + 5 }];
    await s.run(0.5);
    expect(aims(p)).toEqual(['follows', 'follows', 'follows']);
  }, 60_000);
});

describe('and she herself', () => {
  it('goes where she wants to as if they weren’t there: they neither push her nor stop her, however near they stand', async () => {
    const goes = async (threat: boolean): Promise<WorldPoint[]> => {
      const s = new Some(true), p = await s.join('p-anna'), b = new Beast(p, 'i:runner:1.1.0', from(p, 0, 6)), way: WorldPoint[] = [];
      await s.run(3);
      if (threat) p.threats = [b.threat];
      await s.run(1);
      if (threat) expect(Math.min(...p.far)).toBeLessThan(2.5);
      // Right through those who stand before her, about, and across.
      for (const [x, z] of [[1, 0], [-1, 0.2], [0, 1], [0.6, -1]] as const) {
        p.goes = { x, z };
        await s.run(0.8, () => {
          b.toHer();
          b.step();
          way.push(p.her.at);
        });
      }
      return way;
    };
    expect(await goes(true)).toEqual(await goes(false));
  }, 60_000);

  it('is no way from one side of her to the other: whoever has to be there goes past her', async () => {
    const s = new Some(true), p = await s.join('p-anna');
    await s.run(4);
    let least = Infinity;
    // Now here, now there, and always on the other side.
    for (const d of [40, 220, 130, 310, 85, 265]) {
      const b = new Beast(p, 'i:runner:1.1.0', from(p, d, 7));
      p.threats = [b.threat];
      s.dt = 1 / 60;
      await s.run(1.2, () => {
        b.toHer();
        b.step(s.dt);
        least = Math.min(least, ...p.far);
      });
    }
    console.log('nearest to her middle', least.toFixed(2));
    expect(least).toBeGreaterThan(0.15);
  }, 60_000);
});

describe('and what she has told them', () => {
  it('one who waits somewhere waits there, one who keeps out of fights stands in his way all the same, and come back means come back', async () => {
    const s = new Some(true), p = await s.join('p-anna'), b = new Beast(p, 'i:runner:1.1.0', from(p, 40, 9));
    await s.run(3);
    const [one, two, three] = p.guards.doings.map((d) => d.name);
    p.link.order({ who: 'one', one, order: 'stay', far: 'normal' });
    p.link.order({ who: 'one', one: two, mode: 'passive', far: 'normal' });
    await s.run(1);
    p.threats = [b.threat];
    await s.run(1.5);
    expect(aims(p)).toEqual(['stays', 'between', 'between']);
    const stood = p.guards.doings[0].body.at;
    await s.run(2);
    expect(Math.hypot(p.guards.doings[0].body.at.wx - stood.wx, p.guards.doings[0].body.at.wz - stood.wz)).toBeLessThan(0.3);
    // Two for one: straight in his way, and one way round.
    expect(p.guards.doings.slice(1).map((d) => d.why).sort()).toEqual(['closes a way round', 'stands in his way']);
    // Called back she comes, whoever is there, and when she is there she stands in his way again.
    const body = p.guards.doings[2].body;
    Object.assign(body, { at: from(p, 220, 60) });
    p.link.order({ who: 'one', one: three, order: 'regroup', far: 'normal' });
    await s.run(0.5);
    expect(p.guards.doings[2]).toMatchObject({ aim: 'follows', why: 'was told to come back' });
    await s.run(9);
    expect(p.guards.doings[2].aim).toBe('between');
  }, 60_000);

  it('and whoever was called back is back as soon as she stands where she follows, however far off she is to keep', async () => {
    for (const far of ['close', 'normal', 'far'] as const) {
      const s = new Some(true), p = await s.join('p-anna');
      await s.run(3);
      for (const d of p.guards.doings) Object.assign(d.body, { at: from(p, 220, 40) });
      p.link.order({ who: 'guardians', order: 'regroup', far });
      await s.run(0.5);
      expect(p.guards.doings.map((d) => d.why)).toEqual(Array(3).fill('was told to come back'));
      await s.run(10);
      expect([far, ...p.guards.doings.map((d) => d.why)]).toEqual([far, ...Array<string>(3).fill('keeps by her side')]);
    }
  }, 60_000);

  it('nobody can be sent after a player, whatever she is called and however that is said', async () => {
    const s = new Some(true), p = await s.join('p-anna'), her = (name: string, why: 'hers' | 'ordered' | 'called' | 'prowls') => ({ prey: name, why, most: 6, cling: () => false, toward: () => null, leave: () => undefined });
    await s.run(2);
    for (const name of ['a7', 'g:a7:1', 'c:n:0:3', 'h:4']) for (const why of ['hers', 'called', 'ordered', 'prowls'] as const) {
      p.hunt = her(name, why);
      p.bites = why === 'hers';
      for (const order of [{ order: 'mine' }, { order: 'attack', aim: { sort: 'insect', name, title: 'Worm', at: { x: p.her.at.wx + 3, y: p.her.height, z: p.her.at.wz } } }, { mode: 'aggressive' }] as const) {
        p.link.order({ who: 'guardians', far: 'normal', ...order });
        await s.run(0.4);
        expect(aims(p)).not.toContain('fights');
      }
    }
  }, 60_000);
});

it('the numbers fit together: nobody can bite over whoever stands before her, he as little as she, nor lean in between two far enough', () => {
  const { room, ring } = GUARD_NUMBERS.wards;
  for (const kind of ['worker', 'soldier', 'flyer'] as const) for (const caste of ['worker', 'soldier', 'flyer'] as const) for (const growth of [0.25, 0.5, 0.749]) for (const guard of ['worker', 'soldier'] as const) {
    const his = bodyLength(kind, DEFAULT_SETTINGS), hers = bodyLength({ kind: caste, growth }, DEFAULT_SETTINGS), a = bodyLength(guard, DEFAULT_SETTINGS), keeps = room * (his + a), reach = reachOf('bite', his);
    // From middle to middle: how far off she keeps him, and from where either could bite.
    const out = Math.max(room * (a + hers), (hers + his) / 2 + reach - keeps + ring.spare), held = out + keeps, says = `${kind} after a ${caste} of ${growth}, a ${guard} before her`;
    expect(held, says).toBeGreaterThan((hers + his) / 2 + reach + 0.2);
    expect(held, says).toBeGreaterThan((hers + his) / 2 + reachOf('bite', hers));
    // In the niche between two of them he is a little nearer.
    const half = (ring.apart * keeps) / 2;
    expect(Math.sqrt(out ** 2 - half ** 2) + Math.sqrt(keeps ** 2 - half ** 2), says).toBeGreaterThan((hers + his) / 2 + reach + 0.04);
  }
});
