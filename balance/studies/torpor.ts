/**
 * TORPOR: can anybody be put to sleep, how long does it take, and who dies of it by mistake? ALL OF IT HYPOTHETICAL. Questions and answers in the order of the tables:
 *
 *   abilities    one ability alone, the workbook's numbers and three stings that aren't in it, against one of her own kind who stands still and who fights back
 *   stings       the workbook's sting from 1 to 8 ants: does it ever come to a knockout?
 *   curves       torpor over time by the number of attackers
 *   sleeps       how long each group lies senseless and how long until an awake one is clear again
 *   doses        what a knockout bite has to give, for a fight of 20 to 40 s
 *   influences   tired, armored, young, high in level: what each changes
 *
 * `torpor-groups.ts` goes through all the animals, `torpor-pvp.ts` is about players.
 *
 * Run: npx vite-node balance/studies/torpor.ts
 */
import type { Fighter, Rules } from '../sim/battle';
import { BATTLES } from '../sim/many';
import { speciesRow, STAGE_KEYS, WORKBOOK, type AbilityKey, type SpeciesKey } from '../sim/master';
import type { Sheet } from '../sim/sheet';
import { CALM_STING, crowd, dodged, doseOf, drowse, having, HYPOTHETICAL, knock, KNOCKOUT, only, PROPOSED, PROPOSED_PVP, rate, round, still, who, type Change } from './torpor-kit';
import { write, type Row } from './write';

const red = who(), wild = who({ rank: 'wild' }), RED = 'ant.fire.red' as const;
const [stings] = red.attacks;
const LONG = { most: 240 };

// ---- 1. One ability alone ----------------------------------------------------------
const abilities: Row[] = [];
const SLEEPY: readonly { readonly name: string; readonly from: AbilityKey; readonly change: Change }[] = [
  { name: 'sting A: as it is, 90 torpor', from: 'sting', change: { id: 'sting_a', torpor: { slowly: 90 } } },
  { name: 'sting B: half the hit, venom 4, 150 torpor', from: 'sting', change: { id: 'sting_b', hit: 0.2, effects: [{ effect: 'venom', potency: 4, seconds: 5 }], torpor: { slowly: 150 } } },
  { name: 'sting C (calm sting): a tenth of a bite, no venom, 180 torpor over 6 s', from: 'sting', change: CALM_STING },
  { name: 'knockout bite as proposed: 50 at once, 100 over 5 s', from: 'ko_bite', change: KNOCKOUT },
];
const abilityRow = (name: string, attacker: Sheet, victim: SpeciesKey, rules: Partial<Rules>, set: string): void => {
  for (const back of [false, true]) {
    const v = who({ species: victim, rank: 'wild' }), k = knock(`torpor/ability/${set}/${name}/${victim}/${back}`, [only(attacker)], [{ sheet: back ? v : still(v) }], { ...LONG, ...rules });
    abilities.push({ ability: name, rules: set, attacker: attacker.name, victim: v.name, fightsBack: back, ...k });
  }
};
for (const id of ['bite', 'ko_bite', 'sting', 'fireball', 'electric'] as const) abilityRow(id, who({ uses: [id] }), RED, {}, 'workbook');
for (const [id, species] of [['fang', 'spider.wolf'], ['fang', 'centipede.giant'], ['sting_scorpion', 'scorpion.emperor'], ['sting_bullet', 'ant.bullet']] as const) for (const victim of [species, RED]) for (const [set, rules] of [['workbook', {}], ['proposed', PROPOSED]] as const) abilityRow(id, who({ species, rank: 'wild', uses: [id] }), victim, rules, set);
for (const { name, from, change } of SLEEPY) for (const [set, rules] of [['workbook', {}], ['proposed', PROPOSED]] as const) abilityRow(name, having(red, from, change), RED, rules, set);

