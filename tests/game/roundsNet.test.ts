/** The quests that come again over real connections: two phones in one room, with lag and lost signal between. What counts for what is in `roundsHost.test.ts`. */
import { describe, expect, it } from 'vitest';
import type { Happened } from '../../src/game/life/happenings';
import type { Life } from '../../src/game/life/life';
import type { RoomSave } from '../../src/game/net/Host';
import { hereNow, journalOf } from '../../src/game/quest/journal';
import type { Profile } from '../../src/game/quest/profile';
import { WORLD_QUESTS } from '../../src/game/quest/quests';
import { boardOf, payOf, turnsAt, type RoundQuest } from '../../src/game/quest/rounds';
import type { Journal } from '../../src/game/quest/view';
import { BEFORE } from '../../src/game/school/contract';
import { Room, type Phone } from './netRig';

/** The world's quests with the first ones first: the lessons that wait until she meets something are no part of the introduction (`firsts.test.ts`). */
const INTRO = [...WORLD_QUESTS].sort((a, b) => Number(a.meets !== undefined) - Number(b.meets !== undefined));

const LEVEL = 10, LONG = turnsAt(0);
type Hers = { life: Life; profile: Profile };
const recordOf = (room: Room, p: Phone): Hers => (room.host as unknown as { members: Map<string, Hers> }).members.get(p.player)!;
/** What this phone shows: made of what it was told, and of nothing else. */
const journal = ({ link, body }: Phone): Journal => journalOf(link.profile, link.life.home ?? 'n:0', hereNow(null, body!.at, link.worldMs(), link.life.level, link.status.state === 'solo'));
const walk = (p: Phone, heading: number, push = 1): void => { Object.assign(p.drive, { heading, push, sprint: true }); };

/** A round in which everybody at the first nest is asked to look around it. */
const ROUND = [...Array(200).keys()].find((r) => r > 0 && boardOf('local', 'n:0', r, false).some((q) => q.is.id === 'doorstep'))!;
const QUEST: RoundQuest = boardOf('local', 'n:0', ROUND, false).find((q) => q.is.id === 'doorstep')!;

/** Two who live there, through with the introduction, `late` ms before the round turns. */
async function two(late = LONG - 60_000): Promise<{ room: Room; a: Phone; b: Phone; paid: (p: Phone) => number[] }> {
  const room = new Room(), a = room.phone('p-anna', { net: { latencyMs: 90, jitterMs: 40 } }), b = room.phone('p-ben', { net: { latencyMs: 40, jitterMs: 20 } });
  await room.run(2500);
  const saved = JSON.parse(JSON.stringify(room.host.save(room.t))) as RoomSave & { bornAt: number; people: { life: Life; profile: Profile }[] };
  Object.assign(saved, { bornAt: room.t - turnsAt(ROUND) + late });
  for (const p of saved.people) {
    Object.assign(p.life, { level: LEVEL, xp: 0 });
    Object.assign(p.profile, { school: BEFORE, quests: INTRO.map(({ id }) => ({ id, revision: 1, nest: 'n:0', done: 9, status: 'done', counted: [] })) });
  }
  const heard = new Map<Phone, Happened[]>([[a, []], [b, []]]);
  for (const [p, all] of heard) p.link.happenings.on('finished', (h) => all.push(h));
  room.restart(saved);
  await room.run(8000);
  expect([a.link.status.state, b.link.status.state]).toEqual(['online', 'online']);
  return { room, a, b, paid: (p) => heard.get(p)!.flatMap((h) => (h.what === 'finished' && h.who === p.link.me ? [h.xp] : [])) };
}

describe('two phones in one room', () => {
  it('show the same work without being told of it, each gets on with it by herself, and each is paid once for her own', async () => {
    const { room, a, b, paid } = await two(), names = (p: Phone): string[] => journal(p).quests.filter((q) => q.again !== undefined).map((q) => q.id), row = (p: Phone) => journal(p).quests.find((q) => q.id === QUEST.name);
    expect(names(a)).toHaveLength(5);
    expect(names(b)).toEqual(names(a));
    expect(names(a)).toContain(QUEST.name);
    a.link.ask({ ask: 'take', quest: QUEST.name });
    await room.run(600);
    expect([row(a)?.again?.mine, row(b)?.again?.mine]).toEqual([true, false]);
    // The one walks and walks, and the other goes a little way.
    walk(a, 0);
    walk(b, 2.5);
    await room.run(17_000);
    walk(b, 2.5, 0);
    await room.run(1000);
    expect(row(b)!.done).toBeGreaterThan(0);
    expect(row(b)!.done).toBeLessThan(QUEST.count);
    for (let i = 0; i < 12 && row(a)?.finished !== true; i += 1) await room.run(6000);
    const pay = payOf(QUEST.share, LEVEL);
    expect(row(a)).toMatchObject({ finished: true, xp: pay });
    expect([paid(a), paid(b)]).toEqual([[pay], []]);
    expect([recordOf(room, a).life.xp, recordOf(room, b).life.xp]).toEqual([pay, 0]);
    // Hers is hers, whatever has become of the other's, and nobody is told of it.
    expect(b.link.profile.tally.local).toBe(0);
    walk(b, 2.5);
    for (let i = 0; i < 12 && row(b)?.finished !== true; i += 1) await room.run(6000);
    expect([paid(a), paid(b)]).toEqual([[pay], [pay]]);
  }, 60_000);

  it('a connection that breaks, a server that starts anew and a message said twice pay nobody twice', async () => {
    const { room, a, paid } = await two();
    walk(a, 0);
    for (let i = 0; i < 12 && paid(a).length === 0; i += 1) await room.run(6000);
    const pay = payOf(QUEST.share, LEVEL), xp = recordOf(room, a).life.xp;
    expect(paid(a)).toEqual([pay]);
    a.breakWire();
    for (let i = 0; i < 3; i += 1) a.link.ask({ ask: 'take', quest: QUEST.name });
    await room.run(5000);
    room.restart(room.host.save(room.t));
    walk(a, Math.PI);
    await room.run(30_000);
    expect(a.link.status.state).toBe('online');
    expect(paid(a)).toEqual([pay]);
    expect(recordOf(room, a).life.xp).toBe(xp);
    expect(a.link.profile.rounds.filter((r) => r.id === 'doorstep' && r.round === ROUND)).toEqual([expect.objectContaining({ status: 'done', paid: pay })]);
  }, 60_000);

  it('when the round turns both have the new ones at once, and she who was at one still has it', async () => {
    const { room, a, b } = await two(14_000), open = (p: Phone): string[] => journal(p).quests.filter((q) => q.again !== undefined && !q.finished).map((q) => q.id);
    a.link.ask({ ask: 'take', quest: QUEST.name });
    await room.run(1000);
    expect(open(b)).toContain(QUEST.name);
    await room.run(6000);
    const next = [...boardOf('local', 'n:0', ROUND + 1, false), ...boardOf('regional', 'kealia', ROUND + 1, false)].map((q) => q.name);
    expect(open(b)).toEqual(next);
    expect(open(a)).toEqual([QUEST.name, ...next]);
    // Their phones know when that is without being told.
    expect(journal(a).boards![0].turnsAt).toBe(turnsAt(ROUND + 1));
  }, 60_000);
});
