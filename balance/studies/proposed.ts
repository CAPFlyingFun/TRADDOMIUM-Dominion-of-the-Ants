/**
 * THE PROPOSED MASTER STATISTICS, all in one file: `balance/master/proposed.json`. `npx vite-node balance/studies/proposed.ts`
 *
 * What the game has already is asked of the game's own functions, and what is proposed comes from the studies that tried it, so nothing in it is typed twice. It is plain data
 * with a unit for everything and belongs to no engine: Godot reads it as it is.
 *
 * PROPOSED. Nothing in the game reads it, and nothing in it holds until Joshua has said so. What he has said yes to stands in the game's own data by now, and `status` says which.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { mostFor } from '../../src/game/carry/weight';
import growth from '../../src/game/data/growth.json';
import stats from '../../src/game/data/stats.json';
import { grownLife } from '../../src/game/life/life';
import { startOf } from '../../src/game/life/growth';
import { mostOf } from '../../src/game/life/stats';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { ANT_CASTES, FIRE_ANTS, inGame, speciesRow, STAGE_KEYS, WORKBOOK, type GroupKey, type SpeciesKey, type Times } from '../sim/master';
import { liveSheet } from '../sim/sheet';
import { PROPOSED as SPECIES } from './combat-tuning';
import { CLEAN, FADES_ASLEEP, SIZE_OF, SIZES, WAYS } from './taming-kit';
import { CALM_STING, KNOCKOUT, PROPOSED as WILD_RULES, PROPOSED_PVP } from './torpor-kit';

const r = (v: number, n = 2): number => Number(v.toFixed(n)), RED = 'ant.fire.red', NEUTRAL = { health: 1, armor: 1, bite: 1, venom: 1, speed: 1, stamina: 1, carry: 1, foodUse: 1, waterUse: 1 };

const castes = Object.fromEntries(ANT_CASTES.map((caste) => [caste, Object.fromEntries(STAGE_KEYS.map((stage, i) => {
  const s = liveSheet({ species: RED, caste, stage }), body = { kind: caste, growth: startOf(stage) }, life = { ...grownLife('p:sim', caste), growth: startOf(stage) };
  return [stage, {
    lengthCm: r(s.length), health: s.health, healsPerSecond: s.heals, bite: r(s.attacks[0].hit), secondsBetweenBites: s.attacks[0].cooldown, biteCostsStamina: r(s.attacks[0].costs), reachCm: r(s.attacks[0].reach),
    topSpeedCmPerSecond: r(s.speed), flightCmPerSecond: r(s.flight), liftMg: r(mostFor(body, DEFAULT_SETTINGS), 1), stamina: s.stamina, staminaBackPerSecond: s.recovers, staminaRunningPerSecond: s.runs,
    stomach: mostOf(life, 'food'), stomachLastsMinutes: stats.kinds[caste].lasts[i],
  }];
}))]));

/** Set against a grown Worker of the workbook, so that it means the same on either scale. */
const ant = WORKBOOK.groups.ant.stats, against = (v: number, one: number): number => r(v / one, 3);
const animals = Object.fromEntries((Object.keys(WORKBOOK.species) as SpeciesKey[]).filter((id) => !id.startsWith('ant.')).map((id) => {
  const row = speciesRow(id), g = WORKBOOK.groups[row.group as GroupKey].stats, t = row.times as Times;
  return [id, {
    name: row.name, group: row.group, health: against(g.health * (t.health ?? 1), ant.health), armorShare: r(Math.min(WORKBOOK.armorMost, g.armor * (t.armor ?? 1)), 3), weight: against(g.combatWeight * (t.combatWeight ?? 1), ant.combatWeight),
    bite: against(g.attack * (t.attack ?? 1), ant.attack), speedCmPerSecond: r(g.speed * (t.speed ?? 1)), ability: row.ability,
    torpor: r(g.torpor * (t.health ?? 1), 0), torporFadesAwakePerSecond: g.torporFadesAwake, taming: { way: (WORKBOOK.taming.groups as Record<string, { method: string }>)[row.group]?.method ?? null, size: SIZE_OF[row.group] ?? null },
  }];
}));

