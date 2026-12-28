/**
 * GUARDIANS: what they are worth to a juvenile when other players go for her. `npx vite-node balance/studies/progress-guards.ts`
 *
 * The side is lost when SHE falls, whatever becomes of them. `hunted`: her enemies go past the guardians for her. `nearest`: they take on whoever is nearest, as animals do.
 * What a guardian does: `stands`: comes between and never bites, which is all she does against a player in v3.0.72 (`Guards.ts`, `stands`); `helps`: bites as she does an animal, 0.4 as hard every 1.2 s;
 * `whole`: fights as a player of her caste and level 1 would.
 *
 * HYPOTHETICAL: players can't hurt each other yet, so nobody can hurt a guardian either.
 */
import { guardName } from '../../src/game/guard/contract';
import { Quarrels } from '../../src/game/guard/rules';
import type { Fighter } from '../sim/battle';
import { BATTLES, many } from '../sim/many';
import type { AntCaste } from '../sim/master';
import { liveSheet, type Sheet } from '../sim/sheet';
import { chases } from './progress-hunt';
import { evenly, FAIR, livePlayer, liveRaise, NONE, RED, times, type Raise } from './progress-lib';
import { write, type Row } from './write';

type Does = 'stands' | 'helps' | 'whole';
const SETS: Readonly<Record<string, readonly AntCaste[]>> = { 'none': [], '2 Workers + 1 Soldier': ['worker', 'worker', 'soldier'], '1 Worker + 1 Soldier': ['worker', 'soldier'], '3 Workers': ['worker', 'worker', 'worker'], '3 Soldiers': ['soldier', 'soldier', 'soldier'] };
const NOW = '2 Workers + 1 Soldier';
const guardSheet = (caste: AntCaste, does: Does, by: Raise = NONE): Sheet => { const s = liveSheet({ species: RED, caste, helps: does === 'helps' }); return { ...s, health: s.health * by.health, attacks: does === 'stands' ? [] : s.attacks.map((a) => ({ ...a, hit: a.hit * by.bite })) }; };
/** At a quarter of her health she keeps out of it. Back at half she would be after a minute and a half: that no fight here lasts. */
const company = (set: string, does: Does, by: Raise = NONE): readonly Fighter[] => SETS[set].map((caste) => ({ sheet: guardSheet(caste, does, by), guards: true, leaves: 0.25 }));
const juvenile = (caste: AntCaste): Fighter => ({ sheet: liveSheet({ species: RED, caste, stage: 'juvenile' }) });
const adult = (caste: AntCaste, level: number): Fighter => livePlayer(caste, liveRaise(evenly(level - 1)), level);

// ---- She stands and fights -------------------------------------------------------------

const stands: Row[] = [];
for (const enemy of ['soldier', 'worker'] as const) for (const n of [1, 2, 3]) for (const level of [1, 50, 150]) for (const hunts of [true, false]) for (const [set, does] of [['none', 'whole'], [NOW, 'stands'], [NOW, 'helps'], [NOW, 'whole'], ['1 Worker + 1 Soldier', 'helps'], ['1 Worker + 1 Soldier', 'whole'], ['3 Workers', 'helps'], ['3 Workers', 'whole'], ['3 Soldiers', 'whole']] as const) {
  const r = many(`guards/${enemy}/${n}/${level}/${hunts}/${set}/${does}`, [juvenile('worker'), ...company(set, does)], times(n, { ...adult(enemy, level), hunts }));
  stands.push({ enemy, enemies: n, level, they: hunts ? 'hunted' : 'nearest', guardians: set, guardiansDo: set === 'none' ? 'nothing' : does, sheIsSaved: r.sides[0].wins, seconds: r.seconds.mean, p10: r.seconds.p10, enemiesDead: r.sides[1].dead, guardiansGone: Number((r.sides[0].fled + Math.max(0, r.sides[0].dead - (100 - r.sides[0].wins) / 100)).toFixed(2)) });
}

// ---- She runs for the nest ---------------------------------------------------------------

const NEST = 100, runs: Row[] = [];
for (const mine of ['worker', 'soldier', 'flyer'] as const) for (const enemy of ['worker', 'soldier'] as const) for (const n of [1, 2, 3]) for (const level of [1, 50, 150]) for (const [set, does, holds] of [['none', 'whole', 1], [NOW, 'helps', 1], [NOW, 'whole', 1], [NOW, 'stands', 0.5], [NOW, 'helps', 0.5]] as const) for (const warned of [false, true]) {
  const her = juvenile(mine).sheet, c = chases(`run/${mine}/${enemy}/${n}/${level}/${set}/${does}/${holds}/${warned}`, { her, hunters: times(n, adult(enemy, level)).map((f) => f.sheet), guards: SETS[set].map((caste) => guardSheet(caste, does)), nest: NEST, warned, holds }, BATTLES);
  runs.push({ juvenile: mine, enemy, enemies: n, level, guardians: set, guardiansDo: set === 'none' ? 'nothing' : holds < 1 ? `${does}, and slow them to half` : does, starts: warned ? 'when she sees them' : 'at the first bite', needs: Number((NEST / her.speed).toFixed(1)), getsHome: c.home, healthHome: c.healthHome, fallsAfter: c.secondsFallen });
}
/** Where the chase and `battle` play the same thing, they should say the same: nobody runs, for the nest is where she stands. */
const check: Row[] = (['worker', 'soldier'] as const).map((enemy) => {
  const still = { ...juvenile('worker').sheet, speed: 1e-6, attacks: [] }, a = chases(`check/${enemy}`, { her: still, hunters: [adult(enemy, 1).sheet], guards: [], nest: 1 }, BATTLES), b = many(`check/${enemy}`, [{ sheet: still }], [{ ...adult(enemy, 1) }]);
  return { enemy, chaseSeconds: a.seconds, battleSeconds: b.seconds.mean };
});

