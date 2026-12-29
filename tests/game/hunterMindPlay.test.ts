/**
 * How the fights with the jumping spider and the stag beetle come out, a few dozen of each (`balance/studies/hunters-arena.ts`). The study plays them by the hundred and writes down what came of it (`balance/results/hunters.json`): that has to have
 * been played with the numbers that are in the game. And with the real body along (`hunters/moves.ts`): a blow lands where its jaws are.
 */
import { describe, expect, it } from 'vitest';
import study from '../../balance/results/hunters.json';
import { Fight, fights, type Role } from '../../balance/studies/hunters-arena';
import type { HunterKey } from '../../src/game/hunters/contract';
import { Floor, STANDS } from '../../src/game/hunters/feet';
import { KINDS } from '../../src/game/hunters/kinds';
import { MINDS } from '../../src/game/hunters/mind/numbers';
import { Moves } from '../../src/game/hunters/moves';
import { mouthAt } from '../../src/game/hunters/places';
import { v3 } from '../../src/game/vec';
import { CREATURES } from '../../src/game/wild/species';
import { BEETLE, BOTH, SPIDER } from './hunterMindRig';

const worker = (plays: Role['plays'], skill = 0, more: Partial<Role> = {}): Role => ({ kind: 'worker', plays, skill, ...more });
const good = worker('dodges', 0.8, { saves: true }), middling = worker('dodges', 0.5), fighter: Role = { ...middling, kind: 'soldier' };
const guards: readonly Role[] = [{ kind: 'soldier', plays: 'guards', from: 13 }, worker('guards', 0, { from: 12 }), worker('guards', 0, { from: 14 })];

/** In so many percent of the fights they bring it down, and in so many the first of them lives. */
function percent(species: HunterKey, roles: readonly Role[], many = 40): { readonly win: number; readonly lives: number } {
  const all = fights(species, roles, many);
  return { win: (100 * all.filter((r) => r.by === 'won').length) / many, lives: (100 * all.filter((r) => r.left[0] > 0).length) / many };
}

describe('against the spider', () => {
  it('whoever only stands there or goes straight at her has no chance, and a good one alone a fair one', () => {
    expect(percent(SPIDER, [worker('stands')], 20).win).toBeLessThan(10);
    expect(percent(SPIDER, [worker('goes')], 20).win).toBeLessThan(10);
    const { win } = percent(SPIDER, [good]);
    expect(win).toBeGreaterThan(40);
    expect(win).toBeLessThan(90);
  });

  it('two of them nearly always win', () => {
    expect(percent(SPIDER, [middling, middling]).win).toBeGreaterThan(77);
    expect(percent(SPIDER, [fighter, fighter], 20).win).toBeGreaterThan(90);
  });

  it('a Juvenile lives when her three guardians stand in the way, and not when she stands there alone', () => {
    const young = worker('waits', 0, { stage: 'juvenile', from: 5.5 });
    expect(percent(SPIDER, [young, ...guards], 20).lives).toBeGreaterThanOrEqual(80);
    expect(percent(SPIDER, [young], 10).lives).toBeLessThan(20);
  });
});

describe('against the beetle', () => {
  it('whoever stands before it has no chance, and a good one alone about every second time', () => {
    expect(percent(BEETLE, [worker('goes')], 20).win).toBe(0);
    const { win } = percent(BEETLE, [good]);
    expect(win).toBeGreaterThan(25);
    expect(win).toBeLessThan(80);
  });

  it('three Workers or two Soldiers nearly always win', () => {
    expect(percent(BEETLE, [middling, middling, middling]).win).toBeGreaterThan(75);
    expect(percent(BEETLE, [fighter, fighter], 20).win).toBeGreaterThan(85);
  });
});

describe('whoever runs at the first sign', () => {
  it('gets away from either, a Juvenile too', () => {
    for (const species of BOTH) for (const stage of ['adult', 'juvenile'] as const) expect(percent(species, [worker('runs', 1, { stage })], 20).lives, `${species}, ${stage}`).toBeGreaterThanOrEqual(90);
  });
});