// ---- The suspicion about the sting --------------------------------------------------
const stung: Row[] = [];
for (const per of ['victim', 'attacker'] as const) for (const n of [1, 2, 3, 5, 8]) {
  const x = stings.torpor, most = per === 'victim' ? 2 : 2 * n, up = Math.min(n * rate(stings), (most * x.slowly) / x.seconds), k = knock(`torpor/stings/${per}/${n}`, crowd(n, only(who({ uses: ['sting'] }))), [{ sheet: still(wild) }], { ...LONG, stacksPer: per });
  // As if nothing could kill her: would it ever come to it?
  const alone = drowse(`torpor/stings/alone/${per}/${n}`, stings, n, wild.torpor!, 1, { stacksPer: per }, 1200, 1200, 40);
  stung.push({ stacksPer: per, attackers: n, torporASecondAtMost: round(up), fadesASecond: 7, knockedOut: k.knockedOut, died: k.died, torporMost: k.torporMost, secondsIfNothingCouldKillHer: alone.share === 1 ? alone.asleepAfter : null });
}

// ---- 2. Curves ----------------------------------------------------------------------
const curves: Row[] = [], checks: Row[] = [];
const bookBite = who({ uses: ['ko_bite'] }).attacks[0], newBite = having(red, 'ko_bite', KNOCKOUT).attacks[0], calm = having(red, 'sting', CALM_STING).attacks[0];
for (const [name, x, rules] of [['sting', stings, {}], ['ko_bite, workbook', bookBite, {}], ['ko_bite, proposed', newBite, PROPOSED], ['calm sting, proposed', calm, PROPOSED]] as const) for (const per of ['victim', 'attacker'] as const) for (const n of [1, 2, 3, 5, 8]) {
  const c = drowse(`torpor/curve/${name}/${per}/${n}`, x, n, wild.torpor!, 1, { ...rules, stacksPer: per }, 600, 900), at = (s: number): number => round((100 * c.at[s]) / wild.torpor!.most, 0);
  curves.push({ ability: name, stacksPer: per, attackers: n, at5: at(5), at10: at(10), at20: at(20), at30: at(30), at60: at(60), at120: at(120), asleepAfter: c.share === 1 ? c.asleepAfter : null, wakesAfter: c.share === 1 ? c.wakesAfter : null });
  // The same through the simulator, on somebody nothing can kill.
  if (c.share === 1 && (c.asleepAfter as number) < 200 && per === 'victim' && x !== stings) {
    const forever = { ...still(wild), health: 1e9 }, k = knock(`torpor/check/${name}/${n}`, crowd(n, only({ ...red, attacks: [x] })), [{ sheet: forever }], { ...rules, stacksPer: per }, 200);
    checks.push({ ability: name, attackers: n, curve: c.asleepAfter, battle: k.seconds });
  }
}
const sleeps: Row[] = Object.entries(WORKBOOK.groups).map(([group, { stats }]) => ({
  group, torpor: stats.torpor, senselessSeconds: round(1 / stats.torporFadesAsleep, 0), clearAgainSeconds: round(1 / stats.torporFadesAwake, 0), clearFrom30Percent: round(0.3 / stats.torporFadesAwake, 0), awakeFadesASecond: round(stats.torpor * stats.torporFadesAwake), atLevel150: round(stats.torpor * stats.torporFadesAwake * 2.49),
}));

