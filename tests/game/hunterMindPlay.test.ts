/**
 * How the fights with those who fight back come out, a few dozen of each (`balance/studies/hunters-arena.ts`). The study plays them by the hundred and writes down what came of it (`balance/results/hunters.json`): that has to have been played with
 * the numbers that are in the game. And with the real body along (`hunters/moves.ts`): a blow lands where its jaws are.
 */
import { describe, expect, it } from 'vitest';
import study from '../../balance/results/hunters.json';
import { Fight, fights, type Role } from '../../balance/studies/hunters-arena';
import type { HunterKey } from '../../src/game/hunters/contract';
import { Floor, STANDS } from '../../src/game/hunters/feet';
import { KINDS, SCALES } from '../../src/game/hunters/kinds';
import { MINDS } from '../../src/game/hunters/mind/numbers';
import { Moves } from '../../src/game/hunters/moves';
import { mouthAt } from '../../src/game/hunters/places';
import { v3 } from '../../src/game/vec';
import { CREATURES } from '../../src/game/wild/species';
import { ALL, BEETLE, CANE, MIMIC, SPIDER, WOLF } from './hunterMindRig';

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

describe('against the wolf spider', () => {
  it('nobody has much of a chance alone, two of them have one, and three nearly always win', () => {
    expect(percent(WOLF, [worker('goes')], 20).win).toBe(0);
    expect(percent(WOLF, [good], 20).win).toBeLessThanOrEqual(15);
    const { win } = percent(WOLF, [middling, middling]);
    expect(win).toBeGreaterThan(20);
    expect(win).toBeLessThan(65);
    expect(percent(WOLF, [good, good], 20).win).toBeGreaterThan(75);
    expect(percent(WOLF, [middling, middling, middling], 20).win).toBeGreaterThan(90);
  });
});

describe('against the cane spider', () => {
  it('nobody has a chance alone, two of them hardly one, and three nearly always win', () => {
    expect(percent(CANE, [good], 20).win).toBeLessThanOrEqual(5);
    expect(percent(CANE, [middling, middling]).win).toBeLessThan(20);
    expect(percent(CANE, [middling, middling, middling], 20).win).toBeGreaterThan(80);
  });
});

describe('against the ant mimic', () => {
  it('a good Worker alone has an even fight, and two of them nearly always win', () => {
    expect(percent(MIMIC, [worker('goes')], 20).win).toBeLessThan(10);
    const { win } = percent(MIMIC, [good]);
    expect(win).toBeGreaterThan(30);
    expect(win).toBeLessThan(75);
    expect(percent(MIMIC, [middling, middling], 20).win).toBeGreaterThan(80);
  });

  it('nothing happens to whoever does nothing to her, however young', () => {
    for (const { hits, by } of fights(MIMIC, [worker('waits', 0, { stage: 'juvenile', from: 5.5 })], 20)) expect([hits, by]).toEqual([0, 'got away']);
  });
});

describe('whoever runs at the first sign', () => {
  it('gets away from any of them, a Juvenile too, and unhurt from the mimic', () => {
    for (const species of ALL) for (const stage of ['adult', 'juvenile'] as const) {
      // A cane spider strikes from farther off, and a mimic only goes for an ant who has bitten her.
      const all = fights(species, [worker('runs', 1, { stage, ...(species === CANE ? { from: 16 } : {}), ...(species === MIMIC ? { provokes: true } : {}) })], 20);
      expect((100 * all.filter((r) => r.left[0] > 0).length) / 20, `${species}, ${stage}`).toBeGreaterThanOrEqual(90);
      if (species === MIMIC) expect(all.every((r) => r.hits === 0)).toBe(true);
    }
  });
});

describe('with its body along', () => {
  it('a bite and a clamp land when somebody really is within reach of its jaws, no foot slides, and no joint jumps', () => {
    for (const [species, roles, attack] of [[SPIDER, [worker('goes'), middling], 'bite'], [BEETLE, [worker('goes')], 'clamp'], [WOLF, [worker('goes'), middling], 'bite'], [CANE, [worker('goes'), middling], 'bite'], [MIMIC, [worker('goes'), middling], 'bite']] as const) {
      let many = 0;
      for (let seed = 1; seed <= 6; seed += 1) {
        const fight = new Fight(species, roles, seed * 977, { fps: 60 }), moves = new Moves(KINDS[species], fight.mind.moved.name, SCALES[species]), floor = new Floor(fight.ground), mouth = v3(), p = v3(), { rig, feet } = moves;
        // What its feet do when it runs, and nothing more: two thirds of a leg in a frame, and what the whole of it goes.
        const leg = SCALES[species] * Math.max(...KINDS[species].legs.map(({ long }) => long.reduce((sum, piece) => sum + piece, 0))), pace = { now: 0, was: 0 };
        const joints = new Float64Array(rig.p.length), stood = new Float64Array(feet.at.length), mode = new Uint8Array(feet.mode.length);
        for (let frame = 0; fight.over === null && fight.t < 25; frame += 1) {
          fight.step();
          moves.step(fight.mind.moved, floor, 1 / 60);
          let most = 0, slid = 0;
          pace.was = pace.now;
          pace.now = fight.mind.moved.speed;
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
            expect(most, `${species} ${fight.mind.moved.act}`).toBeLessThan(0.7 * leg + Math.max(pace.now, pace.was) / 60);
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
    // How it moves and strikes. Whether it begins at all says nothing about a fight: there every one of them has decided to.
    for (const species of ALL) expect(numbers[species], species).toEqual(JSON.parse(JSON.stringify({ acts: MINDS[species].acts, mind: MINDS[species].mind, attacks: MINDS[species].attacks })));
    for (const species of ALL) expect(animals[species]).toEqual(JSON.parse(JSON.stringify({ stats: CREATURES[species].stats, mends: CREATURES[species].mends })));
    // Of the first two three things came out better for the ants than they were asked for.
    for (const species of ALL) {
      const asked = aims.filter((a) => a.animal === species), met = asked.filter((a) => a.met).length;
      expect(asked.length, species).toBeGreaterThanOrEqual(6);
      expect(met, species).toBeGreaterThanOrEqual(species === SPIDER || species === BEETLE ? asked.length - 2 : asked.length);
    }
    // Three castes, four stages, alone and in company, careless and careful, against each of them.
    expect(who).toHaveLength(3 * 4 * 2 * 2 * ALL.length);
    // And what each is worth is what the game gives for it, but for a bite more or less.
    expect(worth.map((w) => w.animal)).toEqual([...ALL]);
    for (const { animal, xp } of worth) expect(Math.abs(xp / (CREATURES[animal as HunterKey].xp ?? 0) - 1), animal).toBeLessThan(0.03);
  });
});