describe('with its body along', () => {
  it('a bite and a clamp land when somebody really is within reach of its jaws, no foot slides, and no joint jumps', () => {
    for (const [species, roles, attack] of [[SPIDER, [worker('goes'), middling], 'bite'], [BEETLE, [worker('goes')], 'clamp']] as const) {
      let many = 0;
      for (let seed = 1; seed <= 6; seed += 1) {
        const fight = new Fight(species, roles, seed * 977, { fps: 60 }), moves = new Moves(KINDS[species], fight.mind.moved.name, 1), floor = new Floor(fight.ground), mouth = v3(), p = v3(), { rig, feet } = moves;
        const joints = new Float64Array(rig.p.length), stood = new Float64Array(feet.at.length), mode = new Uint8Array(feet.mode.length);
        for (let frame = 0; fight.over === null && fight.t < 25; frame += 1) {
          fight.step();
          moves.step(fight.mind.moved, floor, 1 / 60);
          let most = 0, slid = 0;
          for (let j = 0; j < joints.length; j += 3) {
            moves.world(rig.p, j, p);
            most = Math.max(most, Math.hypot(p.x - joints[j], p.y - joints[j + 1], p.z - joints[j + 2]));
            joints[j] = p.x;
            joints[j + 1] = p.y;
            joints[j + 2] = p.z;
          }
          feet.mode.forEach((now, i) => {
            const o = i * 3;
            if (now === STANDS && mode[i] === STANDS) slid = Math.max(slid, Math.hypot(feet.at[o] - stood[o], feet.at[o + 1] - stood[o + 1], feet.at[o + 2] - stood[o + 2]));
            mode[i] = now;
          });
          stood.set(feet.at);
          if (frame > 5) {
            expect(slid, `${species} ${fight.mind.moved.act}`).toBeLessThan(1e-3);
            expect(most, `${species} ${fight.mind.moved.act}`).toBeLessThan(0.6);
          }
          const reach = mouthAt(moves, mouth);
          for (const blow of fight.blows) {
            if (blow.attack !== attack) continue;
            many += 1;
            const { body, length } = fight.ants.find((a) => a.name === blow.on) as (typeof fight.ants)[0];
            const gaps = [-0.3, 0, 0.3].map((k) => Math.hypot(body.at.wx + body.forward.x * length * k - mouth.x, body.height + 0.05 - mouth.y, body.at.wz + body.forward.z * length * k - mouth.z));
            expect(Math.min(...gaps), `${species} ${attack}`).toBeLessThan(reach + 0.05);
          }
        }
      }
      expect(many, species).toBeGreaterThan(4);
    }
  });
});

describe('the study', () => {
  it('was played with the numbers there are now, and says what it says of all that was asked for', () => {
    // Fails when a number of theirs was changed: run `npx vite-node balance/studies/hunters.ts` again (some minutes) and look at what it says.
    const { playedWith: { numbers, animals }, tables: { aims, who, worth } } = study;
    // How likely it is that one begins at all says nothing about a fight: there every one of them has decided to. Nor does it where and how many of them live.
    const played = (all: unknown): unknown => JSON.parse(JSON.stringify(all, (key, value: unknown) => (key === 'aggression' || key === 'lives' ? undefined : value)));
    expect(played(numbers)).toEqual(played(MINDS));
    for (const species of BOTH) expect(animals[species]).toEqual(JSON.parse(JSON.stringify({ stats: CREATURES[species].stats, mends: CREATURES[species].mends })));
    expect(aims.length).toBeGreaterThanOrEqual(13);
    expect(aims.filter((a) => a.met).length).toBeGreaterThanOrEqual(9);
    // Three castes, four stages, alone and in company, careless and careful, against both.
    expect(who).toHaveLength(3 * 4 * 2 * 2 * 2);
    expect(worth.map((w) => w.animal)).toEqual([...BOTH]);
  });
});
