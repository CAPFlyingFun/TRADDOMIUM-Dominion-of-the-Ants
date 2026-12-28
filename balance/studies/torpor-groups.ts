/**
 * TORPOR, ANIMAL BY ANIMAL. ALL OF IT HYPOTHETICAL. Who can be knocked out by ants without dying of it, who can't at all, and who drops at once?
 *
 *   groups    the 19 groups (the first species of each), wild, level 1: knocked out by one ant, who stands alone, keeps out of the way of half of it, or has two or four with her; and with two who only bite
 *   species   all 57, worked out: how much torpor for how much health
 *   ratios    one and the same ant with more and more torpor for her health: from where on does she die of it?
 *
 * Run: npx vite-node balance/studies/torpor-groups.ts
 */
import { BATTLES } from '../sim/many';
import { speciesRow, WORKBOOK, type AbilityKey, type GroupKey, type SpeciesKey } from '../sim/master';
import type { Sheet } from '../sim/sheet';
import { crowd, dodged, having, HYPOTHETICAL, knock, KNOCKOUT, only, PROPOSED, PROPOSED_PVP, CALM_STING, rate, round, still, who } from './torpor-kit';
import { write, type Row } from './write';

const red = who(), wild = who({ rank: 'wild' }), LONG = { most: 240 }, bites = red.attacks[1];
const knocker = having(red, 'ko_bite', KNOCKOUT), booked = who({ uses: ['ko_bite'] }), bookBite = booked.attacks[0];

// ---- The groups ----------------------------------------------------------------------
const FIRST: Readonly<Record<GroupKey, SpeciesKey>> = Object.fromEntries((Object.keys(WORKBOOK.groups) as GroupKey[]).map((g) => [g, (Object.keys(WORKBOOK.species) as SpeciesKey[]).find((s) => speciesRow(s).group === g)])) as Record<GroupKey, SpeciesKey>;
const groups: Row[] = [];
for (const [group, species] of Object.entries(FIRST)) {
  const v = who({ species, rank: 'wild' }), asleep = still(v), at = `torpor/group/${group}`, book = knock(`${at}/book`, [only(booked)], [{ sheet: asleep }], LONG), one = knock(`${at}/one`, [only(knocker)], [{ sheet: asleep }], { ...LONG, ...PROPOSED });
  const real = (n: number, part = 0) => knock(`${at}/real/${n}/${part}`, crowd(n, only(knocker)), [{ sheet: dodged(v, part) }], { most: 180, ...PROPOSED }), alone = real(1), skilled = real(1, 0.5), three = real(3), five = real(5);
  const careless = knock(`${at}/careless`, [only(knocker), { sheet: red }, { sheet: red }], [{ sheet: asleep }], { ...LONG, ...PROPOSED });
  const gross = rate(bookBite) * v.taken.torpor, fades = v.torpor!.most * v.torpor!.fadesAwake;
  groups.push({
    group, species: v.name, health: round(v.health, 0), torpor: v.torpor!.most, torporForHealth: round(v.torpor!.most / v.health, 2), nature: v.nature,
    bookNeverFromLevel: gross <= fades ? 1 : Math.ceil(1 + (gross / fades - 1) / WORKBOOK.rules.wildTorporPerLevel) <= WORKBOOK.rules.wildMost ? Math.ceil(1 + (gross / fades - 1) / WORKBOOK.rules.wildTorporPerLevel) : null,
    bookOut: book.knockedOut, bookSeconds: book.seconds, bookHealthLeft: book.healthLeft, newOut: one.knockedOut, newSeconds: one.seconds, newHits: one.hits, newHealthLeft: one.healthLeft,
    aloneOut: alone.knockedOut, aloneBeaten: alone.beaten, skilledOut: skilled.knockedOut, threeOut: three.knockedOut, threeSeconds: three.seconds, fiveOut: five.knockedOut, fiveSeconds: five.seconds, twoBiteOut: careless.knockedOut, twoBiteDied: careless.died,
  });
}

// ---- All species, worked out ----------------------------------------------------------
const species: Row[] = (Object.keys(WORKBOOK.species) as SpeciesKey[]).map((id) => {
  const v = who({ species: id, rank: 'wild' }), weight = Math.min(1.5, Math.max(0.5, Math.sqrt((red.weight as number) / (v.weight as number)))), through = weight * (1 - v.armor), hits = Math.ceil(v.torpor!.most / (150 * v.taken.torpor)), lost = hits * 0.15 * bites.hit * through, bite = bites.hit * through + 10 * v.taken.bleed;
  const strong = (from: AbilityKey): number => Math.ceil(v.torpor!.most / (WORKBOOK.abilities[from].torpor.slowly * v.taken.torpor));
  return {
    species: id, group: speciesRow(id).group, health: round(v.health, 0), torpor: v.torpor!.most, torporForHealth: round(v.torpor!.most / v.health, 2), torporIfItWentWithHealth: round(v.torpor!.most * (speciesRow(id).times.health ?? 1), 0), knockoutBites: hits, seconds: round(hits / (0.85 / 3.125), 0), healthLeftThen: round(100 * (1 - lost / v.health), 0),
    bitesThatFitIn: Math.floor((v.health - lost) / bite), bitesToKill: Math.ceil(v.health / bite), scorpionStings: strong('sting_scorpion'), spiderFangs: strong('fang'),
  };
});

// ---- From where on does she die of it? -------------------------------------------------
const ratios: Row[] = [];
for (const times of [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3]) {
  const v: Sheet = { ...still(wild), torpor: { ...wild.torpor!, most: 1000 * times } };
  for (const [what, team] of [['knockout bites only', [only(knocker)]], ['one who bites in between', [only(having(red, 'ko_bite', KNOCKOUT, [bites]))]], ['one of three, two only bite', [only(knocker), { sheet: red }, { sheet: red }]]] as const) {
    const k = knock(`torpor/ratio/${times}/${what}`, team, [{ sheet: v }], { ...LONG, ...PROPOSED });
    ratios.push({ torporForHealth: times, how: what, knockedOut: k.knockedOut, died: k.died, seconds: k.seconds, healthLeft: k.healthLeft });
  }
}

write('torpor-groups', {
  study: 'balance/studies/torpor-groups.ts', says: 'Which animals ants can put to sleep. Shares are % unless a name says otherwise.',
  hypothetical: HYPOTHETICAL, battlesPerMatchup: BATTLES, rules: { proposed: PROPOSED, proposedPvp: PROPOSED_PVP, knockoutBite: KNOCKOUT, calmSting: CALM_STING },
}, { groups, species, ratios });
