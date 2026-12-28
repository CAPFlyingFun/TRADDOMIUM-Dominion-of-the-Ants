/** WHO BRINGS MORE HOME, played out (`work-kit.ts`): the castes as they are, what was tried, each stage, each pace, teams, and single heavy things. `npx vite-node balance/studies/work.ts` */
import type { PaceId } from '../../src/game/ants/paces';
import { mostFor } from '../../src/game/carry/weight';
import { STAGES } from '../../src/game/life/growth';
import { DEFAULT_SETTINGS, HARVEST } from '../../src/game/settings';
import { round } from './progress-lib';
import { clears, HANDS, hauls, PLAIN, shift, TRIED } from './work-kit';
import { write, type Row } from './write';

/** cm from the store. The store is some 20 cm in, and a worm mostly lies one to four meters off. */
const FAR = [40, 100, 200, 400, 1000] as const, MINUTES = 240;

const castes: Row[] = (['worker', 'soldier', 'flyer'] as const).flatMap((kind) => FAR.map((far) => {
  const s = shift(kind, 'adult', far, MINUTES), body = { kind, growth: 1 };
  return { caste: kind, 'cm away': far, 'lifts mg': round(mostFor(body, DEFAULT_SETTINGS), 1), 'piece mg': round(mostFor(body, DEFAULT_SETTINGS) * HARVEST.share, 1), 'cm/s with it': round(s.loaded), 'out s': round(s.out, 1), 'back s': round(s.back, 1), 'food a minute': round(s.aMinute, 1), 'breath for 100 food': round(s.breath), 'least breath': round(s.least) };
}));
const options: Row[] = Object.entries(TRIED).flatMap(([name, { worker, soldier }]) => FAR.map((far) => {
  const a = shift('worker', 'adult', far, MINUTES, worker), b = shift('soldier', 'adult', far, MINUTES, soldier);
  return { tried: name, 'cm away': far, 'Worker, food a minute': round(a.aMinute, 1), 'Soldier, food a minute': round(b.aMinute, 1), 'Worker against Soldier': round(a.aMinute / b.aMinute), 'Worker cm/s with it': round(a.loaded), 'Soldier cm/s with it': round(b.loaded), 'Worker, breath for 100 food': round(a.breath), 'Soldier, breath for 100 food': round(b.breath) };
}));
const stages: Row[] = STAGES.flatMap(({ id }) => Object.entries(TRIED).filter(([name]) => /^(as it was|[ABC]\.)/.test(name)).map(([name, { worker, soldier }]) => {
  const a = shift('worker', id, 200, MINUTES, worker), b = shift('soldier', id, 200, MINUTES, soldier);
  return { stage: id, tried: name, 'Worker, food a minute': round(a.aMinute, 1), 'Soldier, food a minute': round(b.aMinute, 1), 'Worker against Soldier': round(a.aMinute / b.aMinute) };
}));
const paces: Row[] = (['forage', 'scout', 'march', 'rush'] as readonly PaceId[]).flatMap((pace) => (['worker', 'soldier'] as const).map((kind) => {
  const s = shift(kind, 'adult', 200, MINUTES, PLAIN, pace);
  return { pace, caste: kind, 'food a minute': round(s.aMinute, 1), 'least breath': round(s.least), 'out s': round(s.out, 1), 'back s': round(s.back, 1) };
}));
const teams: Row[] = Object.entries(TRIED).filter(([name]) => /^(as it was|[ABC]\.)/.test(name)).flatMap(([name, crafts]) => [
  { team: '3 Workers', of: ['worker', 'worker', 'worker'] as const }, { team: '3 Soldiers', of: ['soldier', 'soldier', 'soldier'] as const }, { team: '2 Workers and a Soldier', of: ['worker', 'worker', 'soldier'] as const },
].map(({ team, of }) => ({ tried: name, team, 'minutes for a worm of 900, 2 m off': round(clears(of, crafts, 900, 200), 1), 'food in the store': round(of.reduce((sum, k) => sum + shift(k, 'adult', 200, MINUTES, crafts[k]).aMinute, 0) * clears(of, crafts, 900, 200), 0) })));
const heavy: Row[] = [10, 20, 30, 40, 50, 60].map((mg) => ({ mg, 'Worker cm/s': round(hauls('worker', mg) ?? 0), 'Worker cm/s, half the load on her legs': round(hauls('worker', mg, { ...PLAIN, bears: 0.5 }) ?? 0), 'Soldier cm/s': round(hauls('soldier', mg) ?? 0) }));

write('work', {
  study: 'work', says: 'A shift of four hours: from the store to a dead worm and back with pieces of it. 0 cm/s: she can’t lift it by herself.', hypothetical: ['everything tried but "as it was" (up to v3.0.77) and "A" (from then on)', `${HANDS} s for her jaws at each end`], battlesPerMatchup: null,
}, { castes, options, stages, paces, teams, heavy });
const show = (rows: readonly Row[]): void => rows.forEach((r) => console.log(Object.values(r).join(' | ')));
show(castes); show(options.filter((r) => r['cm away'] === 200 || r['cm away'] === 40)); show(stages); show(paces); show(teams); show(heavy);