// ---- 3. Doses -----------------------------------------------------------------------
const doses: Row[] = [];
const dose = (atOnce: number, slowly: number, rules: Partial<Rules>, part: number | null): void => {
  const me = having(red, 'ko_bite', { hit: 0.15, torpor: { atOnce, slowly } }), v = part === null ? still(wild) : dodged(wild, part);
  doses.push({ dose: atOnce + slowly, atOnce, slowly, fadesWhileComingOn: rules.fadesUnder !== false, drowsySlows: rules.drowsySlows ?? 1, dodges: part === null ? 'she stands still' : `${100 * part} %`, ...knock(`torpor/dose/${atOnce}/${slowly}/${rules.fadesUnder}/${rules.drowsySlows}/${part}`, [only(me)], [{ sheet: v }], { ...LONG, ...rules }) });
};
for (const [a, s] of [[15, 45], [30, 70], [40, 80], [50, 100], [100, 100]]) for (const fadesUnder of [true, false]) for (const part of [null, 0, 0.5]) dose(a, s, { fadesUnder, drowsySlows: 1.5 }, part);
for (const drowsySlows of [1, 2]) for (const part of [0, 0.25, 0.5, 0.65]) dose(50, 100, { fadesUnder: false, drowsySlows }, part);
for (const part of [0.25, 0.65]) dose(50, 100, { fadesUnder: false, drowsySlows: 1.5 }, part);

// ---- What else counts ----------------------------------------------------------------
const influences: Row[] = [];
const knocker = having(red, 'ko_bite', KNOCKOUT), booked = who({ uses: ['ko_bite'] });
const influence = (what: string, value: string, set: 'workbook' | 'proposed', victim: Fighter, rules: Partial<Rules> = {}, me: Sheet = set === 'workbook' ? booked : knocker, n = 1): void => {
  influences.push({ what, value, numbers: set, attackers: n, ...knock(`torpor/influence/${what}/${value}/${set}/${n}`, crowd(n, only(me)), [victim], { most: 200, ...(set === 'workbook' ? {} : PROPOSED), ...rules }) });
};
for (const set of ['workbook', 'proposed'] as const) {
  for (const times of [1, 1.5, 2]) for (const breath of [1, 0.2]) influence('tired', `x${times} at no breath, begins with ${100 * breath} %`, set, { sheet: { ...still(wild), recovers: breath < 1 ? 0 : wild.recovers }, stamina: breath }, { torporTired: times });
  for (const species of [RED, 'beetle.rhino', 'aphid.pea', 'scorpion.emperor'] as const) for (const armored of [false, true]) influence('armor and weight', `${speciesRow(species).name}, ${armored ? 'they count' : 'they do not'}`, set, { sheet: still(who({ species, rank: 'wild' })) }, { torporArmored: armored });
  for (const stage of STAGE_KEYS) influence('her stage', stage, set, { sheet: still(who({ rank: 'wild', stage })) });
  for (const level of [1, 50, 100, 150]) influence('her level', `${level}`, set, { sheet: still(who({ rank: 'wild', level })) });
  for (const level of [1, 50, 100, 150]) influence('her level, five ants', `${level}`, set, { sheet: still(who({ rank: 'wild', level })) }, {}, undefined, 5);
  for (const taken of [0.75, 1, 1.25]) influence('species takes torpor', `x${taken}`, set, { sheet: { ...still(wild), taken: { ...wild.taken, torpor: taken } } });
}
for (const stage of ['hatchling', 'juvenile', 'adult'] as const) for (const scaled of [false, true]) {
  const young = who({ stage }), by = scaled ? doseOf(stage) : 1, me = having(young, 'ko_bite', { ...KNOCKOUT, torpor: { ...KNOCKOUT.torpor, atOnce: 50 * by, slowly: 100 * by } });
  for (const n of [1, 5]) influence('stage of who knocks her out', `${stage}, dose ${scaled ? 'grows with her' : 'is always the same'}`, 'proposed', { sheet: still(wild) }, {}, me, n);
}

write('torpor', {
  study: 'balance/studies/torpor.ts', says: 'Putting to sleep: abilities one by one, buildup, doses and what else counts. Shares are % unless a name says otherwise.',
  hypothetical: HYPOTHETICAL, battlesPerMatchup: BATTLES, rules: { proposed: PROPOSED, proposedPvp: PROPOSED_PVP, knockoutBite: KNOCKOUT, calmSting: CALM_STING },
}, { abilities, stings: stung, curves, checks, sleeps, doses, influences });
