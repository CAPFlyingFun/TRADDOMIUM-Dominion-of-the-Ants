/** WHERE A STUDY PUTS WHAT IT FOUND: `balance/results/<name>.json`, with what it was made from, and the same as a table (`.csv`) for a spreadsheet. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { WORKBOOK } from '../sim/master';

export interface Made {
  readonly study: string;
  readonly says: string;
  /** True: some of what it plays out isn't in the game. `what`: which. */
  readonly hypothetical: readonly string[];
  readonly battlesPerMatchup: number | null;
  readonly rules?: object;
}
export type Row = Readonly<Record<string, string | number | boolean | null>>;

const DIR = 'balance/results';
const cell = (v: Row[string]): string => (typeof v === 'string' && /[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v === null ? '' : String(v));

export function write(name: string, made: Made, tables: Readonly<Record<string, readonly Row[]>>, more: object = {}): void {
  mkdirSync(DIR, { recursive: true });
  const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
  writeFileSync(`${DIR}/${name}.json`, `${JSON.stringify({ ...made, game: version, workbook: WORKBOOK.source, ...more, tables }, null, 1)}\n`);
  for (const [table, rows] of Object.entries(tables)) {
    if (rows.length === 0) continue;
    const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
    writeFileSync(`${DIR}/${name}-${table}.csv`, `${[keys.join(','), ...rows.map((r) => keys.map((k) => cell(r[k] ?? null)).join(','))].join('\n')}\n`);
  }
  console.log(`${DIR}/${name}.json: ${Object.entries(tables).map(([t, r]) => `${t} ${r.length}`).join(', ')}`);
}
