/**
 * FIGHTS, all of the questions. `npx vite-node balance/studies/combat.ts` asks every one of them, which takes most of an hour; with names after it only those: `… combat.ts duels guardians`.
 */
import { castes } from './combat-castes';
import { duels, sensitivity } from './combat-duels';
import { escapes } from './combat-escape';
import { groups } from './combat-groups';
import { growth } from './combat-growth';
import { guardians } from './combat-guards';
import { parts } from './combat-parts';
import { finish, search, tuned, worthOfEach } from './combat-tuning';

const ASKED: Readonly<Record<string, () => void>> = { duels, growth, guardians, groups, escapes, parts, castes, sensitivity, worth: worthOfEach, search, finish, tuned };

const wanted = process.argv.slice(2);
for (const name of wanted) if (!(name in ASKED)) throw new Error(`${name}? There is ${Object.keys(ASKED).join(', ')}`);
for (const [name, ask] of Object.entries(ASKED)) if (wanted.length === 0 || wanted.includes(name)) ask();