// ---- Can they be put to bad use? What the game's own rules say ----------------------------

const abuse: Row[] = [];
{
  const HER = 'a1', SHE2 = 'a2', FOE = 'a9', G = guardName(HER, 1), H = guardName(HER, 2), G2 = guardName(SHE2, 1), say = (what: string, q: Quarrels, guard: string, at: number): void => { abuse.push({ what, guardianMayGoFor: q.foesOf(guard, at).join(' ') || 'nobody' }); };
  let q = new Quarrels(); q.struck(FOE, HER, 0); say('an adult strikes the juvenile: her guardian', q, G, 100);
  q = new Quarrels(); q.struck(HER, FOE, 0); q.struck(FOE, HER, 500); say('the juvenile strikes first and is struck back: her guardian', q, G, 600);
  q.struck(FOE, H, 700); say('... and then the adult strikes one guardian: that one', q, H, 800); say('... and the other one', q, G, 800);
  q = new Quarrels(); q.struck(HER, FOE, 0); q.struck(FOE, HER, 61_000); say('the juvenile strikes first, and the adult strikes back only after 61 s of peace: her guardian', q, G, 61_100);
  q = new Quarrels(); q.struck(FOE, HER, 0); say('two juveniles, one is struck: the guardian of the other', q, G2, 100);
  q.struck(SHE2, FOE, 200); q.struck(FOE, SHE2, 300); say('... the other joins in and is struck back: her guardian', q, G2, 400);
  q = new Quarrels(); q.struck(FOE, HER, 0); q.struck(HER, FOE, 59_000); q.struck(HER, FOE, 118_000); say('struck once two minutes ago, and she has kept biting since: her guardian', q, G, 118_100);
}

// ---- What would do better ------------------------------------------------------------------

const better: Row[] = [];
for (const [what, does, by, fair, less] of [
  ['as now: they stand between', 'stands', NONE, 'as they are', 1], ['they help as against animals', 'helps', NONE, 'as they are', 1], ['they fight in earnest', 'whole', NONE, 'as they are', 1], ['in earnest, and of level 50', 'whole', liveRaise(evenly(49)), 'as they are', 1],
  ['in earnest, attackers’ levels count half', 'whole', NONE, 'half counts', 1], ['that, and a juvenile takes half of what a player does to her', 'whole', NONE, 'half counts', 0.5], ['that, and she takes a quarter of it', 'whole', NONE, 'half counts', 0.25],
] as const) for (const enemy of ['soldier'] as const) for (const n of [1, 2, 3]) for (const level of [1, 50, 150]) {
  const raised = FAIR[fair](liveRaise(evenly(level - 1))), foe: Fighter = { ...livePlayer(enemy, raised, level), hunts: true }, young = juvenile('worker'), her: Fighter = { sheet: { ...young.sheet, taken: { ...young.sheet.taken, damage: less } } };
  const r = many(`better/${what}/${enemy}/${n}/${level}`, [her, ...company(NOW, does, by)], times(n, foe));
  better.push({ what, enemy, enemies: n, level, sheIsSaved: r.sides[0].wins, seconds: r.seconds.mean, enemiesDead: r.sides[1].dead });
}

/**
 * Or whoever would bite her has to bite her guardians first, as long as one is up: "standing between" would mean something. Then what counts is how long all of them hold out, and whether that gets her home
 * (7.6 s for a juvenile Worker, 9.5 for a Soldier, 10.9 for a Flyer, a metre away). One leaves it at a quarter of her health.
 */
const shield: Row[] = [];
for (const [set, does] of [[NOW, 'stands'], [NOW, 'helps'], [NOW, 'whole'], ['1 Worker + 1 Soldier', 'helps'], ['3 Workers', 'helps']] as const) for (const fair of ['as they are', 'half counts'] as const) for (const enemy of ['soldier', 'worker'] as const) for (const n of [1, 2, 3]) for (const level of [1, 50, 150]) {
  const r = many(`shield/${set}/${does}/${fair}/${enemy}/${n}/${level}`, company(set, does).map((f) => ({ ...f, guards: false })), times(n, livePlayer(enemy, FAIR[fair](liveRaise(evenly(level - 1))), level)));
  shield.push({ guardians: set, guardiansDo: does, inPvp: fair, enemy, enemies: n, level, holdOut: r.seconds.mean, p10: r.seconds.p10, guardiansWin: r.sides[0].wins, enemiesDead: r.sides[1].dead });
}

write('progress-guards', { study: 'Guardians: what they are worth to a juvenile', says: 'A juvenile Worker and her guardians against one to three adults of level 1, 50 and 150, standing and running for a nest a metre away; other sets of guardians; and what the rules let through.', hypothetical: ['all of it but the rules in the table `abuse`: players can’t hurt each other yet', 'guardians who bite players', 'slowing somebody down', 'a juvenile taking less from players'], battlesPerMatchup: BATTLES },
  { stands, runs, check, abuse, better, shield }, { nestCm: NEST });