const master = {
  source: 'balance/studies/proposed.ts', status: 'PROPOSED. Nothing in the game reads this file. In the game’s own data since v3.0.77: `species` (data/species.json) and `levels.players` (data/growth.json).',
  hierarchy: 'caste at her stage (`castes`) × species (`species.*.modifiers`) × levels (`levels`). Each once. Stage and caste are in `castes` already: never multiply them again.',
  castes: { says: 'As the game has them, unchanged', stages: STAGE_KEYS, table: castes },
  species: Object.fromEntries(FIRE_ANTS.map((s) => [inGame(s), { workbook: s, name: speciesRow(s).name, role: speciesRow(s).role, modifiers: { ...NEUTRAL, ...SPECIES[s] } }])),
  levels: {
    highest: growth.levels.highest,
    players: { says: 'As the game has them: 1 + (most − 1) × (1 − e^(−each × points / (most − 1)))', ...growth.points },
    betweenPlayers: { levelsCount: 0.5, says: 'Against another player only half of what her points add counts' },
    wild: { perLevel: 0.01, stats: ['health', 'bite', 'torpor'], says: '1 % more a level, no dice' },
    recruited: { perLevel: 0.01, most: 3, bonusLevelsMost: WORKBOOK.rules.tameBonus, earnedLevelsMost: WORKBOOK.rules.recruitedPoints, highest: 275, fightingOnesEach: 1, says: 'Wild + bonus + earned levels at the same 1 %' },
    xp: { curve: growth.levels, repeatingQuestPaysOfNextLevel: 0.1 },
  },
  torpor: {
    ant: ant.torpor, says: 'Its own scale: a grown ant falls asleep at 1000. × the species’ health modifier. +1 % a level',
    attackersStage: 'the dose × her bite at her stage, so that a hatchling’s jaws give a hatchling’s dose', knockoutBite: { bite: KNOCKOUT.hit, secondsBetween: WORKBOOK.abilities.ko_bite.cooldown, ...KNOCKOUT.torpor, stacksPer: 'victim' },
    calmSting: { bite: CALM_STING.hit, secondsBetween: WORKBOOK.abilities.sting.cooldown, ...CALM_STING.torpor, stacksPer: 'victim' },
    fades: { awakePerSecond: ant.torporFadesAwake, asleepPerSecond: FADES_ASLEEP, whileMoreIsComingOn: WILD_RULES.fadesUnder }, drowsyFrom: WORKBOOK.rules.drowsy, drowsyWildAttacksSlowerBy: WILD_RULES.drowsySlows,
    playersAndTheirCreatures: { asleepAtMostSeconds: PROPOSED_PVP.asleepMost, thenSafeForSeconds: PROPOSED_PVP.immune, wakesWhenItCostHerHealth: PROPOSED_PVP.wakesBy }, helpers: 'follow the intent of whoever leads: no biting while she knocks out',
  },
  taming: { sizes: SIZES, ways: Object.fromEntries(Object.entries(WAYS).map(([k, v]) => [k, { trustOfOneMeal: v.worth }])), cleanKnockoutFromHealth: CLEAN, effectiveness: 'the share of meals that went well; for a knockout × what health she kept, 0.9 and more count in full', foodQualityMost: 2 },
  guardians: { workers: 2, soldiers: 1, says: 'While one is up beside her, bites meant for the young one land on the guardian. They don’t have to bite', licenceEndsSeconds: 10 },
  animals: { unit: 'health, weight and bite: a grown Worker of the workbook is 1. The earthworm stays as the game has it (0.27)', table: animals },
};
writeFileSync(fileURLToPath(new URL('../master/proposed.json', import.meta.url)), `${JSON.stringify(master, null, 1)}\n`);
console.log('balance/master/proposed.json');
